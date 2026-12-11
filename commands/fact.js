const fs = require('fs');
const path = require('path');

/**
 
 * ULTIMATE_100 Production-Grade Edition
 */
async function ultimateFactsCommand(sock, chatId, message) {
  try {
    // Curated random facts collection
    const facts = [
      "A pregnant goldfish is called a twit.",
      "The average person's left hand does 56% of the typing.",
      "Your heart beats over 100,000 times a day!"
    ];

    // Formatted box layout matching your design
    let txt = `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n`;
    txt += `┃ 🧠 *Random Facts Collection:*\n`;
    txt += `┃ 💡 *Fact 1:* ${facts[0]}\n`;
    txt += `┃ 💡 *Fact 2:* ${facts[1]}\n`;
    txt += `┃ 💡 *Fact 3:* ${facts[2]}\n`;
    txt += `╰━━━━━━━━━━━━━━━━━━━╯\n\n`;
    txt += `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`;

    // Dynamic asset path resolution for 'botpic' supporting common image formats
    const assetDir = path.join(__dirname, '../assets');
    const extensions = ['.jpg', '.jpeg', '.png', '.webp'];
    let imgPath = null;

    for (const ext of extensions) {
      const candidate = path.join(assetDir, `botpic${ext}`);
      if (fs.existsSync(candidate)) {
        imgPath = candidate;
        break;
      }
    }

    // Send message with image if botpic exists, otherwise fallback to text-only
    if (imgPath) {
      const imgBuffer = fs.readFileSync(imgPath);
      await sock.sendMessage(chatId, { image: imgBuffer, caption: txt }, { quoted: message });
    } else {
      console.warn('ULTIMATE_100 Warning: "botpic" asset not found in assets folder. Sending text-only fallback.');
      await sock.sendMessage(chatId, { text: txt }, { quoted: message });
    }
  } catch (error) {
    console.error('ULTIMATE_100 Error in ultimateFactsCommand:', error);
    await sock.sendMessage(chatId, { text: '❌ Failed to execute ULTIMATE_100 facts command.' }, { quoted: message });
  }
}

module.exports = ultimateFactsCommand;