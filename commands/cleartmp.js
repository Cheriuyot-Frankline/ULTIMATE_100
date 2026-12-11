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

// Function to clear a single directory
function clearDirectory(dirPath) {
    try {
        if (!fs.existsSync(dirPath)) {
            // Create directory if it doesn't exist yet, instead of failing
            fs.mkdirSync(dirPath, { recursive: true });
            return { success: true, message: `Created & cleared ${path.basename(dirPath)}`, count: 0 };
        }
        
        const files = fs.readdirSync(dirPath);
        let deletedCount = 0;
        
        for (const file of files) {
            try {
                const filePath = path.join(dirPath, file);
                const stat = fs.lstatSync(filePath);
                if (stat.isDirectory()) {
                    fs.rmSync(filePath, { recursive: true, force: true });
                } else {
                    fs.unlinkSync(filePath);
                }
                deletedCount++;
            } catch (err) {
                console.error(`Error deleting file ${file}:`, err);
            }
        }
        return { success: true, message: `Cleared ${deletedCount} files in ${path.basename(dirPath)}`, count: deletedCount };
    } catch (error) {
        console.error('Error in clearDirectory:', error);
        return { success: false, message: `Failed to clear ${path.basename(dirPath)}`, error: error.message };
    }
}

// Function to clear both tmp and temp directories
async function clearTmpDirectory() {
    const tmpDir = path.join(process.cwd(), 'tmp');
    const tempDir = path.join(process.cwd(), 'temp');
    
    const results = [
        clearDirectory(tmpDir),
        clearDirectory(tempDir)
    ];
    
    const success = results.every(r => r.success);
    const totalDeleted = results.reduce((sum, r) => sum + (r.count || 0), 0);
    return { success, totalDeleted };
}

// Function to handle manual command
async function clearTmpCommand(sock, chatId, msg) {
    try {
        const senderId = msg.key.participant || msg.key.remoteJid;
        const isOwner = await isOwnerOrSudo(senderId, sock, chatId);
        
        if (!msg.key.fromMe && !isOwner) {
            const errCard = formatCardMessage([
                '┃ 🚫 *Access Denied*',
                '┃ ⚠️ *This command is only available for the owner.*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: msg });
            return;
        }

        const result = await clearTmpDirectory();
        
        if (result.success) {
            const successCard = formatCardMessage([
                '┃ 🧹 *Cache Cleanup Complete*',
                '┃',
                '┃ 📊 *Statistics:*',
                `┃  • Total Temp Files Removed: *${result.totalDeleted}*`,
                '┃  • Folders Checked: *tmp/ & temp/*Status: Clean'
            ]);
            await sock.sendMessage(chatId, { text: successCard }, { quoted: msg });
        } else {
            const errCard = formatCardMessage([
                '┃ ❌ *Cleanup Failed*',
                '┃ ⚠️ *An error occurred while clearing temporary files.*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: msg });
        }

    } catch (error) {
        console.error('Error in cleartmp command:', error);
        const errCard = formatCardMessage([
            '┃ ❌ *System Error*',
            '┃ ⚠️ *Failed to clear temporary files.*'
        ]);
        await sock.sendMessage(chatId, { text: errCard }, { quoted: msg });
    }
}

// Start automatic clearing every 6 hours
function startAutoClear() {
    clearTmpDirectory().catch(err => {
        console.error(`[Auto Clear Startup Error]:`, err);
    });

    setInterval(async () => {
        try {
            await clearTmpDirectory();
        } catch (err) {
            console.error(`[Auto Clear Interval Error]:`, err);
        }
    }, 6 * 60 * 60 * 1000); // Every 6 hours
}

// Start the automatic clearing cycle
startAutoClear();

module.exports = clearTmpCommand;