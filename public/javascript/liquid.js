/* Small, dependency-free motion layer for the Liquid redesign. */
(function () {
    'use strict';
    var cleanups = [];
    var colors = function () {
        var dark = document.documentElement.dataset.theme === 'dark';
        return { ink: dark ? '#f7f5f1' : '#111116', accent: dark ? '#9b8dff' : '#6d5cff', green: dark ? '#43e1b2' : '#00a982', paper: dark ? '#16151d' : '#f8f7f3' };
    };
    var shapeNames = { camera: 0, record: 1, folder: 13, books: 3, world: 4, ribbon: 6, news: 11, laptop: 9, planet: 10 };

    function drawShape(canvas, shape, spin) {
        var rect = canvas.getBoundingClientRect();
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var w = Math.max(24, Math.round(rect.width * dpr));
        var h = Math.max(24, Math.round(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        var ctx = canvas.getContext('2d');
        var c = colors();
        ctx.clearRect(0, 0, w, h);
        ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(spin * .12);
        var s = Math.min(w, h) * .34;
        ctx.shadowColor = c.accent + '35'; ctx.shadowBlur = s * .22; ctx.shadowOffsetY = s * .14;
        var grad = ctx.createLinearGradient(-s, -s, s, s); grad.addColorStop(0, c.accent); grad.addColorStop(1, c.green);
        ctx.fillStyle = grad; ctx.strokeStyle = c.ink; ctx.lineWidth = Math.max(1.5, s * .045); ctx.lineJoin = 'round';
        if (shape === 0) { ctx.beginPath(); ctx.roundRect(-s * 1.2, -s * .55, s * 2.4, s * 1.35, s * .2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, s * .55, 0, Math.PI * 2); ctx.fillStyle = c.paper; ctx.fill(); ctx.stroke(); ctx.fillStyle = grad; ctx.fillRect(-s * .45, -s * .82, s * .78, s * .2); }
        else if (shape === 1) { ctx.beginPath(); ctx.arc(0, 0, s * 1.05, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, s * .24, 0, Math.PI * 2); ctx.fillStyle = c.paper; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * .8, -s * .75); ctx.quadraticCurveTo(s * 1.35, -s * 1.15, s * 1.22, -s * .42); ctx.stroke(); }
        else if (shape === 3) { for (var i = -1; i <= 1; i++) { ctx.save(); ctx.rotate(i * .08); ctx.beginPath(); ctx.roundRect(-s * .65 + i * s * .12, -s * .9 + i * s * .12, s * 1.3, s * 1.65, s * .08); ctx.fill(); ctx.stroke(); ctx.restore(); } }
        else if (shape === 4) { ctx.beginPath(); ctx.arc(0, 0, s * .86, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, s * .42, s * .86, 0, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, s * .86, s * .35, 0, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-s * .82, 0); ctx.lineTo(s * .82, 0); ctx.stroke(); }
        else if (shape === 6) { ctx.beginPath(); ctx.moveTo(-s, -s * .8); ctx.lineTo(s, -s * .8); ctx.lineTo(s * .55, s * .95); ctx.lineTo(0, s * .45); ctx.lineTo(-s * .55, s * .95); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else if (shape === 9) { ctx.beginPath(); ctx.roundRect(-s * 1.1, -s * .7, s * 2.2, s * 1.3, s * .12); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.roundRect(-s * .72, -s * .45, s * 1.44, s * .84, s * .05); ctx.fillStyle = c.paper; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-s * .7, s * .72); ctx.lineTo(s * .7, s * .72); ctx.stroke(); }
        else if (shape === 10) { ctx.beginPath(); ctx.arc(0, 0, s * .72, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, s * 1.05, s * .25, -.25, 0, Math.PI * 2); ctx.stroke(); }
        else if (shape === 11) { ctx.beginPath(); ctx.roundRect(-s * .85, -s * .85, s * 1.7, s * 1.7, s * .22); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-s * .3, s * .82); ctx.lineTo(-s * .55, s * 1.12); ctx.lineTo(-s * .02, s * .82); ctx.stroke(); ctx.fillStyle = c.paper; ctx.beginPath(); ctx.arc(-s * .38, 0, s * .1, 0, Math.PI * 2); ctx.arc(0, 0, s * .1, 0, Math.PI * 2); ctx.arc(s * .38, 0, s * .1, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.beginPath(); ctx.roundRect(-s * .95, -s * .65, s * 1.9, s * 1.35, s * .12); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-s * .75, -s * .65); ctx.lineTo(-s * .5, -s * .95); ctx.lineTo(s * .2, -s * .95); ctx.lineTo(s * .42, -.65 * s); ctx.stroke(); }
        ctx.restore();
    }

    function setupSculptures() {
        var nodes = Array.prototype.slice.call(document.querySelectorAll('canvas[data-shape]'));
        if (!nodes.length) return;
        var state = nodes.map(function (canvas) { return { canvas: canvas, shape: shapeNames[canvas.dataset.shape] == null ? Number(canvas.dataset.shape) || 0 : shapeNames[canvas.dataset.shape], spin: 0, target: 0, over: false }; });
        var onMove = function (event) { state.forEach(function (item) { var r = item.canvas.getBoundingClientRect(); item.target = Math.max(-1, Math.min(1, (event.clientX - (r.left + r.width / 2)) / Math.max(r.width, 1))); }); };
        var onEnter = function (event) { var item = state.find(function (x) { return x.canvas === event.currentTarget; }); if (item) item.over = true; };
        var onLeave = function (event) { var item = state.find(function (x) { return x.canvas === event.currentTarget; }); if (item) item.over = false; };
        nodes.forEach(function (canvas) { canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerenter', onEnter); canvas.addEventListener('pointerleave', onLeave); });
        var alive = true;
        function frame(time) { if (!alive) return; var playing = document.getElementById('npPlayBtn') && document.getElementById('npPlayBtn').getAttribute('aria-pressed') === 'true'; state.forEach(function (item) { if (item.canvas.closest('.liquid-side-sculpture')) item.shape = playing ? 1 : (shapeNames[item.canvas.dataset.shape] == null ? Number(item.canvas.dataset.shape) || 0 : shapeNames[item.canvas.dataset.shape]); item.spin += ((item.over ? item.target * 4 : 0) - item.spin) * .08; drawShape(item.canvas, item.shape, item.spin + time / 1800); }); requestAnimationFrame(frame); }
        requestAnimationFrame(frame);
        cleanups.push(function () { alive = false; nodes.forEach(function (canvas) { canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerenter', onEnter); canvas.removeEventListener('pointerleave', onLeave); }); });
    }

    function setupWave() {
        var bars = Array.prototype.slice.call(document.querySelectorAll('.liquid-wave i')); if (!bars.length) return;
        var alive = true; function frame(time) { if (!alive) return; var button = document.getElementById('npPlayBtn'); var playing = button && button.getAttribute('aria-pressed') === 'true'; if (button) button.textContent = playing ? 'Ⅱ' : '▶'; bars.forEach(function (bar, i) { bar.style.height = (playing ? 5 + Math.abs(Math.sin(time / 180 + i * .8) * Math.sin(time / 430 + i)) * 22 : 4) + 'px'; }); requestAnimationFrame(frame); }
        requestAnimationFrame(frame); cleanups.push(function () { alive = false; });
    }

    function setupHome() {
        var opener = document.getElementById('liquidOpener');
        if (opener) {
            var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            var slow = navigator.connection && (navigator.connection.saveData || navigator.connection.effectiveType === '2g');
            var seen = false; try { seen = sessionStorage.getItem('irrssue-liquid-opener') === '1'; } catch (error) {}
            if (seen || reduce || slow) opener.classList.add('is-done');
            else { try { sessionStorage.setItem('irrssue-liquid-opener', '1'); } catch (error) {} var n = 0; var timer = setInterval(function () { n = Math.min(100, n + 5); var count = opener.querySelector('span'); if (count) count.textContent = String(n); if (n >= 100) { clearInterval(timer); setTimeout(function () { opener.classList.add('is-done'); }, 180); } }, 42); cleanups.push(function () { clearInterval(timer); }); }
        }
        var record = document.querySelector('[data-play-music]'); var play = document.getElementById('npPlayBtn'); if (record && play) record.addEventListener('click', function () { play.click(); });
        var hello = document.querySelector('.artefact--world');
        if (hello) { var greetings = ['Hello', '你好', 'नमस्ते', 'မင်္ဂလာပါ']; var n = 0; hello.addEventListener('click', function () { var label = hello.querySelector('.artefact__label'); if (label) label.textContent = greetings[n++ % greetings.length]; }); }
    }

    function setupWork() {
        var carousel = document.querySelector('.work-carousel'); if (!carousel) return;
        var track = carousel.querySelector('.work-carousel__track'); var cards = Array.prototype.slice.call(carousel.querySelectorAll('.work-card')); if (!track || !cards.length) return;
        var index = 0, drag = null;
        function paint() { cards.forEach(function (card, i) { var d = (i - index + cards.length) % cards.length; if (d > cards.length / 2) d -= cards.length; card.style.transform = 'translate(-50%,-50%) rotateY(' + (d * 45) + 'deg) translateZ(' + (Math.max(0, 1 - Math.abs(d) / 4) * 250) + 'px) translateX(' + (d * 180) + 'px)'; card.style.opacity = Math.abs(d) > 2 ? '.18' : '1'; card.classList.toggle('is-front', d === 0); }); }
        function next(delta) { index = (index + delta + cards.length) % cards.length; paint(); }
        var down = function (e) { drag = { x: e.clientX, moved: 0 }; carousel.classList.add('is-dragging'); carousel.setPointerCapture(e.pointerId); };
        var move = function (e) { if (!drag) return; var dx = e.clientX - drag.x; drag.moved += Math.abs(dx); if (Math.abs(dx) > 38) { next(dx < 0 ? 1 : -1); drag.x = e.clientX; } };
        var up = function () { drag = null; carousel.classList.remove('is-dragging'); };
        carousel.addEventListener('pointerdown', down); carousel.addEventListener('pointermove', move); carousel.addEventListener('pointerup', up); carousel.addEventListener('pointercancel', up); carousel.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') next(1); if (e.key === 'ArrowLeft') next(-1); });
        paint(); cleanups.push(function () { carousel.removeEventListener('pointerdown', down); carousel.removeEventListener('pointermove', move); carousel.removeEventListener('pointerup', up); carousel.removeEventListener('pointercancel', up); });
    }

    function setNav() { var path = location.pathname; document.querySelectorAll('[data-nav]').forEach(function (link) { var name = link.dataset.nav; var active = (name === 'Home' && path === '/') || (name === 'Work' && path.indexOf('/work') === 0) || (name === 'Writing' && path.indexOf('/writing') === 0) || (name === 'Bookmarks' && path.indexOf('/bookmarks') === 0); if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); }); }
    function start() { cleanups.forEach(function (fn) { fn(); }); cleanups = []; setNav(); setupSculptures(); setupWave(); setupHome(); setupWork(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    document.addEventListener('pjax:swap', start);
})();
