
const fs = require('fs')
const STORE_FILE = './baileys_store.json'

// Keep the last 20 messages per chat
let MAX_MESSAGES = 20

try {
    const settings = require('../settings.js')

    if (
        typeof settings.maxStoreMessages === 'number' &&
        settings.maxStoreMessages > 0
    ) {
        MAX_MESSAGES = settings.maxStoreMessages
    }
} catch (e) {
    // Use default settings
}

const store = {
    messages: {},
    contacts: {},
    chats: {},

    readFromFile(filePath = STORE_FILE) {
        try {
            if (fs.existsSync(filePath)) {
                const data = JSON.parse(
                    fs.readFileSync(filePath, 'utf-8')
                )

                this.contacts = data.contacts || {}
                this.chats = data.chats || {}
                this.messages = data.messages || {}

                this.cleanupData()
            }
        } catch (e) {
            console.warn('[STORE] Failed to read:', e.message)
        }
    },

    async writeToFile(filePath = STORE_FILE) {
        try {
            const data = JSON.stringify({
                contacts: this.contacts,
                chats: this.chats,
                messages: this.messages
            })

            await fs.promises.writeFile(filePath, data)
        } catch (e) {
            console.warn('[STORE] Failed to write:', e.message)
        }
    },

    cleanupData() {
        Object.keys(this.messages).forEach(jid => {
            if (!Array.isArray(this.messages[jid])) {
                this.messages[jid] = Object.values(
                    this.messages[jid] || {}
                )
            }

            this.messages[jid] =
                this.messages[jid].slice(-MAX_MESSAGES)
        })
    },

    // Bind Baileys events
    bind(ev) {
        ev.on('messages.upsert', ({ messages }) => {
            messages.forEach(msg => {
                if (!msg.key?.remoteJid) return

                const jid = msg.key.remoteJid

                // Ignore WhatsApp Channels
                if (jid.endsWith('@newsletter')) return

                this.messages[jid] = this.messages[jid] || []

                this.messages[jid].push(msg)

                if (this.messages[jid].length > MAX_MESSAGES) {
                    this.messages[jid] =
                        this.messages[jid].slice(-MAX_MESSAGES)
                }
            })
        })

        ev.on('contacts.update', contacts => {
            contacts.forEach(contact => {
                if (contact.id) {
                    this.contacts[contact.id] = {
                        id: contact.id,
                        name: contact.notify || contact.name || ''
                    }
                }
            })
        })

        ev.on('chats.set', ({ chats }) => {
            this.chats = {}

            chats.forEach(chat => {
                this.chats[chat.id] = {
                    id: chat.id,
                    subject: chat.subject || ''
                }
            })
        })
    },

    async loadMessage(jid, id) {
        return this.messages[jid]?.find(
            msg => msg.key.id === id
        ) || null
    },

    getStats() {
        let totalMessages = 0

        Object.values(this.messages).forEach(chatMessages => {
            if (Array.isArray(chatMessages)) {
                totalMessages += chatMessages.length
            }
        })

        return {
            messages: totalMessages,
            contacts: Object.keys(this.contacts).length,
            chats: Object.keys(this.chats).length,
            maxMessagesPerChat: MAX_MESSAGES
        }
    }
}

module.exports = store
