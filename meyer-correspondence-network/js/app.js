/* app.js — boot sequence, data load, hash-based tab routing.
   Stage A v5 migration: loads JSON files (built from v5 prosopography)
   instead of v1 CSVs. The legacy v1 CSVs remain in data/ as archive
   but are not consumed. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};

  // -------- Tab routing --------------------------------------------------- //
  // PART 71 — "clusters" added, positioned between "institutions" and
  // "geography" to match the nav-bar order in index.html. activateTab
  // uses this list only for hash-name validation (unknown names fall
  // back to the first entry), so leaving it out silently routed
  // #clusters back to the front page.
  // PART 73 — "homepage" added as the FIRST entry and the front-page id;
  // "overview" now names a NEW tab that holds the three charts as a
  // vertical stack. The Homepage tab's hash route is #homepage from
  // PART 73 onward. Unknown-name fallback is "homepage" now (see
  // activateTab + handleHashChange below).
  const TAB_IDS = ["homepage", "overview", "network", "individuals",
                   "institutions", "clusters", "geography", "about"];
  // PART 184: other names a tab answers to in the URL (the Correspondents: Volume & Timing tab is #network)
  const TAB_ALIASES = { correspondents: "network" };
  const initialized = new Set();

  // PART 120 — tabs whose code is fetched the first time they are opened,
  // not with the page. Everything else they need at boot (for example the
  // band counts in js/series23_band.js) loads with the page as before.
  // PART 294 (list 1 #51, L-3): d3, which only js/network.js uses, comes with it, first
  const LAZY_TAB_SCRIPTS = { network: ["https://unpkg.com/d3@7.8.5/dist/d3.min.js", "js/network.js?v=20261101-part312"] };
  const lazyTabLoads = {};
  const loadScript = src => new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(src + " did not load"));
    document.body.appendChild(s);
  });
  function loadTabScript(name) {
    if (!lazyTabLoads[name])
      lazyTabLoads[name] = LAZY_TAB_SCRIPTS[name].reduce((p, src) => p.then(() => loadScript(src)), Promise.resolve());
    return lazyTabLoads[name];
  }

  // Sub-view registry: one level of nested views inside a tab. Only geography
  // uses this today (Institutions / Correspondents census / Correspondence
  // diffusion). Registered by js/geo_subviews.js. Shape per entry:
  //
  //   MD.subViews[tabId][subId] = {
  //     label:      string,        // sub-nav link text
  //     mount:      string,        // DOM id of the panel div
  //     isDefault?: boolean,       // used when hash is just #tab (no /sub)
  //     init?:      (data) => void, // called ONCE, AFTER the panel is visible
  //     activate?:  () => void,     // called on each show (after init)
  //     deactivate?:() => void,     // called on each hide;
  //                                //   MUST call deck.finalize() on any
  //                                //   deck.gl instance so contexts don't leak
  //   }
  MD.subViews = MD.subViews || {};
  const activeSubView = {};                       // { tabId: subId }
  const initedSubViews = new Set();               // "tab/sub" once init has run

  function defaultSubViewFor(tabId) {
    const reg = MD.subViews[tabId];
    if (!reg) return null;
    for (const k in reg) if (reg[k].isDefault) return k;
    return Object.keys(reg)[0] || null;
  }

  function activateSubView(tabId, subId) {
    const reg = MD.subViews[tabId];
    if (!reg) return;
    if (!reg[subId]) subId = defaultSubViewFor(tabId);
    if (!subId) return;
    const spec = reg[subId];
    const current = activeSubView[tabId];
    if (current === subId && initedSubViews.has(tabId + "/" + subId)) return;

    // Deactivate whichever sub-view was active
    if (current && reg[current] && typeof reg[current].deactivate === "function") {
      try { reg[current].deactivate(); }
      catch (e) { console.error("[deactivate " + tabId + "/" + current + "]", e); }
    }

    // Toggle sub-nav links and panels
    const section = document.getElementById(tabId);
    if (section) {
      section.querySelectorAll(".subtab-link").forEach(a => {
        a.classList.toggle("is-active", a.dataset.subview === subId);
        // J-6 (D8): hash links, not tabs: the current one is aria-current
        if (a.dataset.subview === subId) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      });
      section.querySelectorAll(".subtab-panel").forEach(p => {
        p.classList.toggle("is-active", p.id === spec.mount);
      });
    }
    activeSubView[tabId] = subId;

    // Init runs once, AFTER the panel is visible AND the browser has
    // reflowed (so container.clientWidth reads its real value, not 0).
    // Setting .subtab-panel.is-active above only mutates classList
    // synchronously; the layout engine hasn't recomputed sizes yet in
    // this microtask. setTimeout(fn, 0) defers to after the current
    // task, giving the browser a layout pass. We used to use
    // requestAnimationFrame, but background/hidden tabs throttle RAF
    // to near-zero (Chrome pauses RAF when document.visibilityState
    // is 'hidden'), which stranded init inside the preview iframe.
    const key = tabId + "/" + subId;
    if (!initedSubViews.has(key)) {
      initedSubViews.add(key);
      setTimeout(() => {
        if (typeof spec.init === "function") {
          try { spec.init(MD.data); } catch (e) {
            console.error("[init " + key + "]", e);
          }
        }
      }, 0);
    } else if (typeof spec.activate === "function") {
      setTimeout(() => {
        try { spec.activate(); } catch (e) {
          console.error("[activate " + key + "]", e);
        }
      }, 0);
    }
  }

  function activateTab(name, subViewId) {
    // PART 73 — fallback swapped from "overview" to "homepage" to match
    // the front-page rename. Any hash pointing at an unknown tab now
    // lands on the Homepage instead of the (new) charts tab.
    if (TAB_IDS.indexOf(name) === -1) name = "homepage";
    document.querySelectorAll(".tab-link").forEach(a => {
      a.classList.toggle("is-active", a.dataset.tab === name);
      // J-6 (D8): the tab bar is a <nav> of hash links; the current one is aria-current="page"
      if (a.dataset.tab === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    document.querySelectorAll(".tab-section").forEach(s => {
      s.classList.toggle("is-active", s.id === name);
    });
    // When the tab has a sub-view registry, sub-view init is the ONLY
    // init path. The outer tabInit[name] used to run here first, but for
    // tabs with sub-views that fires while the sub-view panel is still
    // display:none (activateSubView, which toggles .subtab-panel.is-active,
    // runs AFTER this block). L.map / computeFit in the first-run tabInit
    // read a 0-dim container and lock in the wrong size; a later re-init
    // in the visible panel races with browser layout. The fix is simply
    // to skip the outer tabInit when sub-views own the tab.
    if (!initialized.has(name) && !MD.subViews[name]) {
      initialized.add(name);
      const runInit = () => {
        const initFn = MD.tabInit && MD.tabInit[name];
        if (typeof initFn === "function") {
          try { initFn(MD.data); } catch (e) {
            console.error("[init " + name + "]", e);
          }
        }
      };
      if (LAZY_TAB_SCRIPTS[name] && !(MD.tabInit && MD.tabInit[name])) {
        loadTabScript(name).then(runInit, e => {
          console.error("[load " + name + "]", e);
          initialized.delete(name);                // a later visit tries again
          const section = document.getElementById(name);
          const frame = section && section.querySelector(".placeholder-frame");
          if (frame) frame.textContent = "This tab's code could not be loaded. Check your connection and open the tab again.";
        });
      } else runInit();
    }
    // Sub-view dispatch. Runs whether the tab was already initialised or
    // not, so a hash change from #geography/institutions to #geography/
    // census still triggers activateSubView.
    if (MD.subViews[name]) activateSubView(name, subViewId);
    // PART 7.15.f v5 (fix path 3) — resize any Plotly charts within the
    // now-visible section. Necessary because the eager-init below (search for
    // "eager init") calls initFn on `overview` + `individuals` BEFORE the
    // first activateTab, so those tabs' charts render while their .tab-section
    // is still display:none → Plotly measures clientWidth=0 → falls back to
    // ~700 px default width. config.responsive:true ResizeObserver
    // empirically doesn't rescue pie charts (verified via PART 7.15.f
    // diagnostic across four failed CSS grid predictions). Explicit resize
    // on section activation refits every chart-frame to its actual container
    // width. Idempotent + safe on already-correct-sized charts.
    resizePlotlyChartsIn(name);
    MD.closeDrawer();
    syncTabBar(true);
  }

  // J-2 (D3) — below about 880 px the tab bar is one line that scrolls sideways (css/style.css):
  // keep the current tab in view, and fade an edge only while more tabs lie beyond it
  function syncTabBar(toActive) {
    const bar = document.querySelector(".tabs-inner");
    if (!bar) return;
    const more = bar.scrollWidth > bar.clientWidth + 1;
    const a = toActive && more && bar.querySelector(".tab-link.is-active");
    if (a) {
      const br = bar.getBoundingClientRect(), ar = a.getBoundingClientRect(), pad = 48;
      if (ar.left < br.left + pad) bar.scrollLeft -= br.left + pad - ar.left;
      else if (ar.right > br.right - pad) bar.scrollLeft += ar.right - (br.right - pad);
    }
    bar.classList.toggle("fade-start", more && bar.scrollLeft > 1);
    bar.classList.toggle("fade-end", more && bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 1);
  }
  (function () {
    const bar = document.querySelector(".tabs-inner");
    if (!bar) return;
    bar.addEventListener("scroll", () => syncTabBar(false), { passive: true });
    window.addEventListener("resize", () => syncTabBar(true));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => syncTabBar(true));
  })();

  // PART 7.15.f v5 — helper for the fix above. Scoped to the currently-active
  // section so switching tabs never resizes charts on hidden sections. The
  // `_fullLayout` guard skips containers Plotly hasn't rendered yet (Plotly
  // attaches _fullLayout after newPlot resolves; its absence means the div
  // isn't a Plotly graph or the render is still in-flight). Try/catch guards
  // against any unexpected Plotly version differences without breaking the
  // tab activation itself.
  function resizePlotlyChartsIn(sectionId) {
    if (typeof Plotly === "undefined" || !Plotly.Plots) return;
    const section = document.getElementById(sectionId);
    if (!section) return;
    section.querySelectorAll(".chart-frame").forEach(gd => {
      if (gd && gd._fullLayout) {
        try { Plotly.Plots.resize(gd); }
        catch (e) { console.warn("[resize " + gd.id + "]", e); }
      }
    });
  }

  function handleHashChange() {
    // PART 73 — empty-hash default swapped from "overview" to "homepage"
    // (Homepage is the new front page; the old #overview route now
    // points at the charts tab).
    const raw = window.location.hash.replace(/^#/, "") || "homepage";
    // "#tab" or "#tab/subview"; anything after the second slash is ignored.
    const parts = raw.split("/");
    activateTab(TAB_ALIASES[parts[0]] || parts[0] || "homepage", parts[1]);
  }

  // -------- Data load (JSON, not CSV) ------------------------------------ //
  // Stage A v5: four JSON files built by _build_dashboard_v5_jsons.py.
  // geocode_lookup.csv still loaded for the (currently stub) Geography
  // tab and for the Institutions mini-map.
  function fetchJSON(path) {
    return fetch(path).then(r => {
      if (!r.ok) throw new Error(path + " " + r.status);
      return r.json();
    });
  }

  // PART 294 (list 1 #51, L-3) — where each institution on the Geography map is drawn (scripts/build_institution_sites.py),
  // fetched the first time the Institutions map opens. Optional: without it every institution is drawn at its city point
  let sitesLoad = null;
  MD.loadInstitutionSites = function () {
    if (!sitesLoad) sitesLoad = fetchJSON("data/institution_sites.json?v=20261101-part312").catch(() => null)
      .then(s => { if (MD.data) MD.data.institutionSites = s; return s; });
    return sitesLoad;
  };

  function fetchCSV(path) {
    return new Promise((resolve, reject) => {
      window.Papa.parse(path, {
        download: true, header: true, skipEmptyLines: true,
        complete: r => resolve(r.data), error: reject
      });
    });
  }

  function showError(msg) {
    const loading = document.getElementById("loading");
    loading.innerHTML = "";
    loading.appendChild(MD.el("p", {
      style: "color: #a83232; font-family: var(--font-sans);",
      text: "Could not load dashboard data: " + msg +
            ". This site must be served over HTTP (not opened directly as a file://). " +
            "From the project directory, run `python -m http.server 8000` and visit localhost:8000."
    }));
  }

  async function loadContent() {
    try {
      const r = await fetch("data/content.json?v=20261101-part312");
      if (!r.ok) throw new Error("content.json " + r.status);
      const c = await r.json();
      MD.content.tabExplainers = c.tabExplainers || {};
      MD.content.seriesDescriptions = c.seriesDescriptions || {};
      MD.content.clusterDescriptions = c.clusterDescriptions || {};
      MD.content.tooltips = c.tooltips || {};
      // PART 7.12 — sig-card description text + cluster-chip hover blurbs.
      MD.content.sigScore = c.sigScore || "";
      MD.content.tooltipBlurbs = c.tooltipBlurbs || {};
    } catch (e) {
      console.warn("[content.json] failed to load, falling back to defaults:", e);
    }
    // PART 8 Substep 3.a — load member portrait manifest (soft dependency;
    // renderMemberCard degrades to silhouette if manifest absent or empty).
    // 3.b: append a cache-bust query so browsers refresh the manifest when the
    // pipeline re-runs; the manifest changes frequently while portrait coverage
    // grows, and HTTP caches otherwise pin the stale file.
    const _cb = "v=20261101-part312";       // PART 154–177 — enrichment, portrait manifest, overrides (folder counts, Series I dates, D4), cluster aliases, added records; aged passport; folder descriptions
    try {
      const p = await fetch("data/member_portraits_manifest.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("member_portraits_manifest.json " + p.status);
      MD.portraits = await p.json();
    } catch (e) {
      MD.portraits = {};
      console.info("[member_portraits_manifest] not loaded; using silhouette fallback:", e.message);
    }
    // PART 8 Substep 3.a-v5 — load Wikipedia/Wikidata enrichment manifest.
    // Provides dob, dod, birthplace, deathplace, citizenship, occupation, awards.
    // Renderer degrades gracefully when a unit has no enrichment entry.
    try {
      const p = await fetch("data/member_enrichment.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("member_enrichment.json " + p.status);
      MD.enrichment = await p.json();
    } catch (e) {
      MD.enrichment = {};
      console.info("[member_enrichment] not loaded; using v5-only fields:", e.message);
    }
    // 3.e Task 2 — per-record Wikipedia URL overrides for figures lacking a
    // wikipedia_url in v5 (Millikan I/2706, Wagner-Jauregg EXT/0626 …).
    // Renderer uses these to surface the W-icon + drive infobox linkage.
    try {
      const p = await fetch("data/member_wiki_url_overrides.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("member_wiki_url_overrides.json " + p.status);
      MD.wikiUrlOverrides = await p.json();
    } catch (e) {
      MD.wikiUrlOverrides = {};
    }
    // PART 171 — each finding-aid unit's first folder description (scripts/build_folder_descriptions.py),
    // shown on passports with two fields or fewer (js/charts.js renderMemberCard)
    try {
      const p = await fetch("data/folder_descriptions.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("folder_descriptions.json " + p.status);
      MD.folderDescriptions = (await p.json()).units || {};
    } catch (e) {
      MD.folderDescriptions = {};
      console.info("[folder_descriptions] not loaded; sparse passports go without it:", e.message);
    }
    // PART 196/198 — the roster passports (scripts/build_roster_passports.py), live since PART 198
    try {
      const p = await fetch("data/roster_passports.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("roster_passports.json " + p.status);
      MD.rosterPassports = await p.json();
    } catch (e) {
      MD.rosterPassports = null;
      console.info("[roster_passports] not loaded; the Phipps carousel goes without them:", e.message);
    }
    // PART 198 — the approved narrative notes (task 19), shown in the shared person drawer. PART 294 (list 1 #50, L-2):
    // fetched the first time a drawer opens (js/person_drawer.js), not here; null until then
    MD.narrativeNotes = null;
    // 3.f — signature manifest (Wikipedia infobox signatures) for the passport-spread right-page. PART 294 (list 1 #53,
    // L-5): no longer fetched, as no card draws a signature (3.j-d, js/charts.js); the renderer reads an empty manifest
    MD.signatures = {};
    // PART 294 (L-5) — data/external_releases.json, read once for both releases below
    const releases = fetch("data/external_releases.json?" + _cb, { cache: "no-cache" })
      .then(r => r.ok ? r.json() : {}).catch(() => ({}));
    // 3.j-r2 — v5 field overrides. Standing Rule 1: v5 JSON files untouched.
    // Corrections layered on TOP at load time via this manifest. Loader
    // mutates the raw records once boot() has fetched them (see applyV5FieldOverrides).
    try {
      const p = await fetch("data/v5_field_overrides.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("v5_field_overrides.json " + p.status);
      MD.v5FieldOverrides = await p.json();
    } catch (e) {
      MD.v5FieldOverrides = {};
    }
    // PART 158 (Task 10) — cluster keys split by separator, case or plural, renamed to one
    // canonical key at load (applied right after the overrides; see applyClusterKeyAliases).
    try {
      const p = await fetch("data/cluster_key_aliases.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("cluster_key_aliases.json " + p.status);
      MD.clusterKeyAliases = (await p.json()).aliases || {};
    } catch (e) {
      MD.clusterKeyAliases = {};
      console.warn("[cluster_key_aliases] not loaded; cluster keys as in the data:", e.message);
    }
    // PART 204 (task 9) — the records that are the same person (js/same_person.js builds the index in boot())
    try {
      const p = await fetch("data/same_person.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("same_person.json " + p.status);
      MD.samePersonFile = await p.json();
    } catch (e) {
      MD.samePersonFile = {};
      console.warn("[same_person] not loaded; each record stands for itself:", e.message);
    }
    // PART 185 — members added to clusters at load, each with its source (see applyClusterAdditions)
    try {
      const p = await fetch("data/cluster_additions.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("cluster_additions.json " + p.status);
      const j = await p.json();
      MD.clusterAdditions = j.clusters || {};
      MD.clusterAdditionsMeta = j._meta || {};
      MD.clusterAdditionsHeld = j.held || {};                     // PART 189: members kept out until checked
    } catch (e) {
      MD.clusterAdditions = {};
      MD.clusterAdditionsHeld = {};
      console.warn("[cluster_additions] not loaded; the clusters as in the data:", e.message);
    }
    // PART 189 — SECONDGEN_meyer_people (second-generation Meyer trainees with their own Series I unit), loaded through
    // scripts/import_secondgen.py, which compares versions first and records the one loaded in data/external_releases.json;
    // and the crosswalk from the release's cohort_pid (the master database's Person_ID) to names (js/second_generation.js)
    try {
      const [p, x] = await Promise.all(["data/SECONDGEN_meyer_people.json",
                                        "data/cohort_person_id_crosswalk.json"].map(f => fetch(f + "?" + _cb, { cache: "no-cache" })));
      if (!p.ok) throw new Error("SECONDGEN_meyer_people.json " + p.status);
      MD.secondGenRelease = await p.json();
      const reg = await releases, want = reg.SECONDGEN_meyer_people && reg.SECONDGEN_meyer_people.version;
      if (want && want !== MD.secondGenRelease.version)
        console.warn(`[SECONDGEN] data/ holds release ${MD.secondGenRelease.version}, but ${want} is the one recorded as loaded`);
      MD.cohortPersonIds = x.ok ? ((await x.json()).person_ids || {}) : {};
    } catch (e) {
      MD.secondGenRelease = null;
      MD.cohortPersonIds = {};
      console.info("[SECONDGEN] not loaded; no second-generation detail:", e.message);
    }
    // PART 256 — PREMEYER_people (Meyer's pre-Hopkins staff and trainees, from the APA directories), loaded through
    // scripts/import_premeyer.py, which compares versions first and records the one loaded in data/external_releases.json; and
    // its links to the dashboard's records (data/premeyer_links.json, generated with the cluster), for js/pre_hopkins.js
    try {
      const [p, x, v] = await Promise.all(["data/PREMEYER_people.json",
                                           "data/premeyer_links.json", "data/pre_hopkins_evidence.json"].map(f => fetch(f + "?" + _cb, { cache: "no-cache" })));
      if (!p.ok) throw new Error("PREMEYER_people.json " + p.status);
      MD.preMeyerRelease = await p.json();
      const reg = await releases, want = reg.PREMEYER_people && reg.PREMEYER_people.version;
      if (want && want !== MD.preMeyerRelease.version)
        console.warn(`[PREMEYER] data/ holds release ${MD.preMeyerRelease.version}, but ${want} is the one recorded as loaded`);
      MD.preMeyerLinks = x.ok ? await x.json() : { links: {} };
      MD.preHopkinsEvidence = v.ok ? await v.json() : { records: {} };        // PART 258: the finding aid's evidence
    } catch (e) {
      MD.preMeyerRelease = null;
      MD.preMeyerLinks = { links: {} };
      MD.preHopkinsEvidence = { records: {} };
      console.info("[PREMEYER] not loaded; no pre-Hopkins detail:", e.message);
    }
    // PART 165 (DRIFT_WATCH §D4) — Series I finding-aid units v5 has no record for (the
    // lettered sub-units), added at load: boot() appends them to the v5 records before the
    // overrides. The v5 files are not edited.
    try {
      const p = await fetch("data/v5_added_records.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("v5_added_records.json " + p.status);
      MD.v5AddedRecords = (await p.json()).records || [];
    } catch (e) {
      MD.v5AddedRecords = [];
      console.warn("[v5_added_records] not loaded; v5 records only:", e.message);
    }
    // PART 261 (task 5) — the cohort master database's part of the Phipps cohort roster (scripts/build_cohort_roster.py):
    // each roster entry's Person_ID, directory-only flag and Phipps years, and the master's members the roster file lacks.
    // boot() merges and appends them before the COHORT/ overrides; the roster file is not edited.
    try {
      const p = await fetch("data/cohort_roster_from_master.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("cohort_roster_from_master.json " + p.status);
      MD.cohortMaster = await p.json();
    } catch (e) {
      MD.cohortMaster = { _meta: {}, fields: {}, additions: [] };
      console.warn("[cohort_roster_from_master] not loaded; the roster file only:", e.message);
    }
    // 3.j-r4 — MANUAL_ENRICHMENT_OVERRIDES. Researcher-supplied biographical
    // fields for records whose Wikipedia article is missing / wrong / points
    // at a non-person entity (e.g. Hincks I/1710 → CMHA article). Overlays
    // MD.enrichment[unit] AFTER the enrichment file loads. Non-scraper data
    // path: researcher can hand-populate a record without touching v5 or
    // running the Wikipedia pipeline.
    try {
      const p = await fetch("data/manual_enrichment_overrides.json?" + _cb, { cache: "no-cache" });
      if (!p.ok) throw new Error("manual_enrichment_overrides.json " + p.status);
      const manual = await p.json();
      MD.manualEnrichmentOverrides = manual;
      Object.keys(manual).forEach(uid => {
        if (uid.startsWith("_")) return;
        const patch = manual[uid];
        if (!patch || typeof patch !== "object") return;
        const base = MD.enrichment[uid] || {};
        // Merge: manual entries win over any Wikipedia-sourced fields.
        MD.enrichment[uid] = Object.assign({}, base, patch);
      });
    } catch (e) {
      MD.manualEnrichmentOverrides = {};
    }
  }

  async function boot() {
    try {
      const [allSeries, institutions, keycontacts, phippsInventory, cohortRoster, extendedCorrespondents, geo, _content, series23Links] = await Promise.all([
        // PART 294 (list 1 #53, L-5) — the URL map_census.html asks for, so the browser downloads the file once; and the
        // cache version on every data file here, so an update reaches the browser without a hard reload
        fetchJSON("data/meyer_all_series_v5.json?v=20261101-part312"),
        fetchJSON("data/meyer_institutions_v5.json?v=20261101-part312"),
        fetchJSON("data/meyer_keycontacts_v5.json?v=20261101-part312"),
        fetchJSON("data/meyer_phipps_inventory_v5.json?v=20261101-part312"),
        // PART 3.x spot-check Correction 3 — Cohort Master roster with v5 crosswalk
        fetchJSON("data/meyer_cohort_master_roster_v5.json?v=20261101-part312").catch(() => []),
        // PART 4.1 Phase 2 — Extended correspondents (encl. + S-II/III secondary)
        fetchJSON("data/meyer_extended_correspondents_v5.json?v=20261101-part312").catch(() => []),
        fetchCSV("data/geocode_lookup.csv?v=20261101-part312"),
        // PART 99 — meyer_network_nodes.json / meyer_network_edges.json are
        // no longer loaded: their only reader was the PART 7.4 network graph,
        // which the Correspondents: Volume & Timing tab replaced. That tab
        // reads allSeries + institutions. TASK 14 (2026-10-12): the files
        // were removed from the repo and the builder no longer writes them;
        // a copy is kept beside the builder (DRIFT_WATCH §P).
        loadContent(),
        // PART 105 — finding-aid folders naming the 252 Series II/III people
        // (built by scripts/build_series23_folder_links.py, PART 103); read
        // by the Correspondents: Volume & Timing band. Optional.
        fetchJSON("data/series23_folder_links.json?v=20261101-part312").catch(() => null)
        // PART 136's data/institution_sites.json: PART 294 (list 1 #51, L-3) fetches it when the Institutions map
        // first opens (MD.loadInstitutionSites, below; js/geo_subviews.js)
      ]);

      // Build geocode lookup map
      const geoLookup = new Map();
      geo.forEach(r => {
        const key = (r.city || "") + "|" + (r.state || "") + "|" + (r.country || "");
        geoLookup.set(key, r);
      });

      // 3.j-r2 — apply V5_FIELD_OVERRIDES BEFORE any downstream indexing so
      // every reader (search, drawer, cluster build) sees the corrected
      // value. Underlying meyer_all_series_v5.json is NOT modified.
      // (PART 99 — the PART 77 mirroring of these patches onto network
      // nodes and the PART 79/80 superseded_by / not_a_person trim were
      // removed with the network tables. That trim only ever touched the
      // network arrays; no other reader's data changes.)
      // PART 165 — the added records join the v5 records first, so the overrides, the cluster
      // aliases and every reader treat them like any record (scripts/v5_loader.py and
      // map_census.html do the same). A unit v5 already has is skipped.
      const v5Units = new Set(allSeries.map(r => r.unit));
      (MD.v5AddedRecords || []).forEach(r => {
        if (v5Units.has(r.unit)) { console.warn("[v5_added_records] " + r.unit + " is already in v5; added record skipped"); return; }
        allSeries.push(Object.assign({}, r));
      });
      // PART 261 — the cohort master's fields merged into each roster entry, and its members the roster file lacks
      // appended, before the overrides (scripts/v5_loader.py load_roster does the same)
      const cmFields = (MD.cohortMaster && MD.cohortMaster.fields) || {};
      cohortRoster.forEach(c => Object.assign(c, cmFields[c.cohort_pid] || {}));
      const rosterPids = new Set(cohortRoster.map(c => c.cohort_pid));
      ((MD.cohortMaster && MD.cohortMaster.additions) || []).forEach(e => {
        if (rosterPids.has(e.cohort_pid)) { console.warn("[cohort_roster_from_master] " + e.cohort_pid + " is already on the roster; skipped"); return; }
        cohortRoster.push(Object.assign({}, e));
      });
      const ov = MD.v5FieldOverrides || {};
      Object.keys(ov).forEach(uid => {
        if (uid.startsWith("_")) return;   // skip _meta and other non-record keys
        const patches = ov[uid];
        if (!patches || typeof patches !== "object") return;
        let target = null;
        if (uid.startsWith("EXT/"))       target = extendedCorrespondents.find(r => r.ext_id === uid);
        else if (uid.startsWith("KC_"))   target = keycontacts.find(r => r.keycontact_id === uid);
        // PART 225 — a cohort roster entry, COHORT/<pid> (a cleared v5_crosswalk unlinks it from a Series I unit; the
        // Python builders apply the same entries, scripts/v5_loader.py load_roster)
        else if (uid.startsWith("COHORT/")) target = cohortRoster.find(c => "COHORT/" + c.cohort_pid === uid);
        // PART 131 — institution records (meyer_institutions_v5.json) have no ID;
        // INST/<name as it reads in the file>. A key that matches nothing (the
        // file regenerated with the name already corrected) is reported.
        else if (uid.startsWith("INST/")) {
          target = institutions.find(r => r.name === uid.slice(5));
          if (!target) console.warn("[overrides] " + uid + " matches no institution record (already corrected in the file?)");
        }
        else                              target = allSeries.find(r => r.unit === uid);
        // PART 190 — an override whose note adds a source line (it carries _hist_sig_note_addition or _hist_sig_note_added:
        // William James's ASPR line, Eileen Garrett's birth-date note) keeps the note as v5 had it, which the Most
        // Extensively Documented score reads (js/charts.js sigScore): a source note does not count as documentation
        if (target && patches.hist_sig_note != null && (patches._hist_sig_note_addition || patches._hist_sig_note_added))
          target._hist_sig_note_v5 = target.hist_sig_note || "";
        if (target) Object.assign(target, patches);
      });
      // PART 134 — an INST/ override carrying _merged_into folds a duplicate
      // institution record into another: the record is dropped here, before
      // the recount, and its people follow their own (unit) overrides.
      for (let i = institutions.length - 1; i >= 0; i--) {
        const into = institutions[i]._merged_into;
        if (!into) continue;
        if (!institutions.some(r => r.name === into && !r._merged_into))
          console.warn("[overrides] INST/" + institutions[i].name + " merges into a missing record: " + into);
        institutions.splice(i, 1);
      }
      // PART 158 — after the overrides, before anything reads a cluster key
      [allSeries, extendedCorrespondents, keycontacts].forEach(applyClusterKeyAliases);
      // PART 185 — then the members added to clusters
      applyClusterAdditions(allSeries, extendedCorrespondents, keycontacts);
      // PART 204 (task 9) — then the same-person index (data/same_person.json and v5's own links), read by every tab; the
      // records it merges stand for their survivor from here on (js/same_person.js apply)
      MD.person = window.SamePerson.build(MD.samePersonFile, { roster: cohortRoster, ext: extendedCorrespondents });
      const merged = window.SamePerson.apply(MD.person, { allSeries, keycontacts, ext: extendedCorrespondents });
      console.info(`[same_person] ${MD.person.size()} people in data/same_person.json; ${merged} records merged into their survivor`);
      // the Individuals tab's rows, one per person (js/correspondents.js buildRows and the live counts share it): each
      // record's own filters, then one record per person — the survivor, or (a synthetic survivor, which the tab does
      // not list) the person's first record it does list
      const v5Superseded = r => r.superseded_by && !r._same_person;
      const indivBase = new Map();
      allSeries.forEach(n => { if (n.node_type === "INDIVIDUAL" && !String(n.unit || "").startsWith("SYNTH/") && !v5Superseded(n) && !n.not_a_person) indivBase.set(n.unit, n); });
      keycontacts.forEach(k => { if (!v5Superseded(k) && !k.not_a_person) indivBase.set(k.keycontact_id, k); });
      cohortRoster.forEach(c => { if (c.cohort_only) indivBase.set("COHORT/" + c.cohort_pid, c); });
      extendedCorrespondents.forEach(e => { if (e.match_status === "new_extended_correspondent" && !v5Superseded(e) && !e.not_a_person) indivBase.set(e.ext_id, e); });
      MD.individualsListed = id => indivBase.has(id) && MD.person.standIn(id, x => indivBase.has(x)) === id;

      // PART 130 — DRIFT_WATCH §H2. affiliates_count in meyer_institutions_v5.json
      // counts every v5 record naming the institution as its primary one,
      // including the institution's own Series II/III folder; the drawers list
      // only Series I correspondents. Recount once here, after the overrides,
      // with the Series I rule the drawers and charts use
      // (MD.instTypes.isSeriesIPerson: no synthetic records), so every count
      // agrees with its list; connection_score follows. The file is unchanged;
      // the builder fix is logged in DRIFT_WATCH as open.
      const seriesIAt = new Map();
      allSeries.forEach(r => {
        if (!MD.instTypes.isSeriesIPerson(r)) return;
        const p = (r.primary_institution || "").trim();
        if (p) seriesIAt.set(p, (seriesIAt.get(p) || 0) + 1);
      });
      // PART 204 (task 9) — the connection score counts a person once: a key contact at the institution who is the same
      // person (MD.person) as one of its Series I correspondents, or as another of its key contacts, is not added again.
      // (None does in the data today; the file's key_contacts_count is kept as it is.)
      const s1PeopleAt = new Map(), kcPeopleAt = new Map(), twiceAt = new Map();
      const addTo = (m, inst, id) => { if (!inst) return; if (!m.has(inst)) m.set(inst, new Set()); m.get(inst).add(MD.person.of(id)); };
      allSeries.forEach(r => { if (MD.instTypes.isSeriesIPerson(r)) addTo(s1PeopleAt, (r.primary_institution || "").trim(), r.unit); });
      keycontacts.forEach(k => {
        const inst = (k.institution_name || "").trim(), who = MD.person.of(k.keycontact_id);
        if (!inst) return;
        if ((s1PeopleAt.get(inst) || new Set()).has(who) || (kcPeopleAt.get(inst) || new Set()).has(who)) twiceAt.set(inst, (twiceAt.get(inst) || 0) + 1);
        addTo(kcPeopleAt, inst, k.keycontact_id);
      });
      institutions.forEach(i => {
        i.affiliates_count = seriesIAt.get(i.name) || 0;
        i.connection_score = i.affiliates_count + (i.key_contacts_count || 0) - (twiceAt.get(i.name) || 0);
      });

      // Build a unit→row index (v5 uses the Unit string as the canonical ID).
      const byUnit = new Map();
      allSeries.forEach(r => byUnit.set(r.unit, r));

      // Build a quick Phipps Inventory lookup by unit
      const phippsByUnit = new Map();
      phippsInventory.forEach(r => phippsByUnit.set(r.unit, r));

      const idx = MD.buildIndex(allSeries);

      MD.data = {
        allSeries,        // 4,965 rows (Series I + II + III + synthetics)
        institutions,     // pre-aggregated institutions (~2,009)
        keycontacts,      // 252 Keycontacts (inferred correspondents)
        phippsInventory,  // 143 Phipps roster candidates (loaded; surfaced later)
        cohortRoster,     // the Phipps cohort roster with its v5 crosswalk (PART 261: and the cohort master's part)
        extendedCorrespondents,  // 2,600 PART 4.1 Phase 2 extended correspondents (encl. + S-II/III secondary)
        series23Links,    // PART 105 — {meta, links}: Series II/III person-folder links, or null
        institutionSites: undefined, // PART 136 — {_meta, sites}: where each plotted institution is drawn, or null;
                                     // PART 294: undefined until MD.loadInstitutionSites has run
        geo, geoLookup,
        byUnit,
        phippsByUnit,
        idx,
        // Legacy compatibility: some old code paths reference data.nodes
        nodes: allSeries,
      };

      // ============================================================
      // PART 8 3.n Phase 6 — PF integrity guard rail
      // Fails loudly if any record carries a `tags.content_warning`
      // without a matching `content_warning_provenance` entry in
      // v5_field_overrides.
      // Modes:
      //   soft (default, dev): console.error only, app boots
      //   hard (set MD.PF_INTEGRITY_HARD = true before boot to enable):
      //     throw at check time, prevents app boot until fixed
      // Toggle at runtime: window.MD.PF_INTEGRITY_HARD = true;
      // ============================================================
      (function pfIntegrityCheck() {
        const failures = [];
        const check = (uid, cw, from) => {
          if (!Array.isArray(cw) || !cw.length) return;
          // PART 204 — a survivor's warnings taken from the records it merges (js/same_person.js) carry those records' provenance
          const prov = [uid].concat(from || []).flatMap(u => (MD.v5FieldOverrides && MD.v5FieldOverrides[u] || {}).content_warning_provenance || []);
          const covered = new Set((prov || []).map(p => p.harm));
          const missing = cw.filter(h => !covered.has(h));
          if (missing.length) failures.push({ uid, missing, has_any_provenance: !!(prov && prov.length) });
        };
        allSeries.forEach(r => check(r.unit, (r.tags || {}).content_warning, r._content_warning_from));
        extendedCorrespondents.forEach(r => check(r.ext_id, (r.tags || {}).content_warning, r._content_warning_from));
        keycontacts.forEach(r => check(r.keycontact_id, (r.tags || {}).content_warning, r._content_warning_from));
        if (failures.length) {
          const hard = MD.PF_INTEGRITY_HARD === true;
          const msg = `PF INTEGRITY: ${failures.length} content_warning tag(s) lack matching provenance entry`;
          console.error(msg, failures);
          if (hard) {
            throw new Error(msg + " (hard-fail mode)");
          }
        } else {
          console.info(`PF integrity: OK — all content_warning tags have provenance`);
        }
      })();

      // PART 81 — derived scalar counts for [data-live-count] spans and
      // {{key}} tokens. Populated BEFORE populateLiveCounts and
      // populateExplainers so both mechanisms resolve against the same
      // freshly-computed strata numbers. Keys are stable identifiers used
      // in content.json + index.html; the values reflect all runtime
      // filters (SYNTH/*, superseded_by, not_a_person, match_status).
      (function computeStrataCounts() {
        const s  = MD.data.allSeries || [];
        const kc = MD.data.keycontacts || [];
        const ex = MD.data.extendedCorrespondents || [];
        const co = MD.data.cohortRoster || [];
        // PART 204 (task 9) — the Individuals tab's rows, one per person (MD.individualsListed, set in boot())
        const listed = MD.individualsListed || (() => true);
        const seriesIRows = s.filter(n =>
          n.node_type === "INDIVIDUAL" &&
          !String(n.unit || "").startsWith("SYNTH/") &&
          !n.not_a_person && listed(n.unit)
        );
        const seriesI = seriesIRows.length;
        // PART 99 — folder-count figures for the Correspondents: Volume &
        // Timing explainer (same population as seriesI).
        const foldersOf = n => +n.total_folders || 0;
        const seriesIFolders = seriesIRows.reduce((t, n) => t + foldersOf(n), 0);
        const seriesIHeavy = seriesIRows.filter(n => foldersOf(n) >= 10).length;
        const seriesISingleFolder = seriesIRows.filter(n => foldersOf(n) === 1).length;
        const inferredKC = kc.filter(k => !k.not_a_person && listed(k.keycontact_id)).length;
        const cohortOnly = co.filter(c => c.cohort_only && listed("COHORT/" + c.cohort_pid)).length;
        const extendedNew = ex.filter(e =>
          e.match_status === "new_extended_correspondent" &&
          !e.not_a_person && listed(e.ext_id)
        ).length;
        // PART 105 — Series II/III band counts (same builder the chart uses).
        const band = typeof MD.buildSeries23Band === "function" ? MD.buildSeries23Band(MD.data) : null;
        // PART 121 — the Overview carousels' figures, from the same builder
        // the charts use (js/charts.js).
        const ovc = typeof MD.buildOverviewCarousels === "function" && MD.instTypes ? MD.buildOverviewCarousels(MD.data) : null;
        MD.data.__strataCounts = {
          seriesI, inferredKC, cohortOnly, extendedNew,
          series23Band: band ? band.people.length : 0,
          series23Overlap: band ? band.series1.size : 0,
          // PART 119 — the institution views of the same tab: Series II / III
          // units less the catalogue groupings the chart leaves out, and the
          // band there (the 13 with Series I folders join it).
          series23BandInst: band ? band.people.length + band.series1.size : 0,
          seriesIIUnits: s.filter(n => n.series === "II" && !(MD.starCatalogueGroupings || new Set()).has(n.unit)).length,
          seriesIIIUnits: s.filter(n => n.series === "III" && !(MD.starCatalogueGroupings || new Set()).has(n.unit)).length,
          // PART 121 — Overview carousels. activePeakYears is text ("1928 and
          // 1930" when years tie); activeFirstPeakYear is shown as a year.
          activePeakCount: ovc ? ovc.A.peakCount : 0,
          activePeakYears: ovc ? ovc.A.peakYearsText : "",
          activeFirstPeakYear: ovc ? ovc.A.firstPeakYear : 0,
          activeFirstPeakCount: ovc ? ovc.A.firstPeakCount : 0,
          activeUndated: ovc ? ovc.A.undated : 0,
          noInstitutionI: ovc ? ovc.C.none.I : 0,
          seriesITyped: ovc ? ovc.C.typed.I : 0,
          privateIndividualI: ovc ? ovc.C.privateIndividualI : 0,
          seriesIFolders, seriesIHeavy, seriesISingleFolder,
          individualsTotal: seriesI + inferredKC + cohortOnly + extendedNew,
          // Series I archival-unit count (I/*-prefixed rows only, no SYNTH).
          // PART 165 — the rows of meyer_all_series_v5.json itself (the About tab's
          // download line): records added from v5_added_records.json are counted apart.
          allSeriesArchivalUnits: s.filter(n =>
            !String(n.unit || "").startsWith("SYNTH/") && !n._added_record
          ).length,
          v5AddedRecords: s.filter(n => n._added_record).length,
          // PART 276 (run part G) — the About tab's Wikipedia coverage sentence, from the same rows as
          // allSeriesArchivalUnits (it had typed 1,113 / 22.4% / 271, which the data no longer give); the pre-v5
          // figure it compares with, 159 of 4,533, stays as typed (a past state)
          wikiFileRows: s.filter(n => !String(n.unit || "").startsWith("SYNTH/") && !n._added_record && n.wikipedia_url).length,
          archiveFileRows: s.filter(n => !String(n.unit || "").startsWith("SYNTH/") && !n._added_record && n.archive_url).length,
          // PART 261 — the cohort master database (About, the Correspondents chart): its rows, its cohort (the rows less
          // Meyer, Hurd and, PART 303, Whitehorn) and the directory-only claimants among them
          cohortMasterRows: +((MD.cohortMaster || {})._meta || {}).master_rows || 0,
          cohortMasterMembers: +((MD.cohortMaster || {})._meta || {}).members || 0,
          phippsDirectoryOnly: co.filter(c => c.directory_only).length,
          // geocode_lookup.csv is a CSV; PART 276 (run part G): its rows as loaded (MD.data.geo), not the typed 540
          geocodeLookup: (MD.data.geo || []).length
        };
        { // PART 276 — the About tab's Wikipedia share, and its gain over the pre-v5 159 of 4,533 (3.5%)
          const sc = MD.data.__strataCounts, n = sc.allSeriesArchivalUnits || 0;
          sc.wikiFileRowsPct = n ? (100 * sc.wikiFileRows / n).toFixed(1) + "%" : "";
          sc.wikiCoverageGain = n ? ((sc.wikiFileRows / n) / (159 / 4533)).toFixed(1) + "×" : "";
        }
        // PART 148 — every cluster's member count and the Phipps roster's split, for the
        // [data-live-count] spans in the cluster texts (content.json clusterDescriptions)
        if (typeof MD.clusterLiveCounts === "function") Object.assign(MD.data.__strataCounts, MD.clusterLiveCounts(MD.data));
        // PART 295 (list 1 #24, K-6) — figures the texts had typed, counted from the data they describe
        {
          const sc = MD.data.__strataCounts, P = MD.person, of = u => (P ? P.of(u) : u);
          const tagged = (r, k) => ((r.tags && r.tags.clusters) || []).includes(k);
          const ends = seriesIRows.filter(n => n.date_end != null).map(n => +n.date_end).filter(Number.isFinite);
          sc.lastFolderYear = ends.length ? Math.max(...ends) : 0;          // the decade caption: the latest last folder
          const starts = seriesIRows.filter(n => n.date_start != null).map(n => +n.date_start).filter(Number.isFinite);
          sc.firstFolderYear = starts.length ? Math.min(...starts) : 0;     // the homepage tile: the first folders' years
          sc.lastFirstFolderYear = starts.length ? Math.max(...starts) : 0;
          // Beers's folders as the Correspondents chart's band counts them: those naming any record of his
          const beers = of("KC_028");
          sc.beersNamedFolders = ((MD.data.series23Links || {}).links || []).filter(l => of(l.person_id) === beers)
            .reduce((t, l) => t + (+l.folders_in_entry || 0), 0);
          const R = MD.sigRanking;                                           // set by MD.clusterLiveCounts' build (js/charts.js)
          if (R) { sc.sigEligible = R.eligible; sc.sig30thScore = R.score30 != null ? R.score30.toFixed(3) : "";
                   sc.sigEinsteinRank = R.rank("KC_100"); }
          const phipps = (MD.data.institutions || []).find(i => i.name === "Johns Hopkins Hospital, Henry Phipps Psychiatric Clinic");
          sc.phippsHospitalAffiliates = phipps ? phipps.affiliates_count : 0;
          sc.iii21Folders = +((MD.data.byUnit && MD.data.byUnit.get("III/21")) || {}).total_folders || 0;
          if (MD.institutionPlacementStats) {                                // the Institutions map's own rule (js/geography.js)
            const g = MD.institutionPlacementStats(MD.data), n = (MD.data.institutions || []).length;
            sc.geoPlotted = g.plotted; sc.geoUnplaced = g.missing; sc.geoNoCity = g.excluded_no_location;
            sc.geoPlottedPct = n ? Math.round(100 * g.plotted / n) + "%" : "";
          }
          if (MD.computeHeadlineStats) sc.countries = MD.computeHeadlineStats(MD.data).countries;
          // the heaviest institution, among the units the Correspondents chart draws
          sc.heaviestInstitutionFolders = Math.max(0, ...s.filter(n => (n.series === "II" || n.series === "III") &&
            !(MD.starCatalogueGroupings || new Set()).has(n.unit)).map(n => +n.total_folders || 0));
          // Canadian Connections: the Individuals filter's people, those by country of work, and the records flagged
          const canadian = seriesIRows.filter(n => tagged(n, "canadian_branch"));
          sc.canadianSeriesI = canadian.length;
          sc.canadianByCountry = canadian.filter(n => (n.country || "").trim() === "Canada").length;
          sc.canadianFlagged = s.filter(n => n.canadian_connection === "Yes").length;
          sc.clusterMembers_cultural_anthropology = new Set(s.filter(n => tagged(n, "cultural_anthropology")).map(n => of(n.unit))).size;
        }
      })();

      // PART 81 — substitute {{key}} tokens across all string leaves of
      // MD.content. Some content.json fields (e.g. seriesDescriptions.I)
      // render as `data-tooltip` attribute values, which are plain-text —
      // a `<span data-live-count="…">` embedded in one of those strings
      // would appear to the user as literal markup. Token substitution
      // handles both text and HTML paths uniformly.
      MD.content = (function substituteTokens(o) {
        const sub = str => String(str).replace(/\{\{(\w+)\}\}/g, (m, key) => {
          const v = MD.data && MD.data[key];
          if (Array.isArray(v)) return MD.fmtInt(v.length);
          if (typeof v === "number") return MD.fmtInt(v);
          const sc = MD.data && MD.data.__strataCounts && MD.data.__strataCounts[key];
          return typeof sc === "number" ? MD.fmtInt(sc) : m;
        });
        const walk = x => {
          if (typeof x === "string") return sub(x);
          if (Array.isArray(x)) return x.map(walk);
          if (x && typeof x === "object") {
            const out = {};
            for (const k in x) out[k] = walk(x[k]);
            return out;
          }
          return x;
        };
        return walk(o);
      })(MD.content);

      MD.initTooltip();
      populateExplainers();
      populateLiveCounts();
      populateClusterMethodology();

      document.getElementById("loading").hidden = true;
      document.getElementById("main").hidden = false;
      const lu = document.getElementById("last-updated");
      if (lu) {
        // Build date is the modification date of Meyer_Diaspora_Prosopography_v5.xlsx
        // (set via window.MD_BUILD_DATE in index.html, not the user's clock).
        lu.textContent = window.MD_BUILD_DATE || "—";
      }

      // PART 73 — eager init switched from "overview" to "homepage"
      // (the new front page). The three charts on the NEW #overview tab
      // are heavy but not on the initial paint path, so they load
      // lazily on first activateTab like every other non-front-page
      // tab does; PART 7.15.f v5's resizePlotlyChartsIn hook still
      // fires when #overview activates, so display:none-race sizing
      // is unaffected.
      ["homepage", "individuals"].forEach(t => {
        const fn = MD.tabInit && MD.tabInit[t];
        if (typeof fn === "function") {
          try { fn(MD.data); initialized.add(t); }
          catch (e) { console.error("[eager init " + t + "]", e); }
        }
      });

      handleHashChange();
    } catch (err) {
      console.error("Boot failed:", err);
      showError(err && err.message ? err.message : String(err));
    }
  }

  // PART 76 — every [data-live-count="KEY"] element gets its text replaced
  // with the current MD.data[KEY].length at boot, formatted with thin
  // separators. Used on the About tab's downloads list so file-label
  // counts stay in sync with the JSON they point at (previously drifted:
  // "256 Keycontacts" vs actual keycontacts.length = 252). The hard-coded
  // text between the tags is kept as a search-engine / no-JS fallback.
  function populateLiveCounts(root) {
    // PART 81 — the map extended to include scalar counts under
    // MD.data.__strataCounts (computed at boot). Array counts still win
    // when a top-level MD.data[key] is an array so About-tab bindings
    // like data-live-count="keycontacts" keep working unchanged.
    (root || document).querySelectorAll("[data-live-count]").forEach(el => {
      const key = el.dataset.liveCount;
      const val = MD.data && MD.data[key];
      if (Array.isArray(val)) {
        el.textContent = MD.fmtInt(val.length);
        return;
      }
      const sc = MD.data && MD.data.__strataCounts && MD.data.__strataCounts[key];
      // PART 121 — a year prints without a thousands separator
      // (data-live-format="year"); a text value prints as it is.
      if (typeof sc === "number") {
        el.textContent = el.dataset.liveFormat === "year" ? String(sc) : MD.fmtInt(sc);
      } else if (typeof sc === "string" && sc) {
        el.textContent = sc;
      }
    });
  }
  // PART 148 — content rendered after boot (the Clusters tab's cards) fills its own spans
  MD.populateLiveCounts = populateLiveCounts;

  function populateExplainers() {
    Object.keys(MD.content.tabExplainers).forEach(tabId => {
      const e = MD.content.tabExplainers[tabId];
      const wrap = document.querySelector("[data-explainer='" + tabId + "']");
      if (!wrap || !e) return;
      MD.empty(wrap);
      if (e.what) {
        const blurb = MD.el("div", { class: "blurb" }, [
          MD.el("div", { class: "blurb-label", text: "What you're looking at" }),
          MD.el("div", { class: "blurb-text", html: escapeMarkup(e.what) })
        ]);
        wrap.appendChild(blurb);
      }
      if (e.tryThis) {
        const blurb = MD.el("div", { class: "blurb b-gold" }, [
          MD.el("div", { class: "blurb-label", text: "Try this" }),
          MD.el("div", { class: "blurb-text", html: escapeMarkup(e.tryThis) })
        ]);
        wrap.appendChild(blurb);
      }
    });
  }

  // PART 7.12 — render the (previously orphaned) clusterDescriptions block into
  // the About-tab "Analytical clusters" section. content.json is the single
  // source of truth for prose; MD.buildClusters(MD.data) is the single source
  // of truth for order + active-cluster registry (PART 7.15.p canonicalization).
  // Markdown **bold** is converted to <strong> (escapeMarkup passes
  // <strong>/<em>/<code> through).
  //
  // PART 7.15.p — About-tab drift fix:
  //   - Active clusters render in carousel order via MD.buildClusters.
  //   - JS-registry keys map to content.json keys via MD.CLUSTER_CONTENT_KEY_MAP
  //     (identity fallback if no mapping).
  //   - Documented-but-not-active legacy keys render under a separate heading.
  function populateClusterMethodology() {
    const mount = document.getElementById("cluster-methodology");
    if (!mount) return;
    const cd = MD.content.clusterDescriptions || {};
    if (!Object.keys(cd).length) return;
    MD.empty(mount);
    const md = s => escapeMarkup(String(s || "").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"));
    const para = (s, cls) => MD.el("p", cls ? { class: cls, html: md(s) } : { html: md(s) });
    if (cd._membership_rule) mount.appendChild(para(cd._membership_rule, "cluster-membership-rule"));

    const keyMap = MD.CLUSTER_CONTENT_KEY_MAP || {};
    const contentKeyFor = jsKey => keyMap[jsKey] || jsKey;

    // Active clusters — carousel order via MD.buildClusters.
    let activeKeys = [], activeTitles = {};
    if (typeof MD.buildClusters === "function" && MD.data) {
      try {
        activeKeys = MD.buildClusters(MD.data).map(c => { activeTitles[c.key] = c.title; return c.key; });
      } catch (e) {
        console.warn("[About tab] MD.buildClusters failed; falling back to empty active list:", e);
      }
    }
    // PART 7.15.q — clusterDescriptions entries can now be either a string
    // (legacy documentation keys) or an object { historicalFraming,
    // methodologyAndAssembly, researcherNotes }. About tab renders ONLY the
    // historicalFraming for the structured entries; methodology paragraph
    // stays in the Overview carousel callouts.
    const framingOf = (entry) => {
      if (!entry) return "";
      if (typeof entry === "string") return entry;
      if (typeof entry === "object") return entry.historicalFraming || "";
      return "";
    };

    const activePresent = activeKeys
      .map(jsKey => ({ jsKey, ck: contentKeyFor(jsKey), text: framingOf(cd[contentKeyFor(jsKey)]) }))
      .filter(x => x.text);
    if (activePresent.length) {
      mount.appendChild(MD.el("h4", { text: "Clusters on the Clusters tab, in its order" }));
      activePresent.forEach(({ jsKey, text }) => {
        mount.appendChild(para((activeTitles[jsKey] ? "**" + activeTitles[jsKey] + ".** " : "") + text));
      });
    }

    // Legacy documentation entries — content.json keys not backed by an active
    // cluster in the JS registry. Preserved under a separate heading so the
    // researcher-authored prose stays accessible even after the taxonomy
    // shrinks around them.
    const activeContentKeys = new Set(activePresent.map(x => x.ck));
    const legacyKeys = ["jhu_founding_generation","jhu_contemporaries","worcester_era","new_york_years","cultural_anthropology","canadian_branch"];
    const legacyPresent = legacyKeys.filter(k => cd[k] && !activeContentKeys.has(k));
    if (legacyPresent.length) {
      mount.appendChild(MD.el("h4", { text: "Further groupings (filters only)" }));
      mount.appendChild(MD.el("p", { html:
        "<em>These groupings have no card on the Clusters tab; they are filters on the Individuals tab and the Correspondents chart.</em>" }));
      legacyPresent.forEach(k => mount.appendChild(para(cd[k])));
    }
    populateLiveCounts(mount);     // PART 148 — rendered after the boot-time pass
  }

  // PART 158 (Task 10) — data/cluster_key_aliases.json: a key that differs from its canonical
  // key only by separator, case or plural is renamed in each record's tags.clusters (a record
  // left with both keeps one). people_only: a Series II/III institution row keeps the alias key.
  // Mirrored for the Python builders by scripts/v5_loader.apply_cluster_aliases.
  function applyClusterKeyAliases(records) {
    const A = MD.clusterKeyAliases || {};
    if (!records || !Object.keys(A).length) return;
    records.forEach(r => {
      const cl = r && r.tags && r.tags.clusters;
      if (!Array.isArray(cl) || !cl.some(k => A[k])) return;
      const isPerson = !r.node_type || r.node_type === "INDIVIDUAL";
      r.tags.clusters = [...new Set(cl.map(k => (A[k] && (isPerson || !A[k].people_only)) ? A[k].to : k))];
    });
  }

  // PART 185 — data/cluster_additions.json: members added to a cluster at load, each listed with its
  // source (a finding-aid line or the record's own data); the cluster's key joins the record's
  // tags.clusters. Records are Series I-III units, key contacts (KC_) or extended correspondents (EXT/).
  // Mirrored for the Python builders by scripts/v5_loader.apply_cluster_additions.
  function applyClusterAdditions(allSeries, ext, kc) {
    const C = MD.clusterAdditions || {};
    const byId = new Map();
    (allSeries || []).forEach(r => byId.set(r.unit, r));
    (kc || []).forEach(r => byId.set(r.keycontact_id, r));
    (ext || []).forEach(r => byId.set(r.ext_id, r));
    Object.keys(C).forEach(key => (C[key] || []).forEach(m => {
      const r = byId.get(m.id);
      if (!r) { console.warn("[cluster_additions] " + key + ": no record " + m.id); return; }
      r.tags = r.tags || {};
      const cl = Array.isArray(r.tags.clusters) ? r.tags.clusters : [];
      if (!cl.includes(key)) r.tags.clusters = cl.concat(key);
    }));
  }

  function escapeMarkup(s) {
    return String(s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/&lt;(\/?)(strong|em|code)&gt;/gi, "<$1$2>")
      // PART 81 — allow the [data-live-count] span shape used in content.json
      // prose to pass through unescaped so populateLiveCounts can populate
      // it after render. Scoped to numeric fallbacks so no untrusted markup
      // can slip through.
      .replace(/&lt;span data-live-count="([a-zA-Z0-9_]+)"&gt;([\d,\s.]*)&lt;\/span&gt;/g,
               '<span data-live-count="$1">$2</span>');
  }

  window.addEventListener("hashchange", handleHashChange);
  // PART 7.15.g — debounced window resize listener. Necessary because the v5
  // resizePlotlyChartsIn hook only fires on tab activation, but viewport-
  // relative CSS (e.g. `height: 55vh` on the donut container) changes when the
  // user resizes the browser window without switching tabs. 120 ms debounce
  // avoids thrashing Plotly.resize during a drag-resize gesture. Reads the
  // currently-visible section from the DOM (`.tab-section.is-active`) rather
  // than tracking it in a closure variable — a single source of truth.
  let __pt715g_resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(__pt715g_resizeTimer);
    __pt715g_resizeTimer = setTimeout(() => {
      const activeSection = document.querySelector(".tab-section.is-active");
      if (activeSection) resizePlotlyChartsIn(activeSection.id);
    }, 120);
  });
  document.addEventListener("DOMContentLoaded", boot);

})(window);
