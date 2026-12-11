const fs = require('fs');
const path = require('path');
const axios = require('axios');

// Track active menu messages so numeric/back replies work when quoted.
const activeMenuIds = new Set();
const MAX_ACTIVE_MENUS = 500;

const PRIMARY_MOTIVATION_API_URL = 'https://dummyjson.com/quotes/random';
const BACKUP_MOTIVATION_API_URL = 'https://zenquotes.io/api/random';
const MOTIVATION_CACHE_MS = 90 * 1000;
let cachedMotivation = null;
let motivationCachedAt = 0;

const FALLBACK_MOTIVATIONS = [
    'Small steps taken consistently can lead to remarkable progress.',
    'You do not have to do everything today; just take the next good step.',
    'Every challenge is a chance to learn something useful about yourself.',
    'Keep showing up for your goals. Your effort is building something.',
    'Progress is still progress, even when it feels slow.'
];

const CATEGORIES = {
    '1': {
        title: '📥 *MEDIA & DOWNLOADS*',
        tip: 'Reply to a status or media with `.save` or `.vv`.',
        commands: [
            '• `.play` / `.song` — Music download',
            '• `.video` / `.ytmp4` — YouTube video',
            '• `.tiktok` / `.tt` — TikTok media',
            '• `.spotify` / `.music` — Spotify track',
            '• `.instagram` / `.ig` — IG media',
            '• `.facebook` / `.fb` — FB media',
            '• `.twitter` / `.x` — X media',
            '• `.save` — Save status/media',
            '• `.vv` — View-once reveal'
        ]
    },
    '2': {
        title: '✨ *AI & CREATIVE TOOLS*',
        tip: 'Use `.sticker` on media or `.imagine <prompt>`.',
        commands: [
            '• `.ai` / `.gpt` / `.gemini` — Ask AI',
            '• `.chatbot` — Chatbot replies',
            '• `.imagine` / `.flux` — Generate image',
            '• `.sora` — AI video',
            '• `.translate` / `.trt` — Translate text',
            '• `.tts` / `.say` — Text to speech',
            '• `.textmaker` — Text effects',
            '• `.sticker` / `.s` — Make sticker',
            '• `.image` — Search image',
            '• `.areact` — Auto reactions'
        ]
    },
    '3': {
        title: '🛡️ *GROUP MODERATION*',
        tip: 'Pair `.antilink` with `.warn` in groups.',
        commands: [
            '• `.tagall` — Mention members',
            '• `.welcome` — Join messages',
            '• `.promote` / `.demote` — Roles',
            '• `.kick` — Remove member',
            '• `.mute` / `.unmute` — Chat access',
            '• `.warn` — Warn member',
            '• `.antilink` — Link guard',
            '• `.anticall on/off` — Call guard'
        ]
    },
    '4': {
        title: '🕵️ *TRACKERS & AUTOMATION*',
        tip: 'Enable `.antiedit` and `.antidelete` for alerts.',
        commands: [
            '• `.antidelete` — Delete recovery',
            '• `.antiedit` — Edit tracker',
            '• `.autobio` — Live bio scheduler',
            '• `.autostatus` — Status view/react',
            '• `.autotyping` — Typing indicator',
            '• `.autorecording` — Recording indicator',
            '• `.autoread` — Auto read messages',
            '• `.reminders` — Reminder manager'
        ]
    },
    '5': {
        title: '🎉 *FUN & INFO LOOKUPS*',
        tip: 'Check `.football` and `.crypto` for live updates.',
        commands: [
            '• `.joke` / `.meme` — Laughs',
            '• `.quote` / `.fact` — Quote/fact',
            '• `.weather` / `.news` — Updates',
            '• `.football` — Match updates',
            '• `.crypto` — Crypto prices',
            '• `.bible` — Bible lookup',
            '• `.lyrics` — Song lyrics',
            '• `.define` — Word definition'
        ]
    },
    '6': {
        title: '⚙️ *SYSTEM & BOT SETTINGS*',
        tip: 'Run `.settings` to inspect active states.',
        commands: [
            '• `.menu` — Main menu',
            '• `.ping` / `.status` — Bot health',
            '• `.mode` — Public/private',
            '• `.settings` — View bot settings',
            '• `.set prefix` — Change prefix',
            '• `.cleartmp` / `.clearsession` — Cleanup',
            '• `.owner` — Contact owner',
            '• `.sudo` / `.update` — Owner tools'
        ]
    }
};

const CARD_LINE_WIDTH = 36;

function textWidth(str) {
    return Array.from(String(str || '')).reduce(
        (sum, ch) => sum + (ch.codePointAt(0) > 0xffff ? 2 : 1),
        0
    );
}

