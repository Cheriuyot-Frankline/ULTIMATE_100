/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Owner Command - Send bot owner contact card with custom card styling
 */

const settings = require('../settings');

// Helper to wrap messages in the ULTIMATE_100 box format
function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

async function ownerCommand(sock, chatId, message) {
    try {
        const ownerName = settings.botOwner || 'Owner';
        const ownerNum = settings.ownerNumber || '';

        const cardLines = [
            '┃ 👑 *Bot Owner Contact*',
            `┃ 👤 *Name:* ${ownerName}`,
            `┃ 📞 *Number:* +${ownerNum}`
        ];

        const cardMessage = formatCardMessage(cardLines);
        await sock.sendMessage(chatId, { text: cardMessage }, { quoted: message });

        const vcard = `
BEGIN:VCARD
VERSION:3.0
FN:${ownerName}
TEL;waid=${ownerNum}:${ownerNum}
END:VCARD
`.trim();

        await sock.sendMessage(chatId, {
            contacts: { displayName: ownerName, contacts: [{ vcard }] },
        }, { quoted: message });

    } catch (error) {
        console.error('Error in owner command:', error);
        const errorMsg = formatCardMessage([
            '┃ ❌ *Error Fetching Owner!*',
            '┃ ⚠️ *Could not retrieve owner contact right now.*'
        ]);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
    }
}

module.exports = ownerCommand;