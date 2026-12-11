
/**
 * ULTIMATE_100 - A WhatsApp Bot
 * AutoStatus Module
 * Automatically views and reacts to WhatsApp statuses.
 *
 * Creator: Eng. Frank
 */

const fs = require('fs');
const path = require('path');
const isOwnerOrSudo = require('../lib/isOwner');

const dataDir = path.join(process.cwd(), 'data');
const configPath = path.join(dataDir, 'autoStatus.json');

// Available heart reaction emojis
const DEFAULT_REACTION_EMOJIS = [
    '❤️',
    '🧡',
    '💛',
    '💚',
    '💙',
    '💜',
    '🖤',
    '🤍',
    '🤎',
    '🩷',
    '🩵'
];

// Prevent duplicate reactions during the current session
const reactedStatuses = new Set();
const MAX_REACTED_STATUSES = 5000;

// Prevent simultaneous processing of the same status
const processingStatuses = new Set();

function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');

    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

function ensureConfig() {
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }

    if (!fs.existsSync(configPath)) {
        fs.writeFileSync(
            configPath,
            JSON.stringify({
                enabled: true,
                reaction: false,
                reactionEmojis: DEFAULT_REACTION_EMOJIS
            }, null, 2)
        );
    }
}

function readConfig() {
    try {
        ensureConfig();

        return JSON.parse(
            fs.readFileSync(configPath, 'utf8')
        );
    } catch (error) {
        console.error('Error reading autoStatus config:', error);

        return {
            enabled: true,
            reaction: false,
            reactionEmojis: DEFAULT_REACTION_EMOJIS
        };
    }
}

function writeConfig(config) {
    ensureConfig();

    fs.writeFileSync(
        configPath,
        JSON.stringify(config, null, 2)
    );
}

// Select a random heart emoji for each status
function getRandomReactionEmoji() {
    const config = readConfig();

    const emojis =
        Array.isArray(config.reactionEmojis) &&
        config.reactionEmojis.length > 0
            ? config.reactionEmojis
            : DEFAULT_REACTION_EMOJIS;

    return emojis[
        Math.floor(Math.random() * emojis.length)
    ];
}

async function autoStatusCommand(sock, chatId, msg, args) {
    try {
        const senderId = msg.key.participant || msg.key.remoteJid;
        const isOwner = await isOwnerOrSudo(senderId, sock, chatId);

        if (!msg.key.fromMe && !isOwner) {
            await sock.sendMessage(
                chatId,
                {
                    text: formatCardMessage([
                        '┃ ❌ *Permission Denied*',
                        '┃ ⚠️ *This command can only be used by the owner!*'
                    ])
                },
                { quoted: msg }
            );
            return;
        }

        const config = readConfig();

        if (!args || args.length === 0) {
            const status = config.enabled ? '🟢 Enabled' : '🔴 Disabled';
            const reactStatus = config.reaction ? '🟢 Enabled' : '🔴 Disabled';

            await sock.sendMessage(
                chatId,
                {
                    text: formatCardMessage([
                        '┃ 🔄 *Auto Status Settings*',
                        `┃ 📱 *Auto Status View:* ${status}`,
                        `┃ 💫 *Status Reactions:* ${reactStatus}`,
                        '┃',
                        '┃ 💡 *Available Commands:*',
                        '┃  • `.autostatus on`',
                        '┃  • `.autostatus off`',
                        '┃  • `.autostatus react on`',
                        '┃  • `.autostatus react off`'
                    ])
                },
                { quoted: msg }
            );
            return;
        }

        const command = args[0].toLowerCase();

        if (command === 'on') {
            config.enabled = true;
            writeConfig(config);

            await sock.sendMessage(
                chatId,
                {
                    text: formatCardMessage([
                        '┃ ✅ *Auto Status Enabled*',
                        '┃ 📱 *Bot will now automatically view statuses.*'
                    ])
                },
                { quoted: msg }
            );

        } else if (command === 'off') {
            config.enabled = false;
            config.reaction = false;
            writeConfig(config);

            await sock.sendMessage(
                chatId,
                {
                    text: formatCardMessage([
                        '┃ 🛑 *Auto Status Disabled*',
                        '┃ 💫 *Status reactions were automatically disabled too.*'
                    ])
                },
                { quoted: msg }
            );

        } else if (command === 'react') {
            if (!args[1]) {
                await sock.sendMessage(
                    chatId,
                    {
                        text: formatCardMessage([
                            '┃ ❌ *Missing Argument*',
                            '┃ 💡 *Usage:* `.autostatus react on/off`'
                        ])
                    },
                    { quoted: msg }
                );
                return;
            }

            const reactCommand = args[1].toLowerCase();

            if (reactCommand === 'on') {
                if (!config.enabled) {
                    await sock.sendMessage(
                        chatId,
                        {
                            text: formatCardMessage([
                                '┃ ❌ *Cannot Enable Reactions*',
                                '┃ 💡 *Turn on auto status first:* `.autostatus on`'
                            ])
                        },
                        { quoted: msg }
                    );
                    return;
                }

                config.reaction = true;
                writeConfig(config);

                await sock.sendMessage(
                    chatId,
                    {
                        text: formatCardMessage([
                            '┃ 💫 *Status Reactions Enabled!* 💚',
                            '┃ 📱 *Bot will react once to each new status.*',
                            '┃ ❤️ *Random coloured heart reactions enabled.*'
                        ])
                    },
                    { quoted: msg }
                );

            } else if (reactCommand === 'off') {
                config.reaction = false;
                writeConfig(config);

                await sock.sendMessage(
                    chatId,
                    {
                        text: formatCardMessage([
                            '┃ 🛑 *Status Reactions Disabled*',
                            '┃ 🔕 *Bot will view statuses without reacting.*'
                        ])
                    },
                    { quoted: msg }
                );

            } else {
                await sock.sendMessage(
                    chatId,
                    {
                        text: formatCardMessage([
                            '┃ ❌ *Invalid Reaction Option*',
                            '┃ 💡 *Usage:* `.autostatus react on/off`'
                        ])
                    },
                    { quoted: msg }
                );
            }

        } else {
            await sock.sendMessage(
                chatId,
                {
                    text: formatCardMessage([
                        '┃ ❌ *Invalid Command*',
                        '┃ 💡 *Usage:*',
                        '┃  • `.autostatus on/off`',
                        '┃  • `.autostatus react on/off`'
                    ])
                },
                { quoted: msg }
            );
        }

    } catch (error) {
        console.error('Error in autostatus command:', error);

        await sock.sendMessage(
            chatId,
            {
                text: formatCardMessage([
                    '┃ ❌ *System Error*',
                    '┃ ⚠️ *Failed to update auto status settings.*'
                ])
            },
            { quoted: msg }
        );
    }
}

