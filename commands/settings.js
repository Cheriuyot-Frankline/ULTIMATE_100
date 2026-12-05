const fs = require('fs');
const path = require('path');
const isOwnerOrSudo = require('../lib/isOwner');

function readJsonSafe(path, fallback) {
    try {
        const txt = fs.readFileSync(path, 'utf8');
        return JSON.parse(txt);
    } catch (_) {
        return fallback;
    }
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
        `> ⚡ _ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

async function settingsCommand(sock, chatId, message) {
    const reply = (cardLines) => {
        const cardText = formatCardMessage(cardLines);
        return sock.sendMessage(chatId, { text: cardText }, { quoted: message });
    };

    try {
        const senderId = message.key.participant || message.key.remoteJid;
        const isOwner = await isOwnerOrSudo(senderId, sock, chatId);
        
        if (!message.key.fromMe && !isOwner) {
            return reply([
                '┃ ❌ *Access Denied*',
                '┃ ⚠️ *Only bot owner can use this command!*'
            ]);
        }

        const isGroup = chatId.endsWith('@g.us');
        const dataDir = './data';

        const mode = readJsonSafe(`${dataDir}/messageCount.json`, { isPublic: true });
        const autoStatus = readJsonSafe(`${dataDir}/autoStatus.json`, { enabled: false });
        const autoread = readJsonSafe(`${dataDir}/autoread.json`, { enabled: false });
        const autotyping = readJsonSafe(`${dataDir}/autotyping.json`, { enabled: false });
        const anticall = readJsonSafe(`${dataDir}/anticall.json`, { enabled: false });
        const userGroupData = readJsonSafe(`${dataDir}/userGroupData.json`, {
            antilink: {}, welcome: {}, goodbye: {}, chatbot: {}, antitag: {}
        });
        const autoReaction = Boolean(userGroupData.autoReaction);

        // Per-group features
        const groupId = isGroup ? chatId : null;
        const antilinkOn = groupId ? Boolean(userGroupData.antilink && userGroupData.antilink[groupId]) : false;
        const welcomeOn = groupId ? Boolean(userGroupData.welcome && userGroupData.welcome[groupId]) : false;
        const goodbyeOn = groupId ? Boolean(userGroupData.goodbye && userGroupData.goodbye[groupId]) : false;
        const chatbotOn = groupId ? Boolean(userGroupData.chatbot && userGroupData.chatbot[groupId]) : false;
        const antitagCfg = groupId ? (userGroupData.antitag && userGroupData.antitag[groupId]) : null;

        const lines = [];
        lines.push('┃ ⚙️ *BOT CONFIGURATION & SETTINGS*');
        lines.push('┃');
        lines.push(`┃  • Mode: *${mode.isPublic ? 'Public' : 'Private'}*`);
        lines.push(`┃  • Auto Status: *${autoStatus.enabled ? '🟢 ON' : '🔴 OFF'}*`);
        lines.push(`┃  • Autoread: *${autoread.enabled ? '🟢 ON' : '🔴 OFF'}*`);
        lines.push(`┃  • Autotyping: *${autotyping.enabled ? '🟢 ON' : '🔴 OFF'}*`);
        lines.push(`┃  • Anticall: *${anticall.enabled ? '🟢 ON' : '🔴 OFF'}*`);
        lines.push(`┃  • Auto Reaction: *${autoReaction ? '🟢 ON' : '🔴 OFF'}*`);

        if (groupId) {
            lines.push('┃');
            lines.push('┃ 📌 *Group Settings:*');
            if (antilinkOn) {
                const al = userGroupData.antilink[groupId];
                lines.push(`┃  • Antilink: *ON* (${al.action || 'delete'})`);
            } else {
                lines.push('┃  • Antilink: *OFF*');
            }
            lines.push(`┃  • Welcome: *${welcomeOn ? 'ON' : 'OFF'}*`);
            lines.push(`┃  • Goodbye: *${goodbyeOn ? 'ON' : 'OFF'}*`);
            lines.push(`┃  • Chatbot: *${chatbotOn ? 'ON' : 'OFF'}*`);
            if (antitagCfg && antitagCfg.enabled) {
                lines.push(`┃  • Antitag: *ON* (${antitagCfg.action || 'delete'})`);
            } else {
                lines.push('┃  • Antitag: *OFF*');
            }
        } else {
            lines.push('┃');
            lines.push('┃ 💡 _Per-group settings will appear when used inside a group._');
        }

        await reply(lines);
    } catch (error) {
        console.error('Error in settings command:', error);
        await reply([
            '┃ ❌ *System Error*',
            '┃ ⚠️ *Failed to read bot settings.*'
        ]);
    }
}

module.exports = settingsCommand;