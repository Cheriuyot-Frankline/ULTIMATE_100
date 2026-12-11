/**
- ULTIMATE_100 - A WhatsApp Bot
- TTS Command - Convert text to speech with custom card styling & stealth delete
 */

const gTTS = require('gtts');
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

async function ttsCommand(sock, chatId, text, message, language = 'en') {
    // Stealth feature: Instantly delete your .tts command trigger message
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const reply = (cardLines) => {
        const cardText = formatCardMessage(cardLines);
        return sock.sendMessage(chatId, { text: cardText }, { quoted: message });
    };

    try {
        if (!text || !text.trim()) {
            await reply([
                '┃ ❌ *Missing Text*',
                '┃ 💡 *Usage:* `.tts <your text>`',
                '┃ *Example:* `.tts Hello world`'
            ]);
            return;
        }

        const fileName = `tts-${Date.now()}.mp3`;
        const filePath = path.join(__dirname, '..', 'assets', fileName);

        // Ensure assets directory exists
        const assetsDir = path.dirname(filePath);
        if (!fs.existsSync(assetsDir)) {
            fs.mkdirSync(assetsDir, { recursive: true });
        }

        const ttsInstance = new gTTS(text, language);
        
        ttsInstance.save(filePath, async function (err) {
            try {
                if (err) {
                    await reply([
                        '┃ ❌ *TTS Generation Failed*',
                        '┃ ⚠️ *Could not convert text to speech.*'
                    ]);
                    return;
                }

                await sock.sendMessage(chatId, {
                    audio: { url: filePath },
                    mimetype: 'audio/mpeg',
                    ptt: false
                }, { quoted: message });

                if (fs.existsSync(filePath)) {
                    fs.unlinkSync(filePath);
                }
            } catch (innerErr) {
                console.error('Error sending TTS audio:', innerErr);
                if (fs.existsSync(filePath)) {
                    fs.unlinkSync(filePath);
                }
            }
        });

    } catch (error) {
        console.error('Error in tts command:', error);
        await reply([
            '┃ ❌ *System Error*',
            '┃ ⚠️ *An unexpected error occurred.*'
        ]);
    }
}

module.exports = ttsCommand;