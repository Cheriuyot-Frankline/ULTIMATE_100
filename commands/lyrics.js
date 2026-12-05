/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Lyrics Command - Fetch song lyrics using lrclib.net with card formatting
 */

const fetch = require('node-fetch');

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

async function lyricsCommand(sock, chatId, songTitle, message) {
    if (!songTitle) {
        const usageMsg = formatCardMessage([
            '┃ ❌ *Missing Song Title*',
            '┃ 💡 *Usage:* `.lyrics <song name>`'
        ]);
        await sock.sendMessage(chatId, { text: usageMsg }, { quoted: message });
        return;
    }

    try {
        const apiUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(songTitle)}`;
        const res = await fetch(apiUrl, {
            headers: {
                'User-Agent': 'ULTIMATE_100 WhatsApp Bot (https://github.com)'
            }
        });
        
        if (!res.ok) {
            throw new Error(`API responded with status ${res.status}`);
        }
        
        const data = await res.json();
        const track = Array.isArray(data) && data.length > 0 ? data[0] : null;
        const lyrics = track && track.plainLyrics ? track.plainLyrics : null;
        
        if (!lyrics) {
            const notFoundMsg = formatCardMessage([
                '┃ ❌ *Lyrics Not Found*',
                `┃ ⚠️ *Could not find lyrics for "${songTitle}".*`
            ]);
            await sock.sendMessage(chatId, { text: notFoundMsg }, { quoted: message });
            return;
        }

        const maxChars = 3800;
        const truncatedLyrics = lyrics.length > maxChars ? lyrics.slice(0, maxChars) + '...' : lyrics;

        const trackTitle = track.trackName || songTitle;
        const artistName = track.artistName || 'Unknown Artist';

        const lyricsCard = formatCardMessage([
            `┃ 🎶 *${trackTitle} - ${artistName}*`,
            '┃',
            ...truncatedLyrics.split('\n').map(line => `┃ ${line}`)
        ]);

        await sock.sendMessage(chatId, { text: lyricsCard }, { quoted: message });
    } catch (error) {
        console.error('Error in lyrics command:', error);
        const errorMsg = formatCardMessage([
            '┃ ❌ *Lyrics Fetch Failed*',
            `┃ ⚠️ *An error occurred while fetching lyrics for "${songTitle}".*`
        ]);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
    }
}

module.exports = { lyricsCommand };