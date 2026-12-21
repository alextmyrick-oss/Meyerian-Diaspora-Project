/* map-labels.js: the maps' own place names, drawn over CARTO's no-labels basemap (Alex's pick e of preview/map-labels.html, 20 Dec 2026).

   CARTO's labelled basemap names towns where no one in the cohort worked (Flint and Saginaw beside
   London, Ontario). With the no-labels basemap the map names only what it shows:
     - places: the cities the caller passes (those with a cohort post on the map being shown), ink text;
     - countries and states or provinces: from data/map_labels.json (Natural Earth label points and
       label zooms), in the muted uppercase the basemap used.
   Nothing crowds: labels are placed largest place first, and a label that would touch another label
   or another place's dot is left out until a zoom makes room for it (hover still names every place).
   At low zoom only the larger places are named (S.MAP_LABEL_MAX_BY_ZOOM).

   MCT.mapLabels.attach(map, { radius, theme }) -> { set(places), focus({ all, texts }) }   (focus: names always shown)   (a no-op when S.MAP_LABELS is "basemap")
     places: [{ text, lat, lon, w }]   w = weight (people there); radius(place) = its dot's radius in px;
     theme "dark" for In Motion's dark map.
   MCT.mapLabels.fromRows(rows, D, { weight: "people" | "rows" }): one place per city (mapped_place) of the step rows,
     at its city point; rows not at a city (regions, countries, areas) are not named.
   MCT.mapLabels.basemap(): the Positron style to draw ("light_nolabels", or "light_all" with CARTO's names). */
