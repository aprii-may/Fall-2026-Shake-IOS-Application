const router = require('express').Router();
const requireAuth = require('../middleware/auth')
const supaServices =  require('../supaServices')
const walletServices = require('../walletServices')
router.get('/health', (req, res) => res.json({ status: 'ok' }));


// used to get a ticket with user id and ticket id
router.get('/tickets/:ticketID', requireAuth, async(req, res, next) => {
    try {
        const ticket = await supaServices.getTicket(
            req.user.id,
            req.params
        );
        
        return res.json({ticket})
    }
    catch (error){
        next(error);
    }
});

//used to create a ticket for the first time by creator id
router.post('/tickets',requireAuth, async (req, res,  next) => {
    try {
        const ticket = await supaServices.createTicket(
            req.user.id,
            req.body
        );
        return res.status(201).json({ticket}); // gpt said 201 idk y
    }
    catch (error) {
        next(error);
    }   
});

// primarily used to edit deadlines/description/title afterwords, all strings
router.patch('/tickets/:ticketID', requireAuth, async(req,res,next) => {
    try {
        const ticket = await supaServices.editTicket(
            req.user.id,
            {
                ...req.body,
                ticketID: req.params.ticketID
            }
        );
        return res.json({ticket});
    }
    catch (error){
        next(error);
    }
});

// Only the creator can permanently delete a ticket. The phone can use the
// returned public pass identity to remove its local Wallet copy.
router.delete('/tickets/:ticketID', requireAuth, async (req, res, next) => {
    try {
        const ticket = await supaServices.deleteTicket(req.user.id, req.params);
        return res.json({
            deleted: true,
            walletPass: walletServices.getPassIdentity(ticket.ticket_id),
        });
    } catch (error) {
        next(error);
    }
});

//used to close a ticket by creator or a recipient who accepted.
router.post('/tickets/:ticketID/close', requireAuth, async(req, res, next) => {
    try {
        const ticket = await supaServices.closeTicket(
            req.user.id,
            {ticketID: req.params.ticketID}
        );
        return res.json({ticket});
    }
    catch (error){
        next(error);
    }
});

// moves a closed ticket back to upcoming (undo). Creator or a recipient who accepted.
router.post('/tickets/:ticketID/reopen', requireAuth, async(req, res, next) => {
    try {
        const ticket = await supaServices.reopenTicket(
            req.user.id,
            {ticketID: req.params.ticketID}
        );
        return res.json({ticket});
    }
    catch (error){
        next(error);
    }
});

// the person who owes an IOU marks it as paid
router.post('/tickets/:ticketID/paid', requireAuth, async(req, res, next) => {
    try {
        const ticket = await supaServices.markPaid(
            req.user.id,
            {ticketID: req.params.ticketID}
        );
        return res.json({ticket});
    }
    catch (error){
        next(error);
    }
});

// returns finished (closed) tickets the user created or accepted, most recent first
router.get('/pastTickets', requireAuth, async(req,res,next) => {
    try {
        const tickets = await supaServices.getPastTickets(
            req.user.id,
        )
        return res.json({tickets});
    }
    catch (error){
        next(error);
    }
});

// returns active tickets including ones owed and ones created, formated as ticket data, not a share
router.get('/activeTickets', requireAuth, async(req,res,next) => {
    try {
        const tickets = await supaServices.getActiveTickets(
            req.user.id,
        )
        return res.json({tickets});
    }
    catch (error){
        next(error);
    }
});

// returns pass data json signed
// Download a signed Apple Wallet pass.
router.get(
    "/tickets/:ticketID/walletPass",
    requireAuth,
    async (req, res, next) => {
        try {
            const options = await walletServices.getWalletOptions();

            const pass = await walletServices.generateTicketPass(
                req.user.id,
                req.params.ticketID,
                options
            );

            res.set({
                "Content-Type": "application/vnd.apple.pkpass",
                "Content-Disposition": 'attachment; filename="shake.pkpass"',
                "Cache-Control": "no-store",
            });

            return res.send(pass);
        } catch (error) {
            if (error.code === "WALLET_NOT_CONFIGURED") {
                return res.status(503).json({
                    error: "Wallet signing is not configured on this server.",
                });
            }

            next(error);
        }
    }
);
// Nearby sharing: /me, /tickets/:ticketID/shares, /shares/pending
router.use(require('./shares'));

// Notifications feed, two-person completion and nudges
router.use(require('./activity'));

module.exports = router;
