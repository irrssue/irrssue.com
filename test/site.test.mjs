// Unit tests for the parts that decide what readers see and who may write:
// Markdown and link safety, the data checks, and the login.
//   npm test
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { runInNewContext } from 'node:vm';

test('Home greets visitors at local time boundaries and after navigation', () => {
    let hour = 0, minute = 59, timer, heading = {};
    class Clock extends Date {
        constructor(value) { super(value ?? new Date(2026, 5, 12, hour, minute).getTime()); }
    }
    const events = new EventTarget();
    const document = Object.assign(events, { querySelector: selector => selector === '[data-greeting]' ? heading : null, querySelectorAll: () => [] });
    const window = Object.assign(new EventTarget(), {
        setTimeout(fn, delay) { timer = { fn, delay }; return timer; },
        clearTimeout(id) { if (id === timer) timer = null; },
    });
    runInNewContext(readFileSync(new URL('../public/javascript/site.js', import.meta.url), 'utf8'), { window, document, Date: Clock });
    assert.equal(heading.textContent, 'Goodnight');
    assert.equal(timer.delay, 60000);
    for (const [start, text] of [[1,'Hello Night Owl'], [4,'Good morning'], [12,'Good afternoon'], [16,'Good evening'], [21,'Goodnight']]) {
        hour = start;
        minute = 0;
        timer.fn();
        assert.equal(heading.textContent, text);
    }
    heading = null;
    document.dispatchEvent(new Event('pjax:swap'));
    assert.equal(timer, null);
    hour = 9;
    heading = {};
    document.dispatchEvent(new Event('pjax:swap'));
    assert.equal(heading.textContent, 'Good morning');
});

test('Menu dismisses on outside click and Escape after a page swap', () => {
    let focused = false;
    const makeMenu = () => Object.assign(new EventTarget(), {
        open: true, contains: () => false,
        querySelector: () => ({ focus() { focused = true; } }),
    });
    let menu = makeMenu();
    const document = Object.assign(new EventTarget(), {
        querySelector: selector => selector === '.top-menu' ? menu : null,
        querySelectorAll: () => [],
    });
    runInNewContext(readFileSync(new URL('../public/javascript/site.js', import.meta.url), 'utf8'), { window: new EventTarget(), document });
    document.dispatchEvent(new Event('click'));
    assert.equal(menu.open, false);
    menu = makeMenu();
    document.dispatchEvent(new Event('pjax:swap'));
    document.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
    assert.equal(menu.open, false);
    assert.equal(focused, true);
});

const dir = mkdtempSync(join(tmpdir(), 'irrssue-test-'));
process.env.SITE_DB = join(dir, 'site.db');

const md = await import('../src/lib/markdown.js');
const content = await import('../src/lib/content.js');
const admin = await import('../src/lib/admin.js');
const auth = await import('../src/lib/auth.js');
const { getDb, stripTldr } = await import('../src/lib/db.js');
const { assetVersions, buildId } = await import('../scripts/asset-versions.mjs');
const { asset } = await import('../src/lib/assets.js');
const { countWord, markTags, topicColumns, topicDot, topicLook, workSubline } = await import('../src/lib/design.js');

after(() => {
    getDb().close();
    rmSync(dir, { recursive: true, force: true });
});

const form = (fields) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    return f;
};

describe('markdown', () => {
    test('HTML in a post is shown as text, never run', () => {
        const html = md.renderMarkdown('<script>alert(1)</script> <img src=x onerror=alert(1)>');
        assert.ok(!html.includes('<script>'));
        assert.ok(!html.includes('<img'));
    });

    test('script links are dropped and outside links open in a new tab', () => {
        assert.match(md.renderMarkdown('[x](javascript:alert(1))'), /^<p>\[x\]\(javascript:alert\(1\)\)<\/p>/);
        assert.match(md.renderMarkdown('[x](https://example.com)'), /href="https:\/\/example.com" target="_blank" rel="noopener noreferrer"/);
        assert.match(md.renderMarkdown('[x](/writing/)'), /<a href="\/writing\/">x<\/a>/);
    });

    test('bare addresses become links, as before', () => {
        assert.match(md.renderMarkdown('see irrssue.com'), /<a href="http:\/\/irrssue.com"/);
    });

    test('authoring comments are removed outside code only', () => {
        const body = '<!--\nnote\n-->\ntext\n\n```\n<!-- kept -->\n```';
        const html = md.renderMarkdown(body);
        assert.ok(!html.includes('note'));
        assert.ok(html.includes('&lt;!-- kept --&gt;'));
    });

    test('excerpt is the first line of prose', () => {
        assert.equal(md.firstParagraph('# Title\n\n- **Hello** [world](https://x.com)\n'), 'Hello world');
        assert.equal(md.firstParagraph('x'.repeat(200)).length, 158);
    });

    test('URL checks', () => {
        assert.equal(md.safeHttpUrl('https://a.com/x'), 'https://a.com/x');
        assert.equal(md.safeHttpUrl('https://user:pw@a.com'), null);
        assert.equal(md.safeHttpUrl('javascript:alert(1)'), null);
        assert.equal(md.safeRelativeUrl('//evil.com'), null);
        assert.equal(md.safeRelativeUrl('previews/a.webp'), 'previews/a.webp');
        assert.equal(md.safeAssetUrl('data:text/html,x'), null);
    });
});

