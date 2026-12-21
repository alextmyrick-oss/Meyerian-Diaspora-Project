/* findings.js: the Findings tab, the statistical findings layer (statistical_reports/FINDINGS_LAYER_PLAN.md).
   #findings is a contents page, one card per view; #findings/<view> opens a view. Each view draws once, the first time
   it is shown. Every figure comes from data/findings/ (copied and checked by scripts/build_findings.py); nothing is
   recomputed here beyond rounding a share for a label.

   Views built: "changed" (Report A), "gender" (Report F), "where" (Report E, whose map is the Places layer
   "institutions", js/findings-layers.js) and "ahead" (Reports B, C, O and AC); briefs in statistical_reports/<X>/code/CODE_REPORT_<X>.md. */
(function (window) {
  "use strict";
  const MCT = window.MCT, P = MD.plot, S = MCT.STYLE;
  const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const dash = t => String(t).replace(/-/g, "–");                      // "1908-12" -> "1908–12"
  const get = name => MCT.findingsGet(name);                                // js/findings-layers.js: one fetch per file
  const fmtP = p => p < 0.001 ? "< 0.001" : "= " + p.toFixed(3);
  const signed = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);

  // The contents page. Each view's line is its headline (the plan's "Headline it carries").
  const VIEWS = [
    { id: "changed", name: "The reach of the new psychiatry", report: "Reports A, D, N",
      line: "Asylums, hospitals, clinics, universities, government and private practice, all held by one cohort from 1908 on.", draw: drawChanged },
    { id: "gender", name: "Women and men", report: "Report F",
      line: "Women came as well trained and rose less far.", draw: drawGender },
    { id: "where", name: "Where they worked", report: "Report E",
      line: "Forty-two institutions employed nearly two-thirds of the cohort; New York led.", draw: drawWhere },
    { id: "ahead", name: "Getting ahead", report: "Reports B, C, O, AC",
      line: "A long Phipps stay went with success; heading came early, chairs late and rarely.", draw: drawAhead },
    { id: "fields", name: "Fields of work", report: "Reports AJ, AH, AI, AK, AL, AM, AN, AO, AF, W, X",
      line: "Eleven fields, from general hospitals to private practice: who went where, and who came to lead.", draw: drawFields }
  ];
  // The menu's headings (Alex, 20 Dec 2026: pick C1 of preview/findings-menu.html, heading 4 renamed): each with the line
  // that says why its cards belong together. A view in no group (one added later) is listed after them, with no heading.
  const GROUPS = [
    { title: "Who they were", why: "Who came to Phipps between 1908 and 1941, where they had trained, and how women and men differed.",
      ids: ["gender", "training"] },
    { title: "Where their careers took them", why: "The cities and institutions they worked in, at home and abroad, and where the two world wars sent them.",
      ids: ["where", "settling", "abroad", "war"] },
    { title: "Their work and how far they rose", why: "The range of settings they worked in and the fields they chose, how a career was put together, the credentials they earned, and who reached the top.",
      ids: ["changed", "fields", "shape", "credentials", "ahead"] },
    { title: "Ties and causes", why: "Their correspondence with Meyer, and the stand some took for or against eugenics.",
      ids: ["network", "eugenics"] },
    { title: "What they left", why: "What outlasted their careers: the institutions they founded, the people they trained, the articles they wrote.",
      ids: ["legacy"] }
  ];
  const FILES = { trends: "A_trends.json", peaks: "A_peaks_1920s.json", breadth: "A_breadth.json", gender: "F_gender.json", fLists: "F_lists.json",
                  inst: "E_institutions.json", clusters: "U_clusters_by_year.json", tail: "E_tail.json",
                  bPred: "B_predictors.json", bLists: "B_lists.json", cTiming: "C_timing.json", cWomen: "C_women_led.json",
                  oSummary: "O_summary.json", oProfs: "O_professors.json", acSummary: "AC_summary.json", acAges: "AC_age_bins.json",
                  ajHolding: "AJ_holding.json", ajLayer: "AJ_layer.json", ahField: "AH_field.json", ahLayer: "AH_layer.json",
                  aiField: "AI_field.json", aiLayer: "AI_layer.json",
                  akField: "AK_field.json", akLayer: "AK_layer.json",
                  alField: "AL_field.json", amField: "AM_field.json", amLayer: "AM_layer.json",
                  anField: "AN_field.json", aoField: "AO_field.json",
                  afField: "AF_field.json", wField: "W_field.json", wLayer: "W_layer.json", xField: "X_field.json", xLayer: "X_layer.json" };

  let files = null, D = null;
  const drawn = {};

  function show() {
    const id = (location.hash.split("/")[1] || "");
    const view = VIEWS.find(v => v.id === id);
    document.querySelectorAll("#findings .fd-page").forEach(el => { el.hidden = el.id !== (view ? "fd-" + view.id : "fd-contents"); });
    if (view && !drawn[view.id]) {
      drawn[view.id] = true;
      view.draw(files);
    }
    requestAnimationFrame(() => P.resizeIn(document.getElementById("findings")));
  }

  // A panel view (the later views): its page is made here, its cards drawn from v.panels(files) the first time it opens.
  function makePage(v) {
    if (document.getElementById("fd-" + v.id)) return;
    const page = document.createElement("div");
    page.className = "fd-page"; page.id = "fd-" + v.id; page.hidden = true;
    page.innerHTML = '<p class="fd-back"><a href="#findings">&larr; All findings</a></p><h2 class="tab-page-title"></h2>' +
      (v.intro ? '<p class="fd-intro"></p>' : "") + '<div class="chart-stack"></div>';
    page.querySelector("h2").textContent = v.name;
    if (v.intro) page.querySelector(".fd-intro").textContent = v.intro;
    document.getElementById("findings").appendChild(page);
    v.draw = F => { buildCards(page.querySelector(".chart-stack"), v.panels(F), "pv-card", "ch-" + v.id + "-");
      requestAnimationFrame(() => P.resizeIn(page)); };
  }
  MCT.FD = { esc, fmtP, nameList: (...a) => nameList(...a), pairedBars: (...a) => pairedBars(...a), drawLanes: (...a) => drawLanes(...a),
    addView: (v, files) => { Object.assign(FILES, files || {}); VIEWS.push(v); } };

  function init(data) {
    D = data;
    VIEWS.filter(v => v.panels).forEach(makePage);
    // Each card: the title alone on top, the summary, the reports in a small muted line at the foot; cards in a row share one height.
    const card = v => '<button class="index-card fd-card" data-view="' + v.id + '"><span class="name">' + esc(v.name) + '</span><span class="line">' +
      esc(v.line) + '</span><span class="fd-reports">' + esc(v.report) + "</span></button>";
    const byId = new Map(VIEWS.map(v => [v.id, v])), placed = new Set(GROUPS.flatMap(g => g.ids));
    const rest = VIEWS.filter(v => !placed.has(v.id));
    document.getElementById("fd-index").innerHTML = GROUPS.map(g => {
      const vs = g.ids.map(id => byId.get(id)).filter(Boolean);
      return vs.length ? '<h3 class="fd-group">' + esc(g.title) + '</h3><p class="fd-group-why">' + esc(g.why) + '</p><div class="card-index">' + vs.map(card).join("") + "</div>" : "";
    }).join("") + (rest.length ? '<div class="card-index fd-rest">' + rest.map(card).join("") + "</div>" : "");
    document.getElementById("fd-index").addEventListener("click", e => {
      const b = e.target.closest("[data-view]"); if (b) location.hash = "#findings/" + b.dataset.view;
    });
    MCT.onShow = MCT.onShow || {};
    MCT.onShow.findings = () => { if (files) show(); };
    const keys = Object.keys(FILES);
    Promise.all(keys.map(k => get(FILES[k]))).then(loaded => {
      files = Object.fromEntries(keys.map((k, i) => [k, loaded[i]]));
      document.querySelectorAll("[data-findings-source]").forEach(el => { el.textContent = files.trends.source.replace(/\.xlsx$/, ""); });
      show();
    }).catch(err => {
      console.error(err);
      document.getElementById("fd-index").innerHTML = '<p class="small-note">The findings data could not be loaded. Run scripts/build_findings.py and serve this folder over http.</p>';
    });
  }

  // ---------- Report A: The reach of the new psychiatry (was "What changed, 1908–41") ----------
  // Report A (Alex, 20 Dec 2026, preview/report-a.html, title C): expansion, not migration. The cohort went into the whole
  // range of work from the first arrivals; only credentials and who came changed. No trend dot plot: one line, p values in hover.
  function drawChanged(F) {
    const T = F.trends, PK = F.peaks, BR = F.breadth;
    const byKey = new Map(T.outcomes.map(o => [o.key, o]));

    // P1: the share of the 320 who ever held each kind of post, sorted.
    const WORK = [["psychiatric_clinic_post", "Psychiatric clinic"], ["general_hospital_post", "General hospital"], ["asylum_post", "Asylum"],
      ["community_clinic_post", "Community clinic"], ["mental_hygiene_post", "Mental hygiene"], ["womens_and_childrens_post", "Women’s and children’s"],
      ["research_post", "Research"], ["government_post", "Government"], ["military_service", "Military"],
      ["taught_in_a_medical_school", "Medical-school teaching"], ["private_practice", "Private practice"]]
      .map(([k, label]) => ({ o: byKey.get(k), label })).sort((a, b) => b.o.share_pct - a.o.share_pct);
    const labels = WORK.map(w => w.label);
    Plotly.newPlot("ch-a-where", [{
      type: "bar", orientation: "h", y: labels, x: WORK.map(w => w.o.share_pct), marker: { color: P.NAVY },
      text: WORK.map(w => Math.round(w.o.share_pct) + "%"), textposition: "outside", cliponaxis: false, textfont: { size: 12, color: P.INK },
      customdata: WORK.map(w => [w.o.with_outcome, w.o.n, esc(w.o.definition)]),
      hovertemplate: "<b>%{y}</b><br>%{customdata[0]} of %{customdata[1]} (%{x:.1f}%)<br><i>%{customdata[2]}</i><extra></extra>"
    }], Object.assign({}, P.LAYOUT_BASE, {
      height: 60 + 32 * WORK.length, margin: { t: 10, r: 50, b: 36, l: 20 }, bargap: 0.35, showlegend: false,
      xaxis: { range: [0, 100], dtick: 20, ticksuffix: "%", gridcolor: P.GRID, fixedrange: true },
      yaxis: { autorange: "reversed", automargin: true, tickfont: { size: 12 }, fixedrange: true, ticklabelstandoff: 8 }
    }), P.CONFIG);
    document.getElementById("cap-a-where").textContent = "Share of the " + P.fmtInt(T.tested_people) + " trainees who ever held each kind of post.";

    // P2: the same kinds by period of arrival, a grid of shaded cells on one 0-100% scale.
    const bp0 = WORK[0].o.by_period;
    const cols = bp0.map((b, j) => dash(b.period) + "<br>" + (j === 0 ? "<b>only " + b.n + " people</b>" : b.n + " people"));
    const ann = [];
    WORK.forEach((w, i) => w.o.by_period.forEach((b, j) => ann.push({ x: cols[j], y: labels[i], text: Math.round(b.share_pct) + "%", showarrow: false,
      font: { size: 12, color: b.share_pct > 50 ? "#ffffff" : P.INK } })));
    Plotly.newPlot("ch-a-first", [{
      type: "heatmap", x: cols, y: labels, z: WORK.map(w => w.o.by_period.map(b => b.share_pct)), zmin: 0, zmax: 100,
      colorscale: [[0, "#f4f6fa"], [1, P.NAVY]], xgap: 3, ygap: 3, showscale: false,
      customdata: WORK.map(w => w.o.by_period.map(b => [dash(b.period), b.with_outcome, b.n])),
      hovertemplate: "<b>%{y}</b><br>Arrived %{customdata[0]}: %{customdata[1]} of %{customdata[2]} (%{z:.1f}%)<extra></extra>"
    }], Object.assign({}, P.LAYOUT_BASE, {
      height: 90 + 34 * WORK.length, margin: { t: 54, r: 20, b: 10, l: 20 }, annotations: ann,
      xaxis: { side: "top", tickfont: { size: 12 }, fixedrange: true },
      yaxis: { autorange: "reversed", automargin: true, tickfont: { size: 12 }, fixedrange: true, ticks: "", ticklabelstandoff: 8 }
    }), P.CONFIG);
    const present = WORK.filter(w => w.o.by_period[0].with_outcome > 0).length;
    const WORDS = ["None", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "All eleven"];
    document.getElementById("cap-a-first").textContent = WORDS[present] + " of the eleven kinds were already held among the " + bp0[0].n +
      " earliest arrivals; each cell is the share of that period’s arrivals.";

    // P3: kinds of work per career (Report D) with the typical number marked; posts at two or more institutions at once (Report N).
    const ks = Object.keys(BR.kinds_hist).map(Number), med = BR.kinds_median, H = BR.kinds_hist;
    Plotly.newPlot("ch-a-kinds", [{
      type: "bar", x: ks, y: ks.map(k => H[k]), marker: { color: ks.map(k => k === med ? P.GOLD : P.NAVY) },
      text: ks.map(k => H[k] || ""), textposition: "outside", cliponaxis: false, textfont: { size: 12, color: P.INK },
      hovertemplate: "%{x} kind(s) of work: %{y} people<extra></extra>"
    }], Object.assign({}, P.LAYOUT_BASE, {
      height: 300, margin: { t: 20, r: 10, b: 50, l: 44 }, bargap: 0.25, showlegend: false,
      annotations: [{ x: med, y: H[med], yshift: 30, text: "<b>typical: " + med + "</b>", showarrow: false, font: { size: 12, color: P.GOLD_LINE } }],
      xaxis: { dtick: 1, title: { text: "Kinds of work in a career (of " + BR.kinds_of + ")", font: { size: 12 } }, fixedrange: true },
      yaxis: { title: { text: "People", font: { size: 12 } }, gridcolor: P.GRID, fixedrange: true, range: [0, Math.ceil(Math.max(...ks.map(k => H[k])) * 1.3 / 5) * 5] }
    }), P.CONFIG);
    document.getElementById("cap-a-kinds").textContent = "Kinds of work in each of " + BR.kinds_n + " careers after Hopkins; the typical person worked in " +
      WORDS[med].toLowerCase() + ".";
    document.getElementById("a-conc-tiles").innerHTML =
      '<div class="stat"><span class="stat-num">' + BR.multi_pct + '%</span><span class="stat-label">held posts at two or more institutions at once</span>' +
      '<span class="stat-sub">' + BR.multi + " of " + BR.active + " with a working career</span></div>" +
      '<div class="stat"><span class="stat-num">' + BR.median_person_share + '%</span><span class="stat-label">of the typical person&rsquo;s working years spent in two posts or more</span></div>';

    // P4: what did change, board certification and non-American nationals by period of arrival.
    const CH = [["board_certified", "Board certified", "The Board was founded in 1934"], ["non-american_national", "Non-American nationals", ""]];
    document.getElementById("ch-a-changed").innerHTML = CH.map(([k, t, sub]) => '<div class="fd-panel"><div class="fd-panel-head"><span class="fd-panel-title">' +
      esc(t) + ", " + Math.round(byKey.get(k).share_pct) + "%</span>" + (sub ? '<span class="badge b-navy">' + esc(sub) + "</span>" : "") +
      '</div><div class="fd-panel-plot" id="ch-a-p-' + k + '"></div></div>').join("");
    CH.forEach(([k]) => {
      const bp = byKey.get(k).by_period;
      Plotly.newPlot("ch-a-p-" + k, [{
        type: "scatter", mode: "lines+markers", x: bp.map(b => dash(b.period) + "<br>n = " + b.n), y: bp.map(b => b.share_pct),
        line: { color: P.NAVY, width: 2 }, marker: { size: 9, color: bp.map((b, i) => i === 0 ? "#ffffff" : P.NAVY), line: { color: P.NAVY, width: 2 } },
        customdata: bp.map((b, i) => [dash(b.period), b.with_outcome, b.n, i === 0 ? "<br><i>" + b.n + " people; one person = " + Math.round(100 / b.n) + " points</i>" : ""]),
        hovertemplate: "<b>Arrived %{customdata[0]}</b><br>%{customdata[1]} of %{customdata[2]} (%{y:.1f}%)%{customdata[3]}<extra></extra>"
      }], Object.assign({}, P.LAYOUT_BASE, {
        height: 220, margin: { t: 8, r: 12, b: 46, l: 40 }, showlegend: false,
        xaxis: { tickfont: { size: 10 }, fixedrange: true },
        yaxis: { range: [0, 100], dtick: 25, ticksuffix: "%", gridcolor: P.GRID, fixedrange: true, tickfont: { size: 10 } }
      }), P.CONFIG);
    });
    document.getElementById("cap-a-changed").textContent = "Share of each period’s arrivals; neither is a kind of work.";
    const pList = os => os.map(o => o.label + ": p " + fmtP(o.p) + ", q " + fmtP(o.q)).join("\n");
    document.getElementById("a-tested").innerHTML = 'Tested against exact arrival year, <span tabindex="0" title="' + esc(pList(WORK.map(w => w.o))) +
      '">none of the kinds of work rose or fell reliably</span>; only <span tabindex="0" title="' + esc(pList(T.outcomes.filter(o => o.verdict === "Solid"))) +
      '">board certification and foreign nationality did</span>.';
    document.getElementById("note-a-caveat").textContent =
      "Later arrivals had less recorded career (to about 1963) in which to reach a post or credential; trends describe association, not cause.";

    // V3: the two 1920s peaks, 1920s arrivals against all others. A click on a bar lists the 1920s people.
    const PEAK_KEYS = ["worked_in_canada", "community_clinic_post"];
    const pct = a => 100 * a.with_outcome / a.total;
    const bar = (name, part, colour) => ({
      type: "bar", name, x: PEAK_KEYS.map(k => PK[k].label), y: PEAK_KEYS.map(k => pct(PK[k][part])),
      marker: { color: colour },
      text: PEAK_KEYS.map(k => Math.round(pct(PK[k][part])) + "%<br>" + PK[k][part].with_outcome + " of " + PK[k][part].total),
      textposition: "outside", textfont: { size: 12, color: P.INK }, cliponaxis: false,
      customdata: PEAK_KEYS.map(k => [k, PK[k].chi_square.toFixed(2), fmtP(PK[k].p)]),
      hovertemplate: "<b>%{x}</b><br>" + name + ": %{text}<br>Chi-square %{customdata[1]}, p %{customdata[2]}" +
        "<br><i>click to list the 1920s arrivals</i><extra></extra>"
    });
    Plotly.newPlot("ch-a-peaks", [bar("Arrived 1920–29", "arrivals_1920s", P.NAVY), bar("Arrived in other years", "others", MD.palette.SERIES.steps[2])],
      Object.assign({}, P.LAYOUT_BASE, {
        height: 380, barmode: "group", bargap: 0.35, margin: { t: 40, r: 16, b: 40, l: 50 },
        legend: { orientation: "h", x: 0, y: 1.12, font: { size: 12 } },
        yaxis: { range: [0, 35], ticksuffix: "%", gridcolor: P.GRID, fixedrange: true },
        xaxis: { fixedrange: true, tickfont: { size: 13 } }
      }), P.CONFIG).then(gd => gd.on("plotly_click", ev => listPeople(ev.points[0].customdata[0])));
    document.getElementById("cap-a-peaks").textContent =
      "Share of arrivals with each outcome: those who came in the 1920s against everyone else.";
    document.getElementById("note-a-canada").textContent =
      "Grenfell Mission service in Labrador (then Newfoundland) is not counted as Canadian work.";

    const names = document.getElementById("a-peak-names");
    function listPeople(k) {
      const pk = PK[k], ppl = pk.people_1920s, pids = ppl.map(p => p.pid);
      const what = k === "worked_in_canada" ? "worked in Canada" : "held a community-clinic post";
      const all = pids.length <= S.COMPARE_MAX
        ? '<a class="btn" href="#paths/' + pids.join(",") + '">Show all ' + pids.length + " on Career Paths</a>"
        : '<a class="btn" href="#people" data-drill="' + k + '">Show these ' + pids.length + " in the People tab</a>";
      names.innerHTML = '<h4>The ' + pids.length + " 1920s arrivals who " + what + "</h4>" +
        '<ul class="fd-name-list">' + ppl.map(p => '<li><a href="#paths/' + p.pid + '">' + esc(p.name) + "</a></li>").join("") + "</ul>" +
        '<p class="fd-name-actions">' + all + "</p>";
      const d = names.querySelector("[data-drill]");
      if (d) d.addEventListener("click", e => {
        e.preventDefault();
        MCT.drill = { pids, label: pk.label + ", 1920s arrivals (Report A)" };
        location.hash = "#people";
      });
    }
    listPeople("worked_in_canada");
  }

  // Names that open Career Paths: each name alone, and the whole group as a comparison when it fits (plan decision 3).
  // A larger group opens the People tab filtered to it, with a banner naming it.
  function nameList(el, title, ppl, drillLabel) {
    const pids = ppl.map(p => p.pid);
    el.innerHTML = "<h4>" + esc(title) + '</h4><ul class="fd-name-list">' +
      ppl.map(p => '<li><a href="#paths/' + p.pid + '">' + esc(p.name) + "</a></li>").join("") + "</ul>" +
      (pids.length < 2 ? "" : pids.length <= S.COMPARE_MAX
        ? '<p class="fd-name-actions"><a class="btn" href="#paths/' + pids.join(",") + '">Show all ' + pids.length + " on Career Paths</a></p>"
        : '<p class="fd-name-actions"><a class="btn" href="#people" data-drill>Show these ' + pids.length + " in the People tab</a></p>");
    const d = el.querySelector("[data-drill]");
    if (d) d.addEventListener("click", e => {
      e.preventDefault();
      MCT.drill = { pids, label: drillLabel || title };
      location.hash = "#people";
    });
  }

  // ---------- Report F: Women and men ----------
  function drawGender(F) {
    const G = F.gender, SX = S.SEX_COLOURS;
    const c = new Map(G.comparisons.map(x => [x.key, x]));
    // The eight measures of V1, in the brief's order (top to bottom), with short display labels.
    const MEASURES = [
      ["hopmd", "Hopkins M.D."], ["longstay", "Stayed at Hopkins more than 2 years"],
      ["k_Community, child and mental hygiene", "Community, child and mental-hygiene work"],
      ["k_Government, military and legal", "Government, military and legal work"],
      ["lead", "Headed an institution"], ["prof", "Full professor"], ["fel", "APA Fellow or higher"], ["board", "Board certified"]
    ];
    // Solid = holds after correction (q < 0.05, the report's "solid"); suggestive = p < 0.05 but not solid (as in Report A).
    const mark = x => x.solid ? "\u25CF " : x.p < 0.05 ? "\u25CB " : "";
    const label = ([k, l]) => mark(c.get(k)) + l;
    // Shares from the counts (yes / n), never from the file's "value", which is rounded to three places (0.485 for 32 of
    // 66 would show as 49%, not the report's 48%).
    const share = (k, side) => 100 * c.get(k)[side].yes / c.get(k)[side].n;
    const sideTrace = (side, name) => ({
      type: "bar", orientation: "h", name, y: MEASURES.map(label), x: MEASURES.map(([k]) => share(k, side)),
      marker: { color: SX[side] },
      text: MEASURES.map(([k]) => Math.round(share(k, side)) + "%"), textposition: "outside", cliponaxis: false,
      textfont: { size: 12, color: P.INK },
      customdata: MEASURES.map(([k, l]) => [l, c.get(k)[side].yes, c.get(k)[side].n, share(k, side).toFixed(1),
        c.get(k).solid ? "Holds after correction for many tests" : c.get(k).p < 0.05 ? "Suggestive: not significant after correction" : "No clear difference",
        fmtP(c.get(k).p), fmtP(c.get(k).q)]),
      hovertemplate: "<b>%{customdata[0]}</b><br>" + name + ": %{customdata[1]} of %{customdata[2]} (%{customdata[3]}%)" +
        "<br>%{customdata[4]}<br>p %{customdata[5]}, q %{customdata[6]}<extra></extra>"
    });
    Plotly.newPlot("ch-f-measures", [sideTrace("women", "Women"), sideTrace("men", "Men")], Object.assign({}, P.LAYOUT_BASE, {
      height: 120 + 58 * MEASURES.length, barmode: "group", bargap: 0.3, bargroupgap: 0.06, margin: { t: 34, r: 40, b: 50, l: 20 },
      legend: { orientation: "h", x: 0, y: 1.04, traceorder: "normal", font: { size: 12 } },
      xaxis: { range: [0, 100], ticksuffix: "%", gridcolor: P.GRID, fixedrange: true, title: { text: "<br>Share of each sex", font: { size: 12 } } },
      yaxis: { autorange: "reversed", automargin: true, tickfont: { size: 13 }, fixedrange: true }
    }), P.CONFIG);
    document.getElementById("cap-f-measures").textContent = "Share of the " + G.women + " women and " + G.men +
      " men with each. \u25CF holds after correction for many tests; \u25CB suggestive.";
    document.getElementById("note-f-measures").innerHTML =
      "Community, child and mental-hygiene work: suggestive (q = 0.053), not solid, on rev1127.16.<br>" +
      "Comparisons are one at a time; Report B holds training and career length equal.";

    // V2: highest academic rank, 100% bars for women and men (kit recipe), ladder top first.
    const R = G.ranks;
    P.percentBars("ch-f-ranks", ["Women", "Men"],
      R.map(r => ({ name: r.grade, colour: S.RANK_COLOURS[r.grade], counts: [r.women, r.men] })),
      [G.women, G.men], { height: 300, marginL: 70 });
    document.getElementById("cap-f-ranks").textContent = (() => {
      const ranked = R.filter(r => r.grade !== "No academic rank recorded").reduce((a, r) => a + r.women, 0);
      const instr = R.find(r => r.grade === "Instructor, assistant or lecturer").women;
      return "Of women with an academic rank, " + Math.round(100 * instr / ranked) + "% never rose above instructor.";
    })();

    // V3: the profession's honours, two big-number tiles; the women's number in the offices tile lists the five names.
    const O = G.society_offices, PR = G.society_presidencies;
    const tile = (w, m, lbl, sub, btn) =>
      '<div class="stat"><span class="stat-num">' + (btn ? '<button class="fd-tile-btn" id="f-office-btn" aria-expanded="false" data-tooltip="Click to list the women">' + w + "</button>" : w) +
      ' <span class="fd-of">women</span> &middot; ' + m + ' <span class="fd-of">men</span></span><span class="stat-label">' + lbl +
      '</span><span class="stat-sub">' + sub + "</span></div>";
    document.getElementById("f-tiles").innerHTML =
      tile(O.women, O.men, "Held office in a professional society", "click the women\u2019s number for their names", true) +
      tile(PR.women, PR.men, "Presidencies of a professional society", "");
    document.getElementById("cap-f-honours").textContent = "The profession\u2019s honours were the most unequal of all.";
    const box = document.getElementById("f-office-names"), btn = document.getElementById("f-office-btn");
    nameList(box, "The " + O.women + " women who held a society office", F.fLists.lists.women_society_office.people);
    btn.style.color = SX.women;
    btn.addEventListener("click", () => { box.hidden = !box.hidden; btn.setAttribute("aria-expanded", String(!box.hidden)); });
  }

  // ---------- Report E (with U): Where they worked ----------
  function drawWhere(F) {
    const E = F.inst, U = F.clusters.series, T = F.tail.bins;
    const L = E.institutions_5plus_list.slice().sort((a, b) => b.members - a.members || a.institution.localeCompare(b.institution));
    const NYC = "New York City";

    // V4: the long tail, institutions by number of cohort members (bins from E_posts.csv, scripts/build_findings.py).
    Plotly.newPlot("ch-e-tail", [{
      type: "bar", x: T.map(b => b.members), y: T.map(b => b.institutions),
      marker: { color: T.map((b, i) => i === T.length - 1 ? P.GOLD : P.NAVY) },
      text: T.map(b => P.fmtInt(b.institutions)), textposition: "outside", cliponaxis: false, textfont: { size: 12, color: P.INK },
      hovertemplate: "<b>%{y:,} institutions</b><br>with %{x} cohort member(s)<extra></extra>"
    }], Object.assign({}, P.LAYOUT_BASE, {
      height: 320, margin: { t: 24, r: 16, b: 50, l: 56 },
      xaxis: { type: "category", fixedrange: true, title: { text: "Cohort members who worked there", font: { size: 12 }, standoff: 10 } },
      yaxis: { gridcolor: P.GRID, fixedrange: true, title: { text: "Institutions", font: { size: 12 } } }
    }), P.CONFIG);
    document.getElementById("cap-e-tail").textContent = "The cohort worked at " + P.fmtInt(E.institutions_total) + " institutions; " +
      P.fmtInt(E.institutions_one_member) + " took a single member.";
    document.getElementById("e-map-line").textContent = "The " + E.institutions_5plus + " that took five or more employed " + E.people_at_5plus +
      " of the " + E.people + " people followed, nearly two-thirds.";
    document.getElementById("note-e-counted").textContent = "Counted from each person\u2019s arrival at Hopkins; Hopkins posts and training posts excluded.";

    // V2: the leading institutions, top 20 by members (ties at the cut kept), New York City in gold.
    const cut = L[19].members, top = L.filter(x => x.members >= cut);
    P.topBars("ch-e-top", top.map(x => ({ label: P.wrapLabel(x.institution, 40), value: x.members, highlight: x.city === NYC,
      detail: x.city + " \u00b7 peak " + x.peak_members + " at once, in " + x.peak_year + "<br><i>click to list the people</i>" })),
      { unit: "cohort members", xTitle: "Cohort members", height: 90 + 30 * top.length, marginL: 300, marginR: 30 })
      .then(gd => gd.on("plotly_click", ev => {
        const x = top[ev.points[0].pointIndex];
        nameList(document.getElementById("e-top-names"), "The " + x.members + " at " + x.institution, x.people);
      }));
    const nyN = top.filter(x => x.city === NYC).length;
    document.getElementById("cap-e-top").textContent = "The " + top.length + " institutions with the most cohort members" +
      (top.length > 20 ? " (the top 20, with ties at the cut)" : "") + "; gold: New York City (" + nyN + " of them).";
    nameList(document.getElementById("e-top-names"), "The " + L[0].members + " at " + L[0].institution, L[0].people);

    // V3: members by year at one institution (default the largest cluster), peak marked; a click on a year lists who was there.
    const pick = document.getElementById("e-cluster-pick");
    const peakInst = L.slice().sort((a, b) => b.peak_members - a.peak_members || a.peak_year - b.peak_year)[0];
    pick.innerHTML = L.map(x => '<option value="' + esc(x.institution) + '">' + esc(x.institution) + " (" + x.members + ")</option>").join("");
    pick.value = peakInst.institution;
    const nameOf = pid => (D && D.byPid.get(pid) ? D.byPid.get(pid).name : pid);
    function drawCluster() {
      const x = E.institutions_5plus_list.find(i => i.institution === pick.value), s = U[x.institution];
      Plotly.newPlot("ch-e-clusters", [
        { type: "scatter", mode: "lines", x: s.map(y => y.year), y: s.map(y => y.members), line: { color: P.NAVY, width: 2, shape: "hv" },
          fill: "tozeroy", fillcolor: "rgba(0,45,114,0.12)",
          hovertemplate: "<b>%{x}</b><br>%{y} cohort members there<br><i>click to list them</i><extra></extra>" },
        { type: "scatter", mode: "markers+text", x: [x.peak_year], y: [x.peak_members], text: ["Peak: " + x.peak_members + " in " + x.peak_year],
          textposition: "top center", textfont: { size: 12, color: P.INK }, marker: { color: P.GOLD, size: 10, line: { color: P.NAVY, width: 1.5 } },
          hoverinfo: "skip", cliponaxis: false }
      ], Object.assign({}, P.LAYOUT_BASE, {
        height: 360, showlegend: false, margin: { t: 30, r: 20, b: 44, l: 50 }, hovermode: "closest",
        xaxis: { gridcolor: P.GRID, dtick: 5, fixedrange: true, title: { text: "Year", font: { size: 12 } } },
        yaxis: { gridcolor: P.GRID, rangemode: "tozero", range: [0, x.peak_members + 3], fixedrange: true, title: { text: "Cohort members there", font: { size: 12 } } }
      }), P.CONFIG).then(gd => {
        gd.removeAllListeners && gd.removeAllListeners("plotly_click");
        gd.on("plotly_click", ev => listYear(x, ev.points[0].x));
      });
      listYear(x, x.peak_year);
    }
    function listYear(x, year) {
      const y = U[x.institution].find(r => r.year === year); if (!y) return;
      nameList(document.getElementById("e-year-names"), x.institution + ", " + year + ": " + P.plural(y.members, "cohort member"),
        y.pids.map(pid => ({ pid, name: nameOf(pid) })).sort((a, b) => a.name.localeCompare(b.name)));
    }
    pick.addEventListener("change", drawCluster);
    drawCluster();
    document.getElementById("cap-e-clusters").textContent = E.worked_alongside_another + " of the " + E.people + " people followed (" +
      Math.round(100 * E.worked_alongside_another / E.people) + "%) shared an institution with another cohort member in some year; the largest cluster was " +
      peakInst.peak_members + " at " + peakInst.institution.replace(/ \(.*\)$/, "") + " in " + peakInst.peak_year + ".";
    document.getElementById("note-e-coloc").textContent = "Sharing an institution in a year is co-location, not proof of collaboration.";
  }

  // ---------- Reports B, C, O and AC: Getting ahead ----------
  function drawAhead(F) {
    const SX = S.SEX_COLOURS, GREY = MD.palette.NONE_COLOUR;
    const pct = (y, n) => 100 * y / n, r0 = x => Math.round(x);
    const OUT = [["Became a full professor", "Full professor", "fullprof"], ["Held a head-level leadership post", "Head-level post", "head"],
                 ["Reached APA Fellow or higher", "APA Fellow or higher", "fellow"]];
    const B = F.bPred, STAY = "Stayed at Hopkins more than 2 years";
    const cmp = (o, f) => B.comparisons.find(c => c.outcome === o && c.factor === f);
    const mdl = (o, f) => B.model.find(m => m.outcome === o && m.factor === f);
    const orText = m => "With other factors equal: odds ratio " + m.odds_ratio.toFixed(2) + " (95% CI " + m.ci95[0].toFixed(2) + "–" +
      m.ci95[1].toFixed(2) + "), q " + fmtP(m.q).replace("= ", "= ");

    // B V1: three outcomes, stayed more than two years or not. Percentages from counts; odds ratios only in the hover.
    const bar = (side, name, colour) => ({
      type: "bar", name, x: OUT.map(o => o[1]), marker: { color: colour },
      y: OUT.map(o => pct(cmp(o[0], STAY)[side].yes, cmp(o[0], STAY)[side].n)),
      text: OUT.map(o => r0(pct(cmp(o[0], STAY)[side].yes, cmp(o[0], STAY)[side].n)) + "%<br><span style='font-size:10px'>" +
        cmp(o[0], STAY)[side].yes + " of " + cmp(o[0], STAY)[side].n + "</span>"),
      textposition: "outside", cliponaxis: false, textfont: { size: 13, color: P.INK },
      customdata: OUT.map(o => orText(mdl(o[0], STAY))),
      hovertemplate: "<b>%{x}</b>, " + name.toLowerCase() + "<br>%{y:.1f}%<br>%{customdata}<extra></extra>"
    });
    Plotly.newPlot("ch-b-stay", [bar("with_factor", "Stayed more than 2 years", P.NAVY), bar("without_factor", "Stayed 2 years or less", GREY)],
      Object.assign({}, P.LAYOUT_BASE, {
        height: 380, barmode: "group", bargap: 0.35, margin: { t: 60, r: 20, b: 40, l: 50 },
        legend: { orientation: "h", x: 0, y: 1.2, font: { size: 12 } },
        yaxis: { range: [0, 100], ticksuffix: "%", gridcolor: P.GRID, fixedrange: true },
        xaxis: { fixedrange: true, tickfont: { size: 13 } },
        annotations: OUT.filter(o => mdl(o[0], STAY).solid).map(o => ({
          x: o[1], y: 96, yref: "y", text: "holds with other factors equal", showarrow: false,
          font: { size: 11, color: P.NAVY }, bgcolor: "#eef1f6", borderpad: 3 }))
      }), P.CONFIG);
    const fp = cmp(OUT[0][0], STAY);
    document.getElementById("cap-b-stay").textContent = "Those who stayed at Hopkins more than two years reached each mark more often: " +
      r0(pct(fp.with_factor.yes, fp.with_factor.n)) + "% against " + r0(pct(fp.without_factor.yes, fp.without_factor.n)) +
      "% became full professors (" + B.n + " people).";
    document.getElementById("note-b-caveat").textContent = "Association, not cause: a long stay may reflect who Meyer chose to keep as much as what the stay gave. " +
      "Head-level post: any post headed; APA Fellow or higher: Fellow, Life, Corresponding, Honorary or Honorary Life Fellow.";

    // B V2: women and men, by stay, one panel per outcome. A click on a point lists that group.
    const G = k => B.long_stay_by_gender.find(g => g.group === k);
    const GROUPS = { Women: ["Women, stayed 2 years or less", "Women, stayed > 2 years"], Men: ["Men, stayed 2 years or less", "Men, stayed > 2 years"] };
    const XS = ["2 years or less", "More than 2"];
    const traces = [], ann = [];
    OUT.forEach((o, i) => {
      const ax = i ? String(i + 1) : "";
      ["Men", "Women"].forEach(sex => {
        const gs = GROUPS[sex].map(G);
        traces.push({
          type: "scatter", mode: "lines+markers+text", name: sex, legendgroup: sex, showlegend: i === 0,
          xaxis: "x" + ax, yaxis: "y" + ax, x: XS, y: gs.map(g => pct(g[o[2]], g.n)),
          line: { color: SX[sex.toLowerCase()], width: 2.5 }, marker: { size: 10, color: SX[sex.toLowerCase()] },
          text: gs.map(g => r0(pct(g[o[2]], g.n)) + "%"), textposition: sex === "Women" ? "bottom center" : "top center",
          textfont: { size: 12, color: SX[sex.toLowerCase()] }, cliponaxis: false,
          customdata: gs.map(g => [g.group + "|" + o[2], g[o[2]], g.n, o[1]]),
          hovertemplate: "<b>" + sex + ", stayed %{x}" + "</b><br>%{customdata[3]}: %{customdata[1]} of %{customdata[2]}<br><i>click to list them</i><extra></extra>"
        });
      });
      ann.push({ text: "<b>" + o[1] + "</b>", xref: "x" + ax + " domain", yref: "paper", x: 0.5, y: 1.08, showarrow: false, font: { size: 13, color: P.INK } });
    });
    const dom = [[0, 0.28], [0.36, 0.64], [0.72, 1]];
    const lay = Object.assign({}, P.LAYOUT_BASE, { height: 360, margin: { t: 70, r: 10, b: 60, l: 46 }, annotations: ann, hovermode: "closest",
      legend: { orientation: "h", x: 0, y: 1.25, font: { size: 12 } } });
    dom.forEach((d, i) => {
      const ax = i ? String(i + 1) : "";
      lay["xaxis" + ax] = { domain: d, anchor: "y" + ax, fixedrange: true, range: [-0.35, 1.35], tickfont: { size: 11 },
                            title: i === 1 ? { text: "Years at Hopkins", font: { size: 12 } } : undefined };
      lay["yaxis" + ax] = { anchor: "x" + ax, range: [0, 100], fixedrange: true, gridcolor: P.GRID, ticksuffix: "%", showticklabels: i === 0 };
    });
    const listB = key => {
      const L = F.bLists.lists[key], [grp, k] = key.split("|"), what = OUT.find(o => o[2] === k)[1].toLowerCase();
      const title = grp.replace("> 2 years", "more than 2 years") + ": " + what + " (" + L.people.length + ")";
      nameList(document.getElementById("b-names"), title, L.people, title + " (Report B)");
    };
    Plotly.newPlot("ch-b-women", traces, lay, P.CONFIG).then(gd => gd.on("plotly_click", ev => listB(ev.points[0].customdata[0])));
    listB("Women, stayed > 2 years|fullprof");
    document.getElementById("cap-b-women").textContent = "A long Phipps stay mattered most for women.";
    // B V3: what did not hold up, for full professorship (grey: no effect once other factors are equal).
    const NONE = [["M.D. from Johns Hopkins", "Hopkins M.D."], ["Recorded foundation funding", "Foundation funding"],
                  ["More than one Meyer correspondence folder", "More than one Meyer folder"]];
    document.getElementById("b-none").innerHTML = "<caption>What made no clear difference to becoming a full professor</caption>" +
      "<thead><tr><th></th><th>With</th><th>Without</th><th>Holds with other factors equal?</th></tr></thead><tbody>" +
      NONE.map(([f, label]) => {
        const c = cmp(OUT[0][0], f), m = mdl(OUT[0][0], f);
        const cell = d => r0(pct(d.yes, d.n)) + "% <span class='fd-of'>(" + d.yes + " of " + d.n + ")</span>";
        return "<tr><td>" + label + "</td><td>" + cell(c.with_factor) + "</td><td>" + cell(c.without_factor) + "</td><td title='" +
          esc(orText(m)) + "'>" + (m.solid ? "Yes" : "No") + "</td></tr>";
      }).join("") + "</tbody>";
    document.getElementById("note-b-none").textContent = "Women and men are compared in full in the Women and men view (Report F).";

    // C V1-V2: step lines (Kaplan–Meier, precomputed), never smoothed.
    const C = F.cTiming;
    const res = (outcome, group) => C.results.find(r => r.outcome === outcome && r.groups.some(g => g.group === group) && (group === "All" ? !r.test : !!r.test));
    const grp = (r, name) => r.groups.find(g => g.group === name);
    const atT = (g, t) => g.km_steps.filter(s => s.t <= t).pop().share;
    const HEAD = "First head-level leadership post", PROF = "First full professorship";
    const stepLine = (g, name, colour, extra) => Object.assign({
      type: "scatter", mode: "lines", name, x: g.km_steps.map(s => s.t), y: g.km_steps.map(s => 100 * s.share),
      line: { color: colour, width: 2.5, shape: "hv" },
      hovertemplate: "<b>" + name + "</b><br>%{y:.0f}% by year %{x}<extra></extra>"
    }, extra || {});
    const wm = res(HEAD, "Women"), W = grp(wm, "Women"), M = grp(wm, "Men"), ALL = grp(res(HEAD, "All"), "All");
    const median = (g, name, colour, pos) => ({
      type: "scatter", mode: "markers+text", x: [g.median_years], y: [50], showlegend: false, hoverinfo: "skip", cliponaxis: false,
      marker: { size: 10, color: colour, line: { color: "#ffffff", width: 1.5 } },
      text: [name + ": " + g.median_years + " years"], textposition: pos, textfont: { size: 12, color: colour }
    });
    const stepLayout = extra => Object.assign({}, P.LAYOUT_BASE, {
      height: 400, margin: { t: 40, r: 20, b: 50, l: 54 }, hovermode: "closest",
      legend: { orientation: "h", x: 0, y: 1.12, font: { size: 12 } },
      xaxis: { range: [0, 40], dtick: 5, gridcolor: P.GRID, fixedrange: true, title: { text: "Years after the M.D.", font: { size: 12 } } },
      yaxis: { range: [0, 100], ticksuffix: "%", gridcolor: P.GRID, fixedrange: true }
    }, extra || {});
    Plotly.newPlot("ch-c-lead", [
      stepLine(ALL, "Whole cohort", GREY, { line: { color: GREY, width: 2, shape: "hv" } }),
      stepLine(M, "Men", SX.men), stepLine(W, "Women", SX.women),
      median(M, "Men", SX.men, "top left"), median(W, "Women", SX.women, "bottom right")
    ], stepLayout({ shapes: [{ type: "line", xref: "paper", x0: 0, x1: 1, y0: 50, y1: 50, line: { color: P.INK, width: 1, dash: "dot" } }] }), P.CONFIG);
    document.getElementById("cap-c-lead").textContent = "Share who had headed a hospital, clinic, department or service, by years after qualifying; " +
      "by 20 years, " + r0(100 * atT(W, 20)) + "% of women and " + r0(100 * atT(M, 20)) + "% of men.";
    document.getElementById("note-c-lead").textContent = "Difference not significant after correction for multiple comparisons. " +
      "Nationality, a long Hopkins stay and period of arrival made no difference to pace.";
    const PA = grp(res(PROF, "All"), "All");
    Plotly.newPlot("ch-c-vs", [
      stepLine(ALL, "First head-level post", P.NAVY), stepLine(PA, "First full professorship", S.SEX_COLOURS.women),
      { type: "scatter", mode: "markers+text", x: [20, 20], y: [100 * atT(ALL, 20), 100 * atT(PA, 20)], showlegend: false, hoverinfo: "skip",
        marker: { size: 9, color: [P.NAVY, S.SEX_COLOURS.women] }, cliponaxis: false,
        text: [r0(100 * atT(ALL, 20)) + "% had led", r0(100 * atT(PA, 20)) + "% full professors"], textposition: ["top left", "top left"],
        textfont: { size: 12, color: [P.NAVY, S.SEX_COLOURS.women] } }
    ], stepLayout(), P.CONFIG);
    document.getElementById("cap-c-vs").textContent = "Half the cohort had headed something within " + ALL.median_years +
      " years of the M.D.; only a quarter were full professors after 30 years.";

    // C V3: the 26 women who led, one dot each, by years from the M.D. to her first head-level post.
    const CW = F.cWomen.people;
    const lbl = CW.map(p => p.name);
    Plotly.newPlot("ch-c-women", [{
      type: "scatter", mode: "markers", x: CW.map(p => p.years), y: lbl, marker: { size: 11, color: SX.women },
      customdata: CW.map(p => [esc(p.title), esc(p.institution), p.year]),
      hovertemplate: "<b>%{y}</b><br>%{x} years after the M.D. (%{customdata[2]})<br>%{customdata[0]}, %{customdata[1]}<br><i>click to open her career</i><extra></extra>"
    }], Object.assign({}, P.LAYOUT_BASE, {
      height: 90 + 22 * CW.length, margin: { t: 10, r: 20, b: 50, l: 20 }, hovermode: "closest",
      xaxis: { range: [-1, 41], dtick: 5, gridcolor: P.GRID, fixedrange: true, title: { text: "Years from the M.D. to her first head-level post", font: { size: 12 } } },
      yaxis: { autorange: "reversed", automargin: true, fixedrange: true, tickfont: { size: 12 }, gridcolor: P.GRID }
    }), P.CONFIG).then(gd => gd.on("plotly_click", ev => { location.hash = "#paths/" + CW[ev.points[0].pointIndex].pid; }));
    document.getElementById("cap-c-women").textContent = "The " + CW.length + " women who headed a hospital, clinic, department or service, " +
      "by years from the M.D. to the first such post; click a dot to open her career.";
    const cAct = document.getElementById("c-women-actions");
    cAct.innerHTML = '<a class="btn" href="#people">Show these ' + CW.length + " in the People tab</a>";
    cAct.firstChild.addEventListener("click", e => {
      e.preventDefault(); MCT.drill = { pids: CW.map(p => p.pid), label: "the " + CW.length + " women who led (Report C)" }; location.hash = "#people";
    });
    document.getElementById("note-c-followed").textContent = "People are followed until their record ends (about 1963); those who never reached a post count as waiting until then.";

    // O: the Hopkins ladder. Bars = people at each highest rung; dots = share who later led, or became full professors, anywhere.
    const O = F.oSummary, RO = O.rung_order, rg = O.rungs;
    const ladderHover = k => rg[k].n + " people";
    const dots = (key, name, colour, sym) => ({
      type: "scatter", mode: "markers", name, xaxis: "x2", yaxis: "y", y: RO, x: RO.map(k => pct(rg[k][key], rg[k].n)),
      marker: { size: 11, color: colour, symbol: sym, line: { color: "#ffffff", width: 1 } },
      customdata: RO.map(k => [rg[k][key], rg[k].n]),
      hovertemplate: "<b>%{y}</b><br>" + name + ": %{customdata[0]} of %{customdata[1]} (%{x:.0f}%)<extra></extra>"
    });
    Plotly.newPlot("ch-o-ladder", [
      { type: "bar", orientation: "h", name: "People", showlegend: false, y: RO, x: RO.map(k => rg[k].n), marker: { color: GREY },
        text: RO.map(k => rg[k].n), textposition: "outside", cliponaxis: false, textfont: { size: 12, color: P.INK },
        hovertemplate: "<b>%{y}</b><br>%{x} people reached this as their highest Hopkins title<extra></extra>" },
      dots("lead", "Later held a head-level post", P.NAVY, "circle"), dots("prof", "Later a full professor", SX.women, "diamond")
    ], Object.assign({}, P.LAYOUT_BASE, {
      height: 380, margin: { t: 40, r: 20, b: 50, l: 150 }, hovermode: "closest",
      legend: { orientation: "h", x: 0.46, y: 1.12, font: { size: 12 } },
      xaxis: { domain: [0, 0.38], range: [0, 160], fixedrange: true, gridcolor: P.GRID, title: { text: "People", font: { size: 12 } } },
      xaxis2: { domain: [0.46, 1], range: [0, 106], tickvals: [0, 25, 50, 75, 100], ticksuffix: "%", fixedrange: true, gridcolor: P.GRID, anchor: "y",
                title: { text: "Share who later…", font: { size: 12 } } },
      yaxis: { categoryorder: "array", categoryarray: RO, fixedrange: true, tickfont: { size: 12 }, ticks: "outside", ticklen: 8, tickcolor: "rgba(0,0,0,0)" }
    }), P.CONFIG);
    const hi = RO.slice(3), hiN = hi.reduce((a, k) => a + rg[k].n, 0), hiL = hi.reduce((a, k) => a + rg[k].lead, 0);
    document.getElementById("cap-o-ladder").textContent = "The higher the rung, the more often they led: " + hiL + " of the " + hiN +
      " who reached associate or higher (" + r0(pct(hiL, hiN)) + "%) later headed a hospital, clinic, department or service.";
    document.getElementById("note-o-ladder").textContent = "Highest Hopkins university title; emeritus, research associate and lecturer titles are off the ladder. " +
      "Most stays were short: median " + O.median_years_at_hopkins + " years; " + O.stayed_1yr_or_less + " stayed a year or less and " +
      O.stayed_over_10 + " more than ten. The link between rung and later leading is an association, not a cause.";
    const OG = O.gender, share = a => r0(pct(a[0], a[1])) + "%";
    document.getElementById("note-o-women").textContent = "Women climbed as far as men: " + OG.women_instr[0] + " of " + OG.women_instr[1] +
      " women (" + share(OG.women_instr) + ") and " + OG.men_instr[0] + " of " + OG.men_instr[1] + " men (" + share(OG.men_instr) +
      ") reached instructor or higher; " + OG.women_prof[0] + " women (" + share(OG.women_prof) + ") and " + OG.men_prof[0] + " men (" +
      share(OG.men_prof) + ") a professorial rank. Neither difference is significant.";
    const PR = F.oProfs.people, oNames = document.getElementById("o-names");
    oNames.innerHTML = "<h4>The " + PR.length + " of professorial rank at Hopkins</h4>" +
      ["Professor", "Associate professor", "Assistant professor"].map(rk => {
        const ps = PR.filter(p => p.rank === rk);
        return "<h5>" + rk + " (" + ps.length + ")</h5><ul class='fd-name-list'>" +
          ps.map(p => '<li><a href="#paths/' + p.pid + '" title="' + esc(p.period) + ' trainee">' + esc(p.name) + "</a></li>").join("") + "</ul>";
      }).join("") + '<p class="fd-name-actions"><a class="btn" href="#people" data-drill>Show these ' + PR.length + " in the People tab</a></p>";
    oNames.querySelector("[data-drill]").addEventListener("click", e => {
      e.preventDefault(); MCT.drill = { pids: PR.map(p => p.pid), label: "the " + PR.length + " of professorial rank at Hopkins (Report O)" }; location.hash = "#people";
    });

    // AC: full-professor share by career-span quarter (the staircase), and age at death, women and men.
    const A = F.acSummary.summary, QS = ["Shortest quarter", "Second quarter", "Third quarter", "Longest quarter"], cut = A.cuts;
    const QL = ["Shortest", "Second", "Third", "Longest"];
    Plotly.newPlot("ch-ac-quarters", [{
      type: "bar", x: QL, y: QS.map(q => pct(A.bands[q].prof, A.bands[q].n)), marker: { color: P.NAVY },
      text: QS.map(q => r0(pct(A.bands[q].prof, A.bands[q].n)) + "%"), textposition: "outside", cliponaxis: false, textfont: { size: 13, color: P.INK },
      customdata: QS.map(q => [A.bands[q].prof, A.bands[q].n]),
      hovertemplate: "<b>%{x} quarter</b><br>%{customdata[0]} of %{customdata[1]} became full professors<extra></extra>"
    }], Object.assign({}, P.LAYOUT_BASE, {
      height: 340, margin: { t: 40, r: 10, b: 60, l: 50 },
      title: { text: "Became a full professor", font: { size: 13 }, x: 0, xanchor: "left" },
      xaxis: { fixedrange: true, title: { text: "Career span, by quarter (cuts at " + cut.join(", ") + " years)", font: { size: 12 } } },
      yaxis: { range: [0, 60], ticksuffix: "%", gridcolor: P.GRID, fixedrange: true }
    }), P.CONFIG);
    const AG = F.acAges, binLbl = AG.bins.map(b => b + "–" + (b + 4));
    const ageBar = (key, n, name, colour) => ({
      type: "bar", name, x: binLbl, y: AG[key].map(v => pct(v, n)), marker: { color: colour }, customdata: AG[key],
      hovertemplate: "<b>" + name + ", died at %{x}</b><br>%{customdata} (%{y:.0f}%)<extra></extra>"
    });
    Plotly.newPlot("ch-ac-age", [ageBar("men", AG.n_men, "Men (median " + A.gender[1] + ")", SX.men),
                                 ageBar("women", AG.n_women, "Women (median " + A.gender[0] + ")", SX.women)],
      Object.assign({}, P.LAYOUT_BASE, {
        height: 340, barmode: "group", bargap: 0.15, margin: { t: 40, r: 10, b: 60, l: 50 },
        title: { text: "Age at death", font: { size: 13 }, x: 0, xanchor: "left" },
        legend: { orientation: "h", x: 0.3, y: 1.13, font: { size: 12 } },
        xaxis: { fixedrange: true, tickangle: -45, tickfont: { size: 10 } },
        yaxis: { ticksuffix: "%", gridcolor: P.GRID, fixedrange: true, title: { text: "Share of each", font: { size: 12 } } }
      }), P.CONFIG);
    document.getElementById("cap-ac").textContent = "The longer the career, the more often a full professorship: " +
      QS.map(q => r0(pct(A.bands[q].prof, A.bands[q].n)) + "%").join(", ") + " by quarter. Women lived longer (median " +
      A.gender[0] + " against " + A.gender[1] + "; " + A.known + " deaths known).";
    document.getElementById("note-ac").textContent = "Records end about 1963, so short careers among 1930s arrivals are not early retirements. " +
      "Career span: women " + A.span_gender[0] + " years, men " + A.span_gender[1] + " (median). " + A.ninety + " reached 90; the oldest were " +
      A.oldest.slice(0, 2).map(o => o[0].split(",")[0]).join(" and ") + ", at " + A.oldest[0][1] + ".";
  }

  // ---------- The field template: one page, a field picker, the same panels for each field ----------
  // Each field: its report, the holding line (people holding a post in the field, by year), the leading places with the
  // people behind each, and its Places layer. Add a field by adding an entry here (statistical_reports/FINDINGS_LAYER_PLAN.md).
  const FIELDS = [
    { id: "aj", name: "General hospital psychiatry", report: "AJ", layer: "general-hospitals", headNote: "headed psychiatry",
      holding: F => { const H = F.ajHolding, v = y => H.psychiatric[H.years.indexOf(y)];
        return { years: H.years, from: 1920, to: 1960, head: "Ninefold growth, 1925–1950",
          lines: [{ name: "A psychiatric post", values: H.psychiatric, colour: P.NAVY }, { name: "Any general-hospital post", values: H.all, colour: MD.palette.NONE_COLOUR }],
          caption: "People holding a psychiatric post in a general hospital rose from " + v(1925) + " in 1925 to " + v(1950) + " in 1950.",
          note: H.psych_people + " people held " + H.psych_posts + " psychiatric posts in general hospitals; " + H.psych_heads +
            " headed a psychiatric service. A post with no end year counts in its first year only. Compare with the first-round " +
            "(rev1127.3) figures only after allowing for the duplicate posts since removed." }; },
      places: F => ({ head: "The leading hospitals", list: F.ajHolding.inst_people, layer: F.ajLayer, min: 6,
        caption: "Hospitals where six or more of the " + F.ajHolding.people + " people with a general-hospital post worked; click a bar to list them.",
        mapLine: L => "All " + L.items.length + " general hospitals, with the " + L.items.filter(i => i.heads.length).length +
          " where a cohort member headed psychiatry ringed in gold." }) },
    { id: "ah", name: "University psychiatry", report: "AH", layer: "universities", headNote: "head-level post",
      holding: F => { const H = F.ahField, pk = H.holding.indexOf(Math.max(...H.holding));
        return { years: H.years, from: 1910, to: 1960, head: "Teaching after Hopkins peaked in 1950",
          lines: [{ name: "A university or teaching post", values: H.holding, colour: P.NAVY }],
          caption: "People holding a university or teaching post outside Hopkins, every five years; " + H.holding[pk] + " at the peak, in " + H.years[pk] + ".",
          note: H.people + " people held " + H.posts + " posts outside Hopkins (" + H.med_posts + " at medical schools); " + H.head_people +
            " held a head-level post. Hopkins posts are not counted. A post with no end year counts in its first year only. 1965 (" +
            H.holding[H.years.indexOf(1965)] + ") is left off: records end about 1963." }; },
      places: F => ({ head: "The leading universities", list: F.ahField.inst_people, layer: F.ahLayer, min: 6,
        caption: "Universities where six or more of the " + F.ahField.people + " people with a university post worked; click a bar to list them.",
        mapLine: L => "All " + L.items.length + " universities and colleges, with the " + L.items.filter(i => i.heads.length).length +
          " where a cohort member held a head-level post ringed in gold." }),
      gender: F => ({ head: "Women taught; few became full professors", rows: F.ahField.gender,
        caption: (r => { const pc = a => Math.round(100 * a[0] / a[1]) + "%";
          return "Women held a university post about as often as men (" + pc(r[0].women) + " against " + pc(r[0].men) +
            "), but became full professors at a medical school about half as often (" + pc(r[1].women) + " against " + pc(r[1].men) + ")."; })(F.ahField.gender) }) },
    { id: "ai", name: "Psychiatric clinics", report: "AI", layer: "clinics", headNote: "head-level post",
      holding: F => { const H = F.aiField, pk = H.holding.indexOf(Math.max(...H.holding));
        return { years: H.years, from: 1910, to: 1960, head: "Clinic posts peaked in the 1940s",
          lines: [{ name: "A clinic post", values: H.holding, colour: P.NAVY }],
          caption: "People holding a post at a psychiatric clinic or psychopathic hospital, every five years; " + H.holding[pk] +
            " at the peak, in " + H.years[pk] + ".",
          note: H.people + " people held " + H.posts + " clinic posts outside Hopkins (the Phipps excluded); " + H.head_posts +
            " were head-level, held by " + H.head_people + " people. A post with no end year counts in its first year only. 1965 (" +
            H.holding[H.years.indexOf(1965)] + ") is left off: records end about 1963." }; },
      places: F => ({ head: "The leading clinics", list: F.aiField.inst_people, layer: F.aiLayer, min: 6,
        caption: "Clinics where six or more of the " + F.aiField.people + " people with a clinic post worked; click a bar to list them.",
        mapLine: L => "All " + L.items.length + " clinics and psychopathic hospitals, with the " + L.items.filter(i => i.heads.length).length +
          " where a cohort member held a head-level post ringed in gold." }),
      gender: F => ({ head: "Women seldom headed a clinic", rows: F.aiField.gender,
        caption: (r => "Of women’s clinic posts, " + Math.round(100 * r.women[0] / r.women[1]) + "% were head-level, against " +
          Math.round(100 * r.men[0] / r.men[1]) + "% of men’s, a clear difference.")(F.aiField.gender[0]) }) },
    { id: "ak", name: "Neurology and neuropsychiatry", report: "AK", layer: "neurology", headNote: "head-level post",
      holding: F => { const H = F.akField, pk = H.holding.indexOf(Math.max(...H.holding));
        return { years: H.years, from: 1915, to: 1960, head: "Neurology grew until 1950, then fell by half",
          lines: [{ name: "A neurological or neuropsychiatric post", values: H.holding, colour: P.NAVY }],
          caption: "People holding a neurological or neuropsychiatric post outside Hopkins, every five years; " + H.holding[pk] +
            " at the peak, in " + H.years[pk] + ".",
          note: H.people + " people (" + H.women_people + " women) held " + H.posts + " posts outside Hopkins: " + H.neuro_posts +
            " neurological and " + H.neuropsych_posts + " neuropsychiatric; " + H.head_posts + " were head-level, held by " + H.head_people +
            " people. A post with no end year counts in its first year only. 1965 (" + H.holding[H.years.indexOf(1965)] + ") is left off: records end about 1963." }; },
      places: F => ({ head: "Queen Square first", list: F.akField.inst_people, layer: F.akLayer, min: 8,
        caption: "Institutions where eight or more of the " + F.akField.people + " people with a neurological post worked; click a bar to list them.",
        mapLine: L => "All " + L.items.length + " institutions, with the " + L.items.filter(i => i.heads.length).length +
          " where a cohort member held a head-level post ringed in gold. The Veterans Administration is listed but not mapped: it had many sites." }) },
    { id: "al", name: "Research", report: "AL",
      holding: F => { const H = F.alField, pk = H.holding.lastIndexOf(Math.max(...H.holding));
        return { years: H.years, from: 1915, to: 1960, head: "Never more than " + H.holding[pk] + " at once",
          lines: [{ name: "A research post", values: H.holding, colour: P.NAVY }],
          caption: "People holding a research post outside Hopkins, every five years; " + H.holding[pk] + " at the peak, in " + H.years[pk] + ".",
          note: H.people + " people (" + Math.round(100 * H.people / 327) + "% of the cohort) held " + H.posts + " research posts outside Hopkins; " +
            H.head_posts + " were head-level, held by " + H.head_people + " people. " + H.hopkins_people +
            " people held research posts at Hopkins, among them Curt Richter and William Gantt; they are not counted here. " +
            "A post with no end year counts in its first year only. 1965 (" + H.holding[H.years.indexOf(1965)] + ") is left off: records end about 1963." }; },
      panels: F => { const H = F.alField; return [
        { key: "lanes", head: "Research was usually brief",
          caption: "Each row is one person's research posts outside Hopkins, in order of the first; the typical researcher spent " +
            H.median_years + " years in research posts. Gold: a head-level post.",
          note: "Years in research add up each dated post, counting its first and last year; a post with no end year is drawn as a dot and counts one year. " +
            "Not drawn, having only undated research posts: " + H.undated_only.join("; ") + ".",
          draw: id => drawLanes(id, H.lanes) },
        { key: "articles", head: "Researchers published far more",
          caption: (a => "Research articles per person: those with a research post published a median of " + a.median[0] + ", everyone else " +
            a.median[1] + ", a clear difference.")(H.articles),
          note: "Article counts are Report R's (database search, October 2026). Bars give each group's share; the numbers above them are people. " +
            "The difference holds on a Mann–Whitney test (hover for p).",
          draw: id => { const A = H.articles, bar = (k, i, name, colour) => ({ type: "bar", name: name + " (" + A.n[i] + ")", x: A.bands,
              y: A[k].map(v => 100 * v / A.n[i]), marker: { color: colour }, text: A[k].map(String), textposition: "outside", cliponaxis: false,
              textfont: { size: 12, color: P.INK }, customdata: A[k], hovertemplate: "<b>" + name + "</b><br>%{x} articles: %{customdata} people (%{y:.0f}%)" +
              "<br>Medians " + A.median[0] + " and " + A.median[1] + ", Mann–Whitney p " + fmtP(A.p) + "<extra></extra>" });
            Plotly.newPlot(id, [bar("researchers", 0, "Held a research post", P.NAVY), bar("others", 1, "Everyone else", MD.palette.NONE_COLOUR)],
              Object.assign({}, P.LAYOUT_BASE, { height: 340, barmode: "group", bargap: 0.3, margin: { t: 50, r: 20, b: 50, l: 50 },
                legend: { orientation: "h", x: 0, y: 1.16, font: { size: 12 } },
                xaxis: { fixedrange: true, title: { text: "Research articles", font: { size: 12 } } },
                yaxis: { ticksuffix: "%", gridcolor: P.GRID, fixedrange: true, rangemode: "tozero" } }), P.CONFIG); } }
      ]; } },
    { id: "am", name: "Public service", report: "AM", layer: "public-service", headNote: "head-level post",
      holding: F => { const H = F.amField;
        return { years: H.years, from: 1915, to: 1960, head: "Public service rose to 1940 and held to 1950",
          lines: [{ name: "A public-service post", values: H.holding, colour: P.NAVY }],
          caption: "People holding a post in government, education, a foundation or industry, every five years; " + Math.max(...H.holding) +
            " at the peak, in 1940 and again in 1950.",
          note: H.people + " people (" + Math.round(100 * H.people / 327) + "% of the cohort) held " + H.posts + " posts outside Hopkins: " +
            H.sheets["Government Positions"] + " in government, " + H.sheets["Education Positions"] + " in education, " +
            H.sheets["Corporate and Industrial"] + " in industry and " + H.sheets["Philanthropic Group Positions"] + " in foundations; " +
            H.head_posts + " were head-level, held by " + H.head_people + " people. A post with no end year counts in its first year only. 1965 (" +
            H.holding[H.years.indexOf(1965)] + ") is left off: records end about 1963." }; },
      places: F => ({ head: "Three federal and world bodies", list: F.amField.inst_people, layer: F.amLayer, min: 5,
        caption: "Bodies where five or more of the " + F.amField.people + " people in public service worked; click a bar to list them.",
        mapLine: L => "All " + L.items.length + " bodies, with the " + L.items.filter(i => i.heads.length).length +
          " where a cohort member held a head-level post ringed in gold; the World Health Organization at Geneva. " +
          "The US Public Health Service is listed but not mapped: it had many sites." }),
      gender: F => ({ head: "Women led more often than men", rows: F.amField.gender,
        caption: (r => "Of women’s public-service posts, " + Math.round(100 * r.women[0] / r.women[1]) + "% were head-level, against " +
          Math.round(100 * r.men[0] / r.men[1]) + "% of men’s, a clear difference.")(F.amField.gender[0]),
        note: "Head-level posts: share of women’s and of men’s public-service posts. The difference holds on Fisher’s exact test (hover for p)." }) },
    { id: "an", name: "Forensic and legal psychiatry", report: "AN",
      panels: F => { const H = F.anField, yrs = p => p.start ? p.start + (p.end && p.end !== p.start ? "–" + p.end : "") : "undated";
        const tbl = (rows, cols) => '<table class="md-table"><thead><tr>' + cols.map(c => "<th>" + c + "</th>").join("") + "</tr></thead><tbody>" + rows + "</tbody></table>";
        const nm = (pid, name) => '<a href="#paths/' + pid + '">' + esc(name) + "</a>";
        return [
          { key: "heads", head: "Eight led forensic services", frameClass: "md-table-wrap",
            caption: H.people + " people (" + Math.round(100 * H.people / 327) + "% of the cohort) held " + H.posts +
              " posts with courts, prisons, juvenile courts and commissions; " + H.head_people + " of them held the " + H.head_posts +
              " head-level posts below. At most " + H.peak[1] + " held such a post at once, in " + H.peak[0] + ".",
            note: "Posts outside Hopkins, from each person’s arrival there; undated posts included. " + H.women_people +
              " of the " + H.people + " were women; " + H.women_head_posts + " of the head-level posts were women’s (Stannard and Ivey). " +
              "The numbers are too small for charts. Names open Career Paths.",
            draw: id => { document.getElementById(id).innerHTML = tbl(H.heads.map(h => h.posts.map((p, i) =>
              "<tr><td>" + (i ? "" : nm(h.pid, h.name)) + "</td><td>" + esc(p.title) + ", " + esc(p.inst) + "</td><td>" + esc(p.place) +
              "</td><td>" + yrs(p) + "</td></tr>").join("")).join(""), ["Person", "Post", "Place", "Years"]); } },
          { key: "notable", head: "Two notable roles", frameClass: "md-table-wrap",
            caption: "Neither was head-level, but both reached beyond the clinic: a royal commission on the insanity defence, and the examination of Knut Hamsun after the war.",
            draw: id => { document.getElementById(id).innerHTML = tbl(H.notable.map(p =>
              "<tr><td>" + nm(p.pid, p.name) + "</td><td>" + esc(p.title) + ", " + esc(p.inst) + "</td><td>" + esc(p.place) +
              "</td><td>" + yrs(p) + "</td></tr>").join(""), ["Person", "Role", "Place", "Years"]); } }
        ]; } },
    { id: "ao", name: "Private practice", report: "AO",
      panels: F => { const H = F.aoField; return [
        { key: "cmp", head: "Practitioners were honoured more, but not promoted more",
          caption: "Of " + H.pp + " people in private practice (" + Math.round(100 * H.pp / 327) + "% of the cohort) and the " + H.rest +
            " who were not: practitioners more often became APA Fellows, board certified and tied to psychoanalysis, but no more often full professors or heads.",
          note: "Under each pair: whether the difference holds (Fisher’s exact test, corrected for testing seven measures; hover for q). Of the practitioners, " + H.dated +
            " have a dated start; the typical one began " + H.median_years_after_md + " years after the M.D.",
          draw: id => pairedBars(id, H.rows.map(r => ({ label: r.label, a: r.pp, b: r.rest, q: r.q })),
            ["In private practice", "Not in private practice"]) }
      ]; } },
    { id: "af", name: "Psychoanalysis", report: "AF",
      panels: F => { const H = F.afField, per = H.by_period; return [
        { key: "when", head: "Psychoanalysis came after Hopkins",
          caption: H.ties + " people (" + Math.round(100 * H.ties / 327) + "% of the cohort) had a psychoanalytic tie; each dot is one, at the year of the first, " +
            "in the row of the institute where they trained. The typical first tie came " + H.gap + " years after leaving Hopkins.",
          note: "A tie is any entry on the master’s Psychoanalytic Affiliations sheet (the master’s own flag marks only " + H.flag + " of the " + H.ties +
            "). " + H.inst_training + " trained at an institute; " + H.analyses + " record a personal analysis. Someone who trained at two of the four " +
            "leading institutes sits in the row of the earlier. " + H.dots.filter(d => !d.year).length + " people with no dated tie are not drawn. " +
            "By period with Meyer: " + per["1908-19"].join(" of ") + " (1908–19), " + per["1920-29"].join(" of ") + " (1920–29), " +
            per["1930-41"].join(" of ") + " (1930–41).",
          draw: id => drawTieDots(id, H) },
        { key: "cmp", head: "Analysts went into private practice",
          caption: "Those with a psychoanalytic tie against the " + H.rest + " without: far more often in private practice; somewhat more often women " +
            "and less often heads, but those two are only suggestive.",
          note: "Under each pair: whether the difference holds (Fisher’s exact test, corrected for six comparisons; hover for q).",
          draw: id => pairedBars(id, H.cmp.map(r => ({ label: r.label, a: r.ties, b: r.rest, q: r.q })),
            ["A psychoanalytic tie", "No tie"]) }
      ]; } },
    { id: "w", name: "Child guidance, mental hygiene and community clinics", report: "W", layer: "child-guidance", headNote: "head-level post",
      genderFirst: true,
      gender: F => { const H = F.wField, short = { "Child guidance and children's services": "Child guidance", "Mental hygiene organisations": "Mental hygiene organisations",
          "Community and regional clinics": "Community clinics", "College and university mental health": "College mental health" };
        const rows = H.strands.filter(s => s.women[1] && s.men[1]).map(s => ({ label: short[s.name], women: s.women, men: s.men, of: "of their posts", p: s.p }));
        const mh = H.strands[1]; return { head: mh.p < 0.05 ? "Women led child guidance as often as men, but not mental hygiene" :
          "Women led child guidance as often as men; men held most mental hygiene headships, but the gap is not a clear one", rows,
          caption: H.people + " people (" + Math.round(100 * H.people / 327) + "% of the cohort) held " + H.posts + " posts in these fields, " + H.head_posts +
            " of them head-level. Bars: the share of women’s and of men’s posts that were head-level, strand by strand.",
          note: "Clear differences (Fisher’s exact test, hover for p) in " + rows.filter(r => r.p < 0.05).map(r => r.label.toLowerCase()).join(" and ") +
            "; none in " + rows.filter(r => r.p >= 0.05).map(r => r.label.toLowerCase()).join(" or ") + ". Women were more often in these fields at all: " +
            H.women_in[0] + " of " + H.women_in[1] + " women against " + H.men_in[0] + " of " + H.men_in[1] + " men, also a clear difference" +
            ". Social and welfare agencies (" + H.strands[4].posts + " posts, all men’s) are left out." }; },
      places: F => ({ head: "The leading clinics and societies", list: F.wField.inst_posts, layer: F.wLayer, min: 5, unit: "posts", xTitle: "Posts",
        caption: "Institutions with five or more of the " + F.wField.posts + " posts; click a bar to list the people.",
        mapLine: L => "All " + L.items.length + " institutions, with the " + L.items.filter(i => i.heads.length).length +
          " where a cohort member held a head-level post ringed in gold." }),
      panels: F => { const H = F.wField; return [
        { key: "decades", head: "Most posts began in the 1930s and 1940s",
          caption: "Posts by the decade they began, all strands together.",
          note: "Undated posts are left out.",
          draw: id => Plotly.newPlot(id, [{ type: "bar", x: H.decades.map(d => d[0] + "s"), y: H.decades.map(d => d[1]), marker: { color: P.NAVY },
            text: H.decades.map(d => String(d[1])), textposition: "outside", cliponaxis: false, textfont: { size: 13, color: P.INK },
            hovertemplate: "<b>%{x}</b><br>%{y} posts began<extra></extra>" }], Object.assign({}, P.LAYOUT_BASE, {
            height: 300, bargap: 0.35, margin: { t: 30, r: 20, b: 40, l: 50 },
            xaxis: { fixedrange: true }, yaxis: { gridcolor: P.GRID, fixedrange: true, rangemode: "tozero", title: { text: "Posts", font: { size: 12 } } } }), P.CONFIG) }
      ]; } },
    { id: "x", name: "State hospitals", report: "X", layer: "state-hospitals", headNote: "superintendent",
      places: F => ({ head: "Maryland led", list: F.xField.inst_posts, layer: F.xLayer, min: 10, unit: "posts", xTitle: "Posts from arrival",
        caption: "Hospitals with ten or more of the " + F.xField.posts_fa + " posts held after arriving at Hopkins (" + F.xField.maryland +
          " of them in Maryland); click a bar to list the people.",
        mapLine: L => "All " + L.items.length + " hospitals and institutions, with the " + L.items.filter(i => i.heads.length).length +
          " a cohort member ran as superintendent ringed in gold." }),
      panels: F => { const H = F.xField; return [
        { key: "share", head: "State hospitals offered more headships",
          caption: "Share of posts held after arriving at Hopkins that were head-level: " + Math.round(100 * H.head_fa / H.posts_fa) + "% in state hospitals, " +
            Math.round(100 * H.other_head / H.other_posts) + "% in all other kinds of work, a clear difference.",
          note: H.people_any + " people held a state-hospital post at some time, " + H.people_fa + " after arriving at Hopkins. State hospitals here include " +
            "institutions for mental deficiency, epilepsy, tuberculosis and old age. The difference holds on Fisher’s exact test (hover for p).",
          draw: id => Plotly.newPlot(id, [{ type: "bar", orientation: "h", y: ["State-hospital posts", "All other work"].reverse(),
            x: [100 * H.other_head / H.other_posts, 100 * H.head_fa / H.posts_fa], marker: { color: [MD.palette.NONE_COLOUR, P.NAVY] },
            text: [Math.round(100 * H.other_head / H.other_posts) + "%  (" + H.other_head + " of " + H.other_posts + ")",
                   Math.round(100 * H.head_fa / H.posts_fa) + "%  (" + H.head_fa + " of " + H.posts_fa + ")"],
            textposition: "outside", cliponaxis: false, textfont: { size: 13, color: P.INK },
            hovertemplate: "%{y}: %{x:.1f}% head-level<br>Fisher’s exact test, p " + fmtP(H.p_head) + "<extra></extra>" }],
            Object.assign({}, P.LAYOUT_BASE, { height: 200, bargap: 0.4, margin: { t: 10, r: 120, b: 40, l: 160 },
              xaxis: { range: [0, 50], ticksuffix: "%", gridcolor: P.GRID, fixedrange: true }, yaxis: { fixedrange: true, tickfont: { size: 13 } } }), P.CONFIG) },
        { key: "sups", head: "Eighteen ran whole institutions",
          caption: "Each dot is a superintendency taken up after arriving at Hopkins, at the year it began; one row per person. Hover for the institution; click to open Career Paths.",
          note: "Superintendent: a head-level post over the whole institution, not a clinical director, chief psychiatrist, physician-in-charge, supervisor, " +
            "assistant, associate, deputy or acting post. Vera Mather was the only woman. " + H.head_only + " more held other head-level posts in state hospitals.",
          draw: id => { const S = H.superintendencies, ppl = [...new Set(S.slice().sort((a, b) => a.start - b.start).map(s => s.name))];
            Plotly.newPlot(id, [{ type: "scatter", mode: "markers", x: S.map(s => s.start), y: S.map(s => s.name),
              marker: { size: 11, color: P.NAVY }, customdata: S.map(s => s.pid),
              text: S.map(s => "<b>" + s.name + "</b><br>" + s.institution + ", " + s.start + (s.country !== "United States" ? "<br>" + s.country : "")),
              hoverinfo: "text" }], Object.assign({}, P.LAYOUT_BASE, {
              height: 70 + 22 * ppl.length, margin: { t: 10, r: 20, b: 40, l: 230 }, hovermode: "closest",
              xaxis: { dtick: 10, gridcolor: P.GRID, fixedrange: true },
              yaxis: { type: "category", categoryorder: "array", categoryarray: ppl.slice().reverse(), fixedrange: true, tickfont: { size: 11 }, showgrid: true, gridcolor: P.GRID }
            }), P.CONFIG).then(gd => gd.on("plotly_click", ev => { if (ev.points[0].customdata) location.hash = "#paths/" + ev.points[0].customdata; })); } }
      ]; } }
  ];

  // Report AF: one dot per person at the year of their first psychoanalytic tie, in the row of their institute.
  function drawTieDots(id, H) {
    const order = H.rows_order, seen = new Map(), off = k => [0, 0.17, -0.17, 0.34, -0.34][k % 5];
    const pts = H.dots.filter(d => d.year).map(d => { const key = d.row + d.year, k = seen.get(key) || 0; seen.set(key, k + 1);
      return { d, y: order.length - 1 - order.indexOf(d.row) + off(k) }; });
    const short = { "New York Psychoanalytic Institute": "New York Psychoanalytic", "Washington-Baltimore Psychoanalytic Institute": "Washington-Baltimore",
      "Chicago Institute for Psychoanalysis": "Chicago Institute", "William Alanson White Institute of Psychiatry": "William Alanson White" };
    Plotly.newPlot(id, [{ type: "scatter", mode: "markers", x: pts.map(p => p.d.year), y: pts.map(p => p.y),
      marker: { size: 10, color: P.NAVY, opacity: 0.85, line: { color: "#fff", width: 1 } },
      text: pts.map(p => "<b>" + p.d.name + "</b><br>First tie " + p.d.year + (p.d.trained.length ? "<br>Trained: " + p.d.trained.join("; ") : "")),
      hoverinfo: "text", customdata: pts.map(p => p.d.pid) }], Object.assign({}, P.LAYOUT_BASE, {
      height: 380, margin: { t: 10, r: 20, b: 40, l: 190 }, hovermode: "closest",
      xaxis: { dtick: 10, gridcolor: P.GRID, fixedrange: true },
      yaxis: { tickvals: order.map((_, i) => order.length - 1 - i), ticktext: order.map(o => short[o] || o), range: [-0.6, order.length - 0.4],
        fixedrange: true, showgrid: false, zeroline: false, tickfont: { size: 12 } }
    }), P.CONFIG).then(gd => gd.on("plotly_click", ev => { location.hash = "#paths/" + ev.points[0].customdata; }));
  }

  // Two groups side by side on several measures; shares from counts. Under each pair, in words: solid (q < 0.05) in full
  // colour, suggestive (q < 0.10) lighter, no clear difference lightest; the q value itself only in the hover.
  function pairedBars(id, rows, names, colours, opts) {
    colours = colours || [P.NAVY, MD.palette.NONE_COLOUR];
    opts = opts || {};
    if (opts.plainP) rows = rows.map(r => Object.assign({}, r, { q: r.p < 0.05 ? r.p : Math.max(r.p, 0.1) }));   // a single test: solid or not, no "suggestive"
    const sh = a => 100 * a[0] / a[1],
      qtxt = q => q < 0.05 ? "a solid difference" : q < 0.10 ? "suggestive only" : "no clear difference";
    const x = rows.map(r => r.label + "<br><span style='font-size:11px;color:#6b665c'>" + qtxt(r.q) + "</span>");
    const bar = (k, i) => ({ type: "bar", name: names[i], x, y: rows.map(r => sh(r[k])),
      marker: { color: colours[i], opacity: rows.map(r => r.q < 0.05 ? 1 : r.q < 0.10 ? 0.7 : 0.45) },
      text: rows.map(r => Math.round(sh(r[k])) + "%<br><span style='font-size:10px'>" + r[k][0] + " of " + r[k][1] + "</span>"),
      textposition: "outside", cliponaxis: false, textfont: { size: 13, color: P.INK },
      customdata: rows.map(r => { const v = opts.plainP ? r.p : r.q, k = opts.plainP ? "p" : "q"; return v < 0.001 ? k + " < 0.001" : k + " = " + v.toFixed(3); }),
      hovertemplate: "<b>" + names[i] + "</b><br>%{y:.1f}%<br>%{customdata}<extra></extra>" });
    return Plotly.newPlot(id, [bar("a", 0), bar("b", 1)], Object.assign({}, P.LAYOUT_BASE, {
      height: 380, barmode: "group", bargap: 0.35, margin: { t: 50, r: 20, b: 70, l: 50 },
      legend: { orientation: "h", x: 0, y: 1.16, font: { size: 12 } },
      xaxis: { fixedrange: true, tickfont: { size: 12 } },
      yaxis: { range: [0, 100], ticksuffix: "%", gridcolor: P.GRID, fixedrange: true }
    }), P.CONFIG);
  }

  // One row per person, one segment per post (a dot where the post has no end year); head-level posts in gold.
  function drawLanes(id, lanes) {
    const seg = head => { const x = [], y = [], t = [];
      lanes.forEach(l => l.posts.filter(p => p.head === head && p.end !== null && p.end > p.start).forEach(p => {
        const tip = "<b>" + l.name + "</b><br>" + p.title + ", " + p.inst + "<br>" + p.start + "–" + p.end;
        x.push(p.start, p.end, null); y.push(l.name, l.name, null); t.push(tip, tip, null); }));
      return { x, y, t }; };
    const dot = head => { const x = [], y = [], t = [];
      lanes.forEach(l => l.posts.filter(p => p.head === head && !(p.end !== null && p.end > p.start)).forEach(p => {
        x.push(p.start); y.push(l.name); t.push("<b>" + l.name + "</b><br>" + p.title + ", " + p.inst + "<br>" + p.start + (p.end ? "" : ", no end year")); }));
      return { x, y, t }; };
    const tr = [];
    [false, true].forEach(head => { const c = head ? P.GOLD : P.NAVY, sg = seg(head), dt = dot(head);
      tr.push({ type: "scatter", mode: "lines", x: sg.x, y: sg.y, text: sg.t, hoverinfo: "text", line: { color: c, width: 7 }, showlegend: false, connectgaps: false });
      tr.push({ type: "scatter", mode: "markers", x: dt.x, y: dt.y, text: dt.t, hoverinfo: "text", marker: { color: c, size: 8 }, showlegend: false }); });
    Plotly.newPlot(id, tr, Object.assign({}, P.LAYOUT_BASE, {
      height: 70 + 17 * lanes.length, margin: { t: 10, r: 20, b: 40, l: 190 }, hovermode: "closest",
      xaxis: { dtick: 10, gridcolor: P.GRID, fixedrange: true, side: "bottom",
        range: (ps => [Math.min(...ps.map(p => p.start)) - 3, Math.max(...ps.map(p => p.end || p.start)) + 2])(lanes.flatMap(l => l.posts)) },
      yaxis: { type: "category", categoryorder: "array", categoryarray: lanes.map(l => l.name).reverse(), fixedrange: true,
        tickfont: { size: 11 }, automargin: true, showgrid: false }
    }), P.CONFIG);
  }

  function drawFields(F) {
    const pick = document.getElementById("fl-pick");
    pick.innerHTML = FIELDS.map(f => '<option value="' + f.id + '">' + esc(f.name) + "</option>").join("");
    pick.addEventListener("change", () => drawField(F, FIELDS.find(f => f.id === pick.value)));
    drawField(F, FIELDS[0]);
  }

  function drawField(F, fd) {
    document.getElementById("fl-report").textContent = "Report " + fd.report;
    document.getElementById("fl-card-holding").hidden = !fd.holding;
    document.getElementById("fl-card-places").hidden = !fd.places;
    if (fd.holding) drawHolding(fd.holding(F));
    if (fd.places) drawPlaces(F, fd);
    drawFieldGender(F, fd);
    const gc = document.getElementById("fl-card-gender"), pc = document.getElementById("fl-card-places");
    pc.parentNode.insertBefore(gc, fd.genderFirst ? pc : pc.nextSibling);
    drawExtra(F, fd);
    requestAnimationFrame(() => P.resizeIn(document.getElementById("fd-fields")));
  }

  // Panel 1: people holding a post in the field, every 5 years (the report's own steps). The first line is the field's.
  function drawHolding(h) {
    const keep = h.years.map((y, i) => y >= h.from && y <= h.to ? i : -1).filter(i => i >= 0);
    document.getElementById("fl-h-holding").textContent = h.head;
    Plotly.newPlot("ch-fl-holding", h.lines.slice().reverse().map((ln, j, arr) => {
      const main = j === arr.length - 1;
      return { type: "scatter", mode: "lines+markers+text", name: ln.name, showlegend: h.lines.length > 1,
        x: keep.map(i => h.years[i]), y: keep.map(i => ln.values[i]),
        line: { color: ln.colour, width: main ? 3 : 2 }, marker: { size: 7, color: ln.colour },
        text: main ? keep.map(i => ln.values[i]) : [], textposition: "top center", textfont: { size: 12, color: ln.colour }, cliponaxis: false,
        hovertemplate: "<b>%{x}</b><br>%{y} people held " + ln.name.toLowerCase() + "<extra></extra>" };
    }), Object.assign({}, P.LAYOUT_BASE, {
      height: 360, margin: { t: 40, r: 20, b: 44, l: 50 }, hovermode: "closest",
      legend: { orientation: "h", x: 0, y: 1.14, font: { size: 12 }, traceorder: "reversed" },
      xaxis: { dtick: 5, gridcolor: P.GRID, fixedrange: true },
      yaxis: { rangemode: "tozero", gridcolor: P.GRID, fixedrange: true, title: { text: "People holding a post", font: { size: 12 } } }
    }), P.CONFIG);
    document.getElementById("cap-fl-holding").textContent = h.caption;
    document.getElementById("note-fl-holding").textContent = h.note;
  }

  function drawPlaces(F, fd) {
    // Panel 2: the leading places (the report's own ranking, the unknown place left out; its list runs below the cut, so no tie is
    // dropped), with the people behind each bar.
    const pl = fd.places(F), byName = new Map(pl.layer.items.concat(pl.layer.not_mapped || []).map(i => [i.name, i]));
    const top = pl.list.filter(([n, c]) => n !== "Unknown" && c >= pl.min);
    document.getElementById("fl-h-places").textContent = pl.head;
    const list = name => {
      const it = byName.get(name); if (!it) return;
      const heads = new Set(it.heads.map(x => x.pid)), lbl = "the " + it.people.length + " at " + name;
      nameList(document.getElementById("fl-names"), "The " + it.people.length + " at " + name,
        it.people.map(p => ({ pid: p.pid, name: p.name + (heads.has(p.pid) ? " (" + fd.headNote + ")" : "") })), lbl + " (Report " + fd.report + ")");
    };
    P.topBars("ch-fl-places", top.map(([n, c]) => ({ label: P.wrapLabel(n, 36), value: c,
      detail: (byName.get(n) || { place: "" }).place + "<br><i>click to list the people</i>" })),
      { unit: pl.unit || "cohort members", xTitle: pl.xTitle || "Cohort members", height: 90 + 32 * top.length, marginL: 260, marginR: 30 })
      .then(gd => { gd.removeAllListeners && gd.removeAllListeners("plotly_click"); gd.on("plotly_click", ev => list(top[ev.points[0].pointIndex][0])); });
    document.getElementById("cap-fl-places").textContent = pl.caption;
    list(top[0][0]);
    document.getElementById("fl-map-line").textContent = pl.mapLine(pl.layer);
    document.getElementById("fl-map-btn").setAttribute("href", "#places/" + fd.layer);
  }

  // Panel 3 (where the report has it): women and men, side by side, shares from counts.
  function drawFieldGender(F, fd) {
    const card = document.getElementById("fl-card-gender");
    card.hidden = !fd.gender;
    if (fd.gender) {
      const g = fd.gender(F), SX = S.SEX_COLOURS, sh = a => 100 * a[0] / a[1];
      const bar = (k, name) => ({ type: "bar", name, x: g.rows.map(r => r.label), y: g.rows.map(r => sh(r[k])), marker: { color: SX[k] },
        text: g.rows.map(r => Math.round(sh(r[k])) + "%<br><span style='font-size:10px'>" + r[k][0] + " of " + r[k][1] + "</span>"),
        textposition: "outside", cliponaxis: false, textfont: { size: 13, color: P.INK },
        customdata: g.rows.map(r => r.of + (r.p != null ? "<br>Fisher’s exact test, p " + fmtP(r.p) : "")),
        hovertemplate: "<b>" + name + "</b>, %{x}<br>%{y:.1f}% %{customdata}<extra></extra>" });
      document.getElementById("fl-h-gender").textContent = g.head;
      Plotly.newPlot("ch-fl-gender", [bar("women", "Women"), bar("men", "Men")], Object.assign({}, P.LAYOUT_BASE, {
        height: 340, barmode: "group", bargap: g.rows.length === 1 ? 0.7 : 0.4, margin: { t: 50, r: 20, b: 60, l: 50 },
        legend: { orientation: "h", x: 0, y: 1.18, font: { size: 12 } },
        xaxis: { fixedrange: true, tickfont: { size: 13 } },
        yaxis: { range: [0, 100], ticksuffix: "%", gridcolor: P.GRID, fixedrange: true }
      }), P.CONFIG);
      document.getElementById("cap-fl-gender").textContent = g.caption;
      document.getElementById("note-fl-gender").textContent = g.note || g.rows.map(r => r.label + ": share " + r.of).join("; ") + ".";
    }
  }

  // Further panels a field brings (its report's own views): each { key, head, caption, note, draw(frameId, card) }.
  function drawExtra(F, fd) {
    const stack = document.querySelector("#fd-fields .chart-stack");
    stack.querySelectorAll(".fl-extra").forEach(n => { n.querySelectorAll(".js-plotly-plot").forEach(g => Plotly.purge(g)); n.remove(); });
    buildCards(stack, fd.panels ? fd.panels(F) : [], "fl-extra", "ch-fl-x-");
  }

  // Cards built from panels: { key, head, caption, note, frameClass, draw(frameId, card) }. Used by the field page and
  // by every panel view (the later views, js/findings-views.js).
  function buildCards(stack, panels, cls, prefix) {
    panels.forEach(pn => {
      const card = document.createElement("div"), id = prefix + pn.key;
      card.className = "chart-card " + cls;
      card.innerHTML = '<h3></h3><p class="chart-caption"></p><div class="' + (pn.frameClass || "chart-frame") + '" id="' + id + '"></div><p class="chart-footnote"></p>';
      card.querySelector("h3").textContent = pn.head;
      card.querySelector(".chart-caption").textContent = pn.caption || "";
      card.querySelector(".chart-footnote").textContent = pn.note || "";
      if (pn.link) {
        const a = document.createElement("p"); a.className = "fd-map-link";
        a.innerHTML = '<a class="btn btn-primary"></a>'; a.firstChild.href = pn.link.href; a.firstChild.textContent = pn.link.text;
        card.appendChild(a);
      }
      stack.appendChild(card);
      pn.draw(id, card);
    });
  }

  MCT.registerTab("findings", init);
})(window);
