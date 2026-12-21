/* overview.js: the Overview tab's chart cards (MD.plot recipes, plus one direct Plotly bar chart in the house style).
   Counts use every colour group a step lists, except "Sectors as shown on the maps", which counts each post once
   under its map colour.
   Sector charts: the donut counts each post once in its map colour; the bars count every sector a post lists. */
(function (window) {
  "use strict";
  const MCT = window.MCT, P = MD.plot;
  const PERIODS = ["1908–12", "1913–19", "1920–29", "1930–41"];
  const TOP_N = 15;
  const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");

  function init(D) {
    const L = D.live;
    const post = D.steps.filter(s => s.counted && s.original && s.post);      // statistics: one per original step
    const postRows = D.steps.filter(s => s.counted && s.post);                // places: one per mapped row

    // ---------- Sector charts (view-driven) ----------
    const view = { mode: "priority" };

    // "Sectors as shown on the maps" (Alex, 2026-10-16): each post step once, under its map colour (first sector by
    // priority), so the slices add up to the number of post steps.
    function donutItems() {
      const n = new Map(D.priority.map(g => [g, 0]));
      post.forEach(s => { if (n.has(s.colour_group)) n.set(s.colour_group, n.get(s.colour_group) + 1); });
      return D.priority.map(g => ({ label: g, value: n.get(g), colour: D.colours.get(g) }))
        .filter(d => d.value).sort((a, b) => b.value - a.value);
    }
    // "Every sector a post belongs to": a post counts under every colour group it lists, so the bars add up to more
    // than the number of posts.
    function listingItems() {
      const n = new Map(D.priority.map(g => [g, 0]));
      post.forEach(s => s.groups.forEach(g => n.set(g, n.get(g) + 1)));
      return D.priority.map(g => ({ label: g, value: n.get(g), colour: D.colours.get(g) }))
        .filter(d => d.value).sort((a, b) => b.value - a.value);
    }

    function periodData(v) {
      const rows = PERIODS.concat([D.meta.no_arrival_label]);
      const counts = new Map(D.priority.map(g => [g, rows.map(() => 0)]));
      const people = rows.map(() => new Set());
      post.forEach(s => {
        const i = rows.indexOf(D.byPid.get(s.pid).meyer_period);
        people[i].add(s.pid);
        s.groups.forEach(g => counts.get(g)[i]++);
      });
      const segments = D.priority.map(g => ({ name: g, colour: D.colours.get(g), counts: counts.get(g) }))
        .filter(seg => seg.counts.some(Boolean));
      const totals = rows.map((_, i) => segments.reduce((a, seg) => a + seg.counts[i], 0));
      return { rows, segments, totals, people: people.map(p => p.size) };
    }

    function renderSectorCharts(v) {
      const items = donutItems(), total = items.reduce((a, d) => a + d.value, 0);
      document.getElementById("cap-donut").textContent = "Each post is counted once, in the colour it has on the maps.";
      P.donut("ch-donut", items, { unit: "post steps in this colour", hint: "click to hold this sector", height: 560 });
      // Legend highlighting (Alex, 2026-10-16): hovering an entry picks out its slice and fades the rest; clicking an
      // entry or a slice holds it (again: release; another: switch; Escape: release). The drill-down to People, by map
      // colour, is a link under the chart while a sector is held. Nothing in the legend column changes size on hover.
      const legendEl = document.getElementById("ch-donut-legend"), FADE = 0.2;
      const fadeHex = h => "rgba(" + [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(",") + "," + FADE + ")";
      const drill = document.getElementById("ch-donut-drill");
      let shown = null, hover = null, held = null;
      function highlight(force) {
        const label = hover || held;
        if (label === shown && !force) return;
        shown = label;
        Plotly.restyle("ch-donut", { "marker.colors": [items.map(d => (!label || d.label === label ? d.colour : fadeHex(d.colour)))] }, [0]);
        legendEl.querySelectorAll(".custom-legend-row").forEach(r => {
          r.style.opacity = label && r.dataset.label !== label ? FADE : "";
          r.classList.toggle("is-held", r.dataset.label === held); r.setAttribute("aria-pressed", String(r.dataset.label === held));
        });
      }
      function hold(label) {
        held = held === label ? null : label;
        drill.hidden = !held;
        highlight(true);
      }
      P.donutLegend(legendEl, items, hold);
      legendEl.querySelectorAll(".custom-legend-row").forEach(r => { r.setAttribute("role", "button"); r.tabIndex = 0; });
      legendEl.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.closest(".custom-legend-row")) { e.preventDefault(); e.target.click(); } });
      document.addEventListener("keydown", e => { if (e.key === "Escape" && held) hold(held); });
      drill.addEventListener("click", e => { e.preventDefault(); if (held) { MCT.drill = { sector: held, by: "colour" }; location.hash = "#people"; } });
      legendEl.addEventListener("mouseover", e => { const r = e.target.closest(".custom-legend-row"); hover = r ? r.dataset.label : null; highlight(); });
      legendEl.addEventListener("mouseleave", () => { hover = null; highlight(); });
      document.getElementById("ch-donut").on("plotly_click", ev => hold(ev.points[0].label));
      MCT._donutTotal = total;   // for checks

      // Every sector a post belongs to: horizontal bars in the sector colours, largest first; a click drills into
      // People (anyone with a post listing that sector).
      const bars = listingItems();
      document.getElementById("cap-sector-bars").textContent = "A post can belong to several sectors, so the bars add up to more than the number of posts.";
      Plotly.newPlot("ch-sector-bars", [{
        type: "bar", orientation: "h", x: bars.map(d => d.value), y: bars.map(d => d.label), marker: { color: bars.map(d => d.colour) },
        hovertemplate: "<b>%{y}</b><br>%{x:,} posts list this sector<br><i>click to see these people in the People tab</i><extra></extra>"
      }], Object.assign({}, P.LAYOUT_BASE, {
        height: 640, margin: { t: 8, r: 24, b: 58, l: 240, pad: 8 },
        xaxis: { gridcolor: P.GRID, title: { text: "<br>Post steps listing the sector", font: { size: 12 } } },
        yaxis: { autorange: "reversed", automargin: true }
      }), P.CONFIG).then(() => {
        document.getElementById("ch-sector-bars").on("plotly_click", ev => { MCT.drill = { sector: ev.points[0].y }; location.hash = "#people"; });
      });
      MCT._barsTotal = bars.reduce((a, d) => a + d.value, 0);

      const pd = periodData(v);
      const noArrival = pd.people[pd.rows.length - 1];
      document.getElementById("cap-period").innerHTML =
        "Each bar is one Meyer period: the year of Hopkins arrival, or 1908 if earlier. A bar is 100% of the sector listings on that period&rsquo;s post steps, " +
        "so a step listing two groups counts in both. People per bar: " + pd.rows.map((r, i) => esc(r) + " <strong>" + P.fmtInt(pd.people[i]) + "</strong>").join(", ") +
        ". The " + P.plural(noArrival, "person", "people") + " with no recorded arrival year form their own bar rather than being dropped. " +
        "<strong>Colour = first sector by priority; counts include every listed sector.</strong> Labels show segments of 7% or more; hover for counts. " +
        "Hurd, Meyer and Whitehorn are shown but not counted.";
      P.percentBars("ch-period", pd.rows, pd.segments, pd.totals, { height: 640, marginL: 120 });
    }
    renderSectorCharts(view);

    // ---------- People active each year, with first posts ----------
    const dated = post.filter(s => s.dated);
    const years = [];
    for (let y = L.year_first; y <= L.year_last; y++) years.push(y);
    const activeSets = years.map(() => new Set());
    const firstPost = new Map();
    dated.forEach(s => {
      const end = s.end != null ? s.end : s.start;           // no end year: start year only (Alex, ruling 5)
      for (let y = s.start; y <= end; y++) activeSets[y - L.year_first].add(s.pid);
      if (!firstPost.has(s.pid) || s.start < firstPost.get(s.pid)) firstPost.set(s.pid, s.start);
    });
    const active = activeSets.map(x => x.size);
    const firsts = years.map(y => 0);
    firstPost.forEach(y => { firsts[y - L.year_first]++; });
    const peak = Math.max(...active), peakYears = years.filter((y, i) => active[i] === peak);
    const noEnd = dated.filter(s => s.end == null).length;
    const undatedPosts = post.length - dated.length;
    document.getElementById("cap-active").innerHTML =
      "Members of the analytical cohort holding at least one dated post in each year, " + L.years +
      " (start of the first post to end of the last). A person counts once a year however many posts they held. " +
      "A post with no end year counts in its start year only (<strong>" + P.plural(noEnd, "post") + "</strong>). " +
      "Gold: people whose first dated post began that year (" + P.plural(firstPost.size, "person", "people") + " have a dated post). " +
      "Peak: <strong>" + P.plural(peak, "person", "people") + " in " + peakYears.join(", ") + "</strong>. " +
      P.plural(undatedPosts, "undated post") + " are left out. Hurd, Meyer and Whitehorn are shown but not counted.";
    P.twoLines("ch-active", { years, main: active, second: firsts, mainName: "Active that year", secondName: "First post that year",
      mainUnit: "active", secondUnit: "with their first post", peakYears, peakValue: peak, yTitle: "People" });

    // Two bars per category, navy then gold, with a legend: MD.plot.bars (the kit, unchanged) with a second series beside
    // each bar (Alex, 2026-11-01).
    function pairedBars(el, x, y, y2, o) {
      const hover = u => "<b>%{x}</b><br>%{y:,} " + u + "<extra></extra>";
      return Plotly.newPlot(el, [
        { type: "bar", x, y, name: o.unit, marker: { color: P.NAVY }, hovertemplate: hover(o.unit) },
        { type: "bar", x, y: y2, name: o.secondUnit, marker: { color: P.GOLD }, hovertemplate: hover(o.secondUnit) }
      ], Object.assign({}, P.LAYOUT_BASE, {
        barmode: "group", showlegend: true, legend: { orientation: "h", x: 0, y: 1.06, font: { size: 12 } },
        height: o.height, margin: { t: 30, r: 16, b: 50, l: 50 },
        xaxis: { tickangle: -30, title: { text: o.xTitle, font: { size: 12 }, standoff: 10 } },
        yaxis: { gridcolor: P.GRID, title: { text: o.yTitle, font: { size: 12 }, standoff: 10 } }
      }), P.CONFIG);
    }

    // ---------- Career moves per decade (Alex, 2026-11-01; definition in scripts/build_data.py) ----------
    // Two bars a decade: career moves (new positions) and, of those, the ones that changed place.
    const mvAll = D.moves.filter(m => m.counted), mv = mvAll.filter(m => m.year != null);
    const d0 = Math.floor(Math.min(...mv.map(m => m.year)) / 10) * 10, d1 = Math.floor(Math.max(...mv.map(m => m.year)) / 10) * 10;
    const decades = [];
    for (let d = d0; d <= d1; d += 10) decades.push(d);
    const perDecade = decades.map(d => mv.filter(m => m.year >= d && m.year < d + 10).length);
    const perDecadeChanged = decades.map(d => mv.filter(m => m.changed && m.year >= d && m.year < d + 10).length);
    const movers = new Set(mvAll.map(m => m.pid)).size;
    document.getElementById("cap-moves").innerHTML =
      "<strong>" + P.fmtInt(mvAll.length) + " career moves (new positions)</strong> by " + P.plural(movers, "member", "members") + " of the analytical cohort, " +
      "<strong>of which " + P.fmtInt(L.moves_changed) + " changed place</strong>. Every position after a person\u2019s first is one career move, a promotion at the same institution and a post taken while another is still held included; birth and medical degree are not positions. " +
      "A move changes place when the new position is at a different exact site, city or region from the person\u2019s previous dated position (two Hopkins buildings in Baltimore are two sites). " +
      "Each is counted in the decade its new position starts; the " + P.plural(L.moves_undated, "undated career move") + " count in the total but have no decade. " +
      "Moves to or from a step recorded only as a country, or at an unmappable place, are career moves but not changes of place. Hurd, Meyer and Whitehorn are shown but not counted.";
    pairedBars("ch-moves", decades.map(d => d + "s"), perDecade, perDecadeChanged, { unit: "career moves", secondUnit: "changed place", height: 420,
      xTitle: "Decade of the new position", yTitle: "Career moves" });

    // ---------- Top places by number of people ----------
    const atPlace = new Map();
    postRows.forEach(s => {
      if (!s.mapped_place) return;
      if (!atPlace.has(s.mapped_place)) atPlace.set(s.mapped_place, new Set());
      atPlace.get(s.mapped_place).add(s.pid);
    });
    const ranked = [...atPlace].map(([name, set]) => ({ name, n: set.size }))
      .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
    const cutoff = ranked[TOP_N - 1].n;
    const top = ranked.filter(r => r.n >= cutoff);      // keep ties at the cut rather than drop them silently
    const unmappablePosts = post.filter(s => !s.mapped_place).length;
    const rows = top.map(r => {
      const p = D.places.get(r.name);
      const kind = p.precision === "City" ? "" : " (" + (p.precision === "Area (approximate)" ? "area" : p.precision.toLowerCase()) + ")";
      const then = [p.historical_name, p.country_then].filter(Boolean).join("; ");
      return { label: P.wrapLabel(r.name + kind, 22), value: r.n,
               detail: (p.country || "") + (then ? " · at the time: " + then : "") };
    });
    document.getElementById("cap-top").innerHTML =
      "The places where the most members of the analytical cohort held a post, dated or not; each person counts once per place. " +
      "Showing <strong>" + top.length + "</strong> places (the top " + TOP_N + (top.length > TOP_N ? ", with ties at the cut" : "") + ") of " +
      P.fmtInt(ranked.length) + " places with posts. Places are mapped place names as recorded; regions, countries and areas are marked as such, so " +
      "&ldquo;United States (country)&rdquo; counts posts recorded only to the country. Birth and medical degree are left out, and " +
      P.plural(unmappablePosts, "post") + " at unmappable places are not counted. Hurd, Meyer and Whitehorn are shown but not counted.";
    P.topBars("ch-top", rows, { unit: "people", xTitle: "People", height: 120 + 34 * rows.length, marginR: 40 });
  }

  MCT.registerTab("overview", init);
})(window);
