/**
 * ULTIMATE_100 - A WhatsApp Bot
 * Weather Command - Fetch live weather updates with custom card styling
 */

const axios = require('axios');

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

async function weatherCommand(sock, chatId, message, query) {
    try {
        if (!query) {
            const errorMsg = formatCardMessage([
                '┃ ❌ *Missing City Name!*',
                '┃ 💡 *Usage:* `.weather <city name>`',
                '┃ 📌 *Example:* `.weather Nairobi`'
            ]);
            await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
            return;
        }

        const apiKey = '060a6bcfa19809c2cd4d97a212b19273';
        const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(query)}&units=metric&appid=${apiKey}`;

        const response = await axios.get(url);
        const data = response.data;

        const cityName = data.name;
        const country = data.sys.country;
        const temp = data.main.temp;
        const feelsLike = data.main.feels_like;
        const humidity = data.main.humidity;
        const windSpeed = data.wind.speed;
        const description = data.weather[0].description;
        const capitalizedCondition = description.charAt(0).toUpperCase() + description.slice(1);

        const cardLines = [
            '┃ 🌤️ *Weather Report*',
            `┃ 📍 *City:* ${cityName}, ${country}`,
            `┃ ☁️ *Condition:* ${capitalizedCondition}`,
            `┃ 🌡️ *Temperature:* ${temp}°C`,
            `┃ 🌡️ *Feels Like:* ${feelsLike}°C`,
            `┃ 💧 *Humidity:* ${humidity}%`,
            `┃ 💨 *Wind Speed:* ${windSpeed} m/s`
        ];

        const weatherText = formatCardMessage(cardLines);
        await sock.sendMessage(chatId, { text: weatherText }, { quoted: message });

    } catch (error) {
        console.error('Error in weather command:', error);
        const errorMsg = formatCardMessage([
            '┃ ❌ *Weather Fetch Failed!*',
            '┃ ⚠️ *Could not retrieve weather data. Check the city name.*'
        ]);
        await sock.sendMessage(chatId, { text: errorMsg }, { quoted: message });
    }
}

module.exports = weatherCommand;