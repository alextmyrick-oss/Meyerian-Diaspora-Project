/* charts.js — Overview tab.
   PART 121 adds two three-slide carousels (active correspondents per year;
   institution type by series), built by buildOverviewCarousels below.
   Computes headline stats from the data and draws three Plotly figures:
     - Donut of institution-type composition (top-8 colored, rest grey)
     - Bar timeline by decade
     - Horizontal bar of top-10 most-connected nodes (Meyer excluded) */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  MD.tabInit = MD.tabInit || {};

  const PLOT_FONT = {
    family: "Inter, system-ui, sans-serif",
    color: "#4a4640",
    size: 12
  };
  const PLOT_LAYOUT_BASE = {
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    margin: { t: 8, r: 16, b: 36, l: 56 },
    font: PLOT_FONT,
    hoverlabel: { font: { family: "Inter", size: 12 } }
  };
  const PLOT_CONFIG = {
    displayModeBar: false,
    responsive: true
  };

  // PART 204 (task 9) — a roster entry with correspondence of its own: its person has a Series I unit or a key contact
  function rosterHasOwnRecord(c) {
    if (!MD.person) return !!c.v5_crosswalk;
    return MD.person.records("COHORT/" + c.cohort_pid).some(r => /^I\//.test(r) || r.startsWith("KC_"));
  }
  function computeStats(data) {
    const { allSeries, keycontacts, institutions } = data;
    let series1 = 0, seriesII = 0, seriesIII = 0;
    let wikiCount = 0, archiveCount = 0;
    const countries = new Set();
    let minYear = Infinity, maxYear = -Infinity;

    allSeries.forEach(n => {
      // PART 165 — a superseded or not_a_person record is not a correspondent of its own
      // (KC_172 -> I/245a Beevor; I/1073a the Engelmann publishing house)
      if (n.superseded_by || n.not_a_person) return;
      if (n.series === "I") series1++;
      else if (n.series === "II") seriesII++;
      else if (n.series === "III") seriesIII++;
      if (n.wikipedia_url) wikiCount++;
      if (n.archive_url) archiveCount++;
      if (n.node_type === "INDIVIDUAL") {
        if (n.date_start != null) minYear = Math.min(minYear, n.date_start);
        if (n.date_end != null) maxYear = Math.max(maxYear, n.date_end);
      }
      if (n.country && n.country.trim() &&
          n.country !== "Not Listed" && n.country !== "(blank)") {
        countries.add(n.country.trim());
      }
    });

    const inferredCount = (keycontacts || []).filter(k => !k.superseded_by && !k.not_a_person).length;
    // PART 3.x spot-check Correction 3 fix (2026-05-14): replaced the
    // deprecated `phippsInventoryCount` (143-row Phipps Candidate Inventory
    // pending PART 5 build-out) with the canonical Cohort Master Roster
    // count (308 entries — full Phipps Cohort/Roster). The Overview stat
    // tile previously showed "143 Phipps roster candidates" from a stale
    // out-of-scope dataset; it now shows the actual roster size.
    const cohortRosterCount = (data.cohortRoster || []).length;
    // PART 204 (task 9) — people, not crosswalk links: a roster entry whose person has a Series I unit or a key-contact
    // record of their own (MD.person: the crosswalk and data/same_person.json)
    const cohortRosterWithV5 = (data.cohortRoster || []).filter(rosterHasOwnRecord).length;

    return {
      individuals: series1 + inferredCount,
      series1,
      inferred: inferredCount,
      seriesII, seriesIII,
      institutions: (institutions || []).length,
      totalNodes: allSeries.length + inferredCount,
      // No edges in v5 yet (Network tab still stub). Show wiki coverage instead.
      wikiCount,
      archiveCount,
      cohortRosterCount,
      cohortRosterWithV5,
      countries: countries.size,
      yearRange: (Number.isFinite(minYear) && Number.isFinite(maxYear))
        ? minYear + "–" + maxYear : "—"
    };
  }

  MD.computeHeadlineStats = computeStats;      // PART 295 — the homepage explainer's countries (js/app.js)
  function renderHeadlineStats(stats) {
    const wrap = document.querySelector(".overview-stats");
    if (!wrap) return;
    MD.empty(wrap);
    const sc = (MD.data && MD.data.__strataCounts) || {};
    const vis = MD.buildVisibility && MD.data ? MD.buildVisibility(MD.data).all : null;
    const items = [
      // PART 295 (list 1 #20, #21, #25; K-9) — each tile counts what the tab it sums up counts: the Individuals tab's
      // people, the Overview's institution units, the Institutions tab's rows, the visibility chart's people with a
      // Wikipedia article or an archive link (and the Individuals filter's), the Clusters tab's Phipps cohort, and the
      // decade chart's years (js/app.js computeStrataCounts; computeStats above is the fallback)
      { num: MD.fmtInt(sc.individualsTotal != null ? sc.individualsTotal : stats.individuals), label: "Individuals",
        sub: sc.individualsTotal != null
          ? MD.fmtInt(sc.seriesI) + " Series I · " + MD.fmtInt(sc.inferredKC) + " in institutions · " +
            MD.fmtInt(sc.extendedNew) + " co-named · " + MD.fmtInt(sc.cohortOnly) + " roster-only"
          : MD.fmtInt(stats.series1) + " Series I · " + MD.fmtInt(stats.inferred) + " in institutions" },
      { num: MD.fmtInt(sc.seriesIIUnits != null ? sc.seriesIIUnits + sc.seriesIIIUnits : stats.seriesII + stats.seriesIII),
        label: "Series II and III institutions",
        sub: MD.fmtInt(sc.seriesIIUnits != null ? sc.seriesIIUnits : stats.seriesII) + " Series II · " +
             MD.fmtInt(sc.seriesIIIUnits != null ? sc.seriesIIIUnits : stats.seriesIII) + " Series III" },
      { num: MD.fmtInt(stats.institutions), label: "Unique institutions" },
      { num: MD.fmtInt(vis ? vis.wiki : stats.wikiCount), label: "With a Wikipedia article",
        sub: "Each link checked against the person" },
      { num: MD.fmtInt(vis ? vis.archive : stats.archiveCount), label: "With an archive link",
        sub: "To papers held elsewhere" },
      { num: MD.fmtInt(sc.clusterMembers_phipps_cohort != null ? sc.clusterMembers_phipps_cohort : stats.cohortRosterCount),
        label: "Phipps cohort",
        sub: sc.phippsCohortWithV5 != null
          ? MD.fmtInt(sc.phippsCohortWithV5) + " with correspondence · " + MD.fmtInt(sc.phippsCohortOnly) + " roster-only"
          : MD.fmtInt(stats.cohortRosterWithV5) + " with correspondence · " +
            MD.fmtInt(stats.cohortRosterCount - stats.cohortRosterWithV5) + " roster-only" },
      { num: MD.fmtInt(stats.countries),    label: "Countries" },
      { num: sc.firstFolderYear ? sc.firstFolderYear + "–" + sc.lastFirstFolderYear : stats.yearRange, label: "Years of correspondence",
        sub: sc.lastFolderYear ? "Later folders, to " + sc.lastFolderYear + ", are posthumous" : "", numClass: "stat-num-range" }
    ];
    items.forEach(it => {
      const div = MD.el("div", { class: "stat" }, [
        MD.el("span", { class: "stat-num " + (it.numClass || ""), text: it.num }),
        MD.el("span", { class: "stat-label", text: it.label }),
        it.sub ? MD.el("span", {
          class: "stat-label",
          style: "margin-top:2px; font-style:italic; letter-spacing:0.04em; text-transform:none; font-weight:500;",
          text: it.sub
        }) : null
      ]);
      wrap.appendChild(div);
    });
  }

  // -------- Chart 1: institution-type donut ------------------------------ //
  // Sectors are clickable: tapping a top-8 sector drills into the
  // Individuals tab pre-filtered to people whose primary institution is
  // of that type. The "Other" sector is intentionally not drillable —
  // it's a heterogeneous bucket with no single meaningful filter target.
  function renderInstitutionDonut(data) {
    // PART 7.15.b — expanded from top-8 to top-30 slices; the residual
    // 9 smallest types group as "Other" (30 institutions / 1.49% of pie).
    // Other-slice hover lists the 9 residuals inline; Other click is a silent
    // no-op. Chart height grown 320 → 560 to accommodate the 30-item legend.
    // PART 122 — colours from js/institution_types.js, the dashboard-wide
    // type colours (was: a hand-picked top 8 plus Tableau 20 by donut rank).
    const IT = MD.instTypes;
    const TOP_N_VISIBLE = 30;
    const counts = {};
    (data.institutions || []).forEach(inst => {
      const t = inst.type || "";
      counts[t] = (counts[t] || 0) + 1;
    });
    const ranked = Object.entries(counts)
      .map(([k, v]) => ({ l: k, v: v }))
      .sort((a, b) => b.v - a.v);
    const pairs = [];
    const residuals = [];
    ranked.forEach((r, idx) => {
      if (idx < TOP_N_VISIBLE) {
        pairs.push({ l: r.l || "(unspecified)", v: r.v, c: IT.colourFor(r.l, data), drillable: !!r.l });
      } else {
        residuals.push(r);
      }
    });
    if (residuals.length) {
      const otherTotal = residuals.reduce((s, r) => s + r.v, 0);
      pairs.push({
        l: "Other (" + otherTotal + " institutions, " + residuals.length + " types)",
        v: otherTotal,
        c: IT.OTHER_COLOUR,
        drillable: false,
        residuals: residuals   // used to build the per-point hovertemplate below
      });
    }

    // Per-point hovertemplate array — Plotly accepts either a single string or
    // one string per data point. Individual slices keep the existing template;
    // the Other slice lists the 9 residuals inline (one per line for readability).
    const hovertemplates = pairs.map(p => {
      if (p.drillable) {
        return "<b>%{label}</b><br>%{value} institutions<br>%{percent}"
             + "<br><i>click to filter the Individuals tab</i><extra></extra>";
      }
      const lines = p.residuals.map(r => (r.l || "(unspecified)") + " (" + r.v + ")").join("<br>");
      return "<b>%{label}</b><br>%{percent} of institutions<br><br>"
           + lines + "<extra></extra>";
    });

    const trace = {
      type: "pie",
      labels: pairs.map(p => p.l),
      values: pairs.map(p => p.v),
      marker: { colors: pairs.map(p => p.c), line: { color: "#fff", width: 1 } },
      hole: 0.55,
      textinfo: "none",
      hovertemplate: hovertemplates,
      sort: false
    };
    const layout = Object.assign({}, PLOT_LAYOUT_BASE, {
      // PART 7.15.f — Plotly's built-in legend is disabled (showlegend: false)
      // and replaced with a custom HTML legend rendered into a CSS-grid sibling
      // column via renderCustomLegend() below. Root cause: Plotly's pie +
      // legend layout math failed to produce predictable circle scaling in
      // 7.15.d (domain constraint approach) and 7.15.e (natural scaling at
      // height 1000 without domain). The custom-legend approach gives us
      // explicit control over both dimensions via CSS grid.
      // Chart height 900 targets a near-square donut column at the desktop
      // 1400 px viewport: donut column ~879 px wide, chart area ~884 px tall
      // (900 minus margins). Predicted circle diameter ≈ 879 px, Farm-slice
      // arc (30th, 1.61°) ≈ 12.4 px arc length. Font size 13 pt (from 7.15.c)
      // is applied via CSS on the custom-legend rows, not here.
      // Historical chain: 7.15.b 320 → 560 (30-item Plotly legend); 7.15.c
      // 560 → 720 (full-width card); 7.15.d 720 → 1000 with domain constraint
      // (rolled back); 7.15.e keeps 1000, drops domain (whitespace band
      // persisted); 7.15.f 1000 → 900, showlegend false + CSS grid; 7.15.f v6
      // 900 → 810 (~10% smaller — cosmetic; circle ~880 → ~790 px).
      // PART 7.15.h — REVERT from 7.15.g viewport-relative (`height: 55vh /
      // 70vh`) back to a fixed pixel height. The viewport approach caused the
      // donut to scale with browser ZOOM as well as window resize; the zoom
      // behavior was undesired (researcher wants stable size regardless of
      // zoom level). Fixed layout.height in pixels does NOT respond to zoom
      // (zoom scales the whole page uniformly). Landing at 720 — the accepted
      // value from the pre-growth 7.15.c stable state. The v5
      // Plotly.Plots.resize hook and the 7.15.g debounced window resize
      // listener are BOTH preserved (harmless at fixed height; useful for
      // the display:none boot race and for future charts).
      // Historical chain: 7.15.b 320 → 560 (30-item Plotly legend); 7.15.c
      // 560 → 720 (full-width card, ACCEPTED); 7.15.d–e 720 → 1000 attempts
      // (rolled back); 7.15.f 900 → 810 (custom HTML legend, CSS grid);
      // 7.15.g height removed for viewport-relative CSS (zoom-scaling issue);
      // 7.15.h ↩ RETURN to 720 fixed, all custom-legend + grid + resize hook
      // infrastructure preserved.
      // PART 70 fix 2 — 720 → 520. At 720 the donut plot area was 704 tall
      // but the pie circle was 704 x 704 (a square) so 238 px of horizontal
      // room in the 942-px-wide column went unused around the circle. And
      // the whole 720-tall chart-frame + 720-tall custom-legend forced the
      // carousel slide to 988 tall to match the image slide's aspect,
      // leaving a ~134-px trailing band below every non-image slide.
      // Landed at 520 to fit the carousel.
      // PART 73 — 520 → 720. The donut moved out of the Homepage
      // carousel and back onto a stacked, full-width chart card on the
      // new Overview tab, where nothing constrains the vertical space,
      // so the pre-carousel height is restored to give the pie the
      // ~704-px vertical room the 30-slice fan wants.
      height: 720,
      margin: { t: 8, r: 8, b: 8, l: 8 },
      showlegend: false
    });
    // Plotly attaches its custom .on() to the DOM element AFTER newPlot
    // resolves. The previous `.then(gd => gd.on(...))` chain happened to
    // run before Plotly had finished wiring its event system in some
    // versions, leaving the click silently unbound. Use a microtask to
    // attach explicitly.
    // PART 7.15.f — extend PLOT_CONFIG with `responsive: true` local to this
    // render so the pie resizes if the donut column width changes (window
    // resize). Global PLOT_CONFIG is not mutated.
    const gd = document.getElementById("chart-institution-types");
    Plotly.newPlot(gd, [trace], layout, Object.assign({}, PLOT_CONFIG, { responsive: true })).then(() => {
      gd.style.cursor = "pointer";
      gd.on("plotly_click", evt => {
        const pt = evt.points && evt.points[0];
        if (!pt) return;
        const pair = pairs[pt.pointNumber];
        if (!pair || !pair.drillable) return;   // PART 7.15.b — Other = silent no-op
        if (typeof MD.individualsApplyInstTypeFilter === "function") {
          MD.individualsApplyInstTypeFilter(pair.l);
        }
        window.location.hash = "individuals";
      });
    });

    // PART 7.15.f — custom HTML legend renders into the CSS-grid sibling
    // column reserved by .donut-legend-split in style.css. `pairs` is the
    // array already computed above: 30 top slices + 1 Other slice
    // (drillable=false). Idempotent: clears children before repopulating so
    // re-invocations of renderInstitutionDonut(data) don't duplicate rows.
    renderCustomLegend(pairs);

    // PART 7.15.f Substep 3.b — delegated click on the custom legend column.
    // Event delegation (attach once on the container, use e.target.closest to
    // find the row) is cheaper than 31 per-row listeners and safer under
    // idempotent re-renders (renderCustomLegend clears children, which would
    // orphan per-row listeners). `dataset.wired` guards against re-wiring the
    // container if renderInstitutionDonut is called more than once (which
    // would double-fire the drill on subsequent clicks).
    const legendEl = document.getElementById("custom-legend-institution-types");
    if (legendEl && !legendEl.dataset.wired) {
      legendEl.dataset.wired = "1";
      legendEl.addEventListener("click", evt => {
        const row = evt.target.closest(".custom-legend-row");
        if (!row) return;
        if (row.classList.contains("is-other")) return;   // silent no-op — matches donut Other-slice behavior
        const label = row.dataset.token;
        if (!label) return;
        if (typeof MD.individualsApplyInstTypeFilter === "function") {
          MD.individualsApplyInstTypeFilter(label);
        }
        window.location.hash = "individuals";
      });
    }
  }

  // PART 7.15.f — custom HTML legend generator for the institution-type donut.
  // Replaces Plotly's built-in legend (which had a whitespace-band bug the
  // pie/legend layout math couldn't be tuned around; see STAGE_PART7_15D and
  // STAGE_PART7_15E). Each row = 14 px color swatch + type label + count in
  // parens. Rendered via document.createElement (no innerHTML). Click-through
  // wiring lives in a separate call (added at Substep 3.b, not here).
  function renderCustomLegend(pairs) {
    const el = document.getElementById("custom-legend-institution-types");
    if (!el) return;
    el.textContent = "";   // idempotent — clear before repopulating
    pairs.forEach(p => {
      // J-8 (D11): a drillable row is a <button> (in a listitem), so the click-to-filter works by keyboard;
      // the "Other" row, which does nothing on click, stays a plain row
      const row = document.createElement(p.drillable ? "button" : "div");
      row.className = "custom-legend-row" + (p.drillable ? "" : " is-other");
      if (p.drillable) {
        row.type = "button";
        row.dataset.token = p.l;
        row.setAttribute("aria-describedby", "chart-institution-types-caption");
      } else row.setAttribute("role", "listitem");
      const swatch = document.createElement("span");
      swatch.className = "legend-swatch";
      swatch.style.background = p.c;
      const label = document.createElement("span");
      label.className = "legend-label";
      label.textContent = p.l;
      const count = document.createElement("span");
      count.className = "legend-count";
      count.textContent = "(" + p.v + ")";
      row.appendChild(swatch);
      row.appendChild(label);
      row.appendChild(count);
      if (p.drillable) {
        const item = document.createElement("div");
        item.setAttribute("role", "listitem");
        item.appendChild(row);
        el.appendChild(item);
      } else el.appendChild(row);
    });
  }

  // J-8 (D11) — text alternatives for the Overview charts. Each .chart-frame is an image named by its card's
  // heading and described by its caption (the ids are added here, so index.html's captions are untouched).
  // The three key charts get a "View data" table, built from their own traces.
  function wireChartAccessibility() {
    document.querySelectorAll("#overview .chart-frame").forEach(f => {
      const box = f.closest(".chart-card, .chart-carousel-slide");
      if (!box || !f.id) return;
      const h = box.querySelector("h3"), cap = box.querySelector(".chart-caption");
      if (h && !h.id) h.id = f.id + "-title";
      if (cap && !cap.id) cap.id = f.id + "-caption";
      f.setAttribute("role", "img");
      if (h) f.setAttribute("aria-labelledby", h.id);
      if (cap) f.setAttribute("aria-describedby", cap.id);
    });
    // J-9 (D13): under 600 px a carousel slide scrolls sideways (css/style.css); it then takes focus, so the
    // keyboard can scroll it too (the slides out of view are inert, so only the one shown is a stop)
    const narrow = window.matchMedia && window.matchMedia("(max-width: 600px)");
    const slideFocus = () => document.querySelectorAll("#overview .chart-carousel-slide").forEach(sl => {
      const h = sl.querySelector("h3");
      if (narrow && narrow.matches) {
        sl.tabIndex = 0; sl.setAttribute("role", "group");
        if (h && h.id) sl.setAttribute("aria-labelledby", h.id);
      } else ["tabindex", "role", "aria-labelledby"].forEach(at => sl.removeAttribute(at));
    });
    slideFocus();
    if (narrow && narrow.addEventListener) narrow.addEventListener("change", slideFocus);
    const share = (v, t) => t ? (100 * v / t).toFixed(1) + "%" : "";
    addViewData("chart-institution-types", ["Type", "Institutions#", "Share#"], t => {
      const sum = (t.values || []).reduce((a, b) => a + b, 0);
      return (t.labels || []).map((l, i) => [l, MD.fmtInt(t.values[i]), share(t.values[i], sum)]);
    }, document.querySelector("#overview .donut-legend-split"));
    const gold = ((getComputedStyle(document.documentElement).getPropertyValue("--gold").trim()) || "#F0B323").toLowerCase();
    addViewData("chart-top-degree", ["Correspondent", "Folders#", "Phipps"], t =>
      (t.y || []).map((y, i) => [y, MD.fmtInt(t.x[i]),
        String((t.marker && t.marker.color && t.marker.color[i]) || "").toLowerCase() === gold ? "Yes" : ""]).reverse());
    addViewData("chart-decade-timeline", ["Decade", "Correspondents#"], t =>
      (t.x || []).map((x, i) => [x, MD.fmtInt(t.y[i])]));
  }
  // A closed <details> ("View data") after the chart (or after `after`), holding a table of the first trace.
  // A column name ending in "#" is numeric (right-aligned).
  function addViewData(id, cols, rowsOf, after) {
    const gd = document.getElementById(id);
    if (!gd || !gd.data || !gd.data[0] || document.getElementById(id + "-data")) return;
    const head = document.getElementById(gd.getAttribute("aria-labelledby") || "");
    const num = cols.map(c => /#$/.test(c) ? "num" : null);
    const table = MD.el("table", { class: "chart-data-table" }, [
      MD.el("caption", { class: "visually-hidden", text: head ? head.textContent : "" }),
      MD.el("thead", {}, MD.el("tr", {}, cols.map((c, i) => MD.el("th", { scope: "col", class: num[i] || "", text: c.replace(/#$/, "") })))),
      MD.el("tbody", {}, rowsOf(gd.data[0]).map(r => MD.el("tr", {}, r.map((v, i) =>
        MD.el(i ? "td" : "th", { scope: i ? null : "row", class: num[i] || "", text: String(v) })))))
    ]);
    const det = MD.el("details", { class: "chart-data", id: id + "-data" }, [MD.el("summary", { text: "View data" }), table]);
    (after || gd).insertAdjacentElement("afterend", det);
  }

  // (PART 7.15.a's Chart 1b horizontal bar chart removed in PART 7.15.b — its
  // transparency function is served instead by expanding the main donut above
  // from top-8 to top-30 slices. Historical apply record: STAGE_PART7_15A_TAXONOMY.md.
  // Supersession codified: STAGE_PART7_15B_DONUT.md.)

  // After charts render, wire data-tooltip onto chart captions that
  // reference content.json keys via data-tooltip-key="<key>".
  function wireCaptionTooltips() {
    document.querySelectorAll("[data-tooltip-key]").forEach(el => {
      const key = el.dataset.tooltipKey;
      const t = MD.content && MD.content.tooltips && MD.content.tooltips[key];
      if (t) el.setAttribute("data-tooltip", t);
    });
  }

  // -------- Chart 2: correspondence by decade --------------------------- //
  function renderDecadeTimeline(data) {
    // PART 7.15.k — read --jhu at render time (mirrors 7.15.j pattern for
    // --gold, superseded). CSS palette changes propagate without a JS edit;
    // fallback keeps the chart safe if the property is unset.
    const navy = (getComputedStyle(document.documentElement)
                    .getPropertyValue('--jhu').trim()) || '#002D72';
    const buckets = new Map();
    let undated = 0;
    (data.allSeries || []).forEach(n => {
      if (n.node_type !== "INDIVIDUAL") return;
      if (n.superseded_by || n.not_a_person) return;   // PART 165
      const y = MD.toInt(n.date_start);
      if (y == null) { undated++; return; }
      const dec = Math.floor(y / 10) * 10;
      buckets.set(dec, (buckets.get(dec) || 0) + 1);
    });
    const decades = Array.from(buckets.keys()).sort((a, b) => a - b);
    if (!decades.length) return;
    const xs = [];
    for (let d = decades[0]; d <= decades[decades.length - 1]; d += 10) xs.push(d);
    const ys = xs.map(d => buckets.get(d) || 0);

    const trace = {
      type: "bar",
      x: xs.map(d => d + "s"),
      y: ys,
      marker: { color: navy },  // PART 7.15.k — was --gold (7.15.j); now --jhu (#002D72) for parity with card titles + header bg
      hovertemplate: "<b>%{x}</b><br>%{y} correspondents<extra></extra>"
    };
    const layout = Object.assign({}, PLOT_LAYOUT_BASE, {
      // PART 7.15.i — 320 → 720 for visual parity with the donut card
      // (7.15.h landed the donut at 720). Bars widen proportionally; decade
      // labels have the same horizontal room they had at 320.
      // PART 70 fix 2 — 720 → 480 for the carousel slide.
      // PART 73 — 480 → 720 restored now that this chart is back on a
      // vertical stack (new Overview tab), matching the PART 7.15.i
      // pre-carousel value.
      height: 720,
      margin: { t: 8, r: 16, b: 50, l: 50 },
      xaxis: {
        title: { text: "Decade of first folder", font: { size: 12 }, standoff: 10 },
        tickangle: -30, gridcolor: "#ece8e1"
      },
      yaxis: { title: { text: "Correspondents", font: { size: 12 } }, gridcolor: "#ece8e1" }
    });
    Plotly.newPlot("chart-decade-timeline", [trace], layout, PLOT_CONFIG);
  }

  // -------- Chart 3: top-10 by folder count (v5) ----------------------- //
  // PART 7.9: ranks Series I individuals by total_folders (correspondence
  // intensity). The network/edge model now exists (Stage C complete); this
  // chart intentionally retains the folder-count basis as the direct
  // intensity proxy. A true network-degree chart would be a separate addition.
  function renderTopDegree(data) {
    // PART 7.15.l — read --jhu + --gold at render time (mirrors 7.15.j/k
    // pattern). CSS palette changes propagate without a JS edit; fallbacks
    // keep the chart safe if either property is unset.
    const navy = (getComputedStyle(document.documentElement)
                    .getPropertyValue('--jhu').trim()) || '#002D72';
    const gold = (getComputedStyle(document.documentElement)
                    .getPropertyValue('--gold').trim()) || '#F0B323';
    const ranked = (data.allSeries || [])
      .filter(n => n.node_type === "INDIVIDUAL" && (n.total_folders || 0) > 0)
      .map(n => ({ id: n.unit, d: n.total_folders, n }))
      .sort((a, b) => b.d - a.d);
    const top = ranked.slice(0, 10).reverse();

    const labels = top.map(r => r.n.display_name);
    const colors = top.map(r => {
      // PART 7.15.l — was "#0e6b6b" (teal) / "#3a4a5a" (slate); now
      // --gold for trainee highlight + --jhu for non-trainee bars, so all
      // 3 Overview chart cards share the same navy/gold palette system.
      if ((r.n.tags && r.n.tags.trained_at_phipps)) return gold;
      return navy;
    });
    const types = top.map(r => r.n.role_category || "");

    const trace = {
      type: "bar",
      orientation: "h",
      x: top.map(r => r.d),
      y: labels,
      marker: { color: colors },
      customdata: types,
      hovertemplate: "<b>%{y}</b><br>%{customdata}<br>%{x} folders<extra></extra>"
    };
    const layout = Object.assign({}, PLOT_LAYOUT_BASE, {
      // PART 7.15.i — 320 → 720 for visual parity with the donut + Correspondence
      // cards (all 3 Overview chart cards now render at 720 chart area).
      // Horizontal bars grow thicker; 240 px left-margin name labels unchanged.
      // PART 7.15.m (probe c) — pad: 20 adds gap between the rightmost char
      // of each name label and the axis line / bar left edges. margin.l and
      // yaxis.automargin unchanged — automargin still handles overflow but
      // no longer leaves labels flush against the axis.
      // PART 67.a fix 4 — the axis title collided with the tick labels
      // ("Total degree" overlapping "30"). Plotly 2.35's `standoff` on an
      // xaxis title in a horizontal-bar layout does not honour the value
      // (verified live: standoff:16 + automargin:true still renders with
      // gapPx=0 between the tick baseline and the title top). Working
      // fallback: prepend "<br>" to the title text so Plotly's own text
      // layout gives us a full line-height gap above the label. Axis
      // title text corrected from "Total degree" to "Total folders" so
      // the axis matches the card heading "Top ten by folder count" and
      // the hover text ("%{x} folders").
      //
      // PART 69 fix 1 — margin.b was 70 as a floor for the two-line
      // title (empty line + "Total folders"). Actual content below the
      // plot area: tick labels ~15 px + <br> gap ~15 px + title text
      // ~15 px + a small tick-to-title buffer, and Plotly places the
      // title relative to the BOTTOM of the margin (not the top), so
      // trimming margin.b tightens the tick-to-title gap. Landed at 58
      // after live probing:
      //   margin.b = 70  ->  tick-to-title gap 14.10 px, ~25 px empty
      //                     band below the title (too much padding);
      //   margin.b = 48  ->  gap -2.5 px (title overlaps ticks);
      //   margin.b = 58  ->  gap ~4 px, no overlap, no wide band.
      // And margin.r bumped 24 -> 240 so the plot-area horizontal
      // gutters (240 left for name labels, 240 right) are symmetric —
      // plot area now sits centred in the chart-frame instead of
      // hugging the left name-label column. Name labels' automargin
      // still keeps them from clipping if a name grows longer than
      // 240 px.
      // PART 70 fix 2 — 720 → 500 for the carousel slide.
      // PART 73 — 500 → 720 restored now that this chart is back on a
      // vertical stack (new Overview tab), matching the PART 7.15.i
      // pre-carousel value. Ten bars in 720 - 8 - 58 = 654 px plot area
      // works out to ~65 px per row, which the pre-PART-66 layout
      // already validated as legible.
      height: 720,
      margin: { t: 8, r: 240, b: 58, l: 240, pad: 20 },
      xaxis: {
        title: { text: "<br>Total folders", font: { size: 12 } },
        gridcolor: "#ece8e1"
      },
      yaxis: { automargin: true }
    });
    Plotly.newPlot("chart-top-degree", [trace], layout, PLOT_CONFIG);
  }

  // -------- Stage B.1: Analytical Clusters grid ------------------------ //
  // 8 cluster cards on Overview. Replaces the Stage B Diaspora callout.
  // PART 7.15.r — International Psychiatry Founders cluster hard-deleted.
  // INTL_FOUNDER_ANCHORS_RAW / INTL_FOUNDER_DELETIONS / INTL_FOUNDER_ANCHORS
  // const + MD export removed. Historical anchor curation preserved in
  // frozen STAGE dossiers + CLAUDE.md 7.15.q codification section.

  // Compute a cluster definition list. Each entry is rendered as a card.
  // unit_set is a Set of unit IDs the cluster member rows. samples are
  // the top 3 names for the card preview.
  function buildClusters(data) {
    const indivs = (data.allSeries || []).filter(n => n.node_type === "INDIVIDUAL");

    // (a) Phipps Staff & Trainees (preliminary) — PART 7.15.r reindex: was (b);
    //     International Psychiatry Founders (was (a)) removed per PART 7.15.r
    //     editorial deletion. Cotton Network (originally (b)) removed per
    //     PART 7.15.p editorial deletion.
    // PART 3.x spot-check Correction 2+3 (2026-05-14): membership rule is
    // EXCLUSIVELY the Cohort Master roster (per researcher methodology
    // clarification). Sourced from meyer_cohort_master_roster_v5.json which
    // contains all 308 Cohort Master entries with v5 crosswalk metadata.
    // Each entry's v5_crosswalk field carries the tooltip data: matched v5
    // unit + display_name + folder count + dates, OR cohort_only:true for
    // figures not in v5 correspondence finding aid.
    const cohortRoster = (data.cohortRoster || []);
    // Defensive console diagnostic for spotcheck verification (PART 3.x
    // spot-check-4 — updated 2026-05-15): emit roster size at build-clusters
    // time so the user can verify in DevTools console that the Cohort
    // Master file loaded. PART 261: the expected count is the cohort master database's
    // (data/cohort_roster_from_master.json _meta.members: the master less Meyer and Hurd; PART 303, and Whitehorn).
    console.log("[PART 3.x Phipps cluster] Cohort Master roster size:",
                cohortRoster.length,
                "(expected " + ((((MD.cohortMaster || {})._meta) || {}).members || "?") + "; cohort-only:",
                cohortRoster.filter(c => c.cohort_only).length, ")");
    if (cohortRoster.length === 0) {
      console.warn("[PART 3.x Phipps cluster] WARNING: cohortRoster is empty. " +
                   "Check that data/meyer_cohort_master_roster_v5.json is loading correctly.");
    }
    const phipps = cohortRoster;  // the full Phipps cohort roster (PART 261: the master's cohort, roster file and additions)
    // (d) 2nd Generation Lineage — PART 189: the headline records of the SECONDGEN_meyer_people release, by their Series I
    // unit (data/cluster_additions.json, written by scripts/import_secondgen.py; js/app.js applyClusterAdditions). The v5
    // tag meyer_lineage_g2 (John Romano, I/3315, who is not in the release) is no longer read
    const g2 = indivs.filter(r => (r.tags && r.tags.clusters || []).includes("g2_lineage"));
    // (e) Problematic Figures — tier-graduated (Stage C-V-2).
    // PART 8 3.n r3 fix — persons only, but "persons" means human individuals
    // regardless of source pool: v5 INDIVIDUAL rows + EXT correspondents (routed
    // via match_unit_id per PART 4.6 keying) + KC keycontacts. Institutional
    // rows (II/*, III/*) are excluded via the `indivs` filter, which already
    // restricts allSeries to node_type === INDIVIDUAL. Before this fix, PF-tagged
    // EXT/KC persons (Wagner-Jauregg, Crampton, Wilson, Olson) were invisible
    // in the cluster — a visibility bug, not a design decision.
    const problematicIndivs = indivs.filter(r =>
      r.tags && r.tags.content_warning && r.tags.content_warning.length);
    const problematicExt = (data.extendedCorrespondents || [])
      .filter(e => e.tags && e.tags.content_warning && e.tags.content_warning.length)
      .map(e => ({ unit: e.match_unit_id || e.ext_id, tags: e.tags }));
    const problematicKc = (data.keycontacts || [])
      .filter(k => k.tags && k.tags.content_warning && k.tags.content_warning.length)
      .map(k => ({ unit: k.keycontact_id, tags: k.tags }));
    // Deduplicate by unit id in case EXT match_unit_id routes to an already-included person
    const problematicSeen = new Set();
    const problematic = [];
    for (const r of [...problematicIndivs, ...problematicExt, ...problematicKc]) {
      const who = MD.person ? MD.person.of(r.unit) : r.unit;     // PART 204: one person, counted once
      if (problematicSeen.has(who)) continue;
      problematicSeen.add(who);
      problematic.push(r);
    }
    // Tier counts for the breakdown row
    const tierCounts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    problematic.forEach(r => {
      const t = r.tags && r.tags.content_warning_severity;
      if (t && tierCounts[t] !== undefined) tierCounts[t]++;
    });
    // (f) Most Communications with Meyer — top 25 by total_folders
    const topComms = indivs.slice()
      .sort((a, b) => (b.total_folders || 0) - (a.total_folders || 0))
      .slice(0, 25);
    // (g) Most Extensively Documented Correspondents — top 30 by combined signal
    // Stage B.1.1 refinement: require wikipedia_url, and strip audit-trail
    // markers from the prose-length signal so rows aren't gamed by long
    // correction-trail notes (e.g., George H. Kent I/2070).
    const AUDIT_LINE_PREFIXES = [
      "[Stage A", "[Stage B", "[Stage C",
      "[Phase 2c session", "[Session"
    ];
    const AUDIT_LINE_CONTAINS = [
      "CORRECTION", "Bulk-triage", "PENDING_ROSTER_VERIFICATION",
      "Cleanup", "Removed per", "REVIEW_FOR_REMOVAL"
    ];
    const isAuditLine = line => {
      const t = line.trim();
      if (!t) return true; // drop blanks too
      if (AUDIT_LINE_PREFIXES.some(p => t.startsWith(p))) return true;
      if (AUDIT_LINE_CONTAINS.some(s => t.indexOf(s) !== -1)) return true;
      return false;
    };
    const substantiveLength = note => {
      if (!note) return 0;
      const lines = String(note).split("\n");
      const keep = lines.filter(l => !isAuditLine(l));
      return keep.join(" ").length;
    };
    const sigScore = r => {
      if (!r.wikipedia_url) return -1;  // exclude entirely
      let s = 0;
      s += 1;                                                       // has wiki
      if (r.archive_url) s += 1;                                    // has archive
      // substantive prose; PART 190: without a source line the override layer added (the note as v5 had it, js/app.js)
      s += Math.min(2, substantiveLength(r._hist_sig_note_v5 != null ? r._hist_sig_note_v5 : r.hist_sig_note) / 1000);
      return s;
    };
    // PART 7.9 — pool spans ALL source layers. Previously v5-only (`indivs`),
    // silently excluding the 127 KC + 2 EXT (Hoover, Perkins) Wikipedia-tagged
    // correspondents. They are now eligible. Metric unchanged (verification-
    // completeness: Wikipedia + archive + substantive notes), so thinly-
    // documented famous KC figures (Einstein, Wilson) are eligible but rank
    // below the top-30 by design — the card is relabelled to match the metric.
    // STAGE_PART7_9_DATA_QUALITY_AUDIT.md §2.2.
    const sigPool = [
      ...indivs,
      ...((data.keycontacts || []).map(k => ({
        unit: k.keycontact_id, display_name: MD.splitKeycontactName(k.name).name,   // PART 104
        wikipedia_url: k.wikipedia_url, archive_url: k.archive_url,
        hist_sig_note: k.historical_significance_basis || ""
      }))),
      ...((data.extendedCorrespondents || []).map(e => ({
        unit: e.ext_id, display_name: e.display_name,
        wikipedia_url: e.wikipedia_url, archive_url: "", hist_sig_note: ""
      })))
    ];
    const sigRanked = sigPool.slice()
      .map(r => ({ r, s: sigScore(r) }))
      .filter(x => x.s >= 0)
      .sort((a, b) => b.s - a.s);
    const topSig = sigRanked.slice(0, 30).map(x => x.r);
    // PART 295 (list 1 #24, K-6) — the About tab's figures for this card (js/app.js computeStrataCounts)
    MD.sigRanking = { eligible: sigRanked.length, score30: sigRanked.length >= 30 ? sigRanked[29].s : null,
                      rank: u => sigRanked.findIndex(x => x.r.unit === u) + 1 };

    // PART 190 — the clusters data/cluster_additions.json adds go directly after Psychologists (the researcher's ruling):
    // Psychical Research, then Heterodox Movements
    const added = addedClusterDefs(data);
    return [
      {
        // PART 4.3 Section 4 (2026-05-16) — Nobel Laureates Overview card.
        // 14 cluster members (12 v5 + 2 EXT from PART 4.1 Phase 2):
        //   - physiology_or_medicine (9): Cajal, Carrel, Collip, Minot,
        //     Morgan, Pavlov, Sherrington, Whipple + Wagner-Jauregg (EXT)
        //   - peace (3): Addams, Hull, Jones
        //   - physics (2): Millikan + Einstein (EXT)
        // members_set includes both v5 unit IDs AND EXT/* identifiers so
        // "View all in Individuals →" surfaces all 14 (drill-in matches
        // row.unit which is v5 unit OR EXT/* for extended correspondents).
        // Sample names rotate among historically iconic figures.
        key: "nobel_laureates",
        title: "Nobel Laureates",
        members: 14,
        // PART 4.6 fix — EXT/1051 (Einstein) has match_unit_id=KC_100;
        // the Individuals tab renders Einstein under unit=KC_100 (Inferred
        // keycontact row), so the cluster filter needs KC_100 in its set
        // to surface that row. EXT/0626 (Wagner-Jauregg) has no match
        // (match_unit_id=null) → renders as EXT row under its ext_id.
        members_set: new Set([
          "I/581","I/622","I/734","I/2713","I/2766","I/3029","I/3524","I/4016",
          "I/21","I/1828","I/1973","I/2706",
          "EXT/0626","KC_100"
        ]),
        description: "Meyer-network figures who received a Nobel Prize at any date (pipeline-effect criterion). 14 members: 9 in Physiology/Medicine (Cajal 1906, Carrel 1912, Collip 1923 boundary, Pavlov 1904, Sherrington 1932, Morgan 1933, Minot + Whipple 1934, Wagner-Jauregg 1927 — Wagner-Jauregg surfaced via PART 4.1 Phase 2 RTF re-parse through Kalinowsky/Kirschbaum/Moore enclosures); 3 in Peace (Addams 1931, Hull 1945, Jones 1947 AFSC boundary); 2 in Physics (Millikan 1923, Einstein 1921 — Einstein also surfaced via Phase 2 expanded sweep). Multi-cluster: Addams (peace + progressive_reform), Einstein (physics + refugee_scholars / berlin_emigres).",
        // Sample: prefer iconic figures
        sample_units: ["I/3029","I/21","EXT/1051"],  // Pavlov, Addams, Einstein
        nobelStats: { p_or_m: "physiology_or_medicine", peace: "peace", physics: "physics" },
      },
      {
        key: "phipps_cohort",
        title: "Phipps Staff & Trainees",
        // PART 3.x spot-check Correction 2+3: full Cohort Master roster as source.
        members: phipps.length,  // every Phipps cohort member (PART 261: the master's; PART 303: 327, Whitehorn out)
        // PART 3.x spot-check-4 (2026-05-15): members_set includes BOTH
        // v5 unit IDs (for v5-matched cohort members) AND COHORT/<pid>
        // identifiers (for cohort-only members rendered as third stratum
        // in Individuals tab). The Individuals tab's clusterUnits filter
        // matches against `row.unit`, which is either a v5 unit ID or a
        // synthetic "COHORT/<pid>" identifier — both forms are present
        // in members_set, so "View all in Individuals →" drills into all
        // 317 cohort members (254 v5-matched + 63 cohort-only).
        members_set: new Set([
          ...phipps.filter(c => c.v5_crosswalk && c.v5_crosswalk.unit && !c.v5_crosswalk.synthetic_row)
                   .map(c => c.v5_crosswalk.unit),
          ...phipps.filter(c => c.cohort_only)
                   .map(c => "COHORT/" + c.cohort_pid)
        ]),
        description: "The Phipps Staff & Trainees cluster is sourced EXCLUSIVELY from the canonical Phipps Cohort/Roster (Cohort Master Sheets) — 308 confirmed cohort members 1913-1941. Each entry carries a crosswalk to its v5 correspondence presence: most members also have a v5 Series I row with documented Meyer correspondence (folder count + dates); ~51 are 'cohort-only' figures whose Meyer correspondence is not in the finding aid (e.g., Justin Adler, Robert O. Jones). The cluster sample below shows v5-matched cohort members; hover a name to see their v5 correspondence metadata. Click 'View all in Individuals' to filter the Individuals tab to v5-matched cohort members.",
        // sample_units intentionally empty — the previous
        //   phipps.filter(c => c.v5_crosswalk...).slice(0, 3).map(unit)
        // yielded cohortRoster alphabetical order (Allen 10 / Androp 2 /
        // Anthonisen 8), not an editorial pick. Empty array falls through
        // to the standard tail sort (folder count DESC, lastname ASC),
        // matching the problematic_figures fix.
        sample_units: [],
        // PART 3.x Correction 3 — crosswalk metadata for hover tooltips
        cohortCrosswalk: phipps,  // full 308 entries for tooltip lookup
        cohortStats: {          // PART 204: people (rosterHasOwnRecord), not crosswalk links
          total: phipps.length,
          withV5: phipps.filter(rosterHasOwnRecord).length,
          cohortOnly: phipps.filter(c => !rosterHasOwnRecord(c)).length
        }
      },
      {
        key: "top_communications",
        title: "Most Communications with Meyer",
        members: topComms.length,
        members_set: new Set(topComms.map(r => r.unit)),
        description: "Top 25 Series I correspondents by Total Folders count — the figures with the most extensive documented correspondence across Meyer's career.",
        sample_units: topComms.slice(0, 3).map(r => r.unit)
      },
      // ==================================================================
      // PART 5.11 (2026-05-17) — Scientific Luminaries cluster (fifth
      // PART 5 domain-eminence + 13th thematic Tier 2 + 17th Overview
      // card). 33 v5 + 7 KC + 1 EXT-extension (Einstein TRI-CLUSTER) =
      // 41 records across 7 sub-categories per Q9 revised schema.
      // Corrections applied:
      // - PART 5.11.a: Jacques Loeb I/2395 restored to
      //   physiology_neuroscience after operational-ambiguity drop
      // - PART 5.12.a: Alexis Carrel I/622 restored to
      //   physiology_neuroscience after PART 5.11 Q1 apply-miss
      //   surfaced by PART 5.12 discovery rule #4 internal
      //   consistency check; AND John J. Abel I/4 added to
      //   chemistry_biochemistry per PART 5.12 Q11 routing (Med Lum
      //   discovery surfaced him as boundary; researcher routed to
      //   Sci Lum on biochemistry-primary grounds).
      // See STAGE_PART5_SCIENTIFIC_LUMINARIES_SWEEP.md PART 5.11.a +
      // PART 5.12.a appendices.
      // (physiology + neuroscience merged → physiology_neuroscience).
      //
      // Three analytical findings: (1) Rockefeller Institute physiology
      // concentration (Meltzer charter 1904 + Loeb + Levy + Cole); (2)
      // Harvard Medical School physiology lineage (Bowditch → Cannon →
      // Parker three generations); (3) JHU founding-generation basic
      // science (Pearl + Howell + Mall + Jones + Remsen KC).
      //
      // Anchors per Q10: Einstein (EXT/1051 — physics_astronomy + TRI-
      // CLUSTER showcase) + Cannon (I/603 — physiology_neuroscience +
      // Harvard lineage) + Morgan (I/2766 — genetics_evolution_embryology
      // + Nobel). All PF-clean per PART 5.7 PF-deferred sample rotation
      // standing rule (list expanded 12 → 17 per Q3-5 + Q7: + Pearl,
      // Crampton, Keith, Hooton [not in data], Hrdlička).
      //
      // Multi-cluster heavy: Einstein TRI-CLUSTER (Nobel + Refugee +
      // Sci Lum); 6 Nobel laureates dual-cluster (Millikan, Collip,
      // Pavlov, Cajal, Sherrington, Morgan); Pearl HEXA-CLUSTER (6);
      // M. Vogt 7-CLUSTER (7); Conant DUAL (Politicians + Sci Lum);
      // Mall + Howell (jhu_founding_generation + Sci Lum). Carrel
      // disposition per Q1: INCLUDED in Sci Lum despite Medical
      // Luminaries boundary case — researcher overruled the staging
      // proposal. Defer Whipple/Minot to future PART 5.12 Medical
      // Luminaries.
      // ==================================================================
      {
        key: "scientific_luminaries",
        title: "Scientific Luminaries",
        members: (function() {
          const v5 = (data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("scientific_luminaries"))
            .map(n => n.unit);
          const ext = (data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("scientific_luminaries"))
            .map(e => e.match_unit_id || e.ext_id);
          const kc = (data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("scientific_luminaries"))
            .map(k => k.keycontact_id);
          return new Set([...v5, ...ext, ...kc]).size;
        })(),
        members_set: new Set([
          ...(data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("scientific_luminaries"))
            .map(n => n.unit),
          ...(data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("scientific_luminaries"))
            .map(e => e.match_unit_id || e.ext_id),
          ...(data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("scientific_luminaries"))
            .map(k => k.keycontact_id),
        ]),
        description: "Meyer-network figures whose primary professional identity is non-clinical natural science — physicists, chemists, biostatisticians, physiologists, neuroscientists, geneticists, evolutionary biologists, embryologists, zoologists, entomologists, botanists, physical anthropologists. 38 records / 38 unique persons across 7 sub-categories (Q9 merged physiology + neuroscience). Three dissertation-quality analytical findings: (1) Rockefeller Institute physiology concentration (Meltzer charter member 1904 + Loeb mechanistic biology + supporting Rockefeller network); (2) Harvard Medical School physiology lineage Bowditch → Cannon → Parker (three generations of HMS physiology / neuroethology); (3) JHU founding-generation basic science (Pearl SHPH biostatistics + Howell physiology + Mall anatomy + Jones chemistry + Remsen KC chemistry). Carrel INCLUDED per Q1 disposition (basic-science vascular suture / tissue culture); Whipple + Minot deferred to future PART 5.12 Medical Luminaries cluster. Largest Nobel-cluster overlap to date: 6 figures dual-cluster (Millikan + Collip + Pavlov + Cajal + Sherrington + Morgan); Einstein TRI-CLUSTER (nobel + refugee + sci_lum). PART 5.11 PF-deferred standing rule expanded 12 → 17 (+ Pearl Q3 + Crampton Q4 + Keith Q5 + Hooton + Hrdlička Q7).",
        // Anchors per PART 5.11 Q10 researcher decision (all PF-clean):
        // Einstein (EXT/1051 — physics_astronomy + TRI-CLUSTER showcase),
        // Cannon (I/603 — physiology_neuroscience + Harvard Bowditch→
        // Cannon→Parker lineage anchor), Morgan (I/2766 — genetics_
        // evolution_embryology + Nobel).
        sample_units: ["EXT/1051", "I/603", "I/2766"],
        scientificLuminariesStats: {
          physics_astronomy: "physics_astronomy", chemistry_biochemistry: "chemistry_biochemistry",
          mathematics_biostatistics: "mathematics_biostatistics", physiology_neuroscience: "physiology_neuroscience",
          genetics_evolution_embryology: "genetics_evolution_embryology", physical_anthropology: "physical_anthropology",
          zoology_entomology_botany: "zoology_entomology_botany",
        },
      },
      // ==================================================================
      // PART 5.13 (2026-05-18) — Medical Luminaries cluster (sixth PART 5
      // domain-eminence + 14th thematic Tier 2 + 18th Overview card).
      // LARGEST cluster yet at 67 records (surpasses Psychologists 62).
      // 47 v5 + 6 KC + 14 EXT = 67 unique persons. 7 sub-categories per
      // Q8 (with catchall composition inspection — see PART 5.13 Apply
      // Notes appendix in STAGE_PART5_MEDICAL_LUMINARIES_SWEEP.md).
      //
      // Three analytical findings: (1) JHU clinical nexus densest single-
      // institution sub-grouping (15 v5 jhu_founding_generation dual-
      // tagged per Q4); (2) Halsted surgical lineage (Halsted → Cushing
      // → H.H. Young + Bloodgood + Finney + Spurling KC); (3) Cosmopolitan
      // Clinical Club (II/213) as JHU clinical-research bridge to Mayo +
      // Stanford peers (Austrian + Bloomfield EXTs co-occur).
      //
      // Anchors per Q13: Osler (I/2963, clinical_internal_medicine) +
      // Welch (I/3988, pathology) + Cushing (I/815, surgery_neurosurgery)
      // — JHU Big Three; distinct sub-cats; all PF-clean per Standing
      // Rule 6 (PF list expanded 17 → 18 with Abraham Flexner this apply).
      //
      // Multi-cluster heavy: Hurd I/1846 = 5-CLUSTER (jhu_founding_generation
      // + JHU-pre-1900 + JHU-Big-Four-era + apa_presidents + medical_luminaries);
      // Whipple + Minot DUAL with nobel_laureates; Wilbur EXT/0993 DUAL
      // with politicians per Conant precedent (Q9); Blue KC_252 DUAL with
      // politicians (Q4).
      //
      // Q1 (Carrel apply-miss): RESOLVED via PART 5.12.a — Carrel Sci Lum,
      // NOT Med Lum (Q1 design preserved); Carrel does NOT receive Med
      // Lum tag.
      // Q3 (Simon Flexner): Med Lum pathology ONLY (not also Sci Lum).
      // Q5 (Phipps staff) + Q6 (MHM figures): NO Med Lum dual-tag for
      // phipps_staff_trainees or mental_hygiene_movement figures.
      // Q10 (Goodnow): EXCLUDED — political-scientist primary identity;
      // future Political Scientists cluster.
      //
      // Dean Lewis I/2349 DEFERRED per Standing Rule 2 strict-ID failure
      // (no Wikipedia, no claim_to_fame, no hist_sig_note, no legacy
      // cluster). Routed to MEDICAL_LUMINARIES_DEFERRED for future
      // researcher verification.
      // ==================================================================
      {
        key: "medical_luminaries",
        title: "Medical Luminaries",
        members: (function() {
          const v5 = (data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("medical_luminaries"))
            .map(n => n.unit);
          const ext = (data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("medical_luminaries"))
            .map(e => e.match_unit_id || e.ext_id);
          const kc = (data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("medical_luminaries"))
            .map(k => k.keycontact_id);
          return new Set([...v5, ...ext, ...kc]).size;
        })(),
        members_set: new Set([
          ...(data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("medical_luminaries"))
            .map(n => n.unit),
          ...(data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("medical_luminaries"))
            .map(e => e.match_unit_id || e.ext_id),
          ...(data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("medical_luminaries"))
            .map(k => k.keycontact_id),
        ]),
        description: "Meyer-network figures whose primary professional identity is clinical medicine, hospital medicine, medical education reform, surgical innovation, public health practice, or institutional medicine — distinct from basic-science contributions (now in scientific_luminaries per PART 5.11). LARGEST cluster surfaced to date at 67 unique persons across 7 sub-categories (47 v5 + 6 KC + 14 EXT). Structural finding: Meyer's Phipps directorship sat inside the JHU School of Medicine + Hospital complex, making the clinical-medicine establishment the densest single-institution sub-grouping (15 v5 jhu_founding_generation members dual-tagged Med Lum per Q4). Three analytical findings: (1) JHU clinical nexus density; (2) Halsted-Cushing surgical lineage (Halsted → Cushing → H.H. Young + Bloodgood + Finney; KC_214 Spurling extends via Cushing trainee → U Louisville neurosurgery); (3) Cosmopolitan Clinical Club (II/213) as JHU clinical-research institutional bridge to Mayo + Stanford peers (Austrian + Bloomfield EXTs RTF-verified co-occurring at the Club). Whipple + Minot (1934 Nobel pernicious anemia) dual-cluster nobel_laureates + Med Lum per Q2 Path B. Simon Flexner Med Lum pathology only per Q3 (NOT Sci Lum — tagged by research output, not RU directorship role). Wilbur EXT/0993 dual-cluster politicians + Med Lum per Q9 + Conant precedent. Blue KC_252 dual-cluster politicians + Med Lum per Q4 (Surgeon General + AMA president). 14 EXTs RTF-verified per Standing Rule 4 PART 5.13 prerequisites batch (15/15 PASS; Goodnow EXT/0483 excluded Q10 despite PASS). Abraham Flexner added to PF-deferred list (17 → 18) per Flexner Report 1910 disproportionate closure of Black medical schools. Dean Lewis I/2349 deferred per Standing Rule 2 strict-ID. Hurd I/1846 = 5-CLUSTER (densest multi-cluster figure in Med Lum apply).",
        // Anchors per PART 5.13 Q13 researcher decision (all PF-clean
        // per Standing Rule 6; distinct sub-cats; all JHU Big Four):
        // Osler (I/2963, clinical_internal_medicine) + Welch (I/3988,
        // pathology) + Cushing (I/815, surgery_neurosurgery)
        sample_units: ["I/2963", "I/3988", "I/815"],
        medicalLuminariesStats: {
          clinical_internal_medicine: "clinical_internal_medicine", surgery_neurosurgery: "surgery_neurosurgery",
          pathology: "pathology", pediatrics_obs_gyn: "pediatrics_obs_gyn",
          neurology: "neurology", public_health_epidemiology: "public_health_epidemiology",
          medical_education_administration: "medical_education_administration",
        },
      },
      // ==================================================================
      // PART 4.4 Section B.5 (2026-05-16) — Overview cards for 4 PART 3.x
      // Tier-2 clusters previously only filterable via Individuals tab tags.
      // Researcher authorized expansion now that Nobel Laureates set the
      // Overview-card precedent for PART 3.x clusters. Pattern parallels
      // Nobel card: members count + 3 sample names + (optional) sub-cat
      // stats line + drill-in link.
      // ==================================================================
      {
        key: "mental_hygiene_movement",
        title: "Mental Hygiene Movement",
        // PART 4.5 — members count now sourced from members_set.size so EXT
        // additions via EXTENDED_CORRESPONDENT_CLUSTER_OVERRIDES are reflected
        // automatically. Pattern extended to include EXT records with matching
        // cluster tag (parallel to Nobel card's explicit EXT inclusion).
        members: (function() {
          const v5 = (data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("mental_hygiene_movement"))
            .map(n => n.unit);
          // PART 4.6 fix — EXT records with match_unit_id (existing_kc_match
          // or existing_v5_match*) render under their matched unit, not under
          // their ext_id. Use match_unit_id when set so cluster filter finds
          // the actual rendered row.
          const ext = (data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("mental_hygiene_movement"))
            .map(e => e.match_unit_id || e.ext_id);
          return new Set([...v5, ...ext]).size;
        })(),
        members_set: new Set([
          ...(data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("mental_hygiene_movement"))
            .map(n => n.unit),
          ...(data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("mental_hygiene_movement"))
            .map(e => e.match_unit_id || e.ext_id),
        ]),
        description: "Figures who built and operated the mental hygiene movement (NCMH/CNCMH/state-society apparatus) across the 1908-1952 window. Anchors: Clifford W. Beers (NCMH co-founder 1909), Thomas W. Salmon (first NCMH medical director), Adolf Meyer himself (NCMH co-founder), plus state-society leaders + Phipps-trained MHM cohort. Captures the dissertation's 'diffusion mechanism' for Meyerian thought.",
        sample_units: ["SYNTH/Beers_KC_028", "I/3386", "I/1710"],  // Beers, Salmon, Hincks
        mhmStats: {
          ncmh_founders: "ncmh_founders_us_leadership", child_guidance: "child_guidance_movement", international: "international_mental_hygiene",
          state_apparatus: "us_state_mental_hygiene_apparatus", phipps_cohort: "phipps_trained_mhm_cohort", cncmh: "cncmh_canadian_mental_hygiene",
        },
      },
      {
        key: "progressive_reform",
        title: "Progressive Reform",
        members: (function() {
          const v5 = (data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("progressive_reform"))
            .map(n => n.unit);
          const ext = (data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("progressive_reform"))
            .map(e => e.match_unit_id || e.ext_id);
          return new Set([...v5, ...ext]).size;
        })(),
        members_set: new Set([
          ...(data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("progressive_reform"))
            .map(n => n.unit),
          ...(data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("progressive_reform"))
            .map(e => e.match_unit_id || e.ext_id),
        ]),
        description: "Federal public health psychiatry, veterans administration, US Children's Bureau / Sheppard-Towner, American Social Hygiene, forensic psychiatry, Hull House settlement circle, juvenile justice, prison reform, progressive education, industrial hygiene, birth control / Planned Parenthood, social work pioneers — the broader reform-medicine apparatus 1890-1955 that intersected with Meyer's network. Anchors: Jane Addams (Hull House; Nobel Peace 1931), Margaret Sanger (Planned Parenthood), Julia Lathrop (US Children's Bureau).",
        sample_units: ["I/21", "I/3394", "I/2269"],  // Addams, Sanger, Lathrop
        prStats: {
          va: "veterans_administration", prog_ed: "progressive_education_reform", federal_pub_health: "federal_public_health_psychiatry", social_hygiene: "american_social_hygiene_association",
          hull_house: "hull_house_settlement_circle", pf_intersection: "pf_intersection",
        },
      },
      {
        key: "refugee_scholars",
        title: "Immigrant & Refugee Scholars",
        members: (function() {
          const v5 = (data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("refugee_scholars"))
            .map(n => n.unit);
          const ext = (data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("refugee_scholars"))
            .map(e => e.match_unit_id || e.ext_id);
          return new Set([...v5, ...ext]).size;
        })(),
        members_set: new Set([
          ...(data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("refugee_scholars"))
            .map(n => n.unit),
          ...(data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("refugee_scholars"))
            .map(e => e.match_unit_id || e.ext_id),
        ]),
        description: "European origin intellectuals in Meyer's network who emigrated from continental Europe or the British Isles to another country during the late nineteenth or twentieth century. Includes both political refugees fleeing the Russian Revolution wave 1917 to 1922, the Nazi rise 1933 to 1945, and the Spanish Civil War 1936 to 1939, and voluntary or professional emigrants who moved for career opportunity, academic invitation, or family reasons. Sub-categories organize by country or region of origin. Captures Meyer's network as a receiving node for European scientific, psychiatric, and psychoanalytic emigration across multiple decades and pathways.",
        sample_units: ["I/22", "I/3422", "I/4001"],  // Alfred Adler, Paul Schilder, Max Wertheimer
        refugeeStats: {
          vienna_circle: "vienna_circle", berlin_emigres: "berlin_emigres", german_emigres: "german_emigres",
          russian_emigres: "russian_emigres", austrian_emigres: "austrian_emigres", hungarian_emigres: "hungarian_emigres",
          swiss_emigres: "swiss_emigres", spanish_emigres: "spanish_emigres",
        },
      },
      {
        key: "apa_presidents",
        title: "APA Presidents",
        members: (function() {
          const v5 = (data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("apa_presidents"))
            .map(n => n.unit);
          const ext = (data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("apa_presidents"))
            .map(e => e.match_unit_id || e.ext_id);
          return new Set([...v5, ...ext]).size;
        })(),
        members_set: new Set([
          ...(data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("apa_presidents"))
            .map(n => n.unit),
          ...(data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("apa_presidents"))
            .map(e => e.match_unit_id || e.ext_id),
        ]),
        description: "Figures who appear in v5 (Meyer's correspondence network) AND who served as President of the American Psychiatric Association at any term date. 38 members spanning 1894-95 (Cowles) through 1969-70 (Waggoner). Sub-categories: Meyer Himself (1), Predecessors (13), Contemporaries (10), Trainees (4), Post-Meyer (10). Demonstrates Meyer's network as a multi-generational pipeline for American psychiatric leadership across decades.",
        sample_units: ["I/2669", "I/4025", "I/4026"],  // Meyer, William Alanson White, Whitehorn
        apaStats: {
          predecessors: "predecessors", contemporaries: "contemporaries", trainees: "trainees",
          post_meyer: "post_meyer", meyer_himself: "meyer_himself",
        },
      },
      // ==================================================================
      // PART 5.2 (2026-05-17) — Politicians cluster (first PART 5
      // domain-eminence). 30 records / 29 unique persons across 10
      // sub-categories. Multi-cluster preserved for Hull (Nobel),
      // Keppel (Carnegie/Columbia), Lathrop (MHM + PR), Marburg
      // (Baltimore civic / League), Chisholm (WHO / Canadian Psychiatry).
      // Card uses v5 + KC + EXT layers via members_set construction
      // (mirrors PART 4.6 EXT keying rule). First card needing KC layer.
      // ==================================================================
      {
        key: "politicians",
        title: "Politicians",
        members: (function() {
          const v5 = (data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("politicians"))
            .map(n => n.unit);
          const ext = (data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("politicians"))
            .map(e => e.match_unit_id || e.ext_id);
          const kc = (data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("politicians"))
            .map(k => k.keycontact_id);
          return new Set([...v5, ...ext, ...kc]).size;
        })(),
        members_set: new Set([
          ...(data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("politicians"))
            .map(n => n.unit),
          ...(data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("politicians"))
            .map(e => e.match_unit_id || e.ext_id),
          ...(data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("politicians"))
            .map(k => k.keycontact_id),
        ]),
        description: "Meyer-network figures who held elected office or substantive political appointment in national, state, or municipal government. Captures the political reach of Meyer's network — the moments where progressive-era and New Deal reform institutions converged with American political power. 30 records / 29 unique persons across 10 sub-categories spanning 1893 (Altgeld IL Gov) through 1957 (Conant Ambassador to West Germany). Multi-cluster: Hull (Nobel), Keppel (Carnegie/Columbia), Lathrop (MHM + Progressive Reform), Marburg (Baltimore Civic / League of Nations), Chisholm (WHO / Canadian Psychiatry). PART 5.3 correction: EXT/2417 corrected to Lou Henry Hoover (de-tagged from Politicians). PART 5.3.c addition: Frances Perkins (EXT/2700) — 1st woman in US Cabinet — added via missed-extraction recovery from III/128 Folder 6.",
        // Sample anchors (PART 5.7.a PF-rotation fix): replaced KC_251
        // Wilson (PF-deferred for re-segregation of federal civil service)
        // with KC_062 Bonaparte (US Sec Navy 1905-06 + US Attorney General
        // 1906-09 under TR; founded Bureau of Investigation predecessor to
        // FBI; non-PF). New default: Bonaparte (US Cabinet, TR-era) +
        // Lathrop (Children's Bureau / women's progressive network) +
        // King (Canada PM). Maintains geographic + gender + sub-category
        // breadth (cabinet + sub-cabinet + foreign-head). PART 5.3.c —
        // Perkins (EXT/2700) eligible to rotate as a fourth anchor.
        sample_units: ["KC_062", "I/2269", "I/2105"],
        politiciansStats: {
          us_presidents: "us_presidents", us_cabinet: "us_cabinet", us_sub_cabinet: "us_sub_cabinet",
          us_childrens_bureau_directors: "us_childrens_bureau_directors", us_congress: "us_congress",
          state_governors: "state_governors", state_sub_cabinet: "state_sub_cabinet", major_city_sub_cabinet: "major_city_sub_cabinet",
          us_ambassadors: "us_ambassadors", foreign_heads_of_state_ministers: "foreign_heads_of_state_ministers",
        },
      },
      // ==================================================================
      // PART 5.5 (2026-05-17) — Legal Scholars / Judges cluster (second
      // PART 5 domain-eminence). 18 records / 18 unique persons across 5
      // sub-categories. Multi-cluster preserved for Bernard Glueck
      // (forensic_psychiatry_boundary; existing MHM + PR + forensic-
      // psychiatry-foundational), Kirchwey (law_school_deans_faculty;
      // existing prison-reform + american-criminology + PR), Schroeder
      // (legal_reform_advocates; existing free-speech-movement + libertarianism).
      // 3-layer members_set construction with KC layer (Wigmore, Ulman,
      // Soper, Olson are KC entries) + EXT layer (Bruce, Anderson, Wickersham,
      // Keedy, Gault).
      // ==================================================================
      {
        key: "legal_scholars_judges",
        title: "Legal Scholars / Judges",
        members: (function() {
          const v5 = (data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("legal_scholars_judges"))
            .map(n => n.unit);
          const ext = (data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("legal_scholars_judges"))
            .map(e => e.match_unit_id || e.ext_id);
          const kc = (data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("legal_scholars_judges"))
            .map(k => k.keycontact_id);
          return new Set([...v5, ...ext, ...kc]).size;
        })(),
        members_set: new Set([
          ...(data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("legal_scholars_judges"))
            .map(n => n.unit),
          ...(data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("legal_scholars_judges"))
            .map(e => e.match_unit_id || e.ext_id),
          ...(data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("legal_scholars_judges"))
            .map(k => k.keycontact_id),
        ]),
        description: "Meyer-network figures who held substantive judicial appointment (federal, state, international tribunal) OR were legal scholars / law-school faculty / legal-reform advocates with documented Meyer correspondence. 18 records / 18 unique persons across 5 sub-categories. Structural finding: elite federal judiciary of Meyer's era (Frankfurter, Brandeis, Hand, Cardozo, Holmes Jr.) is ABSENT — Meyer's network reached legal scholarship only via the criminal-law / juvenile-justice / prison-reform / mental-hygiene boundary domain. American Institute of Criminal Law and Criminology (III/55) is the dominant structural hub. Multi-cluster: Bernard Glueck Sr. (forensic_psychiatry_boundary), Kirchwey (Columbia Law / Sing Sing warden), Schroeder (ACLU precursor).",
        // Sample anchors: famous scholar (Pound, Harvard Law Dean), reform
        // advocate (Wickersham, ex-US AG + commission chair), boundary
        // figure (B. Glueck, prison-psychiatric clinic founder).
        sample_units: ["I/3131", "EXT/1888", "I/1375"],
        legalScholarsStats: {
          federal_judges: "federal_judges", state_judges: "state_judges",
          law_school_deans_faculty: "law_school_deans_faculty", legal_reform_advocates: "legal_reform_advocates",
          forensic_psychiatry_boundary: "forensic_psychiatry_boundary",
        },
      },
      // ==================================================================
      // PART 5.7 (2026-05-17) — Cultural Figures cluster (third PART 5
      // domain-eminence). 22 records / 22 unique persons across 9 sub-
      // categories. 12 multi-cluster figures preserved (Deutsch, Parker,
      // Prinzhorn, Morgenthaler, Zugsmith, Schmalhausen, Korzybski-Edgerly,
      // Rosenshine, Murayama, R. Nijinsky, Atterbury, M. Moore).
      // 3-layer members_set construction (v5 + KC + EXT).
      //
      // Anchor samples: Mencken (I/2653) + Stein (I/3670) + Prinzhorn
      // (I/3149) per PART 5.6 researcher decision — Baltimore literary
      // axis + psychiatric-art curatorial finding. PF-clean per NEW PART
      // 5.7 PF-deferred sample rotation standing rule (excludes Pound,
      // Parker — both deferred PF flags).
      // ==================================================================
      {
        key: "cultural_figures",
        title: "Cultural Figures",
        members: (function() {
          const v5 = (data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("cultural_figures"))
            .map(n => n.unit);
          const ext = (data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("cultural_figures"))
            .map(e => e.match_unit_id || e.ext_id);
          const kc = (data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("cultural_figures"))
            .map(k => k.keycontact_id);
          return new Set([...v5, ...ext, ...kc]).size;
        })(),
        members_set: new Set([
          ...(data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("cultural_figures"))
            .map(n => n.unit),
          ...(data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("cultural_figures"))
            .map(e => e.match_unit_id || e.ext_id),
          ...(data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("cultural_figures"))
            .map(k => k.keycontact_id),
        ]),
        description: "Meyer-network figures whose primary professional identity is cultural production — poets, novelists, essayists, playwrights, visual artists, dance/performing-arts biographers, film producers, architects, and psychiatric-art curatorial pioneers. 22 records / 22 unique persons across 9 sub-categories. Three analytical findings: Baltimore literary axis (Mencken + Stein); psychiatric-art curatorial pioneers (Prinzhorn Heidelberg + Morgenthaler Bern → interwar avant-garde influence Breton/Ernst/Kubin/Dubuffet); psychiatrist-poet dual identities (M. Moore + Peterson). Ezra Pound bridge via St. Elizabeths attorney-correspondence 1945. PART 5.6 verification: Mann excluded pending biographical confirmation. PART 5.7 PF-deferred sample rotation standing rule excludes Pound + Parker from default anchors.",
        // Anchor samples (PART 5.6 researcher decision; PF-clean per
        // PART 5.7 standing rule):
        // Mencken (I/2653, Baltimore literary anchor) +
        // Stein (I/3670, Baltimore literary anchor) +
        // Prinzhorn (I/3149, psychiatric-art curatorial finding showcase)
        sample_units: ["I/2653", "I/3670", "I/3149"],
        // PART 5.7.a — novelists_fiction_writers 3 → 4 (Schneersohn added
        // via V5_FIELD_OVERRIDES verification — Russian-Jewish Yiddish
        // novelist multi-cluster with refugee_scholars). Cluster total: 23.
        culturalFiguresStats: {
          poets: "poets", novelists_fiction_writers: "novelists_fiction_writers",
          essayists_cultural_critics: "essayists_cultural_critics", playwrights_theater: "playwrights_theater",
          visual_artists: "visual_artists", dance_performing_arts: "dance_performing_arts",
          film: "film", architecture: "architecture",
          psychiatric_art_curatorial_boundary: "psychiatric_art_curatorial_boundary",
        },
      },
      // ==================================================================
      // PART 5.9 (2026-05-18) — Psychologists cluster (fourth PART 5
      // domain-eminence + LARGEST cluster yet at 62 records). 8 sub-
      // categories. 22+ multi-cluster figures including 4 TRI-CLUSTER
      // Refugee-Scholars Gestalt figures (Wertheimer, Köhler, Lewin,
      // Goldstein). III/3 Clark University tagged via new institutional-
      // row precedent (researcher Q2). EXT/0395 G. Stanley Hall decoupled
      // from I/1518 (4th 'surname-collision false-match' correction —
      // PART 5.9 standing rule recognition).
      //
      // Anchor samples: William James (I/1904 foundational) + Wertheimer
      // (I/4001 Gestalt-refugee tri-cluster showcase) + Rhine (I/3249
      // parapsychology surprise finding). All PF-clean per PART 5.7 rule.
      // ==================================================================
      {
        key: "psychologists",
        title: "Psychologists",
        members: (function() {
          const v5 = (data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("psychologists"))
            .map(n => n.unit);
          const ext = (data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("psychologists"))
            .map(e => e.match_unit_id || e.ext_id);
          const kc = (data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("psychologists"))
            .map(k => k.keycontact_id);
          return new Set([...v5, ...ext, ...kc]).size;
        })(),
        members_set: new Set([
          ...(data.allSeries || [])
            .filter(n => (n.tags && n.tags.clusters || []).includes("psychologists"))
            .map(n => n.unit),
          ...(data.extendedCorrespondents || [])
            .filter(e => (e.tags && e.tags.clusters || []).includes("psychologists"))
            .map(e => e.match_unit_id || e.ext_id),
          ...(data.keycontacts || [])
            .filter(k => (k.tags && k.tags.clusters || []).includes("psychologists"))
            .map(k => k.keycontact_id),
        ]),
        description: "Meyer-network figures who held psychology faculty appointments OR made substantive contributions to psychological science. LARGEST cluster at 62 records / 62 unique persons across 8 sub-categories. Three analytical findings: foundational American psychology pipeline (Cattell + Titchener + Thorndike + Watson + Yerkes + Goddard + Münsterberg + Hall via III/3 — 1.8% Series I institutional penetration); Gestalt refugee tri-cluster (Wertheimer + Köhler + Lewin + Goldstein); parapsychology surprise (Rhine + McDougall + Murphy + Hyslop + Zener at Duke). PART 5.9 III/3 Clark institutional-row tagging precedent. PART 5.9 PF-deferred list expanded to 12 (+ Goddard + Watson + Yerkes).",
        // Anchors: James (foundational; PF-clean), Wertheimer (Gestalt-
        // refugee tri-cluster showcase; PF-clean), Rhine (parapsychology
        // surprise finding; PF-clean). PART 5.9 researcher decision.
        sample_units: ["I/1904", "I/4001", "I/3249"],
        psychologistsStats: {
          foundational: "foundational_american_psychology", experimental: "experimental_psychology",
          gestalt: "gestalt_psychology", developmental_educational: "developmental_educational_psychology",
          clinical_abnormal: "clinical_abnormal_psychology", applied_industrial: "applied_industrial_vocational",
          comparative_neuropsychology: "comparative_neuropsychology", parapsychology: "parapsychology",
        },
      },
      {
        key: "g2_lineage",
        title: "2nd Generation Lineage",
        members: g2.length,
        members_set: new Set(g2.map(r => r.unit)),
        // PART 189: counts by tier, from the members' records (the release's other people are never counted here)
        g2Stats: (() => { const t = {}; ((MD.clusterAdditions || {}).g2_lineage || []).forEach(m => { t[m.group] = (t[m.group] || 0) + 1; });
                          return { tiers: t, held: ((MD.clusterAdditionsHeld || {}).g2_lineage || []).length,
                                   version: (MD.secondGenRelease || {}).version || "" }; })(),
        // PART 194: the approved framing (data/content.json holds the card's text; this is its fallback); PART 200: with
        // the Meyer → Ebaugh → Romano sentence, approved
        description: "Meyer's influence reached past the people he trained to the people they trained in turn. This cluster gathers psychiatrists who trained at an institution while a member of Meyer's Phipps cohort led it, or at Phipps and Johns Hopkins under John C. Whitehorn, Meyer's successor, in 1942–1960, and who also corresponded with Meyer under their own Series I folders. The largest group trained under Charles Macfie Campbell at the Boston Psychopathic Hospital; others came through Franklin Ebaugh's Colorado Psychopathic Hospital, Lauretta Bender's service at Bellevue and the New York Hospital's Payne Whitney Clinic. One line runs from Meyer through Ebaugh to John Romano, who held a Commonwealth Fund fellowship in psychiatry at the Colorado Psychopathic Hospital in 1935–1938 and became the founding chair of psychiatry at the University of Rochester.",
        sample_units: []        // PART 189: the carousel's own order (Wikipedia link, then folders)
      },
      {
        key: "problematic",
        title: "Problematic Figures",
        members: problematic.length,
        members_set: new Set(problematic.map(r => r.unit)),
        description: "Figures in the Meyerian network whose Wikipedia coverage documents substantively problematic historical roles — scientific racism, eugenics, Nazi or fascist affiliations, Soviet punitive psychiatry, surgical or experimental abuse, housing segregation, research fraud, intelligence-agency entanglement. The same evidentiary discipline applies to Meyer's own AES advisory council role, 1923-35, though Meyer himself is not a node in this prosopography.",
        // Stage C-V-2: severity tier breakdown
        tierCounts,
        // PART 236 — the legend pyramid's words (the researcher's ruling: the tiers follow the pyramid framework)
        tierTooltip: "Tier A — Extermination · " +
          "Tier B — Coercion at scale · " +
          "Tier C — Harm in care · " +
          "Tier D — Advocacy and theory · " +
          "Tier E — Association and adjacency",
        // sample_units intentionally empty — the previous problematic.slice(0,3)
        // was v5-unit-order-first (Adler, Bean, Bieber), not an editorial pick.
        // Empty array falls through to the standard tail sort (folder count DESC,
        // lastname ASC). Empty array (not delete) matches the defensive
        // `cluster.sample_units || []` access at lines 1269 and 1286.
        sample_units: []
      },
      {
        key: "top_significance",
        title: "Most Extensively Documented Correspondents",
        members: topSig.length,
        members_set: new Set(topSig.map(r => r.unit)),
        // PART 7.12 — description sourced from content.json (sigScore); the
        // string below is the fallback if content.json fails to load.
        description: (MD.content && MD.content.sigScore) ||
          "Top 30 by combined documentation signal — Wikipedia coverage plus archival finding-aid records plus substantive biographical notes. These are the correspondents the prosopography documents most extensively (a measure of evidentiary depth in this corpus, not of general fame). The pool spans all source layers — Series I, Individuals in Institutions, and Co-named Correspondents.",
        sample_units: topSig.slice(0, 3).map(r => r.unit)
      }
    ].flatMap(c => c.key === "psychologists" ? [c].concat(added) : [c]);
  }

  // PART 185 — the two clusters whose members data/cluster_additions.json lists, Psychical Research and Heterodox
  // Movements (js/app.js applyClusterAdditions puts their keys in the records' tags.clusters; their stamps are in
  // js/passport_stamps.js). Their institution rows count and sit on the rings but have no passport (PASSPORT_EXCLUSIONS,
  // the Clark University precedent). Their text is each cluster's definition until data/content.json has theirs.
  function addedClusterDefs(data) {
    const A = MD.clusterAdditions || {}, M = (MD.clusterAdditionsMeta && MD.clusterAdditionsMeta.clusters) || {};
    // anchors: the first passports, none of them a Problematic Figure (PART 5.7)
    const ANCHORS = { psychical_research: ["I/1307", "I/3249", "I/623"], heterodox_movements: ["I/2183", "I/771", "I/760"],
                      pre_hopkins: ["I/2230", "I/1552", "I/760"] };   // PART 256: Lambert and Hanes, whose entries name Meyer; Coriat
    const has = (r, key) => (r.tags && r.tags.clusters || []).includes(key);
    // PART 190: only the clusters the file declares (_meta.clusters); 2nd Generation Lineage takes its members from the
    // same file (PART 189) but is defined above. Iterating every key of clusters gave it a second, untitled card
    return Object.keys(M).filter(key => A[key]).map(key => {
      const set = new Set([
        ...(data.allSeries || []).filter(n => has(n, key)).map(n => n.unit),
        ...(data.extendedCorrespondents || []).filter(e => has(e, key)).map(e => e.match_unit_id || e.ext_id),
        ...(data.keycontacts || []).filter(k => has(k, key)).map(k => k.keycontact_id)
      ]);
      PASSPORT_EXCLUSIONS[key] = new Set((A[key] || []).filter(m => m.group === "institution").map(m => m.id));
      return { key, title: (M[key] && M[key].title) || key, members: set.size, members_set: set,
               description: (M[key] && M[key].definition) || "", sample_units: ANCHORS[key] || [] };
    });
  }

  // PART 148 — moved out of renderClusterCarousel so the boot-time live counts
  // (MD.clusterLiveCounts, js/app.js) and the cards share one membership.
  // PART 8 3.c-770 — universal cluster-membership exclusions for records
  // flagged as name-collision artifacts in the finding-aid source. Applied
  // POST-buildClusters so Standing Rule 1 (v5 Excel untouched) is preserved.
  // PART 154 — records kept in a cluster but not shown among its passports. Clark University
  // (III/3) stands in Psychologists for G. Stanley Hall (PART 5.9 Q2: institutional rows as
  // cluster members; Hall's letters are filed under III/3), so it stays in the member count
  // and on the rings chart, but an institution has no passport.
  const PASSPORT_EXCLUSIONS = {
    psychologists: new Set(["III/3"])
  };
  const CLUSTER_MEMBERSHIP_EXCLUSIONS = new Set([
    "I/2669",  // Meyer, Adolf [Ciudad Trujillo, Dominican Republic] — 1937
               // single-folder correspondent from Santo Domingo; NOT the Adolf
               // Meyer of Phipps Clinic. Name collision surfaced 2026-07-13.
    "EXT/1051",// Albert Einstein blank EXT record. Duplicates the enriched
               // KC_100 (EXT/1051.match_unit_id === "KC_100") in Nobel
               // Laureates via sample_units. Exclusion removes both the
               // members_set entry (no-op — routed to KC_100) and the
               // sample_units anchor, leaving KC_100 as the sole Einstein
               // card across Nobel Laureates / Sci Lum / Refugee Scholars.
    "KC_010",  // Richmond Pearson Hobson double-card in politicians rolodex
               // (KC_010 "Richard P. Hobson" II/9 + KC_130 "Richmond P.
               // Hobson" II/289). Same person, two institutional_unit
               // roles. Both records' notes self-identify as duplicates
               // ("same person as the II/9 row already MATCHed"). Kept
               // KC_130 (correct "Richmond" spelling). 3.j-r5 fix.
    "I/1989",  // Gustav Kafka — Austrian philosopher tagged refugee_scholars
               // but full hist_sig_note documents persecution without
               // emigration. Forced to resign Dresden 1935 under Nazi rule,
               // returned as Professor at Würzburg 1947 to 1952. Stayed in
               // German-speaking Europe throughout. Fails the broadened
               // Immigrant and Refugee Scholars criterion (still requires
               // an emigration event). Batch 3.k audit exclusion.
    "I/4059",  // Karl Wilmanns — Heidelberg School founder tagged
               // refugee_scholars but full hist_sig_note documents
               // persecution without emigration. Imprisoned and dismissed
               // from Heidelberg chair by Nazi Gauleiter decree; lived out
               // his life in Heidelberg until 1945 death. Fails the
               // broadened Immigrant and Refugee Scholars criterion.
               // Batch 3.k audit exclusion.
    "II/177",  // Committee for National Morale — institutional row tagged
               // refugee_scholars/vienna_circle. An institutional row cannot
               // emigrate; the intended person (Erik Erikson, wartime FDR
               // civilian advisory council 1942) has NO v5/EXT/KC record of
               // his own and therefore cannot be a cluster member on his own.
               // PART 8 3.m C.7 audit exclusion.
  ]);
  // PART 291 (list 1 #34, H-3) — the Individuals and Correspondents cluster filters leave out the same records
  MD.clusterMembershipExclusions = CLUSTER_MEMBERSHIP_EXCLUSIONS;
  // PART 204 (task 9) — and then membership by person: each member is the record that stands for its person (MD.person,
  // data/same_person.json and v5's own links), so a person is one member, one passport and one dot on the rings, and a
  // cluster reached through any of their records is theirs. Every cluster build passes through here.
  function applyClusterExclusions(clusters) {
    const of = MD.person ? (u => MD.person.of(u)) : (u => u);
    clusters.forEach(c => {
      if (c.members_set instanceof Set) {
        CLUSTER_MEMBERSHIP_EXCLUSIONS.forEach(u => c.members_set.delete(u));
        c.members_set = new Set([...c.members_set].map(of));
        c.members = c.members_set.size;
      }
      if (Array.isArray(c.sample_units)) {
        c.sample_units = [...new Set(c.sample_units.filter(u => !CLUSTER_MEMBERSHIP_EXCLUSIONS.has(u)).map(of))];
      }
    });
    return clusters;
  }
  // PART 204 (task 9) — WALL_SAME_PERSON (PART 143/193/198/199) and linkSamePerson are gone: data/same_person.json, read at
  // load into MD.person (js/same_person.js), joins those roster entries to their records, and applyClusterExclusions makes
  // every cluster's members the records that stand for their people.
  // PART 196 — for the shared person drawer (js/person_drawer.js): the clusters as the Clusters tab builds them, built once
  // from the loaded data; a passport's clusters (memberOfCluster); the passport's fields for a record (renderMemberCard's,
  // all of them, before any is dropped for room); a roster passport's record (live since PART 198)
  let peopleClusters = null;
  MD.peopleClusters = function () {
    if (!peopleClusters && MD.data) peopleClusters = applyClusterExclusions(buildClusters(MD.data));
    return peopleClusters || [];
  };
  MD.passportFields = record => renderMemberCard(record, { fieldsOnly: true });
  MD.rosterRecord = u => {
    const p = MD.rosterPassports && (MD.rosterPassports.people || {})[u];
    if (p && p.stands_for) return null;           // its passport is the record it stands for (data/same_person.json)
    return p ? { unit: u, display_name: p.name, firstname: p.first, lastname: p.last, cohort_only: true, roster_passport: p } : null;
  };
  // turn a cluster's carousel to a person (the drawer's cluster names): the cluster is shown, then the carousel jumps
  MD.showPersonInCluster = function (key, unit) {
    window.location.hash = "#clusters/" + key;
    let tries = 0;
    (function go() {
      const card = document.querySelector('.cluster-card[data-cluster-key="' + key + '"]');
      if (card && card.classList.contains("cp-current") && card.__rolodexToUnit) { card.__rolodexToUnit(unit); return; }
      if (++tries < 120) setTimeout(go, 60);
    })();
  };

  // PART 148 — the counts a cluster's text quotes, for its [data-live-count] spans:
  // clusterMembers_<key> for every cluster; the Phipps roster's split as on its stats line.
  MD.clusterLiveCounts = function (data) {
    const out = {};
    applyClusterExclusions(buildClusters(data)).forEach(c => {
      out["clusterMembers_" + c.key] = c.members;
      if (c.cohortStats) { out.phippsCohortWithV5 = c.cohortStats.withV5; out.phippsCohortOnly = c.cohortStats.cohortOnly; }
    });
    return out;
  };

  // Panel 1: title, count, description, definition, passport carousel, stats line, "View all".
  // Panel 2: the rings (constellation + list) under its own heading, with the cluster's name.
  function splitClusterCard(card, c) {
    card.classList.add("cc-split");
    const p1 = MD.el("section", { class: "cc-panel cc-panel-1", "aria-label": c.title });
    const p2 = MD.el("section", { class: "cc-panel cc-panel-2", "aria-label": c.title + ": rings by folders of correspondence with Meyer" });
    // PART 285 — a cluster's extra block (the 2nd Generation Lineage's lineage views) gets a third panel, below the rings
    const extra = card.querySelector(":scope > .cluster-extra-block");
    const p3 = extra ? MD.el("section", { class: "cc-panel cc-panel-3", "aria-label": c.title + ": " + ((extra.querySelector(".cluster-wall-title") || {}).textContent || "") }) : null;
    [...card.children].forEach(el => (el.classList.contains("cluster-wall-block") ? p2 : p3 && el === extra ? p3 : p1).appendChild(el));
    [p2, p3].forEach(p => {
      const t = p && p.querySelector(".cluster-wall-title");
      if (t) {
        t.classList.add("cc-panel-title");
        t.parentNode.insertBefore(MD.el("div", { class: "cc-panel-kicker", text: c.title }), t);
      }
    });
    card.appendChild(p1);
    card.appendChild(p2);
    if (p3) card.appendChild(p3);
  }
  function renderClusterCarousel(data) {
    const mount = document.getElementById("clusters-section");
    if (!mount) return;
    MD.empty(mount);

    mount.appendChild(MD.el("h3", {
      id: "clusters-section-title",
      text: "Analytical clusters"
    }));
    mount.appendChild(MD.el("p", {
      class: "clusters-blurb",
      text: "Groupings of Meyer's correspondents that cut across the finding aid's series, each with its own rule for membership. Click a passport, a dot or a name to open that person's details; “View all in Individuals” filters the Individuals tab to the cluster's members."
    }));

    // PART 7.15.n Substep 3.b-expanded — carousel scaffold + arrow click nav
    // + significance-sorted samples. Keyboard nav still deferred to 3.c.
    // Anchors from cluster.sample_units are always shown at the top of the
    // samples list; positions after are filled from the wiki-first /
    // folder-count / alphabetical algorithm — see selectClusterSampleMembers.
    // Reusable design convention: "Anchors + algorithmic tail".
    // PART 152–153 — one cluster at a time, switched from an overlay of cluster cards
    // (setUpClusterChooser below); the carousel's own prev / next arrows are gone.
    const carouselWrapper = MD.el("div", { class: "cluster-carousel-wrapper" });
    const viewport = MD.el("div", { class: "cluster-carousel-viewport" });
    const track = MD.el("div", { class: "cluster-carousel-track" });
    viewport.appendChild(track);
    carouselWrapper.appendChild(viewport);
    const byUnit = (data && data.byUnit) || new Map();
    // PART 4.3 Section 4 (2026-05-16) — extend cluster-card sample lookup to
    // handle EXT/* identifiers from the extended-correspondents layer
    // (used by Nobel Laureates card to render Einstein EXT/1051 sample).
    const extLookup = new Map();
    (data.extendedCorrespondents || []).forEach(e => {
      extLookup.set(e.ext_id, {
        unit: e.ext_id,
        display_name: e.display_name,
        lastname: e.surname || "",
        firstname: e.firstname || "",
      });
    });
    // PART 4.6 — KC lookup for sample rendering. Some EXT records have
    // match_unit_id = "KC_XXX" (existing_kc_match). For sample-name rendering
    // when cluster card hardcodes a KC unit (e.g., Nobel "KC_100" for
    // Einstein), look up the KC for display_name.
    // PART 104 — names via MD.splitKeycontactName (no trailing "re …"
    // subject; suffix and "(?)" never taken as the surname).
    const kcLookup = new Map();
    (data.keycontacts || []).forEach(kc => {
      const nm = MD.splitKeycontactName(kc.name);
      kcLookup.set(kc.keycontact_id, {
        unit: kc.keycontact_id,
        display_name: nm.name,
        lastname: nm.lastname,
        firstname: nm.firstname,
      });
    });
    function lookupForSample(u) {
      return byUnit.get(u) || extLookup.get(u) || kcLookup.get(u) || null;
    }

    // PART 7.15.n Substep 3.b — code cluster keys don't all match content.json
    // tooltipBlurbs keys. Map the near-misses; unmapped keys (phipps_cohort,
    // top_communications, top_significance; g2_lineage until PART 194) have no blurb authored
    // yet and will render without the callout — researcher can add blurbs in
    // a follow-up PART. PART 7.15.p — cotton_network removed from the list
    // per editorial deletion; phipps_cohort near-match mapping added below.
    const TOOLTIP_KEY_MAP = {
      phipps_cohort: "phipps_staff_trainees",
      problematic: "problematic_figures"
    };

    // PART 7.15.n Substep 3.b — full-node lookups (byUnit already holds full
    // Series I nodes; extLookup/kcLookup above hold stripped display shapes).
    // The sort needs wikipedia_url + total_folders which live on the full
    // records, so build parallel maps of the full EXT and KC objects.
    const extFull = new Map();
    (data.extendedCorrespondents || []).forEach(e => {
      if (e.ext_id)        extFull.set(e.ext_id, e);
      if (e.match_unit_id) extFull.set(e.match_unit_id, e);
    });
    const kcFull = new Map();
    (data.keycontacts || []).forEach(k => {
      if (k.keycontact_id) kcFull.set(k.keycontact_id, k);
    });
    const fullLookup = (u) => {
      if (!u) return null;
      if (u.startsWith("EXT/")) return extFull.get(u) || null;
      if (u.startsWith("KC_"))  return kcFull.get(u)  || null;
      return byUnit.get(u) || null;                          // I/… (Series I)
    };

    // PART 7.15.n Substep 3.b — significance-sort for cluster sample list.
    // Design convention: "Anchors + algorithmic tail". Curated anchors from
    // c.sample_units always occupy the top positions in the order given;
    // remaining slots (up to `limit`) fill from the wiki-first algorithm:
    //   1. wiki-holders  — sorted by total_folders desc, lastname asc
    //   2. non-wiki      — same tie-break
    // Wiki coverage is ~15% on Series I, ~48% on KC, ~0.1% on EXT — so the
    // wiki-first tier is a strong signal for Series-I-heavy clusters and a
    // weak (but still useful) signal for KC/EXT-heavy clusters.
    function selectClusterSampleMembers(cluster, limit) {
      const anchorSet = new Set(cluster.sample_units || []);
      const noPassport = PASSPORT_EXCLUSIONS[cluster.key] || new Set();       // PART 154
      // PART 204 — the members are already the records that stand for their people (applyClusterExclusions)
      const memberIds = [...(cluster.members_set || [])].filter(u => !noPassport.has(u));

      const hasWiki = (n) => !!(n && (n.wikipedia_url || (n.links && n.links.wikipedia_url)));
      const folderCount = (n) => (n && (n.total_folders || 0)) || 0;
      const lastnameOf = (n) => {
        if (!n) return "";
        const s = n.lastname || n.surname ||
                  ((n.display_name || n.name || "").split(/\s+/).slice(-1)[0]) || "";
        return s.toLowerCase();
      };

      // 3.g-r2 Task 4 — anchor patch. sample_units used to prepend records
      // to the rolodex without checking members_set, producing phantom cards
      // (the EXT/1051 Einstein bug). Filter anchors against members_set;
      // emit a console.warn when a legitimate-looking anchor is dropped so
      // data inconsistencies surface during verification rather than silently.
      const anchorUnits = (cluster.sample_units || []).filter(u => {
        if (noPassport.has(u)) return false;
        if (!(cluster.members_set instanceof Set) || !cluster.members_set.has(u)) {
          console.warn(`Anchor ${u} not in members_set for cluster ${cluster.key} — dropped`);
          return false;
        }
        return lookupForSample(u);
      });

      const rest = memberIds
        .filter(u => !anchorSet.has(u))
        .map(u => ({ unit: u, node: fullLookup(u) }))
        .filter(x => x.node);

      const wiki   = rest.filter(x =>  hasWiki(x.node));
      const noWiki = rest.filter(x => !hasWiki(x.node));

      const cmp = (a, b) => {
        const df = folderCount(b.node) - folderCount(a.node);
        if (df !== 0) return df;
        return lastnameOf(a.node).localeCompare(lastnameOf(b.node));
      };
      wiki.sort(cmp);
      noWiki.sort(cmp);

      const tail = [...wiki, ...noWiki].map(x => x.unit);
      return [...anchorUnits, ...tail].slice(0, limit);
    }

    const clusters = applyClusterExclusions(buildClusters(data));

    const escP = v => String(v == null ? "" : v).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
    // the first sentence of a cluster's description, for the index cards
    function firstSentence(c) {
      const cdAll = (MD.content && MD.content.clusterDescriptions) || {};
      const ck = (MD.CLUSTER_CONTENT_KEY_MAP && MD.CLUSTER_CONTENT_KEY_MAP[c.key]) || c.key;
      const e = cdAll[ck], t = String((e && typeof e === "object" && e.historicalFraming) || c.description || "").replace(/<[^>]+>/g, "").replace(/\*\*/g, "");
      const m = /^(.+?[.!?])(\s|$)/.exec(t);
      return m ? m[1] : t;
    }
    // PART 148 — a cluster's texts (content.json) may carry [data-live-count] spans,
    // filled from the data below (MD.populateLiveCounts); everything else stays text.
    const withLiveCounts = (el, str) => {
      const esc = String(str == null ? "" : str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      el.innerHTML = esc.replace(/&lt;span data-live-count="([a-zA-Z0-9_]+)"&gt;([\d,\s.]*)&lt;\/span&gt;/g, '<span data-live-count="$1">$2</span>');
      return el;
    };


    // PART 141 — one cluster-wall member: card lines are the city written from (v5) and
    // the member card's known-for line, else (grey italic) the v5 claim to fame, the
    // Phipps roster years, or the primary institution.
    // PART 142 — distance is v5 total_folders. A record with none (key contacts, extended
    // correspondents, a synthetic row standing for a key contact) is placed by the folders
    // naming them, counted as the Correspondents chart counts them: the finding-aid folders
    // naming a key contact (data/series23_folder_links.json via MD.buildSeries23Band) and
    // the folders an extended correspondent is cited in. One record per person on a wall:
    // a person with a Series I record is shown by it.
    const rosterByPid = new Map(), rosterByUnit = new Map();
    (data.cohortRoster || []).forEach(co => {
      rosterByPid.set("COHORT/" + co.cohort_pid, co);
      if (co.v5_crosswalk && co.v5_crosswalk.unit) rosterByUnit.set(co.v5_crosswalk.unit, co);
    });
    const listed = v => { const s = String(v == null ? "" : v).trim(); return s === "Not Listed" ? "" : s; };
    const s23 = typeof MD.buildSeries23Band === "function" ? MD.buildSeries23Band(data) : null;
    const namedByKc = new Map();
    if (s23) s23.people.forEach(p => p.kcIds.forEach(id => namedByKc.set(id, p.named)));
    // PART 204 (task 9) — one person, one dot: the record that stands for them (MD.person)
    const personKey = u => (MD.person ? MD.person.of(u) : u);
    // which of a person's records stands for them: Series I, then synthetic row, key contact,
    // extended correspondent, roster entry
    const recordRank = u => u.startsWith("SYNTH/") ? 1 : u.startsWith("KC_") ? 2 : u.startsWith("EXT/") ? 3 : u.startsWith("COHORT/") ? 4 : 0;
    function namedCount(u) {
      // a key contact, or a person (a synthetic survivor: Beers, Laughlin) placed by their key contacts' folders
      const kcs = (MD.person ? MD.person.records(u) : [u]).filter(x => x.startsWith("KC_"));
      if (kcs.length) return Math.max(...kcs.map(k => namedByKc.get(k) || 0));
      const e = u.startsWith("EXT/") ? extFull.get(u) : null;
      return e ? new Set((e.source_references || []).map(x => (x.unit || "") + "|" + (x.folder || ""))).size : 0;
    }
    function wallMember(u) {
      const ro = rosterByPid.get(u) || rosterByUnit.get(u);
      let r, name, city = "", folders = 0, byNaming = false;
      if (u.startsWith("COHORT/")) {
        if (!ro) return null;
        name = initialStops([ro.first, ro.middle, ro.last].filter(Boolean).join(" "));
        r = { unit: u, display_name: name, cohort_only: true, phipps_arrival: ro.phipps_arrival,
              phipps_departure: ro.phipps_departure, source_identification: ro.source_identification };
      } else {
        r = fullLookup(u) || lookupForSample(u);
        if (!r) return null;
        name = memberName(r, u);
        city = listed(r.city);
        const country = listed(r.country);
        if (city && country && country !== "USA") city += ", " + country;
        folders = Math.floor(Number(r.total_folders) || 0);
        if (!folders) { folders = namedCount(u); byNaming = folders > 0; }
      }
      const enr = (MD.enrichment && MD.enrichment[u]) || {};
      const kf = (Array.isArray(enr.known_for) ? enr.known_for : (enr.known_for ? [enr.known_for] : []))
        .filter(x => x && String(x).trim()).slice(0, 2).map(s => String(s).trim().replace(/[.;,]$/, "")).join(", ");
      let note = "", kind = "";
      if (kf) { note = kf; kind = "known for"; }
      else if (listed(r.claim_to_fame)) { note = listed(r.claim_to_fame); kind = "claim to fame"; }
      else if (ro && ro.phipps_arrival) {
        note = "Phipps Clinic" + (phippsYears(ro) ? " " + phippsYears(ro) : ", years not recorded"); kind = "Phipps years";
      } else if (listed(r.primary_institution || r.institution_name)) {
        note = listed(r.primary_institution || r.institution_name); kind = "institution";
      }
      return { id: u, name, city, note, note_kind: kind, folders, byNaming, rec: r };
    }
    // a cluster's members as wall cards, one per person
    function wallMembersOf(c) {
      const groups = new Map();
      Array.from(c.members_set || []).forEach(u => {
        const k = personKey(u);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(u);
      });
      const out = [];
      groups.forEach((ids, k) => {
        // a Series I record, or (PART 198) a hand-made synthetic one standing for a roster entry, is the person's card
        const rep = /^(I|SYNTH)\//.test(k) && byUnit.has(k) ? k : ids.slice().sort((a, b) => recordRank(a) - recordRank(b))[0];
        const m = wallMember(rep);
        if (!m) { console.warn(`[cluster wall] ${rep} in ${c.key} has no record — left off the wall`); return; }
        m.via = ids.filter(u => u !== rep);       // the cluster's own records this card stands for
        out.push(m);
      });
      return out.sort((a, b) => b.folders - a.folders || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    }
    const WALL_NOTE = "Distance from Meyer is the number of folders of correspondence with him in the Meyer Papers; " +
      "people with no folders of their own are placed by the number of folders naming them " +
      "(dashed outline). Each ring is a circle round Meyer, one per folder range, more folders nearer the centre, " +
      "and members with neither on the outer ring; each person is a dot, larger for more folders, running clockwise " +
      "from 12 o'clock, most folders first. The list beside it holds the names, ranked by folders within each ring: " +
      "the city written from, and the known-for line (or, failing that, the claim to fame recorded in the prosopography, " +
      "the Phipps years or the main institution).";
    const MOD_KEY = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "") ? "⌘" : "Ctrl";
    const WALL_HINT = "Hover a dot for the person; click a dot or a name in the list to open their drawer, and the passports " +
      "above turn to theirs without moving the page (a clicked dot stays marked in the list until you click the background). Scrolling moves the page; " +
      "click the chart to zoom it by scrolling, until the pointer leaves it. Pinch, " + MOD_KEY + "-scroll or + / − zoom " +
      "at any time; drag to pan.";
    const walls = [];

    clusters.forEach(c => {
      const card = MD.el("article", { class: "cluster-card", "data-cluster-key": c.key });
      const head = MD.el("div", { class: "cluster-card-head" });
      head.appendChild(MD.el("h4", { class: "cluster-card-title", text: c.title }));
      head.appendChild(MD.el("span", { class: "cluster-card-count",
        text: MD.fmtInt(c.members) }));
      card.appendChild(head);

      // PART 7.15.q — description + methodology callout both sourced from
      // content.json clusterDescriptions[key] which is now structured as
      // { historicalFraming, methodologyAndAssembly, researcherNotes }.
      // Legacy string entries fall through to the tooltipBlurbs pathway
      // and the JS-inline c.description fallback for boot-race safety.
      const cd = (MD.content && MD.content.clusterDescriptions) || {};
      const contentKey = (MD.CLUSTER_CONTENT_KEY_MAP && MD.CLUSTER_CONTENT_KEY_MAP[c.key]) || c.key;
      const cdEntry = cd[contentKey];
      const framingText = (cdEntry && typeof cdEntry === "object" && cdEntry.historicalFraming) || c.description;
      card.appendChild(withLiveCounts(MD.el("p", { class: "cluster-card-desc" }), framingText));

      const methodologyFromClusterDesc = cdEntry && typeof cdEntry === "object" && cdEntry.methodologyAndAssembly;
      const blurbKey = TOOLTIP_KEY_MAP[c.key] || c.key;
      const methodologyFromTooltip = MD.content && MD.content.tooltipBlurbs && MD.content.tooltipBlurbs[blurbKey];
      const methodologyText = methodologyFromClusterDesc || methodologyFromTooltip;
      if (methodologyText) {
        card.appendChild(withLiveCounts(MD.el("div", { class: "cluster-card-methodology-callout" }), methodologyText));
      }

      // 3.q — Tier chip render removed: the PF legend card at rolodex index 0
      // now surfaces the same A/B/C/D/E counts. The `tierCounts` computation
      // at charts.js:485-489 and its exposure on the cluster object at
      // charts.js:1139 are PRESERVED as the verification surface; only the
      // DOM render is dropped.

      // Sample names (top 3, clickable for drawer)
      // PART 3.x spot-check Correction 3 — Phipps Cohort/Roster crosswalk
      // tooltip support: for the Phipps cluster card, each sample-link has
      // a data-tooltip attribute showing v5 correspondence status. The
      // tooltip is rendered by the existing global tooltip-on-hover handler
      // (MD.initTooltip).
      const cohortByV5Unit = new Map();
      if (c.cohortCrosswalk) {
        c.cohortCrosswalk.forEach(co => {
          if (co.v5_crosswalk && co.v5_crosswalk.unit) {
            cohortByV5Unit.set(co.v5_crosswalk.unit, co);
          }
        });
      }
      const buildPhippsTooltip = cohortEntry => {
        if (!cohortEntry) return null;
        const xref = cohortEntry.v5_crosswalk;
        const cohortName = `${cohortEntry.first || ""} ${cohortEntry.middle || ""} ${cohortEntry.last || ""}`.replace(/\s+/g, " ").trim();
        const phippsDates = cohortEntry.phipps_stays && cohortEntry.phipps_stays.length           // PART 268: every stay
          ? ` Phipps ${MD.phippsStaysText(cohortEntry.phipps_stays, cohortEntry.phipps_arrival_also)}.`
          : cohortEntry.phipps_arrival && cohortEntry.phipps_departure
          ? ` Phipps ${cohortEntry.phipps_arrival}–${cohortEntry.phipps_departure}.`
          : "";
        if (xref && xref.unit) {
          const folders = (xref.total_folders || 0) > 0 ? ` ~${xref.total_folders} folders;` : "";
          const dates = (xref.date_start && xref.date_end) ? ` ${xref.date_start}–${xref.date_end}.` : "";
          return `Cohort Master pid=${cohortEntry.cohort_pid} (${cohortName}).${phippsDates} Meyer correspondence: ${xref.unit};${folders}${dates}`;
        }
        return `Cohort Master pid=${cohortEntry.cohort_pid} (${cohortName}). Phipps Cohort/Roster member; no Meyer correspondence in finding aid.${phippsDates}`;
      };

      // PART 7.15.n Substep 3.b — samples list expanded from 3 hardcoded
      // anchors to up to 20 significance-sorted members via the "Anchors +
      // algorithmic tail" convention. Per-item Phipps tooltip logic
      // preserved unchanged; only the source array changes.
      // PART 8 Substep 3.a-v2 — TEMPORARY: for the first cluster (nobel_laureates),
      // replace the chip grid with a single Sir William Osler exemplar card
      // with the researcher-selected contextual metric badge ("CLIN MED" from
      // medical_luminaries_subcategory). Click behaviors NOT wired.
      // 3.d — FIFA-style rolodex with wired navigation. Each cluster gets an
      // independent [prev, current, next] trio driven by a closure-scoped
      // currentIndex over the significance-ranked members (PART 192: all of them; was up to 30). Wrap-around at
      // both ends. Nav sources: arrow clicks, side-card clicks, ArrowLeft /
      // ArrowRight (only when the rolodex is in viewport per IntersectionObserver
      // — the outer cluster carousel shows one cluster at a time so at most one
      // rolodex is visible at any moment). Center-card click opens the sample
      // drawer (PART 198: the shared person drawer, js/person_drawer.js). ~260ms fade transition
      // on card swap.
      const rolodex = MD.el("div", { class: "member-rolodex" });
      const rolodexTrack = MD.el("div", { class: "member-rolodex-track" });
      // PART 192 — every person in the cluster has a passport here (an institution row has none: PASSPORT_EXCLUSIONS), in the
      // order the first 30 had; one passport a person, the first of their records in that order. Only the passports near the
      // one in view are drawn (below).
      const rolodexUnits = [];
      {
        const seen = new Set();
        selectClusterSampleMembers(c).forEach(u => { const k = personKey(u); if (!seen.has(k)) { seen.add(k); rolodexUnits.push(u); } });
      }
      // PART 196/198 — the roster passports of the Phipps people with no unit in the finding aid, after the record
      // passports, by surname
      if (c.key === "phipps_cohort" && MD.rosterPassports) {
        const RP = MD.rosterPassports.people || {};
        Object.keys(RP).filter(u => c.members_set.has(u) && !RP[u].stands_for)
          .sort((a, b) => (RP[a].last + " " + RP[a].first).localeCompare(RP[b].last + " " + RP[b].first))
          .forEach(u => rolodexUnits.push(u));
      }
      // 3.q — Problematic-figures legend card. Prepended AFTER
      // selectClusterSampleMembers returns (constraint: never touches the sort at
      // charts.js:1314-1315). PRESENTATIONAL ONLY — no record, no SYNTH key, no
      // override, no cluster_array/members_set membership. Only rolodexUnits
      // carries the sentinel, so cluster count + tier chip counts stay unchanged.
      if (c.key === "problematic") {
        rolodexUnits.unshift("__PF_LEGEND__");
      }
      // PART 151–152 — the arrows are notches cut into the centre passport's left and right
      // edges, a small chevron in each (variant N1); swipe and the ← → keys move it too
      const notch = dir => {
        const b = MD.el("button", { type: "button", class: "ra-btn " + (dir < 0 ? "ra-prev" : "ra-next"),
                                    "aria-label": (dir < 0 ? "Previous" : "Next") + " person in " + c.title });
        b.innerHTML = '<svg class="ra-svg" viewBox="0 0 12 18" width="10" height="15" aria-hidden="true" focusable="false"><polyline points="' +
          (dir < 0 ? "9.5,2 3,9 9.5,16" : "2.5,2 9,9 2.5,16") + '"/></svg>';
        return b;
      };
      const arrowPrev = notch(-1);
      const arrowNext = notch(1);
      rolodex.appendChild(rolodexTrack);
      rolodex.appendChild(arrowPrev);
      rolodex.appendChild(arrowNext);
      card.appendChild(rolodex);
      let rolodexPlace = () => null, rolodexTo = () => false;     // PART 192 — a person's place in the carousel; a jump there

      if (rolodexUnits.length === 0) {
        // Cluster with no lookupable members — leave empty rolodex; arrows stay
        // clickable but no-op. Should not occur across the current 16 clusters.
      } else {
        const N = rolodexUnits.length;
        let currentIndex = 0;
        const SLOT = { LEFT: "rolodex-left", CENTER: "rolodex-center", RIGHT: "rolodex-right",
                       FAR_LEFT: "rolodex-far-left", FAR_RIGHT: "rolodex-far-right" };
        const TRANSITION_MS = 300;

        function createCard(unit, slotClass) {
          // 3.q — PF legend sentinel bypasses record lookup + renderMemberCard.
          // Returns a synthetic card whose only content is the tier-pyramid image.
          if (unit === "__PF_LEGEND__") {
            const el = MD.el("article", {
              class: "member-card member-passport-spread member-rolodex-card legend-card legend-with-frame " + slotClass,
              "data-legend": ""
            });
            const inner = MD.el("div", { class: "legend-card-inner" });
            // Alt text is built from the preserved tierCounts computation
            // (charts.js:485-489) — the SVG carries no readable text for AT.
            const tc = c.tierCounts || { A:0, B:0, C:0, D:0, E:0 };
            const fig = (n) => (n === 1 ? "1 figure" : n + " figures");
            const altText =
              "Severity framework pyramid. Placement is by magnitude of harm " +
              "multiplied by number of people reached. " +
              "Tier A extermination: " + fig(tc.A) + ". " +
              "Tier B coercion at scale: " + fig(tc.B) + ". " +
              "Tier C harm in care: " + fig(tc.C) + ". " +
              "Tier D advocacy and theory: " + fig(tc.D) + ". " +
              "Tier E association and adjacency: " + fig(tc.E) + ".";
            // PART 168 — the pyramid is inlined (fetched once), so its text is text: the aged sheet
            // keeps its marks off it and scripts/check_passports.py measures it. The figure carries
            // the alt text; the SVG inside is hidden from assistive technology. If the fetch fails,
            // the SVG is shown as an image as before.
            const figure = MD.el("div", { class: "legend-card-figure", role: "img", "aria-label": altText });
            const ready = legendSvg().then(svg => {
              figure.innerHTML = svg;
              const s = figure.querySelector("svg");
              if (s) { s.removeAttribute("width"); s.removeAttribute("height"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false"); }
              // PART 169 — each tier's count from the data, as the alt text gives it (the SVG's own
              // figures are only a fallback for the image)
              if (s && c.tierCounts) s.querySelectorAll("[data-tier-count]").forEach(t => { t.textContent = fig(tc[t.getAttribute("data-tier-count")] || 0); });
            }).catch(() => {
              figure.removeAttribute("role"); figure.removeAttribute("aria-label");
              figure.appendChild(MD.el("img", { class: "legend-card-image", src: "images/legends/tier_pyramid.svg", alt: altText }));
            });
            inner.appendChild(figure);
            el.appendChild(inner);
            el.addEventListener("click", (ev) => {
              if (ev.target.closest("a, button")) return;
              ev.preventDefault();
              if (el.classList.contains(SLOT.LEFT))       advance(-1);
              else if (el.classList.contains(SLOT.RIGHT)) advance(1);
              // center click on legend is a no-op — nothing to drill into
            });
            // PART 168 — aged like the passports; a lighter centre fold, as its text runs across it
            if (MD.passportWear) MD.passportWear.dress(el, unit, null, { fold: 0.1, ready });
            return el;
          }
          // Prefer fullLookup so KC/EXT records carry their full field set
          // (institutional_unit for KC, source_references for EXT) — the
          // rolodex-stripped `lookupForSample` shape drops those, breaking
          // the KC/EXT Meyer Correspondence resolution.
          const r = fullLookup(unit) || lookupForSample(unit) || MD.rosterRecord(unit);     // PART 196: a roster passport (preview)
          if (!r) return null;
          // PART 171 — the per-cluster category stamp is gone; the cluster stamps (js/passport_stamps.js)
          // carry each cluster the person belongs to
          const opts = { clusters: clusters };
          const cardEl = renderMemberCard(r, opts);
          cardEl.classList.add("member-rolodex-card", slotClass);
          cardEl.__mdRecord = r;
          cardEl.addEventListener("click", (ev) => {
            if (ev.target.closest("a, button")) return;
            ev.preventDefault();
            if (cardEl.classList.contains(SLOT.LEFT))       advance(-1);
            else if (cardEl.classList.contains(SLOT.RIGHT)) advance(1);
            else if (cardEl.classList.contains(SLOT.CENTER)) MD.openPersonDrawer(unit, { from: "passport", cluster: c.key });   // PART 198
          });
          return cardEl;
        }

        // PART 192 — the passports within REACH places of the one in view are in the page: the three seen, and one on each
        // side waiting offstage (laid out there, so it is drawn there, and inert). A step slides the waiting one in and, once
        // the slide is over, draws the next behind it in idle time; a cluster not shown draws nothing until it is.
        const REACH = N === 1 ? 0 : N >= 5 ? 2 : 1;
        const slotOf = o => o <= -2 ? SLOT.FAR_LEFT : o === -1 ? SLOT.LEFT : o === 0 ? SLOT.CENTER : o === 1 ? SLOT.RIGHT : SLOT.FAR_RIGHT;
        const wrap = i => ((i % N) + N) % N;
        let live = new Map();                 // offset from the passport in view -> its card (null where there is no record)
        // J-9 (D13) — a stage narrower than the passport and a little of each side scales to fit (CSS zoom on the
        // stage, so its arrows, place line and height scale with it). J-5 (D7) — a side passport whose peek is
        // (nearly) off the stage has inert contents, so Tab does not reach links that cannot be seen; the card
        // itself is not inert, so a click on it still steps to it.
        const FIT_W = 980, PEEK_MIN = 100;
        let sidesHidden = false;
        const sideKids = (el, o) => {
          const hide = Math.abs(o) === 1 && sidesHidden;
          Array.from(el.children).forEach(ch => { if (ch.inert !== hide) ch.inert = hide; });
        };
        function fitStage() {
          const w = rolodex.getBoundingClientRect().width;   // as drawn: the stage fills its card at any zoom
          if (!w) return;
          const z = Math.min(1, w / FIT_W);
          const zs = z < 1 ? String(Math.round(z * 1000) / 1000) : "";
          if (rolodex.style.zoom !== zs) rolodex.style.zoom = zs;
          sidesHidden = Math.min(270, (w / z - 900) / 2) < PEEK_MIN;
          live.forEach((el, o) => { if (el) sideKids(el, o); });
        }
        if (window.ResizeObserver) new ResizeObserver(fitStage).observe(rolodex);
        function put(o) {
          const el = createCard(rolodexUnits[wrap(currentIndex + o)], slotOf(o));
          if (el) { el.inert = Math.abs(o) > 1; sideKids(el, o); rolodexTrack.appendChild(el); }
          live.set(o, el);
          return el;
        }
        const moveTo = (el, from, to) => {
          if (!el) return;
          el.classList.remove(slotOf(from)); el.classList.add(slotOf(to));
          el.inert = Math.abs(to) > 1;
          sideKids(el, to);
        };

        // the place, "3 of 63"; the Problematic Figures key to the tiers comes before the people and is not counted
        const keyFirst = rolodexUnits[0] === "__PF_LEGEND__";
        const people = N - (keyFirst ? 1 : 0);
        const pos = MD.el("p", { class: "rolodex-pos", "aria-live": "polite" });
        rolodex.appendChild(pos);
        const showPos = () => {
          pos.textContent = keyFirst && currentIndex === 0 ? "Key to the tiers · " + MD.fmtInt(people) + " people"
            : MD.fmtInt(currentIndex + (keyFirst ? 0 : 1)) + " of " + MD.fmtInt(people);
        };

        let transitioning = false;
        // the waiting passports, one at a time in idle time, nearest first; only once the three in view are drawn
        const idle = window.requestIdleCallback ? f => window.requestIdleCallback(f, { timeout: 500 }) : f => setTimeout(f, 50);
        const ahead = [];
        for (let k = 1; k <= REACH; k++) ahead.push(k, -k);
        let filling = false;
        function fill() {
          if (filling || transitioning || !rolodex.offsetWidth) return;
          const o = ahead.find(k => !live.has(k));
          if (o == null) return;
          filling = true;
          const inView = [-1, 0, 1].map(k => live.get(k)).filter(Boolean);
          if (inView.some(el => !el.hasAttribute("data-pw-marks"))) { setTimeout(() => { filling = false; fill(); }, 120); return; }
          idle(() => { filling = false; if (!transitioning && !live.has(o)) put(o); fill(); });
        }

        // 3.e Task 5 — seamless slide: every card moves one slot in the direction of travel, the waiting card slides into
        // view, and the one leaving view goes offstage to wait there (PART 192); the card beyond reach is removed once the
        // ~300 ms CSS transition is over. Clicks during the transition are dropped by the `transitioning` guard.
        function advance(delta) {
          if (transitioning || N <= 1) return;
          transitioning = true;
          // the waiting card is drawn already, unless the steps outran the drawing: then it is made now, offstage
          if (!live.has(2 * delta)) { put(2 * delta); void rolodex.offsetHeight; }
          currentIndex = wrap(currentIndex + delta);
          const next = new Map(), gone = [];
          live.forEach((el, o) => {
            const n = o - delta;
            moveTo(el, o, n);
            if (Math.abs(n) <= REACH) next.set(n, el); else if (el) gone.push(el);
          });
          live = next;
          showPos();
          setTimeout(() => { gone.forEach(el => el.remove()); transitioning = false; fill(); }, TRANSITION_MS + 20);
        }

        // PART 192 — a jump (from the rings): the cards still within reach of the new place slide to their slots, the rest
        // fade out, and the new place's passports fade in as they are drawn
        function goTo(i) {
          i = wrap(i);
          if (N <= 1 || i === currentIndex) return;
          if (transitioning) { setTimeout(() => goTo(i), TRANSITION_MS + 40); return; }
          const d = wrap(i - currentIndex);
          if (d === 1 || d === N - 1) return advance(d === 1 ? 1 : -1);
          transitioning = true;
          const offOf = k => { const x = wrap(k - i); return x > N / 2 ? x - N : x; };
          const next = new Map(), gone = [];
          live.forEach((el, o) => {
            const n = offOf(currentIndex + o);
            if (Math.abs(n) <= REACH && !next.has(n)) { moveTo(el, o, n); next.set(n, el); }
            else if (el) { el.inert = true; el.style.opacity = "0"; gone.push(el); }
          });
          live = next;
          currentIndex = i;
          const fresh = [0, -1, 1].filter(o => Math.abs(o) <= REACH && !live.has(o)).map(o => {
            const el = put(o);
            if (el) el.style.opacity = "0";
            return el;
          }).filter(Boolean);
          void rolodex.offsetHeight;
          fresh.forEach(el => { el.style.opacity = ""; });
          showPos();
          setTimeout(() => { gone.forEach(el => el.remove()); transitioning = false; fill(); }, TRANSITION_MS + 20);
        }
        const placeOf = new Map();            // a person -> their passport's place
        rolodexUnits.forEach((u, i) => { if (u !== "__PF_LEGEND__" && !placeOf.has(personKey(u))) placeOf.set(personKey(u), i); });
        rolodexPlace = m => { const i = placeOf.get(personKey(m.id)); return i == null ? null : i; };
        // scroll: bring the carousel into view when it is not (a dot on the rings; the drawer is the view for a name)
        rolodexTo = (m, scroll) => {
          const i = rolodexPlace(m);
          if (i == null) return false;
          goTo(i);
          const r = rolodex.getBoundingClientRect();
          if (scroll && (r.top < 0 || r.bottom > window.innerHeight)) {
            const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            rolodex.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
          }
          return true;
        };
        card.__rolodexGoTo = goTo;
        card.__rolodexToUnit = u => rolodexTo({ id: u }, true);     // PART 196: the drawer's cluster names

        arrowPrev.addEventListener("click", ev => { ev.stopPropagation(); advance(-1); });
        arrowNext.addEventListener("click", ev => { ev.stopPropagation(); advance(1); });

        // PART 151 — swipe or drag sideways (40 px) moves one person, and is then not a click
        let sx = null, sy = 0, swiped = false;
        rolodex.addEventListener("pointerdown", e => { if (e.target.closest(".ra-btn")) return; sx = e.clientX; sy = e.clientY; swiped = false; });
        rolodex.addEventListener("pointerup", e => {
          if (sx == null) return;
          const dx = e.clientX - sx, dy = e.clientY - sy;
          sx = null;
          if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) { swiped = true; advance(dx < 0 ? 1 : -1); }
        });
        rolodex.addEventListener("click", e => { if (swiped) { e.stopPropagation(); e.preventDefault(); swiped = false; } }, true);
        rolodex.addEventListener("dragstart", e => e.preventDefault());

        // Keyboard: ArrowLeft/Right when this rolodex is in view. Uses a
        // synchronous getBoundingClientRect viewport check at keydown time —
        // IntersectionObserver can stall in inactive/headless tabs. Only the
        // currently-visible cluster's rolodex will pass the check because the
        // other clusters (and the cluster index's hidden carousel) are not
        // displayed (PART 152), so their rolodexes measure 0 × 0.
        function isRolodexInView() {
          const r = rolodex.getBoundingClientRect();
          const inV = r.top < window.innerHeight && r.bottom > 0
                   && r.left < window.innerWidth  && r.right > 0
                   && r.width > 0 && r.height > 0;
          return inV;
        }
        document.addEventListener("keydown", (ev) => {
          if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
          const t = ev.target;
          if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
          if (!isRolodexInView()) return;
          ev.preventDefault();
          advance(ev.key === "ArrowLeft" ? -1 : 1);
        });

        [0, -1, 1].forEach(o => { if (Math.abs(o) <= REACH) put(o); });
        showPos();
        new ResizeObserver(() => fill()).observe(rolodex);       // a cluster shown: its waiting passports are drawn
        // PART 168 — ?check=passports: scripts/check_passports.py builds every passport through this
        if (CHECK_PASSPORTS && !MD.__passportCard) MD.__passportCard = u => createCard(u, SLOT.CENTER);
        if (CHECK_PASSPORTS) rolodexUnits.forEach(u => (MD.__carouselUnits = MD.__carouselUnits || new Set()).add(u));
        if (CHECK_PASSPORTS) (MD.__carouselByCluster = MD.__carouselByCluster || {})[c.key] = rolodexUnits.slice();
        if (CHECK_PASSPORTS && c.key === "problematic") MD.__legendCard = () => createCard("__PF_LEGEND__", SLOT.CENTER);   // with its counts
      }

      // PART 295 (list 1 #24, K-6) — the cards' sub-category lines are counted from the members' records (MD.subcatCounts,
      // js/person_drawer.js); each card's ...Stats object maps a line's key to the records' value, and no figure is typed
      const subN = (c, keys) => { const n = MD.subcatCounts ? MD.subcatCounts(c) : {}, s = {};
                                  Object.keys(keys).forEach(k => { s[k] = n[keys[k]] || 0; }); return s; };
      // PART 4.3 Section 4 — Nobel Laureates cluster card stats line
      if (c.key === "nobel_laureates" && c.nobelStats) {
        const ns = subN(c, c.nobelStats);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `Physiology or Medicine ${ns.p_or_m} · Peace ${ns.peace} · Physics ${ns.physics}`
        }));
      }
      // PART 4.4 Section B.5 — stats lines for new Tier-2 Overview cards
      if (c.key === "mental_hygiene_movement" && c.mhmStats) {
        const s = subN(c, c.mhmStats);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `Largest groups (a member can be in two): National Committee founders and leaders ${s.ncmh_founders} · Child guidance ${s.child_guidance} · International movement ${s.international} · State mental hygiene bodies ${s.state_apparatus} · Phipps-trained ${s.phipps_cohort} · Canadian committee ${s.cncmh}`
        }));
      }
      if (c.key === "progressive_reform" && c.prStats) {
        const s = subN(c, c.prStats);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `Largest groups: Veterans Administration ${s.va} · Progressive education ${s.prog_ed} · Federal public health ${s.federal_pub_health} · Social hygiene ${s.social_hygiene} · Hull House circle ${s.hull_house} · Problematic Figures overlap ${s.pf_intersection}`
        }));
      }
      if (c.key === "refugee_scholars" && c.refugeeStats) {
        const s = subN(c, c.refugeeStats);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `Vienna ${s.vienna_circle} · Berlin ${s.berlin_emigres} · Elsewhere in Germany ${s.german_emigres} · Russia ${s.russian_emigres} · Austria ${s.austrian_emigres} · Hungary ${s.hungarian_emigres} · Switzerland ${s.swiss_emigres} · Spain ${s.spanish_emigres}`
        }));
      }
      if (c.key === "apa_presidents" && c.apaStats) {
        const s = subN(c, c.apaStats);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `Before Meyer ${s.predecessors} · Meyer's contemporaries ${s.contemporaries} · Meyer's trainees ${s.trainees} · After Meyer ${s.post_meyer}`
        }));
      }
      // PART 5.2 — Politicians card stats line (10 sub-categories)
      if (c.key === "politicians" && c.politiciansStats) {
        const s = subN(c, c.politiciansStats);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `U.S. president ${s.us_presidents} · U.S. cabinet ${s.us_cabinet} · U.S. sub-cabinet ${s.us_sub_cabinet} · U.S. Children's Bureau ${s.us_childrens_bureau_directors} · U.S. Congress ${s.us_congress} · State governors ${s.state_governors} · State cabinet officials ${s.state_sub_cabinet} · New York City officials ${s.major_city_sub_cabinet} · U.S. ambassadors ${s.us_ambassadors} · Foreign heads of state and ministers ${s.foreign_heads_of_state_ministers}`
        }));
      }
      // PART 5.5 — Legal Scholars / Judges stats line (5 sub-categories)
      if (c.key === "legal_scholars_judges" && c.legalScholarsStats) {
        const s = subN(c, c.legalScholarsStats);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `Federal judges ${s.federal_judges} · State judges ${s.state_judges} · Law school deans and faculty ${s.law_school_deans_faculty} · Legal reformers ${s.legal_reform_advocates} · Forensic psychiatry ${s.forensic_psychiatry_boundary}`
        }));
      }
      // PART 5.7 — Cultural Figures stats line (9 sub-categories)
      if (c.key === "cultural_figures" && c.culturalFiguresStats) {
        const s = subN(c, c.culturalFiguresStats);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `Poets ${s.poets} · Novelists ${s.novelists_fiction_writers} · Essayists and critics ${s.essayists_cultural_critics} · Theatre ${s.playwrights_theater} · Visual arts ${s.visual_artists} · Dance ${s.dance_performing_arts} · Film ${s.film} · Architecture ${s.architecture} · Psychiatric art ${s.psychiatric_art_curatorial_boundary}`
        }));
      }
      // PART 5.9 — Psychologists stats line (8 sub-categories)
      if (c.key === "psychologists" && c.psychologistsStats) {
        const s = subN(c, c.psychologistsStats);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `Foundational ${s.foundational} · Experimental ${s.experimental} · Gestalt ${s.gestalt} · Developmental and educational ${s.developmental_educational} · Clinical ${s.clinical_abnormal} · Applied and industrial ${s.applied_industrial} · Comparative and neuropsychology ${s.comparative_neuropsychology} · Parapsychology ${s.parapsychology}`
        }));
      }
      // PART 189 — 2nd Generation Lineage: its members by tier, those held back until checked, and the release, all
      // counted from the records (js/second_generation.js; data/cluster_additions.json)
      if (c.key === "g2_lineage" && c.g2Stats) {
        const s = c.g2Stats, tiers = Object.keys(s.tiers).sort().map(k => k.replace(/^tier /, "Tier ") + " " + s.tiers[k]);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: tiers.join(" · ") + (s.held ? ` · ${s.held} held back until checked` : "") + (s.version && !(MD.secondGen && MD.secondGen.final && MD.secondGen.final()) ? " · provisional" : "")
        }));
      }
      // PART 256 — Pre-Hopkins Staff & Trainees: its members by post, by source (PART 258), those held out, and the release
      if (c.key === "pre_hopkins") {
        const A = (MD.clusterAdditions || {}).pre_hopkins || [], G = ((MD.clusterAdditionsMeta || {}).clusters || {}).pre_hopkins || {};
        const by = {}; A.forEach(m => { by[m.group] = (by[m.group] || 0) + 1; });
        const held = ((MD.clusterAdditionsHeld || {}).pre_hopkins || []).length, v = (MD.preMeyerRelease || {}).version;
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: Object.keys(by).map(k => ((G.groups || {})[k] || k) + " " + by[k]).join(" · ") +
                ` · ${A.filter(m => m.basis !== "finding aid" && m.basis !== "literature").length} from the APA directories, ${A.filter(m => m.basis === "finding aid").length} from the finding aid` +
                // PART 312 — counted on a published source, by the researcher's ruling
                (A.some(m => m.basis === "literature") ? `, ${A.filter(m => m.basis === "literature").length} from S.D. Lamb (2014)` : "") +
                (held ? ` · ${held} held out` : "")
        }));
      }
      // PART 5.11 — Scientific Luminaries stats line (7 sub-categories
      // per Q9 — physiology + neuroscience merged → physiology_neuroscience)
      if (c.key === "scientific_luminaries" && c.scientificLuminariesStats) {
        const s = subN(c, c.scientificLuminariesStats);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `Physics and astronomy ${s.physics_astronomy} · Chemistry and biochemistry ${s.chemistry_biochemistry} · Mathematics and biostatistics ${s.mathematics_biostatistics} · Physiology and neuroscience ${s.physiology_neuroscience} · Genetics, evolution and embryology ${s.genetics_evolution_embryology} · Physical anthropology ${s.physical_anthropology} · Zoology, entomology and botany ${s.zoology_entomology_botany}`
        }));
      }
      // PART 5.13 — Medical Luminaries stats line (7 sub-categories per Q8)
      if (c.key === "medical_luminaries" && c.medicalLuminariesStats) {
        const s = subN(c, c.medicalLuminariesStats);
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `Internal medicine ${s.clinical_internal_medicine} · Surgery and neurosurgery ${s.surgery_neurosurgery} · Pathology ${s.pathology} · Pediatrics and obstetrics ${s.pediatrics_obs_gyn} · Neurology ${s.neurology} · Public health ${s.public_health_epidemiology} · Medical education and administration ${s.medical_education_administration}`
        }));
      }
      // PART 3.x spot-check Correction 3 — Phipps cluster card stats line
      // shows total + crosswalk breakdown so the researcher sees at-a-glance
      // how many Cohort Master members map to v5 correspondence vs cohort-only.
      if (c.key === "phipps_cohort" && c.cohortStats) {
        const cs = c.cohortStats;
        card.appendChild(MD.el("p", {
          class: "cluster-card-cohort-stats",
          style: "font-size: 0.85em; color: var(--text-muted, #666); margin-top: 0.5em;",
          text: `Phipps cohort roster: ${cs.total} people · ${cs.withV5} with correspondence in the finding aid · ${cs.cohortOnly} roster-only.`
        }));
      }

      // PART 141 — the cluster wall, under the rolodex and its stats line: every member,
      // placed by folders of correspondence with Meyer (js/cluster_wall.js). Mounted once
      // the carousel is in the page, below, so the wall has a size to open at.
      const wallMembers = wallMembersOf(c);
      const wallBlock = MD.el("section", { class: "cluster-wall-block" });
      wallBlock.appendChild(MD.el("h5", { class: "cluster-wall-title", text: "Rings by folders of correspondence with Meyer" }));
      wallBlock.appendChild(MD.el("p", { class: "cluster-wall-note", text: WALL_NOTE }));
      wallBlock.appendChild(MD.el("p", { class: "cluster-wall-hint", text: WALL_HINT }));
      // PART 147 — the constellation beside its ranked list
      const wallEl = MD.el("div", { class: "cw-wall" });
      const listEl = MD.el("div", { class: "cwd-list", role: "group", "aria-label": "Members of " + c.title + ", ranked by folders within each ring" });
      const wallRow = MD.el("div", { class: "cluster-wall-row" });
      wallRow.appendChild(wallEl);
      wallRow.appendChild(listEl);
      const wallCaption = MD.el("p", { class: "cluster-wall-caption" });
      wallBlock.appendChild(wallRow);
      if (wallMembers.some(m => m.byNaming)) {
        const legend = MD.el("p", { class: "cluster-wall-legend" });
        legend.appendChild(MD.el("span", { class: "cw-legend-swatch", "aria-hidden": "true" }));
        legend.appendChild(document.createTextNode("placed by folders naming them; no folders of their own"));
        wallBlock.appendChild(legend);
      }
      wallBlock.appendChild(wallCaption);
      card.appendChild(wallBlock);
      // PART 285 — the 2nd Generation Lineage's lineage views (js/g2_lineage_views.js), a panel of their own below the rings
      if (c.key === "g2_lineage" && MD.g2Lineage) { const lb = MD.g2Lineage.block(c); if (lb) card.appendChild(lb); }
      walls.push({ c, wallEl, listEl, wallCaption, members: wallMembers, place: m => rolodexPlace(m), to: (m, scroll) => rolodexTo(m, scroll) });

      // View-all action
      const viewAll = MD.el("button", {
        class: "cluster-view-all",
        onclick: () => {
          if (typeof MD.individualsApplyClusterFilter === "function") {
            MD.individualsApplyClusterFilter(c.members_set, c.title);
          }
          window.location.hash = "individuals";
        }
      }, "View all in Individuals →");
      card.appendChild(viewAll);

      splitClusterCard(card, c);                          // PART 148 / 152 — two panels
      track.appendChild(card);
    });

    mount.appendChild(carouselWrapper);
    // PART 158 — the cards' texts carry [data-live-count] spans (PART 148), rendered after the
    // boot-time pass: fill them from the data here, or they keep content.json's fallback numbers
    if (typeof MD.populateLiveCounts === "function") MD.populateLiveCounts(mount);

    // PART 4.5 Section 4 — Cluster-math summary footer.
    // Aggregate stats across all displayed clusters: N clusters, total unique
    // members (deduped across multi-cluster placement), and the count of
    // figures that appear in 2+ clusters (e.g., Addams progressive_reform +
    // nobel_laureates; Einstein nobel_laureates + refugee_scholars; etc.).
    const allMembers = new Map();  // unit -> count of clusters containing it
    clusters.forEach(c => {
      (c.members_set || []).forEach(u => {
        allMembers.set(u, (allMembers.get(u) || 0) + 1);
      });
    });
    let totalUnique = allMembers.size;
    let multiCluster = 0;
    allMembers.forEach(n => { if (n >= 2) multiCluster++; });
    const footer = MD.el("p", {
      class: "clusters-grid-footer",
      style: "margin-top: 1.5em; padding-top: 1em; border-top: 1px solid var(--border, #ddd); font-size: 0.9em; color: var(--text-muted, #666); text-align: center;",
      text: `${clusters.length} clusters · ${totalUnique} people in all · ${multiCluster} in two or more clusters`
    });
    mount.appendChild(footer);

    // scripts/check_cluster_wall.py opens index.html?check=cluster-wall#clusters and reads the result
    const CHECK = /[?&]check=cluster-wall(&|$)/.test(window.location.search);
    setUpClusterChooser();

    // PART 153 — the tab opens on one cluster: the one named in the URL (#clusters/<slug>),
    // else Medical Luminaries (the researcher's pick). "Choose a cluster" at the top of the
    // cluster opens the 18 cluster cards as an overlay (Escape or a click outside closes it);
    // a card switches to that cluster and closes it. The URL follows the cluster shown, so a
    // reload keeps it and it can be linked; the cluster's key works in the URL too.
    function setUpClusterChooser() {
      const SLUGS = {
        nobel_laureates: "nobel", phipps_cohort: "phipps", top_communications: "most-communications",
        scientific_luminaries: "scientific-luminaries", medical_luminaries: "medical-luminaries",
        mental_hygiene_movement: "mental-hygiene", progressive_reform: "progressive-reform",
        refugee_scholars: "refugee-scholars", apa_presidents: "apa-presidents", politicians: "politicians",
        legal_scholars_judges: "legal-scholars", cultural_figures: "cultural-figures", psychologists: "psychologists",
        g2_lineage: "second-generation", problematic: "problematic", top_significance: "most-documented",
        psychical_research: "psychical-research", heterodox_movements: "heterodox-movements",    // PART 185
        pre_hopkins: "pre-hopkins"                                                                // PART 256
      };
      const DEFAULT_KEY = "medical_luminaries";
      const cards = [...track.children].filter(el => el.classList.contains("cluster-card"));
      const slugOf = i => SLUGS[clusters[i].key] || clusters[i].key.replace(/_/g, "-");
      const onTab = () => /^#clusters(\/|$)/.test(window.location.hash);
      const fromHash = () => {
        const m = /^#clusters\/([^/?#]+)/.exec(window.location.hash);
        if (!m) return -1;
        let s;
        try { s = decodeURIComponent(m[1]).toLowerCase(); } catch (e) { return -1; }
        return clusters.findIndex((c, i) => slugOf(i) === s || c.key === s);
      };
      mount.classList.add("cp-mode");
      const tabsH = () => { const t = document.querySelector(".tabs"); return t ? t.getBoundingClientRect().height : 0; };
      const toTop = el => { const top = el.getBoundingClientRect().top - tabsH() - 12; if (top < 0) window.scrollTo({ top: window.scrollY + top }); };

      // the overlay: a modal dialog holding the 18 cluster cards
      const dlg = MD.el("dialog", { class: "cp-dialog", "aria-labelledby": "cp-dialog-title" });
      dlg.innerHTML = '<div class="cp-dialog-head"><h3 id="cp-dialog-title">Choose a cluster</h3>' +
        '<button type="button" class="cp-dialog-close" aria-label="Close">×</button></div>' +
        '<div class="cp-index">' + clusters.map((c, i) => '<button type="button" class="cp-icard" data-i="' + i + '" style="border-left-color:' + getComputedStyle(cards[i]).borderLeftColor + '">' +
          '<span class="cp-iname">' + escP(c.title) + '</span><span class="cp-icount">' + MD.fmtInt(c.members) + "</span>" +
          '<span class="cp-iline" title="' + escP(firstSentence(c)) + '">' + escP(firstSentence(c)) + "</span></button>").join("") + "</div>";
      mount.appendChild(dlg);
      const icards = [...dlg.querySelectorAll(".cp-icard")];
      dlg.querySelector(".cp-dialog-close").onclick = () => dlg.close();
      // a click on the backdrop reaches the dialog itself, outside its box
      dlg.addEventListener("click", e => {
        if (e.target !== dlg) return;
        const r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
      });

      let cur = -1;
      const show = i => {
        cur = i;
        cards.forEach((el, j) => el.classList.toggle("cp-current", j === i));
        icards.forEach((b, j) => { if (j === i) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
        const we = cards[i].querySelector(".cw-wall");      // a wall hidden until now fits itself here
        if (we && we.__refit) we.__refit();
        if (onTab() && window.location.hash !== "#clusters/" + slugOf(i)) history.replaceState(null, "", "#clusters/" + slugOf(i));
      };
      icards.forEach(b => b.onclick = () => {
        const i = +b.dataset.i;
        dlg.close();
        show(i);
        toTop(carouselWrapper);
        const ch = cards[i].querySelector(".cp-choose");
        if (ch) ch.focus({ preventScroll: true });
      });
      cards.forEach(card => {
        const choose = MD.el("button", { type: "button", class: "cp-choose", "aria-haspopup": "dialog" });
        choose.innerHTML = '<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true" focusable="false"><rect x="1" y="1" width="5" height="5" rx="1"/>' +
          '<rect x="8" y="1" width="5" height="5" rx="1"/><rect x="1" y="8" width="5" height="5" rx="1"/><rect x="8" y="8" width="5" height="5" rx="1"/></svg>Choose a cluster';
        choose.onclick = () => {
          dlg.showModal();
          if (icards[cur]) icards[cur].focus();
        };
        const p1 = card.querySelector(".cc-panel-1") || card;
        p1.insertBefore(choose, p1.firstChild);
      });
      // a link or a typed URL naming another cluster switches to it; the bare #clusters
      // (the tab's own link) gets the current cluster written back into the URL
      window.addEventListener("hashchange", () => {
        if (!onTab()) return;
        const i = fromHash();
        if (i >= 0 && i !== cur) { if (dlg.open) dlg.close(); show(i); }
        else if (i < 0) history.replaceState(null, "", "#clusters/" + slugOf(cur));
      });
      const named = fromHash();
      show(named >= 0 ? named : Math.max(0, clusters.findIndex(c => c.key === DEFAULT_KEY)));
      // the overlap check measures every wall as rendered, so it shows all 16 clusters at once
      if (CHECK) cards.forEach(el => el.classList.add("cp-current"));
    }

    // PART 141 — cluster walls, now that the carousel is in the page
    // PART 192 — a dot clicked turns the carousel to the person's passport and brings it into view; a name clicked turns it
    // there too, and opens the drawer as before. PART 259 — a dot no longer scrolls the page: the dot and the name both open
    // the drawer only, and the carousel turns out of sight (its height is fixed, so nothing on the page moves)
    walls.forEach(({ c, wallEl, listEl, wallCaption, members, place, to }) => {
      if (CHECK_PASSPORTS) (MD.__wallPeople = MD.__wallPeople || {})[c.key] = members.map(m => ({ id: m.id, via: m.via, name: m.name, place: place(m) }));
      MD.clusterWall.mount(wallEl, listEl, members, {
        key: c.key, title: c.title,
        // PART 196/198 — the dot and the name both open the shared person drawer
        onPick: m => { to(m, false); MD.openPersonDrawer(m.id, { from: "rings", cluster: c.key, namedIn: m.byNaming ? m.folders : null }); },
        onOpen: m => { to(m, false); MD.openPersonDrawer(m.id, { from: "rings", cluster: c.key, namedIn: m.byNaming ? m.folders : null }); },
        caption: L => {
          const named = members.filter(m => m.byNaming).length;
          wallCaption.textContent = MD.fmtInt(members.length) + (members.length === 1 ? " person" : " people") + " on " + L.rings.length +
            " ring" + (L.rings.length === 1 ? "" : "s") + "." +
            (named ? " " + named + (named === 1 ? " is" : " are") + " placed by folders naming them." : "");
        }
      });
    });
    if (CHECK) MD.clusterWall.writeReport();
  }

  // PART 7.15.n Substep 3.b — carousel arrow nav (click + wrap-around).
  // Guards against re-init: if the wrapper element is missing children,
  // no-op. currentIndex lives in closure; no persistence across re-renders.
  // PART 66 — generalised from the cluster-carousel-only helper into
  // initCarouselNav so the Overview chart carousel (data-chart-carousel)
  // can reuse the identical prev/next + wrap-around + translateX(-i*100%)
  // mechanics without a second implementation. (PART 152 — the Clusters tab
  // no longer uses it: one cluster at a time, opened from an index of cards.)
  // cardSelector defaults to '.cluster-card'. onChange fires after
  // every advance (arrow click OR setIndex from a dot) with (index,
  // slideEl); the chart carousel uses it to run Plotly.Plots.resize on the
  // now-visible slide's Plotly chart-frames — Plotly measures 0-width
  // inside a translateX(-100%) off-viewport track once the slide comes
  // back in, so re-measurement on show is load-bearing.
  function initCarouselNav(wrapper, opts) {
    if (!wrapper) return null;
    opts = opts || {};
    const cardSelector = opts.cardSelector || '.cluster-card';
    const onChange     = typeof opts.onChange === 'function' ? opts.onChange : null;

    const track    = wrapper.querySelector('[data-carousel-track]');
    const prevBtn  = wrapper.querySelector('[data-carousel-arrow="prev"]');
    const nextBtn  = wrapper.querySelector('[data-carousel-arrow="next"]');
    if (!track || !prevBtn || !nextBtn) return null;

    const cards = track.querySelectorAll(cardSelector);
    const N = cards.length;
    if (N === 0) return null;

    let currentIndex = 0;
    const applyTransform = () => {
      track.style.transform = `translateX(-${currentIndex * 100}%)`;
      if (onChange) onChange(currentIndex, cards[currentIndex]);
    };
    const setIndex = (i) => {
      currentIndex = ((i % N) + N) % N;
      applyTransform();
    };
    const goPrev = () => setIndex(currentIndex - 1);
    const goNext = () => setIndex(currentIndex + 1);

    prevBtn.addEventListener('click', goPrev);
    nextBtn.addEventListener('click', goNext);
    applyTransform();
    return { setIndex, getIndex: () => currentIndex, count: N };
  }

  // PART 66 — Chart carousel on the Overview tab. HTML lives in index.html
  // under [data-chart-carousel]; four .chart-carousel-slide children carry
  // the three live Plotly charts + the diffusion-map still. Called at the
  // end of MD.tabInit.overview so Plotly.newPlot has already resolved for
  // each chart div — Plotly.Plots.resize is a no-op on divs without
  // _fullLayout.
  function initChartCarousel() {
    const w = document.querySelector('.chart-carousel-wrapper[data-chart-carousel]');
    // J-9 (D12) — the stills have alt="" (index.html). PART 307/308: every still's picture link is hidden
    // from screen readers and out of the tab order; its caption's "Open the … tab" link opens the tab, so
    // nothing here describes the picture links any more (J-9 had pointed each at its caption).
    // PART 307 (task 25) — the Meyer slide's passport paper and photo corners (js/meyer_passport.js)
    if (w && MD.meyerPassport) MD.meyerPassport.dress(w);
    // PART 160 — 'tallest': the stills share one 20:11 image size, but their captions run
    // to different lengths (the Individuals caption is a line shorter), so sizing to the
    // current slide would change the carousel's height between slides.
    initChartCarouselIn(w, { hold: 'tallest' });
  }
  // PART 121 — the same carousel for any wrapper. hold: 'current' sizes the
  // viewport to the visible slide (the Homepage, PART 70); 'tallest' holds
  // the tallest slide's height throughout, so the page does not jump when
  // the slide changes (the Overview carousels).
  function initChartCarouselIn(wrapper, opts) {
    if (!wrapper) return;
    const hold = (opts && opts.hold) || 'current';
    const dotsHost = wrapper.querySelector('.chart-carousel-dots');
    const counter  = wrapper.querySelector('.chart-carousel-counter');
    const slides   = wrapper.querySelectorAll('.chart-carousel-slide');
    const N = slides.length;
    const dots = [];
    // PART 307 (task 25) — the Homepage's filmstrip (the researcher's pick B4) in place of the dots: a thumbnail per slide,
    // its picture and its name (data-carousel-name), built from the slides like the dots. With it come the slides' names
    // for screen readers ("slide 2 of 7: Overview"), an announcement of each change, the arrow keys and a swipe (below).
    const strip = wrapper.querySelector('.chart-carousel-strip');
    const live  = wrapper.querySelector('[data-carousel-live]');
    const names = Array.from(slides, sl => sl.dataset.carouselName || '');
    let started = false;                       // the first show is the page opening, not a change to announce

    if (strip && strip.children.length === 0) {
      slides.forEach((sl, i) => {
        const pic = sl.querySelector('img');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chart-carousel-thumb' + (sl.classList.contains('meyer-slide') ? ' is-portrait' : '');
        btn.setAttribute('aria-label', 'Slide ' + (i + 1) + ' of ' + N + ': ' + names[i]);
        const img = document.createElement('img');
        img.src = pic ? pic.getAttribute('src') : '';
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        const label = document.createElement('span');
        label.textContent = names[i];
        btn.append(img, label);
        strip.appendChild(btn);
        dots.push(btn);
        sl.setAttribute('role', 'group');
        sl.setAttribute('aria-roledescription', 'slide');
        sl.setAttribute('aria-label', (i + 1) + ' of ' + N + ': ' + names[i]);
      });
    }

    if (dotsHost && dotsHost.children.length === 0) {
      for (let i = 0; i < N; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chart-carousel-dot';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-label', 'Show chart ' + (i + 1) + ' of ' + N);
        dotsHost.appendChild(btn);
        dots.push(btn);
      }
    }

    const viewport = wrapper.querySelector('.chart-carousel-viewport');

    // Track the currently visible slide so window-resize and image-load
    // callbacks can re-measure without going through carousel.setIndex.
    let currentSlideEl = slides[0];

    function syncViewportHeight(slideEl) {
      if (!viewport || !slideEl) return;
      // PART 302 (task 15) — a slide marked data-carousel-height="own" (the Homepage's Meyer slide, text beside a
      // photograph) is left out of 'tallest': the others keep one height between them, and the card grows only while
      // that slide is shown and taller than they are (on a narrow screen), never leaving the stills a blank band
      const h = hold === 'tallest'
        ? Math.max(0, slideEl.getBoundingClientRect().height,
                   ...Array.from(slides, sl => sl.dataset.carouselHeight === 'own' ? 0 : sl.getBoundingClientRect().height))
        : slideEl.getBoundingClientRect().height;
      if (h > 0) viewport.style.height = h + 'px';
    }

    const carousel = initCarouselNav(wrapper, {
      cardSelector: '.chart-carousel-slide',
      onChange: (idx, slideEl) => {
        currentSlideEl = slideEl;
        // J-5 (D7): the slides out of view are inert, so Tab stays on the one shown (and the counter with it)
        slides.forEach((sl, i) => { sl.inert = i !== idx; });
        // Plotly resize on the just-shown slide. .chart-frame that never
        // finished newPlot lacks _fullLayout and is quietly skipped —
        // matches the existing resizePlotlyChartsIn guard in js/app.js.
        if (slideEl && typeof Plotly !== 'undefined' && Plotly.Plots) {
          slideEl.querySelectorAll('.chart-frame').forEach(gd => {
            if (gd && gd._fullLayout) {
              try { Plotly.Plots.resize(gd); }
              catch (e) { console.warn('[chart-carousel resize ' + gd.id + ']', e); }
            }
          });
        }
        // PART 70 fix 2 — the track keeps every slide mounted at flex 0 0
        // 100% so their intrinsic heights differ (image slide ~710, chart
        // slides 614-654). Without an explicit viewport height, the flex
        // row grows to the TALLEST child and every other slide has a
        // trailing band. Set the viewport height to the currently visible
        // slide's height on every slide change so the outer card shrinks
        // to the content. CSS transition on `.chart-carousel-viewport`
        // handles the visual settle.
        syncViewportHeight(slideEl);
        dots.forEach((d, i) => {
          d.setAttribute('aria-current', i === idx ? 'true' : 'false');
          if (d.getAttribute('role') === 'tab') d.setAttribute('aria-selected', i === idx ? 'true' : 'false');
        });
        if (counter) counter.textContent = (idx + 1) + ' / ' + N;
        if (strip) {
          // the buttons say where they go; a change is read out once; the shown thumbnail is kept in view, scrolling
          // the strip only (on a phone it is wider than the screen), never the page
          const prev = wrapper.querySelector('[data-carousel-arrow="prev"]'), next = wrapper.querySelector('[data-carousel-arrow="next"]');
          if (prev) prev.setAttribute('aria-label', 'Previous slide: ' + names[(idx - 1 + N) % N]);
          if (next) next.setAttribute('aria-label', 'Next slide: ' + names[(idx + 1) % N]);
          if (live && started) live.textContent = 'Slide ' + (idx + 1) + ' of ' + N + ': ' + names[idx];
          const t = dots[idx];
          if (t) {
            const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
            strip.scrollTo({ left: Math.max(0, t.offsetLeft - (strip.clientWidth - t.offsetWidth) / 2), behavior: reduce ? 'auto' : 'smooth' });
          }
        }
      }
    });
    started = true;

    if (carousel) {
      dots.forEach((d, i) => {
        d.addEventListener('click', () => carousel.setIndex(i));
      });
    }

    if (carousel && strip) {
      // PART 307 — the arrow keys, Home and End move between slides while previous, next or a thumbnail has focus; on the
      // strip the focus follows the slide shown (without scrolling: that would cut short the strip's own scroll to it)
      wrapper.addEventListener('keydown', e => {
        if (!e.target.closest('[data-carousel-arrow], .chart-carousel-thumb')) return;
        const i = carousel.getIndex();
        const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: N - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        carousel.setIndex(to);
        if (e.target.closest('.chart-carousel-thumb')) dots[carousel.getIndex()].focus({ preventScroll: true });
      });
      // a sideways swipe on the card (touch or pen) changes the slide; vertical scrolling stays with the page (css
      // touch-action: pan-y), and the swipe is not also taken as a click on the still
      let sx = 0, sy = 0, pid = null, swallow = false;
      viewport.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse') return;
        pid = e.pointerId; sx = e.clientX; sy = e.clientY;
      });
      viewport.addEventListener('pointerup', e => {
        if (e.pointerId !== pid) return;
        pid = null;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
          carousel.setIndex(carousel.getIndex() + (dx < 0 ? 1 : -1));
          swallow = true;
          setTimeout(() => { swallow = false; }, 400);
        }
      });
      viewport.addEventListener('pointercancel', () => { pid = null; });
      viewport.addEventListener('click', e => { if (swallow) { e.preventDefault(); e.stopPropagation(); } }, true);
    }

    // Re-sync viewport height when:
    //   1. The image slide's picture finishes downloading (its intrinsic
    //      height jumps from the img[width/height]-reserved box to whatever
    //      the natural 14:6 ratio renders at at the current card width);
    //   2. The window resizes (chart layout.height is fixed but the image
    //      slide's height changes with card width because the img is
    //      100 %/aspect-ratio-driven).
    slides.forEach(slide => {
      const img = slide.querySelector('img');
      if (img && !img.complete) {
        img.addEventListener('load', () => {
          if (slide === currentSlideEl) syncViewportHeight(slide);
        }, { once: true });
      }
    });
    let _resizeT = null;
    window.addEventListener('resize', () => {
      clearTimeout(_resizeT);
      _resizeT = setTimeout(() => syncViewportHeight(currentSlideEl), 100);
    });
  }

  // 3.a-v2 — clean admin markers out of hist_sig_note for card display. PART 147: the
  // shared MD.cleanInternalNote (js/utils.js), which also catches the tag families this
  // version missed ([Stage …], inline [PART …], [content-warning:…], [synthetic_row:…] …).
  function cleanHistSigNote(raw) {
    return MD.cleanInternalNote(raw);
  }

  // 3.a-v2 — v5 country name → ISO 3166-1 alpha-2 code → Unicode emoji flag.
  // Prefers analytical_origin_country (97% v5 coverage; diaspora-oriented) over
  // country (correspondence-time location). Unknown-country fallback to text
  // badge handled by caller.
  const COUNTRY_ISO = {
    "USA": "US", "United States": "US",
    "Canada": "CA",
    "UK": "GB", "United Kingdom": "GB", "England": "GB", "Scotland": "GB", "Wales": "GB",
    "Germany": "DE", "Prussia": "DE",
    "France": "FR",
    "Italy": "IT",
    "Netherlands": "NL", "Holland": "NL",
    "Belgium": "BE",
    "Austria": "AT", "Austria-Hungary": "AT",
    "Switzerland": "CH",
    "Norway": "NO", "Sweden": "SE", "Denmark": "DK", "Finland": "FI", "Iceland": "IS",
    "Spain": "ES", "Portugal": "PT",
    "Russia": "RU", "USSR": "RU", "Soviet Union": "RU",
    "Poland": "PL", "Hungary": "HU", "Czechoslovakia": "CZ",
    "Yugoslavia": "RS", "Serbia": "RS", "Croatia": "HR",
    "Greece": "GR", "Turkey": "TR", "Bulgaria": "BG", "Romania": "RO",
    "Ireland": "IE",
    "Japan": "JP", "China": "CN", "India": "IN", "Pakistan": "PK",
    "Brazil": "BR", "Argentina": "AR", "Mexico": "MX", "Chile": "CL",
    "Peru": "PE", "Colombia": "CO", "Venezuela": "VE", "Uruguay": "UY",
    "Costa Rica": "CR", "Guatemala": "GT", "Cuba": "CU", "El Salvador": "SV",
    "Thailand": "TH", "South Africa": "ZA", "Australia": "AU", "New Zealand": "NZ",
    "Israel": "IL", "Egypt": "EG", "Iran": "IR", "Iraq": "IQ",
    "Philippines": "PH", "Indonesia": "ID", "Malaysia": "MY", "Vietnam": "VN",
    "South Korea": "KR", "Korea": "KR"
  };
  function countryToFlag(record) {
    const name = record.analytical_origin_country || record.birthplace_country || record.country;
    if (!name) return { emoji: "", code: "" };
    const trimmed = String(name).trim();
    const iso = COUNTRY_ISO[trimmed];
    if (!iso) return { emoji: "", code: trimmed.slice(0, 3).toUpperCase() };
    const emoji = String.fromCodePoint(...iso.split("").map(c => 127397 + c.charCodeAt(0)));
    return { emoji, code: iso };
  }

  // PART 8 Substep 3.a — render a passport/HUD member card for a single
  // record. Static (no click behavior) at 3.a; interactivity + rolodex
  // positioning + full-corpus population land in Substeps 3.c–3.e. Uses
  // MD.portraits manifest for image path + attribution; falls back to a
  // silhouette SVG when no portrait is available.
  // 3.a-v2: hist_sig_note cleaned via cleanHistSigNote; institutional stamp
  // replaced by nationality flag emoji (or 3-letter fallback badge).
  // 3.a-v9 — country label → ISO 3166-1 alpha-2 for flag emoji. Covers the
  // common citizenships in the Meyer corpus; historical polities collapse to
  // their present-day successor where an unambiguous flag exists.
  const COUNTRY_ISO2 = {
    "Canada": "CA", "United States": "US", "United States of America": "US",
    "United Kingdom": "GB", "England": "GB", "Scotland": "GB", "Wales": "GB", "Ireland": "IE",
    "Germany": "DE", "France": "FR", "Austria": "AT", "Austria-Hungary": "AT", "Hungary": "HU",
    "Switzerland": "CH", "Russia": "RU", "Soviet Union": "RU", "Poland": "PL",
    "Netherlands": "NL", "Italy": "IT", "Spain": "ES", "Portugal": "PT",
    "British India": "IN", "India": "IN", "China": "CN", "Japan": "JP",
    "Australia": "AU", "New Zealand": "NZ", "South Africa": "ZA",
    "Sweden": "SE", "Norway": "NO", "Denmark": "DK", "Finland": "FI",
    "Belgium": "BE", "Czechoslovakia": "CZ", "Yugoslavia": "RS",
    "Romania": "RO", "Bulgaria": "BG", "Greece": "GR", "Turkey": "TR",
    "Brazil": "BR", "Argentina": "AR", "Mexico": "MX", "Cuba": "CU",
    "Ottoman Empire": "TR", "Russian Empire": "RU", "Prussia": "DE",
    "Kingdom of Italy": "IT", "German Empire": "DE", "Weimar Republic": "DE"
  };
  // 3.e-r2 Task A — per-record portrait framing overrides with COVER-FLOOR
  // clamping. Invariant: image always fills the 400×240 window (no exposed
  // card background). Scale 1.0 = cover-fit = the floor.
  //
  //   shiftDown X%   → shift crop origin down X points from the 20% baseline
  //                    (via object-position: center (20 + X)%). Purely a
  //                    reposition — image still fills the window.
  //   zoomOut X%     → intended scale (1 - X/100). Because the default IS
  //                    already at cover-fit (scale 1.0), any zoom-out target
  //                    below 1.0 would expose background and violate the
  //                    invariant → CLAMP to 1.0, emit `clamped: true`. No
  //                    visual change from clamped records.
  //   zoomIn X%      → scale (1 + X/100). No clamp; only crops tighter,
  //                    invariant preserved because cover already fills.
  //
  // Direction terminology matches researcher intent. When you actually want
  // MORE of the source visible without gaps, this mechanism will clamp and
  // report — the underlying trade-off (cover-fit already showing max source)
  // becomes visible in the report rather than surfacing as a broken card.
  const PORTRAIT_FRAMING_OVERRIDES = {
    "I/734":    { shiftDown: 10 },   // J.B. Collip (dormant under full-bleed)
    "I/1828":   { zoomOut: 20 },     // Cordell Hull (dormant under full-bleed)
    "I/1973":   { shiftDown: 15 },   // Rufus M. Jones (dormant under full-bleed)
    "I/2713":   { zoomOut: 30 },     // George Minot (dormant)
    "I/2766":   { zoomOut: 10 },     // Thomas Hunt Morgan (dormant)
    "I/3524":   { zoomOut: 15 },     // C.S. Sherrington (dormant)
    "I/4016":   { zoomOut: 30 },     // G.H. Whipple (dormant)
    "KC_100":   { zoomOut: 20 },     // Albert Einstein (dormant)
    "EXT/0626": { zoomOut: 10 },     // Julius Wagner-Jauregg (dormant)
    "I/3029":   { zoomOut: 15 },     // I.P. Pavlov (dormant)
    // 3.m B.6 — object-position X control revived for horizontal crop shift.
    // objectX is a 0-100 percentage where 50 = default (center); <50 shifts
    // crop LEFT (shows more of the left side of the source image); >50 shifts
    // RIGHT. Active under full-bleed cover-fit.
    "I/395":    { objectX: 25 },     // Edwin G. Boring — face sits on the LEFT of source; shift crop left
  };
  const PORTRAIT_BASELINE_Y = 20;    // matches .member-card-portrait img default
  const PORTRAIT_BASELINE_X = 50;

  function resolvePortraitFraming(unit) {
    const o = PORTRAIT_FRAMING_OVERRIDES[unit];
    if (!o) return null;
    let objectY = PORTRAIT_BASELINE_Y;
    let objectX = PORTRAIT_BASELINE_X;
    if (o.shiftDown) objectY = Math.min(100, PORTRAIT_BASELINE_Y + o.shiftDown);
    if (typeof o.objectX === "number") objectX = Math.max(0, Math.min(100, o.objectX));
    let scale = 1.0;
    let clamped = false;
    if (typeof o.zoomIn === "number")  scale = 1 + (o.zoomIn / 100);
    if (typeof o.zoomOut === "number") {
      const desired = 1 - (o.zoomOut / 100);
      if (desired < 1.0) { scale = 1.0; clamped = true; }
      else scale = desired;
    }
    return { objectX, objectY, scale, clamped, requested: o };
  }

  function countryNameToIso2(name) {
    if (!name) return null;
    const first = String(name).split(/[,;/]/)[0].trim();
    return COUNTRY_ISO2[first] || null;
  }

  // 3.g-r2 Task 3 — build the Meyer Correspondence bio-line for any record
  // type. v5 Series I records carry date_start/end + total_folders directly.
  // KC records point at an institutional_unit (II/…, III/…); look that up in
  // v5 series data for its correspondence-count. EXT records carry
  // source_references — a list of {unit, folder, date_range} mentions in
  // other correspondents' folders; aggregate the earliest range + folder
  // count + primary unit ("and others" when there are additional references).
  function buildMeyerCorrLine(rec) {
    if (!rec) return null;
    // PART 204 (task 9) — a synthetic record standing for a key contact (Beers, Laughlin: data/same_person.json G6) has no
    // finding-aid unit of its own: its line is the key contact's, the institution's folders naming them
    if (rec.unit && /^SYNTH\//.test(rec.unit) && MD.person) {
      const kcId = MD.person.records(rec.unit).find(x => x.startsWith("KC_"));
      const kc = kcId && ((MD.data && MD.data.keycontacts) || []).find(k => k.keycontact_id === kcId);
      if (kc) return buildMeyerCorrLine(kc);
    }
    // 3.q — folder count receives visual weight via a wrapping <span>. Sentinel
    // markers __FCSPAN__…__/FCSPAN__ let us build parts as strings, then swap
    // to real HTML at return time (after HTML-escaping the rest).
    const _corrEsc = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
    const _corrHtml = (parts) => ({
      html: parts.map(p => _corrEsc(p).replace(/__FCSPAN__(.+?)__\/FCSPAN__/g, '<span class="member-card-folder-count">$1</span>')).join(" · ")
    });
    // Series I / II / III direct — accepts partial date info (Minot I/2713
    // has folders but no dates); render whatever's populated.
    if (rec.unit && (rec.date_start || rec.date_end || rec.total_folders)) {
      const parts = [];
      if (rec.date_start || rec.date_end) {
        const ds = rec.date_start, de = rec.date_end;
        parts.push(!ds ? String(de) : !de ? String(ds) : ds === de ? String(ds) : `${ds}–${de}`);
      }
      const folders = rec.total_folders;
      if (folders && folders > 0) parts.push(`__FCSPAN__${folders} folder${folders === 1 ? "" : "s"}__/FCSPAN__`);
      // PART 204 (task 9) — a person with two Series I units (data/same_person.json): folders added, dates spanned, both units
      parts.push((rec.person_units || [rec.unit]).map(u => String(u)).join(", "));
      return _corrHtml(parts);
    }
    // KC — resolve institutional_unit
    if (rec.keycontact_id && rec.institutional_unit) {
      const iu = rec.institutional_unit;
      const iuRec = (MD.data && MD.data.allSeries || []).find(x => x.unit === iu);
      if (iuRec && (iuRec.date_start || iuRec.date_end)) {
        const range = iuRec.date_start === iuRec.date_end
          ? String(iuRec.date_start || iuRec.date_end)
          : `${iuRec.date_start}–${iuRec.date_end}`;
        const folders = iuRec.total_folders;
        const parts = [range];
        if (folders && folders > 0) parts.push(`__FCSPAN__${folders} folder${folders === 1 ? "" : "s"}__/FCSPAN__`);
        parts.push(iu);
        return _corrHtml(parts);
      }
      // Institutional unit resolved but no dates — still cite the unit
      return `${iu}`;
    }
    // EXT — aggregate source_references
    if (rec.ext_id && Array.isArray(rec.source_references) && rec.source_references.length) {
      const refs = rec.source_references;
      const parseYear = (dr) => {
        const m = String(dr || "").match(/(\d{4})/);
        return m ? parseInt(m[1], 10) : 9999;
      };
      const sorted = refs.slice().sort((a, b) => parseYear(a.date_range) - parseYear(b.date_range));
      const earliest = sorted[0];
      const range = earliest.date_range ? String(earliest.date_range).replace(/-/g, "–") : "";
      const uniqueFolders = new Set(refs.map(r => (r.unit || "") + "|" + (r.folder || "")));
      const nFolders = uniqueFolders.size;
      const primaryUnit = earliest.unit ? String(earliest.unit) : "";
      const parts = [];
      if (range) parts.push(range);
      if (nFolders > 0) parts.push(`__FCSPAN__${nFolders} folder${nFolders === 1 ? "" : "s"}__/FCSPAN__`);
      if (primaryUnit) parts.push(primaryUnit + (refs.length > 1 ? " and others" : ""));
      return parts.length ? _corrHtml(parts) : null;
    }
    return null;
  }

  // PART 104 — card / drawer name. Keycontact records carry `name`, not
  // `display_name`; show it without the finding aid's trailing subject
  // ("… re research") via the shared MD.splitKeycontactName.
  // PART 141 — a Phipps roster entry's years, "1935–1936" or "1919"; the roster also
  // holds "Unknown" and "X", which are not years.
  function phippsYears(r) {
    // PART 268 — the master's stays where the entry carries them (a second stay, or years joined by the researcher's rulings)
    if (r.phipps_stays && r.phipps_stays.length) return MD.phippsStaysText(r.phipps_stays, r.phipps_arrival_also);
    const ys = [r.phipps_arrival, r.phipps_departure].map(v => String(v == null ? "" : v).trim())
      .filter(v => /^\d{4}$/.test(v)).filter((v, i, a) => a.indexOf(v) === i);
    return ys.join("–");
  }

  // S7 — a lone capital initial takes its full stop at display ("Alan M Chesney" → "Alan M. Chesney"), and a run of
  // initials closes up ("J. B." → "J.B."), as the cluster texts print them; the data keep their spelling
  const initialStops = s => String(s == null ? "" : s).replace(/\b([A-Z])(?=\s|$)/g, "$1.").replace(/\b([A-Z]\.)\s+(?=[A-Z]\.)/g, "$1");
  function memberName(record, fallback) {
    if (record.keycontact_id && !record.display_name) {
      return initialStops(MD.splitKeycontactName(record.name).name || fallback);
    }
    return initialStops(record.display_name || record.name || fallback);
  }

  // PART 168 — the Problematic Figures legend's pyramid, fetched once and inlined by createCard
  let legendSvgPromise = null;
  const legendSvg = () => legendSvgPromise || (legendSvgPromise =
    fetch("images/legends/tier_pyramid.svg", { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error("tier_pyramid.svg " + r.status); return r.text(); }));
  // PART 168 — index.html?check=passports exposes the carousel's card builder (scripts/check_passports.py)
  const CHECK_PASSPORTS = /[?&]check=passports(&|$)/.test(window.location.search);

  // PART 171 — keep the added fields that fit: drop them, lowest priority first, until the last line
  // clears the footer by 8 px with the footer in its place; record what stayed and what went
  function fitPassportFields(cardEl) {
    const left = cardEl.querySelector(".passport-page-left"), foot = left && left.querySelector(".member-card-footer");
    if (!left || !foot) return true;
    if (!left.getBoundingClientRect().height) return false;
    const padB = parseFloat(getComputedStyle(left).paddingBottom) || 0;
    const fits = () => {
      const lines = [...left.querySelectorAll(".member-card-bio-line")];
      if (!lines.length) return true;
      const last = Math.max(...lines.map(l => l.getBoundingClientRect().bottom));
      const f = foot.getBoundingClientRect(), p = left.getBoundingClientRect();
      return f.top - last >= 8 && f.bottom <= p.bottom - padB + 0.5;
    };
    // the added fields claim the room in priority order: each is kept if it fits with those already kept, else left off
    const dropped = [];
    if (!fits()) {
      const opt = [...left.querySelectorAll(".member-card-bio-line[data-optional]")].sort((a, b) => a.dataset.optional - b.dataset.optional);
      opt.forEach(l => { l.style.display = "none"; });
      opt.forEach(l => {
        l.style.display = "";
        if (!fits()) { dropped.push(l.dataset.bioLabel); l.remove(); }
      });
    }
    cardEl.dataset.fieldsAdded = [...left.querySelectorAll(".member-card-bio-line[data-optional]")].map(l => l.dataset.bioLabel).join(",");
    cardEl.dataset.fieldsDropped = dropped.join(",");
    return true;
  }

  // a passport's clusters: the cluster's members, and the Series I records standing for its roster entries (PART 193)
  const memberOfCluster = (cl, unit) => !!(cl && cl.members_set &&
    (cl.members_set.has(unit) || cl.members_set.has(MD.person ? MD.person.of(unit) : unit)));
  MD.memberOfCluster = memberOfCluster;
  function renderMemberCard(record, opts) {
    opts = opts || {};
    if (!record) return document.createDocumentFragment();
    const unit = record.unit || record.ext_id || record.keycontact_id || "";
    const portraitManifest = (MD.portraits && MD.portraits[unit]) || {};
    const imagePath = portraitManifest.image_path;
    const attributionText = portraitManifest.attribution_text;
    const sigManifest = (MD.signatures && MD.signatures[unit]) || {};
    const sigPath = sigManifest.signature_path;
    const sigAttribution = sigManifest.attribution_text;

    // 3.f — passport spread: landscape card, two-page layout. Left page carries
    // name + typeset biographical fields; right page carries the framed inset
    // photo (natural aspect, no cover-crop) + optional signature underneath.
    const cardEl = MD.el("article", {
      class: "member-card member-passport-spread",
      "data-unit-id": unit
    });

    // PART 171 — the category and round Problematic Figure stamps are gone: the cluster stamps
    // (js/passport_stamps.js) are placed after layout, with the severity letter on the Problematic
    // Figures stamp.

    // ---------- LEFT PAGE ---------- (text)
    const pageLeft = MD.el("div", { class: "passport-page passport-page-left" });
    // 3.j-r2 Task 3a — fallback chain: display_name → name (KC layer uses
     // `name` not `display_name`, e.g. KC_100 Einstein) → unit id.
    const cardName = memberName(record, unit);
    pageLeft.appendChild(MD.el("h4", { class: "member-card-name", text: cardName }));

    const bio = MD.el("div", { class: "member-card-bio" });
    const addBioLine = (label, value) => {
      if (value == null || value === "") return;
      const isHtml = value && typeof value === "object" && typeof value.html === "string";
      if (!isHtml && !String(value)) return;
      const slug = String(label).toLowerCase().replace(/\s+/g, "-");
      const line = MD.el("div", { class: "member-card-bio-line", data: { bioLabel: slug } });
      line.appendChild(MD.el("span", { class: "member-card-bio-label", text: label }));
      const valAttrs = { class: "member-card-bio-value" };
      if (isHtml) valAttrs.html = value.html;
      else valAttrs.text = String(value);
      line.appendChild(MD.el("span", valAttrs));
      bio.appendChild(line);
      return line;
    };
    const enrichment = (MD.enrichment && MD.enrichment[unit]) || {};

    // Format Wikidata date "1849-07-12" → "July 12, 1849"
    const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    const formatFullDate = (iso) => {
      if (!iso || typeof iso !== "string") return "";
      const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return iso;
      const year = m[1], month = parseInt(m[2], 10) - 1, day = parseInt(m[3], 10);
      if (month < 0 || month > 11) return year;
      return `${MONTHS[month]} ${day}, ${year}`;
    };
    const yearOf = (iso) => {
      if (!iso || typeof iso !== "string") return null;
      const m = iso.match(/^(\d{4})/);
      return m ? parseInt(m[1], 10) : null;
    };
    const listToString = (v) => Array.isArray(v) ? v.filter(x => x && !/^Q\d+$/.test(String(x))).slice(0, 3).join(", ") : (v || "");
    // Render-time country normalization: fold "United States" / "United States
    // of America" / "U.S." / "US" / "USA" into a single "U.S.A." form wherever
    // they appear as a whole token (whole string, first token before a comma,
    // last token after a comma, or any comma-separated element). No data file
    // is modified.
    const normalizeCountryStr = (s) => {
      if (!s) return s;
      return String(s)
        .replace(/\bUnited States of America\b/gi, "U.S.A.")
        .replace(/\bUnited States\b/gi, "U.S.A.")
        .replace(/\bUSA\b/g, "U.S.A.")
        .replace(/\bU\.S\.(?!A)(?=$|\s|,)/g, "U.S.A.")
        .replace(/(^|[\s,])US(?=$|\s|,)/g, "$1U.S.A.");
    };

    // PART 237 (the researcher's standing rule, task 19): where the record and Wikidata agree against the article, both
    // dates are shown, the article's in birth_date / death_date and the other in birth_date_also / death_date_also
    // (data/manual_enrichment_overrides.json): "1874 or 1875"; in the same year, "December 21 or 22, 1854".
    const formatEitherDate = (iso, also) => {
      if (!also) return formatFullDate(iso);
      const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""), b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(also || "");
      if (!a || !b) return formatFullDate(iso) + " or " + formatFullDate(also);
      if (a[1] !== b[1]) return [a[1], b[1]].sort().join(" or ");
      const [x, y] = [a, b].sort((p, q) => (p[2] + p[3]).localeCompare(q[2] + q[3]));
      if (+x[2] < 1 || +x[3] < 1 || +y[2] < 1 || +y[3] < 1) return a[1];
      return x[2] === y[2] ? `${MONTHS[+x[2] - 1]} ${+x[3]} or ${+y[3]}, ${a[1]}`
                           : `${MONTHS[+x[2] - 1]} ${+x[3]} or ${MONTHS[+y[2] - 1]} ${+y[3]}, ${a[1]}`;
    };
    // Born: prefer enrichment.birth_date + enrichment.birthplace; fall back to v5
    const enrichBirth = enrichment.birth_date;
    const enrichBirthplace = enrichment.birthplace;
    if (enrichBirth) {
      const parts = [formatEitherDate(enrichBirth, enrichment.birth_date_also)];
      if (enrichBirthplace) parts.push(normalizeCountryStr(String(enrichBirthplace)));
      addBioLine("Born", parts.join(" · "));
    } else if (record.dob) {
      const birthLoc = normalizeCountryStr([record.birthplace_city, record.birthplace_state_or_region, record.birthplace_country].filter(Boolean).join(", "));
      addBioLine("Born", birthLoc ? `${record.dob} · ${birthLoc}` : String(record.dob));
    } else if (enrichBirthplace || record.birthplace_country || record.birthplace_city) {
      // Birthplace only when date is missing
      const birthLoc = normalizeCountryStr(enrichBirthplace ||
        [record.birthplace_city, record.birthplace_state_or_region, record.birthplace_country].filter(Boolean).join(", "));
      addBioLine("Birthplace", birthLoc);
    }

    // Died: prefer enrichment.death_date + enrichment.deathplace; fall back to v5
    const enrichDeath = enrichment.death_date;
    const enrichDeathplace = enrichment.deathplace;
    if (enrichDeath) {
      const parts = [formatEitherDate(enrichDeath, enrichment.death_date_also)];
      if (enrichDeathplace) parts.push(normalizeCountryStr(String(enrichDeathplace)));
      addBioLine("Died", parts.join(" · "));
    } else if (record.year_of_death) {
      addBioLine("Died", String(record.year_of_death));
    }

    // Age at death (computed from enrichment dates). PART 196: it counts the birthday (it was the difference of the years,
    // one too many when the person died before their birthday that year). Wikidata keeps a date known only to the year as
    // 1 January or (PART 200) with 00 for its month and day, so where either date is one of those, or the death is known
    // only by its year, the birthday is not known and both possible ages are shown ("69 or 70").
    // PART 237: with two dates for either (the standing rule above), every age the pairs allow: "81 to 83", or where the
    // ages are not a run, each of them ("63, 65 or 66")
    const ages = new Set();
    const births = [enrichBirth, enrichment.birth_date_also].filter(Boolean);
    const deaths = enrichDeath ? [enrichDeath, enrichment.death_date_also].filter(Boolean) : [null];
    births.forEach(eb => deaths.forEach(ed => {
      const birthYear = yearOf(eb);
      const deathYear = yearOf(ed) || (record.year_of_death ? parseInt(String(record.year_of_death), 10) : null);
      if (!(birthYear && deathYear && deathYear > birthYear)) return;
      const md = iso => { const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? [+m[1], +m[2]] : null; };
      const b = md(eb), d = ed ? md(ed) : null;
      // PART 200: a month or day of 00 (Wikidata's other form for a date known only to the year) is not known either
      const exact = x => x && x[0] > 0 && x[1] > 0 && !(x[0] === 1 && x[1] === 1);
      const known = exact(b) && exact(d);
      const span = deathYear - birthYear;
      if (known) ages.add(d[0] < b[0] || (d[0] === b[0] && d[1] < b[1]) ? span - 1 : span);
      else { ages.add(span - 1); ages.add(span); }
    }));
    if (ages.size) {
      const a = [...ages].sort((x, y) => x - y);
      const run = a[a.length - 1] - a[0] === a.length - 1;
      addBioLine("Age at death", a.length === 1 ? String(a[0]) : a.length > 2 && run ? a[0] + " to " + a[a.length - 1]
                                 : a.slice(0, -1).join(", ") + " or " + a[a.length - 1]);
    }

    // Nationality: enrichment.citizenship + flag emoji inline (3.a-v9).
    // Derives ISO2 from the country name via a small lookup covering the
    // corpus's common citizenships; falls back to text-only when unresolved.
    if (enrichment.citizenship) {
      const rawCit = Array.isArray(enrichment.citizenship)
        ? enrichment.citizenship.filter(x => x && !/^Q\d+$/.test(String(x))).join(", ")
        : String(enrichment.citizenship);
      const citVal = normalizeCountryStr(rawCit);
      if (citVal) {
        const cc = countryNameToIso2(rawCit);
        let flag = "";
        if (cc && /^[A-Z]{2}$/.test(cc)) {
          flag = " " + String.fromCodePoint(0x1F1E6 + cc.charCodeAt(0) - 65,
                                            0x1F1E6 + cc.charCodeAt(1) - 65);
        }
        addBioLine("Nationality", citVal + flag);
      }
    }

    // Occupation (enrichment only; take first 3 for card readability).
    // 3.a-v9: Title-case each term ("physician" → "Physician").
    if (enrichment.occupation) {
      const arr = Array.isArray(enrichment.occupation) ? enrichment.occupation : [enrichment.occupation];
      const capped = arr.filter(x => x && !/^Q\d+$/.test(String(x))).slice(0, 3)
        .map(s => String(s).replace(/\b\w/g, ch => ch.toUpperCase()))
        .join(", ");
      if (capped) addBioLine("Occupation", capped);
    }

    // 3.f — Education from enrichment.education (Wikidata P69 "educated at").
    // Take first 2 items to keep the field one visual line.
    if (enrichment.education) {
      const arr = Array.isArray(enrichment.education) ? enrichment.education : [enrichment.education];
      const eduVals = arr.filter(x => x && !/^Q\d+$/.test(String(x))).slice(0, 2).join(", ");
      if (eduVals) addBioLine("Education", eduVals);
    }

    // 3.f — Known For from enrichment.known_for (Wikipedia infobox scrape).
    // Take first 2 items for card readability; drop trailing punctuation.
    // PART 154 — with no infobox Known For, the v5 claim to fame, internal tags
    // stripped (MD.cleanInternalNote). Display only; no data file changes.
    let kfVals = "";
    if (enrichment.known_for) {
      const arr = Array.isArray(enrichment.known_for) ? enrichment.known_for : [enrichment.known_for];
      kfVals = arr.filter(x => x && String(x).trim()).slice(0, 2).map(s => String(s).trim().replace(/[.;,]$/, "")).join(", ");
    }
    if (!kfVals && record.claim_to_fame) kfVals = MD.cleanInternalNote(record.claim_to_fame).replace(/[.;,]$/, "");
    if (kfVals) addBioLine("Known For", kfVals);

    // PART 171 — more of what the data holds. Each added line carries its priority; once the card
    // is laid out they are dropped, lowest priority first, where the page cannot hold them all
    // (fitPassportFields): written from 1, institution 2, role 3, series 4, papers held at 5,
    // awards 6, and, on a card showing two fields or fewer, its first folder's description 7.
    const listed = v => { const t = String(v == null ? "" : v).trim(); return !t || /^not listed$/i.test(t) ? "" : t; };
    const optLine = (label, value, priority) => { const l = addBioLine(label, value); if (l) l.dataset.optional = String(priority); return l; };
    const awardsArr = Array.isArray(enrichment.awards) ? enrichment.awards : (enrichment.awards ? [enrichment.awards] : []);
    optLine("Awards", awardsArr.filter(x => x && !/^Q\d+$/.test(String(x))).slice(0, 2).join(", "), 6);
    const institution = listed(record.primary_institution) || listed(record.institution_name);
    if (institution && institution.toLowerCase() !== String(cardName).trim().toLowerCase()) optLine("Institution", institution, 2);
    // the finding-aid heading's role (v5), or the one an institution's folder gives a key contact;
    // "?" and the transcription slip "xerox" (DRIFT_WATCH task 14) are not roles
    const role = [record.role_1, record.role_2, record.role_3].map(listed).filter(Boolean).join(", ") || listed(record.role);
    if (role && !/^(\?|xerox)$/i.test(role)) optLine("Role", role, 3);
    const writtenFrom = normalizeCountryStr([record.city, record.state, record.country].map(listed).filter(Boolean).join(", "));
    if (record.unit && writtenFrom) optLine("Written from", writtenFrom, 1);

    // Meyer correspondence — v5 direct; else KC via institutional_unit → II/III
    // lookup; else EXT via source_references aggregation. Same wire format
    // across all three ("date · N folders · unit"); no em-dashes / colons /
    // semicolons per 3.g-r2 spec.
    // PART 196 — a roster passport (task 19 preview): a Phipps cohort member with no unit in the finding aid. The years and
    // posts are the cohort master database's (data/roster_passports.json, scripts/build_roster_passports.py)
    const rp = record.roster_passport;
    if (rp) {
      const span = (a, b) => a && b ? (a === b ? String(a) : a + "–" + b) : String(a || b || "");
      // PART 266 (task 21) — born, died and the medical degree from the cohort master database (Cohort Master Totals and the
      // Career Trajectory sheet), with the Series I passports' labels, each only where the card has room
      const rf = rp.facts || {};
      // PART 267 — a second birth year from the master's own sources, both shown ("1901 or 1902": the standing rule, PART 237)
      const born = rf.born_also ? [rf.born, rf.born_also].sort((a, b) => a - b).join(" or ") : rf.born;
      if (born) optLine("Born", rf.birthplace ? born + " · " + rf.birthplace : String(born), 10);
      else if (rf.birthplace) optLine("Birthplace", rf.birthplace, 10);
      if (rf.died) optLine("Died", String(rf.died), 9);
      if (rf.medical_school) optLine("Education", [rf.medical_school, rf.md_year].filter(Boolean).join(", "), 8);
      addBioLine("Phipps Clinic", MD.phippsStaysText(rp.phipps_years, rp.phipps_arrival_also) || "Years not recorded");   // PART 268
      const posts = (rp.posts || []).slice(0, 2).map(p => p.title.replace(/ - /g, " – ") + (p.from || p.to ? ", " + span(p.from, p.to) : ""));
      if (posts.length) addBioLine(posts.length > 1 ? "Posts" : "Post", posts.join("; "));
      addBioLine("Meyer Correspondence", "No folder of their own in the Meyer Papers");
      addBioLine("Source", rp.directory_only
        ? "Their own APA directory entry: a directory-only claimant, not in the Hopkins reports"
        : (rp.phipps_data_source || "The Phipps cohort roster"));
    }
    const meyerCorrLine = rp ? null : buildMeyerCorrLine(record);
    if (meyerCorrLine) addBioLine("Meyer Correspondence", meyerCorrLine);

    // PART 189 — a 2nd Generation Lineage member's lineage, from the SECONDGEN release (js/second_generation.js): the tier,
    // the cohort member, the institution and the term ("probable match" where the name matched by initials), always shown;
    // the training clause as read, kept if it fits, ahead of the other added fields. Labelled provisional while the release
    // is (PART 200: 1.2.1 is final)
    const sg = MD.secondGen && MD.secondGen.passportLines(unit);
    if (sg) {
      addBioLine(MD.secondGen.final && MD.secondGen.final() ? "Second generation" : "Second generation, provisional", sg.lineage);
      if (sg.training) optLine("Training as read", sg.training, 0.5);
    }

    // PART 171 — the series, as the finding aid heads it, and where the person's papers are held
    const SERIES = { I: "Correspondence with individuals and related material",
                     II: "Correspondence with societies and other organizations", III: "Corporate correspondence" };
    const seriesOf = /^(I|II|III)\//.exec(record.unit || record.institutional_unit || ((record.source_references || [])[0] || {}).unit || "");
    if (seriesOf) optLine("Series", seriesOf[1] + " · " + SERIES[seriesOf[1]], 4);
    optLine("Papers held at", listed(record.archive_institution), 5);

    // 3.p — Content warning explanatory line. Rendered ONLY when pf_explanation
    // is populated (49 approved records as of r1). Line reads as a single
    // sentence describing the documented harm. Sits at the bottom of the bio
    // fields, above the footer, so it is read as a biographical fact about
    // the person rather than an archival provenance note.
    const cwLine = record.pf_explanation ? addBioLine("Content warning", record.pf_explanation) : null;

    // PART 171 — a card showing two fields or fewer adds its first folder's description (above any
    // content warning): the finding aid's own words (data/folder_descriptions.json), or for a key
    // contact the institution's folder naming them, or for a co-named correspondent the folder
    // they are named in
    const baseFields = [...bio.children].filter(l => !l.dataset.optional).length;
    cardEl.dataset.baseFields = String(baseFields);
    if (baseFields <= 2) {
      const cut = t => t.length > 150 ? t.slice(0, 150).replace(/\s+\S*$/, "") + "…" : t;
      let folder = "";
      const fd = MD.folderDescriptions || {};
      if (record.unit && fd[record.unit]) {
        const n = +record.total_folders || 0;
        folder = cut(fd[record.unit]) + (n > 1 ? ` (folder 1 of ${n})` : "");
      } else if (record.keycontact_id) {
        const L = ((MD.data && MD.data.series23Links && MD.data.series23Links.links) || []).find(l => l.person_id === record.keycontact_id);
        if (L) folder = `${L.unit}, ${L.folder}: ` + cut(String(L.folder_text || "").replace(/\s+—\s+[^—]*$/, ""));
      } else if ((record.source_references || [])[0]) {
        const ref = record.source_references[0];
        folder = `Named in the folder of ${ref.primary_correspondent} (${ref.unit}, ${ref.folder}, ${String(ref.date_range || "").replace(/(\d)-(\d)/g, "$1–$2")})`;
      }
      const fl = optLine("Folder", folder, 7);
      if (fl && cwLine) bio.insertBefore(fl, cwLine);
    }
    // PART 196 — the shared person drawer reads the passport's fields, every one (none is dropped for room off the page)
    if (opts.fieldsOnly) {
      return [...bio.children].map(l => ({
        label: (l.querySelector(".member-card-bio-label") || {}).textContent || "",
        value: (l.querySelector(".member-card-bio-value") || {}).textContent || "",
        optional: l.dataset.optional || ""
      }));
    }
    pageLeft.appendChild(bio);

    // Footer on left page: Wikipedia W-icon (+ optional generic source icon)
    // + cluster memberships. 3.j-r5: additive second icon for records with
    // a manual `source_url` (currently just Hincks). SAME serif letterform
    // family as W — the "§" section-sign in Linux Libertine matches W's
    // typographic weight and reads as citation/source. NOT emoji, NOT
    // per-source glyph. Hover title names the specific source.
    const footer = MD.el("div", { class: "member-card-footer" });
    const linkGroup = MD.el("div", { class: "member-card-source-icons" });
    const wikipediaUrl = (MD.wikiUrlOverrides && MD.wikiUrlOverrides[unit]) || record.wikipedia_url;
    if (wikipediaUrl) {
      const wikiLink = MD.el("a", {
        class: "member-card-wiki-icon",
        href: wikipediaUrl,
        target: "_blank",
        rel: "noopener noreferrer",
        title: "Open Wikipedia article",
        "aria-label": "Wikipedia article"
      });
      wikiLink.innerHTML =
        '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
        '<text x="12" y="19" text-anchor="middle" font-family="Linux Libertine, Georgia, serif" ' +
        'font-size="22" font-weight="400" fill="currentColor">W</text>' +
        '</svg>';
      linkGroup.appendChild(wikiLink);
    }
    const sourceUrl = enrichment.source_url;
    const sourceName = enrichment.source_name;
    if (sourceUrl) {
      const sourceLink = MD.el("a", {
        class: "member-card-source-icon",
        href: sourceUrl,
        target: "_blank",
        rel: "noopener noreferrer",
        title: sourceName ? `Open ${sourceName} article` : "Open source article",
        "aria-label": sourceName ? `${sourceName} article` : "Source article"
      });
      // Same serif family + weight as W; "§" is the section sign, a
      // long-standing citation mark that pairs typographically with W.
      sourceLink.innerHTML =
        '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
        '<text x="12" y="19" text-anchor="middle" font-family="Linux Libertine, Georgia, serif" ' +
        'font-size="22" font-weight="400" fill="currentColor">§</text>' +
        '</svg>';
      linkGroup.appendChild(sourceLink);
    }
    if (linkGroup.children.length) footer.appendChild(linkGroup);
    else footer.appendChild(MD.el("span", { class: "member-card-wiki-icon-spacer" }));
    if (opts && Array.isArray(opts.clusters) && opts.clusters.length) {
      const belongs = opts.clusters
        .filter(cl => memberOfCluster(cl, unit))
        .map(cl => cl.title);
      if (belongs.length) {
        footer.appendChild(MD.el("span", {
          class: "member-card-clusters",
          text: belongs.join(" · "),
          title: belongs.join(", ")
        }));
      }
    }
    pageLeft.appendChild(footer);

    // ---------- RIGHT PAGE ---------- (photo + optional signature)
    const pageRight = MD.el("div", { class: "passport-page passport-page-right" });

    // 3.l Task 2 — low_res_inset: opt this record out of full-bleed cover-fit.
    // Portrait renders as centered inset at native size inside an aged-paper
    // right page, framed by a thin border. Category stamp still sits top-right
    // of the right page (over the background where it doesn't overlap the photo).
    const lowResInset = imagePath && portraitManifest.low_res_inset === true;
    const photoFrame = MD.el("div", {
      class: "passport-photo-frame"
        + (imagePath ? "" : " silhouette")
        + (lowResInset ? " low-res-inset" : "")
    });
    if (imagePath) {
      const img = MD.el("img", {
        class: "passport-photo",
        src: imagePath,
        alt: `Portrait of ${memberName(record, unit)}`,
        loading: "eager"
      });
      // 3.m B.6 — apply object-position override for records in PORTRAIT_FRAMING_OVERRIDES.
      // Only the X-axis (horizontal crop) is honoured under the current full-bleed
      // cover-fit CSS; shiftDown / zoom directives remain dormant per 3.i design.
      // No effect when the record is rendered under low_res_inset (that layout
      // uses object-fit: contain, which ignores object-position for tightly-fit
      // images).
      if (!lowResInset) {
        const framing = resolvePortraitFraming(unit);
        if (framing && typeof framing.objectX === "number") {
          img.style.objectPosition = framing.objectX + "% " + framing.objectY + "%";
        }
      }
      photoFrame.appendChild(img);
    } else {
      // Silhouette SVG (inline; no HTTP request)
      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("viewBox", "0 0 100 130");
      svg.setAttribute("class", "passport-silhouette-svg");
      const head = document.createElementNS(svgNS, "circle");
      head.setAttribute("cx", "50"); head.setAttribute("cy", "40"); head.setAttribute("r", "22");
      const body = document.createElementNS(svgNS, "ellipse");
      body.setAttribute("cx", "50"); body.setAttribute("cy", "110");
      body.setAttribute("rx", "38"); body.setAttribute("ry", "26");
      svg.appendChild(head); svg.appendChild(body);
      photoFrame.appendChild(svg);
    }
    pageRight.appendChild(photoFrame);

    // 3.j-d — Signature overlay REMOVED from card render. Manifest, file
    // paths, and MD.signatures loader remain intact but dormant; the render
    // block is disabled so no signature appears on any card. Re-enable by
    // reverting this branch.
    if (false && sigPath) {
      const sigWrap = MD.el("div", { class: "passport-signature" });
      const sigImg = MD.el("img", {
        class: "passport-signature-img",
        src: sigPath,
        alt: `Signature of ${memberName(record, unit)}`,
        loading: "eager"
      });
      sigImg.addEventListener("error", () => { sigWrap.style.display = "none"; });
      sigWrap.appendChild(sigImg);
      pageRight.appendChild(sigWrap);
    }

    // Attribution — photo only (signature overlay removed at 3.j-d; don't
    // credit an image that isn't rendered).
    const attribParts = [];
    if (imagePath && attributionText) attribParts.push(attributionText);
    if (attribParts.length) {
      pageRight.appendChild(MD.el("p", {
        class: "member-card-attribution",
        text: attribParts.join(" · ")
      }));
    }

    // Assemble spread: left page, binding shadow, right page
    cardEl.appendChild(pageLeft);
    cardEl.appendChild(MD.el("div", { class: "passport-binding" }));
    cardEl.appendChild(pageRight);
    // PART 166–171 — the aged passport sheet (js/passport_wear.js). Once the card is laid out: the
    // added fields that fit (fitPassportFields), then a stamp for each cluster the person belongs to
    // (js/passport_stamps.js), then the wear marks. Stamps may lie on light parts of the photo, so
    // the photo must have loaded first.
    const stampKeys = Array.isArray(opts.clusters)
      ? opts.clusters.filter(cl => memberOfCluster(cl, unit)).map(cl => cl.key) : [];
    const severity = record && record.tags && record.tags.content_warning_severity;
    const photoImg = photoFrame && photoFrame.querySelector(".passport-photo");
    if (MD.passportWear) MD.passportWear.dress(cardEl, unit, photoFrame, {
      ready: photoImg && !photoImg.complete
        ? new Promise(res => { photoImg.addEventListener("load", res, { once: true }); photoImg.addEventListener("error", res, { once: true }); })
        : undefined,
      beforeMarks: sheet => fitPassportFields(cardEl) && (!MD.passportStamps || MD.passportStamps.place(sheet, unit, stampKeys, severity))
    });
    return cardEl;
  }


  // PART 7.15.p — expose buildClusters via MD namespace so the About-tab
  // renderer (app.js populateClusterMethodology) consumes the same order as
  // the Overview carousel. Single source of truth for cluster order.
  MD.buildClusters = buildClusters;
  // 3.o — expose the card renderer so the verification harness (browser JS console) can
  // instantiate specific test cards without navigating through the rolodex UI. Not consumed by
  // any production code path.
  MD.renderMemberCard = renderMemberCard;
  // PART 7.15.p — expose the JS-registry-key → content.json-key mapping so
  // downstream renderers (About tab, callouts) resolve the near-misses
  // consistently. PART 7.15.r — international_founders entry removed with
  // cluster hard-delete; remaining mappings: problematic → problematic_figures,
  // phipps_cohort → phipps_staff_trainees.
  MD.CLUSTER_CONTENT_KEY_MAP = {
    phipps_cohort: "phipps_staff_trainees",
    problematic: "problematic_figures"
  };

  // -------- Public init -------------------------------------------------- //
  //
  // PART 73 -- the front page's tabInit key renamed from "overview" to
  // "homepage"; a NEW "overview" tabInit renders the three-chart stack
  // on the new Overview tab. The renderInstitutionDonut /
  // renderDecadeTimeline / renderTopDegree calls MOVED from homepage
  // to overview -- the Homepage no longer contains any chart-frames,
  // so its Plotly calls would have been no-ops.
  MD.tabInit.homepage = function (data) {
    const stats = computeStats(data);
    renderHeadlineStats(stats);
    // PART 71 — renderClusterCarousel(data) no longer called here; the
    // Analytical Clusters section moved to its own top-level tab
    // (#clusters). MD.tabInit.clusters below is the new call site.
    // PART 73 — the three chart renders (donut / decade / top-ten)
    // ALSO no longer called here; those charts moved to the new
    // Overview tab. MD.tabInit.overview below owns them now.
    wireCaptionTooltips();
    // initChartCarousel drives the Homepage carousel (PART 307: the Meyer slide and a still per tab).
    // Its onChange callback still walks .chart-frame elements per slide
    // to run Plotly.Plots.resize, but no slide contains any chart-frame
    // now — the Meyer slide and the stills hold no charts — so the
    // querySelectorAll returns an empty list and the resize forEach is
    // an intentional no-op. Cheaper than special-casing.
    initChartCarousel();
  };

  // PART 73 — new Overview tab. Renders the three headline charts as a
  // vertical stack of full-width chart cards, matching the pre-carousel
  // layout the Homepage had before PART 66. Chart mount points
  // (#chart-institution-types, #custom-legend-institution-types,
  // #chart-decade-timeline, #chart-top-degree) all live under section
  // id="overview" now; the render functions query by id so no render
  // code changed. Called lazily on first activateTab("overview").
  // ================ PART 121 — Overview carousels ====================== //
  // A: active correspondents per year, 1883-1949. A unit — a Series I
  //    correspondent or a Series II/III institution — is active in every year
  //    from its date_start to its date_end (v5 after v5_field_overrides.json,
  //    as scripts/v5_loader.py reads it). Undated units are left out.
  // C: institution type by series, typed as on the Correspondents chart
  //    (js/institution_types.js); "No institution recorded" is not a type.
  // Figures are built here once and read both by the charts and by app.js
  // for the captions' [data-live-count] spans.
  function buildOverviewCarousels(data) {
    const IT = MD.instTypes;
    const typeOf = IT.makeTypeOf(data.institutions);
    const SERIES = ["I", "II", "III"];
    const units = [];
    (data.allSeries || []).forEach(r => {
      let type;
      if (IT.isSeriesIPerson(r)) type = IT.personType(r, typeOf);
      else if (IT.isInstitutionUnit(r)) type = IT.unitType(r, typeOf);
      else return;
      units.push({ s: r.series, y0: IT.yearOf(r.date_start), y1: IT.yearOf(r.date_end), type });
    });

    // --- A
    const [Y0, Y1] = IT.YEARS, years = [];
    for (let y = Y0; y <= Y1; y++) years.push(y);
    const zero = () => years.map(() => 0);
    const bySeries = { I: zero(), II: zero(), III: zero() };
    const active = zero(), first = zero(), fresh = zero(), cont = zero();
    let undated = 0;
    units.forEach(u => {
      if (u.y0 == null) { undated++; return; }
      const y1 = u.y1 == null ? u.y0 : Math.max(u.y0, u.y1);
      if (u.y0 >= Y0 && u.y0 <= Y1) first[u.y0 - Y0]++;
      for (let y = Math.max(u.y0, Y0); y <= Math.min(y1, Y1); y++) {
        const i = y - Y0;
        active[i]++; bySeries[u.s][i]++;
        if (y === u.y0) fresh[i]++; else cont[i]++;
      }
    });
    const peakCount = Math.max(...active), firstPeakCount = Math.max(...first);
    const peakYears = years.filter((y, i) => active[i] === peakCount);
    const firstPeakYear = years[first.indexOf(firstPeakCount)];
    const A = { years, active, first, fresh, cont, bySeries, undated, dated: units.length - undated,
                peakCount, peakYears, firstPeakCount, firstPeakYear,
                peakYearsText: peakYears.length === 1 ? String(peakYears[0])
                  : peakYears.slice(0, -1).join(", ") + " and " + peakYears[peakYears.length - 1] };

    // --- C
    const counts = {}, none = {}, typed = {}, total = {};
    SERIES.forEach(s => { counts[s] = new Map(); none[s] = 0; typed[s] = 0; total[s] = 0; });
    units.forEach(u => {
      total[u.s]++;
      if (!u.type) { none[u.s]++; return; }
      typed[u.s]++;
      counts[u.s].set(u.type, (counts[u.s].get(u.type) || 0) + 1);
    });
    const share = (s, t) => typed[s] ? (counts[s].get(t) || 0) / typed[s] : 0;
    const allTypes = new Set();
    SERIES.forEach(s => counts[s].forEach((n, t) => allTypes.add(t)));
    // Ranked by mean share within series (each series weighs the same,
    // whatever its size); ties by name.
    const ranked = [...allTypes].map(t => ({ t, mean: SERIES.reduce((a, s) => a + share(s, t), 0) / SERIES.length }))
      .sort((a, b) => b.mean - a.mean || a.t.localeCompare(b.t)).map(x => x.t);
    const topPerSeries = {};
    SERIES.forEach(s => {
      topPerSeries[s] = [...counts[s].entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10).map(([t]) => t);
    });
    const C = { series: SERIES, counts, none, typed, total, share, ranked,
                top9: ranked.slice(0, 9), top20: ranked.slice(0, 20), topPerSeries,
                colours: IT.colours(data),
                privateIndividualI: counts.I.get("Private / Individual") || 0 };
    return { A, C, units: units.length };
  }
  MD.buildOverviewCarousels = buildOverviewCarousels;

  const OVC = {
    navy: "#002D72",                               // active / continuing (the dashboard's --jhu)
    gold: "#b8860b",                               // first folder / new
    series: { I: "#002D72", II: "#4f76b8", III: "#9fb8de" },   // navy steps; adjacent pairs dE >= 21, protan/deutan too
    grid: "#ece8e1"
  };
  const ovcLayout = extra => Object.assign({}, PLOT_LAYOUT_BASE, {
    margin: { t: 10, r: 20, b: 44, l: 56 },
    legend: { orientation: "h", x: 0, y: 1.08, font: { size: 12 } }
  }, extra);
  const yearAxis = () => ({ range: [MD.instTypes.YEARS[0] - 0.5, MD.instTypes.YEARS[1] + 0.5], dtick: 5, tickangle: 0, gridcolor: OVC.grid,
                            title: { text: "Year", font: { size: 12 }, standoff: 8 } });
  const fmtN = n => MD.fmtInt(n);

  function renderActiveLines(ov) {
    const A = ov.A;
    Plotly.newPlot("chart-ov-active-lines", [
      { type: "scatter", mode: "lines", name: "Active that year", x: A.years, y: A.active,
        line: { color: OVC.navy, width: 2.5 }, hovertemplate: "%{y:,} active<extra></extra>" },
      { type: "scatter", mode: "lines", name: "First folder that year", x: A.years, y: A.first,
        line: { color: OVC.gold, width: 2 }, hovertemplate: "%{y:,} with their first folder<extra></extra>" },
      { type: "scatter", mode: "markers", x: A.peakYears, y: A.peakYears.map(() => A.peakCount), showlegend: false,
        marker: { color: OVC.navy, size: 8, line: { color: "#fff", width: 1.5 } }, hoverinfo: "skip" }
    ], ovcLayout({ height: 440, hovermode: "x unified", xaxis: yearAxis(),
      yaxis: { title: { text: "Units", font: { size: 12 } }, gridcolor: OVC.grid, rangemode: "tozero" } }), PLOT_CONFIG);
  }
  function renderActiveBySeries(ov) {
    const A = ov.A;
    Plotly.newPlot("chart-ov-active-series", ["I", "II", "III"].map(s => ({
      type: "scatter", mode: "lines", stackgroup: "series", name: "Series " + s, x: A.years, y: A.bySeries[s],
      line: { color: "#ffffff", width: 0.6 }, fillcolor: OVC.series[s],
      hovertemplate: "Series " + s + ": %{y:,}<extra></extra>"
    })), ovcLayout({ height: 440, hovermode: "x unified", xaxis: yearAxis(),
      legend: { orientation: "h", x: 0, y: 1.08, traceorder: "normal", font: { size: 12 } },
      yaxis: { title: { text: "Active units", font: { size: 12 } }, gridcolor: OVC.grid, rangemode: "tozero" } }), PLOT_CONFIG);
  }
  function renderNewContinuing(ov) {
    const A = ov.A;
    Plotly.newPlot("chart-ov-active-new", [
      { type: "bar", name: "Continuing (begun earlier)", x: A.years, y: A.cont, marker: { color: OVC.navy },
        hovertemplate: "%{y:,} continuing<extra></extra>" },
      { type: "bar", name: "New (first folder that year)", x: A.years, y: A.fresh, marker: { color: OVC.gold },
        hovertemplate: "%{y:,} new<extra></extra>" }
    ], ovcLayout({ height: 440, barmode: "stack", bargap: 0.18, hovermode: "x unified", xaxis: yearAxis(),
      yaxis: { title: { text: "Active units", font: { size: 12 } }, gridcolor: OVC.grid } }), PLOT_CONFIG);
  }

  const seriesLabel = (C, s) => "Series " + s;
  // PART 126 — the label printed inside a bar segment: white or dark ink,
  // whichever has the higher WCAG contrast against the segment's colour.
  const INK = "#1c1a15";
  function luminance(hex) {
    const h = String(hex).replace("#", "");
    const lin = i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
  }
  function labelInk(hex) {
    const L = luminance(hex), onWhite = 1.05 / (L + 0.05), onInk = (L + 0.05) / (luminance(INK) + 0.05);
    return onWhite >= onInk ? "#ffffff" : INK;
  }
  // PART 290 — the researcher's pick for C1 (docs/DECISIONS_PLAIN.html, T6, with list 1 #26–27): each series shows every
  // institution type at 1% or more of its units with a type, in the type's own colour; the rest of that series' types
  // are its "Other types", as small as the rule allows. The share is of the units with a type, as the labels print.
  const C1_MIN_PCT = 1;
  function c1Model(C) {
    const shown = {}, otherTypes = {}, otherN = {};
    C.series.forEach(s => {
      shown[s] = C.ranked.filter(t => (C.counts[s].get(t) || 0) > 0 && (C.counts[s].get(t) || 0) * 100 >= C1_MIN_PCT * C.typed[s]);
      otherTypes[s] = [...C.counts[s].keys()].filter(t => !shown[s].includes(t));
      otherN[s] = otherTypes[s].reduce((a, t) => a + C.counts[s].get(t), 0);
    });
    return { minPct: C1_MIN_PCT, shown, otherTypes, otherN, union: C.ranked.filter(t => C.series.some(s => shown[s].includes(t))) };
  }
  MD.c1Model = c1Model;
  function renderTypeComposition(ov) {
    const C = ov.C, IT = MD.instTypes, M = c1Model(C);
    const rowsY = C.series.map(s => seriesLabel(C, s));
    const pct = (n, s) => C.total[s] ? 100 * n / C.total[s] : 0;
    const segments = M.union.map(t => ({ name: t, colour: C.colours.get(t) || IT.OTHER_COLOUR,
                                         n: s => M.shown[s].includes(t) ? (C.counts[s].get(t) || 0) : null }))
      .concat([{ name: "Other types", colour: IT.OTHER_COLOUR, other: true, n: s => M.otherN[s] },
               { name: IT.NONE_LABEL, colour: IT.NONE_COLOUR, n: s => C.none[s] }]);
    const gd = document.getElementById("chart-ov-type-composition");
    const traces = segments.map(seg => {
      const ns = C.series.map(s => seg.n(s)), xs = C.series.map((s, i) => ns[i] == null ? null : pct(ns[i], s));
      const tr = {
        type: "bar", orientation: "h", name: seg.name, y: rowsY, x: xs, customdata: ns,
        marker: { color: seg.colour, line: { color: "#ffffff", width: 1 } },
        text: xs.map(x => x != null && x >= 7 ? Math.round(x) + "%" : ""), textposition: "inside", insidetextanchor: "middle",
        // J-7 (D10): white labels on the dark segments, per segment (white reaches 4:1 there; dark ink elsewhere)
        textfont: { color: xs.map(() => 1.05 / (luminance(seg.colour) + 0.05) >= 4 ? "#ffffff" : labelInk(seg.colour)), size: 11 },
        hovertemplate: "<b>%{fullData.name}</b><br>%{y}: %{customdata:,} (%{x:.1f}%)<extra></extra>"
      };
      if (seg.other) {
        tr.customdata = C.series.map((s, i) => [ns[i], M.otherTypes[s].length]);
        tr.hovertemplate = "<b>Other types</b> (%{customdata[1]} types under 1% of the series)<br>%{y}: %{customdata[0]:,} (%{x:.1f}%)<extra></extra>";
      }
      return tr;
    });
    const layout = h => ovcLayout({ height: h, barmode: "stack", bargap: 0.42, margin: { t: 10, r: 20, b: 40, l: 80 },
      legend: { orientation: "h", x: 0, y: -0.1, traceorder: "normal", font: { size: 11 } },
      xaxis: { range: [0, 100], ticksuffix: "%", gridcolor: OVC.grid },
      yaxis: { autorange: "reversed", tickfont: { size: 13 } } });
    // the legend has about thirty entries: the chart grows so the bars keep the plot area they had with eleven (about 440 px)
    const PLOT_H = 440;
    Promise.resolve(Plotly.newPlot(gd, traces, layout(620), PLOT_CONFIG)).then(async () => {
      let h = 620;
      for (let i = 0; i < 5 && gd._fullLayout; i++) {
        const ph = gd._fullLayout._size.h;
        if (Math.abs(ph - PLOT_H) < 1) break;
        h = Math.max(520, Math.round(h + (PLOT_H - ph)));
        await Plotly.relayout(gd, { height: h });
      }
    }).catch(e => console.warn("[C1]", e));
  }
  // Two lines for a long type name, so three panels fit side by side.
  function wrapType(t, max) {
    if (t.length <= max) return t;
    const words = t.split(" "); let a = "";
    for (const w of words) { if ((a + " " + w).trim().length > max && a) break; a = (a + " " + w).trim(); }
    return a + "<br>" + t.slice(a.length).trim();
  }
  function renderTopTenPerSeries(ov) {
    const C = ov.C, traces = [], layout = ovcLayout({ height: 620, showlegend: false, margin: { t: 34, r: 16, b: 36, l: 8 }, annotations: [] });
    const labelW = 0.13, gap = 0.03, w = 1 / 3;
    const xmax = Math.max(...C.series.map(s => Math.max(0, ...C.topPerSeries[s].map(t => C.share(s, t))))) * 100 * 1.28;
    C.series.forEach((s, i) => {
      const ax = i ? String(i + 1) : "";
      const types = C.topPerSeries[s];
      traces.push({
        type: "bar", orientation: "h", xaxis: "x" + ax, yaxis: "y" + ax,
        y: types.map(t => wrapType(t, 22)), x: types.map(t => 100 * C.share(s, t)),
        customdata: types.map(t => [t, C.counts[s].get(t) || 0]),
        marker: { color: types.map(t => C.colours.get(t) || MD.instTypes.OTHER_COLOUR) },
        text: types.map(t => (100 * C.share(s, t)).toFixed(1) + "%"), textposition: "outside", cliponaxis: false,
        textfont: { size: 11, color: "#4a4640" },
        hovertemplate: "<b>%{customdata[0]}</b><br>Series " + s + ": %{customdata[1]:,} of " + fmtN(C.typed[s]) + " with a type (%{x:.1f}%)<extra></extra>"
      });
      layout["xaxis" + ax] = { domain: [i * w + labelW, (i + 1) * w - gap], range: [0, xmax], ticksuffix: "%", gridcolor: OVC.grid,
                               tickfont: { size: 10 }, anchor: "y" + ax };
      layout["yaxis" + ax] = { domain: [0, 1], autorange: "reversed", tickfont: { size: 10.5 }, anchor: "x" + ax, automargin: false };
      layout.annotations.push({ text: "<b>Series " + s + "</b> · " + fmtN(C.typed[s]) + " with a type", showarrow: false,
        xref: "paper", yref: "paper", x: i * w + labelW, y: 1.07, xanchor: "left", font: { size: 12, color: "#002D72" } });
    });
    Plotly.newPlot("chart-ov-type-top10", traces, layout, PLOT_CONFIG);
  }
  function renderTypeGrid(ov) {
    const C = ov.C, types = C.top20;
    const z = types.map(t => C.series.map(s => C.share(s, t)));
    const zmax = Math.max(...z.flat());
    const cols = C.series.map(s => "Series " + s);
    const annotations = [];
    types.forEach((t, r) => C.series.forEach((s, c) => {
      const n = C.counts[s].get(t) || 0, v = z[r][c];
      // J-7 (D10): each cell's label in the ink that reads best on that cell's own shade (white only where the cell is
      // dark enough); the zero dash in the stylesheet's muted grey (#9a958c was 2.75:1)
      const bg = "#" + [0xf4, 0xf6, 0xfa].map((x, i) => Math.round(x + ([0x00, 0x2d, 0x72][i] - x) * (zmax ? v / zmax : 0)).toString(16).padStart(2, "0")).join("");
      annotations.push({ x: cols[c], y: t, text: n ? fmtN(n) : "–", showarrow: false,
        font: { size: 11, color: n ? labelInk(bg) : "#6b6b6b" } });
    }));
    Plotly.newPlot("chart-ov-type-grid", [{
      type: "heatmap", x: cols, y: types, z, zmin: 0, zmax,
      colorscale: [[0, "#f4f6fa"], [1, OVC.navy]], xgap: 2, ygap: 2,
      customdata: types.map(t => C.series.map(s => C.counts[s].get(t) || 0)),
      hovertemplate: "<b>%{y}</b><br>%{x}: %{customdata:,} (%{z:.1%} of the series with a type)<extra></extra>",
      colorbar: { title: { text: "Share of<br>series", font: { size: 11 } }, tickformat: ".0%", thickness: 12, len: 0.6 }
    }], ovcLayout({ height: 660, margin: { t: 40, r: 20, b: 20, l: 250 }, annotations,
      xaxis: { side: "top", tickfont: { size: 12 } }, yaxis: { autorange: "reversed", tickfont: { size: 11 } } }), PLOT_CONFIG);
  }
  // PART 290 — the researcher's pick (docs/DECISIONS_PLAIN.html, T5 and Q7): who historians can trace, by group. One row per
  // person on the Individuals tab (js/app.js MD.individualsListed), counting every record of the person (the same-person
  // index): a Wikipedia article (a wikipedia_url, after the overrides and member_wiki_url_overrides.json) and a link to an
  // archive or finding aid for their own papers (an archive_url). Wikidata entries and the site's own notes do not count
  // (the rule approved in Q7). Built from the variant of PART 275 (historiographical_visibility_variants.html, variant A).
  function buildVisibility(data) {
    const P = MD.person, wov = MD.wikiUrlOverrides || {}, url = v => /^https?:\/\//.test(String(v || "").trim());
    const recOf = new Map();
    (data.allSeries || []).forEach(r => recOf.set(r.unit, r));
    (data.keycontacts || []).forEach(k => recOf.set(k.keycontact_id, k));
    (data.extendedCorrespondents || []).forEach(e => recOf.set(e.ext_id, e));
    (data.cohortRoster || []).forEach(c => recOf.set("COHORT/" + c.cohort_pid, c));
    const v5Superseded = r => r.superseded_by && !r._same_person;
    const base = new Map();
    (data.allSeries || []).forEach(n => { if (n.node_type === "INDIVIDUAL" && !String(n.unit || "").startsWith("SYNTH/") && !v5Superseded(n) && !n.not_a_person) base.set(n.unit, "I"); });
    (data.keycontacts || []).forEach(k => { if (!v5Superseded(k) && !k.not_a_person) { const iu = String(k.institutional_unit || ""); base.set(k.keycontact_id, iu.startsWith("III/") ? "III" : iu.startsWith("II/") ? "II" : "inst-other"); } });
    (data.cohortRoster || []).forEach(c => { if (c.cohort_only) base.set("COHORT/" + c.cohort_pid, "roster"); });
    (data.extendedCorrespondents || []).forEach(e => { if (e.match_status === "new_extended_correspondent" && !v5Superseded(e) && !e.not_a_person) base.set(e.ext_id, "conamed"); });
    const listed = MD.individualsListed || (() => true);
    const groups = { all: [], I: [], II: [], III: [], conamed: [], roster: [] };
    base.forEach((g, id) => {
      if (!listed(id)) return;
      const ids = P ? P.records(id) : [id];
      const recs = ids.map(x => [x, recOf.get(x) || {}]);
      const p = { wiki: recs.some(([x, r]) => url(wov[x] || r.wikipedia_url)), archive: recs.some(([, r]) => url(r.archive_url)) };
      groups.all.push(p);
      if (groups[g]) groups[g].push(p);
    });
    const tally = ps => ({ n: ps.length, both: ps.filter(p => p.wiki && p.archive).length, wiki_only: ps.filter(p => p.wiki && !p.archive).length,
                           archive_only: ps.filter(p => p.archive && !p.wiki).length, neither: ps.filter(p => !p.wiki && !p.archive).length,
                           wiki: ps.filter(p => p.wiki).length, archive: ps.filter(p => p.archive).length });
    const out = {};
    Object.keys(groups).forEach(k => { out[k] = tally(groups[k]); });
    return out;
  }
  MD.buildVisibility = buildVisibility;
  function renderVisibility(data) {
    const gd = document.getElementById("chart-ov-visibility");
    if (!gd) return;
    const V = buildVisibility(data), IT = MD.instTypes, fmt = MD.fmtInt;
    const ROWS = [["all", "<b>All people</b>"], ["I", "Series I correspondents"], ["II", "In institutions: Series II"],
                  ["III", "In institutions: Series III"], ["conamed", "Co-named correspondents"], ["roster", "Roster-only"]];
    const ylab = ROWS.map(([k, lab]) => lab + " · " + fmt(V[k].n));
    const share = (n, d) => d ? 100 * n / d : 0;
    const segs = [["both", "Wikipedia article and archive link", OVC.navy], ["wiki_only", "Wikipedia article only", OVC.series.II],
                  ["archive_only", "Archive or finding-aid link only", OVC.gold], ["neither", "Neither", IT.NONE_COLOUR]];
    Plotly.newPlot(gd, segs.map(([key, name, colour]) => {
      const ns = ROWS.map(([k]) => V[k][key]), xs = ROWS.map(([k], i) => share(ns[i], V[k].n));
      return {
        type: "bar", orientation: "h", name, y: ylab, x: xs, customdata: ROWS.map(([k], i) => [ns[i], V[k].n]),
        marker: { color: colour, line: { color: "#ffffff", width: 1 } },
        text: xs.map(x => x >= 6 ? Math.round(x) + "%" : ""), textposition: "inside", insidetextanchor: "middle",
        textfont: { color: labelInk(colour), size: 11 },
        hovertemplate: "<b>" + name + "</b><br>%{y}: %{customdata[0]:,} of %{customdata[1]:,} (%{x:.1f}%)<extra></extra>"
      };
    }), ovcLayout({ height: 440, barmode: "stack", bargap: 0.38, margin: { t: 10, r: 20, b: 40, l: 230 },
      legend: { orientation: "h", x: 0, y: 1.1, traceorder: "normal", font: { size: 12 } },
      xaxis: { range: [0, 100], ticksuffix: "%", gridcolor: OVC.grid },
      yaxis: { autorange: "reversed", tickfont: { size: 13 } },
      shapes: [{ type: "line", xref: "paper", x0: 0, x1: 1, yref: "y", y0: 0.5, y1: 0.5, line: { color: "#6b6b6b", width: 1, dash: "dot" } }]
    }), PLOT_CONFIG);
    const cap = document.getElementById("ov-visibility-caption"), A = V.all, pc = (n, d) => (d ? (100 * n / d).toFixed(1) : "0") + "%";
    const any = t => t.n - t.neither;
    const ranked = ROWS.slice(1).map(([k, lab]) => ({ lab, t: V[k] })).sort((a, b) => share(any(b.t), b.t.n) - share(any(a.t), a.t.n));
    if (cap) cap.innerHTML = "Each bar is one group of people on the Individuals tab, as a share of the group. Of the <strong>" + fmt(A.n) +
      "</strong> people, <strong>" + fmt(A.wiki) + "</strong> (" + pc(A.wiki, A.n) + ") have a <strong>Wikipedia article</strong> and <strong>" + fmt(A.archive) +
      "</strong> (" + pc(A.archive, A.n) + ") a <strong>link to an archive or finding aid</strong> for papers of their own; " + fmt(A.both) +
      " have both and <strong>" + fmt(A.neither) + "</strong> (" + pc(A.neither, A.n) + ") neither. Wikidata entries and the site’s own notes are not counted. " +
      "With at least one of the two, from highest to lowest: " + ranked.map(r => r.lab + " " + pc(any(r.t), r.t.n)).join(", ") + ".";
  }
  function renderOverviewCarousels(data) {
    if (typeof Plotly === "undefined" || !MD.instTypes) return;
    const ov = buildOverviewCarousels(data);
    renderActiveLines(ov); renderActiveBySeries(ov); renderNewContinuing(ov);
    renderTypeComposition(ov); renderTopTenPerSeries(ov); renderTypeGrid(ov);
    renderVisibility(data);                                    // PART 290
    document.querySelectorAll('.chart-carousel-wrapper[data-overview-carousel]').forEach(w => initChartCarouselIn(w, { hold: 'tallest' }));
  }

  MD.tabInit.overview = function (data) {
    renderInstitutionDonut(data);
    renderDecadeTimeline(data);
    renderTopDegree(data);
    renderOverviewCarousels(data);
    wireCaptionTooltips();
    wireChartAccessibility();   // J-8 (D11)
  };

  // PART 71 — Clusters tab init. Renders the same Analytical Clusters
  // carousel that lived under the Homepage before that PART; the section id
  // (#clusters-section), the h3 id (#clusters-section-title), and the
  // rendering code (renderClusterCarousel) are all unchanged. Only the
  // routing moved. app.js's `initialized` Set prevents this from re-
  // running on subsequent tab activations.
  MD.tabInit.clusters = function (data) {
    renderClusterCarousel(data);
  };

})(window);
