// A fake nearby Shake user for testing the app without a second phone.
//
//   npm run fake-peer -- [--name "Test Sam"] [--answer accept|decline|none]
//                        [--share-to <userId>] [--type bet|dare|iou|favor] [--pay <seconds>]
//                        [--seconds 120]
//
// It signs in a throwaway anonymous user, advertises it over Bonjour (dns-sd) so it
// shows up in the app's nearby sheet, and:
//   --answer     auto-answers shares sent to it, 2 seconds later (default: accept)
//   --share-to   creates a ticket and shares it with that user id, to test the
//                receiver's "Incoming Shake" sheet
//   --type       the kind of shake --share-to sends (default: bet)
//   --pay        with --type iou: marks the IOU paid that many seconds after it is
//                accepted, to test the receiver's "You got paid!" screen
// The backend must be running (npm run dev) at API_URL (default http://localhost:4000/api).
//
// When it exits (after --seconds, or Ctrl-C) it ALWAYS cleans up with the
// service-role key: its tickets and their shares, its Users row and its auth user.
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const { createClient } = require('@supabase/supabase-js');

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => {
    if (arg.startsWith('--')) pairs.push([arg.slice(2), all[i + 1]?.startsWith('--') ? true : all[i + 1]]);
    return pairs;
  }, [])
);
const NAME = args.name ?? 'Test Sam';
const ANSWER = args.answer ?? 'accept';
const SECONDS = Number(args.seconds ?? 120);
const TYPE = args.type ?? 'bet';
const PAY_SECONDS = args.pay === undefined ? null : Number(args.pay);

// Sample details for each --type (see DETAIL_FIELDS in src/supaServices.js).
const SAMPLES = {
  bet: { monetary: false, reward: 'Loser buys wings' },
  dare: { monetary: false, dare: 'Sing at Bruin Bash' },
  iou: { monetary: true, amount: '$18.50', link: '' },
  favor: { task: 'Feed my cat' },
};
const API_URL = process.env.API_URL ?? 'http://localhost:4000/api';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? readFrontendAnonKey();

function readFrontendAnonKey() {
  try {
    const env = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', '.env'), 'utf8');
    return env.match(/^EXPO_PUBLIC_SUPABASE_ANON_KEY=(.*)$/m)?.[1].trim();
  } catch {
    return undefined;
  }
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const log = (msg) => console.log(`${new Date().toLocaleTimeString()}  ${msg}`);

async function main() {
  if (!SUPABASE_URL || !SERVICE_KEY || !ANON_KEY) throw new Error('Missing Supabase settings (see test-shares.js).');

  const client = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw error;
  const me = { id: data.user.id, token: data.session.access_token };
  const created = { ticketIds: [] };

  const api = async (method, route, body) => {
    const res = await fetch(`${API_URL}${route}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${me.token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`${method} ${route} -> ${res.status} ${json?.error ?? ''}`);
    return json;
  };

  let cleaned = false;
  let advertiser;
  const cleanUp = async () => {
    if (cleaned) return;
    cleaned = true;
    advertiser?.kill();
    await client.removeAllChannels();
    log('Cleanup (service-role key)');
    for (const ticketId of created.ticketIds) {
      log(`  deleting ticket ${ticketId} and its shares`);
      await admin.from('Ticket Shares').delete().eq('ticket_id', ticketId);
      await admin.from('Tickets').delete().eq('ticket_id', ticketId);
    }
    log(`  deleting user ${me.id}`);
    await admin.from('Ticket Shares').delete().eq('user_id', me.id);
    await admin.from('Users').delete().eq('user_id', me.id);
    const { error: deleteError } = await admin.auth.admin.deleteUser(me.id);
    log(deleteError ? `  ! could not delete user: ${deleteError.message}` : '  done');
  };
  const exit = async (code) => {
    await cleanUp();
    process.exit(code);
  };
  process.on('SIGINT', () => exit(0));
  process.on('SIGTERM', () => exit(0));

  try {
    await api('PUT', '/me', { username: NAME });
    log(`Signed in as "${NAME}" (${me.id})`);

    // Show up in the app's nearby sheet. Port 9 (discard): nothing connects to it.
    advertiser = spawn('dns-sd', ['-R', `fake-${me.id.slice(0, 8)}`, '_shake._tcp', 'local.', '9',
      `displayName=${NAME}`, `userId=${me.id}`], { stdio: 'ignore' });
    log('Advertising over Bonjour');

    // Answer shares sent to us.
    client
      .channel(`fake-peer-${me.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'Ticket Shares', filter: `user_id=eq.${me.id}` },
        async ({ new: share }) => {
          log(`Received share for ticket ${share.ticket_id}`);
          if (ANSWER === 'none') return;
          await new Promise((r) => setTimeout(r, 2000));
          const status = ANSWER === 'decline' ? 'declined' : 'accepted';
          try {
            await api('PATCH', `/tickets/${share.ticket_id}/shares/me`, { status });
            log(`  answered: ${status}`);
          } catch (e) {
            log(`  ! could not answer: ${e.message}`);
          }
        })
      .subscribe((status) => status === 'SUBSCRIBED' && log('Listening for shares'));

    if (args['share-to']) {
      const deadline = new Date();
      deadline.setDate(deadline.getDate() + 5);
      deadline.setHours(23, 59, 59, 0);
      const { ticket } = await api('POST', '/tickets', {
        title: `${NAME}'s test ${TYPE}`,
        type: TYPE,
        details: SAMPLES[TYPE],
        deadline: deadline.toISOString(),
      });
      created.ticketIds.push(ticket.ticket_id);

      // Listen for the answer first, and wait until Realtime confirms, so it can't be missed.
      const listening = await new Promise((resolve) => {
        client
          .channel(`fake-peer-answers-${ticket.ticket_id}`)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'Ticket Shares', filter: `ticket_id=eq.${ticket.ticket_id}` },
            ({ new: row }) => {
              log(`They answered: ${row.status}`);
              if (PAY_SECONDS === null || TYPE !== 'iou' || row.status !== 'In Progress') return;
              setTimeout(async () => {
                try {
                  await api('POST', `/tickets/${ticket.ticket_id}/paid`);
                  log('  marked the IOU paid');
                } catch (e) {
                  log(`  ! could not mark paid: ${e.message}`);
                }
              }, PAY_SECONDS * 1000);
            })
          .subscribe((status, err) => {
            if (status === 'SUBSCRIBED') resolve(true);
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              log(`  ! answer listener ${status}${err ? `: ${err.message}` : ''}`);
              resolve(false);
            }
          });
      });
      log(listening ? 'Listening for their answer' : '  ! not listening for answers');

      const { share } = await api('POST', `/tickets/${ticket.ticket_id}/shares`, { userId: args['share-to'] });
      log(`Shared "${ticket.title}" with ${args['share-to']} (status: ${share.status})`);
    }

    log(`Running for ${SECONDS}s (Ctrl-C to stop early)`);
    setTimeout(() => exit(0), SECONDS * 1000);
  } catch (e) {
    console.error(e);
    await exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