function wrapLeftRailLine(rawLine) {
    const cleaned = String(rawLine || '').replace(/^\s*┃\s?/, '').trimEnd();
    if (!cleaned) {
        return ['┃'];
    }

    const words = cleaned.split(/\s+/);
    const wrappedChunks = [];
    let current = '';

    for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (textWidth(candidate) <= CARD_LINE_WIDTH) {
            current = candidate;
            continue;
        }

        if (current) {
            wrappedChunks.push(current);
            current = '';
        }

        if (textWidth(word) <= CARD_LINE_WIDTH) {
            current = word;
        } else {
            let part = '';
            for (const ch of Array.from(word)) {
                const nextPart = part + ch;
                if (textWidth(nextPart) > CARD_LINE_WIDTH) {
                    wrappedChunks.push(part);
                    part = ch;
                } else {
                    part = nextPart;
                }
            }
            current = part;
        }
    }

    if (current) wrappedChunks.push(current);

    return wrappedChunks.map((chunk, idx) =>
        idx === 0 ? `┃ ${chunk}` : `┃   ${chunk}`
    );
}

function formatCardMessage(lines) {
    const bodyLines = lines.flatMap(wrapLeftRailLine);
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${bodyLines.join('\n')}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

function getNairobiTimeInfo() {
    const now = new Date();
    const hour = Number(new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Nairobi',
        hour: '2-digit',
        hourCycle: 'h23'
    }).format(now));

    const formattedTime = new Intl.DateTimeFormat('en-KE', {
        timeZone: 'Africa/Nairobi',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    }).format(now);

    if (hour >= 5 && hour < 12) {
        return { greeting: 'Good morning', period: 'morning', timeLabel: `${formattedTime} EAT` };
    }
    if (hour >= 12 && hour < 17) {
        return { greeting: 'Good afternoon', period: 'afternoon', timeLabel: `${formattedTime} EAT` };
    }
    if (hour >= 17 && hour < 21) {
        return { greeting: 'Good evening', period: 'evening', timeLabel: `${formattedTime} EAT` };
    }
    return { greeting: 'Hello', period: 'night', timeLabel: `${formattedTime} EAT` };
}

