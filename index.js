/**
- - ULTIMATE_100 - WhatsApp Automation Bot
- - Copyright (c) 2026 Eng. Frank
 *
- - Credits:
- - - Baileys Library by @adiwajshing
- - - Original pairing implementation retained
 */

const fs = require('fs')
const { rmSync } = require('fs')
const chalk = require('chalk')
const path = require('path')
const { join } = require('path')
const PhoneNumber = require('awesome-phonenumber')
const NodeCache = require('node-cache')
const pino = require('pino')
const readline = require('readline')

const settings = require('./settings')

const {
    handleMessages,
    handleGroupParticipantUpdate,
    handleStatus
} = require('./main')

const { smsg } = require('./lib/myfunc')
const { registerAnticallHandler } = require('./commands/anticall')
const { restoreSessionFromEnv } = require('./lib/sessionManager')

const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    jidDecode,
    jidNormalizedUser,
    makeCacheableSignalKeyStore,
    delay
} = require('@whiskeysockets/baileys')

const { startAutoBioScheduler } = require('./commands/autobio')
const store = require('./lib/lightweight_store')
const { startReminderScheduler } = require('./commands/reminders')
const { startFootballScheduler } = require('./commands/football')
const { handleMessageEdit, storeEditableMessage } = require('./commands/antiedit')

// ------------------------------------------
// CONFIGURATION
// ------------------------------------------

const BOT_NAME = 'ULTIMATE_100'
const CREATOR = 'Eng. Frank'
const DEVELOPER_NUMBER = '254713135621'
const MAX_MEMORY_MB = Number(process.env.MAX_MEMORY_MB) || 600

global.botname = BOT_NAME
global.themeemoji = '💚'
global.creator = CREATOR

// Pairing-only mode (QR disabled); set PAIR_NUMBER env or enter when prompted
const usePairingCode = true
const useMobile = process.argv.includes('--mobile')
let phoneNumber = process.env.PAIR_NUMBER || settings.pairNumber || ''
let owner = []

try {
    owner = JSON.parse(fs.readFileSync(join(__dirname, 'data', 'owner.json'), 'utf8'))
} catch (err) {
    console.warn(`[${BOT_NAME}] Could not read data/owner.json:`, err.message)
}

function normalizePhoneNumber(raw) {
    let digits = String(raw || '').replace(/\D/g, '')

    // Convert 10-digit Kenyan local numbers (07... or 01...) to 254...
    if (/^0[17]\d{8}$/.test(digits)) {
        digits = '254' + digits.slice(1)
    }

    return digits
}

function isValidPairingNumber(digits) {
    // Supports Kenyan 2547/2541 (12 digits) and standard international E.164 lengths (10-15 digits)
    return /^254[17]\d{8}$/.test(digits) || /^[1-9]\d{9,14}$/.test(digits)
}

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

        for (const file of files) {
            if (
                file.startsWith('sender-key-') ||
                file.startsWith('app-state-sync-') ||
                file.startsWith('pre-key-') ||
                file.endsWith('.tmp')
            ) {
                fs.unlinkSync(path.join(sessionDir, file))
                deletedCount++
            }
        }

        if (deletedCount > 0) {
            log.info(`🧹 Auto-Cleanup: Purged ${deletedCount} temporary session cache file(s).`)
        }
    } catch (err) {
        log.warning('Auto-Cleanup skipped:', err.message)
    }
}

const cacheTimer = setInterval(cleanSessionCache, 60 * 60 * 1000)
cacheTimer.unref?.()

// ------------------------------------------
// STORE
// ------------------------------------------

store.readFromFile()

const storeTimer = setInterval(() => {
    store.writeToFile().catch(err => {
        console.error('[STORE] Save error:', err.message)
    })
}, settings.storeWriteInterval || 10000)
storeTimer.unref?.()

// ------------------------------------------
// MEMORY MANAGEMENT
// ------------------------------------------

const gcTimer = setInterval(() => {
    if (global.gc) {
        global.gc()
        log.info('Garbage collection completed')
    }
}, 60000)
gcTimer.unref?.()

