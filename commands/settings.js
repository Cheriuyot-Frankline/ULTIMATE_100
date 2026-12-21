const fs = require('fs');
const path = require('path');
const isOwnerOrSudo = require('../lib/isOwner');

const CARD_MAX_CHARS = 34;

// ==========================================
// SAFE JSON READER
// ==========================================

function readJsonSafe(filePath, fallback) {
    try {
        if (!fs.existsSync(filePath)) return fallback;
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (error) {
        console.error('[SETTINGS] Read error:', error.message);
        return fallback;
    }
}

function isFeatureEnabled(entry) {
    if (typeof entry === 'boolean') return entry;
    if (entry && typeof entry === 'object') return entry.enabled === true;
    return false;
}

// ==========================================
// UI CARD FORMATTER
// ==========================================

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

function formatCardMessage(lines) {
    const body = lines.flatMap(line => wrapCardLine(line, CARD_MAX_CHARS)).join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${body}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> ⚡ _ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

// ==========================================
// SETTINGS COMMAND
// ==========================================

async function settingsCommand(sock, chatId, message) {
    const reply = async (lines) =>
        sock.sendMessage(
            chatId,
            { text: formatCardMessage(lines) },
            { quoted: message }
        );

    try {
        const senderId =
            message?.key?.participant ||
            message?.key?.remoteJid;

        const isOwner = await isOwnerOrSudo(
            senderId,
            sock,
            chatId
        );

        if (!message?.key?.fromMe && !isOwner) {
            return reply([
                '❌ *Access Denied*',
                '⚠️ Only bot owner can use this command!'
            ]);
        }

        const isGroup = String(chatId || '').endsWith('@g.us');
        const dataDir = path.join(process.cwd(), 'data');

        // ==========================================
        // LOAD SETTINGS
        // ==========================================

        const mode = readJsonSafe(
            path.join(dataDir, 'messageCount.json'),
            { isPublic: true }
        );

        const prefixConfig = readJsonSafe(
            path.join(dataDir, 'prefix.json'),
            { prefix: '.' }
        );

        const autoStatus = readJsonSafe(
            path.join(dataDir, 'autoStatus.json'),
            { enabled: false, reaction: false }
        );

        const autoread = readJsonSafe(
            path.join(dataDir, 'autoread.json'),
            { enabled: false }
        );

        const autotyping = readJsonSafe(
            path.join(dataDir, 'autotyping.json'),
            { enabled: false }
        );

        const autorecording = readJsonSafe(
            path.join(dataDir, 'autorecording.json'),
            { enabled: false }
        );

        const anticall = readJsonSafe(
            path.join(dataDir, 'anticall.json'),
            { enabled: false }
        );

        const antidelete = readJsonSafe(
            path.join(dataDir, 'antidelete.json'),
            { enabled: false }
        );

        const antiedit = readJsonSafe(
            path.join(dataDir, 'antiedit.json'),
            { enabled: false }
        );

        const userGroupData = readJsonSafe(
            path.join(dataDir, 'userGroupData.json'),
            {
                antilink: {},
                welcome: {},
                goodbye: {},
                chatbot: {},
                antitag: {},
                antidelete: {}
            }
        );

        // ==========================================
        // FEATURE STATUS
        // ==========================================

        const currentPrefix =
            typeof prefixConfig.prefix === 'string'
                ? prefixConfig.prefix === ''
                    ? 'Any symbol'
                    : prefixConfig.prefix
                : '.';

        const autoStatusView = autoStatus.enabled === true;
        const autoStatusReaction = autoStatus.reaction === true;
        const autoreadOn = autoread.enabled === true;
        const autotypingOn = autotyping.enabled === true;
        const autorecordingOn = autorecording.enabled === true;
        const anticallOn = anticall.enabled === true;
        const antideleteGlobalOn = isFeatureEnabled(antidelete);
        const antieditOn = isFeatureEnabled(antiedit);

        // ==========================================
        // GROUP SETTINGS
        // ==========================================

        const groupId = isGroup ? chatId : null;

        const antilinkCfg = groupId
            ? userGroupData.antilink?.[groupId]
            : null;
        const antilinkOn = groupId
            ? isFeatureEnabled(antilinkCfg)
            : false;

        const welcomeOn = groupId
            ? isFeatureEnabled(userGroupData.welcome?.[groupId])
            : false;

        const goodbyeOn = groupId
            ? isFeatureEnabled(userGroupData.goodbye?.[groupId])
            : false;

        const chatbotOn = groupId
            ? isFeatureEnabled(userGroupData.chatbot?.[groupId])
            : false;

        const antitagCfg = groupId
            ? userGroupData.antitag?.[groupId]
            : null;
        const antitagOn = groupId
            ? isFeatureEnabled(antitagCfg)
            : false;

        const antideleteGroupCfg = groupId
            ? userGroupData.antidelete?.[groupId]
            : null;
        const antideleteOn = groupId
            ? (antideleteGlobalOn || isFeatureEnabled(antideleteGroupCfg))
            : antideleteGlobalOn;

        // ==========================================
        // BUILD SETTINGS CARD
        // ==========================================

        const lines = [
            '⚙️ *BOT CONFIGURATION & SETTINGS*',
            '',
            '📌 *GENERAL SETTINGS:*',
            `• Mode: *${mode.isPublic !== false ? 'Public' : 'Private'}*`,
            `• Command Prefix: *${currentPrefix}*`,
            '',
            '🤖 *AUTOMATION SETTINGS:*',
            `• Auto Status View: *${autoStatusView ? '🟢 ON' : '🔴 OFF'}*`,
            `• Auto Status Reaction: *${autoStatusReaction ? '🟢 ON' : '🔴 OFF'}*`,
            `• Autoread: *${autoreadOn ? '🟢 ON' : '🔴 OFF'}*`,
            `• Autotyping: *${autotypingOn ? '🟢 ON' : '🔴 OFF'}*`,
            `• Autorecording: *${autorecordingOn ? '🟢 ON' : '🔴 OFF'}*`,
            `• Anticall: *${anticallOn ? '🟢 ON' : '🔴 OFF'}*`,
            `• Antidelete: *${antideleteOn ? '🟢 ON' : '🔴 OFF'}*`,
            `• Antiedit: *${antieditOn ? '🟢 ON' : '🔴 OFF'}*`
        ];

        if (groupId) {
            lines.push('');
            lines.push('👥 *GROUP SETTINGS:*');

            lines.push(
                `• Antilink: *${antilinkOn ? '🟢 ON' : '🔴 OFF'}*` +
                (antilinkOn && typeof antilinkCfg === 'object'
                    ? ` (${antilinkCfg.action || 'delete'})`
                    : '')
            );

            lines.push(
                `• Welcome: *${welcomeOn ? '🟢 ON' : '🔴 OFF'}*`
            );

            lines.push(
                `• Goodbye: *${goodbyeOn ? '🟢 ON' : '🔴 OFF'}*`
            );

            lines.push(
                `• Chatbot: *${chatbotOn ? '🟢 ON' : '🔴 OFF'}*`
            );

            lines.push(
                `• Antitag: *${antitagOn ? '🟢 ON' : '🔴 OFF'}*` +
                (antitagOn && typeof antitagCfg === 'object'
                    ? ` (${antitagCfg.action || 'delete'})`
                    : '')
            );

            lines.push(
                `• Antidelete: *${antideleteOn ? '🟢 ON' : '🔴 OFF'}*` +
                (typeof antideleteGroupCfg === 'object' && antideleteGroupCfg?.mode
                    ? ` (${antideleteGroupCfg.mode})`
                    : '')
            );
        } else {
            lines.push('');
            lines.push(
                '💡 _Per-group settings appear when used inside a group._'
            );
        }

        lines.push('');
        lines.push('⚡ *ULTIMATE_100 STATUS*');
        lines.push('• Configuration loaded successfully');

        await reply(lines);
    } catch (error) {
        console.error(
            '[ULTIMATE_100] Settings error:',
            error
        );

        await reply([
            '❌ *System Error*',
            '⚠️ Failed to read bot settings.'
        ]);
    }
}

module.exports = settingsCommand;
