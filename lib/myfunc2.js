/**
 * - ULTIMATE_100 - WhatsApp Bot
 * - Core Utility Functions & Helpers
 */

const axios = require("axios");
const cheerio = require("cheerio");
const BodyForm = require('form-data');
const fs = require('fs');
const path = require('path');
const child_process = require('child_process');
const { unlink } = require('fs').promises;

exports.sleep = async (ms) => {
    return new Promise(resolve => setTimeout(resolve, ms));
};

exports.fetchJson = async (url, options = {}) => {
    try {
        const res = await axios({
            method: 'GET',
            url: url,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.69 Safari/537.36'
            },
            ...options
        });
        return res.data;
    } catch (err) {
        return { error: true, message: err.message };
    }
};

exports.fetchBuffer = async (url, options = {}) => {
    try {
        const res = await axios({
            method: "GET",
            url,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/78.0.3904.70 Safari/537.36",
                'DNT': 1,
                'Upgrade-Insecure-Requests': 1
            },
            ...options,
            responseType: 'arraybuffer'
        });
        return res.data;
    } catch (err) {
        return null;
    }
};

exports.webp2mp4File = async (filePath) => {
    return new Promise((resolve, reject) => {
        const form = new BodyForm();
        form.append('new-image-url', '');
        form.append('new-image', fs.createReadStream(filePath));
        
        axios({
            method: 'post',
            url: 'https://s6.ezgif.com/webp-to-mp4',
            data: form,
            headers: {
                'Content-Type': `multipart/form-data; boundary=${form._boundary}`
            }
        }).then(({ data }) => {
            const bodyFormThen = new BodyForm();
            const $ = cheerio.load(data);
            const file = $('input[name="file"]').attr('value');
            
            if (!file) return reject(new Error('Failed to parse ezgif file token.'));

            bodyFormThen.append('file', file);
            bodyFormThen.append('convert', "Convert WebP to MP4!");
            
            axios({
                method: 'post',
                url: 'https://ezgif.com/webp-to-mp4/' + file,
                data: bodyFormThen,
                headers: {
                    'Content-Type': `multipart/form-data; boundary=${bodyFormThen._boundary}`
                }
            }).then(({ data }) => {
                const $ = cheerio.load(data);
                const result = 'https:' + $('div#output > p.outfile > video > source').attr('src');
                resolve({
                    status: true,
                    message: "Converted by ULTIMATE_100",
                    result: result
                });
            }).catch(reject);
        }).catch(reject);
    });
};

exports.fetchUrl = async (url, options = {}) => {
    try {
        const res = await axios({
            method: 'GET',
            url: url,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.69 Safari/537.36'
            },
            ...options
        });
        return res.data;
    } catch (err) {
        return err;
    }
};

exports.WAVersion = async () => {
    try {
        let get = await exports.fetchUrl("https://web.whatsapp.com/check-update?version=1&platform=web");
        let version = [get.currentVersion.replace(/[.]/g, ", ")];
        return version;
    } catch {
        return [2, 3000, 1015901307];
    }
};

exports.getRandom = (ext) => {
    return `${Math.floor(Math.random() * 10000)}${ext}`;
};

exports.isUrl = (url) => {
    return url.match(new RegExp(/https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)/, 'gi'));
};

exports.isNumber = (number) => {
    const int = parseInt(number);
    return typeof int === 'number' && !isNaN(int);
};

exports.TelegraPh = (filePath) => {
    return new Promise(async (resolve, reject) => {
        if (!fs.existsSync(filePath)) return reject(new Error("File not Found"));
        try {
            const form = new BodyForm();
            form.append("file", fs.createReadStream(filePath));
            const data = await axios({
                url: "https://telegra.ph/upload",
                method: "POST",
                headers: {
                    ...form.getHeaders()
                },
                data: form
            });
            return resolve("https://telegra.ph" + data.data[0].src);
        } catch (err) {
            return reject(new Error(String(err)));
        }
    });
};

exports.buffergif = async (imageBuffer) => {
    const trashDir = path.join(process.cwd(), 'XeonMedia', 'trash');
    if (!fs.existsSync(trashDir)) {
        fs.mkdirSync(trashDir, { recursive: true });
    }

    const filename = Math.random().toString(36.substring(2, 9));
    const gifPath = path.join(trashDir, `${filename}.gif`);
    const mp4Path = path.join(trashDir, `${filename}.mp4`);

    fs.writeFileSync(gifPath, imageBuffer);

    await new Promise((resolve) => {
        child_process.exec(
            `ffmpeg -i "${gifPath}" -movflags faststart -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" "${mp4Path}"`,
            (error) => {
                resolve();
            }
        );
    });

    await exports.sleep(3000);

    if (fs.existsSync(mp4Path)) {
        const videoBuffer = fs.readFileSync(mp4Path);
        // Clean up temp files safely
        try {
            if (fs.existsSync(gifPath)) await unlink(gifPath);
            if (fs.existsSync(mp4Path)) await unlink(mp4Path);
        } catch {}
        return videoBuffer;
    }

    throw new Error('FFmpeg GIF conversion failed.');
};