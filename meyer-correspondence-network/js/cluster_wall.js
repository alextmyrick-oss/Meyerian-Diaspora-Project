/* js/cluster_wall.js — PART 140–147. The cluster wall on the Clusters tab: a constellation of
   dots round Meyer with a ranked list beside it (the researcher's pick of PART 146, variant
   2), mounted under each cluster's passport rolodex by js/charts.js renderClusterCarousel.

   Geometry (PART 144–146). Meyer at the centre; one ring per folder range (50+, 20–49,
   10–19, 5–9, 3–4, 2, 1, none), a thin circle centred on him; each person a dot on their ring,
   its area growing with their folders; dots 360/n apart round the full circle, symmetric about
   the vertical axis, 12 o'clock between two dots, clockwise from there most folders first. The
   ring label sits on its ring line at about 12:30; where the dots leave no room there, the
   slots beside 12 o'clock stay empty in mirror pairs. A uniform radial step (wider only where
   two rings' largest dots need it); a ring is enlarged only where its dots do not fit. No dot
   touches another dot, a ring label or Meyer's marker (exact tests, GAP px clear; MARGIN round
   Meyer). Dots outlined dashed: placed by folders naming them (m.byNaming, PART 142).

   Text never scales with zoom: ring labels and Meyer's marker are drawn in an overlay at a
   constant screen size; the names are in the list beside the chart, grouped by ring, ranked
   by folders. The chart opens on the whole cluster (every cluster fits one frame at 100% or
   more).

   Interaction (PART 147). Hover a dot: its full card, and its row lit (the list scrolls to it);
   hover a row: its dot lit. Click a dot: its row and dot stay selected and the list scrolls to
   the row, until another dot or the chart's background is clicked; PART 192: and opts.onPick(member),
   which turns the passports to theirs (PART 259: and opens the drawer, without scrolling the page).
   Click a row (or Enter on it): opts.onOpen(member), the drawer. Zoom: a click on the chart turns plain-scroll zoom on until the pointer leaves it
   (outlined); pinch, Cmd/Ctrl-scroll and + / − at any time; drag to pan.

   MD.clusterWall.layout(members) -> { meyer, dots, labels, rings }   members sorted most folders first
   MD.clusterWall.mount(chartEl, listEl, members, { key, title, onPick, onOpen, caption })
   MD.clusterWall.check(L) -> { overlaps, tooClose } over every pair of dots, labels and Meyer's marker
   MD.clusterWall.writeReport() checks every mounted wall, as laid out and as rendered, into
     <script id="cluster-wall-check"> (scripts/check_cluster_wall.py reads it). */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  const TAU = 2 * Math.PI;
  const TIERS = [[50, Infinity], [20, 49], [10, 19], [5, 9], [3, 4], [2, 2], [1, 1], [0, 0]];
  const GAP = 3;                 // clear space between dots, labels and the marker (layout px)
  const STEP = 26;               // uniform radial step between rings
  const MARGIN = 14;             // clear space round Meyer's marker
  const EMAX = 80;               // most empty slot pairs a ring may leave for its label
  const DOT_MIN = 2.5, DOT_K = 1.5;
  const LABEL_ANGLE = 14 * Math.PI / 180;   // about 12:30
  const LABEL_H = 16;
  const MEYER = { w: 96, h: 24 };
  const MAX_FIT = 2;             // the opening view enlarges a small cluster at most this much
  const rdOf = f => DOT_MIN + DOT_K * Math.sqrt(Math.max(0, f));
  const labelWidth = text => Math.ceil(text.length * 6.1) + 12;
  function tierText(lo, hi, n) {
    const range = lo === hi ? (lo === 0 ? "no folder" : lo + (lo === 1 ? " folder" : " folders")) : lo + "–" + hi + " folders";
    return range + " · " + n + (n === 1 ? " person" : " people");
  }

  // ---------- exact tests: circles (rd) and boxes (w, h), centres x, y
  const boxBox = (a, b, g) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + g && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + g;
  const circBox = (c, b, g) => { const dx = Math.max(Math.abs(c.x - b.x) - b.w / 2, 0), dy = Math.max(Math.abs(c.y - b.y) - b.h / 2, 0); return dx * dx + dy * dy < (c.rd + g) * (c.rd + g); };
  const circCirc = (a, b, g) => Math.hypot(a.x - b.x, a.y - b.y) < a.rd + b.rd + g;
  const hits = (a, b, g) => a.rd != null ? (b.rd != null ? circCirc(a, b, g) : circBox(a, b, g)) : (b.rd != null ? circBox(b, a, g) : boxBox(a, b, g));
  const gapOf = (a, b) => (a.kind === "meyer" || b.kind === "meyer") ? MARGIN : GAP;

  // slot angles clockwise from 12 o'clock, 12 o'clock between two slots; `empty` slots beside it stay empty (mirror pairs)
  function slotAngles(N, empty) {
    const skip = new Set();
    for (let k = 0; k < empty / 2; k++) { skip.add(k); skip.add(N - 1 - k); }
    const out = [];
    for (let j = 0; j < N; j++) if (!skip.has(j)) out.push((j + 0.5) * TAU / N);
    return out;
  }
  const labelAt = (lab, r) => Object.assign({}, lab, { x: r * Math.sin(LABEL_ANGLE), y: -r * Math.cos(LABEL_ANGLE), r });
  function spaced(dots) {
    const n = dots.length;
    for (let i = 0; i < n; i++) for (let d = 1; d <= 2 && d < n; d++) if (circCirc(dots[i], dots[(i + d) % n], GAP)) return false;
    return true;
  }

  function layout(members) {
    const meyer = { kind: "meyer", x: 0, y: 0, w: MEYER.w, h: MEYER.h };
    const tiers = TIERS.map(([lo, hi]) => members.filter(m => m.folders >= lo && m.folders <= hi)).filter(ms => ms.length).map(ms => {
      const fs = ms.map(m => m.folders), text = tierText(Math.min(...fs), Math.max(...fs), ms.length);
      return { ms, lo: Math.min(...fs), hi: Math.max(...fs), text, w: labelWidth(text), rdMax: Math.max(...ms.map(m => rdOf(m.folders))) };
    });
    const stepTo = (a, b) => Math.max(STEP, a.rdMax + b.rdMax + GAP + 4);
    const placed = [meyer], labels = [], rings = [];
    let prev = null;
    tiers.forEach((t, i) => {
      const next = tiers[i + 1];
      const r0 = prev ? prev.r + stepTo(prev.t, t)
        : Math.ceil(Math.hypot(MEYER.w / 2 + MARGIN + t.rdMax, MEYER.h / 2 + MARGIN + t.rdMax));
      // only the ring inside, all labels and Meyer's marker can be touched
      const inside = placed.filter(p => p.kind === "meyer" || p.ring === rings.length - 1).concat(labels);
      const label = { kind: "label", text: t.text, w: t.w, h: LABEL_H, ring: rings.length };
      let done = null;
      for (let r = r0; !done && r < r0 + 6000; r += 1) {
        const lab = labelAt(label, r);
        if (inside.some(p => hits(lab, p, gapOf(lab, p)))) continue;
        // keep clear of where the next ring's label will sit
        const nextLab = next ? labelAt({ kind: "label", w: next.w, h: LABEL_H }, r + stepTo(t, next)) : null;
        for (let e = 0; e <= EMAX; e++) {
          const ang = slotAngles(t.ms.length + 2 * e, 2 * e);
          const dots = t.ms.map((m, j) => ({ kind: "dot", m, rd: rdOf(m.folders), x: r * Math.sin(ang[j]), y: -r * Math.cos(ang[j]), a: ang[j], ring: rings.length }));
          if (!spaced(dots)) break;                       // more empty slots only crowd it more
          if (dots.some(d => hits(d, lab, GAP) || (nextLab && hits(d, nextLab, GAP)) || inside.some(p => hits(d, p, gapOf(d, p))))) continue;
          done = { r, lab, dots, e };
          break;
        }
      }
      if (!done) throw new Error("cluster wall: ring " + t.text + " could not be placed");
      done.dots.forEach(d => placed.push(d));
      labels.push(done.lab);
      rings.push({ lo: t.lo, hi: t.hi, n: t.ms.length, r: done.r, label: done.lab, empty: done.e, enlarged: done.r > r0, dots: done.dots });
      prev = { r: done.r, t };
    });
    const dots = placed.filter(p => p.kind === "dot");
    dots.forEach((d, i) => { d.i = i; });
    return { meyer, dots, labels, rings };
  }

  // every pair of dots, ring labels and Meyer's marker (layout px; labels at their zoom-1 size)
  function check(L) {
    const all = [L.meyer].concat(L.labels, L.dots);
    let overlaps = 0, tooClose = 0;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      if (hits(all[i], all[j], 0)) overlaps++;
      else if (hits(all[i], all[j], gapOf(all[i], all[j]) - 0.5)) tooClose++;
    }
    return { items: all.length, overlaps, tooClose };
  }

  // ---------- text
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const noteHtml = m => !m.note ? "—" : (m.note_kind === "institution" ? "at " : "") + esc(m.note);
  const noteClass = m => "cw-nt" + (m.note_kind && m.note_kind !== "known for" ? " cw-fb" : "");
  const nf = n => n + (n === 1 ? " folder" : " folders");
  const folderLine = m => m.byNaming ? "named in " + nf(m.folders) + "; no folders of their own" : m.folders ? nf(m.folders) + " with Meyer" : "no folder of their own";
  let pop = null;
  function showPop(m, e) {
    if (!pop) { pop = document.createElement("div"); pop.className = "cw-pop"; pop.hidden = true; document.body.appendChild(pop); }
    pop.innerHTML = "<b>" + esc(m.name) + '</b><div class="cw-ct">' + (esc(m.city) || "city not recorded") + '</div><div class="' + noteClass(m) + '">' +
      noteHtml(m) + '</div><div class="cw-fd">' + folderLine(m) + "</div>";
    pop.hidden = false;
    pop.style.left = Math.min(e.clientX + 14, window.innerWidth - 262) + "px";
    pop.style.top = Math.min(e.clientY + 14, window.innerHeight - pop.offsetHeight - 8) + "px";
  }
  const hidePop = () => { if (pop) pop.hidden = true; };
  const boxStyle = b => "left:" + (b.x - b.w / 2).toFixed(1) + "px;top:" + (b.y - b.h / 2).toFixed(1) + "px;width:" + b.w.toFixed(1) + "px;height:" + b.h + "px";

  // ---------- the chart: SVG rings and dots under a transform; ring labels and Meyer's marker
  // in an overlay at a constant screen size
  function chart(wall, L, opts) {
    wall.classList.add("cw-wall");
    wall.innerHTML = '<div class="cw-zoom"></div><div class="cw-ctl"><button class="cw-fit" type="button">Fit all</button>' +
      '<button data-z="1.25" type="button" aria-label="Zoom in">+</button><button data-z="0.8" type="button" aria-label="Zoom out">−</button></div>' +
      '<div class="cw-stage"></div><div class="cwd-over"></div>';
    const stage = wall.querySelector(".cw-stage"), over = wall.querySelector(".cwd-over"), zl = wall.querySelector(".cw-zoom");
    stage.innerHTML = '<svg class="cw-rings" width="1" height="1" aria-hidden="true">' +
      L.rings.map(rg => '<circle class="cw-ring" cx="0" cy="0" r="' + rg.r + '"/>').join("") +
      L.dots.map(d => '<circle class="cwd-dot' + (d.m.byNaming ? " cwd-named" : "") + (d.m.folders ? "" : " cwd-zero") + '" data-i="' + d.i + '" cx="' + d.x.toFixed(1) +
        '" cy="' + d.y.toFixed(1) + '" r="' + d.rd.toFixed(2) + '"/>').join("") + "</svg>";
    const dotEl = [...stage.querySelectorAll(".cwd-dot")];
    const X = Math.max(...L.rings.map(rg => rg.r), ...L.labels.map(l => Math.abs(l.x) + l.w / 2)) + 12;
    const Y = Math.max(...L.rings.map(rg => rg.r), ...L.labels.map(l => Math.abs(l.y) + l.h / 2)) + 12;
    let k = 1, tx = 0, ty = 0, touched = false, active = false, raf = 0;
    const c = { L, wall, stage, over, dotEl, k: () => k, toScreen: (x, y) => [tx + k * x, ty + k * y], fitZoom: null };
    const overlay = () => {      // Meyer's marker and the ring labels at a constant screen size
      raf = 0;
      const W = wall.clientWidth, H = wall.clientHeight, out = [], html = [];
      const [mx, my] = c.toScreen(0, 0), mb = { x: mx, y: my, w: MEYER.w, h: MEYER.h };
      out.push(mb);
      html.push('<div class="cwd-meyer" style="' + boxStyle(mb) + '"><b>Adolf Meyer</b></div>');
      L.rings.forEach(rg => {
        const [sx, sy] = c.toScreen(rg.label.x, rg.label.y), b = { x: sx, y: sy, w: rg.label.w, h: LABEL_H };
        if (sx + b.w / 2 < 0 || sx - b.w / 2 > W || sy + b.h / 2 < 0 || sy - b.h / 2 > H) return;
        if (out.some(o => boxBox(b, o, 2))) return;          // zoomed far out: a label that would touch another is left out
        out.push(b);
        html.push('<div class="cwd-rlabel" style="' + boxStyle(b) + '">' + esc(rg.label.text) + "</div>");
      });
      over.innerHTML = html.join("");
    };
    c.redraw = overlay;
    const apply = () => {
      stage.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + k + ")";
      zl.textContent = "zoom " + Math.round(k * 100) + "%";
      if (!raf) raf = requestAnimationFrame(overlay);
    };
    function fit() {
      if (!wall.clientWidth || !wall.clientHeight) return;
      k = Math.min(MAX_FIT, (wall.clientWidth - 30) / (2 * X), (wall.clientHeight - 30) / (2 * Y));
      tx = wall.clientWidth / 2; ty = wall.clientHeight / 2; c.fitZoom = Math.round(k * 100); apply();
      overlay();                 // at once, not on the next frame (a hidden page draws no frames)
    }
    const zoomAt = (f, cx, cy) => { const nk = Math.max(0.3, Math.min(10, k * f)); tx = cx - (cx - tx) * nk / k; ty = cy - (cy - ty) * nk / k; k = nk; apply(); };
    wall.querySelector(".cw-fit").onclick = () => { touched = true; hidePop(); fit(); };
    wall.querySelectorAll("[data-z]").forEach(b => b.onclick = () => { touched = true; hidePop(); zoomAt(+b.dataset.z, wall.clientWidth / 2, wall.clientHeight / 2); });
    const local = e => { const r = wall.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    // Plain scrolling moves the page until the chart is clicked; then, until the pointer
    // leaves it, plain scrolling zooms about the pointer (.cw-active). Pinch (ctrl+wheel;
    // Safari gesture events) and Cmd/Ctrl-scroll zoom at any time.
    const activate = on => { active = on; wall.classList.toggle("cw-active", on); };
    wall.onwheel = e => {
      if (!active && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault(); touched = true; hidePop();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(Math.exp(-Math.sign(dy) * Math.min(Math.abs(dy) * 0.01, Math.log(1.25))), ...local(e));
    };
    let g0 = 1;
    wall.addEventListener("gesturestart", e => { e.preventDefault(); g0 = 1; });
    wall.addEventListener("gesturechange", e => { e.preventDefault(); touched = true; hidePop(); zoomAt(e.scale / g0, ...local(e)); g0 = e.scale; });
    wall.addEventListener("gestureend", e => e.preventDefault());
    // touch: two fingers pinch; one finger drags sideways (touch-action: pan-y leaves vertical swipes to the page)
    const touches = new Map();
    let drag = null, pinch = null;
    const spread = () => { const [a, b] = [...touches.values()]; return [Math.hypot(a.x - b.x, a.y - b.y), (a.x + b.x) / 2, (a.y + b.y) / 2]; };
    const dotAt = t => { const el = t && t.closest && t.closest(".cwd-dot"); return el ? L.dots[+el.dataset.i] : null; };
    wall.onpointerdown = e => {
      if (e.target.closest(".cw-ctl")) return;
      if (e.pointerType === "touch") {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) { drag = null; pinch = spread()[0]; return; }
      }
      drag = { x: e.clientX, y: e.clientY, tx, ty, moved: false, target: e.target };
    };
    wall.onpointermove = e => {
      if (touches.has(e.pointerId)) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && touches.size === 2) { const [d, cx, cy] = spread(), r = wall.getBoundingClientRect(); touched = true; zoomAt(d / pinch, cx - r.left, cy - r.top); pinch = d; return; }
      }
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 4) { drag.moved = true; touched = true; wall.classList.add("cw-dragging"); hidePop(); }
        if (drag.moved) { tx = drag.tx + dx; ty = drag.ty + dy; apply(); return; }
      }
      const d = dotAt(e.target);
      if (d) showPop(d.m, e); else hidePop();
      if (opts.hover) opts.hover(d);
    };
    wall.onpointerleave = () => { hidePop(); activate(false); if (opts.hover) opts.hover(null); };
    const endTouch = e => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; };
    wall.onpointercancel = e => { endTouch(e); drag = null; wall.classList.remove("cw-dragging"); };
    wall.onpointerup = e => {
      const wasPinch = pinch != null || touches.size > 1;
      endTouch(e);
      const was = wasPinch ? null : drag; drag = null; wall.classList.remove("cw-dragging");
      if (was && e.pointerType !== "touch") activate(true);
      if (was && !was.moved && opts.pick) opts.pick(dotAt(was.target));    // a dot, or null for the background
    };
    // opens on the whole cluster once the chart has a size, and again on a resize until the
    // reader zooms, pans or presses Fit all
    new ResizeObserver(() => { if (!touched) fit(); else overlay(); }).observe(wall);
    fit();
    // PART 149 — refit when shown again (a picker that hides the other clusters calls it)
    c.refit = () => { if (!touched) fit(); else overlay(); };
    wall.__refit = c.refit;
    return c;
  }

  const mounted = [];
  function mount(wall, listEl, members, opts) {
    opts = opts || {};
    const L = layout(members);
    let rowEl = [], hov = null, sel = null;
    const light = i => {        // a dot and its row are lit while hovered or selected
      if (i == null) return;
      const on = i === hov || i === sel;
      c.dotEl[i].classList.toggle("cwd-hl", on);
      c.dotEl[i].classList.toggle("cwd-sel", i === sel);
      if (rowEl[i]) { rowEl[i].classList.toggle("cwd-row-hl", on); rowEl[i].classList.toggle("cwd-row-sel", i === sel); }
    };
    const reveal = i => {       // scroll the list (not the page) to the row
      const row = rowEl[i];
      if (!row) return;
      const top = row.offsetTop, h = listEl.clientHeight;
      if (top < listEl.scrollTop + 30 || top + row.offsetHeight > listEl.scrollTop + h - 10) listEl.scrollTop = Math.max(0, top - h / 3);
    };
    const hover = i => { const was = hov; hov = i; light(was); light(i); };
    const c = chart(wall, L, Object.assign({}, opts, {
      hover: d => { hover(d ? d.i : null); if (d) reveal(d.i); },
      pick: d => { const was = sel; sel = d ? d.i : null; light(was); light(sel); if (d) reveal(d.i); if (d && opts.onPick) opts.onPick(d.m); }
    }));
    let rank = 0;
    listEl.classList.add("cwd-list");
    listEl.innerHTML = L.rings.map(rg => '<div class="cwd-group"><h5>' + esc(rg.label.text) + "</h5><ol>" + rg.dots.map(d => {
      rank++; const m = d.m;
      return '<li data-i="' + d.i + '" tabindex="0"><span class="rk">' + rank + '</span><span class="nm2">' + esc(m.name) + '</span><span class="f2' + (m.byNaming ? " cwd-f2-named" : "") +
        '" title="' + esc(folderLine(m)) + '">' + m.folders + '</span><span class="sub">' + [esc(m.city), m.note ? noteHtml(m) : ""].filter(Boolean).join(" · ") + "</span></li>";
    }).join("") + "</ol></div>").join("");
    rowEl = [];
    listEl.querySelectorAll("li[data-i]").forEach(li => {
      const i = +li.dataset.i;
      rowEl[i] = li;
      li.onmouseenter = () => hover(i);
      li.onmouseleave = () => { if (hov === i) hover(null); };
      li.onclick = () => opts.onOpen && opts.onOpen(L.dots[i].m);
      li.onkeydown = e => { if (e.key === "Enter" && opts.onOpen) opts.onOpen(L.dots[i].m); };
    });
    const w = { key: opts.key, title: opts.title, L, c, listEl };
    mounted.push(w);
    if (opts.caption) opts.caption(L);
    return w;
  }

  // ---------- the overlap check: every mounted wall, laid out (dots, ring labels, Meyer's marker)
  // and as rendered (the constant-size ring labels and marker against each other and every dot)
  function rendered(w) {
    const wr = w.c.wall.getBoundingClientRect();
    const boxes = [...w.c.over.children].map(el => { const r = el.getBoundingClientRect(); return { x: r.left - wr.left + r.width / 2, y: r.top - wr.top + r.height / 2, w: r.width, h: r.height, el }; });
    const dots = w.c.dotEl.map(el => { const r = el.getBoundingClientRect(); return { x: r.left - wr.left + r.width / 2, y: r.top - wr.top + r.height / 2, rd: r.width / 2 }; });
    let overlaps = 0, onDots = 0;
    for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) if (boxBox(boxes[a], boxes[b], 0)) overlaps++;
    boxes.forEach(b => dots.forEach(d => { if (circBox(d, b, 0)) onDots++; }));
    const cut = boxes.filter(b => b.el.scrollWidth > b.el.clientWidth + 1).length;
    return { overlaps, onDots, cut, labels: boxes.length - 1 };
  }
  function report() {
    const rows = mounted.map(w => {
      const m = check(w.L), d = rendered(w);
      return { key: w.key, title: w.title, members: w.L.dots.length, rings: w.L.rings.length, split: 0, full: 0,
               overlaps: m.overlaps, tooClose: m.tooClose, dom: d.overlaps, domTooClose: d.onDots, labelsCut: d.cut, labelsShown: d.labels,
               emptyPairs: w.L.rings.reduce((s, x) => s + x.empty, 0), enlarged: w.L.rings.filter(x => x.enlarged).length,
               radius: Math.round(Math.max(...w.L.rings.map(x => x.r))),
               opening: { rings: w.L.rings.length, of: w.L.rings.length, zoom: w.c.fitZoom, fitAll: w.c.fitZoom },
               byNaming: w.L.dots.filter(x => x.m.byNaming).map(x => ({ id: x.m.id, name: x.m.name, folders: x.m.folders })),
               standIns: w.L.dots.filter(x => x.m.via && x.m.via.length).map(x => ({ id: x.m.id, name: x.m.name, folders: x.m.folders, via: x.m.via })) };
    });
    const sum = f => rows.reduce((s, r) => s + f(r), 0);
    return { overlaps: sum(r => r.overlaps + r.dom), tooClose: sum(r => r.tooClose + r.domTooClose), labelsCut: sum(r => r.labelsCut), clusters: rows.length, rows };
  }
  function writeReport() {
    mounted.forEach(w => w.c.redraw());
    const res = report();
    let el = document.getElementById("cluster-wall-check");
    if (!el) { el = document.createElement("script"); el.type = "application/json"; el.id = "cluster-wall-check"; document.body.appendChild(el); }
    el.textContent = JSON.stringify(res);
    if (res.overlaps) console.error("[cluster wall] overlaps:", res.overlaps, res.rows.filter(r => r.overlaps || r.dom));
    return res;
  }

  MD.clusterWall = { layout, mount, check, report, writeReport, STEP, GAP, MARGIN };
})(window);
