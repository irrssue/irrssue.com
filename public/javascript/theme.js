/* ------------------------------------------------------------------
   Theme switch

   Two halves, and the order matters:

     1. Before the first paint, stamp the remembered theme onto <html>.
        This file is loaded un-deferred from the document head for that
        reason alone — deferring it would paint the old palette first
        and then flip it in the reader's face.
     2. Once the DOM is up, mint the toggle and park it beside the Menu
        pill. The button is built here rather than written into every
        page's markup: it does nothing without scripting, so with JS off
        there is simply no dead control sitting in the nav.

   Light is the site's own look, so that is what a first-time visitor
   gets; only an explicit choice is remembered.
   ------------------------------------------------------------------ */
(function () {
    var STORAGE_KEY = 'irrssue-theme';
    var root = document.documentElement;

    function remembered() {
        try {
            var saved = localStorage.getItem(STORAGE_KEY);
            return saved === 'light' || saved === 'dark' ? saved : null;
        } catch (error) {
            // Private browsing and friends: fall through to the default.
            return null;
        }
    }

    var theme = remembered() || 'light';
    root.setAttribute('data-theme', theme);

    var switches = 0;

    function stamp() {
        root.setAttribute('data-theme', theme);
    }

    function paint(next) {
        theme = next;
        try {
            localStorage.setItem(STORAGE_KEY, theme);
        } catch (error) {
            // The choice just won't survive the tab. Nothing else to do.
        }

        // The palette swaps in one step and the browser cross-fades a picture
        // of the old page into the new one: a single opacity fade, however
        // much is on the page. Fading every element's own colours instead
        // repaints all of them each frame and leaves nested text trailing.
        // The class holds other transitions still meanwhile, and only the
        // latest switch may take it off.
        var current = ++switches;
        function done() {
            if (current === switches) root.classList.remove('is-theme-switching');
        }
        root.classList.add('is-theme-switching');

        var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!document.startViewTransition || calm) {
            // A clean cut. Two frames, so the new colours are on screen
            // before transitions come back.
            stamp();
            window.requestAnimationFrame(function () {
                window.requestAnimationFrame(done);
            });
            return;
        }

        var transition = document.startViewTransition(stamp);
        // A skipped transition (a second tap, a hidden tab) has still swapped
        // the palette, so it is not worth an unhandled rejection.
        transition.ready.catch(function () {});
        transition.finished.then(done, done);
    }

    function build() {
        // The old design css/legacy.css draws is a single dark palette, and
        // the chip itself is a transform-and-gradient affair, so a browser
        // that failed the capability gate gets no toggle rather than a dead
        // one. The stamp above still runs — it costs nothing and keeps the
        // attribute consistent for anything else reading it.
        if (!window.SITE_MODERN) return;

        var nav = document.querySelector('.site-nav');
        if (!nav) return;

        var button = document.createElement('button');
        button.type = 'button';
        button.id = 'themeToggle';
        button.className = 'site-nav__theme';
        button.innerHTML = '<span class="site-nav__theme-orb" aria-hidden="true"></span>';

        function label() {
            var next = theme === 'dark' ? 'light' : 'dark';
            button.setAttribute('aria-label', 'Switch to ' + next + ' theme');
            button.title = 'Switch to ' + next + ' theme';
        }

        label();

        button.addEventListener('click', function () {
            paint(theme === 'dark' ? 'light' : 'dark');
            label();
        });

        // Outside the pill's own surface: the surface clips its overflow,
        // and the chip has to sit beside it while the menu is shut.
        nav.appendChild(button);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', build);
    } else {
        build();
    }
})();
