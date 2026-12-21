/* g2_lineage_views.js — PART 285: the 2nd Generation Lineage cluster's lineage panel, below its rings on the Clusters tab
   (#clusters/second-generation). Three views of who trained under whom, with a switch: B, a list grouped by cohort leader
   (shown first); A, a lineage tree (Meyer → cohort leader → trainees); C, a ring clustered by leader. Built from the variants
   on the PART 284 variant page (g2_lineage_variants.html, removed in PART 285 once the views went live).

   The rule: the release's (data/SECONDGEN_meyer_people.json, MD.secondGenRelease) second_generation_links of tier A or B,
   on headline records whose Series I unit is a member of the cluster (data/cluster_additions.json, clusters.g2_lineage).
   A trainee under several leaders appears under each. Leaders are named through data/cohort_person_id_crosswalk.json
   (MD.cohortPersonIds: the release's cohort_pid is the cohort master's Person_ID) and the cohort roster; a leader's drawer is
   their Series I record where the same-person index links one, otherwise their roster entry (COHORT/<pid>). Every count is
   computed here from the data. Every name is a button that opens the shared person drawer. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  const KEEP = new Set(["A", "B"]);
  const SVGNS = "http://www.w3.org/2000/svg";
  const span = t => String(t || "").replace(/-/g, "–");
  const fmt = n => (MD.fmtInt ? MD.fmtInt(n) : String(n));
  const plural = (n, one, many) => fmt(n) + " " + (n === 1 ? one : many);
  const tok = (name, dflt) => (getComputedStyle(document.documentElement).getPropertyValue(name) || "").trim() || dflt;
  // the dashboard's tokens, in an order that keeps neighbouring arcs of the ring apart
  const PAL = ["--jhu", "--gold-dk", "--sage", "--garnet-lt", "--slate-lt", "--strat-ii-fg"];

  function build() {
    const rel = MD.secondGenRelease || { records: [] };
    const members = new Set(((MD.clusterAdditions || {}).g2_lineage || []).map(m => m.id));
    const data = MD.data || {};
    const roster = new Map((data.cohortRoster || []).map(c => [c.cohort_pid, c]));
    const byUnit = data.byUnit || new Map();
    const leaders = new Map(), placements = new Map(), leftOut = {};
    let tierA = 0, tierB = 0;
    const leaderOf = l => {
      const x = (MD.cohortPersonIds || {})[l.cohort_pid] || {};
      const rpid = x.roster_cohort_pid || "";
      const c = roster.get(rpid);
      const recs = rpid && MD.person ? MD.person.records("COHORT/" + rpid) : [];
      const unit = recs.find(u => /^I\//.test(u));
      const rec = unit && byUnit.get(unit);
      const name = (rec && rec.display_name) || (c ? [c.first, c.last].filter(Boolean).join(" ") : "") || x.name || l.cohort_member;
      return { pid: l.cohort_pid, id: unit || (rpid ? "COHORT/" + rpid : null), name,
               surname: String((c && c.last) || l.cohort_member || name).replace(/\s*\(.*?\)\s*/g, " ").trim(),
               trainees: new Map(), links: [] };
    };
    (rel.records || []).forEach(r => {
      if (!r.headline) return;
      const unit = ((r.meyer_finding_aid || [])[0] || {}).unit;
      (r.second_generation_links || []).forEach(l => {
        if (!KEEP.has(l.tier)) { leftOut[l.tier] = (leftOut[l.tier] || 0) + 1; return; }
        if (!members.has(unit)) return;
        if (l.tier === "A") tierA++; else tierB++;
        let L = leaders.get(l.cohort_pid);
        if (!L) leaders.set(l.cohort_pid, L = leaderOf(l));
        let T = L.trainees.get(unit);
        if (!T) {
          const rec = byUnit.get(unit);
          L.trainees.set(unit, T = { unit, r, name: (rec && rec.display_name) || [r.given_names, r.surname].filter(Boolean).join(" "),
                                      sort: (r.surname || "") + " " + (r.given_names || ""), links: [] });
        }
        T.links.push(l); L.links.push(l);
        if (!placements.has(unit)) placements.set(unit, new Set());
        placements.get(unit).add(l.cohort_pid);
      });
    });
    const list = [...leaders.values()].sort((a, b) => b.trainees.size - a.trainees.size || a.surname.localeCompare(b.surname));
    list.forEach(L => {
      L.list = [...L.trainees.values()].sort((a, b) => a.sort.localeCompare(b.sort));
      L.terms = [...new Set(L.links.map(l => `${l.institution} (${span(l.cohort_term)})`))];
    });
    // ring order: largest, smallest, second largest, second smallest … so small arcs sit between big ones
    const ring = [];
    for (let i = 0, j = list.length - 1; i <= j; i++, j--) { ring.push(list[i]); if (j > i) ring.push(list[j]); }
    ring.forEach((L, i) => { L.colourVar = PAL[i % PAL.length]; });
    return { rel, list, ring, leaders, placements, leftOut, tierA, tierB,
             multi: [...placements.values()].filter(s => s.size > 1).length };
  }

  const open = id => { if (id && MD.openPersonDrawer) MD.openPersonDrawer(id, { from: "lineage", cluster: "g2_lineage" }); };
  const where = T => T.links.map(l => `${l.institution}, ${span(l.cohort_term)} · tier ${l.tier}`).join("; ");
  const others = (D, T, L) => [...D.placements.get(T.unit)].filter(p => p !== L.pid).map(p => D.leaders.get(p));
  const trained = T => {
    const ev = ((T.r && T.r.training_evidence) || []).find(e => String(e.training_clause_as_read || "").trim());
    return ev ? `trained “${String(ev.training_clause_as_read).trim()}” (APA ${ev.directory})` : "";
  };
  const label = (T, L, also) => `${T.name}, trained under ${L.name}: ${where(T)}` +
    (also.length ? `; also under ${also.map(x => x.name).join(", ")}` : "") + ". Open their drawer";
  const nameBtn = (text, id, aria) => {
    const b = MD.el("button", { type: "button", class: "g2l-name", "aria-label": aria || ("Open " + text + "'s drawer") }, text);
    if (id) b.addEventListener("click", () => open(id)); else b.disabled = true;
    return b;
  };
  const svg = (tag, attrs, parent) => {
    const e = document.createElementNS(SVGNS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v));
    if (parent) parent.appendChild(e);
    return e;
  };
  // an SVG group that opens a drawer by mouse or keyboard
  const hit = (parent, id, aria) => {
    const g = svg("g", { class: "g2l-hit", tabindex: id ? "0" : "-1", role: "button", "aria-label": aria }, parent);
    g.addEventListener("click", () => open(id));
    g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(id); } });
    return g;
  };
  // hover or focus on one placement of a trainee lights up all of them
  const linkPlacements = (groups, onHot) => groups.forEach((gs, unit) => gs.forEach(g => {
    ["mouseenter", "focus"].forEach(ev => g.addEventListener(ev, () => onHot(unit, true)));
    ["mouseleave", "blur"].forEach(ev => g.addEventListener(ev, () => onHot(unit, false)));
  }));

  // ── B: the list, grouped by leader ─────────────────────────────────────────
  function listView(D, box) {
    const wrap = MD.el("div", { class: "g2l-cards" });
    D.list.forEach(L => {
      const card = MD.el("article", { class: "g2l-card", style: `--g2l-c:var(${L.colourVar})` });
      const head = MD.el("header");
      head.appendChild(nameBtn(L.name, L.id));
      head.appendChild(MD.el("span", { class: "g2l-count", html: `<b>${fmt(L.trainees.size)}</b> trainee${L.trainees.size === 1 ? "" : "s"}` }));
      card.appendChild(head);
      card.appendChild(MD.el("div", { class: "g2l-where", text: L.terms.join("; ") }));
      const ul = MD.el("ul");
      L.list.forEach(T => {
        const li = MD.el("li");
        li.appendChild(nameBtn(T.name, T.unit));
        others(D, T, L).forEach(o => li.appendChild(MD.el("span", { class: "g2l-also", title: "Also trained under " + o.name }, "also " + o.surname)));
        const meta = [L.terms.length === 1 ? "tier " + T.links.map(l => l.tier).join(", ") : where(T), trained(T)].filter(Boolean).join(" · ");
        li.appendChild(MD.el("span", { class: "g2l-meta", text: meta }));
        ul.appendChild(li);
      });
      card.appendChild(ul);
      wrap.appendChild(card);
    });
    box.appendChild(wrap);
  }

  // ── A: the lineage tree ────────────────────────────────────────────────────
  function treeView(D, box) {
    const W = Math.max(320, box.clientWidth || 900), wide = W >= 760;
    const ROW = 18, GAP = 12, TOP = wide ? 18 : 34;
    // narrow: leaders by surname at the left, trainees by name only; the box scrolls sideways for the longest names
    const X0 = 0, X1 = wide ? 168 : 10, X2 = wide ? 420 : 122;
    let y = TOP;
    const rows = [];
    D.list.forEach((L, i) => {
      if (i) y += GAP;
      const ys = L.list.map(T => { rows.push({ L, T, y }); y += ROW; return y - ROW; });
      L._y = (ys[0] + ys[ys.length - 1]) / 2;
    });
    const H = y + 10, SW = wide ? W : Math.max(W, X2 + 200);
    const s = svg("svg", { class: "g2l-svg g2l-tree", width: SW, height: H, viewBox: `0 0 ${SW} ${H}`, role: "group",
                           "aria-label": "Lineage tree: Adolf Meyer, the cohort leaders and their trainees" });
    const curve = (x1, y1, x2, y2) => `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;
    const links = svg("g", {}, s);
    const rootY = wide ? (D.list[0]._y + D.list[D.list.length - 1]._y) / 2 : 14;
    const rootX = wide ? X0 + 96 : 2;
    D.list.forEach(L => svg("path", { class: "g2l-link", d: wide ? curve(rootX, rootY, X1 - 8, L._y) : `M${rootX},${rootY} V${L._y} H${X1 - 6}` }, links));
    const tLinks = new Map();
    rows.forEach(r => {
      const p = svg("path", { class: "g2l-link", d: curve(X1 + 6, r.L._y, X2 - 8, r.y - 4) }, links);
      if (!tLinks.has(r.T.unit)) tLinks.set(r.T.unit, []);
      tLinks.get(r.T.unit).push(p);
    });
    const root = svg("text", { class: "g2l-root", x: wide ? X0 : 0, y: wide ? rootY + 5 : 10 }, s);
    root.textContent = "Adolf Meyer";
    D.list.forEach(L => {
      const g = hit(s, L.id, `${L.name}, ${plural(L.trainees.size, "trainee", "trainees")}: open their drawer`);
      svg("circle", { cx: X1, cy: L._y, r: 3 + 1.6 * Math.sqrt(L.trainees.size), fill: tok("--jhu", "#002D72") }, g);
      const t = svg("text", { class: "g2l-l-name", x: X1 + 14, y: L._y - 2 }, g); t.textContent = wide ? L.name : L.surname;
      const c = svg("text", { class: "g2l-l-count", x: X1 + 14, y: L._y + 12 }, g); c.textContent = plural(L.trainees.size, "trainee", "trainees");
    });
    const groups = new Map();
    rows.forEach(r => {
      const also = others(D, r.T, r.L);
      const g = hit(s, r.T.unit, label(r.T, r.L, also));
      svg("circle", { cx: X2 - 4, cy: r.y - 4, r: 2.6, fill: tok("--gold-dk", "#C8930A") }, g);
      const t = svg("text", { x: X2 + 4, y: r.y }, g);
      const n = svg("tspan", { class: "g2l-t-name" }, t); n.textContent = r.T.name;
      if (wide) { const m = svg("tspan", { class: "g2l-t-meta", dx: 8 }, t); m.textContent = where(r.T); }
      if (also.length) { const a = svg("tspan", { class: "g2l-t-also", dx: 6 }, t); a.textContent = wide ? "↔ also under " + also.map(x => x.surname).join(", ") : "↔"; }
      if (!groups.has(r.T.unit)) groups.set(r.T.unit, []);
      groups.get(r.T.unit).push(g);
    });
    linkPlacements(groups, (unit, on) => {
      (groups.get(unit) || []).forEach(g => g.classList.toggle("is-hot", on));
      (tLinks.get(unit) || []).forEach(p => p.classList.toggle("is-hot", on));
    });
    const scroller = MD.el("div", { class: "g2l-tree-box", tabindex: "0", "aria-label": "Lineage tree, scrollable" });
    scroller.appendChild(s);
    box.appendChild(scroller);
  }

  // ── C: the ring, clustered by leader ───────────────────────────────────────
  // PART 286 — the ring turns: drag it round the centre (mouse or touch), with a short spin after a quick release; the
  // Left / Right arrows (when the ring has focus) and two buttons turn it a step; a third button resets it. Every element
  // keeps its own angle and is placed again at that angle plus the ring's turn, so the names stay upright at any angle and a
  // trainee's hover links follow their places. A drag never opens a drawer; a plain click does. With
  // prefers-reduced-motion: no spin, steps without animation, and a drag turns the ring in whole steps.
  const TAU = 2 * Math.PI, STEP = Math.PI / 12;                    // a step is 15°
  const reducedMotion = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function ringView(D, box) {
    const narrow = (box.clientWidth || 900) < 640;
    const S = 980, C = S / 2, R0 = 165, R1 = 318;
    const width = L => Math.max(L.list.length, 2);
    const slots = D.ring.reduce((n, L) => n + width(L), 0) + D.ring.length;   // one empty slot between arcs
    const step = TAU / slots;
    const pos = (a, r) => [C + r * Math.sin(a), C - r * Math.cos(a)];
    const norm = a => ((a % TAU) + TAU) % TAU;
    // a radial label at angle a, kept upright: on the left half it reads from the outside in
    const radial = (el, a, r, outward) => {
      const n = norm(a), flip = n > Math.PI, deg = n * 180 / Math.PI, [x, y] = pos(a, r);
      el.setAttribute("x", x); el.setAttribute("y", y);
      el.setAttribute("text-anchor", (flip === outward) ? "end" : "start");
      el.setAttribute("transform", `rotate(${flip ? deg + 90 : deg - 90} ${x} ${y})`);
    };
    const row = MD.el("div", { class: "g2l-ring-row" });
    const col = MD.el("div", { class: "g2l-ring-col" });
    const tools = MD.el("div", { class: "g2l-rot-tools" });
    const live = MD.el("span", { class: "g2l-sr", "aria-live": "polite" });
    const fig = MD.el("div", { class: "g2l-ring" + (narrow ? " is-narrow" : ""), tabindex: "0", role: "group",
                               "aria-label": "Leader ring. Drag it, or press the Left and Right arrow keys, to turn it; Home resets it." });
    const s = svg("svg", { class: "g2l-svg", viewBox: narrow ? `130 130 ${S - 260} ${S - 260}` : `0 0 ${S} ${S}`, role: "group",
                           "aria-label": "Ring: the cohort leaders on the inner ring, their trainees on the outer ring" });
    const axes = svg("g", {}, s), spokes = svg("g", {}, s), chords = svg("g", {}, s), front = svg("g", {}, s);
    svg("circle", { cx: C, cy: C, r: 5, fill: tok("--gold", "#F0B323"), stroke: tok("--jhu", "#002D72"), "stroke-width": 1.5 }, front);
    if (!narrow) { const ct = svg("text", { class: "g2l-centre", x: C, y: C + 24, "text-anchor": "middle" }, front); ct.textContent = "Adolf Meyer"; }
    const leadersAt = [], places = [], dots = new Map();
    let k = 0.5;
    D.ring.forEach(L => {
      const colour = tok(L.colourVar, "#002D72");
      const pad = (width(L) - L.list.length) / 2;
      const tAngles = L.list.map((_, i) => (k + pad + i) * step);
      k += width(L) + 1;
      const am = (tAngles[0] + tAngles[tAngles.length - 1]) / 2, rr = 3.5 + 2.2 * Math.sqrt(L.trainees.size);
      const axis = svg("line", { class: "g2l-axis", x1: C, y1: C }, axes);
      const lg = hit(front, L.id, `${L.name}, ${plural(L.trainees.size, "trainee", "trainees")}: open their drawer`);
      const node = svg("circle", { r: narrow ? rr * 1.5 : rr, fill: colour, stroke: "#fff", "stroke-width": 1.5 }, lg);
      let lt = null;
      if (!narrow) {
        lt = svg("text", { class: "g2l-r-l", fill: colour, "dominant-baseline": "middle" }, lg);
        lt.textContent = `${L.surname} ${L.trainees.size}`;
      }
      const here = { am, rr, axis, node, lt, x: 0, y: 0 };
      leadersAt.push(here);
      L.list.forEach((T, i) => {
        const sp = svg("path", { class: "g2l-spoke", stroke: colour }, spokes);
        const also = others(D, T, L);
        const g = hit(front, T.unit, label(T, L, also));
        const dot = svg("circle", { class: "g2l-dot", r: (also.length ? 5.2 : 4.2) * (narrow ? 1.6 : 1), fill: colour }, g);
        let t = null;
        if (!narrow) {
          t = svg("text", { class: "g2l-r-t", "dominant-baseline": "middle" }, g);
          t.textContent = T.name + (also.length ? " ↔" : "");
        }
        const p = { a: tAngles[i], leader: here, g, dot, t, sp, x: 0, y: 0 };
        places.push(p);
        if (!dots.has(T.unit)) dots.set(T.unit, []);
        dots.get(T.unit).push(p);
      });
    });
    // place everything at the ring's turn th
    let hotUnit = null;
    const drawChords = () => {
      while (chords.firstChild) chords.removeChild(chords.firstChild);
      const ps = hotUnit ? dots.get(hotUnit) || [] : [];
      for (let i = 0; i + 1 < ps.length; i++)
        svg("path", { class: "g2l-chord", d: `M${ps[i].x},${ps[i].y} Q${C},${C} ${ps[i + 1].x},${ps[i + 1].y}` }, chords);
    };
    function place(th) {
      leadersAt.forEach(h => {
        const a = h.am + th, [x, y] = pos(a, R0);
        h.x = x; h.y = y;
        h.axis.setAttribute("x2", x); h.axis.setAttribute("y2", y);
        h.node.setAttribute("cx", x); h.node.setAttribute("cy", y);
        if (h.lt) radial(h.lt, a, R0 - 10 - h.rr, false);
      });
      places.forEach(p => {
        const a = p.a + th, [x, y] = pos(a, R1);
        p.x = x; p.y = y;
        p.dot.setAttribute("cx", x); p.dot.setAttribute("cy", y);
        p.sp.setAttribute("d", `M${p.leader.x},${p.leader.y} Q${pos(a, (R0 + R1) / 2 - 20).join(",")} ${x},${y}`);
        if (p.t) radial(p.t, a, R1 + 10, true);
      });
      if (hotUnit) drawChords();
    }
    const groups = new Map([...dots].map(([u, ps]) => [u, ps.map(p => p.g)]));
    linkPlacements(groups, (unit, on) => {
      hotUnit = on ? unit : (hotUnit === unit ? null : hotUnit);
      fig.classList.toggle("has-hot", !!hotUnit);
      (dots.get(unit) || []).forEach(p => { p.dot.classList.toggle("is-hot", on); p.sp.classList.toggle("is-hot", on); if (p.t) p.t.classList.toggle("is-hot", on); });
      drawChords();
    });

    // the turn: kept on D, so a redraw (a resize) keeps it
    let th = D._ringTurn || 0, anim = 0, aim = null;                  // aim: where a running step or reset is heading
    const say = () => { const d = Math.round(norm(th) * 180 / Math.PI) % 360; live.textContent = d ? `Ring turned ${d}° clockwise.` : "Ring at its starting position."; };
    const setTurn = v => { th = v; D._ringTurn = v; place(v); };
    const stop = () => { if (anim) cancelAnimationFrame(anim); anim = 0; aim = null; };
    // a step or a reset: eased over 180 ms, or at once with reduced motion
    function turnTo(target) {
      stop();
      if (reducedMotion()) { setTurn(target); say(); return; }
      aim = target;
      const from = th, t0 = performance.now(), dur = 180;
      const tick = now => {
        const u = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - u, 3);
        setTurn(from + (target - from) * e);
        if (u < 1) anim = requestAnimationFrame(tick); else { anim = 0; aim = null; say(); }
      };
      anim = requestAnimationFrame(tick);
    }
    // steps add up from where a running step is heading, so quick presses are never lost
    const turnBy = n => turnTo(Math.round(((aim !== null ? aim : th) + n * STEP) / STEP) * STEP);
    const reset = () => turnTo(Math.round((aim !== null ? aim : th) / TAU) * TAU);   // back to the start by the shorter way
    fig.addEventListener("keydown", e => {
      if (e.key === "ArrowLeft") turnBy(-1);
      else if (e.key === "ArrowRight") turnBy(1);
      else if (e.key === "Home") reset();
      else return;
      e.preventDefault();
    });
    const btn = (text, aria, fn) => {
      const b = MD.el("button", { type: "button", class: "g2l-rot-btn", "aria-label": aria, title: aria }, text);
      b.addEventListener("click", fn);
      tools.appendChild(b);
    };
    btn("↺", "Rotate the ring left", () => turnBy(-1));
    btn("↻", "Rotate the ring right", () => turnBy(1));
    btn("Reset", "Reset the ring's rotation", reset);

    // the drag: the angle of the pointer round the centre; a drag starts after 5 px, and only then is the pointer captured,
    // so a plain click still reaches the name or dot under it
    let drag = null, swallowClick = false;
    const toSvg = e => { const pt = s.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(s.getScreenCTM().inverse()); };
    const angleOf = e => { const p = toSvg(e); return { a: Math.atan2(p.x - C, C - p.y), r: Math.hypot(p.x - C, p.y - C) }; };
    s.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      stop();
      swallowClick = false;
      const q = angleOf(e);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, last: q.a, raw: th, moving: false, hist: [{ t: performance.now(), th }] };
    });
    s.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moving) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
        drag.moving = true;
        try { s.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is gone */ }
        fig.classList.add("is-dragging");
      }
      const q = angleOf(e);
      if (q.r < 30) return;                                        // too near the centre to read an angle
      let d = q.a - drag.last;
      if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
      drag.last = q.a;
      drag.raw += d;
      setTurn(reducedMotion() ? Math.round(drag.raw / STEP) * STEP : drag.raw);
      const now = performance.now();
      drag.hist.push({ t: now, th: drag.raw });
      while (drag.hist.length > 2 && now - drag.hist[0].t > 100) drag.hist.shift();
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const was = drag;
      drag = null;
      if (!was.moving) return;
      swallowClick = true;
      fig.classList.remove("is-dragging");
      try { s.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
      // a quick release spins on briefly and slows to a stop (friction 220 ms: at most about 60°, under a second); none with
      // reduced motion
      const h = was.hist, first = h[0], last = h[h.length - 1], dt = last.t - first.t;
      let w = dt > 0 && performance.now() - last.t < 80 ? (last.th - first.th) / dt : 0;    // radians per ms
      if (reducedMotion() || Math.abs(w) < 0.0004) { say(); return; }
      w = Math.max(-0.005, Math.min(0.005, w));
      let tPrev = null;                                              // the first frame only sets the clock
      const spin = now => {
        if (tPrev === null) { tPrev = now; anim = requestAnimationFrame(spin); return; }
        const ms = Math.max(0, now - tPrev), f = Math.exp(-ms / 220); tPrev = now;
        setTurn(th + w * 220 * (1 - f));                              // the exact glide over ms, whatever the frame rate
        w *= f;
        if (Math.abs(w) > 0.0001) anim = requestAnimationFrame(spin); else { anim = 0; say(); }
      };
      anim = requestAnimationFrame(spin);
    };
    s.addEventListener("pointerup", end);
    s.addEventListener("pointercancel", end);
    // the click that ends a drag opens nothing
    fig.addEventListener("click", e => { if (swallowClick) { swallowClick = false; e.stopPropagation(); e.preventDefault(); } }, true);

    place(th);
    fig.appendChild(s);
    col.appendChild(tools);
    col.appendChild(fig);
    col.appendChild(MD.el("p", { class: "g2l-note", text: "Drag the ring round its centre to turn it, or use the buttons, or the Left and Right arrow keys when it has focus (Home resets it)." }));
    col.appendChild(live);
    row.appendChild(col);
    // the key: each leader in their colour, with their count; it names the leaders when the ring is too small to
    const key = MD.el("ol", { class: "g2l-key", "aria-label": "Cohort leaders and their number of trainees" });
    D.list.forEach(L => {
      const li = MD.el("li");
      li.appendChild(MD.el("span", { class: "g2l-sw", style: `background:var(${L.colourVar})`, "aria-hidden": "true" }));
      li.appendChild(nameBtn(L.name, L.id));
      li.appendChild(MD.el("span", { class: "g2l-n", text: fmt(L.trainees.size) }));
      key.appendChild(li);
    });
    row.appendChild(key);
    box.appendChild(row);
    if (narrow) box.appendChild(MD.el("p", { class: "g2l-note", text: "At this width the ring shows the dots only: the list beside it names the leaders, and every dot still opens its drawer." }));
  }

  // the panel: the counts, the switch (B first) and the three views, each drawn when first shown and again on a resize
  function block(c) {
    let D;
    try { D = build(); } catch (e) { console.error("[g2 lineage]", e); return null; }
    if (!D.list.length) return null;
    const sec = MD.el("section", { class: "cluster-extra-block g2l-block", "aria-labelledby": "g2l-title" });
    sec.appendChild(MD.el("h5", { class: "cluster-wall-title", id: "g2l-title", text: "Lineage by cohort leader" }));
    const lo = Object.entries(D.leftOut).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${fmt(n)} ${t}`).join(", ");
    sec.appendChild(MD.el("p", { class: "cluster-wall-note", text:
      `Who trained under whom: the ${plural(D.placements.size, "member", "members")} of this cluster under the ` +
      `${plural(D.list.length, "Phipps cohort member", "Phipps cohort members")} who headed their institution or department while they ` +
      `trained there, from the release's ${plural(D.tierA + D.tierB, "tier A or B link", "tier A and B links")} ` +
      `(A ${fmt(D.tierA)}, B ${fmt(D.tierB)}). ${plural(D.multi, "trainee trained", "trainees trained")} under two or more and ` +
      `${D.multi === 1 ? "appears" : "appear"} under each.` + (lo ? ` The release's other links (${lo}) are not shown.` : "") }));
    sec.appendChild(MD.el("p", { class: "cluster-wall-hint", text: "Every name opens the person's drawer; a leader's opens their Series I record, or their roster entry when they have none." }));

    const VIEWS = [
      { key: "list", label: "Grouped list", draw: listView, fixed: true },
      { key: "tree", label: "Lineage tree", draw: treeView },
      { key: "ring", label: "Leader ring", draw: ringView }
    ];
    const tabs = MD.el("div", { class: "g2l-switch", role: "tablist", "aria-label": "Lineage views" });
    const panels = VIEWS.map(v => MD.el("div", { class: "g2l-panel", role: "tabpanel", id: "g2l-panel-" + v.key, "aria-labelledby": "g2l-tab-" + v.key, hidden: "" }));
    const btns = VIEWS.map((v, i) => {
      const b = MD.el("button", { type: "button", role: "tab", class: "g2l-tab", id: "g2l-tab-" + v.key, "aria-controls": "g2l-panel-" + v.key,
                                  "aria-selected": "false", tabindex: "-1" }, v.label);
      b.addEventListener("click", () => select(i, false));
      b.addEventListener("keydown", e => {
        const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: VIEWS.length - 1 }[e.key];
        if (n === undefined) return;
        e.preventDefault();
        select((n + VIEWS.length) % VIEWS.length, true);
      });
      tabs.appendChild(b);
      return b;
    });
    sec.appendChild(tabs);
    panels.forEach(p => sec.appendChild(p));
    const drawnAt = VIEWS.map(() => -1);
    let cur = -1;
    function draw(i) {
      const p = panels[i], w = p.clientWidth;
      if (drawnAt[i] >= 0 && (VIEWS[i].fixed || Math.abs(drawnAt[i] - w) < 24)) return;
      MD.empty ? MD.empty(p) : (p.textContent = "");
      VIEWS[i].draw(D, p);
      drawnAt[i] = w;
    }
    function select(i, focus) {
      cur = i;
      btns.forEach((b, j) => { b.setAttribute("aria-selected", String(j === i)); b.tabIndex = j === i ? 0 : -1; b.classList.toggle("is-on", j === i); });
      panels.forEach((p, j) => { p.hidden = j !== i; });
      if (focus) btns[i].focus();
      if (panels[i].clientWidth || VIEWS[i].fixed) draw(i);
    }
    select(0, false);
    // the cluster's card is hidden until it is shown, and the tree and ring size themselves to the panel: draw them when
    // they become visible, and again when the panel's width changes
    if (window.ResizeObserver) {
      let t = null;
      new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => { if (cur >= 0 && panels[cur].clientWidth) draw(cur); }, 120); }).observe(sec);
    }
    MD.__g2Lineage = { leaders: D.list.map(L => ({ id: L.id, name: L.name, trainees: L.trainees.size })), trainees: D.placements.size,
                       links: D.tierA + D.tierB, multi: D.multi };
    return sec;
  }

  MD.g2Lineage = { block, build };
})(window);
