
/**
 * ULTIMATE_100 - Sticker Command
 * Supports images, videos and animated stickers
 * Creator: Eng. Frank
 */

const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');
const os = require('os');
const webp = require('node-webpmux');
const crypto = require('crypto');
const settings = require('../settings');

const execFileAsync = promisify(execFile);

const MAX_INPUT_SIZE = 30 * 1024 * 1024;
const MAX_STICKER_SIZE = 900 * 1024;

function getMediaMessage(message) {
    if (!message?.message) return null;

    // Support common Baileys message wrappers.
    let content = message.message;

    content =
        content.ephemeralMessage?.message ||
        content.viewOnceMessage?.message ||
        content.viewOnceMessageV2?.message ||
        content;

    return (
        content.imageMessage ||
        content.videoMessage ||
        content.documentMessage ||
        null
    );
}

function getQuotedTarget(message, chatId) {
    const context =
        message.message?.extendedTextMessage?.contextInfo;

    if (!context?.quotedMessage || !context?.stanzaId) {
        return null;
    }

    return {
        key: {
            remoteJid: chatId,
            id: context.stanzaId,
            participant: context.participant,
            fromMe: false
        },
        message: context.quotedMessage
    };
}

function createExif(packName) {
    const metadata = {
        'sticker-pack-id': crypto.randomBytes(16).toString('hex'),
        'sticker-pack-name': packName,
        'sticker-pack-publisher': 'ULTIMATE_100',
        emojis: ['💚']
    };

    const jsonBuffer = Buffer.from(
        JSON.stringify(metadata),
        'utf8'
    );

    const header = Buffer.from([
        0x49, 0x49, 0x2A, 0x00,
        0x08, 0x00, 0x00, 0x00,
        0x01, 0x00, 0x41, 0x57,
        0x07, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x16, 0x00,
        0x00, 0x00
    ]);

    const exif = Buffer.concat([header, jsonBuffer]);

    exif.writeUIntLE(jsonBuffer.length, 14, 4);

    return exif;
}

async function convertToWebp(inputPath, outputPath, animated, small = false) {
    const size = small ? 320 : 512;

    const filters = [
        `scale=${size}:${size}:force_original_aspect_ratio=decrease`,
        `pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`
    ];

    if (animated) {
        filters.push(small ? 'fps=8' : 'fps=12');
    } else {
        filters.push('format=rgba');
    }

    const args = [
        '-y',
        '-i', inputPath,
        '-vf', filters.join(','),
        '-an'
    ];

    if (animated) {
        args.push(
            '-t', small ? '2' : '3',
            '-vsync', '0',
            '-loop', '0',
            '-c:v', 'libwebp',
            '-quality', small ? '30' : '55',
            '-compression_level', '6'
        );
    } else {
        args.push(
            '-frames:v', '1',
            '-c:v', 'libwebp',
            '-quality', '80',
            '-compression_level', '6'
        );
    }

    args.push(outputPath);

    await execFileAsync('ffmpeg', args, {
        windowsHide: true,
        timeout: 120000,
        maxBuffer: 10 * 1024 * 1024
    });

    if (!fs.existsSync(outputPath)) {
        throw new Error('FFmpeg did not create the WebP file');
    }

    const stats = await fs.promises.stat(outputPath);

    if (!stats.size) {
        throw new Error('Generated WebP file is empty');
    }
}

async function addStickerMetadata(buffer) {
    const img = new webp.Image();

    await img.load(buffer);

    img.exif = createExif(
        settings.packname || 'ULTIMATE_100'
    );

    return await img.save(null);
}

