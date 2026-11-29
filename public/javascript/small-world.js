/* ------------------------------------------------------------------
   Homepage "Small World"

   A dotted globe you can spin, with the intro's greetings standing on it
   as pins, the project screenshots circling it as satellites, and faint
   star dust behind the whole page that drifts against the cursor.

   Everything is drawn in the 640 x 700 scene the design was made on and
   scaled to fit: the right column on a desktop, a smaller globe under the
   hero below 1080px (pins, no satellites; the swipe rail carries the
   projects there).

   The satellites are ordinary links. The stylesheet already lays them
   round the orbit, so without this file they are still there to click;
   this file only sets them moving. Colours come from the theme tokens and
   are read again whenever the theme changes.
   ------------------------------------------------------------------ */
(function () {
    var aside = document.querySelector('.small-world');
    var mini = document.querySelector('.small-world-mini');
    var dust = document.querySelector('.star-dust');
    var anchor = aside || mini || dust;
    if (!anchor) return;

    var root = document.documentElement;
    var TAU = Math.PI * 2;
    var RAD = Math.PI / 180;

    // The scene, in the design's own units.
    var CX = 312;
    var CY = 355;
    var R = 200;
    var ORBIT_RX = 252;
    var ORBIT_RY = 92;
    var TILT = -0.25;
    var COS_T = Math.cos(TILT);
    var SIN_T = Math.sin(TILT);
    var CARD_W = 140;
    var CARD_H = 88;

    // Motion, per frame at 60 fps; scaled by the real frame time.
    var SPIN = 0.0022;
    var ORBIT_SPEED = 0.0022;
    var DRAG_YAW = 0.008;
    var DRAG_PITCH = 0.006;
    var INERTIA = 0.93;
    var PITCH_LIMIT = 0.9;
    var PARALLAX = 14;

    var DEFAULT_CAPTION = 'Drag the globe to spin it';

    // Rough continents: ellipses in latitude/longitude (centre, half-height,
    // half-width, all in degrees). Deliberately not a real map.
    var LAND = [[50, -105, 22, 38], [32, -100, 13, 20], [66, -150, 8, 18], [73, -40, 10, 18],
        [17, -92, 8, 10], [-6, -60, 17, 21], [-30, -65, 22, 9], [14, 8, 19, 26], [-8, 24, 24, 15],
        [8, 42, 8, 9], [50, 18, 12, 24], [64, 15, 9, 11], [58, 90, 17, 60], [37, 92, 15, 32],
        [22, 79, 14, 9], [17, 100, 11, 7], [27, 46, 12, 13], [37, 138, 8, 4], [0, 113, 5, 15],
        [-25, 134, 12, 20]];

    // Greeting, latitude, longitude and stem length (negative hangs below).
    var PINS = [['Hello', 40.7, -74, 30], ['你好', 39.9, 116.4, 58],
        ['नमस्ते', 28.6, 77.2, 34], ['မင်္ဂလာပါ', 16.8, 96.2, -18]];

    // 3800 points spread evenly over the sphere (a Fibonacci lattice).
    var DOTS = 3800;
    var cosLat = new Float32Array(DOTS);
    var sinLat = new Float32Array(DOTS);
    var lon = new Float32Array(DOTS);
    var isLand = new Uint8Array(DOTS);
    (function () {
        for (var i = 0; i < DOTS; i++) {
            var y = 1 - 2 * (i + 0.5) / DOTS;
            var la = Math.asin(y);
            var lo = ((i * 2.39996) % TAU) - Math.PI;
            cosLat[i] = Math.cos(la);
            sinLat[i] = y;
            lon[i] = lo;
            for (var j = 0; j < LAND.length; j++) {
                var b = LAND[j];
                var u = (la / RAD - b[0]) / b[2];
                var v = (lo / RAD - b[1]) / b[3];
                if (u * u + v * v < 1) {
                    isLand[i] = 1;
                    break;
                }
            }
        }
    }());

    // Dots are filled in batches of near-equal brightness rather than one
    // by one: a few dozen fills a frame instead of nearly two thousand.
    var LEVELS = 32;

    var wide = window.matchMedia('(min-width: 1080px)');
    var still = window.matchMedia('(prefers-reduced-motion: reduce)');

    var yaw = -1.6;
    var pitch = 0.38;
    var vy = 0;
    var drag = null;
    var orbit = 0;
    var hold = null;           // the satellite being pointed at or focused
    var mx = 0;
    var my = 0;
    var dustDirty = true;
    var frame = null;
    var lastFrame = 0;
    var colors = {};

    var cleanups = [];

    function listen(target, type, handler, options) {
        target.addEventListener(type, handler, options);
        cleanups.push(function () {
            target.removeEventListener(type, handler, options);
        });
    }

    function onMediaChange(query, handler) {
        if (query.addEventListener) {
            listen(query, 'change', handler);
            return;
        }
        query.addListener(handler);
        cleanups.push(function () {
            query.removeListener(handler);
        });
    }

    function teardown() {
        stop();
        while (cleanups.length) cleanups.pop()();
    }

    // javascript/pjax.js swaps the whole page out without telling this file,
    // and runs it afresh on the next visit home, so anything hooked outside
    // the scene unhooks itself the moment the scene is found detached.
    function whileMounted(handler) {
        return function () {
            if (!anchor.isConnected) {
                teardown();
                return;
            }
            return handler.apply(this, arguments);
        };
    }

    function readColors() {
        var style = getComputedStyle(root);
        var read = function (name, fallback) {
            return style.getPropertyValue(name).trim() || fallback;
        };
        colors = {
            ink: read('--text-strong', '#171614'),
            bg: read('--bg', '#faf9f7'),
            pin: read('--pin', '#e8663d'),
            pinInk: read('--pin-ink', '#ffffff')
        };
    }

    /* ---- Views: the desktop scene and the small one under the hero ---- */

    function makeView(canvas, box, withOrbit) {
        if (!canvas || !canvas.getContext) return null;
        return {
            canvas: canvas,
            ctx: canvas.getContext('2d'),
            box: box,                 // the part of the 640 x 700 scene shown
            withOrbit: withOrbit,
            scale: 1,                 // CSS pixels per scene unit
            visible: true
        };
    }

    var desk = aside && makeView(aside.querySelector('.small-world__globe'),
        { x: 0, y: 0, w: 640, h: 700 }, true);
    var phone = mini && makeView(mini.querySelector('.small-world-mini__globe'),
        { x: 72, y: 90, w: 480, h: 480 }, false);

    var stage = aside && aside.querySelector('.small-world__stage');
    var caption = aside && aside.querySelector('.small-world__caption');
    var sats = aside ? Array.prototype.slice.call(aside.querySelectorAll('.small-world__sat')) : [];

    function activeView() {
        if (wide.matches) return desk;
        return phone;
    }

    function size(view) {
        if (!view) return;
        var w = view.canvas.clientWidth;
        if (!w) return;
        var h = w * view.box.h / view.box.w;
        var dpr = window.devicePixelRatio || 1;
        view.scale = w / view.box.w;
        view.canvas.width = Math.round(w * dpr);
        view.canvas.height = Math.round(h * dpr);
        view.dpr = dpr;
    }

    function rotate(cl, sl, lo, out) {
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

    function orbitLine(ctx, from, to) {
        ctx.strokeStyle = colors.ink;
        ctx.globalAlpha = 0.18;
        ctx.beginPath();
        ctx.ellipse(CX, CY, ORBIT_RX, ORBIT_RY, TILT, from, to);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    var point = [0, 0, 0];

    function drawGlobe(view) {
        if (!view || !view.canvas.width) return;
        var ctx = view.ctx;
        var s = view.scale * view.dpr;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, view.canvas.width, view.canvas.height);
        ctx.setTransform(s, 0, 0, s, -view.box.x * s, -view.box.y * s);
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1;

        // The far half of the orbit passes behind the globe.
        if (view.withOrbit) orbitLine(ctx, Math.PI, TAU);

        // The disk hides that far half and the dots on the back.
        ctx.fillStyle = colors.bg;
        ctx.beginPath();
        ctx.arc(CX, CY, R + 4, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = colors.ink;
        ctx.globalAlpha = 0.2;
        ctx.stroke();

        var land = [];
        var sea = [];
        for (var b = 0; b < LEVELS; b++) {
            land.push(null);
            sea.push(null);
        }
        for (var i = 0; i < DOTS; i++) {
            rotate(cosLat[i], sinLat[i], lon[i], point);
            var z = point[2];
            if (z < 0) continue;
            var level = Math.round(z * (LEVELS - 1));
            var list = isLand[i] ? land : sea;
            var path = list[level] || (list[level] = new Path2D());
            var r = isLand[i] ? 2.3 : 1.2;
            var x = CX + point[0] * R;
            var y = CY - point[1] * R;
            path.moveTo(x + r, y);
            path.arc(x, y, r, 0, TAU);
        }
        ctx.fillStyle = colors.ink;
        for (var k = 0; k < LEVELS; k++) {
            var shade = 0.35 + 0.65 * (k / (LEVELS - 1));
            if (sea[k]) {
                ctx.globalAlpha = 0.13 * shade;
                ctx.fill(sea[k]);
            }
            if (land[k]) {
                ctx.globalAlpha = 0.85 * shade;
                ctx.fill(land[k]);
            }
        }

        // The near half of the orbit passes in front of it.
        if (view.withOrbit) orbitLine(ctx, 0, Math.PI);

        // Greeting pins, fading in as their side of the world turns to face you.
        ctx.font = '600 16px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        for (var p = 0; p < PINS.length; p++) {
            var pin = PINS[p];
            rotate(Math.cos(pin[1] * RAD), Math.sin(pin[1] * RAD), pin[2] * RAD, point);
            if (point[2] < 0.25) continue;
            var X = CX + point[0] * R;
            var Y = CY - point[1] * R;
            var up = pin[3];
            var w = ctx.measureText(pin[0]).width + 22;
            ctx.globalAlpha = Math.min(1, (point[2] - 0.25) * 4);
            ctx.strokeStyle = ctx.fillStyle = colors.pin;
            ctx.beginPath();
            ctx.moveTo(X, Y);
            ctx.lineTo(X, Y - up);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(X, Y, 5, 0, TAU);
            ctx.fill();
            ctx.beginPath();
            pill(ctx, X - w / 2, Y - up - 26, w, 28, 14);
            ctx.fill();
            ctx.fillStyle = colors.pinInk;
            ctx.fillText(pin[0], X, Y - up - 7);
        }
        ctx.globalAlpha = 1;
    }

    /* ---- Satellites ---- */

    function placeSats() {
        if (!stage || !sats.length || !desk) return;
        var k = desk.scale;
        for (var i = 0; i < sats.length; i++) {
            var sat = sats[i];
            var a = orbit + i * TAU / sats.length;
            var x = ORBIT_RX * Math.cos(a);
            var y = ORBIT_RY * Math.sin(a);
            var d = Math.sin(a);
            var left = CX + x * COS_T - y * SIN_T - CARD_W / 2;
            var top = CY + x * SIN_T + y * COS_T - CARD_H / 2;
            sat.style.transform = 'translate3d(' + (left * k).toFixed(2) + 'px, ' +
                (top * k).toFixed(2) + 'px, 0) scale(' + (0.72 + 0.2 * d).toFixed(4) + ')';
            sat.style.opacity = (0.75 + 0.25 * d).toFixed(3);
            // Written only when it changes: a z-index write re-sorts layers.
            var z = sat === hold && sat.__focused ? '70' : d > 0 ? '60' : '20';
            if (sat.__z !== z) {
                sat.__z = z;
                sat.style.zIndex = z;
            }
        }
    }

    function holdSat(sat) {
        hold = sat;
        if (caption) caption.textContent = sat.getAttribute('data-name') || DEFAULT_CAPTION;
        if (frame === null) placeSats();
    }

    function releaseSat(sat) {
        if (hold !== sat) return;
        hold = null;
        if (caption) caption.textContent = DEFAULT_CAPTION;
        if (frame === null) placeSats();
    }

    sats.forEach(function (sat) {
        sat.addEventListener('mouseenter', function () {
            holdSat(sat);
        });
        sat.addEventListener('mouseleave', function () {
            if (!sat.__focused) releaseSat(sat);
        });
        // Tabbing to a satellite does what pointing at one does, and lifts it
        // in front of the globe so the focus ring can be seen.
        sat.addEventListener('focus', function () {
            sat.__focused = true;
            holdSat(sat);
        });
        sat.addEventListener('blur', function () {
            sat.__focused = false;
            releaseSat(sat);
        });
    });

    /* ---- Star dust ---- */

    var dustCtx = dust && dust.getContext && dust.getContext('2d');
    var stars = [];
    for (var n = 0; n < 110; n++) {
        stars.push([Math.random(), Math.random(), Math.random() * 1.8 + 0.4]);
    }

    function sizeDust() {
        if (!dustCtx) return;
        var dpr = window.devicePixelRatio || 1;
        dust.width = Math.round(window.innerWidth * dpr);
        dust.height = Math.round(window.innerHeight * dpr);
        dustDirty = true;
    }

    function drawDust() {
        if (!dustCtx) return;
        dustDirty = false;
        var dpr = window.devicePixelRatio || 1;
        var w = dust.width / dpr;
        var h = dust.height / dpr;
        var px = still.matches ? 0 : mx;
        var py = still.matches ? 0 : my;
        dustCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        dustCtx.clearRect(0, 0, w, h);
        dustCtx.fillStyle = colors.ink;
        dustCtx.globalAlpha = 0.25;
        dustCtx.beginPath();
        for (var i = 0; i < stars.length; i++) {
            var st = stars[i];
            var x = st[0] * w - px * st[2] * PARALLAX;
            var y = st[1] * h - py * st[2] * PARALLAX;
            dustCtx.moveTo(x + st[2], y);
            dustCtx.arc(x, y, st[2], 0, TAU);
        }
        dustCtx.fill();
        dustCtx.globalAlpha = 1;
    }

    /* ---- The loop ---- */

    function drawAll() {
        var view = activeView();
        drawGlobe(view);
        if (view === desk) placeSats();
        drawDust();
    }

    function wantsFrames() {
        var view = activeView();
        if (document.hidden) return false;
        var globeLive = view && view.visible && (!still.matches || drag || vy !== 0);
        return !!globeLive;
    }

    function tick(now) {
        frame = null;
        if (!anchor.isConnected) {
            teardown();
            return;
        }
        // The idle turn is slow enough that 60 redraws a second is plenty;
        // faster screens skip the frames in between unless you are dragging.
        if (!drag && now - lastFrame < 15) {
            frame = window.requestAnimationFrame(tick);
            return;
        }
        // Frames at 60 fps; a stalled tab resumes gently rather than jumping.
        var f = Math.min(now - lastFrame, 64) / (1000 / 60);
        lastFrame = now;
        var moving = !still.matches;

        if (!drag) {
            yaw += ((moving ? SPIN : 0) + vy) * f;
            vy *= Math.pow(INERTIA, f);
            if (Math.abs(vy) < 1e-5) vy = 0;
        }
        if (moving && !hold) orbit += ORBIT_SPEED * f;

        var view = activeView();
        drawGlobe(view);
        if (view === desk) placeSats();
        if (dustDirty) drawDust();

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

    /* ---- Dragging the globe ---- */

    [desk, phone].forEach(function (view) {
        if (!view) return;
        var canvas = view.canvas;
        canvas.addEventListener('pointerdown', function (event) {
            if (event.button !== 0) return;
            drag = [event.clientX, event.clientY];
            if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
        });
        canvas.addEventListener('pointermove', function (event) {
            if (!drag) return;
            vy = (event.clientX - drag[0]) * DRAG_YAW;
            yaw += vy;
            pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch + (event.clientY - drag[1]) * DRAG_PITCH));
            drag = [event.clientX, event.clientY];
            start();
        });
        var end = function () {
            drag = null;
            start();      // lets the globe coast to a stop on its own
        };
        canvas.addEventListener('pointerup', end);
        // A vertical swipe on a phone scrolls the page instead (touch-action:
        // pan-y), and the browser cancels the drag when it does.
        canvas.addEventListener('pointercancel', end);
    });

    /* ---- Keeping in step with the page ---- */

    function sync() {
        size(activeView());
        drawAll();
        start();
    }

    // Only the globe on screen is drawn; the other is display: none.
    if ('IntersectionObserver' in window) {
        var watcher = new IntersectionObserver(whileMounted(function (entries) {
            entries.forEach(function (entry) {
                var view = entry.target === (desk && stage) ? desk : phone;
                if (view) view.visible = entry.isIntersecting;
            });
            if (wantsFrames()) start();
            else stop();
        }));
        if (desk && stage) watcher.observe(stage);
        if (phone) watcher.observe(phone.canvas);
        cleanups.push(function () {
            watcher.disconnect();
        });
    }

    listen(document, 'visibilitychange', whileMounted(function () {
        if (document.hidden) stop();
        else start();
    }));

    listen(window, 'resize', whileMounted(function () {
        sizeDust();
        sync();
    }));

    listen(window, 'pointermove', whileMounted(function (event) {
        if (still.matches) return;
        mx = event.clientX / (window.innerWidth / 2) - 1;
        my = event.clientY / (window.innerHeight / 2) - 1;
        dustDirty = true;
        if (frame === null) drawDust();
    }), { passive: true });

    listen(root, 'mouseleave', whileMounted(function () {
        mx = 0;
        my = 0;
        dustDirty = true;
        if (frame === null) drawDust();
    }));

    onMediaChange(wide, whileMounted(sync));

    onMediaChange(still, whileMounted(function () {
        dustDirty = true;
        drawAll();
        if (still.matches) stop();
        else start();
    }));

    // The theme switch stamps data-theme inside a view transition; redrawing
    // straight away puts the new colours in the picture it fades to, also
    // when nothing else is moving.
    if ('MutationObserver' in window) {
        var themeWatch = new MutationObserver(whileMounted(function () {
            readColors();
            dustDirty = true;
            drawAll();
        }));
        themeWatch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
        cleanups.push(function () {
            themeWatch.disconnect();
        });
    }

    listen(document, 'pjax:swap', whileMounted(function () {}));

    readColors();
    sats.forEach(function (sat) {
        sat.style.left = '';
        sat.style.top = '';
        sat.style.scale = '';
    });
    if (aside) aside.classList.add('is-live');
    if (mini) mini.classList.add('is-live');
    sizeDust();
    size(desk);
    size(phone);
    sync();
}());
