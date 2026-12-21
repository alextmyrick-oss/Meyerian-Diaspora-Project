/* geography.js — Institutions map, part-63.

   Layout inherited from part-62 (navy banner, floating panel/legend/
   stats, right-docked drawers). Two changes this pass:

   PART 1 — markers moved from L.circleMarker to deck.gl. All 1,832
   institutions render through a single deck.gl ScatterplotLayer via
   MD.map.attachDeckOverlay (js/map_common.js) — the same path
   map_census.html has used since part-27, over the same parchment
   basemap. Hover tooltip and click both route through
   deckInstance.pickObject(); a marker filtered out is not in the
   layer's data array so pickObject cannot return it (no fallback
   leak). The cyan affiliate highlight is now a second deck.gl
   ScatterplotLayer rather than a parallel L.layerGroup.

   PART 2 — click-to-isolate filter semantics restored. No
   checkboxes in the type panel; clicking a type row toggles its
   membership in filterState.activeTypes (empty Set = show all;
   non-empty = show only those types). Chips row inside the section
   body shows active types with individual × close plus a
   Show-all clear-all control. Row states (is-active / is-dim)
   drive the visual feedback.

   PART 129 — one mark per place. Institutions are placed by city, so
   many share a point; each place is now drawn once: a pie of its types
   (deck.gl IconLayer, pies pre-drawn into one atlas per filter state) or,
   for a single type, a plain dot (ScatterplotLayer), both sized by
   count. Replaces the one-dot-per-institution layer. See the PART 129
   block below and DRIFT_WATCH §G1.

   PART 136 — variant B (the researcher's pick of three compared in PART
   135): institutions placed at a site (data/institution_sites.json: their
   own, their parent institution's, or researcher-supplied) are drawn there,
   above the city pies; a city's pie holds only the institutions not placed
   at a site, and its tooltip gives both counts. DRIFT_WATCH §I.

   Preserved: the 39 type colours (now js/institution_types.js), 4 px dots,
   Not Listed sentinel + 161-omit, installParchmentFit zoom bound,
   fullscreen control, right-docked stackable drawers with full
   affiliate lists, sortable columns, filter-aware drawer pruning,
   MD.geography test hook. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  MD.tabInit = MD.tabInit || {};

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    }[c]));
  }

  // Hex "#RRGGBB" → [r, g, b, alpha]. deck.gl expects 0-255 alpha.
  function hexToRgba(hex, alpha) {
    const h = String(hex || "#000000").replace("#", "");
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return [r, g, b, alpha];
  }

  const DRAWER_WIDTH     = 380;
  const DOT_RADIUS_PX    = 4;
  // PART 124 — dots are opaque (was 184 = 72%), the researcher's pick
  // from 72 / 85 / 100%: every dot is exactly its legend swatch, and the
  // colour-blind and contrast figures are the palette's own (docs/
  // DRIFT_WATCH.md §G). Overlaps no longer blend; a stacked city shows its
  // top dot only (§G1).
  const DOT_ALPHA = 255;
  const HIGHLIGHT_R_PX   = 5.5;
  const HIGHLIGHT_FILL   = [0, 180, 216, 240];   // #00B4D8 (matches census)
  const HIGHLIGHT_STROKE = [30, 30, 30, 240];

  const filterState = {
    // Click-to-isolate: empty Set = show all types; non-empty = show
    // only those types. Toggle on row click.
    activeTypes: new Set(),
    typeUniverse: null,
    enriched: [],           // [{ inst, lat, lon }] — sentinel/geo-filtered once
    stats: null,
    typeCounts: null,
    statsEl: null,
    filtersEl: null,
    legendEl: null,
    data: null,
    map: null,
    mapMount: null,
    mapWrap: null,
    openDrawers: [],
    highlightedUnit: null,
    affiliatePlaces: null,
    instByName: null,
    clickInstalled: false,
    filterInfoOpen: false,
    // deck.gl overlay bundle from MD.map.attachDeckOverlay:
    deck: null,
    syncDeckFn: null,
    // The filtered institutions the place marks are built from (PART
    // 129). Rebuilt on every filter change, so a place's pie or dot and
    // its tooltip count only matching institutions and pickObject cannot
    // return an excluded one (the "matchingUnits[0] || place.units[0]"
    // leak on the census map does not exist here).
    deckData: [],
    // Tooltip DOM (deck.gl doesn't provide one in attachDeckOverlay):
    tooltipEl: null,
  };

  const CHEVRON_SVG = '<svg class="chevron" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 4l3 3 3-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // PART 295 (list 1 #24, K-6) — the map's placement counts for the About tab (js/app.js computeStrataCounts), by the rule
  // prepareEnriched draws by: "Not Listed" as the city is no city; a city with no coordinates cannot be placed
  MD.institutionPlacementStats = function (data) {
    const s = { plotted: 0, missing: 0, excluded_no_location: 0 };
    ((data && data.institutions) || []).forEach(inst => {
      if ((inst.city || "").trim() === "Not Listed") { s.excluded_no_location++; return; }
      const g = data.geoLookup && data.geoLookup.get((inst.city || "").trim() + "|" + (inst.state || "").trim() + "|" + (inst.country || "").trim());
      const ok = g && g.lat && g.lon && Number.isFinite(parseFloat(g.lat)) && Number.isFinite(parseFloat(g.lon));
      s[ok ? "plotted" : "missing"]++;
    });
    return s;
  };

  function prepareEnriched(data) {
    const { geoLookup, institutions } = data;
    let plotted = 0, missing = 0, excluded_no_location = 0, placed = 0;
    const stale = [];
    const sites = data.institutionSites ? new Map(data.institutionSites.sites.map(x => [x.name, x])) : null;
    const typeCounts = {};
    const enriched = [];
    (institutions || []).forEach(inst => {
      if ((inst.city || "").trim() === "Not Listed") { excluded_no_location++; return; }
      const key = (inst.city || "").trim() + "|"
                + (inst.state || "").trim() + "|"
                + (inst.country || "").trim();
      const g = geoLookup.get(key);
      if (!g || !g.lat || !g.lon) { missing++; return; }
      const lat = parseFloat(g.lat), lon = parseFloat(g.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) { missing++; return; }
      // PART 136 — variant B. An institution placed at a site (its own, its
      // parent institution's, or one the researcher supplied:
      // data/institution_sites.json) is drawn there; the rest stay at the
      // city point. A site whose city point no longer matches the geocode
      // (the file built before a city correction) is ignored and reported.
      const e = { inst, lat, lon, cityLat: lat, cityLon: lon, cityKey: lat.toFixed(6) + "," + lon.toFixed(6), site: null };
      const s = sites && sites.get(inst.name);
      if (s && s.placement !== "city point") {
        if (Math.abs(s.city_point[0] - lat) < 1e-6 && Math.abs(s.city_point[1] - lon) < 1e-6) {
          e.lat = s.lat; e.lon = s.lon; e.site = s; placed++;
        } else stale.push(inst.name);
      }
      enriched.push(e);
      const t = inst.type || "";
      typeCounts[t] = (typeCounts[t] || 0) + 1;
      plotted++;
    });
    if (!sites) console.warn("[geography] data/institution_sites.json not loaded: every institution drawn at its city point.");
    if (stale.length) console.warn("[geography] institution_sites.json is older than a city correction for " + stale.length +
      " institution(s), drawn at the city point instead (rebuild: python3 scripts/build_institution_sites.py):", stale);
    filterState.enriched = enriched;
    filterState.stats = { plotted, missing, excluded_no_location, placed };
    filterState.typeCounts = typeCounts;
  }

  function buildAffiliateIndex(data) {
    const instByName = new Map();
    filterState.enriched.forEach(({ inst, lat, lon, site }) => {
      instByName.set(inst.name, { lat, lon, inst, site });
    });
    const affPlaces = {};
    (data.allSeries || []).forEach(n => {
      if (n.node_type !== "INDIVIDUAL") return;
      const uid = n.unit;
      if (!uid) return;
      const places = [];
      const seen = new Set();
      for (const field of ["primary_institution", "secondary_institution", "tertiary_institution"]) {
        const iname = (n[field] || "").trim();
        if (!iname || seen.has(iname)) continue;
        seen.add(iname);
        const hit = instByName.get(iname);
        if (hit) places.push({ lat: hit.lat, lon: hit.lon, iname });
      }
      if (places.length) affPlaces[uid] = places;
    });
    filterState.affiliatePlaces = affPlaces;
    filterState.instByName = instByName;
  }

  function filtersActive() {
    return filterState.activeTypes.size > 0;
  }

  function computeFilteredData() {
    const active = filterState.activeTypes;
    const on = active.size > 0;
    return filterState.enriched.filter(({ inst }) =>
      !on || active.has(inst.type || "")
    );
  }

  // deck.gl layer factories (the place marks: placeLayers, PART 129)
  function highlightLayers() {
    if (!filterState.highlightedUnit) return [];
    const places = filterState.affiliatePlaces?.[filterState.highlightedUnit.unitId] || [];
    if (!places.length) return [];
    const { ScatterplotLayer } = deck;
    return [new ScatterplotLayer({
      id: "highlight",
      data: places,
      getPosition: d => [d.lon, d.lat],
      getRadius: HIGHLIGHT_R_PX,
      radiusUnits: "pixels",
      getFillColor: HIGHLIGHT_FILL,
      stroked: true,
      getLineColor: HIGHLIGHT_STROKE,
      getLineWidth: 0.75,
      lineWidthUnits: "pixels",
      pickable: false,
      parameters: { depthTest: false },
    })];
  }

  function layersFn() {
    return [...placeLayers(), ...highlightLayers()];
  }

  function syncDeck() {
    if (filterState.syncDeckFn) filterState.syncDeckFn();
  }

  function reapplyFilter() {
    filterState.deckData = computeFilteredData();
    syncDeck();
    renderStats(filterState.deckData.length);
    renderPanelRowStates();
    renderChipStrip();
    pruneDrawersForFilter();
    refreshPlaceDrawers();
  }

  function pruneDrawersForFilter() {
    if (!filtersActive()) return;   // no filter → nothing to prune
    const active = filterState.activeTypes;
    filterState.openDrawers.slice().forEach(d => {
      if (d.inst && !active.has(d.inst.type || "")) closeDrawer(d.el);
    });
  }

  function sortedTypesByCount() {
    const counts = filterState.typeCounts || {};
    return filterState.typeUniverse.slice().sort((a, b) => {
      const na = counts[a] || 0, nb = counts[b] || 0;
      if (na !== nb) return nb - na;
      return a.localeCompare(b);
    });
  }

  // ─────── Floating panel ────────────────────────────────────────
  function renderFilterPanel() {
    const el = filterState.filtersEl;
    if (!el) return;
    MD.empty(el);

    const head = MD.el("div", { class: "panel-head" });
    head.appendChild(MD.el("span", { class: "panel-title", text: "Filters" }));
    head.appendChild(MD.el("button", {
      class: "panel-reset", type: "button",
      title: "Clear the active types (returns to all-visible)",
      onclick: () => {
        filterState.activeTypes = new Set();
        reapplyFilter();
      },
      text: "Reset"
    }));
    el.appendChild(head);

    const section = MD.el("div", { class: "section", "data-open": "true" });

    const sectionHead = MD.el("div", { class: "section-head" });
    // J-9 (D5): the chevron, title and count are a real toggle button; the info button stays beside it
    const toggleBtn = MD.el("button", { type: "button", class: "section-toggle", "aria-expanded": "true" });
    toggleBtn.innerHTML = CHEVRON_SVG;
    toggleBtn.appendChild(MD.el("span", {
      class: "section-title", text: "Institution type"
    }));
    const badge = MD.el("span", { class: "section-badge" });
    toggleBtn.appendChild(badge);
    sectionHead.appendChild(toggleBtn);
    filterState._sectionBadge = badge;

    const infoBtn = MD.el("button", {
      class: "info-btn", type: "button",
      "aria-label": "About the institution-type taxonomy",
      "aria-expanded": "false",
      "aria-controls": "geo-inst-type-info",
      text: "i"
    });
    sectionHead.appendChild(infoBtn);
    const popover = MD.el("div", {
      class: "info-popover", id: "geo-inst-type-info",
      role: "tooltip", hidden: true
    });
    popover.innerHTML =
      "<b>39 institution types</b>, the same on every tab. About 60% of the "
      + nInst() + " institutions are Series I correspondents' main institutions; "
      + "the rest are Series II and Series III institutions. Click a type row to isolate it; "
      + "click more rows to add them to the visible set; click an active "
      + "row again to remove it. When the last active row is removed, "
      + "all types return.";
    sectionHead.appendChild(popover);
    sectionHead.addEventListener("click", ev => {
      if (ev.target.closest(".info-btn") || ev.target.closest(".info-popover")) return;
      const open = section.getAttribute("data-open") === "true";
      section.setAttribute("data-open", open ? "false" : "true");
      toggleBtn.setAttribute("aria-expanded", open ? "false" : "true");
    });
    infoBtn.addEventListener("click", ev => {
      ev.stopPropagation();
      filterState.filterInfoOpen = !filterState.filterInfoOpen;
      popover.hidden = !filterState.filterInfoOpen;
      infoBtn.classList.toggle("on", filterState.filterInfoOpen);
      infoBtn.setAttribute("aria-expanded", filterState.filterInfoOpen ? "true" : "false");
    });

    section.appendChild(sectionHead);

    const body = MD.el("div", { class: "section-body" });
    // Chip strip lives here so it stays visible above the listbox
    // scroll (matches part-60 placement). Hidden when no types are
    // active.
    const chipStrip = MD.el("div", { class: "chip-strip", hidden: true });
    body.appendChild(chipStrip);
    filterState._chipStrip = chipStrip;

    const listbox = MD.el("div", { class: "listbox" });
    filterState._listbox = listbox;
    body.appendChild(listbox);
    section.appendChild(body);
    el.appendChild(section);

    renderPanelRowStates();
    renderChipStrip();
  }

  function renderPanelRowStates() {
    const listbox = filterState._listbox;
    if (!listbox) return;
    MD.empty(listbox);
    const active = filterState.activeTypes;
    const filterOn = active.size > 0;
    const counts = filterState.typeCounts || {};
    sortedTypesByCount().forEach(t => {
      const n = counts[t] || 0;
      const isActive = active.has(t);
      const dim = filterOn && !isActive;
      const row = MD.el("button", {
        type: "button",
        class: "row"
              + (isActive ? " is-active" : "")
              + (dim ? " is-dim" : ""),
        "data-type": t,
        "aria-pressed": isActive ? "true" : "false",
        onclick: () => {
          if (active.has(t)) active.delete(t);
          else active.add(t);
          reapplyFilter();
        }
      });
      row.appendChild(MD.el("span", {
        class: "pip",
        style: "background:" + MD.instTypes.colourFor(t) + ";"
      }));
      row.appendChild(MD.el("span", { class: "lbl", text: t, title: t }));
      row.appendChild(MD.el("span", { class: "badge", text: MD.fmtInt(n) }));
      listbox.appendChild(row);
    });
    const badge = filterState._sectionBadge;
    if (badge) {
      // Section badge reads:
      //  - "39 types" when no filter is active (all-visible default)
      //  - "N of 39" when a filter isolates N types
      if (!filterOn) badge.textContent = filterState.typeUniverse.length + " types";
      else badge.textContent = active.size + " of " + filterState.typeUniverse.length;
    }
  }

  function renderChipStrip() {
    const strip = filterState._chipStrip;
    if (!strip) return;
    const active = filterState.activeTypes;
    if (active.size === 0) {
      strip.hidden = true;
      MD.empty(strip);
      return;
    }
    strip.hidden = false;
    MD.empty(strip);
    active.forEach(t => {
      const chip = MD.el("button", {
        type: "button",
        class: "filter-chip",
        title: "Remove " + t,
        onclick: (ev) => {
          ev.stopPropagation();
          filterState.activeTypes.delete(t);
          reapplyFilter();
        }
      });
      chip.appendChild(MD.el("span", {
        class: "chip-swatch",
        style: "background:" + MD.instTypes.colourFor(t) + ";"
      }));
      chip.appendChild(MD.el("span", { class: "chip-label", text: t }));
      chip.appendChild(MD.el("span", { class: "chip-x", text: "×" }));
      strip.appendChild(chip);
    });
    const clearAll = MD.el("button", {
      type: "button",
      class: "clear-all",
      title: "Clear every active type",
      onclick: (ev) => {
        ev.stopPropagation();
        filterState.activeTypes = new Set();
        reapplyFilter();
      },
      text: "Show all"
    });
    strip.appendChild(clearAll);
  }

  // ─────── Floating legend card ──────────────────────────────────
  function renderLegend() {
    // PART 295 (list 1 #24, K-6) — the institutions by the series that name them, counted, not typed
    const bySeries = (() => {
      const all = (MD.data && MD.data.institutions) || [], has = (x, s) => (x.series_set || []).includes(s);
      const c = { I: 0, II: 0, III: 0, both: 0 };
      all.forEach(x => { const i = has(x, "I"), o = has(x, "II") || has(x, "III");
                         if (i && o) c.both++; else if (i) c.I++; else if (has(x, "II")) c.II++; else if (has(x, "III")) c.III++; });
      c.IPct = all.length ? Math.round(100 * c.I / all.length) + "%" : "";
      ["I", "II", "III", "both"].forEach(k => { c[k] = c[k].toLocaleString("en-US"); });
      return c;
    })();
    const el = filterState.legendEl;
    if (!el) return;
    el.setAttribute("data-open", "true");
    el.innerHTML = ""
      + "<h3>Reading the map"
      +   "<button class=\"legend-collapse\" type=\"button\" title=\"Collapse\" aria-label=\"Collapse legend\">▾</button>"
      + "</h3>"
      + "<div class=\"legend-body\">"
      +   "<p>Each mark is one place. "
      +     "A <b>pie</b> shows the mix of institution types there; a <b>plain dot</b> is a place with one type. "
      +     "<b>Size</b> grows with the number of institutions (the smallest dot is one). "
      +     "<b>Colour</b> shows the institution's type (39 types): see the filter panel for the swatches and current counts.</p>"
      +   "<p><b>Sites and city points.</b> " + MD.fmtInt((filterState.stats && filterState.stats.placed) || 0) + " institutions are drawn at a site: "
      +     "<b>their own</b> (a confident match in Wikidata or OpenStreetMap on name, city and kind of place), "
      +     "<b>their parent institution's</b> (a department or unit where its school or hospital is), or a point "
      +     "<b>supplied by the researcher</b>. Sites draw above the city pies. Every other institution stays at its city's point, "
      +     "so a city's pie counts only the institutions not placed at a site; its tooltip gives both counts. "
      +     "Site locations are present-day: an institution that moved between 1883 and 1949 is shown where it ended up. "
      +     "The type filter recomputes pies and sites together.</p>"
      +   "<p>Hover a mark for its institutions' types, or for a single institution its name, type, affiliates count and, at a site, how it was placed. Click a place to list every institution there; click an institution to open a panel at the right listing its Series I affiliates; panels stack side by side.</p>"
      +   "<p>Inside a drawer, clicking an affiliate's name highlights that person's institutional places on the map in cyan; clicking anywhere else clears the highlight.</p>"
      +   "<p class=\"legend-note\">"
      +     bySeries.I + " of the " + nInst() + " institutions (" + bySeries.IPct + ") are Series&nbsp;I correspondents' main institutions only; " + bySeries.II + " are Series&nbsp;II institutions, " + bySeries.III + " Series&nbsp;III, and " + bySeries.both + " are both a Series&nbsp;I institution and a Series&nbsp;II or III file. An institution not placed at a site is drawn at the city recorded at the time of correspondence; placed ones at the sites described above. For biographical nationality / birthplace data, open an individual's drawer from the Individuals tab."
      +   "</p>"
      + "</div>";
    const btn = el.querySelector(".legend-collapse");
    btn?.addEventListener("click", ev => {
      ev.stopPropagation();
      const open = el.getAttribute("data-open") === "true";
      el.setAttribute("data-open", open ? "false" : "true");
      btn.textContent = open ? "▸" : "▾";
      btn.title = open ? "Expand" : "Collapse";
      btn.setAttribute("aria-label", (open ? "Expand" : "Collapse") + " legend");
    });
  }

  // ─────── Stats strip ───────────────────────────────────────────
  function renderStats(visibleCount) {
    const stats = filterState.stats;
    if (!filterState.statsEl || !stats) return;
    // PART 136 — how many of the drawn institutions sit at a site
    const atSites = filtersActive() ? filterState.deckData.filter(e => e.site).length : (stats.placed || 0);
    if (filtersActive()) {
      filterState.statsEl.textContent =
        MD.fmtInt(visibleCount) + " of " + MD.fmtInt(stats.plotted) + " visible (" + MD.fmtInt(atSites) + " at a site) · "
        + MD.fmtInt(stats.missing) + " that could not be placed · "
        + MD.fmtInt(stats.excluded_no_location) + " with no city recorded";
    } else {
      filterState.statsEl.textContent =
        MD.fmtInt(stats.plotted) + " on the map (" + MD.fmtInt(atSites) + " at a site, "
        + MD.fmtInt(stats.plotted - atSites) + " at their city) · "
        + MD.fmtInt(stats.missing) + " that could not be placed · "
        + MD.fmtInt(stats.excluded_no_location) + " with no city recorded";
    }
  }

  // ─────── Drawer stacking + squeeze ─────────────────────────────
  function layoutDrawersAndMap() {
    const N = filterState.openDrawers.length;
    filterState.openDrawers.forEach((d, i) => {
      d.el.style.right = ((N - 1 - i) * DRAWER_WIDTH) + "px";
    });
    const total = N * DRAWER_WIDTH;
    if (filterState.mapMount) filterState.mapMount.style.right = total + "px";
    if (filterState.map) filterState.map.invalidateSize({ pan: false });
    // The deck overlay is a sibling of the map pane inside .map-wrap.
    // Squeeze its right edge the same way; attachDeckOverlay's own
    // ResizeObserver picks up the new dimensions and pushes them to
    // deck (canvas + viewport + one setProps). No manual syncDeck
    // needed — the observer's re-read supersedes it.
    const overlay = filterState.mapWrap?.querySelector("#deck-overlay");
    if (overlay) overlay.style.right = total + "px";
  }

  function openInstitutionDrawer(inst) {
    const existing = filterState.openDrawers.find(d => d.inst && d.inst.name === inst.name);
    if (existing) {
      existing.el.animate?.(
        [{outline: "2px solid #002D72"}, {outline: "none"}],
        { duration: 400 }
      );
      return;
    }
    const el = document.createElement("div");
    el.className = "census-drawer institution-drawer";
    filterState.mapWrap.appendChild(el);
    const state = { sortKey: "alpha", sortDir: "asc" };
    filterState.openDrawers.push({ inst, el, state });
    layoutDrawersAndMap();
    renderInstitutionDrawer(inst, el, state);
    MD.map.drawerOpened(el, inst.name, closeDrawer);   // J-4 (D6): named, Escape closes, focus in
  }

  function closeDrawer(el) {
    const idx = filterState.openDrawers.findIndex(d => d.el === el);
    if (idx < 0) return;
    const hadFocus = el.contains(document.activeElement);
    filterState.openDrawers[idx].el.remove();
    filterState.openDrawers.splice(idx, 1);
    layoutDrawersAndMap();
    MD.map.drawerClosed(el, hadFocus, filterState.openDrawers.map(d => d.el));   // J-4: focus back to the opener
  }

  function sortAffiliates(affs, key, dir) {
    const d = dir === "desc" ? -1 : 1;
    const nameOf = a => [a.firstname, a.lastname].filter(Boolean).join(" ").trim() || a.unit || "";
    const cmp = {
      alpha:   (a, b) => nameOf(a).localeCompare(nameOf(b)) * d,
      role:    (a, b) => (a.role_1 || "").localeCompare(b.role_1 || "") * d,
      series:  (a, b) => (a.series || "").localeCompare(b.series || "") * d,
      folders: (a, b) => ((a.total_folders || 0) - (b.total_folders || 0)) * d,
    }[key] || (() => 0);
    return affs.slice().sort(cmp);
  }

  // PART 136 — where the institution is drawn, for its drawer.
  function locationHtml(inst) {
    const e = filterState.instByName && filterState.instByName.get(inst.name);
    const site = e && e.site;
    const style = "font-size:0.8rem;color:var(--txt-mid);margin-top:3px;line-height:1.4";
    if (!site) return `<div class="dw-location" style="${style}">Drawn at the city point (not placed at a site of its own).</div>`;
    const link = site.link ? ` <a href="${escapeHtml(site.link)}" target="_blank" rel="noopener">source</a>` : "";
    return `<div class="dw-location" style="${style}">${escapeHtml(placementSentence(site))}${link}<br><i>${escapeHtml(MODERN_NOTE)}</i></div>`;
  }

  function renderInstitutionDrawer(inst, el, state) {
    // PART 130 — the Series I rule used everywhere (no synthetic records);
    // inst.affiliates_count is recounted with the same rule in js/app.js.
    const affs = (filterState.data.allSeries || []).filter(n =>
      MD.instTypes.isSeriesIPerson(n)
      && (n.primary_institution || "").trim() === inst.name
    );
    const sorted = sortAffiliates(affs, state.sortKey, state.sortDir);
    const arrow = k => state.sortKey === k ? (state.sortDir === "asc" ? "▲" : "▼") : "";
    const cls   = k => state.sortKey === k ? "sort-active" : "";
    const subtitleParts = [inst.type, inst.city, inst.country].filter(Boolean);
    const subtitle = subtitleParts.join(" · ");
    const seriesPresence = (inst.series_set || []).join("/") || "—";

    // PART 81 — uncertainty note. Mirrors the Individuals-tab drawer's PART 78
    // detection: if any listed affiliate name carries "?" (archivist marker
    // for uncertain reading), surface the same wording once per drawer, above
    // the affiliate table. Same records-that-carry-a-marker rule: a drawer
    // whose affiliates all have clean names shows no note. Today the note
    // fires on 3 institutions (McLean Hospital, Cook County Hospital,
    // Instituto Fisico-Geografico Nacional de Costa Rica) — one affiliate
    // apiece, so the phrasing is kept singular for readability; a plural
    // "names" branch is included for institutions that pick up a second
    // uncertain-name affiliate later.
    const uncertainCount = sorted.reduce((k, a) => {
      const nm = [a.firstname, a.lastname].filter(Boolean).join(" ").trim() || a.unit || "";
      return k + (nm.indexOf("?") !== -1 ? 1 : 0);
    }, 0);
    const uncertaintyNoteHtml = uncertainCount > 0
      ? `<div class="drawer-uncertainty-note" style="margin:0; padding:8px 12px; border-left:3px solid var(--jhu-lt); background:var(--border-lt); color:var(--txt-mid); font-size:0.85rem; font-style:italic; line-height:1.5;">` +
        (uncertainCount === 1
          ? `The name below carrying “?” is reproduced as it appears in the finding aid; the question mark records the archivist's uncertainty about the reading.`
          : `Names below carrying “?” are reproduced as they appear in the finding aid; the question mark records the archivist's uncertainty about the reading.`) +
        `</div>`
      : "";

    el.innerHTML = `
      <div class="dw-header">
        <div class="title-block">
          <div class="place">${escapeHtml(inst.name)}</div>
          <div class="subtitle">${escapeHtml(subtitle)}</div>
          ${locationHtml(inst)}
          <div class="stats">
            <span><span class="n">${(inst.affiliates_count || 0).toLocaleString()}</span><span class="k">Series I affiliates</span></span>
            <span><span class="n">${(inst.key_contacts_count || 0).toLocaleString()}</span><span class="k">named in its folders</span></span>
            <span><span class="n">${escapeHtml(seriesPresence)}</span><span class="k">series</span></span>
          </div>
        </div>
        <button class="dw-close" title="Close drawer" aria-label="Close drawer">×</button>
      </div>
      ${uncertaintyNoteHtml}
      <div class="dw-table-wrap">
        <table class="dw-table">
          <colgroup>
            <col class="c-name"><col class="c-role"><col class="c-series"><col class="c-folders">
          </colgroup>
          <thead><tr>
            <th data-key="alpha"   class="${cls('alpha')}">Name <span class="arrow">${arrow('alpha')}</span></th>
            <th data-key="role"    class="${cls('role')}">Role <span class="arrow">${arrow('role')}</span></th>
            <th data-key="series"  class="${cls('series')}">S <span class="arrow">${arrow('series')}</span></th>
            <th data-key="folders" class="${cls('folders')}">F <span class="arrow">${arrow('folders')}</span></th>
          </tr></thead>
          <tbody>
            ${sorted.map(a => {
              const name = [a.firstname, a.lastname].filter(Boolean).join(" ").trim() || a.unit || "";
              const role = (a.role_1 || a.role_category || "").trim();
              const series = (a.series || "");
              const folders = a.total_folders || 0;
              return `
                <tr>
                  <td class="dw-name" data-unit="${escapeHtml(a.unit || "")}" data-name="${escapeHtml(name)}" title="${escapeHtml(name)} — click to highlight this person's places">${escapeHtml(name)} <button type="button" class="pd-details" data-unit="${escapeHtml(a.unit || "")}" data-inst="${escapeHtml(inst.name)}">Details</button></td>
                  <td class="dw-role" title="${escapeHtml(role)}">${escapeHtml(role)}</td>
                  <td><span class="dw-series s-${series.toLowerCase()}">${escapeHtml(series)}</span></td>
                  <td class="dw-folder" title="${folders} folders · ${escapeHtml(a.unit || "")}">${folders}</td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
      <div class="dw-footer">
        <span class="range">${sorted.length.toLocaleString()} affiliated individuals</span>
      </div>
    `;

    el.querySelectorAll("thead th[data-key]").forEach(th => {
      th.addEventListener("click", () => {
        const k = th.dataset.key;
        if (state.sortKey === k) state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
        else { state.sortKey = k; state.sortDir = k === "folders" ? "desc" : "asc"; }
        renderInstitutionDrawer(inst, el, state);
      });
    });
    el.querySelector(".dw-close")?.addEventListener("click", () => closeDrawer(el));
    refreshHighlightedNames();
  }

  // ─────── Cyan highlight ────────────────────────────────────────
  function refreshHighlightedNames() {
    document.querySelectorAll(".census-drawer.institution-drawer .dw-name.dw-name-highlighted")
      .forEach(n => n.classList.remove("dw-name-highlighted"));
    if (!filterState.highlightedUnit) return;
    const uid = filterState.highlightedUnit.unitId;
    const sel = ".census-drawer.institution-drawer .dw-name[data-unit=\""
              + ((window.CSS && CSS.escape) ? CSS.escape(uid) : uid.replace(/"/g, '\\"'))
              + "\"]";
    document.querySelectorAll(sel).forEach(n => n.classList.add("dw-name-highlighted"));
  }

  function setHighlightUnit(unitId, name) {
    if (filterState.highlightedUnit && filterState.highlightedUnit.unitId === unitId) {
      filterState.highlightedUnit = null;
    } else {
      filterState.highlightedUnit = { unitId, name: name || unitId };
    }
    syncDeck();
    refreshHighlightedNames();
  }

  function clearHighlightUnit() {
    if (!filterState.highlightedUnit) return;
    filterState.highlightedUnit = null;
    syncDeck();
    refreshHighlightedNames();
  }

  // ─────── deck.gl hover tooltip + click routing ─────────────────
  function showTooltipFor(inst, containerPoint, place) {
    const el = filterState.tooltipEl;
    if (!el) return;
    const parts = [
      "<b>" + escapeHtml(inst.name) + "</b>",
      escapeHtml(inst.type || "(unspecified)"),
      [inst.city, inst.country].filter(Boolean).map(escapeHtml).join(", "),
      "Affiliates: " + (inst.affiliates_count || 0),
    ];
    // PART 136 — where the mark is: a site (how it was placed) or the city point
    const m = place && place.members[0];
    if (m && m.site) parts.push(escapeHtml(placementSentence(m.site)), "<i>" + escapeHtml(MODERN_NOTE) + "</i>");
    else if (place && place.cityTotal > place.n) parts.push(cityCountsText(place));
    el.innerHTML = parts.join("<br>");
    // Position offset from the pointer so the cursor doesn't cover
    // the marker. Container-relative coords work because the tooltip
    // is a child of .map-wrap and .geo-map-mount is absolute-fill of
    // .map-wrap (0,0 origin shared).
    el.style.left = (containerPoint.x + 12) + "px";
    el.style.top  = (containerPoint.y + 12) + "px";
    el.hidden = false;
  }
  // PART 134 — the institution count, read from the data (2,008 since the
  // University of Washington / Washington University medical school merge).
  const nInst = () => ((MD.data && MD.data.institutions) || []).length.toLocaleString("en-US");

  function hideTooltip() {
    if (filterState.tooltipEl) filterState.tooltipEl.hidden = true;
  }


  // ═══════ PART 129 — one mark per place (DRIFT_WATCH §G1, closed) ═══════
  // The researcher's pick of three treatments compared in PART 128. Each place
  // (institutions sharing one geocoded point) is drawn once: a pie of its
  // types, or a plain dot when it holds a single type; both sized by how
  // many institutions are there.
  //   - colours only from js/institution_types.js
  //   - a place's tooltip gives its type mix; a click opens a drawer listing
  //     every institution there (one institution keeps its own tooltip and
  //     drawer)
  //   - built from the filtered institutions (filterState.deckData), so the
  //     type filter recomputes every pie
  //   - nothing depends on the order of meyer_institutions_v5.json: places,
  //     types and members are all sorted
  const PLACE = { cache: null, nMax: 0 };
  const PLACE_R_MIN = DOT_RADIUS_PX, PLACE_R_MAX = 18;
  const WHITE_RGBA = [255, 255, 255, 235];

  const placeKeyOf = e => (e.site ? "site:" : "city:") + e.lat.toFixed(6) + "," + e.lon.toFixed(6);
  const PLACEMENT_TEXT = {
    "own site": "at its own site",
    "at parent institution's site": "at its parent institution's site",
    "researcher-supplied": "placed by the researcher",
  };
  const SOURCE_TEXT = { "wikidata": "Wikidata", "osm": "OpenStreetMap", "wikidata+osm": "Wikidata and OpenStreetMap", "researcher": "the researcher" };
  const MODERN_NOTE = "Locations are present-day: an institution that moved between 1883 and 1949 is shown where it ended up.";
  // How one placed institution was placed, as a sentence.
  function placementSentence(site) {
    if (!site) return "";
    if (site.placement === "own site")
      return "At its own site: matched to " + (site.source_name || "a mapped place") + " (" + (SOURCE_TEXT[site.source] || site.source) + ").";
    if (site.placement === "at parent institution's site")
      return "At its parent institution's site: " + (site.parent || "its parent") + (site.source_name ? " (" + site.source_name + ")" : "") + ".";
    return "Placed by the researcher: " + (site.source_name || "a supplied point") + ".";
  }
  // Types at a place, most first (the pie's wedge order). Ties: the type
  // with more institutions on the whole map, then by name.
  function rankTypes(members) {
    const n = new Map();
    members.forEach(m => { const t = m.inst.type || ""; n.set(t, (n.get(t) || 0) + 1); });
    const all = filterState.typeCounts || {};
    return [...n.entries()].sort((a, b) =>
      b[1] - a[1] || (all[b[0]] || 0) - (all[a[0]] || 0) || a[0].localeCompare(b[0]));
  }
  // Group items ({inst, lat, lon}) into places, in an order that does not
  // depend on the input order: biggest place first (drawn underneath), then
  // by position. Members sorted by their type's rank at the place, then name.
  function buildPlaces(items) {
    const byKey = new Map();
    items.forEach(e => {
      const k = placeKeyOf(e);
      if (!byKey.has(k)) byKey.set(k, { key: k, lat: e.lat, lon: e.lon, members: [] });
      byKey.get(k).members.push(e);
    });
    const places = [...byKey.values()];
    places.forEach(p => {
      p.types = rankTypes(p.members);
      const order = new Map(p.types.map(([t], i) => [t, i]));
      p.members.sort((a, b) => order.get(a.inst.type || "") - order.get(b.inst.type || "") || a.inst.name.localeCompare(b.inst.name));
      p.n = p.members.length;
      p.top = p.types[0][0];
      p.kind = p.members[0].site ? "site" : "city";
      p.cityLabel = [p.members[0].inst.city, p.members[0].inst.country].filter(Boolean).join(", ");
      if (p.kind === "site") {
        // a site is named by what most of its institutions were matched to
        const nm = new Map();
        p.members.forEach(m => { const k = m.site.source_name || m.inst.name; nm.set(k, (nm.get(k) || 0) + 1); });
        p.label = [...nm.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
      } else p.label = p.cityLabel;
    });
    places.sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
    return places;
  }
  // Size by institution count, on a fixed scale (the largest unfiltered
  // place), so filtering does not rescale: 1 -> 4 px (the old dot) ... 18 px.
  function placeRadius(n) {
    const nMax = PLACE.nMax || 1;
    return n <= 1 ? PLACE_R_MIN : PLACE_R_MIN + (PLACE_R_MAX - PLACE_R_MIN) * Math.sqrt((n - 1) / Math.max(1, nMax - 1));
  }
  const typeRgba = (type, a) => hexToRgba(MD.instTypes.colourFor(type), a);

  // Everything the marks need for the current filter, built once per filter
  // state (deckData is a new array only when the filter changes), so panning
  // and zooming never rebuild it.
  function placeState() {
    const c = PLACE.cache;
    if (c && c.data === filterState.deckData) return c;
    if (!PLACE.nMax) PLACE.nMax = Math.max(1, ...buildPlaces(filterState.enriched).map(p => p.n));
    const places = buildPlaces(filterState.deckData);
    // PART 136 — each city's total under the current filter, placed sites
    // included, for the city pie's "N here; M in <city>" tooltip.
    const inCity = new Map();
    filterState.deckData.forEach(e => inCity.set(e.cityKey, (inCity.get(e.cityKey) || 0) + 1));
    places.forEach(p => { if (p.kind === "city") p.cityTotal = inCity.get(p.members[0].cityKey) || p.n; });
    PLACE.cache = Object.assign({ data: filterState.deckData, places,
      plain: places.filter(p => p.types.length === 1) }, buildPieAtlas(places.filter(p => p.types.length > 1)));
    return PLACE.cache;
  }

  // Every mixed place's pie drawn once into one pre-packed icon atlas.
  function buildPieAtlas(pies) {
    const S = 2, pad = 2;              // drawn at 2x for sharpness
    const cells = pies.map(p => { const d = Math.ceil(2 * placeRadius(p.n) + 2); return { p, d, px: d * S }; });
    const W = 1024; let x = 0, y = 0, rowH = 0;
    cells.forEach(c => {
      if (x + c.px + pad > W) { x = 0; y += rowH + pad; rowH = 0; }
      c.x = x; c.y = y; x += c.px + pad; rowH = Math.max(rowH, c.px);
    });
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = Math.max(1, y + rowH);
    const g = canvas.getContext("2d");
    const mapping = {};
    cells.forEach(c => {
      const cx = c.x + c.px / 2, cy = c.y + c.px / 2, r = c.px / 2 - S;
      let a0 = -Math.PI / 2;
      c.p.types.forEach(([t, n]) => {
        const a1 = a0 + 2 * Math.PI * n / c.p.n;
        g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a0, a1); g.closePath();
        g.fillStyle = MD.instTypes.colourFor(t); g.fill();
        a0 = a1;
      });
      g.beginPath(); g.arc(cx, cy, r, 0, 2 * Math.PI);
      g.lineWidth = S; g.strokeStyle = "rgba(255,255,255,0.92)"; g.stroke();
      mapping[c.p.key] = { x: c.x, y: c.y, width: c.px, height: c.px, anchorX: c.px / 2, anchorY: c.px / 2 };
    });
    return { atlas: canvas, mapping, pies };
  }

  // PART 136 — variant B: city pies hold only the institutions not placed at a
  // site; placed institutions are drawn at their sites. Sites draw ABOVE the
  // city pies: at world zoom a site sits within a few pixels of its city, and
  // drawn underneath, most (4 px dots) would be hidden by the city's pie and
  // could not be hovered or clicked. Same pie / dot styling for both kinds.
  function placeLayers() {
    const { ScatterplotLayer, IconLayer } = deck;
    const st = placeState();
    const pies = kind => new IconLayer({
      id: kind + "-pies", data: st.pies.filter(p => p.kind === kind), iconAtlas: st.atlas, iconMapping: st.mapping,
      getIcon: p => p.key, getPosition: p => [p.lon, p.lat],
      getSize: p => Math.ceil(2 * placeRadius(p.n) + 2), sizeUnits: "pixels",
      pickable: true, autoHighlight: true,
    });
    // Single-type places. One institution keeps the old dot: 4 px, its own
    // colour, a 0.5 px rim; several get a white rim.
    const dots = kind => new ScatterplotLayer({
      id: kind + "-dots", data: st.plain.filter(p => p.kind === kind),
      getPosition: p => [p.lon, p.lat], radiusUnits: "pixels", lineWidthUnits: "pixels",
      getRadius: p => placeRadius(p.n), getFillColor: p => typeRgba(p.top, DOT_ALPHA),
      stroked: true, getLineColor: p => p.n > 1 ? WHITE_RGBA : typeRgba(p.top, 220),
      getLineWidth: p => p.n > 1 ? 1 : 0.5,
      pickable: true, autoHighlight: true,
    });
    return [pies("city"), dots("city"), pies("site"), dots("site")];
  }

  // Tooltip: one institution as before; a place with several lists its types.
  function placeHover(picked, pt) {
    const o = picked?.object;
    if (!o) { hideTooltip(); return; }
    if (o.n === 1) { showTooltipFor(o.members[0].inst, pt, o); return; }
    const el = filterState.tooltipEl; if (!el) return;
    const SHOW = 12;
    const rows = o.types.slice(0, SHOW).map(([t, n]) =>
      '<span style="display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;vertical-align:-1px;background:' +
      MD.instTypes.colourFor(t) + '"></span>' + escapeHtml(t || "(unspecified)") + " · " + n);
    if (o.types.length > SHOW) rows.push("and " + (o.types.length - SHOW) + " more types");
    const hidden = placeHidden(o);
    const where = o.kind === "site"
      ? o.n + " institutions placed at this site · " + placementCounts(o.members) + "<br><i>" + escapeHtml(MODERN_NOTE) + "</i>"
      : cityCountsText(o);
    el.innerHTML = "<b>" + escapeHtml(o.label) + "</b><br>" + where + "<br>" + o.n + " institutions · " + o.types.length +
      (o.types.length === 1 ? " type" : " types") + (hidden ? " (" + hidden + " more hidden by the type filter)" : "") +
      "<br>" + rows.join("<br>") + "<br><i>Click for every institution here.</i>";
    el.style.left = (pt.x + 12) + "px"; el.style.top = (pt.y + 12) + "px"; el.hidden = false;
  }
  // "255 here; 299 in New York, USA including placed sites" (both under the filter)
  function cityCountsText(place) {
    return MD.fmtInt(place.n) + " here; " + MD.fmtInt(place.cityTotal || place.n) + " in " + escapeHtml(place.cityLabel) +
      " including placed sites";
  }
  function placementCounts(members) {
    const n = new Map();
    members.forEach(m => n.set(m.site.placement, (n.get(m.site.placement) || 0) + 1));
    return [...n.entries()].map(([k, v]) => v + " " + (PLACEMENT_TEXT[k] || k).replace(/^at its /, "at ").replace(/^placed /, "")).join(" · ");
  }
  function placeHidden(place) {
    if (!filtersActive()) return 0;
    return filterState.enriched.filter(e => placeKeyOf(e) === place.key).length - place.n;
  }
  function placeClick(picked) {
    const o = picked?.object;
    if (!o) return;
    if (o.n === 1) { openInstitutionDrawer(o.members[0].inst); return; }
    openPlaceDrawer(o.key);
  }

  // A drawer listing every institution at a place, by type (all of them;
  // those the type filter hides are dimmed). A name opens its own drawer.
  function openPlaceDrawer(key) {
    const existing = filterState.openDrawers.find(d => d.placeKey === key);
    if (existing) { existing.el.animate?.([{ outline: "2px solid #002D72" }, { outline: "none" }], { duration: 400 }); return; }
    const el = document.createElement("div");
    el.className = "census-drawer place-drawer";
    filterState.mapWrap.appendChild(el);
    filterState.openDrawers.push({ placeKey: key, el });
    layoutDrawersAndMap();
    renderPlaceDrawer(key, el);
    if (el.isConnected) MD.map.drawerOpened(el, (el.querySelector(".place") || {}).textContent, closeDrawer);   // J-4 (D6)
  }
  function renderPlaceDrawer(key, el) {
    const all = buildPlaces(filterState.enriched.filter(e => placeKeyOf(e) === key))[0];
    if (!all) { closeDrawer(el); return; }
    const on = filtersActive(), active = filterState.activeTypes;
    const shown = on ? all.members.filter(m => active.has(m.inst.type || "")).length : all.n;
    const groups = all.types.map(([t, n]) => {
      const hid = on && !active.has(t);
      const names = all.members.filter(m => (m.inst.type || "") === t).map(m =>
        '<tr><td class="pl-inst" data-name="' + escapeHtml(m.inst.name) + '" style="cursor:pointer;padding-left:22px" title="Open this institution">' +
        escapeHtml(m.inst.name) +
        (m.site ? '<div style="font-size:0.78rem;color:var(--txt-mid)">' + escapeHtml(placementSentence(m.site)) + "</div>" : "") +
        '</td><td class="dw-folder">' + (m.inst.affiliates_count || 0) + "</td></tr>").join("");
      return '<tbody style="' + (hid ? "opacity:0.4" : "") + '"><tr><td colspan="2" style="font-weight:600;padding-top:8px">' +
        '<span style="display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:-1px;background:' +
        MD.instTypes.colourFor(t) + '"></span>' + escapeHtml(t || "(unspecified)") + " · " + n + (hid ? " (hidden by the type filter)" : "") +
        "</td></tr>" + names + "</tbody>";
    }).join("");
    // PART 136 — a city point lists the institutions not placed at a site;
    // a site lists the institutions placed there, and how each was placed.
    const isSite = all.kind === "site";
    const cityAll = isSite ? 0 : filterState.enriched.filter(e => e.cityKey === all.members[0].cityKey).length;
    const subtitle = isSite
      ? "Institutions placed at this site, " + escapeHtml(all.cityLabel) + ". " + escapeHtml(MODERN_NOTE)
      : "Institutions at the city point, not placed at a site of their own" +
        (cityAll > all.n ? " (" + MD.fmtInt(cityAll - all.n) + " more of " + escapeHtml(all.cityLabel) + "'s institutions are drawn at their sites)" : "");
    el.innerHTML =
      '<div class="dw-header"><div class="title-block"><div class="place">' + escapeHtml(all.label) + '</div>' +
      '<div class="subtitle">' + subtitle + '</div><div class="stats">' +
      '<span><span class="n">' + all.n.toLocaleString() + '</span><span class="k">' + (isSite ? "at this site" : "here") + '</span></span>' +
      (isSite ? "" : '<span><span class="n">' + MD.fmtInt(cityAll) + '</span><span class="k">in the city, incl. placed sites</span></span>') +
      '<span><span class="n">' + all.types.length + '</span><span class="k">types</span></span>' +
      (on ? '<span><span class="n">' + shown + '</span><span class="k">shown by the filter</span></span>' : "") +
      '</div></div><button class="dw-close" title="Close drawer" aria-label="Close drawer">×</button></div>' +
      '<div class="dw-table-wrap"><table class="dw-table"><colgroup><col><col style="width:56px"></colgroup>' +
      '<thead><tr><th>Institution, by type</th><th title="Series I affiliates">Aff.</th></tr></thead>' + groups + "</table></div>";
    el.querySelector(".dw-close")?.addEventListener("click", () => closeDrawer(el));
    el.querySelectorAll(".pl-inst").forEach(td => td.addEventListener("click", () => {
      const hit = all.members.find(m => m.inst.name === td.dataset.name);
      if (hit) openInstitutionDrawer(hit.inst);
    }));
  }
  function refreshPlaceDrawers() {
    filterState.openDrawers.filter(d => d.placeKey).forEach(d => renderPlaceDrawer(d.placeKey, d.el));
  }

  // PART 130 — DRIFT_WATCH §H1. setGeoMapHeight (js/geo_subviews.js) changes
  // this map's height, e.g. when the page scrolls and the header collapses,
  // and announces it with "_geoMapHeightApplied". deck.gl re-measures on its
  // own (attachDeckOverlay's ResizeObserver); Leaflet has to be told, as it
  // already is when a drawer squeezes the map (layoutDrawersAndMap). The
  // census and diffusion maps get the same from their iframe's window resize.
  // pan:false keeps the current view. Skipped while the sub-view is hidden.
  window.addEventListener("_geoMapHeightApplied", () => {
    const m = filterState.map;
    if (m && m.getContainer().clientHeight > 0) m.invalidateSize({ pan: false });
  });

  function installMapInteractions() {
    const map = filterState.map;
    if (!map) return;

    // Read filterState.deck fresh on every event so tab-switch
    // rebuild (see filterState.rebuildDeck) doesn't leave the
    // handlers pointing at a stale deck instance.
    map.on("mousemove", ev => {
      const deckI = filterState.deck;
      if (!deckI) return;
      const cx = ev.containerPoint.x, cy = ev.containerPoint.y;
      placeHover(deckI.pickObject({ x: cx, y: cy, radius: 6 }), ev.containerPoint);
    });
    map.on("mouseout", hideTooltip);

    map.on("click", ev => {
      const deckI = filterState.deck;
      if (!deckI) return;
      placeClick(deckI.pickObject({ x: ev.containerPoint.x, y: ev.containerPoint.y, radius: 6 }));
    });
  }

  function installClickHandler() {
    if (filterState.clickInstalled) return;
    filterState.clickInstalled = true;
    // PART 196/198 — an affiliate's Details button opens the shared person drawer (before the highlight below)
    document.addEventListener("click", ev => {
      const b = ev.target.closest(".census-drawer.institution-drawer .pd-details[data-unit]");
      if (!b || !MD.openPersonDrawer) return;
      ev.stopPropagation(); ev.preventDefault();
      MD.openPersonDrawer(b.dataset.unit, { from: "geography", institution: b.dataset.inst });
    }, true);
    document.addEventListener("click", ev => {
      const panel = document.getElementById("geography-institutions");
      if (!panel || !panel.contains(ev.target)) return;
      const nameCell = ev.target.closest(".census-drawer.institution-drawer .dw-name[data-unit]");
      if (nameCell) {
        ev.stopPropagation();
        setHighlightUnit(nameCell.dataset.unit, nameCell.dataset.name || nameCell.textContent.trim());
        return;
      }
      if (ev.target.closest(".map-filters"))   return;
      if (ev.target.closest(".map-legend"))    return;
      if (ev.target.closest(".census-drawer")) return;
      clearHighlightUnit();
    });
    document.addEventListener("click", ev => {
      if (!filterState.filterInfoOpen) return;
      const inside = ev.target.closest?.(".info-popover") || ev.target.closest?.(".info-btn");
      if (inside) return;
      filterState.filterInfoOpen = false;
      const popover = document.getElementById("geo-inst-type-info");
      const btn = filterState.filtersEl?.querySelector(".info-btn");
      if (popover) popover.hidden = true;
      if (btn) { btn.classList.remove("on"); btn.setAttribute("aria-expanded", "false"); }
    });
  }

  MD.tabInit.geography = function (data) {
    const root = document.getElementById("geography-app");
    if (!root) {
      console.error("[geography] mount point #geography-app not found");
      return;
    }
    MD.empty(root);

    if (!window.L) {
      root.appendChild(MD.el("p", {
        text: "Leaflet failed to load. The Geography tab requires the Leaflet library at https://unpkg.com/leaflet@1.9.4 — check your network connection and reload."
      }));
      return;
    }
    if (!window.deck) {
      root.appendChild(MD.el("p", {
        text: "deck.gl failed to load. The Institutions map requires deck.gl 8.9.35 — check your network connection and reload."
      }));
      return;
    }

    // PART 122 — the types and their colours: js/institution_types.js.
    filterState.typeUniverse = MD.instTypes.types(data);
    filterState.activeTypes = new Set();
    filterState.openDrawers = [];
    filterState.highlightedUnit = null;

    const header = MD.el("header", { class: "map-header" });
    header.appendChild(MD.el("h2", {   // J-9 (D18): an h2 within the Geography tab (was an h1)
      text: "The Meyer Correspondence Network — Institutions"
    }));
    header.appendChild(MD.el("p", {
      text: "The "
          + nInst() + " institutions in the prosopography, coloured by type: the Series I correspondents' main institutions and the Series II and III institutions' own files. Click a "
          + "type in the filter panel to isolate it; click more to "
          + "add them to the visible set. Institutions placed at a site "
          + "(their own, their parent institution's, or one the researcher "
          + "supplied) are drawn there; the rest stay in their city's pie "
          + "of institution types, sized by how many there are. Click "
          + "a mark to list its institutions, and an institution for "
          + "its affiliated individuals; click an affiliate's name to "
          + "highlight that person's places."
    }));
    root.appendChild(header);

    const mapWrap = MD.el("div", { class: "map-wrap parchment-map" });
    root.appendChild(mapWrap);

    const mapMount = MD.el("div", { class: "geo-map-mount", id: "geography-map" });
    mapWrap.appendChild(mapMount);

    const filtersEl = MD.el("div", { class: "map-filters" });
    mapWrap.appendChild(filtersEl);
    filterState.filtersEl = filtersEl;

    const legendEl = MD.el("div", { class: "map-legend" });
    mapWrap.appendChild(legendEl);
    filterState.legendEl = legendEl;

    const statsEl = MD.el("div", { class: "map-stats", text: "Loading…" });
    mapWrap.appendChild(statsEl);
    filterState.statsEl = statsEl;

    // Hover tooltip (deck.gl doesn't provide one from
    // attachDeckOverlay); position:absolute inside .map-wrap.
    const tooltipEl = MD.el("div", { class: "deck-tooltip", hidden: true });
    mapWrap.appendChild(tooltipEl);
    filterState.tooltipEl = tooltipEl;

    filterState.mapWrap = mapWrap;
    filterState.mapMount = mapMount;

    // Initial center + zoom in the ctor so Leaflet's L.map calls
    // setView internally; that means map.getCenter/getZoom are safe
    // to read for attachDeckOverlay's initialViewState below. Fit
    // view (installParchmentFit) takes over once the container is
    // measured. This mirrors map_census.html's ctor pattern.
    //
    // Wrap disabled (part-65). Rationale: Leaflet's worldCopyJump +
    // tile noWrap:false would wrap tiles infinitely east-west, but
    // the deck.gl ScatterplotLayer renders each institution once at
    // its true longitude — pan into a wrapped copy and tiles are
    // there but dots aren't. Aligning to the census + diffusion
    // convention: tiles stop at ±180, map is freely pannable within
    // [-540, 540] longitude via maxBounds + panBounds (the fit
    // lifecycle already carries `alwaysPannable: true` +
    // `panViscosity: 0`; installParchmentFit at part-65 keeps that
    // — no snap-back guard, that belongs to the diffusion map).
    // maxBounds passes to Leaflet's ctor; installParchmentFit's fit()
    // will then swap in panBounds on the same interval.
    const map = MD.map.createLeafletMap(mapMount, {
      worldCopyJump: false, scrollWheelZoom: true,
      attributionControl: true, preferCanvas: true,
      zoomSnap: 0, zoomDelta: 0.5,
      wheelPxPerZoomLevel: 80, wheelDebounceTime: 20,
      trackResize: false,
      center: [35, 0], zoom: 2,
      maxBounds: L.latLngBounds([[-90, -540], [90, 540]]),
      maxBoundsViscosity: 0,
    });
    filterState.map = map;
    MD.map.addPositronTiles(map, { noWrap: true });
    MD.map.addFullscreenControl(map, document.getElementById('geography-institutions'));
    filterState.data = data;

    prepareEnriched(data);
    buildAffiliateIndex(data);

    // Attach deck.gl overlay. The overlay's #deck-overlay div is
    // pointer-events: none so Leaflet still receives the mousemove /
    // click events we route through pickObject. attachDeckOverlay
    // (part-64) installs its own ResizeObserver on the overlay div
    // and pushes canvas + viewport dimensions to deck on every
    // resize, so no compensating syncDeck calls are needed here at
    // boot — a single event-driven flow: layout settles → observer
    // fires → deck's canvas + viewport match the container →
    // installParchmentFit's setView fires 'zoom' → registered
    // syncDeck listener projects onto the correctly-sized canvas.
    filterState.deckData = computeFilteredData();
    function attachDeck() {
      const bundle = MD.map.attachDeckOverlay(map, mapWrap, layersFn);
      filterState.deck = bundle.deck;
      filterState.syncDeckFn = bundle.syncDeck;
      filterState.resizeDeckFn = bundle.resize;
      filterState.deckBundle = bundle;
    }
    attachDeck();

    // Tab-switch recovery. When the researcher switches AWAY from
    // this subview, .subtab-panel loses .is-active and the tab
    // section may go display:none, taking mapWrap and the overlay
    // to 0x0. deck.gl 8.9.35 does not recover its internal viewport
    // state from a display:none → display:block transition (verified:
    // setProps + explicit canvas.width/height + _onResize all leave
    // deckI.width stuck at 0). The fix, mirroring the census /
    // diffusion iframe .deactivate pattern (js/geo_subviews.js:141),
    // is to tear the deck instance down when the subview leaves and
    // rebuild it on return. Exposed for the subview's activate hook.
    filterState.rebuildDeck = function () {
      const prev = filterState.deckBundle;
      if (prev?.deck?.finalize) {
        try { prev.deck.finalize(); } catch (e) {}
      }
      // Old overlay div is still under mapWrap; remove it so
      // attachDeck's new one doesn't collide with the stale ID.
      mapWrap.querySelector('#deck-overlay')?.remove();
      attachDeck();
      // Fresh deck's initialViewState is read from Leaflet's CURRENT
      // center/zoom, but its 'move zoom viewreset' listener was
      // registered inside attachDeckOverlay's ctor and no such event
      // will fire until the user pans. Schedule an explicit resize
      // (which sets canvas dims + viewState via setProps) and a
      // syncDeck (which pushes viewState on its own frame) so the
      // fresh deck arrives at Leaflet's current view without waiting
      // for user input.
      filterState.resizeDeckFn?.();
      filterState.syncDeckFn?.();
    };

    renderFilterPanel();
    renderLegend();
    renderStats(filterState.deckData.length);

    MD.map.installParchmentFit(map, mapMount, {
      latSouth:        -57,
      latNorth:         69,
      centerLng:         0,
      worldBounds:     L.latLngBounds([[-60, -180], [78, 180]]),
      panBounds:       L.latLngBounds([[-90, -540], [90, 540]]),
      panViscosity:     0,
      alwaysPannable:   true,
      minZoomBelowFit:  0,
      titleEl:          null,
      controlsEl:       null,
    });

    installMapInteractions();
    installClickHandler();

    // Fullscreen transitions change #geography-institutions'
    // dimensions abruptly, which cascades to mapWrap and the deck
    // overlay. addFullscreenControl already fires a window resize
    // + Leaflet invalidateSize; explicitly ask the deck overlay to
    // re-read too so the canvas + viewport track the new size on
    // the same frame Leaflet does. Reads filterState.resizeDeckFn
    // fresh so a post-rebuild instance is used.
    document.addEventListener('fullscreenchange', () => {
      const target = document.getElementById('geography-institutions');
      if (!target) return;
      const isOurs = document.fullscreenElement === target
                  || target.contains?.(document.fullscreenElement)
                  || document.fullscreenElement?.contains?.(target);
      if (!isOurs) return;
      // 60 ms matches addFullscreenControl's own delay so both
      // signals arrive together.
      setTimeout(() => filterState.resizeDeckFn?.(), 60);
    });

    MD.geography = {
      openDrawerByName: (name) => {
        const hit = filterState.enriched.find(x => x.inst.name === name);
        if (hit) openInstitutionDrawer(hit.inst);
      },
      closeAllDrawers: () => {
        filterState.openDrawers.slice().forEach(d => closeDrawer(d.el));
      },
      state: filterState,
    };
  };

})(window);
