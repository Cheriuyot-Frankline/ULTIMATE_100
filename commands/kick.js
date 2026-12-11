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

async function kickCommand(sock, chatId, senderId, mentionedJids, message) {
    const isOwner = message.key.fromMe;
    if (!isOwner) {
        const { isSenderAdmin, isBotAdmin } = await isAdmin(sock, chatId, senderId);

        if (!isBotAdmin) {
            const errCard = formatCardMessage([
                '┃ ❌ *Bot Not Admin*',
                '┃ ⚠️ *Please make the bot an admin first.*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
            return;
        }

        if (!isSenderAdmin) {
            const errCard = formatCardMessage([
                '┃ 🚫 *Access Denied*',
                '┃ ⚠️ *Only group admins can use the kick command.*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
            return;
        }
    }

    let usersToKick = [];
    
    if (mentionedJids && mentionedJids.length > 0) {
        usersToKick = mentionedJids;
    }
    else if (message.message?.extendedTextMessage?.contextInfo?.participant) {
        usersToKick = [message.message.extendedTextMessage.contextInfo.participant];
    }
    
    if (usersToKick.length === 0) {
        const errCard = formatCardMessage([
            '┃ ❌ *Missing Target*',
            '┃ ⚠️ *Please mention a user or reply to their message to kick!*'
        ]);
        await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
        return;
    }

    const botId = sock.user?.id || '';
    const botLid = sock.user?.lid || '';
    const botPhoneNumber = botId.includes(':') ? botId.split(':')[0] : (botId.includes('@') ? botId.split('@')[0] : botId);
    const botIdFormatted = botPhoneNumber + '@s.whatsapp.net';
    
    const botLidNumeric = botLid.includes(':') ? botLid.split(':')[0] : (botLid.includes('@') ? botLid.split('@')[0] : botLid);
    const botLidWithoutSuffix = botLid.includes('@') ? botLid.split('@')[0] : botLid;

    const metadata = await sock.groupMetadata(chatId);
    const participants = metadata.participants || [];

    const isTryingToKickBot = usersToKick.some(userId => {
        const userPhoneNumber = userId.includes(':') ? userId.split(':')[0] : (userId.includes('@') ? userId.split('@')[0] : userId);
        const userLidNumeric = userId.includes('@lid') ? userId.split('@')[0].split(':')[0] : '';
        
        const directMatch = (
            userId === botId ||
            userId === botLid ||
            userId === botIdFormatted ||
            userPhoneNumber === botPhoneNumber ||
            (userLidNumeric && botLidNumeric && userLidNumeric === botLidNumeric)
        );
        
        if (directMatch) {
            return true;
        }
        
        const participantMatch = participants.some(p => {
            const pPhoneNumber = p.phoneNumber ? p.phoneNumber.split('@')[0] : '';
            const pId = p.id ? p.id.split('@')[0] : '';
            const pLid = p.lid ? p.lid.split('@')[0] : '';
            const pFullId = p.id || '';
            const pFullLid = p.lid || '';
            
            const pLidNumeric = pLid.includes(':') ? pLid.split(':')[0] : pLid;
            
            const isThisParticipantBot = (
                pFullId === botId ||
                pFullLid === botLid ||
                pLidNumeric === botLidNumeric ||
                pPhoneNumber === botPhoneNumber ||
                pId === botPhoneNumber ||
                p.phoneNumber === botIdFormatted ||
                (botLid && pLid && botLidWithoutSuffix === pLid)
            );
            
            if (isThisParticipantBot) {
                return (
                    userId === pFullId ||
                    userId === pFullLid ||
                    userPhoneNumber === pPhoneNumber ||
                    userPhoneNumber === pId ||
                    userId === p.phoneNumber ||
                    (pLid && userLidNumeric && userLidNumeric === pLidNumeric) ||
                    (userLidNumeric && pLidNumeric && userLidNumeric === pLidNumeric)
                );
            }
            return false;
        });
        
        return participantMatch;
    });

    if (isTryingToKickBot) {
        const selfKickCard = formatCardMessage([
            '┃ 🤖 *Action Blocked*',
            '┃ ⚠️ *I cannot kick myself from the group!*'
        ]);
        await sock.sendMessage(chatId, { text: selfKickCard }, { quoted: message });
        return;
    }

    try {
        await sock.groupParticipantsUpdate(chatId, usersToKick, "remove");
        
        const usernames = usersToKick.map(jid => `@${jid.split('@')[0]}`);
        
        const successCard = formatCardMessage([
            '┃ 👢 *User(s) Kicked Successfully*',
            ...usernames.map(name => `┃  • ${name}`),
            '┃ 🛡️ *Removed by group protection rules.*'
        ]);
        
        await sock.sendMessage(chatId, { 
            text: successCard,
            mentions: usersToKick
        });
    } catch (error) {
        console.error('Error in kick command:', error);
        const errCard = formatCardMessage([
            '┃ ❌ *Kick Failed*',
            '┃ ⚠️ *Could not remove user(s). Check bot permissions.*'
        ]);
        await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
    }
}

module.exports = kickCommand;