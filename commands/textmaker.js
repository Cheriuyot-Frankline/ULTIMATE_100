const axios = require('axios');
const mumaker = require('mumaker');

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

async function textmakerCommand(sock, chatId, message, q, type) {
    // Stealth feature: Instantly delete your command trigger message
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const reply = (cardLines) => {
        const cardText = formatCardMessage(cardLines);
        return sock.sendMessage(chatId, { text: cardText }, { quoted: message });
    };

    try {
        if (!q) {
            await reply([
                '┃ ⚠️ *Invalid Usage*',
                '┃ *Please provide text to generate.*',
                `┃ *Example:* \`.${type || 'metallic'} Nick\``
            ]);
            return;
        }

        // Extract text after command keyword
        const text = q.split(' ').slice(1).join(' ');

        if (!text) {
            await reply([
                '┃ ⚠️ *Invalid Usage*',
                '┃ *Please provide text to generate.*',
                `┃ *Example:* \`.${type || 'metallic'} Nick\``
            ]);
            return;
        }

        // Send processing notification card
        await reply([
            '┃ 🎨 *TEXTMAKER GENERATOR*',
            '┃',
            `┃  • Style: *${type?.toUpperCase() || 'EFFECT'}*`,
            `┃  • Text: *${text}*`,
            '┃  • Status: _Generating image, please wait..._'
        ]);

        let result;
        switch (type) {
            case 'metallic':
                result = await mumaker.ephoto("https://en.ephoto360.com/impressive-decorative-3d-metal-text-effect-798.html", text);
                break;
            case 'ice':
                result = await mumaker.ephoto("https://en.ephoto360.com/ice-text-effect-online-101.html", text);
                break;
            case 'snow':
                result = await mumaker.ephoto("https://en.ephoto360.com/create-a-snow-3d-text-effect-free-online-621.html", text);
                break;
            case 'impressive':
                result = await mumaker.ephoto("https://en.ephoto360.com/create-3d-colorful-paint-text-effect-online-801.html", text);
                break;
            case 'matrix':
                result = await mumaker.ephoto("https://en.ephoto360.com/matrix-text-effect-154.html", text);
                break;
            case 'light':
                result = await mumaker.ephoto("https://en.ephoto360.com/light-text-effect-futuristic-technology-style-648.html", text);
                break;
            case 'neon':
                result = await mumaker.ephoto("https://en.ephoto360.com/create-colorful-neon-light-text-effects-online-797.html", text);
                break;
            case 'devil':
                result = await mumaker.ephoto("https://en.ephoto360.com/neon-devil-wings-text-effect-online-683.html", text);
                break;
            case 'purple':
                result = await mumaker.ephoto("https://en.ephoto360.com/purple-text-effect-online-100.html", text);
                break;
            case 'thunder':
                result = await mumaker.ephoto("https://en.ephoto360.com/thunder-text-effect-online-97.html", text);
                break;
            case 'leaves':
                result = await mumaker.ephoto("https://en.ephoto360.com/green-brush-text-effect-typography-maker-online-153.html", text);
                break;
            case '1917':
                result = await mumaker.ephoto("https://en.ephoto360.com/1917-style-text-effect-523.html", text);
                break;
            case 'arena':
                result = await mumaker.ephoto("https://en.ephoto360.com/create-cover-arena-of-valor-by-mastering-360.html", text);
                break;
            case 'hacker':
                result = await mumaker.ephoto("https://en.ephoto360.com/create-anonymous-hacker-avatars-cyan-neon-677.html", text);
                break;
            case 'sand':
                result = await mumaker.ephoto("https://en.ephoto360.com/write-names-and-messages-on-the-sand-online-582.html", text);
                break;
            case 'blackpink':
                result = await mumaker.ephoto("https://en.ephoto360.com/create-a-blackpink-style-logo-with-members-signatures-810.html", text);
                break;
            case 'glitch':
                result = await mumaker.ephoto("https://en.ephoto360.com/create-digital-glitch-text-effects-online-767.html", text);
                break;
            case 'fire':
                result = await mumaker.ephoto("https://en.ephoto360.com/flame-lettering-effect-372.html", text);
                break;
            default:
                await reply([
                    '┃ ❌ *Invalid Type*',
                    '┃ ⚠️ *Invalid text generator type specified.*'
                ]);
                return;
        }

        if (!result || !result.image) {
            throw new Error('No image URL received from the API');
        }

        const captionCard = formatCardMessage([
            '┃ ✅ *GENERATION SUCCESSFUL*',
            '┃',
            `┃  • Style: *${type.toUpperCase()}*`,
            `┃  • Text: *${text}*`
        ]);

        await sock.sendMessage(chatId, {
            image: { url: result.image },
            caption: captionCard
        }, { quoted: message });

    } catch (error) {
        console.error('Error in textmaker command:', error);
        await reply([
            '┃ ❌ *Generation Failed*',
            `┃ ⚠️ *Error: ${error.message || 'An error occurred'}*`
        ]);
    }
}

module.exports = textmakerCommand;