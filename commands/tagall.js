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

async function tagAllCommand(sock, chatId, senderId, message) {
    // Stealth feature: Instantly delete your .tagall command trigger message
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const reply = (cardLines) => {
        const cardText = formatCardMessage(cardLines);
        return sock.sendMessage(chatId, { text: cardText }, { quoted: message });
    };

    try {
        const { isSenderAdmin, isBotAdmin } = await isAdmin(sock, chatId, senderId);

        if (!isBotAdmin) {
            await reply([
                '┃ ❌ *Admin Required*',
                '┃ ⚠️ *Please make the bot an admin first.*'
            ]);
            return;
        }

        if (!isSenderAdmin && !message.key.fromMe) {
            await reply([
                '┃ ❌ *Access Denied*',
                '┃ ⚠️ *Only group admins can use the `.tagall` command.*'
            ]);
            return;
        }

        // Get group metadata
        const groupMetadata = await sock.groupMetadata(chatId);
        const participants = groupMetadata.participants;

        if (!participants || participants.length === 0) {
            await reply([
                '┃ ⚠️ *Empty Group*',
                '┃ *No participants found in the group.*'
            ]);
            return;
        }

        // Build list of mentions
        const tagList = participants.map((p, i) => `┃  ${i + 1}. @${p.id.split('@')[0]}`).join('\n');

        const cardLines = [
            '┃ 🔊 *GROUP TAG ALL*',
            '┃',
            `┃  • Group: *${groupMetadata.subject || 'Chat'}*`,
            `┃  • Total Members: *${participants.length}*`,
            '┃',
            '┃ *Members:*',
            tagList
        ];

        // Send message with mentions
        await sock.sendMessage(chatId, {
            text: formatCardMessage(cardLines),
            mentions: participants.map(p => p.id)
        });

    } catch (error) {
        console.error('Error in tagall command:', error);
        await reply([
            '┃ ❌ *System Error*',
            '┃ ⚠️ *Failed to tag all group members.*'
        ]);
    }
}

module.exports = tagAllCommand;