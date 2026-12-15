const router = require('express').Router();
const requireAuth = require('../middleware/auth');
const shares = require('../shareServices');

// Wraps a handler so thrown errors reach the error middleware in app.js.
const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

// The caller's profile. Creates it on first use. { user_id, username }
router.get('/me', requireAuth, handle(async (req, res) => {
  res.json({ user: await shares.getProfile(req.user.id) });
}));

// Change the caller's display name. Body: { username }
router.put('/me', requireAuth, handle(async (req, res) => {
  res.json({ user: await shares.updateProfile(req.user.id, req.body) });
}));

// Creator shares a ticket with a nearby person. Body: { userId }
// 201 when newly shared, 200 when it was already shared with them.
router.post('/tickets/:ticketID/shares', requireAuth, handle(async (req, res) => {
  const result = await shares.shareTicket(req.user.id, req.params.ticketID, req.body);
  res.status(result.alreadyShared ? 200 : 201).json(result);
}));

// Recipient answers a share. Body: { status: 'accepted' | 'declined' }
router.patch('/tickets/:ticketID/shares/me', requireAuth, handle(async (req, res) => {
  res.json({ share: await shares.respondToShare(req.user.id, req.params.ticketID, req.body) });
}));

// Creator takes back a shake nobody accepted yet. 409 if someone already accepted.
router.post('/tickets/:ticketID/cancel', requireAuth, handle(async (req, res) => {
  res.json({ ticket: await shares.cancelShake(req.user.id, req.params.ticketID) });
}));

// Pending shares sent to the caller, newest first.
router.get('/shares/pending', requireAuth, handle(async (req, res) => {
  res.json({ shares: await shares.getPendingShares(req.user.id) });
}));

module.exports = router;
