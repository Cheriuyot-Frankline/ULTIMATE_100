const settings = require("../settings");
const fs = require('fs');
const path = require('path');

// ==========================================
// UPTIME FORMATTER HELPER
// ==========================================

function formatUptime(seconds) {
    const d = Math.floor(seconds / (3600 * 24));
    const h = Math.floor((seconds % (3600 * 24)) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    
    let parts = [];
    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    if (m > 0) parts.push(`${m}m`);
    parts.push(`${s}s`);
    return parts.join(' ');
}

// ==========================================
// UI CARD FORMATTER
// ==========================================

function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀ᴛᴇ_𝟏𝟎𝟎_`
    );
}

async function aliveCommand(sock, chatId, message) {
    try {
        const now = new Date();
        const dateStr = now.toLocaleDateString();
        const timeStr = now.toLocaleTimeString();
        const uptimeStr = formatUptime(process.uptime());

        const aliveCard = formatCardMessage([
            '┃ 🤖 *ULTIMATE_100 Status*',
            '┃',
            `┃ 📦 *Version:* ${settings.version || '3.0.0'}`,
            `┃ 🚀 *Status:* Online & Active`,
            `┃ 👑 *Developer:* Eng. Frank`,
            '┃',
            `┃ 📅 *Date:* ${dateStr}`,
            `┃ ⏰ *Time:* ${timeStr}`,
            `┃ ⏱️ *Uptime:* ${uptimeStr}`,
            '┃',
            '┃ 💡 *Tip:* Type `.menu` for commands.'
        ]);

        const imagePath = path.join(process.cwd(), 'pics', 'botminipic');
        let targetImagePath = imagePath;
        if (!fs.existsSync(targetImagePath) && fs.existsSync(imagePath + '.jpg')) {
            targetImagePath = imagePath + '.jpg';
        } else if (!fs.existsSync(targetImagePath) && fs.existsSync(imagePath + '.png')) {
            targetImagePath = imagePath + '.png';
        }

        if (fs.existsSync(targetImagePath)) {
            const imageBuffer = fs.readFileSync(targetImagePath);
            await sock.sendMessage(chatId, {
                image: imageBuffer,
                caption: aliveCard
            }, { quoted: message });
        } else {
            await sock.sendMessage(chatId, {
                text: aliveCard
            }, { quoted: message });
        }
    } catch (error) {
        console.error('Error in alive command:', error);
        await sock.sendMessage(chatId, { text: '🤖 ULTIMATE_100 is alive and running!' }, { quoted: message });
    }
}

module.exports = aliveCommand;