/**
 * ULTIMATE_100 - LIVE AUTO BIO
 * Created by Eng. Frank
 */

const fs = require('fs');
const path = require('path');
const settings = require('../settings');

// ==========================================
// CONFIGURATION
// ==========================================

const DATA_DIR = path.join(process.cwd(), 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'autobio.json');
const PREFIX_FILE = path.join(DATA_DIR, 'prefix.json');
const CARD_MAX_CHARS = 34;

const DEFAULT_CONFIG = {
    enabled: false,
    intervalMinutes: 30
};

let config = { ...DEFAULT_CONFIG };

let schedulerTimer = null;
let activeSocket = null;
let updating = false;

const BOT_STARTED_AT = Date.now();

// ==========================================
// LOAD & SAVE CONFIG
// ==========================================

function loadConfig() {
    try {
        if (!fs.existsSync(CONFIG_FILE)) {
            saveConfig();
            return;
        }

        const saved = JSON.parse(
            fs.readFileSync(CONFIG_FILE, 'utf8')
        );

        config = {
            ...DEFAULT_CONFIG,
            ...saved
        };
    } catch (error) {
        console.error('[AUTOBIO] Config load error:', error.message);
        config = { ...DEFAULT_CONFIG };
    }
}

function saveConfig() {
    try {
        if (!fs.existsSync(DATA_DIR)) {
            fs.mkdirSync(DATA_DIR, { recursive: true });
        }

        const tempFile = CONFIG_FILE + '.tmp';

        fs.writeFileSync(
            tempFile,
            JSON.stringify(config, null, 2)
        );

        fs.renameSync(tempFile, CONFIG_FILE);
    } catch (error) {
        console.error('[AUTOBIO] Config save error:', error.message);
    }
}

function getActivePrefix() {
    try {
        if (fs.existsSync(PREFIX_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(PREFIX_FILE, 'utf8'));
            if (typeof parsed?.prefix === 'string') {
                return parsed.prefix;
            }
        }
    } catch {}
    return String(settings.prefix ?? '.');
}

// ==========================================
// HELPERS
// ==========================================

function getOwnerNumber(sock) {
    const raw = settings.ownerNumber || sock?.user?.id || '';

    return String(raw)
        .split(':')[0]
        .split('@')[0]
        .replace(/\D/g, '');
}

function isOwner(sock, msg) {
    if (msg?.key?.fromMe) return true;

    const sender = String(
        msg?.key?.participant ||
        msg?.key?.remoteJid ||
        ''
    )
        .split(':')[0]
        .split('@')[0]
        .replace(/\D/g, '');

    const owner = getOwnerNumber(sock);

    return Boolean(sender && owner && sender === owner);
}

function formatUptime() {
    const totalSeconds = Math.floor(
        (Date.now() - BOT_STARTED_AT) / 1000
    );

    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);

    if (days > 0) {
        return `${days}d ${hours}h ${minutes}m`;
    }

    return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

function buildBio() {
    return `💚 ULTIMATE_100 | ⏱ ${formatUptime()} | 🟢 Online`;
}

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

