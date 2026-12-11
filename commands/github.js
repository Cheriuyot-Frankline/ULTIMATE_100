const moment = require('moment-timezone');
const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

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

async function githubCommand(sock, chatId, message) {
  try {
    // Updated to your correct repository path
    const repoTarget = 'Cheriuyot-Frankline/ULTIMATE_100';

    const res = await fetch(`https://api.github.com/repos/${repoTarget}`);
    if (!res.ok) throw new Error('Error fetching repository data');
    const json = await res.json();

    const lastUpdated = moment(json.updated_at).tz('Africa/Nairobi').format('DD/MM/YY - HH:mm:ss');
    const repoSizeMB = (json.size / 1024).toFixed(2);

    const githubCard = formatCardMessage([
        '┃ 📂 *ULTIMATE_100 GitHub Info*',
        '┃',
        `┃ 📌 *Name:* ${json.name}`,
        `┃ 👑 *Owner:* Eng. Frank`,
        `┃ 👁️ *Watchers:* ${json.watchers_count}`,
        `┃ 📦 *Size:* ${repoSizeMB} MB`,
        `┃ 🔄 *Last Updated:* ${lastUpdated}`,
        `┃ 🌟 *Stars:* ${json.stargazers_count}`,
        `┃ 🍴 *Forks:* ${json.forks_count}`,
        '┃',
        `┃ 🔗 *URL:* ${json.html_url}`
    ]);

    // Check for bot mini pic consistent with your alive command
    const imagePath = path.join(process.cwd(), 'pics', 'botminipic');
    let targetImagePath = imagePath;
    if (!fs.existsSync(targetImagePath) && fs.existsSync(imagePath + '.jpg')) {
        targetImagePath = imagePath + '.jpg';
    } else if (!fs.existsSync(targetImagePath) && fs.existsSync(imagePath + '.png')) {
        targetImagePath = imagePath + '.png';
    }

    if (fs.existsSync(targetImagePath)) {
        const imgBuffer = fs.readFileSync(targetImagePath);
        await sock.sendMessage(chatId, { image: imgBuffer, caption: githubCard }, { quoted: message });
    } else {
        await sock.sendMessage(chatId, { text: githubCard }, { quoted: message });
    }

  } catch (error) {
    console.error('Error in github command:', error);
    const errCard = formatCardMessage([
        '┃ ❌ *Repository Fetch Failed*',
        '┃ ⚠️ *Could not retrieve GitHub info right now.*'
    ]);
    await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
  }
}

module.exports = githubCommand;