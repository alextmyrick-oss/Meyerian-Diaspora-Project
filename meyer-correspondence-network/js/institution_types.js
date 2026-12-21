/* institution_types.js — institution types, their colours, and who counts as
   a correspondent or an institution unit.

   PART 122: the one source of institution-type colour on the dashboard.
   PART 125: the colours are a fixed mapping by type name (TYPE_COLOURS).
   Every surface that colours by type reads colourFor() / colours() here:
     Overview        — institution-type donut and its legend; carousel C
     Correspondents  — Volume & Timing chart (js/network.js)
     Individuals     — the institution-type filter banner
     Institutions    — donut, its legend, the table's row swatches
     Geography       — Institutions map dots, filter-panel swatches, chips
   "No institution recorded" is NONE_COLOUR and grouped small types
   ("Other") are OTHER_COLOUR on every one of them.

   PART 121: moved out of js/network.js unchanged (the PART 115
   no-institution grey, and the typing and population rules; the PART 101 /
   108 palette it also brought is replaced by TYPE_COLOURS in PART 125).
   Loaded with the page, after js/series23_band.js. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};

  // PART 125 — one colour per institution type, fixed by type name: the
  // researcher's mapping of 2026-09-30, entered exactly as given. Nothing is
  // derived from rank or counts, so a change in the data never changes a
  // colour. Every type in the data must be listed; one that is not draws
  // OTHER_COLOUR and is named in a console warning (colours() below).
  // Replaces the PART 101 rank-ordered palette and the PART 108 extra five.
  // PART 127 — two entries changed on the researcher's pick from the PART 126
  // options: General Hospital / Clinic #59a14f -> #2f8b21 (option 1A: the
  // same green, deeper, so it separates from Asylum under deuteranopia;
  // deutan 0.7 -> 8.9) and Tuberculosis Clinic #c18e3d -> #023e71 (option
  // 2A: clear of the Correspondents chart's selection gold; 3.6 -> 37.5).
  const TYPE_COLOURS = new Map([
    ["University / College",                     "#4e79a7"],
    ["Psychiatric Hospital / Clinic",            "#f28e2b"],
    ["Asylum",                                   "#e15759"],
    ["University Medical School / Hospital",     "#76b7b2"],
    ["General Hospital / Clinic",                "#2f8b21"],
    ["Government Agency",                        "#edc948"],
    ["Research Institution / Organization",      "#b07aa1"],
    ["Medical Association",                      "#ff9da7"],
    ["Policy Organization",                      "#9c755f"],
    ["Education",                                "#305173"],
    ["Journal / Periodical",                     "#b76b20"],
    ["Conference / Congress",                    "#a23a3c"],
    ["Law / Criminal Justice",                   "#598a86"],
    ["Philanthropy / Charity / Non-Profit",      "#3e7437"],
    ["Social Services Organization",             "#ba9e3d"],
    ["Corporation / Business",                   "#7f5673"],
    ["Private / Individual",                     "#c47981"],
    ["Military",                                 "#6d503f"],
    ["Children's Institution",                   "#8296b0"],
    ["Disability Institution / Association",     "#fabb87"],
    ["Religious Organization",                   "#e0918c"],
    ["Mental Hygiene",                           "#b0d3d0"],
    ["Neurological Hospital / Clinic",           "#95bb8c"],
    ["Museum / Library / Archive",               "#e1c987"],
    ["Arts / Media",                             "#c1a2b7"],
    ["Children's Association / Group",           "#f5bdc1"],
    ["Eugenics",                                 "#b0988b"],
    ["Psychoanalytic Group",                     "#1e3044"],
    ["Specialty Hospital / Clinic",              "#7f5026"],
    ["Farm / Agriculture",                       "#672b2a"],
    ["Veterinary / Animal Group",                "#476461"],
    ["Public Health",                            "#304e2a"],
    ["University / College Alumni Association",  "#8d7b43"],
    ["Ethnic / National Heritage Society",       "#523a4b"],
    ["Geriatric Institution",                    "#8c5f63"],
    ["Health Resort",                            "#443329"],
    ["Maternity Hospital",                       "#586789"],
    ["Tuberculosis Clinic",                      "#023e71"],
    ["Recreation",                               "#b35f4b"]
  ]);
  // PART 115 — no institution (type) recorded: a filled neutral warm grey.
  // PART 127 — lighter, #b4b1a8 -> #d3d1ca (option 3A): 9 of the 39 type
  // colours fail against it, 2 below colour-blind dE 6 (was 15, 5); Eugenics
  // passes (6.8 -> 16.5). Contrast on white 1.53. docs/DRIFT_WATCH.md §G.
  const NONE_COLOUR = "#d3d1ca";
  const NONE_LABEL = "No institution recorded";
  // PART 122 — "Other": small types grouped into one slice or segment (the
  // Overview donut, carousel C1, the Institutions donut), and any type not in
  // TYPE_COLOURS. One colour everywhere. PART 127 — a warm charcoal,
  // #e4e2db -> #302e28 (option 3A), because the lighter NONE_COLOUR would
  // have sat dE 5.2 from the old pale Other: now dE 55.9 from NONE_COLOUR.
  // It fails against 7 of the 39 type colours, 3 of them among the 30 that
  // appear beside it. Contrast on white 13.6. docs/DRIFT_WATCH.md §G.
  const OTHER_COLOUR = "#302e28";
  // The date axis of the Correspondents chart and the Overview's
  // active-per-year charts.
  const YEARS = [1883, 1949];

  const yearOf = v => { const y = parseInt(String(v == null ? "" : v).slice(0, 4), 10); return Number.isFinite(y) ? y : null; };
  function normName(s) {
    return s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "and")
      .replace(/[’'`]/g, "").replace(/[^a-z0-9]+/g, " ").replace(/\bthe\b/g, "").replace(/\s+/g, " ").trim();
  }

  // An institution's type, looked up by name in meyer_institutions_v5.json
  // (exact, then normalised); for a record's own main institution, falling
  // back to the record's institution_type.
  function makeTypeOf(institutions) {
    const typeByName = new Map(), typeByNorm = new Map();
    (institutions || []).forEach(i => {
      const n = (i.name || "").trim();
      if (!n || !i.type) return;
      typeByName.set(n, i.type);
      if (!typeByNorm.has(normName(n))) typeByNorm.set(normName(n), i.type);
    });
    return (name, rec, isPrimary) =>
      typeByName.get(name) || typeByNorm.get(normName(name)) ||
      (isPrimary ? ((rec.institution_type || "").trim() || null) : null);
  }

  // Every documented Series I correspondence folder: same population as the
  // seriesI strata count in app.js (SYNTH rows are not finding-aid folders;
  // superseded / not_a_person rows are dropped everywhere).
  const isSeriesIPerson = r => r.series === "I" && r.node_type === "INDIVIDUAL" &&
    !String(r.unit || "").startsWith("SYNTH/") && !r.superseded_by && !r.not_a_person && (+r.total_folders || 0) >= 1;
  // Series II / III units, less the finding aid's catalogue groupings.
  const isInstitutionUnit = r => (r.series === "II" || r.series === "III") &&
    !((MD.series23 && MD.series23.GROUPING_UNITS) || new Set()).has(r.unit);

  // A person's type: the type of their main institution; none when no
  // institution is recorded ("Not Listed" or blank).
  function personType(r, typeOf) {
    const prim = (r.primary_institution || "").trim();
    return prim && prim !== "Not Listed" ? typeOf(prim, r, true) : null;
  }
  // A unit's type: its own name looked up, else its institution_type.
  function unitType(r, typeOf) {
    const prim = (r.primary_institution || r.display_name || "").trim();
    return typeOf(prim, r, true) || ((r.institution_type || "").trim() || null);
  }

  // Types in a dataset that TYPE_COLOURS does not list: every institution's
  // type, and every correspondent's and unit's type as the charts assign it.
  function missingTypes(data) {
    const typeOf = makeTypeOf(data.institutions), seen = new Set();
    (data.institutions || []).forEach(i => { const t = (i.type || "").trim(); if (t) seen.add(t); });
    (data.allSeries || []).forEach(r => {
      const t = isSeriesIPerson(r) ? personType(r, typeOf) : isInstitutionUnit(r) ? unitType(r, typeOf) : null;
      if (t) seen.add(t);
    });
    return [...seen].filter(t => !TYPE_COLOURS.has(t));
  }

  // PART 122 / 125 — the type -> colour map every surface reads. Fixed by
  // name, so the same for any dataset; each dataset is checked once for
  // types the map does not list.
  const checked = new WeakSet();
  function colours(data) {
    data = data || MD.data;
    if (data && typeof data === "object" && !checked.has(data)) {
      checked.add(data);
      const missing = missingTypes(data);
      if (missing.length) console.warn("[institution types] no colour for " + missing.join(", ") + "; drawn as Other (js/institution_types.js TYPE_COLOURS).");
    }
    return TYPE_COLOURS;
  }
  // A type's colour: NONE_COLOUR when no type is recorded, OTHER_COLOUR for
  // a type the mapping does not list.
  function colourFor(type, data) {
    const t = (type || "").trim();
    return t ? (colours(data).get(t) || OTHER_COLOUR) : NONE_COLOUR;
  }
  // Every type with a colour, in the mapping's order.
  const types = data => [...colours(data).keys()];

  MD.instTypes = {
    TYPE_COLOURS, NONE_COLOUR, NONE_LABEL, OTHER_COLOUR, YEARS,
    yearOf, normName, makeTypeOf, isSeriesIPerson, isInstitutionUnit, personType, unitType,
    colours, colourFor, types
  };
})(window);
