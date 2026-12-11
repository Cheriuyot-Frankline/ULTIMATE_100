const fetch = require('node-fetch');
const settings = require('../settings');

module.exports = async function quoteCommand(sock, chatId, message) {
    try {
        const apiKey = settings.shizoApiKey || settings.apiKeys?.shizoApiKey || 'shizo';
        const url = `https://shizoapi.onrender.com/api/texts/quotes?apikey=${encodeURIComponent(apiKey)}`;

        const res = await fetch(url, { timeout: 15000 });
        if (!res.ok) {
            const errBody = await res.text();
            throw new Error(`HTTP ${res.status}: ${errBody}`);
        }

        const json = await res.json();
        const quoteMessage =
            json?.result ||
            json?.quote ||
            json?.data?.quote ||
            json?.data?.result;

        if (!quoteMessage) {
            throw new Error('Empty quote response from API');
        }

        const formattedText =
            `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
            `┃ 💬 *Quote:*\n` +
            `┃ _${quoteMessage}_\n` +
            `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
            `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`;

        await sock.sendMessage(chatId, { text: formattedText }, { quoted: message });
    } catch (error) {
        console.error('Error in quote command:', error);
        await sock.sendMessage(
            chatId,
            { text: '❌ Failed to get quote. Please try again later!' },
            { quoted: message }
        );
    }
};