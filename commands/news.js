/**
 * ULTIMATE_100 - A WhatsApp Bot
 * News Command - Fetch top headlines with custom card styling
 */

const axios = require('axios');

// Helper to wrap messages in the ULTIMATE_100 box format
function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

module.exports = async function (sock, chatId, message) {
    try {
        const apiKey = 'e7fbab3656c349e19194da667a972665'; // Replace with your new NewsAPI key
        const response = await axios.get(`https://newsapi.org/v2/top-headlines?country=us&apiKey=${apiKey}`);
        const articles = response.data.articles.slice(0, 5); // Get top 5 articles
        
        if (!articles || articles.length === 0) {
            throw new Error('No articles found');
        }

        let newsLines = ['┃ 📰 *Latest Top Headlines (US):*'];
        articles.forEach((article, index) => {
            newsLines.push(`┃ • *${index + 1}.* ${article.title}`);
            if (article.description) {
                newsLines.push(`┃   _${article.description.slice(0, 100)}..._`);
            }
        });

        const newsMessage = formatCardMessage(newsLines);
        await sock.sendMessage(chatId, { text: newsMessage }, { quoted: message });

    } catch (error) {
        console.error('Error fetching news:', error);
        const errorMsg = formatCardMessage([
            '┃ ❌ *Error Fetching News!*',
            '┃ ⚠️ *Could not retrieve latest headlines right now. Check your API key.*'
        ]);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
    }
};