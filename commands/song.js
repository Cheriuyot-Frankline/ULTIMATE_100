const axios = require('axios');
const yts = require('yt-search');
const fs = require('fs');
const path = require('path');
const { toAudio } = require('../lib/converter');
const APIs = require('../lib/api');

const {
  UA,
  isIpLockedCdn,
  knightSongDownload,
  hectorSongDownload,
  princeSongDownload,
  prexzySongDownload,
} = APIs;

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

function extractYouTubeId(input) {
  const text = String(input || '').trim();
  const m =
    text.match(/(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i) ||
    text.match(/^([a-zA-Z0-9_-]{11})$/);
  return m?.[1] || null;
}

async function resolveVideoInfo(text) {
  if (/youtube\.com|youtu\.be/i.test(text)) {
    const videoId = extractYouTubeId(text);
    if (videoId) {
      try {
        const info = await yts({ videoId });
        if (info?.videoId || info?.url) {
          return {
            url: info.url || `https://www.youtube.com/watch?v=${videoId}`,
            title: info.title || 'YouTube Audio',
            thumbnail: info.thumbnail || info.image || null,
            timestamp: info.timestamp || info.duration?.timestamp || '—',
          };
        }
      } catch (err) {
        console.log('[song] yts videoId lookup failed:', err?.message || err);
      }
    }
    return { url: text.trim(), title: 'YouTube Audio', thumbnail: null, timestamp: '—' };
  }

  const search = await yts(text);
  if (!search?.videos?.length) return null;
  return search.videos[0];
}

async function fetchAudioBuffer(audioUrl, headers, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await axios.get(audioUrl, {
        responseType: 'arraybuffer',
        timeout: 120000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        decompress: true,
        validateStatus: (s) => s >= 200 && s < 400,
        headers,
      });
      const buf = Buffer.from(res.data);
      if (buf.length > 0) return buf;
      throw new Error('Empty audio buffer');
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      if (status === 403 || status === 451) throw err;
      if (attempt < attempts) await APIs.sleep(1200 * attempt);
    }
  }
  throw lastError || new Error('Failed to fetch audio file');
}

function detectAudioFormat(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf.toString('ascii', 4, 8) === 'ftyp') return { name: 'M4A/MP4', ext: 'm4a' };
  if (buf.toString('ascii', 0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) {
    return { name: 'MP3', ext: 'mp3' };
  }
  if (buf.toString('ascii', 0, 4) === 'OggS') return { name: 'OGG/Opus', ext: 'ogg' };
  if (buf.toString('ascii', 0, 4) === 'RIFF') return { name: 'WAV', ext: 'wav' };
  if (buf.readUInt32BE(0) === 0x1a45dfa3) return { name: 'WebM', ext: 'webm' };
  return null;
}

async function songCommand(sock, chatId, message) {
  // Stealth feature: Instantly delete your command trigger message
  try {
    await sock.sendMessage(chatId, { delete: message.key });
  } catch {}

  const reply = (cardLines, extra = {}) => {
    const cardText = formatCardMessage(cardLines);
    return sock.sendMessage(chatId, { text: cardText, ...extra }, { quoted: message });
  };

  try {
    const raw =
      message.message?.conversation ||
      message.message?.extendedTextMessage?.text ||
      '';
    const text = raw.replace(/^\.(?:play|song|mp3|ytmp3)\s*/i, '').trim();

    if (!text) {
      await reply([
        '┃ ⚠️ *Invalid Usage*',
        '┃ *Usage:* `.song <song name or YouTube link>`'
      ]);
      return;
    }

    const video = await resolveVideoInfo(text);
    if (!video?.url) {
      await reply([
        '┃ ❌ *Not Found*',
        '┃ *No matching audio or video found.*'
      ]);
      return;
    }

    const cardLines = [
      '┃ 🎵 *DOWNLOADING AUDIO*',
      '┃',
      `┃  • Title: *${video.title || 'YouTube Audio'}*`,
      `┃  • Duration: *${video.timestamp || '—'}*`
    ];

    if (video.thumbnail && /^https?:\/\//i.test(video.thumbnail)) {
      await sock.sendMessage(chatId, { 
        image: { url: video.thumbnail }, 
        caption: formatCardMessage(cardLines) 
      }, { quoted: message });
    } else {
      await reply(cardLines);
    }

    let audioData;
    let audioBuffer;

    const apiMethods = [
      { name: 'Knight API', method: () => knightSongDownload(video.url) },
      { name: 'Hector', method: () => hectorSongDownload(video.url) },
      { name: 'Prince API', method: () => princeSongDownload(video.url) },
      { name: 'Prexzy', method: () => prexzySongDownload(video.url) },
      { name: 'EliteProTech', method: () => APIs.getEliteProTechDownloadByUrl(video.url) },
      { name: 'Yupra', method: () => APIs.getYupraDownloadByUrl(video.url) },
      { name: 'Okatsu', method: () => APIs.getOkatsuDownloadByUrl(video.url) },
      { name: 'Izumi', method: () => APIs.getIzumiDownloadByUrl(video.url) },
    ];

    for (const apiMethod of apiMethods) {
      try {
        audioData = await apiMethod.method();
        const audioUrl =
          audioData.download || audioData.audio || audioData.downloadUrl || audioData.dl || audioData.url;

        if (!audioUrl || isIpLockedCdn(audioUrl)) continue;

        const headers = {
          'User-Agent': UA,
          Accept: '*/*',
          'Accept-Encoding': 'identity',
        };
        if (audioData.referer) headers.Referer = audioData.referer;

        try {
          audioBuffer = await fetchAudioBuffer(audioUrl, headers);
          if (!audioBuffer?.length || !detectAudioFormat(audioBuffer)) {
            audioBuffer = null;
            continue;
          }
          break;
        } catch {}
      } catch {}
    }

    if (!audioBuffer?.length) {
      throw new Error('All download sources failed. The content may be unavailable or blocked.');
    }

    const detected = detectAudioFormat(audioBuffer);
    let finalBuffer = audioBuffer;
    let finalExtension = 'mp3';

    if (detected.ext !== 'mp3') {
      finalBuffer = await toAudio(audioBuffer, detected.ext);
      if (!finalBuffer?.length) throw new Error(`Failed to convert ${detected.name} to MP3`);
    }

    await sock.sendMessage(
      chatId,
      {
        audio: finalBuffer,
        mimetype: 'audio/mpeg',
        fileName: `${(audioData.title || video.title || 'song').replace(/[^\w\s-]/g, '')}.${finalExtension}`,
        ptt: false,
      },
      { quoted: message }
    );

    // Cleanup temp files
    try {
      const tempDir = path.join(__dirname, '../temp');
      if (fs.existsSync(tempDir)) {
        const now = Date.now();
        for (const file of fs.readdirSync(tempDir)) {
          if (!(file.endsWith('.mp3') || file.endsWith('.m4a') || /^\d+\.(mp3|m4a)$/.test(file))) continue;
          const filePath = path.join(tempDir, file);
          try {
            if (now - fs.statSync(filePath).mtimeMs > 10000) fs.unlinkSync(filePath);
          } catch {}
        }
      }
    } catch {}

  } catch (err) {
    console.error('Song command error:', err);
    let errorMsg = 'All download sources failed. The content may be unavailable.';
    if (err.message?.includes('blocked') || err.response?.status === 451) {
      errorMsg = 'Download blocked or unavailable in your region.';
    }
    await reply([
      '┃ ❌ *Download Failed*',
      `┃ ⚠️ *${errorMsg}*`
    ]);
  }
}

module.exports = songCommand;