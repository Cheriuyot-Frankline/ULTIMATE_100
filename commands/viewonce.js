/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Save Command - Stealth media & view-once saver with caching and error forwarding
 */

const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const settings = require('../settings');

const VIEW_ONCE_CACHE = new Map();
const MAX_CACHE_SIZE = 150;

function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

function ownerJid(sock) {
    const raw = settings.ownerNumber || sock?.user?.id || '';
    const num = String(raw).split(':')[0].split('@')[0].replace(/\D/g, '');
    return num.length >= 8 ? `${num}@s.whatsapp.net` : null;
}

// Deep unwrap for Ephemeral, View Once, and nested containers
function unwrap(message) {
    let current = message;
    let guard = 0;

    while (current && guard < 12) {
        guard += 1;
        const next =
            current.ephemeralMessage?.message ||
            current.viewOnceMessage?.message ||
            current.viewOnceMessageV2?.message ||
            current.viewOnceMessageV2Extension?.message ||
            current.associatedChildMessage?.message ||
            current.documentWithCaptionMessage?.message;

        if (!next) break;
        current = next;
    }

    return current || null;
}

function extractMedia(rawOrUnwrapped) {
    const content = unwrap(rawOrUnwrapped);
    if (!content) return null;

    if (content.imageMessage) return { type: 'image', media: content.imageMessage };
    if (content.videoMessage) return { type: 'video', media: content.videoMessage };
    if (content.audioMessage) return { type: 'audio', media: content.audioMessage };
    if (content.documentMessage) return { type: 'document', media: content.documentMessage };
    if (content.stickerMessage) return { type: 'sticker', media: content.stickerMessage };

    return null;
}

function findContextInfo(msg) {
    const m = unwrap(msg);
    if (!m) return null;

    return (
        m.extendedTextMessage?.contextInfo ||
        m.imageMessage?.contextInfo ||
        m.videoMessage?.contextInfo ||
        m.audioMessage?.contextInfo ||
        m.documentMessage?.contextInfo ||
        m.stickerMessage?.contextInfo ||
        null
    );
}

/**
 * Cache incoming view-once or media messages by ID so they can be retrieved on command.
 * Call on every incoming message in messages.upsert.
 */
function cacheViewOnce(message) {
    try {
        const mekId = message?.key?.id;
        if (!mekId || !message?.message) return;

        const found = extractMedia(message.message);
        if (found) {
            VIEW_ONCE_CACHE.set(mekId, message.message);
            if (VIEW_ONCE_CACHE.size > MAX_CACHE_SIZE) {
                const firstKey = VIEW_ONCE_CACHE.keys().next().value;
                VIEW_ONCE_CACHE.delete(firstKey);
            }
        }
    } catch {
        // Ignore cache ingestion errors
    }
}

async function downloadBuffer(mediaObj, type) {
    const stream = await downloadContentFromMessage(mediaObj, type);
    const chunks = [];
    for await (const chunk of stream) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
}

async function saveCommand(sock, chatId, message) {
    // Stealth feature: Instantly delete your .save message from the chat
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const dest = ownerJid(sock);

    try {
        const rawMsg = message.message;
        const ctx = findContextInfo(rawMsg);
        const quoted = ctx?.quotedMessage;
        const quotedId = ctx?.stanzaId;

        // Prioritize cached message by stanzaId (crucial for view-once messages)
        const cachedTarget = quotedId ? VIEW_ONCE_CACHE.get(quotedId) : null;
        const extracted =
            extractMedia(cachedTarget) ||
            extractMedia(quoted) ||
            extractMedia(rawMsg);

        if (!extracted) {
            const errorMsg = formatCardMessage([
                '┃ ❌ *Invalid or Expired Media!*',
                '┃ 💡 *Reply to a cached view-once or media item with .save*'
            ]);
            await sock.sendMessage(chatId, { text: errorMsg });
            return;
        }

        const targetJid = dest || chatId;
        const { type, media } = extracted;
        const buffer = await downloadBuffer(media, type);

        if (type === 'image') {
            const captionText = media.caption
                ? `┃ 📝 *Caption:* ${media.caption}`
                : '┃ 📷 *Media Saved Successfully*';
            const cardCaption = formatCardMessage([
                '┃ 💾 *Saved Media Retrieved*',
                captionText
            ]);

            await sock.sendMessage(targetJid, {
                image: buffer,
                fileName: 'media.jpg',
                caption: cardCaption
            });
        } else if (type === 'video') {
            const captionText = media.caption
                ? `┃ 📝 *Caption:* ${media.caption}`
                : '┃ 📹 *Video Saved Successfully*';
            const cardCaption = formatCardMessage([
                '┃ 💾 *Saved Media Retrieved*',
                captionText
            ]);

            await sock.sendMessage(targetJid, {
                video: buffer,
                fileName: 'media.mp4',
                mimetype: media.mimetype || 'video/mp4',
                caption: cardCaption
            });
        } else if (type === 'audio') {
            await sock.sendMessage(targetJid, {
                audio: buffer,
                mimetype: media.mimetype || 'audio/ogg; codecs=opus',
                ptt: Boolean(media.ptt)
            });
        } else if (type === 'document') {
            await sock.sendMessage(targetJid, {
                document: buffer,
                mimetype: media.mimetype || 'application/octet-stream',
                fileName: media.fileName || 'saved_document',
                caption: media.caption || ''
            });
        } else if (type === 'sticker') {
            await sock.sendMessage(targetJid, { sticker: buffer });
        }
    } catch (error) {
        console.error('Error in save command:', error);

        if (dest) {
            const errorReport = formatCardMessage([
                '┃ ❌ *Save Command Error!*',
                `┃ ⚠️ *Details:* ${error.message || 'Unknown error during media download.'}`
            ]);
            await sock.sendMessage(dest, { text: errorReport }).catch(console.error);
        }
    }
}

module.exports = saveCommand;
module.exports.cacheViewOnce = cacheViewOnce;