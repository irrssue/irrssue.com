/* Runs before the first paint: puts the remembered theme on <html> (light for a
   new visitor) and binds the header's theme button. */
(function () {
    var key = 'irrssue-theme';
    var root = document.documentElement;
    var saved = null;
    try { saved = localStorage.getItem(key); } catch (error) {}
    root.setAttribute('data-theme', saved === 'light' || saved === 'dark' ? saved : 'light');

    /* On data saver, 2G or 3G the page reads in the device's own fonts (see
       html.lite-type in css/stillness.css). Browsers that do not report the
       connection, Safari among them, get the site's fonts. */
    var net = navigator.connection;
    var tag = document.currentScript;
    if (net && (net.saveData || /(^|-)[23]g$/.test(net.effectiveType || ''))) {
        root.className += ' lite-type';
    } else if (tag) {
        (tag.getAttribute('data-fonts') || '').split(',').forEach(function (href) {
            if (!href) return;
            var link = document.createElement('link');
            link.rel = 'preload';
            link.as = 'font';
            link.type = 'font/woff2';
            link.crossOrigin = '';
            link.href = href;
            document.head.appendChild(link);
        });
    }
    /* The rest needs the scripts only capable browsers are given. */
    if (!window.SITE_MODERN) return;

    root.className += ' js';
    /* If a page's script never arrives: still pictures of the stones, and on
       Work its plain list. */
    window.setTimeout(function () {
        if (!window.STONES && document.querySelector('[data-stones]')) root.className += ' no-gl';
        if (!window.ROLL && document.querySelector('.work__stage')) root.className += ' no-roll';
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
