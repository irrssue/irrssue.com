// Read side of the site: what the public pages show.
import { getDb } from './db.js';
import { firstParagraph, safeAssetUrl, safeHttpUrl, safeRelativeUrl } from './markdown.js';

export const MAX_HOME_POSTS = 3;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];

/** "2026-07-30" -> { year, month, day } without any time-zone drift. */
export function parts(iso) {
    const [year, month, day] = iso.split('-').map(Number);
    return { year, month, day };
}

export function fullDate(iso) {
    const { year, month, day } = parts(iso);
    return `${MONTHS[month - 1]} ${day}, ${year}`;
}

export function shortDate(iso) {
    const { month, day } = parts(iso);
    return `${MONTHS[month - 1].slice(0, 3)} ${day}`;
}

export function postUrl(post) {
    return `/writing/${parts(post.date).year}/${post.slug}/`;
}

function withUrl(post) {
    return { ...post, url: postUrl(post) };
}

/** Published posts, newest first. */
export function publishedPosts() {
    return getDb()
        .prepare(`SELECT * FROM posts WHERE status = 'published' ORDER BY date DESC, id DESC`)
        .all()
        .map(withUrl);
}

/** A published post by its address, or null. */
export function findPublishedPost(year, slug) {
    const post = getDb()
        .prepare(`SELECT * FROM posts WHERE status = 'published' AND slug = ?`)
        .get(slug);
    if (!post || String(parts(post.date).year) !== String(year)) return null;
    return withUrl(post);
}

export function postDescription(post) {
    return firstParagraph(post.body);
}

/** Projects with any unsafe address left out, in their saved order. */
export function projects() {
    return getDb()
        .prepare('SELECT * FROM projects ORDER BY position, id')
        .all()
        .flatMap((p) => {
            const external = Boolean(p.external);
            const url = external ? safeHttpUrl(p.url) : safeRelativeUrl(p.url);
            if (!url) return [];
            const image = p.image ? safeAssetUrl(p.image) : '';
            if (p.image && !image) return [];
            return [{ ...p, url, image, external }];
        });
}

/** Bookmarks with a valid date and address, newest first. */
export function bookmarks() {
    return getDb()
        .prepare('SELECT * FROM bookmarks ORDER BY date DESC, id DESC')
        .all()
        .flatMap((b) => {
            const url = safeHttpUrl(b.url);
            if (!url || !DATE_RE.test(b.date)) return [];
            const host = new URL(url).hostname.replace(/^www\./, '');
            return [{ ...b, url, host }];
        });
}

/** Entries grouped by calendar year, newest year first. */
export function byYear(entries) {
    const groups = new Map();
    for (const entry of entries) {
        const year = String(parts(entry.date).year);
        if (!groups.has(year)) groups.set(year, []);
        groups.get(year).push(entry);
    }
    return [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}
