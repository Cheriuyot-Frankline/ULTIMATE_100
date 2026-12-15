const fs = require('fs')
const path = require('path')

const DATA_DIR = path.join(process.cwd(), 'data')
const DATA_FILE = path.join(DATA_DIR, 'reminders.json')
const TIME_ZONE = 'Africa/Nairobi'

const DAY = 24 * 60 * 60 * 1000
const RETRY_DELAY = 5 * 60 * 1000

let reminders = []
let listMessages = {}
let nextId = 1
let notificationNumber = ''
let writeQueue = Promise.resolve()
let schedulerTimer = null
let currentSocket = null
let processing = false

function formatCard(lines) {
    const body = lines.map(line => (line ? `┃ ${line}` : '┃')).join('\n')
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${body}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    )
}

// ================================
// LOAD REMINDERS
// ================================

function loadReminders() {
    try {
        if (!fs.existsSync(DATA_DIR)) {
            fs.mkdirSync(DATA_DIR, { recursive: true })
        }

        if (!fs.existsSync(DATA_FILE)) return

        const saved = JSON.parse(
            fs.readFileSync(DATA_FILE, 'utf8')
        )

        reminders = Array.isArray(saved.reminders)
            ? saved.reminders
            : []

        listMessages = saved.listMessages || {}
        nextId = Number(saved.nextId) || 1
        notificationNumber = saved.notificationNumber || ''

        const now = Date.now()
        for (const reminder of reminders) {
            if (reminder.status === 'pending') {
                if (!reminder.nextReminderAt) {
                    const remaining = reminder.dueAt - (reminder.createdAt || now)
                    reminder.nextReminderAt = remaining > DAY
                        ? (reminder.createdAt || now) + DAY
                        : reminder.dueAt
                }
            }
        }
    } catch (error) {
        console.error('[REMINDERS] Load error:', error.message)
    }
}

loadReminders()

// ================================
// SAVE REMINDERS
// ================================

function saveReminders() {
    writeQueue = writeQueue.catch(() => {}).then(async () => {
        await fs.promises.mkdir(DATA_DIR, { recursive: true })

        await fs.promises.writeFile(
            DATA_FILE,
            JSON.stringify({
                nextId,
                reminders,
                listMessages,
                notificationNumber
            }, null, 2),
            'utf8'
        )
    })

    return writeQueue
}

// ================================
// NOTIFICATION DELIVERY
// ================================

async function sendReminderNotification(sock, chatId, text) {
    const destinations = [chatId]

    if (notificationNumber) {
        const notificationJid = `${notificationNumber}@s.whatsapp.net`
        if (!destinations.includes(notificationJid)) {
            destinations.push(notificationJid)
        }
    }

    const results = await Promise.allSettled(
        destinations.map(jid => sock.sendMessage(jid, { text }))
    )

    const failures = results.filter(result => result.status === 'rejected')

    if (failures.length) {
        failures.forEach(failure => {
            console.error(
                '[REMINDERS] Notification delivery failed:',
                failure.reason?.message || failure.reason
            )
        })
        throw failures[0].reason
    }
}

// ================================
// SET NOTIFICATION NUMBER
// ================================

async function setNotificationNumber(sock, chatId, message, args) {
    let number = args.join('').replace(/\D/g, '')

    if (number.startsWith('0') && number.length === 10) {
        number = '254' + number.slice(1)
    }

    if (!/^254\d{9}$/.test(number)) {
        await sock.sendMessage(chatId, {
            text: formatCard([
                '❌ *Invalid Phone Number*',
                '',
                'Use `.remind no 254713135621`',
                'Or `.remind no 0713135621`'
            ])
        }, { quoted: message })
        return
    }

    const jid = `${number}@s.whatsapp.net`

    try {
        await sock.sendMessage(jid, {
            text: formatCard([
                '✅ *REMINDER NOTIFICATIONS*',
                '',
                'This number is now registered for reminder alerts.'
            ])
        })

        notificationNumber = number
        await saveReminders()

        await sock.sendMessage(chatId, {
            text: formatCard([
                '✅ *Notification Number Saved*',
                '',
                `📱 *Number:* ${number}`,
                '🔔 *Alerts sent to:* Original chat + saved number'
            ])
        }, { quoted: message })
    } catch (error) {
        console.error('[REMINDERS] Number setup failed:', error?.message || error)

        await sock.sendMessage(chatId, {
            text: formatCard([
                '❌ *Setup Failed*',
                '',
                'Could not send confirmation to that number.',
                'Verify it is active on WhatsApp. Number not saved.'
            ])
        }, { quoted: message })
    }
}

