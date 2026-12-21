/* motion-map.js: the In Motion tab (Alex, 2026-10-17). Everyone on the Career Trajectory sheet, animated, in look A1 of
   preview/glow.html ("umber map by lamplight"; values in MCT.STYLE.GLOW):
   - each of the 330 people is a point of light. In their birth year a small star shows at their birthplace and their
     light begins there; with no recorded city birthplace it begins at their earliest dated city step, in that step's year;
   - the light follows their dated steps at mappable cities in date order (birth, medical degree and posts), moving to a
     new city over GLOW.TRAVEL_YEARS. Region, country and area steps, undated steps and unmappable steps never move it.
     Where posts overlap, the light is at the latest-started post still running (the preview's rule); otherwise at the
     last step started. A step recorded at several cities takes the first of them (sheet order);
   - in the death year the light fades out where it is; with no death year, in the year after its last step ends (a post
     with no end year runs to the next post or death, step.map_end, js/data.js);
   - places glow with heat: each year a person holds a post at a city adds one person-year of heat there, every post
     counted, concurrent ones included (Alex, 2026-10-18; it used to be only the post where the light stood), and heat
     halves every GLOW.HALF_LIFE_YEARS years. Time at a birthplace or a medical school adds none, as on the preview,
     which counted posts only. The hottest moment of the run, for the people shown, is full strength;
   - people at one city share one light (stacked additive lights burn to white); a moving person is a light of their own.
   - exact sites (Alex, 2026-11-01): a city post or degree stands at its institution's site where the Institution Locations
     sheet gives one for its years, otherwise at the city point. Sites of one city closer than GLOW.SITE_GROUP_PX on screen
     share one light and one glow (their heat added), split as the map zooms in; full glow is the hottest city, as before
     the sites, so the world view looks as it did. Moving between two sites of a city is a move.
   Filters (nationality, gender, Meyer period, sector) choose who is animated; each item has an "only" link and each section
   All / None (Alex, 2026-10-24). Sectors are listed by participation (people with a mapped post in the sector over the full
   span, most first, as on Places), in a fixed order.
   Play modes (Alex, 2026-10-24): "All moves each year" (the lights of a year's movers travel together at the start of the
   year) or "One move at a time": each year's moves play one after another in surname order, only the mover's light
   travelling; the year advances when they have all played, a year with no moves takes one move's time, and the speed
   slider sets the time per move. Heat and fading follow the year's progress through its moves. Time is per year: places change at year
   boundaries and travel takes the first TRAVEL_YEARS of the year of arrival.
   Map rules: one world, deck zoom = Leaflet zoom - 1 (attachDeckOverlay), picking via deck.pickObject from Leaflet mouse
   events, init on first open, resize on every show, finalize on teardown. */
