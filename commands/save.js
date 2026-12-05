const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const settings = require('../settings');
const isOwnerOrSudo = require('../lib/isOwner');
const { lidToMention } = require('../lib/jidHelper');

const RECENT_MAX = 80;
const RECENT_MS = 24 * 60 * 60 * 1000;
const MAX_MEDIA_BYTES = 50 * 1024 * 1024; // 50MB limit

const recent = new Map();
let saving = false;

// ==========================================
// UI CARD FORMATTER
// ==========================================
function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> ⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎`
    );
}

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

function ownerJid(sock) {
    const raw = settings.ownerNumber || sock?.user?.id || '';
    const num = String(raw).split(':')[0].split('@')[0].replace(/\D/g, '');
    return num.length >= 8 ? `${num}@s.whatsapp.net` : null;
}

// Deep unwrap for Ephemeral, View Once V1/V2/V3, and nested containers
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

function rememberStatus(msg) {
    if (!msg?.key?.id || msg.key.fromMe) return;
    if (msg.key.remoteJid !== 'status@broadcast') return;
    recent.set(msg.key.id, { msg, at: Date.now() });
    while (recent.size > RECENT_MAX) {
        recent.delete(recent.keys().next().value);
    }
}

function findRecent(id) {
    if (!id) return null;
    const hit = recent.get(id);
    if (!hit) return null;
    if (Date.now() - hit.at > RECENT_MS) {
        recent.delete(id);
        return null;
    }
    return hit.msg;
}

function contextOf(msg) {
    const raw = unwrap(msg?.message) || msg?.message || {};
    return (
        raw.extendedTextMessage?.contextInfo ||
        raw.imageMessage?.contextInfo ||
        raw.videoMessage?.contextInfo ||
        raw.audioMessage?.contextInfo ||
        raw.documentMessage?.contextInfo ||
        raw.stickerMessage?.contextInfo ||
        null
    );
}

function hasAnyMedia(msg) {
    const m = unwrap(msg);
    return !!(
        m?.imageMessage ||
        m?.videoMessage ||
        m?.audioMessage ||
        m?.documentMessage ||
        m?.stickerMessage ||
        m?.conversation ||
        m?.extendedTextMessage
    );
}

async function prefetchStatus(sock, statusKey, waitMs = 2000) {
    if (!sock || !statusKey?.id) return;
    const key = {
        remoteJid: 'status@broadcast',
        id: statusKey.id,
        participant: statusKey.participant || statusKey.participantAlt,
        fromMe: false,
    };
    try {
        await sock.readMessages([key]);
    } catch {}
    await sleep(waitMs);
}

async function downloadAnyMedia(mediaMsg, type) {
    const stream = await downloadContentFromMessage(mediaMsg, type);
    const chunks = [];
    let total = 0;
    for await (const chunk of stream) {
        total += chunk.length;
        if (total > MAX_MEDIA_BYTES) throw new Error('Media exceeds 50MB limit.');
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
}

function statusHeader(candidates) {
    const who = lidToMention(candidates);
    if (!who.jid) return { text: '💾 *Saved Media*', mentions: [] };
    return { text: `💾 *Saved Media* from ${who.text}`, mentions: who.mentions };
}

async function saveCommand(sock, chatId, message, senderId) {
    // Stealth feature: Instantly delete your .save message
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const reply = (cardLines) => {
        const cardText = formatCardMessage(cardLines);
        return sock.sendMessage(chatId, { text: cardText }, { quoted: message });
    };

    try {
        const isOwner = message.key.fromMe || (await isOwnerOrSudo(senderId, sock, chatId));
        if (!isOwner) {
            return reply([
                '┃ ❌ *Access Denied*',
                '┃ ⚠️ *Only the bot owner can use `.save`!*'
            ]);
        }

        const rawMsg = message.message;
        const ctx = contextOf(message);
        const quoted = unwrap(ctx?.quotedMessage);
        const stanzaId = ctx?.stanzaId;
        let cached = findRecent(stanzaId);

        const directMedia = unwrap(rawMsg);
        const hasDirectMedia = !!(
            directMedia?.imageMessage ||
            directMedia?.videoMessage ||
            directMedia?.audioMessage ||
            directMedia?.documentMessage ||
            directMedia?.stickerMessage
        );

        const statusKey = {
            id: stanzaId || cached?.key?.id,
            participant: ctx?.participant || cached?.key?.participant,
            participantAlt: ctx?.participantAlt || cached?.key?.participantAlt,
        };

        if (!hasDirectMedia && !statusKey.id && !quoted) {
            return reply([
                '┃ 💾 *Stealth Media Saver*',
                '┃',
                '┃ 📌 *Usage:*',
                '┃  • Reply to any media, view-once, or status with `.save`',
                '┃  • Forwards privately to your DM.'
            ]);
        }

        if (saving) {
            return reply([
                '┃ ⏳ *Busy*',
                '┃ ⚠️ *Another download is in progress. Wait a moment.*'
            ]);
        }

        const dest = ownerJid(sock);
        if (!dest) {
            return reply([
                '┃ ❌ *Configuration Error*',
                '┃ ⚠️ *Owner number is not set in settings.js.*'
            ]);
        }

        saving = true;
        try {
            let targetContent = null;
            let headerText = '💾 *Saved Media*';
            let mentions = [];

            if (hasDirectMedia) {
                targetContent = directMedia;
            } else if (statusKey.id) {
                await prefetchStatus(sock, statusKey, 2000);
                cached = findRecent(stanzaId) || cached;
                targetContent = unwrap(cached?.message || quoted);
                const hdr = statusHeader([
                    ctx?.participantAlt,
                    cached?.key?.participantAlt,
                    ctx?.participant,
                    cached?.key?.participant,
                ]);
                headerText = hdr.text;
                mentions = hdr.mentions;
            } else if (quoted) {
                targetContent = unwrap(quoted);
            }

            if (!targetContent || !hasAnyMedia(targetContent)) {
                return reply([
                    '┃ ❌ *No Media Found*',
                    '┃ ⚠️ *Please reply to an image, video, document, audio, sticker, or status.*'
                ]);
            }

            const mentionList = mentions.filter(Boolean);
            const withMentions = (payload) => (mentionList.length ? { ...payload, mentions: mentionList } : payload);
            const targetJid = dest;

            if (targetContent.imageMessage) {
                const buf = await downloadAnyMedia(targetContent.imageMessage, 'image');
                const caption = targetContent.imageMessage.caption || '';
                await sock.sendMessage(
                    targetJid,
                    withMentions({
                        image: buf,
                        caption: caption ? `${headerText}\n\n${caption}` : headerText,
                    })
                );
            } else if (targetContent.videoMessage) {
                const buf = await downloadAnyMedia(targetContent.videoMessage, 'video');
                const caption = targetContent.videoMessage.caption || '';
                await sock.sendMessage(
                    targetJid,
                    withMentions({
                        video: buf,
                        caption: caption ? `${headerText}\n\n${caption}` : headerText,
                        mimetype: 'video/mp4',
                    })
                );
            } else if (targetContent.audioMessage) {
                const buf = await downloadAnyMedia(targetContent.audioMessage, 'audio');
                await sock.sendMessage(targetJid, withMentions({ text: headerText }));
                await sleep(600);
                await sock.sendMessage(targetJid, {
                    audio: buf,
                    mimetype: targetContent.audioMessage.mimetype || 'audio/ogg; codecs=opus',
                    ptt: !!targetContent.audioMessage.ptt,
                });
            } else if (targetContent.documentMessage) {
                const buf = await downloadAnyMedia(targetContent.documentMessage, 'document');
                const doc = targetContent.documentMessage;
                await sock.sendMessage(
                    targetJid,
                    withMentions({
                        document: buf,
                        mimetype: doc.mimetype || 'application/octet-stream',
                        fileName: doc.fileName || 'saved_document',
                        caption: doc.caption ? `${headerText}\n\n${doc.caption}` : headerText,
                    })
                );
            } else if (targetContent.stickerMessage) {
                const buf = await downloadAnyMedia(targetContent.stickerMessage, 'sticker');
                await sock.sendMessage(targetJid, { sticker: buf });
            } else {
                const text = targetContent.conversation || targetContent.extendedTextMessage?.text;
                if (!text) throw new Error('Unsupported message type');
                await sock.sendMessage(targetJid, withMentions({ text: `${headerText}\n\n${text}` }));
            }

            const successCard = formatCardMessage([
                '┃ ✅ *Media Saved Successfully*',
                '┃ 📩 *Media/Status has been securely forwarded to your DM!*'
            ]);
            await sock.sendMessage(dest, { text: successCard });

        } finally {
            saving = false;
        }
    } catch (error) {
        console.error('[save]', error?.message || error);
        const errCard = formatCardMessage([
            '┃ ❌ *Save Failed*',
            `┃ ⚠️ *Could not forward media:* ${error.message || 'Unknown error'}`
        ]);
        const dest = ownerJid(sock);
        if (dest) await sock.sendMessage(dest, { text: errCard });
    }
}

module.exports = saveCommand;
module.exports.rememberStatus = rememberStatus;