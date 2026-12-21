/* plotly-theme.js: the house Plotly style of "The Meyer Correspondence Network" dashboard,
   with one helper per chart recipe the dashboard uses. Values come from js/charts.js.
   Needs Plotly (plotly.js-dist-min 2.35.2) loaded first. Exposes window.MD.plot.

   Rules the dashboard follows:
   - Titles and captions live in the card's HTML (Georgia h3 + .chart-caption), never in Plotly.
   - No mode bar, no animations. Every gridline that is drawn is solid #ece8e1.
   - Hover text is an HTML template with <extra></extra> to hide the trace name.
   - Charts inside a hidden tab must be resized when the tab opens: MD.plot.resizeIn(tabEl).

   Every recipe returns the Plotly.newPlot promise. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};

  const NAVY = "#002D72", GOLD_LINE = "#b8860b", GOLD = "#F0B323", GRID = "#ece8e1", INK = "#1c1a15";
  const FONT = { family: "Inter, system-ui, sans-serif", color: "#4a4640", size: 12 };
  const LAYOUT_BASE = {
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    margin: { t: 8, r: 16, b: 36, l: 56 },
    font: FONT,
    hoverlabel: { font: { family: "Inter", size: 12 } }
  };
  const CONFIG = { displayModeBar: false, responsive: true };

  // Layout used by the time-series cards: legend above the plot.
  const layout = extra => Object.assign({}, LAYOUT_BASE, {
    margin: { t: 10, r: 20, b: 44, l: 56 },
    legend: { orientation: "h", x: 0, y: 1.08, font: { size: 12 } }
  }, extra);
  // Year axis: one tick every 5 years, half a year of padding each side.
  const yearAxis = (first, last, title) => ({
    range: [first - 0.5, last + 0.5], dtick: 5, tickangle: 0, gridcolor: GRID,
    title: { text: title || "Year", font: { size: 12 }, standoff: 8 }
  });
  const valueAxis = (title, extra) => Object.assign({ title: { text: title, font: { size: 12 } }, gridcolor: GRID, rangemode: "tozero" }, extra);

  // Label ink inside a coloured segment: white or near-black, whichever contrasts more (WCAG).
  function luminance(hex) {
    const h = String(hex).replace("#", "");
    const lin = i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
  }
  function labelInk(hex) {
    const L = luminance(hex), onWhite = 1.05 / (L + 0.05), onInk = (L + 0.05) / (luminance(INK) + 0.05);
    return onWhite >= onInk ? "#ffffff" : INK;
  }
  const fmtInt = n => (n == null || isNaN(n)) ? "—" : Number(n).toLocaleString("en-US");
  const plural = (n, one, many) => fmtInt(n) + " " + (n === 1 ? one : (many || one + "s"));

  // Wrap a long category name onto two lines (small multiples use max 22).
  function wrapLabel(t, max) {
    if (t.length <= max) return t;
    const words = t.split(" "); let a = "";
    for (const w of words) { if ((a + " " + w).trim().length > max && a) break; a = (a + " " + w).trim(); }
    return a + "<br>" + t.slice(a.length).trim();
  }

  // ---- Recipes -------------------------------------------------------------------------

  // Donut with an HTML legend beside it (.donut-legend-split > .chart-frame + .custom-legend).
  // items: [{label, value, colour}] in display order. Fold anything past the top 30 into "Other".
  function donut(el, items, opts) {
    opts = opts || {};
    const unit = opts.unit || "items";
    return Plotly.newPlot(el, [{
      type: "pie", labels: items.map(d => d.label), values: items.map(d => d.value),
      marker: { colors: items.map(d => d.colour), line: { color: "#fff", width: 1 } },
      hole: 0.55, textinfo: "none", sort: false,
      hovertemplate: "<b>%{label}</b><br>%{value:,} " + unit + "<br>%{percent}" + (opts.hint ? "<br><i>" + opts.hint + "</i>" : "") + "<extra></extra>"
    }], Object.assign({}, LAYOUT_BASE, { height: opts.height || 720, showlegend: false, margin: { t: 8, r: 8, b: 8, l: 8 } }), CONFIG);
  }
  // Fills a .custom-legend element to match the donut. onPick(label) is called on row click.
  function donutLegend(el, items, onPick) {
    el.innerHTML = items.map(d =>
      '<div class="custom-legend-row' + (d.isOther ? " is-other" : "") + '" data-label="' + d.label.replace(/"/g, "&quot;") + '">' +
      '<span class="legend-swatch" style="background:' + d.colour + '"></span>' +
      '<span class="legend-label">' + d.label + '</span>' +
      '<span class="legend-count">(' + fmtInt(d.value) + ')</span></div>').join("");
    if (onPick) el.querySelectorAll(".custom-legend-row:not(.is-other)").forEach(r => r.addEventListener("click", () => onPick(r.dataset.label)));
  }

  // Vertical navy bars, e.g. by decade ("1880s"), ticks at -30 degrees.
  function bars(el, x, y, opts) {
    opts = opts || {};
    return Plotly.newPlot(el, [{
      type: "bar", x, y, marker: { color: opts.colour || NAVY },
      hovertemplate: "<b>%{x}</b><br>%{y:,} " + (opts.unit || "") + "<extra></extra>"
    }], Object.assign({}, LAYOUT_BASE, {
      height: opts.height || 720, margin: { t: 8, r: 16, b: 50, l: 50 },
      xaxis: { tickangle: -30, title: opts.xTitle ? { text: opts.xTitle, font: { size: 12 }, standoff: 10 } : undefined },
      yaxis: { gridcolor: GRID, title: opts.yTitle ? { text: opts.yTitle, font: { size: 12 }, standoff: 10 } : undefined }
    }), CONFIG);
  }

  // Horizontal "top N" bars: navy, with gold for a highlighted subset. rows: [{label, value, highlight, detail}]
  function topBars(el, rows, opts) {
    opts = opts || {};
    return Plotly.newPlot(el, [{
      type: "bar", orientation: "h", x: rows.map(r => r.value), y: rows.map(r => r.label),
      marker: { color: rows.map(r => r.highlight ? GOLD : NAVY) }, customdata: rows.map(r => r.detail || ""),
      hovertemplate: "<b>%{y}</b><br>%{customdata}<br>%{x:,} " + (opts.unit || "") + "<extra></extra>"
    }], Object.assign({}, LAYOUT_BASE, {
      height: opts.height || 720, margin: { t: 8, r: opts.marginR || 240, b: 58, l: opts.marginL || 240, pad: 20 },
      // The "<br>" before the axis title is deliberate: Plotly 2.35 ignores standoff on
      // horizontal-bar x titles, and the line break keeps the title off the tick labels.
      xaxis: { gridcolor: GRID, title: { text: "<br>" + (opts.xTitle || ""), font: { size: 12 } } },
      // rows are given top first
      yaxis: { autorange: "reversed", automargin: true }
    }), CONFIG);
  }

  // Two lines over years (main navy 2.5px, second dark gold 2px) with peak markers.
  // s: {years, main, second, mainName, secondName, peakYears, peakValue, yTitle}
  function twoLines(el, s) {
    const traces = [
      { type: "scatter", mode: "lines", name: s.mainName, x: s.years, y: s.main, line: { color: NAVY, width: 2.5 },
        hovertemplate: "%{y:,} " + (s.mainUnit || "") + "<extra></extra>" },
      { type: "scatter", mode: "lines", name: s.secondName, x: s.years, y: s.second, line: { color: GOLD_LINE, width: 2 },
        hovertemplate: "%{y:,} " + (s.secondUnit || "") + "<extra></extra>" }
    ];
    if (s.peakYears && s.peakYears.length) traces.push({ type: "scatter", mode: "markers", x: s.peakYears, y: s.peakYears.map(() => s.peakValue),
      showlegend: false, marker: { color: NAVY, size: 8, line: { color: "#fff", width: 1.5 } }, hoverinfo: "skip" });
    return Plotly.newPlot(el, traces, layout({ height: 440, hovermode: "x unified",
      xaxis: yearAxis(s.years[0], s.years[s.years.length - 1]), yaxis: valueAxis(s.yTitle || "") }), CONFIG);
  }

  // Stacked area, three navy steps dark to light. groups: [{name, values}] (max 3; pass colours for more).
  function stackedArea(el, years, groups, opts) {
    opts = opts || {};
    const fills = opts.colours || ["#002D72", "#4f76b8", "#9fb8de"];
    return Plotly.newPlot(el, groups.map((g, i) => ({
      type: "scatter", mode: "lines", stackgroup: "one", name: g.name, x: years, y: g.values,
      line: { color: "#ffffff", width: 0.6 }, fillcolor: fills[i % fills.length],
      hovertemplate: g.name + ": %{y:,}<extra></extra>"
    })), layout({ height: opts.height || 440, hovermode: "x unified",
      legend: { orientation: "h", x: 0, y: 1.08, traceorder: "normal", font: { size: 12 } },
      xaxis: yearAxis(years[0], years[years.length - 1]), yaxis: valueAxis(opts.yTitle || "") }), CONFIG);
  }

  // Stacked bars over years: navy (continuing) + dark gold (new).
  function stackedBars(el, years, a, b, opts) {
    opts = opts || {};
    return Plotly.newPlot(el, [
      { type: "bar", name: a.name, x: years, y: a.values, marker: { color: NAVY }, hovertemplate: "%{y:,} " + (a.unit || "") + "<extra></extra>" },
      { type: "bar", name: b.name, x: years, y: b.values, marker: { color: GOLD_LINE }, hovertemplate: "%{y:,} " + (b.unit || "") + "<extra></extra>" }
    ], layout({ height: opts.height || 440, barmode: "stack", bargap: 0.18, hovermode: "x unified",
      xaxis: yearAxis(years[0], years[years.length - 1]), yaxis: { title: { text: opts.yTitle || "", font: { size: 12 } }, gridcolor: GRID } }), CONFIG);
  }

  // 100% horizontal bars: one row per group, segments in category colours,
  // % labels inside segments of 7% or more, legend below.
  // rows: ["Group A", ...]; segments: [{name, colour, counts: [n per row]}]; totals: [N per row]
  function percentBars(el, rows, segments, totals, opts) {
    opts = opts || {};
    return Plotly.newPlot(el, segments.map(seg => {
      const xs = seg.counts.map((n, i) => totals[i] ? 100 * n / totals[i] : 0);
      return {
        type: "bar", orientation: "h", name: seg.name, y: rows, x: xs, customdata: seg.counts,
        marker: { color: seg.colour, line: { color: "#ffffff", width: 1 } },
        text: xs.map(x => x >= 7 ? Math.round(x) + "%" : ""), textposition: "inside", insidetextanchor: "middle",
        textfont: { color: labelInk(seg.colour), size: 11 },
        hovertemplate: "<b>%{fullData.name}</b><br>%{y}: %{customdata:,} (%{x:.1f}%)<extra></extra>"
      };
    }), layout({ height: opts.height || 620, barmode: "stack", bargap: 0.42, margin: { t: 10, r: 20, b: 40, l: opts.marginL || 80 },
      legend: { orientation: "h", x: 0, y: -0.1, traceorder: "normal", font: { size: 11 } },
      xaxis: { range: [0, 100], ticksuffix: "%", gridcolor: GRID },
      yaxis: { autorange: "reversed", tickfont: { size: 13 } } }), CONFIG);
  }

  // Sequential heatmap, white-blue to navy, every cell annotated.
  // rows (y), cols (x), counts[r][c], shares[r][c] in 0..1
  function heatmap(el, rows, cols, counts, shares, opts) {
    opts = opts || {};
    const zmax = Math.max(...shares.flat());
    const annotations = [];
    rows.forEach((r, i) => cols.forEach((c, j) => {
      const n = counts[i][j], v = shares[i][j];
      annotations.push({ x: c, y: r, text: n ? fmtInt(n) : "–", showarrow: false,
        font: { size: 11, color: v > zmax * 0.5 ? "#ffffff" : (n ? INK : "#9a958c") } });
    }));
    return Plotly.newPlot(el, [{
      type: "heatmap", x: cols, y: rows, z: shares, zmin: 0, zmax,
      colorscale: [[0, "#f4f6fa"], [1, NAVY]], xgap: 2, ygap: 2, customdata: counts,
      hovertemplate: "<b>%{y}</b><br>%{x}: %{customdata:,} (%{z:.1%})<extra></extra>",
      colorbar: { title: { text: opts.colourTitle || "Share", font: { size: 11 } }, tickformat: ".0%", thickness: 12, len: 0.6 }
    }], layout({ height: opts.height || 660, margin: { t: 40, r: 20, b: 20, l: opts.marginL || 250 }, annotations,
      xaxis: { side: "top", tickfont: { size: 12 } }, yaxis: { autorange: "reversed", tickfont: { size: 11 } } }), CONFIG);
  }

  // Resize every Plotly chart inside an element (call when a tab or carousel slide becomes visible).
  function resizeIn(rootEl) {
    (rootEl || document).querySelectorAll(".js-plotly-plot").forEach(gd => Plotly.Plots.resize(gd));
  }

  MD.plot = {
    NAVY, GOLD, GOLD_LINE, GRID, INK, FONT, LAYOUT_BASE, CONFIG,
    layout, yearAxis, valueAxis, labelInk, fmtInt, plural, wrapLabel,
    donut, donutLegend, bars, topBars, twoLines, stackedArea, stackedBars, percentBars, heatmap, resizeIn
  };
})(window);
