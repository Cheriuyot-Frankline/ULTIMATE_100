/**
 * - ULTIMATE_100 - WhatsApp Bot
 * - Instagram Media Downloader
 * - Supports Reels, Posts and Carousel Media
 */

const { igdl } = require('ruhend-scraper');
const axios = require('axios');

const processedMessages = new Set();

const MAX_MEDIA = 10;
const DOWNLOAD_DELAY = 1000;

// Consistent box formatter matching your working commands
function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

function getMessageText(message) {
    return (
        message?.message?.conversation ||
        message?.message?.extendedTextMessage?.text ||
        message?.message?.imageMessage?.caption ||
        message?.message?.videoMessage?.caption ||
        ''
    );
}

function extractInstagramUrl(text) {
    const match = text.match(
        /https?:\/\/(?:www\.)?(?:instagram\.com|instagr\.am)\/[^\s]+/i
    );

    if (!match) return null;
    return match[0].replace(/[.,!?]+$/, '');
}

function extractUniqueMedia(mediaData) {
    const uniqueMedia = [];
    const seenUrls = new Set();

    for (const media of mediaData || []) {
        if (!media?.url || seenUrls.has(media.url)) continue;
        seenUrls.add(media.url);
        uniqueMedia.push(media);
    }

    return uniqueMedia;
}

function isVideoMedia(media, instagramUrl) {
    const mediaUrl = media.url.split('?')[0];

    return (
        media.type?.toLowerCase() === 'video' ||
        /\.(mp4|mov|avi|mkv|webm)$/i.test(mediaUrl) ||
        /\/(?:reel|tv)\//i.test(instagramUrl)
    );
}

// Download media into a Buffer before sending
async function downloadMedia(url) {
    if (!url || !/^https:\/\//i.test(url)) {
        throw new Error('Invalid media URL');
    }

    const response = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 30000,
        maxContentLength: 50 * 1024 * 1024,
        maxBodyLength: 50 * 1024 * 1024,
        headers: {
            'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
            'Referer': 'https://www.instagram.com/'
        }
    });

    const buffer = Buffer.from(response.data);

    if (!buffer.length) {
        throw new Error('Downloaded media is empty');
    }

    return {
        buffer,
        contentType: response.headers['content-type'] || ''
    };
}

function getSendOptions(message) {
    if (message?.key?.remoteJid) {
        return { quoted: message };
    }
    return {};
}

async function instagramCommand(sock, chatId, message) {
    const messageId = message?.key?.id;

    try {
        if (!messageId || !chatId) return;

        if (processedMessages.has(messageId)) return;
        processedMessages.add(messageId);

        setTimeout(() => {
            processedMessages.delete(messageId);
        }, 5 * 60 * 1000);

        const text = getMessageText(message);
        const instagramUrl = extractInstagramUrl(text);

        if (!instagramUrl) {
            const missingCard = formatCardMessage([
                '┃ ❌ *Instagram Link Missing!*',
                '┃',
                '┃ 📌 *Usage:*',
                '┃  • `.instagram [url]`',
                '┃  • `.insta [url]`'
            ]);
            return await sock.sendMessage(chatId, { text: missingCard }, getSendOptions(message));
        }

        await sock.sendMessage(chatId, {
            react: {
                text: '⏳',
                key: message.key
            }
        });

        console.log(`[INSTAGRAM] Download requested: ${instagramUrl}`);

        const downloadData = await igdl(instagramUrl);
        console.log('[INSTAGRAM] Scraper response:', JSON.stringify(downloadData, null, 2));

        if (!downloadData?.data || !downloadData.data.length) {
            const notFoundCard = formatCardMessage([
                '┃ ❌ *Media Not Found!*',
                '┃ ⚠️ *Post may be private or unsupported.*'
            ]);
            return await sock.sendMessage(chatId, { text: notFoundCard }, getSendOptions(message));
        }

        const mediaItems = extractUniqueMedia(downloadData.data);
        const mediaToSend = mediaItems.slice(0, MAX_MEDIA);

        if (!mediaToSend.length) {
            const emptyCard = formatCardMessage([
                '┃ ❌ *No Downloadable Media!*',
                '┃ ⚠️ *No valid media streams found.*'
            ]);
            return await sock.sendMessage(chatId, { text: emptyCard }, getSendOptions(message));
        }

        let successful = 0;

        for (let i = 0; i < mediaToSend.length; i++) {
            const media = mediaToSend[i];

            try {
                console.log(`[INSTAGRAM] Downloading media ${i + 1}`);

                const downloaded = await downloadMedia(media.url);
                const video = isVideoMedia(media, instagramUrl);

                const cardCaption = formatCardMessage([
                    video ? '┃ 🎬 *Instagram Video*' : '┃ 📸 *Instagram Image*',
                    `┃ 📁 *Item:* ${i + 1}/${mediaToSend.length}`
                ]);

                if (video) {
                    await sock.sendMessage(chatId, {
                        video: downloaded.buffer,
                        mimetype: downloaded.contentType.startsWith('video/')
                            ? downloaded.contentType
                            : 'video/mp4',
                        caption: cardCaption
                    }, getSendOptions(message));
                } else {
                    await sock.sendMessage(chatId, {
                        image: downloaded.buffer,
                        mimetype: downloaded.contentType.startsWith('image/')
                            ? downloaded.contentType
                            : 'image/jpeg',
                        caption: cardCaption
                    }, getSendOptions(message));
                }

                successful++;
                console.log(`[INSTAGRAM] Media ${i + 1} sent successfully`);

                if (i < mediaToSend.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, DOWNLOAD_DELAY));
                }

            } catch (mediaError) {
                console.error(`[INSTAGRAM] Media ${i + 1} failed:`, mediaError.message);
            }
        }

        const statusCard = formatCardMessage([
            successful > 0 ? '┃ ✅ *Download Complete!*' : '┃ ❌ *Download Failed!*',
            `┃ 📥 *Sent:* ${successful}/${mediaToSend.length}`
        ]);
        await sock.sendMessage(chatId, { text: statusCard }, getSendOptions(message));

    } catch (error) {
        console.error('[INSTAGRAM] Command error:', error);

        const errorCard = formatCardMessage([
            '┃ ❌ *Command Error*',
            '┃ ⚠️ *Failed to process link.*'
        ]);
        await sock.sendMessage(chatId, { text: errorCard }, getSendOptions(message));
    }
}

module.exports = instagramCommand;