/**
 * ULTIMATE_100 - Compact Session Manager
 * Encodes creds.json + optional app-state-sync files into ULTIMATE_100~<gzip-base64>
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SESSION_PREFIX = 'ULTIMATE_100~';
const MAX_EXTRA_FILES = 3;
const MAX_DECOMPRESSED_BYTES = 2 * 1024 * 1024; // 2 MB guard against zip bombs

function isTempOrKeyFile(name) {
    return (
        name.endsWith('.tmp') ||
        name.endsWith('.bak') ||
        name.startsWith('pre-key-') ||
        name.startsWith('session-') ||
        name.startsWith('sender-key-')
    );
}

function encodeSessionFromDir(sessionDir) {
    const entries = fs
        .readdirSync(sessionDir, { withFileTypes: true })
        .filter((d) => d.isFile() && !isTempOrKeyFile(d.name))
        .map((d) => d.name)
        .sort((a, b) => {
            if (a === 'creds.json') return -1;
            if (b === 'creds.json') return 1;
            const aSync = a.startsWith('app-state-sync-') ? 0 : 1;
            const bSync = b.startsWith('app-state-sync-') ? 0 : 1;
            return aSync - bSync || a.localeCompare(b);
        });

    if (!entries.includes('creds.json')) {
        throw new Error('creds.json not found');
    }

    const files = {};
    files['creds.json'] = fs.readFileSync(path.join(sessionDir, 'creds.json'), 'utf8');

    const extraFiles = entries
        .filter((name) => name !== 'creds.json')
        .slice(0, MAX_EXTRA_FILES);

    for (const name of extraFiles) {
        files[name] = fs.readFileSync(path.join(sessionDir, name), 'utf8');
    }

    const payload = JSON.stringify({ v: 1, files });
    const compressed = zlib.gzipSync(Buffer.from(payload, 'utf8'), { level: 9 });
    return SESSION_PREFIX + compressed.toString('base64');
}

function decodeSessionString(sessionId) {
    const cleaned = String(sessionId || '').trim();
    if (!cleaned) throw new Error('SESSION_ID is empty');

    const rawBase64 = (
        cleaned.startsWith(SESSION_PREFIX)
            ? cleaned.slice(SESSION_PREFIX.length)
            : cleaned
    )
        .replace(/\s+/g, '')
        .replace(/=+$/, '');

    if (!/^[A-Za-z0-9+/]+$/.test(rawBase64)) {
        throw new Error('Invalid base64 characters in SESSION_ID');
    }

    const padded = rawBase64 + '='.repeat((4 - (rawBase64.length % 4)) % 4);
    const buf = Buffer.from(padded, 'base64');

    if (buf.length < 2 || buf[0] !== 0x1f || buf[1] !== 0x8b) {
        throw new Error('Invalid session payload: expected gzip stream');
    }

    const json = zlib.gunzipSync(buf, { maxOutputLength: MAX_DECOMPRESSED_BYTES }).toString('utf8');
    const parsed = JSON.parse(json);

    if (parsed?.v !== 1 || typeof parsed?.files?.['creds.json'] !== 'string') {
        throw new Error('Invalid session payload: missing or corrupt creds.json');
    }

    return parsed.files;
}

function writeFileAtomic(targetPath, content) {
    const dir = path.dirname(targetPath);
    const tmpPath = path.join(dir, `.${path.basename(targetPath)}.${process.pid}.tmp`);
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, targetPath);
}

function restoreSessionFromEnv(sessionDir, envSessionId = '') {
    const credsPath = path.join(sessionDir, 'creds.json');
    if (fs.existsSync(credsPath)) {
        try {
            JSON.parse(fs.readFileSync(credsPath, 'utf8'));
            return { restored: false, reason: 'already_exists' };
        } catch {
            // Corrupt partial creds.json from an interrupted boot; allow re-restore
        }
    }

    const sessionId = String(envSessionId || process.env.SESSION_ID || '').trim();
    if (!sessionId) {
        return { restored: false, reason: 'no_session_id' };
    }

    try {
        const files = decodeSessionString(sessionId);
        fs.mkdirSync(sessionDir, { recursive: true });

        let filesRestored = 0;
        for (const [name, content] of Object.entries(files)) {
            const safeName = path.basename(name);
            if (!safeName || safeName === '.' || safeName === '..') continue;
            if (safeName === 'creds.json') continue; // Write creds.json last so it acts as commit marker
            writeFileAtomic(path.join(sessionDir, safeName), content);
            filesRestored += 1;
        }

        writeFileAtomic(credsPath, files['creds.json']);
        filesRestored += 1;

        return {
            restored: true,
            reason: 'restored_from_session_id',
            filesRestored
        };
    } catch (err) {
        console.error('[SESSION_MANAGER] Restore error:', err.message);
        return { restored: false, reason: err.message };
    }
}

module.exports = {
    SESSION_PREFIX,
    encodeSessionFromDir,
    decodeSessionString,
    restoreSessionFromEnv
};
q
