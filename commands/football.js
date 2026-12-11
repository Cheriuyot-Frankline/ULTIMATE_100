/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Football News Module
 *
 * Commands:
 * - .football news
 * - .football news on
 * - .football news off
 * - .football news status
 * - .football help
 */

const fs = require('fs');
const path = require('path');
const axios = require('axios');

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'football_news.json');
const REMINDER_FILE = path.join(DATA_DIR, 'reminders.json');

const API_URL = 'https://feeds.bbci.co.uk/sport/football/rss.xml';

const CACHE_TIME = 5 * 60 * 1000;
const CHECK_INTERVAL = 30 * 1000;
const CARD_MAX_WIDTH = 36;

let config = {
    chatIds: [],
    deliveryLog: {}
};

let currentSocket = null;
let schedulerTimer = null;
let processing = false;
let writeQueue = Promise.resolve();

let newsCache = {
    articles: [],
    time: 0
};

// ==========================================
// ULTIMATE_100 CARD FORMAT (NO LINE OVERFLOW)
// ==========================================

function wrapLine(text, maxWidth = CARD_MAX_WIDTH) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [''];
    if (clean.length <= maxWidth) return [clean];

    const words = clean.split(' ');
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

    if (current) {
        wrapped.push(current);
    }

    return wrapped;
}

function formatCard(lines, maxWidth = CARD_MAX_WIDTH) {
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

// ==========================================
// LOAD CONFIGURATION
// ==========================================

function loadConfig() {
    try {
        if (!fs.existsSync(DATA_DIR)) {
            fs.mkdirSync(DATA_DIR, { recursive: true });
        }

        if (!fs.existsSync(DATA_FILE)) return;

        const saved = JSON.parse(
            fs.readFileSync(DATA_FILE, 'utf8')
        );

        config = {
            chatIds: Array.isArray(saved.chatIds)
                ? [...new Set(saved.chatIds)]
                : [],
            deliveryLog:
                saved.deliveryLog && typeof saved.deliveryLog === 'object'
                    ? saved.deliveryLog
                    : {}
        };
    } catch (error) {
        console.error('[FOOTBALL] Load error:', error.message);
    }
}

loadConfig();

// ==========================================
// SAVE CONFIGURATION
// ==========================================

function saveConfig() {
    writeQueue = writeQueue.catch(() => {}).then(async () => {
        await fs.promises.mkdir(DATA_DIR, {
            recursive: true
        });

        const tempFile = `${DATA_FILE}.tmp`;

        await fs.promises.writeFile(
            tempFile,
            JSON.stringify(config, null, 2),
            'utf8'
        );

        await fs.promises.rename(tempFile, DATA_FILE);
    });

    return writeQueue;
}

// ==========================================
// DATE AND TIME
// ==========================================

function getKenyaTime() {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Nairobi',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(new Date());

    const get = type =>
        parts.find(part => part.type === type)?.value;

    return {
        date: `${get('year')}-${get('month')}-${get('day')}`,
        hour: Number(get('hour')),
        minute: Number(get('minute'))
    };
}

function formatDate(timestamp) {
    return new Intl.DateTimeFormat('en-KE', {
        timeZone: 'Africa/Nairobi',
        dateStyle: 'medium',
        timeStyle: 'short'
    }).format(new Date(timestamp));
}

// ==========================================
// READ REMINDER NOTIFICATION NUMBER
// ==========================================

function getNotificationJid() {
    try {
        if (!fs.existsSync(REMINDER_FILE)) return null;

        const saved = JSON.parse(
            fs.readFileSync(REMINDER_FILE, 'utf8')
        );

        let number = String(
            saved.notificationNumber || ''
        ).replace(/\D/g, '');

        if (!number) return null;

        if (number.startsWith('0') && number.length === 10) {
            number = '254' + number.slice(1);
        }

        if (!/^254\d{9}$/.test(number)) {
            console.error('[FOOTBALL] Invalid reminder notification number.');
            return null;
        }

        return `${number}@s.whatsapp.net`;
    } catch (error) {
        console.error(
            '[FOOTBALL] Notification number error:',
            error.message
        );
        return null;
    }
}

// ==========================================
// XML & TEXT HELPERS
// ==========================================

function decodeEntities(value = '') {
    return value
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&#(\d+);/g, (_, n) =>
            String.fromCodePoint(Number(n))
        )
        .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
            String.fromCodePoint(parseInt(n, 16))
        );
}

