// Same import as reminders.js (see the note there about older SDKs).
import * as Calendar from 'expo-calendar/legacy';

// "Add to Calendar" on It's a Shake! (Figma 4.3): a one-hour event at the deadline
// in the phone's default calendar. Throws if permission is denied.
export async function addShakeToCalendar({ title, deadline, notes }) {
  const { status } = await Calendar.requestCalendarPermissionsAsync();
  if (status !== 'granted') throw new Error('Calendar permission denied');
  const calendar = await Calendar.getDefaultCalendarAsync();
  const start = new Date(deadline);
  return Calendar.createEventAsync(calendar.id, {
    title,
    notes,
    startDate: start,
    endDate: new Date(start.getTime() + 60 * 60 * 1000),
    alarms: [{ relativeOffset: -60 }], // an hour before
  });
}
