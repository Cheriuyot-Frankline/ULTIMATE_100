
const axios = require('axios');
const APIs = require('../lib/api');
const { clearReaction } = require('../lib/reaction');
const settings = require('../settings');

// ==========================================
// AI SESSION MANAGEMENT
// ==========================================

const activeAiSessions = new Map();
const chatHistories = new Map();

const SESSION_DURATION = 30 * 1000;
const MAX_HISTORY_MESSAGES = 10;

const GROQ_API_KEY = settings.groqApiKey || '';

function cleanupExpiredSessions(now = Date.now()) {
    for (const [chatId, lastTime] of activeAiSessions.entries()) {
        if (now - lastTime >= SESSION_DURATION) {
            activeAiSessions.delete(chatId);
            chatHistories.delete(chatId);
        }
    }
}

function hasActiveAiSession(chatId) {
    cleanupExpiredSessions();
    const lastTime = activeAiSessions.get(chatId) || 0;
    return Date.now() - lastTime < SESSION_DURATION;
}

// ==========================================
// MESSAGE HELPERS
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
    const content = unwrapMessageContent(message);

    return (
        content.conversation ||
        content.extendedTextMessage?.text ||
        content.imageMessage?.caption ||
        content.videoMessage?.caption ||
        content.documentMessage?.caption ||
        ''
    );
}

function extractAnswer(result) {
    if (result === null || result === undefined) return '';

    if (typeof result === 'string') return result.trim();

    if (typeof result === 'number') return String(result);

    if (typeof result === 'object') {
        const possibleAnswers = [
            result.answer,
            result.response,
            result.text,
            result.message?.content,
            result.data?.answer,
            result.data?.response,
            result.data?.text,
            result.result
        ];

        for (const answer of possibleAnswers) {
            if (typeof answer === 'string' && answer.trim()) {
                return answer.trim();
            }
        }
    }

    return '';
}

async function safelyClearReaction(sock, chatId, message) {
    try {
        await Promise.resolve(clearReaction(sock, chatId, message));
    } catch (error) {
        console.log('[ai] Could not clear reaction:', error.message);
    }
}

// ==========================================
// UI CARD FORMATTER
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

// ==========================================
// GROQ API
// ==========================================

