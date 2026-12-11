const axios = require('axios');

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

async function defineCommand(sock, chatId, message) {
    try {
        const text = message.message?.conversation?.trim() || 
                      message.message?.extendedTextMessage?.text?.trim() || '';
        
        const word = text.replace(/^\.define\s*/i, '').trim();

        if (!word) {
            const usageCard = formatCardMessage([
                '┃ 📖 *English Dictionary*',
                '┃',
                '┃ 📌 *Usage:*',
                '┃  • `.define <word>`',
                '┃',
                '┃ 💡 *Example:* `.define resilience`'
            ]);
            await sock.sendMessage(chatId, { text: usageCard }, { quoted: message });
            return;
        }

        const waitCard = formatCardMessage([
            '┃ 🔍 *Dictionary Search*',
            `┃ ⏳ *Looking up:* "${word}"...`
        ]);
        await sock.sendMessage(chatId, { text: waitCard }, { quoted: message });

        // Fetch definition from Free Dictionary API
        const response = await axios.get(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
            timeout: 15000,
            validateStatus: status => status === 200
        });

        const entry = response.data?.[0];
        if (!entry) {
            const errCard = formatCardMessage([
                '┃ ❌ *Not Found*',
                `┃ ⚠️ *No definition found for "${word}".*`
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
            return;
        }

        const phonetic = entry.phonetic || entry.phonetics?.find(p => p.text)?.text || '';
        const meaningObj = entry.meanings?.[0];
        const partOfSpeech = meaningObj?.partOfSpeech || 'noun';
        const definitionData = meaningObj?.definitions?.[0];

        const definition = definitionData?.definition || 'No definition available.';
        const example = definitionData?.example ? `\n┃ 💬 *Example:* "${definitionData.example}"` : '';

        const resultCard = formatCardMessage([
            `┃ 📖 *Word:* ${entry.word.toUpperCase()}`,
            phonetic ? `┃ 🗣️ *Pronunciation:* ${phonetic}` : '',
            `┃ 📌 *Type:* _(${partOfSpeech})_`,
            '┃',
            `┃ 📝 *Meaning:* ${definition}`,
            example,
            '┃'
        ].filter(Boolean));

        await sock.sendMessage(chatId, { text: resultCard }, { quoted: message });

    } catch (error) {
        if (error.response?.status === 404) {
            const notFoundCard = formatCardMessage([
                '┃ ❌ *Word Not Found*',
                '┃ ⚠️ *Please check your spelling and try again.*'
            ]);
            await sock.sendMessage(chatId, { text: notFoundCard }, { quoted: message });
            return;
        }

        console.error('Error in define command:', error?.message || error);
        const sysErrCard = formatCardMessage([
            '┃ ❌ *System Error*',
            '┃ ⚠️ *Failed to fetch dictionary definition.*'
        ]);
        await sock.sendMessage(chatId, { text: sysErrCard }, { quoted: message });
    }
}

module.exports = defineCommand;