describe('posts', () => {
    test('a draft is hidden until it is published', () => {
        const { post, errors } = admin.readPostForm(form({ title: 'Hello There', date: '2026-03-04', body: 'Hi' }));
        assert.deepEqual(errors, {});
        assert.equal(post.slug, 'hello-there');
        const id = admin.createPost(post, 'draft');
        assert.equal(content.publishedPosts().length, 0);
        assert.equal(content.findPublishedPost('2026', 'hello-there'), null);
        admin.updatePost(id, post, 'published');
        assert.equal(content.findPublishedPost('2026', 'hello-there').url, '/writing/2026/hello-there/');
        assert.equal(content.findPublishedPost('2025', 'hello-there'), null);
    });

    test('bad input is refused with a reason', () => {
        const { errors } = admin.readPostForm(form({ title: '', slug: 'bad slug!', date: '2026-02-30', cover: 'javascript:x' }));
        assert.deepEqual(Object.keys(errors).sort(), ['cover', 'date', 'slug', 'title']);
    });

    test('two posts cannot share an address', () => {
        const { errors } = admin.readPostForm(form({ title: 'Hello There', date: '2026-03-05' }));
        assert.ok(errors.slug);
    });

    test('dates print like the old site', () => {
        assert.equal(content.fullDate('2026-07-30'), 'July 30, 2026');
        assert.equal(content.shortDate('2026-05-04'), 'May 4');
    });
});

describe('lists', () => {
    test('projects with unsafe links never reach the page', () => {
        const ok = admin.readProjectForm(form({ name: 'A', url: 'https://a.com', external: 'on' }));
        assert.deepEqual(ok.errors, {});
        admin.saveProject(null, ok.project);
        getDb().prepare(`INSERT INTO projects (position, name, url, external) VALUES (9, 'Bad', 'javascript:x', 1)`).run();
        assert.deepEqual(content.projects().map((p) => p.name), ['A']);
    });

    test('bookmarks need a real link', () => {
        assert.ok(admin.readBookmarkForm(form({ title: 'x', url: 'ftp://x' })).errors.url);
    });
});

describe('login', () => {
    let token;
    before(() => { token = auth.createSetupToken(); });

    test('a password hash checks out, a wrong password does not', async () => {
        const hash = await auth.hashPassword('correct horse battery');
        assert.ok(hash.startsWith('scrypt$'));
        assert.equal(await auth.checkPassword('correct horse battery', hash), true);
        assert.equal(await auth.checkPassword('wrong', hash), false);
    });

    test('a setup link works once', async () => {
        assert.equal(auth.hasPassword(), false);
        assert.equal(await auth.setPasswordWithToken(token, 'a-long-test-password'), true);
        assert.equal(auth.hasPassword(), true);
        assert.equal(await auth.setPasswordWithToken(token, 'another-password-1'), false);
    });

    test('sign-in stops after 8 wrong tries from one address', async () => {
        for (let i = 0; i < 8; i++) assert.equal(await auth.signIn('nope', '10.0.0.1'), false);
        assert.equal(await auth.signIn('a-long-test-password', '10.0.0.1'), false);
        assert.equal(await auth.signIn('a-long-test-password', '10.0.0.2'), true);
    });

    test('sessions are kept only as hashes', () => {
        const jar = new Map();
        const cookies = { set: (k, v) => jar.set(k, v), get: (k) => (jar.has(k) ? { value: jar.get(k) } : undefined), delete: (k) => jar.delete(k) };
        auth.startSession(cookies);
        const raw = jar.get(auth.COOKIE);
        assert.ok(auth.currentSession(cookies));
        assert.equal(getDb().prepare('SELECT count(*) AS n FROM sessions WHERE token_hash = ?').get(raw).n, 0);
        auth.endSession(cookies);
        assert.equal(auth.currentSession(cookies), null);
    });
});

