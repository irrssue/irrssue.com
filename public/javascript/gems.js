/* Gems: marks the photo on screen, so its progress tick lights, and lets
   the ticks, the keyboard and "scroll ↓" glide to a photo. The page is complete without this. Loaded again on every soft navigation
   to /gems/ and cleans up after itself on the next one. */
(function () {
    var main = document.querySelector('.gems');
    if (!main || main.getAttribute('data-live') || !('IntersectionObserver' in window)) return;
    main.setAttribute('data-live', 'true');

    var scenes = Array.prototype.slice.call(main.querySelectorAll('.gem'));
    var ticks = [];
    var current = 0;

    // The photos scroll inside .gems (see css/gems.css); the CSS makes the
    // trip smooth unless the visitor asked for less motion.
    function go(n) {
        n = Math.max(0, Math.min(scenes.length - 1, n));
        main.scrollTo({ top: scenes[n].offsetTop });
    }

    if (scenes.length > 1) {
        var bar = document.createElement('nav');
        bar.className = 'gems__ticks';
        bar.setAttribute('aria-label', 'Photos');
        scenes.forEach(function (scene, i) {
            var tick = document.createElement('button');
            tick.type = 'button';
            var title = scene.querySelector('.gem__title');
            tick.setAttribute('aria-label', 'Photo ' + (i + 1) + (title ? ': ' + title.textContent : ''));
            tick.addEventListener('click', function () { go(i); });
            ticks.push(bar.appendChild(tick));
        });
        main.appendChild(bar);
    }

    // Photos are fetched five at a time. The homepage has usually fetched the
    // first five already; the next lot follows as soon as those are in, and
    // each later one as the visitor comes near the end of what is loaded.
    var BATCH = 5;
    var loaded = 0;
    function loadUpTo(count, done) {
        var waiting = 1;
        function arrived() {
            if (--waiting === 0 && done && main.isConnected) done();
        }
        while (loaded < Math.min(count, scenes.length)) {
            scenes.slice(loaded, loaded + BATCH).forEach(function (scene) {
                Array.prototype.forEach.call(scene.querySelectorAll('img'), function (img) {
                    img.loading = 'eager';
                    if (img.complete) return;
                    waiting++;
                    img.addEventListener('load', arrived, { once: true });
                    img.addEventListener('error', arrived, { once: true });
                });
            });
            loaded += BATCH;
        }
        arrived();
    }

    function show(scene) {
        scene.classList.add('is-seen');
        current = scenes.indexOf(scene);
        // Past the first lot, stay a few photos ahead of the visitor.
        if (current >= BATCH - 2) loadUpTo(current + 4);
        ticks.forEach(function (tick, i) {
            tick.classList.toggle('is-on', i === current);
            if (i === current) tick.setAttribute('aria-current', 'true');
            else tick.removeAttribute('aria-current');
        });
    }

    loadUpTo(BATCH, function () { loadUpTo(BATCH * 2); });

    // The photo already on screen lights its tick at once.
    scenes.forEach(function (scene) {
        var box = scene.getBoundingClientRect();
        if (box.top <= window.innerHeight / 2 && box.bottom > window.innerHeight / 2) show(scene);
    });
    main.classList.add('is-live');

    // A thin band across the middle of the screen: whichever photo crosses it
    // is the current one, however tall its scene is.
    var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            if (entry.isIntersecting) show(entry.target);
        });
    }, { rootMargin: '-49% 0px -49% 0px' });
    scenes.forEach(function (scene) { observer.observe(scene); });

    main.addEventListener('click', function (event) {
        if (event.target.closest && event.target.closest('.gem__down')) go(current + 1);
    });

    // The page itself does not scroll, so the keys that would scroll it move
    // between photos instead.
    var KEYS = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };
    function onKey(event) {
        if (!main.isConnected || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
        var target = event.target;
        if (target && target.closest && target.closest('input, textarea, select, button, video, [contenteditable], details[open]')) return;
        var step = KEYS[event.key];
        if (event.key === ' ') step = event.shiftKey ? -1 : 1;
        if (event.key === 'Home') { event.preventDefault(); go(0); return; }
        if (event.key === 'End') { event.preventDefault(); go(scenes.length - 1); return; }
        if (!step) return;
        event.preventDefault();
        go(current + step);
    }
    document.addEventListener('keydown', onKey);

    document.addEventListener('pjax:swap', function leave() {
        if (main.isConnected) return;
        observer.disconnect();
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('pjax:swap', leave);
    });
})();
