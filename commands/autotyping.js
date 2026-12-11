const fs = require('fs');
const path = require('path');
const isOwnerOrSudo = require('../lib/isOwner');

const configPath = path.join(__dirname, '..', 'data', 'autotyping.json');

function initConfig() {
    fs.mkdirSync(path.dirname(configPath), { recursive: true });

    if (!fs.existsSync(configPath)) {
        fs.writeFileSync(configPath, JSON.stringify({ enabled: false }, null, 2));
        return { enabled: false };
    }

    try {
        return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch {
        const fallback = { enabled: false };
        fs.writeFileSync(configPath, JSON.stringify(fallback, null, 2));
        return fallback;
    }
}

async function autotypingCommand(sock, chatId, message) {
    try {
        const senderId = message.key.participant || message.key.remoteJid;
        const isOwner = await isOwnerOrSudo(senderId, sock, chatId);

        if (!message.key.fromMe && !isOwner) {
            await sock.sendMessage(chatId, {
                text:
                    '╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n' +
                    '┃ ❌ *This command is only available for the owner!*\n' +
                    '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
                    '> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_'
            }, { quoted: message });
            return;
        }

        const rawText =
            message.message?.conversation ||
            message.message?.extendedTextMessage?.text ||
            '';
        const args = rawText.trim().split(/\s+/).slice(1);

        const config = initConfig();

        if (args.length > 0) {
            const action = args[0].toLowerCase();
            if (action === 'on' || action === 'enable') {
                config.enabled = true;
            } else if (action === 'off' || action === 'disable') {
                config.enabled = false;
            } else {
                await sock.sendMessage(chatId, {
                    text:
                        '╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n' +
                        '┃ ❌ *Invalid option!*\n' +
                        '┃ 💡 *Use: .autotyping on or .autotyping off*\n' +
                        '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
                        '> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_'
                }, { quoted: message });
                return;
            }

            fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
        }

        await sock.sendMessage(chatId, {
            text:
                `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
                `┃ ⚙️ *Auto-Typing:* *${config.enabled ? 'ENABLED ✅' : 'DISABLED ❌'}*\n` +
                `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
                `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
        }, { quoted: message });
    } catch (error) {
        console.error('Error in autotyping command:', error);
        await sock.sendMessage(chatId, {
            text:
                '╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n' +
                '┃ ❌ *Error processing command!*\n' +
                '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
                '> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_'
        }, { quoted: message });
    }
}

function isAutotypingEnabled() {
    try {
        const config = initConfig();
        return Boolean(config.enabled);
    } catch (error) {
        console.error('Error checking autotyping status:', error);
        return false;
    }
}

async function handleAutotypingForMessage(sock, chatId, userMessage = '') {
    if (!isAutotypingEnabled()) return false;

    try {
        await sock.sendPresenceUpdate('composing', chatId);
        const typingDelay = Math.max(3500, Math.min(10000, String(userMessage).length * 150));
        await new Promise((resolve) => setTimeout(resolve, typingDelay));
        await sock.sendPresenceUpdate('paused', chatId);
        return true;
    } catch (error) {
        console.error('❌ Error sending typing indicator:', error);
        return false;
    }
}

async function handleAutotypingForCommand(sock, chatId) {
    if (!isAutotypingEnabled()) return false;

    try {
        await sock.sendPresenceUpdate('composing', chatId);
        await new Promise((resolve) => setTimeout(resolve, 4000));
        await sock.sendPresenceUpdate('paused', chatId);
        return true;
    } catch (error) {
        console.error('❌ Error sending command typing indicator:', error);
        return false;
    }
}

async function showTypingAfterCommand(sock, chatId, durationMs = 2000) {
    if (!isAutotypingEnabled()) return false;

    try {
        await sock.sendPresenceUpdate('composing', chatId);
        await new Promise((resolve) => setTimeout(resolve, durationMs));
        await sock.sendPresenceUpdate('paused', chatId);
        return true;
    } catch (error) {
        console.error('❌ Error sending post-command typing indicator:', error);
        return false;
    }
}

module.exports = {
    autotypingCommand,
    isAutotypingEnabled,
    handleAutotypingForMessage,
    handleAutotypingForCommand,
    showTypingAfterCommand
};