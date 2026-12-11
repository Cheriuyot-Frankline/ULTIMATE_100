/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Mute Command - Mute group chat (admin only) with custom card styling
 */

const isAdmin = require('../lib/isAdmin');

// Helper to wrap messages in the requested ULTIMATE_100 box format with footer
function formatCardMessage(titleLines) {
    const content = titleLines.map(line => `┃ ${line}`).join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

async function muteCommand(sock, chatId, senderId, message, durationInMinutes) {
    try {
        const { isSenderAdmin, isBotAdmin } = await isAdmin(sock, chatId, senderId);
        if (!isBotAdmin) {
            const errorMsg = formatCardMessage([
                '❌ *Bot Not Admin!*',
                '💡 *Please make the bot an admin first.*'
            ]);
            await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
            return;
        }

        if (!isSenderAdmin) {
            const errorMsg = formatCardMessage([
                '❌ *Access Denied!*',
                '👤 *Only group admins can use mute.*'
            ]);
            await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
            return;
        }

        // Mute the group
        await sock.groupSettingUpdate(chatId, 'announcement');
        
        if (durationInMinutes !== undefined && durationInMinutes > 0) {
            const durationInMilliseconds = durationInMinutes * 60 * 1000;
            const successMsg = formatCardMessage([
                '🔇 *Group Muted!*',
                `⏱️ *Duration:* ${durationInMinutes} minutes`
            ]);
            await sock.sendMessage(chatId, { text: successMsg }, { quoted: message });
            
            // Set timeout to unmute after duration
            setTimeout(async () => {
                try {
                    await sock.groupSettingUpdate(chatId, 'not_announcement');
                    const unmuteMsg = formatCardMessage([
                        '🔊 *Group Unmuted!*',
                        '✨ *Chat is now open for everyone.*'
                    ]);
                    await sock.sendMessage(chatId, { text: unmuteMsg });
                } catch (unmuteError) {
                    console.error('Error unmuting group:', unmuteError);
                }
            }, durationInMilliseconds);
        } else {
            const successMsg = formatCardMessage([
                '🔇 *Group Muted!*',
                '✨ *Only admins can send messages now.*'
            ]);
            await sock.sendMessage(chatId, { text: successMsg }, { quoted: message });
        }
    } catch (error) {
        console.error('Error muting/unmuting the group:', error);
        const errorMsg = formatCardMessage([
            '❌ *Error Muting Group!*',
            '⚠️ *Please try again later.*'
        ]);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
    }
}

module.exports = muteCommand;