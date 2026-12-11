const axios = require('axios');

const CARD_MAX_CHARS = 34;

function splitToken(token, maxChars = CARD_MAX_CHARS) {
    if (token.length <= maxChars) return [token];
    const parts = [];
    for (let i = 0; i < token.length; i += maxChars) {
        parts.push(token.slice(i, i + maxChars));
    }
    return parts;
}

function wrapCardLine(line, maxChars = CARD_MAX_CHARS) {
    const raw = String(line ?? '');
    if (!raw.trim()) return ['┃'];

    const words = raw.trim().split(/\s+/);
    const out = [];
    let current = '';

    for (const word of words) {
        for (const chunk of splitToken(word, maxChars)) {
            if (!current) {
                current = chunk;
            } else if (`${current} ${chunk}`.length <= maxChars) {
                current = `${current} ${chunk}`;
            } else {
                out.push(`┃ ${current}`);
                current = chunk;
            }
        }
    }

    if (current) out.push(`┃ ${current}`);
    return out;
}

function formatCardMessage(titleLines) {
    const body = titleLines.flatMap(line => wrapCardLine(line, CARD_MAX_CHARS)).join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${body}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

async function fetchSingleJoke() {
    const res = await axios.get('https://icanhazdadjoke.com/', {
        timeout: 10000,
        headers: {
            Accept: 'application/json',
            'User-Agent': 'ULTIMATE_100 WhatsApp Bot'
        }
    });
    return typeof res.data?.joke === 'string' ? res.data.joke.trim() : '';
}

module.exports = async function (sock, chatId, message) {
    try {
        const results = await Promise.allSettled([
            fetchSingleJoke(),
            fetchSingleJoke(),
            fetchSingleJoke(),
            fetchSingleJoke()
        ]);

        const uniqueJokes = [];
        for (const item of results) {
            if (item.status === 'fulfilled' && item.value && !uniqueJokes.includes(item.value)) {
                uniqueJokes.push(item.value);
            }
            if (uniqueJokes.length === 3) break;
        }

        if (uniqueJokes.length === 0) {
            throw new Error('No jokes returned from API');
        }

        const jokes = uniqueJokes.map((joke, index) => ` ${index + 1}. "${joke}"`);

        const jokeCard = formatCardMessage([
            '😂 *Dad Jokes Collection*',
            '',
            ...jokes
        ]);

        await sock.sendMessage(chatId, { text: jokeCard }, { quoted: message });
    } catch (error) {
        console.error('Error fetching jokes:', error);
        const errCard = formatCardMessage([
            '❌ *Fetch Failed*',
            '⚠️ *Could not fetch jokes right now. Try again later.*'
        ]);
        await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
    }
};