(function (window) {
  "use strict";
  const MCT = window.MCT = window.MCT || {};
  const S = () => MCT.STYLE;
  let regionsP = null;
  const regions = () => regionsP || (regionsP = fetch((MCT.DATA_BASE || "data/") + "map_labels.json?v=" + MCT.ASSET_V)
    .then(r => r.json()).catch(err => { console.error("map labels:", err); return { countries: [], regions: [] }; }));

  const canvas = document.createElement("canvas").getContext("2d");
  const widthOf = (text, font, spacing) => { canvas.font = font; return canvas.measureText(text).width + spacing * text.length; };
  const hits = (a, boxes) => boxes.some(b => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0);

  const on = () => S().MAP_LABELS === "cohort";
  function attach(map, opts) {
    opts = opts || {};
    if (!on()) return { set() {}, redraw() {}, focus() {} };
    const radius = opts.radius || (() => 5);
    // In the map's box above the deck overlay (z-index 500), so a highlight's glow never covers a name; below the kit panels.
    const host = L.DomUtil.create("div", "mct-labels" + (opts.theme === "dark" ? " mct-labels-dark" : ""), map.getContainer());
    let places = [], geo = null, force = { all: false, texts: new Set() };   // names a highlight must show (js/map-highlight.js)
    regions().then(g => { geo = g; draw(); });

    function draw() {
      const st = S(), z = map.getZoom(), size = map.getSize(), pad = st.MAP_LABEL_PAD_PX;
      host.innerHTML = "";
      const inView = p => p.x > -60 && p.x < size.x + 60 && p.y > -20 && p.y < size.y + 20;
      const boxes = [], html = [];
      // Panels, legends and controls laid over the map are obstacles too, so no name hides under them.
      const cb = map.getContainer().getBoundingClientRect(), wrap = map.getContainer().closest(".map-wrap") || map.getContainer().parentElement;
      [...wrap.children].filter(el => !el.contains(map.getContainer()) && !el.classList.contains("deck-tooltip"))
        .concat([...map.getContainer().querySelectorAll(".leaflet-control")])
        .forEach(el => {
          if (el.hidden || !el.offsetParent) return;
          const r = el.getBoundingClientRect();
          if (r.width && r.height) boxes.push({ x0: r.left - cb.left - 2, x1: r.right - cb.left + 2, y0: r.top - cb.top - 2, y1: r.bottom - cb.top + 2 });
        });
      const seen = places.map(pl => ({ pl, pt: map.latLngToContainerPoint([pl.lat, pl.lon]) })).filter(o => inView(o.pt));
      // Every shown place's dot is an obstacle, so no label covers another place.
      seen.forEach(o => { const r = radius(o.pl); o.box = { x0: o.pt.x - r, x1: o.pt.x + r, y0: o.pt.y - r, y1: o.pt.y + r, dot: true }; boxes.push(o.box); });
      const put = (text, pt, box, cls) => {
        const lp = pt;
        html.push('<span class="mct-label ' + cls + '" style="left:' + lp.x.toFixed(1) + "px;top:" + lp.y.toFixed(1) + 'px">' +
          text.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</span>");
        boxes.push(box);
      };
      // Places, largest first: right of the dot, else left, above, below or on a diagonal; never cut by the map's edge, never over another
      // place's dot or name. At low zoom only the largest.
      const cap = (st.MAP_LABEL_MAX_BY_ZOOM.find(([zz]) => z < zz) || [0, Infinity])[1];
      const fP = st.MAP_LABEL_PLACE_FONT, h = st.MAP_LABEL_PLACE_PX;
      const inside = b => b.x0 >= 0 && b.x1 <= size.x && b.y0 >= 0 && b.y1 <= size.y;
      let n = 0;
      // A searched place (force.texts) is named first, always. "Highlight places" (force.all) lifts the zoom cap and lets a
      // name sit over another dot, but names still never overlap one another.
      const must = o => force.texts.has(o.pl.text);
      seen.slice().sort((a, b) => must(b) - must(a) || b.pl.w - a.pl.w || a.pl.text.localeCompare(b.pl.text)).forEach(o => {
        if (n >= cap && !must(o) && !force.all) return;
        const w = widthOf(o.pl.text, fP, 0), r = radius(o.pl), x = o.pt.x, y = o.pt.y, own = o.box;
        const cands = [
          { tx: x + r + 3, ty: y },                       // right
          { tx: x - r - 3 - w, ty: y },                   // left
          { tx: x - w / 2, ty: y - r - 2 - h / 2 },       // above
          { tx: x - w / 2, ty: y + r + 2 + h / 2 },       // below
          { tx: x + r + 1, ty: y - r - h / 2 },           // above right
          { tx: x + r + 1, ty: y + r + h / 2 },           // below right
          { tx: x - r - 1 - w, ty: y - r - h / 2 },       // above left
          { tx: x - r - 1 - w, ty: y + r + h / 2 }        // below left
        ].map(c => Object.assign(c, { b: { x0: c.tx - pad, x1: c.tx + w + pad, y0: c.ty - h / 2 - 1, y1: c.ty + h / 2 + 1 } }));
        const others = boxes.filter(bx => bx !== own), names = others.filter(bx => !bx.dot);
        const c = cands.find(c => inside(c.b) && !hits(c.b, others)) || (force.all || must(o) ? cands.find(c => inside(c.b) && !hits(c.b, names)) : null) ||
                  (must(o) ? (cands.find(c => inside(c.b)) || cands[0]) : null);
        if (!c) return;
        put(o.pl.text, { x: c.tx, y: c.ty }, c.b, "mct-label-place");
        n++;
      });
      // Countries, then states and provinces, centred on their label points, wherever there is room.
      if (geo) [["countries", st.MAP_LABEL_COUNTRY_FONT, st.MAP_LABEL_COUNTRY_SPACING, "mct-label-country", 0],
                ["regions", st.MAP_LABEL_REGION_FONT, st.MAP_LABEL_REGION_SPACING, "mct-label-region", st.MAP_LABEL_REGION_ZOOM_SHIFT]]
        .forEach(([k, font, sp, cls, shift]) => geo[k].forEach(([name, lon, lat, minZ]) => {
          if (z < minZ + shift) return;
          const pt = map.latLngToContainerPoint([lat, lon]);
          if (!inView(pt)) return;
          const text = name.toUpperCase(), w = widthOf(text, font, sp), hh = st.MAP_LABEL_REGION_PX;
          const b = { x0: pt.x - w / 2 - pad, x1: pt.x + w / 2 + pad, y0: pt.y - hh / 2 - pad, y1: pt.y + hh / 2 + pad };
          if (hits(b, boxes) || b.x0 < 0 || b.x1 > size.x) return;
          put(text, { x: pt.x - w / 2, y: pt.y }, b, cls);
        }));
      host.innerHTML = html.join("");
    }
    let frame = 0;
    const soon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); };
    map.on("zoomstart", () => { host.style.visibility = "hidden"; });
    map.on("zoomend", () => { host.style.visibility = ""; draw(); });
    map.on("move resize", soon);
    map.on("moveend", draw);
    let sig = "";
    return { set(list) {                                   // redrawn only when the list of places or their weights change
      list = list || [];
      const k = list.map(p => p.text + p.lat + p.w).join("|");
      if (k === sig) return; sig = k; places = list; draw();
    }, redraw: draw,
    focus(f) { force = { all: !!(f && f.all), texts: new Set((f && f.texts) || []) }; draw(); } };
  }

  // One label per city: the caller's items grouped by place name, at the city point, weight summed.
  function byCity(items, D, opts) {
    opts = opts || {};
    const m = new Map();
    items.forEach(it => {
      const where = opts.where ? opts.where(it) : it.where;
      if (!where) return;
      const parts = where.split(",").map(s => s.trim()), key = parts.slice(0, 2).join(", ");
      if (parts.length < 2) return;                    // recorded only as a country: no city to name
      const pl = D && D.places && D.places.get(key);
      if (!m.has(key)) m.set(key, { text: (pl && pl.city) || parts[0], lat: pl ? pl.lat : it.lat, lon: pl ? pl.lon : it.lon, w: 0, r: 0 });
      const e = m.get(key); e.w += opts.weight ? opts.weight(it) : (it.n || 1); e.r = Math.max(e.r, opts.radius ? opts.radius(it) : 0);
    });
    return [...m.values()];
  }

  function fromRows(rows, D, opts) {
    opts = opts || {};
    const m = new Map();
    rows.forEach(r => {
      if (r.precision !== "City" || !r.mapped_place) return;
      const pl = D.places.get(r.mapped_place);
      if (!pl || !pl.city) return;
      if (!m.has(r.mapped_place)) m.set(r.mapped_place, { text: pl.city, lat: r.clat != null ? r.clat : pl.lat, lon: r.clon != null ? r.clon : pl.lon, pids: new Set(), n: 0 });
      const e = m.get(r.mapped_place); e.pids.add(r.pid); e.n++;
    });
    return [...m.values()].map(e => ({ text: e.text, lat: e.lat, lon: e.lon, w: opts.weight === "rows" ? e.n : e.pids.size }));
  }
  const basemap = () => (on() ? "light_nolabels" : "light_all");

  MCT.mapLabels = { attach, byCity, fromRows, basemap };
})(window);
