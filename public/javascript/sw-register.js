/* Turns on public/sw.js, which saves seen pages and files for slow or missing
   connections. To switch it off, see the top of that file.
   Written in old-style JavaScript: it loads in every browser. */
(function () {
    if (!('serviceWorker' in navigator)) return;

    window.addEventListener('load', function () {
        var firstVisit = !navigator.serviceWorker.controller;

        navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(function () {
            if (!firstVisit) return;
            return navigator.serviceWorker.ready.then(function (registration) {
                var files = performance.getEntriesByType('resource').map(function (entry) { return entry.name; });
                registration.active.postMessage({ save: [location.href.split('#')[0]].concat(files) });
            });
        }).catch(function () {
            // Private windows and blocked storage: the site works as before.
        });
    });
})();
