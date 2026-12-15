/**
 * ULTIMATE_100 - WhatsApp Bot
 * Antidelete Manager & Media Recovery
 */

const fs = require('fs');
const path = require('path');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { writeFile } = require('fs/promises');
const isOwnerOrSudo = require('../lib/isOwner');
const settings = require('../settings');

const messageStore = new Map();
const MAX_STORED_MESSAGES = 500;
const CONFIG_PATH = path.join(__dirname, '../data/antidelete.json');
const TEMP_MEDIA_DIR = path.join(__dirname, '../tmp');

if (!fs.existsSync(TEMP_MEDIA_DIR)) {
    fs.mkdirSync(TEMP_MEDIA_DIR, { recursive: true });
}

function formatCardMessage(titleLines) {
    const content = titleLines.map(line => `┃ ${line}`).join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

const getFolderSizeInMB = (folderPath) => {
    try {
        const files = fs.readdirSync(folderPath);
        let totalSize = 0;

        for (const file of files) {
            const filePath = path.join(folderPath, file);
            if (fs.statSync(filePath).isFile()) {
                totalSize += fs.statSync(filePath).size;
            }
        }

        return totalSize / (1024 * 1024);
    } catch {
        return 0;
    }
};

const cleanTempFolderIfLarge = () => {
    try {
        const sizeMB = getFolderSizeInMB(TEMP_MEDIA_DIR);
        if (sizeMB > 200) {
            const files = fs.readdirSync(TEMP_MEDIA_DIR);
            for (const file of files) {
                const filePath = path.join(TEMP_MEDIA_DIR, file);
                try { fs.unlinkSync(filePath); } catch {}
            }
        }
    } catch {}
};

setInterval(cleanTempFolderIfLarge, 60 * 1000);

function loadAntideleteConfig() {
    try {
        if (!fs.existsSync(CONFIG_PATH)) return { enabled: false };
        return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    } catch {
        return { enabled: false };
    }
}

function saveAntideleteConfig(config) {
    try {
        const dir = path.dirname(CONFIG_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
    } catch (err) {
        console.error('[ANTIDELETE] Config save error:', err);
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

function extractTextContent(msgContent = {}) {
    return (
        msgContent.conversation ||
        msgContent.extendedTextMessage?.text ||
        msgContent.imageMessage?.caption ||
        msgContent.videoMessage?.caption ||
        msgContent.documentMessage?.caption ||
        ''
    );
}

function isCommandText(text = '') {
    const trimmed = String(text).trim();
    if (!trimmed) return false;
    // Matches prefixed bot commands like .save, /vv, !antidelete, etc.
    return /^[./!#?~][a-zA-Z0-9_-]+/.test(trimmed);
}

// Command Handler
async function handleAntideleteCommand(sock, chatId, message, match) {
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

        const config = loadAntideleteConfig();
        const action = (match || '').trim().toLowerCase();

        if (!action) {
            const statusCard = formatCardMessage([
                '🛡️ *Antidelete Manager*',
                `• *Status:* ${config.enabled ? 'Enabled ✅' : 'Disabled ❌'}`,
                '┣━━━━━━━━━━━━━━━━━━━┫',
                '• `.antidelete on` - Enable',
                '• `.antidelete off` - Disable'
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
                '⚠️ Use `.antidelete on` or `.antidelete off`'
            ]);
            return sock.sendMessage(chatId, { text: invalidCard }, { quoted: message });
        }

        saveAntideleteConfig(config);

        const successCard = formatCardMessage([
            '🛡️ *Antidelete Updated*',
            `• *Status:* ${config.enabled ? 'Enabled ✅' : 'Disabled ❌'}`
        ]);
        return sock.sendMessage(chatId, { text: successCard }, { quoted: message });
    } catch (err) {
        console.error('[ANTIDELETE] Command error:', err);
    }
}

async function downloadAndSaveMedia(mediaMessage, type, messageId) {
    try {
        if (!mediaMessage || !mediaMessage.mediaKey) {
            console.warn(`[ANTIDELETE] Missing mediaKey for ${type} message.`);
            return '';
        }

        const stream = await downloadContentFromMessage(mediaMessage, type);
        const chunks = [];

        for await (const chunk of stream) {
            if (chunk && chunk.length) {
                chunks.push(Buffer.from(chunk));
            }
        }

        if (chunks.length === 0) return '';

        const buffer = Buffer.concat(chunks);
        let ext = 'jpg';
        if (type === 'video') ext = 'mp4';
        else if (type === 'sticker') ext = 'webp';
        else if (type === 'audio') ext = mediaMessage.mimetype?.includes('ogg') ? 'ogg' : 'mp3';

        const mediaPath = path.join(TEMP_MEDIA_DIR, `${messageId}.${ext}`);
        await writeFile(mediaPath, buffer);
        return mediaPath;
    } catch (err) {
        console.error(`[ANTIDELETE] Failed to download ${type}:`, err.message);
        return '';
    }
}

// Store incoming messages from other users (skipping own messages and commands)
async function storeMessage(sock, message) {
    try {
        const config = loadAntideleteConfig();
        if (!config.enabled) return;
        if (!message?.key?.id || !message?.message) return;
        if (message.message.protocolMessage) return;

        // Do not track your own messages or bot commands
        if (isSelfOrBot(sock, message, Boolean(message.key.fromMe))) return;

        const rawText = extractTextContent(message.message);
        if (isCommandText(rawText)) return;

        const messageId = message.key.id;
        const remoteJid = message.key.remoteJid || '';
        const isGroup = remoteJid.endsWith('@g.us');
        const senderRaw = isGroup
            ? (message.key.participant || message.participant || '')
            : remoteJid;
        const sender = normalizeJid(senderRaw) || senderRaw;

        let content = rawText;
        let mediaType = '';
        let isViewOnce = false;

        const viewOnceContainer =
            message.message?.viewOnceMessageV2?.message ||
            message.message?.viewOnceMessage?.message ||
            message.message?.viewOnceMessageV2Extension?.message;
        const targetMediaObj = viewOnceContainer || message.message;

        if (viewOnceContainer) isViewOnce = true;

        let rawMediaMessage = null;

        if (targetMediaObj?.imageMessage) {
            mediaType = 'image';
            content = targetMediaObj.imageMessage.caption || '';
            rawMediaMessage = targetMediaObj.imageMessage;
        } else if (targetMediaObj?.videoMessage) {
            mediaType = 'video';
            content = targetMediaObj.videoMessage.caption || '';
            rawMediaMessage = targetMediaObj.videoMessage;
        } else if (targetMediaObj?.stickerMessage) {
            mediaType = 'sticker';
            rawMediaMessage = targetMediaObj.stickerMessage;
        } else if (targetMediaObj?.audioMessage) {
            mediaType = 'audio';
            rawMediaMessage = targetMediaObj.audioMessage;
        }

        messageStore.set(messageId, {
            content,
            mediaType,
            rawMediaMessage,
            sender,
            chatJid: remoteJid,
            group: isGroup ? remoteJid : null,
            timestamp: new Date().toISOString()
        });

        while (messageStore.size > MAX_STORED_MESSAGES) {
            const oldestKey = messageStore.keys().next().value;
            messageStore.delete(oldestKey);
        }

        if (isViewOnce && mediaType && rawMediaMessage) {
            try {
                const mediaPath = await downloadAndSaveMedia(rawMediaMessage, mediaType, messageId);
                const dest = getBotOwnerJid(sock);
                if (dest && mediaPath && fs.existsSync(mediaPath)) {
                    const senderDigits = extractDigits(sender) || 'unknown';
                    const mentionJid = normalizeJid(sender);
                    const mediaOptions = {
                        caption: formatCardMessage([
                            '👁️ *Anti-ViewOnce Captured*',
                            `• *Sender:* @${senderDigits}`
                        ]),
                        mentions: mentionJid ? [mentionJid] : []
                    };
                    if (mediaType === 'image') {
                        await sock.sendMessage(dest, { image: { url: mediaPath }, ...mediaOptions });
                    } else if (mediaType === 'video') {
                        await sock.sendMessage(dest, { video: { url: mediaPath }, ...mediaOptions });
                    }
                    try { fs.unlinkSync(mediaPath); } catch {}
                }
            } catch (e) {
                console.error('[ANTIDELETE] ViewOnce error:', e);
            }
        }
    } catch (err) {
        console.error('[ANTIDELETE] storeMessage error:', err);
    }
}

// Handle message deletion & recovery report
async function handleMessageRevocation(sock, revocationMessage) {
    try {
        const config = loadAntideleteConfig();
        if (!config.enabled) return;

        const proto = revocationMessage?.message?.protocolMessage;
        const messageId = proto?.key?.id;
        if (!messageId) return;

        const original = messageStore.get(messageId);
        if (!original) return;

        // Ignore deletions triggered by you / the bot
        if (isSelfOrBot(sock, revocationMessage, Boolean(revocationMessage?.key?.fromMe))) {
            messageStore.delete(messageId);
            return;
        }

        const rawDeleter =
            revocationMessage.participant ||
            revocationMessage.key?.participant ||
            proto?.key?.participant ||
            revocationMessage.key?.remoteJid ||
            original.sender;

        if (isSelfOrBot(sock, rawDeleter, false)) {
            messageStore.delete(messageId);
            return;
        }

        const dest = getBotOwnerJid(sock);
        if (!dest) return;

        const senderJid = normalizeJid(original.sender) || original.sender;
        const deleterJid = normalizeJid(rawDeleter) || rawDeleter;
        const senderLabel = extractDigits(senderJid) || 'unknown';
        const deleterLabel = extractDigits(deleterJid) || 'unknown';

        const deletedByOtherAdmin =
            Boolean(original.group) &&
            extractDigits(deleterJid) &&
            extractDigits(senderJid) &&
            extractDigits(deleterJid) !== extractDigits(senderJid);

        let groupName = 'Private Chat';
        if (original.group) {
            try {
                const metadata = await sock.groupMetadata(original.group);
                groupName = metadata.subject || 'Group Chat';
            } catch {
                groupName = 'Group Chat';
            }
        }

        const time = new Date().toLocaleString('en-US', {
            timeZone: 'Africa/Nairobi',
            hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit',
            day: '2-digit', month: '2-digit', year: 'numeric'
        });

        const reportLines = [
            '🗑️ *Antidelete Report*',
            `• *Sender:* @${senderLabel}`,
            deletedByOtherAdmin
                ? `• *Deleted By:* @${deleterLabel} (Admin/Mod)`
                : `• *Deleted By:* @${deleterLabel}`,
            `• *Chat/Group:* ${groupName}`,
            `• *Time:* ${time}`,
            '┣━━━━━━━━━━━━━━━━━━━┫'
        ];

        if (original.content) {
            reportLines.push('• *Message:*', original.content);
        } else {
            reportLines.push('• *Message:* [Media Attachment]');
        }

        const mentions = [...new Set([senderJid, deleterJid].filter(Boolean))];

        await sock.sendMessage(dest, {
            text: formatCardMessage(reportLines),
            mentions
        });

        let mediaPath = '';
        if (original.mediaType && original.rawMediaMessage) {
            mediaPath = await downloadAndSaveMedia(original.rawMediaMessage, original.mediaType, messageId);
        }

        if (original.mediaType && mediaPath && fs.existsSync(mediaPath)) {
            const mediaOptions = {
                caption: formatCardMessage([
                    `📦 *Deleted Media (${original.mediaType.toUpperCase()})*`,
                    `• *Sender:* @${senderLabel}`
                ]),
                mentions: senderJid ? [senderJid] : []
            };

            try {
                switch (original.mediaType) {
                    case 'image':
                        await sock.sendMessage(dest, { image: { url: mediaPath }, ...mediaOptions });
                        break;
                    case 'sticker':
                        await sock.sendMessage(dest, { sticker: { url: mediaPath }, ...mediaOptions });
                        break;
                    case 'video':
                        await sock.sendMessage(dest, { video: { url: mediaPath }, ...mediaOptions });
                        break;
                    case 'audio':
                        await sock.sendMessage(dest, {
                            audio: { url: mediaPath },
                            mimetype: 'audio/mpeg',
                            ptt: false,
                            ...mediaOptions
                        });
                        break;
                }
            } catch (err) {
                console.error('[ANTIDELETE] Error sending recovered media:', err);
            }

            try { fs.unlinkSync(mediaPath); } catch {}
        }

        messageStore.delete(messageId);
    } catch (err) {
        console.error('[ANTIDELETE] handleMessageRevocation error:', err);
    }
}

module.exports = {
    handleAntideleteCommand,
    handleMessageRevocation,
    storeMessage
};
