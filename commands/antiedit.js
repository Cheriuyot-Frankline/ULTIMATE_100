/**
 * ULTIMATE_100 - WhatsApp Bot
 * Antiedit Manager & Edit Tracker
 */

const fs = require('fs');
const path = require('path');
const isOwnerOrSudo = require('../lib/isOwner');
const settings = require('../settings');

const messageStore = new Map();
const MAX_STORED_MESSAGES = 500;
const CONFIG_PATH = path.join(__dirname, '../data/antiedit.json');
const CARD_MAX_CHARS = 34;

function splitToken(token, maxChars = CARD_MAX_CHARS) {
    if (token.length <= maxChars) return [token];
    const parts = [];
    for (let i = 0; i < token.length; i += maxChars) {
        parts.push(token.slice(i, i + maxChars));
    }
    return parts;
}

function wrapCardLine(line, maxChars = CARD_MAX_CHARS) {
    const raw = String(line ?? '');
    if (!raw.trim()) return ['┃'];

    const words = raw.trim().split(/\s+/);
    const out = [];
    let current = '';

    for (const word of words) {
        for (const chunk of splitToken(word, maxChars)) {
            if (!current) {
                current = chunk;
            } else if (`${current} ${chunk}`.length <= maxChars) {
                current = `${current} ${chunk}`;
            } else {
                out.push(`┃ ${current}`);
                current = chunk;
            }
        }
    }

    if (current) out.push(`┃ ${current}`);
    return out;
}

