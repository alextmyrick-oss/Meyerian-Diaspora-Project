/* moves-map.js: the Moves Over Time tab. Animated arcs of every career move that changed place, Hurd, Meyer and
   Whitehorn included (maps count everyone on the sheet; Alex, 2026-10-16) (data/moves.json, built by
   scripts/build_data.py; career moves and exact sites, Alex, 2026-11-01: every new position after a person's first is a
   career move; only a move to a different site, city or region draws an arc), one arc from the site or place left to the
   one reached, shown for
   MCT.STYLE.MOVE_VISIBLE_YEARS from the year of arrival. Places reached stay on the map, sized by
   cumulative arrivals (MD.palette.originRadius, origin colours). Arcs from MD.palette.arcLayers
   (planar for far-Pacific and South-Asian origins). Locked at the parchment fit, as the source's
   animated map. Play behaviour from the source: loads paused at the first year, fractional clock
   advancing each frame, loops; dragging the slider pauses and seeks. */
(function (window) {
  "use strict";
  const MCT = window.MCT, P = MD.plot, C = MD.palette, S = MCT.STYLE;
  const esc = t => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;");

  function init(D) {
    // Dated career moves (undated ones have no year); a move that changed place has an arc from each location of the
    // previous position to each new location (site coordinates where the sheet gives a site).
    const dated = D.moves.filter(m => m.year != null).sort((x, y) => x.year - y.year);
    const moves = dated.filter(m => m.changed).map(m => ({
      year: m.year, rows: m.toRows, to: m.toRows.map(b => ({ pos: [b.lon, b.lat], key: b.lat + "," + b.lon,
        text: b.precision === "City" && D.places.get(b.mapped_place) ? D.places.get(b.mapped_place).city : null })),
      arcs: m.fromRows.flatMap(a => m.toRows.map(b => ({ from: [a.lon, a.lat], to: [b.lon, b.lat] })))
    }));
    const multiArc = moves.filter(m => m.arcs.length > 1).length;
    const Y0 = dated[0].year, Y1 = dated[dated.length - 1].year + S.MOVE_VISIBLE_YEARS;
    let t = Y0, playing = false, last = 0, raf = 0;
    let speed = S.MOVES_SPEED_DEFAULT;

    // ---------- Map: locked at the fit ----------
    const panel = document.getElementById("mv-panel"), mount = document.getElementById("mv-mount");
    function sizeMap() {
      const h = Math.max(600, innerHeight - Math.max(0, panel.getBoundingClientRect().top) - 12);
      document.documentElement.style.setProperty("--map-h", h + "px");
    }
    sizeMap();
    const world = L.latLngBounds([[-60, -180], [78, 180]]);
    const map = MD.map.createLeafletMap("mv-mount", {
      center: [30, 0], zoom: 2, worldCopyJump: false, maxBounds: world, maxBoundsViscosity: 1,
      zoomSnap: 0, zoomDelta: 0.5, wheelPxPerZoomLevel: 80, wheelDebounceTime: 20, scrollWheelZoom: true, trackResize: false
    });
    MCT.trackMapSize(map);   // keep Leaflet's size in step with its box (js/map-size.js)
    MD.map.addPositronTiles(map, { noWrap: true, style: MCT.mapLabels.basemap() });   // no names: the map draws its own
    MD.map.addFullscreenControl(map, document.getElementById("mv-wrap"));
    // Place names (js/map-labels.js): only the cities reached so far, weighted by arrivals there.
    const labels = MCT.mapLabels.attach(map, { radius: pl => C.originRadius(pl.w) });
    MD.map.addCountryBorders(map, { url: "kit/data/ne_110m_admin_0_boundary_lines_land.geojson" });

    // ---------- Layers ----------
    function frame() {
      const z = map.getZoom();
      const active = moves.filter(m => m.year <= t && t < m.year + S.MOVE_VISIBLE_YEARS);
      const reached = new Map();
      moves.forEach(m => { if (m.year <= t) m.to.forEach(x => { const r = reached.get(x.key) || { pos: x.pos, n: 0, text: x.text }; r.n++; reached.set(x.key, r); }); });
      labels.set(MCT.mapLabels.fromRows(moves.filter(m => m.year <= t).flatMap(m => m.rows), D, { weight: "rows" }));
      return {
        active, reached,
        layers: [
          new deck.ScatterplotLayer({ id: "mv-places", data: [...reached.values()], getPosition: d => d.pos,
            getRadius: d => C.originRadius(d.n), radiusUnits: "pixels", getFillColor: C.MAP.ORIGIN_FILL, stroked: true,
            getLineColor: C.MAP.ORIGIN_STROKE, getLineWidth: 0.5, lineWidthUnits: "pixels", pickable: false,
            updateTriggers: { getRadius: [Math.floor(t)] }, parameters: { depthTest: false } }),
          ...C.arcLayers(active.flatMap(m => m.arcs), z, "mv-arcs")
        ]
      };
    }
    let hl = null, current = frame();
    const bundle = MD.map.attachDeckOverlay(map, mount, () => (hl ? hl.under().concat(current.layers, hl.over()) : current.layers));
    // Highlight (js/map-highlight.js): the switch and the search box, over the places reached so far.
    hl = MCT.mapHighlight.attach(map, { controls: document.getElementById("mv-controls"), toggle: true, search: true, labels, dropUp: true,
      sync: () => bundle.syncDeck(), dots: () => [...current.reached.values()].filter(d => d.pos[0] != null).map(d => ({ lat: d.pos[1], lon: d.pos[0], r: C.originRadius(d.n), text: d.text })) });
    // The count goes on the bar's second row, right of the highlight tools, where its full text fits (20 Dec 2026: in
    // its 165 px box on the first row it was cut off at the bar's right edge).
    document.querySelector("#mv-controls .mh-tools").appendChild(document.getElementById("mv-count"));
    MD.map.installParchmentFit(map, mount, {
      latSouth: -57, latNorth: 69, centerLng: 0, worldBounds: world, panBounds: world,
      panViscosity: 1, alwaysPannable: false, snapBackAtMin: true, minZoomBelowFit: 0, titleEl: null, controlsEl: null
    });
    addEventListener("resize", () => { sizeMap(); map.invalidateSize({ pan: false }); });
    addEventListener("pagehide", () => bundle.deck.finalize());

    // ---------- Controls ----------
    const slider = document.getElementById("mv-slider"), speedEl = document.getElementById("mv-speed"), playBtn = document.getElementById("mv-play");
    slider.min = Y0; slider.max = Y1; slider.value = Y0;
    speedEl.min = S.MOVES_SPEED_MIN; speedEl.max = S.MOVES_SPEED_MAX; speedEl.step = S.MOVES_SPEED_STEP; speedEl.value = speed;
    const showSpeed = () => { document.getElementById("mv-speed-display").textContent = speed.toFixed(1) + " yrs/s"; };
    showSpeed();
    function render() {
      current = frame();
      slider.value = t;
      document.getElementById("mv-year").textContent = Math.floor(t);
      const cum = dated.filter(m => m.year <= t).length, cumChanged = moves.filter(m => m.year <= t).length;
      document.getElementById("mv-count").textContent = P.plural(current.active.length, "arc") + " now · " + P.fmtInt(cum) + " career moves so far, " + P.fmtInt(cumChanged) + " changed place";
      bundle.syncDeck();
    }
    function tick(now) {
      if (!playing) return;
      const dt = last ? (now - last) / 1000 : 0; last = now;
      t += dt * speed;
      if (t > Y1) t = Y0;                       // loop
      render();
      raf = requestAnimationFrame(tick);
    }
    function play() { playing = true; last = 0; playBtn.innerHTML = "&#9208;"; raf = requestAnimationFrame(tick); }
    function pause() { playing = false; cancelAnimationFrame(raf); playBtn.innerHTML = "&#9654;"; }
    playBtn.onclick = () => (playing ? pause() : play());
    slider.addEventListener("input", () => { pause(); t = +slider.value; render(); });
    speedEl.addEventListener("input", () => { speed = +speedEl.value; showSpeed(); });
    map.on("zoomend", () => { current = frame(); bundle.syncDeck(); });

    // ---------- Text ----------
    const people = new Set(D.moves.map(m => m.pid)).size, LV = D.live;
    document.getElementById("mv-status").textContent = P.plural(LV.map_people, "person", "people") + " shown, including Hurd, Meyer and Whitehorn: " +
      P.fmtInt(LV.map_moves) + " career moves (new positions) by " + P.plural(people, "person", "people") + ", of which " + P.fmtInt(LV.map_moves_changed) + " changed place, " +
      Y0 + "–" + (Y1 - S.MOVE_VISIBLE_YEARS) + ". Each arc shows for " + P.plural(S.MOVE_VISIBLE_YEARS, "year") + " from the year of the new position. " +
      P.plural(multiArc, "move") + " leave or reach a step recorded at several places: an arc is drawn for each pair, but the move counts once. " +
      P.plural(dated.length - moves.length, "dated move") + " stayed at the same site, city or region, or went to or from a step that cannot be placed: counted, no arc. " +
      P.plural(LV.map_moves - dated.length, "undated move") + " are counted but not placed in time (" + P.plural(LV.map_country_only, "step") + " are recorded only as a country: counted, never placed).";
    MCT.addCountryNote(map)(MCT.countryNote(D.live.map_country_only, false));
    document.getElementById("mv-legend").innerHTML =
      "<p><b>Arc</b>: one career move that changed place, from the site or place of the previous position to the new one, shown for " + P.plural(S.MOVE_VISIBLE_YEARS, "year") + " from the year of the new position. Arcs leaving far-Pacific and South Asian places follow the flat map rather than a great circle, which would loop over the pole.</p>" +
      "<p><b>Dot</b>: a site or place reached by a move; it stays once reached and grows with the arrivals there so far.</p>" +
      '<p class="legend-note">A career move is every new position after a person\u2019s first, a promotion at the same institution or a post taken while another is held included; birth and medical degree are not positions. Only a move to a different site, city or region draws an arc (two Hopkins buildings are two sites). A post is placed at its exact site where the Institution Locations sheet gives one for its years, otherwise at its city. A step recorded only as a country is never placed. Arcs have no arrowheads; direction is from the earlier position to the later.</p>';
    const legend = document.querySelector("#mv-wrap .map-legend");
    document.getElementById("mv-legend-collapse").onclick = () => { legend.dataset.open = legend.dataset.open === "true" ? "false" : "true"; };
    render();

    MCT.onShow = MCT.onShow || {};
    MCT.onShow.moves = () => { sizeMap(); map.invalidateSize({ pan: false }); dispatchEvent(new Event("resize")); };
    MCT.onHide = MCT.onHide || {};
    MCT.onHide.moves = pause;
    MCT._mv = { map: () => map, deck: () => bundle.deck, state: () => ({ t, playing, active: current.active.length }) };   // debug handle for headless checks
  }

  MCT.registerTab("moves", init);
})(window);
