
// ==========================================
// ULTIMATE_100 - MAIN MESSAGE HANDLER
// ==========================================

// Load environment variables before application modules.
require('dotenv').config();

const fs = require('fs');
const path = require('path');

// Temporary directory.
const customTemp = path.join(process.cwd(), 'temp');

if (!fs.existsSync(customTemp)) {
    fs.mkdirSync(customTemp, { recursive: true });
}

process.env.TMPDIR = customTemp;
process.env.TEMP = customTemp;
process.env.TMP = customTemp;

// ==========================================
// CONFIGURATION
// ==========================================

const settings = require('./settings');
require('./config.js');

// ==========================================
// SHARED HELPERS
// ==========================================

const { isBanned } = require('./lib/isBanned');
const { isSudo } = require('./lib/index');
const isOwnerOrSudo = require('./lib/isOwner');

const { handleAreactCommand } = require('./lib/reactions');
const { setCommandReaction, clearReaction } = require('./lib/reaction');

// ==========================================
// MODE, PREFIX AND MENU
// ==========================================

const { getBotMode, modeCommand } = require('./commands/mode');
const { parseIncomingCommand, setPrefixCommand } = require('./commands/prefix');

const { menuCommand, handleMenuReply } = require('./commands/menu');

const {
    handleChatbotCommand,
    handleChatbotResponse
} = require('./commands/chatbot');

const { handleTranslateCommand } = require('./commands/translate');

// ==========================================
// MESSAGE BEHAVIOUR
// ==========================================

const {
    autotypingCommand,
    handleAutotypingForMessage,
    showTypingAfterCommand
} = require('./commands/autotyping');

const {
    autorecordingCommand,
    handleAutorecordingForMessage,
    showRecordingAfterCommand,
    isAutorecordingEnabled
} = require('./commands/autorecording');

const { autoreadCommand, handleAutoread } = require('./commands/autoread');

// ==========================================
// MODERATION
// ==========================================

const { Antilink, handleAntilinkCommand } = require('./commands/antilink');

const { handleMentionDetection } = require('./commands/mention');

const {
    handleAntieditCommand
} = require('./commands/antiedit');

const {
    handleAntideleteCommand,
    handleMessageRevocation,
    storeMessage
} = require('./commands/antidelete');

const { anticallCommand } = require('./commands/anticall');

const { handleReminderCommand } = require('./commands/reminders');

// ==========================================
// GROUP EVENTS
// ==========================================

const {
    handlePromotionEvent,
    handleDemotionEvent,
    promoteCommand
} = require('./commands/promote');

const { demoteCommand } = require('./commands/demote');

const {
    welcomeCommand,
    handleJoinEvent,
    handleLeaveEvent
} = require('./commands/welcome');

const {
    autoStatusCommand,
    handleStatusUpdate
} = require('./commands/autostatus');

const { handleFootballCommand } = require('./commands/football');

const { handleAutoBio } = require('./commands/autobio');

// ==========================================
// INDIVIDUAL COMMANDS
// ==========================================

const cryptoCommand = require('./commands/crypto');
const imageCommand = require('./commands/image');
const bibleCommand = require('./commands/bible');
const tagAllCommand = require('./commands/tagall');
const muteCommand = require('./commands/mute');
const unmuteCommand = require('./commands/unmute');
const stickerCommand = require('./commands/sticker');
const warnCommand = require('./commands/warn');
const ttsCommand = require('./commands/tts');
const ownerCommand = require('./commands/owner');
const memeCommand = require('./commands/meme');
const jokeCommand = require('./commands/joke');
const quoteCommand = require('./commands/quote');
const factCommand = require('./commands/fact');
const weatherCommand = require('./commands/weather');
const newsCommand = require('./commands/news');
const kickCommand = require('./commands/kick');
const attpCommand = require('./commands/attp');

const { lyricsCommand } = require('./commands/lyrics');

const pingCommand = require('./commands/ping');
const aliveCommand = require('./commands/alive');
const defineCommand = require('./commands/define');
const githubCommand = require('./commands/github');
const viewOnceCommand = require('./commands/viewonce');
const clearSessionCommand = require('./commands/clearsession');

const saveCommand = require('./commands/save');
const { rememberStatus } = saveCommand;

