const fs = require('fs');
const path = require('path');
const isOwnerOrSudo = require('../lib/isOwner');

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

async function clearSessionCommand(sock, chatId, msg) {
    try {
        const senderId = msg.key.participant || msg.key.remoteJid;
        const isOwner = await isOwnerOrSudo(senderId, sock, chatId);
        
        if (!msg.key.fromMe && !isOwner) {
            const errCard = formatCardMessage([
                '┃ 🚫 *Access Denied*',
                '┃ ⚠️ *This command can only be used by the bot owner.*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: msg });
            return;
        }

        const sessionDir = path.join(__dirname, '../session');

        if (!fs.existsSync(sessionDir)) {
            const errCard = formatCardMessage([
                '┃ ❌ *Directory Missing*',
                '┃ ⚠️ *Session folder was not found.*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: msg });
            return;
        }

        let filesCleared = 0;
        let errors = 0;
        let appStateSyncCount = 0;
        let preKeyCount = 0;

        const initCard = formatCardMessage([
            '┃ 🔍 *Optimizing Session*',
            '┃ ⏳ *Cleaning up temporary keys and sync files...*'
        ]);
        await sock.sendMessage(chatId, { text: initCard }, { quoted: msg });

        const files = fs.readdirSync(sessionDir);

        for (const file of files) {
            if (file === 'creds.json') continue; // Protect active login session

            if (file.startsWith('app-state-sync-')) appStateSyncCount++;
            if (file.startsWith('pre-key-')) preKeyCount++;

            try {
                const filePath = path.join(sessionDir, file);
                if (fs.statSync(filePath).isFile()) {
                    fs.unlinkSync(filePath);
                    filesCleared++;
                }
            } catch (error) {
                errors++;
                console.error(`Failed to delete ${file}:`, error.message);
            }
        }

        const resultLines = [
            '┃ ✅ *Session Optimized Successfully*',
            '┃',
            '┃ 📊 *Cleanup Statistics:*',
            `┃  • Total Files Cleared: *${filesCleared}*`,
            `┃  • App State Syncs: *${appStateSyncCount}*`,
            `┃  • Pre-Key Files: *${preKeyCount}*`,
            '┃  • Core Credentials: *Protected (creds.json)*'
        ];

        if (errors > 0) {
            resultLines.push(`┃ ⚠️ *Skipped/Locked Files:* ${errors}`);
        }

        await sock.sendMessage(chatId, { text: formatCardMessage(resultLines) }, { quoted: msg });

    } catch (error) {
        console.error('Error in clearsession command:', error);
        const errCard = formatCardMessage([
            '┃ ❌ *Cleanup Failed*',
            '┃ ⚠️ *An error occurred while clearing session files.*'
        ]);
        await sock.sendMessage(chatId, { text: errCard }, { quoted: msg });
    }
}

module.exports = clearSessionCommand;