// The four kinds of shake, with the copy from the lofi prototype.
// Keep the type ids and field keys in sync with DETAIL_FIELDS in backend/src/supaServices.js.

export const TYPE_IDS = ['bet', 'dare', 'iou', 'favor'];

export const TYPES = {
  bet: {
    label: 'Bet',
    short: 'Put something on the line.',
    long: 'Got a bet to settle or a friend to call out? Set your stakes, lock in a deadline.',
  },
  dare: {
    label: 'Dare',
    short: 'Think they won’t? Prove it.',
    long: 'Dare a friend and set what they owe if they chicken out.',
  },
  iou: {
    label: 'IOU',
    short: 'Spot a friend. Keep it Honest',
    long: 'Log what you owe so nobody has to bring it up awkwardly.',
  },
  favor: {
    label: 'Favor',
    short: 'Ask for a hand.',
    long: 'Ask for help now and lock in what you’ll do in return.',
  },
};

// Extra text fields on the form for each type: [key, label]. The placeholder is the label.
// IOUs instead get "Amount Owed" or "Item", depending on the Monetary switch.
export const FIELDS = {
  bet: [['cond', 'Conditions'], ['reward', 'Reward'], ['cons', 'Consequence']],
  dare: [['dare', 'The Dare'], ['reward', 'Reward']],
  iou: [],
  favor: [['task', 'Task'], ['reward', 'Reward']],
};

// Favors are never about money, so they have no Monetary switch.
export const hasMoneySwitch = (type) => type !== 'favor';

export const typeLabel = (type) => TYPES[type]?.label ?? 'Shake';

// Who is in a shake, e.g. "Amanda vs. Jordan". For an IOU or a favor, the creator
// is the one who owes ("Amanda Owes Chris", "Amanda asked Ellie").
export function namesLine(type, creator, recipient) {
  if (!recipient) return creator;
  if (type === 'bet') return `${creator} vs. ${recipient}`;
  if (type === 'dare') return `${creator} dared ${recipient}`;
  if (type === 'iou') return `${creator} Owes ${recipient}`;
  if (type === 'favor') return `${creator} asked ${recipient}`;
  return `${creator} and ${recipient}`;
}

// The one-line summary under a shake's title, e.g. "$20.00 owed" or "Winner gets boba".
export function mainDetail(type, details = {}) {
  const v = details;
  if (type === 'iou') return v.monetary ? (v.amount ? `${v.amount} owed` : 'Money owed') : v.item || 'Owed item';
  if (type === 'bet') return v.reward ? `Winner gets ${v.reward}` : v.cond || '';
  if (type === 'dare') return v.dare || v.reward || '';
  if (type === 'favor') return v.task || '';
  return '';
}
