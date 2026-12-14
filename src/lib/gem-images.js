// Web-sized copies of the gem photos. The originals on upload.irrssue.com are
// camera files of several megabytes, so the page asks this site for smaller
// WebP copies (/gems/img/<key>/<width>.webp). They are made on the first
// request with sharp, which Astro already installs, and kept on disk next to
// the database. Only photos saved as gems can be asked for.
import { createHash, randomBytes } from 'node:crypto';
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { allGems } from './admin.js';
import { dbPath } from './db.js';
import { safeHttpUrl } from './markdown.js';

/** Widths offered to the page, in pixels. */
export const WIDTHS = [640, 1080, 1600, 2400];
/** How many photos are loaded together: the first lot from the homepage. */
export const GEM_BATCH = 5;
/** The sizes attribute that goes with a gem's srcset. */
export const gemSizes = (portrait) => portrait
    ? '(max-height: 500px) 40vh, (max-width: 760px) 92vw, 50vh'
    : '(max-width: 760px) 92vw, 86vw';
/** The tiny copy for a blurred backdrop. */
export const GLOW_WIDTH = 64;
const DEFAULT_WIDTH = 1600;
const ALL_WIDTHS = [GLOW_WIDTH, ...WIDTHS];
const MAX_ORIGINAL_BYTES = 60 * 1024 * 1024;

const mediaOrigin = () => process.env.GEM_MEDIA_ORIGIN || 'https://upload.irrssue.com';
export const cacheDir = () => process.env.GEM_CACHE || join(dirname(dbPath()), 'gem-cache');

/** A still photo on our own media host: the only thing that is ever fetched. */
function resizable(src) {
    if (!safeHttpUrl(src)) return false;
    const url = new URL(src);
    return url.origin === mediaOrigin() && /\.(jpe?g|png|webp|avif)$/i.test(url.pathname);
}

/** Uploads never overwrite a file, so the address stands for its content. */
export const gemKey = (src) => createHash('sha256').update(src).digest('hex').slice(0, 20);

/**
 * What the page puts in an <img> for a gem.
 *   src     the 1600px copy
 *   srcset  640w, 1080w, 1600w, 2400w (add your own sizes attribute)
 *   glow    a 64px copy for a blurred backdrop
 * Photos kept elsewhere and GIFs come back unchanged with an empty srcset.
 * Videos (by file name, or type "video") also get an empty glow.
 */
export function gemImage(src, type = '') {
    const original = String(src ?? '');
    if (type === 'video' || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(original)) {
        return { src: original, srcset: '', glow: '' };
    }
    if (!resizable(original)) return { src: original, srcset: '', glow: original };
    const url = (width) => `/gems/img/${gemKey(original)}/${width}.webp`;
    return {
        src: url(DEFAULT_WIDTH),
        srcset: WIDTHS.map((width) => `${url(width)} ${width}w`).join(', '),
        glow: url(GLOW_WIDTH),
    };
}

/** The saved photo behind a key, or null: nothing else is ever resized. */
export function gemSource(key) {
    for (const { data } of allGems()) {
        if (data.type !== 'video' && resizable(data.src) && gemKey(data.src) === key) return data.src;
    }
    return null;
}

const exists = (file) => access(file).then(() => true, () => false);

async function download(src) {
    const res = await fetch(src, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`original answered ${res.status}`);
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body) {
        size += chunk.length;
        if (size > MAX_ORIGINAL_BYTES) throw new Error('original is too large');
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
}

/** Every size of one photo from a single download. */
async function makeSizes(src, dir) {
    const { default: sharp } = await import('sharp');
    // The site runs under a memory limit: one picture at a time, nothing kept.
    sharp.cache(false);
    sharp.concurrency(1);
    const original = await download(src);
    await mkdir(dir, { recursive: true });
    for (const width of ALL_WIDTHS) {
        const file = join(dir, `${width}.webp`);
        if (await exists(file)) continue;
        const copy = await sharp(original)
            .rotate() // the camera's EXIF orientation
            .resize({ width, withoutEnlargement: true })
            .keepIccProfile() // wide-gamut phone photos keep their colours
            .webp({ quality: width === GLOW_WIDTH ? 50 : 82 })
            .toBuffer();
        // Written aside first, so a half-written picture is never served.
        const part = `${file}.${randomBytes(4).toString('hex')}.part`;
        try {
            await writeFile(part, copy);
            await rename(part, file);
        } finally {
            await rm(part, { force: true });
        }
    }
}

let queue = Promise.resolve();
const pending = new Map();

/** Makes whatever sizes of this photo are still missing. */
export function prepareGem(src) {
    if (!resizable(src)) return Promise.resolve();
    const dir = join(cacheDir(), gemKey(src));
    let job = pending.get(dir);
    if (!job) {
        job = queue.then(() => makeSizes(src, dir)).finally(() => pending.delete(dir));
        queue = job.catch(() => {});
        pending.set(dir, job);
    }
    return job;
}

/** The bytes of one copy of a saved gem photo. */
export async function gemCopy(src, width) {
    const file = join(cacheDir(), gemKey(src), `${width}.webp`);
    if (!(await exists(file))) await prepareGem(src);
    return readFile(file);
}

export const isWidth = (value) => ALL_WIDTHS.some((width) => String(width) === value);
