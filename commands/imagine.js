const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const axios = require('axios');
const settings = require('../settings');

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

async function imagineCommand(sock, chatId, message) {
    try {
        const prompt = message.message?.conversation?.trim() || 
                      message.message?.extendedTextMessage?.text?.trim() || '';
        
        const imagePrompt = prompt.replace(/^\.(?:imagine|flux|sora)\s*/i, '').trim();
        
        if (!imagePrompt) {
            const usageCard = formatCardMessage([
                '┃ 🎨 *AI Image Generator*',
                '┃',
                '┃ 📌 *Usage:*',
                '┃  • `.imagine <your prompt>`',
                '┃',
                '┃ 💡 *Example:* `.imagine cyberpunk city at night`'
            ]);
            await sock.sendMessage(chatId, { text: usageCard }, { quoted: message });
            return;
        }

        const waitCard = formatCardMessage([
            '┃ 🎨 *Generating Image*',
            '┃ ⏳ *Please wait while AI creates your image...*'
        ]);
        await sock.sendMessage(chatId, { text: waitCard }, { quoted: message });

        const enhancedPrompt = enhancePrompt(imagePrompt);
        let imageBuffer = null;
        let generationMethod = 'Nvidia AI';

        // ==========================================
        // ATTEMPT 1: NVIDIA AI API (SDXL)
        // ==========================================
        try {
            const rawKey = process.env.NVIDIA_API_KEY || settings.nvidiaApiKey;
            if (!rawKey) {
                throw new Error('NVIDIA_API_KEY is not defined in environment variables or settings.');
            }
            const nvidiaApiKey = rawKey.trim();

            const invokeUrl = "https://ai.api.nvidia.com/v1/genai/stabilityai/stable-diffusion-xl";
            const payload = {
                text_prompts: [
                    { text: enhancedPrompt, weight: 1 }
                ],
                cfg_scale: 7,
                steps: 25,
                seed: Math.floor(Math.random() * 1000000),
                width: 1024,
                height: 1024
            };

            const nvidiaResponse = await axios.post(invokeUrl, payload, {
                headers: {
                    "Authorization": `Bearer ${nvidiaApiKey}`,
                    "Accept": "application/json",
                    "Content-Type": "application/json"
                },
                timeout: 35000
            });

            const resBody = nvidiaResponse.data;
            
            let base64Data = null;
            if (resBody?.artifacts?.[0]?.base64) {
                base64Data = resBody.artifacts[0].base64;
            } else if (resBody?.artifact?.[0]?.base64) {
                base64Data = resBody.artifact[0].base64;
            } else if (resBody?.data?.[0]?.b64_json) {
                base64Data = resBody.data[0].b64_json;
            } else if (resBody?.image) {
                base64Data = resBody.image;
            } else if (resBody?.data?.[0]?.url) {
                const imgDownload = await axios.get(resBody.data[0].url, { responseType: 'arraybuffer', timeout: 25000 });
                imageBuffer = Buffer.from(imgDownload.data);
            }

            if (base64Data && !imageBuffer) {
                const cleanBase64 = base64Data.replace(/^data:image\/\w+;base64,/, '');
                imageBuffer = Buffer.from(cleanBase64, 'base64');
            }
        } catch (nvidiaError) {
            const status = nvidiaError?.response?.status || 'NO_STATUS';
            const apiDetail = nvidiaError?.response?.data
                ? JSON.stringify(nvidiaError.response.data)
                : (nvidiaError?.message || nvidiaError);
            console.warn(`Nvidia AI API failed [${status}], falling back:`, apiDetail);
        }

        // ==========================================
        // ATTEMPT 2: FALLBACK API 1 (Pollinations Flux)
        // ==========================================
        if (!imageBuffer) {
            generationMethod = 'Backup Engine I';
            try {
                const seed = Math.floor(Math.random() * 1000000);
                const pollinationsUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(enhancedPrompt)}?width=1024&height=1024&seed=${seed}&nologo=true`;
                const pollResponse = await axios.get(pollinationsUrl, {
                    responseType: 'arraybuffer',
                    timeout: 35000
                });
                imageBuffer = Buffer.from(pollResponse.data);
            } catch (pollError) {
                console.warn('Backup Engine I (Pollinations) failed:', pollError?.message || pollError);
            }
        }

        // ==========================================
        // ATTEMPT 3: FALLBACK API 2 (Shizo API)
        // ==========================================
        if (!imageBuffer) {
            generationMethod = 'Backup Engine II';
            try {
                const fallbackResponse = await axios.get(`https://shizoapi.onrender.com/api/ai/imagine?apikey=shizo&query=${encodeURIComponent(enhancedPrompt)}`, {
                    responseType: 'arraybuffer',
                    timeout: 30000
                });
                imageBuffer = Buffer.from(fallbackResponse.data);
            } catch (fallbackError) {
                console.error('Backup Engine II (Shizo) also failed:', fallbackError?.message || fallbackError);
            }
        }

        // If all providers failed
        if (!imageBuffer) {
            const errCard = formatCardMessage([
                '┃ ❌ *Generation Failed*',
                '┃ ⚠️ *All image generation providers are currently unavailable. Try again later.*'
            ]);
            await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
            return;
        }

        const successCard = formatCardMessage([
            '┃ ✨ *Image Generated Successfully*',
            '┃',
            `┃ 📝 *Prompt:* ${imagePrompt}`,
            `┃ ⚙️ *Engine:* ${generationMethod}`
        ]);

        await sock.sendMessage(chatId, {
            image: imageBuffer,
            caption: successCard
        }, {
            quoted: message
        });

    } catch (error) {
        console.error('Error in imagine command:', error);
        const errCard = formatCardMessage([
            '┃ ❌ *System Error*',
            '┃ ⚠️ *An unexpected error occurred while processing your request.*'
        ]);
        await sock.sendMessage(chatId, { text: errCard }, { quoted: message });
    }
}

function enhancePrompt(prompt) {
    const qualityEnhancers = [
        'high quality',
        'detailed',
        'masterpiece',
        'best quality',
        'ultra realistic',
        '4k',
        'highly detailed',
        'professional photography',
        'cinematic lighting',
        'sharp focus'
    ];

    const numEnhancers = Math.floor(Math.random() * 2) + 3; 
    const selectedEnhancers = qualityEnhancers
        .sort(() => Math.random() - 0.5)
        .slice(0, numEnhancers);

    return `${prompt}, ${selectedEnhancers.join(', ')}`;
}

module.exports = imagineCommand;