const fetch = require('node-fetch');

async function bibleCommand(sock, chatId, message, args = '') {
    try {
        const rawText =
            message.message?.conversation ||
            message.message?.extendedTextMessage?.text ||
            '';
        let queryText = (args || rawText.replace(/^\.bible\s*/i, '')).trim();

        if (queryText) {
            // Automatically convert queries like "john 3 16" or "genesis 1 1-3" into "john 3:16" or "genesis 1:1-3"
            const chapterVerseRegex = /^(.+?)\s+(\d+)\s+(\d+)(?:-(\d+))?$/i;
            if (chapterVerseRegex.test(queryText)) {
                queryText = queryText.replace(chapterVerseRegex, (match, book, ch, vs, endVs) => {
                    return `${book} ${ch}:${vs}${endVs ? '-' + endVs : ''}`;
                });
            }
        }

        const url = queryText
            ? `https://bible-api.com/${queryText.replace(/\s+/g, '+')}`
            : 'https://bible-api.com/data/web/random';

        const response = await fetch(url);
        const data = await response.json();

        let reference, verseText, translation;

        if (data.random_verse) {
            const rv = data.random_verse;
            reference = `${rv.book} ${rv.chapter}:${rv.verse}`;
            verseText = rv.text.trim();
            translation = data.translation?.name || 'World English Bible';
        } else if (data.text) {
            reference = data.reference;
            verseText = data.text.trim();
            translation = data.translation_name || 'World English Bible';
        } else {
            return sock.sendMessage(chatId, {
                text: '╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n' +
                      '┃ ❌ *Verse not found!*\n' +
                      '┃ 💡 *Example: .bible john 3 16*\n' +
                      '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
                      '> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_',
                quoted: message
            });
        }

        const bibleCard = (
            `╭╼━≪• 📖 BIBLE VERSE •≫━╾╮\n` +
            `┃ 📌 *${reference}* (${translation})\n` +
            `╰━━━━━━━━━━━━━━━━━━━╯\n\n` +
            `"${verseText}"\n\n` +
            `> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_`
        );

        await sock.sendMessage(chatId, { text: bibleCard }, { quoted: message });

    } catch (error) {
        console.error('❌ Bible command error:', error.message);
        await sock.sendMessage(chatId, {
            text: '╭╼━≪• 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎 •≫━╾╮\n' +
                  '┃ ❌ *Failed to fetch Bible verse right now.*\n' +
                  '╰━━━━━━━━━━━━━━━━━━━╯\n\n' +
                  '> _⚡ ᴘᴏᴡᴇʀᴇᴅ ʙʏ 𝐔𝐋𝐓𝐈𝐌𝐀𝐓𝐄_𝟏𝟎𝟎_',
            quoted: message
        });
    }
}

module.exports = bibleCommand;