const textmakerCommand = require('./commands/textmaker');
const clearTmpCommand = require('./commands/cleartmp');

const instagramCommand = require('./commands/instagram');
const facebookCommand = require('./commands/facebook');
const twitterCommand = require('./commands/twitter');
const spotifyCommand = require('./commands/spotify');
const playCommand = require('./commands/play');
const tiktokCommand = require('./commands/tiktok');

// ==========================================
// AI
// ==========================================

const aiCommand = require('./commands/ai');
const { hasActiveAiSession } = aiCommand;

// ==========================================
// OTHER COMMANDS
// ==========================================

const imagineCommand = require('./commands/imagine');
const videoCommand = require('./commands/video');
const sudoCommand = require('./commands/sudo');
const updateCommand = require('./commands/update');
const settingsCommand = require('./commands/settings');
const soraCommand = require('./commands/sora');

// ==========================================
// GLOBAL BRANDING
// ==========================================

global.packname = settings.packname;
global.author = settings.author;

global.channelLink =
    `https://wa.me/${settings.ownerNumber}?text=Hello%20Eng.%20Frank,%20I%20need%20help%20with%20ULTIMATE_100`;

global.ytch = 'Eng. Frank';

// ==========================================
// MESSAGE COUNTER
// ==========================================

function incrementMessageCount(chatId, senderId) {
    // Message analytics tracking placeholder.
}

// ==========================================
// CONNECTION SUCCESS BANNER
// ==========================================

