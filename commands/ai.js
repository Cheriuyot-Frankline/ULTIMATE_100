const axios = require('axios');
const APIs = require('../lib/api');
const { clearReaction } = require('../lib/reaction');

// Global maps for session tracking and conversation memory
const activeAiSessions = new Map(); // chatId -> timestamp
const chatHistories = new Map();   // chatId -> array of messages
const SESSION_DURATION = 30 * 1000; // 30 seconds active chat window

const GROQ_API_KEY = process.env.GROQ_API_KEY || 'gsk_your_groq_api_key_here';

// ==========================================
// UI CARD FORMATTER (Clean Header & Footer)
// ==========================================
function formatCardMessage(headerTitle, bodyText) {
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `┃ 🤖 *${headerTitle}*\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `${bodyText}\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀ᴛᴇ_𝟏𝟎𝟎_`
    );
}

async function aiCommand(sock, chatId, message) {
  try {
    const text = message.message?.conversation || message.message?.extendedTextMessage?.text || '';
    const isDirectCommand = text.startsWith('.ai') || text.startsWith('.gpt') || text.startsWith('.gemini');
    
    let query = '';
    if (isDirectCommand) {
      query = text.replace(/^\.(?:ai|gpt|gemini)\s*/i, '').trim();
    } else {
      query = text.trim();
    }

    const lastActiveTime = activeAiSessions.get(chatId) || 0;
    const now = Date.now();
    const isInSession = (now - lastActiveTime) < SESSION_DURATION;

    // Terminate session if message starts with another bot command prefix (e.g. '.')
    if (!isDirectCommand) {
      if (!isInSession || text.startsWith('.')) {
        return; 
      }
    }

    if (!query) {
      const usageText = 
        `📌 *Usage:* .ai <question>\n` +
        `💡 *Note:* Created by Frank. Chat continuously for 30s without `.ai`!`;
      
      const usageCard = formatCardMessage('ULTIMATE 100 AI Assistant', usageText);
      return await sock.sendMessage(chatId, { text: usageCard }, { quoted: message });
    }

    // Refresh active session timestamp
    activeAiSessions.set(chatId, now);

    // Initialize or manage conversation history per chat for human-like memory
    if (!chatHistories.has(chatId)) {
      chatHistories.set(chatId, []);
    }
    const history = chatHistories.get(chatId);

    // Clear history if session expired (> 30s gap) to keep conversation fresh
    if ((now - lastActiveTime) > SESSION_DURATION) {
      history.length = 0;
    }

    // React with robot emoji while processing
    await sock.sendMessage(chatId, { react: { text: '🤖', key: message.key } });

    let rawAnswer = null;

    // ==========================================
    // 1. TRY GROQ API FIRST
    // ==========================================
    try {
      const systemPrompt = {
        role: 'system',
        content: `You are ULTIMATE 100 AI, an advanced, friendly, and natural human-like WhatsApp-integrated AI assistant created by Frank. 
- Speak like a real human texting on WhatsApp: keep it conversational, engaging, concise, and natural. 
- Acknowledge that you live directly inside WhatsApp chats to help users instantly.
- Never sound like a stiff robot or mention that you are a language model unless asked. 
- Always remember your creator is Frank.`
      };

      history.push({ role: 'user', content: query });
      if (history.length > 10) history.shift();

      const groqResponse = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
        model: 'openai/gpt-oss-120b',
        messages: [systemPrompt, ...history],
        temperature: 0.8
      }, {
        headers: {
          'Authorization': `Bearer ${GROQ_API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 15000
      });

      const choice = groqResponse.data?.choices?.[0];
      rawAnswer = choice?.message?.content || choice?.message?.text || choice?.text || groqResponse.data?.answer;

      if (rawAnswer) {
        history.push({ role: 'assistant', content: rawAnswer });
        console.log('[ai] OK via Groq API (GPT-OSS-120B)');
      }
    } catch (err) {
      console.warn('[ai] Groq API failed, falling back to backup APIs...', err?.response?.data || err.message);
    }

    // ==========================================
    // 2. FALLBACK TO EXISTING APIs IF GROQ FAILS
    // ==========================================
    if (!rawAnswer) {
      const steps = [
        ['ULTIMATE chat', () => APIs.knightChatAI(query)],
        ['ULTIMATE gpt', () => APIs.knightGptAI(query)],
        ['fallback', () => APIs.fallbackChatAI(query)],
      ];

      for (const [name, run] of steps) {
        try {
          rawAnswer = await run();
          if (rawAnswer) {
            history.push({ role: 'assistant', content: rawAnswer });
            console.log(`[ai] OK via fallback ${name}`);
            break;
          }
        } catch (err) {
          console.log(`[ai] ${name} failed:`, err?.message || err);
        }
      }
    }

    if (!rawAnswer) {
      const errCard = formatCardMessage('AI Error', '⚠️ Failed to get AI response. Try again later.');
      await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
      await clearReaction(sock, chatId, message);
      return;
    }

    // ==========================================
    // 3. SEND FORMATTED CARD WITH CLEAN BODY
    // ==========================================
    const finalCard = formatCardMessage('ULTIMATE 100 AI', String(rawAnswer).trim());
    await sock.sendMessage(chatId, { text: finalCard }, { quoted: message });

    // ==========================================
    // 4. CLEAR REACTION AFTER REPLY
    // ==========================================
    await clearReaction(sock, chatId, message);

  } catch (err) {
    console.error('[ai]', err?.message || err);
    const sysErrCard = formatCardMessage('System Error', '⚠️ An error occurred. Please try again later.');
    await sock.sendMessage(chatId, { text: sysErrCard }, { quoted: message });
    await clearReaction(sock, chatId, message);
  }
}

// Export command function and session validator
module.exports = aiCommand;
module.exports.hasActiveAiSession = (chatId) => {
    const lastActiveTime = activeAiSessions.get(chatId) || 0;
    return (Date.now() - lastActiveTime) < SESSION_DURATION;
};