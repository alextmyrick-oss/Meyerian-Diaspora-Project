/* map_common.js — shared Leaflet + deck.gl + parchment-palette helpers.

   Consumers: map_diffusion.html, map_census.html, and any future
   dashboard tab that hosts a Leaflet+deck stack. NOT wired into
   js/geography.js or js/institutions.js by this refactor - those
   remain on their own bespoke L.map/L.tileLayer calls until a
   separate integration pass folds them in.

   Exposed as MD.map.*:
     PARCHMENT_PALETTE                       - RGBA + hex constants
     createLeafletMap(mount, opts)           - L.map wrapper with sane defaults
     addPositronTiles(map, {noWrap})         - CARTO Positron tile layer;
                                               bounds fix opt-in with noWrap
                                               (bounds would break wrap-around
                                               tile rendering when worldCopy
                                               is on).
     addCountryBorders(map, {style})         - Natural Earth 110m boundaries
     computeFit(container, spec)             - pure height-driven fit math
     installParchmentFit(map, ...)           - fitWorldToWindow bundle:
                                               height fit + snap-back guard +
                                               resize handler + zoomend
                                               dragging/maxBounds toggle
     attachDeckOverlay(map, wrap, layersFn)  - creates #deck-overlay div,
                                               wires viewport sync, returns
                                               { deck, syncDeck, overlayDiv }
*/
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  MD.map = MD.map || {};

  // ── Palette --------------------------------------------------------- //
  // Aged-parchment palette. Matched to the sepia(0.4) saturate(1.2)
  // hue-rotate(-10deg) filter applied to .parchment-map .leaflet-tile-pane
  // in css/parchment-map.css. Ocean colour is that filter applied to
  // CARTO Positron's raw ocean rgb(212,218,220).
  MD.map.PARCHMENT_PALETTE = Object.freeze({
    ARC:           [139, 42, 26, 130],   // faded ink red
    HUB:           [110, 30, 20, 240],   // deeper maroon
    ORIGIN_FILL:   [110, 75, 45, 95],    // muted sepia
    ORIGIN_STROKE: [90,  55, 30, 150],   // darker sepia outline
    HUB_STROKE:    [80,  15, 15, 255],   // near-black maroon stroke
    OCEAN_HEX:     '#fae9d3',
    INK_TEXT:      '#3B2A1D',
    SEPIA_HEADING: '#5A4128',
    SEPIA_MUTED:   '#6B5843',
    SEPIA_FAINT:   '#7A6248',
    NAVY:          '#002D72',
  });

  // Web Mercator tile-valid latitude cap (from Leaflet's own EPSG:3857
  // maxLatitude). Passing this as tileLayer bounds prevents 404 requests
  // for x=-1 / x=8-per-side-of-world at fractional zooms where the
  // viewport spills past +/-180.
  const WORLD_TILE_BOUNDS = [[-85.05112878, -180], [85.05112878, 180]];

  // ── Leaflet map constructor ---------------------------------------- //
  // Overrides the map's scrollWheelZoom handler so wheel flushes
  // (a) tag the map container with .wheel-zoom-active for the
  // duration of the animation, which switches the CSS transition to
  // 0.06 s linear (see css/parchment-map.css), and (b) call setZoom
  // with {animate: true} so Leaflet applies the CSS transform to the
  // tile pane and the old-zoom tiles stay CSS-scaled while new tiles
  // fetch. That is the same masking technique stock Leaflet uses;
  // shortening the duration and dropping ease-out keeps the wheel
  // from stepping.
  //
  // Buttons + keyboard + setView do NOT go through this handler, so
  // .wheel-zoom-active is never on for them - they keep the 0.12 s
  // ease-out from the parent parchment-map.css rule.
  //
  // Class cleanup is driven by 'zoomend'. Rapid successive wheel
  // flushes are safe: each flush schedules its own once('zoomend')
  // removal, but a re-added class is a no-op and re-removal is a
  // no-op, so the class simply stays on until the LAST zoomend of
  // the burst fires - which is what we want.
  //
  // Deck.gl overlay caveat: the #deck-overlay div is a sibling of
  // Leaflet's map pane and does NOT receive the CSS transform, so
  // for the 60 ms of animation the deck dots are held at the pre-
  // flush viewport while the tile pane glides. On a single wheel
  // notch (~0.3 zoom levels of scale change), this is one 60-ms
  // frame of dots-lag - the same amount of lag we had between
  // part17 and part19 at the 120 ms animation duration, which was
  // never a reported issue.
  function _installSmoothWheelZoom(map) {
    const h = map.scrollWheelZoom;
    if (!h || h._performZoom_orig) return;
    h._performZoom_orig = h._performZoom;
    h._performZoom = function () {
      const zoom = map.getZoom();
      const snap = map.options.zoomSnap || 0;
      map._stop();
      const d2 = this._delta / (map.options.wheelPxPerZoomLevel * 4);
      const d3 = 4 * Math.log(2 / (1 + Math.exp(-Math.abs(d2)))) / Math.LN2;
      const d4 = snap ? Math.ceil(d3 / snap) * snap : d3;
      const delta = map._limitZoom(zoom + (this._delta > 0 ? d4 : -d4)) - zoom;
      this._delta = 0;
      this._startTime = null;
      if (!delta) return;
      const container = map.getContainer();
      container.classList.add('wheel-zoom-active');
      map.once('zoomend', () => container.classList.remove('wheel-zoom-active'));
      const opts = { animate: true };
      if (map.options.scrollWheelZoom === 'center') {
        map.setZoom(zoom + delta, opts);
      } else {
        map.setZoomAround(this._lastMousePos, zoom + delta, opts);
      }
    };
  }

  MD.map.createLeafletMap = function (mount, opts) {
    opts = opts || {};
    const defaults = {
      preferCanvas: true,
      zoomControl: true,
      attributionControl: true,
      minZoom: 1,
      maxZoom: 19,
      // fadeAnimation:false eliminates Leaflet's 200 ms opacity
      // transition on newly loaded tiles. Under continuous wheel
      // zoom, a fresh tile arriving mid-burst was fading in from
      // opacity 0 over 200 ms - visually indistinguishable from
      // missing for most of that window, so the tail of the fetch
      // was compounding the animation-cover window. Popping tiles
      // in on load complete keeps the cover-tile-to-final-tile
      // transition inside the 60 ms wheel animation duration
      // instead of adding a 200 ms fade on top.
      fadeAnimation: false,
    };
    const map = L.map(mount, Object.assign({}, defaults, opts));
    _installSmoothWheelZoom(map);
    return map;
  };

  // ── Tile layer ----------------------------------------------------- //
  // noWrap opt-in: when true, tile-bounds fix is applied so Leaflet does
  // not request out-of-range x=-1/x=8 tiles that CARTO 404s. When false
  // (worldCopyJump-style rendering), we do NOT set bounds - bounds would
  // reject wrapped tile copies and produce grey seams on pan.
  MD.map.addPositronTiles = function (map, options) {
    options = options || {};
    const tileOpts = {
      attribution: '© OpenStreetMap contributors, © CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
      noWrap: !!options.noWrap,
      // keepBuffer 8 (default 2): tiles beyond the visible viewport
      // are retained in memory. Meaningful for the wheel-zoom case
      // introduced in part20: with {animate:false} snapping, old-zoom
      // tiles are pruned aggressively when the current-zoom tile
      // starts loading; a larger buffer keeps parent/child tiles from
      // adjacent zoom levels around so Leaflet's _retainParent chain
      // has candidates to fall back on.
      keepBuffer: 8,
      // updateWhenIdle: false (default on desktop). Explicit so tile
      // fetch begins as soon as zoom snaps, not after moveend - saves
      // whatever the map-idle detection latency would add on top of
      // the network round-trip.
      updateWhenIdle: false,
      // updateWhenZooming: true (default). Explicit so mid-zoom tile
      // requests are queued even though our wheel path uses
      // {animate:false} - the flag governs zoom-animation-only paths
      // (buttons, keyboard), which do still animate.
      updateWhenZooming: true,
      // updateInterval 50 (down from Leaflet default 200): during a
      // burst of wheel flushes at ~20 ms cadence, this used to throttle
      // tile fetches to once every 200 ms - the visible blank period.
      // 50 ms lets each flush trigger a fetch immediately.
      updateInterval: 50,
    };
    if (options.noWrap) tileOpts.bounds = WORLD_TILE_BOUNDS;
    // ?key=... appended per CARTO's current basemaps policy
    // (carto.com/basemaps: "free to use up to a fair use limit of 5
    // million tile requests a month - all you need is an API key").
    // Parameter name is `key`, not `api_key`. light_all preserved -
    // do NOT switch to rastertiles/voyager, which is a different
    // basemap style entirely.
    //
    // &v=... is a browser-cache buster on the TILE URL. When the key
    // was first added, browsers had already cached watermarked (no-key)
    // PNGs at max-age=15552000 (180 days) for the equivalent no-query
    // URLs. Bumping the JS cache-buster made the browser re-fetch the
    // JS, but the tile IMG requests still keyed off URL, so the
    // watermarked bytes served from disk cache regardless. Adding &v=
    // to the tile URL itself gives every tile a URL the browser has
    // never seen, forcing a network fetch through CARTO's keyed path.
    // CARTO's Fastly ignores unknown query params for cacheability, so
    // there's no origin-side cost.
    // Two CARTO keys (21 Dec 2026): CARTO puts localhost and 127.0.0.1 on a key of their own.
    // "Local editing" key = localhost/127.0.0.1 only; Key 1 = alextmyrick-oss.github.io only.
    const _host = (window.location && window.location.hostname) || '';
    const _cartoKey = (_host === 'localhost' || _host === '127.0.0.1')
      ? 'cb1_2hce_2_f50bdce294c1ab9ef99c7b4c'
      : 'cb1_2hce_1_861339ddfe4019feac6cc0fb';
    const layer = L.tileLayer(
      'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=' + _cartoKey + '&v=20261221-twokeys',
      tileOpts
    );
    layer.addTo(map);
    return layer;
  };

  // ── Fullscreen control -------------------------------------------- //
  // Leaflet-styled top-left button that toggles the browser's real
  // Fullscreen API (not a CSS fake). `targetEl` decides what goes
  // fullscreen - typically the map-wrap (census, diffusion) or the
  // whole subtab-panel (institutions, so its sidebar-legend stays
  // visible). Escape exits, as the browser provides.
  //
  // Re-fit on fullscreenchange: the container size changes, so we
  //   1. invalidateSize({pan:false})  Leaflet re-measures the map
  //   2. dispatch a window 'resize' event so installParchmentFit's
  //      resize handler runs fit() again with the new dimensions
  //   3. deck.gl's viewState resyncs naturally on the move/zoom
  //      events that invalidateSize + fit() fire
  //
  // Ordering (in the setTimeout below, after the browser has
  // painted the new viewport once):
  //   fullscreenchange fires
  //   -> setTimeout 60 ms tick
  //     -> map.invalidateSize({pan:false})  fires 'move' + tile redraw
  //     -> dispatchEvent('resize')          calls fit() (async 60ms
  //                                          debounce inside
  //                                          installParchmentFit's
  //                                          resize handler)
  //   -> total ~120ms after fullscreenchange the map is at the new fit
  MD.map.addFullscreenControl = function (map, targetEl, options) {
    options = options || {};
    const target = targetEl || map.getContainer();
    const FSC = L.Control.extend({
      options: { position: options.position || 'topleft' },
      onAdd: function () {
        const c = L.DomUtil.create('div', 'leaflet-bar leaflet-control md-fs-control');
        const btn = L.DomUtil.create('a', 'md-fullscreen-btn', c);
        btn.href = '#';
        btn.title = 'Full screen (Esc to exit)';
        btn.setAttribute('role', 'button');
        btn.setAttribute('aria-label', 'Toggle full screen');
        btn.innerHTML =
          '<svg class="fs-enter" viewBox="0 0 16 16" width="14" height="14" fill="none" ' +
          'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
          'stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M2.5 6V2.5H6M14 6V2.5H10.5M2.5 10v3.5H6M14 10v3.5H10.5"/></svg>' +
          '<svg class="fs-exit" viewBox="0 0 16 16" width="14" height="14" fill="none" ' +
          'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
          'stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M6 2.5V6H2.5M10.5 2.5V6H14M6 14v-3.5H2.5M10.5 14v-3.5H14"/></svg>';
        L.DomEvent.disableClickPropagation(c);
        L.DomEvent.on(btn, 'click', L.DomEvent.stop);
        L.DomEvent.on(btn, 'click', () => {
          if (document.fullscreenElement === target) {
            document.exitFullscreen?.();
          } else if (document.fullscreenElement) {
            // Some other element is fullscreen. Exit that first, then
            // enter ours on the next tick.
            document.exitFullscreen?.().then(() => target.requestFullscreen?.());
          } else {
            target.requestFullscreen?.();
          }
        });
        // Reflect fullscreen state on the control (icon toggle).
        document.addEventListener('fullscreenchange', () => {
          c.classList.toggle('is-fs', document.fullscreenElement === target);
        });
        return c;
      },
    });
    const control = new FSC();
    control.addTo(map);

    // Re-fit + resync on fullscreenchange for THIS map's target.
    document.addEventListener('fullscreenchange', () => {
      // Only react when the change involves our target (entering OR
      // leaving it). Other maps' fullscreen changes are theirs to
      // handle.
      const isOurs = (document.fullscreenElement === target)
                  || target.contains?.(document.fullscreenElement)
                  || document.fullscreenElement?.contains?.(target);
      // Simple: always re-measure - invalidateSize is cheap and Leaflet
      // no-ops when the size hasn't changed. The dispatchEvent below is
      // what makes installParchmentFit re-fit; without a real size
      // change its debounced fit() still runs and settles on the same
      // numbers, so worst case is a spurious repaint. That is fine.
      setTimeout(() => {
        map.invalidateSize({ pan: false });
        window.dispatchEvent(new Event('resize'));
      }, 60);
    });
    return control;
  };

  // ── Country borders overlay ---------------------------------------- //
  // Renders into Leaflet's default overlay pane (z-index 400) - ABOVE
  // the filtered .leaflet-tile-pane (200) and BELOW any deck.gl overlay
  // container the caller attaches (typically z-index 500).
  MD.map.addCountryBorders = function (map, options) {
    options = options || {};
    const style = Object.assign({
      color:   MD.map.PARCHMENT_PALETTE.NAVY,
      weight:  0.75,
      opacity: 0.9,
    }, options.style || {});
    return fetch('data/ne_110m_admin_0_boundary_lines_land.geojson')
      .then(r => r.json())
      .then(geo => {
        L.geoJSON(geo, { style: style, interactive: false }).addTo(map);
      })
      .catch(err => console.error('map_common: borders failed:', err));
  };

  // ── Fit-to-container (pure math) ---------------------------------- //
  // spec: { latSouth, latNorth, titleEl, controlsEl }
  //
  // Rule (part32): fit whichever of width or height binds first.
  //   zoom_width  = log2(viewport_w / 256)                    - full 360°
  //                                                            longitude
  //                                                            fits width
  //   zoom_height = log2(available_h * PI / (128 * y_span))   - target lat
  //                                                            band fits
  //                                                            available_h
  //   zoom        = min(zoom_width, zoom_height)
  //
  // Smaller zoom = less magnification = more world visible. Taking
  // the min stops the map from magnifying past what the shorter of
  // the two dimensions can show, so we never sacrifice horizontal
  // world coverage to fill a tall container.
  //
  // Cross-over aspect ratio is width/height = 2π / y_span. For the
  // shared target band (-57 … +69, y_span = 2.90), that's about
  // 2.16 - below it (portrait / typical laptop / most fullscreen)
  // width binds and shows the full world; above it (very short-wide
  // viewports) height binds and shows extra grey horizontally,
  // acceptable per the part32 requirement 'grey at the edges is
  // acceptable if it means seeing the whole world'.
  MD.map.computeFit = function (container, spec) {
    const viewport_h = container.clientHeight;
    const viewport_w = container.clientWidth;
    const top_padding    = spec.titleEl    ? spec.titleEl.getBoundingClientRect().bottom : 0;
    const bottom_padding = spec.controlsEl ? (viewport_h - spec.controlsEl.getBoundingClientRect().top) : 0;
    const available_h    = viewport_h - top_padding - bottom_padding;
    // Guard: 0x0 or too-small containers (mid-layout, hidden pane,
    // iframe not-yet-sized) would give Math.log2(0) = -Infinity and
    // then (top-bottom)/(2*ppr) = 0/0 = NaN in y_centre. Return an
    // ok_shape:false sentinel so the caller can skip setView instead
    // of throwing Leaflet's "Invalid LatLng object: (NaN, 0)". Once
    // layout settles the resize handler re-runs fit() with real dims.
    if (viewport_w <= 1 || available_h <= 1) {
      return { ok_shape: false, zoom: 0,
               centre_lat: (spec.latSouth + spec.latNorth) / 2,
               y_south: 0, y_north: 0, y_centre: 0,
               available_h, viewport_w, top_padding, bottom_padding,
               zoom_width: 0, zoom_height: 0 };
    }
    const toY = (latDeg) => Math.log(Math.tan(Math.PI / 4 + (latDeg * Math.PI / 180) / 2));
    const y_south = toY(spec.latSouth);
    const y_north = toY(spec.latNorth);
    const y_span  = y_north - y_south;
    const y_mid   = (y_south + y_north) / 2;
    const zoom_height = Math.log2(available_h * Math.PI / (128 * y_span));
    const zoom_width  = Math.log2(viewport_w / 256);
    const zoom = Math.min(zoom_width, zoom_height);
    const ppr = (256 * Math.pow(2, zoom)) / (2 * Math.PI);
    const y_centre = y_mid + (top_padding - bottom_padding) / (2 * ppr);
    const centre_lat = (2 * Math.atan(Math.exp(y_centre)) - Math.PI / 2) * 180 / Math.PI;
    return { ok_shape: isFinite(centre_lat) && isFinite(zoom),
             zoom, centre_lat, y_south, y_north, y_centre,
             available_h, viewport_w, top_padding, bottom_padding,
             zoom_width, zoom_height };
  };

  // ── Fit lifecycle bundle -------------------------------------------- //
  // Installs everything needed for a "world locked at load zoom, freely
  // pannable when zoomed in" experience:
  //   - runs the height-driven fit at load
  //   - re-runs it on resize (invalidateSize with pan:false)
  //   - sets minZoom to the load zoom
  //   - toggles maxBounds + dragging based on getZoom() vs minZoom
  //   - moveend snap-back guard against browser paint/mutation drift
  //
  // spec: {
  //   latSouth, latNorth,                   -- target lat window
  //   centerLng,                            -- lng to centre on
  //   worldBounds,                          -- L.latLngBounds for zoomed-in pan clamp
  //                                            when panBounds is not set (the
  //                                            diffusion-style single-world lock)
  //   panBounds                             -- OPTIONAL L.latLngBounds for
  //                                            zoomed-in pan clamp. When set,
  //                                            replaces worldBounds only for the
  //                                            zoomed-in state (not for the at-min
  //                                            snap-back or the initial fit).
  //                                            Census passes the full Mercator-
  //                                            valid range here so a zoomed-in
  //                                            user can pan anywhere the tiles
  //                                            cover, not just inside the
  //                                            world-lock rectangle.
  //   panViscosity                          -- OPTIONAL number applied as
  //                                            map.options.maxBoundsViscosity when
  //                                            the zoomed-in bounds are set.
  //                                            Census passes 0 to remove elastic
  //                                            snap-back at world edges. Not
  //                                            passed by diffusion, so the map's
  //                                            own ctor value (typically 1.0)
  //                                            stays in force there.
  //   snapBackAtMin                         -- OPTIONAL bool (default false).
  //                                            When true, install a moveend
  //                                            snap-back guard that re-fits the
  //                                            map if it drifts off-centre while
  //                                            at min zoom. Meant for maps that
  //                                            are not panned (diffusion) where
  //                                            paint-driven drift at load would
  //                                            otherwise leave the view crooked.
  //                                            Deliberately OFF by default: the
  //                                            guard fought free-panning maps
  //                                            (census) even with a drag latch
  //                                            (part25) and an interaction
  //                                            audit (part26) - the four
  //                                            mechanisms (dragging toggle,
  //                                            maxBounds swap, viscosity, snap-
  //                                            back) could not coexist cleanly.
  //                                            Removed for census (part27); kept
  //                                            for diffusion.
  //   alwaysPannable                        -- OPTIONAL bool (default false).
  //                                            When true, skip the atMin
  //                                            dragging toggle AND the atMin
  //                                            maxBounds swap AND their zoomend
  //                                            listener. Instead the map is set
  //                                            once at install to:
  //                                              dragging.enable()
  //                                              setMaxBounds(panBounds)
  //                                              options.maxBoundsViscosity =
  //                                                panViscosity
  //                                            and held there at every zoom -
  //                                            no atMin lock, no elastic snap
  //                                            back. Meant for exploratory maps
  //                                            where the researcher wants to
  //                                            pan freely at every zoom
  //                                            (census). Diffusion leaves it
  //                                            off and keeps its lock.
  //   minZoomBelowFit                       -- OPTIONAL number (default 0).
  //                                            How many zoom levels BELOW the
  //                                            computed fit-zoom to set the
  //                                            map's minZoom. 0 (default)
  //                                            locks the user to fit-zoom
  //                                            as the outer limit. 1 gives
  //                                            them one level to zoom out
  //                                            past fit, which lets fitBounds
  //                                            frame very wide traces (a
  //                                            US-to-Australia trajectory
  //                                            fits AT the fit zoom on a
  //                                            typical viewport, but broader
  //                                            spans - e.g. Vladivostok to
  //                                            Chicago at ~200 deg
  //                                            longitude - need one more
  //                                            level out). Clamped to 1 as
  //                                            an absolute floor (Leaflet's
  //                                            createLeafletMap default).
  //   titleEl, controlsEl,                  -- overlay heights for available_h
  //   parseHash                             -- optional () => {center,zoom}|null; if
  //                                            returns non-null, the fit is skipped
  //                                            and the URL-hash view is honoured
  // }
  MD.map.installParchmentFit = function (map, container, spec) {
    const worldBounds     = spec.worldBounds;
    const panBounds       = spec.panBounds || worldBounds;
    const panViscosity    = spec.panViscosity;
    const snapBackAtMin   = !!spec.snapBackAtMin;
    const alwaysPannable  = !!spec.alwaysPannable;
    const minZoomBelowFit = spec.minZoomBelowFit || 0;
    const parseHash = spec.parseHash || (() => null);

    function fit() {
      if (parseHash()) return;
      const f = MD.map.computeFit(container, spec);
      // ok_shape false = the container was 0x0 or effectively so
      // (mid-layout, hidden pane, iframe not-yet-sized). Skip the
      // setView so we don't feed Leaflet a NaN LatLng; the resize
      // handler will re-invoke fit() once layout settles.
      if (!f.ok_shape) return;
      // Callers set zoomSnap: 0 at map creation so setView can land on
      // the fractional fit zoom directly. No temporary save/restore
      // dance around setView is needed - the prior version's savedSnap
      // captured 0 anyway (moveend re-entry left it there), so the
      // "restore" was a no-op that masked the intent.
      map.setMaxBounds(null);
      map.setView([f.centre_lat, spec.centerLng], f.zoom, { animate: false });
      map.setMinZoom(Math.max(1, f.zoom - minZoomBelowFit));
      if (alwaysPannable) {
        // Exploratory setup - held at every zoom, no atMin toggle.
        map.dragging.enable();
        map.setMaxBounds(panBounds);
        if (panViscosity != null) map.options.maxBoundsViscosity = panViscosity;
      } else {
        updateDragging();
      }
    }

    function updateDragging() {
      const atMin = map.getZoom() <= map.getMinZoom() + 0.001;
      if (atMin) {
        map.dragging.disable();
        map.setMaxBounds(null);
      } else {
        map.dragging.enable();
        map.setMaxBounds(panBounds);
        if (panViscosity != null) map.options.maxBoundsViscosity = panViscosity;
      }
    }

    // Moveend snap-back guard. Opt-in via spec.snapBackAtMin; when off
    // (the default, and what census uses), the guard is not installed
    // at all - fit() only runs at load, at window-resize, and when a
    // URL-hash view is set. Diffusion opts in.
    if (snapBackAtMin) {
      let snappingBack = false;
      let userDraggedSinceFit = false;
      map.on('dragstart', () => { userDraggedSinceFit = true; });
      map.on('moveend', () => {
        if (snappingBack) return;
        if (userDraggedSinceFit) return;
        const z = map.getZoom();
        const atMin = z <= map.getMinZoom() + 0.001;
        if (!atMin) return;
        if (map.dragging.enabled()) return;
        const target = MD.map.computeFit(container, spec);
        if (!target.ok_shape) return;   // container mid-layout; skip
        const c = map.getCenter();
        const drift     = Math.abs(c.lat - target.centre_lat) + Math.abs(c.lng - spec.centerLng);
        const zoomDrift = Math.abs(z - target.zoom);
        if (drift < 0.1 && zoomDrift < 0.001) return;
        snappingBack = true;
        fit();
        snappingBack = false;
        userDraggedSinceFit = false;
      });
    }
    // zoomend->updateDragging drives the atMin dragging toggle and the
    // atMin maxBounds swap. Skipped when alwaysPannable is on - the
    // fit() call has already set the exploratory state once and it
    // holds at every zoom.
    if (!alwaysPannable) map.on('zoomend', updateDragging);

    fit();

    window.addEventListener('resize', () => {
      setTimeout(() => {
        map.setMinZoom(1);
        map.invalidateSize({ pan: false });
        fit();
      }, 60);
    });

    return { fit, updateDragging };
  };

  // ── Map drawers (accessibility J-4, D6) ----------------------------- //
  // The census map's place and group drawers and the Geography Institutions
  // view's institution and place drawers: each is a named, non-modal dialog.
  // drawerOpened(el, label, close): after the drawer is drawn: role, name,
  // Escape to close (close(el)), and focus to its close button; the element
  // that had focus is remembered. drawerClosed(el, hadFocus, others): after it
  // is removed: if focus was in it, back to that element (when still shown),
  // else to the newest drawer still open (others: their elements).
  MD.map.drawerOpened = function (el, label, close) {
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'false');
    if (label) el.setAttribute('aria-label', label);
    const a = document.activeElement;
    if (!el.__mdOpener) el.__mdOpener = a && a !== document.body && !el.contains(a) ? a : null;
    if (!el.__mdEsc) {
      el.__mdEsc = true;
      el.addEventListener('keydown', ev => {
        if (ev.key !== 'Escape' || ev.defaultPrevented) return;
        ev.preventDefault();
        ev.stopPropagation();
        close(el);
      });
    }
    const btn = el.querySelector('.dw-close');
    if (btn) btn.focus({ preventScroll: true });
  };
  MD.map.drawerClosed = function (el, hadFocus, others) {
    if (!hadFocus) return;
    const o = el.__mdOpener;
    const last = others && others.length ? others[others.length - 1] : null;
    const t = o && o.isConnected && o.getClientRects().length ? o : (last && last.querySelector('.dw-close'));
    if (t) t.focus({ preventScroll: true });
  };

  // ── Deck.gl overlay ------------------------------------------------ //
  // Creates a positioned <div id="deck-overlay"> inside mountWrap,
  // constructs a Deck instance, and wires viewport sync on Leaflet
  // move/zoom/viewreset. layersFn() returns the current deck layers
  // array; the caller invokes syncDeck() when its own state changes
  // (year clock, filter set, etc.).
  MD.map.attachDeckOverlay = function (map, mountWrap, layersFn) {
    const { Deck } = deck;
    const overlayDiv = document.createElement('div');
    overlayDiv.id = 'deck-overlay';
    mountWrap.appendChild(overlayDiv);
    function leafletToDeckViewState() {
      const c = map.getCenter();
      // deck.gl uses Mapbox's 512-px tile convention; Leaflet uses 256-px.
      // Subtracting 1 aligns deck's WebMercatorViewport with Leaflet tiles.
      return { longitude: c.lng, latitude: c.lat, zoom: map.getZoom() - 1 };
    }
    const deckInstance = new Deck({
      parent: overlayDiv,
      initialViewState: leafletToDeckViewState(),
      controller: false,
      style: { 'pointer-events': 'none' },
      layers: layersFn(),
    });
    // J-9 (D15) — deck's event manager makes the overlay a Tab stop (tabindex 0) with nothing to focus
    // (controller: false; the Leaflet map beside it keeps the keyboard). Keep it out of the Tab order,
    // also when deck sets it again once its WebGL context is ready.
    const untab = () => { if (overlayDiv.getAttribute('tabindex') !== '-1') overlayDiv.setAttribute('tabindex', '-1'); };
    new MutationObserver(untab).observe(overlayDiv, { attributes: true, attributeFilter: ['tabindex'] });
    untab();
    // syncDeck is RAF-batched. Leaflet fires 'move' and 'zoom' on the same
    // frame at the end of a zoom animation - the pre-batch implementation
    // therefore invoked layersFn() and setProps() twice per zoom step
    // (measured setPropsCalls=2 across all trials). Coalescing to one
    // requestAnimationFrame flush collapses those into one setProps and
    // saves ~24 ms per step on the diffusion map (4 * 2 = 8 layer
    // constructions dropped to 4). Callers that need a synchronous flush
    // (none currently) can be given a syncDeckNow escape hatch later.
    let rafScheduled = false;
    function syncDeck() {
      if (rafScheduled) return;
      rafScheduled = true;
      requestAnimationFrame(() => {
        rafScheduled = false;
        deckInstance.setProps({
          viewState: leafletToDeckViewState(),
          layers: layersFn(),
        });
      });
    }
    map.on('move zoom viewreset', syncDeck);
    // Container-size tracking (part-64). Deck.gl 8.9.35's built-in
    // resize detection works when the overlay's parent has a real
    // size at Deck construction time (census map: standalone HTML
    // page, mountWrap has its full 100vh size the moment Deck runs).
    // On tab-hosted pages where mountWrap is inside a subview that
    // was just switched from `display: none` to `display: block`,
    // the parent may still be 0×0 at construction time — Deck's
    // observer latches onto that starting state and later shrinks
    // (drawer squeeze via `.style.right = Npx`) don't wake it, so
    // deck's internal viewport width stays stuck at the initial
    // (wrong) value and every projection drifts. Explicit
    // ResizeObserver here reads the CURRENT overlay dimensions
    // whenever they change and pushes them to Deck via setProps +
    // canvas.width/height. Also runs syncDeck so viewport and view
    // state land on the same frame. Two extra RAF-batched setProps
    // per resize; measured cost < 0.5 ms on 1,832-record scatter.
    // On the census map this fixup is a no-op — Deck's built-in
    // observer already handles it — so this addition is safe for
    // both callers. */
    const DPR = window.devicePixelRatio || 1;
    function resizeToParent() {
      const w = overlayDiv.clientWidth;
      const h = overlayDiv.clientHeight;
      if (w <= 0 || h <= 0) return;
      const canvas = deckInstance.canvas;
      if (canvas) {
        const targetW = Math.round(w * DPR);
        const targetH = Math.round(h * DPR);
        if (canvas.width !== targetW)  canvas.width  = targetW;
        if (canvas.height !== targetH) canvas.height = targetH;
      }
      deckInstance.setProps({
        width: w,
        height: h,
        viewState: leafletToDeckViewState(),
        layers: layersFn(),
      });
    }
    let resizeRAF = false;
    function scheduleResize() {
      if (resizeRAF) return;
      resizeRAF = true;
      requestAnimationFrame(() => {
        resizeRAF = false;
        resizeToParent();
      });
    }
    const ro = new ResizeObserver(scheduleResize);
    ro.observe(overlayDiv);
    // First resize once layout has actually settled — catches the
    // case where the overlay was 0×0 at construction time.
    scheduleResize();
    return {
      deck: deckInstance,
      syncDeck,
      overlayDiv,
      leafletToDeckViewState,
      // Callers with additional wake events (fullscreen transitions,
      // manual invalidateSize after drawer squeeze) can call this
      // to force a canvas + viewport re-read.
      resize: scheduleResize,
    };
  };

})(window);
