const router = require('express').Router();
const requireAuth = require('../middleware/auth');
const activity = require('../activityServices');
const supaServices = require('../supaServices');

// Wraps a handler so thrown errors reach the error middleware in app.js.
const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

// Two-person completion (Figma 5.1–5.6). Each returns { ticket }.
// complete body: { winnerId } for a bet (the caller or the other person).
router.post('/tickets/:ticketID/complete', requireAuth, handle(async (req, res) => {
  res.json({ ticket: await supaServices.requestCompletion(req.user.id, { ticketID: req.params.ticketID, winnerId: req.body?.winnerId }) });
}));

router.post('/tickets/:ticketID/confirm', requireAuth, handle(async (req, res) => {
  res.json({ ticket: await supaServices.confirmCompletion(req.user.id, { ticketID: req.params.ticketID }) });
}));

router.post('/tickets/:ticketID/dispute', requireAuth, handle(async (req, res) => {
  res.json({ ticket: await supaServices.disputeCompletion(req.user.id, { ticketID: req.params.ticketID }) });
}));

// "Give {name} a Nudge". 429 if the caller nudged about this shake in the last hour.
router.post('/tickets/:ticketID/nudge', requireAuth, handle(async (req, res) => {
  res.json({ ticket: await supaServices.nudge(req.user.id, { ticketID: req.params.ticketID }) });
}));

// Notifications "Recent" (Figma 1.2): { activity: [...] }, newest first.
router.get('/activity', requireAuth, handle(async (req, res) => {
  res.json({ activity: await activity.getActivity(req.user.id) });
}));

// "Mark all read".
router.post('/activity/read', requireAuth, handle(async (req, res) => {
  await activity.markActivityRead(req.user.id);
  res.json({ ok: true });
}));

module.exports = router;
