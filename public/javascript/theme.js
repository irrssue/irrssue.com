/* Paint the remembered theme before first render and bind the small top-bar toggle. */
(function () {
    var key = 'irrssue-theme';
    var root = document.documentElement;
    var saved = null;
    try { saved = localStorage.getItem(key); } catch (error) {}
    root.dataset.theme = saved === 'light' || saved === 'dark' ? saved : 'dark';

    function bind() {
        var button = document.getElementById('themeToggle');
        if (!button || button.dataset.bound) return;
        button.dataset.bound = 'true';
        function label() {
            var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
            button.setAttribute('aria-label', 'Switch to ' + next + ' theme');
            button.title = 'Switch to ' + next + ' theme';
            button.textContent = root.dataset.theme === 'dark' ? '☼' : '◐';
        }
        label();
        button.addEventListener('click', function () {
            var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
            root.dataset.theme = next;
            try { localStorage.setItem(key, next); } catch (error) {}
            label();
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
    else bind();
    document.addEventListener('pjax:swap', bind);
})();
