/**
 * - ULTIMATE_100 - WhatsApp Bot
 * - Antidelete Manager & Media Recovery
 */

const fs = require('fs');
const path = require('path');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { writeFile } = require('fs/promises');
const isOwnerOrSudo = require('../lib/isOwner');

const messageStore = new Map();
const CONFIG_PATH = path.join(__dirname, '../data/antidelete.json');
const TEMP_MEDIA_DIR = path.join(__dirname, '../tmp');

// Ensure tmp dir exists
if (!fs.existsSync(TEMP_MEDIA_DIR)) {
    fs.mkdirSync(TEMP_MEDIA_DIR, { recursive: true });
}

// Helper to format card messages matching ULTIMATE_100 design
function formatCardMessage(titleLines) {
    const content = titleLines.map(line => `┃ ${line}`).join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀ᴛᴇ_𝟏𝟎𝟎_`
    );
}

// Function to get folder size in MB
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

// Function to clean temp folder if size exceeds threshold (200MB)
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

// Command Handler
async function handleAntideleteCommand(sock, chatId, message, match) {
    try {
        const senderId = message.key.participant || message.key.remoteJid;
        const isOwner = await isOwnerOrSudo(senderId, sock, chatId);
        
        if (!message.key.fromMe && !isOwner) {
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

// On-demand media downloader and decryptor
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

// Store incoming messages without crashing on missing keys
async function storeMessage(sock, message) {
    try {
        const config = loadAntideleteConfig();
        if (!config.enabled) return;
        if (!message.key?.id) return;

        const messageId = message.key.id;
        let content = '';
        let mediaType = '';
        let isViewOnce = false;

        const sender = message.key.participant || message.key.remoteJid;

        const viewOnceContainer = message.message?.viewOnceMessageV2?.message || message.message?.viewOnceMessage?.message;
        let targetMediaObj = viewOnceContainer || message.message;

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
        } else if (message.message?.conversation) {
            content = message.message.conversation;
        } else if (message.message?.extendedTextMessage?.text) {
            content = message.message.extendedTextMessage.text;
        }

        // Cache message and raw media object safely
        messageStore.set(messageId, {
            content,
            mediaType,
            rawMediaMessage,
            sender,
            group: message.key.remoteJid.endsWith('@g.us') ? message.key.remoteJid : null,
            timestamp: new Date().toISOString()
        });

        // Anti-ViewOnce support
        if (isViewOnce && mediaType && rawMediaMessage) {
            try {
                const mediaPath = await downloadAndSaveMedia(rawMediaMessage, mediaType, messageId);
                if (mediaPath && fs.existsSync(mediaPath)) {
                    const ownerNumber = sock.user.id.split(':')[0] + '@s.whatsapp.net';
                    const senderName = sender.split('@')[0];
                    const mediaOptions = {
                        caption: formatCardMessage([
                            '👁️ *Anti-ViewOnce Captured*',
                            `• *From:* @${senderName}`
                        ]),
                        mentions: [sender]
                    };
                    if (mediaType === 'image') {
                        await sock.sendMessage(ownerNumber, { image: { url: mediaPath }, ...mediaOptions });
                    } else if (mediaType === 'video') {
                        await sock.sendMessage(ownerNumber, { video: { url: mediaPath }, ...mediaOptions });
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

        const messageId = revocationMessage.message?.protocolMessage?.key?.id;
        if (!messageId) return;

        const deletedBy = revocationMessage.participant || revocationMessage.key.participant || revocationMessage.key.remoteJid;
        const ownerNumber = sock.user.id.split(':')[0] + '@s.whatsapp.net';

        if (deletedBy.includes(sock.user.id) || deletedBy === ownerNumber) return;

        const original = messageStore.get(messageId);
        if (!original) return;

        const sender = original.sender;
        const senderName = sender.split('@')[0];
        let groupName = 'Private Chat';
        
        if (original.group) {
            try {
                const metadata = await sock.groupMetadata(original.group);
                groupName = metadata.subject;
            } catch {
                groupName = 'Group Chat';
            }
        }

        const time = new Date().toLocaleString('en-US', {
            timeZone: 'Africa/Nairobi',
            hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit',
            day: '2-digit', month: '2-digit', year: 'numeric'
        });

        let reportLines = [
            '🗑️ *Antidelete Report*',
            `• *Deleted By:* @${deletedBy.split('@')[0]}`,
            `• *Sender:* @${senderName}`,
            `• *Chat/Group:* ${groupName}`,
            `• *Time:* ${time}`,
            '┣━━━━━━━━━━━━━━━━━━━┫'
        ];

        if (original.content) {
            reportLines.push(`• *Message:*`, original.content);
        } else {
            reportLines.push('• *Message:* [Media Attachment]');
        }

        await sock.sendMessage(ownerNumber, {
            text: formatCardMessage(reportLines),
            mentions: [deletedBy, sender]
        });

        // Download and send media file on deletion
        let mediaPath = '';
        if (original.mediaType && original.rawMediaMessage) {
            mediaPath = await downloadAndSaveMedia(original.rawMediaMessage, original.mediaType, messageId);
        }

        if (original.mediaType && mediaPath && fs.existsSync(mediaPath)) {
            const mediaOptions = {
                caption: formatCardMessage([
                    `📦 *Deleted Media (${original.mediaType.toUpperCase()})*`,
                    `• *From:* @${senderName}`
                ]),
                mentions: [sender]
            };

            try {
                switch (original.mediaType) {
                    case 'image':
                        await sock.sendMessage(ownerNumber, { image: { url: mediaPath }, ...mediaOptions });
                        break;
                    case 'sticker':
                        await sock.sendMessage(ownerNumber, { sticker: { url: mediaPath }, ...mediaOptions });
                        break;
                    case 'video':
                        await sock.sendMessage(ownerNumber, { video: { url: mediaPath }, ...mediaOptions });
                        break;
                    case 'audio':
                        await sock.sendMessage(ownerNumber, { audio: { url: mediaPath }, mimetype: 'audio/mpeg', ptt: false, ...mediaOptions });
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
