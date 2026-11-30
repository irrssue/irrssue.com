/* ------------------------------------------------------------------
   Field notes: the peek card and the flight path

   Peek card (homepage Writing list and the Writing page). Every post row
   carries its topic, reading time and opening as data attributes, written
   by the server. Pointing at a row or focusing its title shows them in a
   small card; leaving, Escape or scrolling hides it. On a touch screen the
   orange dot beside the title toggles the card, and a tap anywhere else
   closes it. The title itself always just opens the post.

   Flight path (Writing page). The stops are laid out by the stylesheet;
   this draws the dotted path through their dots and the orange traveller
   that follows the page as it scrolls, looping slowly at the top.

   A title clicked here leaves a note for the post page, which then lets
   its corner globe shrink in from large (javascript/ends.js).
   ------------------------------------------------------------------ */
(function () {
    if (!window.SITE_MODERN) return;

    var rows = Array.prototype.slice.call(document.querySelectorAll('[data-peek-text]'));
    var flight = document.querySelector('.flight');
    var anchor = rows[0] || flight;
    if (!anchor) return;

    var root = document.getElementById('pjax-root') || document.body;
    var still = window.matchMedia('(prefers-reduced-motion: reduce)');
    var cleanups = [];
    var frame = null;

    function listen(target, type, handler, options) {
        target.addEventListener(type, handler, options);
        cleanups.push(function () {
            target.removeEventListener(type, handler, options);
        });
    }

    function teardown() {
        if (frame !== null) window.cancelAnimationFrame(frame);
        frame = null;
        while (cleanups.length) cleanups.pop()();
    }

    function whileMounted(handler) {
        return function () {
            if (!anchor.isConnected) {
                teardown();
                return;
            }
            return handler.apply(this, arguments);
        };
    }

    listen(document, 'pjax:swap', whileMounted(function () {}));

    /* ---- The note for the post page's corner globe ---- */

    listen(document, 'click', whileMounted(function (event) {
        var link = event.target.closest && event.target.closest('a[data-flight]');
        if (!link) return;
        try {
            sessionStorage.setItem('irrssue-flight', JSON.stringify({ path: new URL(link.href).pathname, t: Date.now() }));
        } catch (error) {
            // No storage, no shrink: the globe simply appears.
        }
    }), true);

    /* ---- Peek card ---- */

    var card = null;
    var shownFor = null;
    var openedByTap = false;

    function makeCard() {
        card = document.createElement('div');
        card.className = 'peek';
        card.id = 'peek-card';
        card.setAttribute('role', 'tooltip');
        card.hidden = true;
        card.innerHTML = '<b class="peek__label"></b><span class="peek__text"></span>';
        root.appendChild(card);
    }

    function titleOf(row) {
        return row.querySelector('a[data-flight]') || row.querySelector('a');
    }

    function dotOf(row) {
        return row.querySelector('.route-dot, .flight__dot');
    }

    function place(row) {
        var vw = document.documentElement.clientWidth;
        var vh = window.innerHeight;
        var title = titleOf(row) || row;
        var t = title.getBoundingClientRect();
        var r = row.getBoundingClientRect();
        var w = card.offsetWidth;
        var h = card.offsetHeight;
        var x;
        var y;
        var list = row.closest('ul, ol');
        var beside = list && list.getAttribute('data-peek-place') === 'beside' && vw >= 1080;
        if (beside) {
            // Beside the homepage list, level with the row, as in the design.
            x = list.getBoundingClientRect().right + 24;
            y = r.top - 30;
            if (x + w > vw - 12) beside = false;
        }
        if (!beside) {
            // Under the title, lined up with whichever edge the title reads from.
            var alignRight = getComputedStyle(row).textAlign === 'right';
            x = alignRight ? t.right - w : t.left;
            y = r.bottom + 8;
            if (y + h > vh - 12) y = r.top - h - 8;
        }
        x = Math.max(12, Math.min(x, vw - w - 12));
        y = Math.max(12, Math.min(y, vh - h - 12));
        card.style.left = Math.round(x) + 'px';
        card.style.top = Math.round(y) + 'px';
    }

    function show(row, byTap) {
        if (!card) makeCard();
        openedByTap = !!byTap;
        if (shownFor === row && !card.hidden) return;
        hide();
        card.querySelector('.peek__label').textContent = row.getAttribute('data-peek-label') || '';
        card.querySelector('.peek__text').textContent = row.getAttribute('data-peek-text') || '';
        card.hidden = false;
        card.classList.remove('is-entering');
        // Restarts the little rise each time it opens.
        void card.offsetWidth;
        if (!still.matches) card.classList.add('is-entering');
        place(row);
        shownFor = row;
        var title = titleOf(row);
        if (title) title.setAttribute('aria-describedby', card.id);
        var dot = row.querySelector('.peek-toggle');
        if (dot) dot.setAttribute('aria-expanded', 'true');
    }

    function hide() {
        if (!card || card.hidden) return;
        card.hidden = true;
        if (shownFor) {
            var title = titleOf(shownFor);
            if (title) title.removeAttribute('aria-describedby');
            var dot = shownFor.querySelector('.peek-toggle');
            if (dot) dot.setAttribute('aria-expanded', 'false');
        }
        shownFor = null;
    }

    rows.forEach(function (row) {
        var title = titleOf(row);
        // The dot becomes the touch control: a real button with a label and
        // a finger-sized hit area, left out of the tab order because
        // focusing the title already shows the card.
        var span = dotOf(row);
        if (span) {
            var button = document.createElement('button');
            button.type = 'button';
            button.className = span.className + ' peek-toggle';
            button.tabIndex = -1;
            button.setAttribute('aria-label', 'Show the opening of ' + (title ? title.textContent.trim() : 'this post'));
            button.setAttribute('aria-expanded', 'false');
            button.setAttribute('aria-controls', 'peek-card');
            span.parentNode.replaceChild(button, span);
            button.addEventListener('click', function (event) {
                event.preventDefault();
                if (shownFor === row && card && !card.hidden) hide();
                else show(row, true);
            });
        }
        row.addEventListener('pointerenter', function (event) {
            if (event.pointerType === 'mouse') show(row);
        });
        row.addEventListener('pointerleave', function (event) {
            if (event.pointerType === 'mouse' && shownFor === row) hide();
        });
        if (title) {
            title.addEventListener('focus', function () {
                show(row);
            });
            title.addEventListener('blur', function () {
                if (shownFor === row) hide();
            });
        }
    });

    listen(document, 'keydown', whileMounted(function (event) {
        if (event.key === 'Escape') hide();
    }));
    // A tap or click anywhere else closes it. Touch events as well as
    // pointer events: some WebKit builds send only the former for a tap on
    // a spot that is not a link or a button.
    var outside = whileMounted(function (event) {
        if (!card || card.hidden) return;
        var target = event.target;
        if (target && target.closest && target.closest('.peek-toggle, .peek')) return;
        hide();
    });
    listen(document, 'pointerdown', outside);
    listen(document, 'touchstart', outside, { passive: true });
    // A card opened with a tap closes when the page scrolls; one opened by
    // pointing or focus rides along with its row and closes once the row
    // has left the window.
    var follow = null;
    listen(window, 'scroll', whileMounted(function () {
        if (!card || card.hidden) return;
        if (openedByTap) {
            hide();
            return;
        }
        if (follow !== null) return;
        follow = window.requestAnimationFrame(function () {
            follow = null;
            if (!shownFor || card.hidden) return;
            var r = shownFor.getBoundingClientRect();
            if (r.bottom < 0 || r.top > window.innerHeight) hide();
            else place(shownFor);
        });
    }), { passive: true });
    listen(window, 'resize', whileMounted(hide));

    /* ---- Flight path ---- */

    if (!flight) return;
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'flight__path');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    var path = document.createElementNS(NS, 'path');
    var traveller = document.createElementNS(NS, 'circle');
    traveller.setAttribute('class', 'flight__traveller');
    traveller.setAttribute('r', '9');
    svg.appendChild(path);
    svg.appendChild(traveller);
    flight.insertBefore(svg, flight.firstChild);
    flight.classList.add('is-live');

    var length = 0;
    var progress = 0;
    var lastFrame = 0;
    var visible = true;

    // The path runs through the centre of every stop's dot, in order,
    // starting from the top of the list between the first two.
    function layout() {
        var box = flight.getBoundingClientRect();
        var dots = Array.prototype.slice.call(flight.querySelectorAll('.flight__dot'));
        if (!dots.length) return;
        var pts = dots.map(function (dot) {
            var r = dot.getBoundingClientRect();
            return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
        });
        var startX = pts.length > 1 ? (pts[0][0] + pts[1][0]) / 2 : pts[0][0];
        var d = 'M' + startX.toFixed(1) + ' 0';
        var last = [startX, 0];
        pts.forEach(function (q) {
            var m = ((last[1] + q[1]) / 2).toFixed(1);
            d += ' C' + last[0].toFixed(1) + ' ' + m + ' ' + q[0].toFixed(1) + ' ' + m + ' ' + q[0].toFixed(1) + ' ' + q[1].toFixed(1);
            last = q;
        });
        svg.setAttribute('width', String(Math.ceil(box.width)));
        svg.setAttribute('height', String(Math.ceil(box.height)));
        svg.setAttribute('viewBox', '0 0 ' + Math.ceil(box.width) + ' ' + Math.ceil(box.height));
        path.setAttribute('d', d);
        length = path.getTotalLength();
        moveTraveller();
    }

    function moveTraveller() {
        if (!length) return;
        var q = path.getPointAtLength(Math.max(0, Math.min(1, progress)) * length);
        traveller.setAttribute('cx', q.x.toFixed(1));
        traveller.setAttribute('cy', q.y.toFixed(1));
    }

    // Down the page it follows the scroll; at the very top it loops along
    // the whole path every nine seconds or so.
    function goal(now) {
        var max = document.documentElement.scrollHeight - window.innerHeight;
        if (window.scrollY > 4 && max > 0) return Math.min(1, window.scrollY / max);
        return (now / 9000) % 1;
    }

    function tick(now) {
        frame = null;
        if (!flight.isConnected) {
            teardown();
            return;
        }
        var f = Math.min(now - lastFrame, 64) / (1000 / 60);
        lastFrame = now;
        progress += (goal(now) - progress) * (1 - Math.pow(0.92, f));
        moveTraveller();
        if (running()) frame = window.requestAnimationFrame(tick);
    }

    function running() {
        return visible && !document.hidden && !still.matches;
    }

    function start() {
        if (frame !== null || !running()) return;
        lastFrame = window.performance.now();
        frame = window.requestAnimationFrame(tick);
    }

    function settle() {
        // Asked for less motion: the traveller waits at the start of the path.
        if (still.matches) {
            if (frame !== null) window.cancelAnimationFrame(frame);
            frame = null;
            progress = 0;
            moveTraveller();
        } else {
            start();
        }
    }

    if ('IntersectionObserver' in window) {
        var watcher = new IntersectionObserver(whileMounted(function (entries) {
            visible = entries[0].isIntersecting;
            if (visible) start();
        }));
        watcher.observe(flight);
        cleanups.push(function () {
            watcher.disconnect();
        });
    }
    if ('ResizeObserver' in window) {
        var sizer = new ResizeObserver(whileMounted(layout));
        sizer.observe(flight);
        cleanups.push(function () {
            sizer.disconnect();
        });
    }
    listen(window, 'resize', whileMounted(layout));
    if (document.fonts) {
        listen(document.fonts, 'loadingdone', whileMounted(layout));
        document.fonts.ready.then(whileMounted(layout));
    }
    listen(document, 'visibilitychange', whileMounted(settle));
    if (still.addEventListener) listen(still, 'change', whileMounted(settle));

    layout();
    settle();
}());