describe('asset versions', () => {
    test('a stylesheet gets a new address when its content changes, and only then', () => {
        const pub = join(dir, 'public');
        mkdirSync(join(pub, 'css'), { recursive: true });
        mkdirSync(join(pub, 'javascript'), { recursive: true });
        writeFileSync(join(pub, 'css', 'styles.css'), 'a { color: red }');
        writeFileSync(join(pub, 'javascript', 'theme.js'), 'theme();');
        writeFileSync(join(pub, 'css', 'notes.txt'), 'not an asset');
        const first = assetVersions(pub);
        assert.deepEqual(Object.keys(first), ['/css/styles.css', '/javascript/theme.js']);
        assert.match(asset('/css/styles.css', first), /^\/css\/styles\.css\?v=[0-9a-f]{10}$/);

        writeFileSync(join(pub, 'css', 'styles.css'), 'a { color: blue }');
        const second = assetVersions(pub);
        assert.notEqual(asset('/css/styles.css', second), asset('/css/styles.css', first));
        assert.equal(asset('/javascript/theme.js', second), asset('/javascript/theme.js', first));
        assert.notEqual(buildId(second), buildId(first));
        assert.equal(buildId(assetVersions(pub)), buildId(second));
    });

    test('unknown files keep their plain address', () => {
        assert.equal(asset('/css/missing.css', {}), '/css/missing.css');
        assert.equal(asset('/images/profile.webp'), '/images/profile.webp');
    });
});

