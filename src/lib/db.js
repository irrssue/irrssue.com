// The site's one database: posts, projects, bookmarks, gems and the admin
// login. A single SQLite file (SITE_DB, default ./data/site.db), backed up
// nightly by scripts/backup.mjs.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const MIGRATIONS = [
    `
    CREATE TABLE posts (
        id INTEGER PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
        title TEXT NOT NULL,
        date TEXT NOT NULL,
        tag TEXT NOT NULL DEFAULT '',
        cover TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
    CREATE INDEX posts_by_date ON posts (status, date DESC);
    CREATE TABLE projects (
        id INTEGER PRIMARY KEY,
        position INTEGER NOT NULL,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        external INTEGER NOT NULL DEFAULT 1,
        image TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE bookmarks (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        tag TEXT NOT NULL DEFAULT '',
        date TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE gems (
        id INTEGER PRIMARY KEY,
        position INTEGER NOT NULL,
        data TEXT NOT NULL
    );
    CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
    CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
    );
    CREATE TABLE setup_tokens (
        token_hash TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
    );
    `,
];

let db;

export function dbPath() {
    return resolve(process.env.SITE_DB || './data/site.db');
}

export function openDb(path = dbPath()) {
    mkdirSync(dirname(path), { recursive: true });
    const conn = new DatabaseSync(path);
    conn.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
    const version = conn.prepare('PRAGMA user_version').get().user_version;
    for (let v = version; v < MIGRATIONS.length; v++) {
        conn.exec('BEGIN');
        try {
            conn.exec(MIGRATIONS[v]);
            conn.exec(`PRAGMA user_version = ${v + 1}`);
            conn.exec('COMMIT');
        } catch (error) {
            conn.exec('ROLLBACK');
            throw error;
        }
    }
    return conn;
}

/** The shared connection for the running site. */
export function getDb() {
    if (!db) db = openDb();
    return db;
}

/** Run fn inside one transaction; everything or nothing is saved. */
export function transaction(conn, fn) {
    conn.exec('BEGIN IMMEDIATE');
    try {
        const result = fn();
        conn.exec('COMMIT');
        return result;
    } catch (error) {
        conn.exec('ROLLBACK');
        throw error;
    }
}
