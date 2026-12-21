/* places-map.js: the Places tab. Hotspots of the analytical cohort's posts (birth and medical degree are
   not posts). City places are dots grouped by location (coordinates); region and area places are outlines; places recorded only as a country are counted, never drawn (Alex, 2026-10-30).
   Exact sites (Alex, 2026-11-01): a city post (or degree) sits at its institution's site where the Institution Locations
   sheet gives one for its years, otherwise at the city point. Sites of one city whose dots overlap at the current zoom
   are drawn as one dot (people counted once), which splits as the map zooms in, so the world view shows one dot per
   city as before; the tooltip and drawer name the site, or the sites grouped.
   Time and sector controls (Alex, 2026-10-16):
   - Time: Full span (default; every post, dated or not), Single year, or Decade. A year or decade shows the places
     where a cohort member held a DATED post overlapping that time; a post with no end year counts in its start year
     only (nothing is assumed about how long it lasted). Undated posts are left out of year and decade views.
     Play steps year by year (decade by decade in Decade mode) at a user speed.
   - Sectors: any of the 24 colour groups. A post appears if it lists a ticked sector (any listed sector, as in
     the Overview's "Every sector a post belongs to").
   - Colour, one scheme in every view (Alex, 2026-10-16): each post dot is a pie of its people by map colour among the
     ticked sectors: a post counts under the first ticked sector it lists, by priority (with every sector ticked, its
     map colour). One ticked sector: a solid dot in its colour. An outline takes the colour of the ticked sector with
     the most people there. "In use: first–last year" is in the hover box and the drawer.
   Size = people at the place for the chosen time and sectors (MD.palette.dotRadius, binned).
   Single year and Decade with no sector: each post dot is a pie of its people by map colour (first sector by priority),
   slices proportional to people, earliest first, clockwise from 12 o'clock as on Career Paths (Alex, 2026-10-16).
   Regions and areas (outlines): off by default ("Regions and areas"); off, they are
   neither drawn nor counted, and the caption says how many posts and people are hidden.
   "Show" panel (Alex, 2026-10-16): Birth, Medical degree and the 24 sectors are tick boxes, all ticked by default,
   with Select all and Clear all. A kind shows only if ticked; a post shows if it lists a ticked sector; nothing
   ticked: an empty map. A birth is a small filled star at the birthplace, a degree a small filled diamond where the
   person qualified, shown only in their own year (Single year) or decade (Decade); Full span shows them all. Posts
   are always drawn on top. Undated events are left out of years and decades. Events recorded only to a region, country or area show at the outline's reference point, only
   when outlines are shown.
   Moves (tick box "Moves", ticked by default; Alex, 2026-10-16; career moves 2026-11-01): in Single year and Decade, each
   career move that changed place (a new position at a different site, city or region from the previous one) in the
   chosen year or decade (data/moves.json, everyone) is drawn in the Career Paths route style (dashed oxblood line,
   faint arrows, slight bow), lighter for busy years (MCT.STYLE.PLACES_MOVE_*: 1 px, smaller and sparser arrows),
   from each place left to the place reached. In Single year a line appears in its year at full strength and stays
   one more year, much fainter. A move shows only if its new position is in a ticked sector; with regions and areas
   hidden, a move to or from one is hidden. Moves that stay at the same place are counted in the text, not drawn.
   Full span draws no lines. Hover a line for the person, the year and the posts at each end.
   Play in Single year (Alex, 2026-10-16): "One move at a time" (default) plays each year's moves one after another in
   surname order (moves are recorded by year, not month): each line draws itself from the place left to the place
   reached, the person leaving the old place as it starts and arriving as it ends, then fades as the next begins; the
   year advances once all its moves have played, and a year with no moves passes at the normal pace. A person moving
   twice in a year rests at the in-between place for one move's length before their second line starts. The speed slider
   sets the time per move (0.8 / speed seconds: 0.4 s at the default). "All moves each year": one year per step.
   Click a place to list its people for the chosen time and sectors in the right drawer; click empty map to close.
   Exploratory map: pans freely, parchment fit, init on first open, resize on show, finalize on teardown.
   Findings layer (Alex, 2026-12-17, plan decision 2): a menu in the controls turns on one report's map
   (js/findings-layers.js); #places/<layer id> opens it. While a layer is on, its circles replace everything else on the
   map, the time controls and the Show panel are hidden, and the caption, legend, hover and drawer are the layer's own,
   with its own counts. "None" returns the map exactly as it was. */