function isAutoStatusEnabled() {
    return Boolean(readConfig().enabled);
}

function isStatusReactionEnabled() {
    const config = readConfig();
    return Boolean(config.enabled && config.reaction);
}

async function reactToStatus(sock, statusKey) {
    if (!isStatusReactionEnabled()) return;

    const participant = statusKey.participant || statusKey.remoteJid;

    if (!participant || !statusKey.id) return;

    const uniqueId = `${participant}:${statusKey.id}`;

    if (
        reactedStatuses.has(uniqueId) ||
        processingStatuses.has(uniqueId)
    ) {
        return;
    }

    processingStatuses.add(uniqueId);

    try {
        await sock.relayMessage(
            'status@broadcast',
            {
                reactionMessage: {
                    key: {
                        remoteJid: 'status@broadcast',
                        id: statusKey.id,
                        participant,
                        fromMe: false
                    },
                    text: getRandomReactionEmoji()
                }
            },
            {
                messageId: statusKey.id,
                statusJidList: [participant]
            }
        );

        reactedStatuses.add(uniqueId);

        if (reactedStatuses.size > MAX_REACTED_STATUSES) {
            const oldest = reactedStatuses.values().next().value;
            reactedStatuses.delete(oldest);
        }

    } catch (error) {
        console.error('❌ Error reacting to status:', error.message);

    } finally {
        processingStatuses.delete(uniqueId);
    }
}

async function handleStatusUpdate(sock, status) {
    try {
        if (!isAutoStatusEnabled()) return;

        const msg =
            status.messages?.[0] ||
            (status.key ? status : status.reaction);

        const key = msg?.key;

        if (!key || key.remoteJid !== 'status@broadcast') return;

        const uniqueId = `${key.participant || key.remoteJid}:${key.id}`;

        // Prevent duplicate status processing
        if (processingStatuses.has(`view:${uniqueId}`)) return;

        processingStatuses.add(`view:${uniqueId}`);

        try {
            await new Promise(resolve => setTimeout(resolve, 1000));

            await sock.readMessages([key]);

            await reactToStatus(sock, key);

        } finally {
            processingStatuses.delete(`view:${uniqueId}`);
        }

    } catch (error) {
        console.error('❌ Error in auto status view:', error.message);
    }
}

module.exports = {
    autoStatusCommand,
    handleStatusUpdate
};
