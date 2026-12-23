// The service worker, run against a pretend network and cache.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const SOURCE = read('../public/sw.js');
const SITE = 'https://irrssue.com';

const answer = (body, { status = 200, type = 'text/html', headers = {} } = {}) => {
    const response = new Response(body, { status, headers: { 'Content-Type': type, ...headers } });
    const basic = (r) => Object.defineProperties(r, {
        type: { value: 'basic' },
        clone: { value: () => basic(Response.prototype.clone.call(r)) },
    });
    return basic(response);
};

const request = (path, { method = 'GET', mode = 'cors', destination = '', headers = {} } = {}) =>
    ({ url: new URL(path, SITE).href, method, mode, destination, headers: new Headers(headers) });
const page = (path) => request(path, { mode: 'navigate', destination: 'document' });

function worker({ off = false } = {}) {
    const stores = new Map();
    const open = async (name) => {
        if (!stores.has(name)) stores.set(name, new Map());
        const map = stores.get(name);
        const address = (key) => (typeof key === 'string' ? key : key.url);
        const bare = (url) => url.split('?')[0];
        const find = (key, options) => [...map.keys()].find((url) => (options?.ignoreSearch
            ? bare(url) === bare(address(key)) : url === address(key)));
        return {
            match: async (key, options) => map.get(find(key, options))?.clone(),
            put: async (key, response) => { map.set(address(key), response); },
            delete: async (key) => map.delete(address(key)),
            keys: async () => [...map.keys()].map((url) => ({ url })),
        };
    };
    const listeners = {};
    const net = { calls: [], reply: () => answer('fresh') };
    const timers = [];
    const flags = { unregistered: false };
    const self = {
        location: new URL(SITE),
        addEventListener: (type, fn) => { listeners[type] = fn; },
        skipWaiting() {},
        clients: { claim: async () => {} },
        registration: { unregister: async () => { flags.unregistered = true; } },
    };
    runInNewContext(off ? SOURCE.replace('const OFF = false;', 'const OFF = true;') : SOURCE, {
        self, URL, Headers,
        Request: function (url) { return request(url); },
        caches: { open, keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name) },
        fetch: async (req) => { net.calls.push(req.url); return net.reply(req); },
        setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
        clearTimeout: () => {},
    });

    /** What the browser gets for a request; null when the worker stays out. */
    const get = (req) => {
        let response = null;
        const waits = [];
        listeners.fetch({ request: req, respondWith: (p) => { response = p; }, waitUntil: (p) => waits.push(p) });
        return response && { response, done: () => Promise.all(waits) };
    };
    const visit = async (req) => {
        const got = get(req);
        const response = await got.response;
        await got.done();
        return response.text();
    };
    const lifecycle = async (type, data) => {
        const waits = [];
        listeners[type]({ data, waitUntil: (p) => waits.push(p) });
        await Promise.all(waits);
    };
    const saved = () => [...stores.values()].flatMap((map) => [...map.keys()]).map((url) => url.slice(SITE.length));
    return { net, timers, stores, flags, get, visit, lifecycle, saved };
}

const offline = () => { throw new TypeError('offline'); };
const settle = () => new Promise((done) => setImmediate(done));

test('admin, other sites, posting and video requests are never touched', () => {
    const sw = worker();
    for (const req of [
        page('/admin/'), page('/admin'), page('/admin/posts/1/'), request('/admin/api/preview'),
        request('/admin-assets/admin.js?v=1', { destination: 'script' }), page('/html/upload.html'),
        request('/writing/', { method: 'POST' }), request('https://www.youtube.com/iframe_api', { destination: 'script' }),
        request('https://example.com/a.webp', { destination: 'image' }),
        request('/clip.webp', { headers: { range: 'bytes=0-' } }), request('/javascript/site.js', { destination: 'script' }),
    ]) assert.equal(sw.get(req), null, req.url);
});

test('a page is fetched fresh, and the saved copy opens with no line', async () => {
    const sw = worker();
    assert.equal(await sw.visit(page('/writing/')), 'fresh');
    sw.net.reply = () => answer('edited');
    assert.equal(await sw.visit(page('/writing/')), 'edited');
    sw.net.reply = offline;
    assert.equal(await sw.visit(page('/writing/')), 'edited');
    assert.equal(await sw.visit(request('/writing/')), 'edited'); // as pjax.js asks
    await assert.rejects(sw.get(page('/work/')).response);
});

