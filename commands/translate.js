const fetch = require('node-fetch');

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

async function handleTranslateCommand(sock, chatId, message, match) {
    // Stealth feature: Instantly delete your command trigger message
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const reply = (cardLines) => {
        const cardText = formatCardMessage(cardLines);
        return sock.sendMessage(chatId, { text: cardText }, { quoted: message });
    };

    try {
        // Show typing indicator
        await sock.presenceSubscribe(chatId);
        await sock.sendPresenceUpdate('composing', chatId);

        let textToTranslate = '';
        let lang = '';

        // Check if it's a reply
        const quotedMessage = message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        if (quotedMessage) {
            // Get text from quoted message
            textToTranslate = quotedMessage.conversation || 
                            quotedMessage.extendedTextMessage?.text || 
                            quotedMessage.imageMessage?.caption || 
                            quotedMessage.videoMessage?.caption || 
                            '';

            // Get language from command
            lang = match.trim();
        } else {
            // Parse command arguments for direct message
            const args = match.trim().split(' ');
            if (args.length < 2) {
                await reply([
                    '┃ 🌐 *TRANSLATOR GUIDE*',
                    '┃',
                    '┃ *Usage:*',
                    '┃  1. Reply to msg: `.translate <lang>`',
                    '┃  2. Type: `.translate <text> <lang>`',
                    '┃',
                    '┃ *Example:* `.translate hello fr`',
                    '┃',
                    '┃ *Codes:* `fr`, `es`, `de`, `it`, `pt`, `ru`, `ja`, `ko`, `zh`, `ar`, `hi`'
                ]);
                return;
            }

            lang = args.pop(); // Get language code
            textToTranslate = args.join(' '); // Get text to translate
        }

        if (!textToTranslate) {
            await reply([
                '┃ ❌ *Missing Text*',
                '┃ ⚠️ *No text found to translate. Provide text or reply to a message.*'
            ]);
            return;
        }

        // Try multiple translation APIs in sequence
        let translatedText = null;

        // Try API 1 (Google Translate API)
        try {
            const response = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${lang}&dt=t&q=${encodeURIComponent(textToTranslate)}`);
            if (response.ok) {
                const data = await response.json();
                if (data && data[0] && data[0][0] && data[0][0][0]) {
                    translatedText = data[0][0][0];
                }
            }
        } catch {}

        // If API 1 fails, try API 2 (MyMemory)
        if (!translatedText) {
            try {
                const response = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(textToTranslate)}&langpair=auto|${lang}`);
                if (response.ok) {
                    const data = await response.json();
                    if (data?.responseData?.translatedText) {
                        translatedText = data.responseData.translatedText;
                    }
                }
            } catch {}
        }

        // If API 2 fails, try API 3 (Dreaded API)
        if (!translatedText) {
            try {
                const response = await fetch(`https://api.dreaded.site/api/translate?text=${encodeURIComponent(textToTranslate)}&lang=${lang}`);
                if (response.ok) {
                    const data = await response.json();
                    if (data?.translated) {
                        translatedText = data.translated;
                    }
                }
            } catch {}
        }

        if (!translatedText) {
            throw new Error('All translation APIs failed');
        }

        // Send branded translation result
        await reply([
            '┃ 🌐 *TRANSLATION RESULT*',
            '┃',
            `┃  • *Original:* ${textToTranslate}`,
            `┃  • *Target:* [${lang.toUpperCase()}]`,
            '┃',
            `┃ *Translated:*`,
            `┃ ${translatedText}`
        ]);

    } catch (error) {
        console.error('❌ Error in translate command:', error);
        await reply([
            '┃ ❌ *Translation Failed*',
            '┃ ⚠️ *Failed to translate text. Try again later.*'
        ]);
    }
}

module.exports = {
    handleTranslateCommand
};