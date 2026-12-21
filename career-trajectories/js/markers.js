/* markers.js: city markers for one person's steps (Career Paths and the variants pages).
   Alex, 2026-10-15: a fixed-size pie dot, equal slices, one per sector colour (colour = first sector by
   priority), the earliest step's colour first, clockwise from 12 o'clock, with the number of steps at the
   place beside it when there is more than one.
   Alex, 2026-10-16 (pending pick 4 closed): birth is a star, medical degree a diamond, in the neutral colour
   (MCT.STYLE.NEUTRAL_COLOUR) with a dark rim. Alex, 2026-10-20: the shapes stand alone, with no circle or pie behind
   them; at a city with posts the shape sits just beside the pie, to its left (a small fixed offset); a city with only
   such steps shows the shape at the pie's size. In a comparison the shapes are filled in the person's colour. Where
   birth and degree share a city, the star and the diamond sit side by side, star first (PROVISIONAL).
   Sizes come from MCT.STYLE. Every marker object is the location itself, so picking returns
   { pos, steps, neutral, kinds, order, nSteps, key } for tooltips and the pinned card. */
(function (window) {
  "use strict";
  const MCT = window.MCT = window.MCT || {};
  const C = MD.palette;
  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
  const svgUrl = svg => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  const RIM = "rgb(" + C.MAP.TRACE_DOT_STROKE.slice(0, 3).join(",") + ")";
  const pieCache = new Map();

  // Legend highlighting (Alex, 2026-10-16): a colour key "~#rrggbb" is that step faded: drawn grey (FADE_GREY)
  // at FADE opacity, so only the highlighted sector stands out. The caller decides which steps are faded, so a
  // lit and a faded step of the same colour at one place are two slices.
  const FADE = 0.1, FADE_GREY = "#8a8780";
  const isFaded = c => typeof c === "string" && c[0] === "~";
  const hexOf = c => (isFaded(c) ? c.slice(1) : c);       // the step's own colour
  const paintOf = c => (isFaded(c) ? FADE_GREY : c);      // the colour it is painted in
  const fadeKey = c => (isFaded(c) ? c : "~" + c);

  // Pie drawn at 64 px and scaled down by deck: equal slices, earliest first, clockwise from 12 o'clock.
  // A pie whose slices are all faded fades its rim too.
  function pieUrl(colours) {
    const key = colours.join();
    if (pieCache.has(key)) return pieCache.get(key);
    let body;
    const op = c => (isFaded(c) ? ' fill-opacity="' + FADE + '"' : "");
    if (colours.length === 1) body = '<circle cx="32" cy="32" r="30" fill="' + paintOf(colours[0]) + '"' + op(colours[0]) + "/>";
    else body = colours.map((col, i) => {
      const a0 = 2 * Math.PI * i / colours.length, a1 = 2 * Math.PI * (i + 1) / colours.length;
      const p = a => (32 + 30 * Math.sin(a)).toFixed(2) + " " + (32 - 30 * Math.cos(a)).toFixed(2);
      return '<path d="M32 32 L' + p(a0) + " A30 30 0 " + (a1 - a0 > Math.PI ? 1 : 0) + " 1 " + p(a1) + ' Z" fill="' + paintOf(col) + '"' + op(col) + "/>";
    }).join("");
    const url = svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">' + body +
      '<circle cx="32" cy="32" r="30" fill="none" stroke="' + RIM + '" stroke-opacity="' + (colours.every(isFaded) ? FADE : 0.94) + '" stroke-width="3"/></svg>');
    pieCache.set(key, url);
    return url;
  }

  // Neutral shapes, drawn in a 64-unit box: a five-point star (birth) and a diamond (medical degree).
  const KINDS = ["Birth", "Medical degree"];
  const star = (cx, cy) => Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 14 : 30, a = Math.PI * i / 5;
    return (cx + r * Math.sin(a)).toFixed(2) + "," + (cy - r * Math.cos(a)).toFixed(2);
  }).join(" ");
  const diamond = (cx, cy) => [[0, -29], [24, 0], [0, 29], [-24, 0]].map(([x, y]) => (cx + x) + "," + (cy + y)).join(" ");
  function shapeBody(kind, cx, op, fill) {
    const S = MCT.STYLE;
    return '<polygon points="' + (kind === "Birth" ? star(cx, 33) : diamond(cx, 32)) + '" fill="' + (fill || S.NEUTRAL_COLOUR) + '" stroke="' + RIM +
      '" stroke-width="4" stroke-linejoin="round" fill-opacity="' + op + '" stroke-opacity="' + (op < 1 ? op : 0.94) + '"/>';
  }
  // kinds: ["Birth"], ["Medical degree"] or both (side by side, 128 x 64). faded: legend highlighting is on.
  // fill: the shape's colour (a person's colour in a comparison); the neutral grey by default.
  function shapeUrl(kinds, faded, fill) {
    const key = "shape|" + kinds.join() + "|" + !!faded + "|" + (fill || "");
    if (pieCache.has(key)) return pieCache.get(key);
    const op = faded ? FADE : 1, w = 64 * kinds.length;
    const url = svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="64">' +
      kinds.map((k, i) => shapeBody(k, 32 + 64 * i, op, faded ? null : fill)).join("") + "</svg>");
    pieCache.set(key, url);
    return url;
  }
  // Inline swatch for legends and the timeline (px square).
  function shapeSwatch(kind, px, fill) {
    return '<svg class="shape-swatch" width="' + px + '" height="' + px + '" viewBox="-2 -2 68 68" aria-hidden="true">' + shapeBody(kind, 32, 1, fill) + "</svg>";
  }

  // Group city-precision steps by location: the exact site where the step has one (Alex, 2026-11-01), else the city point;
  // ckey is the city point, for anything matched by city (comparison overlaps and crossings). colourOf(step) gives a post's colour. allColoured: birth and degree steps
  // also add a slice (Career Paths comparisons, where a slice is a person; their star or diamond still sits at the centre).
  function locations(cityRows, colourOf, allColoured) {
    const by = new Map();
    cityRows.forEach(s => {
      const k = s.lat + "," + s.lon;
      if (!by.has(k)) by.set(k, { key: k, pos: [s.lon, s.lat], ckey: s.clat + "," + s.clon, steps: [], neutral: [], colours: new Map() });
      const L = by.get(k); L.steps.push(s);
      if (!s.post) { L.neutral.push(s); if (!allColoured) return; }
      const c = colourOf(s), t = s.dated ? s.start : Infinity;
      if (!L.colours.has(c) || t < L.colours.get(c).t || (t === L.colours.get(c).t && s.step < L.colours.get(c).step)) L.colours.set(c, { t, step: s.step });
    });
    return [...by.values()].map(L => {
      L.order = [...L.colours.entries()].sort((a, b) => a[1].t - b[1].t || a[1].step - b[1].step).map(e => e[0]);
      L.nSteps = new Set(L.steps.map(s => s.pid + "|" + s.orig_step)).size;   // a person's split step once; several people's steps each count
      L.kinds = KINDS.filter(k => L.neutral.some(s => s.stage === k));
      return L;
    });
  }

  // Layers for a set of locations. o: { id, radius, active, offset, shapeFill, ring, noCount }
  //   radius: pie radius (default MCT.STYLE.PIE_RADIUS_PX); active: a legend highlight is on, so shapes and counts of
  //   unlit places fade (slices fade by their "~" colour keys);
  //   offset: L => [dx, dy] pixel offset of the whole marker (comparison: people at one city sit side by side);
  //   shapeFill: L => colour for the birth star and degree diamond (comparison: the person's colour);
  //   ring: L => [r, g, b, a] or null, a thin ring around the dot (comparison: the person's colour);
  //   noCount: leave out the step count (the comparison draws one count per city instead).
  // The birth star and degree diamond stand alone (Alex, 2026-10-20): beside the pie, to its left, where the city has
  // posts; at the pie's place and size where it has none.
  const RING_URL = svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="29" fill="none" stroke="#fff" stroke-width="4"/></svg>');
  function layers(locs, o) {
    const S = MCT.STYLE;
    o = o || {};
    const id = o.id || "city", R = o.radius || S.PIE_RADIUS_PX, NS = R * S.NEUTRAL_CENTRE_SHAPE_PX / S.PIE_RADIUS_PX;
    const hi = !!o.active, A = Math.round(FADE * 255);
    const off = o.offset || (() => [0, 0]);
    const lit = L => !L.order.length || L.order.some(c => !isFaded(c));
    const shapeFaded = L => (L.shapeFaded != null ? L.shapeFaded : hi);
    const ink = rgb(C.SERIES.ink);
    // Shape height: beside a pie, NS (both shapes: 0.8 NS each, side by side); alone, the pie's diameter.
    const shapeH = L => (L.order.length ? NS * (L.kinds.length > 1 ? 0.8 : 1) : 2 * R * (L.kinds.length > 1 ? 0.8 : 1));
    const shapeOffset = L => {
      const [dx, dy] = off(L);
      if (!L.order.length) return [dx, dy];
      const w = shapeH(L) * L.kinds.length;            // the icon is kinds.length shapes wide
      return [dx - R - S.SHAPE_GAP_PX * R / S.PIE_RADIUS_PX - w / 2, dy];   // the gap scales with the pie
    };
    const fill = L => (o.shapeFill ? o.shapeFill(L) : null);
    const out = [
      new deck.IconLayer({ id: id + "-pie", data: locs.filter(L => L.order.length), pickable: true, getPosition: L => L.pos,
        getIcon: L => ({ id: L.order.join(), url: pieUrl(L.order), width: 64, height: 64 }), getSize: 2 * R, sizeUnits: "pixels",
        getPixelOffset: off, updateTriggers: { getSize: [R], getPixelOffset: [locs] }, parameters: { depthTest: false } })
    ];
    if (o.ring) out.push(new deck.IconLayer({ id: id + "-person-ring", data: locs.filter(L => L.order.length && o.ring(L)), pickable: false,
      getPosition: L => L.pos, getIcon: () => ({ id: "person-ring", url: RING_URL, width: 64, height: 64, mask: true }),
      getSize: 2 * R + 5, sizeUnits: "pixels", getColor: L => o.ring(L), getPixelOffset: off,
      updateTriggers: { getColor: [locs, hi], getPixelOffset: [locs] }, parameters: { depthTest: false } }));
    out.push(new deck.IconLayer({ id: id + "-neutral", data: locs.filter(L => L.kinds.length), pickable: true, getPosition: L => L.pos,
      getIcon: L => ({ id: "shape|" + L.kinds.join() + "|" + shapeFaded(L) + "|" + (fill(L) || ""), url: shapeUrl(L.kinds, shapeFaded(L), fill(L)), width: 64 * L.kinds.length, height: 64 }),
      getSize: shapeH, sizeUnits: "pixels", getPixelOffset: shapeOffset,
      updateTriggers: { getSize: [R, NS], getIcon: [hi, locs], getPixelOffset: [locs] }, parameters: { depthTest: false } }));
    if (!o.noCount) out.push(new deck.TextLayer({ id: id + "-count", data: locs.filter(L => L.nSteps > 1), pickable: true, getPosition: L => L.pos,
        getText: L => String(L.nSteps), getSize: S.COUNT_FONT_PX, sizeUnits: "pixels",
        getColor: L => (lit(L) && !(hi && !L.order.length) ? ink : ink.slice(0, 3).concat([A])),
        fontFamily: "Inter, system-ui, sans-serif", fontWeight: 600, getTextAnchor: "start", getAlignmentBaseline: "center",
        getPixelOffset: L => { const [dx, dy] = off(L); return [dx + R + 3, dy - R + 2]; }, background: true,
        getBackgroundColor: L => [255, 255, 255, lit(L) && !(hi && !L.order.length) ? 230 : A], backgroundPadding: [3, 1],
        updateTriggers: { getPixelOffset: [R, locs], getColor: [hi, locs], getBackgroundColor: [hi, locs] }, parameters: { depthTest: false } }));
    return out;
  }

  // Rings at region, country and area places (Alex, 2026-10-16): the path reaches the outline's reference
  // point, where a small hollow ring in the step's colour marks it (neutral for birth or degree). Several colours at
  // one point: one ring divided into equal arcs, earliest first, clockwise from 12 o'clock (the pie rule).
  // A dark hairline rims the ring. Radius and stroke from MCT.STYLE (approved 2026-10-16: 5 px, 2.5 px).
  // rows: dated region/country/area steps reached on the path, then undated ones (not joined; Alex, 2026-10-16);
  // all: every visible step at those places (tooltip, card).
  function rings(rows, all, colourOf) {
    const by = new Map();
    rows.forEach(s => {
      const k = s.lat + "," + s.lon;
      if (!by.has(k)) by.set(k, { key: "ring|" + k, pos: [s.lon, s.lat], colours: [], ring: true });
      const R = by.get(k), c = colourOf(s);
      if (!R.colours.includes(c)) R.colours.push(c);   // rows arrive in path order, so earliest first
    });
    return [...by.values()].map(R => { R.steps = all.filter(s => s.lat + "," + s.lon === R.key.slice(5)); return R; });
  }
  // The ring as an SVG in pixel units (box D = its full diameter, drawn at 4x for sharpness).
  function ringBox() {
    const S = MCT.STYLE, r = S.RING_RADIUS_PX, w = S.RING_WIDTH_PX, rim = r + w / 2 + 0.5;
    return { r, w, rim, D: 2 * (rim + 1) };
  }
  function ringUrl(colours) {
    const key = "ring|" + colours.join();
    if (pieCache.has(key)) return pieCache.get(key);
    const { r, w, rim, D } = ringBox(), h = D / 2;
    const op = c => (isFaded(c) ? ' stroke-opacity="' + FADE + '"' : "");
    const pt = a => (h + r * Math.sin(a)).toFixed(3) + " " + (h - r * Math.cos(a)).toFixed(3);
    const n = colours.length;
    const arcs = n === 1
      ? '<circle cx="' + h + '" cy="' + h + '" r="' + r + '" fill="none" stroke="' + paintOf(colours[0]) + '" stroke-width="' + w + '"' + op(colours[0]) + "/>"
      : colours.map((c, i) => {
          const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n;
          return '<path d="M' + pt(a0) + " A" + r + " " + r + " 0 " + (a1 - a0 > Math.PI ? 1 : 0) + " 1 " + pt(a1) + '" fill="none" stroke="' + paintOf(c) +
            '" stroke-width="' + w + '"' + op(c) + "/>";
        }).join("");
    const url = svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="' + 4 * D + '" height="' + 4 * D + '" viewBox="0 0 ' + D + " " + D + '">' + arcs +
      '<circle cx="' + h + '" cy="' + h + '" r="' + rim + '" fill="none" stroke="' + RIM + '" stroke-width="1" stroke-opacity="' +
      (colours.every(isFaded) ? FADE : 0.78) + '"/></svg>');
    pieCache.set(key, url);
    return url;
  }
  // o: { id, offset: R => [dx, dy], halo: R => [r, g, b, a] or null (comparison: a thin ring in the person's colour) }
  function ringLayers(rs, o) {
    o = o || {};
    const id = o.id || "ring", D = ringBox().D, off = o.offset || (() => [0, 0]);
    const out = [
      new deck.IconLayer({ id: id + "-ring", data: rs, pickable: true, getPosition: R => R.pos,
        getIcon: R => ({ id: "ring|" + R.colours.join() + "|" + D, url: ringUrl(R.colours), width: 4 * D, height: 4 * D }),
        getSize: D, sizeUnits: "pixels", getPixelOffset: off, updateTriggers: { getIcon: [D], getSize: [D], getPixelOffset: [rs] }, parameters: { depthTest: false } })
    ];
    if (o.halo) out.push(new deck.IconLayer({ id: id + "-ring-halo", data: rs.filter(R => o.halo(R)), pickable: false, getPosition: R => R.pos,
      getIcon: () => ({ id: "person-ring", url: RING_URL, width: 64, height: 64, mask: true }), getSize: D + 5, sizeUnits: "pixels",
      getColor: R => o.halo(R), getPixelOffset: off, updateTriggers: { getColor: [rs], getPixelOffset: [rs] }, parameters: { depthTest: false } }));
    return out;
  }

  // Step swatch for the timeline, the People drawer and the legend, matching the map (Alex, 2026-10-16):
  // a city post is a filled circle and a region, country or area post a hollow ring, in the step's colour;
  // birth a star and medical degree a diamond; a step at no mappable place a short grey dash (not drawn).
  // rows: the rows of one step (several when it is recorded at several places; any city among them: a circle). A row
  // recorded only as a country is not on any map (Alex, 2026-10-30), so a step with nothing else takes the dash.
  const DASH = "#8a8780";   // 3.6:1 on white
  function swatchSvg(kind, colour, px, fill) {
    const open = '<svg class="shape-swatch" width="' + px + '" height="' + px + '" viewBox="0 0 12 12" aria-hidden="true">';
    if (kind === "circle") return open + '<circle cx="6" cy="6" r="5" fill="' + colour + '" stroke="rgba(0,0,0,0.25)" stroke-width="0.75"/></svg>';
    if (kind === "ring") return open + '<circle cx="6" cy="6" r="3.9" fill="none" stroke="' + colour + '" stroke-width="2.4"/>' +
      '<circle cx="6" cy="6" r="5.5" fill="none" stroke="' + RIM + '" stroke-width="0.6" stroke-opacity="0.6"/></svg>';
    if (kind === "dash") return open + '<line x1="2.5" y1="6" x2="9.5" y2="6" stroke="' + DASH + '" stroke-width="2" stroke-linecap="round"/></svg>';
    return shapeSwatch(kind, px, fill);
  }
  function stepSwatch(rows, colour, px, fill) {
    const s = rows[0], mapped = rows.filter(x => (x.placed != null ? x.placed : x.mapped_place));
    const kind = !mapped.length ? "dash" : !s.post ? s.stage : mapped.some(x => x.precision === "City") ? "circle" : "ring";
    return swatchSvg(kind, colour, px || 12, fill);
  }

  MCT.cityMarkers = { rings, ringLayers, ringUrl, ringBox, swatchSvg, stepSwatch, isFaded, hexOf, paintOf, fadeKey, FADE_GREY,  locations, layers, pieUrl, shapeUrl, shapeSwatch, KINDS, FADE };
})(window);