test('a slow line shows the saved copy, then keeps the late answer for next time', async () => {
    const sw = worker();
    await sw.visit(page('/'));
    let arrive;
    sw.net.reply = () => new Promise((done) => { arrive = done; });
    const got = sw.get(page('/'));
    await settle();
    assert.equal(sw.timers.at(-1).ms, 2500);
    sw.timers.at(-1).fn();
    assert.equal(await (await got.response).text(), 'fresh');
    arrive(answer('late'));
    await got.done();
    sw.net.reply = offline;
    assert.equal(await sw.visit(page('/')), 'late');
});

test('errors are not saved, a removed page is forgotten, a broken server shows the copy', async () => {
    const sw = worker();
    await sw.visit(page('/writing/2026/post/'));
    sw.net.reply = () => answer('down', { status: 502 });
    assert.equal(await sw.visit(page('/writing/2026/post/')), 'fresh');
    sw.net.reply = () => answer('gone', { status: 404 });
    assert.equal(await sw.visit(page('/writing/2026/post/')), 'gone');
    assert.deepEqual(sw.saved(), []);
    sw.net.reply = () => answer('secret', { headers: { 'Cache-Control': 'no-store' } });
    await sw.visit(page('/work/'));
    sw.net.reply = () => answer('pdf', { type: 'application/pdf' });
    await sw.visit(page('/resume/resume.pdf'));
    assert.deepEqual(sw.saved(), []);
});

test('versioned files come from the saved copy, and only two versions are kept', async () => {
    const sw = worker();
    const css = (v) => request(`/css/stillness.css?v=${v}`, { destination: 'style' });
    await sw.visit(css(1));
    await sw.visit(css(1));
    assert.equal(sw.net.calls.length, 1);
    await sw.visit(css(2));
    await sw.visit(css(3));
    assert.deepEqual(sw.saved(), ['/css/stillness.css?v=2', '/css/stillness.css?v=3']);
    sw.net.reply = offline;
    assert.equal(await sw.visit(css(4)), 'fresh'); // an older version beats none
});

test('seen pictures are kept up to a count and a size', async () => {
    const sw = worker();
    const photo = (n) => request(`/gems/img/k${n}/640.webp`, { destination: 'image' });
    for (let n = 0; n < 65; n++) await sw.visit(photo(n));
    assert.equal(sw.saved().length, 60);
    assert.ok(!sw.saved().includes('/gems/img/k0/640.webp'));

    const big = worker();
    big.net.reply = () => answer(new Uint8Array(5 * 1024 * 1024), { type: 'image/webp' });
    await big.visit(photo(1));
    assert.deepEqual(big.saved(), []);
    big.net.reply = () => answer(new Uint8Array(3 * 1024 * 1024), { type: 'image/webp' });
    for (let n = 0; n < 10; n++) await big.visit(photo(n));
    assert.equal(big.saved().length, 8); // 25 MB
});

test('the first visit’s page, styles and fonts are saved on request, pictures are not', async () => {
    const sw = worker();
    await sw.lifecycle('message', { save: [`${SITE}/`, `${SITE}/css/legacy.css?v=1`, `${SITE}/fonts/a.woff2`,
        `${SITE}/gems/img/k/640.webp`, `${SITE}/admin/`, 'https://www.youtube.com/iframe_api'] });
    assert.deepEqual(sw.saved().sort(), ['/', '/css/legacy.css?v=1', '/fonts/a.woff2']);
});

test('the off switch deletes what was saved and removes the worker', async () => {
    const sw = worker({ off: true });
    sw.stores.set('irr-v1-pages', new Map());
    sw.stores.set('someone-else', new Map());
    await sw.lifecycle('activate');
    assert.deepEqual([...sw.stores.keys()], ['someone-else']);
    assert.equal(sw.flags.unregistered, true);
    assert.equal(sw.get(page('/')), null);
});

test('the layout registers it from a file of its own, as the security policy demands', () => {
    assert.match(read('../src/layouts/Site.astro'), /src=\{asset\('\/javascript\/sw-register\.js'\)\} defer/);
    assert.match(read('../public/javascript/sw-register.js'), /register\('\/sw\.js'/);
});