function decodeXML(value = '') {
    const unwrapped = value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
    const decodedOnce = decodeEntities(unwrapped);
    const stripped = decodedOnce.replace(/<[^>]*>/g, ' ');
    return decodeEntities(stripped).replace(/\s+/g, ' ').trim();
}

function getXMLValue(item, tag) {
    const match = new RegExp(
        `<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`,
        'i'
    ).exec(item);

    return match ? decodeXML(match[1]) : '';
}

function truncateClean(text, maxLen) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

// ==========================================
// FETCH FOOTBALL NEWS
// ==========================================

async function fetchFootballNews() {
    if (
        newsCache.articles.length &&
        Date.now() - newsCache.time < CACHE_TIME
    ) {
        return newsCache.articles;
    }

    const response = await axios.get(API_URL, {
        timeout: 20000,
        responseType: 'text',
        headers: {
            'User-Agent': 'ULTIMATE_100 WhatsApp Bot/1.0',
            'Accept': 'application/rss+xml, application/xml, text/xml'
        }
    });

    const xml = String(response.data || '');

    const items = [
        ...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)
    ];

    const articles = items
        .map(match => {
            const item = match[1];

            return {
                title: getXMLValue(item, 'title'),
                description: getXMLValue(item, 'description'),
                date: getXMLValue(item, 'pubDate')
            };
        })
        .filter(article => article.title)
        .slice(0, 7);

    if (!articles.length) {
        throw new Error('No football articles found.');
    }

    newsCache = {
        articles,
        time: Date.now()
    };

    return articles;
}

// ==========================================
// FORMAT FOOTBALL NEWS
// ==========================================

function formatFootballNews(articles) {
    const lines = [
        '⚽ *LATEST WORLD FOOTBALL NEWS*',
        '',
        `📅 ${formatDate(Date.now())}`,
        ''
    ];

    articles.forEach((article, index) => {
        lines.push(`*${index + 1}. ${truncateClean(article.title, 120)}*`);

        if (article.description) {
            lines.push(truncateClean(article.description, 180));
        }

        if (article.date) {
            const timestamp = Date.parse(article.date);

            if (!Number.isNaN(timestamp)) {
                lines.push(`🕒 ${formatDate(timestamp)}`);
            }
        }

        lines.push('');
    });

    lines.push('📰 *Source: BBC Sport*');
    lines.push('_Stay updated with world football._');

    return formatCard(lines);
}

// ==========================================
// SEND IMMEDIATE NEWS
// ==========================================

async function sendCurrentNews(sock, chatId, message) {
    try {
        const articles = await fetchFootballNews();

        await sock.sendMessage(chatId, {
            text: formatFootballNews(articles)
        }, { quoted: message });
    } catch (error) {
        console.error('[FOOTBALL] Fetch error:', error.message);

        await sock.sendMessage(chatId, {
            text: formatCard([
                '❌ *FOOTBALL NEWS UNAVAILABLE*',
                '',
                'Could not retrieve the latest headlines.',
                'Please try again later.'
            ])
        }, { quoted: message });
    }
}

// ==========================================
// ENABLE DAILY NEWS
// ==========================================

async function enableDailyNews(sock, chatId, message) {
    if (!config.chatIds.includes(chatId)) {
        config.chatIds.push(chatId);
    }

    await saveConfig();

    await sock.sendMessage(chatId, {
        text: formatCard([
            '✅ *DAILY FOOTBALL NEWS ENABLED*',
            '',
            '⚽ Worldwide football headlines',
            '🕔 Daily delivery: 5:00 PM',
            '🌍 Timezone: Kenya (EAT)',
            '',
            '📱 Delivery:',
            '• This WhatsApp chat',
            '• Saved reminder notification number',
            '',
            'Use `.football news off` to disable.'
        ])
    }, { quoted: message });
}

// ==========================================
// DISABLE DAILY NEWS
// ==========================================

async function disableDailyNews(sock, chatId, message) {
    config.chatIds = config.chatIds.filter(id => id !== chatId);

    await saveConfig();

    await sock.sendMessage(chatId, {
        text: formatCard([
            '🔕 *DAILY FOOTBALL NEWS DISABLED*',
            '',
            'Automatic football news delivery has stopped for this chat.'
        ])
    }, { quoted: message });
}

