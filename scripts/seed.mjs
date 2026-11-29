// One-time import of the old GitHub Pages content (seed/posts/*.md and
// seed/data/*.json) into an empty database. Refuses to touch a database that
// already has content, so it can never overwrite posts written in the admin.
//
//   SITE_DB=/path/to/site.db node scripts/seed.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load as loadYaml } from 'js-yaml';
import { dbPath, openDb, transaction } from '../src/lib/db.js';
import { SLUG_RE } from '../src/lib/markdown.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const POSTS = join(ROOT, 'seed', 'posts');
const DATA = join(ROOT, 'seed', 'data');
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "May 4, 2026", "May 04, 2026", "December 7, 2025" or "2026-05-04" -> "2026-05-04". */
export function isoDate(value) {
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    const text = String(value ?? '').trim().replace(/^"|"$/g, '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    const m = /^([A-Za-z]+) (\d{1,2}), (\d{4})$/.exec(text);
    if (!m) return null;
    const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    if (month < 0 || (m[1].length > 3 && !/^(january|february|march|april|may|june|july|august|september|october|november|december)$/i.test(m[1]))) return null;
    return `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

function readPosts() {
    const posts = [];
    for (const name of readdirSync(POSTS).filter((n) => n.endsWith('.md') && n !== '_template.md').sort()) {
        const text = readFileSync(join(POSTS, name), 'utf8').replace(/\r\n?/g, '\n');
        const m = /^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/.exec(text);
        if (!m) {
            console.log(`skip ${name}: no front matter`);
            continue;
        }
        const fm = loadYaml(m[1]) || {};
        const slug = name.slice(0, -3);
        const date = isoDate(fm.date);
        if (!SLUG_RE.test(slug) || !date) {
            console.log(`skip ${name}: bad slug or date ${JSON.stringify(fm.date)}`);
            continue;
        }
        const draft = fm.draft === true || String(fm.draft ?? '').toLowerCase() === 'true';
        posts.push({
            slug,
            title: String(fm.title || 'Untitled'),
            date,
            tag: String(fm.tag || ''),
            cover: String(fm.cover || ''),
            body: m[2],
            status: draft ? 'draft' : 'published',
        });
    }
    return posts;
}

const json = (name) => JSON.parse(readFileSync(join(DATA, name), 'utf8'));

function main() {
    const db = openDb();
    const existing = ['posts', 'projects', 'bookmarks', 'gems']
        .reduce((n, t) => n + db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n, 0);
    if (existing) {
        console.log(`${dbPath()} already has content; nothing imported.`);
        return;
    }
    const now = new Date().toISOString();
    const posts = readPosts();
    const projects = json('projects.json');
    const bookmarks = json('bookmarks.json');
    const gems = json('gems.json');

    transaction(db, () => {
        // Inserted in reverse so that, among entries sharing a date, the
        // newest-id-first order matches the old build's file order.
        const addPost = db.prepare(`INSERT INTO posts (slug, title, date, tag, cover, body, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
        for (const p of [...posts].reverse()) addPost.run(p.slug, p.title, p.date, p.tag, p.cover, p.body, p.status, now, now);

        const addProject = db.prepare('INSERT INTO projects (position, name, url, description, external, image) VALUES (?, ?, ?, ?, ?, ?)');
        projects.forEach((p, i) => addProject.run(i, String(p.name || ''), String(p.url || ''), String(p.description || ''), p.external ? 1 : 0, String(p.image || '')));

        const addBookmark = db.prepare('INSERT INTO bookmarks (title, url, tag, date, note) VALUES (?, ?, ?, ?, ?)');
        for (const b of [...bookmarks].reverse()) {
            const date = isoDate(b.date);
            if (!date) {
                console.log(`skip bookmark ${JSON.stringify(b.title)}: bad date`);
                continue;
            }
            addBookmark.run(String(b.title || ''), String(b.url || ''), String(b.tag || ''), date, String(b.note || ''));
        }

        const addGem = db.prepare('INSERT INTO gems (position, data) VALUES (?, ?)');
        gems.forEach((g, i) => addGem.run(i, JSON.stringify(g)));
    });
    console.log(`imported ${posts.length} posts, ${projects.length} projects, ${bookmarks.length} bookmarks, ${gems.length} gems into ${dbPath()}`);
}

main();
