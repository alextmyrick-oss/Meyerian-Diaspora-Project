/* map-highlight.js: making the cohort's city dots easy to find (Alex's pick C of preview/highlight-places.html, 20 Dec 2026: both tools on every map with city dots).

   With 7 px dots and no basemap names, a cohort place can be hard to see. Two tools, in the map's controls strip:
     - "Highlight places" (a kit filter chip): every dot gets a kit-gold ring and a soft gold glow, and every name is shown;
     - "Find a place" (a kit search box): suggestions from the places on this map; picking one makes its dot pulse and
       ring in gold, shows its name and pans the map to it if it is off screen. Escape or clearing the box ends it.
   With both off the map is exactly as before: the module adds no layer and changes no label.

   MCT.mapHighlight.attach(map, { controls, toggle, search, dots, labels, sync, dropUp }) -> { under(), over(), clear() }
     controls: the element the chip and box are added to; toggle / search: which tools to add;
     dots(): the dots on the map now, [{ lat, lon, r, text }] (r = drawn radius in px, text = the city's name);
     findable(): the places the box can find, if not the dots (In Motion: every post city, lit or not);
     labels: the map's js/map-labels.js handle; sync(): redraw deck (bundle.syncDeck); dropUp: suggestions open upward
     (for a controls bar at the foot of the map).
     under() goes before the dot layers (the glow), over() after them (the rings and the pulse). */
