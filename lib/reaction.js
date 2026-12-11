// ==========================================
// UNIQUE REACTION MAPPER & HANDLER
// ==========================================

const COMMAND_EMOJIS = {
    // Downloaders
    song: '🎵',
    video: '🎬',
    tiktok: '📥',
    spotify: '🎧',
    twitter: '🐦',
    save: '💾',
    simage: '🔄',
    viewonce: '👁️',

    // AI & Tools
    sora: '🎥',
    textmaker: '🎨',
    translate: '🌐',
    trt: '🌐',
    tts: '🗣️',
    sticker: '✨',
    quote: '📜',
    weather: '🌤️',
    news: '📰',

    // Group & Admin
    tagall: '🔊',
    staff: '🛡️',
    antilink: '🔗',
    warn: '⚠️',
    mute: '🔒',
    unmute: '🔓',
    welcome: '👋',
    promote: '⬆️',

    // Owner & Core
    sudo: '👑',
    owner: '👤',
    menu: '🤖',
    settings: '⚙️',
    mode: '⚡',
    ping: '🏓',
    update: '🔄',

    // Default fallback
    default: '⚡'
};

/**
 * Automatically set a unique reaction based on the command name
 */
async function setCommandReaction(sock, chatId, message, commandName) {
    const emoji = COMMAND_EMOJIS[commandName.toLowerCase()] || COMMAND_EMOJIS.default;
    try {
        await sock.sendMessage(chatId, {
            react: { text: emoji, key: message.key }
        });
    } catch {}
    return emoji;
}

/**
 * Clear or finalize reaction when response is sent
 */
async function clearReaction(sock, chatId, message) {
    try {
        await sock.sendMessage(chatId, {
            react: { text: '', key: message.key }
        });
    } catch {}
}

module.exports = {
    setCommandReaction,
    clearReaction
};