/* Every page but the homepage and Gems: fetches the first photos of Gems ahead
   of time, so they are already there when the visitor goes to look. It waits
   for this page to finish first, runs once a visit however often a soft
   navigation brings it back, and stays out of the way of anyone saving data. */
(function () {
    var list = document.getElementById('gems-ahead');
    if (window.gemsFetched || !list || (navigator.connection && navigator.connection.saveData)) return;
    window.gemsFetched = true;

    var photos = JSON.parse(list.getAttribute('data-photos') || '[]');

    function fetchPhotos() {
        photos.forEach(function (photo) {
            var img = new Image();
            img.fetchPriority = 'low';
            // The same sizes and srcset as on Gems, so the browser picks the
            // same copy there; sizes first, or it picks before knowing them.
            if (photo.srcset) {
                img.sizes = photo.sizes;
                img.srcset = photo.srcset;
            }
            img.src = photo.src;
            if (photo.glow) new Image().src = photo.glow;
        });
    }

    if (document.readyState === 'complete') fetchPhotos();
    else window.addEventListener('load', fetchPhotos);
})();
