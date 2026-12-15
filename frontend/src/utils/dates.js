// "Nov. 23" (Figma 1.1 Home cards). May has no period.
export const formatDotted = (date) => {
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  return `${month}${month === 'May' ? '' : '.'} ${date.getDate()}`;
};

// "November 23"
export const formatLong = (date) => date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });

// "Nov 23"
export const formatShort = (date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const startOfToday = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
};

// The last second of the day `days` from today, in local time. Deadlines are stored
// this way so the date reads the same in every time zone west of UTC.
export function endOfDayIn(days) {
  const date = startOfToday();
  date.setDate(date.getDate() + days);
  date.setHours(23, 59, 59, 0);
  return date;
}

// "Today", "Tomorrow", "In 5 days", or '' for past dates.
export function relativeDays(date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  const n = Math.round((day - startOfToday()) / 864e5);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  return n > 1 ? `In ${n} days` : '';
}

// "Due tomorrow", "In 4 days", "Due today", "Overdue" (Figma 1.2 Coming up)
export function dueLabel(date) {
  const rel = relativeDays(date);
  if (rel === 'Today') return 'Due today';
  if (rel === 'Tomorrow') return 'Due tomorrow';
  return rel || 'Overdue';
}

// "12m ago", "1h ago", "3d ago" (Figma 1.2 Recent)
export function timeAgo(date) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(date)) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

// True if the date is today, in local time.
export const isToday = (date) => new Date(date).toDateString() === new Date().toDateString();
