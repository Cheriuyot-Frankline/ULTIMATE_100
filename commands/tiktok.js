const { ttdl } = require('ruhend-scraper');
const settings = require('../settings');
const APIs = require('../lib/api');
const { fetchWhatsAppVideo, slideshowToWhatsAppVideo } = require('../lib/waVideo');

const processedMessages = new Set();

const TT_PATTERNS = [
  /https?:\/\/(?:www\.)?tiktok\.com\//i,
  /https?:\/\/(?:vm\.)?tiktok\.com\//i,
  /https?:\/\/(?:vt\.)?tiktok\.com\//i,
];

// ==========================================
// UI CARD FORMATTER
// ==========================================
function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

function extractUrl(text) {
  const match = String(text || '').match(/https?:\/\/[^\s]+/i);
  return match ? match[0].replace(/[)\]>.,]+$/g, '') : '';
}

function tikTokUrlVariants(url) {
  const variants = [url];
  const m = String(url).match(/^(https?:\/\/(?:vt|vm)\.tiktok\.com\/)([A-Za-z0-9]+)(\/?.*)?$/i);
  if (!m) return variants;
  const upper = `${m[1]}${m[2].toUpperCase()}${m[3] || '/'}`;
  const lower = `${m[1]}${m[2].toLowerCase()}${m[3] || '/'}`;
  for (const v of [upper, lower]) {
    if (!variants.includes(v)) variants.push(v);
  }
  return variants;
}

const TT_HEADERS = {
  Referer: 'https://www.tiktok.com/',
  Origin: 'https://www.tiktok.com',
  'Accept-Encoding': 'identity',
};

async function scraperTikTokDownload(url) {
  const data = await ttdl(url);
  const direct =
    data?.video_hd || data?.video || data?.video_wm || data?.hdplay || data?.play || null;
  if (direct && /^https?:\/\//i.test(direct)) {
    return {
      title: data.title || 'TikTok Video',
      thumbnail: data.cover || null,
      download: direct,
    };
  }
  if (data?.data?.length) {
    const video =
      data.data.find((m) => m.type === 'video' || /\.(mp4|mov|webm)$/i.test(m.url || '')) ||
      data.data[0];
    if (video?.url) {
      return { title: data.title || 'TikTok Video', download: video.url };
    }
  }
  throw new Error('No video URL found');
}

async function resolveTikTok(url) {
  const errors = [];

  for (const candidate of tikTokUrlVariants(url)) {
    try {
      const dl = await APIs.knightTikTokDownload(candidate);
      if (dl?.download && /^https?:\/\//i.test(dl.download)) {
        return dl;
      }
      if (dl?.images?.length) {
        return dl;
      }
    } catch (err) {
      errors.push(`Knight: ${err?.message || err}`);
    }
  }

  for (const candidate of tikTokUrlVariants(url)) {
    try {
      const dl = await scraperTikTokDownload(candidate);
      if (dl?.download) {
        return dl;
      }
    } catch (err) {
      errors.push(`ttdl: ${err?.message || err}`);
    }
  }

  throw new Error(errors[0] || 'All TikTok sources failed');
}

async function tiktokCommand(sock, chatId, message) {
  // Stealth feature: Instantly delete your .tiktok command trigger message
  try {
    await sock.sendMessage(chatId, { delete: message.key });
  } catch {}

  const reply = (cardLines) => {
    const cardText = formatCardMessage(cardLines);
    return sock.sendMessage(chatId, { text: cardText }, { quoted: message });
  };

  try {
    if (processedMessages.has(message.key.id)) return;
    processedMessages.add(message.key.id);
    setTimeout(() => processedMessages.delete(message.key.id), 5 * 60 * 1000);

    const text =
      message.message?.conversation || message.message?.extendedTextMessage?.text || '';
    const url = extractUrl(text);

    if (!url) {
      await reply([
        '┃ ⚠️ *Invalid Usage*',
        '┃ *Please provide a TikTok link.*',
        '┃ *Example:* `.tiktok https://vm.tiktok.com/...`'
      ]);
      return;
    }

    if (!TT_PATTERNS.some((p) => p.test(url))) {
      await reply([
        '┃ ❌ *Invalid Link*',
        '┃ ⚠️ *That is not a valid TikTok link.*'
      ]);
      return;
    }

    await sock.sendMessage(chatId, { react: { text: '⏳', key: message.key } });

    const dl = await resolveTikTok(url);
    let video;

    if (dl.images?.length && !dl.download) {
      video = await slideshowToWhatsAppVideo(dl.images, dl.audio || null, TT_HEADERS);
    } else if (dl.download) {
      video = await fetchWhatsAppVideo(dl.download, TT_HEADERS);
    } else {
      throw new Error('Invalid download response');
    }

    const captionCard = formatCardMessage([
      '┃ 📥 *TIKTOK DOWNLOADED*',
      '┃',
      `┃  • Title: *${dl.title || 'TikTok Video'}*`
    ]);

    await sock.sendMessage(
      chatId,
      { video, mimetype: 'video/mp4', caption: captionCard },
      { quoted: message }
    );
  } catch (err) {
    console.error('[tiktok]', err?.message || err);
    await reply([
      '┃ ❌ *Download Failed*',
      '┃ ⚠️ *Failed to download TikTok video. Try another link.*'
    ]);
  }
}

module.exports = tiktokCommand;