// ================================
// TIME & DURATION PARSERS (EAT)
// ================================

function getNairobiParts(timestamp = Date.now()) {
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    })

    const map = {}
    for (const part of formatter.formatToParts(new Date(timestamp))) {
        if (part.type !== 'literal') {
            map[part.type] = Number(part.value)
        }
    }
    return map
}

function nairobiWallClockToUtcMs(year, month, day, hour, minute) {
    // Africa/Nairobi is UTC+3 year-round, so wall clock minus 3 hours gives exact UTC ms.
    const utcMs = Date.UTC(year, month - 1, day, hour - 3, minute, 0, 0)
    return Number.isSafeInteger(utcMs) ? utcMs : null
}

function parseClockTimeToDueAt(token, nextToken = '', now = Date.now()) {
    const raw = String(token || '').trim()
    const match = /^(\d{1,2}):(\d{2})(am|pm)?$/i.exec(raw)
    if (!match) return { dueAt: null, consumed: 0 }

    let hour = Number(match[1])
    const minute = Number(match[2])
    let meridiem = (match[3] || '').toLowerCase()
    let consumed = 1

    if (!meridiem && /^(am|pm)$/i.test(String(nextToken || '').trim())) {
        meridiem = String(nextToken).trim().toLowerCase()
        consumed = 2
    }

    if (minute < 0 || minute > 59) return { dueAt: null, consumed: 0 }

    if (meridiem) {
        if (hour < 1 || hour > 12) return { dueAt: null, consumed: 0 }
        if (meridiem === 'am') {
            hour = hour === 12 ? 0 : hour
        } else {
            hour = hour === 12 ? 12 : hour + 12
        }
    } else if (hour < 0 || hour > 23) {
        return { dueAt: null, consumed: 0 }
    }

    const today = getNairobiParts(now)
    let dueAt = nairobiWallClockToUtcMs(today.year, today.month, today.day, hour, minute)
    if (!dueAt) return { dueAt: null, consumed: 0 }

    // If the target time today has already passed, schedule for the next occurrence tomorrow.
    if (dueAt <= now) {
        const tomorrow = getNairobiParts(now + DAY)
        dueAt = nairobiWallClockToUtcMs(tomorrow.year, tomorrow.month, tomorrow.day, hour, minute)
    }

    return { dueAt, consumed }
}

function unitToMs(unitStr) {
    const unit = String(unitStr || '').toLowerCase()
    if (['m', 'min', 'mins', 'minute', 'minutes'].includes(unit)) return 60000
    if (['h', 'hr', 'hrs', 'hour', 'hours'].includes(unit)) return 60 * 60 * 1000
    if (['d', 'day', 'days'].includes(unit)) return DAY
    if (['w', 'week', 'weeks'].includes(unit)) return 7 * DAY
    return null
}

function parseCompoundDuration(args = [], now = Date.now()) {
    let totalMs = 0
    let i = 0
    let matchedAny = false

    while (i < args.length) {
        const current = String(args[i] || '').trim()
        const next = String(args[i + 1] || '').trim()

        // Case 1: attached number + unit, e.g. "1hr", "30m", "2d"
        const attached = /^(\d+)([a-zA-Z]+)$/.exec(current)
        if (attached) {
            const amount = Number(attached[1])
            const ms = unitToMs(attached[2])
            if (!Number.isSafeInteger(amount) || amount < 1 || !ms) break
            totalMs += amount * ms
            matchedAny = true
            i += 1
            continue
        }

        // Case 2: separated number then unit, e.g. "1" "hr", "30" "mins"
        if (/^\d+$/.test(current) && next) {
            const amount = Number(current)
            const ms = unitToMs(next)
            if (!Number.isSafeInteger(amount) || amount < 1 || !ms) break
            totalMs += amount * ms
            matchedAny = true
            i += 2
            continue
        }

        break
    }

    if (!matchedAny || totalMs <= 0) {
        return { dueAt: null, consumed: 0 }
    }

    const dueAt = now + totalMs
    return {
        dueAt: Number.isSafeInteger(dueAt) ? dueAt : null,
        consumed: i
    }
}

