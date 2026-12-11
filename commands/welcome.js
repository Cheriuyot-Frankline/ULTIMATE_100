/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Welcome & Goodbye Module - Manages permanent card-styled welcome events and status checking
 */

const { addWelcome, isWelcomeOn, getWelcome } = require('../lib/index');
const { lidToMention } = require('../lib/jidHelper');
const settings = require('../settings');

const channelInfo = {
    contextInfo: {
        forwardingScore: 1,
        isForwarded: true,
        forwardedNewsletterMessageInfo: {
            newsletterJid: `${settings.ownerNumber || '0'}@s.whatsapp.net`,
            newsletterName: 'ULTIMATE_100 MD',
            serverMessageId: -1
        }
    }
};

// Helper to wrap messages in the requested ULTIMATE_100 box format
function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
    );
}

// Unified welcome & goodbye command handler (.welcome on / off / status)
async function handleWelcome(sock, chatId, message, matchText) {
    const setting = matchText.trim().toLowerCase();

    if (setting === 'on') {
        await addWelcome(chatId, true);

        const successMsg = formatCardMessage([
            '┃ ✅ *Welcome System Enabled*',
            '┃ 📢 *Welcome and goodbye messages are now active.*'
        ]);

        await sock.sendMessage(chatId, { text: successMsg }, { quoted: message });
        return;
    }

    if (setting === 'off') {
        await addWelcome(chatId, false);

        const disabledMsg = formatCardMessage([
            '┃ 🛑 *Welcome System Disabled*',
            '┃ 🔕 *Welcome and goodbye messages are now turned off.*'
        ]);

        await sock.sendMessage(chatId, { text: disabledMsg }, { quoted: message });
        return;
    }

    // Default: Show current status when no valid on/off argument is given
    const currentStatus = await isWelcomeOn(chatId);
    const statusText = currentStatus ? '🟢 Enabled' : '🔴 Disabled';

    const statusMsg = formatCardMessage([
        '┃ ⚙️ *Welcome System Status*',
        `┃ 📌 *Current Status:* ${statusText}`,
        '┃ 💡 *Usage:*',
        '┃  • `.welcome on`',
        '┃  • `.welcome off`'
    ]);

    await sock.sendMessage(chatId, { text: statusMsg }, { quoted: message });
}

// .welcome command
async function welcomeCommand(sock, chatId, message) {
    if (!chatId.endsWith('@g.us')) {
        const errorMsg = formatCardMessage([
            '┃ ❌ *Invalid Chat Type*',
            '┃ 💡 *This command can only be used in groups.*'
        ]);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
        return;
    }

    const text = message.message?.conversation ||
        message.message?.extendedTextMessage?.text || '';

    const matchText = text.split(' ').slice(1).join(' ');

    await handleWelcome(sock, chatId, message, matchText);
}

function resolveParticipantIds(participant) {
    if (typeof participant === 'string') {
        return [participant];
    }

    if (!participant || typeof participant !== 'object') {
        return [String(participant)];
    }

    return [
        participant.phoneNumber,
        participant.jid,
        participant.id,
        participant.lid
    ].filter(Boolean);
}

function findMatchingParticipant(participants, ids) {
    return participants.find((p) =>
        ids.some((candidate) =>
            [p.id, p.lid, p.phoneNumber, p.jid]
                .filter(Boolean)
                .some((value) =>
                    String(value).split('@')[0].split(':')[0] ===
                    String(candidate).split('@')[0].split(':')[0]
                )
        )
    );
}

function getMentionInfo(participant, ids) {
    const mention = lidToMention([
        participant?.phoneNumber,
        participant?.id,
        participant?.lid,
        ...ids
    ]);

    const mentionJid = mention.jid || ids[0];
    const displayName = mention.number ||
        (mentionJid ? mentionJid.split('@')[0] : 'user');

    return {
        mentionTag: `@${displayName}`,
        mentions: mention.mentions.length
            ? mention.mentions
            : (mentionJid ? [mentionJid] : [])
    };
}

// Welcome event
async function handleJoinEvent(sock, id, participants) {
    try {
        if (!(await isWelcomeOn(id))) return;

        const groupMetadata = await sock.groupMetadata(id);
        const groupName = groupMetadata.subject;

        for (const participant of participants) {
            try {
                const ids = resolveParticipantIds(participant);
                let metaParticipant = null;

                try {
                    const fresh = await sock.groupMetadata(id);
                    metaParticipant = findMatchingParticipant(
                        fresh.participants,
                        ids
                    );
                } catch {}

                const { mentionTag, mentions } = getMentionInfo(
                    metaParticipant,
                    ids
                );

                const finalMessage = formatCardMessage([
                    '┃ 👋 *New Member Joined!*',
                    `┃ 👤 *User:* ${mentionTag}`,
                    `┃ 👥 *Total Members:* ${groupMetadata.participants.length}`,
                    `┃ 🏷️ *Group:* ${groupName}`
                ]);

                await sock.sendMessage(id, {
                    text: finalMessage,
                    mentions,
                    ...channelInfo
                });
            } catch (error) {
                console.error('Error sending welcome message item:', error);
            }
        }
    } catch (err) {
        console.error('Error in handleJoinEvent:', err);
    }
}

// Goodbye event
async function handleLeaveEvent(sock, id, participants) {
    try {
        if (!(await isWelcomeOn(id))) return;

        const groupMetadata = await sock.groupMetadata(id);
        const groupName = groupMetadata.subject;

        for (const participant of participants) {
            try {
                const ids = resolveParticipantIds(participant);
                let metaParticipant = null;

                try {
                    const fresh = await sock.groupMetadata(id);
                    metaParticipant = findMatchingParticipant(
                        fresh.participants,
                        ids
                    );
                } catch {}

                const { mentionTag, mentions } = getMentionInfo(
                    metaParticipant,
                    ids
                );

                const finalMessage = formatCardMessage([
                    '┃ 🚪 *Member Left*',
                    `┃ 👤 *User:* ${mentionTag}`,
                    `┃ 👥 *Remaining Members:* ${groupMetadata.participants.length}`,
                    `┃ 🏷️ *Group:* ${groupName}`
                ]);

                await sock.sendMessage(id, {
                    text: finalMessage,
                    mentions,
                    ...channelInfo
                });
            } catch (error) {
                console.error('Error sending goodbye message item:', error);
            }
        }
    } catch (err) {
        console.error('Error in handleLeaveEvent:', err);
    }
}

module.exports = {
    welcomeCommand,
    handleJoinEvent,
    handleLeaveEvent
};