const yts = require('yt-search');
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

async function playCommand(sock, chatId, message) {
    try {
        const text = message.message?.conversation?.trim() || 
                      message.message?.extendedTextMessage?.text?.trim() || '';
        
        const searchQuery = text.replace(/^\.(?:play|song|ytmp4)\s*/i, '').trim();
        
        if (!searchQuery) {
            const usageCard = formatCardMessage([
                '┃ 🎵 *YouTube Audio Downloader*',
                '┃',
                '┃ 📌 *Usage:*',
                '┃  • `.play <song name or link>`',
                '┃',
                '┃ 💡 *Example:* `.play faded alan walker`'
            ]);
            await sock.sendMessage(chatId, { text: usageCard }, { quoted: message });
            return;
        }

        const waitCard = formatCardMessage([
            '┃ 🔍 *Searching YouTube*',
            `┃ ⏳ *Finding:* "${searchQuery}"...`
        ]);
        await sock.sendMessage(chatId, { text: waitCard }, { quoted: message });

        const searchResult = await yts(searchQuery);
        const videos = searchResult?.videos || [];

        if (videos.length === 0) {
            const errCard = formatCardMessage([
                '┃ ❌ *Search Failed*',
                '┃ ⚠️ *No songs or videos found matching your query.*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
            return;
        }

        const video = videos[0];
        const urlYt = video.url;

        const downloadingCard = formatCardMessage([
            '┃ 📥 *Downloading Audio*',
            `┃ 📌 *Title:* ${video.title}`,
            `┃ ⏱️ *Duration:* ${video.timestamp}`,
            '┃ ⏳ *Processing stream safely...*'
        ]);
        await sock.sendMessage(chatId, { text: downloadingCard }, { quoted: message });

        let audioUrl = null;
        let title = video.title;

        // ==========================================
        // SAFE API FALLBACK WITH CRASH PROTECTION
        // ==========================================

        // 1. Try Primary API (Keith)
        try {
            const response = await axios.get(`https://apis-keith.vercel.app/download/dlmp3?url=${encodeURIComponent(urlYt)}`, { 
                timeout: 25000,
                validateStatus: status => status === 200 // Only accept true 200 OK responses
            });
            const data = response.data;
            if (data && data.status && data.result?.downloadUrl) {
                audioUrl = data.result.downloadUrl;
                title = data.result.title || video.title;
            }
        } catch (err) {
            console.warn('[Play] Primary API failed safely:', err.message);
        }

        // 2. Try Fallback API (Silvatech) if primary failed
        if (!audioUrl) {
            try {
                const fbResponse = await axios.post('https://downloader.silvatechs.com/api/public/download', {
                    q: urlYt,
                    format: 'mp3'
                }, { 
                    timeout: 25000,
                    validateStatus: status => status === 200
                });

                const fbData = fbResponse.data;
                if (fbData && fbData.status && fbData.result?.download_url) {
                    audioUrl = fbData.result.download_url;
                    title = fbData.caption || video.title;
                }
            } catch (err) {
                console.warn('[Play] Fallback API failed safely:', err.message);
            }
        }

        // Validate final stream URL before dispatching to Baileys
        if (!audioUrl || typeof audioUrl !== 'string' || !audioUrl.startsWith('http')) {
            const apiErrCard = formatCardMessage([
                '┃ ❌ *Download Stream Error*',
                '┃ ⚠️ *The streaming server returned an invalid link or format.*'
            ]);
            await sock.sendMessage(chatId, { text: apiErrCard }, { quoted: message });
            return;
        }

        // Safe Audio Dispatch
        await sock.sendMessage(chatId, {
            audio: { url: audioUrl },
            mimetype: "audio/mpeg",
            fileName: `${title.replace(/[^\w\s]/gi, '').trim() || 'audio'}.mp3`
        }, { quoted: message });

    } catch (error) {
        console.error('Safe Error Catch in playCommand:', error?.message || error);
        try {
            const sysErrCard = formatCardMessage([
                '┃ ❌ *System Error*',
                '┃ ⚠️ *An unexpected error occurred while processing the download.*'
            ]);
            await sock.sendMessage(chatId, { text: sysErrCard }, { quoted: message });
        } catch {}
    }
}

module.exports = playCommand;