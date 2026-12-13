/* Behaviour of the public pages: the email link, and no ghost images when
   dragging. (The Work page has its own file, work.js.) Loaded once; after a
   soft navigation it sets up the page that came in. */
(function () {
    'use strict';
    if (window.SITE_PAGES) return;
    window.SITE_PAGES = true;

    var cleanups = [];

    function on(target, type, handler, options) {
        target.addEventListener(type, handler, options);
        cleanups.push(function () { target.removeEventListener(type, handler, options); });
    }

    function all(selector, within) {
        return Array.prototype.slice.call((within || document).querySelectorAll(selector));
    }

    /* ---- The email link ----

       Cloudflare hides email addresses from scrapers: a page arrives with the
       address encoded and Cloudflare's own script decodes it, but only on a
       full page load. A page swapped in by javascript/pjax.js would keep the
       encoded link, so it is decoded here the same way. The address never
       appears in this file or in the page as sent. */

    /* Cloudflare's encoding: hex pairs, the first is a key XORed with each of
       the others, which together are the address's UTF-8 bytes. */
    function decodeProtected(hex) {
        if (typeof hex !== 'string' || !/^(?:[0-9a-f]{2}){3,}$/i.test(hex)) return null;
        var key = parseInt(hex.slice(0, 2), 16);
        var bytes = '';
        for (var i = 2; i < hex.length; i += 2) {
            var code = parseInt(hex.slice(i, i + 2), 16) ^ key;
            bytes += '%' + (code < 16 ? '0' : '') + code.toString(16);
        }
        var text;
        try {
            text = decodeURIComponent(bytes);
        } catch (error) {
            return null;
        }
        /* Only ever an ordinary address; anything else is left as it came. */
        return /^[^\s@<>"'()\\,;:?&#%]+@[^\s@<>"'()\\,;:?&#%]+\.[^\s@<>"'()\\,;:.?&#%]+$/.test(text) ? text : null;
    }

    function revealEmail() {
        all('a[href*="/cdn-cgi/l/email-protection#"]').forEach(function (link) {
            var address = decodeProtected(link.getAttribute('href').split('#')[1]);
            if (address) link.setAttribute('href', 'mailto:' + address);
        });
    }

    function greetVisitor() {
        var heading = document.querySelector('[data-greeting]');
        if (!heading) return;
        var timer;
        function refresh() {
            var now = new Date();
            var hour = now.getHours();
            var greeting = hour < 1 || hour >= 21 ? 'Goodnight'
                : hour < 4 ? 'Hello Night Owl'
                : hour < 12 ? 'Good morning'
                : hour < 16 ? 'Good afternoon' : 'Good evening';
            if (heading.textContent !== greeting) heading.textContent = greeting;
            var next = new Date(now);
            next.setHours(hour + 1, 0, 0, 0);
            window.clearTimeout(timer);
            timer = window.setTimeout(refresh, next - now);
        }
        refresh();
        on(document, 'visibilitychange', refresh);
        on(window, 'pageshow', refresh);
        cleanups.push(function () { window.clearTimeout(timer); });
    }

    function setupMenu() {
        var menu = document.querySelector('.top-menu');
        if (!menu) return;
        function dismiss(event) {
            if (menu.open && !menu.contains(event.target)) menu.open = false;
        }
        on(document, 'click', dismiss);
        /* Safari does not focus a clicked link: focus goes to what holds it,
           here the page around the menu. That is not leaving the menu, and
           closing then would take the link away before the click lands. */
        on(document, 'focusin', function (event) {
            if (!(event.target.contains && event.target.contains(menu))) dismiss(event);
        });
        on(menu, 'click', function (event) {
            if (event.target.closest('a')) menu.open = false;
        });
        on(document, 'keydown', function (event) {
            if (menu.open && event.key === 'Escape') {
                menu.open = false;
                menu.querySelector('summary').focus();
            }
        });
    }

    function setup() {
        cleanups.forEach(function (undo) { undo(); });
        cleanups = [];
        revealEmail();
        greetVisitor();
        setupMenu();
    }

    setup();
    document.addEventListener('pjax:swap', setup);
    /* No ghost images from the stones, drawings, icons or links around them. */
    document.addEventListener('dragstart', function (event) {
        var from = event.target.nodeType === 1 ? event.target : event.target.parentNode;
        if (from && from.closest('[data-unselectable]')) event.preventDefault();
    });
})();
