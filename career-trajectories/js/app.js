/* app.js: shell for the dashboard. Hash routing with init-once tabs, condensing header,
   global tooltip, live counts and the homepage. Patterns from kit/gallery.html. */
(function (window) {
  "use strict";
  const MCT = window.MCT, P = MD.plot;

  // The build date is read from the asset version (YYYYMMDD-n), which is bumped with every change, so it is never typed
  // separately (Alex, 2026-10-18).
  MCT.BUILD = MCT.ASSET_V.replace(/^(\d{4})(\d{2})(\d{2}).*$/, "$1-$2-$3");
  document.getElementById("build-date").textContent = MCT.BUILD;

  // ---------- Header condense ----------
  addEventListener("scroll", () => document.body.classList.toggle("is-condensed", scrollY > 100), { passive: true });

  // ---------- Global tooltip ----------
  const tip = document.getElementById("md-tooltip");
  document.addEventListener("mousemove", e => {
    const t = e.target.closest && e.target.closest("[data-tooltip]");
    if (!t) { tip.classList.remove("is-visible"); return; }
    tip.textContent = t.dataset.tooltip; tip.classList.add("is-visible");
    const r = tip.getBoundingClientRect();
    tip.style.left = Math.min(innerWidth - r.width - 8, e.clientX + 14) + "px";
    tip.style.top = Math.min(innerHeight - r.height - 8, e.clientY + 14) + "px";
  });

  // Keyboard (sweep 2026-10-18): a focusable table row or name that opens something on click opens on Enter or Space too.
  document.addEventListener("keydown", e => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("tr[tabindex], td[tabindex][data-unit]")) { e.preventDefault(); e.target.click(); }
  });
  document.querySelectorAll("[data-href]").forEach(b => b.addEventListener("click", () => { location.hash = b.dataset.href; }));

  // ---------- Live counts: numbers in prose come from the data, never typed ----------
  function fillLive(root, live) {
    root.querySelectorAll("[data-live-count]").forEach(el => {
      const v = live[el.dataset.liveCount];
      if (v === undefined) { console.error("Unknown live count:", el.dataset.liveCount); return; }
      el.textContent = typeof v === "number" ? P.fmtInt(v) : v;
    });
  }
  MCT.fillLive = fillLive;

  // ---------- Home ----------
  function initHome(D) {
    const L = D.live;
    const tiles = [
      [P.fmtInt(L.people), "People", "analytical cohort", "Members of the cohort counted in every figure. Hurd, Meyer and Whitehorn appear in the People table and on the career maps but are not counted."],
      [P.fmtInt(L.post_steps), "Career steps", "posts held, from before Hopkins to final post; birth and medical degree excluded", "Post steps of the analytical cohort on the Career Trajectory sheet. A post recorded at several places counts once."],
      [P.fmtInt(L.locations), "Places", "distinct mapped locations; " + P.plural(L.unmappable, "unmappable step") + " left out", "Distinct map coordinates of the analytical cohort's steps (cities, and the reference points of regions, countries and areas). Two place names recorded at one point count once. Places that cannot be mapped (Precision \u201cX\u201d, i.e. \u201cUnknown\u201d and \u201cX\u201d, and \u201cNot mappable\u201d: \u201cOverseas\u201d, \u201cAbroad, not specified\u201d, \u201cWorldwide\u201d) are not counted."],
      [P.fmtInt(L.countries), "Countries and territories", "Area places excluded", "Distinct modern countries of places recorded to a city, region or country. Approximate areas such as war theatres are not counted."],
      [P.fmtInt(L.sectors), "Sectors", "as classified in the master sheets; shown as " + L.colour_groups + " colour groups", "Distinct sectors listed on post steps (birth and medical degree excluded). For colour only, JHUSM, JHH & D and Out-Patient Dept. are merged as Johns Hopkins, and Internships and Post-Graduate & Residency as Training."],
      [L.years, "Years covered", "all posts: first start to last end", "From the start of the earliest post to the end of the latest post, birth and medical degree excluded. Not the 1908–1966 span of the title."]
    ];
    document.getElementById("stats").innerHTML = tiles.map(([n, label, sub, tipText], i) =>
      '<div class="stat" data-tooltip="' + tipText + '"><span class="stat-num' + (i === 5 ? " stat-num-range" : "") + '">' + n +
      '</span><span class="stat-label">' + label + '</span><span class="stat-sub">' + sub + "</span></div>").join("");
  }

  // ---------- Hash routing: each tab initialises once, on first open ----------
  const INIT = { home: initHome, overview: null, findings: null, people: null, paths: null, moves: null, motion: null, places: null, about: null };
  MCT.registerTab = (id, fn) => { INIT[id] = fn; };
  const done = {};
  // Plotly (about 3.5 MB) is loaded only when a tab that draws charts first opens (Alex, 2026-10-18): the Overview and,
  // since 2026-12-17, Findings.
  const PLOTLY_TABS = new Set(["overview", "findings"]);
  const PLOTLY_SRC = "https://unpkg.com/plotly.js-dist-min@2.35.2/plotly.min.js";
  let plotlyReady = null;
  function loadPlotly() {
    if (window.Plotly) return Promise.resolve();
    if (!plotlyReady) plotlyReady = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = PLOTLY_SRC; s.onload = resolve;
      s.onerror = () => { plotlyReady = null; reject(new Error("Plotly could not be loaded from " + PLOTLY_SRC)); };
      document.head.appendChild(s);
    });
    return plotlyReady;
  }
  MCT.loadPlotly = loadPlotly;
  let data = null, current = null;

  function route() {
    const id = location.hash.slice(1).split("/")[0] || "home";
    const tab = id in INIT ? id : "home";
    document.querySelectorAll(".tab-section").forEach(s => s.classList.toggle("is-active", s.id === tab));
    document.querySelectorAll(".tab-link").forEach(a => a.classList.toggle("is-active", a.dataset.tab === tab));
    if (data && !done[tab]) {
      done[tab] = true;
      if (PLOTLY_TABS.has(tab) && INIT[tab]) {
        const t = tab;
        loadPlotly().then(() => { INIT[t](data); if (MCT.onShow && MCT.onShow[t] && current === t) MCT.onShow[t](data);
          requestAnimationFrame(() => P.resizeIn(document.getElementById(t))); })
          .catch(err => { console.error(err); done[t] = false; });
      } else if (INIT[tab]) INIT[tab](data);
    }
    if (tab !== "people" && MCT.closePeopleDrawer) MCT.closePeopleDrawer();
    if (current && current !== tab && MCT.onHide && MCT.onHide[current]) MCT.onHide[current]();
    current = tab;
    if (MCT.onShow && MCT.onShow[tab]) MCT.onShow[tab](data);
    // Charts drawn while hidden have zero size: resize them when the tab opens.
    requestAnimationFrame(() => P.resizeIn(document.getElementById(tab)));
  }
  addEventListener("hashchange", route);
  route();

  MCT.data.then(D => {
    data = D;
    document.getElementById("stale-notice").hidden = !D.stale;
    fillLive(document, D.live);
    document.querySelectorAll("[data-source-name]").forEach(el => { el.textContent = D.meta.source_file.replace(/\.xlsx$/, ""); });
    route();
  }).catch(err => {
    console.error(err);
    document.getElementById("stats").innerHTML = '<div class="stat"><span class="stat-label">The data could not be loaded. Serve this folder over http and reload.</span></div>';
  });
})(window);
