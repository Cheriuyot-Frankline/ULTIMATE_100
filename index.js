/**
- ULTIMATE_100 - WhatsApp Automation Bot
- Copyright (c) 2026 Eng. Frank
 *
- Credits:
- - Baileys Library by @adiwajshing
- - Original pairing implementation retained
 */

require('./settings')

const { Boom } = require('@hapi/boom')
const fs = require('fs')
const chalk = require('chalk')
const FileType = require('file-type')
const path = require('path')
const axios = require('axios')

const {
    handleMessages,
    handleGroupParticipantUpdate,
    handleStatus
} = require('./main')

const PhoneNumber = require('awesome-phonenumber')

const {
    imageToWebp,
    videoToWebp,
    writeExifImg,
    writeExifVid
} = require('./lib/exif')

const {
    smsg,
    isUrl,
    generateMessageTag,
    getBuffer,
    getSizeMedia,
    fetch,
    await,
    sleep,
    reSize
} = require('./lib/myfunc')

const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    generateForwardMessageContent,
    prepareWAMessageMedia,
    generateWAMessageFromContent,
    generateMessageID,
    downloadContentFromMessage,
    jidDecode,
    proto,
    jidNormalizedUser,
    makeCacheableSignalKeyStore,
    delay
} = require('@whiskeysockets/baileys')

const NodeCache = require('node-cache')
const pino = require('pino')
const readline = require('readline')
const { parsePhoneNumber } = require('libphonenumber-js')
const { PHONENUMBER_MCC } = require('@whiskeysockets/baileys/lib/Utils/generics')
const { rmSync, existsSync } = require('fs')
const { join } = require('path')

const store = require('./lib/lightweight_store')

// ------------------------------------------
// CONFIGURATION
// ------------------------------------------

const BOT_NAME = 'ULTIMATE_100'
const CREATOR = 'Eng. Frank'
const DEVELOPER_NUMBER = '254713135621'

global.botname = BOT_NAME
global.themeemoji = '💚'
global.creator = CREATOR

// Original pairing configuration retained
let phoneNumber = "911234567890"
let owner = JSON.parse(fs.readFileSync('./data/owner.json'))

const pairingCode = !!phoneNumber || process.argv.includes('--pairing-code')
const useMobile = process.argv.includes('--mobile')

// ------------------------------------------
// ULTIMATE_100 LOGGER
// ------------------------------------------

const log = {
    info: (message, data = '') =>
        console.log(chalk.cyan(`[${BOT_NAME}] ℹ️ ${message}`), data),

    success: (message, data = '') =>
        console.log(chalk.green(`[${BOT_NAME}] ✅ ${message}`), data),

    warning: (message, data = '') =>
        console.warn(chalk.yellow(`[${BOT_NAME}] ⚠️ ${message}`), data),

    error: (message, error = '') =>
        console.error(chalk.red(`[${BOT_NAME}] ❌ ${message}`), error),

    connection: (message) =>
        console.log(chalk.magenta(`[${BOT_NAME}] 📡 ${message}`))
}

// ------------------------------------------
// AUTOMATED SESSION CACHE CLEANUP (1 Hour)
// ------------------------------------------

function cleanSessionCache() {
    const sessionDir = path.join(__dirname, 'session')

    if (!fs.existsSync(sessionDir)) return

    try {
        const files = fs.readdirSync(sessionDir)
        let deletedCount = 0

        files.forEach(file => {
            // Keep creds.json and active session-* files intact; purge stale keys causing Bad MAC
            if (
                file.startsWith('sender-key-') ||
                file.startsWith('app-state-sync-') ||
                file.startsWith('pre-key-') ||
                file.endsWith('.tmp')
            ) {
                fs.unlinkSync(path.join(sessionDir, file))
                deletedCount++
            }
        })

        if (deletedCount > 0) {
            log.info(`🧹 Auto-Cleanup: Purged ${deletedCount} temporary session cache file(s).`)
        }
    } catch (err) {
        log.warning('Auto-Cleanup skipped:', err.message)
    }
}

