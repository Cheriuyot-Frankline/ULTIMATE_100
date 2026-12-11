/**
 * - ULTIMATE_100 - WhatsApp Bot
 * - Facebook Video Downloader
 */

const axios = require('axios');
const settings = require('../settings');
const APIs = require('../lib/api');

const processedMessages = new Set();

const FB_PATTERNS = [
  /https?:\/\/(?:www\.|m\.)?facebook\.com\//i,
  /https?:\/\/(?:www\.|m\.)?fb\.com\//i,
  /https?:\/\/fb\.watch\//i,
];

// Helper to format text inside your signature ULTIMATE_100 box format
function formatCardMessage(titleLines) {
    const content = titleLines.map(line => `┃ ${line}`).join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

function extractUrl(text) {
  const match = String(text || '').match(/https?:\/\/[^\s]+/i);
  return match ? match[0] : '';
}

async function hanggtsFacebookDownload(url) {
  const { data } = await axios.get('https://api.hanggts.xyz/download/facebook', {
    params: { url },
    timeout: 30000,
    headers: { Accept: '*/*', 'User-Agent': APIs?.UA || 'ULTIMATE_100/1.0' },
    validateStatus: (s) => s >= 200 && s < 500,
  });

  let download =
    data?.result?.media?.video_hd ||
    data?.result?.media?.video_sd ||
    data?.result?.url ||
    data?.result?.download ||
    data?.result?.video ||
    data?.data?.url ||
    data?.data?.download ||
    data?.url ||
    data?.download ||
    null;

  if (typeof data?.result === 'string' && data.result.startsWith('http')) download = data.result;
  if (!download || !/^https?:\/\//i.test(download)) throw new Error('Hanggts returned no video');

  return {
    title: data?.result?.info?.title || data?.result?.title || data?.title || 'Facebook Video',
    download,
  };
}

async function resolveFacebook(url) {
  try {
    if (typeof APIs?.knightFacebookDownload === 'function') {
      return await APIs.knightFacebookDownload(url);
    }
  } catch (err) {
    console.log('[facebook] Knight failed:', err?.message || err);
  }
  return hanggtsFacebookDownload(url);
}

async function sendVideo(sock, chatId, message, videoUrl, title) {
  const caption = title 
    ? formatCardMessage([
        '┃ 🎬 *Facebook Video Downloaded*',
        `┃ 📌 *Title:* ${title}`
      ])
    : formatCardMessage([
        '┃ 🎬 *Facebook Video Downloaded*'
      ]);

  try {
    await sock.sendMessage(
      chatId,
      { video: { url: videoUrl }, mimetype: 'video/mp4', caption },
      { quoted: message }
    );
  } catch {
    const { data } = await axios.get(videoUrl, {
      responseType: 'arraybuffer',
      timeout: 120000,
      maxContentLength: 100 * 1024 * 1024,
      headers: {
        'User-Agent': APIs?.UA || 'ULTIMATE_100/1.0',
        Accept: 'video/mp4,video/*,*/*',
        Referer: 'https://www.facebook.com/',
      },
    });
    await sock.sendMessage(
      chatId,
      { video: Buffer.from(data), mimetype: 'video/mp4', caption },
      { quoted: message }
    );
  }
}

async function facebookCommand(sock, chatId, message) {
  try {
    if (processedMessages.has(message.key.id)) return;
    processedMessages.add(message.key.id);
    setTimeout(() => processedMessages.delete(message.key.id), 5 * 60 * 1000);

    const text =
      message.message?.conversation || message.message?.extendedTextMessage?.text || '';
    const url = extractUrl(text);

    if (!url) {
      const errCard = formatCardMessage([
        '┃ ❌ *Facebook Link Missing!*',
        '┃',
        '┃ 📌 *Usage:*',
        '┃  • `.fb [facebook-url]`',
        '┃  • `.facebook [url]`'
      ]);
      return sock.sendMessage(chatId, { text: errCard }, { quoted: message });
    }

    if (!FB_PATTERNS.some((p) => p.test(url))) {
      const invalidCard = formatCardMessage([
        '┃ ❌ *Invalid Link*',
        '┃ ⚠️ *That is not a valid Facebook link.*'
      ]);
      return sock.sendMessage(chatId, { text: invalidCard }, { quoted: message });
    }

    await sock.sendMessage(chatId, { react: { text: '🔄', key: message.key } });

    const dl = await resolveFacebook(url);
    if (!dl?.download || !/^https?:\/\//i.test(dl.download)) {
      throw new Error('Invalid download response');
    }

    await sendVideo(sock, chatId, message, dl.download, dl.title);
  } catch (err) {
    console.error('[facebook]', err?.message || err);
    const failCard = formatCardMessage([
      '┃ ❌ *Download Failed*',
      '┃ ⚠️ *Failed to download Facebook video. Try another link.*'
    ]);
    await sock.sendMessage(chatId, { text: failCard }, { quoted: message });
  }
}

module.exports = facebookCommand;