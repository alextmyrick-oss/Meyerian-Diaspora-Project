/* career-map.js: the Career Paths tab. One person's career on the parchment map:
   - dashed path (trace colours) joining DATED, mappable steps in date order (start year, then step number);
   - city steps as pie dots (js/markers.js), one slice per colour group; a birth (star) or degree (diamond)
     step at a city takes the centre;
   - region, country and area steps as outlines in the step's colour (never points);
   - undated steps drawn at their places but not joined; unmappable steps never drawn, only counted;
   - timeline (right drawer), search, play.
   Comparison (Alex, 2026-10-17; design C 2026-10-20): "People on the map" at the top of the left panel lists the people
   shown (up to MCT.STYLE.COMPARE_MAX, 12), each removable, with "Add a person" below; the hash holds every id
   (#paths/00327,00049). Each person is drawn in their own colour: small solid dots at cities, small stars and diamonds
   for birth and degree, thin unfilled outlines at regions, countries and areas, and their dashed line; people at one place
   sit side by side, slightly offset. "Show sectors" (off at first) turns each dot into a small sector pie edged in the
   person's colour. The legend lists the people and the sectors (hover or click either to pick it out). No overlap rings on
   the map: "Where they crossed paths" lists every overlap (same institution and years; same city and years; same city at
   any time); hovering an entry rings the place, clicking centres the map there and holds the ring. The timeline merges
   everyone's steps in date order; Play steps through the years together, at a chosen speed.
   Comparison fixes (Alex, 2026-10-23): "Where they crossed paths" lists one line per place (each person there with
   their years), strongest level first, "same city, any time" collapsed; a held line is released by clicking it again,
   "x clear", Escape or a click on empty map. A sector clicked in the comparison's Sectors section filters the map: only
   posts in that sector, and path segments touching them, are drawn; a line over the map counts them ("Show all" or
   Escape restores). People on the map stays at the top of the left panel; the sectors have their own section.
   Timeline and map (2026-10-20): hovering a timeline row rings that step's marker and dims the rest; clicking a row
   centres the map on it and holds the ring until another row is clicked or Escape.
   Undated steps (2026-10-20) are shown only with the slider at its end (the whole career): they have no year, so an
   earlier position leaves them out.
   Visual values come from MCT.STYLE (js/style.js), several of them provisional.
   Map rules: one world, parchment fit, deck zoom = Leaflet zoom - 1 (attachDeckOverlay), picking via
   deck.pickObject from Leaflet mouse events, init on first open, resize on every show, finalize on teardown. */
