/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Meme Command
 */

const fetch = require('node-fetch');

const ALLOWED_SUBREDDITS = new Set([
    'wholesomememes',
    'memes',
    'dankmemes',
    'programmerhumor',
    'me_irl'
]);

function formatCardMessage(titleLines) {
    const content = titleLines.map(line => (line ? `┃ ${line}` : '┃')).join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

async function readImageBuffer(response) {
    if (typeof response.buffer === 'function') {
        return response.buffer();
    }
    const ab = await response.arrayBuffer();
    return Buffer.from(ab);
}

function extractArgs(message) {
    const text =
        message?.message?.conversation ||
        message?.message?.extendedTextMessage?.text ||
        '';
    return text.trim().split(/\s+/).slice(1);
}

async function memeCommand(sock, chatId, message) {
    try {
        const args = extractArgs(message);
        const requested = (args[0] || 'wholesomememes').toLowerCase().replace(/^r\//, '');
        const subreddit = ALLOWED_SUBREDDITS.has(requested) ? requested : 'wholesomememes';

        const apiResponse = await fetch(
            `https://meme-api.com/gimme/${subreddit}`,
            { timeout: 15000 }
        );

        if (!apiResponse.ok) {
            throw new Error(`Meme API error: ${apiResponse.status}`);
        }

        const meme = await apiResponse.json();

        if (!meme?.url || meme.nsfw || meme.spoiler) {
            throw new Error('The API did not return a suitable meme.');
        }

        const imageResponse = await fetch(meme.url, { timeout: 15000 });

        if (!imageResponse.ok) {
            throw new Error('Could not download the meme image.');
        }

        const contentType = (imageResponse.headers.get('content-type') || '').toLowerCase();

        if (!contentType.startsWith('image/')) {
            throw new Error('The meme link did not return an image.');
        }

        const imageBuffer = await readImageBuffer(imageResponse);

        const captionLines = [
            '😂 *MEME DROP*',
            `• *Title:* ${meme.title || 'Here’s a meme 😄'}`,
            `• *Subreddit:* r/${meme.subreddit || subreddit}`
        ];

        if (meme.postLink) {
            captionLines.push(`• *Source:* ${meme.postLink}`);
        }

        await sock.sendMessage(
            chatId,
            {
                image: imageBuffer,
                caption: formatCardMessage(captionLines)
            },
            { quoted: message }
        );
    } catch (error) {
        console.error('[ULTIMATE_100 MEME ERROR]:', error.message || error);

        await sock.sendMessage(
            chatId,
            {
                text: formatCardMessage([
                    '❌ *MEME UNAVAILABLE*',
                    'Could not fetch a meme right now.',
                    'Please try again later.'
                ])
            },
            { quoted: message }
        );
    }
}

module.exports = memeCommand;