const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const ANTICALL_PATH = path.join(DATA_DIR, 'anticall.json');

// ==========================================
// UI CARD FORMATTER
// ==========================================

function formatCardMessage(titleLines) {
    const content = titleLines.join('\n');
    return (
        `╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n` +
        `${content}\n` +
        `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
        `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀ᴛᴇ_𝟏𝟎𝟎_`
    );
}

// ==========================================
// STATE MANAGEMENT
// ==========================================

function readState() {
    try {
        if (!fs.existsSync(ANTICALL_PATH)) {
            return { enabled: false };
        }

        const raw = fs.readFileSync(ANTICALL_PATH, 'utf8');
        const data = JSON.parse(raw || '{}');

        return { enabled: Boolean(data.enabled) };

    } catch (err) {
        console.error('Anticall state error:', err);
        return { enabled: false };
    }
}

function writeState(enabled) {
    try {
        if (!fs.existsSync(DATA_DIR)) {
            fs.mkdirSync(DATA_DIR, { recursive: true });
        }

        fs.writeFileSync(
            ANTICALL_PATH,
            JSON.stringify({ enabled: Boolean(enabled) }, null, 2)
        );

        return true;

    } catch (err) {
        console.error('Failed to write anticall state:', err);
        return false;
    }
}

// ==========================================
// ANTICALL COMMAND
// ==========================================

async function anticallCommand(sock, chatId, message, args) {
    const state = readState();

    const rawArgs = Array.isArray(args)
        ? args.join(' ')
        : (args || '');

    const sub = rawArgs.trim().toLowerCase();

    if (sub !== 'on' && sub !== 'off') {
        const statusText = state.enabled ? '🟢 Enabled' : '🔴 Disabled';
        const menuCard = formatCardMessage([
            '┃ 📵 *Anticall Protection Settings*',
            `┃ 📌 *Status:* ${statusText}`,
            '┃',
            '┃ 💡 *Usage:*',
            '┃  • `.anticall on`',
            '┃  • `.anticall off`'
        ]);
        return sock.sendMessage(chatId, { text: menuCard }, { quoted: message });
    }

    const enable = sub === 'on';

    if (!writeState(enable)) {
        const errCard = formatCardMessage([
            '┃ ❌ *System Error*',
            '┃ ⚠️ *Failed to update anticall settings.*'
        ]);
        return sock.sendMessage(chatId, { text: errCard }, { quoted: message });
    }

    const toggleCard = formatCardMessage([
        enable ? '┃ ✅ *Anticall Enabled*' : '┃ 🛑 *Anticall Disabled*',
        enable 
            ? '┃ 🛡️ *Incoming calls will now be automatically rejected.*' 
            : '┃ ⚠️ *Call protection is deactivated.*'
    ]);

    return sock.sendMessage(chatId, { text: toggleCard }, { quoted: message });
}

// ==========================================
// INCOMING CALL HANDLER
// ==========================================

function registerAnticallHandler(sock) {
    sock.ev.on('call', async (calls) => {
        try {
            if (!readState().enabled) return;

            for (const call of calls) {
                if (call.status !== 'offer') continue;

                try {
                    console.log(`📵 Anticall: Rejecting incoming call from ${call.from}`);
                    await sock.rejectCall(call.id, call.from);
                    console.log('✅ Incoming call rejected successfully.');
                } catch (err) {
                    console.error('Anticall rejection error:', err.message);
                }
            }
        } catch (err) {
            console.error('Anticall event error:', err);
        }
    });

    console.log('📵 Anticall event handler registered.');
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    anticallCommand,
    registerAnticallHandler,
    readState
};