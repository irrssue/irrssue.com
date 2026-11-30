/* Behaviour of the public pages: the opener, the email link, the phone
   homepage layout, the greeting, the work ring, what the reading-page
   sculpture follows, and the music bar's wave. Loaded once; after a soft
   navigation it sets up the page that came in and drops everything tied to
   the one that left. */
(function () {
    'use strict';
    if (window.LIQUID) return;
    window.LIQUID = true;

    var root = document.documentElement;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    /* The same condition css/liquid.css uses for the wide composition. */
    var wide = window.matchMedia('(min-width: 1080px), (min-width: 900px) and (min-aspect-ratio: 6/5)');
    var GREETINGS = ['Hello', '你好', 'नमस्ते', 'မင်္ဂလာပါ'];
    var cleanups = [];

    function on(target, type, handler, options) {
        target.addEventListener(type, handler, options);
        cleanups.push(function () { target.removeEventListener(type, handler, options); });
    }

    function all(selector, within) {
        return Array.prototype.slice.call((within || document).querySelectorAll(selector));
    }

    function sculpt() {
        return window.SCULPT || null;
    }

    /* ---- Opener: homepage, once per visit (theme.js decides) ---- */
    function opener() {
        var cover = document.getElementById('lqOpener');
        if (!cover) return;
        if (!root.classList.contains('opening')) {
            cover.remove();
            return;
        }
        try { sessionStorage.setItem('irrssue-liquid-opener', '1'); } catch (error) {}
        var word = cover.querySelector('b');
        var count = cover.querySelector('i');
        var n = 0;
        var timer = window.setInterval(function () {
            n = Math.min(100, n + 4);
            count.textContent = String(n);
            word.textContent = GREETINGS[Math.min(3, Math.floor(n / 26))];
            if (n < 100) return;
            window.clearInterval(timer);
            window.setTimeout(function () { cover.classList.add('is-done'); }, 200);
            window.setTimeout(function () {
                cover.remove();
                root.classList.remove('opening');
            }, 1200);
        }, 55);
    }

    /* ---- Homepage ---- */

    /* Below the wide composition the sculptures sit in three rows (two, one in
       the middle, two) sharing the space between the intro and the music bar. */
    function layoutHome(home) {
        var stage = home.querySelector('.lq-objects');
        var intro = home.querySelector('.lq-intro');
        var dock = document.getElementById('lqDock');
        if (!stage || !intro || !dock) return;
        var items = all('.lq-obj', stage);
        /* Set before measuring: it puts the intro where it sits when laid out. */
        home.classList.add('is-laid');
        home.style.minHeight = '';
        if (wide.matches) {
            items.forEach(function (item) { item.removeAttribute('style'); });
            return;
        }
        var W = home.clientWidth;
        var H = home.clientHeight;
        var column = Math.min(W, 560);
        var left = (W - column) / 2;
        var top = intro.offsetTop + intro.offsetHeight + 10;
        /* The bar, the gap under it and ten pixels of air above it. */
        var below = dock.offsetHeight + (parseFloat(getComputedStyle(dock).bottom) || 12) + 10;
        var row = (H - below - top) / 3;
        var smallest = 78;
        if (row < smallest) {
            /* Too short for one screen: scroll rather than overlap. */
            row = smallest;
            home.style.minHeight = Math.ceil(top + 3 * row + below) + 'px';
        }
        var size = Math.min(row - 2, W >= 700 ? 190 : 124, column * 0.4);
        var spots = {
            camera: [100, 0], record: [290, 0], world: [195, 1], books: [100, 2], folder: [290, 2]
        };
        items.forEach(function (item) {
            var spot = spots[item.getAttribute('data-name')];
            if (!spot) return;
            item.style.left = (left + column * spot[0] / 390 - size * 0.6) + 'px';
            item.style.top = (top + row * (spot[1] + 0.5) - size / 2) + 'px';
            item.style.width = size * 1.2 + 'px';
            item.style.height = size + 'px';
        });
    }

    function setupHome() {
        var home = document.querySelector('.lq-home');
        if (!home) return;
        var queued = 0;
        function relayout() {
            if (queued) return;
            queued = window.requestAnimationFrame(function () {
                queued = 0;
                layoutHome(home);
            });
        }
        layoutHome(home);
        on(window, 'resize', relayout);
        if (window.ResizeObserver) {
            var watch = new ResizeObserver(relayout);
            watch.observe(home.querySelector('.lq-intro'));
            watch.observe(document.getElementById('lqDock'));
            cleanups.push(function () { watch.disconnect(); });
        }
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);

        var record = home.querySelector('[data-play]');
        if (record) on(record, 'click', function () {
            var button = document.getElementById('npPlayBtn');
            if (button) button.click();
        });
        var globe = home.querySelector('[data-greet]');
        if (globe) {
            var said = 0;
            on(globe, 'click', function () {
                globe.querySelector('.lq-label').textContent = GREETINGS[said++ % GREETINGS.length];
            });
        }
    }

    /* ---- Writing: the sculpture follows the post under the pointer ---- */
    function setupList() {
        var side = document.querySelector('.lq-side[data-morph]');
        var rows = all('[data-aim]');
        if (!side || !rows.length || !sculpt()) return;
        var base = Number(side.getAttribute('data-shape'));
        var pairs = [[base, 1], [1, base]];
        rows.forEach(function (row) {
            var shape = Number(row.getAttribute('data-aim'));
            var hue = Number(row.getAttribute('data-aim-hue'));
            pairs.push([base, shape], [shape, base]);
            function follow() { sculpt().aim(side, shape, hue); }
            function back() { sculpt().aim(side); }
            on(row, 'pointerenter', follow);
            on(row, 'focus', follow);
            on(row, 'pointerleave', back);
            on(row, 'blur', back);
        });
        sculpt().warm(pairs);
    }

    /* ---- Work: a ring of projects that turns, can be dragged, and drives the
       sculpture beside it ---- */
    function setupWork() {
        var ring = document.querySelector('.lq-ring');
        if (!ring) return;
        var spin = ring.querySelector('.lq-spin');
        var cards = all('.lq-card', ring);
        var big = document.querySelector('.lq-big');
        var count = cards.length;
        if (!spin || !count) return;
        var page = ring.closest('.lq-work');
        page.classList.add('is-ring');

        var step = 360 / count;
        var radius = 0;
        var rotation = 0;
        var speed = 0;
        var drag = null;
        var dragged = false;
        var hover = null;
        var focus = null;
        var shown = -1;
        var last = 0;
        var raf = 0;

        function measure() {
            var width = cards[0].offsetWidth;
            if (!width) return;
            /* The draft's card widths: 360 on the wide composition, 230 below. */
            var drawnAt = wide.matches ? 360 : 230;
            /* The draft's radius for a card of this width, wider if more
               projects would collide on it. */
            radius = Math.max(width * (wide.matches ? 400 : 300) / drawnAt, (width + 10) / (2 * Math.tan(Math.PI / Math.max(count, 3))));
            ring.style.perspective = width * 1500 / drawnAt + 'px';
            cards.forEach(function (card, i) {
                card.style.transform = 'rotateY(' + i * step + 'deg) translateZ(' + radius + 'px)';
            });
        }

        function front() {
            return ((Math.round(-rotation / step) % count) + count) % count;
        }

        function show(index) {
            if (index === shown) return;
            shown = index;
            var card = cards[index];
            if (!big) return;
            big.setAttribute('href', card.getAttribute('href'));
            big.setAttribute('aria-label', 'Open ' + card.getAttribute('data-title'));
            if (card.target) {
                big.target = card.target;
                big.rel = card.rel;
            } else {
                big.removeAttribute('target');
                big.removeAttribute('rel');
            }
            if (sculpt()) {
                sculpt().aim(big, Number(card.getAttribute('data-aim')));
                var next = cards[(index + count - 1) % count];
                var after = cards[(index + 1) % count];
                var here = Number(card.getAttribute('data-aim'));
                sculpt().warm([[here, Number(next.getAttribute('data-aim'))], [here, Number(after.getAttribute('data-aim'))]]);
            }
        }

        function tick(time) {
            raf = window.requestAnimationFrame(tick);
            var frames = last ? Math.min(time - last, 80) / 16.7 : 1;
            last = time;
            if (!drag) {
                if (focus != null) {
                    var to = -focus * step;
                    to += Math.round((rotation - to) / 360) * 360;
                    rotation = reduced.matches ? to : rotation + (to - rotation) * Math.min(1, 0.12 * frames);
                    speed = 0;
                } else if (!reduced.matches) {
                    rotation += (hover == null ? 0.08 * frames : 0) + speed * frames;
                    speed *= Math.pow(0.94, frames);
                }
            }
            spin.style.transform = 'translateZ(' + -radius + 'px) rotateX(-4deg) rotateY(' + rotation + 'deg)';
            show(hover != null ? hover : focus != null ? focus : front());
        }

        cards.forEach(function (card, i) {
            on(card, 'pointerenter', function () { hover = i; });
            on(card, 'pointerleave', function () { hover = null; });
            on(card, 'focus', function () { if (card.matches(':focus-visible')) focus = i; });
            on(card, 'blur', function () { if (focus === i) focus = null; });
        });
        on(ring, 'keydown', function (event) {
            var move = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
            if (!move) return;
            event.preventDefault();
            var i = cards.indexOf(document.activeElement);
            var next = ((i < 0 ? front() : i) + move + count) % count;
            cards[next].focus({ preventScroll: true, focusVisible: true });
            focus = next;
        });
        /* Focusing a card must not scroll the clipped ring sideways. */
        on(ring, 'scroll', function () { ring.scrollLeft = 0; ring.scrollTop = 0; });

        on(ring, 'dragstart', function (event) { event.preventDefault(); });
        on(ring, 'pointerdown', function (event) {
            if (event.button !== 0) return;
            drag = { id: event.pointerId, x: event.clientX, moved: 0 };
            dragged = false;
            speed = 0;
        });
        on(window, 'pointermove', function (event) {
            if (!drag || event.pointerId !== drag.id) return;
            var dx = event.clientX - drag.x;
            drag.x = event.clientX;
            drag.moved += Math.abs(dx);
            if (drag.moved < 6) return;
            if (!dragged) {
                dragged = true;
                focus = null;
                ring.classList.add('is-dragging');
                try { ring.setPointerCapture(drag.id); } catch (error) {}
            }
            speed = dx * 0.3;
            rotation += speed;
        });
        function release(event) {
            if (!drag || event.pointerId !== drag.id) return;
            drag = null;
            ring.classList.remove('is-dragging');
            if (event.pointerType !== 'mouse') hover = null;
        }
        on(window, 'pointerup', release);
        on(window, 'pointercancel', release);
        /* A drag is not a click. */
        on(ring, 'click', function (event) {
            if (!dragged) return;
            dragged = false;
            event.preventDefault();
            event.stopPropagation();
        }, true);

        on(window, 'resize', measure);
        measure();
        raf = window.requestAnimationFrame(tick);
        cleanups.push(function () { window.cancelAnimationFrame(raf); });
    }

    /* ---- Music bar wave (the bar stays across pages) ---- */
    function wave() {
        var button = document.getElementById('npPlayBtn');
        var bars = all('#lqDock .lq-wave i');
        if (!button || !bars.length || !window.MutationObserver) return;
        var raf = 0;
        function paint(time) {
            var scale = window.innerWidth < 700 || !wide.matches ? 0.6 : 1;
            bars.forEach(function (bar, i) {
                bar.style.height = scale * (6 + Math.abs(Math.sin(time / 180 + i * 0.8) * Math.sin(time / 410 + i)) * 24) + 'px';
            });
        }
        function loop(time) {
            paint(time);
            raf = window.requestAnimationFrame(loop);
        }
        function sync() {
            var playing = button.getAttribute('aria-pressed') === 'true';
            window.cancelAnimationFrame(raf);
            raf = 0;
            if (!playing) bars.forEach(function (bar) { bar.style.height = ''; });
            else if (reduced.matches) paint(900);
            else raf = window.requestAnimationFrame(loop);
        }
        new MutationObserver(sync).observe(button, { attributes: true, attributeFilter: ['aria-pressed'] });
        sync();
    }

    /* ---- The email link ----

       Cloudflare hides email addresses from scrapers: a page arrives with the
       address encoded and Cloudflare's own script decodes it, but only on a
       full page load. A homepage swapped in by javascript/pjax.js would keep
       the encoded link, so it is decoded here the same way. The address never
       appears in this file or in the page as sent. */

    /* Cloudflare's encoding: hex pairs, the first is a key XORed with each of
       the others, which together are the address's UTF-8 bytes. */
    function decodeProtected(hex) {
        if (typeof hex !== 'string' || !/^(?:[0-9a-f]{2}){3,}$/i.test(hex)) return null;
        var key = parseInt(hex.slice(0, 2), 16);
        var bytes = '';
        for (var i = 2; i < hex.length; i += 2) {
            var code = parseInt(hex.slice(i, i + 2), 16) ^ key;
            bytes += '%' + (code < 16 ? '0' : '') + code.toString(16);
        }
        var text;
        try {
            text = decodeURIComponent(bytes);
        } catch (error) {
            return null;
        }
        /* Only ever an ordinary address; anything else is left as it came. */
        return /^[^\s@<>"'()\\,;:?&#%]+@[^\s@<>"'()\\,;:?&#%]+\.[^\s@<>"'()\\,;:.?&#%]+$/.test(text) ? text : null;
    }

    function revealEmail() {
        all('a[href*="/cdn-cgi/l/email-protection#"]').forEach(function (link) {
            var address = decodeProtected(link.getAttribute('href').split('#')[1]);
            if (address) link.setAttribute('href', 'mailto:' + address);
        });
    }

    function setup() {
        cleanups.forEach(function (undo) { undo(); });
        cleanups = [];
        revealEmail();
        setupHome();
        setupList();
        setupWork();
    }

    root.classList.add('lq-ready');
    opener();
    wave();
    setup();
    document.addEventListener('pjax:swap', setup);
    /* No ghost images from the graphics, icons or links around them. */
    document.addEventListener('dragstart', function (event) {
        var from = event.target.nodeType === 1 ? event.target : event.target.parentNode;
        if (from && from.closest('[data-unselectable]')) event.preventDefault();
    });
})();
