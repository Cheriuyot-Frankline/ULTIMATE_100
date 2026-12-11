/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Promote Command - Promote group participants with custom card styling
 */

const { isAdmin } = require('../lib/isAdmin');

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

// Function to handle manual promotions via command
async function promoteCommand(sock, chatId, mentionedJids, message) {
    let userToPromote = [];
    
    // Check for mentioned users
    if (mentionedJids && mentionedJids.length > 0) {
        userToPromote = mentionedJids;
    }
    // Check for replied message
    else if (message.message?.extendedTextMessage?.contextInfo?.participant) {
        userToPromote = [message.message.extendedTextMessage.contextInfo.participant];
    }
    
    // If no user found through either method
    if (userToPromote.length === 0) {
        const errorMsg = formatCardMessage([
            '┃ ❌ *Missing Target!*',
            '┃ 💡 *Please mention the user or reply to their message to promote.*'
        ]);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
        return;
    }

    try {
        await sock.groupParticipantsUpdate(chatId, userToPromote, "promote");
        
        // Get usernames for each promoted user
        const usernames = await Promise.all(userToPromote.map(async jid => {
            return `@${jid.split('@')[0]}`;
        }));

        // Get promoter's name (the bot user in this case)
        const promoterJid = sock.user.id;
        
        const cardLines = [
            '┃ 👑 *Group Promotion*',
            `┃ 👥 *Promoted User${userToPromote.length > 1 ? 's' : ''}:*`,
            ...usernames.map(name => `┃ • ${name}`),
            `┃ 👤 *Promoted By:* @${promoterJid.split('@')[0]}`,
            `┃ 📅 *Date:* ${new Date().toLocaleString()}`
        ];

        const promotionMessage = formatCardMessage(cardLines);
        await sock.sendMessage(chatId, { 
            text: promotionMessage,
            mentions: [...userToPromote, promoterJid]
        }, { quoted: message });

    } catch (error) {
        console.error('Error in promote command:', error);
        const errorMsg = formatCardMessage([
            '┃ ❌ *Promotion Failed!*',
            '┃ ⚠️ *Could not promote user(s). Make sure bot has admin privileges.*'
        ]);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
    }
}

// Function to handle automatic promotion detection
async function handlePromotionEvent(sock, groupId, participants, author) {
    try {
        // Safety check for participants
        if (!Array.isArray(participants) || participants.length === 0) {
            return;
        }

        // Get usernames for promoted participants
        const promotedUsernames = await Promise.all(participants.map(async jid => {
            const jidString = typeof jid === 'string' ? jid : (jid.id || jid.toString());
            return `@${jidString.split('@')[0]}`;
        }));

        let promotedBy;
        let mentionList = participants.map(jid => {
            return typeof jid === 'string' ? jid : (jid.id || jid.toString());
        });

        if (author && author.length > 0) {
            const authorJid = typeof author === 'string' ? author : (author.id || author.toString());
            promotedBy = `@${authorJid.split('@')[0]}`;
            mentionList.push(authorJid);
        } else {
            promotedBy = 'System';
        }

        const cardLines = [
            '┃ 👑 *Group Promotion Event*',
            `┃ 👥 *Promoted User${participants.length > 1 ? 's' : ''}:*`,
            ...promotedUsernames.map(name => `┃ • ${name}`),
            `┃ 👤 *Promoted By:* ${promotedBy}`,
            `┃ 📅 *Date:* ${new Date().toLocaleString()}`
        ];

        const promotionMessage = formatCardMessage(cardLines);
        
        await sock.sendMessage(groupId, {
            text: promotionMessage,
            mentions: mentionList
        });
    } catch (error) {
        console.error('Error handling promotion event:', error);
    }
}

module.exports = { promoteCommand, handlePromotionEvent };