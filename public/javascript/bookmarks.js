/* Bookmarks: the category pills filter the list. Without this script the
   pills stay hidden and every bookmark is shown. It runs on a full load and
   again each time a soft navigation (pjax.js) brings the page in, so it binds
   to the page on screen. */
(function () {
    'use strict';
    if (!window.SITE_MODERN) return;

    var chips = document.querySelector('.chips');
    if (!chips) return;
    var buttons = Array.prototype.slice.call(chips.querySelectorAll('.chip'));
    var rows = Array.prototype.slice.call(document.querySelectorAll('.marks > li'));

    function show(tag) {
        buttons.forEach(function (button) {
            button.setAttribute('aria-pressed', button.getAttribute('data-tag') === tag ? 'true' : 'false');
        });
        rows.forEach(function (row) {
            row.hidden = tag !== '' && row.getAttribute('data-tag') !== tag;
        });
    }

    chips.addEventListener('click', function (event) {
        var node = event.target;
        while (node && node !== chips && !(node.classList && node.classList.contains('chip'))) node = node.parentNode;
        if (node && node !== chips) show(node.getAttribute('data-tag'));
    });

    chips.hidden = false;
})();