function formatCard(lines) {
    const body = lines.flatMap(line => wrapCardLine(line, CARD_MAX_CHARS)).join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${body}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

async function reply(sock, msg, lines) {
    const chat = msg.key.remoteJid;

    return sock.sendMessage(chat, {
        text: formatCard(lines)
    }, { quoted: msg });
}

// ==========================================
// UPDATE BIO
// ==========================================

async function updateBio(sock) {
    if (!sock || typeof sock.updateProfileStatus !== 'function') {
        throw new Error('Baileys profile status method unavailable.');
    }

    if (updating) return false;

    updating = true;

    try {
        const bio = buildBio();

        await sock.updateProfileStatus(bio);

        console.log('[AUTOBIO] Updated:', bio);

        return true;
    } catch (error) {
        console.error('[AUTOBIO] Update failed:', error.message);
        throw error;
    } finally {
        updating = false;
    }
}

// ==========================================
// SCHEDULER
// ==========================================

function clearScheduler() {
    if (schedulerTimer) {
        clearTimeout(schedulerTimer);
        schedulerTimer = null;
    }
}

function scheduleNextUpdate() {
    clearScheduler();

    if (!config.enabled || !activeSocket) return;

    schedulerTimer = setTimeout(async () => {
        try {
            await updateBio(activeSocket);
        } catch (error) {
            console.error('[AUTOBIO] Scheduled update failed:', error.message);
        }

        scheduleNextUpdate();
    }, config.intervalMinutes * 60 * 1000);

    if (schedulerTimer.unref) {
        schedulerTimer.unref();
    }
}

async function startAutoBioScheduler(sock) {
    clearScheduler();

    activeSocket = sock;

    if (!config.enabled) return;

    try {
        await updateBio(sock);
    } catch (error) {
        console.error('[AUTOBIO] Initial update failed:', error.message);
    }

    scheduleNextUpdate();
}

function stopAutoBioScheduler() {
    clearScheduler();
    activeSocket = null;
}

// ==========================================
// COMMAND HANDLER
// ==========================================

async function handleAutoBio(sock, msg) {
    try {
        const text =
            msg?.message?.conversation ||
            msg?.message?.extendedTextMessage?.text ||
            '';

        const prefix = getActivePrefix();

        if (!text.startsWith(prefix)) return false;

        const parts = text
            .slice(prefix.length)
            .trim()
            .split(/\s+/);

        if (parts[0]?.toLowerCase() !== 'autobio') {
            return false;
        }

        if (!isOwner(sock, msg)) return true;

        const action = (parts[1] || 'status').toLowerCase();

        if (action === 'on') {
            config.enabled = true;
            saveConfig();

            await startAutoBioScheduler(sock);

            return reply(sock, msg, [
                '✅ *AUTO BIO ENABLED*',
                `⏱ Interval: ${config.intervalMinutes} minutes`,
                '💚 Live information updates enabled.'
            ]);
        }

        if (action === 'off') {
            config.enabled = false;
            saveConfig();

            stopAutoBioScheduler();

            return reply(sock, msg, [
                '🔴 *AUTO BIO DISABLED*',
                'Automatic updates stopped.'
            ]);
        }

        if (action === 'status') {
            return reply(sock, msg, [
                '🤖 *AUTO BIO STATUS*',
                `Status: ${config.enabled ? '🟢 Enabled' : '🔴 Disabled'}`,
                `Interval: ${config.intervalMinutes} minutes`,
                `Uptime: ${formatUptime()}`,
                'Current bio:',
                buildBio()
            ]);
        }

        if (action === 'interval') {
            const minutes = Number(parts[2]);

            if (
                !Number.isInteger(minutes) ||
                minutes < 15 ||
                minutes > 1440
            ) {
                return reply(sock, msg, [
                    '⚠️ *INVALID INTERVAL*',
                    'Minimum: 15 minutes',
                    'Maximum: 1440 minutes',
                    'Example: .autobio interval 30'
                ]);
            }

            config.intervalMinutes = minutes;
            saveConfig();

            if (config.enabled) {
                await startAutoBioScheduler(sock);
            }

            return reply(sock, msg, [
                '✅ *INTERVAL UPDATED*',
                `New interval: ${minutes} minutes`
            ]);
        }

        if (action === 'refresh') {
            await updateBio(sock);

            if (config.enabled) {
                scheduleNextUpdate();
            }

            return reply(sock, msg, [
                '✅ *BIO REFRESHED*',
                buildBio()
            ]);
        }

        return reply(sock, msg, [
            '⚙️ *AUTO BIO COMMANDS*',
            '.autobio on',
            '.autobio off',
            '.autobio status',
            '.autobio interval 30',
            '.autobio refresh'
        ]);
    } catch (error) {
        console.error('[AUTOBIO COMMAND ERROR]:', error);

        return reply(sock, msg, [
            '❌ *AUTO BIO ERROR*',
            error.message
        ]).catch(() => {});
    }
}

// ==========================================
// INITIALIZATION
// ==========================================

loadConfig();

module.exports = {
    handleAutoBio,
    startAutoBioScheduler,
    stopAutoBioScheduler
};