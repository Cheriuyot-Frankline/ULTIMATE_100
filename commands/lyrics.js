/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Lyrics Command - Fetch song lyrics using lrclib.net with card formatting
 */

const fetch = require('node-fetch');

const CARD_MAX_WIDTH = 38;

function wrapLine(text, maxWidth = CARD_MAX_WIDTH) {
    const clean = String(text ?? '').trim();
    if (!clean) return [''];
    if (clean.length <= maxWidth) return [clean];

    const words = clean.split(/\s+/);
    const wrapped = [];
    let current = '';

    for (const word of words) {
        if (word.length > maxWidth) {
            if (current) {
                wrapped.push(current);
                current = '';
            }
            for (let i = 0; i < word.length; i += maxWidth) {
                wrapped.push(word.slice(i, i + maxWidth));
            }
            continue;
        }

        const candidate = current ? `${current} ${word}` : word;
        if (candidate.length <= maxWidth) {
            current = candidate;
        } else {
            wrapped.push(current);
            current = word;
        }
    }

    if (current) wrapped.push(current);
    return wrapped;
}

function formatCardMessage(lines, maxWidth = CARD_MAX_WIDTH) {
    const expanded = [];

    for (const line of lines) {
        if (!line) {
            expanded.push('┃');
            continue;
        }

        const parts = wrapLine(line, maxWidth);
        for (const part of parts) {
            expanded.push(part ? `┃ ${part}` : '┃');
        }
    }

    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${expanded.join('\n')}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

function stripSyncedTimestamps(synced = '') {
    return String(synced)
        .replace(/^\s*\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]\s*/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function pickTrackWithLyrics(results) {
    if (!Array.isArray(results) || results.length === 0) return null;

    for (const item of results) {
        const plain = typeof item?.plainLyrics === 'string' ? item.plainLyrics.trim() : '';
        if (plain) {
            return { track: item, lyrics: plain };
        }
    }

    for (const item of results) {
        const synced = typeof item?.syncedLyrics === 'string' ? stripSyncedTimestamps(item.syncedLyrics) : '';
        if (synced) {
            return { track: item, lyrics: synced };
        }
    }

    return null;
}

async function lyricsCommand(sock, chatId, songTitle, message) {
    const query = typeof songTitle === 'string' ? songTitle.trim() : '';

    if (!query) {
        const usageMsg = formatCardMessage([
            '❌ *Missing Song Title*',
            '💡 *Usage:* `.lyrics <song name>`'
        ]);
        await sock.sendMessage(chatId, { text: usageMsg }, { quoted: message });
        return;
    }

    try {
        const apiUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`;
        const res = await fetch(apiUrl, {
            headers: {
                'User-Agent': 'ULTIMATE_100 WhatsApp Bot (https://github.com)'
            }
        });

        if (!res.ok) {
            throw new Error(`API responded with status ${res.status}`);
        }

        const data = await res.json();
        const match = pickTrackWithLyrics(data);

        if (!match || !match.lyrics) {
            const notFoundMsg = formatCardMessage([
                '❌ *Lyrics Not Found*',
                `⚠️ *Could not find lyrics for "${query}".*`
            ]);
            await sock.sendMessage(chatId, { text: notFoundMsg }, { quoted: message });
            return;
        }

        const { track, lyrics } = match;
        const maxChars = 3500;
        const truncatedLyrics =
            lyrics.length > maxChars
                ? `${lyrics.slice(0, maxChars).trimEnd()}\n… (truncated)`
                : lyrics;

        const trackTitle = track.trackName || query;
        const artistName = track.artistName || 'Unknown Artist';

        const cardLines = [
            `🎶 *${trackTitle} - ${artistName}*`,
            '',
            ...truncatedLyrics.split('\n')
        ];

        const lyricsCard = formatCardMessage(cardLines);
        await sock.sendMessage(chatId, { text: lyricsCard }, { quoted: message });
    } catch (error) {
        console.error('[ULTIMATE_100 LYRICS ERROR]:', error.message || error);
        const errorMsg = formatCardMessage([
            '❌ *Lyrics Fetch Failed*',
            `⚠️ *An error occurred while fetching lyrics for "${query}".*`
        ]);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
    }
}

module.exports = { lyricsCommand };