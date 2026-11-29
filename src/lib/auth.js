// The admin login: one password, stored only as a slow salted hash, and
// sessions kept as hashed random tokens in an HttpOnly cookie.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { getDb, transaction } from './db.js';

const scryptAsync = promisify(scrypt);

export const COOKIE = 'irrssue_admin';
const SESSION_DAYS = 30;
const SETUP_MINUTES = 60;
export const MIN_PASSWORD = 12;
const KEY = { N: 65536, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const now = () => Date.now();

export async function hashPassword(password) {
    const salt = randomBytes(16);
    const hash = await scryptAsync(password, salt, 64, KEY);
    return ['scrypt', KEY.N, KEY.r, KEY.p, salt.toString('base64'), hash.toString('base64')].join('$');
}

export async function checkPassword(password, stored) {
    const [kind, N, r, p, salt, hash] = String(stored || '').split('$');
    if (kind !== 'scrypt' || !salt || !hash) return false;
    const expected = Buffer.from(hash, 'base64');
    const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length, {
        N: Number(N), r: Number(r), p: Number(p), maxmem: KEY.maxmem,
    });
    return timingSafeEqual(actual, expected);
}

export function hasPassword() {
    return Boolean(getDb().prepare(`SELECT 1 FROM settings WHERE key = 'admin_password'`).get());
}

function storedPassword() {
    return getDb().prepare(`SELECT value FROM settings WHERE key = 'admin_password'`).get()?.value;
}

// ── Sessions ─────────────────────────────────────────────

export function startSession(cookies) {
    const token = randomBytes(32).toString('base64url');
    const db = getDb();
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now());
    db.prepare('INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)')
        .run(sha256(token), now(), now() + SESSION_DAYS * 86400e3);
    cookies.set(COOKIE, token, {
        path: '/admin/',
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        maxAge: SESSION_DAYS * 86400,
    });
}

export function currentSession(cookies) {
    const token = cookies.get(COOKIE)?.value;
    if (!token) return null;
    const row = getDb().prepare('SELECT * FROM sessions WHERE token_hash = ?').get(sha256(token));
    return row && row.expires_at > now() ? row : null;
}

export function endSession(cookies) {
    const token = cookies.get(COOKIE)?.value;
    if (token) getDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
    cookies.delete(COOKIE, { path: '/admin/' });
}

// ── Sign-in attempts ─────────────────────────────────────
// At most 8 wrong passwords per address and 40 overall in 15 minutes.

const WINDOW = 15 * 60e3;
const attempts = new Map();

function bucket(key) {
    const entry = attempts.get(key);
    if (!entry || entry.reset < now()) {
        const fresh = { count: 0, reset: now() + WINDOW };
        attempts.set(key, fresh);
        return fresh;
    }
    return entry;
}

export function signInBlocked(ip) {
    return bucket(`ip:${ip}`).count >= 8 || bucket('all').count >= 40;
}

function failed(ip) {
    bucket(`ip:${ip}`).count++;
    bucket('all').count++;
}

/** Checks the password; true when it is right and sign-in may proceed. */
export async function signIn(password, ip) {
    if (signInBlocked(ip)) return false;
    const ok = typeof password === 'string' && password.length <= 1024
        && await checkPassword(password, storedPassword());
    if (!ok) failed(ip);
    return ok;
}

/** The visitor's address: Cloudflare's header when the request came through the tunnel. */
export function clientIp(request, fallback) {
    return request.headers.get('cf-connecting-ip') || fallback || 'unknown';
}

// ── Setup links ──────────────────────────────────────────
// scripts/admin-link.mjs makes a one-time link for choosing the password.

export function createSetupToken() {
    const token = randomBytes(32).toString('base64url');
    const db = getDb();
    db.prepare('DELETE FROM setup_tokens WHERE expires_at < ?').run(now());
    db.prepare('INSERT INTO setup_tokens (token_hash, expires_at) VALUES (?, ?)')
        .run(sha256(token), now() + SETUP_MINUTES * 60e3);
    return token;
}

export function setupTokenValid(token) {
    if (!token) return false;
    const row = getDb().prepare('SELECT * FROM setup_tokens WHERE token_hash = ?').get(sha256(String(token)));
    return Boolean(row && row.expires_at > now());
}

/** Uses up the link, saves the new password and signs every old session out. */
export async function setPasswordWithToken(token, password) {
    if (!setupTokenValid(token)) return false;
    const hash = await hashPassword(password);
    const db = getDb();
    return transaction(db, () => {
        const used = db.prepare('DELETE FROM setup_tokens WHERE token_hash = ? AND expires_at > ?')
            .run(sha256(String(token)), now());
        if (!used.changes) return false;
        db.prepare(`INSERT INTO settings (key, value) VALUES ('admin_password', ?)
            ON CONFLICT (key) DO UPDATE SET value = excluded.value`).run(hash);
        db.prepare('DELETE FROM sessions').run();
        return true;
    });
}
