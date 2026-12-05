const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const settings = {
  packname: 'ULTIMATE_100',
  author: 'Eng. Frank',
  botName: "ULTIMATE_100",
  botOwner: 'Eng. Frank', // Your name
  ownerNumber: '254787955286', // Replace with your WhatsApp number (without + or spaces)
  giphyApiKey: 'qnl7ssQChTdPjsKta2Ax2LMaGXz303tq',
  commandMode: "public",
  maxStoreMessages: 20, 
  storeWriteInterval: 10000,
  description: "ULTIMATE_100 WhatsApp Bot for group management and automation.",
  version: "1.0.0",
  updateZipUrl: "",
  nvidiaApiKey: process.env.NVIDIA_API_KEY || '',
  groqApiKey: process.env.GROQ_API_KEY || '',
  knightApiUrl: process.env.KNIGHT_API_URL || 'https://knightbotapi.stream',
  knightApiKey: process.env.KNIGHT_API_KEY || 'knight',
  mediaApiUrl: process.env.MEDIA_API_URL || 'https://knightbotapi.stream',
  mediaApiKey: process.env.MEDIA_API_KEY || 'knight',
  princeApiUrl: process.env.PRINCE_API_URL || 'https://api.princetechn.com',
  princeApiKey: process.env.PRINCE_API_KEY || 'prince',
};

module.exports = settings;