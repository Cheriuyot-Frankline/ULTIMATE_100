/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Ping Command - Check latency, system uptime, and bot status with card styling
 */

const os = require('os');
const settings = require('../settings.js');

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

function formatTime(seconds) {
    const days = Math.floor(seconds / (24 * 60 * 60));
    seconds = seconds % (24 * 60 * 60);
    const hours = Math.floor(seconds / (60 * 60));
    seconds = seconds % (60 * 60);
    const minutes = Math.floor(seconds / 60);
    seconds = Math.floor(seconds % 60);

    let time = '';
    if (days > 0) time += `${days}d `;
    if (hours > 0) time += `${hours}h `;
    if (minutes > 0) time += `${minutes}m `;
    if (seconds > 0 || time === '') time += `${seconds}s`;

    return time.trim();
}

async function pingCommand(sock, chatId, message) {
    try {
        const start = Date.now();
        await sock.sendMessage(chatId, { text: 'Pinging...' }, { quoted: message });
        const end = Date.now();
        const ping = Math.round((end - start) / 2);

        const uptimeInSeconds = process.uptime();
        const uptimeFormatted = formatTime(uptimeInSeconds);

        const botInfoCard = formatCardMessage([
            '┃ 🤖 *Bot Status & Latency*',
            `┃ 🚀 *Ping:* ${ping} ms`,
            `┃ ⏱️ *Uptime:* ${uptimeFormatted}`,
            `┃ 🔖 *Version:* v${settings.version || '1.0.0'}`,
            `┃ 👨‍💻 *Creator:* ${settings.botOwner || 'Developer'}`
        ]);

        // Reply to the original message with the formatted card
        await sock.sendMessage(chatId, { text: botInfoCard }, { quoted: message });

    } catch (error) {
        console.error('Error in ping command:', error);
        const errorMsg = formatCardMessage([
            '┃ ❌ *Ping Failed*',
            '┃ ⚠️ *Could not retrieve bot status.*'
        ]);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
    }
}

module.exports = pingCommand;