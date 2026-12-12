/* The homepage sky: the sun and moon cross the ring on the device's own
   local clock. The simple 06:00 sunrise / 18:00 sunset model keeps this
   private and deterministic without asking for location permission. The
   moon follows its real synodic month, so its rise moves from sunrise at new
   moon to sunset at full moon. Without this script the drawing keeps its low
   sun. */
(function () {
    if (!window.SITE_MODERN) return;
    var svg = document.querySelector('.horizon--live');
    if (!svg) return;

    var NS = 'http://www.w3.org/2000/svg';
    var CX = 310, HY = 330, ARC = 200, SUN_R = 34, MOON_R = 30;
    var SYNODIC = 29.530588853;
    var NEW_MOON = Date.UTC(2000, 0, 6, 18, 14); // a known new moon

    var sky = svg.querySelector('.horizon__sky');
    var caption = document.querySelector('.home__sky');

    function el(name, attrs, parent) {
        var node = document.createElementNS(NS, name);
        for (var key in attrs) node.setAttribute(key, attrs[key]);
        (parent || sky).appendChild(node);
        return node;
    }

    // Above the horizon is the sky; below it is the water's reflection.
    var defs = el('defs', {}, svg);
    var up = el('clipPath', { id: 'sky-up' }, defs);
    el('rect', { x: 0, y: 0, width: 620, height: HY }, up);
    var down = el('clipPath', { id: 'sky-down' }, defs);
    el('rect', { x: 0, y: HY, width: 620, height: 290 }, down);

    var clips = { sun: [], moon: [] };
    function body(kind, clipId, reflect) {
        var g = el('g', { 'clip-path': 'url(#' + clipId + ')' });
        clips[kind].push(g);
        return el('g', reflect ? { opacity: '.18' } : {}, g);
    }

    var sunUp = body('sun', 'sky-up'), sunDown = body('sun', 'sky-down', true);
    el('circle', { r: SUN_R, 'class': 'horizon__sun' }, sunUp);
    el('circle', { r: SUN_R, 'class': 'horizon__sun' }, sunDown);

    // A real moon: a lit face with its dark seas (maria) and craters, shaded
    // toward the rim, cut to the phase, over faint earthshine on the dark side.
    var glow = el('radialGradient', { id: 'moon-glow' }, defs);
    el('stop', { offset: '55%', 'class': 'horizon__moon-stop' }, glow).setAttribute('stop-opacity', '.3');
    el('stop', { offset: '100%', 'class': 'horizon__moon-stop' }, glow).setAttribute('stop-opacity', '0');
    var limb = el('radialGradient', { id: 'moon-limb' }, defs);
    el('stop', { offset: '60%', 'class': 'horizon__moon-shade' }, limb).setAttribute('stop-opacity', '0');
    el('stop', { offset: '100%', 'class': 'horizon__moon-shade' }, limb).setAttribute('stop-opacity', '.45');

    // [x, y, rx, ry] in moon radii; x right, y down, seen from the north.
    var SEAS = [
        [-0.5, -0.05, 0.3, 0.5],   // Oceanus Procellarum
        [-0.28, -0.42, 0.27, 0.25], // Mare Imbrium
        [0.12, -0.35, 0.17, 0.17],  // Mare Serenitatis
        [0.3, -0.08, 0.2, 0.16],    // Mare Tranquillitatis
        [0.62, -0.25, 0.1, 0.08],   // Mare Crisium
        [0.57, 0.17, 0.09, 0.13],   // Mare Fecunditatis
        [-0.2, 0.45, 0.17, 0.15]    // Mare Nubium
    ];
    var CRATERS = [
        [-0.1, 0.72, 0.06],  // Tycho
        [-0.37, 0.02, 0.05], // Copernicus
        [-0.64, -0.04, 0.045], // Kepler
        [0.3, 0.5, 0.05],
        [0.05, 0.18, 0.04],
        [-0.55, 0.5, 0.04],
        [0.68, 0.45, 0.035]
    ];

    var moonUp = body('moon', 'sky-up'), moonDown = body('moon', 'sky-down', true);
    var moonParts = [];
    [moonUp, moonDown].forEach(function (g, i) {
        el('circle', { r: MOON_R * 1.9, fill: 'url(#moon-glow)', 'class': 'horizon__moon-glow' }, g);
        el('circle', { r: MOON_R, 'class': 'horizon__moon-dark' }, g);
        var cut = el('clipPath', { id: 'moon-lit-' + i }, defs);
        moonParts.push(el('path', {}, cut));
        var lit = el('g', { 'clip-path': 'url(#moon-lit-' + i + ')' }, g);
        el('circle', { r: MOON_R, 'class': 'horizon__moon' }, lit);
        SEAS.forEach(function (s) {
            el('ellipse', { cx: (s[0] * MOON_R).toFixed(1), cy: (s[1] * MOON_R).toFixed(1),
                rx: (s[2] * MOON_R).toFixed(1), ry: (s[3] * MOON_R).toFixed(1),
                'class': 'horizon__moon-sea' }, lit);
        });
        CRATERS.forEach(function (c) {
            el('circle', { cx: (c[0] * MOON_R).toFixed(1), cy: (c[1] * MOON_R).toFixed(1),
                r: (c[2] * MOON_R).toFixed(1), 'class': 'horizon__moon-crater' }, lit);
        });
        el('circle', { r: MOON_R, fill: 'url(#moon-limb)' }, lit);
    });

    // Where a body is on its arc, as an hour angle in hours after rising.
    function place(groups, hours) {
        var a = Math.PI * hours / 12;
        var s = Math.sin(a);
        var x = CX - ARC * Math.cos(a);
        var y = HY - ARC * s;
        groups[0].setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
        groups[1].setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + (2 * HY - y).toFixed(1) + ')');
        return s;
    }

    function phasePath(age, r) {
        var c = Math.cos(2 * Math.PI * age / SYNODIC);
        var rx = Math.abs(c) * r;
        var waxing = age < SYNODIC / 2;
        var d = 'M0 ' + -r + 'A' + r + ' ' + r + ' 0 0 1 0 ' + r +
            'A' + rx.toFixed(2) + ' ' + r + ' 0 0 ' + (c > 0 ? 0 : 1) + ' 0 ' + -r + 'z';
        return { d: d, flip: !waxing };
    }

    function phaseName(age) {
        var p = age / SYNODIC;
        if (p < 0.03 || p >= 0.97) return 'New moon';
        if (p < 0.22) return 'Waxing crescent';
        if (p < 0.28) return 'First quarter';
        if (p < 0.47) return 'Waxing gibbous';
        if (p < 0.53) return 'Full moon';
        if (p < 0.72) return 'Waning gibbous';
        if (p < 0.78) return 'Last quarter';
        return 'Waning crescent';
    }

    function near(h, target, span) {
        var d = Math.abs(h - target);
        return Math.min(d, 24 - d) <= span;
    }

    function update() {
        if (!svg.isConnected) { window.clearInterval(timer); return; }
        var now = new Date();
        var h = now.getHours() + now.getMinutes() / 60;
        var age = ((now.getTime() - NEW_MOON) / 86400000) % SYNODIC;
        if (age < 0) age += SYNODIC;

        var sunHours = h - 6;
        var sunS = place([sunUp, sunDown], sunHours);
        var moonHours = ((h - 6 - age / SYNODIC * 24) % 24 + 24) % 24; // 0-12 up, 12-24 down
        var sunShown = sunS > -0.25;
        var moonS = Math.sin(Math.PI * moonHours / 12);
        var moonShown = moonS > -0.25;
        place([moonUp, moonDown], moonHours);

        for (var j = 0; j < 2; j++) {
            clips.sun[j].style.display = sunShown ? '' : 'none';
            clips.moon[j].style.display = moonShown ? '' : 'none';
        }

        var ph = phasePath(age, MOON_R);
        var lit = (1 - Math.cos(2 * Math.PI * age / SYNODIC)) / 2; // 0 new, 1 full
        for (var i = 0; i < 2; i++) {
            clips.moon[i].querySelector('.horizon__moon-glow').setAttribute('opacity', (0.15 + 0.85 * lit).toFixed(2));
            moonParts[i].setAttribute('d', ph.d);
            moonParts[i].setAttribute('transform', ph.flip ? 'scale(-1 1)' : '');
        }

        // What the caption says.
        var moonRise = ((6 + age / SYNODIC * 24) % 24 + 24) % 24;
        var moonSet = (moonRise + 12) % 24;
        var text;
        if (near(h, 6, 0.5)) text = 'Sunrise';
        else if (near(h, 18, 0.5)) text = 'Sunset';
        else if (near(h, moonRise, 0.5)) text = 'Moonrise';
        else if (near(h, moonSet, 0.5)) text = 'Moonset';
        else if (near(h, 12, 0.5)) text = 'Noon sun';
        else if (moonShown && moonS > 0 && (sunS < 0) && age > 13.3 && age < 16.2) text = 'Full moon';
        else if (sunS > 0) text = h < 12 ? 'Morning' : 'Afternoon';
        else if (moonS > 0) text = phaseName(age);
        else text = 'Night';
        if (caption && caption.textContent !== text) caption.textContent = text;
    }

    svg.classList.add('is-live');
    var timer = window.setInterval(update, 30000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) update(); });
    update();
})();