function printConnectionSuccessBanner(botNumber) {
    console.log(
        `\n╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `┃ ✅ *CONNECTION SUCCESSFUL*\n` +
        `┃ 📌 *Bot Connected As:* ${botNumber || 'WhatsApp Client'}\n` +
        `┃ 🛠️ *Developer:* Eng. Frank\n` +
        `┃ 🚀 *Status:* Online & Ready\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_\n`
    );
}

// ==========================================
// COMMAND MATCHING
// ==========================================

function matchesCmd(message, ...commands) {
    if (typeof message !== 'string') return false;

    return commands.some(command =>
        message === command ||
        message.startsWith(`${command} `)
    );
}

// ==========================================
// MESSAGE CONTENT HELPERS
// ==========================================

function unwrapMessageContent(message) {
    let content = message;

    while (content) {
        const wrapped =
            content.ephemeralMessage?.message ||
            content.viewOnceMessage?.message ||
            content.viewOnceMessageV2?.message ||
            content.viewOnceMessageV2Extension?.message ||
            content.documentWithCaptionMessage?.message;

        if (!wrapped || wrapped === content) break;

        content = wrapped;
    }

    return content || {};
}

function extractMessageText(message) {
    const content = unwrapMessageContent(message?.message);

    return (
        content.conversation ||
        content.extendedTextMessage?.text ||
        content.imageMessage?.caption ||
        content.videoMessage?.caption ||
        content.documentMessage?.caption ||
        ''
    ).trim();
}

// ==========================================
// MAIN MESSAGE HANDLER
// ==========================================

async function handleMessages(sock, messageUpdate) {
    try {
        const { messages, type } = messageUpdate || {};
        const message = messages?.[0];

        if (!message?.message || !message.key) return;

        const chatId = message.key.remoteJid;

        if (typeof chatId !== 'string') return;

        // Ignore WhatsApp channels.
        if (chatId.endsWith('@newsletter')) return;

        // Handle deleted messages.
        if (message.message?.protocolMessage?.type === 0) {
            await handleMessageRevocation(sock, message);
            return;
        }

        const isGroup = chatId.endsWith('@g.us');

        if (type !== 'notify' && !isGroup) return;

        // ==========================================
        // EXTRACT MESSAGE TEXT
        // ==========================================

        const rawText = extractMessageText(message);

        const parsed = parseIncomingCommand(rawText) || {};

        const isCommand = Boolean(parsed.isCommand);

        const userMessage = String(
            parsed.normalizedMessage || rawText
        ).trim();

        // ==========================================
        // AI FOLLOW-UP INTERCEPTOR
        // ==========================================

        // Normal messages during an active AI session go to AI,
        // not to the standard chatbot.
        if (
            !isCommand &&
            rawText &&
            typeof hasActiveAiSession === 'function' &&
            hasActiveAiSession(chatId)
        ) {
            await aiCommand(sock, chatId, message, rawText);
            return;
        }

        // ==========================================
        // AUTOREAD AND ANTIDELETE
        // ==========================================

        await handleAutoread(sock, message);

        await storeMessage(sock, message);

        // ==========================================
        // SENDER INFORMATION
        // ==========================================

        const senderId = isGroup
            ? (message.key.participant || message.participant || chatId)
            : chatId;

        // ==========================================
        // GROUP PROTECTION
        // ==========================================

        if (isGroup) {
            await Antilink(message, sock);
            await handleMentionDetection(sock, chatId, message);
        }

        await isSudo(senderId);

        const senderIsOwnerOrSudo =
            await isOwnerOrSudo(senderId, sock, chatId);

        const isOwnerOrSudoCheck = Boolean(
            message.key.fromMe || senderIsOwnerOrSudo
        );

        // ==========================================
        // BUTTON RESPONSES
        // ==========================================

        if (message.message?.buttonsResponseMessage) {
            const buttonId =
                message.message.buttonsResponseMessage.selectedButtonId;

            if (buttonId === 'channel') {
                await sock.sendMessage(
                    chatId,
                    {
                        text:
                            `📢 *Contact Developer (Eng. Frank):*\n` +
                            `https://wa.me/${settings.ownerNumber}`
                    },
                    { quoted: message }
                );

                return;
            }

            if (buttonId === 'owner') {
                await ownerCommand(sock, chatId);
                return;
            }
        }

        // ==========================================
        // COMMAND LOGGING
        // ==========================================

        if (isCommand) {
            console.log(
                `📝 Command used in ${isGroup ? 'group' : 'private'}: ${userMessage}`
            );
        }

        const isPublic = getBotMode();

        // ==========================================
        // BANNED USERS
        // ==========================================

        if (isBanned(senderId) && !matchesCmd(userMessage, '.unban')) {
            return;
        }

        if (!message.key.fromMe) {
            incrementMessageCount(chatId, senderId);
        }

        // ==========================================
        // MENU REPLY INTERCEPTOR
        // ==========================================

        if (/^[1-6]$/.test(userMessage)) {
            if (isPublic || isOwnerOrSudoCheck) {
                const handled = await handleMenuReply(
                    sock,
                    chatId,
                    message,
                    userMessage
                );

                if (handled) return;
            }
        }

        // ==========================================
        // NORMAL NON-COMMAND HANDLER
        // ==========================================

        if (!isCommand) {
            if (isAutorecordingEnabled()) {
                await handleAutorecordingForMessage(
                    sock,
                    chatId,
                    userMessage
                );
            } else {
                await handleAutotypingForMessage(
                    sock,
                    chatId,
                    userMessage
                );
            }

            if (
                !message.key.fromMe &&
                (isPublic || isOwnerOrSudoCheck)
            ) {
                await handleChatbotResponse(
                    sock,
                    chatId,
                    message,
                    rawText,
                    senderId
                );
            }

            return;
        }

        // ==========================================
        // PRIVATE MODE RESTRICTION
        // ==========================================

        if (!isPublic && !isOwnerOrSudoCheck) {
            return;
        }

        // ==========================================
        // COMMAND REACTION
        // ==========================================

        const commandName = userMessage
            .split(/\s+/)[0]
            .slice(1)
            .toLowerCase();

        if (commandName) {
            await setCommandReaction(
                sock,
                chatId,
                message,
                commandName
            );
        }

        const mentionedJids =
            unwrapMessageContent(message.message)
                .extendedTextMessage?.contextInfo?.mentionedJid || [];

        let commandExecuted = false;

        try {
            switch (true) {

                case matchesCmd(userMessage, '.set prefix'):
                    await setPrefixCommand(
                        sock,
                        chatId,
                        message,
                        userMessage
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.autobio'):
                    await handleAutoBio(sock, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.football'):
                    await handleFootballCommand(
                        sock,
                        chatId,
                        message,
                        userMessage
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.crypto'):
                    await cryptoCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.mode'):
                    await modeCommand(
                        sock,
                        chatId,
                        message,
                        userMessage.split(' ').slice(1)
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.kick'):
                    await kickCommand(
                        sock,
                        chatId,
                        senderId,
                        mentionedJids,
                        message
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.mute'): {
                    const parts = userMessage.trim().split(/\s+/);
                    const muteArg = parts[1];

                    const muteDuration =
                        muteArg !== undefined
                            ? parseInt(muteArg, 10)
                            : undefined;

                    await muteCommand(
                        sock,
                        chatId,
                        senderId,
                        message,
                        muteDuration
                    );

                    commandExecuted = true;
                    break;
                }

                case matchesCmd(
                    userMessage,
                    '.reminders',
                    '.remind',
                    '.done rem',
                    '.del rem'
                ):
                    await handleReminderCommand(
                        sock,
                        chatId,
                        message,
                        userMessage,
                        isOwnerOrSudoCheck
                    );
                    commandExecuted = true;
                    break;

                case userMessage === '.unmute':
                    await unmuteCommand(sock, chatId, senderId);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.bible'):
                    await bibleCommand(
                        sock,
                        chatId,
                        message,
                        userMessage.slice(6).trim()
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(
                    userMessage,
                    '.help',
                    '.menu',
                    '.bot',
                    '.list'
                ):
                    await menuCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.sticker', '.s'):
                    await stickerCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.image'):
                    await imageCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.warn'):
                    await warnCommand(
                        sock,
                        chatId,
                        senderId,
                        mentionedJids,
                        message
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.say', '.tts'):
                    await ttsCommand(
                        sock,
                        chatId,
                        userMessage.slice(4).trim(),
                        message
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.define'):
                    await defineCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.attp'):
                    await attpCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage === '.settings':
                    await settingsCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.anticall'):
                    await anticallCommand(
                        sock,
                        chatId,
                        message,
                        userMessage.split(' ').slice(1).join(' ')
                    );
                    commandExecuted = true;
                    break;

                case userMessage === '.owner':
                    await ownerCommand(sock, chatId);
                    commandExecuted = true;
                    break;

                case userMessage === '.tagall':
                    await tagAllCommand(
                        sock,
                        chatId,
                        senderId,
                        message
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.antilink'):
                    await handleAntilinkCommand(
                        sock,
                        chatId,
                        userMessage,
                        senderId,
                        isOwnerOrSudoCheck,
                        message
                    );
                    commandExecuted = true;
                    break;

                case userMessage === '.meme':
                    await memeCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage === '.joke':
                    await jokeCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage === '.quote':
                    await quoteCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage === '.fact':
                    await factCommand(sock, chatId, message, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.weather'):
                    await weatherCommand(
                        sock,
                        chatId,
                        message,
                        userMessage.slice(8).trim()
                    );
                    commandExecuted = true;
                    break;

                case userMessage === '.news':
                    await newsCommand(sock, chatId);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.lyrics'):
                    await lyricsCommand(
                        sock,
                        chatId,
                        userMessage.split(' ').slice(1).join(' '),
                        message
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.promote'):
                    await promoteCommand(
                        sock,
                        chatId,
                        mentionedJids,
                        message
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.demote'):
                    await demoteCommand(
                        sock,
                        chatId,
                        mentionedJids,
                        message
                    );
                    commandExecuted = true;
                    break;

                case userMessage === '.ping':
                    await pingCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage === '.status':
                    await aliveCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(
                    userMessage,
                    '.git',
                    '.github',
                    '.sc',
                    '.script',
                    '.repo'
                ):
                    await githubCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.chatbot'):
                    await handleChatbotCommand(
                        sock,
                        chatId,
                        message,
                        userMessage.slice(8).trim()
                    );
                    commandExecuted = true;
                    break;

                case userMessage === '.vv':
                    await viewOnceCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage === '.clearsession':
                    await clearSessionCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.autostatus'):
                    await autoStatusCommand(
                        sock,
                        chatId,
                        message,
                        userMessage.split(' ').slice(1)
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.save'):
                    await saveCommand(
                        sock,
                        chatId,
                        message,
                        senderId
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.welcome'):
                    await welcomeCommand(
                        sock,
                        chatId,
                        message,
                        userMessage.split(' ').slice(1).join(' ')
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(
                    userMessage,
                    '.metallic',
                    '.ice',
                    '.neon',
                    '.glitch',
                    '.fire',
                    '.blackpink'
                ): {
                    const subType = userMessage.slice(1).split(' ')[0];

                    await textmakerCommand(
                        sock,
                        chatId,
                        message,
                        userMessage,
                        subType
                    );

                    commandExecuted = true;
                    break;
                }

                case matchesCmd(userMessage, '.antidelete'):
                    await handleAntideleteCommand(
                        sock,
                        chatId,
                        message,
                        userMessage.slice(11).trim()
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.antiedit'):
                    await handleAntieditCommand(
                        sock,
                        chatId,
                        message,
                        userMessage.slice('.antiedit'.length).trim()
                    );
                    commandExecuted = true;
                    break;

                case userMessage === '.cleartmp':
                    await clearTmpCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.instagram', '.insta', '.ig'):
                    await instagramCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.fb', '.facebook'):
                    await facebookCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.twitter', '.x'):
                    await twitterCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.music', '.spotify'):
                    await spotifyCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.play', '.song'):
                    await playCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.video', '.ytmp4'):
                    await videoCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.tiktok', '.tt'):
                    await tiktokCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.ai', '.gpt', '.gemini'):
                    await aiCommand(
                        sock,
                        chatId,
                        message,
                        userMessage
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.translate', '.trt'): {
                    const offset = userMessage.startsWith('.translate')
                        ? 10
                        : 4;

                    await handleTranslateCommand(
                        sock,
                        chatId,
                        message,
                        userMessage.slice(offset).trim()
                    );

                    commandExecuted = true;
                    break;
                }

                case matchesCmd(userMessage, '.areact', '.autoreact'):
                    await handleAreactCommand(
                        sock,
                        chatId,
                        message,
                        isOwnerOrSudoCheck
                    );
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.sudo'):
                    await sudoCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.imagine', '.flux'):
                    await imagineCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.autotyping'):
                    await autotypingCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.autorecording'):
                    await autorecordingCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.autoread'):
                    await autoreadCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.update'):
                    await updateCommand(sock, chatId, message, '');
                    commandExecuted = true;
                    break;

                case matchesCmd(userMessage, '.sora'):
                    await soraCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                default:
                    commandExecuted = false;
                    break;
            }

        } finally {
            if (commandName) {
                try {
                    await clearReaction(sock, chatId, message);
                } catch (error) {
                    console.log(
                        '[main] Could not clear command reaction:',
                        error.message
                    );
                }
            }
        }

        // ==========================================
        // POST-COMMAND TYPING / RECORDING
        // ==========================================

        if (commandExecuted) {
            if (isAutorecordingEnabled()) {
                await showRecordingAfterCommand(sock, chatId);
            } else {
                await showTypingAfterCommand(sock, chatId);
            }
        }

    } catch (error) {
        console.error(
            '❌ Error in message handler:',
            error?.stack || error?.message || error
        );
    }
}

// ==========================================
// GROUP PARTICIPANT UPDATES
// ==========================================

async function handleGroupParticipantUpdate(sock, update) {
    try {
        const {
            id,
            participants,
            action,
            author
        } = update;

        if (!id?.endsWith('@g.us')) return;

        if (action === 'promote') {
            await handlePromotionEvent(
                sock,
                id,
                participants,
                author
            );

        } else if (action === 'demote') {
            await handleDemotionEvent(
                sock,
                id,
                participants,
                author
            );

        } else if (action === 'add') {
            await handleJoinEvent(sock, id, participants);

        } else if (action === 'remove') {
            await handleLeaveEvent(sock, id, participants);
        }

    } catch (error) {
        console.error(
            'Error in handleGroupParticipantUpdate:',
            error?.stack || error
        );
    }
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    handleMessages,
    handleGroupParticipantUpdate,
    printConnectionSuccessBanner,

    handleStatus: async (sock, status) => {
        await handleStatusUpdate(sock, status);

        try {
            const message = status.messages?.[0];

            if (
                message?.message &&
                message.key?.remoteJid === 'status@broadcast'
            ) {
                rememberStatus(message);
            }
        } catch (error) {
            console.log('[main] Status memory error:', error.message);
        }
    }
};
