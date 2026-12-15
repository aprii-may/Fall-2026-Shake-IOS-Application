const { addPeople, getParticipantTicket } = require("./supaServices");
const { PKPass } = require("passkit-generator");
const { readFile } = require("node:fs/promises");
const path = require("node:path");


function getPassIdentity(ticketID, passTypeIdentifier = process.env.WALLET_PASS_TYPE_IDENTIFIER || "pass.com.wallet.shake") {
    return { passTypeIdentifier, serialNumber: `pass${ticketID}` };
}

function getPaymentLink(ticket) {
    // The app stores payment links in Tickets.details (JSONB). Keep the old
    // property as a fallback for callers that build a pass directly.
    return ticket?.details?.link ?? ticket?.paymentLink;
}

// Figma 5.7 Wallet pass: "MAYA OWES LEO" over what's owed, then STATUS.
const OWES = { bet: "vs.", dare: "dared", iou: "owes", favor: "asked" };

function passLabel(ticket) {
    const a = ticket.creator?.username;
    const b = ticket.recipient?.username;
    if (!a || !b) return "Shake";
    return `${a} ${OWES[ticket.type] ?? "and"} ${b}`.toUpperCase();
}

function passValue(ticket) {
    const d = ticket.details || {};
    return d.amount || d.item || d.reward || d.dare || d.task || ticket.title;
}

function buildPassJson(ticket, walletConfig) {
    // Basic required-data checks.
    for (const field of ["ticket_id", "title"]) {
        if (
            typeof ticket?.[field] !== "string" ||
            !ticket[field].trim()
        ) {
            throw new Error(`Ticket requires ${field}.`);
        }
    }

    if (
        !walletConfig?.passTypeIdentifier ||
        !walletConfig?.teamIdentifier
    ) {
        throw new Error("Wallet configuration is missing.");
    }

    const paymentLink = getPaymentLink(ticket);
    if (typeof paymentLink !== "string" || !paymentLink.trim()) {
        throw new Error("Ticket requires a payment link.");
    }

    // Basic URL checks. Provider verification comes later.
    const paymentUrl = new URL(paymentLink);

    if (
        paymentUrl.protocol !== "https:" ||
        paymentUrl.username ||
        paymentUrl.password
    ) {
        throw new Error("Payment link must be an HTTPS URL without credentials.");
    }

    if (!["open", "closed"].includes(ticket.status)) {
        throw new Error("Unsupported ticket status.");
    }

    // Omit the due-date field when there is no deadline.
    const headerFields = [];

    if (ticket.deadline) {
        const deadline = new Date(ticket.deadline);

        if (!Number.isFinite(deadline.getTime())) {
            throw new Error("Invalid deadline.");
        }

        headerFields.push({
            key: "deadline",
            label: "DUE",
            value: deadline.toISOString(),
            dateStyle: "PKDateStyleLong", // Figma: "August 22"
            timeStyle: "PKDateStyleNone",
        });
    }

    return {
        formatVersion: 1,
        ...getPassIdentity(ticket.ticket_id, walletConfig.passTypeIdentifier),
        teamIdentifier: walletConfig.teamIdentifier,

        organizationName: "Shake",
        description: `Shake payment pass: ${ticket.title}`,
        logoText: "Shake",

        backgroundColor: "rgb(110, 211, 238)",
        foregroundColor: "rgb(255, 255, 255)",
        labelColor: "rgb(0, 0, 0)",

        eventTicket: {
            headerFields,

            primaryFields: [],

            secondaryFields: [
                {
                    key: "title",
                    label: passLabel(ticket),
                    value: passValue(ticket),
                },
            ],

            auxiliaryFields: [
                {
                    key: "status",
                    label: "STATUS",
                    value: ticket.status === "open" ? "Active" : "Done",
                },
            ],

            backFields: [
                {
                    key: "shake",
                    label: "Shake",
                    value: ticket.title,
                },
                {
                    key: "details",
                    label: "Details",
                    value: ticket.description || "No additional details",
                },
                {
                    key: "paymentLink",
                    label: "Payment link",
                    value: paymentUrl.href,
                },
            ],
        },

        // Wallet generates the QR image from this URL.
        barcodes: [
            {
                format: "PKBarcodeFormatQR",
                message: paymentUrl.href,
                messageEncoding: "iso-8859-1",
            },
        ],
    };
}