function parseReminderSchedule(args = [], now = Date.now()) {
    if (!Array.isArray(args) || !args.length) {
        return { dueAt: null, consumed: 0 }
    }

    const clockResult = parseClockTimeToDueAt(args[0], args[1], now)
    if (clockResult.dueAt) {
        return clockResult
    }

    return parseCompoundDuration(args, now)
}

// ================================
// FORMAT DATE
// ================================

function formatDate(timestamp) {
    return new Intl.DateTimeFormat('en-KE', {
        timeZone: TIME_ZONE,
        dateStyle: 'medium',
        timeStyle: 'short'
    }).format(new Date(timestamp))
}

// ================================
// GET REPLIED MESSAGE ID
// ================================

function getQuotedMessageId(message) {
    const msg = message?.message || {}

    const content =
        msg.extendedTextMessage ||
        msg.imageMessage ||
        msg.videoMessage ||
        msg.documentMessage ||
        msg.buttonsResponseMessage ||
        msg.listResponseMessage ||
        msg.templateButtonReplyMessage

    return content?.contextInfo?.stanzaId || null
}

// ================================
// CREATE REMINDER
// ================================

async function createReminder(sock, chatId, message, args) {
    if (!args.length) {
        await sock.sendMessage(chatId, {
            text: formatCard([
                '⏰ *Reminder Help*',
                '',
                '• `.remind 30m Review notes`',
                '• `.remind 1hr 30 mins Cook supper`',
                '• `.remind 9:45 Morning check-in`',
                '• `.remind 8:30pm Call client`',
                '• `.remind 1d 6h Submit task`',
                '• `.remind no 254713135621`',
                '',
                '🔔 Reminders repeat every 24h for tasks over 1 day.',
                '🗑️ Expired reminders are removed after deadline.'
            ])
        }, { quoted: message })
        return
    }

    const now = Date.now()
    const { dueAt, consumed } = parseReminderSchedule(args, now)
    const description = args.slice(consumed).join(' ').trim()

    if (!dueAt || !description) {
        await sock.sendMessage(chatId, {
            text: formatCard([
                '❌ *Invalid Time or Task*',
                '',
                'Examples:',
                '• `.remind 1hr 30 mins Study`',
                '• `.remind 9:45 Check email`',
                '• `.remind 2d Submit report`'
            ])
        }, { quoted: message })
        return
    }

    const totalDuration = dueAt - now

    // For short reminders (<= 24h), alert at dueAt; for longer ones, alert every 24h until dueAt
    const nextReminderAt = totalDuration <= DAY ? dueAt : now + DAY

    const reminder = {
        id: nextId++,
        chatId,
        text: description,
        dueAt,
        createdAt: now,
        nextReminderAt,
        status: 'pending'
    }

    reminders.push(reminder)
    await saveReminders()

    await sock.sendMessage(chatId, {
        text: formatCard([
            '✅ *Reminder Created*',
            '',
            `📝 *Task:* ${description}`,
            `📅 *Due:* ${formatDate(dueAt)}`,
            `🔔 *Schedule:* ${totalDuration <= DAY ? 'At deadline' : 'Every 24 hours'}`,
            `🆔 *ID:* ${reminder.id}`
        ])
    }, { quoted: message })
}

// ================================
// SHOW REMINDERS
// ================================

async function showReminders(sock, chatId, message) {
    const pending = reminders.filter(
        r => r.status === 'pending' && r.chatId === chatId
    )

    if (!pending.length) {
        await sock.sendMessage(chatId, {
            text: formatCard([
                '📭 *No Pending Reminders*',
                'You have no active reminders in this chat.'
            ])
        }, { quoted: message })
        return
    }

    const lines = ['⏰ *Pending Reminders*', '']
    pending.forEach((reminder, index) => {
        lines.push(`*${index + 1}.* ${reminder.text}`)
        lines.push(`   📅 *Due:* ${formatDate(reminder.dueAt)}`)
        lines.push('')
    })
    lines.push('Reply to THIS message with:')
    lines.push('• `.done rem 1` — Mark complete')
    lines.push('• `.del rem 1` — Delete')

    const sent = await sock.sendMessage(
        chatId,
        { text: formatCard(lines) },
        { quoted: message }
    )

    if (sent?.key?.id) {
        const key = `${chatId}|${sent.key.id}`
        listMessages[key] = pending.map(r => r.id)

        const keys = Object.keys(listMessages)
        while (keys.length > 100) {
            delete listMessages[keys.shift()]
        }

        await saveReminders()
    }
}