// ==========================================
// CHECK NEWS STATUS
// ==========================================

async function showNewsStatus(sock, chatId, message) {
    const enabled = config.chatIds.includes(chatId);
    const number = getNotificationJid();

    await sock.sendMessage(chatId, {
        text: formatCard([
            '⚽ *FOOTBALL NEWS STATUS*',
            '',
            `📡 Daily news: ${enabled ? 'ON' : 'OFF'}`,
            '🕔 Delivery: 5:00 PM EAT',
            `📱 Reminder number: ${number ? 'Configured' : 'Not configured'}`,
            '',
            '📰 Source: BBC Sport'
        ])
    }, { quoted: message });
}

// ==========================================
// MAIN COMMAND HANDLER
// ==========================================

async function handleFootballCommand(
    sock,
    chatId,
    message,
    userMessage
) {
    const parts = String(userMessage || '').trim().split(/\s+/);

    const action = parts[1]?.toLowerCase();
    const subAction = parts[2]?.toLowerCase();

    if (action === 'help') {
        return sock.sendMessage(chatId, {
            text: formatCard([
                '⚽ *FOOTBALL NEWS COMMANDS*',
                '',
                '• `.football news`',
                '  Fetch latest headlines',
                '',
                '• `.football news on`',
                '  Enable daily 5 PM news',
                '',
                '• `.football news off`',
                '  Disable daily news',
                '',
                '• `.football news status`',
                '  Check your subscription'
            ])
        }, { quoted: message });
    }

    if (action !== 'news') {
        return sock.sendMessage(chatId, {
            text: formatCard([
                '❓ *UNKNOWN COMMAND*',
                '',
                'Use `.football help` to see available commands.'
            ])
        }, { quoted: message });
    }

    if (subAction === 'on') {
        return enableDailyNews(sock, chatId, message);
    }

    if (subAction === 'off') {
        return disableDailyNews(sock, chatId, message);
    }

    if (subAction === 'status') {
        return showNewsStatus(sock, chatId, message);
    }

    return sendCurrentNews(sock, chatId, message);
}

// ==========================================
// DAILY DELIVERY
// ==========================================

async function checkFootballNews() {
    if (processing || !currentSocket) return;

    processing = true;

    try {
        const time = getKenyaTime();

        if (
            time.hour !== 17 ||
            config.chatIds.length === 0
        ) {
            return;
        }

        const destinations = [
            ...new Set([
                ...config.chatIds,
                getNotificationJid()
            ].filter(Boolean))
        ];

        if (!destinations.length) return;

        if (!Array.isArray(config.deliveryLog[time.date])) {
            config.deliveryLog[time.date] = [];
        }

        const alreadySent = config.deliveryLog[time.date];

        const pending = destinations.filter(
            jid => !alreadySent.includes(jid)
        );

        if (!pending.length) return;

        const articles = await fetchFootballNews();
        const text = formatFootballNews(articles);

        for (const jid of pending) {
            try {
                await currentSocket.sendMessage(jid, { text });

                config.deliveryLog[time.date].push(jid);
                await saveConfig();

                console.log(`[FOOTBALL] Daily news sent to ${jid}`);
            } catch (error) {
                console.error(
                    `[FOOTBALL] Delivery failed for ${jid}:`,
                    error.message
                );
            }
        }

        const dates = Object.keys(config.deliveryLog).sort();

        while (dates.length > 7) {
            delete config.deliveryLog[dates.shift()];
        }

        await saveConfig();
    } catch (error) {
        console.error('[FOOTBALL] Scheduler error:', error.message);
    } finally {
        processing = false;
    }
}

// ==========================================
// START FOOTBALL SCHEDULER
// ==========================================

function startFootballScheduler(sock) {
    currentSocket = sock;

    if (schedulerTimer) return;

    console.log(
        '[FOOTBALL] Daily news scheduler started. Delivery: 5 PM EAT.'
    );

    schedulerTimer = setInterval(() => {
        checkFootballNews().catch(error => {
            console.error('[FOOTBALL] Scheduler:', error.message);
        });
    }, CHECK_INTERVAL);

    checkFootballNews().catch(console.error);
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    handleFootballCommand,
    startFootballScheduler
};