async function generateTicketPass(
    userId,
    ticketID,
    { walletConfig, packagePass }
) {
   
    // The creator and the person who accepted both get the pass.
    const [ticket] = await addPeople(userId, [await getParticipantTicket(userId, ticketID)]);

    if (ticket.details?.monetary === false || ticket.type === "favor") {
        const error = new Error("Wallet passes are only available for payment Shakes.");
        error.status = 422;
        throw error;
    }

    const paymentLink = getPaymentLink(ticket);
    if (typeof paymentLink !== "string" || !paymentLink.trim()) {
        const error = new Error("This Shake has no payment link.");
        error.status = 422;
        throw error;
    }

    const passJson = buildPassJson(ticket, walletConfig);

    // The packaging function will return the signed .pkpass bytes.
    if (typeof packagePass !== "function") {
        throw new Error("Wallet packaging is not configured.");
    }

    return await packagePass(passJson);
}


function packagePass(passJson, assets, certificates) {
    // apple dev provides signing tool
    const pass = new PKPass( // packaging the asset like artowrk with the pass file
        {
            ...assets,
            "pass.json": Buffer.from(JSON.stringify(passJson)),
        },
        certificates
    );
    return pass.getAsBuffer();
}

// The signing files and pass images don't change while the server runs, so they are
// read once (a failed load is retried on the next request).
let walletOptions;
function getWalletOptions() {
    walletOptions ??= loadWalletOptions().catch((error) => {
        walletOptions = undefined;
        throw error;
    });
    return walletOptions;
}

async function loadWalletOptions() {
    const required = [
        "WALLET_PASS_TYPE_IDENTIFIER",
        "WALLET_TEAM_IDENTIFIER",
        "WALLET_SIGNER_CERT_PATH",
        "WALLET_SIGNER_KEY_PATH",
        "WALLET_WWDR_CERT_PATH",
        "WALLET_SIGNER_KEY_PASSPHRASE",
    ];

    if (required.some((name) => !process.env[name])) {
        const error = new Error("Wallet signing is not configured.");
        error.code = "WALLET_NOT_CONFIGURED";
        throw error;
    }

    let signerCert, signerKey, wwdr;

    try {
        [signerCert, signerKey, wwdr] = await Promise.all([
            readFile(process.env.WALLET_SIGNER_CERT_PATH),
            readFile(process.env.WALLET_SIGNER_KEY_PATH),
            readFile(process.env.WALLET_WWDR_CERT_PATH),
        ]);
    } catch {
        const error = new Error("Wallet signing files are unavailable.");
        error.code = "WALLET_NOT_CONFIGURED";
        throw error;
    }

    const assetNames = [
        "icon.png", "icon@2x.png", "icon@3x.png",
        "logo.png", "logo@2x.png", "logo@3x.png",
        "strip.png", "strip@2x.png", "strip@3x.png",
    ];

    const assets = Object.fromEntries(
        await Promise.all(
            assetNames.map(async (name) => [
                name,
                await readFile(
                    path.join(__dirname, "../assets/wallet", name)
                ),
            ])
        )
    );

    const certificates = {
        signerCert,
        signerKey,
        wwdr,
        signerKeyPassphrase: process.env.WALLET_SIGNER_KEY_PASSPHRASE,
    };

    return {
        walletConfig: {
            passTypeIdentifier: process.env.WALLET_PASS_TYPE_IDENTIFIER,
            teamIdentifier: process.env.WALLET_TEAM_IDENTIFIER,
        },
        packagePass: (passJson) =>
            packagePass(passJson, assets, certificates),
    };
}
module.exports = { buildPassJson, generateTicketPass, packagePass, getWalletOptions, getPassIdentity };

//buildpass json  func
// create ticket needs to save payment details
// generateTicketPass(userId,ticketId) func needs to gennerate nad sign
// add the route for it --> after tutorial




