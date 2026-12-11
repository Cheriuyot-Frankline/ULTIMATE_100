const settings = require('../settings');
const { addSudo, removeSudo, getSudoList } = require('../lib/index');
const isOwnerOrSudo = require('../lib/isOwner');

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

function extractMentionedJid(message) {
    const mentioned = message.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    if (mentioned.length > 0) return mentioned[0];
    const text = message.message?.conversation || message.message?.extendedTextMessage?.text || '';
    const match = text.match(/\b(\d{7,15})\b/);
    if (match) return match[1] + '@s.whatsapp.net';
    return null;
}

async function sudoCommand(sock, chatId, message) {
    // Stealth feature: Instantly delete your .sudo command trigger message
    try {
        await sock.sendMessage(chatId, { delete: message.key });
    } catch {}

    const reply = (cardLines) => {
        const cardText = formatCardMessage(cardLines);
        return sock.sendMessage(chatId, { text: cardText }, { quoted: message });
    };

    try {
        const senderJid = message.key.participant || message.key.remoteJid;
        const isOwner = message.key.fromMe || await isOwnerOrSudo(senderJid, sock, chatId);

        const rawText = message.message?.conversation || message.message?.extendedTextMessage?.text || '';
        const args = rawText.trim().split(' ').slice(1);
        const sub = (args[0] || '').toLowerCase();

        if (!sub || !['add', 'del', 'remove', 'list'].includes(sub)) {
            await reply([
                '┃ 🛡️ *SUDO MANAGEMENT*',
                '┃',
                '┃ *Usage:*',
                '┃  • `.sudo add <@user|number>`',
                '┃  • `.sudo del <@user|number>`',
                '┃  • `.sudo list`'
            ]);
            return;
        }

        if (sub === 'list') {
            const list = await getSudoList();
            if (list.length === 0) {
                await reply([
                    '┃ 🛡️ *SUDO USERS LIST*',
                    '┃',
                    '┃ ⚠️ *No sudo users currently set.*'
                ]);
                return;
            }
            const listFormatted = list.map((j, i) => `┃  ${i + 1}. @${j.split('@')[0]}`).join('\n');
            await sock.sendMessage(chatId, {
                text: formatCardMessage([
                    '┃ 🛡️ *AUTHORIZED SUDO USERS*',
                    '┃',
                    listFormatted
                ]),
                mentions: list
            }, { quoted: message });
            return;
        }

        if (!isOwner) {
            await reply([
                '┃ ❌ *Access Denied*',
                '┃ ⚠️ *Only the owner can add/remove sudo users!*'
            ]);
            return;
        }

        const targetJid = extractMentionedJid(message);
        if (!targetJid) {
            await reply([
                '┃ ⚠️ *Invalid Target*',
                '┃ *Please mention a user or provide a phone number.*'
            ]);
            return;
        }

        if (sub === 'add') {
            const ok = await addSudo(targetJid);
            await reply([
                '┃ 🛡️ *SUDO UPDATE*',
                '┃',
                ok ? `┃ ✅ *Added sudo:* @${targetJid.split('@')[0]}` : '┃ ❌ *Failed to add sudo user.*'
            ], ok ? { mentions: [targetJid] } : {});
            return;
        }

        if (sub === 'del' || sub === 'remove') {
            const ownerJid = settings.ownerNumber + '@s.whatsapp.net';
            if (targetJid === ownerJid) {
                await reply([
                    '┃ ❌ *Action Denied*',
                    '┃ ⚠️ *The main bot owner cannot be removed!*'
                ]);
                return;
            }
            const ok = await removeSudo(targetJid);
            await reply([
                '┃ 🛡️ *SUDO UPDATE*',
                '┃',
                ok ? `┃ ✅ *Removed sudo:* @${targetJid.split('@')[0]}` : '┃ ❌ *Failed to remove sudo user.*'
            ], ok ? { mentions: [targetJid] } : {});
            return;
        }
    } catch (error) {
        console.error('Error in sudo command:', error);
        await reply([
            '┃ ❌ *System Error*',
            '┃ ⚠️ *An error occurred while managing sudo users.*'
        ]);
    }
}

module.exports = sudoCommand;