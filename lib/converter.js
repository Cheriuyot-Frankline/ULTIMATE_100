/**
 * ULTIMATE_100 - A WhatsApp Bot
 * FFmpeg Utility Library - Handles media conversion (audio, PTT, video)
 */

const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')

function ffmpeg(buffer, args = [], ext = '', ext2 = '') {
  return new Promise(async (resolve, reject) => {
    const tempDir = path.join(__dirname, '../temp')
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true })
    }
    
    // Use unique naming to prevent collisions
    const tmp = path.join(tempDir, `${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`)
    const out = `${tmp}.${ext2}`

    try {
      await fs.promises.writeFile(tmp, buffer)

      const ffmpegProcess = spawn('ffmpeg', [
        '-y',
        '-i', tmp,
        ...args,
        out
      ])

      ffmpegProcess.on('error', async (err) => {
        await cleanupFiles(tmp, out)
        reject(err)
      })

      ffmpegProcess.on('close', async (code) => {
        try {
          if (code !== 0) {
            await cleanupFiles(tmp, out)
            return reject(new Error(`FFmpeg process exited with code ${code}`))
          }

          if (!fs.existsSync(out)) {
            await cleanupFiles(tmp, out)
            return reject(new Error('FFmpeg output file was not created'))
          }

          const data = await fs.promises.readFile(out)
          await cleanupFiles(tmp, out)
          resolve(data)
        } catch (e) {
          await cleanupFiles(tmp, out)
          reject(e)
        }
      })
    } catch (e) {
      await cleanupFiles(tmp, out)
      reject(e)
    }
  })
}

async function cleanupFiles(tmp, out) {
  try {
    if (tmp && fs.existsSync(tmp)) await fs.promises.unlink(tmp)
    if (out && fs.existsSync(out)) await fs.promises.unlink(out)
  } catch (err) {
    console.error('[FFmpeg Cleanup Error]:', err.message)
  }
}

/**
 * Convert Audio to Playable WhatsApp Audio
 * @param {Buffer} buffer Audio Buffer
 * @param {String} ext File Extension 
 */
function toAudio(buffer, ext) {
  return ffmpeg(buffer, [
    '-vn',
    '-ac', '2',
    '-b:a', '128k',
    '-ar', '44100',
    '-f', 'mp3'
  ], ext, 'mp3')
}

/**
 * Convert Audio to Playable WhatsApp PTT
 * @param {Buffer} buffer Audio Buffer
 * @param {String} ext File Extension 
 */
function toPTT(buffer, ext) {
  return ffmpeg(buffer, [
    '-vn',
    '-c:a', 'libopus',
    '-b:a', '128k',
    '-vbr', 'on',
    '-compression_level', '10'
  ], ext, 'opus')
}

/**
 * Convert Video to Playable WhatsApp Video
 * @param {Buffer} buffer Video Buffer
 * @param {String} ext File Extension 
 */
function toVideo(buffer, ext) {
  return ffmpeg(buffer, [
    '-c:v', 'libx264',
    '-c:a', 'aac',
    '-ab', '128k',
    '-ar', '44100',
    '-crf', '32',
    '-preset', 'slow'
  ], ext, 'mp4')
}

module.exports = {
  toAudio,
  toPTT,
  toVideo,
  ffmpeg,
}