// these arguments need to be verified somehwere
const supabase = require("./config/supabase");
const { logActivity, otherPerson, claimNudge } = require("./activityServices");


function fail(message, status = 400) {
    const error = new Error(message);
    error.status = status;
    throw error;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// "Ticket Shares" statuses that mean the recipient said yes (see getOwedTickets).
const ACCEPTED_SHARE = ['In Progress', 'HalfwayU'];

// The form fields each type of shake can store in Tickets.details.
// "monetary" is a true/false switch; every other field is text.
const DETAIL_FIELDS = {
    bet: ["monetary", "link", "cond", "reward", "cons"],
    dare: ["monetary", "link", "dare", "reward"],
    iou: ["monetary", "link", "amount", "item"],
    favor: ["task", "reward"],
};
const DETAIL_MAX = 200; // characters per text field

function checkDetails(type, details) {
    if (details === null || typeof details !== "object" || Array.isArray(details)) {
        fail("Details must be an object.");
    }
    if (!type) fail("Details need a type.");
    const checked = {};
    for (const [key, value] of Object.entries(details)) {
        if (!DETAIL_FIELDS[type].includes(key)) fail(`A ${type} has no "${key}" field.`);
        if (key === "monetary") {
            if (typeof value !== "boolean") fail("monetary must be true or false.");
        } else if (typeof value !== "string" || value.length > DETAIL_MAX) {
            fail(`${key} must be text of at most ${DETAIL_MAX} characters.`);
        } else if (key === "amount" && value !== "" && !/^\$\d{1,7}\.\d{2}$/.test(value)) {
            fail("Amount must look like $20.00.");
        }
        checked[key] = value;
    }
    return checked;
}

const defaultUsername = (userId) => `Shake user ${userId.slice(0, 4)}`;

// Adds who is in each ticket, for names like "Amanda vs. Jordan":
//   role       'creator' or 'recipient' (the caller's side)
//   creator    { userId, username }
//   recipient  { userId, username } of the person who accepted (or is still
//              deciding), or null if the ticket was never shared.
async function addPeople(userId, tickets) {
    if (tickets.length === 0) return [];
    const { data: shares, error } = await supabase
        .from('Ticket Shares')
        .select('ticket_id, user_id, status')
        .in('ticket_id', tickets.map(t => t.ticket_id))
        .in('status', [...ACCEPTED_SHARE, 'pending']);
    if (error) throw error;

    // One recipient per ticket; someone who accepted wins over someone still deciding.
    const shareOf = new Map();
    for (const share of shares) {
        const current = shareOf.get(share.ticket_id);
        if (!current || (current.status === 'pending' && share.status !== 'pending')) {
            shareOf.set(share.ticket_id, share);
        }
    }

    const userIds = [...new Set([userId, ...tickets.map(t => t.creator_id), ...shares.map(s => s.user_id)])];
    const { data: users, error: usersError } = await supabase
        .from('Users')
        .select('user_id, username')
        .in('user_id', userIds);
    if (usersError) throw usersError;
    const nameOf = new Map(users.map(u => [u.user_id, u.username]));
    const person = (id) => ({ userId: id, username: nameOf.get(id) ?? defaultUsername(id) });

    return tickets.map(ticket => {
        const mine = ticket.creator_id === userId;
        const share = shareOf.get(ticket.ticket_id);
        return {
            ...ticket,
            role: mine ? 'creator' : 'recipient',
            // 'pending' while the other person hasn't answered yet (Home shows "Waiting for ...")
            shareStatus: share?.status ?? null,
            creator: person(ticket.creator_id),
            recipient: mine ? (share ? person(share.user_id) : null) : person(userId),
        };
    });
}

// The ticket, if the caller created it or accepted it. Otherwise 404.
async function getParticipantTicket(userId, ticketID) {
    if (typeof ticketID !== "string" || !UUID.test(ticketID)) {
        fail("Ticket id must be a valid id.");
    }
    const { data: ticket, error } = await supabase
        .from('Tickets')
        .select('*')
        .eq('ticket_id', ticketID)
        .maybeSingle();
    if (error) throw error;
    if (ticket && ticket.creator_id === userId) return ticket;
    if (ticket && await hasAcceptedShare(ticketID, userId)) return ticket;
    fail("Ticket not found.", 404);
}

// True if someone (or `userId`, when given) accepted this ticket.
async function hasAcceptedShare(ticketID, userId) {
    let query = supabase
        .from('Ticket Shares')
        .select('ticket_id', { count: 'exact', head: true })
        .eq('ticket_id', ticketID)
        .in('status', ACCEPTED_SHARE);
    if (userId) query = query.eq('user_id', userId);
    const { count, error } = await query;
    if (error) throw error;
    return count > 0;
}

async function getTicket(userId,info){
    // anyone with ticket id should be able to get ticket no?
    if (info == null || info.ticketID == null || typeof info.ticketID != "string") {
        throw new Error("Invalid TicketID");
    }
    const {data,error} = await supabase
        .from('Tickets')
        .select('*')
        .eq('ticket_id',info.ticketID)
        .eq('creator_id',userId)
        .maybeSingle();
    if (error){
        throw error;
    }
    if (!data) {
        const {data: newData,error: error2} = await supabase
            .from('Ticket Shares')
            .select('*')
            .eq('ticket_id',info.ticketID)
            .eq('user_id',userId)
            .maybeSingle();
        if (error2){
            throw error2;
        }
        if (!newData){
            throw Error('Ticket not found');
        }
        const { data: ticket, error: ticketError } = await supabase
            .from('Tickets')
            .select('*')
            .eq('ticket_id', info.ticketID)
            .maybeSingle();

        if (ticketError) throw ticketError;

        if (!ticket) {
            const error = new Error('Ticket not found.');
            error.status = 404;
            throw error;
        }

        return ticket;
    }
    return data;
}

async function getCreatedTickets(userId){
    const {data,error} = await supabase
        .from('Tickets')
        .select('*')
        .eq('creator_id',userId)
        .eq('status', 'open');
    if (error){
        throw error;
    }
    return data.map(ticket => ({...ticket, createdByMe: true}));
}

// this only returns tickets OWED and status = "open"!!! 
async function getOwedTickets(userId){ 
    const {data: shares, error: sharesError} = await supabase
        .from('Ticket Shares')
        .select('ticket_id')
        .eq('user_id', userId)
        .in('status',['In Progress', 'HalfwayU']);
        
        if (sharesError)  throw sharesError;

        if (shares.length == 0) return [];

        const ticketIds = shares.map(share => share.ticket_id);

        const {data: tickets, error: ticketError} = await supabase
            .from('Tickets')
            .select('*')
            .in('ticket_id', ticketIds)
            .eq('status', 'open');
        
            if (ticketError) throw ticketError;

        return tickets;   
}

async function getActiveTickets(userId){
   
    const [created,owed] = await Promise.all([
        getCreatedTickets(userId),
        getOwedTickets(userId),
    ]);

    const activeTickets = [...created, ...owed];
    return addPeople(userId, activeTickets);
}

// Finished shakes (closed tickets) the caller created or accepted, most recently
// finished first. Tickets nobody accepted (canceled shakes) are left out.
async function getPastTickets(userId){
    const { data: myShares, error: sharesError } = await supabase
        .from('Ticket Shares')
        .select('ticket_id')
        .eq('user_id', userId)
        .in('status', ACCEPTED_SHARE);
    if (sharesError) throw sharesError;

    const { data: created, error: createdError } = await supabase
        .from('Tickets')
        .select('*')
        .eq('creator_id', userId)
        .eq('status', 'closed');
    if (createdError) throw createdError;

    let accepted = [];
    if (myShares.length > 0) {
        const { data, error } = await supabase
            .from('Tickets')
            .select('*')
            .in('ticket_id', myShares.map(s => s.ticket_id))
            .eq('status', 'closed');
        if (error) throw error;
        accepted = data;
    }

    let shaken = [];
    if (created.length > 0) {
        const { data, error } = await supabase
            .from('Ticket Shares')
            .select('ticket_id')
            .in('ticket_id', created.map(t => t.ticket_id))
            .in('status', ACCEPTED_SHARE);
        if (error) throw error;
        const ids = new Set(data.map(s => s.ticket_id));
        shaken = created.filter(t => ids.has(t.ticket_id));
    }

    const past = [...shaken, ...accepted]
        .sort((a, b) => (b.closed_at ?? '').localeCompare(a.closed_at ?? ''));
    return addPeople(userId, past);
}

async function createTicket(userId,info){
    if (info === null || typeof info !== "object" || Array.isArray(info)) {
        throw new Error("Ticket info must be an object.");
    }

    //validting all strings are expected b4 init into ticket
    const ticketInfo = {creator_id: userId};
    const stringFields = ["title", "description"];

    for (const field of stringFields) {
        if (info[field] === undefined) continue;

        if (typeof info[field] !== "string") {
            throw new Error(`${field} must be text.`);
        }

        if (field === "title" && info[field].length > 100) {
            throw new Error("Title must be at most 100 characters.");
        }

        if (field === "description" && info[field].length > 15000) {
            throw new Error("Description must be at most 15000 characters.");
        }

        ticketInfo[field] = info[field];
    }

    // Deadline needs its own validation because it represents a date.
    if (info.deadline !== undefined && typeof info.deadline == "string") {
        const date = new Date(info.deadline);
        if (!Number.isFinite(date.getTime())) {
            throw new Error("Deadline must be a valid date.");
        }
        ticketInfo.deadline = info.deadline;
    }

    if (info.paymentLink !== undefined && typeof info.paymentLink == "string"){
        if (info.paymentLink.includes("venmo") || info.paymentLink.includes("cashapp") || info.paymentLink.includes("paypal") || info.paymentLink.includes("zelle")){
            ticketInfo.paymentLink = info.paymentLink;
        } else {
            throw new Error("Payment link must be a valid Venmo, CashApp, PayPal, or Zelle link.");
        }
    }
    if (info.type !== undefined) {
        if (typeof info.type !== "string" || !Object.hasOwn(DETAIL_FIELDS, info.type)) {
            fail(`Type must be one of: ${Object.keys(DETAIL_FIELDS).join(", ")}.`);
        }
        ticketInfo.type = info.type;
    }
    if (info.details !== undefined) {
        ticketInfo.details = checkDetails(ticketInfo.type, info.details);
    }

    const {data,error} = await supabase
        .from ('Tickets')
        .insert(ticketInfo)
        .select('*')
        .single();
    if (error) {
        throw error;
    }
    return data;
}

// Moves a ticket to Past Shakes. The creator can close it (also used to cancel a
// shake nobody accepted yet), and so can a recipient who accepted it.
async function closeTicket(userId,info){
    const ticket = await getParticipantTicket(userId, info.ticketID);
    if (ticket.status === 'closed') return ticket; // already done (e.g. both people tapped Done)
    // An accepted shake needs both people (requestCompletion + confirmCompletion).
    // Two cases still close here: canceling a shake nobody accepted, and the person
    // who's owed closing a paid IOU ("You got paid!").
    const owedClosesPaid = ticket.paid_at && ticket.creator_id !== userId;
    if (!owedClosesPaid && await hasAcceptedShare(ticket.ticket_id)) {
        fail("Both people need to confirm. Use Mark as complete.", 409);
    }
    const {data,error} = await supabase
        .from ('Tickets')
        .update({status: "closed", closed_at: new Date().toISOString()})
        .eq('ticket_id', info.ticketID)
        .select() // return updated row
        .single(); // ensures we get obj we want

        // lowk might not be bad 2 add to an array with end date as day + 30
        // and then remove it after from database
    if (error){
        throw(error);
    }
    return data;
}

// Moves a finished ticket back to Upcoming (undo). Same people as closeTicket.
// A reopened IOU is no longer paid. A canceled shake (nobody accepted) stays closed.
async function reopenTicket(userId, info){
    const ticket = await getParticipantTicket(userId, info.ticketID);
    if (ticket.status !== 'closed') fail("This shake isn't done.", 409);
    if (!(await hasAcceptedShare(ticket.ticket_id))) fail("A canceled shake can't be reopened.", 409);
    const { data, error } = await supabase
        .from('Tickets')
        .update({ status: 'open', closed_at: null, paid_at: null, completion_requested_by: null, completion_requested_at: null, winner_id: null })
        .eq('ticket_id', info.ticketID)
        .select()
        .single();
    if (error) throw error;
    return data;
}

// The person who owes an IOU (its creator) marks it as paid. The other person's
// app then shows "You got paid!" and closes it.
async function markPaid(userId, info){
    const ticket = await getParticipantTicket(userId, info.ticketID);
    if (ticket.type !== 'iou') fail("Only an IOU can be marked as paid.", 409);
    if (ticket.creator_id !== userId) fail("Only the person who owes an IOU can mark it as paid.", 403);
    if (ticket.status === 'closed') fail("This shake is already done.", 409);
    if (!(await hasAcceptedShare(ticket.ticket_id))) fail("Nobody has accepted this IOU yet.", 409);

    const { data, error } = await supabase
        .from('Tickets')
        .update({ paid_at: new Date().toISOString() })
        .eq('ticket_id', ticket.ticket_id)
        .select()
        .single();
    if (error) throw error;
    await logActivity({ userId: await otherPerson(ticket, userId, ACCEPTED_SHARE), actorId: userId, ticketId: ticket.ticket_id, kind: 'paid' });
    return data;
}

// An open shake that both people agreed to, for the completion and nudge actions.
async function acceptedOpenTicket(userId, ticketID) {
    const ticket = await getParticipantTicket(userId, ticketID);
    if (ticket.status === 'closed') fail("This shake is already done.", 409);
    const other = await otherPerson(ticket, userId, ACCEPTED_SHARE);
    if (!other) fail("Nobody has accepted this shake yet.", 409);
    return { ticket, other };
}

// "Mark as complete" (Figma 5.1): waits for the other person to confirm (5.2).
// A bet also says who won: body.winnerId is the caller or the other person.
// If the other person already marked it complete, this confirms it instead.
async function requestCompletion(userId, info){
    const { ticket, other } = await acceptedOpenTicket(userId, info.ticketID);
    if (ticket.completion_requested_by === other) return confirmCompletion(userId, info);
    if (ticket.completion_requested_by === userId) return ticket; // a second tap

    const changes = { completion_requested_by: userId, completion_requested_at: new Date().toISOString() };
    if (ticket.type === 'bet') {
        if (info.winnerId !== userId && info.winnerId !== other) fail("Pick who won the bet.");
        changes.winner_id = info.winnerId;
    }
    const { data, error } = await supabase
        .from('Tickets')
        .update(changes)
        .eq('ticket_id', ticket.ticket_id)
        .is('completion_requested_by', null) // if both tap at once, only one request wins
        .select()
        .maybeSingle();
    if (error) throw error;
    if (!data) return getParticipantTicket(userId, info.ticketID); // the other person got there first
    await logActivity({ userId: other, actorId: userId, ticketId: ticket.ticket_id, kind: 'completion_requested' });
    return data;
}

// The other person agrees it's done (Figma 5.3): the shake moves to Past Shakes.
async function confirmCompletion(userId, info){
    const { ticket, other } = await acceptedOpenTicket(userId, info.ticketID);
    if (ticket.completion_requested_by !== other) fail("There's nothing to confirm.", 409);
    const { data, error } = await supabase
        .from('Tickets')
        .update({ status: 'closed', closed_at: new Date().toISOString() })
        .eq('ticket_id', ticket.ticket_id)
        .eq('completion_requested_by', other)
        .select()
        .maybeSingle();
    if (error) throw error;
    if (!data) fail("They took back their request.", 409);
    await logActivity({ userId: other, actorId: userId, ticketId: ticket.ticket_id, kind: 'completed' });
    return data;
}

// The other person doesn't agree: back to plain Upcoming.
async function disputeCompletion(userId, info){
    const { ticket, other } = await acceptedOpenTicket(userId, info.ticketID);
    if (ticket.completion_requested_by !== other) fail("There's nothing to dispute.", 409);
    const { data, error } = await supabase
        .from('Tickets')
        .update({ completion_requested_by: null, completion_requested_at: null, winner_id: null })
        .eq('ticket_id', ticket.ticket_id)
        .eq('status', 'open') // not if a confirm just closed it
        .eq('completion_requested_by', other)
        .select()
        .maybeSingle();
    if (error) throw error;
    if (!data) fail("There's nothing to dispute.", 409);
    await logActivity({ userId: other, actorId: userId, ticketId: ticket.ticket_id, kind: 'disputed' });
    return data;
}

// "Give {name} a Nudge": shows in their Notifications. Once an hour per shake.
async function nudge(userId, info){
    const { ticket, other } = await acceptedOpenTicket(userId, info.ticketID);
    const sent = await claimNudge({ userId: other, actorId: userId, ticketId: ticket.ticket_id });
    if (!sent) fail("You already nudged them in the last hour.", 429);
    return ticket;
}

async function editTicket(userId,info){ // icl gpt wrote ts cause i was too lazy to verify it all but it looks good
    

    // userId must come from requireAuth (req.user.id), not from the phone's body.
    if (typeof userId !== "string" || !userId.trim()) {
        fail("Authentication is required.", 401);
    }
    if (info === null || typeof info !== "object" || Array.isArray(info)) {
        fail("Ticket changes must be an object.");
    }
    if (typeof info.ticketID !== "string" || !info.ticketID.trim()) {
        fail("A ticket ID is required.");
    }

    const stringLimits = new Map([["title", 100], ["description", 15000]]);
    const changes = {};

    for (const field of Object.keys(info)) {
        // ticketID selects the row; it is never included in the update.
        if (field === "ticketID") continue;
        const value = info[field];

        if (field === "deadline") {
            // Accept a date or an explicitly UTC timestamp, never a local time.
            const format = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z)?$/;
            if (typeof value !== "string" || !format.test(value)) {
                fail("Deadline must be YYYY-MM-DD or a UTC timestamp such as 2026-12-01T18:00:00Z.");
            }
            const date = new Date(value);
            if (!Number.isFinite(date.getTime())) {
                fail("Deadline must be a valid date.");
            }
            // Reject rollover dates such as February 30 or an hour of 24.
            const normalized = value.length === 10
                ? `${value}T00:00:00.000Z`
                : value.includes('.') ? value : value.replace(/Z$/, ".000Z");
            if (date.toISOString() !== normalized) {
                fail("Deadline must be a valid calendar date and time.");
            }
            changes.deadline = value;
            continue;
        }

        if (!stringLimits.has(field)) {
            fail(`Field "${field}" cannot be edited.`);
        }
        if (typeof value !== "string") {
            fail(`${field} must be text.`);
        }
        if (value.length > stringLimits.get(field)) {
            fail(`${field} must be at most ${stringLimits.get(field)} characters.`);
        }
        if (field === "title" && value.trim().length === 0) {
            fail("Title cannot be blank.");
        }
        changes[field] = value;
    }

    if (Object.keys(changes).length === 0) {
        fail("Provide at least one field to edit.");
    }

    // Creator-only: a participant or recipient cannot edit this ticket.
    // Confirm creator_id is the ownership column in your database.
    const {data,error} = await supabase
        .from('Tickets')
        .update(changes)
        .eq('ticket_id', info.ticketID)
        .eq('creator_id', userId)
        .select('*')
        .maybeSingle();
    if (error) throw error;
    if (!data) {
        fail("Ticket not found or you do not have permission to edit it.", 404);
    }
    return data;
}
// A permanent delete is creator-only. Ticket Shares are removed by the existing
// ticket_shares_ticket_id_fkey ON DELETE CASCADE constraint.
async function deleteTicket(userId, { ticketID }) {
    if (typeof ticketID !== "string" || !UUID.test(ticketID)) {
        fail("Ticket id must be a valid id.");
    }

    const { data, error } = await supabase
        .from("Tickets")
        .delete()
        .eq("ticket_id", ticketID)
        .eq("creator_id", userId)
        .select("ticket_id")
        .maybeSingle();

    if (error) throw error;
    if (!data) fail("Ticket not found.", 404);
    return data;
}

module.exports = {
    addPeople,
    getParticipantTicket,
    getTicket,
    createTicket,
    closeTicket,
    reopenTicket,
    markPaid,
    requestCompletion,
    confirmCompletion,
    disputeCompletion,
    nudge,
    editTicket,
    deleteTicket,
    getActiveTickets,
    getPastTickets,
}
