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

async function spotifyCommand(sock, chatId, message) {
    // Stealth feature: Instantly delete your .spotify command trigger message
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const reply = (cardLines, extra = {}) => {
        const cardText = formatCardMessage(cardLines);
        return sock.sendMessage(chatId, { text: cardText, ...extra }, { quoted: message });
    };

    try {
        const rawText = message.message?.conversation?.trim() ||
            message.message?.extendedTextMessage?.text?.trim() ||
            message.message?.imageMessage?.caption?.trim() ||
            message.message?.videoMessage?.caption?.trim() ||
            '';

        const used = (rawText || '').split(/\s+/)[0] || '.spotify';
        const query = rawText.slice(used.length).trim();

        if (!query) {
            await reply([
                '┃ ⚠️ *Invalid Usage*',
                '┃ *Usage:* `.spotify <song/artist>`',
                '┃ *Example:* `.spotify con calma`'
            ]);
            return;
        }

        const apiUrl = `https://okatsu-rolezapiiz.vercel.app/search/spotify?q=${encodeURIComponent(query)}`;
        const { data } = await axios.get(apiUrl, { timeout: 20000, headers: { 'user-agent': 'Mozilla/5.0' } });

        if (!data?.status || !data?.result) {
            throw new Error('No result from Spotify API');
        }

        const r = data.result;
        const audioUrl = r.audio;
        if (!audioUrl) {
            await reply([
                '┃ ❌ *Not Found*',
                '┃ ⚠️ *No downloadable audio found for this query.*'
            ]);
            return;
        }

        const trackTitle = r.title || r.name || 'Unknown Title';
        const trackArtist = r.artist || 'Unknown Artist';
        const trackDuration = r.duration || '—';
        const trackUrl = r.url || '';

        const cardLines = [
            '┃ 🎧 *SPOTIFY DOWNLOADER*',
            '┃',
            `┃  • Title: *${trackTitle}*`,
            `┃  • Artist: *${trackArtist}*`,
            `┃  • Duration: *${trackDuration}*`
        ];

        // Send thumbnail card or text card first
        if (r.thumbnails && /^https?:\/\//i.test(r.thumbnails)) {
            await sock.sendMessage(chatId, { 
                image: { url: r.thumbnails }, 
                caption: formatCardMessage(cardLines) 
            }, { quoted: message });
        } else {
            await reply(cardLines);
        }

        // Send the audio file
        const cleanFileName = `${trackTitle.replace(/[\\/:*?"<>|]/g, '')}.mp3`;
        await sock.sendMessage(chatId, {
            audio: { url: audioUrl },
            mimetype: 'audio/mpeg',
            fileName: cleanFileName,
            ptt: false
        }, { quoted: message });

    } catch (error) {
        console.error('[SPOTIFY] error:', error?.message || error);
        await reply([
            '┃ ❌ *Download Failed*',
            '┃ ⚠️ *Failed to fetch Spotify audio. Try another query later.*'
        ]);
    }
}

module.exports = spotifyCommand;