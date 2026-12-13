/* Gems: marks the photo on screen, so it fades in and its progress tick
   lights. The page is complete without this. Loaded again on every soft
   navigation to /gems/ and cleans up after itself on the next one. */
(function () {
    var main = document.querySelector('.gems');
    if (!main || main.getAttribute('data-live') || !('IntersectionObserver' in window)) return;
    main.setAttribute('data-live', 'true');

    var scenes = Array.prototype.slice.call(main.querySelectorAll('.gem'));
    var ticks = [];
    if (scenes.length > 1) {
        var bar = document.createElement('div');
        bar.className = 'gems__ticks';
        bar.setAttribute('aria-hidden', 'true');
        scenes.forEach(function () { ticks.push(bar.appendChild(document.createElement('i'))); });
        main.appendChild(bar);
    }

    function show(scene) {
        scene.classList.add('is-seen');
        var n = scenes.indexOf(scene);
        ticks.forEach(function (tick, i) { tick.classList.toggle('is-on', i === n); });
    }

    // What is already on screen must not dim for a moment.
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

    document.addEventListener('pjax:swap', function leave() {
        if (main.isConnected) return;
        observer.disconnect();
        document.removeEventListener('pjax:swap', leave);
    });
})();
