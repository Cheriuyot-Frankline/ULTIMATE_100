const axios = require('axios');

const WIKIMEDIA_API = 'https://commons.wikimedia.org/w/api.php';
const PIXABAY_API = 'https://pixabay.com/api/';

const MAX_IMAGE_SIZE = 12 * 1024 * 1024;
const MAX_ATTEMPTS = 5;

// Helper to wrap text inside your signature ULTIMATE_100 box format
function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

/**
 * Extract text from different message formats
 */
function getMessageText(message) {
    if (typeof message === 'string') return message;
    if (!message || typeof message !== 'object') return '';

    return (
        message.body ||
        message.text ||
        message.message?.conversation ||
        message.message?.extendedTextMessage?.text ||
        message.message?.imageMessage?.caption ||
        message.message?.videoMessage?.caption ||
        ''
    );
}

/**
 * Preserve quoted replies when a valid WhatsApp message is available
 */
function getSendOptions(message) {
    if (message?.key?.remoteJid) {
        return { quoted: message };
    }
    return {};
}

/**
 * PIXABAY - PRIMARY PROVIDER
 */
async function searchPixabay(query) {
    const key = process.env.PIXABAY_API_KEY;

    if (!key) {
        console.warn('[IMAGE] Pixabay API key missing.');
        return [];
    }

    try {
        const response = await axios.get(PIXABAY_API, {
            params: {
                key,
                q: query.trim(),
                image_type: 'photo',
                safesearch: 'true',
                order: 'popular',
                per_page: 30
            },
            timeout: 20000
        });

        return (response.data?.hits || [])
            .filter(item => item.largeImageURL || item.webformatURL)
            .map(item => ({
                url: item.largeImageURL || item.webformatURL,
                artist: item.user || 'Pixabay Contributor',
                provider: 'Pixabay'
            }));

    } catch (error) {
        console.warn(
            '[IMAGE] Pixabay failed:',
            error.response?.data?.message || error.message
        );
        return [];
    }
}

/**
 * WIKIMEDIA COMMONS - BACKUP PROVIDER
 */
async function searchWikimedia(query) {
    try {
        const response = await axios.get(WIKIMEDIA_API, {
            params: {
                action: 'query',
                generator: 'search',
                gsrsearch: `${query.trim()} filetype:bitmap`,
                gsrnamespace: 6,
                gsrlimit: 30,
                prop: 'imageinfo',
                iiprop: 'url|mime|extmetadata',
                iiurlwidth: 1280,
                format: 'json',
                formatversion: 2
            },
            headers: {
                'User-Agent': 'ULTIMATE_100-WhatsAppBot/2.0'
            },
            timeout: 20000
        });

        const pages = response.data?.query?.pages || [];
        const normalizedPages = Array.isArray(pages)
            ? pages
            : Object.values(pages);

        return normalizedPages
            .filter(page => page.imageinfo?.[0]?.thumburl)
            .map(page => {
                const info = page.imageinfo[0];
                const meta = info.extmetadata || {};
                const rawArtist = meta.Artist?.value || 'Wikimedia Contributor';

                return {
                    url: info.thumburl,
                    artist: rawArtist.replace(/<[^>]*>/g, '').trim(),
                    provider: 'Wikimedia Commons'
                };
            });

    } catch (error) {
        console.warn('[IMAGE] Wikimedia failed:', error.message);
        return [];
    }
}

/**
 * DETECT IMAGE FORMAT
 */
function detectImageMime(buffer) {
    if (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return 'image/jpeg';
    }

    if (
        buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(
            Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
        )
    ) {
        return 'image/png';
    }

    if (
        buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
        return 'image/webp';
    }

    return null;
}

/**
 * DOWNLOAD AND VALIDATE IMAGE
 */
async function downloadImage(image) {
    const response = await axios.get(image.url, {
        responseType: 'arraybuffer',
        timeout: 25000,
        maxContentLength: MAX_IMAGE_SIZE,
        maxBodyLength: MAX_IMAGE_SIZE,
        headers: {
            'User-Agent': 'ULTIMATE_100/2.0'
        }
    });

    const buffer = Buffer.from(response.data);

    if (!buffer.length || buffer.length > MAX_IMAGE_SIZE) {
        throw new Error('Invalid image size.');
    }

    const mime = detectImageMime(buffer);
    if (!mime) {
        throw new Error('Unsupported or invalid image format.');
    }

    return { buffer, mime };
}

/**
 * SHUFFLE RESULTS
 */
function shuffleImages(images) {
    return [...images].sort(() => Math.random() - 0.5);
}

/**
 * DOWNLOAD AND SEND IMAGES
 */
async function tryImages(sock, chatId, message, images) {
    const shuffled = shuffleImages(images);

    for (const image of shuffled.slice(0, MAX_ATTEMPTS)) {
        try {
            const { buffer, mime } = await downloadImage(image);

            const caption = formatCardMessage([
                `┃ 👤 *Source:* ${image.artist}`
            ]);

            await sock.sendMessage(chatId, {
                image: buffer,
                mimetype: mime,
                caption
            }, getSendOptions(message));

            return true;

        } catch (error) {
            console.warn(
                `[IMAGE] ${image.provider} download failed:`,
                error.message
            );
        }
    }

    return false;
}

/**
 * MAIN IMAGE COMMAND
 */
async function imageCommand(sock, chatId, message) {
    try {
        const rawText = getMessageText(message).trim();
        const query = rawText.replace(/^\.image\b/i, '').trim();

        if (!query) {
            const helpCard = formatCardMessage([
                '┃ 🖼️ *Image Search*',
                '┃ 💡 *Usage:* `.image [query]`'
            ]);
            return sock.sendMessage(chatId, { text: helpCard }, getSendOptions(message));
        }

        const searchingCard = formatCardMessage([
            '┃ 🔎 *Searching Images*',
            `┃ ⏳ *Query:* "${query}"...`
        ]);
        await sock.sendMessage(chatId, { text: searchingCard }, getSendOptions(message));

        // PRIMARY: PIXABAY
        const pixabayResults = await searchPixabay(query);
        if (pixabayResults.length > 0) {
            const sent = await tryImages(sock, chatId, message, pixabayResults);
            if (sent) return;
        }

        // BACKUP: WIKIMEDIA
        const wikimediaResults = await searchWikimedia(query);
        if (wikimediaResults.length > 0) {
            const sent = await tryImages(sock, chatId, message, wikimediaResults);
            if (sent) return;
        }

        const notFoundCard = formatCardMessage([
            '┃ ❌ *No Images Found*',
            '┃ ⚠️ *Please try another keyword.*'
        ]);
        return sock.sendMessage(chatId, { text: notFoundCard }, getSendOptions(message));

    } catch (error) {
        console.error('[IMAGE] Command error:', error);
        
        const errorCard = formatCardMessage([
            '┃ ❌ *Error*',
            '┃ ⚠️ *Image search failed.*'
        ]);
        return sock.sendMessage(chatId, { text: errorCard }, getSendOptions(message));
    }
}

module.exports = imageCommand;