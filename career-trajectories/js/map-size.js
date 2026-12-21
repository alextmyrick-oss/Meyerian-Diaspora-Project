/* map-size.js: keeps Leaflet's cached container size in step with the container.
   Leaflet measures its container once and re-measures only on a window resize (and the house maps set
   trackResize: false). The deck overlay tracks its own box with a ResizeObserver (kit attachDeckOverlay),
   so when text above a map wraps after the map is created, the map box changes without Leaflet knowing,
   deck and Leaflet disagree on the centre, and every overlay mark is drawn shifted north or south.
   This observes the Leaflet container and calls invalidateSize({pan: false}) on every size change. */
(function (window) {
  "use strict";
  const MCT = window.MCT = window.MCT || {};
  MCT.trackMapSize = function (map) {
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(map.getContainer());
    return ro;
  };
})(window);
