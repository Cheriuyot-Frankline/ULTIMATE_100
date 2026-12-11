/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Crypto News Command
 * Free Crypto News API - No API key required
 */

const axios = require('axios');

const API_URL = 'https://cryptocurrency.cv/api';

// Cache results to reduce unnecessary API requests
const CACHE_TIME = 2 * 60 * 1000;
const cache = new Map();

function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');

    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

const topics = {
    bitcoin: { label: 'BITCOIN', category: 'bitcoin', q: 'bitcoin' },
    btc: { label: 'BITCOIN', category: 'bitcoin', q: 'bitcoin' },
    ethereum: { label: 'ETHEREUM', category: 'ethereum', q: 'ethereum' },
    eth: { label: 'ETHEREUM', category: 'ethereum', q: 'ethereum' },
    defi: { label: 'DEFI', category: 'defi', q: 'defi' },
    solana: { label: 'SOLANA', category: 'solana', q: 'solana' },
    nft: { label: 'NFT', category: 'nfts', q: 'nft' },
    gaming: { label: 'GAMING', category: 'gaming', q: 'gaming' },
    regulation: { label: 'REGULATION', category: 'regulation', q: 'regulation' },
    regulatory: { label: 'REGULATION', category: 'regulation', q: 'regulation' }
};

function extractArticles(payload) {
    if (Array.isArray(payload?.articles)) return payload.articles;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload?.news)) return payload.news;
    return null;
}

async function fetchNews(topicConfig) {
    const cacheKey = topicConfig ? topicConfig.label.toLowerCase() : 'latest';
    const cached = cache.get(cacheKey);

    if (cached && Date.now() - cached.time < CACHE_TIME) {
        return cached.articles;
    }

    const params = { limit: 5 };
    if (topicConfig) {
        params.category = topicConfig.category;
        params.q = topicConfig.q;
    }

    const response = await axios.get(`${API_URL}/news`, {
        params,
        timeout: 15000,
        headers: {
            'User-Agent': 'ULTIMATE_100-WhatsApp-Bot/1.0',
            'Accept': 'application/json'
        }
    });

    const articles = extractArticles(response.data);

    if (!Array.isArray(articles)) {
        throw new Error(
            `Unexpected API response structure: ${JSON.stringify(Object.keys(response.data || {}))}`
        );
    }

    cache.set(cacheKey, {
        articles,
        time: Date.now()
    });

    return articles;
}

function cleanSingleLine(str, maxLen) {
    const cleaned = String(str || '').replace(/\s+/g, ' ').trim();
    if (!maxLen || cleaned.length <= maxLen) return cleaned;
    return `${cleaned.slice(0, maxLen - 1)}…`;
}

module.exports = async function (sock, chatId, message) {
    try {
        const text =
            message.message?.conversation ||
            message.message?.extendedTextMessage?.text ||
            '';

        const args = text.trim().split(/\s+/).slice(1);
        const query = (args[0] || '').toLowerCase();

        if (query === 'help') {
            const help = formatCardMessage([
                '┃ 🪙 *CRYPTO NEWS COMMANDS*',
                '┃',
                '┃ • .crypto',
                '┃ • .crypto bitcoin',
                '┃ • .crypto ethereum',
                '┃ • .crypto solana',
                '┃ • .crypto defi',
                '┃ • .crypto nft',
                '┃ • .crypto gaming',
                '┃ • .crypto regulation',
                '┃',
                '┃ 📰 Latest cryptocurrency headlines.'
            ]);

            return await sock.sendMessage(
                chatId,
                { text: help },
                { quoted: message }
            );
        }

        const topicConfig = query ? topics[query] : null;

        if (query && !topicConfig) {
            const invalid = formatCardMessage([
                '┃ ❌ *Unknown Crypto Topic*',
                '┃',
                '┃ Available topics:',
                '┃ Bitcoin, Ethereum, Solana,',
                '┃ DeFi, NFT, Gaming, Regulation',
                '┃',
                '┃ Example: .crypto bitcoin'
            ]);

            return await sock.sendMessage(
                chatId,
                { text: invalid },
                { quoted: message }
            );
        }

        const articles = await fetchNews(topicConfig);

        if (!articles.length) {
            throw new Error('No articles available');
        }

        const heading = topicConfig ? `${topicConfig.label} NEWS` : 'LATEST CRYPTO NEWS';
        const newsLines = [
            `┃ 🪙 *${heading}*`,
            '┃'
        ];

        articles.slice(0, 5).forEach((article, index) => {
            const title = cleanSingleLine(article.title || 'Untitled', 120);
            newsLines.push(`┃ *${index + 1}. ${title}*`);

            const sourceName =
                typeof article.source === 'string'
                    ? article.source
                    : article.source?.name;

            if (sourceName) {
                newsLines.push(`┃ 📰 ${cleanSingleLine(sourceName, 60)}`);
            }

            if (article.timeAgo || article.pubDate || article.publishedAt) {
                const timestamp = article.timeAgo || article.pubDate || article.publishedAt;
                newsLines.push(`┃ 🕒 ${cleanSingleLine(timestamp, 50)}`);
            }

            if (article.description) {
                newsLines.push(`┃ ${cleanSingleLine(article.description, 160)}`);
            }

            const url = article.link || article.url;
            if (url) {
                newsLines.push(`┃ 🔗 ${cleanSingleLine(url, 200)}`);
            }

            newsLines.push('┃');
        });

        newsLines.push('┃ _Stay informed. Verify information._');

        const newsMessage = formatCardMessage(newsLines);

        await sock.sendMessage(
            chatId,
            { text: newsMessage },
            { quoted: message }
        );
    } catch (error) {
        const status = error.response?.status;
        console.error(
            '[ULTIMATE_100 CRYPTO ERROR]:',
            status ? `HTTP ${status} - ` : '',
            error.message
        );

        const errorMsg = formatCardMessage([
            '┃ ❌ *Crypto News Unavailable*',
            '┃',
            '┃ Could not retrieve crypto headlines.',
            '┃ Please try again later.'
        ]);

        await sock.sendMessage(
            chatId,
            { text: errorMsg },
            { quoted: message }
        );
    }
};