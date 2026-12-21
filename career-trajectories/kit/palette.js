/* palette.js: colour constants and map-layer recipes from "The Meyer Correspondence Network".
   Values come from js/institution_types.js, map_census.html and map_diffusion.html.
   Exposes window.MD.palette. Map recipes need deck.gl 8.9.35 (window.deck) at call time.

   The category palette is keyed by NAME in the original (institution types). For a new
   dataset, keep the ORDER and assign colours to your categories by rank (largest first),
   via MD.palette.assign(names); a category then keeps its colour on every chart and map. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};

  // 39 categorical colours in their original order. Eight of the first ten are Tableau 10.
  const CATEGORICAL = [
    "#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#2f8b21", "#edc948", "#b07aa1", "#ff9da7",
    "#9c755f", "#305173", "#b76b20", "#a23a3c", "#598a86", "#3e7437", "#ba9e3d", "#7f5673",
    "#c47981", "#6d503f", "#8296b0", "#fabb87", "#e0918c", "#b0d3d0", "#95bb8c", "#e1c987",
    "#c1a2b7", "#f5bdc1", "#b0988b", "#1e3044", "#7f5026", "#672b2a", "#476461", "#304e2a",
    "#8d7b43", "#523a4b", "#8c5f63", "#443329", "#586789", "#023e71", "#b35f4b"
  ];
  const NONE_COLOUR = "#d3d1ca";   // "None recorded"
  const OTHER_COLOUR = "#302e28";  // grouped small categories, or any unknown name

  // names: category names in rank order. Returns a Map name -> colour.
  // Past 39 names, or for names marked other, OTHER_COLOUR.
  function assign(names, opts) {
    opts = opts || {};
    const m = new Map();
    names.forEach((n, i) => m.set(n, i < CATEGORICAL.length ? CATEGORICAL[i] : OTHER_COLOUR));
    if (opts.noneLabel) m.set(opts.noneLabel, NONE_COLOUR);
    if (opts.otherLabel) m.set(opts.otherLabel, OTHER_COLOUR);
    return m;
  }

  // House series colours for Plotly.
  const SERIES = {
    navy: "#002D72",          // main series, "active", "continuing"
    goldLine: "#b8860b",      // second series, "new" (reads on white; #F0B323 does not)
    gold: "#F0B323",          // highlighted bars inside a navy bar chart
    steps: ["#002D72", "#4f76b8", "#9fb8de"],   // three-level stack, dark to light
    heat: [[0, "#f4f6fa"], [1, "#002D72"]],
    grid: "#ece8e1",
    text: "#4a4640",
    ink: "#1c1a15"
  };

  // Severity scale A-E: [badge, banner wash].
  const TIERS = { A: ["#a83232", "#fbeaea"], B: ["#c87f3a", "#fbf3e9"], C: ["#b8893a", "#faf7f0"], D: ["#6a6660", "#f3f1ee"], E: ["#4a6b8a", "#eef3f8"] };

  // ---- Map colours (deck.gl RGBA) --------------------------------------------------------
  const MAP = {
    OCEAN_HEX: "#fae9d3",
    BORDER: { color: "#002D72", weight: 0.75, opacity: 0.9 },
    ARC: [139, 42, 26, 130],                 // faded ink red, both ends
    ORIGIN_FILL: [110, 75, 45, 95],
    ORIGIN_STROKE: [90, 55, 30, 150],
    HUB_FILL: [240, 179, 35, 240],           // gold moving centre
    HUB_STROKE: [0, 45, 114, 255],           // navy
    POINT_STROKE: [0, 0, 0, 180],
    TRACE_LINE: [0, 180, 216, 217],          // cyan #00B4D8 at 0.85
    TRACE_HALO: [0, 40, 50, 90],
    TRACE_DOT: [0, 180, 216, 230],
    TRACE_DOT_STROKE: [30, 30, 30, 240],
    HIGHLIGHT: [0, 180, 216, 240],
    MULTI_STROKE: [255, 255, 255, 235]       // white rim when several items share a place
  };

  // Seven-band duration scale (teal -> olive -> rust), years spent at a place. Alpha 140.
  const SPAN_BANDS = [
    { label: "0–1",   max: 1,  rgba: [59, 111, 101, 140], hex: "#3B6F65" },
    { label: "2–5",   max: 5,  rgba: [74, 115, 85, 140],  hex: "#4A7355" },
    { label: "6–10",  max: 10, rgba: [88, 118, 70, 140],  hex: "#587646" },
    { label: "11–20", max: 20, rgba: [106, 117, 52, 140], hex: "#6A7534" },
    { label: "21–30", max: 30, rgba: [126, 109, 40, 140], hex: "#7E6D28" },
    { label: "31–40", max: 40, rgba: [138, 92, 31, 140],  hex: "#8A5C1F" },
    { label: "41+",        max: Infinity, rgba: [143, 58, 23, 140], hex: "#8F3A17" }
  ];
  const NO_YEAR = { label: "No year", rgba: [139, 136, 120, 140], hex: "#8B8878" };
  const GHOST_ALPHA = 56;   // secondary places keep the band hue at ~22%
  function spanColour(earliest, latest) {
    if (earliest == null || latest == null) return NO_YEAR.rgba;
    const s = latest - earliest;
    return SPAN_BANDS.find(b => s <= b.max).rgba;
  }

  // Binned dot size (people at a place), judged at zoom 6, scaled with zoom.
  const SIZE_EDGES = [1, 2, 3, 5, 10, 25, 50, 200];
  const SIZE_RADII = [2.5, 3.5, 4.5, 6, 7.5, 9, 10.5, 12];
  const SIZE_LABELS = ["1", "2", "3–4", "5–9", "10–24", "25–49", "50–199", "200+"];
  function dotRadius(n, zoom) {
    if (!n) return 0;
    let i = 0;
    for (let k = 0; k < SIZE_EDGES.length; k++) { if (n >= SIZE_EDGES[k]) i = k; else break; }
    return Math.max(1.5, SIZE_RADII[i] * Math.max(0.55, Math.pow(2, (zoom - 6) / 4)));
  }
  // Composition-map radius: 4 to 18 px against the UNFILTERED maximum (filters never rescale).
  const pieRadius = (n, nMax) => 4 + 14 * Math.sqrt(Math.max(0, n - 1) / Math.max(1, nMax - 1));
  // Animated-map origin dot: grows with the cumulative count.
  const originRadius = cum => 1.5 + 0.43 * Math.sqrt(cum);
  // Arc curvature flattens with zoom: 0.3 at z2 ... 0 from z6.
  const arcHeight = z => Math.max(0, 0.3 * (1 - (z - 2) / 4));
  // Far-Pacific and South-Asian origins draw planar; great circles would loop over the poles.
  const isPlanarOrigin = lon => lon > 60 || lon < -140;

  // ---- deck.gl layer recipes --------------------------------------------------------------
  // Hotspot dots. places: [{lon, lat, n, earliest, latest, ghost}]
  function hotspotLayer(places, zoom, id) {
    return new deck.ScatterplotLayer({
      id: id || "hotspots", data: places, pickable: true,
      getPosition: p => [p.lon, p.lat],
      getRadius: p => dotRadius(p.n, zoom), radiusUnits: "pixels",
      getFillColor: p => { const c = spanColour(p.earliest, p.latest); return p.ghost ? [c[0], c[1], c[2], GHOST_ALPHA] : c; },
      stroked: true, getLineColor: MAP.POINT_STROKE, getLineWidth: 0.5, lineWidthUnits: "pixels",
      updateTriggers: { getRadius: [zoom] }, parameters: { depthTest: false }
    });
  }
  // One person's ordered moves: cyan path on a dark halo, waypoints 5px, endpoints 7px.
  // points: [{lon, lat}] in order.
  function traceLayers(points, id) {
    id = id || "trace";
    const path = points.map(p => [p.lon, p.lat]);
    const layers = [];
    if (points.length >= 2) {
      layers.push(new deck.PathLayer({ id: id + "-halo", data: [{ path }], getPath: d => d.path, getColor: MAP.TRACE_HALO,
        getWidth: 6, widthUnits: "pixels", pickable: false, parameters: { depthTest: false } }));
      layers.push(new deck.PathLayer({ id: id + "-line", data: [{ path }], getPath: d => d.path, getColor: MAP.TRACE_LINE,
        getWidth: 3, widthUnits: "pixels", pickable: false, parameters: { depthTest: false } }));
    }
    layers.push(new deck.ScatterplotLayer({ id: id + "-dots", data: points.map((p, i) => ({ ...p, _i: i })),
      getPosition: p => [p.lon, p.lat], getRadius: p => (p._i === 0 || p._i === points.length - 1) ? 7 : 5, radiusUnits: "pixels",
      getFillColor: MAP.TRACE_DOT, stroked: true, getLineColor: MAP.TRACE_DOT_STROKE, getLineWidth: 1.5, lineWidthUnits: "pixels",
      pickable: false, parameters: { depthTest: false } }));
    return layers;
  }
  // Flow arcs to a target. arcs: [{from:[lon,lat], to:[lon,lat]}]. Returns two layers (great-circle + planar).
  function arcLayers(arcs, zoom, id) {
    id = id || "arcs";
    const base = (data, gc, suffix) => new deck.ArcLayer({
      id: id + suffix, data, getSourcePosition: d => d.from, getTargetPosition: d => d.to,
      getSourceColor: MAP.ARC, getTargetColor: MAP.ARC, getWidth: 1.4, widthUnits: "pixels",
      greatCircle: gc, numSegments: 100, getHeight: arcHeight(zoom), pickable: false, parameters: { depthTest: false }
    });
    return [base(arcs.filter(a => !isPlanarOrigin(a.from[0])), true, "-gc"), base(arcs.filter(a => isPlanarOrigin(a.from[0])), false, "-planar")];
  }

  MD.palette = {
    CATEGORICAL, NONE_COLOUR, OTHER_COLOUR, assign, SERIES, TIERS, MAP,
    SPAN_BANDS, NO_YEAR, GHOST_ALPHA, spanColour,
    SIZE_EDGES, SIZE_RADII, SIZE_LABELS, dotRadius, pieRadius, originRadius, arcHeight, isPlanarOrigin,
    hotspotLayer, traceLayers, arcLayers
  };
})(window);