function formatCardMessage(titleLines) {
    const body = titleLines.flatMap(line => wrapCardLine(line, CARD_MAX_CHARS)).join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${body}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

function loadAntieditConfig() {
    try {
        if (!fs.existsSync(CONFIG_PATH)) return { enabled: false };
        return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    } catch {
        return { enabled: false };
    }
}

function saveAntieditConfig(config) {
    try {
        const dir = path.dirname(CONFIG_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
    } catch (err) {
        console.error('[ANTIEDIT] Config save error:', err);
    }
}

function extractDigits(jidOrNum = '') {
    return String(jidOrNum).split(':')[0].split('@')[0].replace(/\D/g, '');
}

function normalizeJid(jid = '') {
    if (!jid) return '';
    const clean = String(jid).split(':')[0];
    if (clean.includes('@')) return clean;
    const digits = extractDigits(clean);
    return digits ? `${digits}@s.whatsapp.net` : '';
}

function getBotOwnerJid(sock) {
    const raw = sock?.user?.id || settings.ownerNumber || '';
    const digits = extractDigits(raw);
    return digits.length >= 8 ? `${digits}@s.whatsapp.net` : '';
}

function isSelfOrBot(sock, msgOrJid, fromMeFlag = false) {
    if (fromMeFlag) return true;

    const candidateDigits = extractDigits(
        typeof msgOrJid === 'string'
            ? msgOrJid
            : msgOrJid?.key?.participant || msgOrJid?.key?.remoteJid || ''
    );

    if (!candidateDigits) return false;

    const botDigits = extractDigits(sock?.user?.id || '');
    const botLidDigits = extractDigits(sock?.user?.lid || '');
    const ownerDigits = extractDigits(settings.ownerNumber || '');

    return (
        (botDigits && candidateDigits === botDigits) ||
        (botLidDigits && candidateDigits === botLidDigits) ||
        (ownerDigits && candidateDigits === ownerDigits)
    );
}

function unwrap(message) {
    let current = message;
    let guard = 0;
    while (current && guard < 10) {
        guard += 1;
        const next =
            current.ephemeralMessage?.message ||
            current.viewOnceMessage?.message ||
            current.viewOnceMessageV2?.message ||
            current.viewOnceMessageV2Extension?.message ||
            current.documentWithCaptionMessage?.message;
        if (!next) break;
        current = next;
    }
    return current || {};
}

function extractTextContent(rawMessage) {
    const msgContent = unwrap(rawMessage);
    return (
        msgContent.conversation ||
        msgContent.extendedTextMessage?.text ||
        msgContent.imageMessage?.caption ||
        msgContent.videoMessage?.caption ||
        msgContent.documentMessage?.caption ||
        ''
    );
}

function extractEditedText(updateMsg) {
    if (!updateMsg) return '';
    const editedPayload =
        updateMsg.editedMessage?.message ||
        updateMsg.protocolMessage?.editedMessage ||
        updateMsg;
    return extractTextContent(editedPayload);
}

function isCommandText(text = '') {
    const trimmed = String(text).trim();
    if (!trimmed) return false;
    return /^[./!#?~][a-zA-Z0-9_-]+/.test(trimmed);
}

// Command Handler (.antiedit on / off)
async function handleAntieditCommand(sock, chatId, message, match) {
    try {
        const senderId = message.key.participant || message.key.remoteJid;
        const isOwner = Boolean(message.key.fromMe) || (await isOwnerOrSudo(senderId, sock, chatId));

        if (!isOwner) {
            const errCard = formatCardMessage([
                '❌ *Access Denied*',
                '⚠️ Only the bot owner can use this command.'
            ]);
            return sock.sendMessage(chatId, { text: errCard }, { quoted: message });
        }

        const config = loadAntieditConfig();
        const action = (match || '').trim().toLowerCase();

        if (!action) {
            const statusCard = formatCardMessage([
                '✏️ *Antiedit Manager*',
                `• *Status:* ${config.enabled ? 'Enabled ✅' : 'Disabled ❌'}`,
                '┣━━━━━━━━━━━━━━━━━━━┫',
                '• `.antiedit on` - Enable',
                '• `.antiedit off` - Disable'
            ]);
            return sock.sendMessage(chatId, { text: statusCard }, { quoted: message });
        }

        if (action === 'on' || action === 'enable') {
            config.enabled = true;
        } else if (action === 'off' || action === 'disable') {
            config.enabled = false;
        } else {
            const invalidCard = formatCardMessage([
                '❌ *Invalid Option*',
                '⚠️ Use `.antiedit on` or `.antiedit off`'
            ]);
            return sock.sendMessage(chatId, { text: invalidCard }, { quoted: message });
        }

        saveAntieditConfig(config);

        const successCard = formatCardMessage([
            '✏️ *Antiedit Updated*',
            `• *Status:* ${config.enabled ? 'Enabled ✅' : 'Disabled ❌'}`
        ]);
        return sock.sendMessage(chatId, { text: successCard }, { quoted: message });
    } catch (err) {
        console.error('[ANTIEDIT] Command error:', err);
    }
}

// Store incoming messages from other users (skipping own messages and commands)
async function storeEditableMessage(sock, message) {
    try {
        const config = loadAntieditConfig();
        if (!config.enabled) return;
        if (!message?.key?.id || !message?.message) return;
        if (message.message.protocolMessage) return;

        if (isSelfOrBot(sock, message, Boolean(message.key.fromMe))) return;

        const text = extractTextContent(message.message);
        if (!text || isCommandText(text)) return;

        const messageId = message.key.id;
        const remoteJid = message.key.remoteJid || '';
        const isGroup = remoteJid.endsWith('@g.us');
        const senderRaw = isGroup
            ? (message.key.participant || message.participant || '')
            : remoteJid;
        const sender = normalizeJid(senderRaw) || senderRaw;

        messageStore.set(messageId, {
            text,
            sender,
            chatJid: remoteJid,
            group: isGroup ? remoteJid : null,
            timestamp: new Date().toISOString()
        });

        while (messageStore.size > MAX_STORED_MESSAGES) {
            const oldestKey = messageStore.keys().next().value;
            messageStore.delete(oldestKey);
        }
    } catch (err) {
        console.error('[ANTIEDIT] storeEditableMessage error:', err);
    }
}

// Handle message edits & send report to bot/owner DM
async function handleMessageEdit(sock, editUpdate) {
    try {
        const config = loadAntieditConfig();
        if (!config.enabled) return;

        const item = Array.isArray(editUpdate) ? editUpdate[0] : editUpdate;
        const updates = Array.isArray(editUpdate) ? editUpdate : [editUpdate];

        for (const upd of updates) {
            if (!upd?.key?.id) continue;
            if (isSelfOrBot(sock, upd, Boolean(upd?.key?.fromMe))) continue;

            const messageId = upd.key.id;
            const previous = messageStore.get(messageId);
            if (!previous) continue;

            const newText = extractEditedText(upd.update?.message);
            if (!newText || isCommandText(newText) || previous.text === newText) continue;

            const rawEditor =
                upd.key?.participant ||
                upd.participant ||
                previous.sender;

            if (isSelfOrBot(sock, rawEditor, false)) continue;

            const dest = getBotOwnerJid(sock);
            if (!dest) continue;

            const senderJid = normalizeJid(previous.sender) || previous.sender;
            const editorJid = normalizeJid(rawEditor) || rawEditor;
            const senderLabel = extractDigits(senderJid) || 'unknown';
            const editorLabel = extractDigits(editorJid) || 'unknown';

            let chatLabel = 'Private Chat';
            if (previous.group) {
                try {
                    const metadata = await sock.groupMetadata(previous.group);
                    chatLabel = metadata.subject || 'Group Chat';
                } catch {
                    chatLabel = 'Group Chat';
                }
            }

            const time = new Date().toLocaleString('en-US', {
                timeZone: 'Africa/Nairobi',
                hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit',
                day: '2-digit', month: '2-digit', year: 'numeric'
            });

            const reportLines = [
                '✏️ *Antiedit Report*',
                `• *Sender:* @${senderLabel}`,
                `• *Edited By:* @${editorLabel}`,
                `• *Chat/Group:* ${chatLabel}`,
                `• *Time:* ${time}`,
                '┣━━━━━━━━━━━━━━━━━━━┫',
                '• *Before:*',
                previous.text,
                '',
                '• *After:*',
                newText
            ];

            const mentions = [...new Set([senderJid, editorJid].filter(Boolean))];

            await sock.sendMessage(dest, {
                text: formatCardMessage(reportLines),
                mentions
            });

            messageStore.set(messageId, { ...previous, text: newText });
        }
    } catch (err) {
        console.error('[ANTIEDIT] handleMessageEdit error:', err);
    }
}

module.exports = {
    handleAntieditCommand,
    handleMessageEdit,
    storeEditableMessage
};