(function (window) {
  "use strict";
  const MCT = window.MCT = window.MCT || {};
  const esc = t => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let uid = 0;

  function attach(map, o) {
    const S = MCT.STYLE, id = "mh" + (++uid);
    const st = { on: false, pick: null, phase: 0, raf: 0 };
    const gold = S.HIGHLIGHT_GOLD, P = { depthTest: false };
    const focusLabels = () => o.labels && o.labels.focus({ all: st.on, texts: st.pick ? [st.pick] : [] });
    const redraw = () => { focusLabels(); o.sync(); };
    const findable = () => (o.findable ? o.findable() : o.dots());

    // ---------- Controls ----------
    let chip = null, input = null, hitsCard = null, hits = null, matches = [];
    o.controls.insertAdjacentHTML("beforeend", '<span class="mh-tools" id="' + id + '-tools"></span>');
    const box = document.getElementById(id + "-tools");
    if (o.toggle) {
      box.insertAdjacentHTML("beforeend", '<button type="button" class="filter-chip mh-toggle" id="' + id + '-toggle" aria-pressed="false">Highlight places</button>');
      chip = document.getElementById(id + "-toggle");
      chip.addEventListener("click", () => {
        st.on = !st.on; chip.classList.toggle("is-active", st.on); chip.setAttribute("aria-pressed", String(st.on)); redraw();
      });
    }
    if (o.search) {
      box.insertAdjacentHTML("beforeend", '<span class="mh-search' + (o.dropUp ? " mh-up" : "") + '"><input class="table-search" id="' + id + '-find" type="search" ' +
        'placeholder="Find a place" aria-label="Find a place on this map" autocomplete="off">' +
        '<span class="section mh-hits" id="' + id + '-hits-card" hidden><span class="listbox" id="' + id + '-hits"></span></span></span>');
      input = document.getElementById(id + "-find"); hitsCard = document.getElementById(id + "-hits-card"); hits = document.getElementById(id + "-hits");
      const names = () => [...new Set(findable().map(d => d.text).filter(Boolean))].sort((a, b) => a.localeCompare(b));
      input.addEventListener("input", () => {
        const q = input.value.trim().toLowerCase();
        if (!q) { hitsCard.hidden = true; clearPick(); return; }
        const all = names();
        matches = all.filter(t => t.toLowerCase().startsWith(q)).concat(all.filter(t => !t.toLowerCase().startsWith(q) && t.toLowerCase().includes(q))).slice(0, 8);
        hits.innerHTML = matches.length ? matches.map(t => '<button type="button" class="row" data-t="' + esc(t) + '"><span class="lbl">' + esc(t) + "</span></button>").join("")
          : '<span class="row is-dim"><span class="lbl">No place by that name on this map.</span></span>';
        hitsCard.hidden = false;
      });
      input.addEventListener("keydown", e => {
        if (e.key === "Enter" && matches.length && !hitsCard.hidden) { e.preventDefault(); pick(matches[0]); }
        if (e.key === "Escape") { input.value = ""; hitsCard.hidden = true; clearPick(); }
      });
      hits.addEventListener("click", e => { const b = e.target.closest(".row[data-t]"); if (b) pick(b.dataset.t); });
      document.addEventListener("click", e => { if (!e.target.closest(".mh-search")) hitsCard.hidden = true; });
    }
    function pick(text) {
      st.pick = text; input.value = text; hitsCard.hidden = true;
      const pts = findable().filter(d => d.text === text);
      if (pts.length && !pts.some(d => map.getBounds().contains([d.lat, d.lon]))) map.panTo([pts[0].lat, pts[0].lon]);
      startPulse(); redraw();
    }
    function clearPick() { if (!st.pick) return; st.pick = null; cancelAnimationFrame(st.raf); st.raf = 0; redraw(); }
    function startPulse() {
      cancelAnimationFrame(st.raf); st.raf = 0;
      if (reduced()) return;                                  // no motion asked for: the steady ring alone
      const t0 = performance.now();
      const tick = now => { if (!st.pick) return; st.phase = ((now - t0) / S.HIGHLIGHT_PULSE_MS) % 1; o.sync(); st.raf = requestAnimationFrame(tick); };
      st.raf = requestAnimationFrame(tick);
    }

    // ---------- Layers ----------
    function under() {
      const list = [];
      const glowDots = (st.on ? o.dots() : []).concat(st.pick ? findable().filter(d => d.text === st.pick && !(st.on && !o.findable)) : []);
      if (glowDots.length) S.HIGHLIGHT_GLOW.forEach(([dr, a], j) => list.push(new deck.ScatterplotLayer({ id: id + "-glow" + j, data: glowDots,
        getPosition: d => [d.lon, d.lat], getRadius: d => d.r + dr, radiusUnits: "pixels", getFillColor: gold.concat([a]), stroked: false,
        pickable: false, parameters: P })));
      return list;
    }
    function over() {
      const list = [];
      if (st.on) list.push(new deck.ScatterplotLayer({ id: id + "-ring", data: o.dots(), getPosition: d => [d.lon, d.lat],
        getRadius: d => d.r + S.HIGHLIGHT_RING_GAP_PX, radiusUnits: "pixels", filled: false, stroked: true, getLineColor: gold.concat([255]),
        getLineWidth: S.HIGHLIGHT_RING_WIDTH_PX, lineWidthUnits: "pixels", pickable: false, parameters: P }));
      if (st.pick) {
        const mine = findable().filter(d => d.text === st.pick), p = st.phase;
        list.push(new deck.ScatterplotLayer({ id: id + "-pick", data: mine, getPosition: d => [d.lon, d.lat],
          getRadius: d => d.r + S.HIGHLIGHT_RING_GAP_PX + 1, radiusUnits: "pixels", filled: false, stroked: true, getLineColor: gold.concat([255]),
          getLineWidth: S.HIGHLIGHT_RING_WIDTH_PX + 0.5, lineWidthUnits: "pixels", pickable: false, parameters: P }));
        if (st.raf) list.push(new deck.ScatterplotLayer({ id: id + "-pulse", data: mine, getPosition: d => [d.lon, d.lat],
          getRadius: d => d.r + S.HIGHLIGHT_RING_GAP_PX + 1 + S.HIGHLIGHT_PULSE_GROW_PX * p, radiusUnits: "pixels", filled: false, stroked: true,
          getLineColor: gold.concat([Math.round(230 * (1 - p))]), getLineWidth: 2, lineWidthUnits: "pixels", pickable: false,
          updateTriggers: { getRadius: p, getLineColor: p }, parameters: P }));
      }
      return list;
    }
    return { under, over, clear() { if (input) { input.value = ""; hitsCard.hidden = true; } clearPick(); } };
  }

  MCT.mapHighlight = { attach };
})(window);
