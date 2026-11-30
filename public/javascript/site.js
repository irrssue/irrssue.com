/* Behaviour of the public pages: the email link, the Hello and Music stones,
   choosing a project, filtering posts by topic and the trembling drawings.
   Loaded once; after a soft navigation it sets up the page that came in. */
(function () {
    'use strict';
    if (window.SITE_PAGES) return;
    window.SITE_PAGES = true;

    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var GREETINGS = ['Hello', '你好', 'नमस्ते', 'မင်္ဂလာပါ'];
    var STONES = 9;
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

    /* ---- Homepage: the stones that act on this page ---- */
    function setupHome() {
        var music = document.querySelector('[data-music]');
        if (music) on(music, 'click', function () {
            var control = document.getElementById('npPlayBtn');
            if (control) control.click();
        });
        var greet = document.querySelector('[data-greet]');
        if (greet) {
            var said = 0;
            on(greet, 'click', function () {
                said = (said + 1) % GREETINGS.length;
                greet.querySelector('span').textContent = GREETINGS[said];
            });
        }
    }

    /* ---- Work: one project at a time, chosen by its stone ---- */
    function setupWork() {
        var stage = document.querySelector('.stage--work');
        if (!stage) return;
        var projects = all('.project');
        var stones = all('[data-stone]', stage);
        var names = JSON.parse(stage.getAttribute('data-names') || '[]');
        var count = projects.length;
        var chosen = 0;
        /* With more projects than stones, the first project a stone stands for. */
        var start = 0;

        function show(index) {
            chosen = (index + count) % count;
            if (chosen < start) start = chosen;
            if (chosen >= start + STONES) start = chosen - STONES + 1;
            projects.forEach(function (project, i) { project.classList.toggle('is-current', i === chosen); });
            stones.forEach(function (stone, slot) {
                stone.setAttribute('aria-label', names[start + slot] || '');
                stone.setAttribute('aria-pressed', String(start + slot === chosen));
            });
            stage.setAttribute('data-selected', String(chosen - start));
        }

        stones.forEach(function (stone, slot) {
            on(stone, 'pointerenter', function (event) { if (event.pointerType === 'mouse') show(start + slot); });
            on(stone, 'click', function () { show(start + slot); });
            on(stone, 'focus', function () { if (stone.matches(':focus-visible')) show(start + slot); });
        });
        on(stage, 'keydown', function (event) {
            var move = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
                : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
            if (!move || !event.target.hasAttribute('data-stone')) return;
            event.preventDefault();
            show(chosen + move);
            stones[chosen - start].focus();
        });
        all('[data-step]').forEach(function (button) {
            on(button, 'click', function () { show(chosen + Number(button.getAttribute('data-step'))); });
        });
        show(0);
    }

    /* ---- Writing: a topic column shows only its posts; again shows all ---- */
    function setupTopics() {
        var topics = all('.topic[data-topic]');
        if (!topics.length) return;
        var rows = all('.rows > li');
        var status = document.querySelector('[data-filter-status]');
        topics.forEach(function (topic) {
            on(topic, 'click', function () {
                var press = topic.getAttribute('aria-pressed') !== 'true';
                var id = press ? topic.getAttribute('data-topic') : null;
                topics.forEach(function (other) { other.setAttribute('aria-pressed', String(press && other === topic)); });
                var shown = 0;
                rows.forEach(function (row) {
                    row.hidden = id !== null && row.getAttribute('data-topic') !== id;
                    if (!row.hidden) shown++;
                });
                if (status) status.textContent = shown + (shown === 1 ? ' post' : ' posts') + (press ? ' in ' + topic.querySelector('b').textContent : '');
            });
        });
    }

    /* ---- Drawings tremble under the pointer or the keyboard focus ---- */
    function setupInk() {
        all('.topic, .mark').forEach(function (card) {
            var noise = card.querySelector('feTurbulence');
            if (!noise) return;
            var timer = 0;
            var seed = 3;
            function stop() {
                window.clearInterval(timer);
                timer = 0;
                seed = 3;
                noise.setAttribute('seed', '3');
            }
            function start() {
                if (timer || reduced.matches) return;
                timer = window.setInterval(function () {
                    seed = 3 + (seed - 2) % 4;
                    noise.setAttribute('seed', String(seed));
                }, 150);
            }
            on(card, 'pointerenter', start);
            on(card, 'pointerleave', stop);
            on(card, 'focus', function () { if (card.matches(':focus-visible')) start(); });
            on(card, 'blur', stop);
            cleanups.push(stop);
        });
    }

    function setup() {
        cleanups.forEach(function (undo) { undo(); });
        cleanups = [];
        revealEmail();
        setupHome();
        setupWork();
        setupTopics();
        setupInk();
    }

    setup();
    document.addEventListener('pjax:swap', setup);
    /* No ghost images from the stones, drawings, icons or links around them. */
    document.addEventListener('dragstart', function (event) {
        var from = event.target.nodeType === 1 ? event.target : event.target.parentNode;
        if (from && from.closest('[data-unselectable]')) event.preventDefault();
    });
})();
