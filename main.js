require('dotenv').config(); // Must be at the very top of your main entry file!
const { default: makeWASocket, useMultiFileAuthState } = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');

const customTemp = path.join(process.cwd(), 'temp');
if (!fs.existsSync(customTemp)) fs.mkdirSync(customTemp, { recursive: true });

process.env.TMPDIR = customTemp;
process.env.TEMP = customTemp;
process.env.TMP = customTemp;

const settings = require('./settings');
require('./config.js');

const { isBanned } = require('./lib/isBanned');
const yts = require('yt-search');
const { fetchBuffer } = require('./lib/myfunc');
const fetch = require('node-fetch');
const axios = require('axios');
const { isSudo } = require('./lib/index');
const isOwnerOrSudo = require('./lib/isOwner');

// Import mode getter to respect public/private toggles persistently
const { getBotMode } = require('./commands/mode');

const {
    autotypingCommand,
    handleAutotypingForMessage,
    showTypingAfterCommand
} = require('./commands/autotyping');

const { autoreadCommand, handleAutoread } = require('./commands/autoread');

// Command imports
const imageCommand = require('./commands/image');
const { modeCommand } = require('./commands/mode');
const bibleCommand = require('./commands/bible');
const tagAllCommand = require('./commands/tagall');
const { menuCommand, handleMenuReply } = require('./commands/menu');
const { promoteCommand } = require('./commands/promote');
const { demoteCommand } = require('./commands/demote');
const muteCommand = require('./commands/mute');
const unmuteCommand = require('./commands/unmute');
const stickerCommand = require('./commands/sticker');
const isAdmin = require('./lib/isAdmin');
const warnCommand = require('./commands/warn');
const ttsCommand = require('./commands/tts');
const ownerCommand = require('./commands/owner');
const { Antilink, handleAntilinkCommand } = require('./commands/antilink');
const {
    handleMentionDetection,
    mentionToggleCommand,
    setMentionCommand
} = require('./commands/mention');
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

// Consolidated welcome import from welcome.js
const {
    welcomeCommand,
    handleJoinEvent,
    handleLeaveEvent
} = require('./commands/welcome');
const defineCommand = require('./commands/define');
const githubCommand = require('./commands/github');
const { handleChatbotCommand, handleChatbotResponse } = require('./commands/chatbot');
const { handlePromotionEvent, handleDemotionEvent } = require('./commands/promote');
const viewOnceCommand = require('./commands/viewonce');
const clearSessionCommand = require('./commands/clearsession');
const { autoStatusCommand, handleStatusUpdate } = require('./commands/autostatus');

// Universal Save Command import
const saveCommand = require('./commands/save');
const { rememberStatus } = saveCommand;

const textmakerCommand = require('./commands/textmaker');
const {
    handleAntideleteCommand,
    handleMessageRevocation,
    storeMessage
} = require('./commands/antidelete');
const clearTmpCommand = require('./commands/cleartmp');
const instagramCommand = require('./commands/instagram');
const facebookCommand = require('./commands/facebook');
const twitterCommand = require('./commands/twitter');
const spotifyCommand = require('./commands/spotify');
const playCommand = require('./commands/play');
const tiktokCommand = require('./commands/tiktok');
const songCommand = require('./commands/song');
const aiCommand = require('./commands/ai');
const { hasActiveAiSession } = require('./commands/ai');
const { handleTranslateCommand } = require('./commands/translate');
const { handleAreactCommand } = require('./lib/reactions');
const { setCommandReaction, clearReaction } = require('./lib/reaction');
const imagineCommand = require('./commands/imagine');
const videoCommand = require('./commands/video');
const sudoCommand = require('./commands/sudo');
const updateCommand = require('./commands/update');
const { igsCommand } = require('./commands/igs');
const { anticallCommand } = require('./commands/anticall');
const settingsCommand = require('./commands/settings');
const soraCommand = require('./commands/sora');

