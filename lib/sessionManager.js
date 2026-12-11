/**
 * ULTIMATE_100 - Compact Session Manager
 * Encodes creds.json + up to 3 important files into ULTIMATE_100~<gzip-base64>
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SESSION_PREFIX = 'ULTIMATE_100~';
const MAX_EXTRA_FILES = 3;

function isTempOrKeyFile(name) {
    return (
        name.endsWith('.tmp') ||
        name.startsWith('pre-key-') ||
        name.startsWith('session-') ||
        name.startsWith('sender-key-')
    );
}

function encodeSessionFromDir(sessionDir) {
    const entries = fs.readdirSync(sessionDir).filter((name) => {
        const fullPath = path.join(sessionDir, name);
        return fs.statSync(fullPath).isFile() && !isTempOrKeyFile(name);
    });

    if (!entries.includes('creds.json')) {
        throw new Error('creds.json not found');
    }

    const files = {};
    files['creds.json'] = fs.readFileSync(path.join(sessionDir, 'creds.json'), 'utf8');

    // Include at most 3 additional important files (e.g., app-state-sync files)
    const extraFiles = entries
        .filter((name) => name !== 'creds.json')
        .slice(0, MAX_EXTRA_FILES);

    for (const name of extraFiles) {
        files[name] = fs.readFileSync(path.join(sessionDir, name), 'utf8');
    }

    const payload = JSON.stringify({ v: 1, files });
    const compressed = zlib.gzipSync(Buffer.from(payload, 'utf8'));
    return SESSION_PREFIX + compressed.toString('base64');
}

function decodeSessionString(sessionId) {
    const cleaned = String(sessionId || '').trim();
    if (!cleaned) throw new Error('SESSION_ID is empty');

    const rawBase64 = cleaned.startsWith(SESSION_PREFIX)
        ? cleaned.slice(SESSION_PREFIX.length).replace(/\s+/g, '')
        : cleaned.replace(/\s+/g, '');

    const padded = rawBase64 + '='.repeat((4 - (rawBase64.length % 4)) % 4);
    const buf = Buffer.from(padded, 'base64');
    const json = zlib.gunzipSync(buf).toString('utf8');
    const parsed = JSON.parse(json);

    if (!parsed?.files?.['creds.json']) {
        throw new Error('Invalid session payload: missing creds.json');
    }

    return parsed.files;
}

function restoreSessionFromEnv(sessionDir, envSessionId = '') {
    const credsPath = path.join(sessionDir, 'creds.json');
    if (fs.existsSync(credsPath)) {
        return { restored: false, reason: 'already_exists' };
    }

    const sessionId = String(envSessionId || process.env.SESSION_ID || '').trim();
    if (!sessionId) {
        return { restored: false, reason: 'no_session_id' };
    }

    try {
        const files = decodeSessionString(sessionId);
        fs.mkdirSync(sessionDir, { recursive: true });

        for (const [name, content] of Object.entries(files)) {
            const safeName = path.basename(name);
            fs.writeFileSync(path.join(sessionDir, safeName), content, 'utf8');
        }

        return {
            restored: true,
            reason: 'restored_from_session_id',
            filesRestored: Object.keys(files).length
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