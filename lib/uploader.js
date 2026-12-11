/**
 * - ULTIMATE_100 - WhatsApp Bot
 * - File Uploader & Media Converter Utilities
 */

const axios = require('axios');
const BodyForm = require('form-data');
const fs = require('fs');
const cheerio = require('cheerio');

/**
 * Upload image/file to Telegra.ph
 * @param {string} filePath 
 * @returns {Promise<string>} File URL
 */
function TelegraPh(filePath) {
    return new Promise(async (resolve, reject) => {
        if (!fs.existsSync(filePath)) return reject(new Error("File not found on disk"));
        try {
            const form = new BodyForm();
            form.append("file", fs.createReadStream(filePath));
            
            const response = await axios({
                url: "https://telegra.ph/upload",
                method: "POST",
                headers: {
                    ...form.getHeaders()
                },
                data: form,
                timeout: 30000
            });

            if (response.data && response.data[0] && response.data[0].src) {
                return resolve("https://telegra.ph" + response.data[0].src);
            }
            throw new Error("Invalid response from Telegra.ph upload server");
        } catch (err) {
            return reject(new Error(err.message || String(err)));
        }
    });
}

/**
 * Upload any file to Uguu.se
 * @param {string} input 
 * @returns {Promise<string>} File download URL
 */
async function UploadFileUgu(input) {
    return new Promise(async (resolve, reject) => {
        if (!fs.existsSync(input)) return reject(new Error("File not found on disk"));
        try {
            const form = new BodyForm();
            form.append("files[]", fs.createReadStream(input));
            
            const response = await axios({
                url: "https://uguu.se/upload.php",
                method: "POST",
                headers: {
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/90.0.4430.212 Safari/537.36",
                    ...form.getHeaders()
                },
                data: form,
                timeout: 45000
            });

            if (response.data && response.data.files && response.data.files[0]) {
                resolve(response.data.files[0].url || response.data.files[0]);
            } else {
                throw new Error("Invalid response format from Uguu upload");
            }
        } catch (err) {
            reject(new Error(err.message || String(err)));
        }
    });
}

/**
 * Convert WebP sticker/animation to MP4 using Ezgif
 * @param {string} filePath 
 * @returns {Promise<object>} Conversion status and result URL
 */
function webp2mp4File(filePath) {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(filePath)) return reject(new Error("File not found on disk"));

        const form = new BodyForm();
        form.append('new-image-url', '');
        form.append('new-image', fs.createReadStream(filePath));

        axios({
            method: 'post',
            url: 'https://s6.ezgif.com/webp-to-mp4',
            data: form,
            headers: {
                'Content-Type': `multipart/form-data; boundary=${form._boundary}`
            },
            timeout: 30000
        }).then(({ data }) => {
            const bodyFormThen = new BodyForm();
            const $ = cheerio.load(data);
            const file = $('input[name="file"]').attr('value');
            
            if (!file) return reject(new Error('Failed to extract file token from Ezgif form.'));

            bodyFormThen.append('file', file);
            bodyFormThen.append('convert', "Convert WebP to MP4!");

            axios({
                method: 'post',
                url: 'https://ezgif.com/webp-to-mp4/' + file,
                data: bodyFormThen,
                headers: {
                    'Content-Type': `multipart/form-data; boundary=${bodyFormThen._boundary}`
                },
                timeout: 30000
            }).then(({ data }) => {
                const $ = cheerio.load(data);
                const resultSrc = $('div#output > p.outfile > video > source').attr('src');
                
                if (!resultSrc) return reject(new Error('Failed to parse converted video source URL.'));

                const result = 'https:' + resultSrc;
                resolve({
                    status: true,
                    message: "Converted by ULTIMATE_100",
                    result: result
                });
            }).catch(reject);
        }).catch(reject);
    });
}

module.exports = { TelegraPh, UploadFileUgu, webp2mp4File };