/**
 * - ULTIMATE_100 - A WhatsApp Bot
 * - Save Command - Stealth media & view-once saver with caching and error forwarding
 */

const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const settings = require('../settings');

const VIEW_ONCE_CACHE = new Map();
const MAX_CACHE_SIZE = 100;

// Helper to wrap messages in the requested ULTIMATE_100 box format
function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

// Get clean owner JID for error forwarding
function ownerJid(sock) {
    const raw = settings.ownerNumber || sock?.user?.id || '';
    const num = String(raw).split(':')[0].split('@')[0].replace(/\D/g, '');
    return num.length >= 8 ? `${num}@s.whatsapp.net` : null;
}

// Deep unwrap for Ephemeral, View Once, and nested containers
function unwrap(message) {
    let current = message;
    while (current) {
        const next =
            current.ephemeralMessage?.message ||
            current.viewOnceMessage?.message ||
            current.viewOnceMessageV2?.message ||
            current.viewOnceMessageV2Extension?.message ||
            current.documentWithCaptionMessage?.message;
        if (!next) break;
        current = next;
    }
    return current || null;
}

/**
 * Cache incoming view-once or media messages by ID so they can be retrieved on command
 */
function cacheViewOnce(message) {
    try {
        const mekId = message?.key?.id;
        if (!mekId) return;

        const rawMsg = message.message;
        const unwrapped = unwrap(rawMsg);
        
        if (
            unwrapped?.imageMessage || 
            unwrapped?.videoMessage || 
            unwrapped?.audioMessage || 
            unwrapped?.documentMessage
        ) {
            VIEW_ONCE_CACHE.set(mekId, rawMsg);
            if (VIEW_ONCE_CACHE.size > MAX_CACHE_SIZE) {
                const firstKey = VIEW_ONCE_CACHE.keys().next().value;
                VIEW_ONCE_CACHE.delete(firstKey);
            }
        }
    } catch (e) {
        // Ignore cache ingestion errors
    }
}

async function saveCommand(sock, chatId, message) {
    // Stealth feature: Instantly delete your .save message from the chat
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const dest = ownerJid(sock);

    try {
        const rawMsg = message.message;
        const ctx = rawMsg?.extendedTextMessage?.contextInfo || 
                    rawMsg?.imageMessage?.contextInfo || 
                    rawMsg?.videoMessage?.contextInfo || 
                    rawMsg?.audioMessage?.contextInfo || 
                    rawMsg?.documentMessage?.contextInfo || 
                    null;

        const quoted = ctx?.quotedMessage;
        const quotedId = ctx?.stanzaId;

        // Check if quoted message is stored in our runtime cache
        let cachedTarget = quotedId ? VIEW_ONCE_CACHE.get(quotedId) : null;

        // Resolve target content from cache, explicit quote, or direct message
        const targetRaw = cachedTarget || unwrap(quoted) || unwrap(rawMsg);
        const targetContent = unwrap(targetRaw);

        const imageMsg = targetContent?.imageMessage;
        const videoMsg = targetContent?.videoMessage;
        const audioMsg = targetContent?.audioMessage;
        const docMsg = targetContent?.documentMessage;
        const stickerMsg = targetContent?.stickerMessage;

        if (!imageMsg && !videoMsg && !audioMsg && !docMsg && !stickerMsg) {
            const errorMsg = formatCardMessage([
                '┃ ❌ *Invalid Request!*',
                '┃ 💡 *Please reply to an image, video, audio, document, or view-once item with .save*'
            ]);
            await sock.sendMessage(chatId, { text: errorMsg });
            return;
        }

        const targetJid = dest || chatId;

        if (imageMsg) {
            const stream = await downloadContentFromMessage(imageMsg, 'image');
            let buffer = Buffer.from([]);
            for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

            const captionText = imageMsg.caption ? `┃ 📝 *Caption:* ${imageMsg.caption}` : '┃ 📷 *Media Saved Successfully*';
            const cardCaption = formatCardMessage([
                '┃ 💾 *Saved Media Retrieved*',
                captionText
            ]);

            await sock.sendMessage(targetJid, { image: buffer, fileName: 'media.jpg', caption: cardCaption });

        } else if (videoMsg) {
            const stream = await downloadContentFromMessage(videoMsg, 'video');
            let buffer = Buffer.from([]);
            for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

            const captionText = videoMsg.caption ? `┃ 📝 *Caption:* ${videoMsg.caption}` : '┃ 📹 *Video Saved Successfully*';
            const cardCaption = formatCardMessage([
                '┃ 💾 *Saved Media Retrieved*',
                captionText
            ]);

            await sock.sendMessage(targetJid, { video: buffer, fileName: 'media.mp4', mimetype: 'video/mp4', caption: cardCaption });

        } else if (audioMsg) {
            const stream = await downloadContentFromMessage(audioMsg, 'audio');
            let buffer = Buffer.from([]);
            for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

            await sock.sendMessage(targetJid, {
                audio: buffer,
                mimetype: audioMsg.mimetype || 'audio/ogg; codecs=opus',
                ptt: !!audioMsg.ptt
            });

        } else if (docMsg) {
            const stream = await downloadContentFromMessage(docMsg, 'document');
            let buffer = Buffer.from([]);
            for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

            await sock.sendMessage(targetJid, {
                document: buffer,
                mimetype: docMsg.mimetype || 'application/octet-stream',
                fileName: docMsg.fileName || 'saved_document',
                caption: docMsg.caption || ''
            });

        } else if (stickerMsg) {
            const stream = await downloadContentFromMessage(stickerMsg, 'sticker');
            let buffer = Buffer.from([]);
            for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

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