// Run cleanup every 1 hour (3,600,000 ms)
setInterval(cleanSessionCache, 60 * 60 * 1000)

// ------------------------------------------
// STORE
// ------------------------------------------

store.readFromFile()

const settings = require('./settings')

setInterval(() => {
    store.writeToFile()
}, settings.storeWriteInterval || 10000)

// ------------------------------------------
// MEMORY MANAGEMENT
// ------------------------------------------

setInterval(() => {
    if (global.gc) {
        global.gc()
        log.info('Garbage collection completed')
    }
}, 60000)

setInterval(() => {
    const used = process.memoryUsage().rss / 1024 / 1024

    if (used > 400) {
        log.warning('RAM too high (>400MB), restarting bot...')
        process.exit(1)
    }
}, 30000)

// ------------------------------------------
// TERMINAL INPUT
// ------------------------------------------

const rl = process.stdin.isTTY
    ? readline.createInterface({
        input: process.stdin,
        output: process.stdout
    })
    : null

const question = (text) => {
    if (rl) {
        return new Promise((resolve) => rl.question(text, resolve))
    } else {
        return Promise.resolve(settings.ownerNumber || phoneNumber)
    }
}

// ------------------------------------------
// START BOT
// ------------------------------------------

async function startUltimate100() {
    try {
        log.connection('Initializing WhatsApp connection...')

        let { version, isLatest } = await fetchLatestBaileysVersion()

        const { state, saveCreds } =
            await useMultiFileAuthState('./session')

        const msgRetryCounterCache = new NodeCache()

        const sock = makeWASocket({
            version,

            logger: pino({ level: 'silent' }),

            printQRInTerminal: !pairingCode,

            browser: ['Ubuntu', 'Chrome', '20.0.04'],

            auth: {
                creds: state.creds,

                keys: makeCacheableSignalKeyStore(
                    state.keys,
                    pino({ level: 'fatal' }).child({
                        level: 'fatal'
                    })
                )
            },

            markOnlineOnConnect: true,
            generateHighQualityLinkPreview: true,
            syncFullHistory: false,

            getMessage: async (key) => {
                let jid = jidNormalizedUser(key.remoteJid)
                let msg = await store.loadMessage(jid, key.id)

                return msg?.message || ''
            },

            msgRetryCounterCache,
            defaultQueryTimeoutMs: 60000,
            connectTimeoutMs: 60000,
            keepAliveIntervalMs: 10000
        })

        // ------------------------------------------
        // AUTHENTICATION
        // ------------------------------------------

        sock.ev.on('creds.update', saveCreds)

        store.bind(sock.ev)

        // ------------------------------------------
        // MESSAGE HANDLING
        // ------------------------------------------

        sock.ev.on('messages.upsert', async chatUpdate => {
            try {
                const mek = chatUpdate.messages[0]

                if (!mek.message) return

                mek.message = (
                    Object.keys(mek.message)[0] === 'ephemeralMessage'
                )
                    ? mek.message.ephemeralMessage.message
                    : mek.message

                if (
                    mek.key &&
                    mek.key.remoteJid === 'status@broadcast'
                ) {
                    await handleStatus(sock, chatUpdate)
                    return
                }

                if (
                    !sock.public &&
                    !mek.key.fromMe &&
                    chatUpdate.type === 'notify'
                ) {
                    const isGroup =
                        mek.key?.remoteJid?.endsWith('@g.us')

                    if (!isGroup) return
                }

                if (
                    mek.key.id.startsWith('BAE5') &&
                    mek.key.id.length === 16
                ) return

                if (sock?.msgRetryCounterCache) {
                    sock.msgRetryCounterCache.clear()
                }

                try {
                    await handleMessages(sock, chatUpdate, true)
                } catch (err) {
                    log.error('Error in handleMessages:', err)

                    if (mek.key && mek.key.remoteJid) {
                        await sock.sendMessage(
                            mek.key.remoteJid,
                            {
                                text: '❌ An error occurred while processing your message.'
                            }
                        ).catch(console.error)
                    }
                }

            } catch (err) {
                log.error('Error in messages.upsert:', err)
            }
        })

        // ------------------------------------------
        // JID DECODING
        // ------------------------------------------

        sock.decodeJid = (jid) => {
            if (!jid) return jid

            if (/:\d+@/gi.test(jid)) {
                let decode = jidDecode(jid) || {}

                return (
                    decode.user &&
                    decode.server &&
                    decode.user + '@' + decode.server
                ) || jid
            } else {
                return jid
            }
        }

        // ------------------------------------------
        // CONTACT UPDATES
        // ------------------------------------------

        sock.ev.on('contacts.update', update => {
            for (let contact of update) {
                let id = sock.decodeJid(contact.id)

                if (store && store.contacts) {
                    store.contacts[id] = {
                        id,
                        name: contact.notify
                    }
                }
            }
        })

        // ------------------------------------------
        // CONTACT NAME RESOLUTION
        // ------------------------------------------

        sock.getName = (jid, withoutContact = false) => {
            id = sock.decodeJid(jid)

            withoutContact =
                sock.withoutContact || withoutContact

            let v

            if (id.endsWith('@g.us')) {
                return new Promise(async (resolve) => {
                    v = store.contacts[id] || {}

                    if (!(v.name || v.subject)) {
                        v = sock.groupMetadata(id) || {}
                    }

                    resolve(
                        v.name ||
                        v.subject ||
                        PhoneNumber(
                            '+' + id.replace('@s.whatsapp.net', '')
                        ).getNumber('international')
                    )
                })
            } else {
                v = id === '0@s.whatsapp.net'
                    ? {
                        id,
                        name: 'WhatsApp'
                    }
                    : id === sock.decodeJid(sock.user.id)
                        ? sock.user
                        : (store.contacts[id] || {})
            }

            return (
                (withoutContact ? '' : v.name) ||
                v.subject ||
                v.verifiedName ||
                PhoneNumber(
                    '+' + jid.replace('@s.whatsapp.net', '')
                ).getNumber('international')
            )
        }

        sock.public = true

        sock.serializeM = (m) => smsg(sock, m, store)

        // ------------------------------------------
        // PHONE NUMBER PAIRING
        // Original implementation retained
        // ------------------------------------------

        if (pairingCode && !sock.authState.creds.registered) {
            if (useMobile) {
                throw new Error(
                    'Cannot use pairing code with mobile api'
                )
            }

            let phoneNumber

            if (!!global.phoneNumber) {
                phoneNumber = global.phoneNumber
            } else {
                phoneNumber = await question(
                    chalk.bgBlack(
                        chalk.greenBright(
                            `[${BOT_NAME}] Enter your WhatsApp number\nFormat: 2547XXXXXXXX (without + or spaces): `
                        )
                    )
                )
            }

            phoneNumber = phoneNumber.replace(/[^0-9]/g, '')

            const pn = require('awesome-phonenumber')

            if (!pn('+' + phoneNumber).isValid()) {
                log.error(
                    'Invalid phone number. Please enter your full international number without + or spaces.'
                )

                process.exit(1)
            }

            setTimeout(async () => {
                try {
                    let code =
                        await sock.requestPairingCode(phoneNumber)

                    code = code?.match(/.{1,4}/g)?.join('-') || code

                    console.log('')
                    console.log(chalk.cyan('╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 𝐏𝐀𝐈𝐑𝐈𝐍𝐆 •≫━╾╮'))
                    console.log(
                        chalk.black(
                            chalk.bgGreen(' 🔑 PAIRING CODE: ')
                        ),
                        chalk.bold.white(` ${code} `)
                    )
                    console.log(chalk.cyan('╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯'))

                    console.log(
                        chalk.yellow(
                            '\nPlease enter this code in your WhatsApp app:\n' +
                            '1. Open WhatsApp\n' +
                            '2. Go to Settings > Linked Devices\n' +
                            '3. Tap "Link a Device"\n' +
                            '4. Enter the code shown above\n'
                        )
                    )

                } catch (error) {
                    log.error(
                        'Error requesting pairing code:',
                        error
                    )

                    log.error(
                        'Failed to get pairing code. Please check your phone number and try again.'
                    )
                }
            }, 3000)
        }

        // ------------------------------------------
        // CONNECTION HANDLING
        // ------------------------------------------

        sock.ev.on('connection.update', async (s) => {
            const {
                connection,
                lastDisconnect,
                qr
            } = s

            if (qr) {
                log.info('📱 QR Code generated. Please use phone-number pairing.')
            }

            if (connection === 'connecting') {
                log.connection('🔄 Connecting to WhatsApp...')
            }

            if (connection == 'open') {
                console.log('')
                console.log(chalk.cyan('╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮'))
                console.log(chalk.green(`┃ 💚 ${global.botname} Connected!`))
                console.log(chalk.cyan('╰━━━━━━━━━━━━━━━━━━━━━━━╯'))

                try {
                    const botNumber =
                        sock.user.id.split(':')[0] + '@s.whatsapp.net'

                    const connectCard = (
                        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
                        `┃ ✅ *Bot Connected Successfully!*\n` +
                        `┃ 👤 *Creator:* ${CREATOR}\n` +
                        `┃ ⏰ *Time:* ${new Date().toLocaleString()}\n` +
                        `┃ 🚀 *Status:* Online and Ready!\n` +
                        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
                        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
                    )

                    await sock.sendMessage(botNumber, {
                        text: connectCard
                    })

                } catch (error) {
                    log.error(
                        'Error sending connection message:',
                        error.message
                    )
                }

                await delay(1999)

                console.log(
                    chalk.bold.green(
                        `\n\n       💚 [ ${global.botname} ] 💚\n`
                    )
                )

                console.log(
                    chalk.cyan(
                        '╭╼━≪• 𝐒𝐘𝐒𝐓𝐄𝐌 𝐈𝐍𝐅𝐎 •≫━╾╮'
                    )
                )

                console.log(
                    chalk.green(`┃ ${global.themeemoji} Creator: ${CREATOR}`)
                )

                console.log(
                    chalk.green(`┃ ${global.themeemoji} Developer: +${DEVELOPER_NUMBER}`)
                )

                console.log(
                    chalk.green(`┃ ${global.themeemoji} WhatsApp: ${owner}`)
                )

                console.log(
                    chalk.green(`┃ ${global.themeemoji} Mode: Single Session`)
                )

                console.log(
                    chalk.green(`┃ ${global.themeemoji} Status: Connected Successfully ✅`)
                )

                console.log(
                    chalk.blue(`┃ ${global.themeemoji} Bot Version: ${settings.version}`)
                )

                console.log(
                    chalk.cyan(
                        '╰━━━━━━━━━━━━━━━━━━━━━━━╯\n'
                    )
                )
            }

            if (connection === 'close') {
                const statusCode =
                    lastDisconnect?.error?.output?.statusCode

                const errMsg = String(
                    lastDisconnect?.error?.message ||
                    lastDisconnect?.error ||
                    ''
                )

                const isLoggedOut =
                    statusCode === DisconnectReason.loggedOut ||
                    statusCode === 401

                const isConflict =
                    statusCode === DisconnectReason.connectionReplaced ||
                    statusCode === 440 ||
                    /conflict|replaced/i.test(errMsg)

                const shouldReconnect =
                    !isLoggedOut && !isConflict

                log.error(
                    `Connection closed due to ${lastDisconnect?.error}, reconnecting ${shouldReconnect}`
                )

                if (isConflict) {
                    log.warning(
                        'Session conflict: another device/instance connected.'
                    )

                    log.warning(
                        'Stop other bot instances before restarting.'
                    )

                    return
                }

                if (isLoggedOut) {
                    try {
                        rmSync('./session', {
                            recursive: true,
                            force: true
                        })

                        log.warning(
                            'Session folder deleted. Please re-authenticate.'
                        )

                    } catch (error) {
                        log.error(
                            'Error deleting session:',
                            error
                        )
                    }

                    log.error(
                        'Session logged out. Please re-authenticate.'
                    )

                    return
                }

                if (shouldReconnect) {
                    log.warning('Reconnecting...')

                    await delay(5000)

                    startUltimate100()
                }
            }
        })

        // ------------------------------------------
        // ANTICALL
        // ------------------------------------------

        const antiCallNotified = new Set()

        sock.ev.on('call', async (calls) => {
            try {
                const {
                    readState: readAnticallState
                } = require('./commands/anticall')

                const state = readAnticallState()

                if (!state.enabled) return

                for (const call of calls) {
                    const callerJid =
                        call.from ||
                        call.peerJid ||
                        call.chatId

                    if (!callerJid) continue

                    try {
                        try {
                            if (
                                typeof sock.rejectCall === 'function' &&
                                call.id
                            ) {
                                await sock.rejectCall(
                                    call.id,
                                    callerJid
                                )
                            } else if (
                                typeof sock.sendCallOfferAck === 'function' &&
                                call.id
                            ) {
                                await sock.sendCallOfferAck(
                                    call.id,
                                    callerJid,
                                    'reject'
                                )
                            }
                        } catch {}

                        if (!antiCallNotified.has(callerJid)) {
                            antiCallNotified.add(callerJid)

                            setTimeout(
                                () => antiCallNotified.delete(callerJid),
                                60000
                            )

                            await sock.sendMessage(callerJid, {
                                text:
                                    '📵 Anticall is enabled. Your call was rejected and you will be blocked.'
                            })
                        }

                    } catch {}

                    setTimeout(async () => {
                        try {
                            await sock.updateBlockStatus(
                                callerJid,
                                'block'
                            )
                        } catch {}
                    }, 800)
                }

            } catch (e) {
                // Ignore anticall handler errors
            }
        })

        // ------------------------------------------
        // GROUP PARTICIPANTS
        // ------------------------------------------

        sock.ev.on(
            'group-participants.update',
            async (update) => {
                await handleGroupParticipantUpdate(sock, update)
            }
        )

        // ------------------------------------------
        // STATUS EVENTS
        // ------------------------------------------

        sock.ev.on('status.update', async (status) => {
            await handleStatus(sock, status)
        })

        sock.ev.on('messages.reaction', async (status) => {
            await handleStatus(sock, status)
        })

        return sock

    } catch (error) {
        log.error('Error in startUltimate100:', error)

        await delay(5000)

        startUltimate100()
    }
}

// ------------------------------------------
// START APPLICATION
// ------------------------------------------

startUltimate100().catch(error => {
    console.error('Fatal error:', error)
    process.exit(1)
})

// ------------------------------------------
// GLOBAL ERROR HANDLING
// ------------------------------------------

process.on('uncaughtException', (err) => {
    const msg = String(err?.message || err || '')
    if (msg.includes('Bad MAC') || msg.includes('decrypt')) {
        log.warning('Suppressed non-fatal Signal decryption error:', msg)
        return
    }
    log.error('Uncaught Exception:', err)
})

process.on('unhandledRejection', (err) => {
    const msg = String(err?.message || err || '')
    if (msg.includes('Bad MAC') || msg.includes('decrypt')) {
        log.warning('Suppressed non-fatal Signal rejection:', msg)
        return
    }
    log.error('Unhandled Rejection:', err)
})

// ------------------------------------------
// AUTO RELOAD
// ------------------------------------------

let file = require.resolve(__filename)

fs.watchFile(file, () => {
    fs.unwatchFile(file)

    log.success(`${BOT_NAME}: ${__filename} updated`)

    delete require.cache[file]

    require(file)
})