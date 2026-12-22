// Write side: everything the admin saves, checked before it reaches the
// database. Each function returns { errors } or the saved row.
import { getDb, transaction } from './db.js';
import { DATE_RE, takenDate } from './content.js';
import { SLUG_RE, safeAssetUrl, safeHttpUrl, safeRelativeUrl } from './markdown.js';

const text = (value, max = 500) => String(value ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const stamp = () => new Date().toISOString();

export function validDate(iso) {
    if (!DATE_RE.test(iso)) return false;
    const d = new Date(`${iso}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

export function today() {
    // The site's owner writes from New York; "today" is their date.
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
}

/** "How I Build irrssue.com!" -> "how-i-build-irrssue-com" */
export function slugify(title) {
    return String(title ?? '')
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80)
        .replace(/-+$/, '');
}

// ── Posts ────────────────────────────────────────────────

export function allPosts() {
    return getDb().prepare('SELECT * FROM posts ORDER BY date DESC, id DESC').all();
}

export function getPost(id) {
    return getDb().prepare('SELECT * FROM posts WHERE id = ?').get(Number(id)) || null;
}

/** Reads and checks a post form. */
export function readPostForm(form, id = null) {
    const post = {
        title: text(form.get('title'), 200),
        slug: text(form.get('slug'), 100) || slugify(form.get('title')),
        date: text(form.get('date'), 10),
        cover: text(form.get('cover'), 1000),
        body: String(form.get('body') ?? '').replace(/\r\n?/g, '\n'),
    };
    const errors = {};
    if (!post.title) errors.title = 'Give the post a title.';
    if (!SLUG_RE.test(post.slug)) errors.slug = 'Use letters, numbers and single dashes only.';
    else {
        const clash = getDb().prepare('SELECT id FROM posts WHERE slug = ? AND id IS NOT ?').get(post.slug, id);
        if (clash) errors.slug = 'Another post already uses this address.';
    }
    if (!validDate(post.date)) errors.date = 'Pick a date.';
    if (post.cover && !safeAssetUrl(post.cover)) errors.cover = 'Use an https:// link or a path on this site.';
    if (post.body.length > 1_000_000) errors.body = 'This post is longer than 1 MB.';
    return { post, errors };
}

export function createPost(post, status) {
    const now = stamp();
    const result = getDb()
        .prepare(`INSERT INTO posts (slug, title, date, tag, cover, body, status, created_at, updated_at)
            VALUES (?, ?, ?, '', ?, ?, ?, ?, ?)`)
        .run(post.slug, post.title, post.date, post.cover, post.body, status, now, now);
    return Number(result.lastInsertRowid);
}

export function updatePost(id, post, status) {
    getDb()
        .prepare(`UPDATE posts SET slug = ?, title = ?, date = ?, cover = ?, body = ?, status = ?, updated_at = ?
            WHERE id = ?`)
        .run(post.slug, post.title, post.date, post.cover, post.body, status, stamp(), Number(id));
}

export function deletePost(id) {
    getDb().prepare('DELETE FROM posts WHERE id = ?').run(Number(id));
}

// ── Projects ─────────────────────────────────────────────

export function allProjects() {
    return getDb().prepare('SELECT * FROM projects ORDER BY position, id').all();
}

export function readProjectForm(form) {
    const project = {
        name: text(form.get('name'), 100),
        url: text(form.get('url'), 1000),
        description: text(form.get('description'), 300),
        image: text(form.get('image'), 1000),
        external: form.get('external') ? 1 : 0,
    };
    const errors = {};
    if (!project.name) errors.name = 'Give it a name.';
    const urlOk = project.external ? safeHttpUrl(project.url) : safeRelativeUrl(project.url);
    if (!urlOk) errors.url = project.external ? 'Use a full https:// link.' : 'Use a path on this site, like /echoes/.';
    if (project.image && !safeAssetUrl(project.image)) errors.image = 'Use an https:// link or a path on this site.';
    return { project, errors };
}

export function saveProject(id, p) {
    const db = getDb();
    if (id) {
        db.prepare('UPDATE projects SET name = ?, url = ?, description = ?, image = ?, external = ? WHERE id = ?')
            .run(p.name, p.url, p.description, p.image, p.external, Number(id));
    } else {
        const next = db.prepare('SELECT coalesce(max(position), -1) + 1 AS n FROM projects').get().n;
        db.prepare('INSERT INTO projects (position, name, url, description, image, external) VALUES (?, ?, ?, ?, ?, ?)')
            .run(next, p.name, p.url, p.description, p.image, p.external);
    }
}

/** Moves a project or gem one place up (-1) or down (+1). */
export function move(table, id, direction) {
    if (table !== 'projects' && table !== 'gems') throw new Error('bad table');
    const db = getDb();
    transaction(db, () => {
        const rows = db.prepare(`SELECT id FROM ${table} ORDER BY position, id`).all().map((r) => r.id);
        const from = rows.indexOf(Number(id));
        const to = from + direction;
        if (from < 0 || to < 0 || to >= rows.length) return;
        [rows[from], rows[to]] = [rows[to], rows[from]];
        const set = db.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`);
        rows.forEach((rowId, i) => set.run(i, rowId));
    });
}