(function (window) {
  "use strict";
  const MCT = window.MCT, P = MD.plot, S = MCT.STYLE, G = S.GLOW;
  const esc = t => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const ADD = [770, 1];   // additive blending: SRC_ALPHA, ONE
  const ramp = stops => h => {
    h = Math.max(0, Math.min(1, h));
    for (let i = 1; i < stops.length; i++) if (h <= stops[i][0]) {
      const [a, ca] = stops[i - 1], [b, cb] = stops[i], f = (h - a) / (b - a || 1);
      return ca.map((v, k) => Math.round(v + (cb[k] - v) * f));
    }
    return stops[stops.length - 1][1];
  };
  const hubColour = ramp(G.HUB_RAMP);
  const NONE = "None recorded";
  const STAR = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><polygon points="' +
    Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 12 : 30, a = Math.PI * i / 5; return (32 + r * Math.sin(a)).toFixed(2) + "," + (33 - r * Math.cos(a)).toFixed(2); }).join(" ") +
    '" fill="#fff"/></svg>');

  // CARTO raster tiles by style name, with the kit's key handling (as on preview/glow.html); pane: the labels pane.
  function cartoTiles(m, style, pane) {
    const key = MD.map.CARTO_KEY || "";
    return L.tileLayer("https://{s}.basemaps.cartocdn.com/" + style + "/{z}/{x}/{y}{r}.png" +
      (key ? "?key=" + encodeURIComponent(key) + "&v=" + (MD.map.TILE_V || "1") : ""),
      Object.assign({ subdomains: "abcd", maxZoom: 19, noWrap: true, bounds: [[-85.05112878, -180], [85.05112878, 180]],
        attribution: "&copy; OpenStreetMap contributors, &copy; CARTO" }, pane ? { pane } : {})).addTo(m);
  }

  let leafletMap = null, bundle = null;

  function init(D) {
    // ---------- People: stops, then a place for every year ----------
    const stepsBy = new Map();
    D.steps.forEach(s => { if (!stepsBy.has(s.pid)) stepsBy.set(s.pid, []); stepsBy.get(s.pid).push(s); });
    const locIndex = new Map(), locs = [];
    const locOf = s => {
      const k = s.lat + "," + s.lon;
      if (!locIndex.has(k)) { locIndex.set(k, locs.length); locs.push({ pos: [s.lon, s.lat], name: s.mapped_place, site: s.site, ckey: s.clat + "," + s.clon }); }
      return locIndex.get(k);
    };
    const people = D.people.map(p => {
      const ss = (stepsBy.get(p.pid) || []).slice().sort((a, b) => a.step - b.step);
      const birth = ss.find(s => s.stage === "Birth" && s.mapped_place && s.precision === "City");
      const birthYear = birth ? (birth.dated ? birth.start : p.birth_year) : null;
      const seen = new Set(), stops = [];
      ss.forEach(s => {
        if (!s.dated || !s.mapped_place || s.precision !== "City" || s.stage === "Birth" || seen.has(s.orig_step)) return;
        seen.add(s.orig_step);
        stops.push({ loc: locOf(s), start: s.start, end: s.post ? s.map_end : (s.end != null ? s.end : s.start), post: s.post, step: s.step, s });
      });
      if (birth && birthYear != null) stops.push({ loc: locOf(birth), start: birthYear, end: birthYear, post: false, step: birth.step, birth: true });
      stops.sort((a, b) => a.start - b.start || a.step - b.step);
      const begin = stops.length ? stops[0].start : null;
      const lastEnd = stops.length ? Math.max(...stops.map(x => x.end)) : null;
      const fadeAt = p.death_year != null ? p.death_year : lastEnd + 1;
      // Steps by kind, for "left out" (original steps only).
      const groups = []; ss.forEach(s => { if (s.original) groups.push([s]); else if (groups.length) groups[groups.length - 1].push(s); });
      const tally = {
        undated: groups.filter(g => !g[0].dated).length,
        areaOnly: groups.filter(g => g[0].dated && g.some(x => x.placed) && !g.some(x => x.placed && x.precision === "City")).length,
        // Recorded only as a country (Alex, 2026-10-30): counted, never placed; the light never went to them anyway.
        countryOnly: groups.filter(g => g.some(x => x.countryOnly) && !g.some(x => x.placed)).length,
        unmappable: groups.filter(g => !g.some(x => x.mapped_place)).length,
        split: groups.filter(g => g[0].dated && g.filter(x => x.mapped_place && x.precision === "City").length > 1).length
      };
      return { pid: p.pid, name: p.name, p, stops, begin, fadeAt, birthStop: stops.find(x => x.birth) || null, tally,
               nat: p.nationality || NONE, gender: p.gender || NONE, period: p.meyer_period || NONE,
               groups: new Set(ss.filter(s => s.post).flatMap(s => s.groups)) };
    }).filter(x => x.begin != null);
    const Y0 = Math.min(...people.map(x => x.begin));
    // The run ends with the last recorded end year of any dated post (map-rule extensions to a death year do not lengthen
    // it); lights still on then stay to the end.
    const Y1 = Math.max(...D.steps.filter(s => s.post && s.dated && s.end != null).map(s => s.end));
    const NY = Y1 - Y0 + 3;
    people.forEach(x => {
      x.locAt = new Int32Array(NY).fill(-1);
      x.postAt = new Uint8Array(NY);
      for (let y = x.begin; y <= Math.min(x.fadeAt, Y1 + 1); y++) {
        let best = null, last = null;
        x.stops.forEach(s => {
          if (s.start > y) return;
          last = s;
          if (s.end >= y && (!best || s.start > best.start || (s.start === best.start && s.step > best.step))) best = s;
        });
        const cur = best || last;
        x.locAt[y - Y0] = cur.loc;
        x.postAt[y - Y0] = best && best.post ? 1 : 0;
      }
      // Heat (Alex, 2026-10-18): every post the person holds adds heat at its own city for each year it runs, concurrent
      // posts included, while the person is on the map; one person-year per city per year (two posts at one city in one
      // year still count once there). The light itself stays at the latest-started post, as above.
      const seenHeat = new Set();
      x.heatAt = [];
      x.stops.forEach(s => {
        if (!s.post) return;
        for (let y = Math.max(s.start, x.begin); y <= Math.min(s.end, x.fadeAt, Y1 + 1); y++) {
          const k = (y - Y0) * 100000 + s.loc;
          if (!seenHeat.has(k)) { seenHeat.add(k); x.heatAt.push([y - Y0, s.loc]); }
        }
      });
    });

    // ---------- Filters ----------
    const count = (arr, f) => { const m = new Map(); arr.forEach(x => { const k = f(x); m.set(k, (m.get(k) || 0) + 1); }); return m; };
    const natOrder = [...count(people, x => x.nat).entries()].sort((a, b) => (a[0] === NONE) - (b[0] === NONE) || b[1] - a[1] || a[0].localeCompare(b[0])).map(e => e[0]);
    const genderOrder = [...new Set(people.map(x => x.gender))].sort((a, b) => (a === NONE) - (b === NONE) || a.localeCompare(b));
    const periodOrder = [...new Set(people.map(x => x.period))].sort((a, b) => (a === "No arrival year") - (b === "No arrival year") || a.localeCompare(b));
    // Sector order (Alex, 2026-10-24): people with a mapped post in the sector over the full span, most first (ties in
    // priority order), as on Places; fixed, so the list never re-sorts while playing.
    const fullPeople = new Map(D.priority.map(g => [g, new Set()]));
    D.steps.filter(s => s.post && s.mapped_place).forEach(s => s.groups.forEach(g => fullPeople.get(g).add(s.pid)));
    const SECTOR_ORDER = D.priority.slice().sort((a, b) => fullPeople.get(b).size - fullPeople.get(a).size || D.priority.indexOf(a) - D.priority.indexOf(b));
    const GROUPS = [
      { key: "nat", title: "Nationality", values: natOrder, of: x => x.nat },
      { key: "gender", title: "Gender", values: genderOrder, of: x => x.gender },
      { key: "period", title: "Meyer period", values: periodOrder, of: x => x.period },
      { key: "sector", title: "Sector", values: SECTOR_ORDER, of: null, note: "A person is shown if any of their posts lists a ticked sector. Most people first (full span)." }
    ];
    const sel = { nat: new Set(natOrder), gender: new Set(genderOrder), period: new Set(periodOrder), sector: new Set(D.priority) };
    const passes = (x, skip) => GROUPS.every(g => {
      if (g.key === skip) return true;
      if (g.key === "sector") return [...x.groups].some(v => sel.sector.has(v));
      return sel[g.key].has(g.of(x));
    });
    let shown = people.slice();

    // ---------- Heat per place and year, for the people shown ----------
    let heat = [], HMAX = 1;
    function computeHeat() {
      const decay = Math.pow(0.5, 1 / G.HALF_LIFE_YEARS);
      heat = locs.map(() => new Float32Array(NY));
      shown.forEach(x => x.heatAt.forEach(([k, i]) => { heat[i][k] += 1; }));
      for (let k = 1; k < NY; k++) heat.forEach(h => { h[k] += h[k - 1] * decay; });
      // Full strength: the hottest city (its sites' heat added), so grouped sites never burn past it.
      const byCity = new Map();
      locs.forEach((l, i) => { const c = byCity.get(l.ckey); if (!c) byCity.set(l.ckey, Float32Array.from(heat[i])); else heat[i].forEach((v, k) => { c[k] += v; }); });
      HMAX = Math.max(1e-9, ...[...byCity.values()].map(h => Math.max(...h)));
    }
    // Sites grouped at the current zoom: rep[i] is the location drawn for location i (the first of its group); members of
    // each drawn location. Only sites of one city are grouped.
    let rep = locs.map((_, i) => i), members = new Map();
    function groupSites() {
      if (!leafletMap) return;
      const z = leafletMap.getZoom(), byCity = new Map();
      locs.forEach((l, i) => { if (!byCity.has(l.ckey)) byCity.set(l.ckey, []); byCity.get(l.ckey).push(i); });
      rep = locs.map((_, i) => i); members = new Map();
      byCity.forEach(is => {
        const heads = [];
        is.forEach(i => {
          const pt = leafletMap.project([locs[i].pos[1], locs[i].pos[0]], z);
          const h = heads.find(h => h.pt.distanceTo(pt) < G.SITE_GROUP_PX);
          if (h) rep[i] = h.i; else heads.push({ i, pt });
        });
      });
      rep.forEach((r, i) => { if (!members.has(r)) members.set(r, []); members.get(r).push(i); });
    }

    // ---------- State at time t ----------
    const st = { t: Y0, playing: false, raf: 0, last: 0, frames: [], work: [] };
    const yearOf = t => Math.min(Y1, Math.floor(t + 1e-9));
    const smooth = e => e * e * (3 - 2 * e);
    function alphaOf(x, t) {
      const y = Math.floor(t + 1e-9), f = t - y;
      if (y < x.begin || y > x.fadeAt) return 0;
      let a = 1;
      if (y === x.begin) a = Math.min(a, G.FADE_IN_YEARS ? f / G.FADE_IN_YEARS : 1);
      if (y === x.fadeAt) a = Math.min(a, 1 - f);
      return Math.max(0, Math.min(1, a));
    }
    // Lights: one per city for the people standing there; one each for people on the move.
    // one: the "One move at a time" state for year y ({ year, list: [{ x, from, to }], k, phase }), or null.
    function frame(t, one) {
      const y = Math.floor(t + 1e-9), f = t - y, k = y - Y0;
      const turn = one && one.year === y ? new Map(one.list.map((mv, i) => [mv.x, i])) : null;
      const lights = [], byLoc = new Map(), stars = [];
      shown.forEach(x => {
        if (k < 0 || k >= NY) return;
        const i0 = x.locAt[k]; if (i0 < 0) return;
        const i = rep[i0];
        // The birth star shows from the first moment of the birth year, even while the light is still fading in.
        if (x.birthStop && t >= x.birthStop.start && t < x.birthStop.start + G.STAR_YEARS)
          stars.push({ pos: locs[x.birthStop.loc].pos, a: 1 - (t - x.birthStop.start) / G.STAR_YEARS, x });
        const a = alphaOf(x, t); if (a <= 0) return;
        const prev = k > 0 && x.locAt[k - 1] >= 0 ? rep[x.locAt[k - 1]] : -1;
        if (turn && turn.has(x)) {
          // One move at a time: movers wait at the place they are leaving until their turn; the current one travels.
          const j = turn.get(x), at = j < one.k ? i : prev;
          if (j === one.k) {
            const e = smooth(Math.min(1, one.phase)), A = locs[prev].pos, B = locs[i].pos;
            let bl = B[0]; if (bl - A[0] > 180) bl -= 360; else if (A[0] - bl > 180) bl += 360;
            lights.push({ pos: [A[0] + (bl - A[0]) * e, A[1] + (B[1] - A[1]) * e], moving: true, people: [x], from: prev, loc: i, a });
            return;
          }
          if (!byLoc.has(at)) { const L_ = { pos: locs[at].pos, moving: false, people: [], loc: at, a: 0 }; byLoc.set(at, L_); lights.push(L_); }
          const L_ = byLoc.get(at); L_.people.push(x); L_.a = Math.max(L_.a, a);
          return;
        }
        if (!turn && prev >= 0 && prev !== i && f < G.TRAVEL_YEARS) {
          const e = smooth(f / G.TRAVEL_YEARS), A = locs[prev].pos, B = locs[i].pos;
          let bl = B[0]; if (bl - A[0] > 180) bl -= 360; else if (A[0] - bl > 180) bl += 360;   // the shorter way round
          lights.push({ pos: [A[0] + (bl - A[0]) * e, A[1] + (B[1] - A[1]) * e], moving: true, people: [x], from: prev, loc: i, a });
        } else {
          if (!byLoc.has(i)) { const L_ = { pos: locs[i].pos, moving: false, people: [], loc: i, a: 0 }; byLoc.set(i, L_); lights.push(L_); }
          const L_ = byLoc.get(i); L_.people.push(x); L_.a = Math.max(L_.a, a);
        }
      });
      const hubs = [];
      if (k >= 0 && k < NY) members.forEach((is, r) => {
        let h = 0;
        is.forEach(i => { const h0 = k > 0 ? heat[i][k - 1] : 0; h += h0 + (heat[i][k] - h0) * f; });
        h /= HMAX;
        if (h > G.HUB_MIN_HEAT) hubs.push({ pos: locs[r].pos, h, loc: r });
      });
      return { lights, stars, hubs };
    }

    // ---------- Map ----------
    const panel = document.getElementById("im-panel"), mount = document.getElementById("im-mount"), wrap = document.getElementById("im-wrap");
    function sizeMap() {
      const h = Math.max(600, innerHeight - Math.max(0, panel.getBoundingClientRect().top) - 12);
      document.documentElement.style.setProperty("--map-h", h + "px");
    }
    sizeMap();
    leafletMap = MD.map.createLeafletMap("im-mount", {
      center: [30, 0], zoom: 2, worldCopyJump: false, maxBounds: L.latLngBounds([[-60, -180], [78, 180]]), maxBoundsViscosity: 0,
      zoomSnap: 0, zoomDelta: 0.5, wheelPxPerZoomLevel: 80, wheelDebounceTime: 20, scrollWheelZoom: true, trackResize: false
    });
    MCT.trackMapSize(leafletMap);
    cartoTiles(leafletMap, "dark_nolabels");
    const setCountryNote = MCT.addCountryNote(leafletMap);
    // Place names: CARTO's dark names only if Alex's labels pick is undone; otherwise the map's own (js/map-labels.js), for
    // every city where the cohort held a post, larger places first (pick e of preview/map-labels.html, 20 Dec 2026).
    if (S.MAP_LABELS !== "cohort") { leafletMap.createPane("labels"); cartoTiles(leafletMap, "dark_only_labels", "labels"); }
    const imLabels = MCT.mapLabels.attach(leafletMap, { theme: "dark", radius: () => 3 });
    imLabels.set(MCT.mapLabels.fromRows(D.steps.filter(s => s.post), D));
    MD.map.addFullscreenControl(leafletMap, wrap);
    let cur = { lights: [], stars: [], hubs: [] }, hl = null;
    const params = { depthTest: false, blend: true, blendFunc: ADD };
    function layers() {
      const t = st.t;
      const out = G.HUB_HALO.map(([sc, al], j) =>
        new deck.ScatterplotLayer({ id: "im-hub-halo-" + j, data: cur.hubs, getPosition: d => d.pos, radiusUnits: "pixels",
          getRadius: d => (G.HUB_HALO_RADIUS[0] + G.HUB_HALO_RADIUS[1] * Math.sqrt(d.h)) * sc,
          getFillColor: d => hubColour(d.h).concat([Math.round(G.HUB_HALO_ALPHA * al * Math.min(1, 0.3 + d.h))]),
          updateTriggers: { getRadius: t, getFillColor: t }, parameters: params }));
      out.push(new deck.ScatterplotLayer({ id: "im-hub-core", data: cur.hubs, getPosition: d => d.pos, radiusUnits: "pixels", pickable: true,
        getRadius: d => G.HUB_CORE_RADIUS[0] + G.HUB_CORE_RADIUS[1] * Math.sqrt(d.h),
        getFillColor: d => hubColour(d.h).concat([Math.round(255 * Math.min(1, 0.35 + d.h))]),
        updateTriggers: { getRadius: t, getFillColor: t }, parameters: { depthTest: false } }));   // normal blending: the core keeps its colour
      out.push(new deck.IconLayer({ id: "im-stars", data: cur.stars, getPosition: d => d.pos, sizeUnits: "pixels", getSize: G.STAR_PX,
        getIcon: () => ({ id: "star", url: STAR, width: 64, height: 64, mask: true }),
        getColor: d => G.STAR_RGB.concat([Math.round(255 * d.a)]), updateTriggers: { getColor: t }, parameters: params }));
      out.push(new deck.ScatterplotLayer({ id: "im-people-halo", data: cur.lights, getPosition: d => d.pos, radiusUnits: "pixels",
        getRadius: G.PERSON_HALO_RADIUS_PX, getFillColor: d => G.PERSON_HALO_RGB.concat([Math.round(G.PERSON_HALO_ALPHA * d.a)]),
        updateTriggers: { getPosition: t, getFillColor: t }, parameters: params }));
      out.push(new deck.ScatterplotLayer({ id: "im-people", data: cur.lights, getPosition: d => d.pos, radiusUnits: "pixels",
        getRadius: d => (d.moving ? G.PERSON_MOVING_RADIUS_PX : G.PERSON_RADIUS_PX), getFillColor: d => G.PERSON_RGB.concat([Math.round(G.PERSON_ALPHA * d.a)]),
        updateTriggers: { getPosition: t, getRadius: t, getFillColor: t }, parameters: params }));
      // Invisible reach around each light, for hover and click.
      out.push(new deck.ScatterplotLayer({ id: "im-pick", data: cur.lights, getPosition: d => d.pos, radiusUnits: "pixels", pickable: true,
        getRadius: G.PICK_RADIUS_PX, getFillColor: [0, 0, 0, 1], updateTriggers: { getPosition: t }, parameters: { depthTest: false } }));
      return hl ? hl.under().concat(out, hl.over()) : out;
    }
    bundle = MD.map.attachDeckOverlay(leafletMap, mount, layers);
    // Highlight (js/map-highlight.js): the switch and the search box, over the glowing places of the year shown.
    const hubCity = r => { const pl = D.places.get(locs[r].name); return pl && pl.city ? pl.city : null; };
    const postCities = MCT.mapLabels.fromRows(D.steps.filter(s => s.post), D).map(p => ({ lat: p.lat, lon: p.lon, r: 3, text: p.text }));
    hl = MCT.mapHighlight.attach(leafletMap, { controls: document.getElementById("im-controls"), toggle: true, search: true, labels: imLabels,
      findable: () => postCities,
      sync: () => bundle.syncDeck(), dots: () => cur.hubs.map(d => ({ lat: d.pos[1], lon: d.pos[0], text: hubCity(d.loc),
        r: G.HUB_CORE_RADIUS[0] + G.HUB_CORE_RADIUS[1] * Math.sqrt(d.h) })) });
    groupSites();
    MD.map.installParchmentFit(leafletMap, mount, {
      latSouth: -57, latNorth: 69, centerLng: 0,
      worldBounds: L.latLngBounds([[-60, -180], [78, 180]]), panBounds: L.latLngBounds([[-90, -540], [90, 540]]),
      panViscosity: 0, alwaysPannable: true, minZoomBelowFit: 1, titleEl: null, controlsEl: null
    });
    addEventListener("resize", () => { sizeMap(); leafletMap.invalidateSize({ pan: false }); });
    addEventListener("pagehide", () => bundle.deck.finalize());

    // ---------- Time strip ----------
    const slider = document.getElementById("im-year"), playEl = document.getElementById("im-play"), speedEl = document.getElementById("im-speed");
    slider.min = Y0; slider.max = Y1; slider.step = 0.05;
    speedEl.min = 0.25; speedEl.max = 5; speedEl.step = 0.25; speedEl.value = G.SPEED_DEFAULT;
    let mode = "all";                                   // "all": all moves each year; "one": one move at a time
    const perMove = () => 1 / +speedEl.value;           // seconds per move (one at a time); a year with no moves takes the same
    const speedText = () => { document.getElementById("im-speed-label").textContent = mode === "one" ? perMove().toFixed(2) + " s per move" : (+speedEl.value) + " years a second"; };
    speedEl.addEventListener("input", speedText); speedText();
    // One move at a time: the year's moves (people shown whose light changes place this year: another city, or another
    // site drawn apart at this zoom), in surname order.
    const cityName = i => (D.places.get(locs[i].name) || {}).city || locs[i].name.split(",")[0];
    const shortName = i => (members.get(i) || [i]).length === 1 && locs[i].site ? locs[i].site.split(" (")[0] + " (" + cityName(i) + ")" : cityName(i);
    function movesOf(y) {
      const k = y - Y0; if (k <= 0 || k >= NY) return [];
      return shown.filter(x => x.locAt[k - 1] >= 0 && x.locAt[k] >= 0 && rep[x.locAt[k - 1]] !== rep[x.locAt[k]] && y <= x.fadeAt)
        .map(x => ({ x, from: rep[x.locAt[k - 1]], to: rep[x.locAt[k]] }))
        .sort((a, b) => a.x.name.localeCompare(b.x.name) || a.x.pid.localeCompare(b.x.pid));
    }
    const moveNowEl = document.getElementById("im-move-now");
    function showMoveNow() {
      const o = st.one, mv = mode === "one" && o && o.year === yearOf(st.t) && o.k < o.list.length ? o.list[o.k] : null;
      const txt = mv ? mv.x.name + ": " + shortName(mv.from) + " \u2192 " + shortName(mv.to) : "";
      if (moveNowEl.textContent !== txt) { moveNowEl.textContent = txt; moveNowEl.title = txt; }
    }
    let shownYear = null;
    function show(t) {
      const t0 = performance.now();
      st.t = Math.max(Y0, Math.min(Y1 + 0.999, t));
      slider.value = Math.min(Y1, st.t);
      cur = frame(st.t, mode === "one" ? st.one : null);
      showMoveNow();
      const y = yearOf(st.t);
      if (y !== shownYear) { shownYear = y; renderNow(); }
      bundle.syncDeck();
      if (pinned) refreshCard();
      st.work.push(performance.now() - t0); if (st.work.length > 600) st.work.shift();
    }
    function tick(now) {
      if (!st.playing) return;
      const dt = Math.min(0.1, (now - st.last) / 1000);
      st.frames.push(now - st.last); if (st.frames.length > 600) st.frames.shift();
      st.last = now;
      const next = st.t + dt * +speedEl.value;
      if (next >= Y1 + 0.999) { show(Y1 + 0.999); stop(); return; }
      show(next);
      st.raf = requestAnimationFrame(tick);
    }
    // One move at a time: within a year the time stands still while its moves play; heat and fading follow the year's
    // progress through its moves.
    function startOne(y) { st.one = { year: y, list: movesOf(y), k: 0, phase: 0, el: 0 }; }
    function tickOne(now) {
      if (!st.playing) return;
      const dt = Math.min(0.1, (now - st.last) / 1000);
      st.frames.push(now - st.last); if (st.frames.length > 600) st.frames.shift();
      st.last = now;
      let o = st.one;
      if (!o || o.year !== yearOf(st.t)) { startOne(yearOf(st.t)); o = st.one; }
      let done;
      if (o.list.length) {
        o.phase += dt / perMove();
        while (o.phase >= 1 && o.k < o.list.length) { o.phase -= 1; o.k += 1; }
        done = o.k >= o.list.length;
      } else { o.el += dt; done = o.el >= perMove(); }
      if (done) {
        if (o.year >= Y1) { st.one = null; show(Y1 + 0.999); stop(); return; }
        startOne(o.year + 1); o = st.one;
      }
      const prog = o.list.length ? (o.k + Math.min(1, o.phase)) / o.list.length : o.el / perMove();
      show(o.year + Math.min(0.999, prog));
      st.raf = requestAnimationFrame(tickOne);
    }
    function play() {
      if (st.t >= Y1) { st.one = null; show(Y0); }      // at the end of the slider (or of the run), Play starts again from the beginning
      st.playing = true; playEl.textContent = "Pause"; st.last = performance.now();
      st.raf = requestAnimationFrame(mode === "one" ? tickOne : tick);
    }
    function stop() { st.playing = false; cancelAnimationFrame(st.raf); playEl.textContent = "Play"; }
    playEl.addEventListener("click", () => (st.playing ? stop() : play()));
    slider.addEventListener("input", () => { stop(); st.one = null; show(+slider.value); });
    const modeSeg = document.getElementById("im-mode-seg");
    modeSeg.addEventListener("click", e => {
      const b = e.target.closest("button[data-mm]"); if (!b || b.dataset.mm === mode) return;
      stop(); mode = b.dataset.mm; st.one = null;
      modeSeg.querySelectorAll("button").forEach(x => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", String(on)); });
      speedText(); show(Math.floor(st.t + 1e-9));
    });

    // ---------- Wording ----------
    const list = a => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
    function groupText(g) {
      const on = g.values.filter(v => sel[g.key].has(v)), off = g.values.filter(v => !sel[g.key].has(v));
      if (!off.length) return null;
      if (!on.length) return g.title.toLowerCase() + ": none";
      return g.title.toLowerCase() + ": " + (off.length < on.length ? "all except " + list(off) : list(on));
    }
    function renderStatus() {
      const parts = GROUPS.map(groupText).filter(Boolean);
      const T = k => shown.reduce((a, x) => a + x.tally[k], 0);
      const noBirth = shown.filter(x => !x.birthStop).length;
      const who = shown.length === people.length
        ? "All " + P.fmtInt(people.length) + " people on the Career Trajectory sheet, Hurd, Meyer and Whitehorn included"
        : P.fmtInt(shown.length) + " of the " + P.fmtInt(people.length) + " people on the Career Trajectory sheet (" + parts.join("; ") + ")";
      setCountryNote(MCT.countryNote(T("countryOnly"), false));
      document.getElementById("im-status").textContent = who + ", " + Y0 + "–" + Y1 + ". Left out of the movement: " +
        P.plural(T("undated"), "undated step") + ", " + P.plural(T("areaOnly"), "dated step") + " recorded only to a region or an area, " +
        P.plural(T("countryOnly"), "step") + " recorded only as a country (counted, never placed) and " +
        P.plural(T("unmappable"), "step") + " at places that cannot be mapped; " + P.plural(T("split"), "step") + " recorded at several cities " +
        (T("split") === 1 ? "takes" : "take") + " the first of them. A star marks a birthplace in the birth year; " + P.plural(noBirth, "person", "people") +
        " with no recorded city birthplace start at their earliest dated city step. A light fades out in the death year or, with no death year, the year after the last step ends; a post with no end year runs until the next post or death." +
        " One move at a time: moves are recorded by year, not month, so the order within a year is not known; they play in surname order.";
    }
    function renderNow() {
      const y = yearOf(st.t), k = y - Y0;
      let alive = 0, active = 0;
      shown.forEach(x => { if (x.locAt[k] >= 0 && y <= x.fadeAt) { alive++; if (x.postAt[k]) active++; } });
      document.getElementById("im-yearlabel").textContent = y;
      document.getElementById("im-bigyear").textContent = y;
      document.getElementById("im-now").textContent = "In " + y + ": " + P.plural(alive, "person", "people") + " on the map, " + P.fmtInt(active) + " of them holding a post.";
    }

    // ---------- Filters panel (the Places Show-panel pattern: kit .map-filters rows, click to toggle) ----------
    const filtersEl = document.getElementById("im-filter-list");
    // Sections start closed, so the panel keeps clear of the eastern United States; each keeps its state across redraws.
    const openSec = new Set();
    // The panel and each section's list keep their scroll position across a redraw (Alex, 2026-10-24: ticking an item
    // low in a list, or "only", or the counts changing during Play, used to send it back to the top).
    const panelEl = document.getElementById("im-filters");
    function renderFilters() {
      const keep = { panel: panelEl.scrollTop, lists: new Map([...filtersEl.querySelectorAll(".section[data-g]")].map(sec => [sec.dataset.g, sec.querySelector(".listbox").scrollTop])) };
      filtersEl.innerHTML = GROUPS.map(g => {
        const counts = new Map();
        people.forEach(x => {
          if (!passes(x, g.key)) return;
          if (g.key === "sector") x.groups.forEach(v => counts.set(v, (counts.get(v) || 0) + 1));
          else counts.set(g.of(x), (counts.get(g.of(x)) || 0) + 1);
        });
        const nOn = g.values.filter(v => sel[g.key].has(v)).length;
        return '<div class="section" data-g="' + g.key + '" data-open="' + openSec.has(g.key) + '"><div class="section-head"><svg class="chevron" viewBox="0 0 10 10"><path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>' +
          '<span class="section-title">' + g.title + '</span><span class="section-badge">' + nOn + " / " + g.values.length + "</span></div>" +
          '<div class="section-body">' + (g.note ? '<p class="cp-note">' + g.note + "</p>" : "") +
          '<div class="im-sec-tools"><button type="button" class="im-link" data-all="' + g.key + '">All</button> · <button type="button" class="im-link" data-none="' + g.key + '">None</button></div>' +
          '<div class="listbox">' + g.values.map(v => {
            const on = sel[g.key].has(v), c = counts.get(v) || 0;
            return '<div class="row' + (c ? "" : " is-dim") + '" data-f="' + g.key + '" data-v="' + esc(v) + '" role="checkbox" aria-checked="' + on + '" tabindex="0">' +
              '<input type="checkbox" tabindex="-1" aria-hidden="true"' + (on ? " checked" : "") + ">" + (g.key === "sector" ? '<span class="pip" style="background:' + D.colours.get(v) + '"></span>' : "") +
              '<span class="lbl">' + esc(v) + '</span><span class="badge">' + P.fmtInt(c) + '</span><button type="button" class="im-link im-only" tabindex="-1" title="Show only ' + esc(v) + '">only</button></div>';
          }).join("") + "</div></div></div>";
      }).join("");
      filtersEl.querySelectorAll(".section[data-g]").forEach(sec => { if (keep.lists.has(sec.dataset.g)) sec.querySelector(".listbox").scrollTop = keep.lists.get(sec.dataset.g); });
      panelEl.scrollTop = keep.panel;
      const all = GROUPS.every(g => g.values.every(v => sel[g.key].has(v))), none = GROUPS.every(g => !sel[g.key].size);
      document.getElementById("im-filter-badge").textContent = P.fmtInt(shown.length) + " / " + P.fmtInt(people.length);
      document.getElementById("im-filter-all").disabled = all;
      document.getElementById("im-filter-clear").disabled = none;
    }
    function applyFilters() {
      shown = people.filter(x => passes(x));
      computeHeat();
      if (st.one) st.one = null;
      shownYear = null;
      renderFilters(); renderStatus(); unpin();
      show(st.t);
    }
    filtersEl.addEventListener("click", e => {
      const h = e.target.closest(".section-head");
      if (h) {
        const sec = h.parentElement, open = sec.dataset.open !== "true";
        sec.dataset.open = String(open); open ? openSec.add(sec.dataset.g) : openSec.delete(sec.dataset.g);
        return;
      }
      const allB = e.target.closest("[data-all]"), noneB = e.target.closest("[data-none]");
      if (allB) { const g = GROUPS.find(x => x.key === allB.dataset.all); sel[g.key] = new Set(g.values); applyFilters(); return; }
      if (noneB) { sel[noneB.dataset.none].clear(); applyFilters(); return; }
      const r = e.target.closest(".row[data-f]"); if (!r) return;
      if (e.target.closest(".im-only")) { sel[r.dataset.f] = new Set([r.dataset.v]); applyFilters(); return; }   // this item only, in its section
      const set = sel[r.dataset.f]; set.has(r.dataset.v) ? set.delete(r.dataset.v) : set.add(r.dataset.v);
      applyFilters();
    });
    filtersEl.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.closest(".row[data-f]")) { e.preventDefault(); e.target.click(); } });
    document.getElementById("im-filter-all").addEventListener("click", () => { GROUPS.forEach(g => { sel[g.key] = new Set(g.values); }); applyFilters(); });
    document.getElementById("im-filter-clear").addEventListener("click", () => { GROUPS.forEach(g => sel[g.key].clear()); applyFilters(); });

    // ---------- Hover and click ----------
    const tip = document.getElementById("im-tip"), card = document.getElementById("im-card");
    L.DomEvent.disableClickPropagation(card); L.DomEvent.disableScrollPropagation(card);
    // The site and its city; sites grouped at this zoom are listed after the city.
    const placeName = i => {
      const city = MCT.placeLabel(D.places.get(locs[i].name)).full || locs[i].name, ms = members.get(i) || [i];
      if (ms.length === 1) return locs[i].site ? locs[i].site + ", " + city : city;
      const sites = [...new Set(ms.map(j => locs[j].site).filter(Boolean))], point = ms.some(j => !locs[j].site);
      return city + " \u00b7 " + ms.length + " sites grouped at this zoom (zoom in to separate them): " + sites.join("; ") + (point ? "; the city point" : "");
    };
    const peopleAt = i => cur.lights.filter(l => !l.moving && l.loc === i).flatMap(l => l.people);
    const names = (xs, max) => { const s = xs.map(x => x.name).sort((a, b) => a.localeCompare(b)); return esc(s.slice(0, max).join("; ")) + (s.length > max ? "; and " + (s.length - max) + " more — click for the full list" : ""); };
    // The light nearest the pointer (lights at neighbouring cities overlap at world scale), else the hub under it.
    function pickAt(pt) {
      const os = bundle.deck.pickMultipleObjects({ x: pt.x, y: pt.y, radius: 4, depth: 30, layerIds: ["im-pick", "im-hub-core"] }).filter(o => o.object);
      const d = o => { const q = leafletMap.latLngToContainerPoint([o.object.pos[1], o.object.pos[0]]); return Math.hypot(q.x - pt.x, q.y - pt.y); };
      // Within a pixel (neighbouring cities at world scale), the light with more people wins.
      const lights = os.filter(o => o.object.people).sort((a, b) => Math.round(d(a)) - Math.round(d(b)) || b.object.people.length - a.object.people.length);
      if (lights.length) return lights[0].object;
      const hubs = os.filter(o => o.object.h != null).sort((a, b) => d(a) - d(b));
      return hubs.length ? hubs[0].object : null;
    }
    function tipHtml(o) {
      const y = yearOf(st.t);
      if (o.h != null) {
        const here = peopleAt(o.loc);
        return "<b>" + esc(placeName(o.loc)) + "</b>, " + y + "<br>" + (here.length ? P.plural(here.length, "person", "people") + " here: " + names(here, 8) : "No one shown is here this year; the glow is cooling.") +
          "<br><i>Glow: " + Math.round(100 * o.h) + "% of the hottest moment</i>";
      }
      if (o.moving) { const x = o.people[0]; return "<b>" + esc(x.name) + "</b>, " + y + "<br>Moving from " + esc(placeName(o.from)) + " to " + esc(placeName(o.loc)); }
      return "<b>" + esc(placeName(o.loc)) + "</b>, " + y + "<br>" + names(o.people, 8);
    }
    leafletMap.on("mousemove", e => {
      const o = pickAt(e.containerPoint);
      if (!o) { tip.hidden = true; return; }
      tip.innerHTML = tipHtml(o);
      tip.style.left = (e.containerPoint.x + 14) + "px"; tip.style.top = (e.containerPoint.y + 14) + "px"; tip.hidden = false;
    });
    leafletMap.on("mouseout", () => { tip.hidden = true; });
    // Click a light of one person: their Career Paths view. A shared light or a hub: a pinned list of the people there.
    let pinned = null;
    function refreshCard() {
      const here = pinned.loc != null ? peopleAt(pinned.loc).sort((a, b) => a.name.localeCompare(b.name)) : [];
      card.innerHTML = '<div class="corner-icons"><button class="close-btn" aria-label="Close">&times;</button></div>' +
        '<div class="anchor singleton">' + esc(placeName(pinned.loc)) + "</div>" +
        '<div class="place-line">' + yearOf(st.t) + " · " + P.plural(here.length, "person", "people") + " here</div>" +
        '<div class="im-card-list">' + (here.length ? here.map(x => '<a href="#paths/' + x.pid + '">' + esc(x.name) + "</a>").join("") : "<p>No one shown is here this year.</p>") + "</div>";
      card.querySelector(".close-btn").onclick = unpin;
      const pt = leafletMap.latLngToContainerPoint([locs[pinned.loc].pos[1], locs[pinned.loc].pos[0]]);
      const w = card.offsetWidth, h = card.offsetHeight, mw = mount.clientWidth, mh = mount.clientHeight;
      let x = pt.x + 16; if (x + w > mw - 8) x = pt.x - 16 - w;
      card.style.left = Math.max(8, x) + "px"; card.style.top = Math.max(8, Math.min(mh - h - 8, pt.y - 12)) + "px";
    }
    function unpin() { pinned = null; card.style.display = "none"; }
    leafletMap.on("click", e => {
      const o = pickAt(e.containerPoint);
      if (!o) { unpin(); return; }
      if (o.people && o.people.length === 1) { stop(); location.hash = "#paths/" + o.people[0].pid; return; }
      pinned = { loc: o.loc }; card.style.display = "block"; tip.hidden = true; refreshCard();
    });
    leafletMap.on("move zoom", () => { if (pinned) refreshCard(); });
    // Sites group and split with the zoom (registered here, after everything show() uses is set up).
    leafletMap.on("zoomend", () => { groupSites(); if (pinned) unpin(); show(st.t); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && pinned) unpin(); });
    card.addEventListener("click", e => { if (e.target.closest("a[href^='#paths/']")) { stop(); unpin(); } });

    // ---------- Fullscreen: the time strip moves onto the map, as on Places ----------
    const controlsEl = document.getElementById("im-controls"), homeAnchor = document.createComment("im-controls");
    controlsEl.parentNode.insertBefore(homeAnchor, controlsEl);
    document.addEventListener("fullscreenchange", () => {
      const fs = document.fullscreenElement === wrap;
      if (fs) { wrap.appendChild(controlsEl); controlsEl.classList.add("is-fs"); }
      else if (controlsEl.parentNode === wrap) { homeAnchor.parentNode.insertBefore(controlsEl, homeAnchor.nextSibling); controlsEl.classList.remove("is-fs"); }
      document.getElementById("im-bigyear").hidden = !fs;
      setTimeout(() => { leafletMap.invalidateSize({ pan: false }); bundle.syncDeck(); }, 60);
    });

    // ---------- Show and hide ----------
    MCT.onShow = MCT.onShow || {};
    MCT.onShow.motion = () => { sizeMap(); leafletMap.invalidateSize({ pan: false }); dispatchEvent(new Event("resize")); bundle.syncDeck(); };
    MCT.onHide = MCT.onHide || {};
    MCT.onHide.motion = stop;
    applyFilters();
    show(Y0);
    // Debug and test handle (headless checks).
    MCT._im = { map: () => leafletMap, st, people, mode: () => mode, movesOf, SECTOR_ORDER, locs, range: [Y0, Y1], show, play, stop, sel, GROUPS, applyFilters,
                shownCount: () => shown.length, cur: () => cur, heat: () => heat, hottest: n => locs.map((l, i) => [l.name, Math.max(...heat[i])]).sort((a, b) => b[1] - a[1]).slice(0, n || 5) };
  }

  MCT.registerTab("motion", init);
})(window);
