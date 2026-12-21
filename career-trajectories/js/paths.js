/* paths.js: geometry for career-path segments (Career Paths map and the variants pages).
   Alex, 2026-10-15: each segment is drawn as a slight arc that bows to the RIGHT of its direction of
   travel, so A->B and B->A bow apart instead of overlapping; the same for split-step fan segments.
   The arc is a quadratic curve in Web Mercator space, its control point offset perpendicular to the
   chord by MCT.STYLE.PATH_BOW x chord length. Longitudes are unwrapped so a segment takes the shorter
   way round; the PathLayer's wrapLongitude splits it at the map edge.
   arrows() places direction marks along a path at a fixed screen spacing, for the variants page. */
(function (window) {
  "use strict";
  const MCT = window.MCT = window.MCT || {};
  const D2R = Math.PI / 180;
  const mercY = lat => Math.log(Math.tan(Math.PI / 4 + Math.max(-85, Math.min(85, lat)) * D2R / 2));
  const invY = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / D2R;

  // a, b: [lon, lat]. Returns the arc as [[lon, lat], ...] (n + 1 points).
  function arc(a, b, bow, n) {
    n = n || 24;
    let bl = b[0];
    if (bl - a[0] > 180) bl -= 360; else if (a[0] - bl > 180) bl += 360;
    const ax = a[0] * D2R, ay = mercY(a[1]), bx = bl * D2R, by = mercY(b[1]);
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    if (len < 1e-9) return [a, [bl, b[1]]];
    // Right of travel, on a map with north up: rotate the direction (dx, dy) by -90 degrees.
    const cx = (ax + bx) / 2 + bow * dy, cy = (ay + by) / 2 - bow * dx;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      const x = u * u * ax + 2 * u * t * cx + t * t * bx, y = u * u * ay + 2 * u * t * cy + t * t * by;
      pts.push([x / D2R, invY(y)]);
    }
    return pts;
  }

  // Direction marks along one segment's path: about one every `spacing` screen pixels at deck zoom `zoom`
  // (deck = Leaflet - 1), at least one, evenly spaced at (i + 0.5) / n of the length. Returns
  // [{ pos: [lon, lat], angle }] with angle in degrees, counter-clockwise from east as deck's IconLayer expects.
  function arrows(pts, zoom, spacing) {
    const W = 512 * Math.pow(2, zoom) / (2 * Math.PI);
    const px = pts.map(p => [p[0] * D2R * W, -mercY(p[1]) * W]);
    const lens = [0];
    for (let i = 1; i < px.length; i++) lens.push(lens[i - 1] + Math.hypot(px[i][0] - px[i - 1][0], px[i][1] - px[i - 1][1]));
    const total = lens[lens.length - 1];
    if (total < 1) return [];
    const n = Math.max(1, Math.round(total / spacing)), out = [];
    for (let k = 0; k < n; k++) {
      const target = (k + 0.5) * total / n;
      let i = 1; while (i < lens.length - 1 && lens[i] < target) i++;
      const f = (target - lens[i - 1]) / Math.max(1e-9, lens[i] - lens[i - 1]);
      const lon = pts[i - 1][0] + f * (pts[i][0] - pts[i - 1][0]);
      out.push({ pos: [((lon + 540) % 360) - 180, pts[i - 1][1] + f * (pts[i][1] - pts[i - 1][1])],   // fold back into one world
                 angle: -Math.atan2(px[i][1] - px[i - 1][1], px[i][0] - px[i - 1][0]) / D2R });
    }
    return out;
  }

  // Segments of one career. nodes: dated steps in date order, each { rows: [step rows with places] }.
  // A segment joins every place of one node to every place of the next (split steps fan out). Repeat trips
  // in the same direction between the same two places bow progressively further out (Alex, 2026-10-15):
  // bow = PATH_BOW + n x PATH_BOW_STEP for the n-th earlier trip, so every trip is its own line.
  function segments(nodes) {
    const S = MCT.STYLE, seen = new Map(), out = [];
    for (let i = 1; i < nodes.length; i++) nodes[i - 1].rows.forEach(a => nodes[i].rows.forEach(b => {
      if (a.lon === b.lon && a.lat === b.lat) return;
      const key = a.lat + "," + a.lon + ">" + b.lat + "," + b.lon, n = seen.get(key) || 0;
      seen.set(key, n + 1);
      out.push({ i, a, b, repeat: n, fromStep: nodes[i - 1].step, path: arc([a.lon, a.lat], [b.lon, b.lat], S.PATH_BOW + n * S.PATH_BOW_STEP) });
    }));
    return out;
  }

  // Path layers: invisible wide hover strip, thin dashed line, faint arrowheads. Segments with i > k are hidden.
  // o: { id, colour: [r, g, b], dash, spacing } override MCT.STYLE for the variants pages; o.alpha (0-1) scales the line
  // and arrow opacity (a faded person in a Career Paths comparison).
  const CHEVRON = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path d="M7 4 L19 12 L7 20" fill="none" stroke="#000" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>');
  function layers(segs, k, zoom, o) {
    const S = MCT.STYLE;
    o = o || {};
    const id = o.id || "path", col = o.colour || S.PATH_COLOUR, shown = segs.filter(sg => sg.i <= k);
    const al = o.alpha == null ? 1 : o.alpha;
    const arrowsData = shown.flatMap(sg => arrows(sg.path, zoom, o.spacing || S.PATH_ARROW_SPACING_PX));
    return [
      new deck.PathLayer({ id: id + "-hover", data: shown, getPath: sg => sg.path, getColor: [col[0], col[1], col[2], 1],
        getWidth: S.PATH_HOVER_PX, widthUnits: "pixels", wrapLongitude: true, pickable: true, parameters: { depthTest: false } }),
      new deck.PathLayer({ id: id + "-line", data: shown, getPath: sg => sg.path, getColor: [col[0], col[1], col[2], Math.round(255 * al)],
        getWidth: S.PATH_WIDTH_PX, widthUnits: "pixels", getDashArray: o.dash || S.PATH_DASH, dashJustified: true,
        extensions: [new deck.PathStyleExtension({ dash: true })], wrapLongitude: true, pickable: false,
        updateTriggers: { getColor: [String(col), al], getDashArray: [String(o.dash)] }, parameters: { depthTest: false } }),
      new deck.IconLayer({ id: id + "-arrows", data: arrowsData, getPosition: d => d.pos, getAngle: d => d.angle,
        getIcon: () => ({ id: "chevron", url: CHEVRON, width: 24, height: 24, mask: true }), getSize: S.PATH_ARROW_PX, sizeUnits: "pixels",
        getColor: [col[0], col[1], col[2], Math.round(S.PATH_ARROW_ALPHA * al)], updateTriggers: { getColor: [String(col), al] }, pickable: false,
        parameters: { depthTest: false } })
    ];
  }

  // Tooltip for a hovered segment. D: the loaded data (needs places, moves). Career moves (Alex, 2026-11-01): every
  // position after a person's first is a career move; birth and medical degree are not positions, so a segment to one of
  // them, or from one to the first position, is not a career move. Places name the exact site where the step has one.
  function tipHtml(sg, D) {
    const esc = t => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const yrs = s => !s.dated ? "undated" : (s.end == null ? s.start + "–?" : s.end === s.start ? String(s.start) : s.start + "–" + s.end);
    const end = (label, s) => "<b>" + label + ":</b> " + esc([s.title, s.institution].filter(Boolean).join(", ") || s.stage) +
      "<br>" + esc(MCT.siteLabel(s, D.places, "tip")) + " · " + yrs(s);
    if (!D._moveBy) { D._moveBy = new Map(); D.moves.forEach(m => D._moveBy.set(m.pid + "|" + m.step, m)); }
    const b = sg.b, m = b.post ? D._moveBy.get(b.pid + "|" + b.orig_step) : null;
    const note = !b.post ? b.stage + " is not a position: not a career move."
      : !m ? "The person\u2019s first position: not a career move."
      : m.changed ? "Career move: a new position at a different place."
      : "Career move (a new position), at the same place as the previous position, so not a change of place.";
    return "<b>" + b.start + "</b>" + (sg.repeat ? " · trip " + (sg.repeat + 1) + " on this route" : "") + "<br>" +
      end("From", sg.a) + "<br>" + end("To", b) + "<br><i>" + note + "</i>";
  }

  MCT.paths = { arc, arrows, segments, layers, tipHtml };
})(window);
