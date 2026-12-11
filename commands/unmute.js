/**
 * ULTIMATE_100 - WhatsApp Bot
 * Unmute Group Command
 */

const isAdmin = require('../lib/isAdmin');

// ==========================================
// UI CARD FORMATTER
// ==========================================

function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

async function unmuteCommand(sock, chatId, senderId, message) {
    try {
        if (!chatId.endsWith('@g.us')) {
            const errCard = formatCardMessage([
                '┃ ❌ *Group Command Only*',
                '┃ ⚠️ *This command can only be used in groups!*'
            ]);
            return await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
        }

        const adminStatus = await isAdmin(sock, chatId, senderId);

        if (!adminStatus.isBotAdmin) {
            const errCard = formatCardMessage([
                '┃ ❌ *Bot Not Admin*',
                '┃ ⚠️ *Please make the bot an admin first.*'
            ]);
            return await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
        }

        if (!adminStatus.isSenderAdmin) {
            const errCard = formatCardMessage([
                '┃ 🚫 *Access Denied*',
                '┃ ⚠️ *Only group admins can unmute the group.*'
            ]);
            return await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
        }

        await sock.groupSettingUpdate(chatId, 'not_announcement');

        const successCard = formatCardMessage([
            '┃ 🔓 *Group Unmuted*',
            '┃ 💬 *All participants can now send messages.*'
        ]);

        await sock.sendMessage(chatId, { text: successCard }, { quoted: message });

    } catch (error) {
        console.error('Error in unmuteCommand:', error);
        const errCard = formatCardMessage([
            '┃ ❌ *System Error*',
            '┃ ⚠️ *Failed to unmute the group.*'
        ]);
        await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
    }
}

module.exports = unmuteCommand;