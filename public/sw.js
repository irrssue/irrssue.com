/* Saves what a visitor has already seen, so a return visit on a slow line is
   quick and pages still open with no line at all.

     pages                 network first; the saved copy if the answer is slow,
                           missing or a server error
     versioned CSS and JS,
     fonts, seen pictures  saved copy first

   /admin/, anything but GET, other sites and non-200 answers are left alone.

   TO SWITCH IT OFF: set OFF to true and deploy. Each browser picks up this
   file on its next visit, deletes what was saved and removes the worker. */
const OFF = false;

/* Bump VERSION to throw away everything saved, e.g. after replacing a font or
   a picture under the same file name. */
const VERSION = 'v1';
const PREFIX = 'irr-';
const PAGES = `${PREFIX}${VERSION}-pages`;
const ASSETS = `${PREFIX}${VERSION}-assets`;
const FONTS = `${PREFIX}${VERSION}-fonts`;
const IMAGES = `${PREFIX}${VERSION}-images`;

const PAGE_WAIT_MS = 2500;
const MAX_PAGES = 40;
const MAX_FONTS = 40;
const VERSIONS_PER_ASSET = 2;
const MAX_IMAGES = 60;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_ONE_IMAGE_BYTES = 4 * 1024 * 1024;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keep = OFF ? [] : [PAGES, ASSETS, FONTS, IMAGES];
        for (const name of await caches.keys()) {
            if (name.startsWith(PREFIX) && !keep.includes(name)) await caches.delete(name);
        }
        if (OFF) return self.registration.unregister();
        // Lets a page request start while this worker is still waking up.
        await self.registration.navigationPreload?.enable();
        await self.clients.claim();
    })());
});

/** Which of the rules above a request falls under; '' means hands off. */
function kindOf(request) {
    if (request.method !== 'GET' || request.headers.has('range')) return '';
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return '';
    const path = url.pathname;
    if (path === '/admin' || /^\/(admin|admin-assets|html)\//.test(path)) return '';
    // A page: a real navigation, or javascript/pjax.js fetching one.
    if (request.mode === 'navigate') return 'page';
    if (request.destination === '' && path.endsWith('/')) return 'page';
    if (/^\/(css|javascript)\//.test(path)) return url.searchParams.has('v') ? 'asset' : '';
    if (/^\/fonts\/.+\.woff2$/.test(path)) return 'font';
    if (/\.(webp|avif|png|jpe?g|gif|svg)$/i.test(path)) return 'image';
    return '';
}

function handle(event) {
    const kind = kindOf(event.request);
    if (kind === 'page') return pageFirstFromNetwork(event);
    if (kind) return savedFirst(event.request, kind);
    return null;
}

self.addEventListener('fetch', (event) => {
    if (OFF) return;
    const work = handle(event);
    if (!work) return;
    event.respondWith(work.response);
    event.waitUntil(work.saved);
});

/* The first visit's page and files were fetched before this worker was in
   charge. javascript/sw-register.js names them so they are saved too; the
   browser's own cache normally answers, so nothing is downloaded twice. */
self.addEventListener('message', (event) => {
    if (OFF || !Array.isArray(event.data?.save)) return;
    event.waitUntil(Promise.all(event.data.save.slice(0, 60).map(async (address) => {
        const request = new Request(address);
        const kind = kindOf(request);
        if (!kind || kind === 'image') return;
        const work = handle({ request });
        await work.response.catch(() => {});
        await work.saved;
    })));
});

/** May this answer be kept? Only a plain, complete 200 from this site. */
function keepable(response) {
    return response.status === 200 && response.type === 'basic' && !response.redirected
        && !/no-store|private/.test(response.headers.get('Cache-Control') || '');
}

function pageFirstFromNetwork(event) {
    const { request } = event;
    const copy = caches.open(PAGES).then((cache) => cache.match(request.url, { ignoreVary: true }));
    const network = Promise.resolve(event.preloadResponse).then((early) => early || fetch(request));
    // Carries on after a saved copy has been shown, so the next visit is fresh.
    const saved = network.then((response) => keepPage(request.url, response.clone())).catch(() => {});

    const response = copy.then((kept) => {
        if (!kept) return network;
        return new Promise((resolve) => {
            const timer = setTimeout(() => resolve(kept), PAGE_WAIT_MS);
            network.then((fresh) => {
                clearTimeout(timer);
                resolve(fresh.status >= 500 ? kept : fresh);
            }, () => {
                clearTimeout(timer);
                resolve(kept);
            });
        });
    });
    return { response, saved };
}

async function keepPage(address, response) {
    const cache = await caches.open(PAGES);
    // A post that was taken down must not live on in the saved copies.
    if (response.status === 404 || response.status === 410) return cache.delete(address, { ignoreVary: true });
    if (!keepable(response) || !(response.headers.get('Content-Type') || '').includes('text/html')) return;
    await cache.delete(address, { ignoreVary: true }); // so it counts as newest
    await cache.put(address, response);
    await dropOldest(cache, MAX_PAGES);
}

function savedFirst(request, kind) {
    const name = { asset: ASSETS, font: FONTS, image: IMAGES }[kind];
    let keep = () => {};
    const saved = new Promise((resolve) => { keep = resolve; });

    const response = (async () => {
        const cache = await caches.open(name);
        const kept = await cache.match(request.url, { ignoreVary: true });
        if (kept) {
            keep();
            return kept;
        }
        try {
            const fresh = await fetch(request);
            keep(keepable(fresh) ? store(cache, kind, request.url, fresh.clone()).catch(() => {}) : undefined);
            return fresh;
        } catch (error) {
            keep();
            // Offline after a deploy: an older version of the file beats none.
            const older = kind === 'asset' && await cache.match(request.url, { ignoreSearch: true, ignoreVary: true });
            if (older) return older;
            throw error;
        }
    })();
    response.catch(() => keep());
    return { response, saved };
}

async function store(cache, kind, address, response) {
    if (kind === 'image' && (await response.clone().blob()).size > MAX_ONE_IMAGE_BYTES) return;
    await cache.put(address, response);
    if (kind === 'font') return dropOldest(cache, MAX_FONTS);
    if (kind === 'image') return trimImages(cache);

    const path = new URL(address).pathname;
    const same = (await cache.keys()).filter((key) => new URL(key.url).pathname === path);
    for (const key of same.slice(0, -VERSIONS_PER_ASSET)) await cache.delete(key);
}

/** keys() lists the oldest first. */
async function dropOldest(cache, limit) {
    const keys = await cache.keys();
    for (const key of keys.slice(0, Math.max(0, keys.length - limit))) await cache.delete(key);
}

async function trimImages(cache) {
    const newestFirst = (await cache.keys()).reverse();
    let count = 0;
    let bytes = 0;
    for (const key of newestFirst) {
        const kept = await cache.match(key, { ignoreVary: true });
        if (!kept) continue;
        count += 1;
        bytes += (await kept.blob()).size;
        if (count > MAX_IMAGES || bytes > MAX_IMAGE_BYTES) await cache.delete(key);
    }
}