// ================================
// CLEAR REMINDERS IN CURRENT CHAT
// ================================

async function clearReminders(sock, chatId, message) {
    const before = reminders.length
    reminders = reminders.filter(reminder => reminder.chatId !== chatId)
    const deleted = before - reminders.length

    for (const key of Object.keys(listMessages)) {
        if (key.startsWith(`${chatId}|`)) {
            delete listMessages[key]
        }
    }

    await saveReminders()

    await sock.sendMessage(chatId, {
        text: formatCard([
            '🗑️ *Reminders Cleared*',
            '',
            `Deleted *${deleted}* reminder(s) from this chat.`
        ])
    }, { quoted: message })
}

// ================================
// CLEAN ALL REMINDERS
// ================================

async function cleanAllReminders(sock, chatId, message) {
    const deleted = reminders.length
    reminders = []
    listMessages = {}

    await saveReminders()

    await sock.sendMessage(chatId, {
        text: formatCard([
            '🧹 *Reminder Cleanup*',
            '',
            `✅ Deleted *${deleted}* reminder(s) across all chats.`,
            '📱 Saved notification number kept unchanged.'
        ])
    }, { quoted: message })
}

// ================================
// SELECT REMINDER
// ================================

function getSelectedReminder(message, chatId, args) {
    const quotedId = getQuotedMessageId(message)
    const number = Number(args[0])

    if (!quotedId || !Number.isInteger(number) || number < 1) {
        return null
    }

    const key = `${chatId}|${quotedId}`
    const list = listMessages[key]

    if (!list || !list[number - 1]) return null

    const reminderId = list[number - 1]

    return reminders.find(
        r =>
            r.id === reminderId &&
            r.chatId === chatId &&
            r.status === 'pending'
    ) || null
}

// ================================
// DELETE REMINDER
// ================================

async function deleteReminder(sock, chatId, message, args) {
    const reminder = getSelectedReminder(message, chatId, args)

    if (!reminder) {
        await sock.sendMessage(chatId, {
            text: formatCard([
                '❌ *Reminder Not Found*',
                'Run `.reminders` again and reply directly to that list.'
            ])
        }, { quoted: message })
        return
    }

    reminders = reminders.filter(r => r.id !== reminder.id)
    await saveReminders()

    await sock.sendMessage(chatId, {
        text: formatCard([
            '🗑️ *Reminder Deleted*',
            '',
            `📝 ${reminder.text}`
        ])
    }, { quoted: message })
}

// ================================
// COMPLETE REMINDER
// ================================

async function completeReminder(sock, chatId, message, args) {
    const reminder = getSelectedReminder(message, chatId, args)

    if (!reminder) {
        await sock.sendMessage(chatId, {
            text: formatCard([
                '❌ *Reminder Not Found*',
                'Run `.reminders` again and reply directly to that list.'
            ])
        }, { quoted: message })
        return
    }

    reminder.status = 'completed'
    reminder.completedAt = Date.now()
    await saveReminders()

    await sock.sendMessage(chatId, {
        text: formatCard([
            '✅ *Reminder Completed*',
            '',
            `📝 ${reminder.text}`,
            '🔕 Notifications stopped.'
        ])
    }, { quoted: message })
}

// ================================
// CHECK REMINDERS
// ================================

