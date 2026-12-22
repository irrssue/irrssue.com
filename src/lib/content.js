// Read side of the site: what the public pages show.
import { getDb } from './db.js';
import { firstParagraph, safeAssetUrl, safeHttpUrl, safeRelativeUrl, stripComments } from './markdown.js';

export const MAX_HOME_POSTS = 3;
export const WORDS_PER_MINUTE = 220;
export const PEEK_LIMIT = 200;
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

/** "2026-07-30" -> "July 30" */
export function monthDay(iso) {
    const { month, day } = parts(iso);
    return `${MONTHS[month - 1]} ${day}`;
}

/** When a photo was taken, as much as is known: "2025-12-07" -> "Dec 7, 2025",
    "2025-12" -> "Dec 2025", "2025" -> "2025". Anything else -> null. */
export function takenDate(value) {
    const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(value ?? '').trim());
    if (!m) return null;
    const [, y, mo, d] = m;
    const year = Number(y);
    const month = mo ? Number(mo) : 0;
    const day = d ? Number(d) : 0;
    if (year < 1800 || month > 12 || (mo && month < 1)) return null;
    if (d) {
        const check = new Date(Date.UTC(year, month - 1, day));
        if (check.getUTCDate() !== day || check.getUTCMonth() !== month - 1) return null;
        return { iso: `${y}-${mo}-${d}`, text: `${MONTHS[month - 1].slice(0, 3)} ${day}, ${year}` };
    }
    if (mo) return { iso: `${y}-${mo}`, text: `${MONTHS[month - 1].slice(0, 3)} ${year}` };
    return { iso: y, text: y };
}

/** "2026-07-30" -> "Jul 30, 2026" */
export function longDate(iso) {
    const { year } = parts(iso);
    return `${shortDate(iso)}, ${year}`;
}

export function postUrl(post) {
    return `/writing/${parts(post.date).year}/${post.slug}/`;
}

const FENCE_LINE = /^ {0,3}(`{3,}|~{3,})/;

/** Markdown down to the words a reader sees: no code blocks, link targets,
    images, markup characters or stray tags. */
function plainText(markdown) {
    const lines = [];
    let fence = '';
    for (const line of stripComments(String(markdown ?? '').replace(/\r\n?/g, '\n')).split('\n')) {
        const opener = FENCE_LINE.exec(line);
        if (fence) {
            if (opener && opener[1][0] === fence[0] && opener[1].length >= fence.length) fence = '';
            continue;
        }
        if (opener) {
            fence = opener[1];
            continue;
        }
        lines.push(line);
    }
    return lines.join('\n')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/<[^>]+>/g, ' ');
}

function cleanLine(line) {
    return line
        .replace(/^ {0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d{1,9}[.)]\s+)/, '')
        .replace(/[*_`~]/g, '')
        .trim();
}

/** About how many minutes a post takes to read: 220 words a minute, code
    blocks not counted, never less than one. */
export function readingMinutes(body) {
    const words = plainText(body).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/** The opening of a post as plain text: its first paragraph of prose, and
    the ones after it while that is still short, cut at a word near `limit`
    characters. A heading or other non-prose line after the start ends it. */
export function openingText(body, limit = PEEK_LIMIT) {
    const words = [];
    let started = false;
    const length = () => words.join(' ').length;
    for (const line of plainText(body).split('\n')) {
        const t = line.trim();
        if (!t) {
            if (started && length() >= limit * 0.6) break;
            continue;
        }
        if (/^(#|!|---|\||<)/.test(t)) {
            if (started) break;
            continue;
        }
        const clean = cleanLine(t);
        if (clean) {
            words.push(clean);
            started = true;
        }
    }
    const text = words.join(' ').replace(/\s+/g, ' ').trim();
    if (text.length <= limit) return text;
    const cut = text.slice(0, limit - 1);
    const space = cut.lastIndexOf(' ');
    return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.\-–—]+$/, '')}…`;
}

/** A post's tag as a topic name: "homelab" reads "Homelab"; "MacOS" stays. */
export function topicName(tag) {
    const t = String(tag ?? '').trim();
    if (!t) return '';
    return t === t.toLowerCase() ? t[0].toUpperCase() + t.slice(1) : t;
}

/** "AI · about 12 min read", or just the reading time for a post without a tag. */
export function peekLabel(post) {
    const minutes = `about ${readingMinutes(post.body)} min read`;
    const topic = topicName(post.tag);
    return topic ? `${topic} · ${minutes}` : minutes;
}

function withUrl(post) {
    return {
        ...post,
        url: postUrl(post),
        dateLabel: longDate(post.date),
        topic: topicName(post.tag),
        peekLabel: peekLabel(post),
        peekText: openingText(post.body),
    };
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

/** The screenshots that drift behind the 404 page, in this order, skipping
    any project that is gone or has no picture. */
export const LOST_PROJECTS = ['snapsher', 'solar-system', 'homelab'];

export function lostProjects() {
    const pictured = projects().filter((p) => p.image);
    return LOST_PROJECTS.flatMap((name) => {
        const match = pictured.find((p) => p.image.split('/').pop().replace(/\.[a-z0-9]+$/i, '') === name);
        return match ? [match] : [];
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

/** The photos of the Gems page in their saved order. One without a safe
    address is left out. */
export function gems() {
    return getDb()
        .prepare('SELECT data FROM gems ORDER BY position, id')
        .all()
        .flatMap((row) => {
            let data;
            try {
                data = JSON.parse(row.data) || {};
            } catch {
                return [];
            }
            const field = (key) => String(data[key] ?? '').trim();
            const src = safeHttpUrl(field('src'));
            if (!src) return [];
            const title = field('title');
            const place = field('place');
            const iso = field('iso');
            return [{
                src,
                title,
                alt: [title, place].filter(Boolean).join(', '),
                video: field('type').toLowerCase() === 'video',
                portrait: field('orient').toLowerCase() === 'portrait',
                caption: field('desc'),
                taken: takenDate(field('taken')),
                place,
                maps: safeHttpUrl(field('maps')) || '',
                details: [field('camera'), field('lens'), iso && `ISO ${iso}`, field('aperture').replace(/^F\//, 'f/'), field('shutter')].filter(Boolean),
            }];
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