describe('design', () => {
    test('a topic picks its drawing and colour in any letter case; others get the books', () => {
        assert.deepEqual(topicLook('ai'), { art: 'spiral', colour: 'clay' });
        assert.deepEqual(topicLook('MACOS'), { art: 'window', colour: 'sky' });
        assert.deepEqual(topicLook('homelab'), { art: 'rack', colour: 'sage' });
        assert.deepEqual(topicLook(' Personal '), { art: 'sprout', colour: 'heather' });
        for (const other of ['', undefined, 'cooking', 'constructor']) assert.deepEqual(topicLook(other), { art: 'books', colour: 'oat' });
    });

    test('a topic dot is one of the four place colours', () => {
        assert.equal(topicDot('AI'), 'clay');
        assert.equal(topicDot('macos'), 'sky');
        assert.equal(topicDot('homelab'), 'sage');
        assert.equal(topicDot('personal'), 'oat');
        assert.equal(topicDot(''), 'oat');
    });

    test('bookmark categories are the distinct tags, coloured in turn from the four place colours', () => {
        const { tags, colourOf } = markTags([{ tag: 'AI' }, { tag: '' }, { tag: 'ai ' }, { tag: 'Tools' }, { tag: 'x1' }, { tag: 'x2' }, { tag: 'x3' }]);
        assert.deepEqual(tags.map((t) => [t.id, t.name, t.colour]), [['ai', 'AI', 'clay'], ['tools', 'Tools', 'sage'], ['x1', 'x1', 'sky'], ['x2', 'x2', 'oat'], ['x3', 'x3', 'clay']]);
        assert.equal(colourOf(' TOOLS'), 'sage');
        assert.equal(colourOf(''), 'oat');
        assert.deepEqual(markTags([]).tags, []);
    });

    test('only topics with posts get a column, counted in any letter case, the drawn four first', () => {
        const posts = ['Cooking', 'personal', '', 'AI', 'Personal', 'cooking'].map((topic) => ({ topic }));
        assert.deepEqual(topicColumns(posts).map((c) => [c.id, c.name, c.count, c.art]), [
            ['ai', 'AI', 1, 'spiral'], ['personal', 'personal', 2, 'sprout'], ['cooking', 'Cooking', 2, 'books'],
        ]);
        assert.deepEqual(topicColumns([]), []);
    });

    test('Work counts its projects in words up to twelve, then in figures', () => {
        assert.equal(workSubline(7), 'Seven so far.');
        assert.equal(workSubline(1), 'One so far.');
        assert.equal(workSubline(12), 'Twelve so far.');
        assert.equal(workSubline(13), '13 so far.');
        assert.equal(workSubline(300), '300 so far.');
        assert.equal(countWord(13), '13');
    });

    test('Work fetches no stone engine, and its listed pictures only without scripts', () => {
        const frame = readFileSync(new URL('../src/layouts/Site.astro', import.meta.url), 'utf8');
        assert.match(frame, /work \? '\/javascript\/work\.js' : '\/javascript\/stone\.js'/);
        const page = readFileSync(new URL('../src/pages/work/index.astro', import.meta.url), 'utf8');
        const list = page.slice(page.indexOf('<ol class="projects">'), page.indexOf('</ol>'));
        assert.equal(list.match(/<img /g).length, 1);
        assert.match(list, /<noscript>[^\n]*<img [^\n]*<\/noscript>/);
        assert.ok(existsSync(new URL('../public/javascript/work.js', import.meta.url)));
    });

    test('every page reaches the four places or Writing, and the homepage shows them as tiles', () => {
        const places = readFileSync(new URL('../src/lib/places.js', import.meta.url), 'utf8');
        for (const place of ["'/work/'", "'https://www.youtube.com/@irrssue', away: true", "'/writing/'", "'/bookmarks/'"]) assert.ok(places.includes(place), place);
        const row = readFileSync(new URL('../src/components/Places.astro', import.meta.url), 'utf8');
        assert.match(row, /rel=\{place\.away \? 'noopener noreferrer'/);
        const page = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
        assert.doesNotMatch(page, /data-stones|data-enso/);
        for (const part of ['<Tiles />', '<Social />']) assert.ok(page.includes(part), part);
        assert.doesNotMatch(page, /<Horizon|<Places/);
        assert.doesNotMatch(page, /<Music/);
        const nav = readFileSync(new URL('../src/components/SiteNav.astro', import.meta.url), 'utf8');
        assert.equal(nav.match(/<Music /g).length, 1, 'the player is in the menu of every page');
        const tiles = readFileSync(new URL('../src/components/Tiles.astro', import.meta.url), 'utf8');
        assert.match(tiles, /PLACES\.map/);
        assert.match(tiles, /rel=\{place\.away \? 'noopener noreferrer'/);
        assert.ok(!existsSync(new URL('../public/javascript/enso.js', import.meta.url)));
        for (const file of ['../src/pages/404.astro']) {
            assert.match(readFileSync(new URL(file, import.meta.url), 'utf8'), /<Places /, file);
        }
        // A post leads back to Writing, which carries them.
        assert.match(readFileSync(new URL('../src/components/PostPage.astro', import.meta.url), 'utf8'), /href="\/writing\/"/);
        const music = readFileSync(new URL('../src/components/Music.astro', import.meta.url), 'utf8');
        for (const id of ['npBackBtn', 'npPlayBtn', 'npNextBtn', 'npTitle', 'npArtist']) assert.equal(music.split(`id="${id}"`).length, 2, id);
    });

    test('the fonts every page preloads are the ones the stylesheet names, and they exist', () => {
        const frame = readFileSync(new URL('../src/layouts/Site.astro', import.meta.url), 'utf8');
        const css = readFileSync(new URL('../public/css/stillness.css', import.meta.url), 'utf8');
        const preloads = [...frame.match(/const fonts = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
        assert.equal(preloads.length, 3);
        for (const font of preloads) {
            assert.ok(css.includes(`url('${font}')`), font);
            assert.ok(existsSync(new URL(`../public${font}`, import.meta.url)), font);
        }
    });

    test('every drawing the topics name exists, and so does every still picture of the stones', () => {
        const ink = readFileSync(new URL('../src/components/Ink.astro', import.meta.url), 'utf8');
        for (const art of ['spiral', 'window', 'rack', 'sprout', 'books', 'ribbon']) assert.match(ink, new RegExp(`\\n    ${art}: \\[`), art);
        const css = readFileSync(new URL('../public/css/stillness.css', import.meta.url), 'utf8');
        const stills = [...css.matchAll(/url\('(\/images\/stones\/[^']+)'\)/g)].map((m) => m[1]);
        assert.equal(new Set(stills).size, 2);
        for (const path of stills) assert.ok(existsSync(new URL(`../public${path}`, import.meta.url)), path);
    });
});
describe('email link', () => {
    // What Cloudflare puts in place of a mailto link: a key byte, then every
    // byte of the address XORed with it.
    const protect = (address, key = 0x51) => [key, ...Buffer.from(address).map((b) => b ^ key)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const hidden = (hex) => `/cdn-cgi/l/email-protection#${hex}`;

    // Runs javascript/site.js against a page that has nothing but one link,
    // then swaps in another link the way a soft navigation does.
    function visit(first, afterSwap) {
        const link = (href) => ({ href, getAttribute() { return this.href; }, setAttribute(_, value) { this.href = value; } });
        const links = [link(first)];
        const swaps = [];
        const window = { matchMedia: () => ({ matches: false }) };
        const document = {
            getElementById: () => null,
            querySelector: () => null,
            querySelectorAll: (selector) => (selector.includes('email-protection') ? links.filter((a) => a.href.includes('/cdn-cgi/l/email-protection#')) : []),
            addEventListener: (type, handler) => { if (type === 'pjax:swap') swaps.push(handler); },
        };
        runInNewContext(readFileSync(new URL('../public/javascript/site.js', import.meta.url), 'utf8'), { window, document });
        const seen = [links[0].href];
        links[0] = link(afterSwap);
        swaps.forEach((handler) => handler());
        return [...seen, links[0].href];
    }

    test('a protected address works on a full load and again after a soft navigation', () => {
        const address = 'someone@example.com';
        assert.deepEqual(visit(hidden(protect(address)), hidden(protect(address, 0x07))), [`mailto:${address}`, `mailto:${address}`]);
    });

    test('anything that is not a plain address is left as it came', () => {
        const bad = [hidden('zz'), hidden(protect('not an address')), hidden(protect('a@b.com?body=x'))];
        assert.deepEqual(visit(bad[0], bad[1]), [bad[0], bad[1]]);
        assert.equal(visit(bad[2], bad[2])[1], bad[2]);
    });
});

describe('peek card data', () => {
    test('reading time counts prose at 220 words a minute, never under one, code not counted', () => {
        const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
        assert.equal(content.readingMinutes('Hi.'), 1);
        assert.equal(content.readingMinutes(words(660)), 3);
        const code = '```\n' + words(2200) + '\n```';
        assert.equal(content.readingMinutes(`${words(440)}\n\n${code}`), 2);
    });

    test('the opening is plain text from the first paragraphs, cut near 200 characters', () => {
        const body = '# Title\n\n![cover](https://x.test/a.png)\n\nShort start with a [link](https://x.test) and **bold**.\n\nThen <b>more</b> prose follows here.\n\n## Later\nNot this.';
        assert.equal(content.openingText(body), 'Short start with a link and bold. Then more prose follows here.');
        const long = Array.from({ length: 80 }, () => 'lorem').join(' ');
        const cut = content.openingText(long);
        assert.ok(cut.length <= 200 && cut.endsWith('…'), cut);
        assert.ok(!cut.includes('<') && !cut.includes('**'));
        assert.equal(content.openingText('```\ncode only\n```'), '');
    });

    test('topic, label and date', () => {
        assert.equal(content.topicName('homelab'), 'Homelab');
        assert.equal(content.topicName('MacOS'), 'MacOS');
        assert.equal(content.topicName(''), '');
        assert.equal(content.peekLabel({ tag: 'AI', body: 'one two' }), 'AI · about 1 min read');
        assert.equal(content.peekLabel({ tag: '', body: 'one two' }), 'about 1 min read');
        assert.equal(content.longDate('2026-07-30'), 'Jul 30, 2026');
        assert.equal(content.monthDay('2026-07-30'), 'July 30');
    });
});

describe('TL;DR removal', () => {
    test('drops a TL;DR heading section and TL;DR paragraphs, keeps code', () => {
        const body = '# Title\n\nIntro\n\n## TL;DR\n\nShort version.\n\nMore.\n\n## Next\n\n**TL;DR:** gone\nstill gone\n\nKept\n\n```\n## TL;DR in code\n```';
        assert.equal(stripTldr(body), '# Title\n\nIntro\n\n## Next\n\nKept\n\n```\n## TL;DR in code\n```');
    });
});
