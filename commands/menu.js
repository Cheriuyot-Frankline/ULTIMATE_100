const fs = require('fs');
const path = require('path');

// Store active menu message IDs so replies only trigger on actual menu cards
const activeMenuIds = new Set();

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

// ==========================================
// CATEGORY DEFINITIONS
// ==========================================
const CATEGORIES = {
    '1': {
        title: '📥 *CATEGORY 1: DOWNLOADERS*',
        commands: [
            '┃  • `.play` / `.song` - Download audio',
            '┃  • `.video` - Download YouTube video',
            '┃  • `.tiktok` - Download TikTok video',
            '┃  • `.spotify` - Download Spotify track',
            '┃  • `.twitter` - Download Twitter/X media',
            '┃  • `.save` - Save status/media',
            '┃  • `.vv`  - Reveal view-once media'
        ]
    },
    '2': {
        title: '🛠️ *CATEGORY 2: AI & TOOLS*',
        commands: [
            '┃  • `.sora` - AI text-to-video generator',
            '┃  • `.textmaker` - Ephoto360 text effects',
            '┃  • `.translate` / `.trt` - Language translator',
            '┃  • `.tts` - Text-to-speech audio',
            '┃  • `.sticker` - Create stickers',
            '┃  • `.quote` - Random quotes',
            '┃  • `.weather` - Live weather forecast',
            '┃  • `.news` - Latest news headlines'
        ]
    },
    '3': {
        title: '🛡️ *CATEGORY 3: GROUP & ADMIN*',
        commands: [
            '┃  • `.tagall` - Mention all members',
            '┃  • `.staff` - List group admins',
            '┃  • `.promote` - Promote member to admin',
            '┃  • `.mute` / `.unmute` - Lock/unlock group chat',
            '┃  • `.warn` - Warn group members',
            '┃  • `.welcome` - Toggle welcome messages'
        ]
    },
    '4': {
        title: '👑 *CATEGORY 4: OWNER & SYSTEM*',
        commands: [
            '┃  • `.sudo` - Manage sudo users',
            '┃  • `.owner` - Bot owner contact',
            '┃  • `.settings` - View bot settings',
            '┃  • `.mode` - Public / Private mode',
            '┃  • `.ping` - Check bot latency',
            '┃  • `.update` - Update bot files'
        ]
    }
};

// ==========================================
// MAIN MENU COMMAND (.menu)
// ==========================================
async function menuCommand(sock, chatId, message) {
    // Stealth delete trigger
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const categoryCardLines = [
        '┃ 🤖 *ULTIMATE_100 MENU*',
        '┃',
        '┃ *Reply to this message with a number:*',
        '┃',
        '┃  *1.* 📥 Downloaders',
        '┃  *2.* 🛠️ AI & Tools',
        '┃  *3.* 🛡️ Group & Admin',
        '┃  *4.* 👑 Owner & System',
        '┃',
        '┃ 💡 _Quote/Reply 1 - 4 to open a category._'
    ];

    const captionText = formatCardMessage(categoryCardLines);

    // Resolve pics/botpic
    const picBase = path.join(process.cwd(), 'pics', 'botpic');
    let imagePath = null;
    if (fs.existsSync(picBase)) {
        imagePath = picBase;
    } else {
        for (const ext of ['.jpg', '.jpeg', '.png', '.webp']) {
            if (fs.existsSync(picBase + ext)) {
                imagePath = picBase + ext;
                break;
            }
        }
    }

    let sentMsg;
    if (imagePath) {
        sentMsg = await sock.sendMessage(chatId, {
            image: fs.readFileSync(imagePath),
            caption: captionText
        });
    } else {
        sentMsg = await sock.sendMessage(chatId, {
            text: captionText
        });
    }

    // Track this menu message ID for 10 minutes so replies to it work
    if (sentMsg?.key?.id) {
        activeMenuIds.add(sentMsg.key.id);
        setTimeout(() => activeMenuIds.delete(sentMsg.key.id), 10 * 60 * 1000);
    }
}

// ==========================================
// REPLY HANDLER (When user replies 1-4 to menu)
// ==========================================
async function handleMenuReply(sock, chatId, message, userMessage) {
    const choice = userMessage.trim();
    if (!CATEGORIES[choice]) return false;

    const contextInfo = message.message?.extendedTextMessage?.contextInfo;
    const quotedId = contextInfo?.stanzaId;

    // Only trigger if the user actually replied to a menu message
    if (!quotedId) return false;

    const quotedCaption =
        contextInfo?.quotedMessage?.imageMessage?.caption ||
        contextInfo?.quotedMessage?.conversation ||
        contextInfo?.quotedMessage?.extendedTextMessage?.text ||
        '';

    const isMenuMessage =
        activeMenuIds.has(quotedId) ||
        quotedCaption.includes('ULTIMATE_100 MENU');

    if (!isMenuMessage) return false;

    // Stealth delete the user's number reply
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const selected = CATEGORIES[choice];
    const responseText = formatCardMessage([
        `┃ ${selected.title}`,
        '┃',
        ...selected.commands,
        '┃',
        '┃ ↩️ _Reply another number (1-4) to the menu above._'
    ]);

    await sock.sendMessage(chatId, { text: responseText }, { quoted: message });
    return true;
}

module.exports = {
    menuCommand,
    handleMenuReply
};