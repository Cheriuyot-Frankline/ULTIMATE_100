/**
 * ULTIMATE_100 - WhatsApp Bot
 * Unified Antilink Command, Storage & Protection Handler
 */

const fs = require('fs');
const path = require('path');
const { isJidGroup } = require('@whiskeysockets/baileys');
const { isSudo } = require('../lib/index');
const isAdmin = require('../lib/isAdmin');
const config = require('../config');

const WARN_COUNT = config.WARN_COUNT || 3;
const dataPath = path.join(process.cwd(), 'data', 'userGroupData.json');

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
// UNIFIED DATA STORAGE HELPERS
// ==========================================
function loadData() {
    try {
        if (!fs.existsSync(dataPath)) {
            return { users: [], groups: [], antilink: {}, warnings: {} };
        }
        const parsed = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
        if (!parsed.antilink) parsed.antilink = {};
        if (!parsed.warnings) parsed.warnings = {};
        return parsed;
    } catch (error) {
        console.error('Error loading userGroupData.json:', error);
        return { users: [], groups: [], antilink: {}, warnings: {} };
    }
}

function saveData(data) {
    try {
        const dir = path.dirname(dataPath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(dataPath, JSON.stringify(data, null, 2));
    } catch (error) {
        console.error('Error saving userGroupData.json:', error);
    }
}

// ==========================================
// STORAGE GETTERS & SETTERS
// ==========================================
function getAntilink(groupId) {
    const data = loadData();
    const entry = data.antilink?.[groupId];
    if (!entry || !entry.enabled) return null;
    return entry;
}

function setAntilink(groupId, enabled, action) {
    const data = loadData();
    const current = data.antilink[groupId] || { enabled: false, action: 'delete' };
    data.antilink[groupId] = {
        enabled: typeof enabled === 'boolean' ? enabled : current.enabled,
        action: action || current.action || 'delete'
    };
    saveData(data);
    return data.antilink[groupId];
}

function removeAntilink(groupId) {
    const data = loadData();
    if (data.antilink[groupId]) {
        data.antilink[groupId].enabled = false;
        saveData(data);
    }
    return true;
}

function setAntilinkSetting(groupId, type) {
    if (type === 'off') {
        removeAntilink(groupId);
    } else {
        setAntilink(groupId, true, type);
    }
}

function getAntilinkSetting(groupId) {
    const entry = getAntilink(groupId);
    return entry ? entry.action : 'off';
}

// ==========================================
// MESSAGE & URL UTILS
// ==========================================
function containsURL(str) {
    const urlRegex = /(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/[^\s]*)?/i;
    return urlRegex.test(str);
}

function extractMessageText(msg) {
    const content =
        msg.message?.ephemeralMessage?.message ||
        msg.message?.viewOnceMessage?.message ||
        msg.message?.viewOnceMessageV2?.message ||
        msg.message;

    if (!content) return '';

    return (
        content.conversation ||
        content.extendedTextMessage?.text ||
        content.extendedTextMessage?.matchedText ||
        content.imageMessage?.caption ||
        content.videoMessage?.caption ||
        content.documentMessage?.caption ||
        ''
    );
}

// ==========================================
// ANTILINK COMMAND HANDLER (.antilink)
// ==========================================
async function handleAntilinkCommand(sock, chatId, userMessage, senderId, isOwnerOrSudoCheck, message) {
    const reply = (cardLines) => {
        const cardText = formatCardMessage(cardLines);
        return sock.sendMessage(chatId, { text: cardText }, { quoted: message });
    };

    try {
        if (!isJidGroup(chatId)) {
            await reply([
                '┃ ❌ *Group Command Only*',
                '┃ ⚠️ *Antilink can only be configured inside groups.*'
            ]);
            return;
        }

        const { isSenderAdmin } = await isAdmin(sock, chatId, senderId);
        if (!isSenderAdmin && !isOwnerOrSudoCheck && !message.key.fromMe) {
            await reply([
                '┃ 🚫 *Access Denied*',
                '┃ ⚠️ *Only group admins or bot owners can manage Antilink.*'
            ]);
            return;
        }

        const args = userMessage.trim().split(/\s+/).slice(1);
        const subAction = args[0]?.toLowerCase();
        const parameter = args[1]?.toLowerCase();

        const data = loadData();
        const currentConfig = data.antilink[chatId] || { enabled: false, action: 'delete' };

        switch (subAction) {
            case 'on': {
                setAntilink(chatId, true, currentConfig.action);
                await reply([
                    '┃ ✅ *Antilink Enabled*',
                    `┃ ⚡ *Active Action:* ${currentConfig.action}`,
                    '┃ 🛡️ *Group is now protected against external links.*'
                ]);
                return;
            }

            case 'off': {
                removeAntilink(chatId);
                await reply([
                    '┃ 🛑 *Antilink Disabled*',
                    '┃ ⚠️ *Link protection is now turned off in this group.*'
                ]);
                return;
            }

            case 'action':
            case 'set': {
                if (!parameter || !['delete', 'kick', 'warn'].includes(parameter)) {
                    await reply([
                        '┃ ❌ *Invalid Action*',
                        '┃ ⚠️ *Choose between:* `delete`, `kick`, `warn`'
                    ]);
                    return;
                }

                setAntilink(chatId, currentConfig.enabled, parameter);
                await reply([
                    '┃ ✅ *Antilink Action Updated*',
                    `┃ 📌 *Status:* ${currentConfig.enabled ? '🟢 Enabled' : '🔴 Disabled'}`,
                    `┃ ⚡ *New Action:* ${parameter}`
                ]);
                return;
            }

            default: {
                const status = currentConfig.enabled ? '🟢 Enabled' : '🔴 Disabled';
                await reply([
                    '┃ 🔗 *Antilink Settings*',
                    `┃ 📌 *Status:* ${status}`,
                    `┃ ⚡ *Action:* ${currentConfig.action}`,
                    '┃',
                    '┃ 💡 *Usage:*',
                    '┃  • `.antilink on`',
                    '┃  • `.antilink off`',
                    '┃  • `.antilink action delete/kick/warn`'
                ]);
                return;
            }
        }
    } catch (error) {
        console.error('Error in handleAntilinkCommand:', error);
        await reply([
            '┃ ❌ *System Error*',
            '┃ ⚠️ *Failed to update Antilink settings.*'
        ]);
    }
}

// ==========================================
// ANTILINK MESSAGE PROTECTION HANDLER
// ==========================================
async function Antilink(msg, sock) {
    try {
        const jid = msg.key?.remoteJid;
        if (!jid || !isJidGroup(jid)) return;

        const antilinkConfig = getAntilink(jid);
        if (!antilinkConfig || !antilinkConfig.enabled) return;

        const SenderMessage = extractMessageText(msg);
        if (!SenderMessage || typeof SenderMessage !== 'string') return;
        if (!containsURL(SenderMessage.trim())) return;

        const sender = msg.key.participant || msg.participant;
        if (!sender || msg.key.fromMe) return;

        // Skip group admins and sudo users
        try {
            const { isSenderAdmin } = await isAdmin(sock, jid, sender);
            if (isSenderAdmin) return;
        } catch (_) {}

        try {
            const senderIsSudo = await isSudo(sender);
            if (senderIsSudo) return;
        } catch (_) {}

        const action = antilinkConfig.action || 'delete';

        // Delete the offending link message
        try {
            await sock.sendMessage(jid, { delete: msg.key });
        } catch (delErr) {
            console.error('[Antilink] Delete failed (Check if bot is Group Admin):', delErr?.message);
            return;
        }

        switch (action) {
            case 'delete': {
                const text = formatCardMessage([
                    '┃ 🚫 *Link Detected & Deleted*',
                    `┃ 👤 *User:* @${sender.split('@')[0]}`,
                    '┃ ⚠️ *Links are not allowed in this group!*'
                ]);
                await sock.sendMessage(jid, { text, mentions: [sender] });
                break;
            }

            case 'kick': {
                await sock.groupParticipantsUpdate(jid, [sender], 'remove');
                const text = formatCardMessage([
                    '┃ 👢 *User Kicked*',
                    `┃ 👤 *User:* @${sender.split('@')[0]}`,
                    '┃ ⚠️ *Removed for sending links!*'
                ]);
                await sock.sendMessage(jid, { text, mentions: [sender] });
                break;
            }

            case 'warn': {
                const data = loadData();
                if (!data.warnings[jid]) data.warnings[jid] = {};
                if (!data.warnings[jid][sender]) data.warnings[jid][sender] = 0;

                data.warnings[jid][sender] += 1;
                const warningCount = data.warnings[jid][sender];
                saveData(data);

                if (warningCount >= WARN_COUNT) {
                    await sock.groupParticipantsUpdate(jid, [sender], 'remove');
                    data.warnings[jid][sender] = 0;
                    saveData(data);

                    const text = formatCardMessage([
                        '┃ 👢 *User Kicked (Max Warnings)*',
                        `┃ 👤 *User:* @${sender.split('@')[0]}`,
                        `┃ ⚠️ *Reached ${WARN_COUNT}/${WARN_COUNT} link warnings.*`
                    ]);
                    await sock.sendMessage(jid, { text, mentions: [sender] });
                } else {
                    const text = formatCardMessage([
                        '┃ ⚠️ *Warning Issued*',
                        `┃ 👤 *User:* @${sender.split('@')[0]}`,
                        `┃ 📊 *Warning Count:* ${warningCount}/${WARN_COUNT}`,
                        '┃ 💬 *Sending links is prohibited.*'
                    ]);
                    await sock.sendMessage(jid, { text, mentions: [sender] });
                }
                break;
            }
        }
    } catch (error) {
        console.error('❌ [Antilink] Execution error:', error);
    }
}

module.exports = {
    Antilink,
    handleLinkDetection: Antilink,
    handleAntilinkCommand,
    getAntilink,
    setAntilink,
    removeAntilink,
    setAntilinkSetting,
    getAntilinkSetting
};