export function deleteRow(table, id) {
    if (!['projects', 'bookmarks', 'gems'].includes(table)) throw new Error('bad table');
    getDb().prepare(`DELETE FROM ${table} WHERE id = ?`).run(Number(id));
}

// ── Bookmarks ────────────────────────────────────────────

export function allBookmarks() {
    return getDb().prepare('SELECT * FROM bookmarks ORDER BY date DESC, id DESC').all();
}

export function readBookmarkForm(form) {
    const bookmark = {
        title: text(form.get('title'), 200),
        url: text(form.get('url'), 1000),
        tag: text(form.get('tag'), 40),
        date: text(form.get('date'), 10) || today(),
        note: text(form.get('note'), 1000),
    };
    const errors = {};
    if (!bookmark.title) errors.title = 'Give it a title.';
    if (!safeHttpUrl(bookmark.url)) errors.url = 'Use a full https:// link.';
    if (!validDate(bookmark.date)) errors.date = 'Pick a date.';
    return { bookmark, errors };
}

export function saveBookmark(id, b) {
    const db = getDb();
    if (id) {
        db.prepare('UPDATE bookmarks SET title = ?, url = ?, tag = ?, date = ?, note = ? WHERE id = ?')
            .run(b.title, b.url, b.tag, b.date, b.note, Number(id));
    } else {
        db.prepare('INSERT INTO bookmarks (title, url, tag, date, note) VALUES (?, ?, ?, ?, ?)')
            .run(b.title, b.url, b.tag, b.date, b.note);
    }
}

// ── Gems (photos with their camera details) ──────────────

export const GEM_FIELDS = [
    ['title', 'Title'], ['src', 'Photo or video link'], ['type', 'Type (photo or video)'],
    ['orient', 'Orientation (landscape or portrait)'], ['taken', 'Date taken (2025-12-07, 2025-12 or 2025)'],
    ['desc', 'Story'], ['place', 'Place'],
    ['coords', 'Coordinates'], ['maps', 'Map link'], ['camera', 'Camera'], ['lens', 'Lens'],
    ['iso', 'ISO'], ['aperture', 'Aperture'], ['shutter', 'Shutter'],
];

export function allGems() {
    return getDb().prepare('SELECT * FROM gems ORDER BY position, id').all()
        .map((row) => ({ id: row.id, data: JSON.parse(row.data) }));
}

export function readGemForm(form, existing = {}) {
    const gem = { ...existing };
    for (const [key] of GEM_FIELDS) gem[key] = text(form.get(key), key === 'desc' ? 2000 : 1000);
    gem.id = slugify(gem.title) || existing.id || '';
    const errors = {};
    if (!gem.title) errors.title = 'Give it a title.';
    if (!safeHttpUrl(gem.src)) errors.src = 'Use a full https:// link (upload the file first).';
    if (gem.maps && !safeHttpUrl(gem.maps)) errors.maps = 'Use a full https:// link.';
    if (gem.taken && !takenDate(gem.taken)) errors.taken = 'Write it like 2025-12-07, 2025-12 or 2025.';
    return { gem, errors };
}

export function saveGem(id, gem) {
    const db = getDb();
    if (id) {
        db.prepare('UPDATE gems SET data = ? WHERE id = ?').run(JSON.stringify(gem), Number(id));
    } else {
        const next = db.prepare('SELECT coalesce(max(position), -1) + 1 AS n FROM gems').get().n;
        db.prepare('INSERT INTO gems (position, data) VALUES (?, ?)').run(next, JSON.stringify(gem));
    }
}

export function getGem(id) {
    const row = getDb().prepare('SELECT * FROM gems WHERE id = ?').get(Number(id));
    return row ? JSON.parse(row.data) : null;
}

export function counts() {
    const db = getDb();
    const one = (sql) => db.prepare(sql).get().n;
    return {
        published: one(`SELECT count(*) AS n FROM posts WHERE status = 'published'`),
        drafts: one(`SELECT count(*) AS n FROM posts WHERE status = 'draft'`),
        projects: one('SELECT count(*) AS n FROM projects'),
        bookmarks: one('SELECT count(*) AS n FROM bookmarks'),
        gems: one('SELECT count(*) AS n FROM gems'),
    };
}