const memTimer = setInterval(() => {
    const usedMb = process.memoryUsage().rss / 1024 / 1024

    if (usedMb > MAX_MEMORY_MB) {
        log.warning(`RAM too high (${usedMb.toFixed(0)}MB > ${MAX_MEMORY_MB}MB), restarting bot...`)
        process.exit(1)
    }
}, 30000)
memTimer.unref?.()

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
    }
    return Promise.resolve(phoneNumber || settings.pairNumber || '')
}

// ------------------------------------------
// START BOT
// ------------------------------------------

let isStarting = false

async function startUltimate100() {
    if (isStarting) return
    isStarting = true

    try {
        log.connection('Initializing WhatsApp connection...')

        const sessionPath = path.join(__dirname, 'session')
        const sessionId = String(process.env.SESSION_ID || settings.sessionId || '').trim()

        // Restore session into ./session when SESSION_ID is set; otherwise use existing terminal flow
        if (sessionId) {
            const restoreResult = restoreSessionFromEnv(sessionPath, sessionId)
            if (restoreResult.restored) {
                log.success(`Restored ${restoreResult.filesRestored} session file(s) from SESSION_ID.`)
            } else if (restoreResult.reason !== 'already_exists') {
                log.warning(`SESSION_ID restore skipped: ${restoreResult.reason}`)
            }
        }

        const { version } = await fetchLatestBaileysVersion()
        const { state, saveCreds } = await useMultiFileAuthState(sessionPath)
        const msgRetryCounterCache = new NodeCache()

        const sock = makeWASocket({
            version,
            logger: pino({ level: 'silent' }),
            printQRInTerminal: false,
            browser: ['Ubuntu', 'Chrome', '20.0.04'],
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(
                    state.keys,
                    pino({ level: 'fatal' }).child({ level: 'fatal' })
                )
            },
            markOnlineOnConnect: true,
            generateHighQualityLinkPreview: true,
            syncFullHistory: false,
            getMessage: async (key) => {
                const jid = jidNormalizedUser(key.remoteJid)
                const msg = await store.loadMessage(jid, key.id)
                return msg?.message || undefined
            },
            msgRetryCounterCache,
            defaultQueryTimeoutMs: 60000,
            connectTimeoutMs: 60000,
            keepAliveIntervalMs: 10000
        })

        // ------------------------------------------
        // AUTHENTICATION & STORE BINDING
        // ------------------------------------------

        sock.ev.on('creds.update', saveCreds)
        store.bind(sock.ev)
        registerAnticallHandler(sock)

        // ------------------------------------------
        // MESSAGE HANDLING
        // ------------------------------------------

        sock.ev.on('messages.upsert', async (chatUpdate) => {
            try {
                const mek = chatUpdate.messages?.[0]
                if (!mek?.message) return
                if (mek.key?.remoteJid?.endsWith('@newsletter')) return

                if (mek.message.ephemeralMessage?.message) {
                    mek.message = mek.message.ephemeralMessage.message
                }

                await storeEditableMessage(sock, mek).catch(() => {})

                if (mek.key?.remoteJid === 'status@broadcast') {
                    await handleStatus(sock, chatUpdate)
                    return
                }

                if (
                    !sock.public &&
                    !mek.key?.fromMe &&
                    chatUpdate.type === 'notify'
                ) {
                    const isGroup = mek.key?.remoteJid?.endsWith('@g.us')
                    if (!isGroup) return
                }

                if (
                    mek.key?.id?.startsWith('BAE5') &&
                    mek.key.id.length === 16
                ) {
                    return
                }

                if (sock?.msgRetryCounterCache) {
                    sock.msgRetryCounterCache.clear()
                }

                try {
                    await handleMessages(sock, chatUpdate, true)
                } catch (err) {
                    log.error('Error in handleMessages:', err)

                    if (mek.key?.remoteJid) {
                        await sock.sendMessage(mek.key.remoteJid, {
                            text: '❌ An error occurred while processing your message.'
                        }).catch(console.error)
                    }
                }
            } catch (err) {
                log.error('Error in messages.upsert:', err)
            }
        })

        // ------------------------------------------
        // JID DECODING & CONTACTS
        // ------------------------------------------

        sock.decodeJid = (jid) => {
            if (!jid) return jid
            if (/:\d+@/gi.test(jid)) {
                const decoded = jidDecode(jid) || {}
                return (decoded.user && decoded.server)
                    ? `${decoded.user}@${decoded.server}`
                    : jid
            }
            return jid
        }

        sock.ev.on('contacts.update', (update) => {
            for (const contact of update || []) {
                const id = sock.decodeJid(contact.id)
                if (store?.contacts && id) {
                    store.contacts[id] = {
                        id,
                        name: contact.notify
                    }
                }
            }
        })

        sock.getName = async (jid, withoutContact = false) => {
            const id = sock.decodeJid(jid)
            const skipContact = sock.withoutContact || withoutContact

            if (id.endsWith('@g.us')) {
                let v = store.contacts?.[id] || {}
                if (!(v.name || v.subject)) {
                    v = await sock.groupMetadata(id).catch(() => ({}))
                }
                return (
                    v.name ||
                    v.subject ||
                    PhoneNumber('+' + id.replace('@s.whatsapp.net', '')).getNumber('international')
                )
            }

            const v = id === '0@s.whatsapp.net'
                ? { id, name: 'WhatsApp' }
                : id === sock.decodeJid(sock.user?.id || '')
                    ? (sock.user || {})
                    : (store.contacts?.[id] || {})

            return (
                (skipContact ? '' : v.name) ||
                v.subject ||
                v.verifiedName ||
                PhoneNumber('+' + String(jid || '').replace(/@.*/, '')).getNumber('international')
            )
        }

        sock.public = true
        sock.serializeM = (m) => smsg(sock, m, store)

        // ------------------------------------------
        // PHONE NUMBER PAIRING (QR DISABLED)
        // ------------------------------------------

        let pairingRequested = false

        async function triggerPairingCode() {
            if (pairingRequested || sock.authState.creds.registered) return
            pairingRequested = true

            if (useMobile) {
                throw new Error('Cannot use pairing code with mobile api')
            }

            let targetNumber = global.phoneNumber || phoneNumber

            if (!targetNumber) {
                targetNumber = await question(
                    chalk.bgBlack(
                        chalk.greenBright(
                            `[${BOT_NAME}] Enter your WhatsApp number\nFormat: 2547XXXXXXXX or 2541XXXXXXXX (without + or spaces): `
                        )
                    )
                )
            }

            targetNumber = normalizePhoneNumber(targetNumber)

            if (!isValidPairingNumber(targetNumber)) {
                log.error('Invalid phone number. Enter full international number like 2547XXXXXXXX or 2541XXXXXXXX.')
                isStarting = false
                process.exit(1)
            }

            await delay(2000)

            try {
                let code = await sock.requestPairingCode(targetNumber)
                code = code?.match(/.{1,4}/g)?.join('-') || code

                console.log('')
                console.log(chalk.cyan('╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 𝐏𝐀𝐈𝐑𝐈𝐍𝐆 •≫━╾╮'))
                console.log(
                    chalk.black(chalk.bgGreen(' 🔑 PAIRING CODE: ')),
                    chalk.bold.white(` ${code} `)
                )
                console.log(chalk.cyan('╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯'))
                console.log(
                    chalk.yellow(
                        '\nEnter this code in WhatsApp > Settings > Linked Devices > Link a Device.\n'
                    )
                )
            } catch (error) {
                pairingRequested = false
                log.error('Error requesting pairing code:', error?.message || error)
            }
        }

        // ------------------------------------------
        // CONNECTION HANDLING
        // ------------------------------------------

        sock.ev.on('connection.update', async (s) => {
            const { connection, lastDisconnect } = s

            if (connection === 'connecting') {
                log.connection('🔄 Connecting to WhatsApp...')
                if (usePairingCode && !sock.authState.creds.registered) {
                    triggerPairingCode().catch(err => log.error('Pairing trigger error:', err))
                }
            }

            if (connection === 'open') {
                isStarting = false
                console.log('')
                console.log(chalk.cyan('╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮'))
                console.log(chalk.green(`┃ 💚 ${global.botname} Connected!`))
                console.log(chalk.cyan('╰━━━━━━━━━━━━━━━━━━━━━━━╯'))

                await startAutoBioScheduler(sock).catch(err =>
                    console.error('[AUTOBIO] Startup error:', err.message)
                )

                try {
                    const botNumber = sock.user.id.split(':')[0] + '@s.whatsapp.net'
                    startReminderScheduler(sock)
                    startFootballScheduler(sock)

                    const connectCard =
                        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
                        `┃ ✅ *Bot Connected Successfully!*\n` +
                        `┃ 👤 *Creator:* ${CREATOR}\n` +
                        `┃ ⏰ *Time:* ${new Date().toLocaleString()}\n` +
                        `┃ 🚀 *Status:* Online and Ready!\n` +
                        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
                        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`

                    await sock.sendMessage(botNumber, { text: connectCard })
                } catch (error) {
                    log.error('Error sending connection message:', error.message)
                }

                await delay(1500)

                console.log(chalk.bold.green(`\n\n       💚 [ ${global.botname} ] 💚\n`))
                console.log(chalk.cyan('╭╼━≪• 𝐒𝐘𝐒𝐓𝐄𝐌 𝐈𝐍𝐅𝐎 •≫━╾╮'))
                console.log(chalk.green(`┃ ${global.themeemoji} Creator: ${CREATOR}`))
                console.log(chalk.green(`┃ ${global.themeemoji} Developer: +${DEVELOPER_NUMBER}`))
                console.log(chalk.green(`┃ ${global.themeemoji} WhatsApp: ${JSON.stringify(owner)}`))
                console.log(chalk.green(`┃ ${global.themeemoji} Mode: Single Session`))
                console.log(chalk.green(`┃ ${global.themeemoji} Status: Connected Successfully ✅`))
                console.log(chalk.blue(`┃ ${global.themeemoji} Bot Version: ${settings.version}`))
                console.log(chalk.cyan('╰━━━━━━━━━━━━━━━━━━━━━━━╯\n'))
            }

            if (connection === 'close') {
                isStarting = false
                const statusCode = lastDisconnect?.error?.output?.statusCode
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

                const shouldReconnect = !isLoggedOut && !isConflict

                log.error(
                    `Connection closed due to ${lastDisconnect?.error}, reconnecting ${shouldReconnect}`
                )

                if (isConflict) {
                    log.warning('Session conflict: another device/instance connected.')
                    log.warning('Stop other bot instances before restarting.')
                    return
                }

                if (isLoggedOut) {
                    try {
                        rmSync(sessionPath, { recursive: true, force: true })
                        log.warning('Session folder deleted. Please re-authenticate.')
                    } catch (error) {
                        log.error('Error deleting session:', error)
                    }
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
        // GROUP PARTICIPANTS & STATUS EVENTS
        // ------------------------------------------

        sock.ev.on('group-participants.update', async (update) => {
            try {
                await handleGroupParticipantUpdate(sock, update)
            } catch (err) {
                log.error('Error in group-participants.update:', err)
            }
        })

        sock.ev.on('status.update', async (status) => {
            try {
                await handleStatus(sock, status)
            } catch (err) {
                log.error('Error in status.update:', err)
            }
        })

        sock.ev.on('messages.reaction', async (status) => {
            try {
                await handleStatus(sock, status)
            } catch (err) {
                log.error('Error in messages.reaction:', err)
            }
        })

        sock.ev.on('messages.update', async (updates) => {
            await handleMessageEdit(sock, updates)
        })

        return sock
    } catch (error) {
        isStarting = false
        log.error('Error in startUltimate100:', error)
        await delay(5000)
        startUltimate100()
    }
}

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
// START APPLICATION
// ------------------------------------------

startUltimate100().catch((error) => {
    console.error('Fatal error:', error)
    process.exit(1)
})