/* ------------------------------------------------------------------
   The ends of pages

   Goodbye footer: the large word turns through four goodbyes every 2.3 s
   while the footer is on screen, and "Back to top" glides up with a small
   orange dot launching ahead of it.

   404: the project screenshots drift slowly round behind the page.

   The globes themselves are drawn by javascript/globe.js. Anyone who asked
   for less motion gets every piece standing still.
   ------------------------------------------------------------------ */
(function () {
    if (!window.SITE_MODERN) return;

    var footer = document.querySelector('.goodbye');
    var lost = document.querySelector('.lost');
    var anchor = footer || lost;
    if (!anchor) return;

    var still = window.matchMedia('(prefers-reduced-motion: reduce)');
    var cleanups = [];

    function listen(target, type, handler, options) {
        target.addEventListener(type, handler, options);
        cleanups.push(function () {
            target.removeEventListener(type, handler, options);
        });
    }

    function teardown() {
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

    /* ---- The footer's email address ----

       Cloudflare hides email addresses from scrapers: the page arrives with
       the address encoded and its own script decodes it, but only on a full
       page load. A footer swapped in by javascript/pjax.js would keep showing
       "[email protected]", so it is decoded here the same way. The address
       never appears in this file or in the page as sent. */

    // Cloudflare's encoding: hex pairs, the first is a key XORed with each
    // of the others, which together are the address's UTF-8 bytes.
    function decodeProtected(hex) {
        if (typeof hex !== 'string' || !/^(?:[0-9a-f]{2}){3,}$/i.test(hex)) return null;
        var key = parseInt(hex.substr(0, 2), 16);
        var bytes = '';
        for (var i = 2; i < hex.length; i += 2) {
            var code = parseInt(hex.substr(i, 2), 16) ^ key;
            bytes += '%' + (code < 16 ? '0' : '') + code.toString(16);
        }
        var text;
        try {
            text = decodeURIComponent(bytes);
        } catch (error) {
            return null;
        }
        // Only ever an ordinary address; anything else is left as it came.
        return /^[^\s@<>"'()\\,;:]+@[^\s@<>"'()\\,;:]+\.[^\s@<>"'()\\,;:.]+$/.test(text) ? text : null;
    }

    function revealEmail(scope) {
        var links = scope.querySelectorAll('a[href*="/cdn-cgi/l/email-protection"]');
        for (var i = 0; i < links.length; i++) {
            var link = links[i];
            var hash = (link.getAttribute('href') || '').split('#')[1];
            var hidden = link.querySelector('[data-cfemail]');
            var address = decodeProtected(hash) || (hidden && decodeProtected(hidden.getAttribute('data-cfemail')));
            if (!address) continue;
            link.setAttribute('href', 'mailto:' + address);
            if (hidden) hidden.parentNode.replaceChild(document.createTextNode(address), hidden);
        }
        var loose = scope.querySelectorAll('.__cf_email__[data-cfemail]');
        for (var j = 0; j < loose.length; j++) {
            var text = decodeProtected(loose[j].getAttribute('data-cfemail'));
            if (text) loose[j].parentNode.replaceChild(document.createTextNode(text), loose[j]);
        }
    }

    /* ---- Goodbye footer ---- */

    if (footer) {
        revealEmail(footer);
        var word = footer.querySelector('.goodbye__word');
        var words = (word && word.getAttribute('data-goodbyes') || '').split('|').filter(Boolean);
        var index = 0;
        var timer = null;
        var swap = null;
        var onScreen = false;

        var turn = whileMounted(function () {
            if (!word || words.length < 2) return;
            word.classList.add('is-leaving');
            swap = window.setTimeout(function () {
                index = (index + 1) % words.length;
                word.textContent = words[index];
                word.classList.remove('is-leaving');
            }, 360);
        });

        var sync = function () {
            var run = onScreen && !document.hidden && !still.matches;
            if (run && timer === null) timer = window.setInterval(turn, 2300);
            if (!run && timer !== null) {
                window.clearInterval(timer);
                timer = null;
            }
            if (still.matches && word && index !== 0) {
                index = 0;
                word.textContent = words[0];
                word.classList.remove('is-leaving');
            }
        };
        cleanups.push(function () {
            if (timer !== null) window.clearInterval(timer);
            if (swap !== null) window.clearTimeout(swap);
        });

        if ('IntersectionObserver' in window) {
            var watcher = new IntersectionObserver(whileMounted(function (entries) {
                onScreen = entries[0].isIntersecting;
                sync();
            }));
            watcher.observe(footer);
            cleanups.push(function () {
                watcher.disconnect();
            });
        } else {
            onScreen = true;
        }
        listen(document, 'visibilitychange', whileMounted(sync));
        if (still.addEventListener) listen(still, 'change', whileMounted(sync));
        sync();

        var up = footer.querySelector('[data-back-to-top]');
        if (up) {
            up.addEventListener('click', function (event) {
                event.preventDefault();
                var calm = still.matches;
                if (!calm) {
                    var from = up.getBoundingClientRect();
                    var dot = document.createElement('span');
                    dot.className = 'goodbye__launch';
                    dot.setAttribute('aria-hidden', 'true');
                    dot.style.left = Math.round(from.left + from.width / 2) + 'px';
                    dot.style.top = Math.round(from.top) + 'px';
                    document.body.appendChild(dot);
                    var flightTime = 800;
                    if (dot.animate) {
                        dot.animate([
                            { transform: 'translate(-50%, 0)', opacity: 1 },
                            { transform: 'translate(-50%, ' + (-from.top - 60) + 'px)', opacity: 0.9 }
                        ], { duration: flightTime, easing: 'cubic-bezier(.2,.7,.2,1)' });
                    }
                    window.setTimeout(function () {
                        if (dot.parentNode) dot.parentNode.removeChild(dot);
                    }, flightTime);
                }
                window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
                // Keyboard and screen-reader users land at the top too.
                var top = document.getElementById('pjax-root');
                if (top) {
                    if (!top.hasAttribute('tabindex')) top.setAttribute('tabindex', '-1');
                    top.focus({ preventScroll: true });
                }
            });
        }
    }

    /* ---- 404: drifting screenshots ---- */

    if (lost) {
        var shots = Array.prototype.slice.call(lost.querySelectorAll('.lost__shot'));
        var frame = null;
        var drifting = function (now) {
            frame = null;
            if (!lost.isConnected) {
                teardown();
                return;
            }
            for (var i = 0; i < shots.length; i++) {
                var a = now / 5200 + i * 2.1;
                shots[i].style.left = (50 + Math.cos(a) * 39).toFixed(3) + '%';
                shots[i].style.top = (50 + Math.sin(a * 1.3) * 36).toFixed(3) + '%';
                shots[i].style.rotate = (Math.sin(a * 2) * 18).toFixed(2) + 'deg';
            }
            if (!document.hidden && !still.matches) frame = window.requestAnimationFrame(drifting);
        };
        var drift = function () {
            if (frame === null && shots.length && !document.hidden && !still.matches) {
                frame = window.requestAnimationFrame(drifting);
            }
        };
        cleanups.push(function () {
            if (frame !== null) window.cancelAnimationFrame(frame);
        });
        listen(document, 'visibilitychange', whileMounted(drift));
        if (still.addEventListener) listen(still, 'change', whileMounted(drift));
        drift();
    }

}());
