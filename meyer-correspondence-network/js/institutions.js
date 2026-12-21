/* institutions.js — Tab 4.
   PART 90 rewrite. Structure follows the PART 82-89 Individuals-tab
   template: sidebar filter panel beside a virtually-scrolled table,
   aligned boxes, counts on every option, Reset in the panel head,
   info popovers, fullscreen control, sidebar collapse.

   Sidebar carries a clickable donut of institution types + a Series
   (I/II/III) multi-select + Canadian Connections (Canada-based only,
   Yes/blank asymmetry noted in the info popover).

   The pre-PART-90 mini-map is removed — it duplicated the Geography
   Institutions map. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  MD.tabInit = MD.tabInit || {};

  const ROW_HEIGHT = 38;
  const SCROLL_HEIGHT = 540;
  const BUFFER = 6;

  const COLS = [
    { key: "display_name", label: "Institution",        w: "minmax(220px, 2fr)"   },
    { key: "type",         label: "Type",               w: "minmax(160px, 1.4fr)" },
    { key: "series",       label: "Series",             w: "120px"                },
    { key: "city",         label: "City",               w: "minmax(110px, 1fr)"   },
    { key: "country",      label: "Country",            w: "100px"                },
    { key: "affiliates",   label: "Affiliates",         w: "90px",  numeric: true },
    { key: "key_contacts", label: "Individuals", sub: "(in institutions)", w: "100px", numeric: true },
    { key: "degree",       label: "Connections",        w: "100px", numeric: true,
      tooltipKey: "totalDegree" }
  ];

  const CHEVRON_SVG = '<svg class="chevron" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 4l3 3 3-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const SIDEBAR_COLLAPSED_LS_KEY = "md-institutions-sidebar-collapsed-v1";

  // PART 90 donut config. Top-N types get their own slice; the smallest
  // tail types group into a single "Other" bucket. TOP_N = 30 matches the
  // researcher's "about 1.5% of institutions" target for the Other
  // slice (pre-PART-90 the pre-existing donut used top-8 with an
  // ~40% Other slice). PART 122 — slice, legend and row-swatch colours
  // come from js/institution_types.js, the dashboard-wide type colours
  // (was MD.INSTITUTION_TYPE_ALL_COLORS).
  const DONUT_TOP_N = 30;
  const OTHER_KEY = "(Other)";

  const state = {
    rows: [],
    filtered: [],
    sortKey: "degree",
    sortDir: -1,
    search: "",
    filters: {
      // PART 90 — donut / legend selection. Multi-select of institution
      // type strings. May contain OTHER_KEY, which means "any type in
      // state.otherTypes" (the tail types grouped into the Other slice).
      // PART 91 — this is now the ONLY filter section in the sidebar;
      // the pre-PART-91 Series + Canadian Connections sections were
      // deleted. Search input still narrows independently.
      donutTypes: new Set()
    },
    sidebarCollapsed: false,
    dom: {},
    // Type -> count for the current data (populated at build time).
    typeCounts: null,
    // Types grouped into the Other slice (populated by buildDonut).
    otherTypes: new Set()
  };

  function buildRows(data) {
    return (data.institutions || []).map(inst => ({
      id: inst.name,
      display_name: inst.name,
      type: inst.type || "",
      seriesRaw: (inst.series_set || []).join("/"),
      series: (inst.series_set || []).join("/"),
      // PART 288 (list 1 #2): the source's "Not Listed" sentinel shows as "not recorded" (not as a place name)
      city: inst.city === "Not Listed" ? "not recorded" : (inst.city || ""),
      country: inst.country === "Not Listed" ? "not recorded" : (inst.country || ""),
      degree: inst.connection_score || 0,
      affiliates: inst.affiliates_count || 0,
      key_contacts: inst.key_contacts_count || 0,
      canadian: (inst.country || "").toLowerCase() === "canada",
      raw: inst
    }));
  }

  // -------- Filters / sort --------------------------------------------- //
  function applyFiltersAndSort() {
    const q = state.search.trim().toLowerCase();
    const f = state.filters;
    state.filtered = state.rows.filter(r => {
      if (q && (r.display_name + " " + r.city + " " + r.country).toLowerCase().indexOf(q) === -1) {
        return false;
      }
      // Donut / legend selection — OR-within: row must match at least
      // one selected type (or fall inside the Other bucket if Other is
      // selected). PART 91 — the pre-PART-91 Series and Canadian
      // branches were removed; the donut is now the only sidebar
      // filter alongside the search input.
      if (f.donutTypes.size) {
        const t = r.type || "";
        let match = f.donutTypes.has(t);
        if (!match && f.donutTypes.has(OTHER_KEY) && state.otherTypes.has(t)) match = true;
        if (!match) return false;
      }
      return true;
    });
    const k = state.sortKey, dir = state.sortDir;
    state.filtered.sort((a, b) => {
      let av = a[k], bv = b[k];
      if (av == null) av = "";
      if (bv == null) bv = "";
      if (typeof av === "number" || typeof bv === "number") {
        return ((+av || 0) - (+bv || 0)) * dir;
      }
      return String(av).localeCompare(String(bv), "en", { sensitivity: "base" }) * dir;
    });
  }

  // -------- Sidebar (PART 90) ------------------------------------------ //
  function buildSidebar(rootEl) {
    const dom = state.dom;
    rootEl.classList.add("institutions-layout");

    // ---- Sidebar panel ---- //
    const panel = MD.el("div", { class: "institutions-filters" });
    dom.panel = panel;

    const panelHead = MD.el("div", { class: "panel-head" });
    panelHead.appendChild(MD.el("span", { class: "panel-title", text: "Filters" }));
    dom.panelActive = MD.el("span", { class: "panel-active-summary", text: "" });
    panelHead.appendChild(dom.panelActive);

    const headInfoBtn = MD.el("button", {
      class: "info-btn panel-info-btn", type: "button",
      "aria-label": "About combining filters",
      "aria-expanded": "false",
      title: "How filters combine"
    }, "i");
    const headPopover = MD.el("div", {
      class: "info-popover", role: "tooltip", hidden: true
    });
    headPopover.innerHTML =
      "<b>How filters combine.</b> The sidebar carries a single filter section — the " +
      "<b>donut / legend</b>. Multi-select: click one or more slices or legend squares to " +
      "filter the table to those types. Options <em>add</em> within the section (OR: a row " +
      "matches if it satisfies any of the selected types). The search input above the table " +
      "narrows the result further (AND).";
    headInfoBtn.addEventListener("click", ev => {
      ev.stopPropagation();
      const wasOpen = !headPopover.hidden;
      panel.querySelectorAll(".info-popover").forEach(p => p.hidden = true);
      panel.querySelectorAll(".info-btn.on").forEach(b => b.classList.remove("on"));
      headPopover.hidden = wasOpen;
      headInfoBtn.classList.toggle("on", !wasOpen);
      headInfoBtn.setAttribute("aria-expanded", (!wasOpen).toString());
    });
    panelHead.appendChild(headInfoBtn);
    panelHead.appendChild(headPopover);
    dom.panelReset = MD.el("button", {
      class: "panel-reset", type: "button",
      title: "Clear every active filter (returns to all-visible)",
      onclick: resetAllFilters
    }, "Reset");
    panelHead.appendChild(dom.panelReset);
    panelHead.appendChild(MD.el("button", {
      class: "panel-collapse-btn", type: "button",
      title: "Collapse the filter sidebar",
      onclick: toggleSidebarCollapse,
      "aria-label": "Collapse filter sidebar"
    }, "‹"));
    panel.appendChild(panelHead);

    dom.panelSections = MD.el("div", { class: "panel-sections" });
    panel.appendChild(dom.panelSections);

    // Section builder — mirrors js/correspondents.js buildSection.
    dom.sections = {};
    function buildSection(key, title, popoverHtml, bodyBuilder) {
      const section = MD.el("div", {
        class: "section", "data-section": key, "data-open": "true"
      });
      const head = MD.el("div", { class: "section-head" });
      // J-9 (D5): the chevron, title and count are a real toggle button; the info button stays beside it
      const toggleBtn = MD.el("button", { type: "button", class: "section-toggle", "aria-expanded": "true" });
      toggleBtn.innerHTML = CHEVRON_SVG;
      toggleBtn.appendChild(MD.el("span", { class: "section-title", text: title }));
      const badge = MD.el("span", { class: "section-badge", text: "0" });
      toggleBtn.appendChild(badge);
      head.appendChild(toggleBtn);
      const infoBtn = MD.el("button", {
        class: "info-btn", type: "button",
        "aria-label": "About " + title,
        "aria-expanded": "false", title: "About this section"
      }, "i");
      head.appendChild(infoBtn);
      const popover = MD.el("div", {
        class: "info-popover", role: "tooltip", hidden: true
      });
      popover.innerHTML = popoverHtml;
      head.appendChild(popover);
      infoBtn.addEventListener("click", ev => {
        ev.stopPropagation();
        const wasOpen = !popover.hidden;
        panel.querySelectorAll(".info-popover").forEach(p => p.hidden = true);
        panel.querySelectorAll(".info-btn.on").forEach(b => b.classList.remove("on"));
        popover.hidden = wasOpen;
        infoBtn.classList.toggle("on", !wasOpen);
        infoBtn.setAttribute("aria-expanded", (!wasOpen).toString());
      });
      head.addEventListener("click", ev => {
        if (ev.target.closest(".info-btn") || ev.target.closest(".info-popover")) return;
        const open = section.getAttribute("data-open") === "true";
        section.setAttribute("data-open", open ? "false" : "true");
        toggleBtn.setAttribute("aria-expanded", open ? "false" : "true");
      });
      section.appendChild(head);
      const body = MD.el("div", { class: "section-body" });
      section.appendChild(body);
      // Register the section BEFORE running the body builder so the
      // builder can attach optRows / other handles back onto
      // dom.sections[key] mid-build.
      dom.sections[key] = { section, head, badge, body };
      bodyBuilder(body);
      return section;
    }

    // ---- Donut section ---- //
    dom.panelSections.appendChild(buildSection(
      "donut", "Institution type",
      "<b>Institution-type composition.</b> The donut shows the top " + DONUT_TOP_N + " types by " +
      "count; the smallest types are grouped into <b>Other</b>. Each type has the same colour on every " +
      "chart and map in the dashboard. " +
      "Click a slice or a legend square to filter the table to that type; click more to add them " +
      "(OR within this section); click an active one to remove it. Selecting <b>Other</b> filters " +
      "to every type grouped inside it.",
      body => {
        const donutMount = MD.el("div", { class: "inst-donut-mount", id: "inst-donut" });
        body.appendChild(donutMount);
        const legend = MD.el("div", { class: "donut-legend" });
        dom.donutLegend = legend;
        body.appendChild(legend);
      }
    ));

    // PART 91 — the pre-PART-91 Series and Canadian Connections
    // sections were deleted from the sidebar. Their state, predicates,
    // and info popovers are gone (see js/institutions.js state.filters
    // and applyFiltersAndSort above). The donut is now the only
    // sidebar filter, and the CSS grows the donut section to fill the
    // remaining panel height so more legend rows are visible without
    // scrolling.

    rootEl.appendChild(panel);

    // Collapsed strip (see PART 82).
    const collapseStrip = MD.el("div", { class: "institutions-filters-collapsed" });
    collapseStrip.appendChild(MD.el("button", {
      class: "panel-expand-btn", type: "button",
      title: "Show filters",
      onclick: toggleSidebarCollapse
    }, "Filters ›"));
    dom.collapseStrip = collapseStrip;
    rootEl.appendChild(collapseStrip);

    // ---- Table area ---- //
    const tableArea = MD.el("div", { class: "institutions-table-area" });
    dom.tableArea = tableArea;

    const toolsBar = MD.el("div", { class: "table-tools-bar" });
    dom.search = MD.el("input", {
      type: "search", class: "table-search",
      placeholder: "Search institution name, city, or country…",
      "aria-label": "Search institutions",
      value: state.search,
      oninput: e => { state.search = e.target.value; rerender(); }
    });
    toolsBar.appendChild(dom.search);
    toolsBar.appendChild(MD.el("button", {
      class: "dl-button",
      "data-tooltip": "Download the currently visible (filtered) rows as CSV",
      onclick: downloadFiltered
    }, "Download filtered CSV"));
    dom.meta = MD.el("span", { class: "table-meta" });
    toolsBar.appendChild(dom.meta);

    // Fullscreen control (matches PART 85 style).
    const fsControl = MD.el("span", { class: "md-fs-control" });
    const fsBtn = MD.el("button", {
      type: "button", class: "md-fullscreen-btn",
      title: "Full screen (Esc to exit)",
      "aria-label": "Toggle full screen"
    });
    fsBtn.innerHTML =
      '<svg class="fs-enter" viewBox="0 0 16 16" width="14" height="14" fill="none" ' +
      'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M2.5 6V2.5H6M14 6V2.5H10.5M2.5 10v3.5H6M14 10v3.5H10.5"/></svg>' +
      '<svg class="fs-exit" viewBox="0 0 16 16" width="14" height="14" fill="none" ' +
      'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M6 2.5V6H2.5M10.5 2.5V6H14M6 14v-3.5H2.5M10.5 14v-3.5H14"/></svg>' +
      '<span class="fs-label">Full screen</span>';
    fsBtn.addEventListener("click", () => {
      if (document.fullscreenElement === rootEl) {
        document.exitFullscreen?.();
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().then(() => rootEl.requestFullscreen?.());
      } else {
        rootEl.requestFullscreen?.();
      }
    });
    fsControl.appendChild(fsBtn);
    toolsBar.appendChild(fsControl);
    dom.fsControl = fsControl;

    tableArea.appendChild(toolsBar);
    rootEl.appendChild(tableArea);

    // Restore persisted collapsed state.
    // J-9 (D13): with no saved choice, the sidebar starts collapsed on a window under 900 px
    state.sidebarCollapsed = window.innerWidth < 900;
    try {
      const saved = localStorage.getItem(SIDEBAR_COLLAPSED_LS_KEY);
      if (saved !== null) state.sidebarCollapsed = saved === "1";
    } catch (e) { /* ignore blocked storage */ }
    applyCollapsedState();
    updateSidebarStates();

    // Container-height sync (aligned boxes) — PART 85 pattern.
    function syncContainerHeight() {
      if (document.fullscreenElement === rootEl) {
        rootEl.style.removeProperty("--institutions-h");
        return;
      }
      const cs = getComputedStyle(tableArea);
      const padTop = parseFloat(cs.paddingTop) || 0;
      const padBot = parseFloat(cs.paddingBottom) || 0;
      const borderTop = parseFloat(cs.borderTopWidth) || 0;
      const borderBot = parseFloat(cs.borderBottomWidth) || 0;
      const kids = [toolsBar,
                    tableArea.querySelector(".vt-header"),
                    tableArea.querySelector(".vt-scroller")];
      let inner = 0;
      kids.forEach(el => {
        if (!el) return;
        if (el.style.display === "none") return;
        inner += el.offsetHeight;
      });
      const total = inner + padTop + padBot + borderTop + borderBot;
      if (total > 0) rootEl.style.setProperty("--institutions-h", total + "px");
    }
    requestAnimationFrame(syncContainerHeight);
    document.addEventListener("fullscreenchange", () => {
      fsControl.classList.toggle("is-fs", document.fullscreenElement === rootEl);
      requestAnimationFrame(syncContainerHeight);
    });
    window.addEventListener("resize", () => requestAnimationFrame(syncContainerHeight));
  }

  function toggleSidebarCollapse() {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    try { localStorage.setItem(SIDEBAR_COLLAPSED_LS_KEY, state.sidebarCollapsed ? "1" : "0"); }
    catch (e) { /* ignore */ }
    applyCollapsedState();
  }
  function applyCollapsedState() {
    const rootEl = document.getElementById("institutions-app");
    if (!rootEl) return;
    rootEl.classList.toggle("sidebar-collapsed", state.sidebarCollapsed);
  }

  function resetAllFilters() {
    // PART 91 — only donutTypes remains; the Series/Canadian branches
    // were deleted along with their sections.
    state.filters.donutTypes.clear();
    if (state.dom.panel) {
      state.dom.panel.querySelectorAll(".info-popover").forEach(p => p.hidden = true);
      state.dom.panel.querySelectorAll(".info-btn.on").forEach(b => b.classList.remove("on"));
    }
    updateDonutStates();
    updateSidebarStates();
    rerender();
  }

  function updateSidebarStates() {
    const f = state.filters;
    // Donut section badge
    if (state.dom.sections.donut) {
      const sz = f.donutTypes.size;
      state.dom.sections.donut.badge.textContent = MD.fmtInt(sz);
      state.dom.sections.donut.badge.classList.toggle("on", sz > 0);
    }
    // Total active summary + Reset disabled state
    const anyActive = f.donutTypes.size;
    if (state.dom.panelActive) {
      state.dom.panelActive.textContent = anyActive ? ("· " + anyActive + " active") : "";
    }
    if (state.dom.panelReset) {
      state.dom.panelReset.disabled = anyActive === 0;
    }
  }

  // -------- Donut + legend (PART 90) ----------------------------------- //
  function buildDonut(data) {
    // Sort types by count; top DONUT_TOP_N get their own slice, tail
    // groups into a single "Other" entry.
    const counts = state.typeCounts || (function () {
      const c = {};
      (data.institutions || []).forEach(inst => {
        const t = inst.type || "(unspecified)";
        c[t] = (c[t] || 0) + 1;
      });
      state.typeCounts = c;
      return c;
    })();
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, DONUT_TOP_N);
    const tail = sorted.slice(DONUT_TOP_N);
    state.otherTypes = new Set(tail.map(([t]) => t));
    const otherSum = tail.reduce((s, [_, n]) => s + n, 0);

    const labels = [], values = [], colors = [];
    top.forEach(([t, n]) => {
      labels.push(t); values.push(n);
      colors.push(MD.instTypes.colourFor(t, data));
    });
    if (otherSum > 0) {
      labels.push(OTHER_KEY); values.push(otherSum);
      colors.push(MD.instTypes.OTHER_COLOUR);
    }
    state.donutLabels = labels;
    state.donutColors = colors;

    if (!window.Plotly) return;
    Plotly.newPlot("inst-donut", [{
      type: "pie",
      labels, values,
      marker: {
        colors,
        line: { color: "#fff", width: 1 }
      },
      hole: 0.55,
      textinfo: "none",
      hovertemplate: "<b>%{label}</b><br>%{value} (%{percent})<extra></extra>"
    }], {
      paper_bgcolor: "#fff", plot_bgcolor: "#fff",
      margin: { t: 6, r: 6, b: 6, l: 6 },
      height: 260,
      font: { family: "Inter, sans-serif", size: 10, color: "#3A3A3A" },
      showlegend: false
    }, { displayModeBar: false, responsive: true }).then(() => {
      const gd = document.getElementById("inst-donut");
      if (gd && gd.on) {
        gd.on("plotly_click", (ev) => {
          const pt = ev.points && ev.points[0];
          if (pt) toggleDonutType(pt.label);
        });
      }
    });

    // Build the custom clickable legend below the donut.
    const legend = state.dom.donutLegend;
    MD.empty(legend);
    labels.forEach((lbl, i) => {
      const item = MD.el("button", {
        type: "button", class: "donut-legend-item",
        "data-type": lbl,
        "aria-pressed": "false",
        title: lbl + " — " + MD.fmtInt(values[i]) + " (" + (100 * values[i] / (data.institutions || []).length).toFixed(1) + "%)"
      });
      item.appendChild(MD.el("span", { class: "swatch", style: "background:" + colors[i] }));
      item.appendChild(MD.el("span", { class: "label", text: lbl }));
      item.appendChild(MD.el("span", { class: "count", text: MD.fmtInt(values[i]) }));
      item.addEventListener("click", () => toggleDonutType(lbl));
      legend.appendChild(item);
    });
  }

  function toggleDonutType(label) {
    const set = state.filters.donutTypes;
    if (set.has(label)) set.delete(label);
    else set.add(label);
    updateDonutStates();
    updateSidebarStates();
    rerender();
  }

  function updateDonutStates() {
    const sel = state.filters.donutTypes;
    // Legend items
    if (state.dom.donutLegend) {
      state.dom.donutLegend.querySelectorAll(".donut-legend-item").forEach(el => {
        const t = el.getAttribute("data-type");
        const active = sel.has(t);
        el.classList.toggle("is-active", active);
        el.classList.toggle("is-dim", sel.size > 0 && !active);
        el.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }
    // Donut slices — restyle marker.opacity + line to signal active/dim
    const labels = state.donutLabels || [];
    if (labels.length && window.Plotly && document.getElementById("inst-donut")) {
      const opacities = labels.map(lbl => sel.size === 0 ? 1.0 : (sel.has(lbl) ? 1.0 : 0.25));
      const lineWidths = labels.map(lbl => sel.has(lbl) ? 3 : 1);
      const lineColors = labels.map(lbl => sel.has(lbl) ? "#002D72" : "#fff");
      Plotly.restyle("inst-donut", {
        "marker.opacity": [opacities],
        "marker.line.width": [lineWidths],
        "marker.line.color": [lineColors]
      });
    }
  }

  // -------- Table (scroll frame) --------------------------------------- //
  // PART 86 pattern: header + rows share one scroll container.
  function buildScrollFrame(rootEl) {
    const dom = state.dom;
    const tt = (MD.content && MD.content.tooltips) || {};
    const gridTemplate = COLS.map(c => c.w).join(" ");

    // J-3 (D4) — as js/correspondents.js: columnheaders holding a <button> (aria-sort on the cell), and a
    // <button> for each row's name that opens the drawer; both clicks bubble to the existing handlers.
    const header = MD.el("div", {
      class: "vt-header", role: "row", "aria-rowindex": "1",
      style: "grid-template-columns:" + gridTemplate + ";"
    });
    COLS.forEach(c => {
      const th = MD.el("div", {
        class: "vt-th" + (c.numeric ? " col-num" : ""),
        role: "columnheader",
        onclick: () => {
          if (state.sortKey === c.key) state.sortDir = -state.sortDir;
          else { state.sortKey = c.key; state.sortDir = c.numeric ? -1 : 1; }
          updateHeaderSortArrows();
          rerender();
        }
      });
      th._key = c.key;
      const labelLine = MD.el("button", { type: "button", class: "vt-sort-btn" }, [
        c.label, MD.el("span", { class: "sort-arrow", "aria-hidden": "true", text: " " })
      ]);
      th.appendChild(labelLine);
      if (c.sub) th.appendChild(MD.el("span", { class: "vt-th-sub", text: c.sub }));
      // the column's definition: on the cell for the mouse (as before), and shown when its button has focus (J-9, D9)
      if (c.tooltipKey && tt[c.tooltipKey]) { th.setAttribute("data-tooltip", tt[c.tooltipKey]); th.setAttribute("data-tooltip-focus", "child"); }
      header.appendChild(th);
    });
    dom.header = header;

    const scroller = MD.el("div", { class: "vt-scroller", tabindex: "0" });
    const content  = MD.el("div", { class: "vt-content", role: "table", "aria-label": "Institutions" });
    const spacer   = MD.el("div", { class: "vt-spacer", role: "presentation" });
    const rowMount = MD.el("div", { class: "vt-rows", role: "rowgroup" });
    spacer.appendChild(rowMount);
    content.appendChild(header);
    content.appendChild(spacer);
    scroller.appendChild(content);
    rootEl.appendChild(scroller);
    dom.scroller = scroller;
    dom.content  = content;
    dom.spacer   = spacer;
    dom.rowMount = rowMount;
    dom.gridTemplate = gridTemplate;

    let pending = false;
    scroller.addEventListener("scroll", () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; renderVisibleRows(); });
    });
  }

  function updateHeaderSortArrows() {
    Array.from(state.dom.header.children).forEach(th => {
      const sorted = th._key === state.sortKey;
      th.classList.toggle("is-sorted", sorted);
      const arrow = th.querySelector(".sort-arrow");
      if (arrow) arrow.textContent = sorted ? (state.sortDir === 1 ? " ▲" : " ▼") : "";
      if (sorted) th.setAttribute("aria-sort", state.sortDir === 1 ? "ascending" : "descending");
      else th.removeAttribute("aria-sort");
    });
  }

  function rerender() {
    applyFiltersAndSort();
    state.dom.spacer.style.height = (state.filtered.length * ROW_HEIGHT) + "px";
    renderVisibleRows();
    state.dom.meta.textContent =
      MD.fmtInt(state.filtered.length) + " of " + MD.fmtInt(state.rows.length) + " shown";
    state.dom.content.setAttribute("aria-rowcount", String(state.filtered.length + 1));
  }

  function renderVisibleRows() {
    const headerH = state.dom.header ? state.dom.header.offsetHeight : 0;
    const scrollTop = state.dom.scroller.scrollTop;
    const viewportH = state.dom.scroller.clientHeight || SCROLL_HEIGHT;
    const effectiveTop = Math.max(0, scrollTop - headerH);
    const startIdx = Math.max(0, Math.floor(effectiveTop / ROW_HEIGHT) - BUFFER);
    const endIdx = Math.min(
      state.filtered.length,
      Math.ceil((effectiveTop + viewportH) / ROW_HEIGHT) + BUFFER
    );
    MD.vtRebuild(state.dom.rowMount, () => {        // J-3: keeps keyboard focus on its row as rows are rebuilt
      MD.empty(state.dom.rowMount);
      for (let i = startIdx; i < endIdx; i++) {
        state.dom.rowMount.appendChild(buildRowElement(state.filtered[i], i));
      }
    });
  }

  function buildRowElement(r, idx) {
    const tt = (MD.content && MD.content.tooltips) || {};
    const seriesDesc = (MD.content && MD.content.seriesDescriptions) || {};
    const row = MD.el("div", {
      class: "vt-row",
      style: "grid-template-columns:" + state.dom.gridTemplate +
             "; top:" + (idx * ROW_HEIGHT) + "px;",
      role: "row", "aria-rowindex": String(idx + 2),
      onclick: () => openInstitutionDrawer(r)
    });

    const swatch = MD.el("span", {
      "aria-hidden": "true",
      style: "display:inline-block; width:9px; height:9px; border-radius:50%; "
           + "flex-shrink:0; background:" + MD.instTypes.colourFor(r.type)
    });
    row.appendChild(MD.el("div", { class: "vt-td" }, [
      swatch, MD.el("button", { type: "button", class: "vt-open", "aria-haspopup": "dialog" }, r.display_name),
      r.canadian ? MD.el("span", {
        class: "canadian-badge", "data-tooltip": tt.canadian
      }, "CDN") : null
    ]));
    row.appendChild(MD.el("div", { class: "vt-td", text: r.type }));

    const seriesCell = MD.el("div", { class: "vt-td" });
    if (r.series) {
      const cls = MD.SERIES_CLASS[r.series] || "";
      seriesCell.appendChild(MD.el("span", {
        class: "series-label " + cls,
        "data-tooltip": seriesDesc[r.series] || r.series
      }, r.series));
    }
    row.appendChild(seriesCell);

    row.appendChild(MD.el("div", { class: "vt-td", text: r.city }));
    row.appendChild(MD.el("div", { class: "vt-td", text: r.country }));
    row.appendChild(MD.el("div", { class: "vt-td col-num", text: MD.fmtInt(r.affiliates) }));
    row.appendChild(MD.el("div", { class: "vt-td col-num", text: MD.fmtInt(r.key_contacts) }));
    row.appendChild(MD.el("div", { class: "vt-td col-num", text: MD.fmtInt(r.degree) }));
    Array.from(row.children).forEach(td => td.setAttribute("role", "cell"));   // J-3 (D4)
    return row;
  }

  // PART 196/198 — a person's name in an institution's drawer opens the shared person drawer
  const personName = (id, name, inst) =>
    MD.el("button", { type: "button", class: "pd-link", onclick: () => MD.openPersonDrawer(id, { from: "institutions", institution: inst }) }, name);
  function openInstitutionDrawer(r) {
    const data = MD.data;
    const sections = [];
    const dl = MD.el("dl");
    const add = (label, body) => {
      if (!body) return;
      dl.appendChild(MD.el("dt", { text: label }));
      const dd = MD.el("dd");
      if (body instanceof Node) dd.appendChild(body);
      else dd.textContent = body;
      dl.appendChild(dd);
    };
    add("Type", r.type || "—");
    add("Series", r.series || "—");
    add("Location", [r.city, r.country].filter(Boolean).join(", ") || "—");
    add("Connections", MD.fmtInt(r.degree));
    add("Series I affiliates", MD.fmtInt(r.affiliates));
    add("Individuals in institutions", MD.fmtInt(r.key_contacts));
    sections.push({ body: dl });

    // PART 130 — the Series I rule used everywhere (no synthetic records);
    // r.affiliates is recounted with the same rule in js/app.js.
    const affs = (data.allSeries || []).filter(n =>
      MD.instTypes.isSeriesIPerson(n) &&
      (n.primary_institution || "").trim() === r.id);
    if (affs.length) {
      const sorted = affs.slice().sort((a, b) =>
        (a.lastname || "").localeCompare(b.lastname || ""));
      const ul = MD.el("ul");
      sorted.slice(0, 30).forEach(a => {
        const name = [a.firstname, a.lastname].filter(Boolean).join(" ").trim() || a.unit;
        ul.appendChild(MD.el("li", {}, personName(a.unit, name, r.id)));     // PART 196/198: a link
      });
      if (sorted.length > 30) ul.appendChild(MD.el("li", {
        text: "…and " + (sorted.length - 30) + " more"
      }));
      const wrap = MD.el("div");
      wrap.appendChild(MD.el("p", {
        class: "drawer-subtitle",
        text: "Series I correspondents whose primary institution is this one. May include trustees, vendors, board members, and other non-medical roles."
      }));
      wrap.appendChild(ul);
      sections.push({ label: "Affiliated individuals", body: wrap });
    }

    const kcs = (data.keycontacts || []).filter(k =>
      (k.institution_name || "").trim() === r.id);
    if (kcs.length) {
      // PART 104 — names shown without the finding aid's trailing subject
      // ("… re research"); a name carrying the cataloguer's "?" gets the
      // same uncertainty note as the Individuals drawer.
      const names = kcs.map(k => MD.splitKeycontactName(k.name).name);
      const wrap = MD.el("div");
      if (names.slice(0, 30).some(n => n.indexOf("?") !== -1)) {
        wrap.appendChild(MD.el("p", { class: "drawer-uncertainty-note inst-kc-note", text: MD.UNCERTAIN_NAME_NOTE }));
      }
      const ul = MD.el("ul");
      kcs.slice(0, 30).forEach((k, i) => {
        const role = k.role ? " — " + k.role : "";
        ul.appendChild(MD.el("li", {}, [personName(k.keycontact_id, names[i] || "—", r.id), role]));
      });
      if (kcs.length > 30) ul.appendChild(MD.el("li", {
        text: "…and " + (kcs.length - 30) + " more"
      }));
      wrap.appendChild(ul);
      sections.push({ label: "Individuals in institutions (named in its folders)", body: wrap });
    }

    MD.openDrawer({
      title: r.display_name,
      subtitle: [r.series ? "Series " + r.series : "", r.type || "Institution"].filter(Boolean).join(" · "),
      sections
    });
  }

  function downloadFiltered() {
    MD.downloadCSV("meyerian-diaspora-institutions.csv", state.filtered.map(r => ({
      node_id: r.id, display_name: r.display_name,
      institution_type: r.type, series: r.series,
      city: r.city, country: r.country,
      affiliates: r.affiliates, key_contacts: r.key_contacts, total_degree: r.degree,
      canadian_connection: r.canadian ? "Yes" : ""
    })));
  }

  MD.tabInit.institutions = function (data) {
    const rootEl = document.getElementById("institutions-app");
    if (!rootEl) return;
    MD.empty(rootEl);
    state.rows = buildRows(data);
    buildSidebar(rootEl);
    buildScrollFrame(state.dom.tableArea);
    updateHeaderSortArrows();
    rerender();
    requestAnimationFrame(() => {
      buildDonut(data);
      updateDonutStates();
      MD.initTooltip && MD.initTooltip();
    });
  };

})(window);
