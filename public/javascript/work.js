/* The Work page: "the roll". Project names turn past like a long film credit;
   the one on the line is shown large, with its picture and words. Only the rows
   near it exist, pictures are asked for only when the roll has all but come to
   rest on them, and nothing runs while nothing moves.

   This file is loaded each time the Work page appears (on a first load and
   after a soft navigation to it) and lets go of everything when the page is
   swapped away. */
(function () {
    'use strict';
    var page = document.querySelector('.work');
    if (!page || page.getAttribute('data-rolling')) return;
    page.setAttribute('data-rolling', 'true');
    document.documentElement.classList.remove('no-roll');

    var stage = page.querySelector('.work__stage');
    var list = Array.prototype.map.call(page.querySelectorAll('.project'), function (li) {
        return {
            name: li.getAttribute('data-name') || '',
            desc: li.getAttribute('data-desc') || '',
            img: li.getAttribute('data-img') || '',
            url: li.getAttribute('data-url') || '',
            external: li.hasAttribute('data-external')
        };
    });
    var count = list.length;
    var ROLL = window.ROLL = { count: count, selected: 0, position: 0, running: false, rows: 0, frames: 0, wheeled: 0 };
    if (!stage || !count) return;

    var roll = stage.querySelector('.roll');
    var probe = stage.querySelector('.roll__step');
    var shot = stage.querySelector('.work__shot');
    var picture = shot.querySelector('img');
    var card = shot.querySelector('.work__card');
    var number = stage.querySelector('.work__num');
    var heading = stage.querySelector('.work__info h2');
    var words = stage.querySelector('.work__desc');
    var visit = stage.querySelector('.work__visit');
    var announce = stage.querySelector('[data-announce]');
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var cleanups = [];

    function on(target, type, handler, options) {
        target.addEventListener(type, handler, options);
        cleanups.push(function () { target.removeEventListener(type, handler, options); });
    }

    function within(value, low, high) {
        return Math.max(low, Math.min(high, value));
    }

    /* ---- Where the roll is ----

       A whole number at rest, in between while it moves. */
    var position = 0;
    var goal = 0;
    var held = false;
    var speed = 0;
    var movedAt = 0;
    var raf = 0;
    var last = 0;
    var selected = -1;
    var rows = new Map();
    var rowHeight = 62;
    var reach = 5;

    function index() {
        return within(Math.round(position), 0, count - 1);
    }

    function to(i) {
        goal = within(Math.round(i), 0, count - 1);
        held = false;
        if (reduced.matches) position = goal;
        /* A long way: arrive from nearby instead of rolling past hundreds. */
        else if (Math.abs(goal - position) > 14) position = goal - (goal > position ? 6 : -6);
        wake();
    }

    function step(by) {
        to(Math.round(goal) + by);
    }

    function grab() {
        held = true;
        speed = 0;
        movedAt = performance.now();
    }

    function drag(by) {
        var now = performance.now();
        /* Rows per sixtieth of a second, whatever rate the pointer reports. */
        var rate = by * 16.7 / Math.max(8, now - movedAt);
        position = within(position + by, -0.4, count - 0.6);
        goal = position;
        speed = speed * 0.5 + rate * 0.5;
        movedAt = now;
        wake();
    }

    function drop(flick) {
        if (!held) return;
        held = false;
        /* Momentum only if it was still moving when let go. */
        if (!flick || reduced.matches || performance.now() - movedAt > 90) speed = 0;
        goal = within(Math.round(position + speed * 5), 0, count - 1);
        if (reduced.matches) position = goal;
        wake();
    }

    function wake() {
        if (raf) return;
        last = 0;
        raf = window.requestAnimationFrame(tick);
        ROLL.running = true;
    }

    function tick(time) {
        var elapsed = last ? Math.min(80, time - last) : 16.7;
        last = time;
        var before = position;
        if (!held) {
            position += (goal - position) * (reduced.matches ? 1 : 1 - Math.pow(0.83, elapsed / 16.7));
            if (Math.abs(goal - position) < 0.002) position = goal;
        }
        ROLL.frames++;
        /* "Nearly there" is when pictures are worth asking for. */
        var pace = Math.abs(position - before) * 16.7 / elapsed;
        draw(pace < 0.2 && Math.abs(goal - position) < 1.5);
        if (!held && position === goal) {
            raf = 0;
            ROLL.running = false;
            rest();
        } else if (held && Math.abs(position - before) < 0.0001) {
            /* Held still: nothing to draw until the pointer moves again. */
            raf = 0;
            ROLL.running = false;
        } else {
            raf = window.requestAnimationFrame(tick);
        }
    }

    /* ---- The rows ---- */

    function makeRow(i) {
        var project = list[i];
        var row = document.createElement('div');
        row.className = 'roll__row';
        row.id = 'roll-row-' + i;
        row.setAttribute('role', 'option');
        row.setAttribute('aria-posinset', String(i + 1));
        row.setAttribute('aria-setsize', String(count));
        row.setAttribute('data-i', String(i));
        var thumb;
        if (project.img) {
            thumb = document.createElement('img');
            thumb.alt = '';
            thumb.draggable = false;
            thumb.decoding = 'async';
            thumb.setAttribute('data-src', project.img);
            thumb.addEventListener('error', function () { thumb.classList.add('is-missing'); });
        } else {
            thumb = document.createElement('i');
            thumb.textContent = project.name.charAt(0);
            thumb.setAttribute('aria-hidden', 'true');
        }
        thumb.classList.add('roll__thumb');
        var name = document.createElement('span');
        name.textContent = project.name;
        row.appendChild(thumb);
        row.appendChild(name);
        roll.appendChild(row);
        return row;
    }

    /* A long chosen name is set smaller, down to seven tenths, before it is
       cut off. */
    function fitName(row) {
        var name = row.lastChild;
        name.style.fontSize = '';
        var room = name.clientWidth;
        var needed = name.scrollWidth;
        if (room && needed > room) name.style.fontSize = Math.max(0.7, Math.floor(room / needed * 100) / 100) + 'em';
    }

    function draw(nearly) {
        var current = index();
        var low = Math.max(0, Math.floor(position) - reach);
        var high = Math.min(count - 1, Math.ceil(position) + reach);
        rows.forEach(function (row, i) {
            if (i < low || i > high) {
                roll.removeChild(row);
                rows.delete(i);
            }
        });
        for (var i = low; i <= high; i++) {
            var row = rows.get(i);
            if (!row) {
                row = makeRow(i);
                rows.set(i, row);
            }
            var d = i - position;
            var far = Math.abs(d);
            /* Rows sit on a drum that turns away above and below the line. */
            var y = Math.sin(within(d * 0.29, -1.5, 1.5)) * rowHeight / 0.29;
            var scale = Math.max(0.52, 1 - far * 0.11);
            row.style.transform = 'translateY(' + y.toFixed(2) + 'px) scale(' + scale.toFixed(4) + ',' + (scale * Math.cos(Math.min(1.1, far * 0.2))).toFixed(4) + ')';
            row.style.opacity = Math.max(0, 1 - far * 0.19).toFixed(3);
            var chosen = i === current;
            if (row.classList.contains('is-current') !== chosen || !row.hasAttribute('aria-selected')) {
                row.classList.toggle('is-current', chosen);
                row.setAttribute('aria-selected', String(chosen));
                if (chosen) fitName(row);
                else row.lastChild.style.fontSize = '';
            }
        }
        ROLL.position = position;
        ROLL.rows = rows.size;
        if (current !== selected) choose(current);
        if (nearly) wantPictures();
    }

    /* ---- The chosen project ---- */

    var pictureTimer = 0;
    var wanted = list[0].img;

    function link(node, project) {
        node.setAttribute('href', project.url);
        if (project.external) {
            node.setAttribute('target', '_blank');
            node.setAttribute('rel', 'noopener noreferrer');
        } else {
            node.removeAttribute('target');
            node.removeAttribute('rel');
        }
    }

    function choose(i) {
        var project = list[i];
        selected = ROLL.selected = i;
        number.textContent = 'Project ' + (i + 1) + ' of ' + count;
        heading.textContent = project.name;
        words.textContent = project.desc;
        link(visit, project);
        link(shot, project);
        shot.scrollLeft = 0;
        visit.setAttribute('aria-label', 'Visit the project: ' + project.name);
        card.textContent = project.name;
        roll.setAttribute('aria-activedescendant', 'roll-row-' + i);
        /* The old picture fades until the new one is there. */
        if (project.img !== wanted) picture.classList.add('is-waiting');
    }

    function showText(yes) {
        shot.classList.toggle('is-text', yes);
        updatePan();
    }

    function loadPicture() {
        pictureTimer = 0;
        var project = list[selected];
        if (project.img && project.img === wanted) {
            if (picture.complete) picture.classList.remove('is-waiting');
            return;
        }
        if (!project.img) {
            wanted = '';
            picture.removeAttribute('src');
            picture.classList.remove('is-waiting');
            showText(true);
            return;
        }
        wanted = project.img;
        picture.classList.add('is-waiting');
        showText(false);
        picture.src = project.img;
    }

    function loadThumbs() {
        rows.forEach(function (row, i) {
            var thumb = row.firstChild;
            var source = thumb.getAttribute('data-src');
            if (!source || Math.abs(i - position) >= reach) return;
            thumb.removeAttribute('data-src');
            thumb.src = source;
        });
    }

    /* Pictures wait for a short pause on the same project, so turning quickly
       asks only for where it ends up. */
    var pictureFor = -1;
    function wantPictures() {
        if (pictureTimer && pictureFor === selected) return;
        window.clearTimeout(pictureTimer);
        pictureFor = selected;
        pictureTimer = window.setTimeout(function () {
            loadThumbs();
            loadPicture();
        }, 90);
    }

    on(picture, 'load', function () {
        picture.classList.remove('is-waiting');
        showText(false);
    });
    on(picture, 'error', function () {
        picture.classList.remove('is-waiting');
        showText(true);
    });

    var told = 0;
    function rest() {
        wantPictures();
        /* A focused list reads its own choice; otherwise say it once. */
        if (selected !== told) {
            told = selected;
            announce.textContent = document.activeElement === roll ? '' : list[selected].name + ', project ' + (selected + 1) + ' of ' + count;
        }
    }

    function measure() {
        rowHeight = probe.offsetHeight || 62;
        rows.forEach(function (row) {
            if (row.classList.contains('is-current')) fitName(row);
        });
        draw(true);
    }

    /* Whether the window is too small for the page, which then scrolls. */
    function scrolls() {
        return document.documentElement.scrollHeight > window.innerHeight + 1;
    }

    /* ---- Dragging the roll ---- */

    var pointer = null;
    var dragged = false;

    on(roll, 'pointerdown', function (event) {
        if (event.button !== 0) return;
        if (pointer) {
            /* A second finger: that is a pinch, not a drag. */
            drop(false);
            pointer = null;
            dragged = true;
            return;
        }
        pointer = { id: event.pointerId, y: event.clientY, start: event.clientY, moved: false, slop: event.pointerType === 'mouse' ? 5 : 8 };
        dragged = false;
        /* A finger on a turning roll stops it. */
        if (raf && !held) goal = within(Math.round(position), 0, count - 1);
    });
    on(window, 'pointermove', function (event) {
        if (!pointer || event.pointerId !== pointer.id) return;
        if (!pointer.moved) {
            if (Math.abs(event.clientY - pointer.start) < pointer.slop) return;
            pointer.moved = dragged = true;
            grab();
            roll.classList.add('is-dragging');
            try { roll.setPointerCapture(pointer.id); } catch (error) {}
        }
        drag(-(event.clientY - pointer.y) / rowHeight);
        pointer.y = event.clientY;
    });
    function release(event) {
        if (!pointer || event.pointerId !== pointer.id) return;
        var moved = pointer.moved;
        pointer = null;
        roll.classList.remove('is-dragging');
        if (!moved) return;
        drop(event.type === 'pointerup');
        /* The click that may follow this release comes before any timer. */
        window.setTimeout(function () { dragged = false; }, 0);
    }
    on(window, 'pointerup', release);
    on(window, 'pointercancel', release);
    /* A tap on a name (or a screen reader's activation) chooses it. */
    on(roll, 'click', function (event) {
        if (dragged) {
            dragged = false;
            return;
        }
        var row = event.target.closest('.roll__row');
        if (row) to(Number(row.getAttribute('data-i')));
    });
    /* Focusing a row must not scroll the clipped roll. */
    on(roll, 'scroll', function () { roll.scrollTop = 0; });

    /* ---- Swiping the picture ---- */

    function canPanPicture() {
        return shot.scrollWidth > shot.clientWidth;
    }
    function updatePan() {
        shot.style.touchAction = canPanPicture() ? 'auto' : 'pan-y pinch-zoom';
    }
    updatePan();
    on(window, 'resize', updatePan);
    var swipe = null;
    var swiped = false;
    on(shot, 'pointerdown', function (event) {
        swiped = false;
        swipe = !canPanPicture() && event.button === 0 && event.isPrimary ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    });
    on(window, 'pointerup', function (event) {
        if (!swipe || event.pointerId !== swipe.id) return;
        var dx = event.clientX - swipe.x;
        var dy = event.clientY - swipe.y;
        swipe = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
            swiped = true;
            step(dx < 0 ? 1 : -1);
        }
    });
    on(window, 'pointercancel', function () { swipe = null; });
    /* A swipe is not a click on the link under it. */
    on(shot, 'click', function (event) {
        if (!swiped) return;
        swiped = false;
        event.preventDefault();
        event.stopPropagation();
    }, true);

    /* ---- Wheel and trackpad ----

       One scroll moves one project, however much the device reports, so mouse
       and system speed settings make no difference. A scroll is a run of wheel
       events. It is over after a short quiet, when it turns back, or when a
       coasting trackpad is clearly pushed again. */

    var QUIET = 180;      /* ms without an event that ends a scroll */
    var QUIET_MOST = 400; /* the longest quiet asked of a run that is slowing */
    var TWITCH = 3;       /* px: anything less moves nothing */
    var BACK = 10;        /* px that turn a fast run of events around */
    var AGAIN = 300;      /* ms before a run can be pushed again */

    var run = { at: -Infinity, gap: 0, size: 0, axis: 'y', way: 0, sum: 0, back: 0 };

    /* Begins a scroll going this way. */
    function begin(way, speed, time) {
        run.way = way;
        run.since = time;
        run.sum = run.back = run.rises = 0;
        run.top = speed;
        run.recent = [speed];
        return way;
    }

    /* Takes in a wheel event: 1 or -1 if a scroll begins with it, else 0. */
    function listen(event) {
        var scale = event.deltaMode === 1 ? 20 : event.deltaMode === 2 ? 200 : 1;
        var x = event.deltaX * scale;
        var y = event.deltaY * scale;
        if (!x && !y) return 0;
        /* The event's own time, so a busy page does not stretch the gaps. */
        var time = event.timeStamp;
        var gap = time - run.at;
        run.at = time;
        /* A free-spinning wheel slows by leaving longer and longer gaps, with
           movements that do not grow. */
        var grown = Math.max(Math.abs(x), Math.abs(y));
        if (gap > QUIET && (gap > Math.min(QUIET_MOST, run.gap * 1.6) || grown > run.size * 1.5 + 2)) {
            run.way = run.sum = run.gap = 0;
        } else {
            run.gap = gap;
        }
        run.size = grown;
        /* A scroll keeps to the direction it began along, so a wobble across
           it is not a turn back. */
        if (!run.way) run.axis = Math.abs(x) > Math.abs(y) ? 'x' : 'y';
        var delta = run.axis === 'x' ? x : y;
        if (!delta) return 0;
        var size = Math.abs(delta);
        var way = delta > 0 ? 1 : -1;
        /* Per ms, so that two events handed over as one do not look faster. */
        var speed = size / within(gap, 10, 50);
        if (!run.way) {
            run.sum += delta;
            return Math.abs(run.sum) >= TWITCH ? begin(run.sum > 0 ? 1 : -1, speed, time) : 0;
        }
        if (way !== run.way) {
            run.back += size;
            run.rises = 0;
            /* A wheel notch comes on its own; a finger lifting off a trackpad
               can slip a few px backwards in the thick of a run. */
            return run.back >= BACK || (gap >= 50 && run.back >= TWITCH) ? begin(way, speed, time) : 0;
        }
        run.back = 0;
        /* Pushed again while coasting: the movement had died well down, stayed
           there, and now climbs steeply, event after event. */
        var last = run.recent[run.recent.length - 1];
        if (event.deltaMode || gap > 50 || speed <= last) {
            run.rises = 0;
        } else if (!run.rises++) {
            var top = run.top;
            run.from = last;
            run.died = last <= top * 0.35 && run.recent.length === 3 && run.recent.every(function (s) { return s <= top / 2; });
        }
        run.top = Math.max(run.top, speed);
        run.recent = run.recent.concat(speed).slice(-3);
        /* Both of the last two must stand well clear: 0.75 px/ms is about
           12 px more in each frame of a 60 Hz screen. */
        if (run.rises >= 3 && run.died && time - run.since >= AGAIN && last >= run.from * 1.8 && speed >= run.from * 3 && speed - run.from >= 0.75) return begin(way, speed, time);
        return 0;
    }

    on(document, 'wheel', function (event) {
        /* With Ctrl the wheel (or a trackpad pinch) zooms the page. */
        if (event.ctrlKey || event.metaKey) return;
        var sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
        if (sideways && shot.contains(event.target) && canPanPicture()) return;
        var overRoll = roll.contains(event.target);
        /* A sideways swipe elsewhere is the browser's way back. */
        if (!finder && sideways && !overRoll && !shot.contains(event.target)) return;
        /* The rest is heard even where it is left alone, so that coasting begun
           in Find's list or on the page does not turn the roll afterwards.
           Nothing is saved up. */
        var by = listen(event);
        if (finder || (scrolls() && !overRoll)) return;
        event.preventDefault();
        if (!by) return;
        ROLL.wheeled++;
        step(by);
    }, { passive: false });

    /* ---- Keys ---- */

    var typed = '';
    var typedAt = 0;
    function plain(text) {
        return text.toLowerCase().replace(/\s+/g, '');
    }

    on(window, 'keydown', function (event) {
        if (finder || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
        var target = event.target;
        if (target && target.nodeType === 1 && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
        var key = event.key;
        if (key === '/') {
            event.preventDefault();
            openFind();
            return;
        }
        var inRoll = target === roll;
        var move = key === 'ArrowDown' || key === 'ArrowRight' ? 1 : key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 0;
        if (move) {
            /* Where the page scrolls, up and down are left to it. */
            if (!inRoll && scrolls() && (key === 'ArrowDown' || key === 'ArrowUp')) return;
            event.preventDefault();
            step(move);
            return;
        }
        if (inRoll && (key === 'Home' || key === 'End' || key === 'PageUp' || key === 'PageDown')) {
            event.preventDefault();
            if (key === 'Home') to(0);
            else if (key === 'End') to(count - 1);
            else step(key === 'PageDown' ? 5 : -5);
            return;
        }
        /* Typing a name turns the roll to it. Enter and Space stay the
           browser's. */
        if (key.length !== 1 || key === ' ') return;
        var now = performance.now();
        if (now - typedAt > 900) typed = '';
        typedAt = now;
        typed += key.toLowerCase();
        var found = -1;
        for (var i = 0; i < count && found < 0; i++) if (plain(list[i].name).indexOf(typed) === 0) found = i;
        for (var j = 0; j < count && found < 0; j++) if (plain(list[j].name).indexOf(typed) >= 0) found = j;
        if (found >= 0) to(found);
    });

    /* ---- Surprise me ---- */

    var surprise = page.querySelector('[data-surprise]');
    if (surprise) on(surprise, 'click', function () {
        var now = Math.round(goal);
        var other = Math.floor(Math.random() * (count - 1));
        to(other >= now ? other + 1 : other);
    });

    /* ---- Find ---- */

    var finder = null;
    var closeFind = function () {};

    function make(tag, attributes, parent) {
        var node = document.createElement(tag);
        Object.keys(attributes || {}).forEach(function (key) { node.setAttribute(key, attributes[key]); });
        if (parent) parent.appendChild(node);
        return node;
    }

    function openFind() {
        if (finder) return;
        var back = document.activeElement;
        var host = page.parentNode;
        finder = make('div', { 'class': 'find', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Find a project' });
        var box = make('div', { 'class': 'find__box' }, finder);
        var field = make('input', { type: 'search', 'class': 'find__field', placeholder: 'Find a project…', 'aria-label': 'Find a project', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'find-list', 'aria-autocomplete': 'list', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go' }, box);
        var shut = make('button', { type: 'button', 'class': 'find__close' }, box);
        shut.textContent = 'Close';
        var results = make('ol', { 'class': 'find__list', id: 'find-list', role: 'listbox', 'aria-label': 'Projects' }, box);
        var none = make('p', { 'class': 'find__none', role: 'status' }, box);
        var hits = [];
        var marked = 0;
        var watcher = null;

        function load(img) {
            var source = img.getAttribute('data-src');
            if (source) {
                img.removeAttribute('data-src');
                img.src = source;
            }
        }

        function mark(k, follow) {
            if (results.children[marked]) results.children[marked].setAttribute('aria-selected', 'false');
            marked = within(k, 0, Math.max(0, hits.length - 1));
            var item = results.children[marked];
            if (!item) {
                field.removeAttribute('aria-activedescendant');
                return;
            }
            item.setAttribute('aria-selected', 'true');
            field.setAttribute('aria-activedescendant', item.id);
            if (!follow) return;
            if (item.offsetTop < results.scrollTop) results.scrollTop = item.offsetTop;
            else if (item.offsetTop + item.offsetHeight > results.scrollTop + results.clientHeight) results.scrollTop = item.offsetTop + item.offsetHeight - results.clientHeight;
        }

        function search() {
            var query = field.value.trim().toLowerCase();
            hits = [];
            for (var i = 0; i < count; i++) {
                if (!query || (list[i].name + ' ' + list[i].desc).toLowerCase().indexOf(query) >= 0) hits.push(i);
            }
            if (watcher) watcher.disconnect();
            watcher = window.IntersectionObserver ? new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (!entry.isIntersecting) return;
                    load(entry.target);
                    watcher.unobserve(entry.target);
                });
            }, { root: results, rootMargin: '60px 0px' }) : null;
            var all = document.createDocumentFragment();
            var pictures = [];
            hits.forEach(function (i) {
                var item = make('li', { 'class': 'find__item', id: 'find-' + i, role: 'option', 'aria-selected': 'false', 'data-i': i }, all);
                if (list[i].img) pictures.push(make('img', { 'class': 'find__thumb', alt: '', width: '56', height: '36', decoding: 'async', draggable: 'false', 'data-src': list[i].img }, item));
                else make('i', { 'class': 'find__thumb', 'aria-hidden': 'true' }, item).textContent = list[i].name.charAt(0);
                make('span', {}, item).textContent = list[i].name;
                make('small', { 'aria-hidden': 'true' }, item).textContent = String(i + 1);
            });
            results.textContent = '';
            results.appendChild(all);
            results.scrollTop = 0;
            none.textContent = hits.length ? '' : 'Nothing by that name.';
            pictures.forEach(function (img) {
                if (watcher) watcher.observe(img);
                else load(img);
            });
            marked = 0;
            mark(0, false);
        }

        /* Keeps the box above an on-screen keyboard. */
        function room() {
            var view = window.visualViewport;
            if (!view) return;
            finder.style.setProperty('--see', view.height + 'px');
            finder.style.top = view.offsetTop + 'px';
            finder.classList.toggle('is-short', view.height < 480);
        }

        function choose_(k) {
            var i = hits[k];
            closeFind();
            if (i !== undefined) to(i);
        }

        closeFind = function () {
            if (!finder) return;
            if (watcher) watcher.disconnect();
            if (window.visualViewport) {
                window.visualViewport.removeEventListener('resize', room);
                window.visualViewport.removeEventListener('scroll', room);
            }
            inert.forEach(function (node) { node.removeAttribute('inert'); });
            host.removeChild(finder);
            finder = null;
            if (back && back.isConnected && back !== document.body) back.focus({ preventScroll: true });
        };

        field.addEventListener('input', search);
        finder.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeFind();
            } else if (event.key === 'Tab') {
                /* Focus stays inside: the field and the close button. */
                event.preventDefault();
                (document.activeElement === field ? shut : field).focus();
            } else if (event.target === field && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                event.preventDefault();
                mark(marked + (event.key === 'ArrowDown' ? 1 : -1), true);
            } else if (event.target === field && event.key === 'Enter' && !event.isComposing) {
                event.preventDefault();
                if (hits.length) choose_(marked);
            }
            event.stopPropagation();
        });
        shut.addEventListener('click', function () { closeFind(); });
        results.addEventListener('click', function (event) {
            var item = event.target.closest('.find__item');
            if (item) choose_(Array.prototype.indexOf.call(results.children, item));
        });
        results.addEventListener('pointermove', function (event) {
            var item = event.pointerType === 'mouse' && event.target.closest('.find__item');
            if (item) mark(Array.prototype.indexOf.call(results.children, item), false);
        });
        /* A tap beside the box closes it. */
        finder.addEventListener('click', function (event) {
            if (event.target === finder) closeFind();
        });

        var inert = Array.prototype.slice.call(host.children);
        host.appendChild(finder);
        inert.forEach(function (node) { node.setAttribute('inert', ''); });
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', room);
            window.visualViewport.addEventListener('scroll', room);
        }
        room();
        search();
        /* Within the tap that asked, so a phone raises its keyboard. */
        field.focus({ preventScroll: true });
    }

    var find = page.querySelector('[data-find]');
    if (find) on(find, 'click', openFind);

    /* ---- Arriving and leaving ---- */

    stage.classList.add('is-rolling');
    on(window, 'resize', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (page.isConnected) measure(); });
    measure();
    rest();

    function leave() {
        closeFind();
        window.cancelAnimationFrame(raf);
        window.clearTimeout(pictureTimer);
        cleanups.forEach(function (undo) { undo(); });
        document.removeEventListener('pjax:swap', leave);
    }
    document.addEventListener('pjax:swap', leave);
})();
