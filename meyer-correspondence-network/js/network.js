/* network.js — the "Correspondents: Volume & Timing" tab (#network).

   PART 119 — the institutions variant built in PARTs 108-118
   (assets/network_institutions_variant.html, which now loads this same
   file as a standalone harness) replaces the PART 99-107 chart here.

   A star chart of Meyer's correspondence: Adolf Meyer at the centre, one
   mark per correspondent, distance from the centre by folder count (log),
   angle clockwise from the top by the year the folders begin (1883-1949;
   undated marks in the gap at the top), colour by the type of the main
   institution (39 palette colours; no institution recorded is a light
   neutral grey).

   - Four views: People (the Series I correspondents, one dot per person: live count seriesI), Series II,
     Series III, or II + III institutions; people and institutions are never
     drawn together, and the rings rescale to each view's own maximum.
   - The Series II/III band: people named inside institutions' folders
     (data/series23_folder_links.json) as grey diamonds beyond the rings;
     live counts series23Band in People and series23BandInst in the institution
     views (those who also have Series I folders join the band there; PART 204:
     who is the same person comes from data/same_person.json). Hovering a diamond or an
     institution draws the folders that join them (solid: the person's own
     institution; dashed: another); institution panels list everyone their
     folder text names.
   - Institutions are placed by v5 (PART 162: the 29 Series III folder counts
     that disagreed with the finding aid are corrected in the override layer, as
     the dates were in PART 121). The finding aid (data/series2/3_findingaid.txt,
     fetched when the tab first opens) still gives the panels their folder
     entries; a unit whose v5 folders or years disagree with it is named in a
     console warning. Off-axis units are flagged in the list, tooltip and panel.
   - Sidebar: one line per choice (View, Folders, Clusters, Types, Links),
     changes as pills with a count and a ×, one line open at a time, the
     Ranked list taking the rest. Phipps Trainees and Staff heads the
     clusters (rings only when picked with another cluster).
   - Zoom to 16× in half steps; plain scroll zooms (the page still scrolls at
     the edges of zoom); from 1.5× every mark sits in its year and on its ring.
   - A selected mark draws its span in time as a gold arc; Meyer's dot clears
     the selection only; Reset clears everything.
   - PART 120: this file is fetched only when the tab is first opened
     (js/app.js, LAZY_TAB_SCRIPTS); the band builder it shares with app.js's
     boot-time counts is in js/series23_band.js.
   - PART 119: the overlap nudge runs in a Web Worker (the chart is drawn at
     once with every mark at its exact spot, and the marks slide apart as the
     worker reports), so first paint does not wait for it.

   Change history of the variant: PART 108 (views, flagged units), 109
   (canvas, zoom, click-again), 110 (in-place highlight, 0.5× steps, Meyer as
   reset), 111 (scroll zoom, All by default), 112-114 (Phipps), 113 (hover
   lines, band in institution views, named people), 115 (no-institution
   grey), 117 (one-line sidebar), 118 (duration arc). */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  MD.tabInit = MD.tabInit || {};
  // PART 119 — the standalone page (assets/network_institutions_variant.html)
  // sets this; only there does the chart keep its state in ?view=… (on the
  // dashboard the URL belongs to the hash router).
  const STANDALONE = !!window.MD_STAR_STANDALONE;

  // PART 111 — All correspondents is the default and heads the list.
  const TIERS = [
    { key: "all", min: 1,  label: "All correspondents" },
    { key: "10",  min: 10, label: "10+ folders" },
    { key: "5",   min: 5,  label: "5+ folders" },
    { key: "2",   min: 2,  label: "2+ folders" }
  ];
  const DEFAULT_TIER = "all";
  const PHIPPS_LABEL = "Phipps Staff & Trainees";   // PART 112 — as on the Individuals tab
  // PART 113 — the researcher's cohort master sheet ("Cohort Master Totals"), less Adolf Meyer (00205) and Henry M.
  // Hurd (00138); PART 303, and John C. Whitehorn (00317), by the researcher's ruling. PART 261 (task 5): the roster now holds every member, the master's added at load
  // (data/cohort_roster_from_master.json, which records the master's row count); nothing here is typed in.
  const cohortMasterRows = () => +(((MD.cohortMaster || {})._meta || {}).master_rows) || 0;
  const PHIPPS_RING = "#002D72";   // Hopkins navy: the ring round every Phipps dot
  const YEARS = MD.instTypes.YEARS;
  const GAP_DEG = 22;                       // opening at the top for ring labels + undated
  const RING_FOLDERS = [1, 2, 5, 10, 20, 50, 100, 200];   // PART 108: rings kept up to each state's maximum
  const LABEL_MIN = 15;                     // names drawn on the chart for 15+ folders
  const LIST_CAP = 800;
  const LIST_PAGE = 200;                    // PART 109: ranked list built 200 rows at a time

  // PART 121 — the type palette, the no-institution grey, the typing rule and
  // the population rules live in js/institution_types.js (loaded with the
  // page), shared with the Overview carousels.
  const IT = MD.instTypes;
  // Catalogue groupings in the finding aid: not institutions, not drawn
  // (defined in js/series23_band.js, PART 120).
  const GROUPING_UNITS = MD.series23.GROUPING_UNITS;
  const VIEW_NOUN = {
    people: "Series I correspondents", II: "Series II institutions", III: "Series III institutions", both: "Series II and III institutions"
  };
  const shortName = (n, max = 46) => { n = String(n || "").replace(/\s*\(.*$/, "").replace(/[,;:\s]+$/, "");
    return n.length > max ? n.slice(0, n.lastIndexOf(" ", max - 2)).replace(/[,;:\s]+$/, "") + "…" : n; };
  const VIEW_LABEL = {
    people: "People (Series I)", II: "Series II institutions", III: "Series III institutions", both: "Series II and III institutions"
  };
  const C = {
    faded: "#e4e2db", spoke: "#c3c2b7", grid: "#e8e6df",
    axis: "#c3c2b7", ink: "#1c1a15", ink2: "#52514e", muted: "#898781",
    sel: "#b8860b", meyer: "#1c1a15", surface: "#ffffff",
    conn: "#1c1a15",          // PART 113 — hover lines between the band and institutions
    span: "#b8860b",          // PART 118 — the duration arc: the selection's gold
    none: IT.NONE_COLOUR,      // PART 115 — no institution (type) recorded (js/institution_types.js)
    flag: "#a2410c",          // PART 108 — dashed ring on corrected units
    band: "#6f6d66", bandBg: "#f5f3ee", bandEdge: "#b9b6ab"     // PART 105 Series II/III band
  };

  // -------- PART 106: online links ------------------------------------------ //
  // Link fields on the records (v5 after v5_field_overrides; key-contact
  // records for the band, any of a merged person's records): wikipedia_url
  // and archive_url. archive_institution alone (a name with no URL) does
  // not count as a link. Wikidata IDs in member_enrichment.json are not
  // used: several belong to people with no Wikipedia link and are unchecked.
  const LINK_OPTIONS = [
    { key: "off",     label: "No highlight",                 test: null },
    { key: "wiki",    label: "Wikipedia article",            test: p => p.wiki },
    { key: "archive", label: "Archive or finding-aid link",  test: p => p.archive },
    { key: "either",  label: "Either link",                  test: p => p.wiki || p.archive },
    { key: "both",    label: "Both links",                   test: p => p.wiki && p.archive },
    { key: "neither", label: "No online link",               test: p => !p.wiki && !p.archive }
  ];
  const LINK_DIM = 0.15;          // opacity for people who fail the link test
  // PART 117 — the six link options as compact buttons (full label on hover).
  const LINK_SHORT = { off: "No highlight", wiki: "Wikipedia", archive: "Archive / finding aid", either: "Either link",
                       both: "Both links", neither: "No online link" };

  // -------- PART 105: Series II/III band ----------------------------------- //
  const BAND_W = 54;        // px the Series I rings give up to the band when it is on
  const BAND_MARK = 4;      // diamond half-width, px: every band mark is this size
  // PART 120 — the band builder, its identity tables and the catalogue
  // groupings live in js/series23_band.js, which loads with the page (app.js
  // counts the band at boot); this file is fetched when the tab first opens.
  const { UNRESOLVED } = MD.series23;

  const CHEVRON_SVG = '<svg class="chevron" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 4l3 3 3-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const SIDEBAR_COLLAPSED_LS_KEY = "md-network-sidebar-collapsed-v1";

  // Adolf Meyer Chief Dates + biography — verbatim from the Chesney Medical
  // Archives, Adolf Meyer Collection finding aid. Carried over from the
  // PART 7.8 hub drawer; shown when Meyer's centre dot is clicked.
  const CHIEF_DATES = [
    ["1866", "Born on 13 September at Niederweningen, near Zurich, Switzerland"],
    ["1890–1891", "Wanderjahr: nine months studying at Paris, Edinburgh and London"],
    ["1892", "Graduated M.D. from the University of Zurich. Emigrated to the United States"],
    ["1893", "Appointed Honorary Fellow and Docent in Neurology, University of Chicago. Appointed Pathologist, Eastern Hospital for the Insane, Kankakee, Illinois"],
    ["1895", "Appointed Pathologist, Worcester State Hospital for the Insane, Worcester, Massachusetts. Appointed Docent in Psychiatry, Clark University"],
    ["1902", "Began duties 1 May as Director of the Pathological Institute of the New York State Hospitals. Married 15 September Mary Potter Brooks, of Newburgh, New York"],
    ["1904", "Appointed Professor of Psychiatry, Cornell Medical College"],
    ["1908", "Accepted appointment in June as Professor of Psychiatry and Director of the Henry Phipps Psychiatric Clinic, The Johns Hopkins Medical School; moved to Baltimore in 1910"],
    ["1909", "Awarded honorary degree, Clark University"],
    ["1913", "Opening 16 April of the Henry Phipps Psychiatric Clinic"],
    ["1934", "Awarded honorary degree, Yale University"],
    ["1941", "Retired from Johns Hopkins; appointed professor emeritus"],
    ["1942", "Awarded honorary degree, Harvard University"],
    ["1950", "Died 17 March at his home in Baltimore"]
  ];
  const MEYER_BIOGRAPHY =
    "Adolf Meyer was born in Niederweningen, Switzerland. He received his medical degree from the " +
    "University of Zurich in 1892. Coming to the United States in 1892, Meyer held positions at the " +
    "University of Chicago, Illinois Eastern Hospital for the Insane, Worcester Insane Hospital, Clark " +
    "University, Pathological Institute of New York State Hospitals, and Cornell University before his " +
    "appointment as professor at the Johns Hopkins University School of Medicine in 1908. He was named " +
    "psychiatrist-in-chief at the Johns Hopkins Hospital in 1909. At Johns Hopkins, Meyer directed the " +
    "development of the Henry Phipps Psychiatric Clinic, which opened in 1913. In designing the program " +
    "for this clinic, Meyer integrated functions of teaching, research, and patient care. At the Phipps " +
    "Clinic, Meyer trained two generations of psychiatrists, elevated modes of diagnosis and treatment, " +
    "and conducted extensive research in neuroanatomy, neuropathology, and psychiatry. His major " +
    "contributions include propounding the doctrine of psychobiology, standardizing case histories, " +
    "reforming state insane asylums, and co-founding the mental hygiene movement.";

  const state = {
    tier: DEFAULT_TIER,
    view: "people",                 // PART 108 — "people" | "II" | "III" | "both"
    colour: "all",                  // "all" | "type:<name>" | "type:__none"
    links: "off",                   // PART 106 — LINK_OPTIONS key
    clusters: new Set(),            // selected analytical-cluster labels (OR within)
    openGroup: null,                // PART 117 — the one sidebar line that is open (null: none)
    band: false,                    // PART 105 — Series II/III band (opt-in)
    selected: null,
    pinned: false,
    hover: null,
    sidebarCollapsed: false,
    fsCollapsed: false,            // PART 309: collapsed by full screen in a narrow window, not by the reader
    layouts: new Map(),
    labelSpot: new Map(),
    dom: {}
  };
  let P = null;                     // prepared data
  let G = null;                     // geometry + svg handles
  let current = null;               // layout for the tier on screen

  const fmt = n => MD.fmtInt(n);
  const plural = (n, one, many) => n === 1 ? one : many;
  const yearOf = IT.yearOf;

  // -------- Data ---------------------------------------------------------- //
  function prepare(data) {
    const typeOfName = IT.makeTypeOf(data.institutions);

    // Every documented Series I correspondence folder: same population as
    // the seriesI strata count in app.js (SYNTH rows are not finding-aid
    // folders; superseded / not_a_person rows are dropped everywhere).
    const people = (data.allSeries || [])
      .filter(IT.isSeriesIPerson)
      .map(r => ({
        id: r.unit, rec: r, name: r.display_name || r.unit,
        folders: +r.total_folders, y0: yearOf(r.date_start), y1: yearOf(r.date_end),
        type: IT.personType(r, typeOfName)
      }))
      .sort((a, b) => b.folders - a.folders || a.name.localeCompare(b.name));
    people.forEach((p, i) => { p.rank = i && people[i - 1].folders === p.folders ? people[i - 1].rank : i + 1; });

    const tieCount = new Map();
    people.forEach(p => tieCount.set(p.folders, (tieCount.get(p.folders) || 0) + 1));
    const typeCountMap = new Map();
    people.forEach(p => { if (p.type) typeCountMap.set(p.type, (typeCountMap.get(p.type) || 0) + 1); });
    const typeCounts = [...typeCountMap.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    // The dashboard-wide type colours, fixed by type name
    // (js/institution_types.js TYPE_COLOURS, PART 125).
    const typeColour = IT.colours(data);

    // PART 105 — Series II/III band. Type = the type of the institution whose
    // folders name them (shown in text only; band marks are not coloured).
    const band = MD.buildSeries23Band(data) || { people: [], series1: new Map(), records: 0 };
    const unitRow = new Map((data.allSeries || []).filter(r => r.series !== "I").map(r => [r.unit, r]));
    band.people.forEach(p => {
      p.type = typeOfName((p.kc.institution_name || "").trim(), unitRow.get(p.kc.institutional_unit) || {}, true);
    });
    band.byId = new Map(band.people.map(p => [p.id, p]));

    // PART 106 — online links per person.
    const url = v => /^https?:\/\//.test(String(v || "").trim()) ? String(v).trim() : "";
    people.forEach(p => {
      p.wiki = url(p.rec.wikipedia_url);
      p.archive = url(p.rec.archive_url);
      p.archiveInst = (p.rec.archive_institution || "").trim();
    });
    const kcRec = new Map((data.keycontacts || []).map(k => [k.keycontact_id, k]));
    band.people.forEach(p => {
      const recs = p.kcIds.map(id => kcRec.get(id)).filter(Boolean);
      const first = f => (recs.find(r => url(r[f])) || {})[f];
      p.wiki = url(first("wikipedia_url"));
      p.archive = url(first("archive_url"));
      p.archiveInst = ((recs.find(r => url(r.archive_url)) || recs.find(r => (r.archive_institution || "").trim()) || {}).archive_institution || "").trim();
    });

    // PART 113 — the 13 people who have Series I folders of their own and are
    // also named in institutions' folders. The People view keeps them as their
    // Series I dot; the institution views draw no Series I dots, so there they
    // join the band (same diamond; the tooltip and panel say they have folders).
    const peopleById = new Map(people.map(p => [p.id, p]));
    const s1Band = [];
    band.series1.forEach((v, unit) => {
      const s = peopleById.get(unit);
      if (!s) return;
      const k = kcRec.get(v.kcIds[0]) || {};
      const ys0 = v.links.map(l => l.year_start).filter(y => y != null);
      const ys1 = v.links.map(l => l.year_end).filter(y => y != null);
      s1Band.push({
        id: "S23:" + v.kcIds[0], band: true, series1: s, kcIds: v.kcIds, kc: k, name: s.name, subjects: [],
        units: [...new Set(v.kcIds.map(id => (kcRec.get(id) || {}).institutional_unit).filter(Boolean))],
        links: v.links, entries: v.links.length, named: v.links.reduce((n, l) => n + (l.folders_in_entry || 1), 0),
        y0: ys0.length ? Math.min(...ys0) : null, y1: ys1.length ? Math.max(...ys1) : null,
        type: typeOfName((k.institution_name || "").trim(), unitRow.get(k.institutional_unit) || {}, true),
        wiki: s.wiki, archive: s.archive, archiveInst: s.archiveInst
      });
    });
    const bandInst = Object.assign({}, band, {
      people: band.people.concat(s1Band).sort((a, b) => b.named - a.named || a.name.localeCompare(b.name)),
      withSeries1: s1Band.length
    });
    bandInst.byId = new Map(bandInst.people.map(p => [p.id, p]));
    const bandOf = key => key === "people" ? band : bandInst;
    // Whom each institution's folders name (band and Series I people alike):
    // unit -> [{ p, own, links }]. Feeds the hover lines and the unit's panel.
    const namedIn = new Map();
    bandInst.people.forEach(p => {
      const byUnit = new Map();
      p.links.forEach(l => { if (!byUnit.has(l.unit)) byUnit.set(l.unit, []); byUnit.get(l.unit).push(l); });
      byUnit.forEach((ls, u) => {
        if (!namedIn.has(u)) namedIn.set(u, []);
        namedIn.get(u).push({ p, own: p.units.includes(u), links: ls });
      });
    });
    namedIn.forEach(a => a.sort((x, y) => (y.own - x.own) || (y.links.length - x.links.length) || x.p.name.localeCompare(y.p.name)));

    // PART 108 — institution units (Series II / III rows). PART 162: placed by v5
    // (corrected through the override layer where it disagreed with the finding
    // aid); the finding aid gives each unit's folder entries and is checked below.
    const aid = parseFindingAid(data.findingAid || {});
    const units = [], groupings = [];
    (data.allSeries || []).filter(r => r.series === "II" || r.series === "III").forEach(r => {
      if (!IT.isInstitutionUnit(r)) { groupings.push(r); return; }
      const a = aid.get(r.unit);
      const v5f = +r.total_folders || 0;
      const u = {
        id: r.unit, rec: r, inst: true, series: r.series, name: r.display_name || r.unit,
        folders: v5f, y0: yearOf(r.date_start), y1: yearOf(r.date_end),
        foldersAid: a ? a.folders : null, y0Aid: a ? a.y0 : null, y1Aid: a ? a.y1 : null,
        entries: a ? a.entries : [],
        type: IT.unitType(r, typeOfName),
        wiki: url(r.wikipedia_url), archive: url(r.archive_url), archiveInst: (r.archive_institution || "").trim()
      };
      u.flags = [];
      if (u.y0 != null && (u.y0 < YEARS[0] || u.y0 > YEARS[1])) u.flags.push("Begins " + u.y0 + ", outside the " + YEARS[0] + "–" + YEARS[1] + " axis; drawn at its " + (u.y0 < YEARS[0] ? "1883" : "1949") + " end.");
      u.drift = a != null && (a.folders !== v5f || (a.y0 != null && a.y0 !== u.y0) || (a.y1 != null && a.y1 !== u.y1));
      if (u.folders < 1) u.folders = 1;
      units.push(u);
    });
    // PART 162 — v5 and the finding aid should agree on every unit's folders and years; any
    // unit where they do not (a v5 rebuild that brings old figures back, an edited finding
    // aid) is named here. The chart still draws it by v5.
    const drift = units.filter(u => u.drift);
    if (drift.length) console.warn("[network] v5 and the finding aid disagree for " + drift.length + " " + plural(drift.length, "unit", "units") +
      " (drawn by v5): " + drift.map(u => u.id + " folders v5 " + (+u.rec.total_folders || 0) + " / finding aid " + u.foldersAid +
      ", years v5 " + u.y0 + "–" + u.y1 + " / finding aid " + u.y0Aid + "–" + u.y1Aid).join("; "));

    const unknown = [...new Set(units.map(u => u.type).filter(t => t && !typeColour.has(t)))];
    if (unknown.length) console.warn("[network] types without a colour (draw grey):", unknown);

    // PART 112 — Phipps Trainees and Staff, the Individuals tab's Series &
    // Status option of the same name: the Series I units the Cohort Master
    // roster's v5 crosswalk points to (synthetic rows left out), as in
    // js/correspondents.js. Roster-only members have no folders, so they are
    // never drawn; they are counted in the explainer. Pinned first.
    // PART 204 (task 9): Phipps follows the person (MD.person, data/same_person.json) — a roster entry makes every record
    // of its person Phipps: the crosswalk's units, the units and key contacts linked by the researcher's rulings.
    const roster = Array.isArray(data.cohortRoster) ? data.cohortRoster : [];
    const PI = MD.person;
    const recordsOfEntry = c => PI ? PI.records("COHORT/" + c.cohort_pid)
      : (c.v5_crosswalk && c.v5_crosswalk.unit && !c.v5_crosswalk.synthetic_row ? [c.v5_crosswalk.unit] : []);
    const phippsUnits = new Set(), phippsRoster = new Map();
    roster.forEach(c => recordsOfEntry(c).forEach(r => {
      if (r.startsWith("COHORT/")) return;
      phippsUnits.add(r);
      if (/^(I\/|KC_)/.test(r) && !phippsRoster.has(r)) phippsRoster.set(r, c);
    }));
    const drawable = r => r.startsWith("KC_") || peopleById.has(r);
    const phipps = { label: PHIPPS_LABEL, set: phippsUnits, pinned: true, roster: roster.length,
                     rosterOnly: roster.filter(c => !recordsOfEntry(c).some(drawable)).length };
    people.forEach(p => { p.phipps = phippsUnits.has(p.id); });
    s1Band.forEach(b => { b.phipps = phippsUnits.has(b.series1.id); });
    band.people.forEach(b => { b.phipps = b.kcIds.some(k => phippsUnits.has(k)); });     // PART 204: Isadore Tuerk
    const clusterDefs = (roster.length ? [phipps] : [])
      .concat(typeof MD.buildClusterChipDefs === "function" ? MD.buildClusterChipDefs(data) : []);
    const makeView = (list, key) => {
      list = list.slice().sort((a, b) => b.folders - a.folders || a.name.localeCompare(b.name));
      list.forEach((p, i) => { p["rank_" + key] = i && list[i - 1].folders === p.folders ? list[i - 1]["rank_" + key] : i + 1; });
      const tieCount = new Map();
      list.forEach(p => tieCount.set(p.folders, (tieCount.get(p.folders) || 0) + 1));
      const tcm = new Map();
      list.forEach(p => { if (p.type) tcm.set(p.type, (tcm.get(p.type) || 0) + 1); });
      // Series I keeps the live order; institution views order their own types by count.
      const tc = [...tcm.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const onChart = new Set(list.map(p => p.id));
      const clusters = clusterDefs.map(d => {
        // PART 204 (task 9) — membership by person: a cluster reached through any of a person's records (Dunton's key
        // contact in Medical Luminaries) is their dot's or their band row's
        const pset = PI ? new Set([...d.set].map(u => PI.of(u))) : d.set;
        const ids = new Set([...pset].filter(u => onChart.has(u)));
        const s1 = ids.size;
        bandOf(key).people.forEach(p => { if (p.kcIds.some(k => pset.has(PI ? PI.of(k) : k)) || (p.series1 && pset.has(p.series1.id))) ids.add(p.id); });
        return { label: d.label, ids, s1, bandN: ids.size - s1, pinned: !!d.pinned };
      }).sort((a, b) => (b.pinned - a.pinned) || b.s1 - a.s1 || a.label.localeCompare(b.label));
      return {
        key, label: VIEW_LABEL[key], noun: VIEW_NOUN[key], isInst: key !== "people", clusters, band: bandOf(key),
        people: list, byId: new Map(list.map(p => [p.id, p])), tieCount, typeCounts: tc,
        totalFolders: list.reduce((s, p) => s + p.folders, 0),
        fMax: list.length ? list[0].folders : 1,
        noInstitution: list.filter(p => !p.type).length,
        tierCount: k => list.filter(p => p.folders >= TIERS.find(t => t.key === k).min).length,
        rankKey: "rank_" + key
      };
    };
    const shared = { band, typeColour, typeOfName, groupings, aid, allUnits: units, phipps, phippsRoster, namedIn };
    const views = {
      people: makeView(people, "people"),
      II: makeView(units.filter(u => u.series === "II"), "II"),
      III: makeView(units.filter(u => u.series === "III"), "III"),
      both: makeView(units, "both")
    };
    return { shared, views };
  }

  // PART 108 — make one state's population the chart's population. Every
  // renderer reads P.people / P.fMax / P.typeCounts …, so switching state is
  // pointing P at another view (the band, colours and lookups are shared).
  let PREP = null;
  function usePopulation(key) {
    P = Object.assign({}, PREP.shared, PREP.views[key]);
    P.people.forEach(p => { p.rank = p[P.rankKey]; });
  }

  // Finding-aid text -> unit -> { folders, y0, y1, entries } (same parse as
  // scripts/build_series23_folder_links.py).
  function parseFindingAid(texts) {
    const out = new Map();
    ["II", "III"].forEach(k => {
      const lines = String(texts[k] || "").split("\n");
      let cur = null;
      for (let i = 0; i < lines.length; i++) {
        const t = lines[i].trim();
        let m = /^Unit (I{2,3}\/\d+):$/.exec(t);
        if (m) { cur = { folders: 0, y0: null, y1: null, entries: [] }; out.set(m[1], cur); continue; }
        m = /^Folders? (\d+)(?:\s*-\s*(\d+))?$/.exec(t);
        if (m && cur) {
          const a = +m[1], b = +(m[2] || m[1]), text = (lines[i + 1] || "").trim();
          const date = text.indexOf(" — ") >= 0 ? text.slice(text.lastIndexOf(" — ") + 3).trim() : "";
          const ys = (date.match(/\b1[89]\d\d\b/g) || []).map(Number);
          cur.folders += b - a + 1;
          cur.entries.push({ folder: t, n: b - a + 1, text, date });
          if (ys.length) {
            cur.y0 = cur.y0 == null ? Math.min(...ys) : Math.min(cur.y0, ...ys);
            cur.y1 = cur.y1 == null ? Math.max(...ys) : Math.max(cur.y1, ...ys);
          }
        }
      }
    });
    return out;
  }

  // The one colour rule. Dots, ranked-list swatches, Institution Types
  // swatches, the tooltip and the legend all read it, so they cannot
  // disagree. type null = no institution recorded, drawn as a filled light
  // grey dot (PART 115; it was a hollow ring, which read larger than a filled
  // dot of the same size).
  // PART 110 — a type is always drawn in its own palette colour; picking a
  // type no longer recolours anything. It only decides who stays at full
  // strength (typePass), like Online links (linkPass).
  function typeFill(type) {
    if (!type) return C.none;
    return P.typeColour.get(type) || IT.OTHER_COLOUR;
  }
  // Outline: white round every dot (the dark ring was for the old hollow mark).
  const strokeFor = f => f ? C.surface : C.ink2;
  function fillFor(p) { return typeFill(p.type); }
  function typePass(p) {
    if (state.colour === "all") return true;
    const t = state.colour.slice(5);
    return t === "__none" ? !p.type : p.type === t;
  }
  // PART 106 — the link highlight's test; true for everyone when it is off.
  const linkOption = () => LINK_OPTIONS.find(o => o.key === state.links) || LINK_OPTIONS[0];
  const linkPass = p => { const o = linkOption(); return !o.test || !!o.test(p); };
  // Full strength only for marks that pass both highlights (type and link).
  const emph = p => typePass(p) && linkPass(p);
  const linkText = p => [p.wiki ? "Wikipedia" : "", p.archive ? "archive" : ""].filter(Boolean).join(" · ");

  // PART 114 — Phipps rings only where they tell members apart: while Phipps
  // Trainees and Staff is picked together with another cluster (the chart then
  // shows members of either). Picked alone, every mark drawn is a member, so a
  // ring on each would add nothing; not picked, there are no rings.
  const phippsRinged = () => state.clusters.has(PHIPPS_LABEL) && state.clusters.size > 1;

  // Analytical-cluster filter: OR within the section (member of any selected
  // cluster), AND with Correspondents shown. Filtering keeps each member at
  // the position the tier layout gave them, so nothing moves on toggle.
  function inClusters(p) {
    if (!state.clusters.size) return true;
    for (const c of P.clusters) if (state.clusters.has(c.label) && c.ids.has(p.id)) return true;
    return false;
  }
  const tierMin = k => TIERS.find(t => t.key === k).min;
  const countFor = k => P.people.filter(p => p.folders >= tierMin(k) && inClusters(p)).length;
  const personById = id => P.byId.get(id) || P.band.byId.get(id) || null;
  // The view on screen: Series I dots for the tier (narrowed by clusters),
  // plus the band marks when the band is on (narrowed by clusters too; the
  // folder threshold does not apply to people with no folders). One
  // Delaunay over both serves hover and click.
  function viewFor(base) {
    const nodes = state.clusters.size ? base.nodes.filter(d => inClusters(d.p)) : base.nodes;
    const bandBase = state.band ? bandLayout() : null;
    const band = bandBase ? bandBase.nodes.filter(d => inClusters(d.p)) : [];
    const all = band.length ? nodes.concat(band) : nodes;
    return { shown: nodes.map(d => d.p), nodes, band, bandShown: band.map(d => d.p), all,
             byId: new Map(all.map(n => [n.p.id, n])), base, bandBase };
  }
  function toggleCluster(label) {
    if (state.clusters.has(label)) state.clusters.delete(label); else state.clusters.add(label);
    render();
  }
  // PART 109 — clusters with no member in the new view or band setting are
  // dropped when the view changes, so a switch never lands on an empty chart.
  function pruneClusters() {
    [...state.clusters].forEach(l => {
      const c = P.clusters.find(x => x.label === l);
      if (!c || c.s1 + (state.band ? c.bandN : 0) === 0) state.clusters.delete(l);
    });
  }
  function swatchEl(fill) {
    const sw = MD.el("span", { class: "sw", "aria-hidden": "true" });
    if (fill) sw.style.background = fill; else sw.classList.add("hollow");

    return sw;
  }

  // -------- Sidebar (Individuals / Institutions template) ----------------- //
  function buildSidebar(rootEl) {
    const dom = state.dom;
    rootEl.classList.add("star-layout");
    const panel = MD.el("div", { class: "star-filters" });
    dom.panel = panel;
    // J-9 (D17): the search box comes after the ranked list (about 200 rows) in the Tab order; this button,
    // seen only while it has focus, goes straight to it
    panel.appendChild(MD.el("button", { type: "button", class: "skip-link",
      onclick: () => { if (state.dom.search) state.dom.search.focus(); } }, "Skip to the search box"));

    const closePopovers = () => {
      panel.querySelectorAll(".info-popover").forEach(p => p.hidden = true);
      panel.querySelectorAll(".info-btn.on").forEach(b => { b.classList.remove("on"); b.setAttribute("aria-expanded", "false"); });
    };
    const wireInfo = (btn, pop) => btn.addEventListener("click", ev => {
      ev.stopPropagation();
      const wasOpen = !pop.hidden;
      closePopovers();
      pop.hidden = wasOpen;
      btn.classList.toggle("on", !wasOpen);
      btn.setAttribute("aria-expanded", (!wasOpen).toString());
    });

    const panelHead = MD.el("div", { class: "panel-head" });
    panelHead.appendChild(MD.el("span", { class: "panel-title", text: "View" }));
    dom.panelActive = MD.el("span", { class: "panel-active-summary", text: "" });
    panelHead.appendChild(dom.panelActive);
    const headInfo = MD.el("button", { class: "info-btn panel-info-btn", type: "button",
      "aria-label": "How this view works", "aria-expanded": "false", title: "How this view works" }, "i");
    const headPop = MD.el("div", { class: "info-popover", role: "tooltip", hidden: true });
    headPop.innerHTML =
      "<b>How this view works.</b> One line per choice. Each line shows what is chosen; anything changed from " +
      "the default is a pill with its count, and its × removes it. Click a line to open its options, each with " +
      "its count; opening one line closes the others, and the <b>Ranked list</b> takes the rest of the panel. " +
      "<b>Folders</b> and <b>Clusters</b> decide who " +
      "is drawn. Clusters <em>add</em> within their line (OR: a member of any selected cluster), and " +
      "the two <em>narrow</em> each other (AND: a person must meet the folder step and be " +
      "in a selected cluster). <b>Types</b> and <b>Links</b> only dim: a picked type or " +
      "link keeps those people at full strength and fades everyone else in place; with both on, only people " +
      "passing both stay at full strength. Every option clears when clicked again. The <b>Ranked " +
      "list</b> lists everyone currently drawn. The <b>Individuals in institutions</b> switch under Folders " +
      "adds an outer band of the people named only inside institutions' folders; clusters narrow it too, the " +
      "folder threshold does not (they have no folders of their own). The search box above the chart finds " +
      "anyone, even someone outside the current view. <b>Reset</b> returns to the default view: all " +
      fmt(PREP.views.people.tierCount(DEFAULT_TIER)) + " people, no band, no clusters, no highlights, no " +
      "selection, full zoom-out. A click on Adolf Meyer's dot at the centre only clears the selected person " +
      "and closes the details panel.";
    wireInfo(headInfo, headPop);
    panelHead.appendChild(headInfo);
    panelHead.appendChild(headPop);
    dom.panelReset = MD.el("button", { class: "panel-reset", type: "button",
      title: "Return to the default view", onclick: resetView }, "Reset");
    panelHead.appendChild(dom.panelReset);
    panelHead.appendChild(MD.el("button", { class: "panel-collapse-btn", type: "button",
      title: "Collapse the sidebar", "aria-label": "Collapse sidebar", onclick: toggleSidebarCollapse }, "‹"));
    panel.appendChild(panelHead);

    dom.panelSections = MD.el("div", { class: "panel-sections" });
    panel.appendChild(dom.panelSections);
    dom.sections = {};
    function buildSection(key, title, popoverHtml, bodyBuilder) {
      const section = MD.el("div", { class: "section", "data-section": key, "data-open": "true" });
      const head = MD.el("div", { class: "section-head" });
      // J-9 (D5): the chevron, title and count are a real toggle button; the info button stays beside it
      const toggleBtn = MD.el("button", { type: "button", class: "section-toggle", "aria-expanded": "true" });
      toggleBtn.innerHTML = CHEVRON_SVG;
      toggleBtn.appendChild(MD.el("span", { class: "section-title", text: title }));
      const badge = MD.el("span", { class: "section-badge", text: "0" });
      toggleBtn.appendChild(badge);
      head.appendChild(toggleBtn);
      const infoBtn = MD.el("button", { class: "info-btn", type: "button",
        "aria-label": "About " + title, "aria-expanded": "false", title: "About this section" }, "i");
      head.appendChild(infoBtn);
      const pop = MD.el("div", { class: "info-popover", role: "tooltip", hidden: true });
      pop.innerHTML = popoverHtml;
      head.appendChild(pop);
      wireInfo(infoBtn, pop);
      head.addEventListener("click", ev => {
        if (ev.target.closest(".info-btn") || ev.target.closest(".info-popover")) return;
        section.setAttribute("data-open", section.getAttribute("data-open") === "true" ? "false" : "true");
        toggleBtn.setAttribute("aria-expanded", section.getAttribute("data-open"));
        setTimeout(updateScrollHints, 0);
      });
      section.appendChild(head);
      const body = MD.el("div", { class: "section-body" });
      section.appendChild(body);
      dom.sections[key] = { section, head, badge, body };
      bodyBuilder(body);
      return section;
    }

    // PART 117 — Variant C (PART 116 comparison): one line per choice. A
    // line shows what is chosen — anything changed from the default as a pill
    // with its count and a × to remove it — and opens to its options, each
    // with its count. Opening one line closes the others. The Ranked list
    // takes the rest of the height.
    const V = PREP.views, maxOf = v => v.people.length ? v.people[0] : null;
    const maxText = v => { const m = maxOf(v); return m ? "up to " + fmt(m.folders) + " folders (" + shortName(m.name) + ")" : ""; };
    dom.groups = {};
    function buildGroup(key, title, popoverHtml, bodyBuilder, grow) {
      const open = state.openGroup === key;
      const g = MD.el("div", { class: "vc-group" + (grow ? " grow" : ""), "data-group": key, "data-open": String(open) });
      // J-9 (D17): the line keeps its click (the whole line toggles for the mouse), but the keyboard control is
      // the chevron and title only (role=button), so the value pills' remove buttons and the info button are not
      // nested inside a button; the current value describes it
      const line = MD.el("div", { class: "vc-line", title: "Show or hide the " + title.toLowerCase() + " options" });
      const valueId = "vc-v-" + key;
      const toggleEl = MD.el("span", { class: "vc-toggle", role: "button", tabindex: "0", "aria-expanded": String(open),
        "aria-describedby": valueId });
      toggleEl.innerHTML = CHEVRON_SVG;
      toggleEl.appendChild(MD.el("span", { class: "t", text: title }));
      line.appendChild(toggleEl);
      const value = MD.el("span", { class: "v", id: valueId });
      line.appendChild(value);
      const infoBtn = MD.el("button", { class: "info-btn", type: "button", "aria-label": "About " + title,
        "aria-expanded": "false", title: "About " + title }, "i");
      const pop = MD.el("div", { class: "info-popover", role: "tooltip", hidden: true });
      pop.innerHTML = popoverHtml;
      wireInfo(infoBtn, pop);
      line.appendChild(infoBtn);
      line.appendChild(pop);
      const toggle = ev => { if (!ev.target.closest(".info-btn, .info-popover, .vc-pill .x")) setOpenGroup(key); };
      line.addEventListener("click", toggle);
      toggleEl.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggle(ev); } });
      g.appendChild(line);
      const body = MD.el("div", { class: "vc-body" });
      g.appendChild(body);
      bodyBuilder(body);
      dom.groups[key] = { el: g, line, toggle: toggleEl, value, body, grow: !!grow };
      dom.panelSections.appendChild(g);
      if (grow) body.addEventListener("scroll", updateScrollHints, { passive: true });
    }
    // A row of four buttons, each with its count (compact radio group).
    const seg = (items, onPick, label) => {
      const wrap = MD.el("div", { class: "vb-seg", role: "radiogroup", "aria-label": label });
      const btns = items.map(it => {
        const b = MD.el("button", { type: "button", role: "radio", "aria-checked": "false", "data-k": it.k, title: it.title || null,
          onclick: () => onPick(it.k) }, [MD.el("span", { class: "l", text: it.l }), MD.el("span", { class: "c", text: it.c || "" })]);
        wrap.appendChild(b);
        return b;
      });
      return [wrap, btns];
    };

    // PART 108 — which population the chart draws: four views, one choice.
    dom.viewItems = [
      { k: "people", l: "People", name: "People (Series I)", n: V.people.people.length, sub: "People (Series I): " + maxText(V.people) },
      { k: "II", l: "Series II", name: "Series II institutions", n: V.II.people.length, sub: "Series II institutions (societies and organizations): " + maxText(V.II) },
      { k: "III", l: "Series III", name: "Series III institutions", n: V.III.people.length, sub: "Series III institutions (corporate correspondence): " + maxText(V.III) },
      { k: "both", l: "II + III", name: "Series II + III institutions", n: V.both.people.length, sub: "Series II and III institutions together: " + maxText(V.both) }
    ];
    buildGroup("view", "View",
      "<b>People or institutions.</b> <b>People</b> are the " + fmt(V.people.people.length) + " Series I " +
      "correspondents, with folders filed under their own names. <b>Institutions</b> are the units of Series II " +
      "(societies and organizations) and Series III (corporate correspondence), one series or both together. " +
      "Click the chosen view again to go back to People. " +
      "People and institutions are never drawn together: the heaviest person has " + fmt(V.people.fMax) + " folders, " +
      "the heaviest institution " + fmt(V.both.fMax) + ", and on one scale every person would sit on the 1-folder " +
      "ring. Rings and dot sizes rescale to each view's own maximum, so read the ring labels. No unit appears in " +
      "both series. " + fmt(PREP.shared.groupings.length) + " catalogue groupings (Publishers, Bookdealers, Scientific " +
      "Suppliers and two Miscellaneous units) are not institutions and are not drawn. The Series II/III band of " +
      "individuals can be added in any view.",
      body => {
        const [wrap, btns] = seg(dom.viewItems.map(v => ({ k: v.k, l: v.l, c: fmt(v.n), title: v.sub })), setView, "People or institutions");
        dom.viewSeg = btns;
        body.appendChild(wrap);
        dom.viewCaption = MD.el("div", { class: "vb-caption" });
        body.appendChild(dom.viewCaption);
      });

    const n10 = P.tierCount("10"), n5 = P.tierCount("5"), n2 = P.tierCount("2");
    const single = P.people.filter(p => p.folders === 1).length;
    const f10 = P.people.filter(p => p.folders >= 10).reduce((s, p) => s + p.folders, 0);
    buildGroup("step", "Folders",
      "<b>Why these steps.</b> " + fmt(single) + " of the " + fmt(P.people.length) + " " + (P.isInst ? "institutions" : "correspondents") + " (" +
      Math.round(single * 100 / P.people.length) + "%) have a single folder, so drawing everyone buries the " +
      "heaviest. The view opens on <b>All</b>, the single-folder majority included, on the 1-folder ring. " +
      "<b>10+</b> keeps the " + fmt(n10) + " with 10 or more folders, who hold " +
      Math.round(f10 * 100 / P.totalFolders) + "% of all " + fmt(P.totalFolders) + " folders and can all be " +
      "named on the chart; <b>5+</b> shows " + fmt(n5) + "; <b>2+</b> is everyone with more than one folder (" +
      fmt(n2) + ")." +
      "<br><br><b>Individuals in institutions (off by default).</b> The finding aid also names people inside institutions' " +
      "folders (Series II and III). Switching this on adds " +
      (P.isInst
        ? "the " + fmt(P.band.people.length) + " people named there"
        : "the " + fmt(P.band.people.length) + " of them who are not already Series I correspondents") +
      " as grey diamonds in a " +
      "separate band beyond the 1-folder ring: all the same size, with no line to Meyer, placed around the " +
      "circle by the year of the earliest folder that names them. How many folders name them is in the " +
      "tooltip and the details panel, never in the distance or size. " +
      (P.isInst
        ? fmt(P.band.withSeries1) + " of them also have Series I folders of their own; this view draws no Series I " +
          "dots, so they are in the band here, and their tooltip and panel say so. <b>Hover a diamond</b> to draw a " +
          "line to every institution whose folders name that person (solid: their own institution, the one they are " +
          "listed under; dashed: another). <b>Hover an institution</b> to draw lines to everyone " +
          "its folders name. The lines stay drawn for the selected mark."
        : fmt(P.band.series1.size) + " more also have Series I folders; they stay as their Series I dot, and their " +
          "details panel lists the Series II/III folders too."),
      body => {
        body.appendChild(MD.el("div", { class: "vb-cap", text: "Folder step" }));
        const [wrap, btns] = seg(TIERS.map(t => ({ k: t.key, l: t.key === "all" ? "All" : t.key + "+",
          title: t.key === "all" && P.isInst ? "All institutions" : t.label })), setTier, "Folder step");
        dom.tierSeg = btns;
        body.appendChild(wrap);
        // PART 105 — opt-in Series II/III band.
        if (P.band.people.length) {
          dom.bandRow = MD.el("button", { class: "vb-toggle", type: "button", role: "switch",
            "aria-checked": "false", onclick: () => setBand(!state.band),
            title: "Add the people named only inside institutions' folders (Series II/III)" }, [
            MD.el("span", { class: "star-band-box", "aria-hidden": "true" }),
            MD.el("span", { class: "row-label", text: "Individuals in institutions" }),
            MD.el("span", { class: "row-count", text: fmt(P.band.people.length) })
          ]);
          body.appendChild(dom.bandRow);
          body.appendChild(MD.el("div", { class: "vb-caption vb-band-sub", text: P.isInst
            ? "Named in an institution's folder; " + P.band.withSeries1 + " also have Series I folders."
            : "Named in an institution's folder; no folders of their own." }));
        }
      });

    buildGroup("clusters", "Clusters",
      (P.phipps && P.phipps.roster ? "<b>Phipps Staff &amp; Trainees</b>, pinned first, is the Phipps cohort — the " +
      "Individuals tab's Series &amp; Status option of the same name: the <b>" + fmt(P.phipps.roster) + "</b> people of " +
      "the researcher's cohort master database" + (cohortMasterRows() ? " (" + fmt(cohortMasterRows()) + " rows, less " +
      "Adolf Meyer, Henry M. Hurd and John C. Whitehorn, none of whom Meyer trained)" : "") + ". Of those " + fmt(P.phipps.roster) + ", " +
      fmt(PREP.views.people.clusters.find(c => c.pinned).s1) + " are Series I correspondents. Click the row to show " +
      "only them. Pick it together with another cluster and the chart shows members of either; Phipps members then " +
      "carry a <b>navy ring</b>, so they stand out in the mixed set. Picked alone, every dot drawn is a member, so " +
      "there are no rings. The other " + fmt(P.phipps.rosterOnly) + " have no folders and are not drawn. " +
      fmt([...new Set(P.phippsRoster.values())].filter(c => /^LOW/.test(String(c.match_confidence || ""))).length) + " of the " +
      "roster's links to a Series I record are marked LOW confidence in the roster (surname only); their details " +
      "panel says so. Institutions are not members. " + (function () {
        const inBand = PREP.views.both.band.people.filter(q => q.phipps).map(q => q.name);
        return inBand.length ? "In the institution views, " + inBand.join(", ") + (inBand.length > 1 ? " are" : " is") +
          " in the band (named in institutions' folders), outlined in navy when the rings are on." : "";
      })() +
      "<br><br>" : "") +
      "<b>Analytical clusters.</b> The same " + P.clusters.filter(c => !c.pinned).length + " sets as the Individuals tab: the " +
      "topic clusters (each defined on the Clusters or About tab), <b>Canadian Connections</b>, <b>2nd Generation " +
      "Lineage</b>, and four groupings by the stages of Meyer's career (JHU Founding Generation, JHU Contemporaries, " +
      "Worcester Era, New York Years). Counts are members <em>on this chart</em>, that is Series I " +
      "correspondents, plus individuals in institutions while that band is on; the Individuals tab also counts " +
      "co-named correspondents, so its numbers can be higher. <em>Choices add within this line (OR)</em>: the chart shows anyone in " +
      "any selected cluster. <em>With Folders they narrow (AND)</em>: members must also meet the " +
      "<b>Folders</b> step, whose counts update to show how many members each step " +
      "holds. Non-members are removed; members stay exactly where they were.",
      body => {
        const lb = MD.el("div", { class: "listbox star-cluster-list", role: "group", "aria-label": "Analytical clusters" });
        dom.clusterRows = P.clusters.map(c => {
          const row = MD.el("button", { class: "row" + (c.pinned ? " star-cluster-pinned" : ""), type: "button", "aria-pressed": "false", "data-k": c.label,
            onclick: () => toggleCluster(c.label) }, [
            c.pinned
              ? MD.el("span", { class: "row-label" }, [c.label, MD.el("span", { class: "star-band-sub",
                  text: P.isInst
                    ? "no institution is a member" + (c.bandN ? "; " + c.bandN + " in the Series II/III band" : "")
                    : fmt(P.phipps.roster) + " in the cohort; " + fmt(c.s1) + " drawn here; ringed when picked with another cluster" })])
              : MD.el("span", { class: "row-label", text: c.label }),
            MD.el("span", { class: "row-count", text: fmt(c.s1) })
          ]);
          lb.appendChild(row);
          return row;
        });
        body.appendChild(lb);
      }, true);

    const nTypes = P.typeCounts.length;
    buildGroup("types", "Types",
      "<b>Institution types.</b> Dots are coloured by the type of each person's main institution. Each of the " + nTypes + " types on this chart has its " +
      "own colour. Types are ranked by how many of the " + fmt(P.people.length) + " correspondents have them " +
      "as their main institution, and the palette gives the most common types the colours that are easiest " +
      "to tell apart, including for colour-blind readers. Further down the list some pairs look alike, " +
      "especially with colour-blindness; the type is always named when you hover a dot, in the ranked list " +
      "and in the details panel. People with no institution recorded are light grey dots: a neutral, not a type colour. Individuals " +
      "in institutions (when that band is on) are always grey diamonds; their institution's type is named on hover " +
      "and in the details panel. Colours stay fixed " +
      "whichever view you choose. Pick one type to pick those people out: they keep their colour and " +
      "everyone else is dimmed in place (Series II/III diamonds of that institution type stay too). Click the " +
      "type again, or <b>Every type in its own colour</b>, to go back. Works alongside Links. " +
      "Counts are across all correspondents.",
      body => {
        const lb = MD.el("div", { class: "listbox star-colour-list", role: "radiogroup", "aria-label": "Institution types" });
        dom.colourRows = [];
        const addRow = (k, label, n, type, cls) => {
          const sw = cls === "row-lead"
            ? MD.el("span", { class: "sw-trio", "aria-hidden": "true" },
                P.typeCounts.slice(0, 5).map(([t]) => { const s = MD.el("span", { class: "sw" }); s.style.background = P.typeColour.get(t); return s; }))
            : swatchEl(null);
          const row = MD.el("button", { class: "row" + (cls ? " " + cls : ""), type: "button", role: "radio",
            "data-k": k, onclick: () => setColour(k) }, [
            sw,
            MD.el("span", { class: "row-label", text: label }),
            MD.el("span", { class: "row-count", text: n == null ? "" : fmt(n) })
          ]);
          row._type = type;                 // undefined for the lead row
          row._sw = cls === "row-lead" ? null : sw;
          lb.appendChild(row);
          dom.colourRows.push(row);
        };
        addRow("all", "Every type in its own colour", null, undefined, "row-lead");
        P.typeCounts.forEach(([t, n]) => addRow("type:" + t, t, n, t));
        addRow("type:__none", "No institution recorded", P.noInstitution, null, "row-none");
        body.appendChild(lb);
      }, true);

    // PART 106 — Online links: a highlight like Institution Types, so it
    // sits right below it, after the sections that decide who is drawn.
    const linkCount = o => (o.test ? P.people.filter(o.test).length : 0);
    buildGroup("links", "Links",
      "<b>Online links.</b> Picks out people whose record carries a link you can follow: a " +
      "<b>Wikipedia</b> article, or an <b>archive</b> link (a finding aid or catalogue entry for their " +
      "papers held elsewhere, such as Yale or the Chesney Archives). Like Types, it removes no " +
      "one: everyone else is dimmed where they stand. It works alongside Types, which dims the " +
      "same way, so with one type picked there only the people of that type who also have the link stay at " +
      "full strength. An archive name recorded without a link does not " +
      "count. Counts are across all " + fmt(P.people.length) + " Series I correspondents, plus the " +
      "Series II/III band while it is on. The details panel gives the links themselves.",
      body => {
        const grid = MD.el("div", { class: "vb-chips", role: "radiogroup", "aria-label": "Online links" });
        dom.linkRows = LINK_OPTIONS.map(o => {
          const row = MD.el("button", { class: "vb-chip", type: "button", role: "radio", "aria-checked": "false",
            "data-k": o.key, title: o.label, onclick: () => setLinks(o.key) }, [
            MD.el("span", { class: "l", text: LINK_SHORT[o.key] || o.label }),
            MD.el("span", { class: "c row-count", text: "" })
          ]);
          row._opt = o;
          grid.appendChild(row);
          return row;
        });
        body.appendChild(grid);
      });

    dom.panelSections.appendChild(buildSection("list", "Ranked list",
      "<b>Ranked list.</b> Everyone currently drawn, ranked by folder count; ties share a rank. Click a " +
      "row to select that person and open their details. The list carries the same information as the " +
      "chart for readers who cannot use the colours or the circle.",
      body => {
        dom.list = MD.el("div", { class: "star-list" });
        body.appendChild(dom.list);
      }));
    rootEl.appendChild(panel);
    dom.sections.list.body.addEventListener("scroll", updateScrollHints, { passive: true });

    const strip = MD.el("div", { class: "star-filters-collapsed" });
    strip.appendChild(MD.el("button", { class: "panel-expand-btn", type: "button", title: "Show the sidebar",
      onclick: toggleSidebarCollapse }, "View ›"));
    rootEl.appendChild(strip);

    // One document listener for the life of the page (the sidebar is rebuilt
    // on every view change); it closes whatever popovers are open.
    if (!MD.__starPopoverCloser) {
      MD.__starPopoverCloser = true;
      document.addEventListener("click", ev => {
        if (ev.target.closest(".star-filters .info-btn, .star-filters .info-popover")) return;
        const p = state.dom.panel;
        if (!p) return;
        p.querySelectorAll(".info-popover").forEach(x => x.hidden = true);
        p.querySelectorAll(".info-btn.on").forEach(b => { b.classList.remove("on"); b.setAttribute("aria-expanded", "false"); });
      });
    }
  }

  // Fade the bottom edge of a scrolling section body only while rows remain below.
  function updateScrollHints() {
    const d = state.dom;
    if (!d.sections || !d.sections.list) return;
    [d.sections.list.body].concat(Object.values(d.groups || {}).filter(g => g.grow).map(g => g.body)).forEach(b => {
      b.classList.toggle("has-more", b.scrollTop + b.clientHeight < b.scrollHeight - 2);
    });
  }
  // PART 117 — one line open at a time; clicking the open one closes it.
  function setOpenGroup(key) {
    state.openGroup = state.openGroup === key ? null : key;
    Object.entries(state.dom.groups || {}).forEach(([k, g]) => {
      const open = k === state.openGroup;
      g.el.setAttribute("data-open", String(open));
      (g.toggle || g.line).setAttribute("aria-expanded", String(open));
    });
    setTimeout(updateScrollHints, 0);
  }

  function toggleSidebarCollapse() {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    state.fsCollapsed = false;                     // PART 309: the reader's choice now stands
    try { localStorage.setItem(SIDEBAR_COLLAPSED_LS_KEY, state.sidebarCollapsed ? "1" : "0"); } catch (e) { /* ignore */ }
    applyCollapsedState();
    rebuildChart();
  }
  function applyCollapsedState() {
    const rootEl = document.getElementById("network-app");
    if (rootEl) rootEl.classList.toggle("sidebar-collapsed", state.sidebarCollapsed);
  }

  function updateSidebarStates() {
    const d = state.dom;
    if (!d.groups) return;
    d.viewSeg.forEach(b => { const on = b.dataset.k === state.view; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); });
    d.viewCaption.textContent = (d.viewItems.find(v => v.k === state.view) || {}).sub || "";
    d.tierSeg.forEach(b => {
      const on = b.dataset.k === state.tier, n = countFor(b.dataset.k);     // narrowed by clusters
      b.classList.toggle("on", on);
      b.classList.toggle("is-empty", n === 0);
      b.setAttribute("aria-checked", String(on));
      b.querySelector(".c").textContent = fmt(n);
    });
    const bandN = state.clusters.size ? P.band.people.filter(inClusters).length : P.band.people.length;
    if (d.bandRow) {
      d.bandRow.classList.toggle("is-active", state.band);
      d.bandRow.setAttribute("aria-checked", String(state.band));
      d.bandRow.querySelector(".row-count").textContent = fmt(bandN);
    }
    const anyCluster = state.clusters.size > 0;
    const clusterN = c => c.s1 + (state.band ? c.bandN : 0);
    d.clusterRows.forEach((r, i) => {
      const on = state.clusters.has(r.dataset.k);
      r.classList.toggle("is-active", on);
      r.classList.toggle("is-dim", anyCluster && !on);      // same treatment as the Individuals tab
      r.setAttribute("aria-pressed", String(on));
      const c = P.clusters[i], n = clusterN(c);
      r.querySelector(".row-count").textContent = fmt(n);
      // PART 109 — a cluster with no one in this view would empty the chart:
      // it cannot be picked (a picked one can still be clicked off).
      r.disabled = n === 0 && !on;
      r.classList.toggle("is-empty", n === 0);
      r.title = n === 0 ? (c.pinned && P.isInst ? "The Phipps Staff & Trainees are people; switch to People (Series I) to pick them out"
        : "No one in this view is in this cluster" + (state.band || !c.bandN ? "" : " (turn on the Series II/III band to add " + c.bandN + ")")) : "";
    });
    d.colourRows.forEach(r => {
      const on = r.dataset.k === state.colour;
      r.classList.toggle("is-active", on);
      r.setAttribute("aria-checked", String(on));
      if (r._sw) r._sw.style.background = typeFill(r._type);    // swatch = what this type draws in
    });
    const drawn = current ? current.shown.length + current.bandShown.length : 0;
    d.sections.list.badge.textContent = fmt(drawn);
    const band = state.band ? P.band.people : [];
    const linkN = o => P.people.filter(o.test).length + band.filter(o.test).length;
    d.linkRows.forEach(r => {
      const on = r.dataset.k === state.links;
      r.classList.toggle("on", on);
      r.setAttribute("aria-checked", String(on));
      if (r._opt.test) r.querySelector(".row-count").textContent = fmt(linkN(r._opt));
    });

    // The one-line summaries: defaults in plain text, changes as pills.
    const plain = t => MD.el("span", { class: "vc-plain", text: t });
    const pill = (text, n, onRemove, swatch) => {
      const sw = swatch ? MD.el("span", { class: "sw", "aria-hidden": "true" }) : null;
      if (sw) sw.style.background = swatch;
      return MD.el("span", { class: "vc-pill", title: text }, [sw, MD.el("span", { class: "n", text }),
        n == null ? null : MD.el("span", { class: "c", text: fmt(n) }),
        MD.el("button", { class: "x", type: "button", title: "Remove: " + text, "aria-label": "Remove " + text,
          onclick: ev => { ev.stopPropagation(); onRemove(); } }, "×")]);
    };
    const put = (key, kids) => { const v = d.groups[key].value; MD.empty(v); kids.forEach(k => k && v.appendChild(k)); };
    const vi = d.viewItems.find(v => v.k === state.view);
    put("view", [state.view === "people" ? plain(vi.name + " · " + fmt(vi.n)) : pill(vi.name, vi.n, () => setView("people"))]);
    put("step", [
      state.tier === DEFAULT_TIER ? plain("All · " + fmt(countFor(DEFAULT_TIER))) : pill(state.tier + "+ folders", countFor(state.tier), () => setTier(DEFAULT_TIER)),
      !P.band.people.length ? null : state.band ? pill("Individuals in institutions", bandN, () => setBand(false)) : plain("· no band")
    ]);
    put("clusters", anyCluster
      ? P.clusters.filter(c => state.clusters.has(c.label)).map(c => pill(c.label, clusterN(c), () => toggleCluster(c.label)))
      : [plain("none")]);
    if (state.colour === "all") put("types", [plain("every type in its own colour")]);
    else {
      const t = state.colour.slice(5), none = t === "__none";
      put("types", [pill(none ? "No institution recorded" : t, none ? P.noInstitution : (P.typeCounts.find(([x]) => x === t) || [])[1],
        () => setColour("all"), typeFill(none ? null : t))]);
    }
    const lo = LINK_OPTIONS.find(o => o.key === state.links);
    put("links", [state.links === "off" ? plain("no highlight") : pill(LINK_SHORT[lo.key] || lo.label, linkN(lo), () => setLinks("off"))]);

    const changed = (state.view !== "people") + (G && G.zt && G.zt.k > 1.05 ? 1 : 0) + (state.tier !== DEFAULT_TIER) + state.band + (state.colour !== "all") + (state.links !== "off") +
      state.clusters.size + (state.selected ? 1 : 0);
    d.panelActive.textContent = changed ? "· " + changed + " changed" : "";
    d.panelReset.disabled = changed === 0 && !(d.search && d.search.value);
  }

  // The default view. Used by the Reset button and by a click on Adolf
  // Meyer's centre dot (PART 110). Clears: view (back to People), folder
  // step (10+), clusters, the band, the type and link highlights, the
  // selection and its details panel, the search box, the ranked list's
  // extra pages, and zoom (1×). Leaves alone: whether the sidebar is
  // collapsed, which sidebar sections are open, full-screen mode and the
  // page's scroll position.
  function resetView() {
    const viewChanged = state.view !== "people", bandChanged = state.band;
    state.view = "people";
    state.tier = DEFAULT_TIER;
    state.band = false;
    state.colour = "all";
    state.links = "off";
    state.clusters.clear();
    state.selected = null;
    state.hover = null;
    if (state.dom.search) state.dom.search.value = "";
    hideHits(); hideTip();
    MD.closeDrawer();
    if (viewChanged) { switchView(); return; }     // rebuilds the chart at 1×
    if (G && G.zoom && zk() > 1.0001) { G.svg.interrupt(); G.svg.call(G.zoom.transform, d3.zoomIdentity); }
    if (bandChanged) rebuildChart(); else render();
    if (STANDALONE) try { history.replaceState(null, "", "?view=people"); } catch (e) { /* ignore */ }
  }

  // -------- Chart area ------------------------------------------------------ //
  function buildChartArea(rootEl) {
    const dom = state.dom;
    const area = MD.el("div", { class: "star-chart-area" });
    dom.area = area;
    const bar = MD.el("div", { class: "table-tools-bar" });
    const searchWrap = MD.el("div", { class: "star-search" });
    dom.search = MD.el("input", { type: "search", class: "table-search", autocomplete: "off",
      placeholder: P.isInst ? "Find an institution (name or unit, e.g. II/353)" : "Find a correspondent (name or unit, e.g. I/595)",
      "aria-label": P.isInst ? "Find an institution" : "Find a correspondent" });
    dom.hits = MD.el("div", { class: "star-hits", hidden: true });
    searchWrap.appendChild(dom.search);
    searchWrap.appendChild(dom.hits);
    bar.appendChild(searchWrap);
    dom.meta = MD.el("span", { class: "table-meta" });
    bar.appendChild(dom.meta);

    const fsControl = MD.el("span", { class: "md-fs-control" });
    const fsBtn = MD.el("button", { type: "button", class: "md-fullscreen-btn",
      title: "Full screen (Esc to exit)", "aria-label": "Toggle full screen" });
    fsBtn.innerHTML =
      '<svg class="fs-enter" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M2.5 6V2.5H6M14 6V2.5H10.5M2.5 10v3.5H6M14 10v3.5H10.5"/></svg>' +
      '<svg class="fs-exit" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M6 2.5V6H2.5M10.5 2.5V6H14M6 14v-3.5H2.5M10.5 14v-3.5H14"/></svg>' +
      '<span class="fs-label">Full screen</span>';
    fsBtn.addEventListener("click", () => {
      if (document.fullscreenElement === rootEl) document.exitFullscreen?.();
      else if (document.fullscreenElement) document.exitFullscreen?.().then(() => rootEl.requestFullscreen?.());
      else rootEl.requestFullscreen?.();
    });
    fsControl.appendChild(fsBtn);
    bar.appendChild(fsControl);
    dom.fsControl = fsControl;
    area.appendChild(bar);

    // PART 110 — the centre dot is the way back; the biography moves here.
    area.appendChild(MD.el("div", { class: "star-reset-hint" }, [
      MD.el("span", { class: "star-reset-dot", "aria-hidden": "true" }),
      MD.el("span", { text: "Click Adolf Meyer's dot at the centre to clear the selected person and close the details panel. Filters, highlights, zoom and the view stay as they are; Reset, at the top of the sidebar, clears everything." }),
      MD.el("button", { type: "button", class: "star-about-meyer", onclick: () => openMeyerDrawer() }, "About Adolf Meyer")
    ]));
    dom.status = MD.el("div", { class: "star-status", "aria-live": "polite" });
    area.appendChild(dom.status);
    dom.plot = MD.el("div", { class: "star-plot" });
    area.appendChild(dom.plot);
    dom.legend = MD.el("div", { class: "star-legend" });
    area.appendChild(dom.legend);
    rootEl.appendChild(area);

    dom.tip = MD.el("div", { class: "star-tip", hidden: true });
    rootEl.appendChild(dom.tip);

    // search
    dom.search.addEventListener("input", () => {
      const s = dom.search.value.trim().toLowerCase();
      MD.empty(dom.hits);
      updateSidebarStates();
      if (s.length < 2) { hideHits(); return; }
      const pool = state.band ? P.people.concat(P.band.people) : P.people;
      const found = pool.filter(p => p.name.toLowerCase().includes(s) || p.id.toLowerCase() === s ||
        (p.band && p.kcIds.some(k => k.toLowerCase() === s))).slice(0, 12);
      found.forEach(p => dom.hits.appendChild(MD.el("button", { type: "button", class: "star-hit",
        onclick: () => pickFromSearch(p) }, [
        MD.el("span", { class: "n", text: p.name }),
        MD.el("span", { class: "m", text: p.band
          ? p.units.join(", ") + " · " + namedText(p)
          : p.id + " · " + p.folders + " " + plural(p.folders, "folder", "folders") })
      ])));
      if (!found.length) dom.hits.appendChild(MD.el("div", { class: "star-hit-empty",
        text: state.band ? "No one on the chart matches." : (P.isInst ? "No institution in this view matches." :
          "No Series I correspondent matches. (Individuals in institutions are searchable once that band is on.)") }));
      dom.hits.hidden = false;
    });
    dom.search.addEventListener("keydown", ev => {
      if (ev.key === "Enter") { const b = dom.hits.querySelector("button"); if (b) b.click(); }
      if (ev.key === "Escape") hideHits();
    });
    document.addEventListener("click", ev => { if (!ev.target.closest(".star-search")) hideHits(); });

    // fullscreen: resize the chart and keep the shared drawer + tooltip visible
    document.addEventListener("fullscreenchange", () => {
      const fs = document.fullscreenElement === rootEl;
      fsControl.classList.toggle("is-fs", fs);
      const drawer = document.querySelector(".detail-drawer");
      if (drawer) (fs ? rootEl : document.body).appendChild(drawer);
      // PART 309 — 900 px wide or less the sidebar stacks above the chart, so full screen opens with
      // it collapsed ("View ›" opens it). The reader's own setting is not saved over, and comes back
      // on leaving full screen unless they toggle the sidebar meanwhile.
      if (fs && !state.sidebarCollapsed && window.matchMedia("(max-width: 900px)").matches) {
        state.fsCollapsed = true; state.sidebarCollapsed = true; applyCollapsedState();
      } else if (!fs && state.fsCollapsed) {
        state.fsCollapsed = false; state.sidebarCollapsed = false; applyCollapsedState();
      }
      setTimeout(rebuildChart, 0);
    });
  }
  function hideHits() { if (state.dom.hits) state.dom.hits.hidden = true; }
  function pickFromSearch(p) {
    hideHits();
    state.dom.search.value = p.name;
    select(p.id);
  }

  // -------- Geometry + layout ---------------------------------------------- //
  // PART 308 — in full screen the chart takes the height the chart area has left
  // once its bar, hint, status line and legend are laid out. It was innerHeight − 190,
  // which ran its foot 80–220 px under the legend; the plot no longer shrinks under
  // the legend either (style.css, Fullscreen), so a later, taller legend scrolls.
  function fsPlotHeight() {
    const area = state.dom.area, cs = getComputedStyle(area);
    let h = area.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    for (const el of area.children) {
      if (el === state.dom.plot) continue;
      const s = getComputedStyle(el);
      if (s.position === "absolute" || s.position === "fixed") continue;
      h -= el.offsetHeight + parseFloat(s.marginTop) + parseFloat(s.marginBottom);
    }
    return Math.floor(h);
  }
  function geometry() {
    const rootEl = document.getElementById("network-app");
    const plotW = state.dom.plot.clientWidth || 860;
    const fs = document.fullscreenElement === rootEl;
    const cap = fs ? Math.max(480, fsPlotHeight()) : 900;
    const size = Math.max(480, Math.min(cap, plotW));
    const cx = size / 2, cy = size / 2;
    // rEdge = outer edge of the data; the date axis sits just outside it.
    // With the Series II/III band on, the Series I rings give up BAND_W px
    // and the band takes the outermost lane (PART 105).
    const band = state.band;
    const rEdge = size / 2 - 66;
    const rOut = band ? rEdge - BAND_W : rEdge, rIn = Math.max(72, size * 0.12);
    const rScale = f => rOut - (rOut - rIn) * Math.log(f) / Math.log(P.fMax);
    const sz = d3.scaleSqrt().domain([1, P.fMax]).range([2, size / 70]);
    const span = 360 - GAP_DEG;
    const angleOf = y => (-90 + GAP_DEG / 2 + (y - YEARS[0]) / (YEARS[1] + 1 - YEARS[0]) * span) * Math.PI / 180;
    return { size, cx, cy, rEdge, rOut, rIn, rScale, angleOf, band,
             bandIn: rOut + 20, bandOut: rEdge - 4,     // 20px clear of pushed-out 1-folder dots
             nodeR: p => p.band ? BAND_MARK : sz(p.folders) };
  }
  // PART 108 — institution names can run to 90 characters; on the chart
  // they are shortened (full names in the tooltip, list and details panel).
  // Recurring parent bodies are abbreviated and the unit's own last part is
  // kept, so "NRC: Committee on Medico-Legal…" and "NRC: All Committees" stay
  // distinct; "originating from / formerly / subsequently" asides are dropped.
  const ABBR = [
    [/^National Committee for Mental Hygiene/, "NCMH"], [/^National Research Council/, "NRC"],
    [/^Johns Hopkins University School of Medicine/, "JHU Medicine"],
    [/^Johns Hopkins University School of Hygiene and Public Health/, "JHU Hygiene & Public Health"],
    [/^Johns Hopkins University/, "JHU"], [/^Johns Hopkins Hospital/, "JHH"]
  ];
  const chartName = p => {
    if (!p.inst) return p.name;
    const parts = String(p.name).replace(/\s*\([^)]*\)/g, "").split(/,\s*/)
      .filter((t, i) => t && !(i && /^(originating|formerly|subsequently|later)\b/i.test(t)));
    let n = parts.join(", ");
    for (const [re, ab] of ABBR) {
      if (re.test(parts[0])) { const head = parts[0].replace(re, ab).trim(); n = parts.length > 1 ? head + ": " + parts[parts.length - 1] : head; break; }
    }
    return shortName(n, 30);
  };
  function ringValues() {
    const std = RING_FOLDERS.filter(f => f < P.fMax && (G.rScale(f) - G.rScale(P.fMax) >= 14 || f === 1));
    return P.fMax > 1 ? std.concat([P.fMax]) : std;
  }
  const undatedAngle = ix => (-90 + 1.5 + (ix % 17) * (GAP_DEG / 2 - 3) / 16) * Math.PI / 180;
  function ideal(p, undatedIx) {
    if (p.y0 == null) return { a: undatedAngle(undatedIx), r: G.rScale(p.folders) };
    return { a: G.angleOf(Math.min(Math.max(p.y0, YEARS[0]), YEARS[1]) + 0.5), r: G.rScale(p.folders) };
  }
  function layoutFor(tierKey) {
    const key = state.view + ":" + tierKey + "@" + G.size + (G.band ? "+band" : "");
    if (state.layouts.has(key)) return state.layouts.get(key);
    const min = TIERS.find(t => t.key === tierKey).min;
    const shown = P.people.filter(p => p.folders >= min);
    let undatedIx = 0;
    const nodes = shown.map(p => {
      const { a, r } = ideal(p, p.y0 == null ? undatedIx++ : 0);
      const x = G.cx + Math.cos(a) * r, y = G.cy + Math.sin(a) * r;
      return { p, tx: x, ty: y, tr: r, x, y };
    });
    const out = { shown, nodes, byId: new Map(nodes.map(n => [n.p.id, n])) };
    state.layouts.set(key, out);
    // Push overlapping dots apart while holding each to its folder ring.
    const big = nodes.length > 1000;
    relaxLayout(out, { cx: G.cx, cy: G.cy, sR: big ? 0.9 : 0.6, sXY: big ? 0.05 : 0.12, iter: big ? 1 : 4, ticks: big ? 90 : 320,
      cr: nodes.map(d => G.nodeR(d.p) + (big ? 0.35 : 2)) });
    return out;
  }
  // -------- PART 119: the overlap nudge, off the main thread -------------- //
  // relaxRun is the whole force layout on plain arrays. It runs inside a Web
  // Worker for the big layouts (the source below is sent to the worker as
  // text), and on the page for the small ones or if a worker cannot start.
  // Same forces, same order, same deterministic d3-force random source as the
  // PART 99-118 code, so the settled positions are the same as before.
  function relaxRun(d3lib, m, send) {
    const n = m.tx.length, nodes = new Array(n);
    for (let i = 0; i < n; i++) nodes[i] = { x: m.tx[i], y: m.ty[i], tx: m.tx[i], ty: m.ty[i], tr: m.tr[i], cr: m.cr[i] };
    const sim = d3lib.forceSimulation(nodes)
      .force("r", d3lib.forceRadial(d => d.tr, m.cx, m.cy).strength(m.sR))
      .force("x", d3lib.forceX(d => d.tx).strength(m.sXY))
      .force("y", d3lib.forceY(d => d.ty).strength(m.sXY))
      .force("c", d3lib.forceCollide(d => d.cr).strength(1).iterations(m.iter))
      .stop();
    const post = (t, done) => {
      const xy = new Float64Array(2 * n);
      for (let i = 0; i < n; i++) { xy[2 * i] = nodes[i].x; xy[2 * i + 1] = nodes[i].y; }
      send(xy, t, done);
    };
    for (let t = 1; t <= m.ticks; t++) {
      sim.tick();
      if (m.clamp) {
        for (let i = 0; i < n; i++) {
          const d = nodes[i], dx = d.x - m.cx, dy = d.y - m.cy, r = Math.hypot(dx, dy) || 1;
          const rr = Math.min(Math.max(r, m.clamp[0]), m.clamp[1]);
          if (rr !== r) { d.x = m.cx + dx / r * rr; d.y = m.cy + dy / r * rr; }
        }
      }
      if (t === m.ticks || (m.every && t % m.every === 0)) post(t, t === m.ticks);
    }
  }
  function relaxWorkerMain() {
    self.onmessage = function (e) {
      const m = e.data;
      if (m.type === "init") {
        try { importScripts(m.d3); self.postMessage({ type: "ready" }); }
        catch (err) { self.postMessage({ type: "fail", error: String(err) }); }
        return;
      }
      relaxRun(self.d3, m, (xy, t, done) => self.postMessage({ type: "tick", id: m.id, t, done, xy }, [xy.buffer]));
    };
  }
  const RELAX_ASYNC_MIN = 150;            // layouts this big go to the worker
  let relaxer = null;                     // null: not tried; false: unavailable
  function getRelaxer() {
    if (relaxer !== null) return relaxer;
    relaxer = false;
    try {
      const tag = [...document.querySelectorAll("script[src]")].find(sc => /\/d3(@[^/]*)?\/|d3(\.min)?\.js/.test(sc.src));
      if (!tag || typeof Worker === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") return relaxer;
      const code = relaxRun.toString() + ";\n(" + relaxWorkerMain.toString() + ")();";
      const worker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
      const jobs = new Map();
      let seq = 0, alive = true;
      const fallBack = () => {                // the worker died: finish its jobs here
        if (!alive) return;
        alive = false; relaxer = false;
        try { worker.terminate(); } catch (e) { /* ignore */ }
        jobs.forEach(j => relaxRun(window.d3, Object.assign({}, j.m, { every: 0 }), xy => { applyXY(j.out, xy); j.out.pending = false; onSettle(j.out, true); }));
        jobs.clear();
      };
      worker.onmessage = e => {
        const m = e.data;
        if (m.type === "fail") { console.warn("[network] layout worker unavailable, laying out on the page:", m.error); fallBack(); return; }
        if (m.type !== "tick") return;
        const j = jobs.get(m.id);
        if (!j) return;
        applyXY(j.out, m.xy);
        if (m.done) { jobs.delete(m.id); j.out.pending = false; }
        onSettle(j.out, m.done);
      };
      worker.onerror = ev => { if (ev && ev.preventDefault) ev.preventDefault(); fallBack(); };
      worker.postMessage({ type: "init", d3: tag.src });
      relaxer = { run(out, m) { const id = ++seq; jobs.set(id, { out, m }); worker.postMessage(Object.assign({ id }, m)); } };
    } catch (e) { relaxer = false; }
    return relaxer;
  }
  function applyXY(out, xy) {
    const nodes = out.nodes;
    for (let i = 0; i < nodes.length; i++) { nodes[i].x = xy[2 * i]; nodes[i].y = xy[2 * i + 1]; }
  }
  // Lay out `out` (its nodes start at their exact spots). Big layouts go to
  // the worker and report every few ticks; the chart redraws as they settle.
  function relaxLayout(out, prm) {
    const nodes = out.nodes, n = nodes.length;
    const m = Object.assign({}, prm, {
      tx: Float64Array.from(nodes, d => d.tx), ty: Float64Array.from(nodes, d => d.ty),
      tr: Float64Array.from(nodes, d => d.tr), cr: Float64Array.from(prm.cr) });
    const w = n >= RELAX_ASYNC_MIN ? getRelaxer() : false;
    if (w) {
      out.pending = true;
      out.settleStart = performance.now();
      w.run(out, Object.assign(m, { every: Math.max(2, Math.round(prm.ticks / 30)) }));
      return;
    }
    relaxRun(window.d3, Object.assign(m, { every: 0 }), xy => applyXY(out, xy));
  }
  // Redraw while a layout on screen settles: the marks only (one frame at a
  // time); when it is done, the labels are placed again and the notes redone.
  let settleFrame = 0;
  function onSettle(out, done) {
    if (!G || !current || (current.base !== out && current.bandBase !== out)) return;
    if (done) {
      if (settleFrame) { cancelAnimationFrame(settleFrame); settleFrame = 0; }
      placeLabels(); paint(); drawOverlay(); renderNotes();
      if (!out.pending && !(current.base.pending || (current.bandBase && current.bandBase.pending))) {
        try { performance.mark("star-layout-settled"); } catch (e) { /* ignore */ }
      }
      return;
    }
    if (settleFrame) return;
    settleFrame = requestAnimationFrame(() => { settleFrame = 0; if (G && current) { paint(); drawOverlay(); } });
  }

  // PART 105 — band layout: every mark aims at the band's mid radius and the
  // angle of the earliest folder naming the person (undated: the gap at the
  // top, as for Series I). Marks are pushed apart and kept inside the band.
  function bandLayout() {
    const key = "band@" + G.size + (P.isInst ? ":inst" : "");
    if (state.layouts.has(key)) return state.layouts.get(key);
    const { cx, cy, bandIn, bandOut } = G, mid = (bandIn + bandOut) / 2;
    let undatedIx = 0;
    const nodes = P.band.people.map(p => {
      const a = p.y0 == null ? undatedAngle(undatedIx++) : G.angleOf(Math.min(Math.max(p.y0, YEARS[0]), YEARS[1]) + 0.5);
      const x = cx + Math.cos(a) * mid, y = cy + Math.sin(a) * mid;
      return { p, ta: a, tx: x, ty: y, tr: mid, x, y };
    });
    const out = { nodes, byId: new Map(nodes.map(n => [n.p.id, n])) };
    state.layouts.set(key, out);
    relaxLayout(out, { cx, cy, sR: 0.25, sXY: 0.18, iter: 4, ticks: 320, cr: nodes.map(() => BAND_MARK + 1.2),
      clamp: [bandIn + BAND_MARK, bandOut - BAND_MARK] });
    return out;
  }

  // -------- Drawing (PART 109: canvas + overlay, zoom) ---------------------- //
  // PART 109 — the dense layers (spokes, dots, band diamonds) are drawn on one
  // <canvas>. Rings and axes sit in an SVG under it; Meyer, labels, the
  // selection and the hover ring sit in a light SVG over it. Before this the
  // "All correspondents" view held ~8,400 SVG elements, and every hover or
  // colour change restyled, relaid and repainted them (and the tooltip forced
  // a full-page layout by reading its own width).
  //
  // Zoom: d3-zoom on the overlay, scale 1 (the full view, the furthest out)
  // to ZOOM_MAX; scroll (plain since PART 111) or pinch to zoom, drag to pan, buttons for
  // both. Marks keep their pixel size, so zooming spreads them apart.
  //
  // The overlap nudge, zoomed. At scale 1 the force layout pushes marks
  // apart, so about half of them sit partly outside their start year (the
  // densest years hold 100+ single-folder people on one spot). Zoom does not
  // magnify that error. The data give a start *year* and an exact folder
  // count, so every group of marks sharing both gets its own cell: that
  // year's arc (90% of it) by 0.42 of the way to the neighbouring folder
  // counts' rings. From ZOOM_GRID (1.5×, the first button step; PART 110)
  // in, each group sits on a small lattice
  // centred on its true spot, one mark-width plus 2px apart at 2× and
  // opening up with √zoom after that (closer only if the cell is too small
  // at that zoom); between 1× and 1.5× marks glide from
  // the scale-1 layout onto it (seen only mid-gesture: the buttons stop at
  // 1× and 1.5×). So zoomed in, no mark is outside its true
  // year or nearer another folder count's ring, and the marks spread apart.
  // Undated marks keep their scale-1 spot in the gap.
  const ZOOM_MAX = 16;
  const ZOOM_GRID = 1.5;               // from this zoom, marks sit on their year / folder cell
  const LABEL_INST = 12;             // institution labels named at full zoom-out
  const DIAMOND = "M0," + (-BAND_MARK) + "L" + BAND_MARK + ",0L0," + BAND_MARK + "L" + (-BAND_MARK) + ",0Z";

  const zk = () => (G && G.zt ? G.zt.k : 1);
  const YEAR_HALF = (360 - GAP_DEG) / (YEARS[1] + 1 - YEARS[0]) / 2 * Math.PI / 180;
  // Cells for the current view: marks grouped by start year and folder count
  // (band marks by year), each assigned a lattice point, nearest the centre
  // first, in name order. Stored on the mark with the view it belongs to.
  function zoomGroups() {
    current._zDone = true;
    const groups = new Map();
    current.all.forEach(d => {
      d._zc = current; d._z = null;
      if (d.p.y0 == null) return;
      const band = !!d.p.band, f = band ? 0 : d.p.folders, key = (band ? "b" : "n") + d.p.y0 + "|" + f;
      if (!groups.has(key)) groups.set(key, { band, f, y0: d.p.y0, ms: [] });
      groups.get(key).ms.push(d);
    });
    groups.forEach(g => {
      const ta = G.angleOf(Math.min(Math.max(g.y0, YEARS[0]), YEARS[1]) + 0.5);
      let tr, rH, D;
      if (g.band) { tr = (G.bandIn + G.bandOut) / 2; rH = (G.bandOut - G.bandIn) / 2 - BAND_MARK; D = 2 * BAND_MARK + 1.5; }
      else {
        tr = G.rScale(g.f);
        const up = G.rScale(g.f) - G.rScale(g.f + 1), down = g.f > 1 ? G.rScale(g.f - 1) - G.rScale(g.f) : up;
        rH = 0.42 * Math.min(up, down); D = 2 * G.nodeR({ folders: g.f }) + 1.5;
      }
      const arc = 2 * YEAR_HALF * 0.9 * tr, bandW = Math.max(2 * rH, 1e-6), n = g.ms.length;
      let rows = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * bandW / arc))));
      const cols = Math.ceil(n / rows); rows = Math.ceil(n / cols);
      const fit = Math.min(arc / cols, bandW / rows);          // chart units per lattice step
      const pts = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) pts.push([c - (cols - 1) / 2, r - (rows - 1) / 2]);
      pts.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]) || a[1] - b[1] || a[0] - b[0]);
      g.ms.slice().sort((a, b) => a.p.name.localeCompare(b.p.name))
        .forEach((d, m) => { d._z = { ta, tr, u: pts[m][0], v: pts[m][1], fit, D }; });
    });
  }
  function dataPos(d) {
    const k = zk();
    if (k < 1.0001) return [d.x, d.y];
    if (!current._zDone) zoomGroups();
    const z = d._zc === current ? d._z : null;
    if (!z) return [d.x, d.y];
    // One mark-width plus 2px at 2×, opening up gently (√zoom) further in,
    // never beyond the cell.
    const step = Math.min((z.D + 2) * Math.sqrt(Math.max(1, k / ZOOM_GRID)) / k, z.fit);
    const a = z.ta + z.u * step / z.tr, r = z.tr + z.v * step;
    const w = Math.min(1, (k - 1) / (ZOOM_GRID - 1));
    const gx = G.cx + Math.cos(a) * r, gy = G.cy + Math.sin(a) * r;
    return [d.x + (gx - d.x) * w, d.y + (gy - d.y) * w];
  }
  function screenPos(d) {
    const [x, y] = dataPos(d);
    return [G.zt.applyX(x), G.zt.applyY(y)];
  }

  // Under-layer elements keep their on-screen stroke and text size while the
  // group is scaled: each remembers its base size and is divided by k.
  function underAttr(sel, fs, sw, dash) {
    sel.each(function () { this.__fs = fs; this.__sw = sw; this.__dash = dash; });
    if (fs) sel.attr("font-size", fs);
    if (sw) sel.attr("stroke-width", sw);
    if (dash) sel.attr("stroke-dasharray", dash.join(" "));
    return sel;
  }
  function scaleUnder() {
    const k = zk();
    G.gZoom.attr("transform", G.zt.toString());
    G.gZoom.selectAll("*").each(function () {
      if (this.__fs) this.setAttribute("font-size", this.__fs / k);
      if (this.__sw) this.setAttribute("stroke-width", this.__sw / k);
      if (this.__dash) this.setAttribute("stroke-dasharray", this.__dash.map(v => v / k).join(" "));
    });
  }

  // PART 105 — the band's ground: a pale annulus beyond the 1-folder ring, a
  // dashed inner edge, a short ring-style label in the top gap, and the full
  // label running clockwise along its outer edge from 1883.
  function drawBandFrame(g) {
    const { cx, cy, bandIn, bandOut, rEdge, angleOf } = G;
    const arc = d3.arc().innerRadius(bandIn).outerRadius(bandOut + 2).startAngle(0).endAngle(2 * Math.PI);
    g.append("path").attr("d", arc()).attr("transform", "translate(" + cx + "," + cy + ")")
      .attr("fill", C.bandBg).attr("stroke", "none");
    underAttr(g.append("circle").attr("cx", cx).attr("cy", cy).attr("r", bandIn).attr("fill", "none")
      .attr("stroke", C.bandEdge), 0, 1, [3, 3]);
    underAttr(g.append("text").attr("x", cx - 5).attr("y", cy - (bandIn + bandOut) / 2).attr("text-anchor", "end")
      .attr("dominant-baseline", "middle").attr("fill", C.ink2).text("Series II/III"), 10);
    const r = rEdge + 3, a0 = angleOf(YEARS[0]), a1 = a0 + 1.6;
    const pt = a => (cx + Math.cos(a) * r).toFixed(1) + "," + (cy + Math.sin(a) * r).toFixed(1);
    const id = "star-band-arc-" + G.size;
    g.append("path").attr("id", id).attr("d", "M" + pt(a0) + " A" + r + "," + r + " 0 0,1 " + pt(a1))
      .attr("fill", "none").attr("stroke", "none");
    underAttr(g.append("text").attr("fill", C.ink2).attr("font-style", "italic"), 10)
      .append("textPath").attr("href", "#" + id).attr("startOffset", 4)
      .text(P.isInst ? "Named in an institution's folder (Series II/III)" : "Named in an institution's folder (Series II/III), no folders of their own");
  }

  // PART 111 — plain scroll zooms the chart, but the page stays reachable:
  //   - at the edge of zoom a scroll that can go no further passes to the
  //     page: down (zoom out) at 1×, up (zoom in) at 16×. So at full
  //     zoom-out, scrolling down over the chart scrolls on to the notes;
  //   - a scroll gesture that started as page scrolling stays page
  //     scrolling until it pauses for ZOOM_WHEEL_PAUSE ms, so the page is
  //     never caught mid-scroll when the chart slides under the pointer;
  //   - a pinch (Ctrl + wheel on a trackpad) always zooms.
  const ZOOM_WHEEL_PAUSE = 400;
  let lastPageWheel = -1e9;
  document.addEventListener("wheel", ev => {
    if (!G || !G.svg || !G.svg.node().contains(ev.target)) lastPageWheel = ev.timeStamp;
  }, { capture: true, passive: true });
  function wheelZooms(ev) {
    if (ev.ctrlKey) return true;
    const k = zk(), out = ev.deltaY > 0;
    const paging = ev.timeStamp - lastPageWheel < ZOOM_WHEEL_PAUSE;
    const edge = (out && k <= 1.0001) || (!out && k >= ZOOM_MAX - 1e-4);
    if (paging || edge) { lastPageWheel = ev.timeStamp; return false; }
    return true;
  }

  function rebuildChart() {
    if (!state.dom.plot || !state.dom.plot.clientWidth) return;
    const g = geometry();
    if (G && G.size === g.size && G.band === g.band && G.stage) { render(); return; }
    G = g;
    G.zt = d3.zoomIdentity;
    G.dpr = Math.max(1, window.devicePixelRatio || 1);
    MD.empty(state.dom.plot);
    const S = G.size, { cx, cy, rEdge, rScale, angleOf } = G;
    const stage = d3.select(state.dom.plot).append("div").attr("class", "star-stage")
      .style("width", S + "px").style("height", S + "px");
    G.stage = stage;

    // Under-layer: rings, axis, band ground (scaled with the zoom).
    const under = stage.append("svg").attr("class", "star-under").attr("width", S).attr("height", S).attr("aria-hidden", "true");
    G.gZoom = under.append("g");
    const gr = G.gRings = G.gZoom.append("g");
    if (G.band) drawBandFrame(gr);
    // PART 108 — rings at the standard steps up to this view's maximum, plus a
    // labelled ring at the maximum (a step closer than 14px to it is dropped).
    ringValues().forEach(f => {
      const isMax = f === P.fMax && f !== 1;
      underAttr(gr.append("circle").attr("cx", cx).attr("cy", cy).attr("r", rScale(f)).attr("fill", "none")
        .attr("stroke", isMax ? C.axis : C.grid), 0, 1, isMax ? [2, 3] : null);
      underAttr(gr.append("text").attr("x", cx - 5).attr("y", cy - rScale(f) + 3).attr("text-anchor", "end")
        .attr("dominant-baseline", "hanging").attr("fill", isMax ? C.ink2 : C.muted)
        .attr("font-weight", isMax ? 600 : null)
        .text(f === 1 ? "1 folder" : isMax ? fmt(f) + " (max)" : String(f)), 10);
    });
    for (let y = 1890; y <= 1940; y += 10) {
      const a = angleOf(y);
      underAttr(gr.append("line")
        .attr("x1", cx + Math.cos(a) * (rEdge + 14)).attr("y1", cy + Math.sin(a) * (rEdge + 14))
        .attr("x2", cx + Math.cos(a) * (rEdge + 20)).attr("y2", cy + Math.sin(a) * (rEdge + 20)).attr("stroke", C.axis), 0, 1);
      underAttr(gr.append("text").attr("x", cx + Math.cos(a) * (rEdge + 34)).attr("y", cy + Math.sin(a) * (rEdge + 34))
        .attr("text-anchor", "middle").attr("dominant-baseline", "middle").attr("fill", C.ink2).text(y), 11);
    }
    [[angleOf(YEARS[0]), "1883 →", "start"], [angleOf(YEARS[1] + 1), "← 1949", "end"]].forEach(([a, t, anchor]) =>
      underAttr(gr.append("text").attr("x", cx + Math.cos(a) * (rEdge + 34)).attr("y", cy + Math.sin(a) * (rEdge + 34))
        .attr("text-anchor", anchor).attr("dominant-baseline", "middle").attr("fill", C.muted).text(t), 10));
    const aU = (-90 + GAP_DEG / 4) * Math.PI / 180;
    G.undatedLabel = underAttr(gr.append("text").attr("x", cx + Math.cos(aU) * (rEdge + 34)).attr("y", cy + Math.sin(aU) * (rEdge + 34))
      .attr("text-anchor", "middle").attr("dominant-baseline", "middle").attr("fill", C.muted).text("undated"), 10);

    // Canvas: spokes, dots, band diamonds.
    const canvas = stage.append("canvas").attr("class", "star-canvas")
      .attr("width", Math.round(S * G.dpr)).attr("height", Math.round(S * G.dpr))
      .style("width", S + "px").style("height", S + "px");
    G.ctx = canvas.node().getContext("2d");

    // Overlay: Meyer, selection, labels, hover; receives the pointer.
    const svg = stage.append("svg").attr("class", "star-overlay").attr("width", S).attr("height", S)
      .attr("role", "img")
      .attr("aria-label", "Adolf Meyer at the centre with one line to each " + (P.isInst ? "institution (" + P.label + ")" : "correspondent") +
        (G.band ? ", and an outer band of people named only in institutions' folders (Series II/III), without lines" : "") +
        ". The ranked list in the sidebar carries the same information.");
    G.svg = svg;
    // PART 118 — arrowhead for the duration arc (fixed size on screen).
    svg.append("defs").append("marker").attr("id", "star-span-arrow").attr("viewBox", "0 0 10 10")
      .attr("refX", 7).attr("refY", 5).attr("markerUnits", "userSpaceOnUse").attr("markerWidth", 11).attr("markerHeight", 11)
      .attr("orient", "auto").append("path").attr("d", "M0,0 L10,5 L0,10 Z")
      .attr("fill", C.span).attr("stroke", C.surface).attr("stroke-width", 1).attr("stroke-linejoin", "round");
    G.gLinks = svg.append("g").attr("pointer-events", "none");   // PART 113 — band ↔ institution lines
    G.gSel = svg.append("g"); G.gMeyer = svg.append("g"); G.gLabels = svg.append("g"); G.gHover = svg.append("g");
    G.mR = Math.max(14, S / 52);
    G.gMeyer.append("circle").attr("r", G.mR).attr("fill", C.meyer).attr("stroke", C.surface).attr("stroke-width", 3);
    G.gMeyer.append("text").attr("y", G.mR + 14).attr("text-anchor", "middle")
      .attr("font-size", 12).attr("font-weight", 600).attr("fill", C.ink)
      .attr("paint-order", "stroke").attr("stroke", C.surface).attr("stroke-width", 4).text("Adolf Meyer");
    G.gEmpty = svg.append("g");

    // Zoom controls.
    const ctl = stage.append("div").attr("class", "star-zoom");
    // PART 110 — buttons step by 0.5× (1, 1.5, 2, 2.5 … 16), about the
    // centre of the current view; wheel and pinch stay continuous.
    const stepZoom = dir => {
      const k = zk();
      const next = dir > 0 ? Math.floor(k * 2 + 1e-6) / 2 + 0.5 : Math.ceil(k * 2 - 1e-6) / 2 - 0.5;
      svg.transition().duration(200).call(G.zoom.scaleTo, Math.max(1, Math.min(ZOOM_MAX, next)));
    };
    ctl.append("button").attr("type", "button").attr("title", "Zoom in (half a zoom step per click)").attr("aria-label", "Zoom in").text("+").on("click", () => stepZoom(1));
    ctl.append("button").attr("type", "button").attr("title", "Zoom out (half a zoom step per click)").attr("aria-label", "Zoom out").text("−").on("click", () => stepZoom(-1));
    G.zoomFit = ctl.append("button").attr("type", "button").attr("class", "fit").attr("title", "Back to the whole chart")
      .text("Fit").on("click", () => svg.transition().duration(260).call(G.zoom.transform, d3.zoomIdentity));
    G.zoomLevel = ctl.append("span").attr("class", "lvl").text("1×");

    G.zoom = d3.zoom().scaleExtent([1, ZOOM_MAX]).extent([[0, 0], [S, S]]).translateExtent([[0, 0], [S, S]])
      .clickDistance(4)
      .filter(ev => ev.type === "wheel" ? wheelZooms(ev) : (!ev.button && ev.type !== "dblclick"))
      .on("zoom", ev => {
        G.zt = ev.transform;
        scaleUnder();
        hideTip(); state.hover = null;
        drawCanvas(); drawOverlay();
        const k = G.zt.k;
        G.zoomLevel.text((Math.round(k * 10) / 10).toFixed(k < 10 ? 1 : 0).replace(/\.0$/, "") + "×");
        G.zoomFit.classed("on", k > 1.05);
        svg.style("cursor", k > 1.05 ? "grab" : null);
        clearTimeout(G.labelTimer);
        G.labelTimer = setTimeout(() => { placeLabels(); drawOverlay(); updateSidebarStates(); }, 140);
      });
    svg.call(G.zoom).on("dblclick.zoom", null);

    svg.on("pointermove", onMove)
      .on("pointerleave", () => { state.hover = null; hideTip(); drawHover(); })
      .on("click", ev => {
        const h = hitTest(ev);
        // PART 111 — the centre dot clears the selected person and closes
        // the details panel; nothing else changes (Reset clears everything).
        if (h === "meyer") { if (state.selected) select(null); MD.closeDrawer(); }
        else if (h) {
          // PART 109 — clicking the selected mark again clears the selection.
          if (state.selected === h.p.id) { select(null); MD.closeDrawer(); }
          else { select(h.p.id); openPersonDrawer(h.p); }
        }
      });
    render();
    setTimeout(syncHeight, 0);
  }

  // Aligned boxes (PART 85 pattern): the sidebar takes the chart area's height.
  function syncHeight() {
    const rootEl = document.getElementById("network-app");
    if (!rootEl || !state.dom.area) return;
    if (document.fullscreenElement === rootEl) rootEl.style.removeProperty("--star-h");
    else {
      const h = state.dom.area.offsetHeight;
      if (h > 0) rootEl.style.setProperty("--star-h", h + "px");
    }
    updateScrollHints();
  }

  function render() {
    if (!G) return;
    const firstPaint = !G.painted;
    if (firstPaint) performance.mark("star-layout-start");
    current = viewFor(layoutFor(state.tier));
    if (firstPaint) performance.mark("star-layout-end");
    G.undatedLabel.style("display", current.all.some(d => d.p.y0 == null) ? null : "none");
    state.listLimit = LIST_PAGE;
    paint();
    placeLabels();
    drawOverlay();
    renderList();
    renderLegend();
    renderMeta();
    renderNotes();
    renderEmpty();
    updateSidebarStates();
    setTimeout(syncHeight, 0);
    if (firstPaint) { G.painted = true; performance.mark("star-first-render"); }
  }

  // Colours, dimming or the selection changed: rebuild the draw batches.
  function paint() { G.batches = null; drawCanvas(); }

  // Canvas batches: marks with the same fill, outline and opacity are drawn
  // as one path. Order: dimmed first, full-strength marks on top, larger
  // marks before smaller ones within a style so small dots stay visible.
  function buildBatches() {
    const sel = state.selected, big = current.nodes.length > 1000;
    const items = current.nodes.map((d, i) => {
      const f = fillFor(d.p), on = emph(d.p);
      const alpha = (!sel || d.p.id === sel ? 1 : 0.35) * (on ? 1 : LINK_DIM);
      return { i, f, on, alpha, r: G.nodeR(d.p), key: (f || "none") + "|" + alpha };
    });
    items.sort((a, b) => (a.on - b.on) || (a.alpha - b.alpha) || (b.r - a.r) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    const batches = [];
    items.forEach(it => {
      const last = batches[batches.length - 1];
      if (last && last.key === it.key) last.items.push(it);
      else batches.push({ key: it.key, f: it.f, alpha: it.alpha, items: [it], lw: it.f ? (big ? 0.5 : 1.5) : 1.2 });
    });
    const band = current.band.map((d, j) => ({ j, alpha: (!sel || d.p.id === sel ? 1 : 0.35) * (emph(d.p) ? 1 : LINK_DIM), phipps: !!d.p.phipps && phippsRinged() }));
    // PART 113 — Phipps Trainees and Staff: a navy ring round each dot.
    const phipps = phippsRinged() ? items.filter(it => current.nodes[it.i].p.phipps).map(it => ({ i: it.i, r: it.r, alpha: it.alpha })) : [];
    return { batches, band, phipps };
  }

  function drawCanvas() {
    if (!G || !G.ctx) return;
    const ctx = G.ctx, S = G.size, t = G.zt;
    if (!G.batches) G.batches = buildBatches();
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    const nodes = current.nodes, n = nodes.length, sel = state.selected;
    const pos = G.spos = current.all.map(screenPos);
    G.drawStamp = (G.drawStamp || 0) + 1;
    const mx = t.applyX(G.cx), my = t.applyY(G.cy);
    // Spokes: one path for those that pass the link test, one for the dimmed.
    const base = n > 1000 ? 0.10 : n > 300 ? 0.28 : 0.6;
    ctx.lineWidth = 1; ctx.strokeStyle = C.spoke;
    [[true, base], [false, base * 0.25]].forEach(([pass, a]) => {
      ctx.globalAlpha = a; ctx.beginPath();
      let any = false;
      for (let i = 0; i < n; i++) {
        const p = nodes[i].p;
        if (p.id === sel || emph(p) !== pass) continue;
        ctx.moveTo(mx, my); ctx.lineTo(pos[i][0], pos[i][1]); any = true;
      }
      if (any) ctx.stroke();
    });
    // PART 113 — Phipps rings: a navy disc, a white gap, then the dot on top.
    if (G.batches.phipps.length) {
      const byA = new Map();
      G.batches.phipps.forEach(o => { if (!byA.has(o.alpha)) byA.set(o.alpha, []); byA.get(o.alpha).push(o); });
      byA.forEach((os, a) => {
        ctx.globalAlpha = a;
        [[PHIPPS_RING, 2.9], [C.surface, 1.3]].forEach(([fill, grow]) => {
          ctx.beginPath();
          os.forEach(o => { const [x, y] = pos[o.i], R = o.r + grow; ctx.moveTo(x + R, y); ctx.arc(x, y, R, 0, 2 * Math.PI); });
          ctx.fillStyle = fill; ctx.fill();
        });
      });
    }
    // Dots.
    G.batches.batches.forEach(b => {
      ctx.globalAlpha = b.alpha; ctx.beginPath();
      b.items.forEach(it => { const [x, y] = pos[it.i]; ctx.moveTo(x + it.r, y); ctx.arc(x, y, it.r, 0, 2 * Math.PI); });
      ctx.fillStyle = b.f || C.surface; ctx.fill();
      ctx.lineWidth = b.lw; ctx.strokeStyle = strokeFor(b.f); ctx.stroke();
    });
    // Band diamonds (PART 105): one shape, one size, no spoke.
    if (current.band.length) {
      const off = n, m = BAND_MARK;
      const byAlpha = new Map();
      G.batches.band.forEach(o => { if (!byAlpha.has(o.alpha)) byAlpha.set(o.alpha, []); byAlpha.get(o.alpha).push(o.j); });
      byAlpha.forEach((js, a) => {
        ctx.globalAlpha = a; ctx.beginPath();
        js.forEach(j => { const [x, y] = pos[off + j]; ctx.moveTo(x, y - m); ctx.lineTo(x + m, y); ctx.lineTo(x, y + m); ctx.lineTo(x - m, y); ctx.closePath(); });
        ctx.fillStyle = C.band; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = C.surface; ctx.stroke();
      });
      const ph = G.batches.band.filter(o => o.phipps);
      if (ph.length) {
        ph.forEach(o => {
          const [x, y] = pos[off + o.j], mm = m + 2;
          ctx.globalAlpha = o.alpha; ctx.beginPath();
          ctx.moveTo(x, y - mm); ctx.lineTo(x + mm, y); ctx.lineTo(x, y + mm); ctx.lineTo(x - mm, y); ctx.closePath();
          ctx.lineWidth = 1.6; ctx.strokeStyle = PHIPPS_RING; ctx.stroke();
        });
      }
    }
    ctx.globalAlpha = 1;
  }

  // Everything on the overlay follows the zoom: Meyer, labels, selection, hover.
  function drawOverlay() {
    G.gMeyer.attr("transform", "translate(" + G.zt.applyX(G.cx) + "," + G.zt.applyY(G.cy) + ")");
    drawLabelsAt();
    drawSelection();
    drawHover();
  }

  // Labels never cover another label, Meyer, the axis text or any dot. Each
  // tries spots at growing distances around its own spoke direction; a label
  // moved off its dot gets a leader line. Placement runs in screen space for
  // the current zoom and is stored as offsets from the mark, so labels ride
  // along during a zoom gesture and are re-placed when it ends. At full
  // zoom-out: people with 15+ folders; the 12 heaviest institutions
  // (PART 109, crowding); everyone when 40 (people) / 20 (institutions) or
  // fewer are drawn. Zoomed in: the heaviest marks now in view, more the
  // further in.
  function placeLabels() {
    const S = G.size, t = G.zt, k = t.k;
    const pos = new Map(current.all.map((d, i) => [d, G.spos ? G.spos[i] : screenPos(d)]));
    const inView = d => { const [x, y] = pos.get(d); return x > 4 && x < S - 4 && y > 4 && y < S - 4; };
    const byFolders = (a, b) => (b.p.folders || 0) - (a.p.folders || 0);
    let cand;
    if (current.all.length <= (P.isInst ? 20 : 40)) cand = current.all.slice();
    else if (k < 1.05) cand = P.isInst ? current.nodes.slice(0, LABEL_INST) : current.nodes.filter(d => d.p.folders >= LABEL_MIN);
    else {
      const vis = current.all.filter(inView).sort(byFolders);
      cand = vis.slice(0, Math.round((P.isInst ? 14 : 24) + 10 * Math.log2(k)));
    }
    cand = cand.filter(inView).sort(byFolders);
    const mx = t.applyX(G.cx), my = t.applyY(G.cy), mR = G.mR;
    const boxes = [[mx - mR - 3, my - mR - 3, mx + mR + 3, my + mR + 3], [mx - 58, my + mR, mx + 58, my + mR + 40], [S - 150, 0, S, 36]];
    ringValues().forEach(f => { const y = t.applyY(G.cy - G.rScale(f)), x = t.applyX(G.cx - 5); boxes.push([x - (f === P.fMax ? 70 : 36), y + 1, x + 2, y + 14]); });
    for (let yr = 1890; yr <= 1940; yr += 10) {
      const a = G.angleOf(yr), x = t.applyX(G.cx + Math.cos(a) * (G.rEdge + 34)), y = t.applyY(G.cy + Math.sin(a) * (G.rEdge + 34));
      boxes.push([x - 16, y - 8, x + 16, y + 8]);
    }
    // Dots in a 24px grid so each check looks at a few neighbours only.
    const CELL = 24, grid = new Map();
    current.all.forEach(d => {
      const [x, y] = pos.get(d);
      if (x < -30 || x > S + 30 || y < -30 || y > S + 30) return;
      const key = Math.floor(x / CELL) + "," + Math.floor(y / CELL);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push({ d, x, y, r: G.nodeR(d.p) + 1.5 });
    });
    const overlaps = (b, o) => !(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]);
    const hitsDot = (b, self) => {
      for (let gx = Math.floor((b[0] - 12) / CELL); gx <= Math.floor((b[2] + 12) / CELL); gx++)
        for (let gy = Math.floor((b[1] - 12) / CELL); gy <= Math.floor((b[3] + 12) / CELL); gy++) {
          const cell = grid.get(gx + "," + gy);
          if (!cell) continue;
          for (const o of cell) {
            if (o.d === self) continue;
            const nx = Math.max(b[0], Math.min(o.x, b[2])), ny = Math.max(b[1], Math.min(o.y, b[3]));
            if ((nx - o.x) ** 2 + (ny - o.y) ** 2 < o.r * o.r) return true;
          }
        }
      return false;
    };
    const placed = [];
    for (const d of cand) {
      const [sx, sy] = pos.get(d);
      const w = chartName(d.p).length * 6.2 + (d.p.inst ? 6 : 0), h = 13, r = G.nodeR(d.p);
      const a0 = Math.atan2(sy - my, sx - mx);
      let done = false;
      for (const dist of [r + 4, r + 14, r + 26, r + 40, r + 56, r + 74, r + 96, r + 120]) {
        for (const da of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.5, -1.5, 2.0, -2.0, Math.PI]) {
          const a = a0 + da;
          const px = sx + Math.cos(a) * dist, py = sy + Math.sin(a) * dist;
          const anchor = Math.cos(a) > 0.25 ? "start" : Math.cos(a) < -0.25 ? "end" : "middle";
          const x0 = anchor === "start" ? px : anchor === "end" ? px - w : px - w / 2;
          const y0 = anchor === "middle" ? (Math.sin(a) > 0 ? py : py - h) : py - h / 2;
          const b = [x0, y0, x0 + w, y0 + h];
          if (b[0] < 2 || b[2] > S - 2 || b[1] < 2 || b[3] > S - 2) continue;
          if (boxes.some(o => overlaps(b, o)) || hitsDot(b, d)) continue;
          boxes.push(b);
          placed.push({ d, dx: px - sx, dy: (b[1] + b[3]) / 2 - sy, anchor, leader: dist > r + 6,
                        ex: Math.cos(a) * (r + 1), ey: Math.sin(a) * (r + 1) });
          done = true; break;
        }
        if (done) break;
      }
    }
    state.labels = placed;
    state.labelSpot = new Map(placed.map(o => [o.d.p.id, o]));
  }
  function drawLabelsAt() {
    const L = (state.labels || []).map(o => {
      const [sx, sy] = screenPos(o.d);
      o.x = sx + o.dx; o.y = sy + o.dy; o.x1 = sx + o.ex; o.y1 = sy + o.ey;
      return o;
    });
    const dim = o => (!state.selected ? 1 : 0.35) * (emph(o.d.p) ? 1 : 0.3);
    G.gLabels.selectAll("line").data(L.filter(o => o.leader), o => o.d.p.id).join("line")
      .attr("x1", o => o.x1).attr("y1", o => o.y1).attr("x2", o => o.x).attr("y2", o => o.y)
      .attr("stroke", C.muted).attr("stroke-width", 0.75)
      .style("display", o => o.d.p.id === state.selected ? "none" : null).attr("opacity", dim);
    G.gLabels.selectAll("text").data(L, o => o.d.p.id).join("text")
      .attr("x", o => o.x).attr("y", o => o.y).attr("text-anchor", o => o.anchor).attr("dominant-baseline", "middle")
      .attr("font-size", 11).attr("fill", C.ink).attr("pointer-events", "none")
      .attr("paint-order", "stroke").attr("stroke", C.surface).attr("stroke-width", 3)
      .style("display", o => o.d.p.id === state.selected ? "none" : null).attr("opacity", dim)
      .text(o => chartName(o.d.p));
  }

  // Selected mark: its line to Meyer (people and institutions), a gold ring
  // and a label; drawn at its true position even when the current view
  // leaves it out.
  function drawSelection() {
    G.gSel.selectAll("*").remove();
    state.pinned = false;
    if (!state.selected) return;
    const p = personById(state.selected);
    if (!p || (p.band && !G.band)) return;
    const t = G.zt, mx = t.applyX(G.cx), my = t.applyY(G.cy);
    let d = current.byId.get(p.id), sx, sy;
    if (!d && p.band) {
      d = bandLayout().byId.get(p.id);
      state.pinned = true;
      [sx, sy] = screenPos(d);
      G.gSel.append("path").attr("d", DIAMOND).attr("transform", "translate(" + sx + "," + sy + ")").attr("fill", C.band).attr("stroke", C.surface);
    } else if (!d) {
      const { a, r } = ideal(p, 0);
      sx = t.applyX(G.cx + Math.cos(a) * r); sy = t.applyY(G.cy + Math.sin(a) * r);
      state.pinned = true;
    } else {
      [sx, sy] = screenPos(d);
    }
    if (!p.band) {
      G.gSel.insert("line", ":first-child").attr("x1", mx).attr("y1", my).attr("x2", sx).attr("y2", sy).attr("stroke", C.sel).attr("stroke-width", 2);
      if (state.pinned) G.gSel.append("circle").attr("cx", sx).attr("cy", sy).attr("r", G.nodeR(p))
        .attr("fill", fillFor(p) || C.surface).attr("stroke", strokeFor(fillFor(p)));
    }
    drawSpan(p, d);
    G.gSel.append("circle").attr("cx", sx).attr("cy", sy).attr("r", G.nodeR(p) + 5).attr("fill", "none")
      .attr("stroke", C.sel).attr("stroke-width", 2.5);
    const right = sx >= mx;
    const spot = !state.pinned && state.labelSpot.get(p.id);
    const lx = spot ? sx + spot.dx : sx + (right ? 1 : -1) * (G.nodeR(p) + 10), ly = spot ? sy + spot.dy : sy;
    if (spot && spot.leader) G.gSel.append("line").attr("x1", sx + spot.ex).attr("y1", sy + spot.ey).attr("x2", lx).attr("y2", ly)
      .attr("stroke", C.sel).attr("stroke-width", 1.2);
    G.gSel.append("text").attr("x", lx).attr("y", ly)
      .attr("text-anchor", spot ? spot.anchor : (right ? "start" : "end")).attr("dominant-baseline", "middle")
      .attr("font-size", 12.5).attr("font-weight", 600).attr("fill", C.ink)
      .attr("paint-order", "stroke").attr("stroke", C.surface).attr("stroke-width", 4)
      .text(p.name + " · " + (p.band ? namedText(p) : p.folders + " " + plural(p.folders, "folder", "folders")));
  }

  // PART 118 — the duration arc. From the year the correspondence begins to
  // the year it ends, at the mark's own radius (its folder ring; the band's
  // middle for a band mark), clockwise because angle is time, with an
  // arrowhead at the end year and the two years labelled. Years sit at their
  // middle, as the dots do, so a span inside one year has no length: that
  // year's width is marked along the ring, capped, with no arrow. Undated marks
  // get nothing. The axis stops at 1949; a later end stops the arc there and
  // its label says how far the folders run. Gold (the selection's colour)
  // with a white casing, so it reads over the faded marks and stays apart
  // from the straight, dark hover lines between the band and institutions.
  function spanOf(p) {
    if (!p || p.y0 == null) return null;
    const y1 = p.y1 == null ? p.y0 : Math.max(p.y0, p.y1);
    return { y0: p.y0, y1, years: y1 - p.y0 };
  }
  const axisYear = y => Math.min(Math.max(y, YEARS[0]), YEARS[1]) + 0.5;
  function drawSpan(p, d) {
    const sp = spanOf(p);
    if (!sp) return;
    const t = G.zt, k = t.k, mx = t.applyX(G.cx), my = t.applyY(G.cy);
    const R = (d && d.tr != null ? d.tr : ideal(p, 0).r) * k;
    const a0 = G.angleOf(axisYear(sp.y0)), a1 = G.angleOf(axisYear(sp.y1));
    const pt = (a, r) => [mx + Math.cos(a) * r, my + Math.sin(a) * r];
    const g = G.gSel.append("g").attr("class", "star-span").attr("pointer-events", "none");
    const cased = sel => sel.attr("fill", "none").attr("stroke-linecap", "round");
    if (a1 - a0 < 1e-6) {
      // One year: the width of that year along the ring, with a short cap at
      // each end and no arrowhead (a radial tick would lie along the gold
      // selection line to Meyer).
      const b0 = G.angleOf(axisYear(sp.y0) - 0.5), b1 = G.angleOf(axisYear(sp.y0) + 0.5);
      const [x0, y0] = pt(b0, R), [x1, y1] = pt(b1, R);
      const cap = a => { const [ix, iy] = pt(a, R - 5), [ox, oy] = pt(a, R + 5); return "M" + ix + "," + iy + " L" + ox + "," + oy; };
      const path = "M" + x0 + "," + y0 + " A" + R + "," + R + " 0 0 1 " + x1 + "," + y1 + " " + cap(b0) + " " + cap(b1);
      cased(g.append("path")).attr("d", path).attr("stroke", C.surface).attr("stroke-width", 6).attr("stroke-opacity", 0.9);
      cased(g.append("path")).attr("d", path).attr("stroke", C.span).attr("stroke-width", 2.4).attr("class", "star-span-year");
    } else {
      const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R);
      const path = "M" + x0 + "," + y0 + " A" + R + "," + R + " 0 " + (a1 - a0 > Math.PI ? 1 : 0) + " 1 " + x1 + "," + y1;
      cased(g.append("path")).attr("d", path).attr("stroke", C.surface).attr("stroke-width", 6).attr("stroke-opacity", 0.9);
      cased(g.append("path")).attr("d", path).attr("stroke", C.span).attr("stroke-width", 2.4).attr("marker-end", "url(#star-span-arrow)");
    }
    // Year labels: the start just inside the ring, the end just outside
    // (inside instead when outside would run off the chart).
    const edge = G.size / 2 - 6;
    // An inner label runs toward the centre, an outer one away from it, so
    // neither runs back over the mark.
    const label = (a, r, text, inner) => {
      const [x, y] = pt(a, r), c = Math.cos(a), out = inner ? c < 0 : c > 0;
      g.append("text").attr("x", x).attr("y", y).attr("text-anchor", Math.abs(c) < 0.3 ? "middle" : out ? "start" : "end")
        .attr("dominant-baseline", "middle").attr("font-size", 11).attr("font-weight", 600).attr("fill", C.ink)
        .attr("paint-order", "stroke").attr("stroke", C.surface).attr("stroke-width", 3.5).text(text);
    };
    // Clear of the mark and its gold selection ring.
    const clear = Math.max(20, G.nodeR(p) + 20);
    const outR = (R / k + 16 < edge ? R + 16 : R - 16);
    const endText = sp.y1 > YEARS[1] ? YEARS[1] + "…" + sp.y1 : String(sp.y1);
    // One year: its label on the inner side (the mark's name usually sits outside).
    if (a1 - a0 < 1e-6) label(a0, R - clear - 2, String(sp.y0), true);
    else { label(a0, R - clear, String(sp.y0), true); label(a1, outR + 3, endText, outR < R); }
  }
  // The same span in words, for the status line.
  function spanWords(p) {
    const sp = spanOf(p);
    const what = p.band ? "Named in folders" : p.inst ? "Folders" : "Correspondence";
    if (!sp) return " No dated folder, so no arc.";
    if (sp.years === 0) return " " + what + " in " + sp.y0 + " only: that one year is marked on the ring, with no arrow.";
    return " " + what + " " + sp.y0 + "–" + sp.y1 + " (" + sp.years + " " + plural(sp.years, "year", "years") + "): the gold arc" +
      (sp.y1 > YEARS[1] ? "; the axis ends at " + YEARS[1] + ", so the arc stops there." : ".");
  }

  // PART 109 — nothing drawn: say why and offer the way back.
  function renderEmpty() {
    G.gEmpty.selectAll("*").remove();
    const box = state.dom.emptyBox;
    if (box) box.remove();
    state.dom.emptyBox = null;
    if (current.all.length) return;
    const msg = MD.el("div", { class: "star-empty" });
    msg.appendChild(MD.el("p", { text: state.clusters.size
      ? "No one in this view is in " + [...state.clusters].join(" or ") + (state.tier !== "all" ? " at this folder step." : ".")
      : "No one in this view at this folder step." }));
    const row = MD.el("p");
    if (state.clusters.size) row.appendChild(MD.el("button", { type: "button", onclick: () => { state.clusters.clear(); render(); } }, "Clear clusters"));
    if (state.tier !== "all") row.appendChild(MD.el("button", { type: "button", onclick: () => setTier("all") }, "Show every folder count"));
    const bandHas = P.clusters.some(c => state.clusters.has(c.label) && c.bandN > 0);
    if (!state.band && bandHas) row.appendChild(MD.el("button", { type: "button", onclick: () => setBand(true) }, "Add the Series II/III band"));
    msg.appendChild(row);
    G.stage.node().appendChild(msg);
    state.dom.emptyBox = msg;
  }

  // -------- Hover (nearest mark, generous hit area) ------------------------ //
  function hitTest(ev) {
    const [px, py] = d3.pointer(ev, G.svg.node());
    const t = G.zt;
    if (Math.hypot(px - t.applyX(G.cx), py - t.applyY(G.cy)) <= G.mR + 4) return "meyer";
    if (!current.all.length) return null;
    if (G.hitStamp !== G.drawStamp) {           // screen positions changed: new index
      G.hitIndex = d3.Delaunay.from(G.spos);
      G.hitStamp = G.drawStamp;
    }
    const i = G.hitIndex.find(px, py);
    const d = current.all[i];
    if (!d) return null;
    const [sx, sy] = G.spos[i];
    return Math.hypot(sx - px, sy - py) <= Math.max(12, G.nodeR(d.p) + 6) ? d : null;
  }
  function onMove(ev) {
    const h = hitTest(ev);
    const prev = state.hover;
    state.hover = h && h !== "meyer" ? h : null;
    G.svg.style("cursor", h ? "pointer" : (zk() > 1.05 ? "grab" : null));
    if (state.hover !== prev) drawHover();
    const tip = state.dom.tip;
    if (!h) { hideTip(); return; }
    // Rebuild the tooltip only when the mark under the pointer changes.
    if (tip._for !== h || tip.hidden) {
      tip._for = h;
      MD.empty(tip);
      if (h === "meyer") {
        tip.appendChild(MD.el("div", { class: "n", text: "Adolf Meyer" }));
        tip.appendChild(MD.el("div", { class: "d", text: state.selected || document.querySelector(".detail-drawer.is-open")
          ? "Click to clear the selection and close the details panel. His biography: About Adolf Meyer, above the chart."
          : "Nothing selected. His biography: About Adolf Meyer, above the chart." }));
      } else if (h.p.band) {
        const p = h.p;
        tip.appendChild(MD.el("div", { class: "n", text: p.name }));
        tip.appendChild(MD.el("div", { class: "t" }, [MD.el("span", { class: "sw-diamond", "aria-hidden": "true" }),
          (p.series1 ? "Series I (" + p.series1.id + ") · also in Series II/III: " : "Series II/III · ") + (p.kc.institution_name || p.units.join(", "))]));
        tip.appendChild(MD.el("div", { class: "d", text: (p.series1
          ? p.series1.folders + " " + plural(p.series1.folders, "folder", "folders") + " of their own · "
          : "No folders of their own · ") + namedText(p) + " · " + spanText(p) }));
        if (p.phipps && phippsRinged()) tip.appendChild(MD.el("div", { class: "d star-tip-phipps", text: PHIPPS_LABEL }));
        tipConn(tip, p);
        tipLinks(tip, p);
      } else {
        const p = h.p;
        tip.appendChild(MD.el("div", { class: "n", text: p.name }));
        tip.appendChild(MD.el("div", { class: "t" }, [swatchEl(fillFor(p)), p.type || (p.inst ? "No type recorded" : "No institution recorded")]));
        tip.appendChild(MD.el("div", { class: "d", text: p.folders + " " + plural(p.folders, "folder", "folders") + " · " + spanText(p) +
          (p.inst ? " · Series " + p.series + " · " + p.id : "") }));
        (p.flags || []).forEach(f => tip.appendChild(MD.el("div", { class: "d star-tip-flag", text: "⚑ " + f })));
        if (p.phipps && phippsRinged()) tip.appendChild(MD.el("div", { class: "d star-tip-phipps", text: PHIPPS_LABEL }));
        tipConn(tip, p);
        tipLinks(tip, p);
      }
      tip.hidden = false;
    }
    // Position without measuring the tooltip (a measure here forced a
    // whole-page style + layout on every move): flip by its max width.
    const pad = 14, W = window.innerWidth;
    if (ev.clientX + pad + 310 > W) { tip.style.left = "auto"; tip.style.right = (W - ev.clientX + pad) + "px"; }
    else { tip.style.right = "auto"; tip.style.left = (ev.clientX + pad) + "px"; }
    tip.style.top = (ev.clientY + pad) + "px";
  }
  // PART 113 — what the hover lines join, in words (and what they cannot
  // draw: institutions left out by the view or the folder step).
  function tipConn(tip, p) {
    if (!P.isInst) return;
    if (p.band) {
      const units = [...new Set(p.links.map(l => l.unit))];
      if (units.length < 2 && units.every(u => current.byId.has(u))) return;
      const off = units.filter(u => !current.byId.has(u)).length;
      tip.appendChild(MD.el("div", { class: "d", text: "Named under " + units.length + " " + plural(units.length, "institution", "institutions") +
        (off ? "; " + off + " not drawn in this view" : "") }));
    } else if (p.inst) {
      const named = P.namedIn.get(p.id) || [];
      if (!named.length) return;
      tip.appendChild(MD.el("div", { class: "d", text: "Its folders name " + named.length + " " + plural(named.length, "person", "people") +
        (G.band ? "" : " (turn on individuals in institutions to see them)") }));
    }
  }
  function hideTip() { if (state.dom.tip) { state.dom.tip.hidden = true; state.dom.tip._for = null; } }
  // PART 106 — which links the person has; "none" is said only while the
  // link highlight is on, so the default tooltip stays short.
  function tipLinks(tip, p) {
    const t = linkText(p);
    if (t) tip.appendChild(MD.el("div", { class: "d", text: "Online: " + t }));
    else if (state.links !== "off") tip.appendChild(MD.el("div", { class: "d", text: "No online link recorded" }));
  }
  const spanText = p => p.y0 == null ? "undated" : p.y0 + (p.y1 && p.y1 !== p.y0 ? "–" + p.y1 : "");
  // "named in 198 folders (42 entries)": one finding-aid entry can describe a
  // run of folders, so the entry count is shown whenever it differs.
  const namedText = p => "named in " + p.named + " " + plural(p.named, "folder", "folders") +
    (p.entries !== p.named ? " (" + p.entries + " " + plural(p.entries, "entry", "entries") + ")" : "");
  // PART 113 — lines between a band person and every institution whose
  // folders name them, or between an institution and everyone its folders
  // name: for the hovered mark, or the selected one when nothing is hovered.
  // Solid: the person's own institution (their key-contact record is filed
  // there); dashed: another institution whose folder text names them. Only
  // marks drawn in this view (series, folder step, clusters) get a line.
  function connections(p) {
    if (!p || !P.isInst || !G.band) return [];
    const out = [];
    if (p.band) {
      const from = current.byId.get(p.id);
      if (!from) return out;
      [...new Set(p.links.map(l => l.unit))].forEach(u => {
        const to = current.byId.get(u);
        if (to) out.push({ band: from, inst: to, own: p.units.includes(u) });
      });
    } else if (p.inst) {
      const to = current.byId.get(p.id);
      if (!to) return out;
      (P.namedIn.get(p.id) || []).forEach(({ p: q, own }) => {
        const from = current.byId.get(q.id);
        if (from) out.push({ band: from, inst: to, own });
      });
    }
    return out;
  }
  function drawLinks() {
    if (!G.gLinks) return;
    G.gLinks.selectAll("*").remove();
    const focus = state.hover ? state.hover.p : (state.selected ? personById(state.selected) : null);
    const conns = connections(focus);
    if (!conns.length) return;
    const g = G.gLinks, mx = G.zt.applyX(G.cx);
    conns.forEach(c => {
      const [x1, y1] = screenPos(c.band), [x2, y2] = screenPos(c.inst);
      g.append("line").attr("x1", x1).attr("y1", y1).attr("x2", x2).attr("y2", y2)
        .attr("stroke", C.conn).attr("stroke-opacity", 0.85).attr("stroke-width", c.own ? 1.7 : 1.3)
        .attr("stroke-dasharray", c.own ? null : "5 3").attr("stroke-linecap", "round");
    });
    const ends = focus.band ? conns.map(c => c.inst) : conns.map(c => c.band);
    ends.forEach(d => {
      const [x, y] = screenPos(d);
      g.append("circle").attr("cx", x).attr("cy", y).attr("r", G.nodeR(d.p) + 3)
        .attr("fill", "none").attr("stroke", C.conn).attr("stroke-width", 1.3);
    });
    if (ends.length > 12) return;           // name the far ends when there are few enough to read
    ends.forEach(d => {
      if (state.labelSpot && state.labelSpot.has(d.p.id)) return;   // already labelled on the chart
      const [x, y] = screenPos(d), right = x >= mx, off = G.nodeR(d.p) + 6;
      g.append("text").attr("x", x + (right ? off : -off)).attr("y", y)
        .attr("text-anchor", right ? "start" : "end").attr("dominant-baseline", "middle")
        .attr("font-size", 10.5).attr("fill", C.conn)
        .attr("paint-order", "stroke").attr("stroke", C.surface).attr("stroke-width", 3)
        .text(chartName(d.p));
    });
  }
  function drawHover() {
    drawLinks();
    G.gHover.selectAll("*").remove();
    const d = state.hover;
    if (!d) return;
    const [sx, sy] = screenPos(d);
    G.gHover.append("circle").attr("cx", sx).attr("cy", sy).attr("r", G.nodeR(d.p) + 3)
      .attr("fill", "none").attr("stroke", C.ink).attr("stroke-width", 1.5).attr("pointer-events", "none");
  }

  // -------- List, legend, meta, notes ------------------------------------- //
  function swatch(p) { return swatchEl(fillFor(p)); }
  // PART 106 — while the link highlight is on, list rows say which links a
  // person has and rows that fail the test are dimmed like their marks.
  const rowClass = p => [p.id === state.selected ? "on" : "", emph(p) ? "" : "is-dim"].filter(Boolean).join(" ");
  const rowLinks = p => state.links === "off" ? "" : " · " + (linkText(p) || "no online link");
  // A list row opens the person; clicking the selected row again clears it.
  function rowOpen(p) {
    if (state.selected === p.id) { select(null); MD.closeDrawer(); }
    else { select(p.id); openPersonDrawer(p); }
  }
  function listRow(p, band) {
    const sw = band ? MD.el("span", { class: "sw-diamond", "aria-hidden": "true" }) : swatch(p);
    const base = band ? namedText(p) + " · " + (p.kc.institution_name || "")
      : (p.type || (p.inst ? "No type recorded" : "No institution recorded")) +
        (p.flags && p.flags.length ? " · ⚑ see details" : "");
    const type = MD.el("span", { class: "star-list-type", text: base + rowLinks(p) });
    const tr = MD.el("tr", { tabindex: "0", "data-id": p.id, class: rowClass(p),
      title: (band ? p.kcIds.join(", ") : p.id) + " · " + spanText(p) }, [
      MD.el("td", { class: "r", text: band ? "—" : String(p.rank) }),
      MD.el("td", {}, [sw, p.name, type]),
      MD.el("td", { class: "f", text: band ? "—" : String(p.folders) })
    ]);
    tr._p = p; tr._sw = band ? null : sw; tr._type = type; tr._base = base;
    tr.addEventListener("click", () => rowOpen(p));
    tr.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); rowOpen(p); } });
    return tr;
  }
  // PART 109 — colour, link and selection changes restyle the rows in place
  // instead of rebuilding the list.
  function updateListStyles() {
    state.dom.list.querySelectorAll("tr").forEach(tr => {
      const p = tr._p;
      if (!p) return;
      tr.className = rowClass(p);
      if (tr._sw) {
        const f = fillFor(p);
        tr._sw.style.background = f || "";
        tr._sw.classList.toggle("hollow", !f);

      }
      tr._type.textContent = tr._base + rowLinks(p);
    });
  }
  function renderList() {
    const list = state.dom.list;
    MD.empty(list);
    const table = MD.el("table");
    const limit = Math.min(state.listLimit || LIST_PAGE, current.shown.length);
    current.shown.slice(0, limit).forEach(p => table.appendChild(listRow(p, false)));
    list.appendChild(table);
    setTimeout(updateScrollHints, 0);
    if (current.shown.length > limit) {
      const left = current.shown.length - limit;
      list.appendChild(MD.el("button", { type: "button", class: "star-list-more", onclick: () => {
        const top = state.dom.sections.list.body.scrollTop;
        state.listLimit = limit + LIST_PAGE; renderList();
        state.dom.sections.list.body.scrollTop = top;
      } }, "Show " + fmt(Math.min(LIST_PAGE, left)) + " more (" + fmt(left) + " not listed yet)"));
    }
    // PART 105 — the band after everyone with folders: no rank and no folder
    // count of their own; ordered by how many folders name them.
    if (current.bandShown.length) {
      list.appendChild(MD.el("p", { class: "star-list-head", text: "Individuals in institutions — named in an institution's folder" + (P.isInst ? "" : ", no folders of their own") + " (" +
        fmt(current.bandShown.length) + ")" }));
      const bt = MD.el("table", { class: "star-list-band" });
      current.bandShown.forEach(p => bt.appendChild(listRow(p, true)));
      list.appendChild(bt);
    }
  }
  function renderLegend() {
    const lg = state.dom.legend, shown = current.shown;
    MD.empty(lg);
    lg.appendChild(MD.el("span", { class: "lg-label", text: P.isInst ? "Institution type" : "Main institution type" }));
    const item = (fill, text) => lg.appendChild(MD.el("span", { class: "li" }, [swatchEl(fill), text]));
    if (state.colour === "all") {
      // Types present in this view, most common first; the Colour section
      // in the sidebar is the full key for every type.
      const inView = new Map();
      shown.forEach(p => { if (p.type) inView.set(p.type, (inView.get(p.type) || 0) + 1); });
      const ranked = [...inView.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const LEGEND_MAX = 10;
      ranked.slice(0, LEGEND_MAX).forEach(([t, n]) => item(typeFill(t), t + " (" + fmt(n) + ")"));
      if (ranked.length > LEGEND_MAX) {
        lg.appendChild(MD.el("span", { class: "li lg-more",
          text: "+ " + (ranked.length - LEGEND_MAX) + " more types in this view (every type is listed under Types in the sidebar)" }));
      }
      const none = shown.filter(p => !p.type).length;
      if (none) item(typeFill(null), "No institution recorded (" + fmt(none) + ")");
    } else {
      // PART 110 — the picked type in its own colour; everyone else dimmed.
      const t = state.colour.slice(5), all = shown.concat(current.bandShown), hit = all.filter(typePass).length;
      item(typeFill(t === "__none" ? null : t), (t === "__none" ? "No institution recorded" : t) + " (" + fmt(hit) + ")");
      const dimSw = MD.el("span", { class: "sw", "aria-hidden": "true" });
      dimSw.style.background = C.ink2; dimSw.style.opacity = LINK_DIM + 0.1;
      lg.appendChild(MD.el("span", { class: "li" }, [dimSw, "Dimmed: every other type (" + fmt(all.length - hit) + ")"]));
    }
    // PART 109 — flagged placements (PART 162: off the axis only) are marked off the
    // chart (list, tooltip, details panel); the legend says how many are in view.
    const flagged = shown.filter(p => p.flags && p.flags.length).length;
    if (flagged) {
      lg.appendChild(MD.el("span", { class: "li lg-more", text: "⚑ " + fmt(flagged) + " " + plural(flagged, "placement", "placements") +
        " off the axis: marked in the ranked list, tooltip and details panel" }));
    }
    if (state.links !== "off") {
      const o = linkOption(), all = current.shown.concat(current.bandShown), hit = all.filter(o.test).length;
      const dot = op => { const sw = MD.el("span", { class: "sw", "aria-hidden": "true" }); sw.style.background = C.ink2; sw.style.opacity = op; return sw; };
      lg.appendChild(MD.el("span", { class: "li lg-links" }, [dot(1), "Online links: " + o.label + " (" + fmt(hit) + ")"]));
      lg.appendChild(MD.el("span", { class: "li" }, [dot(LINK_DIM + 0.1), "Dimmed: everyone else (" + fmt(all.length - hit) + ")"]));
    }
    // PART 113 — the Phipps ring.
    const ph = phippsRinged() ? current.shown.concat(current.bandShown).filter(p => p.phipps).length : 0;
    if (ph) {
      lg.appendChild(MD.el("span", { class: "li" }, [MD.el("span", { class: "sw star-phipps-sw", "aria-hidden": "true" }),
        "Ringed: " + PHIPPS_LABEL + " (" + fmt(ph) + ")"]));
    }
    if (current.bandShown.length) {
      const s1n = current.bandShown.filter(p => p.series1).length;
      lg.appendChild(MD.el("span", { class: "li" }, [MD.el("span", { class: "sw-diamond", "aria-hidden": "true" }),
        "Individuals in institutions: named in an institution's folder" + (s1n ? "" : ", no folders of their own") + " (" + fmt(current.bandShown.length) +
        (s1n ? "; " + s1n + " also have Series I folders" : "") + ")"]));
    }
    lg.appendChild(MD.el("span", { class: "li lg-lines",
      text: "Lines: one documented correspondence with Meyer each" + (P.isInst ? " (the unit's folders)" : "") + ". No lines between correspondents" +
        (current.bandShown.length
          ? (P.isInst
            ? ". Hover a diamond or an institution for the folders that join them: solid, the person's own institution; dashed, another that names them."
            : ", and none to the Series II/III band: nothing is filed under their names.")
          : ".") }));
  }
  function renderMeta() {
    const n = current.shown.length, f = current.shown.reduce((s, p) => s + p.folders, 0);
    state.dom.meta.textContent = fmt(n) + " of " + fmt(P.people.length) + " " + (P.isInst ? "institutions" : "correspondents") + " · " +
      fmt(f) + " of " + fmt(P.totalFolders) + " folders (" + Math.round(f * 100 / P.totalFolders) + "%)" +
      (state.band ? " · + " + fmt(current.bandShown.length) + " in institutions" : "");
    const st = state.dom.status;
    MD.empty(st);
    // PART 108 — the scale of this view, in words.
    {
      const top = P.people[0], rings = ringValues();
      const line = MD.el("div", { class: "star-cluster-status star-scale-line" });
      line.appendChild(document.createTextNode(P.label + ": rings at " + rings.join(", ") + " folders; closest to Meyer, "));
      line.appendChild(MD.el("strong", { text: top.name }));
      line.appendChild(document.createTextNode(" with " + fmt(top.folders) + " folders."));
      st.appendChild(line);
    }
    if (state.clusters.size) {
      // Say how many members the threshold hides, and where to find them.
      const members = P.people.filter(inClusters).length + (state.band ? current.bandShown.length : 0);
      const hidden = members - n - current.bandShown.length;
      const names = [...state.clusters].join(" or ");
      const line = MD.el("div", { class: "star-cluster-status" });
      line.appendChild(document.createTextNode("Clusters: "));
      line.appendChild(MD.el("strong", { text: names }));
      const nb = current.bandShown.length;
      line.appendChild(document.createTextNode(" — showing " + fmt(n + nb) + " of " + fmt(members) + " " + plural(members, "member", "members") +
        " on the chart" + (nb ? " (" + fmt(nb) + " in the Series II/III band)" : "") + "." +
        (phippsRinged() ? " " + PHIPPS_LABEL + " members are ringed in navy (" +
          fmt(current.shown.concat(current.bandShown).filter(p => p.phipps).length) + ")." : "")));
      if (hidden > 0) line.appendChild(MD.el("span", { class: "note",
        text: " " + fmt(hidden) + " " + plural(hidden, "has", "have") + " fewer folders than this view shows; choose a lower step under Folders." }));
      st.appendChild(line);
    }
    if (state.colour !== "all") {
      const t = state.colour.slice(5), all = current.shown.concat(current.bandShown), hit = all.filter(typePass).length;
      const line = MD.el("div", { class: "star-cluster-status" });
      line.appendChild(document.createTextNode("Institution type: "));
      line.appendChild(MD.el("strong", { text: t === "__none" ? "No institution recorded" : t }));
      line.appendChild(document.createTextNode(" — " + fmt(hit) + " of the " + fmt(all.length) + " drawn at full strength; the rest are dimmed, not removed." +
        (state.links !== "off" ? " With Online links on too, only those passing both stay at full strength." : "")));
      st.appendChild(line);
    }
    if (state.links !== "off") {
      const o = linkOption(), all = current.shown.concat(current.bandShown), hit = all.filter(o.test).length;
      const line = MD.el("div", { class: "star-cluster-status" });
      line.appendChild(document.createTextNode("Online links: "));
      line.appendChild(MD.el("strong", { text: o.label }));
      line.appendChild(document.createTextNode(" — " + fmt(hit) + " of the " + fmt(all.length) + " people drawn at full strength; the rest are dimmed, not removed."));
      st.appendChild(line);
    }
    if (!state.selected) {
      if (!state.clusters.size && state.links === "off" && state.colour === "all") st.appendChild(MD.el("span", { class: "muted", text: "Hover a dot for a name; click it for details and its span in time (a gold arc), and click it again to clear. Scroll or pinch over the chart to zoom, or use the + / − buttons (half a zoom step per click); drag to pan. At full zoom-out, scrolling down carries on down the page." }));
      return;
    }
    const p = personById(state.selected);
    st.appendChild(document.createTextNode("Selected: "));
    st.appendChild(MD.el("strong", { text: p.name }));
    st.appendChild(document.createTextNode(p.band
      ? (p.series1
        ? " (Series I correspondent, " + p.series1.folders + " " + plural(p.series1.folders, "folder", "folders") + " of their own; also " + namedText(p) + " of institutions)."
        : " (no folders of their own; " + namedText(p) + ").")
      : " (" + p.folders + " " + plural(p.folders, "folder", "folders") + ")."));
    st.appendChild(document.createTextNode(spanWords(p)));
    if (state.pinned) {
      st.appendChild(MD.el("span", { class: "note", text: " Outside the current view, so drawn in place anyway." }));
    }
    st.appendChild(document.createTextNode(" "));
    st.appendChild(MD.el("button", { class: "star-clear", type: "button", onclick: () => select(null) }, "Clear"));
  }
  function renderNotes() {
    const el = state.dom.notes;
    if (!el) return;
    const dr = current.nodes.map(n => Math.abs(Math.hypot(n.x - G.cx, n.y - G.cy) - n.tr)).sort((a, b) => a - b);
    const med = dr.length ? dr[Math.floor(dr.length / 2)] : 0, max = dr.length ? dr[dr.length - 1] : 0;
    const undated = P.people.filter(p => p.y0 == null).length;
    MD.empty(el);
    const B = P.band;
    if (P.isInst) {
      const drifting = P.people.filter(p => p.drift).length;
      const undatedI = P.people.filter(p => p.y0 == null).length;
      const offAxis = P.people.filter(p => p.y0 != null && (p.y0 < YEARS[0] || p.y0 > YEARS[1])).map(p => p.id + " (" + p.y0 + ")");
      const gr = P.groupings.filter(r => P.key === "both" || r.series === P.key);
      const instNotes = [
        "On the chart: " + fmt(P.people.length) + " " + P.noun + " with " + fmt(P.totalFolders) + " folders. " +
          "Catalogue groupings are not institutions and are left out" + (gr.length ? ": " + gr.map(r => r.display_name + " (" + r.unit + ", " + r.total_folders + " folders)").join("; ") : "") + ".",
        "The scale runs from 1 to " + fmt(P.fMax) + " folders in this view (Series I people run to " + fmt(PREP.views.people.fMax) + "); rings and dot sizes are this view's own.",
        drifting ? fmt(drifting) + " " + plural(drifting, "unit's", "units'") + " folder counts or dates in the prosopography disagree with the finding aid; " +
          "they are drawn as the prosopography has them." : "Folder counts and dates agree with the finding aid.",
        (undatedI ? fmt(undatedI) + " " + plural(undatedI, "unit has", "units have") + " no start date and " + plural(undatedI, "sits", "sit") + " in the undated gap. " : "") +
          (offAxis.length ? "Outside the 1883–1949 axis, drawn at its nearer end and marked ⚑: " + offAxis.join(", ") + "." : "")
      ].filter(Boolean);
      if (state.band && current.band.length) instNotes.push("The Series II/III band of individuals is drawn outside the rings as in the people view.");
      instNotes.forEach(t => el.appendChild(MD.el("li", { text: t })));
      return;
    }
    const notes = [
      "On the chart: every Series I correspondent the finding aid records with at least one folder (" +
        fmt(P.people.length) + " people, " + fmt(P.totalFolders) + " folders). Series II and III are institutions' " +
        "files; the optional Series II/III band adds " + fmt(B.people.length) + " people named inside them who have no " +
        "folders of their own. Records the project made to stand for people outside the finding aid are left out: they are not finding-aid folders.",
      "Distance from Meyer uses a logarithmic scale so the single-folder majority and the heaviest correspondents " +
        "both stay readable. Dots are pushed apart where they would overlap; in this view the typical dot sits " +
        Math.round(med) + " px from its folder ring and the furthest " + Math.round(max) + " px (the 1- and 2-folder " +
        "rings are " + Math.round(G.rScale(1) - G.rScale(2)) + " px apart). Exact folder counts are in the tooltip, " +
        "the ranked list and the details panel.",
      fmt(undated) + " correspondents have no start date; they sit in the gap at the top of the circle."
    ];
    if (state.band && current.band.length) {
      // How far the push-apart moved band marks from their year, in years.
      const perYear = (360 - GAP_DEG) / (YEARS[1] + 1 - YEARS[0]) * Math.PI / 180;
      const dy = current.band.filter(d => d.p.y0 != null).map(d => {
        let da = Math.atan2(d.y - G.cy, d.x - G.cx) - d.ta;
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        return Math.abs(da) / perYear;
      }).sort((a, b) => a - b);
      const bu = B.people.filter(p => p.y0 == null).length;
      notes.push("Series II/III band: " + fmt(B.people.length) + " individuals in institutions, from " + fmt(B.records) + " records. " +
        (P.isInst
          ? fmt(B.series1.size) + " of them also have Series I folders; this view draws no Series I dots, so they are in the band here"
          : fmt(B.series1.size) + " who also have Series I folders stay as their Series I dot (their Series II/III folders " +
            "are listed in its details panel)") + ", and " + fmt(B.people.filter(p => p.kcIds.length > 1).length) + " " +
        plural(B.people.filter(p => p.kcIds.length > 1).length, "person", "people") + " with two records here " +
        plural(B.people.filter(p => p.kcIds.length > 1).length, "is", "are") + " drawn once. " +
        "Each mark sits at the year of the earliest folder that names them; marks are pushed apart where they would " +
        "overlap, so the typical mark sits " + (dy.length ? dy[Math.floor(dy.length / 2)].toFixed(1) : "0") + " years from " +
        "its date and the furthest " + (dy.length ? dy[dy.length - 1].toFixed(1) : "0") + " years. " +
        (bu ? fmt(bu) + " " + plural(bu, "has", "have") + " no dated folder and " + plural(bu, "sits", "sit") + " in the undated gap." : ""));
    }
    notes.forEach(t => el.appendChild(MD.el("li", { text: t })));
  }

  // -------- Selection + controls ------------------------------------------ //
  function select(id) {
    state.selected = id || null;
    if (!G) return;
    paint(); drawOverlay(); renderMeta(); updateSidebarStates(); updateListStyles();
    // PART 109 — zoomed in, a pick from the list or search that sits off
    // screen is panned into view (the zoom level is kept).
    const d = state.selected && current.byId.get(state.selected);
    if (d && zk() > 1.05 && G.zoom) {
      const [sx, sy] = screenPos(d);
      if (sx < 24 || sx > G.size - 24 || sy < 24 || sy > G.size - 24) {
        const [x, y] = dataPos(d);
        G.svg.transition().duration(300).call(G.zoom.translateTo, x, y);
      }
    }
    const row = state.selected && state.dom.list.querySelector('tr[data-id="' + CSS.escape(state.selected) + '"]');
    if (row) row.scrollIntoView({ block: "nearest" });
  }
  // PART 109 — every option clears by clicking it again. A folder step
  // other than the default goes back to the default (10+ folders).
  function setTier(k) { state.tier = k === state.tier && k !== DEFAULT_TIER ? DEFAULT_TIER : k; render(); }
  // PART 117 — the four views are one choice (People, Series II, Series III,
  // II + III); the chosen one clicked again goes back to People.
  function setView(k) {
    const next = k === state.view && k !== "people" ? "people" : k;
    if (next === state.view) return;
    state.view = next;
    switchView();
  }
  // A new state means new counts in every section: rebuild the sidebar and
  // chart. Choices that still make sense carry over (tier, band, links,
  // clusters); a picked type or a selection that is not in the new view is dropped.
  function switchView() {
    usePopulation(state.view);
    pruneClusters();
    if (state.colour !== "all" && !P.typeCounts.some(([t]) => "type:" + t === state.colour) &&
        !(state.colour === "type:__none" && P.noInstitution)) state.colour = "all";
    if (state.selected && !personById(state.selected)) { state.selected = null; MD.closeDrawer(); }
    const rootEl = document.getElementById("network-app");
    state.dom = { notes: state.dom.notes };
    G = null;
    MD.empty(rootEl);
    buildSidebar(rootEl);
    buildChartArea(rootEl);
    applyCollapsedState();
    rebuildChart();
    if (STANDALONE) try { history.replaceState(null, "", "?view=" + state.view + (state.band ? "&band=1" : "")); } catch (e) { /* ignore */ }
  }
  // PART 105 — the band changes the geometry (Series I rings give up
  // BAND_W px), so switching it rebuilds the chart.
  function setBand(on) {
    state.band = !!on;
    if (!state.band && state.selected && personById(state.selected) && personById(state.selected).band) {
      state.selected = null;
      MD.closeDrawer();
    }
    if (!state.band) pruneClusters();        // a band-only cluster would leave nothing drawn
    rebuildChart();
  }
  // A picked type clicked again goes back to "Every type in its own colour";
  // a link option clicked again goes back to "No highlight".
  function setColour(k) {
    state.colour = k === state.colour && k !== "all" ? "all" : k;
    paint(); drawOverlay(); updateListStyles(); renderLegend(); renderMeta(); updateSidebarStates();
  }
  function setLinks(k) {
    state.links = k === state.links && k !== "off" ? "off" : k;
    paint(); drawOverlay(); updateListStyles(); renderLegend(); renderMeta(); updateSidebarStates();
  }

  // -------- Details panels (shared MD.openDrawer) -------------------------- //
  function keepDrawerInFullscreen() {
    const rootEl = document.getElementById("network-app");
    const drawer = document.querySelector(".detail-drawer");
    if (drawer && document.fullscreenElement === rootEl && drawer.parentNode !== rootEl) rootEl.appendChild(drawer);
  }
  function dl(rows) {
    const d = MD.el("dl", { class: "drawer-dl" });
    rows.filter(([, v]) => v).forEach(([k, v]) => { d.appendChild(MD.el("dt", {}, k)); d.appendChild(MD.el("dd", {}, v)); });
    return d;
  }
  // PART 106 — the links behind the Online links highlight (neither is part
  // of the finding aid). An archive named without a link is shown as text.
  function externalLinks(p) {
    if (!p.wiki && !p.archive && !p.archiveInst) return null;
    return dl([
      ["Wikipedia", p.wiki ? MD.el("a", { href: p.wiki, target: "_blank", rel: "noopener", text: "Wikipedia article ↗" }) : null],
      [p.archiveInst ? "Archive — " + p.archiveInst : "Archive", p.archive
        ? MD.el("a", { href: p.archive, target: "_blank", rel: "noopener", text: "Finding aid or catalogue ↗" })
        : (p.archiveInst ? "Named in the record; no link recorded" : null)],
      ["Source", "Not part of the Meyer finding aid"]
    ]);
  }

  // PART 196/198 — a person (a Series I dot, or a key contact in the band) opens the shared person drawer
  // (js/person_drawer.js); an institution, its unit drawer
  function openPersonDrawer(p) {
    if (p.inst) { openUnitDrawer(p); return; }
    MD.openPersonDrawer(p.band ? (p.series1 ? p.series1.id : p.kcIds[0]) : p.id, { from: "correspondents" });
    keepDrawerInFullscreen();
  }

  // PART 108 — details for an institution unit: the documented relationship
  // (folders and years, with any v5 / finding-aid disagreement), what the
  // finding aid records, its key contacts, and every folder entry.
  // PART 288 — "Philip M. Field [I/1143?]": keep the guess only if I/1143's record has the same surname and first initial
  function dropOtherNameGuesses(text) {
    const byUnit = (MD.data && MD.data.byUnit) || new Map();
    const fold = s => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
    return String(text || "").replace(/([^,;\[\]]*?)\s*\[(I\/\d+)\?\]/g, (m, name, unit) => {
      const rec = byUnit.get(unit), words = name.replace(/\(.*?\)/g, " ").trim().split(/\s+/).filter(Boolean);
      const same = rec && words.length && fold(words[words.length - 1]) === fold(rec.lastname) &&
        (words.length < 2 || fold(words[0]).charAt(0) === fold(rec.firstname).charAt(0));
      return same ? m : name;
    }).trim();
  }

  function openUnitDrawer(p) {
    const r = p.rec, sections = [];
    if (p.flags.length) {
      sections.push({ body: MD.el("div", { class: "star-drawer-note star-drawer-note-warn" },
        p.flags.map(f => MD.el("div", { text: f }))) });
    }
    const ties = P.tieCount.get(p.folders) - 1;
    const rel = MD.el("div");
    rel.appendChild(MD.el("p", { class: "star-rel" }, [
      "Correspondence with Adolf Meyer: ",
      MD.el("strong", { text: p.folders + " " + plural(p.folders, "folder", "folders") }),
      ", " + spanText(p) + " (Series " + p.series + (r.sub_series ? ", " + r.sub_series : "") + ")."
    ]));
    rel.appendChild(MD.el("p", { class: "star-rank", text: "Rank " + p.rank + " of " + fmt(P.people.length) + " " + P.noun +
      " by folder count" + (ties ? " (shared with " + fmt(ties) + " " + plural(ties, "other", "others") + ")" : "") +
      ". The heaviest Series I correspondent has " + fmt(PREP.views.people.fMax) + " folders." }));
    sections.push({ label: "The documented relationship", body: rel });
    // PART 113 — everyone this unit's folder text names (key-contact records
    // filed here, people filed under another institution, and Series I
    // correspondents), from data/series23_folder_links.json.
    const named = P.namedIn.get(p.id) || [];
    sections.push({ label: "Recorded in the finding aid", body: dl([
      ["Type", p.type],
      ["Parent", [r.primary_parent_tier1, r.primary_parent_tier2].filter(Boolean).join(" › ") || null],
      // PART 276 (run part G): the "Not Listed" sentinel is not a place (it printed "Not Listed, USA")
      ["Location", [r.city, r.state, r.country].filter(x => x && x !== "Not Listed").join(", ") || null],
      ["Roles named", [r.role_1, r.role_2, r.role_3].filter(Boolean).join("; ") || null],
      // PART 288 (list 1 #1): the source data's guessed Series I numbers ("[I/1143?]") that point to someone of another
      // name (73 of 92) are dropped; a guess whose record has the same surname and first initial stays
      ["People named in its folders", named.length ? null : (dropOtherNameGuesses(r.key_contacts_text) || null)],
      // PART 272 (task 11): the source data's own QA flags (v5 qa_flags), shown as written ("Key Contact: best-guess S1 match"
      // means the key contacts' Series I numbers above are guesses)
      ["Flagged in the source data", String(r.qa_flags || "").split(/;\s*/).filter(f => f && !/^synthetic_row/.test(f)).join("; ") || null]
    ]) });
    if (named.length) {
      const box = MD.el("div", { class: "star-named" });
      const instName = (q, u) => ((q.links.find(l => l.unit === u) || {}).institution || "");
      named.forEach(({ p: q, own, links }) => {
        const drawn = G && G.band && current.byId.has(q.id);
        const nameEl = drawn
          ? MD.el("button", { type: "button", class: "star-named-link", onclick: () => { select(q.id); openPersonDrawer(q); } }, q.name)
          : MD.el("strong", { text: q.name });
        const where = q.series1
          ? "Series I correspondent (" + q.series1.id + ", " + q.series1.folders + " " + plural(q.series1.folders, "folder", "folders") + ")" +
            (own ? "; also filed here" : "; also filed under " + q.units.map(u => u + " " + instName(q, u)).join("; "))
          : own ? "filed here" : "filed under " + q.units.map(u => u + " " + instName(q, u)).join("; ");
        const fl = links.map(l => l.folder.replace(/^Folders? /, "")).join(", ");
        const loose = links.some(l => l.match === "fuzzy");
        box.appendChild(MD.el("div", { class: "star-named-row" + (own ? " is-own" : "") }, [
          MD.el("span", { class: "star-named-mark", "aria-hidden": "true", text: own ? "—" : "- -" }), nameEl,
          MD.el("span", { class: "star-named-meta", text: " · " + where + " · named in " + plural(links.length, "folder ", "folders ") + fl +
            (loose ? " (loose name match; check)" : "") })
        ]));
      });
      const own = named.filter(x => x.own).length;
      box.appendChild(MD.el("p", { class: "star-rank", text: own + " filed here, " + (named.length - own) + " filed elsewhere or with Series I folders of their own. " +
        (G && G.band ? "Hover this institution on the chart to draw their lines; click a name to open that person." : "Turn on individuals in institutions to see them on the chart.") }));
      sections.push({ label: "People named in these folders (" + named.length + ")", body: box });
    }
    if (p.entries.length) {
      const box = MD.el("div", { class: "star-folders" });
      p.entries.forEach(e => {
        const item = MD.el("div", { class: "star-folder" });
        item.appendChild(MD.el("div", { class: "star-folder-head" }, [MD.el("strong", { text: e.folder }), " · " + (e.date || "no date")]));
        item.appendChild(MD.el("blockquote", { class: "star-folder-text", text: e.text }));
        box.appendChild(item);
      });
      sections.push({ label: "Folders in the finding aid (" + p.entries.length + " " + plural(p.entries.length, "entry", "entries") + ")", body: box });
    }
    const ext = externalLinks(p);
    if (ext) sections.push({ label: "Online links", body: ext });
    MD.openDrawer({ title: p.name, subtitle: "Series " + p.series + " · " + p.id + (p.type ? " · " + p.type : ""), sections });
    keepDrawerInFullscreen();
  }

  function openMeyerDrawer() {
    const sections = [];
    sections.push({ label: "Profile", body: dl([
      ["Lifespan", "1866–1950"],
      ["Primary affiliation", "Johns Hopkins, 1910–1941; director of the Henry Phipps Psychiatric Clinic from its opening in 1913"],
      ["Correspondents in the finding aid", fmt(PREP.views.people.people.length) + " (Series I), " + fmt(PREP.views.people.totalFolders) + " folders"],
      ["Individuals in institutions", PREP.shared.band.people.length ? fmt(PREP.shared.band.people.length) + " (named only in institutions' folders; the optional outer band)" : null],
      ["Institutions in the finding aid", fmt(PREP.views.II.people.length) + " Series II and " + fmt(PREP.views.III.people.length) + " Series III units (" +
        fmt(PREP.views.both.totalFolders) + " folders), plus " + PREP.shared.groupings.length + " catalogue groupings"]
    ]) });
    sections.push({ label: "Biography", body: MD.el("p", { class: "meyer-hub-bio", text: MEYER_BIOGRAPHY }) });
    const dates = MD.el("dl", { class: "meyer-hub-chief-dates" });
    CHIEF_DATES.forEach(([y, e]) => { dates.appendChild(MD.el("dt", {}, y)); dates.appendChild(MD.el("dd", {}, e)); });
    sections.push({ label: "Chief Dates", body: dates });
    const refs = MD.el("div", { class: "meyer-hub-references" });
    refs.appendChild(MD.el("a", { href: "https://en.wikipedia.org/wiki/Adolf_Meyer_(psychiatrist)", target: "_blank", rel: "noopener", text: "Wikipedia" }));
    refs.appendChild(MD.el("br"));
    refs.appendChild(MD.el("a", { href: "https://medicalarchives.jhmi.edu/collection/adolf-meyer-collection/", target: "_blank", rel: "noopener",
      text: "Adolf Meyer Collection — Chesney Medical Archives" }));
    sections.push({ label: "References", body: refs });
    sections.push({ label: "Source", body: MD.el("p", { class: "meyer-hub-source",
      text: "Biography and Chief Dates: Adolf Meyer Collection, Alan Mason Chesney Medical Archives, The Johns Hopkins " +
            "Medical Institutions — https://medicalarchives.jhmi.edu/collection/adolf-meyer-collection/" }) });
    MD.openDrawer({ title: "Adolf Meyer", subtitle: "1866–1950 · centre of the chart", sections });
    keepDrawerInFullscreen();
  }

  // PART 109 — test hook, only with ?debug in the URL (used to measure the
  // zoom nudge and frame times; not used by the page itself).
  if (/[?&]debug\b/.test(location.search)) {
    MD.__star = { state, get P() { return P; }, get G() { return G; }, get current() { return current; }, dataPos, screenPos,
      zoomTo: k => G.svg.call(G.zoom.transform, d3.zoomIdentity.translate(G.size / 2, G.size / 2).scale(k).translate(-G.size / 2, -G.size / 2)) };
  }

  // -------- Boot ------------------------------------------------------------ //
  // PART 119 — the Series II/III finding-aid texts (folder counts, dates and
  // entries for the institution views) are read only when this tab first
  // opens, so the rest of the dashboard does not wait for them.
  const FINDING_AID_V = "v=20261101-part312";
  function withFindingAid(data) {
    if (data.findingAid && (data.findingAid.II || data.findingAid.III)) return Promise.resolve(data);
    const base = STANDALONE ? "../data/" : "data/";
    const text = f => fetch(base + f + "?" + FINDING_AID_V).then(r => r.ok ? r.text() : "").catch(() => "");
    return Promise.all([text("series2_findingaid.txt"), text("series3_findingaid.txt")]).then(([II, III]) => {
      data.findingAid = { II, III };
      return data;
    });
  }
  MD.tabInit.network = function (data) {
    const rootEl = document.getElementById("network-app");
    if (!rootEl) return;
    if (typeof window.d3 === "undefined") {
      MD.empty(rootEl);
      rootEl.appendChild(MD.el("div", { class: "placeholder-frame",
        text: "The chart library (d3) failed to load. Check your network connection and reload." }));
      return;
    }
    withFindingAid(data).then(buildTab, e => { console.error("[network]", e); buildTab(data); });
  };
  function buildTab(data) {
    const rootEl = document.getElementById("network-app");
    performance.mark("star-prepare-start");
    PREP = prepare(data);
    performance.mark("star-prepare-end");
    // PART 108 — the variant can open in any state: ?view=people|II|III|both&band=1&tier=10|5|2|all
    const q = new URLSearchParams(location.search);
    const v = (q.get("view") || "people").toLowerCase();
    state.view = v === "ii" ? "II" : v === "iii" ? "III" : v === "both" ? "both" : "people";
    state.band = q.get("band") === "1";
    if (TIERS.some(t => t.key === q.get("tier"))) state.tier = q.get("tier");
    usePopulation(state.view);
    MD.empty(rootEl);
    buildSidebar(rootEl);
    buildChartArea(rootEl);
    const notes = MD.el("ul", { class: "star-notes" });
    rootEl.insertAdjacentElement("afterend", notes);
    state.dom.notes = notes;
    try { state.sidebarCollapsed = localStorage.getItem(SIDEBAR_COLLAPSED_LS_KEY) === "1"; } catch (e) { /* ignore */ }
    applyCollapsedState();
    rebuildChart();
    let rt = null;
    window.addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        const section = document.getElementById("network");
        if (section && section.classList.contains("is-active")) rebuildChart();
      }, 150);
    });
    document.getElementById("network").addEventListener("keydown", ev => {
      if (ev.key === "Escape" && state.selected && !ev.target.closest("input")) select(null);
    });
    // PART 119 — on the dashboard the tab can be hidden while the window
    // resizes; coming back to it re-checks the chart's size.
    window.addEventListener("hashchange", () => {
      setTimeout(() => {
        const section = document.getElementById("network");
        if (section && section.classList.contains("is-active")) rebuildChart();
      }, 0);
    });
  }

})(window);