async function askGroq(query, history) {
    if (!GROQ_API_KEY) {
        throw new Error('GROQ_API_KEY is not configured.');
    }

    const systemPrompt = {
        role: 'system',
        content:
            `You are ULTIMATE 100 AI, a friendly WhatsApp-integrated assistant created by Frank.\n` +
            `- Communicate naturally and conversationally.\n` +
            `- Keep answers clear and reasonably concise for WhatsApp.\n` +
            `- Use formatting where it improves readability.\n` +
            `- Your creator is Frank.\n` +
            `- Do not claim to have performed actions you cannot perform.`
    };

    const messages = [
        systemPrompt,
        ...history,
        { role: 'user', content: query }
    ];

    const response = await axios.post(
        'https://api.groq.com/openai/v1/chat/completions',
        {
        model: 'openai/gpt-oss-120b',

          messages,
            temperature: 0.8
        },
        {
            headers: {
                Authorization: `Bearer ${GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            timeout: 20000
        }
    );

    const answer = extractAnswer(
        response.data?.choices?.[0]?.message?.content ||
        response.data?.answer
    );

    if (!answer) {
        throw new Error('Groq returned an empty response.');
    }

    return answer;
}

// ==========================================
// FALLBACK APIS
// ==========================================

async function askFallbackApis(query) {
    const fallbackSteps = [
        ['ULTIMATE chat', APIs.knightChatAI],
        ['ULTIMATE GPT', APIs.knightGptAI],
        ['Fallback chat', APIs.fallbackChatAI]
    ];

    for (const [name, apiFunction] of fallbackSteps) {
        if (typeof apiFunction !== 'function') {
            console.warn(`[ai] ${name} is unavailable.`);
            continue;
        }

        try {
            const result = await apiFunction(query);
            const answer = extractAnswer(result);

            if (answer) {
                console.log(`[ai] Successful response via ${name}`);
                return answer;
            }
        } catch (error) {
            console.warn(
                `[ai] ${name} failed:`,
                error?.response?.data || error.message
            );
        }
    }

    return '';
}

// ==========================================
// MAIN AI COMMAND
// ==========================================

async function aiCommand(sock, chatId, message, normalizedText = '') {
    let reactionStarted = false;

    try {
        if (!sock || !chatId || !message) return;

        const now = Date.now();
        cleanupExpiredSessions(now);

        const text = String(
            normalizedText || extractMessageText(message.message)
        ).trim();

        if (!text) return;

        const commandMatch = text.match(/^\.([a-z]+)(?:\s|$)/i);

        const isDirectCommand =
            commandMatch &&
            ['ai', 'gpt', 'gemini'].includes(commandMatch[1].toLowerCase());

        const lastActiveTime = activeAiSessions.get(chatId) || 0;
        const isInSession =
            lastActiveTime > 0 &&
            now - lastActiveTime < SESSION_DURATION;

        // Ignore unrelated messages outside an active AI session.
        if (!isDirectCommand) {
            if (!isInSession || text.startsWith('.')) return;
        }

        const query = isDirectCommand
            ? text.replace(/^\.([a-z]+)\s*/i, '').trim()
            : text;

        // Show usage when the user enters .ai without a question.
        if (!query) {
            const usage = formatCardMessage(
                'ULTIMATE 100 AI Assistant',
                `📌 *Usage:* .ai <question>\n` +
                `💡 *Aliases:* .gpt and .gemini\n` +
                `💬 *Follow-up:* Continue chatting for 30 seconds without using .ai again.`
            );

            await sock.sendMessage(
                chatId,
                { text: usage },
                { quoted: message }
            );

            return;
        }

        if (!chatHistories.has(chatId)) {
            chatHistories.set(chatId, []);
        }

        const history = chatHistories.get(chatId);

        // Refresh session when a new question arrives.
        activeAiSessions.set(chatId, Date.now());

        // Show processing reaction.
        try {
            await sock.sendMessage(chatId, {
                react: {
                    text: '🤖',
                    key: message.key
                }
            });

            reactionStarted = true;
        } catch (error) {
            console.log('[ai] Reaction failed:', error.message);
        }

        let answer = '';

        // ==========================================
        // 1. TRY GROQ FIRST
        // ==========================================

        if (GROQ_API_KEY) {
            try {
                answer = await askGroq(query, history);
                console.log('[ai] Successful response via Groq.');
            } catch (error) {
                console.warn(
                    '[ai] Groq failed:',
                    error?.response?.data || error.message
                );
            }
        }

        // ==========================================
        // 2. TRY FALLBACK APIS
        // ==========================================

        if (!answer) {
            answer = await askFallbackApis(query);
        }

        // ==========================================
        // 3. HANDLE API FAILURE
        // ==========================================

        if (!answer) {
            const errorCard = formatCardMessage(
                'AI Error',
                '⚠️ I could not get a response right now.\nPlease try again later.'
            );

            await sock.sendMessage(
                chatId,
                { text: errorCard },
                { quoted: message }
            );

            // Keep the conversation available for another attempt.
            activeAiSessions.set(chatId, Date.now());

            return;
        }

        // ==========================================
        // 4. SAVE CONVERSATION HISTORY
        // ==========================================

        history.push(
            { role: 'user', content: query },
            { role: 'assistant', content: answer }
        );

        while (history.length > MAX_HISTORY_MESSAGES) {
            history.shift();
        }

        // ==========================================
        // 5. SEND RESPONSE
        // ==========================================

        const finalCard = formatCardMessage(
            'ULTIMATE 100 AI',
            answer
        );

        await sock.sendMessage(
            chatId,
            { text: finalCard },
            { quoted: message }
        );

        // Refresh the 30-second follow-up window after replying.
        activeAiSessions.set(chatId, Date.now());

    } catch (error) {
        console.error('[ai] Command error:', error?.response?.data || error.message);

        const errorCard = formatCardMessage(
            'System Error',
            '⚠️ An error occurred while processing your request. Please try again.'
        );

        await sock.sendMessage(
            chatId,
            { text: errorCard },
            { quoted: message }
        ).catch(() => {});

    } finally {
        if (reactionStarted) {
            await safelyClearReaction(sock, chatId, message);
        }
    }
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = aiCommand;
module.exports.hasActiveAiSession = hasActiveAiSession;