(function (window) {
  "use strict";
  const MCT = window.MCT, P = MD.plot, C = MD.palette, S = MCT.STYLE;
  const esc = t => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const rgb = (h, a) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a == null ? 255 : a];
  const DRAWER_W = 380;

  function init(D) {
    const outlinesReady = fetch("data/outlines.geojson?v=" + MCT.ASSET_V).then(r => r.json());
    // Maps draw and count everyone on the sheet, Hurd, Meyer and Whitehorn included (Alex, 2026-10-16).
    // Country-level posts (Alex, 2026-10-30) are counted, never drawn: the map draws placed posts only, while the sector
    // counts and their order still include posts recorded only as a country.
    const posts = D.steps.filter(s => s.post && s.placed);                      // one row per place, drawn
    const postsCounted = D.steps.filter(s => s.post && s.mapped_place);         // for counts by sector
    const postSteps = D.steps.filter(s => s.post && s.original);                 // one per original step
    const cityKey = s => s.lat + "," + s.lon, placeKey = s => (s.precision === "City" ? cityKey(s) : s.mapped_place);
    const dated = posts.filter(s => s.dated);
    // Births and medical degrees (one row each; a degree split across places keeps each row).
    const events = D.steps.filter(s => !s.post && s.placed);
    const kindOf = s => (s.stage === "Birth" ? "Birth" : "Medical degree");
    const Y_MIN = Math.min(...dated.map(s => s.start), ...events.filter(s => s.dated).map(s => s.start));
    const Y_MAX = Math.max(...dated.map(s => s.map_end));
    const noBirthplace = D.people.filter(p => !events.some(s => s.pid === p.pid && s.stage === "Birth")).length;
    // Sector order for the panel: people over the full span, largest first; fixed, so the list never moves.
    const fullPeople = new Map(D.priority.map(g => [g, new Set()]));
    postsCounted.forEach(s => s.groups.forEach(g => fullPeople.get(g).add(s.pid)));
    const SECTOR_ORDER = D.priority.slice().sort((a, b) => fullPeople.get(b).size - fullPeople.get(a).size || D.priority.indexOf(a) - D.priority.indexOf(b));
    const PLAIN = MD.plot.NAVY;   // fallback outline colour only
    const D_MIN = Math.floor(Y_MIN / 10) * 10, D_MAX = Math.floor(Y_MAX / 10) * 10;

    // Years in use of each place over every post (the colouring with no sector selected): earliest start to latest end
    // among dated posts there with an end year.
    const fullSpan = new Map();
    posts.forEach(s => {
      if (!s.dated || s.end == null) return;
      const k = placeKey(s), e = fullSpan.get(k) || { earliest: Infinity, latest: -Infinity };
      e.earliest = Math.min(e.earliest, s.start); e.latest = Math.max(e.latest, s.end); fullSpan.set(k, e);
    });

    // ---------- State ----------
    const st = { mode: "full", year: 1925, decade: 1930, sectors: new Set(D.priority), kinds: new Set(["Birth", "Medical degree", "Moves"]), playing: false, timer: null, moveMode: "one", anim: null };
    // Regions and areas: a tick box in the Show panel (off by default; Alex, 2026-10-16; countries left out 2026-10-30).
    Object.defineProperty(st, "outlines", { get: () => st.kinds.has("Regions") });
    const KINDS = ["Birth", "Medical degree"];          // events
    const ITEM_KINDS = KINDS.concat(["Moves", "Regions"]);   // the non-sector tick boxes
    const nothing = () => !st.sectors.size && !st.kinds.size;
    const showPosts = () => st.sectors.size > 0;
    const showKind = k => st.kinds.has(k);
    const showsEvents = () => KINDS.some(showKind);
    const windowOf = () => (st.mode === "year" ? [st.year, st.year] : st.mode === "decade" ? [st.decade, st.decade + 9] : null);
    // A post's years on the map run from its start to its map end year (js/data.js: a post with no end year runs until
    // the person's next dated post or death, whichever comes first, else its start year only).
    const inWindow = (s, w) => !w || (s.dated && s.start <= w[1] && s.map_end >= w[0]);
    const inSectors = s => s.groups.some(g => st.sectors.has(g));
    const allSectors = () => st.sectors.size === D.priority.length;
    // Ticked sectors that drive the colouring: none when all are ticked (then the default colourings apply).
    const selSectors = () => (allSectors() ? [] : D.priority.filter(g => st.sectors.has(g)));
    // The sector a post is drawn under: its first ticked sector by priority (its map colour when all are ticked).
    const drawGroup = s => (st.sectors.has(s.colour_group) ? s.colour_group : D.priority.find(g => s.groups.includes(g) && st.sectors.has(g)));

    // ---------- Aggregate the filtered rows: one entry per city location, one per outlined place ----------
    let cities = [], areas = [];
    function aggregate(rows) {
      const m = new Map();
      rows.forEach(s => {
        const k = placeKey(s);
        if (!m.has(k)) m.set(k, { key: k, rows: [], names: new Set(), lon: s.lon, lat: s.lat, ckey: s.clat + "," + s.clon, precision: s.precision });
        const e = m.get(k); e.rows.push(s); e.names.add(s.mapped_place);
      });
      return [...m.values()].map(e => {
        const span = fullSpan.get(e.key);
        e.earliest = span ? span.earliest : null; e.latest = span ? span.latest : null;
        return finish(e);
      });
    }
    // People and the sector pie of an entry (one site, or several grouped).
    function finish(e) {
      e.n = new Set(e.rows.map(s => s.pid)).size;
      // People by map colour (first sector by priority), earliest first (for the no-sector year and decade pies).
      const byColour = new Map();
      e.rows.forEach(s => {
        const g = drawGroup(s), c = byColour.get(g) || { g, pids: new Set(), t: Infinity };
        c.pids.add(s.pid); c.t = Math.min(c.t, s.dated ? s.start : Infinity); byColour.set(g, c);
      });
      e.byColour = [...byColour.values()].sort((a, b) => a.t - b.t || D.priority.indexOf(a.g) - D.priority.indexOf(b.g))
        .map(c => ({ g: c.g, n: c.pids.size }));
      e.name = [...e.names][0];
      return e;
    }
    // Sites of one city whose dots overlap at Leaflet zoom z are grouped into one entry (Alex, 2026-11-01): largest first,
    // each joins the first group whose dot it overlaps; a group sits at its largest site and counts its people once.
    // Different cities are never grouped. Recomputed on zoom, so the groups split as the map zooms in.
    function clusterAt(list, z, radius) {
      const byCity = new Map();
      list.forEach(e => { if (!byCity.has(e.ckey)) byCity.set(e.ckey, []); byCity.get(e.ckey).push(e); });
      const out = [];
      byCity.forEach(es => {
        if (es.length === 1) { out.push(es[0]); return; }
        const groups = [];
        es.slice().sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1)).forEach(e => {
          const pt = map.project([e.lat, e.lon], z);
          const g = groups.find(g => g.pt.distanceTo(pt) < radius(g.n) + radius(e.n));
          if (g) { g.members.push(e); g.n = new Set(g.members.flatMap(x => x.rows.map(r => r.pid))).size; }
          else groups.push({ pt, n: e.n, members: [e] });
        });
        groups.forEach(g => {
          if (g.members.length === 1) { out.push(g.members[0]); return; }
          const ms = g.members, top = ms[0], yrs = ms.filter(x => x.earliest != null);
          const c = { key: "group|" + ms.map(x => x.key).sort().join("+"), members: ms, rows: ms.flatMap(x => x.rows),
                      names: new Set(ms.flatMap(x => [...x.names])), lon: top.lon, lat: top.lat, ckey: top.ckey, precision: top.precision,
                      earliest: yrs.length ? Math.min(...yrs.map(x => x.earliest)) : null, latest: yrs.length ? Math.max(...yrs.map(x => x.latest)) : null };
          if (top.event) Object.assign(c, { event: true, kind: top.kind, strong: top.strong });
          out.push(top.event ? Object.assign(c, { n: new Set(c.rows.map(r => r.pid)).size, name: top.name }) : finish(c));
        });
      });
      return out.sort((a, b) => b.n - a.n);
    }
    // The entries drawn now: grouped for the current zoom (cached until the data or the zoom changes).
    const shownCache = { cities: null, ev: null, z: null };
    function shown() {
      const z = Math.round(map.getZoom() * 4) / 4;
      if (shownCache.src !== cities || shownCache.evSrc !== st.eventEntries || shownCache.z !== z) {
        shownCache.src = cities; shownCache.evSrc = st.eventEntries; shownCache.z = z;
        shownCache.cities = clusterAt(cities, z, n => C.dotRadius(n, z));
        shownCache.ev = clusterAt((st.eventEntries || []).map(e => Object.assign({}, e, { ckey: e.kind + "|" + e.ckey })), z, () => 4.5);
      }
      return shownCache;
    }
    function recompute() {
      const w = windowOf();
      let all = showPosts() ? posts.filter(s => inWindow(s, w) && inSectors(s)) : [];
      const a = animNow();
      if (a && showPosts()) {
        // One move at a time: a mover is at the old place until their line starts and at the new one once it ends.
        const remove = new Set(), add = [];
        a.list.forEach((mv, i) => {
          if (i >= a.k) remove.add(mv.b);                                            // not yet arrived
          if (i < a.k || (i === a.k && !a.resting)) mv.from.forEach(r => remove.add(r));   // left (line started or done)
          else mv.from.forEach(r => { if (r.post && inSectors(r)) add.push(r); });  // still at the old place
        });
        const have = new Set(all);
        all = all.filter(r => !remove.has(r)).concat(add.filter(r => !have.has(r)));
      }
      st.hidden = st.outlines ? [] : all.filter(s => s.precision !== "City");
      const rows = st.outlines ? all : all.filter(s => s.precision === "City");
      cities = aggregate(rows.filter(s => s.precision === "City")).sort((a, b) => b.n - a.n);   // larger first, smaller on top
      areas = aggregate(rows.filter(s => s.precision !== "City"));
      st.rows = rows;
      // Events: shown at full strength in their year (or decade), faintly after it; all faintly over the full span.
      const shown = events.filter(s => showKind(kindOf(s)) && (st.outlines || s.precision === "City") && (!w || (s.dated && s.start >= w[0] && s.start <= w[1])));
      const m = new Map();
      shown.forEach(s => {
        const strong = true, k = kindOf(s) + "|" + s.lat + "," + s.lon + "|" + strong;
        if (!m.has(k)) m.set(k, { key: k, event: true, kind: kindOf(s), strong, lon: s.lon, lat: s.lat, ckey: s.clat + "," + s.clon, precision: s.precision, rows: [], names: new Set() });
        const e = m.get(k); e.rows.push(s); e.names.add(s.mapped_place);
      });
      st.eventEntries = [...m.values()].map(e => { e.n = new Set(e.rows.map(s => s.pid)).size; e.name = [...e.names][0]; return e; });
      st.moveSegs = a ? animSegs(a) : moveSegments(w);
      st.undatedEvents = w ? events.filter(s => !s.dated && showKind(kindOf(s)) && (st.outlines || s.precision === "City")).length : 0;
    }

    // ---------- Map ----------
    const panel = document.getElementById("pl-panel"), mount = document.getElementById("pl-mount"), drawer = document.getElementById("pl-drawer");
    function sizeMap() {
      const h = Math.max(600, innerHeight - Math.max(0, panel.getBoundingClientRect().top) - 12);
      document.documentElement.style.setProperty("--map-h", h + "px");
    }
    sizeMap();
    const map = MD.map.createLeafletMap("pl-mount", {
      center: [30, 0], zoom: 2, worldCopyJump: false, maxBounds: L.latLngBounds([[-60, -180], [78, 180]]), maxBoundsViscosity: 0,
      zoomSnap: 0, zoomDelta: 0.5, wheelPxPerZoomLevel: 80, wheelDebounceTime: 20, scrollWheelZoom: true, trackResize: false
    });
    MCT.trackMapSize(map);   // keep Leaflet's size in step with its box (js/map-size.js)
    MD.map.addPositronTiles(map, { noWrap: true, style: MCT.mapLabels.basemap() });   // no names: the map draws its own (js/map-labels.js)
    MD.map.addFullscreenControl(map, document.getElementById("pl-wrap"));
    MD.map.addCountryBorders(map, { url: "kit/data/ne_110m_admin_0_boundary_lines_land.geojson" });
    const setCountryNote = MCT.addCountryNote(map);
    let selected = null, outlineGeo = new Map(), outlineFeatures = [];

    // A place's colour for the outline (and the single-sector dot).
    function colourOf(e) {
      const top = e.byColour.slice().sort((a, b) => b.n - a.n || D.priority.indexOf(a.g) - D.priority.indexOf(b.g))[0];
      return top ? rgb(D.colours.get(top.g)) : rgb(PLAIN);     // the ticked sector with most people there
    }
    // Pie from parts [{colour, n}], slices proportional to n, in the order given, clockwise from 12 o'clock.
    const pieCache = new Map();
    function pieSvg(parts) {
      parts = parts.filter(p => p.n);
      const key = parts.map(p => p.colour + ":" + p.n).join(",");
      if (pieCache.has(key)) return pieCache.get(key);
      const tot = parts.reduce((a, p) => a + p.n, 0) || 1, body = [];
      let a0 = 0;
      parts.forEach(p => {
        if (p.n === tot) { body.push('<circle cx="32" cy="32" r="30" fill="' + p.colour + '"/>'); return; }
        const a1 = a0 + 2 * Math.PI * p.n / tot, pt = a => (32 + 30 * Math.sin(a)).toFixed(2) + " " + (32 - 30 * Math.cos(a)).toFixed(2);
        body.push('<path d="M32 32 L' + pt(a0) + " A30 30 0 " + (a1 - a0 > Math.PI ? 1 : 0) + " 1 " + pt(a1) + ' Z" fill="' + p.colour + '"/>');
        a0 = a1;
      });
      const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">' + body.join("") +
        '<circle cx="32" cy="32" r="30" fill="none" stroke="rgb(60,45,30)" stroke-opacity="0.55" stroke-width="2"/></svg>');
      pieCache.set(key, { key, url });
      return pieCache.get(key);
    }
    // Pie of a place: by selected sector (several selected), or by map colour (no sector, year and decade views).
    const pieOf = e => pieSvg(e.byColour.map(c => ({ colour: D.colours.get(c.g), n: c.n })));
    // Births and degrees: small filled star or diamond in their year; a faint outline only after it.
    const STAR = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 13 : 29, a = Math.PI * i / 5; return (32 + r * Math.sin(a)).toFixed(1) + "," + (33 - r * Math.cos(a)).toFixed(1); }).join(" ");
    const DIAMOND = "32,3 56,32 32,61 8,32";
    const eventIcon = (kind, strong) => {
      const pts = kind === "Birth" ? STAR : DIAMOND;
      const svg = strong ? '<polygon points="' + pts + '" fill="' + S.NEUTRAL_COLOUR + '" stroke="#3a2e22" stroke-width="5" stroke-linejoin="round"/>'
                         : '<polygon points="' + pts + '" fill="none" stroke="#5a4a3a" stroke-width="6" stroke-linejoin="round"/>';
      return "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">' + svg + "</svg>");
    };
    const ICONS = {}; KINDS.forEach(k => { ICONS[k + "|1"] = eventIcon(k, true); ICONS[k + "|0"] = eventIcon(k, false); });

    // ---------- Moves as route lines (year and decade views) ----------
    const rowsByStep = new Map();
    D.steps.forEach(r => { const k = r.pid + "|" + r.step; if (!rowsByStep.has(k)) rowsByStep.set(k, []); rowsByStep.get(k).push(r); });
    const rowsByOrig = new Map();
    D.steps.forEach(r => { const k = r.pid + "|" + r.orig_step; if (!rowsByOrig.has(k)) rowsByOrig.set(k, []); rowsByOrig.get(k).push(r); });
    // Career moves that changed place: one line from each location of the previous position to each new location.
    const allMoves = D.moves.filter(m => m.changed).flatMap(m => m.toRows.map(b => ({ m, b, from: m.fromRows })));
    // Every dated career move, by its new position (first row), for the counts in the text.
    const datedMoves = D.moves.filter(m => m.year != null).map(m => ({ m, p: (rowsByOrig.get(m.pid + "|" + m.step) || [])[0] })).filter(x => x.p);
    // Segments for window w: { a, b, fromStep, repeat, path, year, age, alpha, pid }. all: ignore the Moves tick box.
    function moveSegments(w, all) {
      if (!w || (!all && !st.kinds.has("Moves"))) return [];
      const y0 = st.mode === "year" ? w[0] - 1 : w[0], out = [];   // Single year: the two previous years fade out
      allMoves.forEach(({ m, b, from }) => {
        if (m.year < y0 || m.year > w[1]) return;
        if (b.post ? !b.groups.some(g => st.sectors.has(g)) : !st.kinds.has(kindOf(b))) return;
        if (!st.outlines && b.precision !== "City") return;
        from.forEach(a => {
          if (!st.outlines && a.precision !== "City") return;
          const age = st.mode === "year" ? w[1] - m.year : 0;
          out.push({ a, b, pid: m.pid, fromStep: m.from_step, repeat: 0, year: m.year, age, alpha: age ? S.PLACES_MOVE_FADED_ALPHA : 1,
                     path: MCT.paths.arc([a.lon, a.lat], [b.lon, b.lat], S.PATH_BOW) });
        });
      });
      return out;
    }
    // One move at a time: the current year's moves, surname order, filtered as the lines are.
    const surname = pid => D.byPid.get(pid).name;
    function yearMoves(y) {
      if (!st.kinds.has("Moves")) return [];
      return allMoves.filter(({ m, b }) => m.year === y && (b.post ? b.groups.some(g => st.sectors.has(g)) : st.kinds.has(kindOf(b))) && (st.outlines || b.precision === "City"))
        .map(({ m, b, from }) => ({ m, b, from: from.filter(r => st.outlines || r.precision === "City"), name: surname(m.pid) }))
        .filter(mv => mv.from.length)
        .sort((x, y2) => x.name.localeCompare(y2.name) || x.b.step - y2.b.step);
    }
    // The animation state, when it applies to what is on screen: { year, list, k (current move), phase (0..1) }.
    const animNow = () => (st.mode === "year" && st.moveMode === "one" && st.anim && st.anim.year === st.year ? st.anim : null);
    // Lines while playing: moves already played this year faint, the current one drawing itself from the place left.
    function animSegs(a) {
      const out = [];
      a.list.forEach((mv, i) => {
        if (i > a.k || (i === a.k && a.resting)) return;    // resting: the next line has not started
        mv.from.forEach(r => {
          const full = MCT.paths.arc([r.lon, r.lat], [mv.b.lon, mv.b.lat], S.PATH_BOW);
          const drawing = i === a.k && a.phase < 1, n = Math.max(2, Math.ceil(full.length * a.phase));
          out.push({ a: r, b: mv.b, pid: mv.m.pid, fromStep: mv.m.from_step, repeat: 0, year: mv.m.year, age: 0,
                     alpha: i === a.k ? 1 : S.PLACES_MOVE_FADED_ALPHA, path: drawing ? full.slice(0, n) : full });
        });
      });
      return out;
    }
    const cityName = r => (D.places.get(r.mapped_place) || {}).city || r.mapped_place.split(",")[0];
    const placeName = r => (r.site ? r.site.split(" (")[0] + " (" + cityName(r) + ")" : cityName(r));
    function showMoveNow() {
      const a = animNow(), mv = a && a.k >= 0 && a.k < a.list.length ? a.list[a.k] : null;
      const txt = !mv ? "" : a.resting ? mv.name + ": at " + mv.from.map(placeName).join(" and ")
        : mv.name + ": " + mv.from.map(placeName).join(" and ") + " \u2192 " + placeName(mv.b);
      const el = document.getElementById("pl-move-now");
      el.textContent = txt; el.title = txt;                 // fixed width, cut with an ellipsis; the full text on hover
      document.getElementById("pl-bigmove").textContent = txt;
    }

    const CHEVRON = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path d="M7 4 L19 12 L7 20" fill="none" stroke="#000" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    const REGION_SWATCH = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 3 L9 1.5 L10.5 8 L5 10.5 L1.5 7 Z" fill="rgba(120,100,80,0.25)" stroke="#6b5843" stroke-width="1.2"/></svg>';
        const MOVE_SWATCH = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1 9 Q6 1 11 6" fill="none" stroke="rgb(' + S.PATH_COLOUR.slice(0, 3).join(",") + ')" stroke-width="1.6" stroke-dasharray="2.2 1.6"/></svg>';
    // As js/paths.js layers(), with each line's opacity from its age (fading over two years in Single year).
    function moveLayers(zoom) {
      const segs = st.moveSegs || [], col = S.PATH_COLOUR, key = st.mode + st.year + st.decade + segs.length;
      const arrowsData = segs.flatMap(sg => MCT.paths.arrows(sg.path, zoom, S.PLACES_MOVE_ARROW_SPACING_PX).map(a => Object.assign(a, { alpha: sg.alpha })));
      return [
        new deck.PathLayer({ id: "pl-moves-hover", data: segs, getPath: sg => sg.path, getColor: [col[0], col[1], col[2], 1],
          getWidth: S.PATH_HOVER_PX, widthUnits: "pixels", wrapLongitude: true, pickable: true, parameters: { depthTest: false } }),
        new deck.PathLayer({ id: "pl-moves-line", data: segs, getPath: sg => sg.path, getColor: sg => [col[0], col[1], col[2], Math.round(255 * sg.alpha)],
          getWidth: S.PLACES_MOVE_WIDTH_PX, widthUnits: "pixels", getDashArray: S.PATH_DASH, dashJustified: true,
          extensions: [new deck.PathStyleExtension({ dash: true })], wrapLongitude: true, pickable: false,
          updateTriggers: { getColor: [key] }, parameters: { depthTest: false } }),
        new deck.IconLayer({ id: "pl-moves-arrows", data: arrowsData, getPosition: d => d.pos, getAngle: d => d.angle,
          getIcon: () => ({ id: "chevron", url: CHEVRON, width: 24, height: 24, mask: true }), getSize: S.PLACES_MOVE_ARROW_PX, sizeUnits: "pixels",
          getColor: d => [col[0], col[1], col[2], Math.round(S.PATH_ARROW_ALPHA * d.alpha)], updateTriggers: { getColor: [key] }, pickable: false,
          parameters: { depthTest: false } })
      ];
    }

    // Place names: only the cities with a post on the map being shown (the layer's places, or the shown dots).
    const labels = MCT.mapLabels.attach(map, { radius: pl => (st.layer ? pl.r : C.dotRadius(pl.w, map.getZoom())) });
    // Highlight (js/map-highlight.js): the switch and the search box, over the dots shown (the layer's, or the place dots).
    const cityText = where => { const parts = String(where || "").split(",").map(x => x.trim()); if (parts.length < 2) return null;
      const pl = D.places.get(parts.slice(0, 2).join(", ")); return (pl && pl.city) || parts[0]; };
    let hl = null;
    const hlDots = () => st.layer
      ? st.layer.items.map(it => ({ lat: it.lat, lon: it.lon, r: layerRadius(it), text: cityText(it.where) }))
      : shown().cities.map(e => ({ lat: e.lat, lon: e.lon, r: C.dotRadius(e.n, map.getZoom()), text: cityText([...e.names][0]) }));
    const withHl = list => (hl ? hl.under().concat(list, hl.over()) : list);
    const bundle = MD.map.attachDeckOverlay(map, mount, () => {
      if (st.layer) {
        labels.set(MCT.mapLabels.byCity(st.layer.items, D, { where: it => it.where, weight: it => it.n, radius: layerRadius }));
        return withHl(layerDeck());
      }
      const z = map.getZoom(), sel = selSectors(), stateKey = st.mode + st.year + st.decade + sel.join("|"), sh = shown();
      labels.set(MCT.mapLabels.fromRows(sh.cities.flatMap(e => e.rows), D));
      let dots;
      // One scheme in every view: pies of people by sector (one ticked sector or one sector there: a solid dot).
      dots = new deck.IconLayer({ id: "pl-pies", data: sh.cities, pickable: true, getPosition: e => [e.lon, e.lat],
        getIcon: e => { const p = pieOf(e); return { id: p.key, url: p.url, width: 64, height: 64 }; },
        getSize: e => 2 * C.dotRadius(e.n, z), sizeUnits: "pixels", updateTriggers: { getSize: [z], getIcon: [stateKey] }, parameters: { depthTest: false } });
      return withHl([
        new deck.GeoJsonLayer({ id: "pl-outlines", data: outlineFeatures, pickable: true, stroked: true, filled: true,
          getFillColor: f => colourOf(f.properties.e).slice(0, 3).concat([S.OUTLINE_FILL_ALPHA]),
          getLineColor: f => colourOf(f.properties.e).slice(0, 3).concat([255]),
          getLineWidth: f => (selected && selected.key === f.properties.e.key ? 3 : S.OUTLINE_WIDTH_PX), lineWidthUnits: "pixels",
          updateTriggers: { getFillColor: [stateKey], getLineColor: [stateKey], getLineWidth: [selected && selected.key] }, parameters: { depthTest: false } }),
        // Births and degrees under the post dots, so posts stay readable; earlier ones faint and smaller.
        ...moveLayers(map.getZoom() - 1),
        new deck.IconLayer({ id: "pl-events", data: sh.ev, pickable: true, getPosition: e => [e.lon, e.lat],
          getIcon: e => ({ id: e.kind, url: ICONS[e.kind + "|1"], width: 64, height: 64 }), getSize: 9, sizeUnits: "pixels", opacity: 0.9, parameters: { depthTest: false } }),
        dots,
        new deck.ScatterplotLayer({ id: "pl-selected", data: selected && selected.precision === "City" && !selected.event ? sh.cities.filter(e => e.key === selected.key) : [],
          getPosition: e => [e.lon, e.lat], getRadius: e => C.dotRadius(e.n, z) + 4, radiusUnits: "pixels", filled: false, stroked: true,
          getLineColor: S.HIGHLIGHT, getLineWidth: 2, lineWidthUnits: "pixels", pickable: false, parameters: { depthTest: false } })
      ]);
    });
    hl = MCT.mapHighlight.attach(map, { controls: document.getElementById("pl-controls"), toggle: true, search: true, dots: hlDots, labels,
      sync: () => bundle.syncDeck() });
    const fitter = MD.map.installParchmentFit(map, mount, {
      latSouth: -57, latNorth: 69, centerLng: 0,
      worldBounds: L.latLngBounds([[-60, -180], [78, 180]]), panBounds: L.latLngBounds([[-90, -540], [90, 540]]),
      panViscosity: 0, alwaysPannable: true, minZoomBelowFit: 1, titleEl: null, controlsEl: null
    });
    addEventListener("resize", () => { sizeMap(); map.invalidateSize({ pan: false }); });
    addEventListener("pagehide", () => bundle.deck.finalize());
    // Sites group and split with the zoom; a selected group that splits keeps its drawer on its largest site.
    map.on("zoomend", () => {
      if (selected && selected.precision === "City") {
        const sh = shown(), list = selected.event ? sh.ev : sh.cities, first = (selected.members || [selected])[0].key;
        const again = list.find(e => e.key === selected.key) || list.find(e => (e.members || [e]).some(x => x.key === first));
        if (again && again !== selected) openDrawer(again);
      }
      renderText(); bundle.syncDeck();
    });

    // ---------- Wording for the current time and sectors ----------
    const timeText = () => (st.mode === "year" ? "in " + st.year : st.mode === "decade" ? "in the " + st.decade + "s" : "over the full span");
    const timeLabel = () => (st.mode === "year" ? String(st.year) : st.mode === "decade" ? st.decade + "–" + (st.decade + 9) : "Full span");
    const sectorText = () => { const sel = selSectors(); return sel.length ? (sel.length === 1 ? sel[0] : sel.slice(0, -1).join(", ") + " and " + sel[sel.length - 1]) : "all sectors"; };

    // ---------- Tooltip and click ----------
    const tip = document.getElementById("pl-tip");
    const entryAt = pt => {
      const o = bundle.deck.pickObject({ x: pt.x, y: pt.y, radius: 6 });
      if (!o || !o.object) return null;
      return o.object.properties ? o.object.properties.e : o.object;
    };
    const isMove = e => e && e.path && e.b;
    // A place's people for the tooltip: alphabetical, each with their post years there (recorded years).
    function peopleList(e) {
      const by = new Map();
      e.rows.forEach(r => { if (!by.has(r.pid)) by.set(r.pid, []); by.get(r.pid).push(r); });
      return [...by].map(([pid, rs]) => {
        const name = D.byPid.get(pid).name, d = rs.filter(r => r.dated);
        if (e.event) return { name, txt: name + (d.length ? " (" + Math.min(...d.map(r => r.start)) + ")" : " (undated)") };
        if (!d.length) return { name, txt: name + " (undated)" };
        const a = Math.min(...d.map(r => r.start)), ends = d.filter(r => r.end != null).map(r => r.end), b = ends.length ? Math.max(...ends) : null;
        return { name, txt: name + " (" + (b == null ? a + "–?" : a === b ? a : a + "–" + b) + ")" };
      }).sort((x, y) => x.name.localeCompare(y.name)).map(x => x.txt);
    }
    const listHtml = e => { const l = peopleList(e); return l.slice(0, 8).map(esc).join("<br>") + (l.length > 8 ? "<br><i>and " + (l.length - 8) + " more \u2014 click for the full list</i>" : ""); };
    // A place's name: the site, then the city ("Phipps Building (...), Baltimore, Maryland, United States"); sites grouped at
    // this zoom are listed after the city; posts with no site sit at the city point.
    function placeText(e, which) {
      const city = [...new Set([...e.names].map(n => MCT.placeLabel(D.places.get(n))[which]))].join("; ");
      const sites = [...new Set(e.rows.map(r => r.site).filter(Boolean))], point = e.rows.some(r => !r.site);
      if (!sites.length) return city;
      if (sites.length === 1 && !point) return sites[0] + ", " + city;
      return city + " \u00b7 " + (sites.length + (point ? 1 : 0)) + " sites grouped at this zoom (zoom in to separate them): " +
        sites.join("; ") + (point ? "; the city point (posts with no site)" : "");
    }
    const label = e => placeText(e, "full");
    const tipLabel = e => placeText(e, "tip");   // tooltips
    const yearsOf = e => e.earliest == null ? "No year" : (e.earliest === e.latest ? String(e.earliest) : e.earliest + "–" + e.latest);
    map.on("mousemove", ev => {
      if (st.layer) { layerTip(ev); return; }
      const e = entryAt(ev.containerPoint);
      if (!e) { tip.hidden = true; return; }
      if (isMove(e)) {
        tip.innerHTML = "<b>" + esc(D.byPid.get(e.pid).name) + "</b><br>" + MCT.paths.tipHtml(e, D);
        tip.style.left = (ev.containerPoint.x + 14) + "px"; tip.style.top = (ev.containerPoint.y + 14) + "px"; tip.hidden = false;
        return;
      }
      if (e.event) {
        tip.innerHTML = "<b>" + esc(tipLabel(e)) + "</b><br>" + (e.kind === "Birth" ? "Born here: " : "Medical degree here: ") + P.plural(e.n, "person", "people") +
          (st.mode === "full" ? "" : " " + timeText()) + "<br>" + listHtml(e);
        tip.style.left = (ev.containerPoint.x + 14) + "px"; tip.style.top = (ev.containerPoint.y + 14) + "px"; tip.hidden = false;
        return;
      }
      const sel = selSectors();
      tip.innerHTML = "<b>" + esc(tipLabel(e)) + "</b><br>" + P.plural(e.n, "person", "people") + " held posts here " + timeText() +
        (sel.length ? " in " + esc(sectorText()) : "") +
        (e.byColour.length > 1 ? "<br>By sector: " + e.byColour.map(c => esc(c.g) + " " + c.n).join(" · ") : "") +
        "<br>In use: " + yearsOf(e) +
        (e.precision === "City" ? "" : "<br>" + esc(e.precision === "Area (approximate)" ? "Approximate area" : e.precision) + ", drawn as an outline") +
        "<br>" + listHtml(e);
      tip.style.left = (ev.containerPoint.x + 14) + "px"; tip.style.top = (ev.containerPoint.y + 14) + "px"; tip.hidden = false;
    });
    map.on("mouseout", () => { tip.hidden = true; });
    map.on("click", ev => {
      if (st.layer) { const it = layerAt(ev.containerPoint); it ? openLayerDrawer(it) : closeDrawer(); return; }
      const e = entryAt(ev.containerPoint); if (isMove(e)) return; e ? openDrawer(e) : closeDrawer();
    });

    // ---------- Drawer: the people at a place, for the chosen time and sectors ----------
    function openDrawer(e) {
      selected = e;
      if (e.event) {
        const rows = e.rows.slice().sort((a, b) => (a.dated ? a.start : 1e9) - (b.dated ? b.start : 1e9) || D.byPid.get(a.pid).name.localeCompare(D.byPid.get(b.pid).name));
        document.getElementById("pl-dw-place").textContent = label(e);
        document.getElementById("pl-dw-sub").textContent = (e.kind === "Birth" ? "Births" : "Medical degrees") + " · " +
          (st.mode === "full" ? "full span" : timeLabel());
        document.getElementById("pl-dw-stats").innerHTML = '<span><span class="n">' + P.fmtInt(e.n) + '</span><span class="k">' + (e.kind === "Birth" ? "born here" : "qualified here") + "</span></span>";
        document.getElementById("pl-dw-rows").innerHTML = rows.map(r => '<tr><td class="dw-years">' + (r.dated ? r.start : "Undated") +
          '</td><td class="dw-name" tabindex="0" data-unit="' + r.pid + '" data-tooltip="Open on the Career Paths map">' + esc(D.byPid.get(r.pid).name) + "</td></tr>").join("");
        drawer.hidden = false; drawer.style.right = "0px"; mount.style.right = DRAWER_W + "px";
        map.invalidateSize({ pan: false }); bundle.syncDeck();
        return;
      }
      const byPerson = new Map();
      e.rows.forEach(s => { if (!byPerson.has(s.pid)) byPerson.set(s.pid, []); byPerson.get(s.pid).push(s); });
      const rows = [...byPerson].map(([pid, ss]) => {
        const d = ss.filter(s => s.dated);
        const a = d.length ? Math.min(...d.map(s => s.start)) : null;
        const ends = d.filter(s => s.end != null).map(s => s.end);
        const b = ends.length ? Math.max(...ends) : null;
        return { pid, name: D.byPid.get(pid).name, a, b, n: new Set(ss.map(s => s.orig_step)).size };
      }).sort((x, y) => (x.a == null) - (y.a == null) || x.a - y.a || x.name.localeCompare(y.name));
      document.getElementById("pl-dw-place").textContent = label(e);
      const nSites = new Set(e.rows.map(r => r.site || "")).size;
      document.getElementById("pl-dw-sub").textContent = (e.precision !== "City" ? (e.precision === "Area (approximate)" ? "Approximate area" : e.precision) + " · outline"
        : nSites > 1 ? nSites + " sites grouped" : e.rows[0].site ? "Exact site" : "City point") +
        " · " + timeLabel() + " · " + sectorText();
      document.getElementById("pl-dw-stats").innerHTML =
        '<span><span class="n">' + P.fmtInt(e.n) + '</span><span class="k">people</span></span>' +
        '<span><span class="n">' + P.fmtInt(new Set(e.rows.map(s => s.pid + "|" + s.orig_step)).size) + '</span><span class="k">posts</span></span>' +
        '<span><span class="n">' + yearsOf(e) + '</span><span class="k">in use (first&ndash;last year)</span></span>';
      document.getElementById("pl-dw-rows").innerHTML = rows.map(r =>
        '<tr><td class="dw-years">' + (r.a == null ? "Undated" : (r.b == null ? r.a + "–?" : (r.a === r.b ? r.a : r.a + "–" + r.b))) +
        '</td><td class="dw-name" tabindex="0" data-unit="' + r.pid + '" data-tooltip="' + esc(P.plural(r.n, "post") + " here for this time and these sectors; open on the Career Paths map") + '">' + esc(r.name) + "</td></tr>").join("");
      drawer.hidden = false; drawer.style.right = "0px"; mount.style.right = DRAWER_W + "px";
      map.invalidateSize({ pan: false }); bundle.syncDeck();
    }
    function closeDrawer() {
      if (drawer.hidden) return;
      selected = null; st.layerSel = null; drawer.hidden = true; mount.style.right = "0px";
      map.invalidateSize({ pan: false }); bundle.syncDeck();
    }
    document.getElementById("pl-dw-close").onclick = closeDrawer;
    document.getElementById("pl-dw-rows").addEventListener("click", ev => {
      const td = ev.target.closest("[data-unit]"); if (td) location.hash = "#paths/" + td.dataset.unit;
    });

    // ---------- Controls: time ----------
    const segEl = document.getElementById("pl-time-seg"), yearEl = document.getElementById("pl-year"), decEl = document.getElementById("pl-decade");
    const playEl = document.getElementById("pl-play"), speedEl = document.getElementById("pl-speed");
    yearEl.min = Y_MIN; yearEl.max = Y_MAX; yearEl.value = st.year;
    for (let d = D_MIN; d <= D_MAX; d += 10) decEl.insertAdjacentHTML("beforeend", '<option value="' + d + '">' + d + "s</option>");
    decEl.value = st.decade;
    function setMode(m) {
      st.mode = m;
      segEl.querySelectorAll("button").forEach(b => { const on = b.dataset.mode === m; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); });
      document.getElementById("pl-year-group").hidden = m !== "year";
      document.getElementById("pl-decade-group").hidden = m !== "decade";
      document.getElementById("pl-move-group").hidden = m !== "year";
      update();
    }
    segEl.addEventListener("click", e => { const b = e.target.closest("button[data-mode]"); if (b) { stop(); setMode(b.dataset.mode); } });
    yearEl.addEventListener("input", () => { stop(); st.anim = null; st.year = +yearEl.value; update(); showMoveNow(); });
    const moveSegEl = document.getElementById("pl-move-seg");
    moveSegEl.addEventListener("click", e => {
      const b = e.target.closest("button[data-mm]"); if (!b) return;
      stop(); st.anim = null; st.moveMode = b.dataset.mm;
      moveSegEl.querySelectorAll("button").forEach(x => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-checked", String(on)); });
      update(); showMoveNow();
    });
    decEl.addEventListener("change", () => { stop(); st.decade = +decEl.value; update(); });
    const speedText = () => { document.getElementById("pl-speed-label").textContent = st.mode === "year" && st.moveMode === "one"
      ? perMove().toFixed(2) + " s per move" : (+speedEl.value) + " " + (st.mode === "decade" ? "decades" : "years") + " a second"; };
    speedEl.addEventListener("input", () => { speedText(); if (st.playing && !(st.mode === "year" && st.moveMode === "one")) { stop(); play(); } });
    function stop() { st.playing = false; clearInterval(st.timer); cancelAnimationFrame(st.raf); playEl.textContent = "Play"; }
    // One move at a time: a frame loop through each year's moves, then the next year.
    const perMove = () => 0.8 / +speedEl.value, perYear = () => 1 / +speedEl.value;   // seconds
    function startYear(y, now) {
      st.year = y; yearEl.value = y;
      st.anim = { year: y, list: yearMoves(y), k: -1, phase: 0, t0: now };
      update(); showMoveNow();
    }
    function tickOne(now) {
      if (!st.playing) return;
      const a = st.anim;
      if (!a || a.year !== st.year) startYear(st.year, now);
      else if (!a.list.length) { if ((now - a.t0) / 1000 >= perYear()) { if (st.year >= Y_MAX) return stop(); startYear(st.year + 1, now); } }
      else if (a.k < 0) { a.k = 0; a.phase = 0; a.t0 = now; update(); showMoveNow(); }          // the first mover leaves
      else if (a.k < a.list.length) {
        if (a.resting) {
          // A second move by the same person this year: they rest at the in-between place for one move's length.
          if ((now - a.t0) / 1000 >= perMove()) { a.resting = false; a.t0 = now; update(); showMoveNow(); }
        } else {
          a.phase = Math.min(1, (now - a.t0) / 1000 / perMove());
          if (a.phase >= 1) {                                                                    // arrives; the next leaves
            const prev = a.list[a.k];
            a.k += 1; a.phase = 0; a.t0 = now;
            a.resting = a.k < a.list.length && a.list[a.k].m.pid === prev.m.pid;
            update(); showMoveNow();
          } else { st.moveSegs = animSegs(a); bundle.syncDeck(); }
        }
      } else if ((now - a.t0) / 1000 >= perMove()) { if (st.year >= Y_MAX) return stop(); startYear(st.year + 1, now); }
      st.raf = requestAnimationFrame(tickOne);
    }
    function play() {
      if (st.mode === "full") setMode("year");
      if (st.mode === "year" && st.moveMode === "one") {
        if (st.year >= Y_MAX) st.year = Y_MIN;
        st.playing = true; playEl.textContent = "Pause";
        if (!st.anim || st.anim.year !== st.year) st.anim = null;
        st.raf = requestAnimationFrame(tickOne);
        return;
      }
      const last = st.mode === "decade" ? D_MAX : Y_MAX;
      if ((st.mode === "decade" ? st.decade : st.year) >= last) { if (st.mode === "decade") st.decade = D_MIN; else st.year = Y_MIN; }
      st.playing = true; playEl.textContent = "Pause";
      st.timer = setInterval(() => {
        if (st.mode === "decade") { if (st.decade >= D_MAX) return stop(); st.decade += 10; decEl.value = st.decade; }
        else { if (st.year >= Y_MAX) return stop(); st.year += 1; yearEl.value = st.year; }
        update();
      }, 1000 / +speedEl.value);
      update();
    }
    playEl.addEventListener("click", () => (st.playing ? stop() : play()));

    // ---------- Controls: sectors (kit .map-filters rows, click to toggle) ----------
    const secList = document.getElementById("pl-sectors");
    secList.addEventListener("click", e => {
      if (e.target.closest("[data-sec-all]")) { st.sectors = new Set(D.priority); update(); return; }
      if (e.target.closest("[data-sec-none]")) { st.sectors.clear(); update(); return; }
      const r = e.target.closest(".row[data-g], .row[data-k]"); if (!r) return;
      if (e.target.closest(".im-only")) {
        // Only this item: a sector alone (births and degrees off; Moves and Regions as they were), or births or degrees alone.
        if (r.dataset.g) { st.sectors = new Set([r.dataset.g]); st.kinds.delete("Birth"); st.kinds.delete("Medical degree"); }
        else { st.sectors.clear(); st.kinds = new Set([r.dataset.k]); }
      } else {
        const set = r.dataset.k ? st.kinds : st.sectors, v = r.dataset.k || r.dataset.g;
        set.has(v) ? set.delete(v) : set.add(v);
      }
      if (st.anim) { st.anim.list = yearMoves(st.anim.year); st.anim.k = Math.min(st.anim.k, st.anim.list.length); }
      update();
    });
    secList.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.closest(".row[data-g], .row[data-k]")) { e.preventDefault(); e.target.click(); } });
    document.getElementById("pl-sectors-clear").addEventListener("click", () => { st.sectors.clear(); st.kinds.clear(); update(); });
    document.getElementById("pl-sectors-all").addEventListener("click", () => { st.sectors = new Set(D.priority); st.kinds = new Set(ITEM_KINDS); update(); });
    // ---------- Fullscreen: the time strip moves onto the map, with the year shown large ----------
    const wrap = document.getElementById("pl-wrap"), controlsEl = document.getElementById("pl-controls"), homeAnchor = document.createComment("pl-controls");
    controlsEl.parentNode.insertBefore(homeAnchor, controlsEl);
    document.addEventListener("fullscreenchange", () => {
      const fs = document.fullscreenElement === wrap;
      if (fs) { wrap.appendChild(controlsEl); controlsEl.classList.add("is-fs"); }
      else { homeAnchor.parentNode.insertBefore(controlsEl, homeAnchor.nextSibling); controlsEl.classList.remove("is-fs"); }
      document.getElementById("pl-bigyear").hidden = !fs;
      document.getElementById("pl-bigmove").hidden = !fs;
      setTimeout(() => { map.invalidateSize({ pan: false }); bundle.syncDeck(); }, 60);
    });

    // ---------- Findings layer (js/findings-layers.js) ----------
    st.layer = null; st.layerSel = null;
    const layerSelEl = document.getElementById("pl-layer"), zoomsEl = document.getElementById("pl-layer-zooms"), panelEl = document.getElementById("pl-panel");
    MCT.FINDINGS_LAYERS.forEach(L => layerSelEl.insertAdjacentHTML("beforeend", '<option value="' + L.id + '">' + esc(L.label) + "</option>"));
    const layerData = new Map();
    const layerRadius = it => Math.max(S.FINDINGS_LAYER_MIN_RADIUS_PX, S.FINDINGS_LAYER_MAX_RADIUS_PX * Math.sqrt(it.n / st.layer.nMax));
    function layerDeck() {
      const items = st.layer.items;
      return [
        new deck.ScatterplotLayer({ id: "pl-layer-circles", data: items, pickable: true, getPosition: it => [it.lon, it.lat],
          getRadius: layerRadius, radiusUnits: "pixels", getFillColor: S.FINDINGS_LAYER_FILL, stroked: true,
          getLineColor: S.FINDINGS_LAYER_STROKE, getLineWidth: 1, lineWidthUnits: "pixels", parameters: { depthTest: false } }),
        new deck.ScatterplotLayer({ id: "pl-layer-selected", data: st.layerSel ? [st.layerSel] : [], getPosition: it => [it.lon, it.lat],
          getRadius: it => layerRadius(it) + 2.5, radiusUnits: "pixels", filled: false, stroked: true, getLineColor: S.HIGHLIGHT,
          getLineWidth: 2.5, lineWidthUnits: "pixels", pickable: false, parameters: { depthTest: false } }),
        new deck.ScatterplotLayer({ id: "pl-layer-marked", data: items.filter(it => it.marked), getPosition: it => [it.lon, it.lat],
          getRadius: it => layerRadius(it) + 1, radiusUnits: "pixels", filled: false, stroked: true, getLineColor: S.FINDINGS_LAYER_MARK,
          getLineWidth: S.FINDINGS_LAYER_MARK_WIDTH_PX, lineWidthUnits: "pixels", pickable: false, parameters: { depthTest: false } })
      ];
    }
    const layerAt = pt => { const o = bundle.deck.pickObject({ x: pt.x, y: pt.y, radius: 4, layerIds: ["pl-layer-circles"] }); return o && o.object; };
    function layerTip(ev) {
      const it = layerAt(ev.containerPoint);
      if (!it) { tip.hidden = true; return; }
      tip.innerHTML = "<b>" + esc(it.name) + "</b><br>" + esc(it.where) + "<br>" + P.plural(it.n, "cohort member") +
        (it.tipLines || []).map(l => "<br>" + esc(l)).join("") + "<br><i>click for the people</i>";
      tip.style.left = (ev.containerPoint.x + 14) + "px"; tip.style.top = (ev.containerPoint.y + 14) + "px"; tip.hidden = false;
    }
    const span = p => p.first == null ? "\u2014" : p.first === p.last ? String(p.first) : p.first + "\u2013" + p.last;
    function openLayerDrawer(it) {
      st.layerSel = it; selected = null;
      document.getElementById("pl-dw-place").textContent = it.name;
      document.getElementById("pl-dw-sub").textContent = it.where + " \u00b7 " + it.pointNote + " \u00b7 Report " + st.layer.def.report;
      document.getElementById("pl-dw-stats").innerHTML = [[P.fmtInt(it.n), it.n === 1 ? "cohort member" : "cohort members"]].concat(it.stats || [])
        .map(([n, k]) => '<span><span class="n">' + n + '</span><span class="k">' + esc(k) + "</span></span>").join("");
      const rows = it.people.slice().sort((a, b) => (a.first == null) - (b.first == null) || a.first - b.first || a.name.localeCompare(b.name));
      document.getElementById("pl-dw-rows").innerHTML = rows.map(p => '<tr><td class="dw-years">' + span(p) +
        '</td><td class="dw-name" tabindex="0" data-unit="' + p.pid + '" data-tooltip="Years there, from the report; open on the Career Paths map">' + esc(p.name) +
        (p.note ? ' <span class="dw-note">' + esc(p.note) + "</span>" : "") + "</td></tr>").join("");
      drawer.hidden = false; drawer.style.right = "0px"; mount.style.right = DRAWER_W + "px";
      map.invalidateSize({ pan: false }); bundle.syncDeck();
    }
    const mapTitleEl = document.querySelector("#pl-panel .map-header h1"), MAP_TITLE = mapTitleEl.textContent;
    function renderLayerText() {
      const L = st.layer;
      mapTitleEl.textContent = L.title;
      setCountryNote("");                                                  // the normal map's note; the layer has its own counts
      document.getElementById("pl-status").textContent = L.status;
      const nMax = L.nMax, keys = [nMax, Math.round(nMax / 2), 5].filter((v, i, a) => a.indexOf(v) === i);
      document.getElementById("pl-legend").innerHTML = '<h3 class="sub">' + esc(L.title) + "</h3>" +
        keys.map(k => { const r = Math.max(S.FINDINGS_LAYER_MIN_RADIUS_PX, S.FINDINGS_LAYER_MAX_RADIUS_PX * Math.sqrt(k / nMax));
          return '<div class="swatch-row"><span class="swatch" style="width:' + 2 * r + "px;height:" + 2 * r + 'px;border-radius:50%;background:rgba(' +
            S.FINDINGS_LAYER_FILL.slice(0, 3).join(",") + "," + (S.FINDINGS_LAYER_FILL[3] / 255).toFixed(2) + ')"></span>' + k + " members</div>"; }).join("") +
        (L.markLabel ? '<div class="swatch-row"><span class="swatch" style="width:12px;height:12px;border-radius:50%;background:rgba(' +
          S.FINDINGS_LAYER_FILL.slice(0, 3).join(",") + ',0.55);box-shadow:0 0 0 ' + S.FINDINGS_LAYER_MARK_WIDTH_PX + 'px rgb(' + S.FINDINGS_LAYER_MARK.slice(0, 3).join(",") + ')"></span>' +
          esc(L.markLabel) + "</div>" : "") +
        L.legendNotes.map(n => '<p class="legend-note">' + n + "</p>").join("");
    }
    function setLayer(id) {
      const def = MCT.FINDINGS_LAYERS.find(L => L.id === id) || null;
      layerSelEl.value = def ? def.id : "";
      const h = "#places" + (def ? "/" + def.id : "");
      if (location.hash !== h && location.hash.split("/")[0] === "#places") history.replaceState(null, "", h);
      if (!def) {
        st.layer = null; closeDrawer(); panelEl.classList.remove("has-layer"); zoomsEl.hidden = true; update();
        return Promise.resolve();
      }
      stop(); closeDrawer();
      if (!layerData.has(def.id)) layerData.set(def.id, def.load());
      return layerData.get(def.id).then(d => {
        if (layerSelEl.value !== def.id) return;                            // changed again while loading
        st.layer = Object.assign({ def, nMax: Math.max(...d.items.map(it => it.n)) }, d);
        st.layer.items = d.items.slice().sort((a, b) => b.n - a.n);         // largest first: small circles stay on top
        panelEl.classList.add("has-layer");
        zoomsEl.innerHTML = '<span class="control-label">Zoom to</span>' + d.zooms.map((z, i) => '<button class="btn" type="button" data-z="' + i + '">' + esc(z.label) + "</button>").join("") +
          '<button class="btn" type="button" data-z="world">World</button>';
        zoomsEl.hidden = false;
        renderText(); bundle.syncDeck();
      }).catch(err => { console.error(err); layerSelEl.value = ""; });
    }
    layerSelEl.addEventListener("change", () => setLayer(layerSelEl.value));
    zoomsEl.addEventListener("click", e => {
      const b = e.target.closest("button[data-z]"); if (!b || !st.layer) return;
      if (b.dataset.z === "world") { fitter.fit(); return; }
      const z = st.layer.zooms[+b.dataset.z]; map.setView([z.lat, z.lon], z.zoom);
    });

    // ---------- Update: recompute, redraw, rewrite text ----------
    function update() {
      recompute();
      outlineFeatures = areas.filter(e => outlineGeo.has(e.key)).map(e => ({ type: "Feature", geometry: outlineGeo.get(e.key).geometry, properties: { e } }))
        .sort((a, b) => areaOf(b) - areaOf(a));
      document.getElementById("pl-year-label").textContent = st.year;
      document.getElementById("pl-bigyear").textContent = timeLabel();
      speedText();
      if (selected) {
        const sh = shown(), first = (selected.members || [selected])[0].key, all = sh.cities.concat(areas, sh.ev);
        const again = all.find(e => e.key === selected.key) || all.find(e => (e.members || [e]).some(x => x.key === first));
        again ? openDrawer(again) : closeDrawer();
      }
      renderSectors(); renderText(); bundle.syncDeck();
    }
    function renderSectors() {
      // People per sector for the chosen time (whatever the sector selection), so every entry shows what selecting it gives.
      const w = windowOf(), inTime = postsCounted.filter(s => inWindow(s, w));
      const n = new Map(D.priority.map(g => [g, new Set()]));
      inTime.forEach(s => s.groups.forEach(g => n.get(g).add(s.pid)));
      // Births and degrees first: people with the event in the chosen time (all of them over the full span).
      const kindRows = KINDS.map(k => {
        const c = new Set(events.filter(s => kindOf(s) === k && (st.outlines || s.precision === "City") && (!w || (s.dated && s.start >= w[0] && s.start <= w[1]))).map(s => s.pid)).size;
        const on = st.kinds.has(k);
        return '<div class="row' + (c ? "" : " is-dim") + '" data-k="' + k + '" role="checkbox" aria-checked="' + on + '" tabindex="0">' +
          '<input type="checkbox" tabindex="-1" aria-hidden="true"' + (on ? " checked" : "") + '><span style="display:inline-block;width:12px;line-height:0;flex:0 0 auto">' + MCT.cityMarkers.shapeSwatch(k, 12) + '</span><span class="lbl">' + (k === "Birth" ? "Birth" : "Medical degree") +
          '</span><span class="badge">' + P.fmtInt(c) + '</span><button type="button" class="im-link im-only" tabindex="-1">only</button></div>';
      }).join("");
      const mOn = st.kinds.has("Moves"), mC = w ? moveSegments(w, true).filter(sg => sg.age === 0 || st.mode === "decade").length : 0;
      const moveRow = '<div class="row' + (mC ? "" : " is-dim") + '" data-k="Moves" role="checkbox" aria-checked="' + mOn + '" tabindex="0">' +
        '<input type="checkbox" tabindex="-1" aria-hidden="true"' + (mOn ? " checked" : "") + '><span style="display:inline-block;width:12px;line-height:0;flex:0 0 auto">' + MOVE_SWATCH +
        '</span><span class="lbl">Moves</span><span class="badge">' + (w ? P.fmtInt(mC) : "—") + "</span></div>";
      const regOn = st.kinds.has("Regions");
      const regC = new Set(posts.filter(s => s.precision !== "City" && inWindow(s, w) && inSectors(s)).map(s => s.mapped_place)).size;
      const regRow = '<div class="row' + (regC ? "" : " is-dim") + '" data-k="Regions" role="checkbox" aria-checked="' + regOn + '" tabindex="0">' +
        '<input type="checkbox" tabindex="-1" aria-hidden="true"' + (regOn ? " checked" : "") + '><span style="display:inline-block;width:12px;line-height:0;flex:0 0 auto">' + REGION_SWATCH +
        '</span><span class="lbl">Regions and areas</span><span class="badge">' + P.fmtInt(regC) + "</span></div>";
      // "only" beside each sector, birth and degree (Alex, 2026-10-24); All / None for the sectors. The list and the panel
      // keep their scroll position across the redraw (it used to jump back to the top on every tick, "only" or Play step).
      const panelEl = document.getElementById("pl-filters"), keepList = secList.scrollTop, keepPanel = panelEl.scrollTop;
      secList.innerHTML = kindRows + moveRow + regRow +
        '<div class="im-sec-tools">Sectors: <button type="button" class="im-link" data-sec-all>All</button> · <button type="button" class="im-link" data-sec-none>None</button></div>' +
        SECTOR_ORDER.map(g => {
        const c = n.get(g).size, on = st.sectors.has(g);
        return '<div class="row' + (c ? "" : " is-dim") + '" data-g="' + esc(g) + '" role="checkbox" aria-checked="' + on + '" tabindex="0">' +
          '<input type="checkbox" tabindex="-1" aria-hidden="true"' + (on ? " checked" : "") + '><span class="pip" style="background:' + D.colours.get(g) + '"></span><span class="lbl">' + esc(g) + '</span><span class="badge">' + P.fmtInt(c) + '</span><button type="button" class="im-link im-only" tabindex="-1">only</button></div>';
      }).join("");
      secList.scrollTop = keepList; panelEl.scrollTop = keepPanel;
      const nSel = st.sectors.size + st.kinds.size, total = D.priority.length + ITEM_KINDS.length;
      document.getElementById("pl-sectors-badge").textContent = nSel + " / " + total;
      document.getElementById("pl-sectors-clear").disabled = !nSel;
      document.getElementById("pl-sectors-all").disabled = nSel === total;
    }
    function renderText() {
      if (st.layer) { renderLayerText(); return; }
      mapTitleEl.textContent = MAP_TITLE;
      const w = windowOf(), sel = selSectors();
      const shownPids = new Set(st.rows.map(s => s.pid)), people = shownPids.size;
      // Hurd, Meyer and Whitehorn among them, named (surname as on the sheet), in ID order.
      const hmw = Object.keys(D.excluded).sort().filter(pid => shownPids.has(pid)).map(pid => D.byPid.get(pid).name.split(",")[0]);
      const verb = (n, one, many) => (n === 1 ? one : many);
      // What is left out, for the selected sectors: one count per original post step.
      const steps = postSteps.filter(inSectors);
      const undated = steps.filter(s => !s.dated && s.placed).length;
      // Posts recorded only as a country, in the chosen time (all of them over the full span): counted, not drawn.
      const countryOnly = steps.filter(s => s.countryOnly && (!w || (s.dated && inWindow(s, w)))).length;
      const unmappable = steps.filter(s => !s.mapped_place).length;
      const noEndHere = w ? steps.filter(s => s.mapped_place && s.dated && s.end == null && s.start <= w[1] && s.map_end >= w[0]).length : 0;
      const noYear = cities.concat(areas).filter(e => e.earliest == null).length;
      const hiddenPosts = new Set(st.hidden.map(s => s.pid + "|" + s.orig_step)).size, hiddenPeople = new Set(st.hidden.map(s => s.pid)).size;
      const ev = st.eventEntries || [], evCount = k => ev.filter(e => e.kind === k).reduce((a, e) => a + e.rows.length, 0);
      const evStrong = k => ev.filter(e => e.kind === k && e.strong).reduce((a, e) => a + e.rows.length, 0);
      const colourText = sel.length === 1 ? sel[0] : "pies of people by sector (each post under its first ticked sector by priority)" +
        (st.outlines ? "; outlines in the sector with most people" : "");
      const kindSel = ITEM_KINDS.filter(k => st.kinds.has(k));
      const unticked = D.priority.filter(g => !st.sectors.has(g));
      const andList = l => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
      const sectorPart = allSectors() ? ["all sectors"] : !sel.length ? [] : unticked.length <= sel.length ? ["all sectors except " + andList(unticked)] : sel;
      const selText = nothing() ? "Nothing ticked" : kindSel.concat(sectorPart).join(", ") || "No sectors";
      const postPart = nothing() ? "Tick at least one item to show. " : !showPosts() ? "Posts are not shown (no sector ticked). " + (st.kinds.has("Moves") ? "Tick a sector to see moves. " : "") :
        P.plural(people, "person", "people") + (hmw.length ? " shown, including " + (hmw.length === 1 ? hmw[0] : hmw.slice(0, -1).join(", ") + " and " + hmw[hmw.length - 1]) + ", " : " ") + "held posts at " + P.plural(new Set(cities.map(e => e.ckey)).size + areas.length, "place") + " (" + P.plural(new Set(cities.map(e => e.ckey)).size, "city", "cities") + ", " + P.plural(cities.filter(e => e.rows.some(r => r.site)).length, "exact site") + ", " + P.plural(shown().cities.length, "dot") + " at this zoom" +
        (st.outlines ? ", " + P.plural(areas.length, "region or area", "regions or areas") : "") + "). Size = people " + timeText() + "; colour = " + colourText + ". " +
        (st.outlines || !hiddenPosts ? "" : "Regions and areas are hidden: " + P.plural(hiddenPosts, "post") + " (" + P.plural(hiddenPeople, "person", "people") + "). ");
      const ms = st.moveSegs || [], mNow = new Set(ms.filter(sg => sg.age === 0).map(sg => sg.pid + "|" + sg.year + "|" + sg.b.step)).size,
            mFade = new Set(ms.filter(sg => sg.age > 0).map(sg => sg.pid + "|" + sg.year + "|" + sg.b.step)).size;
      const orderNote = st.mode === "year" && st.moveMode === "one" && st.kinds.has("Moves")
        ? "Moves are recorded by year, not month, so the order within a year is not known; they play in surname order. " : "";
      const an = animNow();
      // Career moves (new positions) in the window, by the sectors of the new position; of which changed place (lines).
      const inWin = x => w && x.m.year >= w[0] && x.m.year <= w[1] && inSectors(x.p);
      const careerN = datedMoves.filter(inWin).length, changedN = datedMoves.filter(x => inWin(x) && x.m.changed).length;
      const movePart = !w || !st.kinds.has("Moves") ? "" : orderNote +
        P.plural(careerN, "career move") + " (new positions) " + timeText() + ", of which " + P.fmtInt(changedN) + " changed place" +
        (an ? "; " + Math.min(Math.max(an.k, 0), an.list.length) + " of " + P.plural(an.list.length, "line") + " played so far" :
              "; " + P.plural(mNow, "line") + " drawn") + " (dashed)" +
        (mFade ? "; " + P.plural(mFade, "earlier move") + " fading out" : "") + ". ";
      const evPart = !showsEvents() ? "" :
        (w ? KINDS.filter(showKind).map(k => P.plural(evStrong(k), k === "Birth" ? "birth" : "medical degree")).join(" and ") + " " + timeText() +
             " (" + KINDS.filter(showKind).map(k => (k === "Birth" ? "stars" : "diamonds")).join(" and ") + ", shown only in their own " + (st.mode === "year" ? "year" : "decade") + "); " +
             P.plural(st.undatedEvents, "undated event") + " left out. "
           : KINDS.filter(showKind).map(k => P.plural(evCount(k), k === "Birth" ? "birth" : "medical degree")).join(" and ") + " (" + KINDS.filter(showKind).map(k => (k === "Birth" ? "stars" : "diamonds")).join(" and ") + "). ") +
        (showKind("Birth") ? P.plural(noBirthplace, "person", "people") + " " + verb(noBirthplace, "has", "have") + " no birthplace on the map (none recorded, or recorded only as a country) and first appear" + verb(noBirthplace, "s", "") + " at their earliest known step. " : "");
      const leftOut = !showPosts() ? "" :
        (w ? P.plural(undated, "undated post") + " left out of year and decade views. Posts with no recorded end year are shown until the person's next post or death (" + P.fmtInt(noEndHere) + " in this window). "
           : P.plural(undated, "undated post") + " " + verb(undated, "counts", "count") + " for people only. Hover a place for its years in use (first to last year among its dated posts with an end year; " +
             P.plural(noYear, "place") + " " + verb(noYear, "has", "have") + " none). ") +
        P.plural(unmappable, "post") + " at unmappable places " + verb(unmappable, "is", "are") + " not drawn; " +
        P.plural(countryOnly, "post") + " recorded only as a country " + verb(countryOnly, "is", "are") + " counted but not drawn.";
      setCountryNote(showPosts() ? MCT.countryNote(countryOnly, true) : "");
      document.getElementById("pl-status").textContent = nothing() ? "Tick at least one item to show." : timeLabel() + " · " + selText.charAt(0).toUpperCase() + selText.slice(1) + ": " + postPart + movePart + evPart + leftOut;
      // Legend for the current colouring.
      const sizes = C.SIZE_LABELS.map((l, i) => '<div class="swatch-row"><span class="swatch" style="width:' + (2 * C.SIZE_RADII[i]) + "px;height:" + (2 * C.SIZE_RADII[i]) +
        "px;background:" + C.NO_YEAR.hex + '"></span>' + l + "</div>").join("");
      const shapes = showsEvents() ? '<h3 class="sub">Births and degrees</h3>' + KINDS.filter(showKind).map(k => '<div class="swatch-row"><span style="display:inline-block;width:18px;line-height:0">' + MCT.cityMarkers.shapeSwatch(k, 13) + "</span>" + (k === "Birth" ? "Birth (star)" : "Medical degree (diamond)") + "</div>").join("") +
        (w ? '<p class="legend-note">Shown only in their own year or decade.</p>' : '<p class="legend-note">All shown over the full span.</p>') : "";
      const colourPart = sel.length === 1
        ? '<h3 class="sub">Posts</h3><div class="swatch-row"><span class="swatch" style="background:' + D.colours.get(sel[0]) + '"></span>' + esc(sel[0]) + "</div>"
        : '<h3 class="sub">Posts: pie slices</h3><p class="legend-note">People by sector at each place, in the sector colours of the panel: each post under its first ticked sector by priority, earliest first, clockwise from 12 o&rsquo;clock. A place with one sector is a solid dot.</p>';
      const moveLegend = w && st.kinds.has("Moves") ? '<h3 class="sub">Moves</h3><div class="swatch-row"><span style="display:inline-block;width:18px;line-height:0">' + MOVE_SWATCH +
        "</span>A career move that changed place, from the site or place of the previous position to the new one" + "</div>" + (st.mode === "year" ? '<p class="legend-note">Bright in its year, faint the year after.</p>' : "") +
        '<p class="legend-note">A career move is every new position after a person\u2019s first; only one to a different site, city or region draws a line.</p>' : "";
      document.getElementById("pl-legend").innerHTML = (showPosts() ? colourPart + '<h3 class="sub">People (dot size, at zoom 6)</h3>' + sizes +
        '<p class="legend-note">Dots sit at exact sites where the Institution Locations sheet gives one, otherwise at the city. Sites of one city that would overlap are drawn as one dot until you zoom in.</p>' : "") + moveLegend + shapes +
        (st.outlines ? '<p class="legend-note">Outlines: places recorded only to a region or an approximate area, ' + "in the colour of the ticked sector with most people there." + "</p>" : "");
    }
    const legend = document.querySelector("#pl-wrap .map-legend");
    document.getElementById("pl-legend-collapse").onclick = () => { legend.dataset.open = legend.dataset.open === "true" ? "false" : "true"; };

    // Larger outlines first, so smaller ones sit on top and stay clickable.
    const areaCache = new Map();
    function areaOf(f) {
      const k = f.properties.e.key;
      if (!areaCache.has(k)) { const b = L.geoJSON(f).getBounds(); areaCache.set(k, (b.getEast() - b.getWest()) * (b.getNorth() - b.getSouth())); }
      return areaCache.get(k);
    }
    outlinesReady.then(geo => { MCT.checkOutlines(geo, D); outlineGeo = new Map(geo.features.map(f => [f.properties.place, f])); update(); });
    update();

    MCT.onShow = MCT.onShow || {};
    MCT.onShow.places = () => {
      sizeMap(); map.invalidateSize({ pan: false }); dispatchEvent(new Event("resize"));
      const id = location.hash.split("/")[1] || "";                       // #places/<findings layer id>
      if (id && (!st.layer || st.layer.def.id !== id)) setLayer(id);
    };
    MCT.onHide = MCT.onHide || {};
    MCT.onHide.places = stop;
    MCT._pl = { map: () => map, deck: () => bundle.deck, st, setLayer, cities: () => cities, areas: () => areas, outlines: () => outlineFeatures, setMode, update, yearMoves };   // debug handle
  }

  MCT.registerTab("places", init);
})(window);
