/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Warn Command - Group moderation warning system with card styling
 */

const fs = require('fs');
const path = require('path');
const isAdmin = require('../lib/isAdmin');

// Define paths
const databaseDir = path.join(process.cwd(), 'data');
const warningsPath = path.join(databaseDir, 'warnings.json');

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

// Initialize warnings file if it doesn't exist
function initializeWarningsFile() {
    if (!fs.existsSync(databaseDir)) {
        fs.mkdirSync(databaseDir, { recursive: true });
    }
    
    if (!fs.existsSync(warningsPath)) {
        fs.writeFileSync(warningsPath, JSON.stringify({}), 'utf8');
    }
}

async function warnCommand(sock, chatId, senderId, mentionedJids, message) {
    const sendErrorMsg = async (lines) => {
        const errorMsg = formatCardMessage(lines);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
    };

    try {
        initializeWarningsFile();

        // First check if it's a group
        if (!chatId.endsWith('@g.us')) {
            return sendErrorMsg([
                '┃ ❌ *Invalid Chat Type*',
                '┃ 💡 *This command can only be used in groups!*'
            ]);
        }

        // Check admin status first
        try {
            const { isSenderAdmin, isBotAdmin } = await isAdmin(sock, chatId, senderId);
            
            if (!isBotAdmin) {
                return sendErrorMsg([
                    '┃ ❌ *Bot Not Admin*',
                    '┃ ⚠️ *Please make the bot an admin first to use this command.*'
                ]);
            }

            if (!isSenderAdmin) {
                return sendErrorMsg([
                    '┃ ❌ *Permission Denied*',
                    '┃ ⚠️ *Only group admins can use the warn command.*'
                ]);
            }
        } catch (adminError) {
            console.error('Error checking admin status:', adminError);
            return sendErrorMsg([
                '┃ ❌ *Admin Check Failed*',
                '┃ ⚠️ *Please make sure the bot is an admin of this group.*'
            ]);
        }

        let userToWarn;
        
        // Check for mentioned users
        if (mentionedJids && mentionedJids.length > 0) {
            userToWarn = mentionedJids[0];
        }
        // Check for replied message
        else if (message.message?.extendedTextMessage?.contextInfo?.participant) {
            userToWarn = message.message.extendedTextMessage.contextInfo.participant;
        }
        
        if (!userToWarn) {
            return sendErrorMsg([
                '┃ ❌ *Missing Target*',
                '┃ 💡 *Please mention the user or reply to their message to warn.*'
            ]);
        }

        // Add delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 1000));

        try {
            let warnings = {};
            try {
                warnings = JSON.parse(fs.readFileSync(warningsPath, 'utf8'));
            } catch (error) {
                warnings = {};
            }

            if (!warnings[chatId]) warnings[chatId] = {};
            if (!warnings[chatId][userToWarn]) warnings[chatId][userToWarn] = 0;
            
            warnings[chatId][userToWarn]++;
            fs.writeFileSync(warningsPath, JSON.stringify(warnings, null, 2));

            const warningCard = formatCardMessage([
                '┃ ⚠️ *Warning Issued*',
                `┃ 👤 *Warned User:* @${userToWarn.split('@')[0]}`,
                `┃ 🔢 *Warning Count:* ${warnings[chatId][userToWarn]}/3`,
                `┃ 👑 *Warned By:* @${senderId.split('@')[0]}`,
                `┃ 📅 *Date:* ${new Date().toLocaleString()}`
            ]);

            await sock.sendMessage(chatId, { 
                text: warningCard,
                mentions: [userToWarn, senderId]
            }, { quoted: message });

            // Auto-kick after 3 warnings
            if (warnings[chatId][userToWarn] >= 3) {
                await new Promise(resolve => setTimeout(resolve, 1000));

                await sock.groupParticipantsUpdate(chatId, [userToWarn], "remove");
                delete warnings[chatId][userToWarn];
                fs.writeFileSync(warningsPath, JSON.stringify(warnings, null, 2));
                
                const kickCard = formatCardMessage([
                    '┃ 🚫 *Auto-Kick Triggered*',
                    `┃ 👤 @${userToWarn.split('@')[0]} has been removed after receiving 3 warnings!`
                ]);

                await sock.sendMessage(chatId, { 
                    text: kickCard,
                    mentions: [userToWarn]
                });
            }
        } catch (error) {
            console.error('Error in warn command execution:', error);
            await sendErrorMsg([
                '┃ ❌ *Action Failed*',
                '┃ ⚠️ *Failed to process warning for user.*'
            ]);
        }
    } catch (error) {
        console.error('Error in warn command:', error);
        if (error.data === 429) {
            await new Promise(resolve => setTimeout(resolve, 2000));
            await sendErrorMsg([
                '┃ ⏳ *Rate Limit Reached*',
                '┃ 💡 *Please try again in a few seconds.*'
            ]);
        } else {
            await sendErrorMsg([
                '┃ ❌ *System Error*',
                '┃ ⚠️ *Failed to warn user. Check permissions.*'
            ]);
        }
    }
}

module.exports = warnCommand;