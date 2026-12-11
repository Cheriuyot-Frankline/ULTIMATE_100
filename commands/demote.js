/**
 * ULTIMATE_100 - WhatsApp Bot
 * Demote Command & Event Handler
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

async function demoteCommand(sock, chatId, mentionedJids, message) {
    try {
        if (!chatId.endsWith('@g.us')) {
            const errCard = formatCardMessage([
                '┃ ❌ *Group Command Only*',
                '┃ ⚠️ *This command can only be used in groups!*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
            return;
        }

        // Robust sender extraction for Baileys group/LID environments
        const sender = message.key.participant || message.participant || message.key.remoteJid;

        try {
            const adminStatus = await isAdmin(sock, chatId, sender);
            
            if (!adminStatus.isBotAdmin) {
                const errCard = formatCardMessage([
                    '┃ ❌ *Bot Not Admin*',
                    '┃ ⚠️ *Please make the bot an admin first.*'
                ]);
                await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
                return;
            }

            if (!adminStatus.isSenderAdmin) {
                const errCard = formatCardMessage([
                    '┃ 🚫 *Access Denied*',
                    '┃ ⚠️ *Only group admins can use the demote command.*'
                ]);
                await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
                return;
            }
        } catch (adminError) {
            console.error('Error checking admin status:', adminError);
            const errCard = formatCardMessage([
                '┃ ❌ *Admin Check Error*',
                '┃ ⚠️ *Please verify bot admin privileges.*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
            return;
        }

        let userToDemote = [];
        
        if (mentionedJids && mentionedJids.length > 0) {
            userToDemote = mentionedJids;
        } else if (message.message?.extendedTextMessage?.contextInfo?.participant) {
            userToDemote = [message.message.extendedTextMessage.contextInfo.participant];
        }
        
        if (userToDemote.length === 0) {
            const errCard = formatCardMessage([
                '┃ ❌ *Missing Target*',
                '┃ ⚠️ *Please mention a user or reply to their message to demote!*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
            return;
        }

        await new Promise(resolve => setTimeout(resolve, 500));
        await sock.groupParticipantsUpdate(chatId, userToDemote, "demote");
        
        const usernames = userToDemote.map(jid => `@${jid.split('@')[0]}`);
        const senderName = sender ? sender.split('@')[0] : 'Admin';

        const demotionCard = formatCardMessage([
            '┃ 📉 *Group Demotion Report*',
            `┃ 👤 *Demoted User${userToDemote.length > 1 ? 's' : ''}:*`,
            ...usernames.map(name => `┃  • ${name}`),
            '┃',
            `┃ 👑 *Demoted By:* @${senderName}`,
            `┃ 📅 *Date:* ${new Date().toLocaleString()}`
        ]);
        
        await sock.sendMessage(chatId, { 
            text: demotionCard,
            mentions: [...userToDemote, sender]
        });

    } catch (error) {
        console.error('Error in demote command:', error);
        try {
            const errCard = formatCardMessage([
                '┃ ❌ *Demotion Failed*',
                '┃ ⚠️ *Could not demote user(s). Check permissions.*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
        } catch (sendError) {
            console.error('Error sending error message:', sendError);
        }
    }
}

// Function to handle automatic demotion detection
async function handleDemotionEvent(sock, groupId, participants, author) {
    try {
        if (!Array.isArray(participants) || participants.length === 0) return;

        const demotedUsernames = participants.map(jid => {
            const jidString = typeof jid === 'string' ? jid : (jid.id || jid.toString());
            return `@${jidString.split('@')[0]}`;
        });

        let demotedBy = 'System';
        let mentionList = participants.map(jid => typeof jid === 'string' ? jid : (jid.id || jid.toString()));

        if (author) {
            const authorJid = typeof author === 'string' ? author : (author.id || author.toString());
            demotedBy = `@${authorJid.split('@')[0]}`;
            mentionList.push(authorJid);
        }

        const demotionCard = formatCardMessage([
            '┃ 📉 *Group Demotion Notice*',
            `┃ 👤 *Demoted User${participants.length > 1 ? 's' : ''}:*`,
            ...demotedUsernames.map(name => `┃  • ${name}`),
            '┃',
            `┃ 👑 *Demoted By:* ${demotedBy}`,
            `┃ 📅 *Date:* ${new Date().toLocaleString()}`
        ]);
        
        await sock.sendMessage(groupId, {
            text: demotionCard,
            mentions: mentionList
        });
    } catch (error) {
        console.error('Error handling demotion event:', error);
    }
}

module.exports = { demoteCommand, handleDemotionEvent };