async function stickerCommand(sock, chatId, message) {
    let tempDir;

    try {
        // Determine whether the command targets a quoted message
        // or media attached to the command itself.
        const quotedTarget = getQuotedTarget(message, chatId);

        const targetMessage = quotedTarget || message;
        const mediaMessage = getMediaMessage(targetMessage);

        if (!mediaMessage) {
            await sock.sendMessage(chatId, {
                text:
                    '╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n' +
                    '┃ ❌ *Media Missing!*\n' +
                    '┃\n' +
                    '┃ Reply to an image or video with .sticker\n' +
                    '┃ Or send an image/video with .sticker\n' +
                    '╰━━━━━━━━━━━━━━━━━━━╯'
            }, { quoted: message });

            return;
        }

        const mime = mediaMessage.mimetype || '';

        if (
            !mime.startsWith('image/') &&
            !mime.startsWith('video/')
        ) {
            await sock.sendMessage(chatId, {
                text: '❌ Please use an image or video file.'
            }, { quoted: message });

            return;
        }

        if (
            mediaMessage.fileLength &&
            Number(mediaMessage.fileLength) > MAX_INPUT_SIZE
        ) {
            await sock.sendMessage(chatId, {
                text: '❌ Media is too large. Maximum supported input is 30 MB.'
            }, { quoted: message });

            return;
        }

        await sock.sendMessage(chatId, {
            react: {
                text: '⏳',
                key: message.key
            }
        });

        console.log('[ULTIMATE_100] Sticker conversion started');

        const mediaBuffer = await downloadMediaMessage(
            targetMessage,
            'buffer',
            {},
            {
                reuploadRequest: sock.updateMediaMessage
            }
        );

        if (!mediaBuffer || !mediaBuffer.length) {
            throw new Error('Unable to download WhatsApp media');
        }

        if (mediaBuffer.length > MAX_INPUT_SIZE) {
            throw new Error('Downloaded media exceeds 30 MB');
        }

        // Create a unique temporary directory.
        tempDir = await fs.promises.mkdtemp(
            path.join(os.tmpdir(), 'ultimate100-')
        );

        const extension = mime.includes('video')
            ? '.mp4'
            : mime.includes('png')
                ? '.png'
                : mime.includes('webp')
                    ? '.webp'
                    : '.jpg';

        const inputPath = path.join(
            tempDir,
            `input${extension}`
        );

        const outputPath = path.join(
            tempDir,
            'sticker.webp'
        );

        await fs.promises.writeFile(inputPath, mediaBuffer);

        const isAnimated =
            mime.includes('video') ||
            mime.includes('gif') ||
            (Number(mediaMessage.seconds) > 0);

        // First conversion.
        await convertToWebp(
            inputPath,
            outputPath,
            isAnimated,
            false
        );

        let stickerBuffer = await fs.promises.readFile(outputPath);

        // Compress oversized animated stickers.
        if (
            isAnimated &&
            stickerBuffer.length > MAX_STICKER_SIZE
        ) {
            console.log('[ULTIMATE_100] Compressing animated sticker');

            await convertToWebp(
                inputPath,
                outputPath,
                true,
                true
            );

            stickerBuffer = await fs.promises.readFile(outputPath);
        }

        if (isAnimated && stickerBuffer.length > MAX_STICKER_SIZE) {
            throw new Error('Animated sticker is still too large after compression');
        }

        // Add ULTIMATE_100 pack metadata.
        const finalBuffer = await addStickerMetadata(stickerBuffer);

        await sock.sendMessage(chatId, {
            sticker: finalBuffer
        }, {
            quoted: message
        });

        await sock.sendMessage(chatId, {
            react: {
                text: '✅',
                key: message.key
            }
        });

        console.log('[ULTIMATE_100] Sticker sent successfully');

    } catch (error) {
        console.error(
            '[ULTIMATE_100] Sticker error:',
            error.message
        );

        await sock.sendMessage(chatId, {
            text:
                '╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n' +
                '┃ ❌ *Sticker Creation Failed!*\n' +
                '┃\n' +
                `┃ ${error.message || 'Unable to convert media.'}\n` +
                '┃\n' +
                '┃ Please try another image or video.\n' +
                '╰━━━━━━━━━━━━━━━━━━━╯'
        }, { quoted: message });

    } finally {
        // Always remove temporary files.
        if (tempDir) {
            try {
                await fs.promises.rm(tempDir, {
                    recursive: true,
                    force: true
                });
            } catch (cleanupError) {
                console.error(
                    '[ULTIMATE_100] Cleanup error:',
                    cleanupError.message
                );
            }
        }
    }
}

module.exports = stickerCommand;
