const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

// ==========================================
// SESSION ID (Set via ENV or paste here)
// ==========================================
const SESSION_ID = process.env.SESSION_ID || '';

// ==========================================
// FREE API KEYS (Edit or swap freely)
// ==========================================
const FREE_API_KEYS = {
  giphyApiKey: process.env.GIPHY_API_KEY || 'qnl7ssQChTdPjsKta2Ax2LMaGXz303tq',
  groqApiKey: process.env.GROQ_API_KEY || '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',
  nvidiaApiKey: process.env.NVIDIA_API_KEY || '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',
  pixabayApiKey: process.env.PIXABAY_API_KEY || '59003036-1b874bc14568696fe30ab0ff5',
  knightApiKey: process.env.KNIGHT_API_KEY || 'knight',
  mediaApiKey: process.env.MEDIA_API_KEY || 'knight',
  princeApiKey: process.env.PRINCE_API_KEY || 'prince'
};

const settings = {
  packname: 'ULTIMATE_100',
  author: 'Eng. Frank',
  botName: 'ULTIMATE_100',
  botOwner: 'Eng. Frank',
  ownerNumber: '254787955286',
  commandMode: 'public',
  maxStoreMessages: 20,
  storeWriteInterval: 10000,
  description: 'ULTIMATE_100 WhatsApp Bot for group management and automation.',
  version: '1.0.0',
  updateZipUrl: '',

  // Session & pairing
  sessionId: SESSION_ID,
  pairNumber: process.env.PAIR_NUMBER || '',

  // API endpoints & keys
  knightApiUrl: process.env.KNIGHT_API_URL || 'https://knightbotapi.stream',
  mediaApiUrl: process.env.MEDIA_API_URL || 'https://knightbotapi.stream',
  princeApiUrl: process.env.PRINCE_API_URL || 'https://api.princetechn.com',
  giphyApiKey: FREE_API_KEYS.giphyApiKey,
  groqApiKey: FREE_API_KEYS.groqApiKey,
  nvidiaApiKey: FREE_API_KEYS.nvidiaApiKey,
  pixabayApiKey: FREE_API_KEYS.pixabayApiKey,
  knightApiKey: FREE_API_KEYS.knightApiKey,
  mediaApiKey: FREE_API_KEYS.mediaApiKey,
  princeApiKey: FREE_API_KEYS.princeApiKey,
  apiKeys: FREE_API_KEYS
};

module.exports = settings;