async function checkReminders() {
    if (processing || !currentSocket) return

    processing = true

    try {
        const now = Date.now()
        let stateChanged = false

        // 1. Process reminders that reached their deadline
        const expired = reminders.filter(
            r =>
                r.status === 'pending' &&
                r.dueAt <= now &&
                (r.nextReminderAt ?? 0) <= now
        )

        for (const reminder of expired) {
            if (!reminder?.chatId) {
                reminders = reminders.filter(r => r.id !== reminder.id)
                stateChanged = true
                continue
            }

            try {
                await sendReminderNotification(
                    currentSocket,
                    reminder.chatId,
                    formatCard([
                        '⏰ *Reminder Deadline Reached*',
                        '',
                        `📝 *Task:* ${reminder.text}`,
                        `📅 *Deadline:* ${formatDate(reminder.dueAt)}`,
                        '⚠️ Reminder expired and removed.'
                    ])
                )

                reminders = reminders.filter(r => r.id !== reminder.id)
                stateChanged = true
                console.log(`[REMINDERS] Expired reminder ${reminder.id} deleted.`)
            } catch (error) {
                console.error('[REMINDERS] Final notification failed:', error?.message || error)
                reminder.nextReminderAt = Date.now() + RETRY_DELAY
                stateChanged = true
            }
        }

        // 2. Process recurring reminders before deadline
        const due = reminders.filter(
            r =>
                r.status === 'pending' &&
                r.dueAt > now &&
                (r.nextReminderAt ?? 0) <= now
        )

        for (const reminder of due) {
            if (!reminder?.chatId) continue

            try {
                await sendReminderNotification(
                    currentSocket,
                    reminder.chatId,
                    formatCard([
                        '⏰ *Daily Reminder*',
                        '',
                        `📝 *Task:* ${reminder.text}`,
                        `📅 *Due:* ${formatDate(reminder.dueAt)}`,
                        '',
                        '🔔 *Next alert:* Tomorrow',
                        '💡 *Complete:* Reply to `.reminders` with `.done rem NUMBER`'
                    ])
                )

                const sentAt = Date.now()
                reminder.lastReminderAt = sentAt

                let nextTime = (reminder.nextReminderAt || sentAt) + DAY
                while (nextTime <= sentAt) {
                    nextTime += DAY
                }

                reminder.nextReminderAt = Math.min(nextTime, reminder.dueAt)
                stateChanged = true
            } catch (error) {
                console.error('[REMINDERS] Delivery failed:', error?.message || error)
                reminder.nextReminderAt = Date.now() + RETRY_DELAY
                stateChanged = true
            }
        }

        if (stateChanged) {
            await saveReminders()
        }
    } finally {
        processing = false
    }
}

// ================================
// START SCHEDULER
// ================================

function startReminderScheduler(sock) {
    currentSocket = sock

    if (schedulerTimer) return

    console.log('[REMINDERS] Reminder scheduler started.')

    schedulerTimer = setInterval(() => {
        checkReminders().catch(error => {
            console.error('[REMINDERS] Scheduler error:', error.message)
        })
    }, 15000)

    checkReminders().catch(console.error)
}

// ================================
// MAIN COMMAND HANDLER
// ================================

async function handleReminderCommand(
    sock,
    chatId,
    message,
    userMessage,
    isOwner
) {
    if (!isOwner) {
        await sock.sendMessage(chatId, {
            text: formatCard([
                '⛔ *Access Denied*',
                'This command is restricted to the bot owner.'
            ])
        }, { quoted: message })
        return
    }

    const parts = userMessage.trim().split(/\s+/)
    const command = parts[0].toLowerCase()

    if (command === '.reminders') {
        const action = parts[1]?.toLowerCase()

        if (action === 'clean') {
            await cleanAllReminders(sock, chatId, message)
            return
        }

        if (['clear', 'clr'].includes(action)) {
            await clearReminders(sock, chatId, message)
            return
        }

        await showReminders(sock, chatId, message)
        return
    }

    if (command === '.remind' && parts[1]?.toLowerCase() === 'no') {
        await setNotificationNumber(sock, chatId, message, parts.slice(2))
        return
    }

    if (command === '.remind') {
        await createReminder(sock, chatId, message, parts.slice(1))
        return
    }

    if (command === '.del' && parts[1]?.toLowerCase() === 'rem') {
        await deleteReminder(sock, chatId, message, parts.slice(2))
        return
    }

    if (command === '.done' && parts[1]?.toLowerCase() === 'rem') {
        await completeReminder(sock, chatId, message, parts.slice(2))
    }
}

module.exports = {
    handleReminderCommand,
    startReminderScheduler
}
