// The Gems page: what its reader lets through, and how the page is wired.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const dir = mkdtempSync(join(tmpdir(), 'irrssue-gems-page-'));
process.env.SITE_DB = join(dir, 'site.db');

const { gems } = await import('../src/lib/content.js');
const { getDb } = await import('../src/lib/db.js');

after(() => {
    getDb().close();
    rmSync(dir, { recursive: true, force: true });
});

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('photos come in their saved order, with unsafe addresses left out', () => {
    const add = getDb().prepare('INSERT INTO gems (position, data) VALUES (?, ?)');
    add.run(2, JSON.stringify({ title: 'Second', src: 'https://a.test/2.jpg', type: 'video', desc: '' }));
    add.run(1, JSON.stringify({
        title: 'First', src: 'https://a.test/1.jpg', orient: 'portrait', desc: ' A story ', place: 'Park',
        maps: 'javascript:alert(1)', camera: 'Cam', lens: '', iso: '64', aperture: 'F/1.78', shutter: '1/181',
    }));
    add.run(0, JSON.stringify({ title: 'Bad', src: 'javascript:alert(1)' }));
    add.run(3, 'not json');

    const [first, second, ...rest] = gems();
    assert.equal(rest.length, 0);
    assert.deepEqual([first.title, second.title], ['First', 'Second']);
    assert.equal(first.caption, 'A story');
    assert.equal(first.maps, '');
    assert.equal(first.portrait, true);
    assert.equal(first.alt, 'First, Park');
    assert.deepEqual(first.details, ['Cam', 'ISO 64', 'f/1.78', '1/181']);
    assert.equal(second.caption, '');
    assert.equal(second.video, true);
    assert.deepEqual(second.details, []);
});

test('the page loads its own files and soft navigation covers it', () => {
    const frame = read('../src/layouts/Site.astro');
    assert.match(frame, /'\/javascript\/gems\.js'/);
    assert.match(frame, /'\/css\/gems\.css'/);
    const route = new RegExp(read('../public/javascript/pjax.js').match(/var ROUTE_RE = \/(.+)\/;/)[1]);
    assert.ok(route.test('/gems/'));
    assert.ok(!route.test('/gems/img/abc/640.webp'));
    const page = read('../src/pages/gems/index.astro');
    assert.doesNotMatch(page, /<script/);
    assert.match(page, /gem\.caption &&/);
    assert.doesNotMatch(page, /No caption/);
});
