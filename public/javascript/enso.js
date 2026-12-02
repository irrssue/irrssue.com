/* The homepage: a ring drawn in ink, with Projects, Writing and Videos written
   along it as real links, and the music player (already in the page) in its
   middle.

   The first time the page opens, a brush paints the ring in one stroke and the
   words arrive as it passes them. On later visits to the page in the same
   session, and with reduced motion, it is simply there.

   This file is loaded each time the homepage appears (on a first load and
   after a soft navigation to it) and lets go of everything when the page is
   swapped away. */
(function () {
    'use strict';
    var root = document.querySelector('[data-enso]');
    if (!root || root.getAttribute('data-inked')) return;
    root.setAttribute('data-inked', 'true');
    document.documentElement.classList.remove('no-ring');

    var ring = root.querySelector('[data-ring]');
    var player = ring && ring.querySelector('.mp');
    var ENSO = window.ENSO = { drawing: false, progress: 0, built: 0, nudged: 0, washed: 0, wide: false };
    if (!ring || !player) return;

    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    /* The same condition as the wide composition in css/stillness.css. */
    var wide = window.matchMedia('(min-width: 1080px), (min-width: 900px) and (min-aspect-ratio: 6/5)');
    var cleanups = [];
    var timers = [];
    var NS = 'http://www.w3.org/2000/svg';

    function on(target, type, handler, options) {
        target.addEventListener(type, handler, options);
        cleanups.push(function () { target.removeEventListener(type, handler, options); });
    }

    function later(fn, ms) {
        var id = window.setTimeout(fn, ms);
        timers.push(id);
        return id;
    }

    function within(value, low, high) {
        return Math.max(low, Math.min(high, value));
    }

    function rad(deg) {
        return deg * Math.PI / 180;
    }

    function ease(u) {
        return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    }

    /* ---- What is drawn, on a square of 2S units ---- */

    var PLACES = [
        { name: 'Projects', href: '/work/', label: 'Projects' },
        { name: 'Writing', href: '/writing/', label: 'Writing' },
        { name: 'Videos', href: 'https://www.youtube.com/@irrssue', label: 'Videos, on YouTube in a new tab', away: true }
    ];

    function geometry() {
        if (wide.matches) return { R: 222, S: 298, font: 23, span: 34, thick: 10.5, drift: 1, hair: 1, angles: [295, 180, 65], touch: 38 };
        return { R: 118, S: 174, font: 16, span: 44, thick: 6.5, drift: 0.6, hair: 0.7, angles: [305, 180, 55], touch: 38 };
    }

    /* The stroke is revealed from here to here (degrees, 0 at the top, clockwise). */
    var FROM = 30;
    var TO = 358;
    var LENGTH = 3800;
    var START = 700;

    /* A brush stroke as a filled shape: it presses in, then thins as it
       travels, and the line drifts like a hand. */
    function brush(pt, r, thick, a0, a1, n, drift) {
        var outer = [];
        var inner = [];
        var centre = [];
        var half = [];
        var angle = [];
        for (var i = 0; i <= n; i++) {
            var t = i / n;
            var a = a0 + (a1 - a0) * t;
            var press = (t < 0.07 ? 0.55 + 0.45 * (t / 0.07) : 1 - 0.55 * Math.pow((t - 0.07) / 0.93, 1.5)) * (t > 0.86 ? 1 - 0.62 * Math.pow((t - 0.86) / 0.14, 1.4) : 1);
            var w = thick * press * (1 + 0.1 * Math.sin(t * 53)) / 2 + 0.5;
            var d = drift * (2.4 * Math.sin(t * 15 + 1.3) + 1.5 * Math.sin(t * 39 + 0.4));
            angle.push(a);
            centre.push(r + d);
            half.push(w);
            outer.push(pt(a, r + d + w));
            inner.push(pt(a, r + d - w));
        }
        function fmt(p) { return p[0].toFixed(2) + ' ' + p[1].toFixed(2); }
        return { shape: 'M' + outer.map(fmt).join('L') + 'L' + inner.reverse().map(fmt).join('L') + 'Z', ctr: centre, hw: half, ang: angle };
    }

    var svg = null;
    var built = null;
    var words = [];
    var sun = null;

    function build(complete) {
        var g = geometry();
        var R = g.R;
        var S = g.S;
        function pt(deg, r) {
            r = r === undefined ? R : r;
            return [S + r * Math.sin(rad(deg)), S - r * Math.cos(rad(deg))];
        }
        function f1(n) { return n.toFixed(1); }
        function xy(p) { return f1(p[0]) + ' ' + f1(p[1]); }
        function arc(a, b, r, sweep) {
            return 'M' + xy(pt(a, r)) + 'A' + r + ' ' + r + ' 0 ' + (Math.abs(b - a) > 180 ? 1 : 0) + ' ' + sweep + ' ' + xy(pt(b, r));
        }
        var seed = 11;
        function rnd() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }

        var main = brush(pt, R, g.thick, 32, 346, 240, g.drift);
        var extra = '';
        var k;
        var i;
        /* Dry streaks inside the stroke, where the bristles part. */
        for (k = 0; k < 6; k++) {
            var off = rnd() * 1.2 - 0.6;
            var start = Math.floor(main.ang.length * (0.5 + rnd() * 0.3));
            var pts = [];
            for (i = start; i < main.ang.length; i++) pts.push(xy(pt(main.ang[i], main.ctr[i] + off * main.hw[i])));
            extra += '<path class="en-gap" d="M' + pts.join('L') + '" stroke-width="' + (0.8 + rnd() * 1.1).toFixed(1) + '" stroke-dasharray="' + (4 + rnd() * 12).toFixed(0) + ' ' + (14 + rnd() * 30).toFixed(0) + ' ' + (3 + rnd() * 9).toFixed(0) + ' ' + (10 + rnd() * 24).toFixed(0) + '"/>';
        }
        /* Hairs that fan out past the end of the stroke. */
        var end = main.ang.length - 1;
        for (k = 0; k < 5; k++) {
            var spread = (k - 2) * 0.6;
            var len = 11 + rnd() * 9;
            var hairs = [];
            for (var j = 0; j <= 14; j++) {
                var u = j / 14;
                hairs.push(xy(pt(main.ang[end] - 5 + u * (len + 5), main.ctr[end] + spread * (main.hw[end] + u * 6) + Math.sin(u * 7 + k) * 0.6)));
            }
            extra += '<path class="en-hair" d="M' + hairs.join('L') + '" stroke-width="' + ((1.7 - k * 0.22) * g.hair).toFixed(1) + '" stroke-dasharray="' + (10 + rnd() * 14).toFixed(0) + ' ' + (2 + rnd() * 5).toFixed(0) + ' ' + (6 + rnd() * 12).toFixed(0) + ' ' + (2 + rnd() * 4).toFixed(0) + '"/>';
        }

        var defs = '';
        var marks = '';
        PLACES.forEach(function (place, n) {
            var deg = g.angles[n];
            var upper = Math.cos(rad(deg)) > 0;
            var r = upper ? R + 22 : R + 22 + g.font * 0.72;
            defs += '<path id="en-p' + n + '" d="' + (upper ? arc(deg - g.span, deg + g.span, r, 1) : arc(deg + g.span, deg - g.span, r, 0)) + '" fill="none"/>';
            marks += '<a class="en-word" href="' + place.href + '"' + (place.away ? ' target="_blank" rel="noopener noreferrer"' : '') + ' draggable="false" aria-label="' + place.label + '" data-i="' + n + '">' +
                '<path class="en-hit"/><path class="en-wash" pathLength="1"/>' +
                '<text class="en-text"><textPath href="#en-p' + n + '" startOffset="50%" text-anchor="middle">' + place.name + '<tspan class="en-arrow" dx="5">↗</tspan></textPath></text></a>' +
                '<line class="en-tick" x1="' + f1(pt(deg, R - 9)[0]) + '" y1="' + f1(pt(deg, R - 9)[1]) + '" x2="' + f1(pt(deg, R + 9)[0]) + '" y2="' + f1(pt(deg, R + 9)[1]) + '"/>';
        });

        if (svg && svg.parentNode) svg.parentNode.removeChild(svg);
        var holder = document.createElement('div');
        holder.innerHTML = '<svg xmlns="' + NS + '" viewBox="0 0 ' + 2 * S + ' ' + 2 * S + '" role="navigation" aria-label="Explore" focusable="false">' +
            '<defs><mask id="en-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="' + 2 * S + '" height="' + 2 * S + '"><path class="en-reveal" pathLength="1" d="' + arc(FROM, TO, R, 1) + '" style="stroke-width:' + R + ';stroke-dashoffset:' + (complete ? 0 : 1) + '"/></mask>' + defs + '</defs>' +
            '<g mask="url(#en-mask)" aria-hidden="true"><path class="en-halo" d="' + main.shape + '"/><path class="en-brush" d="' + main.shape + '"/>' + extra + '</g>' + marks + '</svg>';
        svg = holder.firstChild;
        ring.insertBefore(svg, ring.firstChild);

        var reveal = svg.querySelector('.en-reveal');
        var links = Array.prototype.slice.call(svg.querySelectorAll('.en-word'));
        var ticks = Array.prototype.slice.call(svg.querySelectorAll('.en-tick'));
        words = links.map(function (link, n) {
            var deg = g.angles[n];
            return {
                link: link,
                tick: ticks[n],
                deg: deg,
                upper: Math.cos(rad(deg)) > 0,
                /* When the stroke, going clockwise, reaches it. */
                at: (deg - FROM) / (TO - FROM),
                shown: false
            };
        });
        built = { g: g, pt: pt, arc: arc, reveal: reveal, S: S };
        ENSO.built++;
        ENSO.wide = wide.matches;

        words.forEach(function (word) {
            if (complete) show(word);
            on(word.link, 'focus', function () { show(word); });
            /* A finger paints the word at once; the link follows as usual. */
            on(word.link, 'pointerdown', function (event) {
                if (event.pointerType === 'mouse') return;
                word.link.classList.add('is-washed');
                ENSO.washed++;
                later(function () { word.link.classList.remove('is-washed'); }, 900);
            });
        });
        fit();
        placeSun();
    }

    function show(word) {
        if (word.shown) return;
        word.shown = true;
        word.link.classList.add('on');
        word.tick.classList.add('on');
    }

    /* The brush wash behind each word is as long as the word, along the same
       curve, and the touch area is at least 44 px high on screen. */
    function fit() {
        if (!built || !svg) return;
        var g = built.g;
        var size = svg.getBoundingClientRect().width;
        var scale = size ? size / (2 * g.S) : 1;
        words.forEach(function (word) {
            var text = word.link.querySelector('.en-text');
            var length = text.getComputedTextLength ? text.getComputedTextLength() : 0;
            if (!length) return;
            var base = word.upper ? g.R + 22 : g.R + 22 + g.font * 0.72;
            var rr = word.upper ? base + g.font * 0.32 : base - g.font * 0.32;
            var half = (length / 2 + 9) / rr * 180 / Math.PI;
            var d = word.upper ? built.arc(word.deg - half, word.deg + half, rr, 1) : built.arc(word.deg + half, word.deg - half, rr, 0);
            var wash = word.link.querySelector('.en-wash');
            var hit = word.link.querySelector('.en-hit');
            wash.setAttribute('d', d);
            wash.style.strokeWidth = String(g.font * 1.15);
            hit.setAttribute('d', d);
            hit.style.strokeWidth = String(Math.max(g.font * 1.5, 46 / scale));
        });
    }

    /* ---- The time of day: midnight at the top ---- */

    function placeSun() {
        if (!built) return;
        if (!sun) {
            sun = document.createElement('i');
            sun.className = 'en-sun';
            sun.setAttribute('aria-hidden', 'true');
            ring.appendChild(sun);
        }
        var now = new Date();
        var p = built.pt((now.getHours() + now.getMinutes() / 60) / 24 * 360);
        sun.style.left = (p[0] / (2 * built.S) * 100).toFixed(2) + '%';
        sun.style.top = (p[1] / (2 * built.S) * 100).toFixed(2) + '%';
    }

    /* ---- The brush ---- */

    var raf = 0;
    var t0 = null;
    var done = false;

    function tick(now) {
        raf = 0;
        if (t0 === null) t0 = now + START;
        var p = ease(within((now - t0) / LENGTH, 0, 1));
        ENSO.progress = p;
        built.reveal.style.strokeDashoffset = String(1 - p);
        words.forEach(function (word) {
            if (p >= word.at + 0.015) show(word);
        });
        if (p < 1) {
            raf = window.requestAnimationFrame(tick);
            return;
        }
        finish(true);
    }

    function finish(nudge) {
        window.cancelAnimationFrame(raf);
        raf = 0;
        done = true;
        ENSO.drawing = false;
        ENSO.progress = 1;
        built.reveal.style.strokeDashoffset = '0';
        words.forEach(show);
        /* Once, after the ring is complete: each word is brushed over in turn
           to show that it can be touched. */
        if (nudge && !reduced.matches) {
            words.forEach(function (word, i) {
                later(function () {
                    word.link.classList.add('nudge');
                    ENSO.nudged++;
                    later(function () { word.link.classList.remove('nudge'); }, 2200);
                }, 700 + i * 700);
            });
        }
    }

    /* ---- The player in the middle ---- */

    var button = document.getElementById('npPlayBtn');
    var line = player.querySelector('.mp__line i');
    var title = document.getElementById('npTitle');
    var poll = 0;

    function progress() {
        var at = window.npProgress ? window.npProgress() : 0;
        line.style.transform = 'scaleX(' + within(at, 0, 1).toFixed(4) + ')';
    }

    function playing() {
        return !!button && button.getAttribute('aria-pressed') === 'true';
    }

    /* Ripples and the waveform move only while music plays, and the progress
       line is read only then, a few times a second. */
    function sync() {
        var on = playing();
        player.classList.toggle('is-on', on);
        window.clearInterval(poll);
        poll = 0;
        progress();
        if (on && !document.hidden) poll = window.setInterval(progress, 250);
    }

    if (button) {
        sync();
        var watch = window.MutationObserver ? new MutationObserver(sync) : null;
        if (watch) {
            watch.observe(button, { attributes: true, attributeFilter: ['aria-pressed'] });
            cleanups.push(function () { watch.disconnect(); });
        }
        on(document, 'visibilitychange', sync);
        if (title && window.MutationObserver) {
            /* A new song: its name settles in, and the line starts over. */
            var change = new MutationObserver(function () {
                progress();
                if (reduced.matches) return;
                title.classList.remove('is-new');
                void title.offsetWidth;
                title.classList.add('is-new');
            });
            change.observe(title, { childList: true, characterData: true, subtree: true });
            cleanups.push(function () { change.disconnect(); });
        }
    }
    Array.prototype.forEach.call(player.querySelectorAll('[data-skip]'), function (step) {
        on(step, 'click', function () {
            if (window.npSkip) window.npSkip(Number(step.getAttribute('data-skip')));
            /* Paused, nothing else tells the line to start over. */
            later(progress, 60);
        });
    });
    cleanups.push(function () { window.clearInterval(poll); });

    /* ---- Starting, resizing, leaving ---- */

    /* The very first time this page load shows the ring, it is painted. */
    var painting = !window.ENSO_DREW && !reduced.matches;
    window.ENSO_DREW = true;

    build(!painting);
    if (painting) {
        ENSO.drawing = true;
        raf = window.requestAnimationFrame(tick);
    } else {
        finish(false);
    }

    /* Wide and narrow are drawn on different squares. A change while it is
       being painted finishes it. */
    function recast() {
        window.cancelAnimationFrame(raf);
        raf = 0;
        build(true);
        finish(false);
    }
    if (wide.addEventListener) {
        on(wide, 'change', recast);
    } else if (wide.addListener) {
        wide.addListener(recast);
        cleanups.push(function () { wide.removeListener(recast); });
    }

    var sized = window.ResizeObserver ? new ResizeObserver(fit) : null;
    if (sized) {
        sized.observe(ring);
        cleanups.push(function () { sized.disconnect(); });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (root.isConnected) fit(); });
    var clock = window.setInterval(placeSun, 30000);
    cleanups.push(function () { window.clearInterval(clock); });

    function leave() {
        window.cancelAnimationFrame(raf);
        timers.forEach(function (id) { window.clearTimeout(id); });
        cleanups.forEach(function (undo) { undo(); });
        document.removeEventListener('pjax:swap', leave);
    }
    document.addEventListener('pjax:swap', leave);
})();
