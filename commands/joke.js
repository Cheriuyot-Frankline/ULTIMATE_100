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
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀ᴛᴇ_𝟏𝟎𝟎_`
    );
}

module.exports = async function (sock, chatId, message) {
    try {
        // Fetch 3 jokes concurrently from icanhazdadjoke
        const jokePromises = Array.from({ length: 3 }, () => 
            axios.get('https://icanhazdadjoke.com/', {
                headers: { Accept: 'application/json' }
            })
        );

        const responses = await Promise.all(jokePromises);
        const jokes = responses.map((res, index) => `┃  ${index + 1}. "${res.data.joke}"`);

        const jokeCard = formatCardMessage([
            '┃ 😂 *Dad Jokes Collection*',
            '┃',
            ...jokes
        ]);

        await sock.sendMessage(chatId, { text: jokeCard }, { quoted: message });
    } catch (error) {
        console.error('Error fetching jokes:', error);
        const errCard = formatCardMessage([
            '┃ ❌ *Fetch Failed*',
            '┃ ⚠️ *Could not fetch jokes right now. Try again later.*'
        ]);
        await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
    }
};