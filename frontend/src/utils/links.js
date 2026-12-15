// Turns what people type in the Venmo/Zelle field into a full https link when it is
// one, so Pay and Add to Apple Wallet work. Anything else (a Zelle email or phone
// number) is kept as typed.
//   https://venmo.com/u/amy, http://...      → https://...
//   venmo.com/u/amy, account.venmo.com/u/amy → https://venmo.com/u/amy ...
//   @amy                                     → https://venmo.com/u/amy
//   venmo://paycharge?...&recipients=amy     → https://venmo.com/u/amy
export function paymentLink(raw) {
  const text = (raw ?? '').trim();
  if (/^https?:\/\//i.test(text)) return text.replace(/^http:/i, 'https:');
  const handle = text.match(/^@([\w-]+)$/) ?? text.match(/^venmo:\/\/.*[?&]recipients=([\w-]+)/i);
  if (handle) return `https://venmo.com/u/${handle[1]}`;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text)) return `https://${text}`;
  return text;
}

// Whether the Venmo/Zelle field holds something people can pay with: a link (in
// any form above), or a Zelle email or phone number. Empty counts as fine.
export function isPaymentContact(raw) {
  const text = (raw ?? '').trim();
  if (!text) return true;
  if (/^https:\/\/[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(paymentLink(text))) return true;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return true;
  return text.replace(/\D/g, '').length >= 10 && /^[\d\s()+.-]+$/.test(text);
}
