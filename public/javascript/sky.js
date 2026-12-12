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
    var CX = 310, HY = 330, ARC = 200, SUN_R = 34, MOON_R = SUN_R;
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

    // A low-poly moon: a ten-sided disc of flat facets as big as the sun. The
    // lit part is cut to the phase; the rest stays as a faint shadow of the
    // moon, so the new moon is still seen as a dark disc.
    var N = 10;
    function ring(r, turn) {
        var pts = [];
        for (var k = 0; k < N; k++) {
            var a = (k + turn) * 2 * Math.PI / N - Math.PI / 2;
            pts.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        return pts;
    }
    var OUTER = ring(MOON_R, 0), INNER = ring(MOON_R * 0.55, 0.5);
    function pts(list) {
        return list.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    }
    // The flat shade of each facet, from the centre outward (paper over ink).
    var SHADE = [.0, .22, .08, .3, .12, .0, .26, .1, .34, .16,
                 .18, .06, .28, .1, .2, .3, .04, .24, .12, .32,
                 .08, .26, .14, .02, .22, .3, .1, .18, .06, .24];
    var facets = [];
    for (var k = 0; k < N; k++) {
        var k2 = (k + 1) % N, c = INNER[k], c2 = INNER[k2];
        facets.push([[0, 0], c, c2]);
        facets.push([OUTER[k], OUTER[k2], c]);
        facets.push([c, c2, OUTER[k2]]);
    }

    var moonUp = body('moon', 'sky-up'), moonDown = body('moon', 'sky-down', true);
    var moonParts = [];
    [moonUp, moonDown].forEach(function (g, i) {
        el('polygon', { points: pts(OUTER), 'class': 'horizon__moon-dark' }, g);
        var cut = el('clipPath', { id: 'moon-lit-' + i }, defs);
        moonParts.push(el('path', {}, cut));
        var lit = el('g', { 'clip-path': 'url(#moon-lit-' + i + ')' }, g);
        el('polygon', { points: pts(OUTER), 'class': 'horizon__moon' }, lit);
        facets.forEach(function (t, n) {
            el('polygon', { points: pts(t), 'class': 'horizon__moon-facet',
                'fill-opacity': SHADE[n % SHADE.length] }, lit);
        });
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
        for (var i = 0; i < 2; i++) {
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
