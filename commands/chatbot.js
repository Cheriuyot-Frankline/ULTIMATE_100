const fs = require('fs');
const path = require('path');
const axios = require('axios');
const isOwnerOrSudo = require('../lib/isOwner');
const APIs = require('../lib/api');

const USER_GROUP_DATA = path.join(__dirname, '../data/userGroupData.json');

// Conversation memory kept in RAM while the bot is running (last 5 messages)
const chatMemory = new Map();

// ==========================================
// UI CARD FORMATTER (For Settings/Commands Only)
// ==========================================
function formatCardMessage(headerTitle, bodyText) {
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `┃ 🤖 *${headerTitle}*\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `${bodyText}\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

function loadUserGroupData() {
    try {
        if (!fs.existsSync(USER_GROUP_DATA)) {
            return { groups: [], chatbot: { global_dm: true } };
        }

        const data = JSON.parse(fs.readFileSync(USER_GROUP_DATA, 'utf8'));
        if (!data.chatbot) data.chatbot = {};

        if (data.chatbot.global_dm === undefined) {
            data.chatbot.global_dm = true;
        }

        return data;
    } catch (error) {
        console.error('[chatbot] Error loading settings:', error.message);
        return { groups: [], chatbot: { global_dm: true } };
    }
}

function saveUserGroupData(data) {
    try {
        const dir = path.dirname(USER_GROUP_DATA);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        fs.writeFileSync(USER_GROUP_DATA, JSON.stringify(data, null, 2));
    } catch (error) {
        console.error('[chatbot] Error saving settings:', error.message);
    }
}

function getMemoryKey(chatId, senderId) {
    return chatId.endsWith('@g.us') ? `${chatId}:${senderId}` : senderId;
}

function getMessageText(message) {
    const msg = message.message || {};

    return (
        msg.conversation ||
        msg.extendedTextMessage?.text ||
        msg.imageMessage?.caption ||
        msg.videoMessage?.caption ||
        msg.documentMessage?.caption ||
        msg.buttonsResponseMessage?.selectedDisplayText ||
        msg.listResponseMessage?.title ||
        ''
    ).trim();
}

function getRandomDelay() {
    return Math.floor(Math.random() * 1000) + 400; // Snappy 0.4s - 1.4s natural typing delay
}

async function showTyping(sock, chatId) {
    try {
        await sock.presenceSubscribe(chatId);
        await sock.sendPresenceUpdate('composing', chatId);
        await new Promise(resolve => setTimeout(resolve, getRandomDelay()));
    } catch (error) {
        // Typing indicators are optional; never block the reply
    }
}

async function handleChatbotCommand(sock, chatId, message, match = '') {
    try {
        const data = loadUserGroupData();
        const isGroup = chatId.endsWith('@g.us');
        const senderId =
            message.key.participant ||
            message.participant ||
            message.key.remoteJid;

        const isOwner =
            message.key.fromMe ||
            await isOwnerOrSudo(senderId, sock, chatId);

        let isAdmin = false;

        if (isGroup && !isOwner) {
            try {
                const metadata = await sock.groupMetadata(chatId);
                isAdmin = metadata.participants.some(participant =>
                    participant.id === senderId &&
                    (participant.admin === 'admin' || participant.admin === 'superadmin')
                );
            } catch (error) {
                console.error('[chatbot] Could not check group admin:', error.message);
            }
        }

        if (!isOwner && (!isGroup || !isAdmin)) {
            const deniedCard = formatCardMessage(
                'Access Denied',
                isGroup
                    ? '⚠️ Only group admins or Eng. Frank can change chatbot settings.'
                    : '⚠️ Only Eng. Frank can change global DM chatbot settings.'
            );
            return sock.sendMessage(chatId, { text: deniedCard }, { quoted: message });
        }

        const targetKey = isGroup ? chatId : 'global_dm';
        const command = String(match || '').trim().toLowerCase();

        if (command === 'on') {
            data.chatbot[targetKey] = true;
            saveUserGroupData(data);

            const onCard = formatCardMessage(
                'Chatbot Enabled',
                `✅ Auto-reply chatbot is now *ACTIVE* ${isGroup ? 'for this group' : 'for all DMs'}.`
            );
            return sock.sendMessage(chatId, { text: onCard }, { quoted: message });
        }

        if (command === 'off') {
            data.chatbot[targetKey] = false;
            saveUserGroupData(data);

            const offCard = formatCardMessage(
                'Chatbot Disabled',
                `🛑 Auto-reply chatbot is now *OFF* ${isGroup ? 'for this group' : 'for all DMs'}.`
            );
            return sock.sendMessage(chatId, { text: offCard }, { quoted: message });
        }

        const enabled = Boolean(data.chatbot[targetKey]);
        const statusCard = formatCardMessage(
            'Chatbot Settings',
            `📌 *Status:* ${enabled ? '🟢 Enabled' : '🔴 Disabled'} (${isGroup ? 'This Group' : 'All DMs'})\n` +
            `💡 *Usage:* \`.chatbot on\` or \`.chatbot off\``
        );

        return sock.sendMessage(chatId, { text: statusCard }, { quoted: message });

    } catch (error) {
        console.error('[chatbot] Command error:', error.message);
        const errCard = formatCardMessage('System Error', '❌ Could not update chatbot settings.');
        return sock.sendMessage(chatId, { text: errCard }, { quoted: message });
    }
}

async function handleChatbotResponse(sock, chatId, message, userMessage, senderId) {
    const isGroup = chatId.endsWith('@g.us');
    const data = loadUserGroupData();

    // Group chats have their own toggle; DMs share the global DM toggle (defaulting to true)
    const enabled = isGroup
        ? Boolean(data.chatbot[chatId])
        : (data.chatbot.global_dm !== false);

    if (!enabled) return;

    // Do not reply to the bot's own messages
    if (message.key.fromMe) return;

    const text = String(userMessage || getMessageText(message) || '').trim();
    if (!text) return;

    const memoryKey = getMemoryKey(chatId, senderId);

    if (!chatMemory.has(memoryKey)) {
        chatMemory.set(memoryKey, []);
    }

    const history = chatMemory.get(memoryKey);
    history.push({ role: 'user', content: text });

    // Keep only the previous 5 messages for context
    if (history.length > 5) {
        history.splice(0, history.length - 5);
    }

    try {
        await showTyping(sock, chatId);

        const reply = await getAIResponse(history, text);

        if (!reply) return;

        history.push({ role: 'assistant', content: reply });

        // Maintain strict 5-message limit after adding assistant reply
        if (history.length > 5) {
            history.splice(0, history.length - 5);
        }

        chatMemory.set(memoryKey, history);

        // Reply normally like a standard WhatsApp message (no card wrapper)
        await sock.sendMessage(chatId, { text: reply }, { quoted: message });

    } catch (error) {
        console.error('[chatbot] Response error:', error.message);
    }
}

async function getAIResponse(chatHistory, latestQuery) {
    const apiKey = process.env.GROQ_API_KEY;

    const systemPrompt = `
You are ULTIMATE 100 AI, a natural, chill, human-like WhatsApp assistant created by Frank.
- Reply normally like a real person texting on WhatsApp: keep messages short, casual, and conversational (1 to 2 sentences max).
- ALWAYS match the language of the user's message, but strongly prioritize authentic Kenyan Sheng (e.g., "Sasa", "Mambo vipi", "Rada", "Poa sana", "Cheki", "Sawa mkuu") whenever the chat is casual, Swahili, or mixed. If the user writes strictly in pure English, reply naturally in English with a relaxed Kenyan touch.
- Use the previous 5 messages in history to stay on topic.
- Never use card headers/footers, bullet points, or robotic AI disclaimers.
- Remember your creator is Frank.
`.trim();

    // ==========================================
    // 1. PRIMARY: GROQ API (GPT-OSS-120B)
    // ==========================================
    if (apiKey) {
        try {
            const response = await axios.post(
                'https://api.groq.com/openai/v1/chat/completions',
                {
                    model: 'openai/gpt-oss-120b',
                    messages: [
                        { role: 'system', content: systemPrompt },
                        ...chatHistory
                    ],
                    temperature: 0.85,
                    max_tokens: 180
                },
                {
                    headers: {
                        'Authorization': `Bearer ${apiKey}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: 12000
                }
            );

            const choice = response.data?.choices?.[0];
            const rawAnswer =
                choice?.message?.content ||
                choice?.message?.text ||
                choice?.text ||
                response.data?.answer;

            if (rawAnswer) {
                return String(rawAnswer).trim();
            }
        } catch (error) {
            console.warn('[chatbot] Groq API failed, switching to fallback APIs...', error?.response?.data || error.message);
        }
    }

    // ==========================================
    // 2. FALLBACK TIERS IF GROQ FAILS
    // ==========================================
    const fallbackSteps = [
        ['ULTIMATE chat', () => APIs.knightChatAI(latestQuery)],
        ['ULTIMATE gpt', () => APIs.knightGptAI(latestQuery)],
        ['fallback', () => APIs.fallbackChatAI(latestQuery)]
    ];

    for (const [name, run] of fallbackSteps) {
        try {
            const fallbackReply = await run();
            if (fallbackReply) {
                console.log(`[chatbot] OK via ${name}`);
                return String(fallbackReply).trim();
            }
        } catch (err) {
            console.log(`[chatbot] ${name} failed:`, err?.message || err);
        }
    }

    return null;
}

module.exports = {
    handleChatbotCommand,
    handleChatbotResponse
};