/* Runs before the first paint: puts the remembered theme on <html> (dark for a
   new visitor), decides whether the homepage opener plays, and binds the
   top-bar theme button. */
(function () {
    var key = 'irrssue-theme';
    var root = document.documentElement;
    var saved = null;
    try { saved = localStorage.getItem(key); } catch (error) {}
    root.setAttribute('data-theme', saved === 'light' || saved === 'dark' ? saved : 'dark');
    /* The rest needs the scripts only capable browsers are given. */
    if (!window.SITE_MODERN) return;

    /* Homepage, once per visit; not with reduced motion, data saver or a slow
       connection. liquid.js runs it and marks the visit; if that file never
       arrives, the stylesheet lifts the cover by itself. */
    function opens() {
        if (location.pathname !== '/') return false;
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
        var link = navigator.connection;
        if (link && (link.saveData || /(^|-)(2g|3g)$/.test(link.effectiveType || ''))) return false;
        try { return !sessionStorage.getItem('irrssue-liquid-opener'); } catch (error) { return false; }
    }
    if (opens()) root.className += ' opening';
    root.className += ' js';
    /* Still pictures too if the sculpture engine never arrives. */
    window.setTimeout(function () {
        if (!window.SCULPT) root.className += ' no-gl';
    }, 6000);

    function bind() {
        var button = document.getElementById('themeToggle');
        if (!button || button.getAttribute('data-bound')) return;
        button.setAttribute('data-bound', 'true');
        function label() {
            var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
            button.setAttribute('aria-label', 'Switch to ' + next + ' theme');
            button.title = 'Switch to ' + next + ' theme';
        }
        label();
        button.addEventListener('click', function () {
            var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
            root.setAttribute('data-theme', next);
            try { localStorage.setItem(key, next); } catch (error) {}
            label();
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
    else bind();
    document.addEventListener('pjax:swap', bind);
})();