(function (window) {
  "use strict";
  const MCT = window.MCT, P = MD.plot, C = MD.palette, S = MCT.STYLE, MK = MCT.cityMarkers;
  const esc = t => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const rgb = (h, a) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a == null ? 255 : a];
  const yearsText = s => !s.dated ? "Undated" : (s.end == null ? s.start + "–?" : s.end === s.start ? String(s.start) : s.start + "–" + s.end);

  let leafletMap = null, deckBundle = null, labels = null, hl = null;

  function init(D) {
    const outlinesReady = fetch("data/outlines.geojson?v=" + MCT.ASSET_V).then(r => r.json());
    // Institution groups for same-institution overlaps (Alex, 2026-10-25; scripts/build_institution_groups.py): per city,
    // alternate names and the departments' immediate parents. Names in the data are unchanged.
    const groupsAt = new Map();
    const groupsReady = fetch("data/institution_groups.json?v=" + MCT.ASSET_V).then(r => r.json())
      .then(g => g.places.forEach(p => groupsAt.set(p.lat + "," + p.lon, p)));
    const stepsBy = new Map();
    D.steps.forEach(s => { if (!stepsBy.has(s.pid)) stepsBy.set(s.pid, []); stepsBy.get(s.pid).push(s); });
    const peopleSorted = D.people.slice().sort((a, b) => a.name.localeCompare(b.name));
    const colourOf = s => s.post ? D.colours.get(s.colour_group) : S.NEUTRAL_COLOUR;
    let geoByPlace = new Map();

    const st = { pid: null, steps: [], path: [], segs: [], k: 0, playing: false, timer: null, locs: [], rings: [], outlines: [],
                 // comparison
                 pids: [], slots: new Map(), auto: false, multi: false, people: [], year: null, yMin: null, yMax: null,
                 tlFilter: "", levels: new Set([0, 1, 2]), ovPlaces: [], crossings: [], showSectors: false, filter: null, started: false };
    const personColour = pid => S.PERSON_COLOURS[st.slots.get(pid)];
    const nameOf = pid => D.byPid.get(pid).name;
    const LEVEL_TEXT = ["Same institution, same years", "Same city, same years", "Same city, any time"];

    // ---------- Map ----------
    const panel = document.getElementById("cp-panel");
    const DRAWER_W = 380;
    function sizeMap() {
      const h = Math.max(600, innerHeight - Math.max(0, panel.getBoundingClientRect().top) - 12);
      document.documentElement.style.setProperty("--map-h", h + "px");
    }
    sizeMap();
    const mount = document.getElementById("cp-mount");
    const drawer = document.getElementById("cp-drawer"), controls = document.getElementById("cp-controls");
    const hideBtn = document.getElementById("cp-dw-hide"), showTab = document.getElementById("cp-dw-show");
    // Kit pattern: squeeze the map for a right drawer. w = the drawer's width, 0 when it is hidden.
    function placeDrawer(w) {
      mount.style.right = w + "px";
      controls.style.right = (w + 10) + "px";
    }
    drawer.style.right = "0px";
    placeDrawer(DRAWER_W);
    leafletMap = MD.map.createLeafletMap("cp-mount", {
      center: [30, 0], zoom: 2, worldCopyJump: false, maxBounds: L.latLngBounds([[-60, -180], [78, 180]]), maxBoundsViscosity: 0,
      zoomSnap: 0, zoomDelta: 0.5, wheelPxPerZoomLevel: 80, wheelDebounceTime: 20, scrollWheelZoom: true, trackResize: false
    });
    MCT.trackMapSize(leafletMap);   // keep Leaflet's size in step with its box (js/map-size.js)
    MD.map.addPositronTiles(leafletMap, { noWrap: true, style: MCT.mapLabels.basemap() });   // no names: the map draws its own
    MD.map.addFullscreenControl(leafletMap, document.getElementById("cp-wrap"));
    // Place names (js/map-labels.js): only the cities on the map, for the person or people shown, up to the current step.
    labels = MCT.mapLabels.attach(leafletMap, { radius: () => (st.multi ? 2 * S.COMPARE_DOT_RADIUS_PX : 2 * S.PIE_RADIUS_PX) });   // single: room for the step count
    MD.map.addCountryBorders(leafletMap, { url: "kit/data/ne_110m_admin_0_boundary_lines_land.geojson" });
    // Overlay inside the mount, so deck and Leaflet share one box when the drawer squeezes the map.
    deckBundle = MD.map.attachDeckOverlay(leafletMap, mount, layers);
    // Highlight (js/map-highlight.js): the switch and the search box, over the person's or people's city dots.
    const cityOf = place => { const pl = D.places.get(place); return pl && pl.city ? pl.city : null; };
    hl = MCT.mapHighlight.attach(leafletMap, { controls: controls, toggle: true, search: true, labels, dropUp: true, sync: () => deckBundle.syncDeck(),
      dots: () => st.locs.map(L => ({ lat: L.pos[1], lon: L.pos[0], r: st.multi ? S.COMPARE_DOT_RADIUS_PX : S.PIE_RADIUS_PX, text: cityOf(L.steps[0].mapped_place) })) });
    MD.map.installParchmentFit(leafletMap, mount, {
      latSouth: -57, latNorth: 69, centerLng: 0,
      worldBounds: L.latLngBounds([[-60, -180], [78, 180]]), panBounds: L.latLngBounds([[-90, -540], [90, 540]]),
      panViscosity: 0, alwaysPannable: true, minZoomBelowFit: 1, titleEl: null, controlsEl: null,
      parseHash: () => (st.pid ? true : null)      // a person's view is set: the world re-fit on resize is skipped
    });
    addEventListener("resize", () => { sizeMap(); leafletMap.invalidateSize({ pan: false }); setTimeout(zoomToPerson, 80); });
    addEventListener("pagehide", () => { if (deckBundle) deckBundle.deck.finalize(); });

    // ---------- Timeline drawer: hide and show (Alex, 2026-10-16) ----------
    // Open by default. Hiding it widens the map to the right edge; a tab there reopens it. The map keeps its
    // centre and zoom across the change: Leaflet and deck are re-measured, nothing is re-fitted.
    function setDrawer(open) {
      const centre = leafletMap.getCenter(), zoom = leafletMap.getZoom();
      drawer.hidden = !open; showTab.hidden = open;
      hideBtn.setAttribute("aria-expanded", String(open)); showTab.setAttribute("aria-expanded", String(open));
      placeDrawer(open ? DRAWER_W : 0);
      leafletMap.invalidateSize({ pan: false });
      leafletMap.setView(centre, zoom, { animate: false });
      deckBundle.syncDeck();
      (open ? hideBtn : showTab).focus();
    }
    hideBtn.addEventListener("click", () => setDrawer(false));
    showTab.addEventListener("click", () => setDrawer(true));

    // ---------- Markers ----------
    // Steps reached so far: every undated step, and dated steps up to the current path index.
    // Undated steps only with the slider at its end (Alex, 2026-10-20: the map is redrawn for the slider position, and
    // an undated step has no position in time).
    const atEnd = () => (st.multi ? st.year >= st.yMax : st.k >= st.path.length - 1);
    // Comparison sector filter (Alex, 2026-10-23): a post is in the sector when the sector is among its colour groups (every
    // sector it lists, not only the one that colours it).
    const inFilter = s => s.post && s.groups.includes(st.filter);
    function visibleSteps() {
      const end = atEnd();
      if (st.multi) return st.steps.filter(s => s.placed && (s.dated ? s.start <= st.year : end) && (!st.filter || inFilter(s)));
      const reached = new Set(st.path.slice(0, st.k + 1).flatMap(n => n.rows.map(s => s.step)));
      return st.steps.filter(s => s.placed && (s.dated ? reached.has(s.step) : end));
    }
    function buildMarkers() {
      if (st.multi) { buildMarkersMulti(); return; }
      const vis = visibleSteps();
      const cityRows = [], seenOutline = new Set();
      st.outlines = [];
      // While a sector is highlighted, a place with a post in it is drawn in that sector's colour alone: one solid
      // dot, ring or outline, without the faded slices, arcs or outlines of its other steps (Alex, 2026-10-16).
      const litPlaces = new Set(vis.filter(s => !MK.isFaded(drawKey(s))).map(s => s.mapped_place));
      vis.forEach(s => {
        if (s.precision !== "City") {
          if (hiGroup() && litPlaces.has(s.mapped_place) && MK.isFaded(drawKey(s))) return;
          const key = s.mapped_place + "|" + drawKey(s);
          if (seenOutline.has(key) || !geoByPlace.has(s.mapped_place)) return;
          seenOutline.add(key);
          st.outlines.push({ type: "Feature", geometry: geoByPlace.get(s.mapped_place).geometry,
                             properties: { place: s.mapped_place, colour: drawKey(s) } });
          return;
        }
        cityRows.push(s);
      });
      st.locs = MCT.cityMarkers.locations(cityRows, drawKey, st.multi);
      // Rings at region, country and area places: where the path meets them (reached dated steps, in path order),
      // and for undated steps there, drawn but not joined, as undated city steps are (Alex, 2026-10-16).
      const areaVis = vis.filter(s => s.precision !== "City");
      const onPath = st.multi
        ? areaVis.filter(s => s.dated).sort((a, b) => a.start - b.start || a.step - b.step)
        : st.path.slice(0, st.k + 1).flatMap(n => n.rows).filter(s => s.precision !== "City");
      st.rings = MCT.cityMarkers.rings(onPath.concat(areaVis.filter(s => !s.dated)), areaVis, drawKey);
      if (hiSector()) soloSlices(st.locs, st.rings);
    }
    // While a sector is picked out, a place with a step in it shows that sector alone (no faded slices or arcs). The birth
    // star and degree diamond stay, faded (Alex, 2026-10-20: they used to disappear).
    function soloSlices(locs, rings) {
      const solo = cs => (cs.some(c => !MK.isFaded(c)) ? cs.filter(c => !MK.isFaded(c)) : cs);
      locs.forEach(L => { if (L.order.some(c => !MK.isFaded(c))) L.order = solo(L.order); });
      rings.forEach(R => { R.colours = solo(R.colours); });
    }
    // Comparison markers, design C (Alex, 2026-10-20). Per person: a small dot at each city with posts (a small sector pie
    // with "Show sectors"); the birth star and degree diamond small, in the person's colour, just left of their dot where
    // the city also has posts; a thin unfilled outline at each region, country or area, and a small hollow ring where their
    // line reaches it. No count badges. Each person's marks at one place form a unit (shapes, then dot); the units sit side
    // by side in the order the people were added, neighbouring dots COMPARE_OFFSET_PX apart (they overlap slightly), and the
    // group is centred on its dots, so a person alone at a place has their dot on the place itself.
    function buildMarkersMulti() {
      const vis = visibleSteps(), R = S.COMPARE_DOT_RADIUS_PX, SH = S.COMPARE_SHAPE_PX, D = MK.ringBox().D;
      // With Show sectors each pie carries its edge, so the units widen by it and neighbours overlap no more than dots do.
      const RD = R + (st.showSectors ? S.COMPARE_EDGE_PX : 0);
      st.locs = []; st.rings = []; st.outlines = [];
      st.people.forEach(Pp => {
        const mine = vis.filter(s => s.pid === Pp.pid), outl = new Map();
        mine.forEach(s => {
          if (s.precision === "City" || !geoByPlace.has(s.mapped_place)) return;
          outl.set(s.mapped_place, !!outl.get(s.mapped_place) || !MK.isFaded(drawKey(s)));
        });
        outl.forEach((lit, place) => st.outlines.push({ type: "Feature", geometry: geoByPlace.get(place).geometry, properties: { place, pid: Pp.pid, lit } }));
        const locs = MK.locations(mine.filter(s => s.precision === "City"), drawKey);
        locs.forEach(L => {
          L.pid = Pp.pid; L.baseKey = L.key; L.key = L.key + "|" + Pp.pid;
          L.shapeFaded = !!hiCur() && personFaded(Pp.pid) || !!hiSector();
          const sw = L.kinds.length * SH, dot = L.order.length > 0;
          L.W = (dot ? 2 * RD : 0) + (sw ? sw + (dot ? 1.5 : 0) : 0);
          L.anchorIn = dot ? L.W / 2 - RD : 0;          // the dot's centre (or the shapes', with no dot) from the unit's centre
          L.shapeIn = -L.W / 2 + sw / 2;
        });
        const areaVis = mine.filter(s => s.precision !== "City");
        const onPath = areaVis.filter(s => s.dated).sort((a, b) => a.start - b.start || a.step - b.step);
        const rs = MK.rings(onPath.concat(areaVis.filter(s => !s.dated)), areaVis, drawKey);
        rs.forEach(X => { X.pid = Pp.pid; X.baseKey = X.key; X.key = X.key + "|" + Pp.pid; X.W = D; X.anchorIn = 0; X.shapeIn = 0; });
        st.locs.push(...locs); st.rings.push(...rs);
      });
      if (hiSector()) soloSlices(st.locs, st.rings);
      st.locs.forEach(L => { L.lit = L.order.some(c => !MK.isFaded(c)); });
      st.rings.forEach(X => { X.lit = X.colours.some(c => !MK.isFaded(c)); });
      const order = new Map(st.pids.map((p, i) => [p, i])), OV = 2 * R - S.COMPARE_OFFSET_PX;
      const spread = list => {
        const by = new Map();
        list.forEach(x => { if (!by.has(x.baseKey)) by.set(x.baseKey, []); by.get(x.baseKey).push(x); });
        by.forEach(xs => {
          xs.sort((a, b) => order.get(a.pid) - order.get(b.pid));
          let c = 0;
          xs.forEach((x, i) => { if (i) c += xs[i - 1].W / 2 + x.W / 2 - OV; x.ux = c; });
          const last = xs[xs.length - 1], shift = (xs[0].ux + xs[0].anchorIn + last.ux + last.anchorIn) / 2;
          xs.forEach(x => { x.ux -= shift; x.dx = x.ux + x.anchorIn; x.sdx = x.ux + x.shapeIn; x.n = xs.length; });
        });
      };
      spread(st.locs); spread(st.rings);
    }
    function layers() {
      labels.set(st.pid ? MCT.mapLabels.fromRows(st.locs.flatMap(L => L.steps), D, { weight: "rows" }) : []);
      if (!st.pid) return [];
      const base = st.multi ? multiLayers() : singleLayers();
      const f = st.focus && focusLayer();
      const out = f ? base.map(l => l.clone({ opacity: (l.props.opacity == null ? 1 : l.props.opacity) * S.FOCUS_DIM })).concat([f]) : base;
      return hl ? hl.under().concat(out, hl.over()) : out;
    }
    function singleLayers() {
      return [
        new deck.GeoJsonLayer({ id: "cp-outlines", data: st.outlines, pickable: true, stroked: true, filled: true,
          getFillColor: f => rgb(MK.paintOf(f.properties.colour), Math.round(S.OUTLINE_FILL_ALPHA * fadeOf(f.properties.colour))),
          getLineColor: f => rgb(MK.paintOf(f.properties.colour), Math.round(255 * fadeOf(f.properties.colour))),
          getLineWidth: S.OUTLINE_WIDTH_PX, lineWidthUnits: "pixels",
          updateTriggers: { getFillColor: [st.k, hiKey()], getLineColor: [st.k, hiKey()] },
          parameters: { depthTest: false } }),
        // Path: segments built once per person (js/paths.js), shown up to the current step.
        ...MCT.paths.layers(st.segs, st.k, leafletMap.getZoom() - 1, { id: "cp-path" }),
        ...MK.ringLayers(st.rings, { id: "cp" }),
        ...MK.layers(st.locs, { id: "cp", active: !!hiGroup() })
      ];
    }

    // ---------- Tooltip: every step of this person at the hovered place ----------
    const tip = document.getElementById("cp-tip");
    function tipFor(stepsHere) {
      const place = D.places.get(stepsHere[0].mapped_place);
      // Comparison: at most 10 step lines (the pinned card lists them all), then the overlaps here.
      const sorted = stepsHere.slice().sort((a, b) => (a.dated ? a.start : 1e9) - (b.dated ? b.start : 1e9) || a.step - b.step);
      const cap = st.multi ? 10 : Infinity, more = sorted.length - cap;
      return "<b>" + esc(MCT.siteLabel(stepsHere[0], D.places, "tip")) + "</b><br>" + sorted.slice(0, cap)
        .map(s => (st.multi ? '<span class="cp-tip-pip" style="background:' + personColour(s.pid) + '"></span>' + esc(nameOf(s.pid)) + ": " : "") +
                  esc(yearsText(s)) + " · " + esc([s.title, s.institution].filter(Boolean).join(", ")) + " · " +
                  esc(s.post ? s.colour_group : s.stage)).join("<br>") +
        (more > 0 ? "<br><i>and " + P.plural(more, "more step") + " — click for the full list</i>" : "") +
        (st.multi ? ovTipLines(stepsHere[0].clat + "," + stepsHere[0].clon, 6) : "");
    }
    // A comparison draws each person's dot separately; hover and the pinned card list everyone's steps at that place.
    function stepsAt(obj) {
      if (!st.multi || !obj.baseKey) return obj.steps;
      const seen = new Set();
      return st.locs.concat(st.rings).filter(x => x.baseKey === obj.baseKey).flatMap(x => x.steps)
        .filter(s => { const k = s.pid + "|" + s.step; if (seen.has(k)) return false; seen.add(k); return true; });
    }
    // Everything under the pointer; a city marker wins over a path segment, which wins over an outline.
    function pickAt(pt) {
      const all = deckBundle.deck.pickMultipleObjects({ x: pt.x, y: pt.y, radius: 6, depth: 10 }).filter(o => o.object);
      return all.find(o => o.object.steps) || all.find(o => o.object.ov) || all.find(o => o.object.path && o.object.b) || all.find(o => o.object.properties) || null;
    }
    leafletMap.on("mousemove", e => {
      const o = pickAt(e.containerPoint);
      if (!o) { tip.hidden = true; return; }
      const obj = o.object;
      if (obj.ov) { tip.innerHTML = "<b>" + esc(MCT.placeLabel(D.places.get(obj.place)).full) + "</b>" + ovTipLines(obj.key, 8); }
      else if (obj.path && obj.b) { tip.innerHTML = (st.multi ? "<b>" + esc(nameOf(obj.b.pid)) + "</b><br>" : "") + MCT.paths.tipHtml(obj, D); }
      else {
        const here = obj.steps ? stepsAt(obj) : visibleSteps().filter(s => s.mapped_place === obj.properties.place);
        if (!here.length) { tip.hidden = true; return; }
        tip.innerHTML = tipFor(here);
      }
      tip.style.left = (e.containerPoint.x + 14) + "px"; tip.style.top = (e.containerPoint.y + 14) + "px"; tip.hidden = false;
    });
    leafletMap.on("mouseout", () => { tip.hidden = true; });

    // ---------- Pinned card: click a city marker or path-endpoint ring to list this person's steps there, in date order ----------
    // Same marker again, Escape, or a click on the map away from any marker closes it; another marker switches.
    const card = document.getElementById("cp-card");
    L.DomEvent.disableClickPropagation(card); L.DomEvent.disableScrollPropagation(card);
    let pinned = null;
    function placeCard() {
      if (!pinned) return;
      const pt = leafletMap.latLngToContainerPoint([pinned.pos[1], pinned.pos[0]]);
      const R = S.PIE_RADIUS_PX, w = card.offsetWidth, h = card.offsetHeight, mw = mount.clientWidth, mh = mount.clientHeight;
      let x = pt.x + R + 10, y = pt.y - 12;
      if (x + w > mw - 8) x = pt.x - R - 10 - w;
      y = Math.max(8, Math.min(mh - h - 8, y));
      card.style.left = Math.max(8, x) + "px"; card.style.top = y + "px";
    }
    function pin(Lc) {
      pinned = Lc;
      const stepsHere = stepsAt(Lc);
      const s0 = stepsHere[0], place = D.places.get(s0.mapped_place), lab = MCT.placeLabel(place);
      const groups = [];
      stepsHere.slice().sort((a, b) => (a.dated ? a.start : 1e9) - (b.dated ? b.start : 1e9) || a.step - b.step)
        .forEach(s => { if (!groups.some(g => g.orig_step === s.orig_step && g.pid === s.pid)) groups.push(s); });
      const ovKey = s0.clat + "," + s0.clon;     // overlaps are matched by city, not by site
      card.innerHTML = '<div class="corner-icons"><button class="close-btn" aria-label="Close">&times;</button></div>' +
        '<div class="anchor singleton">' + esc(s0.site || place.city || place.name) + '</div>' +
        '<div class="place-line">' + esc(lab.full) + " · " + P.plural(groups.length, "step") + "</div>" +
        '<div class="meta-grid">' + groups.map(s =>
          '<span class="k">' + esc(yearsText(s)) + '</span><span class="v series-mark" style="--mark:' + MK.hexOf(drawKey(s)) + '" data-tooltip="' +
          esc(s.post ? s.sectors.join("; ") + " (colour = first sector by priority)" : s.stage) + '">' +
          (st.multi ? '<span class="cp-tip-pip" style="background:' + personColour(s.pid) + '"></span>' + esc(nameOf(s.pid)) + ": " : "") +
          esc([s.title, s.institution].filter(Boolean).join(", ") || s.stage) + "</span>").join("") + "</div>" +
        (st.multi && ovLinesAt(ovKey).length ? '<div class="cp-ov-card"><div class="cp-ov-head">Overlaps here</div>' + ovLinesAt(ovKey).map(t => "<p>" + t + "</p>").join("") + "</div>" : "");
      card.querySelector(".close-btn").onclick = unpin;
      card.style.display = "block"; tip.hidden = true;
      placeCard();
    }
    function unpin() { pinned = null; card.style.display = "none"; }
    leafletMap.on("click", e => {
      const o = pickAt(e.containerPoint);
      // An overlap ring opens the card of the city inside it.
      const Lc = o && o.object.steps ? o.object : o && o.object.ov ? st.locs.find(l => (l.baseKey || l.key) === o.object.key) || null : null;
      if (!Lc) { unpin(); if (st.focus && st.focus.x != null) releaseCross(); return; }
      const same = pinned && (pinned.baseKey || pinned.key) === (Lc.baseKey || Lc.key);
      if (same) unpin(); else pin(Lc);
    });
    leafletMap.on("move zoom resize", placeCard);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && pinned) unpin(); });

    // ---------- Legend highlighting (Alex, 2026-10-16) ----------
    // Hover a sector entry to pick it out; click to hold it. Steps drawn in the sector's colour stay lit; every
    // other slice, dot, ring, outline, shape and timeline row turns grey at MCT.cityMarkers.FADE (about 10%).
    // The path stays as it is. (One-sector mode was tried here and removed, 2026-10-16; it stays on the Overview donut.)
    // Values: one person, a sector name; a comparison, "p:<pid>" (a person) or "g:<sector>" (a sector).
    const hi = { hover: null, held: null };
    const hiCur = () => hi.hover || hi.held;
    const hiGroup = hiCur;
    const hiKey = () => hiCur() || "";
    const hiPerson = () => { const h = hiCur(); return st.multi && h && h.startsWith("p:") ? h.slice(2) : null; };
    const hiSector = () => { const h = hiCur(); if (!h) return null; return st.multi ? (h.startsWith("g:") ? h.slice(2) : null) : h; };
    const personFaded = pid => { const p = hiPerson(); return !!p && p !== pid; };
    // Drawing colour key for a step: its colour, or "~colour" when faded. Sector colour for a post; for birth and degree,
    // the neutral grey (one person) or the person's colour (a comparison).
    function drawKey(s) {
      const g = hiSector();
      const base = s.post ? colourOf(s) : st.multi ? personColour(s.pid) : S.NEUTRAL_COLOUR;
      const faded = (g && !(s.post && s.colour_group === g)) || (st.multi && personFaded(s.pid));
      return faded ? MK.fadeKey(base) : base;
    }
    const personRgb = pid => { const c = rgb(personColour(pid)); return personFaded(pid) ? [c[0], c[1], c[2], Math.round(255 * MK.FADE)] : c; };
    const fadeOf = key => (MK.isFaded(key) ? MK.FADE : 1);
    const FADED_ROW = "opacity:" + MK.FADE + ";filter:grayscale(1)";
    function applyHi() {
      document.querySelectorAll("#cp-legend .row[data-g], #cp-legend .row[data-p]").forEach(r => r.classList.toggle("is-active", rowKey(r) === hi.held));
      // Shown whenever a sector is held. Its space is always kept, so the list does not jump under the pointer
      // when it appears (a jump put the next entry under the pointer, and its hover replaced the held sector).
      document.getElementById("cp-show-all").style.visibility = hi.held ? "visible" : "hidden";
      document.getElementById("cp-show-all").textContent = st.multi ? "Show all" : "Show all sectors";
      // Under the list: a held sector with no mapped post drawn in its colour for this person.
      const note = document.getElementById("cp-none-note"), p = st.pid && D.byPid.get(st.pid);
      const own = hi.held && !st.multi ? st.steps.filter(s => s.post && s.colour_group === hi.held) : [];
      note.hidden = st.multi || !hi.held || own.some(s => s.placed);
      if (!note.hidden) note.textContent = own.length ? p.name + "\u2019s posts in this sector are recorded only as a country or at places that cannot be mapped."
                                                      : p.name + " has no posts in this sector.";
      buildMarkers(); renderTimeline(); markTimeline();
      deckBundle.syncDeck();
    }
    const legendEl = document.getElementById("cp-legend");
    // After a click or Escape, the entry under the pointer stops previewing until the pointer moves to another
    // entry or leaves the list, so a click shows its result at once (releasing a held sector, the hover preview
    // used to keep it lit until the mouse moved away).
    let quiet = null;
    // A legend row's highlight value: a sector (one person), or "p:<pid>" / "g:<sector>" (a comparison).
    const rowKey = r => (r.dataset.p ? "p:" + r.dataset.p : st.multi ? "g:" + r.dataset.g : r.dataset.g);
    const ROWS = ".row[data-g], .row[data-p]";
    legendEl.addEventListener("mouseover", e => {
      const r = e.target.closest(ROWS), g = r ? rowKey(r) : null;
      if (g !== null && g === quiet) return;
      quiet = null;
      if (g !== hi.hover) { hi.hover = g; applyHi(); }
    });
    legendEl.addEventListener("mouseleave", () => { quiet = null; if (hi.hover) { hi.hover = null; applyHi(); } });
    legendEl.addEventListener("click", e => {
      const r = e.target.closest(ROWS); if (!r) return;
      const k = rowKey(r);
      quiet = k; hi.hover = null;
      hi.held = hi.held === k ? null : k; applyHi();
    });
    legendEl.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.closest(ROWS)) { e.preventDefault(); e.target.click(); } });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && (hi.held || hi.hover)) { quiet = hi.hover; hi.hover = null; hi.held = null; applyHi(); }
    });
    function releaseHi() { hi.hover = null; hi.held = null; }
    document.getElementById("cp-show-all").addEventListener("click", () => { hi.hover = null; hi.held = null; applyHi(); });

    // ---------- Legend ----------
    function renderLegend() {
      if (st.multi) { renderLegendMulti(); return; }
      // All colour groups in priority order; this person's in full colour, the rest faded. Explanations wrap.
      const has = new Set(st.steps.filter(s => s.post && s.placed).map(s => s.colour_group));
      // Shape key, matching the map and the timeline swatches; faded when this person has no such step.
      const KEY_GREY = "#8a8780";
      const hasShape = {
        circle: st.steps.some(s => s.post && s.placed && s.precision === "City"),
        ring: st.steps.some(s => s.post && s.placed && s.precision !== "City"),
        Birth: st.steps.some(s => s.stage === "Birth" && s.placed),
        "Medical degree": st.steps.some(s => s.stage === "Medical degree" && s.placed),
        dash: st.steps.some(s => !s.placed)
      };
      const shapeRow = (k, label) => '<div class="row' + (hasShape[k] ? "" : " is-dim") + '">' + MCT.cityMarkers.swatchSvg(k, KEY_GREY, 12) +
        '<span class="lbl">' + label + "</span></div>";
      // Every sector entry is clickable, faded or not (Alex, 2026-10-16); a faded one lights nothing on the map.
      const row = (pip, label, on, g) => '<div class="row' + (on ? "" : " is-dim") + '"' + (g ? ' data-g="' + esc(g) + '" role="button" tabindex="0"' : "") +
        '><span class="pip" style="background:' + pip + '"></span><span class="lbl">' + label + "</span></div>";
      document.getElementById("cp-legend").innerHTML =
        D.priority.map(g => row(D.colours.get(g), esc(g), has.has(g), g)).join("") +
        '<p class="cp-note" id="cp-none-note" hidden></p>' +          // right under the sectors (applyHi)
        shapeRow("circle", "City post (filled circle)") +
        shapeRow("ring", "Region, country or area post (hollow ring)") + shapeRow("Birth", "Birth (star)") +
        shapeRow("Medical degree", "Medical degree (diamond)") + shapeRow("dash", "Not mappable, not drawn (dash)");
      document.getElementById("cp-legend-notes").innerHTML = [
        "Faded: sectors this person has no mapped post in, and shapes they have no step of. Hover a sector to pick it out on the map and in the timeline (everything else turns grey); click to hold it (click again or press Escape to release).",
        "Colour = first sector by priority.",
        "Pie: one slice per sector at a site or city, earliest first, clockwise from 12 o\u2019clock; the number beside it is the steps there. The birth star and degree diamond are drawn on their own, with nothing behind them: beside the pie, to its left, where the city also has posts.",
        "Exact sites: a city post or medical degree sits at its institution\u2019s building or campus where the Institution Locations sheet gives one for its years (the tooltip names it), otherwise at the city point; so a city can show several dots.",
        "Dashed line: dated steps in date order, drawn only where the place changes; each segment bows to the right of its direction of travel, so a journey there and back shows as two lines. Every new position after the first is a career move, whether or not it changes place; birth and degree are not positions. Hover a segment for which it is.",
        "Outline: a region, country or approximate area.",
        "Play moves through the steps at the speed set beside it. Undated steps appear only with the slider at its end (they have no year). Hover a timeline row to ring its place on the map; click the row to centre the map on it and keep the ring (another row or Escape releases it).",
        "Small hollow ring: a step recorded only to a region, country or area, at the outline\u2019s reference point, in the step\u2019s colour (grey for birth or degree). The dashed line reaches it for a dated step; an undated step\u2019s ring is not joined. Several sectors there: the ring is divided into arcs, one per sector, earliest first, clockwise from 12 o\u2019clock. Hover or click it as you would a city."
      ].map(t => "<p>" + t + "</p>").join("");
    }

    // ---------- Country-level steps (Alex, 2026-10-30): listed, never on the map ----------
    // The timeline marks them; the map carries a small fixed note with how many are not shown.
    function countryNoteOf(g) {
      const c = g.filter(x => x.countryOnly);
      if (!c.length) return "";
      const names = [...new Set(c.map(x => MCT.placeLabel(D.places.get(x.mapped_place), x).tip.replace(/^recorded only as /, "")))].join("; ");
      return ' <span class="cp-country-note">' + (g.some(x => x.placed) ? "also recorded as " + esc(names) + " (not on the map)" : "recorded only as " + esc(names) + "; not on the map") + "</span>";
    }
    const setCountryNote = MCT.addCountryNote(leafletMap);

    // ---------- Timeline (right drawer) ----------
    function renderTimeline() {
      document.getElementById("cp-tl-filter-row").hidden = !st.multi;
      if (!st.pid) { renderEmpty(); return; }
      if (st.multi) { renderTimelineMulti(); return; }
      const p = D.byPid.get(st.pid);
      const groups = [];
      st.steps.forEach(s => { if (s.original) groups.push([s]); else groups[groups.length - 1].push(s); });
      groups.sort((a, b) => (a[0].dated ? a[0].start : 1e9) - (b[0].dated ? b[0].start : 1e9) || a[0].step - b[0].step);
      const pathIndex = new Map(st.path.flatMap((n, i) => n.rows.map(s => [s.step, i])));
      // A birth year with no Birth step (no birthplace recorded): one line at the top, from Personal Information
      // Date_Of_Birth. Not a step: not on the map, not clickable, not counted (Alex, 2026-10-16).
      const dob = p.dob_year != null && !st.steps.some(s => s.stage === "Birth")
        ? '<tr class="cp-dob" data-idx="" data-g=""' + (hiGroup() ? ' style="' + FADED_ROW + '"' : "") + '><td class="dw-name" colspan="2" style="color:var(--tt-txt-mut)">Born ' + p.dob_year +
          " · birthplace not recorded</td></tr>" : "";
      document.getElementById("cp-timeline").innerHTML = dob + groups.map(g => {
        const s = g[0], mapped = g.filter(x => x.placed);
        const where = mapped.length ? mapped.map(x => MCT.siteLabel(x, D.places, "full")).join("; ") : s.place + " (not mappable, not drawn)";
        const cNote = countryNoteOf(g);
        const idx = mapped.map(x => pathIndex.get(x.step)).filter(i => i != null);
        const text = [s.title, s.institution].filter(Boolean).join(", ") || s.stage;
        const key = drawKey(s);
        const sw = '<span style="display:inline-block;vertical-align:-2px;margin-right:6px;line-height:0">' + MK.stepSwatch(g, MK.hexOf(key), 12) + "</span>";
        return '<tr data-idx="' + (idx.length ? Math.max(...idx) : "") + '" data-p="' + s.pid + '" data-step="' + s.step + '" data-g="' + esc(s.post ? s.colour_group : "") + '"' + (idx.length ? ' tabindex="0"' : "") +
          (MK.isFaded(key) ? ' style="' + FADED_ROW + '"' : "") + '><td class="dw-years">' + esc(yearsText(s)) + '</td><td class="dw-name"' +
          (idx.length ? " data-unit" : "") + ">" +
          sw + esc(text) + cNote + "</td></tr>";
      }).join("");
      const undated = groups.filter(g => !g[0].dated).length, unmapped = groups.filter(g => !g.some(x => x.mapped_place)).length;
      const countryOnly = groups.filter(g => g.some(x => x.countryOnly) && !g.some(x => x.placed)).length;
      document.getElementById("cp-dw-name").textContent = p.name;
      document.getElementById("cp-dw-sub").textContent = p.pid + " · " + p.meyer_period + (p.counted ? "" : " · not counted");
      document.getElementById("cp-dw-stats").innerHTML =
        '<span><span class="n">' + groups.length + '</span><span class="k">steps</span></span>' +
        '<span><span class="n">' + st.path.length + '</span><span class="k">on the line</span></span>' +
        '<span><span class="n">' + undated + '</span><span class="k">undated</span></span>' +
        '<span><span class="n">' + unmapped + '</span><span class="k">not mappable</span></span>';
      document.getElementById("cp-title").textContent = p.name + ": career path";
      document.getElementById("cp-status").textContent =
        P.plural(groups.length, "step") + ": " + P.plural(st.path.length, "dated, mappable step") + " joined in date order" +
        (st.path.some(n => n.rows.length > 1) ? " (a step recorded at several places is joined from and to each of them, not between them)" : "") + "; " +
        P.plural(undated, "undated step") + (undated === 1 ? " shown at its place but not joined; " : " shown at their places but not joined; ") + P.plural(unmapped, "step") +
        " at places that cannot be mapped, not drawn; " + P.plural(countryOnly, "step") + " recorded only as a country, listed but not on the map. " +
        movesText(st.pid) +
        (p.counted ? "" : " " + p.name + " is shown and counted on the maps but left out of the charts and statistics.");
      setCountryNote(MCT.countryNote(countryOnly, groups.filter(g => g.some(x => x.countryOnly) && !g.some(x => x.placed)).every(g => g[0].post)));
    }
    function markTimeline() {
      document.querySelectorAll("#cp-timeline tr").forEach(tr => {
        const on = st.multi ? st.playedOnce && tr.dataset.year !== "" && +tr.dataset.year === st.year
                            : st.playedOnce && tr.dataset.idx !== "" && +tr.dataset.idx === st.k;
        tr.querySelector(".dw-name").classList.toggle("dw-name-highlighted", on);
      });
      markFocus();
      const hl = document.querySelector("#cp-timeline .dw-name-highlighted");
      if (hl) hl.scrollIntoView({ block: "nearest" });
    }

    // ---------- Step position, play ----------
    const slider = document.getElementById("cp-slider");
    function setK(k) {
      if (st.multi) { setYear(k); return; }
      st.k = Math.max(0, Math.min(st.path.length - 1, k));
      slider.value = st.k;
      const cur = st.path[st.k];
      document.getElementById("cp-year").textContent = cur ? cur.start : "—";
      document.getElementById("cp-count").textContent = st.path.length ? (st.k + 1) + " / " + st.path.length : "no dated steps";
      buildMarkers(); markTimeline(); deckBundle.syncDeck();
      if (pinned) { const again = st.locs.concat(st.rings).find(l => l.key === pinned.key); again ? pin(again) : unpin(); }
    }
    function stop() { st.playing = false; clearInterval(st.timer); document.getElementById("cp-play").textContent = "Play"; }
    // Play speed (Alex, 2026-10-20), for one person (steps) and a comparison (years): a multiple of the base pace.
    const speedEl = document.getElementById("cp-speed");
    const speed = () => +speedEl.value || 1;
    speedEl.addEventListener("input", () => {
      document.getElementById("cp-speed-label").textContent = speed() + "\u00d7";
      if (st.playing) { stop(); play(); }
    });
    function play() {
      if (st.multi) { playYears(); return; }
      if (st.path.length < 2) return;
      if (st.k >= st.path.length - 1) setK(0);
      st.playing = true; st.playedOnce = true; document.getElementById("cp-play").textContent = "Pause";
      setK(st.k);
      st.timer = setInterval(() => { if (st.k >= st.path.length - 1) { stop(); return; } setK(st.k + 1); }, S.PLAY_STEP_MS / speed());
    }
    document.getElementById("cp-play").onclick = () => (st.playing ? stop() : play());
    document.getElementById("cp-reset").onclick = () => { stop(); st.playedOnce = false; setK(st.multi ? st.yMax : st.path.length - 1); };
    slider.addEventListener("input", () => { stop(); st.playedOnce = true; setK(+slider.value); });
    document.getElementById("cp-timeline").addEventListener("click", e => {
      const tr = e.target.closest("tr");
      if (!tr || !tr.dataset.step) return;
      if (st.multi) {
        if (tr.dataset.year === "" || tr.dataset.year == null) return;
        stop(); st.playedOnce = true; setYear(+tr.dataset.year);
      } else {
        if (tr.dataset.idx === "") return;
        stop(); st.playedOnce = true; setK(+tr.dataset.idx);
      }
      setFocus(tr.dataset.p, +tr.dataset.step, true);
      centreOn(focusRows());
    });
    // ---------- Timeline and map (Alex, 2026-10-20) ----------
    // Hovering a row rings that step's marker (all its places, for a step recorded at several) and dims everything else a
    // little; clicking a row holds it until another row is clicked or Escape. A held ring wins over hover.
    st.focus = null;
    // st.focus: { pid, step, held } for a timeline row, or { x, held } for an entry of "Where they crossed paths".
    function setFocus(pid, step, held) {
      if (!held && st.focus && st.focus.held) return;
      const same = st.focus && st.focus.pid === pid && st.focus.step === step && st.focus.held === !!held;
      st.focus = pid ? { pid, step, held: !!held } : null;
      markFocus();
      if (!same) deckBundle.syncDeck();
    }
    function setCross(x, held) {
      if (!held && st.focus && st.focus.held) return;
      const same = st.focus && st.focus.x === x && st.focus.held === !!held;
      st.focus = x != null ? { x, held: !!held } : null;
      markFocus();
      if (!same) deckBundle.syncDeck();
    }
    function releaseCross() { st.focus = null; markFocus(); deckBundle.syncDeck(); }
    function markFocus() {
      document.querySelectorAll("#cp-timeline .cp-focus, #cp-cross-list .cp-focus").forEach(t => t.classList.remove("cp-focus"));
      document.getElementById("cp-cross-clear").hidden = !(st.focus && st.focus.x != null && st.focus.held);
      if (!st.focus) return;
      const t = st.focus.x != null ? document.querySelector('#cp-cross-list [data-x="' + st.focus.x + '"]')
                                   : document.querySelector('#cp-timeline tr[data-p="' + st.focus.pid + '"][data-step="' + st.focus.step + '"]');
      if (t) t.classList.add("cp-focus");
    }
    function focusRows() {
      if (!st.focus || st.focus.x != null) return [];
      const orig = (st.steps.find(x => x.pid === st.focus.pid && x.step === st.focus.step) || {}).orig_step;
      return st.steps.filter(x => x.pid === st.focus.pid && x.orig_step === orig && x.placed);
    }
    // Centre on the step, keeping the zoom when it is already on screen; off screen, zoom out just enough to keep the
    // previous view's centre in sight as well (never zooming in).
    function centreOn(rows) {
      if (!rows.length) return;
      const ll = L.latLng(rows[0].lat, rows[0].lon), z = leafletMap.getZoom();
      if (leafletMap.getBounds().pad(-0.08).contains(ll)) { leafletMap.panTo(ll); return; }
      const fit = leafletMap.getBoundsZoom(L.latLngBounds([leafletMap.getCenter(), ll]).pad(0.25));
      leafletMap.setView(ll, Math.min(z, fit), { animate: false });
    }
    const tlEl = document.getElementById("cp-timeline");
    tlEl.addEventListener("mouseover", e => {
      const tr = e.target.closest("tr[data-step]");
      if (tr && tr.dataset.step) setFocus(tr.dataset.p, +tr.dataset.step, false);
    });
    tlEl.addEventListener("mouseleave", () => { if (st.focus && !st.focus.held) setFocus(null); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && st.focus) { st.focus.held = false; setFocus(null); } });
    // The ring, at each place of the focused step (round that person's dot or shape in a comparison), or round every dot at
    // the place of a focused crossing.
    const FOCUS_RING = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="28" fill="none" stroke="#fff" stroke-width="5"/></svg>');
    function focusLayer() {
      let data, size;
      if (st.focus && st.focus.x != null) {
        const c = st.crossings[st.focus.x]; if (!c) return null;
        // A ring round the dots at each site of the city where they crossed (sites, Alex, 2026-11-01).
        const at = new Map();
        st.locs.filter(y => y.ckey === c.key).forEach(y => { if (!at.has(y.baseKey)) at.set(y.baseKey, []); at.get(y.baseKey).push(y); });
        data = at.size ? [...at.values()].map(ys => ({ pos: ys[0].pos, dx: 0, size: 2 * Math.max(...ys.map(y => Math.abs(y.ux) + y.W / 2)) + 10 }))
                       : [{ pos: c.pos, dx: 0, size: 2 * S.COMPARE_DOT_RADIUS_PX + 10 }];
        size = d => d.size;
      } else {
        const rows = focusRows(); if (!rows.length) return null;
        const dxOf = x => {
          if (!st.multi) return 0;
          const key = x.precision === "City" ? x.lat + "," + x.lon : "ring|" + x.lat + "," + x.lon;
          const m = st.locs.concat(st.rings).find(y => y.baseKey === key && y.pid === x.pid);
          return !m ? 0 : x.precision === "City" && !x.post ? m.sdx : m.dx;
        };
        data = rows.map(x => ({ pos: [x.lon, x.lat], dx: dxOf(x) }));
        size = st.multi ? 2 * S.COMPARE_DOT_RADIUS_PX + 10 : 2 * S.PIE_RADIUS_PX + 14;
      }
      return new deck.IconLayer({ id: "cp-focus", data, pickable: false, getPosition: d => d.pos,
        getIcon: () => ({ id: "focus-ring", url: FOCUS_RING, width: 64, height: 64, mask: true }), getSize: size, sizeUnits: "pixels",
        getColor: S.HIGHLIGHT, getPixelOffset: d => [d.dx, 0], updateTriggers: { getPixelOffset: [JSON.stringify(st.focus)], getSize: [JSON.stringify(st.focus), typeof size === "number" ? size : 0] }, parameters: { depthTest: false } });
    }

    // Zoom to the person's places (outlines included), at most zoom 6, keeping them clear of the
    // floating person panel (left) and the play strip (bottom). The world view stays installParchmentFit's.
    function zoomToPerson() {
      if (!st.pid) return;
      leafletMap.invalidateSize({ pan: false });     // the status line may have wrapped and shortened the map
      const b = L.latLngBounds(st.steps.filter(s => s.placed).map(s => [s.lat, s.lon]));
      st.outlines.forEach(f => b.extend(L.geoJSON(f).getBounds()));
      if (!b.isValid()) return;
      const m = mount.getBoundingClientRect();
      const left = document.getElementById("cp-panel-left").getBoundingClientRect().right - m.left + 20;
      const bottom = m.bottom - document.getElementById("cp-controls").getBoundingClientRect().top + 20;
      leafletMap.fitBounds(b, { paddingTopLeft: [left, 30], paddingBottomRight: [30, bottom], maxZoom: 6, animate: false });
    }

    // Career moves of one person (Alex, 2026-11-01): every position after the first, and of those, the ones that changed place.
    function movesText(pid, short) {
      const ms = D.moves.filter(m => m.pid === pid), ch = ms.filter(m => m.changed).length, und = ms.filter(m => m.year == null).length;
      return P.plural(ms.length, "career move") + (short ? "" : " (new positions after the first)") + ", of which " + P.fmtInt(ch) + " changed place" +
        (und ? " (" + P.fmtInt(und) + " undated)" : "") + ".";
    }

    // ---------- Select people (Alex, 2026-10-17: up to 8, compared on one map; 12 since 2026-11-01) ----------
    // Path nodes of one person: one per dated original step with at least one placed place, in date order. A step recorded
    // only as a country is skipped, so the path joins the steps before and after it (Alex, 2026-10-30).
    function pathOf(steps) {
      const nodes = new Map();
      steps.filter(s => s.dated && s.placed).forEach(s => {
        if (!nodes.has(s.orig_step)) nodes.set(s.orig_step, { start: s.start, step: s.orig_step, rows: [] });
        nodes.get(s.orig_step).rows.push(s);
      });
      return [...nodes.values()].sort((a, b) => a.start - b.start || a.step - b.step);
    }
    const stepsOf = pid => (stepsBy.get(pid) || []).slice().sort((a, b) => a.step - b.step);
    // o.auto: the default first name, shown when no one was asked for; the first search replaces it.
    function setSelection(pids, o) {
      o = o || {};
      pids = [...new Set(pids)].filter(p => D.byPid.has(p));
      const dropped = pids.slice(S.COMPARE_MAX);
      pids = pids.slice(0, S.COMPARE_MAX);
      stop(); unpin(); releaseHi(); st.focus = null; st.filter = null;
      // Colour slots: a person keeps theirs while selected; a newcomer takes the lowest free one.
      [...st.slots.keys()].forEach(p => { if (!pids.includes(p)) st.slots.delete(p); });
      pids.forEach(p => {
        if (st.slots.has(p)) return;
        const used = new Set(st.slots.values()); let i = 0; while (used.has(i)) i++;
        st.slots.set(p, i);
      });
      st.pids = pids; st.auto = !!o.auto; st.multi = pids.length > 1; st.tlFilter = ""; st.playedOnce = false;
      st.people = []; st.ovPlaces = []; st.crossings = [];
      document.getElementById("cp-step-label").textContent = st.multi ? "Year" : "Step";
      if (!pids.length) {
        st.pid = null; st.steps = []; st.path = []; st.segs = [];
        slider.min = 0; slider.max = 0;
        renderLegend(); renderTimeline(); applyHi();
        document.getElementById("cp-year").textContent = "—"; document.getElementById("cp-count").textContent = "";
        deckBundle.syncDeck();
      } else if (!st.multi) {
        const pid = pids[0];
        st.pid = pid;
        st.steps = stepsOf(pid);
        st.path = pathOf(st.steps);
        st.segs = MCT.paths.segments(st.path);   // once per person, so repeat trips keep their bows while playing
        slider.min = 0; slider.max = Math.max(0, st.path.length - 1);
        renderLegend(); renderTimeline(); applyHi();
        setK(st.path.length - 1);
        zoomToPerson();
      } else {
        st.pid = pids[0];
        st.people = pids.map(pid => {
          const steps = stepsOf(pid), path = pathOf(steps);
          return { pid, name: nameOf(pid), colour: personColour(pid), steps, path, segs: MCT.paths.segments(path) };
        });
        st.steps = st.people.flatMap(Pp => Pp.steps);
        st.path = []; st.segs = [];
        const ys = st.people.flatMap(Pp => Pp.path.map(n => n.start));
        st.yMin = ys.length ? Math.min(...ys) : 0; st.yMax = ys.length ? Math.max(...ys) : 0;
        slider.min = st.yMin; slider.max = st.yMax;
        computeOverlaps(); buildCrossings();
        renderLegend(); renderTimeline(); applyHi();
        setYear(st.yMax);
        zoomToPerson();
      }
      renderCrossings(); renderSectors();
      renderPeople(dropped);
      MCT.cpPids = pids.slice();
      const h = "#paths" + (pids.length ? "/" + pids.join(",") : "");
      if (location.hash !== h) history.replaceState(null, "", h);
      fitPanel();
    }
    function addPerson(pid) {
      hitsCard.hidden = true; input.value = ""; fitPanel();
      if (st.pids.includes(pid)) return;
      if (st.auto && st.pids.length === 1) { setSelection([pid]); return; }
      setSelection(st.pids.concat([pid]));
    }

    // ---------- People on the map (Alex, 2026-10-20): one row per person shown, removable; "Clear all" removes everyone ----------
    const peopleEl = document.getElementById("cp-people"), peopleNote = document.getElementById("cp-people-note");
    // One person shown (Alex, 2026-11-01): previous / next arrows beside the name step through everyone alphabetically
    // (disabled at the first and last names); the left and right arrow keys do the same while the map has focus.
    const sortedIndex = new Map(peopleSorted.map((p, i) => [p.pid, i]));
    function renderPeople(dropped) {
      const one = !st.multi && st.pid, i = one ? sortedIndex.get(st.pid) : -1;
      const arrow = (d, ch, label) => '<button type="button" class="cp-step-person" data-step-person="' + d + '" aria-label="' + label + '" title="' + label +
        ' (or the \u2190 \u2192 keys on the map)"' + ((d < 0 ? i <= 0 : i >= peopleSorted.length - 1) ? " disabled" : "") + ">" + ch + "</button>";
      peopleEl.innerHTML = st.pids.length ? st.pids.map(pid => '<div class="row">' + (one ? arrow(-1, "&lsaquo;", "Previous person, alphabetically") : "") +
        '<span class="pip" style="background:' + (st.multi ? personColour(pid) : "rgb(" + S.PATH_COLOUR.join(",") + ")") + '"></span><span class="lbl" title="' +
        esc(nameOf(pid)) + '">' + esc(nameOf(pid)) + "</span>" + (one ? arrow(1, "&rsaquo;", "Next person, alphabetically") : "") +
        '<button type="button" data-rm="' + pid + '" aria-label="Remove ' + esc(nameOf(pid)) + '" title="Remove">&times;</button></div>').join("")
        : '<div class="row is-dim"><span class="lbl">No one on the map.</span></div>';
      peopleNote.textContent = dropped && dropped.length ? "At most " + S.COMPARE_MAX + " people: " + dropped.map(nameOf).join(", ") + " not added."
        : st.pids.length >= S.COMPARE_MAX ? S.COMPARE_MAX + " people (the most): remove one to add another." : "Up to " + S.COMPARE_MAX + " people.";
      document.getElementById("cp-clear").disabled = !st.pids.length;
      if (!browseCard.hidden) renderBrowse();
    }
    function stepPerson(d) {
      if (st.multi || !st.pid) return;
      const j = sortedIndex.get(st.pid) + d;
      if (j >= 0 && j < peopleSorted.length) setSelection([peopleSorted[j].pid]);
    }
    peopleEl.addEventListener("click", e => {
      const s = e.target.closest("button[data-step-person]"); if (s) { stepPerson(+s.dataset.stepPerson); return; }
      const b = e.target.closest("button[data-rm]"); if (!b) return;
      setSelection(st.pids.filter(p => p !== b.dataset.rm));
    });
    // Arrow keys while the map has focus (captured before Leaflet, whose keyboard panning they would otherwise drive);
    // in a comparison the keys pan the map as before.
    document.getElementById("cp-wrap").addEventListener("keydown", e => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || st.multi || !st.pid) return;
      if (!leafletMap.getContainer().contains(e.target)) return;
      e.preventDefault(); e.stopPropagation();
      stepPerson(e.key === "ArrowLeft" ? -1 : 1);
    }, true);

    // "Browse all" (Alex, 2026-11-01): everyone on the sheet, alphabetically, in a scrolling list; a click shows that person
    // (adds them when a comparison is open). Hurd, Meyer and Whitehorn are marked "not counted in statistics".
    const browseCard = document.getElementById("cp-browse-card"), browseEl = document.getElementById("cp-browse"),
          browseBtn = document.getElementById("cp-browse-toggle");
    function renderBrowse() {
      const full = st.multi && st.pids.length >= S.COMPARE_MAX;
      browseEl.innerHTML = peopleSorted.map(p => {
        const shown = st.pids.includes(p.pid);
        return '<button type="button" role="option" aria-selected="' + shown + '" class="row' + (shown ? " is-on" : "") + (full && !shown ? " is-dim" : "") +
          '" data-pid="' + p.pid + '"><span class="lbl">' + esc(p.name) + "</span>" +
          (shown ? '<span class="badge">shown</span>' : p.counted ? "" : '<span class="badge">not counted in statistics</span>') + "</button>";
      }).join("");
    }
    browseBtn.addEventListener("click", () => {
      const open = browseCard.hidden;
      browseCard.hidden = !open; browseBtn.setAttribute("aria-expanded", String(open));
      browseBtn.textContent = open ? "Hide the list" : "Browse all";
      if (open) {
        renderBrowse();
        const cur = st.pid && browseEl.querySelector('[data-pid="' + st.pid + '"]');
        if (cur) browseEl.scrollTop = cur.offsetTop - browseEl.clientHeight / 2;
      }
      fitPanel();
    });
    browseEl.addEventListener("click", e => {
      const b = e.target.closest(".row[data-pid]"); if (!b) return;
      const pid = b.dataset.pid, keep = browseEl.scrollTop;
      if (st.multi) { if (canAdd(pid)) addPerson(pid); }
      else setSelection([pid]);
      browseEl.scrollTop = keep;
    });
    document.getElementById("cp-clear").addEventListener("click", () => setSelection([]));

    // ---------- Nobody selected ----------
    function renderEmpty() {
      document.getElementById("cp-timeline").innerHTML = "";
      setCountryNote("");
      document.getElementById("cp-dw-name").textContent = "No one selected";
      document.getElementById("cp-dw-sub").textContent = "";
      document.getElementById("cp-dw-stats").innerHTML = "";
      document.getElementById("cp-title").textContent = "Career paths";
      document.getElementById("cp-status").textContent = "No one on the map. Use \u201cAdd a person\u201d in the left panel to show a career; add up to " + S.COMPARE_MAX + " people to compare them.";
    }

    // ---------- Comparison: year position and play ----------
    function setYear(y) {
      st.year = Math.max(st.yMin, Math.min(st.yMax, y));
      slider.value = st.year;
      const total = st.people.reduce((a, Pp) => a + Pp.path.length, 0);
      const reached = st.people.reduce((a, Pp) => a + Pp.path.filter(n => n.start <= st.year).length, 0);
      document.getElementById("cp-year").textContent = total ? st.year : "—";
      document.getElementById("cp-count").textContent = total ? reached + " / " + total + " steps" : "no dated steps";
      buildMarkers(); markTimeline(); deckBundle.syncDeck();
      if (pinned) { const again = st.locs.concat(st.rings).find(l => l.key === pinned.key); again ? pin(again) : unpin(); }
    }
    function playYears() {
      if (st.yMax <= st.yMin) return;
      if (st.year >= st.yMax) setYear(st.yMin);
      st.playing = true; st.playedOnce = true; document.getElementById("cp-play").textContent = "Pause";
      setYear(st.year);
      st.timer = setInterval(() => { if (st.year >= st.yMax) { stop(); return; } setYear(st.year + 1); }, S.COMPARE_PLAY_YEAR_MS / speed());
    }

    // ---------- Comparison: overlaps (Alex, 2026-10-17) ----------
    // For every pair of selected people and every pair of their steps at the same city location (City precision; region,
    // country and area places are not checked):
    //   level 0 (a): both dated, years overlap, and the same institution (sameInstitution: the same name, or joined by an
    //                approved institution group at that city, 2026-10-25);
    //   level 1 (b): both dated and years overlap;
    //   level 2 (c): otherwise (different years, or either step undated).
    // Years: start to end; a post with no end year runs to its map end (next post or death, js/data.js); birth and degree
    // their own year. A place meets level L when any of its records has level <= L (a record at level a also meets b and c).
    // A record shows on the map once both steps are reached (from: the later start; undated steps are always shown).
    const spanOf = s => [s.start, s.end != null ? s.end : (s.map_end != null ? s.map_end : s.start)];
    // Same institution (Alex, 2026-10-25): the same name, or, at a city with institution groups, the same name once
    // alternate names are read as their group's name, or one the immediate parent of the other, or both units of the same
    // parent (the one-level rule: no chaining upward). Only groups marked certain or likely are in the file.
    function sameInstitution(s, t) {
      if (!s.institution || !t.institution) return false;
      if (s.institution === t.institution) return true;
      const G = groupsAt.get(s.clat + "," + s.clon); if (!G) return false;
      const a = G.alias[s.institution] || s.institution, b = G.alias[t.institution] || t.institution;
      const pa = G.parent[a], pb = G.parent[b];
      return a === b || pa === b || pb === a || (pa != null && pa === pb);
    }
    function computeOverlaps() {
      const by = new Map(), ppl = st.people;
      const cityRows = Pp => Pp.steps.filter(s => s.mapped_place && s.precision === "City");
      for (let i = 0; i < ppl.length; i++) for (let j = i + 1; j < ppl.length; j++) {
        const A = cityRows(ppl[i]), B = cityRows(ppl[j]);
        A.forEach(s => B.forEach(t => {
          if (s.clat !== t.clat || s.clon !== t.clon) return;       // the same city, whatever the site (Alex, 2026-11-01)
          let level = 2, y0 = null, y1 = null;
          if (s.dated && t.dated) {
            const [a0, a1] = spanOf(s), [b0, b1] = spanOf(t);
            if (Math.max(a0, b0) <= Math.min(a1, b1)) { y0 = Math.max(a0, b0); y1 = Math.min(a1, b1); level = sameInstitution(s, t) ? 0 : 1; }
          }
          const from = s.dated && t.dated ? Math.max(s.start, t.start) : s.dated ? s.start : t.dated ? t.start : -Infinity;
          const key = s.clat + "," + s.clon;
          if (!by.has(key)) by.set(key, { key, pos: [s.clon, s.clat], place: s.mapped_place, recs: [] });
          by.get(key).recs.push({ level, s, t, y0, y1, from });
        }));
      }
      st.ovPlaces = [...by.values()];
      st.ovCounts = [0, 1, 2].map(L => st.ovPlaces.filter(p => p.recs.some(r => r.level <= L)).length);
      st.ovPairs = [0, 1, 2].map(L => new Set(st.ovPlaces.flatMap(p => p.recs.filter(r => r.level <= L).map(r => r.s.pid + "|" + r.t.pid))).size);
    }
    const yrs = (a, b) => (a === b ? String(a) : a + "–" + b);
    const stepText = s => [s.title, s.institution].filter(Boolean).join(", ") || s.stage;
    // Lines for one place, per pair of people, for the ticked levels (records reached by the current year):
    //   same institution and years: one line per institution, its overlapping years merged into spans;
    //   same city and years: one line, the overlapping years of all their steps here merged;
    //   same city, any time: one line with each person's years here, only when the pair has no line above it.
    function mergeSpans(iv) {
      const out = [];
      iv.slice().sort((x, y) => x[0] - y[0]).forEach(([a0, a1]) => {
        const last = out[out.length - 1];
        if (last && a0 <= last[1] + 1) last[1] = Math.max(last[1], a1); else out.push([a0, a1]);
      });
      return out.map(([a0, a1]) => yrs(a0, a1)).join(", ");
    }
    const pipName = pid => '<span class="cp-tip-pip" style="background:' + personColour(pid) + '"></span>' + esc(nameOf(pid));
    function ovLinesAt(key) {
      const p = st.ovPlaces.find(x => x.key === key); if (!p) return [];
      const vis = p.recs.filter(r => r.from <= st.year), pairs = new Map();
      vis.forEach(r => { const k = r.s.pid + "|" + r.t.pid; if (!pairs.has(k)) pairs.set(k, []); pairs.get(k).push(r); });
      const ord = new Map(st.pids.map((x, i) => [x, i]));
      const lines = [];
      [...pairs.entries()].sort((x, y) => Math.min(...x[1].map(r => r.level)) - Math.min(...y[1].map(r => r.level))).forEach(([k, rs]) => {
        const [a, b] = k.split("|").sort((x, y) => ord.get(x) - ord.get(y)), who = pipName(a) + " and " + pipName(b);
        let shown = false;
        if (st.levels.has(0)) {
          const byInst = new Map();
          rs.filter(r => r.level === 0).forEach(r => { if (!byInst.has(r.s.institution)) byInst.set(r.s.institution, []); byInst.get(r.s.institution).push([r.y0, r.y1]); });
          byInst.forEach((iv, inst) => { lines.push({ L: 0, t: "<b>" + LEVEL_TEXT[0] + "</b>: " + who + ", " + esc(inst) + ", " + mergeSpans(iv) }); shown = true; });
        }
        if (st.levels.has(1)) {
          const iv = rs.filter(r => r.level <= 1).map(r => [r.y0, r.y1]);
          if (iv.length) { lines.push({ L: 1, t: "<b>" + LEVEL_TEXT[1] + "</b>: " + who + ", " + mergeSpans(iv) }); shown = true; }
        }
        if (st.levels.has(2) && !shown) {
          const here = pid => {
            const ss = st.steps.filter(s => s.pid === pid && s.precision === "City" && s.clat + "," + s.clon === key && (!s.dated || s.start <= st.year));
            const d = ss.filter(s => s.dated).map(spanOf), u = ss.some(s => !s.dated);
            return (d.length ? mergeSpans(d) : "") + (u ? (d.length ? ", " : "") + "undated" : "");
          };
          lines.push({ L: 2, t: "<b>" + LEVEL_TEXT[2] + "</b>: " + pipName(a) + " (" + here(a) + "); " + pipName(b) + " (" + here(b) + ")" });
        }
      });
      return lines.sort((x, y) => x.L - y.L).map(x => x.t);
    }
    function ovTipLines(key, max) {
      const ls = ovLinesAt(key); if (!ls.length) return "";
      return '<div class="cp-ov-tip">' + ls.slice(0, max).join("<br>") +
        (ls.length > max ? "<br><i>and " + (ls.length - max) + " more — click for the full list</i>" : "") + "</div>";
    }
    // ---------- Comparison: where they crossed paths (Alex, 2026-10-20, design C; one line per place 2026-10-23) ----------
    // One line per city where two or more of them crossed paths, over their whole careers (the slider does not filter it):
    // the place, then each person there with their years at that city (all their city steps there, merged; "undated" for
    // an undated step). The line's level is its strongest record (same institution and years; same city and years; same
    // city at any time), shown as a small label; lines are grouped by level, the last group collapsed at first.
    const surname = pid => nameOf(pid).split(",")[0];
    const LEVEL_TAG = ["same institution", "same years", "any time"];
    function buildCrossings() {
      const ord = new Map(st.pids.map((x, i) => [x, i]));
      st.crossings = st.ovPlaces.map(p => {
        const pl = D.places.get(p.place);
        const pids = [...new Set(p.recs.flatMap(r => [r.s.pid, r.t.pid]))].sort((a, b) => ord.get(a) - ord.get(b));
        const here = pid => {
          const ss = st.steps.filter(s => s.pid === pid && s.precision === "City" && s.clat + "," + s.clon === p.key);
          const d = ss.filter(s => s.dated).map(spanOf), u = ss.some(s => !s.dated);
          return (d.length ? mergeSpans(d) : "") + (u ? (d.length ? ", " : "") + "undated" : "");
        };
        return { level: Math.min(...p.recs.map(r => r.level)), key: p.key, pos: p.pos, place: p.place,
                 name: pl.city || MCT.placeLabel(pl).full, people: pids.map(pid => ({ pid, years: here(pid) })) };
      }).sort((x, y) => x.level - y.level || x.name.localeCompare(y.name));
    }
    const crossEl = document.getElementById("cp-cross-list");
    function renderCrossings() {
      const sec = document.getElementById("cp-cross");
      sec.hidden = !st.multi;
      if (!st.multi) { crossEl.innerHTML = ""; return; }
      document.getElementById("cp-cross-n").textContent = st.crossings.length;
      crossEl.innerHTML = [0, 1, 2].map(L => {
        const xs = st.crossings.map((c, i) => [c, i]).filter(([c]) => c.level === L);
        return '<details class="cp-cross-group"' + (L < 2 ? " open" : "") + "><summary>" + LEVEL_TEXT[L] + " (" + xs.length + ")</summary>" +
          (xs.length ? xs.map(([c, i]) =>
            '<div class="row cp-cross-row" data-x="' + i + '" role="button" tabindex="0"><span class="lbl"><b>' + esc(c.name) + "</b> \u2014 " +
            c.people.map(x => '<span class="cp-tip-pip" style="background:' + personColour(x.pid) + '"></span>' + esc(surname(x.pid)) + " " + esc(x.years)).join(" \u00b7 ") +
            ' <span class="cp-lv cp-lv-' + L + '">' + LEVEL_TAG[L] + "</span></span></div>").join("")
          : '<div class="row is-dim"><span class="lbl">None.</span></div>') + "</details>";
      }).join("");
      markFocus();
    }
    crossEl.addEventListener("mouseover", e => { const r = e.target.closest("[data-x]"); if (r) setCross(+r.dataset.x, false); });
    crossEl.addEventListener("mouseleave", () => { if (st.focus && !st.focus.held) setCross(null); });
    crossEl.addEventListener("click", e => {
      const r = e.target.closest("[data-x]"); if (!r) return;
      const x = +r.dataset.x, c = st.crossings[x];
      if (st.focus && st.focus.x === x && st.focus.held) { releaseCross(); return; }     // the same line again releases it
      setCross(x, true);
      centreOn([{ lat: c.pos[1], lon: c.pos[0] }]);
    });
    crossEl.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.closest("[data-x]")) { e.preventDefault(); e.target.click(); } });
    document.getElementById("cp-cross-clear").addEventListener("click", e => { e.stopPropagation(); releaseCross(); });

    // ---------- Comparison: sector filter (Alex, 2026-10-23) ----------
    // The comparison's sectors sit in their own section under "People on the map". Clicking one filters the map to the
    // posts in that sector (person colours, or pies with Show sectors) and the path segments touching them; everything
    // else is hidden, not dimmed. The same sector again, "Show all" or Escape restores the full view. The line over the
    // map counts the selection's posts in the sector (original steps at a mappable place, whole careers).
    const sectorsEl = document.getElementById("cp-sectors"), filterLine = document.getElementById("cp-filter-line");
    function renderSectors() {
      document.getElementById("cp-sectors-sec").hidden = !st.multi;
      if (!st.multi) { sectorsEl.innerHTML = ""; renderFilter(); return; }
      const has = new Set(st.steps.filter(s => s.post && s.mapped_place).flatMap(s => s.groups));
      sectorsEl.innerHTML = D.priority.map(g => '<div class="row' + (has.has(g) ? "" : " is-dim") + '" data-g="' + esc(g) + '" role="button" tabindex="0"><span class="pip" style="background:' +
        D.colours.get(g) + '"></span><span class="lbl">' + esc(g) + "</span></div>").join("");
      renderFilter();
    }
    function renderFilter() {
      sectorsEl.querySelectorAll(".row[data-g]").forEach(r => r.classList.toggle("is-active", r.dataset.g === st.filter));
      filterLine.hidden = !(st.multi && st.filter);
      if (filterLine.hidden) return;
      const posts = st.steps.filter(s => s.original && s.mapped_place && inFilter(s));
      const per = st.people.map(Pp => [Pp, posts.filter(s => s.pid === Pp.pid).length]).filter(([, n]) => n);
      filterLine.innerHTML = "<b>" + esc(st.filter) + ":</b> " + (posts.length ? P.plural(posts.length, "post") + " (" +
        per.map(([Pp, n]) => '<span class="cp-tip-pip" style="background:' + Pp.colour + '"></span>' + esc(surname(Pp.pid)) + " " + n).join(", ") + ")" : "no posts") +
        ' <button type="button" class="panel-reset" id="cp-filter-clear">Show all</button>';
    }
    function setFilter(g) {
      st.filter = g; unpin(); renderFilter(); buildMarkers(); deckBundle.syncDeck();
    }
    sectorsEl.addEventListener("click", e => { const r = e.target.closest(".row[data-g]"); if (r) setFilter(st.filter === r.dataset.g ? null : r.dataset.g); });
    sectorsEl.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.closest(".row[data-g]")) { e.preventDefault(); e.target.click(); } });
    filterLine.addEventListener("click", e => { if (e.target.id === "cp-filter-clear") setFilter(null); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && st.filter) setFilter(null); });

    // ---------- Comparison: marker icons ----------
    // Solid dot (mask, coloured per person) and the thin edge round a small pie or hollow ring: a ring from radius
    // \`inner\` to inner + COMPARE_EDGE_PX, drawn at 64 px.
    const DOT_URL = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="31" fill="#fff"/></svg>');
    const edgeCache = new Map();
    function edgeIcon(inner) {
      if (edgeCache.has(inner)) return edgeCache.get(inner);
      const E = S.COMPARE_EDGE_PX, size = 2 * (inner + E), k = 64 / size;
      const v = { id: "edge|" + inner, size, url: "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="' +
        ((inner + E / 2) * k).toFixed(2) + '" fill="none" stroke="#fff" stroke-width="' + (E * k).toFixed(2) + '"/></svg>') };
      edgeCache.set(inner, v);
      return v;
    }

    // Design C (Alex, 2026-10-20): everything in the person's colour; a picked-out sector or person leaves the rest grey at
    // MK.FADE. The person picked out is drawn on top.
    function multiLayers() {
      const zoom = leafletMap.getZoom() - 1, g = hiPerson(), R = S.COMPARE_DOT_RADIUS_PX, SH = S.COMPARE_SHAPE_PX, D = MK.ringBox().D;
      const grey = rgb(MK.FADE_GREY, Math.round(MK.FADE * 255));
      const col = (pid, lit) => (lit ? rgb(personColour(pid)) : grey);
      const top = list => list.slice().sort((a, b) => (a.pid === g) - (b.pid === g));
      const order = st.people.slice().sort((a, b) => (a.pid === g) - (b.pid === g));
      const paths = order.flatMap(Pp => {
        const faded = personFaded(Pp.pid), c = rgb(faded ? MK.FADE_GREY : Pp.colour).slice(0, 3);
        return MCT.paths.layers(Pp.segs.filter(sg => sg.b.start <= st.year && (!st.filter || inFilter(sg.a) || inFilter(sg.b))), Infinity, zoom, { id: "cp-path-" + Pp.pid, colour: c, alpha: faded ? MK.FADE * 2 : 1 });
      });
      const locs = top(st.locs), dots = locs.filter(L => L.order.length), rings = top(st.rings), on = st.showSectors;
      const pieEdge = edgeIcon(R), ringEdge = edgeIcon(D / 2);
      const out = [
        new deck.GeoJsonLayer({ id: "cp-outlines", data: top(st.outlines.map(f => Object.assign(f, { pid: f.properties.pid }))), pickable: true,
          stroked: true, filled: false, getLineColor: f => col(f.properties.pid, f.properties.lit),
          getLineWidth: S.COMPARE_OUTLINE_PX, lineWidthUnits: "pixels", parameters: { depthTest: false } }),
        ...paths,
        // Hollow ring where a person's line reaches a region, country or area: their colour, or (Show sectors) its sectors.
        new deck.IconLayer({ id: on ? "cp-ring-sectors" : "cp-ring", data: rings, pickable: true, getPosition: X => X.pos,
          getIcon: X => { const cs = on ? X.colours : [X.lit ? personColour(X.pid) : MK.fadeKey(personColour(X.pid))];
                          return { id: "ring|" + cs.join() + "|" + D, url: MK.ringUrl(cs), width: 4 * D, height: 4 * D }; },
          getSize: D, sizeUnits: "pixels", getPixelOffset: X => [X.dx, 0], parameters: { depthTest: false } })
      ];
      if (on) out.push(
        new deck.IconLayer({ id: "cp-ring-edge", data: rings, pickable: false, getPosition: X => X.pos,
          getIcon: () => ({ id: ringEdge.id, url: ringEdge.url, width: 64, height: 64, mask: true }), getSize: ringEdge.size, sizeUnits: "pixels",
          getColor: X => col(X.pid, X.lit), getPixelOffset: X => [X.dx, 0], parameters: { depthTest: false } }),
        new deck.IconLayer({ id: "cp-pie", data: dots, pickable: true, getPosition: L => L.pos,
          getIcon: L => ({ id: L.order.join(), url: MK.pieUrl(L.order), width: 64, height: 64 }), getSize: 2 * R, sizeUnits: "pixels",
          getPixelOffset: L => [L.dx, 0], parameters: { depthTest: false } }),
        new deck.IconLayer({ id: "cp-pie-edge", data: dots, pickable: false, getPosition: L => L.pos,
          getIcon: () => ({ id: pieEdge.id, url: pieEdge.url, width: 64, height: 64, mask: true }), getSize: pieEdge.size, sizeUnits: "pixels",
          getColor: L => col(L.pid, L.lit), getPixelOffset: L => [L.dx, 0], parameters: { depthTest: false } }));
      else out.push(
        new deck.IconLayer({ id: "cp-dot", data: dots, pickable: true, getPosition: L => L.pos,
          getIcon: () => ({ id: "dot", url: DOT_URL, width: 64, height: 64, mask: true }), getSize: 2 * R, sizeUnits: "pixels",
          getColor: L => col(L.pid, L.lit), getPixelOffset: L => [L.dx, 0], parameters: { depthTest: false } }));
      out.push(new deck.IconLayer({ id: "cp-shape", data: locs.filter(L => L.kinds.length), pickable: true, getPosition: L => L.pos,
        getIcon: L => ({ id: "shape|" + L.kinds.join() + "|" + L.shapeFaded + "|" + personColour(L.pid), url: MK.shapeUrl(L.kinds, L.shapeFaded, personColour(L.pid)),
                         width: 64 * L.kinds.length, height: 64 }),
        getSize: SH, sizeUnits: "pixels", getPixelOffset: L => [L.sdx, 0], parameters: { depthTest: false } }));
      return out;
    }

    // ---------- Comparison: legend (people, shapes, overlap levels) and notes ----------
    function renderLegendMulti() {
      const KEY_GREY = "#8a8780";
      const hasShape = {
        circle: st.steps.some(s => s.post && s.placed && s.precision === "City"),
        ring: st.steps.some(s => s.post && s.placed && s.precision !== "City"),
        Birth: st.steps.some(s => s.stage === "Birth" && s.placed),
        "Medical degree": st.steps.some(s => s.stage === "Medical degree" && s.placed),
        dash: st.steps.some(s => !s.placed)
      };
      const shapeRow = (k, label) => '<div class="row' + (hasShape[k] ? "" : " is-dim") + '">' + MK.swatchSvg(k, KEY_GREY, 12) + '<span class="lbl">' + label + "</span></div>";
      legendEl.innerHTML =
        '<label class="row cp-switch"><input type="checkbox" role="switch" id="cp-show-sectors"' + (st.showSectors ? " checked" : "") +
          '><span class="lbl">Show sectors</span></label>' +
        '<div class="cp-ov-head">People</div>' +
        st.people.map(Pp => '<div class="row" data-p="' + Pp.pid + '" role="button" tabindex="0"><span class="pip" style="background:' + Pp.colour +
          '"></span><span class="lbl">' + esc(Pp.name) + '</span><span class="badge">' + P.plural(Pp.path.length, "dated step") + "</span></div>").join("") +
        '<p class="cp-note" id="cp-none-note" hidden></p>' +
        '<div class="cp-ov-head">Shapes</div>' +
        shapeRow("circle", "City post: small dot in the person’s colour (with Show sectors, a small sector pie edged in it)") +
        shapeRow("ring", "Region, country or area post: thin outline in the person’s colour, and a small hollow ring where the line reaches it") +
        shapeRow("Birth", "Birth (small star, in the person’s colour)") +
        shapeRow("Medical degree", "Medical degree (small diamond, in the person’s colour)") + shapeRow("dash", "Not mappable, not drawn (dash)");
      document.getElementById("cp-legend-notes").innerHTML = [
        "Each person has one colour: their dashed line, their dots, their small stars and diamonds, and the thin outline of any region, country or area. Where two or more people have marks at one place, they sit side by side, slightly apart, in the order the people were added.",
        "Show sectors (off at first): each dot becomes a small pie, one slice per sector the person held posts in at that city (colour = first sector by priority), earliest first, clockwise from 12 o’clock, edged in the person’s colour; the hollow rings show their sectors too.",
        "Birth (star) and medical degree (diamond) are drawn on their own: just left of the person’s dot where the city also has posts.",
        "Hover a person in the legend to pick them out (everything else turns grey); click to hold it (click again, “Show all”, or Escape to release).",
        "Sectors (section under People on the map): click one to show only the posts in that sector, and the path segments that reach or leave them; everything else is hidden. The line over the map counts the posts. Click the sector again, “Show all” or press Escape to see everything.",
        "Dashed lines: each person’s dated steps in date order; each segment bows to the right of its direction of travel.",
        "Where they crossed paths (panel above): one line per city where two or more of them crossed paths, with each person’s years there, over their whole careers; the label gives the strongest overlap: same institution in overlapping years, same city in overlapping years, or same city at any time (or with an undated step). Hover a line to ring the place on the map; click it to centre the map there and keep the ring (click it again, “× clear”, Escape or a click on empty map releases it).",
        "Same institution: the same name as written on the sheet, or two names joined by an approved institution group at that city (alternate names of one institution; a department and its immediate parent, or two departments of one parent, with no chaining upward: the Phipps Out-Patient Department matches the Phipps Clinic, not the Johns Hopkins Hospital). Names are shown as written. Only city places are checked; regions, countries and areas are not. Years run from start to end; a post with no end year runs until the person’s next post or death, as on every map. Undated steps count only for “same city, any time”.",
        "Play steps through the years, all careers together, at the speed set beside it. Undated steps appear only with the slider at its end. Hover a timeline row to ring its place on the map; click the row to centre the map on it and keep the ring (another row or Escape releases it)."
      ].map(t => "<p>" + t + "</p>").join("");
    }
    legendEl.addEventListener("change", e => {
      if (e.target.id !== "cp-show-sectors") return;
      st.showSectors = e.target.checked;
      buildMarkers(); deckBundle.syncDeck();
    });

    // ---------- Comparison: timeline (all steps merged in date order) and status ----------
    const tlFilter = document.getElementById("cp-tl-filter");
    tlFilter.addEventListener("change", () => { st.tlFilter = tlFilter.value; renderTimeline(); markTimeline(); });
    function renderTimelineMulti() {
      tlFilter.innerHTML = '<option value="">All ' + st.people.length + " people</option>" +
        st.people.map(Pp => '<option value="' + Pp.pid + '"' + (st.tlFilter === Pp.pid ? " selected" : "") + ">" + esc(Pp.name) + "</option>").join("");
      const groups = [];
      st.people.forEach(Pp => {
        if (st.tlFilter && Pp.pid !== st.tlFilter) return;
        const gs = [];
        Pp.steps.forEach(s => { if (s.original) gs.push([s]); else gs[gs.length - 1].push(s); });
        gs.forEach(g => groups.push(g));
      });
      const ord = new Map(st.pids.map((p, i) => [p, i]));
      groups.sort((a, b) => (a[0].dated ? a[0].start : 1e9) - (b[0].dated ? b[0].start : 1e9) || ord.get(a[0].pid) - ord.get(b[0].pid) || a[0].step - b[0].step);
      document.getElementById("cp-timeline").innerHTML = groups.map(g => {
        const s = g[0], mapped = g.filter(x => x.placed), key = drawKey(s);
        const sw = '<span style="display:inline-block;vertical-align:-2px;margin-right:6px;line-height:0">' + MK.stepSwatch(g, MK.hexOf(key), 12, MK.isFaded(key) ? null : personColour(s.pid)) + "</span>";
        const where = mapped.length || g.some(x => x.countryOnly) ? "" : " (not mappable, not drawn)";
        return '<tr data-year="' + (s.dated && mapped.length ? s.start : "") + '" data-p="' + s.pid + '" data-step="' + s.step + '"' + (s.dated && mapped.length ? ' tabindex="0"' : "") +
          (MK.isFaded(key) ? ' style="' + FADED_ROW + '"' : "") + '><td class="dw-years">' + esc(yearsText(s)) + '</td><td class="dw-name"' +
          (s.dated && mapped.length ? " data-unit" : "") + ">" + sw + '<span class="cp-tip-pip" style="background:' + personColour(s.pid) + '"></span><b>' + esc(nameOf(s.pid)) + "</b>: " + esc(stepText(s)) + esc(where) + countryNoteOf(g) + "</td></tr>";
      }).join("");
      const all = st.people.flatMap(Pp => { const gs = []; Pp.steps.forEach(s => { if (s.original) gs.push(s); }); return gs; });
      document.getElementById("cp-dw-name").textContent = "Comparing " + st.people.length + " people";
      document.getElementById("cp-dw-sub").textContent = "Every step of each, in date order";
      document.getElementById("cp-dw-stats").innerHTML =
        '<span><span class="n">' + all.length + '</span><span class="k">steps</span></span>' +
        '<span><span class="n">' + st.people.reduce((a, Pp) => a + Pp.path.length, 0) + '</span><span class="k">on the lines</span></span>' +
        '<span><span class="n">' + st.ovCounts[0] + '</span><span class="k">same institution and years</span></span>' +
        '<span><span class="n">' + st.ovCounts[2] + '</span><span class="k">shared cities</span></span>';
      document.getElementById("cp-title").textContent = "Comparing " + st.people.length + " careers";
      renderStatusMulti();
    }
    function renderStatusMulti() {
      const all = st.people.flatMap(Pp => Pp.steps.filter(s => s.original));
      const groupsOf = Pp => { const gs = []; Pp.steps.forEach(s => { if (s.original) gs.push([s]); else gs[gs.length - 1].push(s); }); return gs; };
      const gAll = st.people.flatMap(groupsOf);
      const undated = gAll.filter(g => !g[0].dated).length, unmapped = gAll.filter(g => !g.some(x => x.mapped_place)).length;
      const cGroups = gAll.filter(g => g.some(x => x.countryOnly) && !g.some(x => x.placed)), countryOnly = cGroups.length;
      setCountryNote(MCT.countryNote(countryOnly, cGroups.every(g => g[0].post)));
      const names = st.people.map(Pp => Pp.name), notCounted = st.people.filter(Pp => !D.byPid.get(Pp.pid).counted).map(Pp => Pp.name);
      const list = a => (a.length < 2 ? a.join("") : a.slice(0, -1).join("; ") + " and " + a[a.length - 1]);
      document.getElementById("cp-status").textContent =
        "Comparing " + list(names) + ". " + P.plural(all.length, "step") + " in all: " + P.plural(st.people.reduce((a, Pp) => a + Pp.path.length, 0), "dated, mappable step") +
        " joined in date order, one line per person; " + P.plural(undated, "undated step") + (undated === 1 ? " shown at its place but not joined; " : " shown at their places but not joined; ") +
        P.plural(unmapped, "step") + " at places that cannot be mapped, not drawn; " + P.plural(countryOnly, "step") + " recorded only as a country, listed but not on the map. Overlaps at cities (institutions matched by name, or by an approved institution group at that city): " +
        st.ovCounts[0] + " where two of them held posts at the same institution in overlapping years; " + st.ovCounts[1] +
        " where they were in the same city in overlapping years; " + st.ovCounts[2] + " where both were at some time (listed under \u201cWhere they crossed paths\u201d, one line per place). " +
        st.people.map(Pp => { const sn = Pp.name.split(",")[0];   // the full name where two share a surname (the Wortises)
          return (st.people.filter(Q => Q.name.split(",")[0] === sn).length > 1 ? Pp.name : sn) + ": " + movesText(Pp.pid, true); }).join(" ") +
        (notCounted.length ? " " + list(notCounted) + (notCounted.length > 1 ? " are" : " is") + " shown and counted on the maps but left out of the charts and statistics." : "");
    }

    // ---------- Search: live from 2 characters, Enter adds the first, Escape closes ----------
    // The search box sits directly in the panel (Alex, 2026-10-16: no card behind it). Matches are an in-flow list of
    // kit rows in a kit section card under the box (all matches; the listbox scrolls past 340 px): the card gives the
    // rows a background over the map and pushes the legend down rather than drawing under it. A match adds that person
    // to the comparison (Alex, 2026-10-17); one already shown is marked "shown".
    const input = document.getElementById("cp-search"), hits = document.getElementById("cp-hits"), hitsCard = document.getElementById("cp-hits-card");
    let matches = [];
    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      if (q.length < 2) { hitsCard.hidden = true; fitPanel(); return; }
      matches = peopleSorted.filter(p => p.name.toLowerCase().includes(q));
      const full = st.pids.length >= S.COMPARE_MAX && !st.auto;
      hits.innerHTML = (full ? '<div class="row is-dim"><span class="lbl">' + S.COMPARE_MAX + ' people shown (the most): remove one to add another.</span></div>' : "") +
        (matches.length ? matches.map(p => '<button class="row' + (full && !st.pids.includes(p.pid) ? " is-dim" : "") + '" data-pid="' + p.pid + '"><span class="lbl">' + esc(p.name) +
        '</span><span class="badge">' + (st.pids.includes(p.pid) ? "shown" : esc(p.meyer_period) + (p.counted ? "" : " · not counted")) + "</span></button>").join("")
        : '<div class="row is-dim"><span class="lbl">No one by that name.</span></div>');
      hitsCard.hidden = false; fitPanel();
    });
    const canAdd = pid => st.pids.includes(pid) || st.auto || st.pids.length < S.COMPARE_MAX;
    input.addEventListener("keydown", e => {
      if (e.key === "Enter" && matches.length && !hitsCard.hidden && canAdd(matches[0].pid)) addPerson(matches[0].pid);
      if (e.key === "Escape") hitsCard.hidden = true;
    });
    hits.addEventListener("click", e => { const b = e.target.closest(".row[data-pid]"); if (b && canAdd(b.dataset.pid)) addPerson(b.dataset.pid); });
    document.addEventListener("click", e => { if (!e.target.closest(".cp-search-box")) hitsCard.hidden = true; });

    // The panel stops above the play strip, so every legend entry can be scrolled to.
    function fitPanel() {
      const panelEl = document.getElementById("cp-panel-left"), controls = document.getElementById("cp-controls");
      panelEl.style.maxHeight = Math.max(160, controls.offsetTop - panelEl.offsetTop - 10) + "px";
    }
    new ResizeObserver(fitPanel).observe(document.getElementById("cp-wrap"));

    // ---------- Show: the hash names the people shown ----------
    MCT.onShow = MCT.onShow || {};
    MCT.onShow.paths = () => {
      sizeMap(); leafletMap.invalidateSize({ pan: false }); dispatchEvent(new Event("resize"));
      Promise.all([outlinesReady, groupsReady]).then(([geo]) => {
        if (!geoByPlace.size) { MCT.checkOutlines(geo, D); geoByPlace = new Map(geo.features.map(f => [f.properties.place, f])); }
        // The hash names everyone shown (#paths/00327,00049). With no ids: whoever is shown already; on first open,
        // the first name in alphabetical order (replaced by the first search).
        const fromHash = (location.hash.split("/")[1] || "").split(",").filter(Boolean);
        if (fromHash.length && fromHash.join() !== st.pids.join()) setSelection(fromHash);
        else if (!fromHash.length && !st.started) setSelection([peopleSorted[0].pid], { auto: true });
        else { buildMarkers(); deckBundle.syncDeck(); }
        st.started = true;
      });
    };
    MCT.onHide = MCT.onHide || {};
    MCT.onHide.paths = stop;
    document.querySelectorAll("#cp-panel-left .section-head").forEach(h => h.addEventListener("click", () => {
      const sec = h.parentElement; sec.dataset.open = sec.dataset.open === "true" ? "false" : "true";
    }));
    MCT._cp = { map: () => leafletMap, deck: () => deckBundle.deck, st, sameInstitution };   // debug handle for headless checks
  }

  MCT.registerTab("paths", init);
})(window);
