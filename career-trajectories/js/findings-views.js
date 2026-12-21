/* findings-views.js: the later Findings views, each built from panels (statistical_reports/FINDINGS_LAYER_PLAN.md,
   "The views"). Each view is added to the contents page with MCT.FD.addView(view, files); js/findings.js makes its
   page and draws its panels the first time it opens. Every figure comes from data/findings/<X>_*.json, written and
   checked by scripts/build_findings.py; this file only rounds shares for labels.
   Panels: { key, head, caption, note, link: {href, text}, frameClass, draw(frameId, card) }. */
(function (window) {
  "use strict";
  const MCT = window.MCT, P = MD.plot, FD = MCT.FD;
  const esc = FD.esc, pct = (a, n) => Math.round(100 * a / n), STEPS = MD.palette.SERIES.steps, GOLD = MD.palette.SERIES.gold;
  const LAYOUT = o => Object.assign({}, P.LAYOUT_BASE, o);
  const PERIOD_LABEL = { "1908-19": "1908–19", "1920-29": "1920–29", "1930-41": "1930–41" };

  // Shared small recipes.
  // Stacked bars over categories (x), one series per segment: [{name, values, colour}].
  function stacked(id, x, segs, o) {
    o = o || {};
    return Plotly.newPlot(id, segs.map(s => ({ type: "bar", name: s.name, x, y: s.values, marker: { color: s.colour },
      hovertemplate: "<b>" + esc(s.name) + "</b><br>%{x}: %{y}<extra></extra>" })), LAYOUT({
      height: o.height || 320, barmode: "stack", bargap: 0.3, margin: { t: 40, r: 20, b: 40, l: 50 },
      legend: { orientation: "h", x: 0, y: 1.15, font: { size: 12 } },
      xaxis: { fixedrange: true, type: "category" }, yaxis: { gridcolor: P.GRID, fixedrange: true, title: { text: o.yTitle || "", font: { size: 12 } } } }), P.CONFIG);
  }
  // Horizontal stacked bars, rows top first: segs [{name, values, colour}].
  function hstacked(id, rows, segs, o) {
    o = o || {};
    return Plotly.newPlot(id, segs.map(s => ({ type: "bar", orientation: "h", name: s.name, y: rows, x: s.values, marker: { color: s.colour },
      hovertemplate: "<b>%{y}</b><br>" + esc(s.name) + ": %{x}<extra></extra>" })), LAYOUT({
      height: o.height || 110 + 46 * rows.length, barmode: "stack", bargap: 0.3, margin: { t: 50, r: 30, b: 50, l: o.marginL || 260 },
      legend: { orientation: "h", x: 0, y: 1.02, yanchor: "bottom", traceorder: "normal", font: { size: 12 } },
      xaxis: { gridcolor: P.GRID, fixedrange: true, title: { text: "<br>" + (o.xTitle || ""), font: { size: 12 } } },
      yaxis: { autorange: "reversed", fixedrange: true, automargin: true } }), P.CONFIG);
  }
  // A name list in its own frame (opens Career Paths or the People tab, as everywhere else).
  const names = (title, ppl, label) => id => FD.nameList(document.getElementById(id), title, ppl, label);

  // ================================ Training and funding (Z, AA, P) ================================
  FD.addView({
    id: "training", name: "Training and funding", report: "Reports Z, AA, P",
    line: "Most qualified at American schools; a growing share came from Europe, and those who studied there rose further.",
    panels: F => {
      const Z = F.zTraining, A = F.aaTraining, Pf = F.pFunding;
      const cols = { "Johns Hopkins": STEPS[0], "Other United States": STEPS[1], "Canada": STEPS[2], "Outside North America": GOLD };
      return [
        { key: "z-where", head: "Most came from American schools; a growing share from Europe",
          caption: "Where the " + Z.with_md + " with a recorded medical qualification qualified, by period with Meyer. Johns Hopkins: " + Z.hopkins +
            " (" + pct(Z.hopkins, Z.with_md) + "%), falling from " + pct(Z.stack["Johns Hopkins"][0], Z.n[0]) + "% to " + pct(Z.stack["Johns Hopkins"][2], Z.n[2]) +
            "%; outside North America, from " + Z.stack["Outside North America"][0] + " of " + Z.n[0] + " to " + Z.stack["Outside North America"][2] + " of " + Z.n[2] + ".",
          note: "By country: " + Z.countries.slice(0, 6).map(c => c[0] + " " + c[1]).join(", ") + ". Women qualified at Hopkins more often than men (" +
            Z.women[0] + " of " + Z.women[1] + " against " + Z.men[0] + " of " + Z.men[1] + "), a clear difference. The typical gap from qualifying to the Phipps was " +
            Z.gap + " years. " + Z.no_school + " have no school recorded; not all of them were non-physicians.",
          link: { href: "#places/medical-schools", text: "See the 122 schools on the Places map →" },
          draw: id => P.percentBars(id, Z.periods.map(p => PERIOD_LABEL[p] + " (" + Z.n[Z.periods.indexOf(p)] + ")"),
            Z.cats.map(c => ({ name: c, colour: cols[c], counts: Z.stack[c] })), Z.n, { height: 260, marginL: 110 }) },
        { key: "aa-eu", head: "Queen Square drew those who went to Europe",
          caption: A.europe + " of the " + A.na + " North American graduates (" + A.canadian + " of them Canadian) did postgraduate training in Europe. " +
            "European institutions with three or more of their posts; click a name to open Career Paths.",
          note: "Postgraduate and residency posts: " + A.posts + " in all, " + A.outside + " outside Hopkins, held by " + A.people + " people. By period with Meyer: " +
            A.by_period.map((x, i) => x[0] + " of " + x[1] + " (" + ["1908–19", "1920–29", "1930–41"][i] + ")").join(", ") + ". Posts at an unrecorded institution are not ranked.",
          frameClass: "fd-peaks",
          draw: id => { const el = document.getElementById(id), top = A.eu_inst.filter(x => x[1] >= 3);
            el.innerHTML = '<div class="chart-frame" id="' + id + '-b"></div><div class="fd-names" id="' + id + '-n"></div>';
            P.topBars(id + "-b", top.map(([n, c]) => ({ label: P.wrapLabel(n, 34), value: c, highlight: false })),
              { unit: "posts", xTitle: "Posts", height: 90 + 34 * top.length, marginL: 250, marginR: 30 });
            FD.nameList(document.getElementById(id + "-n"), "The " + A.europe + " who trained in Europe", A.europe_people, "the " + A.europe + " who trained in Europe (Report AA)"); } },
        { key: "aa-cmp", head: "Those who trained in Europe became professors and trainers",
          caption: "North American graduates who trained in Europe against those who did not.",
          note: "Under each pair: whether the difference holds (Fisher’s exact test; hover for p).",
          draw: id => FD.pairedBars(id, A.rows.map(r => ({ label: r.label, a: r.a, b: r.b, p: r.p })), ["Trained in Europe", "Did not"], null, { plainP: true }) },
        { key: "p-funders", head: "The Rockefeller Foundation funded the most",
          caption: Pf.awards + " fellowships and scholarships went to " + Pf.people + " people, from " + Pf.funders + " funders; the six largest, then the rest together.",
          note: "Awards are minimums: only those the records name. " + Pf.timing["during Hopkins"] + " were held during the Hopkins years, " + Pf.timing["before Hopkins"] +
            " before and " + Pf.timing["after Hopkins"] + " after (" + Pf.timing.undated + " undated); " + Pf.abroad + " were held abroad, " + Pf.abroad_uk + " of them in Britain.",
          draw: id => hstacked(id, Pf.bars.map(b => P.wrapLabel(b.name + " (" + b.people + " people)", 44)),
            [{ name: "Foundation award", values: Pf.bars.map(b => b.foundation), colour: P.NAVY },
             { name: "Institutional fellowship", values: Pf.bars.map(b => b.institutional), colour: STEPS[1] }], { xTitle: "Awards", marginL: 300 }) },
        { key: "p-when", head: "Most awards began in the 1920s and 1930s",
          caption: "Awards by the decade they began, foundation awards and institutional fellowships.",
          note: "Undated awards are left out.",
          draw: id => stacked(id, Pf.decades.map(d => d[0] + "s"),
            [{ name: "Foundation award", values: Pf.decades.map(d => d[1]), colour: P.NAVY },
             { name: "Institutional fellowship", values: Pf.decades.map(d => d[2]), colour: STEPS[1] }], { yTitle: "Awards" }) },
        { key: "p-cmp", head: "Foundation fellows became full professors more often",
          caption: "The " + Pf.foundation_people + " who held a foundation award against everyone else.",
          note: "Under each pair: whether the difference holds (Fisher’s exact test; hover for p). Only the professorship differs.",
          draw: id => FD.pairedBars(id, Pf.rows.map(r => ({ label: r.label, a: r.a, b: r.b, p: r.p })), ["A foundation award", "None"], null, { plainP: true }) }
      ];
    }
  }, { zTraining: "Z_training.json", aaTraining: "AA_training.json", pFunding: "P_funding.json" });
  // A plain reading table in a card (class md-table, wrapping, from css/overrides.css .pv-card rules).
  function table(id, heads, rows) {
    document.getElementById(id).innerHTML = '<table class="md-table"><thead><tr>' + heads.map(h => "<th>" + esc(h) + "</th>").join("") +
      "</tr></thead><tbody>" + rows.map(r => "<tr>" + r.map(c => "<td>" + c + "</td>").join("") + "</tr>").join("") + "</tbody></table>";
  }
  const person = (pid, name) => pid ? '<a href="#paths/' + pid + '">' + esc(name) + "</a>" : esc(name);
  // Women and men side by side on several measures (house colours; words under each pair, q in the hover).
  const SX = MCT.STYLE.SEX_COLOURS;
  const womenMen = (id, rows, opts) => FD.pairedBars(id, rows.map(r => ({ label: r.label, a: r.women, b: r.men, q: r.q, p: r.p })), ["Women", "Men"], [SX.women, SX.men], opts);
  // One dot per person along x, one row per group, the median marked.
  function dotRows(id, groups, o) {
    const tr = [];
    groups.forEach((g, gi) => {
      const seen = {};
      tr.push({ type: "scatter", mode: "markers", showlegend: false, x: g.dots.map(d => d.x),
        y: g.dots.map(d => { const k = Math.round(o.bin ? o.bin(d.x) : d.x); seen[k] = (seen[k] || 0) + 1; return gi + ((seen[k] - 1) % 5 - 2) * 0.09; }),
        marker: { size: 7, color: P.NAVY, opacity: 0.6 }, text: g.dots.map(d => d.text), hoverinfo: "text", customdata: g.dots.map(d => d.pid) });
      tr.push({ type: "scatter", mode: "lines", showlegend: false, x: [g.median, g.median], y: [gi - 0.36, gi + 0.36], line: { color: GOLD, width: 4 },
        hovertemplate: "Median " + g.median + "<extra></extra>" });
    });
    return Plotly.newPlot(id, tr, LAYOUT({ height: o.height || 120 + 70 * groups.length, margin: { t: 10, r: 20, b: 50, l: 120 }, hovermode: "closest",
      xaxis: Object.assign({ gridcolor: P.GRID, fixedrange: true, rangemode: "tozero", title: { text: o.xTitle || "", font: { size: 12 } } }, o.xaxis || {}),
      yaxis: { tickvals: groups.map((_, i) => i), ticktext: groups.map(g => g.label), range: [-0.6, groups.length - 0.4], autorange: false,
        fixedrange: true, showgrid: false, zeroline: false } }), P.CONFIG)
      .then(gd => gd.on("plotly_click", ev => { const c = ev.points[0].customdata; if (c) location.hash = "#paths/" + c; }));
  }

  // ================================ Credentials and specialisms (L, K, AB) ================================
  FD.addView({
    id: "credentials", name: "Credentials and specialisms", report: "Reports L, K, AB",
    line: "Board certification rose; women held the entry credentials as often as men and fell away at the honours.",
    panels: F => {
      const L = F.lCred, K = F.kCred, AB = F.abCred;
      const short = { "General psychiatry and psychotherapy": "General psychiatry", "Neurology and neuroscience": "Neurology",
        "Mental hygiene, social and forensic psychiatry": "Mental hygiene, forensic", "Child psychiatry": "Child psychiatry", "Psychoanalysis": "Psychoanalysis",
        "Psychosomatic and general medicine": "Psychosomatic", "Administration, teaching and research": "Administration, teaching",
        "Psychobiology": "Psychobiology", "Psychology, genetics and other research fields": "Psychology, other", "Physical treatments": "Physical treatments" };
      return [
        { key: "l-ladder", head: "Women fell away at the honours",
          caption: "From the licence to a society presidency: the share of women and of men who held each credential. Women were licensed and joined the APA as often as men; " +
            "fewer were board certified or Fellows, and none was a society president.",
          note: "Board certified here is the Totals count (" + L.counts["Board certified"] + "); the specialism panel below counts named American boards. " +
            "Under each pair: whether the difference holds (Fisher’s exact test, corrected for eight comparisons; hover for q). A missing credential is not proof it was never held.",
          draw: id => womenMen(id, L.ladder) },
        { key: "l-period", head: "Certification rose as presidencies fell",
          caption: "By period with Meyer: the share board certified rose about " + L.trend_board.toFixed(1) + " points a decade; the share who held a society presidency fell about " +
            Math.abs(L.trend_pres).toFixed(1) + " points a decade. Both are solid trends.",
          draw: id => { const bp = L.by_period, x = L.periods.map(p => PERIOD_LABEL[p]);
            const ln = (k, name, colour) => ({ type: "scatter", mode: "lines+markers+text", name, x, y: L.periods.map(p => 100 * bp[k][p][0] / bp[k][p][1]),
              line: { color: colour, width: 3 }, marker: { size: 8, color: colour }, text: L.periods.map(p => pct(bp[k][p][0], bp[k][p][1]) + "%"),
              textposition: "top center", cliponaxis: false, textfont: { size: 12, color: colour },
              customdata: L.periods.map(p => bp[k][p][0] + " of " + bp[k][p][1]), hovertemplate: "<b>" + name + "</b>, %{x}<br>%{customdata}<extra></extra>" });
            Plotly.newPlot(id, [ln("Board certified", "Board certified", P.NAVY), ln("Society presidency", "Society presidency", MD.palette.SERIES.goldLine)],
              LAYOUT({ height: 320, margin: { t: 40, r: 30, b: 40, l: 50 }, legend: { orientation: "h", x: 0, y: 1.15 },
                xaxis: { fixedrange: true, type: "category" }, yaxis: { range: [0, 70], ticksuffix: "%", gridcolor: P.GRID, fixedrange: true } }), P.CONFIG); } },
        { key: "l-years", head: "Later arrivals were certified sooner",
          caption: "Years from the M.D. to board certification, one dot per person, by period with Meyer; the gold bar is the median (" +
            L.board_medians.join(", ") + " years). Click a dot to open Career Paths.",
          note: "A solid trend (Spearman’s rho −0.69). The early arrivals were certified late in their careers.",
          draw: id => dotRows(id, L.periods.map((p, i) => ({ label: PERIOD_LABEL[p], median: L.board_medians[i],
            dots: L.board_years.filter(d => d.period === p).map(d => ({ x: d.years, pid: d.pid, text: "<b>" + d.name + "</b><br>" + d.years + " years" })) })),
            { xTitle: "Years from M.D. to board certification" }) },
        { key: "l-pres", head: "Six presidents of the American Psychiatric Association", frameClass: "md-table-wrap",
          caption: "Cohort members who presided over the APA, in order.",
          note: L.counts["Society presidency"] + " held the presidency of some professional society.",
          draw: id => table(id, ["Person", "Term"], L.presidents.map(x => [person(x.pid, x.name), x.from + "–" + x.to])) },
        { key: "k-fields", head: "Women described themselves as child psychiatrists, men as neurologists",
          caption: "Specialisms as recorded in directories (self-descriptions, not proof of practice), grouped into ten fields: the share of the " + K.women_n +
            " women and the " + K.men_n + " men with a specialism recorded who named each field. Someone can count in several.",
          note: "Under each pair: whether the difference holds (Fisher’s exact test, corrected for ten comparisons; hover for q). Only child psychiatry and neurology differ.",
          draw: id => womenMen(id, K.fields.map(f => ({ label: P.wrapLabel(short[f.field], 14), women: f.women, men: f.men, q: f.q }))) },
        { key: "k-boards", head: "Board certificates by period",
          caption: K.boards + " held a certificate from an American board named on the sheet; by period with Meyer, " +
            K.period_n.map((n, i) => Object.values(K.board_stack).reduce((s, v) => s + v[i], 0) + " of " + n).join(", ") + ".",
          note: "This count (" + K.boards + ") is named American boards; the ladder above uses the Totals count (167). " + K.child_board + " also held a child-psychiatry certificate and " +
            K.admin_board + " one in mental-hospital administration. The rise in certification and the fall in the combined certificate are suggestive only.",
          draw: id => stacked(id, K.periods.map((p, i) => PERIOD_LABEL[p] + " (" + K.period_n[i] + ")"),
            K.board_kinds.map((kk, i) => ({ name: kk, values: K.board_stack[kk], colour: [P.NAVY, STEPS[1], STEPS[2]][i] })), { yTitle: "People certified" }) },
        { key: "k-psychobiology", head: "Psychobiology was a 1920s identity",
          caption: "The " + K.psychobiology.length + " who called themselves psychobiologists, Meyer’s own term; " +
            K.psychobiology.filter(x => x.period === "1920-29").length + " came in the 1920s.",
          frameClass: "fd-names", draw: id => FD.nameList(document.getElementById(id), "The " + K.psychobiology.length + " psychobiologists",
            K.psychobiology.map(x => ({ pid: x.pid, name: x.name + " (" + PERIOD_LABEL[x.period] + ")" })), "the psychobiologists (Report K)") },
        { key: "ab-where", head: "Licensed in Maryland and New York",
          caption: AB.people + " people held " + AB.licences + " licences to practise; " + AB.multi + " held two or more. The states and countries with the most licences.",
          note: "The National Board of Medical Examiners (" + AB.nbme + " certificates) is national, not a state, and is left out of the bars. In Canada " + AB.canada_people +
            " people held licences. The typical licence came the year of the M.D. This count (" + AB.people + ") is from the licence records; the ladder above counts 248 licensed (Totals).",
          draw: id => P.topBars(id, AB.places.map(([n, c]) => ({ label: n, value: c })), { unit: "licences", xTitle: "Licences", height: 90 + 26 * AB.places.length, marginL: 170, marginR: 30 }) },
        { key: "ab-multi", head: "Twenty-one licensed in more than one country", frameClass: "md-table-wrap",
          caption: "Those licensed in more than one country (the National Board and Hawaii count as the United States).",
          draw: id => table(id, ["Person", "Countries"], AB.multi_country.map(x => [person(x.pid, x.name), esc(x.countries.join(", "))])) }
      ];
    }
  }, { lCred: "L_credentials.json", kCred: "K_credentials.json", abCred: "AB_credentials.json" });
  // ================================ Moving and settling (I, T) ================================
  FD.addView({
    id: "settling", name: "Moving and settling", report: "Reports I, T",
    line: "New York and Baltimore held most of the cohort; women stayed closer to Baltimore; two-thirds settled for good.",
    panels: F => {
      const I = F.iWhere, T = F.tSettled;
      const kept = MD.palette.assign(I.groups.map(g => g.name));
      return [
        { key: "i-regions", head: "The Northeast held most; the South and West grew; abroad shrank",
          caption: "Where the " + I.people + " with a mapped post worked, as a share of all their working years in each decade (one year per person per region). " +
            "New York and New Jersey and Maryland stayed largest; Canada fell from 9% to 2%.",
          note: "Posts after arriving at Hopkins, not at Hopkins and not training. " + I.abroad + " held a post outside the United States; " + I.all_md +
            " worked only in Maryland. Working years per decade: " + I.totals.map((t, i) => I.decades[i] + " " + t.toLocaleString("en-US")).join(", ") + ".",
          draw: id => P.percentBars(id, I.decades, I.groups.map(g => ({ name: g.name, colour: kept[g.name], counts: g.years })), I.totals, { height: 330, marginL: 60 }) },
        { key: "i-women", head: "Women stayed closer to Baltimore",
          caption: "The farthest post from Baltimore, one dot per person (a log scale); the gold bar is the median: " + I.women.max.toLocaleString("en-US") +
            " km for women, " + I.men.max.toLocaleString("en-US") + " km for men. Click a dot to open Career Paths.",
          note: "A clear difference (Mann–Whitney). Summed distance between consecutive posts, an index of how far careers moved rather than distance travelled, " +
            "differs too: a median of " + I.women.moved.toLocaleString("en-US") + " km for women against " + I.men.moved.toLocaleString("en-US") +
            " km for men. Places known only by state or country sit at the capital. The typical person held " + I.medians.posts + " posts in " + I.medians.cities + " cities.",
          draw: id => dotRows(id, [["Women", true], ["Men", false]].map(([lab, w]) => { const ds = I.dots.filter(d => d.woman === w && d.max > 0);
            return { label: lab + " (" + ds.length + ")", median: (w ? I.women : I.men).max,
              dots: ds.map(d => ({ x: d.max, pid: d.pid, text: "<b>" + d.name + "</b><br>" + d.max.toLocaleString("en-US") + " km" })) }; }),
            { xTitle: "Farthest post from Baltimore (km, log scale)", xaxis: { type: "log", rangemode: "normal", dtick: 1 }, bin: x => Math.log10(x) * 20 }) },
        { key: "t-cities", head: "Most settled in New York and Baltimore",
          caption: T.settled + " of " + T.n + " (" + pct(T.settled, T.n) + "%) settled: ten years or more in their final city, a median of " + T.med_years +
            " years. The cities where most of them ended.",
          note: T.abroad + " settled outside the United States (" + T.uk + " in Britain, " + T.canada + " in Canada). A final city is where the record ends, about 1963, not a home address. " +
            "Women settled as often as men (" + T.women[0] + " of " + T.women[1] + " against " + T.men[0] + " of " + T.men[1] + ").",
          link: { href: "#places/final-cities", text: "See all 94 final cities on the Places map →" },
          draw: id => P.topBars(id, T.top_cities.map(([c, n]) => ({ label: c.replace(", United States", ""), value: n })),
            { unit: "people", xTitle: "People settled there", height: 90 + 30 * T.top_cities.length, marginL: 170, marginR: 30 }) },
        { key: "t-age", head: "Later arrivals settled younger",
          caption: "Age on reaching the final city, one dot per settled person, by period with Meyer; the gold bar is the median (" + T.age_medians.join(", ") + "). " +
            "Settled: " + T.settled_by_period.map((x, i) => x[0] + " of " + x[1] + " (" + PERIOD_LABEL[T.periods[i]] + ")").join(", ") + ".",
          draw: id => dotRows(id, T.periods.map((p, i) => ({ label: PERIOD_LABEL[p], median: T.age_medians[i],
            dots: T.ages.filter(d => d.period === p).map(d => ({ x: d.age, pid: d.pid, text: "<b>" + d.name + "</b><br>" + d.age + ", " + d.city })) })),
            { xTitle: "Age when settled" }) },
        { key: "t-tenure", head: "The longest stays were at Johns Hopkins",
          caption: "The ten longest stays at one institution, in years.",
          draw: id => P.topBars(id, T.tenure.map(t => ({ label: t.name, value: t.years, detail: t.inst })),
            { unit: "years", xTitle: "Years at one institution", height: 90 + 30 * T.tenure.length, marginL: 170, marginR: 30 }) }
      ];
    }
  }, { iWhere: "I_where.json", tSettled: "T_settled.json" });

  // ================================ Abroad and home (J, G) ================================
  FD.addView({
    id: "abroad", name: "Abroad and home", report: "Reports J, G",
    line: "The British went home and Continental Europeans stayed; Canada kept half its own.",
    panels: F => {
      const J = F.jAbroad, G = F.gCanada;
      const R = J.rows;
      return [
        { key: "j-groups", head: "The British went home; Continental Europeans stayed",
          caption: "The " + J.n + " trainees from outside the United States, by where they came from: did they settle at home, in the United States, or elsewhere?",
          note: "Main country = the country with the most working years after Hopkins. “Elsewhere” is a third country (3) or no mapped post after arriving (5). " +
            "The British and Continental Europeans differ clearly; the three periods with Meyer do not.",
          draw: id => P.percentBars(id, J.groups.map(g => g + " (" + J.by_group[g].reduce((a, b) => a + b, 0) + ")"),
            [{ name: "Went home", colour: P.NAVY, counts: J.groups.map(g => J.by_group[g][0]) },
             { name: "Stayed in the United States", colour: GOLD, counts: J.groups.map(g => J.by_group[g][1]) },
             { name: "Elsewhere", colour: MD.palette.NONE_COLOUR, counts: J.groups.map(g => J.by_group[g][2]) }],
            J.groups.map(g => J.by_group[g].reduce((a, b) => a + b, 0)), { height: 300, marginL: 250 }) },
        { key: "j-careers", head: "Those who went home founded; those who stayed practised privately",
          caption: "Seven career measures for those who went home (" + J.returners + "), those who stayed in the United States (" + J.stayers + ") and the " + J.americans +
            " Americans. Hover a dot for the count.",
          note: "Clear differences: returners founded more and went into private practice less than stayers; stayers worked in asylums and state hospitals more than Americans. " +
            "Returners’ lower APA figures reflect where they worked: the APA was American.",
          draw: id => { const grp = [["ret", "Went home", P.NAVY], ["stay", "Stayed in the US", GOLD], ["am", "Americans", "#9a988f"]];
            Plotly.newPlot(id, grp.map(([k, name, c]) => ({ type: "scatter", mode: "markers", name, y: R.map(r => r.label), x: R.map(r => 100 * r[k][0] / r[k][1]),
              marker: { size: 13, color: c, line: { color: "#fff", width: 1 } }, customdata: R.map(r => r[k][0] + " of " + r[k][1]),
              hovertemplate: "<b>%{y}</b><br>" + name + ": %{customdata} (%{x:.0f}%)<extra></extra>" })).concat([{ type: "scatter", mode: "lines", showlegend: false, hoverinfo: "skip",
                x: R.flatMap(r => [Math.min(...["ret", "stay", "am"].map(k => 100 * r[k][0] / r[k][1])), Math.max(...["ret", "stay", "am"].map(k => 100 * r[k][0] / r[k][1])), null]),
                y: R.flatMap(r => [r.label, r.label, null]), line: { color: P.GRID, width: 2 } }]).reverse(),
              LAYOUT({ height: 380, margin: { t: 40, r: 30, b: 50, l: 180 }, hovermode: "closest", legend: { orientation: "h", x: 0, y: 1.1, traceorder: "reversed" },
                xaxis: { range: [0, 100], ticksuffix: "%", gridcolor: P.GRID, fixedrange: true },
                yaxis: { autorange: "reversed", fixedrange: true, type: "category", categoryorder: "array", categoryarray: R.map(r => r.label) } }), P.CONFIG); } },
        { key: "g-carriers", head: "Who carried Meyer’s psychiatry in Canada",
          caption: "The " + G.carriers + " who worked in Canada after Meyer, from their first to their last year there; gold for those not born Canadian. " +
            "Four were the first heads of new psychiatric institutions (hover the bars).",
          note: "Records end about 1963; the bars for Cameron, Dewan, Jones and Scott run to the end of the record. Eight carriers are directory-only claimants (APA directories), " +
            "not Hopkins-recorded. Grenfell Mission service in Labrador (then Newfoundland) is not counted as Canadian.",
          link: { href: "#places/canada", text: "See the 24 Canadian places on the Places map →" },
          draw: id => { const fh = {}; G.first_heads.forEach(h => fh[h.pid] = h);
            FD.drawLanes(id, G.carriers_list.slice().sort((a, b) => a.first - b.first).map(c => ({ name: c.name, posts: [{ start: c.first, end: c.last, head: !c.canadian_origin,
              title: (fh[c.pid] ? "First head of " + fh[c.pid].institution + ", " + fh[c.pid].year + "; " : "") + c.working_years_in_canada + " working years",
              inst: c.canadian_origin ? "Canadian" : "not Canadian-born" }] }))); } },
        { key: "g-kept", head: "Canada kept eleven of its twenty-one",
          caption: "Of the " + G.origin + " trainees of Canadian origin, " + G.kept + " built careers in Canada and " + G.lost + " built them in the United States. " +
            "Two of the main builders, Farrar and Cameron, were not Canadian.",
          note: G.career_group + " cohort members had Canadian careers; " + G.group_20plus + " of them spent twenty years or more there.",
          draw: id => P.percentBars(id, ["Canadian origin (" + G.origin + ")"], [{ name: "Careers in Canada", colour: P.NAVY, counts: [G.kept] },
            { name: "Careers in the United States", colour: GOLD, counts: [G.lost] }], [G.origin], { height: 200, marginL: 170 }) }
      ];
    }
  }, { jAbroad: "J_abroad.json", gCanada: "G_canada.json" });
  // Grouped bars: x categories, one series per group [{name, values, colour, text}].
  function grouped(id, x, segs, o) {
    o = o || {};
    return Plotly.newPlot(id, segs.map(g => ({ type: "bar", name: g.name, x, y: g.values, marker: { color: g.colour },
      text: g.text || g.values.map(v => o.pct ? Math.round(v) + "%" : v), textposition: "outside", cliponaxis: false,
      customdata: g.custom || g.values, hovertemplate: "<b>" + esc(g.name) + "</b><br>%{x}: %{customdata}<extra></extra>" })), LAYOUT({
      height: o.height || 340, barmode: "group", bargap: 0.25, margin: { t: 40, r: 20, b: o.b || 50, l: 50 },
      legend: { orientation: "h", x: 0, y: 1.15, font: { size: 12 } },
      xaxis: { fixedrange: true, type: "category", tickfont: { size: 12 } },
      yaxis: { gridcolor: P.GRID, fixedrange: true, ticksuffix: o.pct ? "%" : "", title: { text: o.yTitle || "", font: { size: 12 } } } }), P.CONFIG);
  }

  // ================================ War (M) ================================
  FD.addView({
    id: "war", name: "War", report: "Report M",
    line: "Each war took a generation: the early cohort served in the First, the 1930s cohort in the Second.",
    panels: F => {
      const M = F.mWar;
      const band = (w, c) => ({ type: "rect", xref: "x", yref: "paper", x0: M.windows[w][0] - 0.5, x1: M.windows[w][1] + 0.5, y0: 0, y1: 1,
        fillcolor: P.GRID, opacity: 0.6, line: { width: 0 }, layer: "below" });
      const lab = { WWI: "First World War", WWII: "Second World War", Korea: "Korea" };
      return [
        { key: "m-years", head: "Two waves of service",
          caption: M.armed + " cohort members (" + M.armed_women + " of them women) held armed-forces posts. People in service each year; the shaded bands are the war years. " +
            "First World War " + M.wars.WWI + " (median age " + M.ages.WWI + "), Second " + M.wars.WWII + " (" + M.ages.WWII + "), Korea " + M.wars.Korea + " (" + M.ages.Korea + ").",
          note: "War service = an armed-forces post overlapping 1914–19, 1939–46 or 1950–53. " + M.undated + " undated armed-forces posts are not counted. " +
            M.both + " served in both world wars. " + M.any + " held some military-sheet post, including " + M.veterans + " in veterans’ care and " + M.civilian + " in civilian war service.",
          draw: id => Plotly.newPlot(id, [{ type: "scatter", mode: "lines", x: M.years, y: M.in_service, fill: "tozeroy", line: { color: P.NAVY, width: 2, shape: "hv" },
            fillcolor: "rgba(0,45,114,0.18)", hovertemplate: "%{x}: %{y} in the armed forces<extra></extra>" }],
            LAYOUT({ height: 320, margin: { t: 30, r: 20, b: 40, l: 50 }, shapes: ["WWI", "WWII", "Korea"].map(w => band(w)),
              annotations: ["WWI", "WWII", "Korea"].map(w => ({ x: (M.windows[w][0] + M.windows[w][1]) / 2, y: 1.06, yref: "paper", text: lab[w], showarrow: false,
                font: { size: 12, color: P.INK } })),
              xaxis: { range: [1910, 1965], dtick: 5, gridcolor: P.GRID, fixedrange: true }, yaxis: { gridcolor: P.GRID, fixedrange: true, title: { text: "People in service", font: { size: 12 } } } }), P.CONFIG) },
        { key: "m-period", head: "Each war took a generation",
          caption: "Who served in each war, by period with Meyer (" + M.periods.map((p, i) => PERIOD_LABEL[p] + ": " + M.period_n[i] + " people").join("; ") + ").",
          draw: id => grouped(id, M.periods.map(p => PERIOD_LABEL[p]), ["WWI", "WWII", "Korea"].map((w, i) => ({ name: lab[w], values: M.by_period[w],
            colour: [STEPS[2], P.NAVY, GOLD][i] })), { yTitle: "People" }) },
        { key: "m-after", head: "After the Second World War",
          caption: "The kind of the first post after service, for the " + M.servers.reduce((a, b) => a + b, 0) + " who served, against the first post begun in 1945–48 by the " +
            M.nonservers.reduce((a, b) => a + b, 0) + " men of the 1920s and 1930s groups who did not serve. Universities came first for both.",
          note: "Servers went to general hospitals more often (" + M.servers[1] + " against " + M.nonservers[1] + "), but the difference is suggestive only (hover for p). " +
            "Men of the 1920s and 1930s groups who served worked in veterans’ care after 1945 more often: " + M.vet.served + " of " + M.vet.served_n + " against " +
            M.vet.not_served + " of " + M.vet.not_served_n + ", a clear difference.",
          draw: id => { const ns = M.servers.reduce((a, b) => a + b, 0), nn = M.nonservers.reduce((a, b) => a + b, 0);
            grouped(id, M.kinds.map(k => P.wrapLabel(k, 16)), [
              { name: "Served", values: M.servers.map(v => 100 * v / ns), colour: P.NAVY, text: M.servers.map(v => pct(v, ns) + "%"),
                custom: M.servers.map((v, i) => v + " of " + ns + (i === 1 ? " (p = " + M.gh_p.toFixed(3) + ")" : "")) },
              { name: "Did not serve", values: M.nonservers.map(v => 100 * v / nn), colour: MD.palette.NONE_COLOUR, text: M.nonservers.map(v => pct(v, nn) + "%"),
                custom: M.nonservers.map(v => v + " of " + nn) }], { pct: true, height: 380, b: 70 }); } }
      ];
    }
  }, { mWar: "M_war.json" });
  // ================================ Meyer's network (H, Q) ================================
  FD.addView({
    id: "network", name: "Meyer’s network", report: "Reports H, Q",
    line: "Four in five kept up a correspondence with Meyer; the longer they stayed, the bigger the file.",
    panels: F => {
      const H = F.hNetwork, Q = F.qSocieties, SXc = MCT.STYLE.SEX_COLOURS;
      return [
        { key: "h-years", head: "Writing to Meyer, year by year",
          caption: H.has + " of " + H.n + " (" + pct(H.has, H.n) + "%) have a correspondence file with Meyer, " + H.folders.toLocaleString("en-US") +
            " folders in all. Cohort members whose letters to and from Meyer span each year; the most were writing at once in " + H.peak[0] + " (" + H.peak[1] + " people).",
          note: "Series I, Chesney Archives. Correspondence measures contact with Meyer, not closeness or agreement; a folder count reflects what was kept and filed.",
          draw: id => Plotly.newPlot(id, [{ type: "scatter", mode: "lines", x: H.years, y: H.writing, fill: "tozeroy", line: { color: P.NAVY, width: 2 },
            fillcolor: "rgba(0,45,114,0.18)", hovertemplate: "%{x}: %{y} people writing<extra></extra>" }],
            LAYOUT({ height: 320, margin: { t: 30, r: 20, b: 40, l: 50 },
              shapes: [{ type: "line", x0: 1941, x1: 1941, yref: "paper", y0: 0, y1: 1, line: { color: MD.palette.SERIES.goldLine, width: 2, dash: "dot" } }],
              annotations: [{ x: H.peak[0], y: H.peak[1], text: H.peak[0] + ": " + H.peak[1], showarrow: true, arrowhead: 0, ax: -50, ay: -20, font: { size: 12 } },
                { x: 1941, y: 1, yref: "paper", text: "Meyer retires, 1941", showarrow: false, xanchor: "left", xshift: 6, font: { size: 12, color: MD.palette.SERIES.goldLine } }],
              xaxis: { range: [1900, 1950], dtick: 5, gridcolor: P.GRID, fixedrange: true },
              yaxis: { gridcolor: P.GRID, fixedrange: true, title: { text: "People writing", font: { size: 12 } } } }), P.CONFIG) },
        { key: "h-began", head: "Most began writing at the Phipps and kept on after",
          caption: "When each correspondence began, for those with a file. " + H.cont[0] + " of " + H.cont[1] + " who began before or at the Phipps kept writing after they left.",
          draw: id => P.topBars(id, [["before Hopkins", "Before Hopkins"], ["while at Hopkins", "While at Hopkins"], ["after leaving Hopkins", "After leaving"]]
            .map(([k, l]) => ({ label: l, value: H.began[k], highlight: k === "while at Hopkins" })), { unit: "people", xTitle: "People", height: 220, marginL: 140, marginR: 30 }) },
        { key: "h-stay", head: "Those who stayed longer have bigger files",
          caption: "Average folders per person: those who stayed at Hopkins more than two years (" + H.stay.n_long + ") against the rest (" + H.stay.n_short + "). " +
            "This is the only clear difference among the fourteen comparisons in the report.",
          note: "A folder count reflects what was kept and filed, not influence or favour. The typical correspondent has " + H.median + " folders.",
          draw: id => grouped(id, ["More than two years", "Two years or less"], [{ name: "Average folders", values: [H.stay.long, H.stay.short],
            colour: P.NAVY, custom: [H.stay.long + " folders", H.stay.short + " folders"] }], { height: 280 }) },
        { key: "q-top", head: "The Orthopsychiatric Association drew the most",
          caption: Q.members + " cohort members belonged to " + Q.societies + " societies, " + Q.specialist + " of them specialist; " + Q.shared +
            " specialist societies had two or more cohort members. The ten largest, women and men.",
          note: "Specialist = not a general medical society (medical associations, academies, colleges of physicians, the AAAS). The APA is not in this sheet. " +
            "Women belonged to fewer societies than men (a median of " + Q.women_soc + " against " + Q.men_soc + "), a clear difference. Shared membership is not acquaintance.",
          draw: id => hstacked(id, Q.socs.slice(0, 10).map(x => P.wrapLabel(x.name, 40)),
            [{ name: "Women", values: Q.socs.slice(0, 10).map(x => x.women), colour: SXc.women }, { name: "Men", values: Q.socs.slice(0, 10).map(x => x.men), colour: SXc.men }],
            { xTitle: "Cohort members", marginL: 300 }) },
        { key: "q-pick", head: "Who belonged to each society",
          caption: "Pick one of the " + Q.shared + " shared specialist societies to list its cohort members; click a name to open Career Paths.",
          draw: id => { const el = document.getElementById(id);
            el.innerHTML = '<label class="fd-pick-label">Society <select class="fd-pick"></select></label><div class="fd-names"></div>';
            const sel = el.querySelector("select"), box = el.querySelector(".fd-names");
            sel.innerHTML = Q.socs.map((x, i) => '<option value="' + i + '">' + esc(x.name) + " (" + x.people.length + ")</option>").join("");
            const show = () => { const x = Q.socs[+sel.value]; FD.nameList(box, x.name, x.people, x.name + " (Report Q)"); };
            sel.addEventListener("change", show); show(); } }
      ];
    }
  }, { hNetwork: "H_network.json", qSocieties: "Q_societies.json" });
  // Dots on a year axis, one row per category; hover carries the text, a click opens Career Paths. items: [{x, row, pid, text, colour}]
  function yearDots(id, rows, items, o) {
    o = o || {};
    const groups = o.groups || [{ name: "", colour: P.NAVY, test: () => true }];
    return Plotly.newPlot(id, groups.map(g => { const it = items.filter(g.test);
      return { type: "scatter", mode: "markers", name: g.name, showlegend: !!g.name, x: it.map(d => d.x), y: it.map(d => d.row),
        marker: { size: 10, color: g.colour, opacity: 0.85, line: { color: "#fff", width: 1 } }, text: it.map(d => d.text), hoverinfo: "text", customdata: it.map(d => d.pid) }; }),
      LAYOUT({ height: o.height || 90 + 34 * rows.length, margin: { t: o.groups ? 40 : 10, r: 20, b: 40, l: o.marginL || 260 }, hovermode: "closest",
        hoverlabel: { align: "left" }, legend: { orientation: "h", x: 0, y: 1.08 },
        xaxis: { gridcolor: P.GRID, fixedrange: true, dtick: o.dtick || 10, range: o.range },
        yaxis: { type: "category", categoryorder: "array", categoryarray: rows.slice().reverse(), fixedrange: true, automargin: true, tickfont: { size: 11 } } }), P.CONFIG)
      .then(gd => gd.on("plotly_click", ev => { const c = ev.points[0].customdata; if (c) location.hash = "#paths/" + c; }));
  }
  const wrapHover = t => P.wrapLabel(esc(t), 60);

  // ================================ Legacy (V, Y, R, AP, ARCH) ================================
  FD.addView({
    id: "legacy", name: "Legacy", report: "Reports V, Y, R, AP, ARCH",
    line: "Fifty-seven founded something; a few trained most of the next generation and wrote most of the articles.",
    panels: F => {
      const V = F.vFounders, Y = F.yTrainers, R = F.rPubs, AP = F.apEditorial, A = F.archArchives;
      const kinds = V.kinds.map(k => k[0]);
      return [
        { key: "v-time", head: "Fifty-seven founders, seventy-four foundings",
          caption: V.founders + " cohort members (" + pct(V.founders, 327) + "%, " + V.women + " of them women) founded or first headed something: " + V.foundings +
            " foundings, " + V.dated + " of them dated. One dot per dated founding, by kind; hover for exactly what was founded, click to open Career Paths.",
          note: "The typical founding came " + V.timing[0] + " years after arriving at Hopkins and " + V.timing[1] + " after leaving, at age " + V.timing[2] + ". " +
            V.first_head + " founded or first headed a hospital, a department of psychiatry or a psychiatric clinic. By period with Meyer: " +
            V.by_period.map((x, i) => x[0] + " of " + x[1] + " (" + PERIOD_LABEL[V.periods[i]] + ")").join(", ") + ". " + V.undated.length + " foundings are undated and not drawn.",
          draw: id => yearDots(id, kinds.map((k, i) => P.wrapLabel(k, 30) + " (" + V.kinds[i][1] + ")"), V.items.map(d => ({ x: d.year, pid: d.pid,
            row: P.wrapLabel(d.kind, 30) + " (" + V.kinds[kinds.indexOf(d.kind)][1] + ")", text: "<b>" + esc(d.name) + "</b>, " + esc(d.year_text) + "<br>" + wrapHover(d.what) })),
            { marginL: 240, range: [1905, 1975] }) },
        { key: "v-prof", head: "Founders became full professors twice as often",
          caption: "The " + V.founders + " founders against the other 270.",
          note: "Under each pair: whether the difference holds (Fisher’s exact test; hover for p).",
          draw: id => FD.pairedBars(id, V.rows, ["Founders", "Others"], null, { plainP: true }) },
        { key: "y-top", head: "A few trainers trained most of the next generation",
          caption: Y.sg.toLocaleString("en-US") + " later psychiatrists trained under the cohort: " + Y.tierA + " at the Phipps under Whitehorn and " +
            Y.tierB.toLocaleString("en-US") + " under " + Y.trainers + " cohort members who headed a service. The ten largest trained " + Y.top10_share + "% of them. The twenty largest:",
          note: "A trainee is counted where their training years overlap the cohort member’s term as head, from a directory sweep; this is not proof of direct teaching. Hover for the main institutions.",
          draw: id => P.topBars(id, Y.top.map(t => ({ label: t.name, value: t.n, detail: esc(t.inst) })),
            { unit: "trainees", xTitle: "Later psychiatrists trained", height: 90 + 26 * Y.top.length, marginL: 170, marginR: 30 }) },
        { key: "y-cmp", head: "Trainers were professors, founders and heads",
          caption: "The " + Y.trainers + " trainers against the other 273.",
          note: "Under each pair: whether the difference holds (Fisher’s exact test; hover for p). Nearly all trainers held a head-level post: training follows heading a service.",
          draw: id => FD.pairedBars(id, Y.rows, ["Trainers", "Others"], null, { plainP: true }) },
        { key: "r-top", head: "Twenty authors wrote most of the articles",
          caption: R.total.toLocaleString("en-US") + " research articles by " + R.people + " people (" + pct(R.people, 327) + "%); the typical person wrote " + R.median +
            " and " + R.zero + " wrote none found. The twenty most prolific.",
          note: "From a search of Crossref, PubMed and OpenAlex (October 2026): counts, not complete bibliographies, and not a measure of influence. " +
            R.book_people + " people wrote " + R.books + " books.",
          draw: id => P.topBars(id, R.top.map(t => ({ label: t.name, value: t.n })),
            { unit: "articles", xTitle: "Research articles", height: 90 + 26 * R.top.length, marginL: 200, marginR: 30 }) },
        { key: "r-groups", head: "Professors wrote ten times as much; women less than men",
          caption: "Articles per person (log scale), one dot each; the gold bar is the median, which counts the " + R.zero + " with none (they are not drawn). Click a dot to open Career Paths.",
          note: "Each pair is a clear difference (Mann–Whitney). APA Fellows also wrote more (" + R.medians.fel.join(" against ") + "), and so did those with a head-level post (" +
            R.medians.lead.join(" against ") + ").",
          draw: id => dotRows(id, [["Full professors", d => d.prof, R.medians.prof[0]], ["Others", d => !d.prof, R.medians.prof[1]],
            ["Women", d => d.woman, R.medians.woman[0]], ["Men", d => !d.woman, R.medians.woman[1]]].reverse().map(([lab, f, m]) => ({ label: lab, median: m,
              dots: R.dots.filter(d => f(d) && d.n > 0).map(d => ({ x: d.n, pid: d.pid, text: "<b>" + d.name + "</b><br>" + d.n + " articles" })) })),
            { xTitle: "Research articles (log scale)", xaxis: { type: "log", rangemode: "normal", dtick: 1 }, bin: x => Math.log10(x) * 25 }) },
        { key: "r-years", head: "Output peaked after the Second World War",
          caption: "Research articles by the cohort each year, 1900–1980.",
          draw: id => Plotly.newPlot(id, [{ type: "scatter", mode: "lines", x: R.years, y: R.per_year, line: { color: P.NAVY, width: 2 }, fill: "tozeroy",
            fillcolor: "rgba(0,45,114,0.15)", hovertemplate: "%{x}: %{y} articles<extra></extra>" }], LAYOUT({ height: 300, margin: { t: 10, r: 20, b: 40, l: 50 },
              xaxis: { dtick: 10, gridcolor: P.GRID, fixedrange: true }, yaxis: { gridcolor: P.GRID, fixedrange: true, title: { text: "Articles", font: { size: 12 } } } }), P.CONFIG) },
        { key: "ap-roles", head: "Twenty-six editors",
          caption: AP.people + " cohort members (" + pct(AP.people, 327) + "%) held " + AP.roles + " editorial roles on journals, series and books. The " +
            AP.dated.length + " dated roles, by the year each began; hover for the publication.",
          note: AP.undated + " roles are undated and not drawn. Editors wrote far more than others (a median of " + AP.med[0] + " articles against " + AP.med[1] +
            "), a clear difference. Two editors were women: Marian Putnam and Cesarea Goduco-Aguilar.",
          draw: id => { const people = [...new Set(AP.dated.map(r => r.name))];
            yearDots(id, people, AP.dated.map(r => ({ x: r.start, row: r.name, pid: r.pid, level: r.level,
              text: "<b>" + esc(r.name) + "</b>, " + r.start + (r.end ? "–" + r.end : "") + "<br>" + esc(r.role) + ", " + wrapHover(r.pub) })),
              { marginL: 180, dtick: 5, range: [1920, 1965], height: 110 + 26 * people.length,
                groups: [["Editor", P.NAVY], ["Associate", STEPS[1]], ["Board", GOLD]].map(([n, c]) => ({ name: n, colour: c, test: d => d.level === n })) }); } },
        { key: "arch-top", head: "Curt Richter’s papers are half of everything that survives",
          caption: "Archives holding cohort papers: " + A.lo.toLocaleString("en-US") + "–" + A.hi.toLocaleString("en-US") + " linear feet in " + A.reps +
            " repositories, of which Richter’s papers at the Chesney Archives are " + A.richter.toLocaleString("en-US") + " feet; without them, about 1,000. The twelve largest holdings.",
          note: "The two Library of Congress name forms are counted as one. " + A.no_extent + " collections could not be measured, and " + A.reels + " are microfilm reels. Canadian repositories hold " +
            A.canada + " feet.",
          draw: id => { const t = A.top; hstacked(id, t.map(r => P.wrapLabel(r.name, 46)), [
            { name: "Richter’s papers", values: t.map((r, i) => i === 0 ? A.richter : 0), colour: GOLD },
            { name: "Other cohort papers", values: t.map((r, i) => i === 0 ? Math.round((r.feet - A.richter) * 10) / 10 : r.feet), colour: P.NAVY }],
            { xTitle: "Linear feet", marginL: 330 }); } },
        { key: "arch-cmp", head: "Professors’ papers survived",
          caption: A.trace + " (" + pct(A.trace, 327) + "%) left some archival trace; " + A.personal + " (" + pct(A.personal, 327) + "%) left personal papers. Full professors against everyone else.",
          note: "Under each pair: whether the difference holds (Fisher’s exact test; hover for p). Women left any trace less often than men (" +
            pct(...A.women.trace[0]) + "% against " + pct(...A.women.trace[1]) + "%), a clear difference; personal papers did not differ (" +
            pct(...A.women.personal[0]) + "% against " + pct(...A.women.personal[1]) + "%).",
          draw: id => FD.pairedBars(id, A.rows, ["Full professors", "Others"], null, { plainP: true }) }
      ];
    }
  }, { vFounders: "V_founders.json", yTrainers: "Y_trainers.json", rPubs: "R_publications.json", apEditorial: "AP_editorial.json", archArchives: "ARCH_archives.json" });
  // ================================ Eugenics (AG) ================================
  FD.addView({
    id: "eugenics", name: "Eugenics", report: "Report AG",
    line: "Twelve documented involvements and two opponents: named cases, not a trend.",
    panels: F => {
      const G = F.agEugenics;
      return [
        { key: "ag-table", head: "Twelve involved, two opposed", frameClass: "md-table-wrap",
          caption: G.involved + " cohort members (" + pct(G.involved, 327) + "%) have a documented involvement with eugenics, and " + G.opponents +
            " opposed it. Each case as recorded; they differ greatly in weight and are not scored or ranked. Click a name to open Career Paths.",
          note: "From the Eugenics Involvement sheet. Ødegård is no longer counted (rev1127.16).",
          draw: id => table(id, ["Person", "Status", "What is recorded"], G.rows.map(r => [person(r.pid, r.name) + "<br><span class=\"fd-muted\">" +
            esc(PERIOD_LABEL[r.period] || r.period) + (r.nationality ? ", " + esc(r.nationality) : "") + "</span>",
            r.status === "Yes" ? "Involved" : "Opponent",
            (r.status === "Yes" ? G.cols.map((c, i) => r.cells[i] ? "<b>" + esc(c) + ":</b> " + esc(r.cells[i]) : "").filter(Boolean).join("<br>")
              : "<b>Opposition:</b> " + esc(r.opposition)) + (r.dates ? "<br><span class=\"fd-muted\">" + esc(r.dates.replace(/^(\d{4})–\1$/, "$1")) + "</span>" : "")])) }
      ];
    }
  }, { agEugenics: "AG_eugenics.json" });

  // ================================ Career shape (D, N) ================================
  FD.addView({
    id: "shape", name: "Career shape", report: "Reports D, N",
    line: "Mixed careers were the norm; most held two posts at once; university work grew after the first decade.",
    panels: F => {
      const D = F.dPath, N = F.nShape, SXc = MCT.STYLE.SEX_COLOURS;
      const nonMixed = D.main_base.filter(m => m[0] !== "Mixed").sort((a, b) => b[1] - a[1]);
      return [
        { key: "d-base", head: "Mixed careers were the norm",
          caption: "For " + D.mixed + " of " + D.people + " (" + pct(D.mixed, D.people) + "%), no kind of work took more than half the career after Hopkins; the typical person worked in " +
            D.median_kinds + " kinds. The rest, by the kind that took more than half.",
          note: "Outside Hopkins only: Hopkins posts are left out, so long Hopkins careers (Kanner, Richards) show only their outside work. Training posts are excluded.",
          draw: id => P.topBars(id, [["Mixed", D.mixed]].concat(nonMixed.map(m => [m[0], m[1]])).map(([l, v]) => ({ label: l, value: v, highlight: l === "Mixed" })),
            { unit: "people", xTitle: "People", height: 90 + 28 * (nonMixed.length + 1), marginL: 250, marginR: 30 }) },
        { key: "d-women", head: "Women made community and child work their base more often",
          caption: "The kind of work that took more than half the career, as a share of the " + D.women_n + " women and the " + D.men_n + " men. Women made community, child and mental-hygiene work their base about four times as often as men.",
          note: "Taken together, the differences between women and men fall just short of a clear difference (chi-square, p = " + D.p.toFixed(3) + ").",
          draw: id => { const rows = D.main_base.filter(m => m[1] >= 10);
            grouped(id, rows.map(m => P.wrapLabel(m[0], 16)), [
              { name: "Women", values: rows.map(m => 100 * m[2] / D.women_n), colour: SXc.women, text: rows.map(m => pct(m[2], D.women_n) + "%"), custom: rows.map(m => m[2] + " of " + D.women_n) },
              { name: "Men", values: rows.map(m => 100 * m[3] / D.men_n), colour: SXc.men, text: rows.map(m => pct(m[3], D.men_n) + "%"), custom: rows.map(m => m[3] + " of " + D.men_n) }],
              { pct: true, height: 380, b: 70 }); } },
        { key: "d-moves", head: "The busiest route ran between university and general hospital",
          caption: "The most frequent moves from one kind of work to the next (40 or more), over " + D.people + " careers.",
          draw: id => P.topBars(id, D.moves.map(([a, b, v]) => ({ label: a + " → " + b, value: v })),
            { unit: "moves", xTitle: "Moves", height: 90 + 26 * D.moves.length, marginL: 470, marginR: 30 }) },
        { key: "d-stay", head: "Few stayed in the asylum; most university starters ended there",
          caption: "Of those whose first post after Hopkins was of each kind, the share whose last post was the same kind.",
          draw: id => P.topBars(id, D.stay.map(([k, n, of]) => ({ label: k + " (" + n + " of " + of + ")", value: Math.round(100 * n / of), highlight: false })),
            { unit: "%", xTitle: "Ended in the kind they began in (%)", height: 90 + 28 * D.stay.length, marginL: 330, marginR: 30 }) },
        { key: "n-stage", head: "University work grew after the first decade",
          caption: "The share of working years with a post of each kind, by decade after the M.D. Kinds overlap, so shares add to more than 100%.",
          note: "Working years per stage: " + N.person_years.map((v, i) => N.stages[i] + " " + v.toLocaleString("en-US")).join(", ") + ". Private practice counts only within a dated span. " +
            "Shorter careers among the 1930s arrivals reflect records ending about 1963, not earlier retirement.",
          draw: id => { const ks = Object.keys(N.shares), hi = { "University and teaching": P.NAVY, "Private practice": GOLD };
            Plotly.newPlot(id, ks.map(k => ({ type: "scatter", mode: "lines+markers", name: k, x: N.stages.map(x => x + " years"), y: N.shares[k],
              line: { color: hi[k] || "#9a988f", width: hi[k] ? 3 : 1.5 }, marker: { size: hi[k] ? 8 : 5, color: hi[k] || "#9a988f" },
              hovertemplate: "<b>" + esc(k) + "</b><br>%{x}: %{y:.0f}%<extra></extra>" })),
              LAYOUT({ height: 380, margin: { t: 10, r: 260, b: 40, l: 50 }, showlegend: false,
                annotations: (() => { const ys = ks.map(k => [k, N.shares[k][3]]).sort((a, b) => a[1] - b[1]), pos = {}; let last = -99;
                  ys.forEach(([k, v]) => { last = Math.max(v, last + 3); pos[k] = last; });
                  return ks.map(k => ({ x: N.stages.length - 1, y: pos[k], xref: "x", text: esc(k) + " " + Math.round(N.shares[k][3]) + "%",
                    showarrow: false, xanchor: "left", xshift: 10, font: { size: 11, color: hi[k] || "#6b6960" } })); })(),
                xaxis: { fixedrange: true, type: "category" }, yaxis: { range: [0, 65], ticksuffix: "%", gridcolor: P.GRID, fixedrange: true } }), P.CONFIG); } },
        { key: "n-conc", head: "Most years were spent in two posts at once",
          caption: N.overall + "% of " + N.active_years.toLocaleString("en-US") + " working years had posts at two or more institutions at once, rising in the middle of the career.",
          note: "The typical career after the M.D. lasted " + N.career.years + " years, to age " + N.career.age + ". " + N.career.consult + " careers ended in consulting posts and " +
            N.career.emeritus + " in emeritus posts; " + N.career.end1960 + " records run into the 1960s and may be cut short.",
          draw: id => grouped(id, N.conc_labels.map(x => x + " years"), [{ name: "Years with two or more posts", values: N.conc, colour: P.NAVY,
            text: N.conc.map(v => Math.round(v) + "%"), custom: N.conc.map((v, i) => Math.round(v) + "% of " + N.conc_years[i].toLocaleString("en-US") + " working years") }],
            { pct: true, height: 300 }) },
        { key: "n-women", head: "Women held fewer posts at once",
          caption: "The share of each person’s working years with two or more posts at once, one dot per person; the gold bar is the median: " + N.women_med + "% for women, " +
            N.men_med + "% for men. Click a dot to open Career Paths.",
          note: "A clear difference (Mann–Whitney). The typical person spent " + N.median_person + "% of their working years in two or more posts.",
          draw: id => dotRows(id, [["Men", false, N.men_med], ["Women", true, N.women_med]].map(([lab, w, m]) => { const ds = N.dots.filter(d => d.woman === w);
            return { label: lab + " (" + ds.length + ")", median: m, dots: ds.map(d => ({ x: d.share, pid: d.pid, text: "<b>" + d.name + "</b><br>" + d.share + "%" })) }; }),
            { xTitle: "Share of working years with two or more posts (%)", bin: x => x / 2 }) }
      ];
    }
  }, { dPath: "D_pathways.json", nShape: "N_shape.json" });
})(window);
