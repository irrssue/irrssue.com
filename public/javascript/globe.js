/* ------------------------------------------------------------------
   The dotted globe

   One drawing for every globe on the site: the homepage's "Small World"
   (javascript/small-world.js draws its scene with it), and the small ones
   this file runs by itself on other pages: the corner globe on a post
   (which shrinks in from large when a title brought you there), the globe
   rising behind the goodbye footer and the zero of the 404.

   Those are canvases marked `data-globe`. They share one slow spin,
   follow the theme, stop drawing while off screen or in a hidden tab, and
   stand still for anyone who asked for less motion. `data-globe-drag`
   lets the visitor turn one sideways; up-and-down swipes still scroll.
   ------------------------------------------------------------------ */
(function () {
    var TAU = Math.PI * 2;
    var RAD = Math.PI / 180;

    // Rough continents: ellipses in latitude/longitude (centre, half-height,
    // half-width, all in degrees). Deliberately not a real map.
    var LAND = [[50, -105, 22, 38], [32, -100, 13, 20], [66, -150, 8, 18], [73, -40, 10, 18],
        [17, -92, 8, 10], [-6, -60, 17, 21], [-30, -65, 22, 9], [14, 8, 19, 26], [-8, 24, 24, 15],
        [8, 42, 8, 9], [50, 18, 12, 24], [64, 15, 9, 11], [58, 90, 17, 60], [37, 92, 15, 32],
        [22, 79, 14, 9], [17, 100, 11, 7], [27, 46, 12, 13], [37, 138, 8, 4], [0, 113, 5, 15],
        [-25, 134, 12, 20]];

    // Dots are filled in batches of near-equal brightness rather than one by
    // one: a few dozen fills a frame instead of thousands.
    var LEVELS = 32;
    var lattices = {};

    // `count` points spread evenly over the sphere (a Fibonacci lattice).
    function lattice(count) {
        if (lattices[count]) return lattices[count];
        var dots = {
            count: count,
            cosLat: new Float32Array(count),
            sinLat: new Float32Array(count),
            lon: new Float32Array(count),
            land: new Uint8Array(count)
        };
        for (var i = 0; i < count; i++) {
            var y = 1 - 2 * (i + 0.5) / count;
            var la = Math.asin(y);
            var lo = ((i * 2.39996) % TAU) - Math.PI;
            dots.cosLat[i] = Math.cos(la);
            dots.sinLat[i] = y;
            dots.lon[i] = lo;
            for (var j = 0; j < LAND.length; j++) {
                var b = LAND[j];
                var u = (la / RAD - b[0]) / b[2];
                var v = (lo / RAD - b[1]) / b[3];
                if (u * u + v * v < 1) {
                    dots.land[i] = 1;
                    break;
                }
            }
        }
        lattices[count] = dots;
        return dots;
    }

    /* Latitude/longitude (as cosine, sine and longitude) seen from the
       current turn: x right, y up, z toward the viewer. */
    function rotate(cl, sl, lo, yaw, pitch, out) {
        var l = lo + yaw;
        var x = cl * Math.sin(l);
        var z = cl * Math.cos(l);
        var cp = Math.cos(pitch);
        var sp = Math.sin(pitch);
        out[0] = x;
        out[1] = sl * cp - z * sp;
        out[2] = sl * sp + z * cp;
        return out;
    }

    function colors() {
        var style = getComputedStyle(document.documentElement);
        var read = function (name, fallback) {
            return style.getPropertyValue(name).trim() || fallback;
        };
        return {
            ink: read('--text-strong', '#171614'),
            bg: read('--bg', '#faf9f7'),
            pin: read('--pin', '#e8663d'),
            pinInk: read('--pin-ink', '#ffffff')
        };
    }

    var point = [0, 0, 0];

    /* Draws the disk and its dots. o: cx, cy, r, yaw, pitch, colors, and
       optionally dots (count), landR, seaR, landAlpha, seaAlpha, rim. */
    function draw(ctx, o) {
        var dots = lattice(o.dots || 3800);
        var landR = o.landR || 2.3;
        var seaR = o.seaR || 1.2;
        var landAlpha = o.landAlpha || 0.85;
        var seaAlpha = o.seaAlpha || 0.13;
        var R = o.r;

        // The disk hides whatever is behind the globe and the dots on its back.
        ctx.globalAlpha = 1;
        ctx.fillStyle = o.colors.bg;
        ctx.beginPath();
        ctx.arc(o.cx, o.cy, R + (o.rim === undefined ? 4 : o.rim), 0, TAU);
        ctx.fill();
        ctx.strokeStyle = o.colors.ink;
        ctx.globalAlpha = 0.2;
        ctx.stroke();

        var land = [];
        var sea = [];
        for (var i = 0; i < dots.count; i++) {
            rotate(dots.cosLat[i], dots.sinLat[i], dots.lon[i], o.yaw, o.pitch, point);
            var z = point[2];
            if (z < 0) continue;
            var level = Math.round(z * (LEVELS - 1));
            var list = dots.land[i] ? land : sea;
            var path = list[level] || (list[level] = new Path2D());
            var r = dots.land[i] ? landR : seaR;
            var x = o.cx + point[0] * R;
            var y = o.cy - point[1] * R;
            path.moveTo(x + r, y);
            path.arc(x, y, r, 0, TAU);
        }
        ctx.fillStyle = o.colors.ink;
        for (var k = 0; k < LEVELS; k++) {
            var shade = 0.35 + 0.65 * (k / (LEVELS - 1));
            if (sea[k]) {
                ctx.globalAlpha = seaAlpha * shade;
                ctx.fill(sea[k]);
            }
            if (land[k]) {
                ctx.globalAlpha = landAlpha * shade;
                ctx.fill(land[k]);
            }
        }
        ctx.globalAlpha = 1;
    }

    function pill(ctx, x, y, w, h, r) {
        if (ctx.roundRect) {
            ctx.roundRect(x, y, w, h, r);
            return;
        }
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    window.SiteGlobe = { TAU: TAU, RAD: RAD, lattice: lattice, rotate: rotate, colors: colors, draw: draw, pill: pill };

    /* ---- The small globes on this page ---- */

    var canvases = Array.prototype.slice.call(document.querySelectorAll('canvas[data-globe]'));
    if (!canvases.length || !window.SITE_MODERN) return;
    var anchor = canvases[0];
    var root = document.documentElement;
    var still = window.matchMedia('(prefers-reduced-motion: reduce)');

    var SPIN = 0.0022;          // radians a frame at 60 fps
    var DRAG = 0.008;
    var INERTIA = 0.93;
    var PITCH = 0.38;

    var yaw = -1.6;
    var vy = 0;
    var drag = null;
    var palette = colors();
    var frame = null;
    var lastFrame = 0;
    var cleanups = [];

    function listen(target, type, handler, options) {
        target.addEventListener(type, handler, options);
        cleanups.push(function () {
            target.removeEventListener(type, handler, options);
        });
    }

    function teardown() {
        stop();
        while (cleanups.length) cleanups.pop()();
    }

    // javascript/pjax.js swaps the page out without telling this file and
    // runs it afresh on the next page that has globes.
    function whileMounted(handler) {
        return function () {
            if (!anchor.isConnected) {
                teardown();
                return;
            }
            return handler.apply(this, arguments);
        };
    }

    var globes = canvases.map(function (canvas) {
        return { canvas: canvas, ctx: canvas.getContext('2d'), visible: false, w: 0, h: 0, dpr: 1 };
    });

    function size(g) {
        var w = g.canvas.clientWidth;
        var h = g.canvas.clientHeight;
        var dpr = window.devicePixelRatio || 1;
        if (!w || !h) return;
        g.w = w;
        g.h = h;
        g.dpr = dpr;
        var bw = Math.round(w * dpr);
        var bh = Math.round(h * dpr);
        if (g.canvas.width !== bw) g.canvas.width = bw;
        if (g.canvas.height !== bh) g.canvas.height = bh;
    }

    // The same proportions at every size: radius 41% of the box, dots that
    // shrink with it but never vanish.
    function paint(g) {
        if (!g.w) size(g);
        if (!g.w) return;
        var ctx = g.ctx;
        var R = Math.min(g.w, g.h) * 0.41;
        var k = Math.max(0.45, R / 200);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, g.canvas.width, g.canvas.height);
        ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
        ctx.lineWidth = 1;
        draw(ctx, {
            cx: g.w / 2, cy: g.h / 2, r: R, yaw: yaw, pitch: PITCH, colors: palette,
            dots: 2600, landR: 2.1 * k, seaR: 1.1 * k, seaAlpha: 0.14, rim: 3
        });
    }

    function paintAll(onlyVisible) {
        globes.forEach(function (g) {
            if (!onlyVisible || g.visible) paint(g);
        });
    }

    function anyVisible() {
        return globes.some(function (g) {
            return g.visible;
        });
    }

    function wantsFrames() {
        return !document.hidden && anyVisible() && (!still.matches || drag !== null || vy !== 0);
    }

    function tick(now) {
        frame = null;
        if (!anchor.isConnected) {
            teardown();
            return;
        }
        // The turn is slow enough that 60 redraws a second is plenty.
        if (drag === null && now - lastFrame < 15) {
            frame = window.requestAnimationFrame(tick);
            return;
        }
        var f = Math.min(now - lastFrame, 64) / (1000 / 60);
        lastFrame = now;
        if (drag === null) {
            yaw += ((still.matches ? 0 : SPIN) + vy) * f;
            vy *= Math.pow(INERTIA, f);
            if (Math.abs(vy) < 1e-5) vy = 0;
        }
        paintAll(true);
        if (wantsFrames()) frame = window.requestAnimationFrame(tick);
    }

    function start() {
        if (frame !== null || !wantsFrames()) return;
        lastFrame = window.performance.now();
        frame = window.requestAnimationFrame(tick);
    }

    function stop() {
        if (frame === null) return;
        window.cancelAnimationFrame(frame);
        frame = null;
    }

    globes.forEach(function (g) {
        var canvas = g.canvas;
        if (!canvas.hasAttribute('data-globe-drag')) return;
        canvas.addEventListener('pointerdown', function (event) {
            if (event.button !== 0) return;
            drag = event.clientX;
            if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
        });
        canvas.addEventListener('pointermove', function (event) {
            if (drag === null) return;
            vy = (event.clientX - drag) * DRAG;
            yaw += vy;
            drag = event.clientX;
            if (frame === null) paint(g);
            start();
        });
        var end = function () {
            drag = null;
            start();
        };
        canvas.addEventListener('pointerup', end);
        canvas.addEventListener('pointercancel', end);
    });

    if ('IntersectionObserver' in window) {
        var watcher = new IntersectionObserver(whileMounted(function (entries) {
            entries.forEach(function (entry) {
                globes.forEach(function (g) {
                    if (g.canvas === entry.target) {
                        g.visible = entry.isIntersecting;
                        if (g.visible) paint(g);
                    }
                });
            });
            if (wantsFrames()) start();
            else stop();
        }));
        globes.forEach(function (g) {
            watcher.observe(g.canvas);
        });
        cleanups.push(function () {
            watcher.disconnect();
        });
    } else {
        globes.forEach(function (g) {
            g.visible = true;
        });
    }

    listen(document, 'visibilitychange', whileMounted(function () {
        if (document.hidden) stop();
        else start();
    }));

    listen(window, 'resize', whileMounted(function () {
        globes.forEach(size);
        paintAll(false);
    }));

    var onStill = whileMounted(function () {
        paintAll(false);
        if (still.matches) stop();
        else start();
    });
    if (still.addEventListener) listen(still, 'change', onStill);

    // The theme switch stamps data-theme inside a view transition; drawing
    // straight away puts the new colours in the picture it fades to.
    if ('MutationObserver' in window) {
        var themeWatch = new MutationObserver(whileMounted(function () {
            palette = colors();
            paintAll(false);
        }));
        themeWatch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
        cleanups.push(function () {
            themeWatch.disconnect();
        });
    }

    listen(document, 'pjax:swap', whileMounted(function () {}));

    // Arriving on a post from a title on the homepage or the Writing page
    // (javascript/notes.js leaves a note), the corner globe shrinks into its
    // corner from large. Started in the same frame it first appears.
    function arrive(host) {
        var note = null;
        try {
            note = JSON.parse(sessionStorage.getItem('irrssue-flight') || 'null');
            sessionStorage.removeItem('irrssue-flight');
        } catch (error) {
            note = null;
        }
        var fresh = note && note.path === location.pathname && Date.now() - note.t < 10000;
        if (!fresh || still.matches || !host.animate) return;
        host.animate([
            { transform: 'translate(-120px, 260px) scale(5)', opacity: 0 },
            { transform: 'none', opacity: 1 }
        ], { duration: 800, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }

    globes.forEach(function (g) {
        var host = g.canvas.closest('[data-globe-host]') || g.canvas;
        host.classList.add('is-live');
        size(g);
        paint(g);
        if (g.canvas.getAttribute('data-globe') === 'corner') arrive(host);
    });
    start();
}());
