import { request } from './api';

// Notifications "Recent" (Figma 1.2), newest first. Each item:
//   { activity_id, kind, created_at, read_at, ticket: { ticket_id, title, type, details }, actor: { userId, username } }
export const getActivity = () => request('/activity').then((r) => r.activity);

// "Mark all read".
export const markActivityRead = () => request('/activity/read', { method: 'POST' });