function getDisplayName(message) {
    const rawName = message?.pushName || message?.verifiedBizName || 'there';
    return String(rawName).replace(/[\r\n*_~`]/g, '').trim().slice(0, 30) || 'there';
}

async function getMotivation() {
    const now = Date.now();
    if (cachedMotivation && now - motivationCachedAt < MOTIVATION_CACHE_MS) {
        return cachedMotivation;
    }

    try {
        const response = await axios.get(PRIMARY_MOTIVATION_API_URL, {
            timeout: 5000,
            headers: { Accept: 'application/json' }
        });
        const item = response.data;
        if (typeof item?.quote === 'string' && item.quote.trim()) {
            cachedMotivation = {
                quote: item.quote.trim(),
                author: typeof item.author === 'string' ? item.author.trim() : '',
                source: 'DummyJSON'
            };
            motivationCachedAt = now;
            return cachedMotivation;
        }
    } catch (primaryError) {
        console.warn('[MENU] Primary motivation API failed:', primaryError.message);
    }

    try {
        const response = await axios.get(BACKUP_MOTIVATION_API_URL, {
            timeout: 5000,
            headers: { Accept: 'application/json' }
        });
        const item = Array.isArray(response.data) ? response.data[0] : null;
        if (typeof item?.q === 'string' && item.q.trim()) {
            cachedMotivation = {
                quote: item.q.trim(),
                author: typeof item.a === 'string' ? item.a.trim() : '',
                source: 'ZenQuotes'
            };
            motivationCachedAt = now;
            return cachedMotivation;
        }
    } catch (backupError) {
        console.warn('[MENU] Backup motivation API failed; using a local quote:', backupError.message);
    }

    const quote = FALLBACK_MOTIVATIONS[Math.floor(Math.random() * FALLBACK_MOTIVATIONS.length)];
    cachedMotivation = { quote, author: '', source: 'local' };
    motivationCachedAt = now;
    return cachedMotivation;
}

function getBotPicturePath() {
    const base = path.join(process.cwd(), 'pics', 'botpic');
    if (fs.existsSync(base) && fs.statSync(base).isFile()) return base;

    for (const ext of ['.jpg', '.jpeg', '.png', '.webp']) {
        if (fs.existsSync(base + ext)) return base + ext;
    }
    return null;
}

function unwrapQuotedMessage(quoted) {
    let msg = quoted;
    while (msg?.ephemeralMessage?.message || msg?.viewOnceMessage?.message || msg?.viewOnceMessageV2?.message) {
        msg =
            msg.ephemeralMessage?.message ||
            msg.viewOnceMessage?.message ||
            msg.viewOnceMessageV2?.message;
    }
    return msg || {};
}

function trackMenuId(id) {
    if (!id) return;
    if (activeMenuIds.size >= MAX_ACTIVE_MENUS) {
        const oldest = activeMenuIds.values().next().value;
        activeMenuIds.delete(oldest);
    }
    activeMenuIds.add(id);
    const timer = setTimeout(() => activeMenuIds.delete(id), 10 * 60 * 1000);
    timer.unref?.();
}

function findMatchingCommands(query) {
    const needle = String(query || '').trim().toLowerCase();
    if (!needle) return [];

    const matches = [];
    for (const cat of Object.values(CATEGORIES)) {
        for (const cmdLine of cat.commands) {
            if (cmdLine.toLowerCase().includes(needle)) {
                matches.push(cmdLine);
            }
        }
    }
    return matches.slice(0, 8);
}

async function sendMainMenuCard(sock, chatId, message) {
    const { greeting, period, timeLabel } = getNairobiTimeInfo();
    const motivation = await getMotivation();
    const author = motivation.author ? ` — ${motivation.author}` : '';
    const sourceCredit = motivation.source === 'ZenQuotes'
        ? '_Quote via https://zenquotes.io/_'
        : '';

    const lines = [
        `☀️ *${greeting}, ${getDisplayName(message)}!*`,
        `🕒 *Time:* ${timeLabel}`,
        '',
        `_A little ${period} encouragement:_`,
        `“${motivation.quote}”${author}`,
        ...(sourceCredit ? [sourceCredit] : []),
        '',
        '🤖 *ULTIMATE_100 COMMAND MENU*',
        'Reply with a number:',
        ' *1* 📥 Media & Downloads',
        ' *2* ✨ AI & Creative Tools',
        ' *3* 🛡️ Group Moderation',
        ' *4* 🕵️ Trackers & Automation',
        ' *5* 🎉 Fun & Info Lookups',
        ' *6* ⚙️ System & Bot Settings',
        '',
        '_Quote & reply 1–6 (or 0 for main)._'
    ];

    const caption = formatCardMessage(lines);
    const imagePath = getBotPicturePath();

    const sent = imagePath
        ? await sock.sendMessage(chatId, {
            image: fs.readFileSync(imagePath),
            caption
        })
        : await sock.sendMessage(chatId, { text: caption });

    trackMenuId(sent?.key?.id);
}

async function menuCommand(sock, chatId, message, query = '') {
    const searchTerm = String(query || '').trim();
    if (searchTerm) {
        const matches = findMatchingCommands(searchTerm);
        const resultCard = formatCardMessage(
            matches.length
                ? [
                    `🔎 *SEARCH: ${searchTerm.toUpperCase()}*`,
                    '',
                    ...matches,
                    '',
                    '_Run `.menu` for categories._'
                ]
                : [
                    `🔎 *SEARCH: ${searchTerm.toUpperCase()}*`,
                    '',
                    '• No matching command found.',
                    '_Run `.menu` and quote 1–6._'
                ]
        );
        await sock.sendMessage(chatId, { text: resultCard }, { quoted: message });
        return;
    }

    await sendMainMenuCard(sock, chatId, message);
}

async function handleMenuReply(sock, chatId, message, userMessage) {
    const choice = String(userMessage || '').trim().toLowerCase();
    const isBack = choice === '0' || choice === 'back' || choice === 'menu';
    if (!isBack && !CATEGORIES[choice]) return false;

    const contextInfo = message?.message?.extendedTextMessage?.contextInfo;
    const quotedId = contextInfo?.stanzaId;
    if (!quotedId) return false;

    const quotedMsg = unwrapQuotedMessage(contextInfo?.quotedMessage);
    const quotedText =
        quotedMsg?.imageMessage?.caption ||
        quotedMsg?.conversation ||
        quotedMsg?.extendedTextMessage?.text ||
        '';

    const isMenu =
        activeMenuIds.has(quotedId) ||
        quotedText.includes('ULTIMATE_100 COMMAND MENU') ||
        quotedText.includes('Quote & reply 1–6') ||
        quotedText.includes('Quote & reply 1–4');

    if (!isMenu) return false;

    if (isBack) {
        await sendMainMenuCard(sock, chatId, message);
        return true;
    }

    const category = CATEGORIES[choice];
    const response = formatCardMessage([
        category.title,
        '',
        ...category.commands,
        '',
        `💡 *Tip:* ${category.tip}`,
        '_Quote & reply 1–6 or 0 for main._'
    ]);

    const sent = await sock.sendMessage(chatId, { text: response }, { quoted: message });
    trackMenuId(sent?.key?.id);
    return true;
}

module.exports = { menuCommand, handleMenuReply };