global.packname = settings.packname;
global.author = settings.author;
global.channelLink = `https://wa.me/${settings.ownerNumber}?text=Hello%20Eng.%20Frank,%20I%20need%20help%20with%20ULTIMATE_100`;
global.ytch = "Eng. Frank";

// ==========================================
// 📊 MESSAGE COUNTER HELPER
// ==========================================
function incrementMessageCount(chatId, senderId) {
    // Message analytics tracking placeholder
}

// ==========================================
// 🎨 UI CONNECTION SUCCESS FORMATTER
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

async function handleMessages(sock, messageUpdate, printLog) {
    try {
        const { messages, type } = messageUpdate;
        const message = messages[0];
        if (!message?.message) return;

        const chatId = message.key.remoteJid;
        const isGroup = chatId.endsWith('@g.us');

        if (type !== 'notify' && !isGroup) return;

        // Extract raw text immediately for instant session interception
        const rawText =
            message.message?.conversation?.trim() ||
            message.message?.extendedTextMessage?.text?.trim() ||
            message.message?.imageMessage?.caption?.trim() ||
            message.message?.videoMessage?.caption?.trim() ||
            '';

        const userMessage = rawText.toLowerCase().replace(/^.\s+/g, '.').trim();

        // ==========================================
        // ⚡ INSTANT AI SESSION INTERCEPTOR (ZERO DELAY)
        // ==========================================
        // Runs before middleware checks so follow-up messages react immediately.
        // Any message starting with '.' automatically skips this and executes as a command.
        if (!userMessage.startsWith('.') && rawText && typeof hasActiveAiSession === 'function' && hasActiveAiSession(chatId)) {
            await aiCommand(sock, chatId, message);
            return;
        }

        
   // Handle Autoread status check internally
    await handleAutoread(sock, message);

   // Handle deleted-message notifications first
   if (message.message?.protocolMessage?.type === 0) {
    await handleMessageRevocation(sock, message);
    return;
}

   // Store normal incoming messages for Antidelete
   if (message.message) {
    await storeMessage(sock, message);
}



        const senderId = isGroup
            ? (message.key.participant || message.participant || chatId)
            : chatId;

        // ==========================================
        // 🔥 CRITICAL: RUN ANTILINK ON EVERY GROUP MESSAGE FIRST
        // ==========================================
        if (isGroup) {
            await Antilink(message, sock);
            await handleMentionDetection(sock, chatId, message);
        }

        const senderIsSudo = await isSudo(senderId);
        const senderIsOwnerOrSudo = await isOwnerOrSudo(senderId, sock, chatId);
        const isOwnerOrSudoCheck = message.key.fromMe || senderIsOwnerOrSudo;

        if (message.message?.buttonsResponseMessage) {
            const buttonId = message.message.buttonsResponseMessage.selectedButtonId;

            if (buttonId === 'channel') {
                await sock.sendMessage(chatId, {
                    text: `📢 *Contact Developer (Eng. Frank):*\nhttps://wa.me/${settings.ownerNumber}`,
                }, { quoted: message });
                return;
            } else if (buttonId === 'owner') {
                await ownerCommand(sock, chatId);
                return;
            }
        }

        if (userMessage.startsWith('.')) {
            console.log(`📝 Command used in ${isGroup ? 'group' : 'private'}: ${userMessage}`);
        }

        // Retrieve persistent bot mode (public / private)
        let isPublic = getBotMode();

        if (isBanned(senderId) && !userMessage.startsWith('.unban')) {
            return;
        }

        if (!message.key.fromMe) incrementMessageCount(chatId, senderId);

        // ==========================================
        // INTERACTIVE MENU REPLY INTERCEPTOR (1-4)
        // ==========================================
        if (/^[1-4]$/.test(userMessage)) {
            if (isPublic || isOwnerOrSudoCheck) {
                const handled = await handleMenuReply(sock, chatId, message, userMessage);
                if (handled) return;
            }
        }

        // ==========================================
        // 🤖 STANDARD NON-COMMAND HANDLER (CHATBOT)
        // ==========================================
        if (!userMessage.startsWith('.')) {
            await handleAutotypingForMessage(sock, chatId, userMessage);

            if (!message.key.fromMe && (isPublic || isOwnerOrSudoCheck)) {
                await handleChatbotResponse(sock, chatId, message, rawText, senderId);
            }

            return;
        }

        // Enforce private mode restriction for non-owners
        if (!isPublic && !isOwnerOrSudoCheck) {
            return;
        }

        // ==========================================
        // TRIGGER UNIQUE COMMAND REACTION
        // ==========================================
        const commandName = userMessage.split(/\s+/)[0].slice(1).toLowerCase();
        if (commandName) {
            await setCommandReaction(sock, chatId, message, commandName);
        }

        let commandExecuted = false;

        try {
            switch (true) {
                case userMessage === '.mode' || userMessage.startsWith('.mode '):
                    await modeCommand(sock, chatId, message, userMessage.split(' ').slice(1));
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.kick'):
                    const mentionedJidListKick = message.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
                    await kickCommand(sock, chatId, senderId, mentionedJidListKick, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.mute'): {
                    const parts = userMessage.trim().split(/\s+/);
                    const muteArg = parts[1];
                    const muteDuration = muteArg !== undefined ? parseInt(muteArg, 10) : undefined;
                    await muteCommand(sock, chatId, senderId, message, muteDuration);
                    commandExecuted = true;
                    break;
                }

                case userMessage === '.unmute':
                    await unmuteCommand(sock, chatId, senderId);
                    commandExecuted = true;
                    break;

                case userMessage === '.bible' || userMessage.startsWith('.bible '):
                    await bibleCommand(sock, chatId, message, rawText.slice(6).trim());
                    commandExecuted = true;
                    break;

                case userMessage === '.help' || userMessage === '.menu' || userMessage === '.bot' || userMessage === '.list':
                    await menuCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage === '.sticker' || userMessage === '.s':
                    await stickerCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage === '.image' || userMessage.startsWith('.image '):
                    await imageCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.warn'):
                    await warnCommand(sock, chatId, senderId, message.message.extendedTextMessage?.contextInfo?.mentionedJid || [], message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.say') || userMessage.startsWith('.tts'):
                    const ttsText = userMessage.slice(4).trim();
                    await ttsCommand(sock, chatId, ttsText, message);
                    commandExecuted = true;
                    break;

                case userMessage === '.define' || userMessage.startsWith('.define '):
                    await defineCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.attp'):
                    await attpCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage === '.settings':
                    await settingsCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.anticall'):
                    await anticallCommand(sock, chatId, message, userMessage.split(' ').slice(1).join(' '));
                    commandExecuted = true;
                    break;

                case userMessage === '.owner':
                    await ownerCommand(sock, chatId);
                    commandExecuted = true;
                    break;

                case userMessage === '.tagall':
                    await tagAllCommand(sock, chatId, senderId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.antilink'):
                    await handleAntilinkCommand(sock, chatId, userMessage, senderId, isOwnerOrSudoCheck, message);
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

                case userMessage.startsWith('.weather'):
                    await weatherCommand(sock, chatId, message, userMessage.slice(9).trim());
                    commandExecuted = true;
                    break;

                case userMessage === '.news':
                    await newsCommand(sock, chatId);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.lyrics'):
                    await lyricsCommand(sock, chatId, userMessage.split(' ').slice(1).join(' '), message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.promote'):
                    await promoteCommand(sock, chatId, message.message.extendedTextMessage?.contextInfo?.mentionedJid || [], message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.demote'):
                    await demoteCommand(sock, chatId, message.message.extendedTextMessage?.contextInfo?.mentionedJid || [], message);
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

                case userMessage === '.git' || userMessage === '.github' || userMessage === '.sc' || userMessage === '.script' || userMessage === '.repo':
                    await githubCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.chatbot'):
                    await handleChatbotCommand(sock, chatId, message, userMessage.slice(8).trim());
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

                case userMessage.startsWith('.autostatus'):
                    await autoStatusCommand(sock, chatId, message, userMessage.split(' ').slice(1));
                    commandExecuted = true;
                    break;

                case userMessage === '.save' || userMessage.startsWith('.save '):
                    await saveCommand(sock, chatId, message, senderId);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.welcome'):
                    await welcomeCommand(sock, chatId, message, userMessage.split(' ').slice(1).join(' '));
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.metallic') || userMessage.startsWith('.ice') || userMessage.startsWith('.neon') || userMessage.startsWith('.glitch') || userMessage.startsWith('.fire') || userMessage.startsWith('.blackpink'):
                    const subType = userMessage.slice(1).split(' ')[0];
                    await textmakerCommand(sock, chatId, message, userMessage, subType);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.antidelete'):
                    await handleAntideleteCommand(sock, chatId, message, userMessage.slice(11).trim());
                    commandExecuted = true;
                    break;

                case userMessage === '.cleartmp':
                    await clearTmpCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.instagram') || userMessage.startsWith('.insta') || userMessage === '.ig':
                    await instagramCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.fb') || userMessage.startsWith('.facebook'):
                    await facebookCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.twitter') || userMessage.startsWith('.x'):
                    await twitterCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.music') || userMessage.startsWith('.spotify'):
                    await spotifyCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.play') || userMessage.startsWith('.song'):
                    await playCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.video') || userMessage.startsWith('.ytmp4'):
                    await videoCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.tiktok') || userMessage.startsWith('.tt'):
                    await tiktokCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.ai') || userMessage.startsWith('.gpt') || userMessage.startsWith('.gemini'):
                    await aiCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.translate') || userMessage.startsWith('.trt'):
                    await handleTranslateCommand(sock, chatId, message, userMessage.slice(userMessage.startsWith('.translate') ? 10 : 4));
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.areact') || userMessage.startsWith('.autoreact'):
                    await handleAreactCommand(sock, chatId, message, isOwnerOrSudoCheck);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.sudo'):
                    await sudoCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.imagine') || userMessage.startsWith('.flux'):
                    await imagineCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.autotyping'):
                    await autotypingCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.autoread'):
                    await autoreadCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.update'):
                    await updateCommand(sock, chatId, message, '');
                    commandExecuted = true;
                    break;

                case userMessage.startsWith('.sora'):
                    await soraCommand(sock, chatId, message);
                    commandExecuted = true;
                    break;

                default:
                    commandExecuted = false;
                    break;
            }
        } finally {
            if (commandName) {
                await clearReaction(sock, chatId, message);
            }
        }

        if (commandExecuted !== false) {
            await showTypingAfterCommand(sock, chatId);
        }

    } catch (error) {
        console.error('❌ Error in message handler:', error.message);
    }
}

async function handleGroupParticipantUpdate(sock, update) {
    try {
        const { id, participants, action, author } = update;
        if (!id.endsWith('@g.us')) return;

        if (action === 'promote') {
            await handlePromotionEvent(sock, id, participants, author);
        } else if (action === 'demote') {
            await handleDemotionEvent(sock, id, participants, author);
        } else if (action === 'add') {
            await handleJoinEvent(sock, id, participants);
        } else if (action === 'remove') {
            await handleLeaveEvent(sock, id, participants);
        }
    } catch (error) {
        console.error('Error in handleGroupParticipantUpdate:', error);
    }
}

module.exports = {
    handleMessages,
    handleGroupParticipantUpdate,
    printConnectionSuccessBanner,
    handleStatus: async (sock, status) => {
        await handleStatusUpdate(sock, status);
        try {
            const msg = status.messages?.[0];
            if (msg?.message && msg.key?.remoteJid === 'status@broadcast') {
                rememberStatus(msg);
            }
        } catch (e) {}
    }
};
