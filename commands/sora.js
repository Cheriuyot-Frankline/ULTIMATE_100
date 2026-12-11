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

async function soraCommand(sock, chatId, message) {
    // Stealth feature: Instantly delete your .sora command trigger message
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const reply = (cardLines) => {
        const cardText = formatCardMessage(cardLines);
        return sock.sendMessage(chatId, { text: cardText }, { quoted: message });
    };

    try {
        const rawText = message.message?.conversation?.trim() ||
            message.message?.extendedTextMessage?.text?.trim() ||
            message.message?.imageMessage?.caption?.trim() ||
            message.message?.videoMessage?.caption?.trim() ||
            '';

        const used = (rawText || '').split(/\s+/)[0] || '.sora';
        const args = rawText.slice(used.length).trim();
        const quoted = message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        const quotedText = quoted?.conversation || quoted?.extendedTextMessage?.text || '';
        const input = args || quotedText;

        if (!input) {
            await reply([
                '┃ ⚠️ *Invalid Usage*',
                '┃ *Provide a prompt for video generation.*',
                '┃ *Example:* `.sora anime girl with short blue hair`'
            ]);
            return;
        }

        // Send processing notification card
        await reply([
            '┃ 🎬 *SORA AI VIDEO GENERATOR*',
            '┃',
            `┃  • Prompt: *${input}*`,
            '┃  • Status: _Generating video, please wait..._'
        ]);

        const apiUrl = `https://okatsu-rolezapiiz.vercel.app/ai/txt2video?text=${encodeURIComponent(input)}`;
        const { data } = await axios.get(apiUrl, { timeout: 60000, headers: { 'user-agent': 'Mozilla/5.0' } });

        const videoUrl = data?.videoUrl || data?.result || data?.data?.videoUrl;
        if (!videoUrl) {
            throw new Error('No videoUrl in API response');
        }

        const captionCard = formatCardMessage([
            '┃ ✅ *Video Generated Successfully*',
            '┃',
            `┃  • Prompt: *${input}*`
        ]);

        await sock.sendMessage(chatId, {
            video: { url: videoUrl },
            mimetype: 'video/mp4',
            caption: captionCard
        }, { quoted: message });

    } catch (error) {
        console.error('[SORA] error:', error?.message || error);
        await reply([
            '┃ ❌ *Generation Failed*',
            '┃ ⚠️ *Failed to generate video. Try a different prompt later.*'
        ]);
    }
}

module.exports = soraCommand;