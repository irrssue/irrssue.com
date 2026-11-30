/* Runs before the first paint: puts the remembered theme on <html> (light for a
   new visitor) and binds the header's theme button. */
(function () {
    var key = 'irrssue-theme';
    var root = document.documentElement;
    var saved = null;
    try { saved = localStorage.getItem(key); } catch (error) {}
    root.setAttribute('data-theme', saved === 'light' || saved === 'dark' ? saved : 'light');
    /* The rest needs the scripts only capable browsers are given. */
    if (!window.SITE_MODERN) return;

    root.className += ' js';
    /* Still pictures of the stones if their script never arrives. */
    window.setTimeout(function () {
        if (!window.STONES) root.className += ' no-gl';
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
