// Nightly copy of the site database, checked by opening it again.
// Keeps the newest 30 copies. Run from cron on the server:
//
//   SITE_DB=~/data/irrssue/site.db BACKUP_DIR=~/irrssue-backups node scripts/backup.mjs
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import { dbPath } from '../src/lib/db.js';

const KEEP = 30;
const dir = process.env.BACKUP_DIR || './backups';
mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const target = join(dir, `site-${stamp}.db`);

const source = new DatabaseSync(dbPath(), { readOnly: true });
await backup(source, target);
source.close();

// A copy only counts once it opens, passes SQLite's own check and has the posts.
const copy = new DatabaseSync(target, { readOnly: true });
const check = copy.prepare('PRAGMA integrity_check').get().integrity_check;
const n = (table) => copy.prepare(`SELECT count(*) AS n FROM ${table}`).get().n;
const summary = `${n('posts')} posts, ${n('projects')} projects, ${n('bookmarks')} bookmarks, ${n('gems')} gems`;
copy.close();
if (check !== 'ok') {
    console.error(`[backup] ${target} FAILED its check: ${check}`);
    process.exit(1);
}
console.log(`[backup] wrote ${target} (${Math.round(statSync(target).size / 1024)} KB; ${summary}) verified`);

const old = readdirSync(dir).filter((f) => /^site-\d{8}T\d{6}Z\.db$/.test(f)).sort().slice(0, -KEEP);
for (const f of old) rmSync(join(dir, f));
if (old.length) console.log(`[backup] removed ${old.length} older copies`);
