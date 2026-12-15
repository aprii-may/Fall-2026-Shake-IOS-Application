import { Platform } from 'react-native';
// On an older Expo SDK this path may not exist. If you get "Unable to resolve
// expo-calendar/legacy", change it to: import * as Calendar from 'expo-calendar';
import * as Calendar from 'expo-calendar/legacy';

const REMINDER_HOUR = 9; // time of day for reminders that only have a date
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/; // e.g. 2026-12-01

// ---------- 1. Parse a shake into the parts a reminder needs ----------

// Preferred: a real `dueDate` (an ISO timestamp, or a date like 2026-12-01).
// A date with no time becomes that calendar day at 9:00 AM local time.
// Fallback: display dates like "October 6" (current year, 9:00 AM).
export const parseDueDate = (shake) => {
  if (shake.dueDate) {
    if (DATE_ONLY.test(shake.dueDate)) {
      const [year, month, day] = shake.dueDate.split('-').map(Number);
      return new Date(year, month - 1, day, REMINDER_HOUR);
    }
    const date = new Date(shake.dueDate);
    if (!isNaN(date)) return date;
  }

  const match = /^([A-Za-z]+)\s+(\d{1,2})$/.exec((shake.date || '').trim());
  if (!match) return null;

  const month = MONTHS.indexOf(match[1].slice(0, 3).toLowerCase());
  if (month === -1) return null;

  return new Date(new Date().getFullYear(), month, Number(match[2]), REMINDER_HOUR);
};

// Turn one shake into reminder fields. Add or remove fields here to change
// what shows up in Apple Reminders.
export const buildReminder = (shake) => {
  const dueDate = parseDueDate(shake);

  const notes = [shake.names, shake.details, shake.type ? `Type: ${shake.type}` : null]
    .filter(Boolean)
    .join('\n');

  const reminder = { title: shake.event, notes };

  if (dueDate) {
    reminder.dueDate = dueDate;
    reminder.alarms = [{ absoluteDate: dueDate.toISOString() }]; // notify at the due time
  }

  return reminder;
};

// ---------- 2. Turn a backend ticket into a shake ----------

// Tickets from the backend have: ticket_id, title, description, deadline, status,
// and createdByMe (added by the backend for tickets the user created).
export const ticketToShake = (ticket) => ({
  id: ticket.ticket_id,
  event: ticket.title || 'Shake',
  names: ticket.createdByMe ? 'Created by you' : 'Shared with you',
  details: ticket.description,
  dueDate: ticket.deadline,
});

// ---------- 3. Send to Apple Reminders ----------

// Asks for permission, then creates one reminder per upcoming shake.
// Past shakes are skipped. Closing a reminder is left to the user.
export const sendShakesToReminders = async (shakes) => {
  if (Platform.OS !== 'ios') {
    return { ok: false, reason: 'Reminders are iOS only', created: [] };
  }

  const { status } = await Calendar.requestRemindersPermissionsAsync();
  if (status !== 'granted') {
    return { ok: false, reason: 'Reminders permission was not granted', created: [] };
  }

  const created = [];

  for (const shake of shakes.filter((s) => !s.past)) {
    try {
      // null = the default Reminders list
      const reminderId = await Calendar.createReminderAsync(null, buildReminder(shake));
      created.push({ shakeId: shake.id, reminderId });
    } catch (error) {
      console.warn(`[reminders] failed for shake ${shake.id}:`, error);
    }
  }

  return { ok: true, created };
};

// Use this when a shake is created. Takes the ticket the backend returns.
export const sendTicketToReminders = (ticket) =>
  sendShakesToReminders([ticketToShake(ticket)]);

// Sends a list of backend tickets (e.g. everything from /activeTickets)
export const sendTicketsToReminders = (tickets) =>
  sendShakesToReminders(tickets.map(ticketToShake));

// ---------- 4. Test helper ----------

// Sends the shakes, then reads each reminder back and logs it, including the alarm.
export const testReminders = async (shakes) => {
  const result = await sendShakesToReminders(shakes);
  console.log('[reminders] result:', JSON.stringify(result));

  for (const { reminderId } of result.created) {
    try {
      const saved = await Calendar.getReminderAsync(reminderId);
      console.log(
        '[reminders] saved:',
        JSON.stringify({
          title: saved.title,
          notes: saved.notes,
          dueDate: saved.dueDate,
          alarms: saved.alarms,
        })
      );
    } catch (error) {
      console.warn('[reminders] could not read back', reminderId, error);
    }
  }

  return result;
};