/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Mode Command - Toggle bot operation mode between Public and Private
 */

const fs = require('fs');
const path = require('path');
const isOwnerOrSudo = require('../lib/isOwner');

const dataDir = path.join(process.cwd(), 'data');
const modeConfigPath = path.join(dataDir, 'mode.json');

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

function ensureModeConfig() {
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }
    if (!fs.existsSync(modeConfigPath)) {
        fs.writeFileSync(modeConfigPath, JSON.stringify({ public: true }, null, 2));
    }
}

function getBotMode() {
    try {
        ensureModeConfig();
        const data = JSON.parse(fs.readFileSync(modeConfigPath, 'utf8'));
        return typeof data.public === 'boolean' ? data.public : true;
    } catch (error) {
        console.error('Error reading mode config:', error);
        return true;
    }
}

function setBotMode(isPublic) {
    ensureModeConfig();
    fs.writeFileSync(modeConfigPath, JSON.stringify({ public: Boolean(isPublic) }, null, 2));
}

async function modeCommand(sock, chatId, message, args) {
    try {
        const senderId = message.key.participant || message.key.remoteJid;
        const isOwner = await isOwnerOrSudo(senderId, sock, chatId);

        if (!message.key.fromMe && !isOwner) {
            const errorMsg = formatCardMessage([
                '┃ ❌ *Permission Denied*',
                '┃ ⚠️ *This command can only be used by the bot owner!*'
            ]);
            await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
            return;
        }

        const option = args && args[0] ? args[0].toLowerCase().trim() : '';

        if (option === 'public') {
            sock.public = true;
            setBotMode(true);

            const publicMsg = formatCardMessage([
                '┃ 🌐 *Bot Mode Updated*',
                '┃ ✅ *Current Mode:* Public',
                '┃ 👥 *Everyone can now use bot commands.*'
            ]);
            await sock.sendMessage(chatId, { text: publicMsg }, { quoted: message });
            return;
        }

        if (option === 'private' || option === 'self') {
            sock.public = false;
            setBotMode(false);

            const privateMsg = formatCardMessage([
                '┃ 🔒 *Bot Mode Updated*',
                '┃ ✅ *Current Mode:* Private (Self)',
                '┃ 👤 *Only the owner and sudo users can use commands.*'
            ]);
            await sock.sendMessage(chatId, { text: privateMsg }, { quoted: message });
            return;
        }

        // Default: Show current mode and usage when no valid argument is provided
        const currentMode = getBotMode() ? '🌐 Public' : '🔒 Private';
        const statusMsg = formatCardMessage([
            '┃ ⚙️ *Bot Mode Settings*',
            `┃ 📌 *Current Mode:* ${currentMode}`,
            '┃',
            '┃ 💡 *Usage:*',
            '┃  • `.mode public`',
            '┃  • `.mode private`'
        ]);

        await sock.sendMessage(chatId, { text: statusMsg }, { quoted: message });

    } catch (error) {
        console.error('Error in mode command:', error);
        const errorMsg = formatCardMessage([
            '┃ ❌ *System Error*',
            '┃ ⚠️ *Failed to update bot mode.*'
        ]);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
    }
}

module.exports = {
    modeCommand,
    getBotMode
};