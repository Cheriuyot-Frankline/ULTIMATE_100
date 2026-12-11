/**
 * - ULTIMATE_100 - WhatsApp Bot
 * - Anticall Protection Module
 */

const fs = require('fs');
const path = require('path');
const isOwnerOrSudo = require('../lib/isOwner');

const DATA_DIR = path.join(__dirname, '..', 'data');
const ANTICALL_PATH = path.join(DATA_DIR, 'anticall.json');
const RESET_TIME = 24 * 60 * 60 * 1000;

let writeQueue = Promise.resolve();

// ==========================================
// UI CARD FORMATTER
// ==========================================

function formatCardMessage(titleLines) {
    const normalized = titleLines.map(line => (line ? `┃ ${line}` : '┃'));
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${normalized.join('\n')}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

// ==========================================
// STATE & ATTEMPT PERSISTENCE (anticall.json)
// ==========================================

function pruneExpiredAttempts(attemptsObj, now = Date.now()) {
    const cleaned = {};
    if (!attemptsObj || typeof attemptsObj !== 'object') {
        return cleaned;
    }

    for (const [jid, entry] of Object.entries(attemptsObj)) {
        if (!entry || typeof entry !== 'object') continue;
        const count = Number(entry.count) || 0;
        const firstAttempt = Number(entry.firstAttempt) || 0;

        if (count > 0 && firstAttempt > 0 && now - firstAttempt <= RESET_TIME) {
            cleaned[jid] = { count, firstAttempt };
        }
    }

    return cleaned;
}

function readState() {
    try {
        if (!fs.existsSync(ANTICALL_PATH)) {
            return { enabled: false, attempts: {} };
        }

        const raw = JSON.parse(fs.readFileSync(ANTICALL_PATH, 'utf8') || '{}');
        const attempts = pruneExpiredAttempts(raw.attempts);

        return {
            enabled: raw.enabled === true,
            attempts
        };
    } catch (err) {
        console.error('[ANTICALL] State error:', err.message);
        return { enabled: false, attempts: {} };
    }
}

function saveState(nextState) {
    const payload = {
        enabled: Boolean(nextState.enabled),
        attempts: pruneExpiredAttempts(nextState.attempts)
    };

    writeQueue = writeQueue.catch(() => {}).then(async () => {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
        await fs.promises.writeFile(
            ANTICALL_PATH,
            JSON.stringify(payload, null, 2),
            'utf8'
        );
    });

    return writeQueue;
}

// ==========================================
// ANTICALL COMMAND
// ==========================================

async function anticallCommand(sock, chatId, message, args) {
    const senderId = message?.key?.participant || message?.key?.remoteJid;
    const isOwner = await isOwnerOrSudo(senderId, sock, chatId);

    if (!message?.key?.fromMe && !isOwner) {
        return sock.sendMessage(
            chatId,
            {
                text: formatCardMessage([
                    '❌ *Access Denied*',
                    '⚠️ Only the bot owner can use this command.'
                ])
            },
            { quoted: message }
        );
    }

    const state = readState();

    const rawArgs = Array.isArray(args)
        ? args.join(' ')
        : (args || '');

    const sub = rawArgs.trim().toLowerCase();

    if (sub !== 'on' && sub !== 'off') {
        const statusText = state.enabled
            ? '🟢 Enabled'
            : '🔴 Disabled';

        return sock.sendMessage(
            chatId,
            {
                text: formatCardMessage([
                    '📵 *Anticall Protection Settings*',
                    `📌 *Status:* ${statusText}`,
                    '🛡️ *Policy:* 3 warnings, then auto-block (24h window)',
                    '',
                    '💡 *Usage:*',
                    '• `.anticall on`',
                    '• `.anticall off`'
                ])
            },
            { quoted: message }
        );
    }

    const enable = sub === 'on';

    try {
        await saveState({
            enabled: enable,
            attempts: state.attempts
        });
    } catch (err) {
        console.error('[ANTICALL] Write error:', err.message);
        return sock.sendMessage(
            chatId,
            {
                text: formatCardMessage([
                    '❌ *System Error*',
                    '⚠️ Failed to update anticall settings.'
                ])
            },
            { quoted: message }
        );
    }

    return sock.sendMessage(
        chatId,
        {
            text: formatCardMessage([
                enable
                    ? '✅ *Anticall Enabled*'
                    : '🛑 *Anticall Disabled*',
                enable
                    ? '🛡️ Incoming calls are rejected; 3 attempts trigger auto-block.'
                    : '⚠️ Call protection is deactivated.'
            ])
        },
        { quoted: message }
    );
}

// ==========================================
// INCOMING CALL HANDLER
// ==========================================

function registerAnticallHandler(sock) {
    if (!sock || !sock.ev) {
        throw new Error('[ANTICALL] Invalid WhatsApp socket.');
    }

    if (sock.__ultimate100AnticallRegistered) {
        console.log('[ANTICALL] Handler already registered.');
        return;
    }

    sock.__ultimate100AnticallRegistered = true;

    const seenCallIds = new Set();

    const warnings = [
        formatCardMessage([
            '⚠️ *ANTICALL WARNING*',
            '',
            'Your call was rejected because Anticall protection is enabled.',
            'Please do not call this WhatsApp account; send a text instead.',
            '',
            '📊 *Attempt:* 1/3'
        ]),

        formatCardMessage([
            '🚨 *ANTICALL FINAL NOTICE*',
            '',
            'You called repeatedly despite the previous warning.',
            'Your next call will result in your number being blocked.',
            '',
            '📊 *Attempt:* 2/3'
        ]),

        formatCardMessage([
            '⛔ *ANTICALL BLOCK NOTICE*',
            '',
            'You reached the maximum number of permitted call attempts.',
            'Your number is now being blocked by Anticall protection.',
            '',
            '📊 *Attempt:* 3/3'
        ])
    ];

    sock.ev.on('call', async (calls) => {
        try {
            const state = readState();
            if (!state.enabled) return;

            let stateDirty = false;

            for (const call of calls || []) {
                if (call.status && call.status !== 'offer') continue;

                if (call.id) {
                    if (seenCallIds.has(call.id)) continue;
                    seenCallIds.add(call.id);
                    const idTimer = setTimeout(() => seenCallIds.delete(call.id), 60000);
                    idTimer.unref?.();
                }

                const callerJid =
                    call.from ||
                    call.peerJid ||
                    call.chatId;

                if (!callerJid) continue;

                // Reject the call.
                try {
                    if (typeof sock.rejectCall === 'function' && call.id) {
                        await sock.rejectCall(call.id, callerJid);
                    } else if (typeof sock.sendCallOfferAck === 'function' && call.id) {
                        await sock.sendCallOfferAck(call.id, callerJid, 'reject');
                    }
                } catch (err) {
                    console.error('[ANTICALL] Rejection error:', err.message);
                }

                // Update caller's attempt history in anticall.json state.
                const now = Date.now();
                let record = state.attempts[callerJid];

                if (!record || now - record.firstAttempt > RESET_TIME) {
                    record = {
                        count: 0,
                        firstAttempt: now
                    };
                }

                record.count += 1;
                state.attempts[callerJid] = record;
                stateDirty = true;

                const attempt = Math.min(record.count, 3);

                try {
                    await sock.sendMessage(callerJid, {
                        text: warnings[attempt - 1]
                    });
                } catch (err) {
                    console.error('[ANTICALL] Warning error:', err.message);
                }

                console.log(`[ANTICALL] ${callerJid}: attempt ${attempt}/3`);

                if (record.count >= 3) {
                    try {
                        if (typeof sock.updateBlockStatus === 'function') {
                            await sock.updateBlockStatus(callerJid, 'block');
                            console.log(`[ANTICALL] ${callerJid} blocked after 3 attempts.`);
                        } else {
                            console.warn('[ANTICALL] sock.updateBlockStatus is unavailable on this socket.');
                        }
                    } catch (err) {
                        console.error('[ANTICALL] Blocking error:', err.message);
                    }

                    delete state.attempts[callerJid];
                }
            }

            if (stateDirty) {
                await saveState(state);
            }
        } catch (err) {
            console.error('[ANTICALL] Event error:', err.message);
        }
    });
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    anticallCommand,
    registerAnticallHandler,
    readState,
    saveState
};