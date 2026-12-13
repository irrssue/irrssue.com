// The web-sized gem photos, against a stand-in media host, and the links to
// the Gems page.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import sharp from 'sharp';

const dir = mkdtempSync(join(tmpdir(), 'irrssue-gems-'));
process.env.SITE_DB = join(dir, 'site.db');

// A camera photo stored sideways: 3000 x 2000 pixels, EXIF says turn it.
const photo = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#468' } })
    .withMetadata({ orientation: 6 }).jpeg().toBuffer();
let downloads = 0;
const host = createServer((req, res) => {
    if (req.url !== '/a.jpg' && req.url !== '/unsaved.jpg') return res.writeHead(404).end();
    downloads++;
    res.end(photo);
});
await new Promise((resolve) => host.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${host.address().port}`;
process.env.GEM_MEDIA_ORIGIN = origin;

const gems = await import('../src/lib/gem-images.js');
const { saveGem } = await import('../src/lib/admin.js');
const { getDb } = await import('../src/lib/db.js');

before(() => saveGem(null, { title: 'A', type: 'photo', src: `${origin}/a.jpg` }));
after(() => {
    host.close();
    getDb().close();
    rmSync(dir, { recursive: true, force: true });
});

describe('gem photos', () => {
    const src = `${origin}/a.jpg`;

    test('a photo gets local copies in four widths and a glow', () => {
        const image = gems.gemImage(src);
        const key = gems.gemKey(src);
        assert.equal(image.src, `/gems/img/${key}/1600.webp`);
        assert.equal(image.glow, `/gems/img/${key}/64.webp`);
        assert.deepEqual(image.srcset.split(', ').map((s) => s.split(' ')[1]), ['640w', '1080w', '1600w', '2400w']);
    });

    test('videos, GIFs and other hosts are left as they are', () => {
        for (const video of [[`${origin}/v.mp4`], [`${origin}/v`, 'video']]) {
            assert.deepEqual(gems.gemImage(...video), { src: video[0], srcset: '', glow: '' });
        }
        for (const other of ['https://example.com/a.jpg', `${origin}/a.gif`, 'previews/a.webp']) {
            assert.deepEqual(gems.gemImage(other), { src: other, srcset: '', glow: other });
        }
    });

    test('only a saved photo can be asked for, and only in the offered widths', () => {
        assert.equal(gems.gemSource(gems.gemKey(src)), src);
        assert.equal(gems.gemSource(gems.gemKey(`${origin}/unsaved.jpg`)), null);
        assert.equal(gems.gemSource('../../etc'), null);
        assert.ok(gems.isWidth('640'));
        for (const bad of ['641', '0640', '99999', '']) assert.ok(!gems.isWidth(bad), bad);
    });

    test('copies stand upright, keep their shape, and the original is fetched once', async () => {
        const [wide, narrow] = await Promise.all([gems.gemCopy(src, 1600), gems.gemCopy(src, 640)]);
        const big = await sharp(wide).metadata();
        assert.deepEqual([big.format, big.width, big.height, big.orientation], ['webp', 1600, 2400, undefined]);
        assert.equal((await sharp(narrow).metadata()).height, 960);
        // Never enlarged: the upright original is only 2000 wide.
        assert.equal((await sharp(await gems.gemCopy(src, 2400)).metadata()).width, 2000);
        assert.equal(downloads, 1);
    });

    test('a failed download is an error, and can be tried again', async () => {
        await assert.rejects(gems.gemCopy(`${origin}/gone.jpg`, 640), /404/);
        await assert.rejects(gems.gemCopy(`${origin}/gone.jpg`, 640), /404/);
    });
});

test('Gems is in the menu after Bookmarks and on the missing page', () => {
    const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(read('../src/components/SiteNav.astro'), /\.\.\.PLACES, \{ name: 'Gems', href: '\/gems\/'/);
    assert.match(read('../src/lib/places.js'), /name: 'Bookmarks'[^\n]*\n\];/);
    assert.match(read('../src/pages/404.astro'), /<Places gems \/>/);
});
