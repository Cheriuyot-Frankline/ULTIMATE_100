
/**
 * ULTIMATE_100 - A WhatsApp Bot
 * AutoRecording Module
 * Displays the recording audio indicator when enabled.
 *
 * Creator: Eng. Frank
 */

const fs = require('fs');
const path = require('path');
const isOwnerOrSudo = require('../lib/isOwner');

const configPath = path.join(__dirname, '..', 'data', 'autorecording.json');

// ==========================================
// UI FORMATTER
// ==========================================

function formatCard(lines) {
    const body = lines.map(line => (line ? `┃ ${line}` : '┃')).join('\n');

    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${body}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

// ==========================================
// CONFIGURATION
// ==========================================

function initConfig() {
    const dataDir = path.dirname(configPath);

    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }

    if (!fs.existsSync(configPath)) {
        fs.writeFileSync(
            configPath,
            JSON.stringify({ enabled: false }, null, 2),
            'utf8'
        );
    }

    try {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

        return {
            enabled: Boolean(config.enabled)
        };

    } catch (error) {
        console.error('[AUTORECORDING] Config read error:', error.message);
        return { enabled: false };
    }
}

function saveConfig(config) {
    const dataDir = path.dirname(configPath);

    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }

    fs.writeFileSync(
        configPath,
        JSON.stringify(config, null, 2),
        'utf8'
    );
}

// ==========================================
// COMMAND NORMALIZER
// ==========================================

function normalizeCommand(text) {
    return String(text || '')
        .trim()
        .replace(/^([.!#$%&])\s+/, '$1')
        .replace(/\s+/g, ' ');
}

// ==========================================
// DELAY
// ==========================================

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ==========================================
// AUTORECORDING COMMAND
// ==========================================

async function autorecordingCommand(sock, chatId, message) {
    try {
        const senderId = message.key?.participant || message.key?.remoteJid;
        const isOwner = await isOwnerOrSudo(senderId, sock, chatId);

        if (!message.key?.fromMe && !isOwner) {
            await sock.sendMessage(chatId, {
                text: formatCard([
                    '❌ *Access Denied*',
                    'This command is only available for the owner.'
                ])
            }, { quoted: message });

            return;
        }

        const text =
            message.message?.conversation ||
            message.message?.extendedTextMessage?.text ||
            message.message?.imageMessage?.caption ||
            message.message?.videoMessage?.caption ||
            '';

        // Normalize command spacing
        const normalizedText = normalizeCommand(text);

        // Extract arguments after command
        const args = normalizedText.split(/\s+/).slice(1);

        const config = initConfig();

        // No argument: show current status
        if (args.length === 0) {
            await sock.sendMessage(chatId, {
                text: formatCard([
                    '🎙️ *AUTO-RECORDING SETTINGS*',
                    '',
                    `• *Current Status:* ${config.enabled ? '🟢 ENABLED' : '🔴 DISABLED'}`,
                    '',
                    '💡 *AVAILABLE COMMANDS:*',
                    '• `.autorecording on`',
                    '• `.autorecording off`',
                    '• `.autorecording` - Check status'
                ])
            }, { quoted: message });

            return;
        }

        const action = args[0].toLowerCase();

        if (action === 'on' || action === 'enable') {
            config.enabled = true;

        } else if (action === 'off' || action === 'disable') {
            config.enabled = false;

        } else {
            await sock.sendMessage(chatId, {
                text: formatCard([
                    '❌ *Invalid Option*',
                    'Use `.autorecording on`, `.autorecording off`, or `.autorecording` to check status.'
                ])
            }, { quoted: message });

            return;
        }

        saveConfig(config);

        await sock.sendMessage(chatId, {
            text: formatCard([
                '🎙️ *AUTO-RECORDING UPDATED*',
                '',
                `• *Current Status:* ${config.enabled ? '🟢 ENABLED' : '🔴 DISABLED'}`
            ])
        }, { quoted: message });

    } catch (error) {
        console.error('[AUTORECORDING] Command error:', error);

        await sock.sendMessage(chatId, {
            text: formatCard([
                '❌ *Command Error*',
                'Failed to update auto-recording configuration.'
            ])
        }, { quoted: message });
    }
}

// ==========================================
// STATUS CHECK
// ==========================================

function isAutorecordingEnabled() {
    try {
        return Boolean(initConfig().enabled);
    } catch (error) {
        console.error('[AUTORECORDING] Status check error:', error);
        return false;
    }
}

// ==========================================
// RECORDING INDICATOR FOR NORMAL MESSAGES
// ==========================================

async function handleAutorecordingForMessage(sock, chatId, userMessage) {
    if (!isAutorecordingEnabled() || !sock || !chatId) return false;

    try {
        await sock.presenceSubscribe(chatId);
        await sock.sendPresenceUpdate('available', chatId);

        await delay(400);

        await sock.sendPresenceUpdate('recording', chatId);

        const recordingDelay = Math.max(
            5000,
            Math.min(12000, String(userMessage || '').length * 180)
        );

        await delay(recordingDelay);

        await sock.sendPresenceUpdate('paused', chatId);

        return true;

    } catch (error) {
        console.error(
            '[AUTORECORDING] Error sending recording indicator:',
            error?.message || error
        );

        return false;
    }
}

// ==========================================
// RECORDING INDICATOR FOR COMMANDS
// ==========================================

async function handleAutorecordingForCommand(sock, chatId) {
    if (!isAutorecordingEnabled() || !sock || !chatId) return false;

    try {
        await sock.presenceSubscribe(chatId);
        await sock.sendPresenceUpdate('recording', chatId);

        await delay(5000);

        await sock.sendPresenceUpdate('paused', chatId);

        return true;

    } catch (error) {
        console.error(
            '[AUTORECORDING] Error sending command recording indicator:',
            error?.message || error
        );

        return false;
    }
}

// ==========================================
// RECORDING INDICATOR AFTER COMMAND
// ==========================================

async function showRecordingAfterCommand(sock, chatId) {
    if (!isAutorecordingEnabled() || !sock || !chatId) return false;

    try {
        await sock.presenceSubscribe(chatId);
        await sock.sendPresenceUpdate('recording', chatId);

        await delay(6000);

        await sock.sendPresenceUpdate('paused', chatId);

        return true;

    } catch (error) {
        console.error(
            '[AUTORECORDING] Error sending post-command recording indicator:',
            error?.message || error
        );

        return false;
    }
}

module.exports = {
    autorecordingCommand,
    isAutorecordingEnabled,
    handleAutorecordingForMessage,
    handleAutorecordingForCommand,
    showRecordingAfterCommand
};
