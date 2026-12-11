/**
 * - ULTIMATE_100 - Dynamic Prefix System
 */

const fs = require('fs');
const path = require('path');
const isOwnerOrSudo = require('../lib/isOwner');

const configPath = path.join(__dirname, '..', 'data', 'prefix.json');

function formatCard(lines) {
    const body = lines.map(line => (line ? `┃ ${line}` : '┃')).join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${body}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

function getPrefix() {
    try {
        if (!fs.existsSync(configPath)) {
            fs.mkdirSync(path.dirname(configPath), { recursive: true });
            fs.writeFileSync(
                configPath,
                JSON.stringify({ prefix: '.' }, null, 2),
                'utf8'
            );
        }

        const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        return typeof config.prefix === 'string' ? config.prefix : '.';
    } catch (error) {
        console.error('[PREFIX] Config error:', error.message);
        return '.';
    }
}

function savePrefix(prefix) {
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(
        configPath,
        JSON.stringify({ prefix }, null, 2),
        'utf8'
    );
}

// Convert incoming messages into dot-command format while preserving argument casing
function parseIncomingCommand(rawText) {
    const text = String(rawText || '').trim();
    const prefix = getPrefix();

    let commandBody = null;

    if (prefix === '') {
        const match = text.match(/^([^\p{L}\p{N}\s])\s*(.+)$/u);
        if (match) {
            commandBody = match[2];
        }
    } else if (text.startsWith(prefix)) {
        commandBody = text.slice(prefix.length).trimStart();
    }

    if (commandBody !== null && commandBody.trim()) {
        const cleanedBody = commandBody.replace(/\s+/g, ' ').trim();
        const firstSpace = cleanedBody.indexOf(' ');

        const cmdName = (
            firstSpace === -1 ? cleanedBody : cleanedBody.slice(0, firstSpace)
        ).toLowerCase();

        const restArgs = firstSpace === -1 ? '' : cleanedBody.slice(firstSpace);

        return {
            isCommand: true,
            normalizedMessage: `.${cmdName}${restArgs}`
        };
    }

    return {
        isCommand: false,
        normalizedMessage: text.replace(/\s+/g, ' ').trim()
    };
}

// Change prefix command
async function setPrefixCommand(sock, chatId, message, commandText) {
    try {
        const senderId = message.key?.participant || message.key?.remoteJid;
        const isOwner = await isOwnerOrSudo(senderId, sock, chatId);

        if (!message.key?.fromMe && !isOwner) {
            await sock.sendMessage(chatId, {
                text: formatCard([
                    '❌ *Access Denied*',
                    'Only the owner can change the bot prefix.'
                ])
            }, { quoted: message });
            return;
        }

        const trimmed = String(commandText || '').trim();
        const match = /^\S+\s+prefix(?:\s+(.+))?$/i.exec(trimmed);
        const newPrefix = match?.[1]?.trim();

        if (!newPrefix) {
            const current = getPrefix();

            await sock.sendMessage(chatId, {
                text: formatCard([
                    '⚙️ *Prefix Settings*',
                    '',
                    `• *Current Prefix:* ${current || 'ANY SYMBOL'}`,
                    '',
                    '• `.set prefix ,`',
                    '• `.set prefix !`',
                    '• `.set prefix .`',
                    '• `.set prefix none`'
                ])
            }, { quoted: message });
            return;
        }

        let prefix;

        if (['none', 'any', 'all'].includes(newPrefix.toLowerCase())) {
            prefix = '';
        } else {
            if (
                Array.from(newPrefix).length !== 1 ||
                /[\p{L}\p{N}\s]/u.test(newPrefix)
            ) {
                await sock.sendMessage(chatId, {
                    text: formatCard([
                        '❌ *Invalid Prefix*',
                        'Use a single symbol such as `!`, `,`, `#`, or `.`.',
                        'Use `none` to allow any leading symbol.'
                    ])
                }, { quoted: message });
                return;
            }

            prefix = newPrefix;
        }

        savePrefix(prefix);

        await sock.sendMessage(chatId, {
            text: formatCard([
                '✅ *Prefix Updated*',
                '',
                `• *New Prefix:* ${prefix || 'ANY SYMBOL'}`,
                '',
                `• *Example:* ${prefix ? `${prefix}menu` : '!menu / .menu / #menu'}`
            ])
        }, { quoted: message });
    } catch (error) {
        console.error('[PREFIX] Command error:', error);

        await sock.sendMessage(chatId, {
            text: formatCard([
                '❌ *Update Failed*',
                'Failed to save the new prefix.'
            ])
        }, { quoted: message });
    }
}

module.exports = {
    getPrefix,
    parseIncomingCommand,
    setPrefixCommand
};