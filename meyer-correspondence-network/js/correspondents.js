/* correspondents.js — Tab 3 (user-facing label: "Individuals").
   Virtually-scrolled, filterable, sortable table of every individual node
   in the prosopography (Series I, inferred, trainee-only, including the
   six PERSON-typed trainee-only rows added in v2_6). Meyer is excluded.

   Implementation note: render() is split so the toolbar (search + chips)
   is built ONCE at init and only the row body re-renders when filters
   or sort change. This preserves the search input's value and focus
   across keystrokes — the prior implementation rebuilt the input on
   every keystroke, which made it look like the search was broken. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  // PART 236 — the Problematic Figures tiers' names, in the legend pyramid's words (images/legends/tier_pyramid.svg)
  const TIER_NAMES = { A: "Extermination", B: "Coercion at scale", C: "Harm in care", D: "Advocacy and theory", E: "Association and adjacency" };
  MD.tabInit = MD.tabInit || {};

  // -------- Virtual scroll constants ------------------------------------ //
  const ROW_HEIGHT = 38;            // px — must match CSS .vt-row height
  const SCROLL_HEIGHT = 620;        // px — visible viewport
  const BUFFER = 6;                 // extra rows rendered above/below

  const COLS = [
    { key: "lastname",            label: "Last name",           w: "minmax(140px, 1.2fr)" },
    { key: "firstname",           label: "First name",          w: "minmax(110px, 1fr)"   },
    // PART 3.x spot-check-7 (2026-05-15): series column widened
    // 180px → 260px to accommodate cohort-only rows that display BOTH
    // the "Cohort/Roster only" series-label pill AND the source-
    // identification pill ("APA" / "JHUSM AR"). Total required cell
    // width is ~255px (155px series-label + 6px gap + 70px badge +
    // 24px padding); previous 180px caused overflow + clip via
    // `.vt-td { overflow: hidden }`, truncating the badge text to
    // 1-2 visible characters. The flex-shrink:0 fix from spotcheck-6
    // prevented compression but did not solve the overflow clipping.
    { key: "series",              label: "Series",              w: "260px"                },
    // PART 7.9 — three location columns (CL1/CL2/CL3) replacing single "Primary institution"
    { key: "primary_institution",   label: "Institution 1", w: "minmax(160px, 1.6fr)" },
    { key: "secondary_institution", label: "Institution 2", w: "minmax(140px, 1.3fr)" },
    { key: "tertiary_institution",  label: "Institution 3", w: "minmax(140px, 1.3fr)" },
    { key: "city",                label: "City",                w: "minmax(100px, 1fr)"   },
    { key: "country",             label: "Country",             w: "100px"                },
    { key: "date_start",          label: "From",                w: "70px",  numeric: true },
    { key: "date_end",            label: "To",                  w: "70px",  numeric: true },
    { key: "weight",              label: "Folders",             w: "85px",  numeric: true,
      tip: "Series I correspondents: folders under their own name. Co-named correspondents: the folders that name them. Individuals in institutions show 1 here; their details panel lists the folders that name them. Roster-only members have none." },
    { key: "trained",             label: "Phipps",              w: "70px"                 },
    { key: "wiki",                label: "Wiki",                w: "60px"                 }
  ];

  const state = {
    rows: [],
    filtered: [],
    sortKey: "lastname",
    sortDir: 1,
    search: "",
    filters: {
      // PART 88 — Layer + Attributes sections consolidated into ONE
      // "Series & Status" section carrying two subgroups with different
      // combine semantics inside the same Set:
      //   Group A (OR-within, "add"):
      //     series1 | series2 | series3 | phipps | conamed
      //   Group B (AND with everything, "narrow"):
      //     wiki | content_warning
      // applyFiltersAndSort walks the Set and splits these keys apart
      // when building the predicate.
      seriesStatus: new Set(),
      // PART 86 — All 18 cluster label -> Set memberships (14 topic
      // clusters + 4 career-stage cohorts) go through this Set. PART 88
      // adds 2nd Generation Lineage (moved from Attributes).
      clusters: new Set(),      // cluster label strings (multi-select)
      // Cross-tab drill-ins keep their own slots. They render as
      // banners above the table; they combine with the sidebar
      // filters as AND. Reset clears these too.
      institutionType: null,    // Overview donut drill-in
      clusterUnits: null,       // Overview cluster-card drill-in (Set of unit IDs)
      clusterLabel: null
    },
    sidebarCollapsed: false,
    clusterMemberSets: new Map(),  // label -> Set<unit_id>, populated at build
    // DOM handles populated at init
    dom: {}
  };

  // -------- Build rows (v5) --------------------------------------------- //
  // Individuals tab merges three strata:
  //   • Series I rows from data.allSeries (node_type = INDIVIDUAL)   — 4,154
  //   • Keycontact rows from data.keycontacts (inferred correspondents) — 252
  //   • Cohort-only rows from data.cohortRoster (PART 3.x spot-check-4 —
  //     2026-05-15): 63 Phipps Cohort/Roster members who appear in the
  //     Cohort Master Sheet but have no v5 finding-aid correspondence
  //     (e.g., Curt P. Richter, Wendell Muncie, Robert O. Jones,
  //     Justin Adler, Richard L. Jenkins, Dorothea Cross Leighton, etc.)
  // Series II/III rows are surfaced on the Institutions tab instead.
  //
  // `trained` semantics (PART 3.x spot-check-4): the Phipps filter chip
  // matches "row is in the Phipps Cohort/Roster" — which means:
  //   • v5 Series I row whose unit appears in the 254-unit cohortV5UnitSet
  //     (built from cohort roster v5_crosswalk entries) → trained=true
  //   • cohort-only row → trained=true
  //   • any other row → trained=false
  // This replaces the prior `tags.trained_at_phipps` semantics. Effect:
  // the 2 synthetic v5 rows that have hard-coded trained_at_phipps=true
  // (SYNTH/Muncie + SYNTH/Richter, which carry JHU Contemporaries cluster
  // tags rather than Phipps roster membership) are now classed as
  // trained=false in the Individuals tab — the Phipps roster membership
  // is expressed via their native cohort_pid representation instead.
  // Total trained=true count: 254 + 63 = 317 (matches cluster card).
  function buildRows(data) {
    const { allSeries, keycontacts, cohortRoster, extendedCorrespondents } = data;
    const rows = [];

    // Build the cohortV5UnitSet — v5 units that appear in the cohort roster
    // via v5_crosswalk (excluding synthetic SYNTH/* links from
    // SYNTHETIC_COHORT_LINKS, which point to synthetic rows that are not
    // themselves Phipps Cohort/Roster members).
    const cohortV5UnitSet = new Set();
    (cohortRoster || []).forEach(c => {
      if (c.v5_crosswalk && c.v5_crosswalk.unit && !c.v5_crosswalk.synthetic_row) {
        cohortV5UnitSet.add(c.v5_crosswalk.unit);
      }
    });

    // PART 4.1 Phase 2 (2026-05-15) — Canadian-connection helper.
    // The "Canadian connection" filter chip + the row-level r.canadian flag
    // now match if ANY of: primary_country, secondary_country, tertiary_country,
    // or any country in alternate_locations equals Canada. This addresses the
    // Penfield I/3046 case: his primary is Presbyterian Hospital NY (USA), but
    // his RTF unit header lists McGill University, Montreal, Canada as a
    // second institution — captured via Track 2b alternate_locations.
    function hasCanadianConnection(n) {
      const fields = [n.country, n.secondary_country, n.tertiary_country];
      for (const f of fields) {
        if (f && String(f).toLowerCase() === "canada") return true;
      }
      const alts = n.alternate_locations || [];
      for (const a of alts) {
        if (a.country && String(a.country).toLowerCase() === "canada") return true;
      }
      return false;
    }

    // (a) Series I individuals
    // PART 3.x spot-check-6 (2026-05-15): hide SYNTH/* synthetic rows
    // from the Individuals tab. Synthetics (SYNTH/Greenacre,
    // SYNTH/Muncie_co_archival, SYNTH/Richter_co_archival, SYNTH/Hall_*,
    // SYNTH/James_*, SYNTH/Ruml_*, SYNTH/Beers_*, SYNTH/Laughlin_*,
    // SYNTH/Williams_*, SYNTH/Herring_*) are cluster-tag carriers ONLY
    // (JHU Contemporaries, Worcester Era, MHM, etc.). They do not
    // represent actual v5 finding-aid correspondence and previously
    // appeared as duplicates alongside their COHORT/<pid> cohort-only
    // entries (Richter, Muncie) — or with fabricated biographical date
    // ranges that misleadingly implied correspondence dates (Greenacre).
    // Hiding them from Individuals removes the duplication without
    // affecting their cluster-tag carrier role: charts.js + cluster
    // membership counts still read SYNTH/* nodes' tags.clusters arrays.
    allSeries.forEach(n => {
      if (n.node_type !== "INDIVIDUAL") return;
      if (String(n.unit || "").startsWith("SYNTH/")) return;
      if (n.not_a_person) return;    // PART 80 not_a_person filter (defensive; no matches today)
      // PART 204 (task 9) — one row per person (MD.individualsListed, js/app.js): a record merged into another
      // (data/same_person.json, v5's superseded_by) is that person's, not a row of its own
      if (MD.individualsListed && !MD.individualsListed(n.unit)) return;
      else if (!MD.individualsListed && n.superseded_by) return;
      const tags = n.tags || {};
      const primary = (n.primary_institution || "").trim();
      rows.push({
        id: n.unit,
        unit: n.unit,
        lastname: (n.lastname || "").trim(),
        firstname: (n.firstname || "").trim(),
        display_name: n.display_name || "",
        series: MD.displaySeries(n),
        source_layer: "v5",
        primary_institution: primary,
        secondary_institution: (n.secondary_institution || "").trim(),  // PART 7.9 CL2
        tertiary_institution: (n.tertiary_institution || "").trim(),    // PART 7.9 CL3
        primary_institution_type: (n.institution_type || "").trim(),
        city: (n.city || "").trim(),
        country: (n.country || "").trim(),
        date_start: MD.toInt(n.date_start),
        date_end: MD.toInt(n.date_end),
        weight: Number(n.total_folders) || 0,
        // PART 3.x spot-check-4: Phipps roster membership replaces
        // trained_at_phipps tag for filter-chip matching semantics.
        trained: MD.person ? MD.person.isPhipps(n.unit) : cohortV5UnitSet.has(n.unit),   // PART 204: Phipps follows the person
        trained_at_phipps_legacy: !!tags.trained_at_phipps,
        phipps_pending: !!tags.phipps_pending,
        wiki: (n.wikipedia_url || "").trim(),
        archive_url: (n.archive_url || "").trim(),
        archive_institution: (n.archive_institution || "").trim(),
        basis: (n.historical_significance_basis || "").trim(),
        hist_note: (n.hist_sig_note || "").trim(),
        canadian: hasCanadianConnection(n),
        alternate_locations: n.alternate_locations || [],
        diaspora: tags.diaspora || [],
        content_warning: tags.content_warning || [],
        // Stage C-V-2: tier-graduated severity + category
        cw_severity: tags.content_warning_severity || null,
        cw_category: tags.content_warning_category || null,
        clusters: tags.clusters || [],
        // Stage 2.5: demographics
        birthplace_city: n.birthplace_city || '',
        birthplace_state_or_region: n.birthplace_state_or_region || '',
        birthplace_country: n.birthplace_country || '',
        birthplace_source: n.birthplace_source || '',
        dob: n.dob || '',
        year_of_death: n.year_of_death || '',
        nationality: n.nationality || '',
        languages_spoken: n.languages_spoken || [],
        analytical_origin_country: n.analytical_origin_country || '',
        origin_country_source: n.origin_country_source || '',
        isInferred: false, isSeries1: true, isTrainee: false,
        inferredNote: "",
        raw: n
      });
    });

    // PART 79 — supersede alias filter (Extended stratum owner). Any
    // record carrying superseded_by is treated as an alias of its
    // survivor: the row is skipped in the Individuals table so the
    // September 2026 dedup's 16 recorded losers (and this PART's
    // EXT/1579 → KC_064 merge) finally leave the visible surface.
    // Defensively also applied to the Series I and Keycontacts loops
    // below in case future overrides supersede a record there.

    // (b) Keycontact (inferred) rows
    (keycontacts || []).forEach(kc => {
      if (MD.individualsListed ? !MD.individualsListed(kc.keycontact_id) : kc.superseded_by) return;   // PART 79; PART 204: one row per person
      if (kc.not_a_person) return;    // PART 80 not_a_person filter (defensive; KC layer has no such records today)
      // Split "First Middle Last" → ("Last", "First Middle")
      // PART 7.10 — strip a trailing generational suffix (Jr/Sr/II/III/IV) before
      // surname assignment so it isn't mis-read as the surname (KC_008 "…Griswold Jr",
      // KC_245 "…Dunton Jr."). display_name keeps the full name incl. suffix.
      // PART 104 — MD.splitKeycontactName also drops the finding aid's
      // trailing subject ("… re research") from the name and keeps it as
      // nameSubject for the drawer, so Bullis sorts under B, not "research".
      const kcName = MD.splitKeycontactName(kc.name);
      const fullName = kcName.name;
      const lastname = kcName.lastname;
      const firstname = kcName.firstname;
      // Mark with __isKeycontact for the series-label helper
      const tagged = Object.assign({}, kc, { __isKeycontact: true });
      // PART 88 — pre-compute whether this KC row's institutional folder
      // is a Series II or Series III unit. Powers the split of the
      // pre-PART-88 "Individuals in Institutions" option into two
      // Series & Status options (Series II, Series III) with counts
      // that sum to the KC total.
      const _iu = String(kc.institutional_unit || "");
      const isSeries3KC = _iu.startsWith("III/");
      const isSeries2KC = _iu.startsWith("II/") && !isSeries3KC;
      rows.push({
        id: kc.keycontact_id,
        unit: kc.keycontact_id,
        lastname, firstname,
        display_name: fullName,
        nameSubject: kcName.subject,
        series: MD.displaySeries(tagged),
        source_layer: "inferred",
        primary_institution: kc.institution_name || "",
        primary_institution_type: "",
        city: "", country: "",
        date_start: null, date_end: null,
        weight: 1,
        trained: !!(MD.person && MD.person.isPhipps(kc.keycontact_id)),   // PART 204: Phipps follows the person
        phipps_pending: false,
        wiki: (kc.wikipedia_url || "").trim(),
        archive_url: (kc.archive_url || "").trim(),
        archive_institution: (kc.archive_institution || "").trim(),
        basis: (kc.historical_significance_basis || "").trim(),
        hist_note: (kc.note || "").trim(),
        canadian: false,
        diaspora: [], content_warning: [], clusters: [],
        isInferred: true, isSeries1: false, isTrainee: false,
        isSeries2KC, isSeries3KC,
        inferredNote: kc.institutional_unit ?
          (kc.institutional_unit + " — " + (kc.institution_name || "")) : "",
        raw: tagged
      });
    });

    // (c) Cohort-only rows (PART 3.x spot-check-4 — 2026-05-15)
    // Phipps Cohort/Roster members present in the Cohort Master Sheet
    // but absent from v5 finding-aid correspondence. These render as
    // a third stratum in the Individuals tab with a distinct
    // "Cohort/Roster only" series label and a visual badge. Phipps
    // arrival/departure years populate date_start/date_end where
    // available (most entries have null dates — the source workbook
    // has sparse Phipps date data for ~half the cohort).
    (cohortRoster || []).forEach(c => {
      if (!c.cohort_only) return;
      // PART 204 — a roster entry that is the same person as a listed record (data/same_person.json) is that row's Phipps flag
      if (MD.individualsListed && !MD.individualsListed("COHORT/" + c.cohort_pid)) return;
      // Build name fields. cohort_pid format is "00001"..."00320".
      const firstname = ((c.first || "") + " " + (c.middle || "")).trim();
      const lastname = (c.last || "").trim();
      const fullName = (firstname + " " + lastname).trim();
      // Pass node-shaped object to displaySeries with the cohort-only flag
      const tagged = { __isCohortOnly: true };
      // Source-identification badge text (for hover + secondary metadata)
      // PART 3.x spot-check-6 (2026-05-15): "Hopkins annual reports" →
      // "JHUSM annual reports" (JHUSM = Johns Hopkins University School
      // of Medicine — more specific institutional naming to distinguish
      // from JHH / JHU Bloomberg / JHU general).
      const sourceIdNote =
        c.source_identification === "apa_directories" ? "the APA biographical directories" :
        c.source_identification === "hopkins_annual_reports" ? "the Johns Hopkins School of Medicine annual reports" :
        "the cohort master database";
      rows.push({
        id: "COHORT/" + c.cohort_pid,
        unit: "COHORT/" + c.cohort_pid,
        cohort_pid: c.cohort_pid,
        lastname,
        firstname,
        display_name: fullName,
        series: MD.displaySeries(tagged),
        source_layer: "cohort_only",
        alternate_locations: [],
        source_identification: c.source_identification || null,
        source_identification_label: sourceIdNote,
        primary_institution: "",
        primary_institution_type: "",
        city: "", country: "",
        date_start: MD.toInt(c.phipps_arrival),
        date_end: MD.toInt(c.phipps_departure),
        weight: 0,
        // PART 3.x spot-check-4: cohort-only entries ARE Phipps roster
        // members — they trip the Phipps filter chip.
        trained: true,
        trained_at_phipps_legacy: false,
        phipps_pending: false,
        wiki: "",
        archive_url: "",
        archive_institution: "",
        basis: "",
        hist_note: "Phipps Cohort/Roster member; no Meyer correspondence in finding aid. Source identification: " + sourceIdNote + ".",
        canadian: false,
        diaspora: [], content_warning: [], clusters: [],
        isInferred: false, isSeries1: false, isTrainee: true,
        inferredNote: "",
        raw: c
      });
    });

    // (d) Extended correspondents (PART 4.1 Phase 2 — 2026-05-15)
    // Figures extracted from RTF encl. blocks (Series I) + multi-correspondent
    // folder descriptions (Series II/III) who were missed by the original v5
    // parse. ~2,600 unique entities; ~1,529 are NEW (not in v5 Series I, KCs,
    // or Cohort/Roster). Renders as 4th stratum with "Extended" series label
    // and "Encl." or "Co-corr." source-identification badge.
    //
    // Match-status filter: skip entities that already match an existing v5
    // INDIVIDUAL row (existing_v5_match or _initial) — those are
    // double-counted otherwise. Cohort/KC matches similarly skipped. Only
    // surface NEW extended correspondents as their own rows in this stratum.
    (extendedCorrespondents || []).forEach(e => {
      if (e.match_status !== "new_extended_correspondent") return;
      if (MD.individualsListed ? !MD.individualsListed(e.ext_id) : e.superseded_by) return;   // PART 79; PART 204: one row per person
      if (e.not_a_person) return;    // PART 80 not_a_person filter (32 committees / document titles / one role_phrase)
      const fullName = e.display_name || ((e.firstname || "") + " " + (e.surname || "")).trim();
      const tagged = { __isExtended: true };
      // Determine primary extraction type for badge text
      const types = (e.source_references || []).map(sr => sr.extraction_type);
      const primary_type = types.includes("encl") ? "encl" : "secondary_kc";
      const badge_text = primary_type === "encl" ? "Encl." : "Co-corr.";
      const src_count = (e.source_references || []).length;
      const first_ref = (e.source_references || [])[0] || {};
      // Aggregate date range: earliest year, latest year
      const all_years = [];
      (e.source_references || []).forEach(sr => {
        const m = (sr.date_range || "").match(/(\d{4})/g);
        if (m) m.forEach(y => all_years.push(parseInt(y)));
      });
      const date_start = all_years.length ? Math.min(...all_years) : null;
      const date_end = all_years.length ? Math.max(...all_years) : null;
      // Aggregate institutional context from primary_correspondent fields
      const primary_corrs = [...new Set((e.source_references || [])
        .map(sr => sr.primary_correspondent).filter(Boolean))].slice(0, 3);
      const primary_inst_text = primary_corrs.join(" · ");
      // Tooltip body
      const refs_summary = (e.source_references || []).slice(0, 3).map(sr =>
        `${sr.unit}, ${String(sr.date_range || "n.d.").replace(/(\d)-(\d)/g, "$1–$2")}, ${sr.primary_correspondent} (${sr.extraction_type === "encl" ? "among the enclosures" : "in the folder's description"})`
      ).join("; ");
      // PART 88 — "Extended correspondent" -> "Co-named Correspondent"
      // in user-facing tooltip prose (matches MD.displaySeries which
      // now returns "Co-named" for __isExtended rows).
      const tooltip_text = `Co-named correspondent: named in ${src_count} ${src_count===1?"folder":"folders"}. ` +
        refs_summary + (src_count > 3 ? `; and ${src_count-3} more` : "") + "." +
        (e.safety_flags && e.safety_flags.length ? ` Flagged: ${e.safety_flags.map(f => ({ multiple_institutional_contexts: "named under several institutions", "date_span_>25y": "dates span more than 25 years", had_parser_validation_error: "the entry could not be read cleanly" })[f] || f.replace(/_/g, " ")).join("; ")}.` : "");
      rows.push({
        id: e.ext_id,
        unit: e.ext_id,
        ext_id: e.ext_id,
        lastname: e.surname || "",
        firstname: e.firstname || "",
        display_name: fullName,
        series: MD.displaySeries(tagged),
        source_layer: "extended",
        source_extraction_type: primary_type,
        source_badge_text: badge_text,
        source_tooltip: tooltip_text,
        source_count: src_count,
        primary_institution: primary_inst_text,
        primary_institution_type: "",
        city: "", country: "",
        date_start, date_end,
        weight: src_count,
        trained: !!(MD.person && MD.person.isPhipps(e.ext_id)),   // PART 204: Phipps follows the person
        phipps_pending: false,
        wiki: "",
        archive_url: "",
        archive_institution: "",
        basis: "",
        hist_note: "Co-named Correspondent recovered from folder narrative: " + tooltip_text,
        canadian: false,
        diaspora: [], content_warning: [], clusters: [],
        alternate_locations: [],
        isInferred: false, isSeries1: false, isTrainee: false,
        inferredNote: "",
        safety_flags: e.safety_flags || [],
        source_references: e.source_references || [],
        raw: e,
      });
    });

    // PART 290 (list 1 #19): a row's Wikipedia link is the person's: when the row's own record has none, the first link on
    // another of the person's records (the same-person index) or in member_wiki_url_overrides.json is used, so the filter
    // "Wikipedia link present" counts people as the Overview's visibility chart does
    const P = MD.person, wov = MD.wikiUrlOverrides || {}, isUrl = v => /^https?:\/\//.test(String(v || "").trim());
    if (P) {
      const recOf = new Map();
      (data.allSeries || []).forEach(r => recOf.set(r.unit, r));
      (data.keycontacts || []).forEach(k => recOf.set(k.keycontact_id, k));
      (data.extendedCorrespondents || []).forEach(e => recOf.set(e.ext_id, e));
      rows.forEach(r => {
        if (isUrl(r.wiki)) return;
        const hit = P.records(r.id).map(x => wov[x] || (recOf.get(x) || {}).wikipedia_url).find(isUrl);
        if (hit) r.wiki = String(hit).trim();
      });
    }

    return rows;
  }

  // -------- Filters / sort --------------------------------------------- //
  // PART 82 — sidebar filter model:
  //   Layer / Attributes / Analytical clusters / Period are Sets.
  //   Within a Set, options combine as OR (a row satisfies the section
  //   if it matches ANY selected option). Across sections, results
  //   combine as AND (row must satisfy every section that is active).
  //   Overview donut drill-in (institutionType) and cluster drill-in
  //   (clusterUnits) also AND with the sidebar filters.
  function unionOfClusterSets(labelSet) {
    const union = new Set();
    labelSet.forEach(label => {
      const set = state.clusterMemberSets.get(label);
      if (set) set.forEach(u => union.add(u));
    });
    return union;
  }
  function applyFiltersAndSort() {
    const q = state.search.trim().toLowerCase();
    const f = state.filters;
    const clusterUnion = f.clusters.size ? unionOfClusterSets(f.clusters) : null;
    state.filtered = state.rows.filter(r => {
      if (q) {
        const hay = (r.lastname + " " + r.firstname + " " + r.primary_institution).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      // Series & Status (PART 88). The section carries two subgroups
      // that share one Set:
      //   Group A — OR-within ("add"):
      //     series1  -> r.isSeries1
      //     series2  -> r.isSeries2KC
      //     series3  -> r.isSeries3KC
      //     phipps   -> r.trained  (full Phipps cohort, 317 rows)
      //     conamed  -> r.source_layer === "extended" (co-named
      //                 correspondents recovered from the PART 4
      //                 RTF-enclosure + co-named re-parse)
      //   Group B — AND with everything ("narrow"):
      //     wiki             -> !!r.wiki
      //     content_warning  -> r.content_warning.length > 0
      // 2nd Generation Lineage moved to Analytical clusters (PART 88);
      // Canadian Connections moved to Analytical clusters (PART 87).
      if (f.seriesStatus.size) {
        const ss = f.seriesStatus;
        const hasA =
          ss.has("series1") || ss.has("series2") || ss.has("series3") ||
          ss.has("phipps")  || ss.has("conamed");
        if (hasA) {
          const inA =
            (ss.has("series1") && r.isSeries1) ||
            (ss.has("series2") && r.isSeries2KC) ||
            (ss.has("series3") && r.isSeries3KC) ||
            (ss.has("phipps")  && r.trained) ||
            (ss.has("conamed") && r.source_layer === "extended");
          if (!inA) return false;
        }
        if (ss.has("wiki")            && !r.wiki) return false;
        if (ss.has("content_warning") && !(r.content_warning && r.content_warning.length)) return false;
      }
      // Analytical clusters (OR within, membership by unit ID). PART 86 —
      // Period options are now inside this same section, same predicate.
      if (clusterUnion && !clusterUnion.has(r.unit)) return false;
      // Institution-type drill-in (Overview donut)
      if (f.institutionType && r.primary_institution_type !== f.institutionType) return false;
      // Cluster drill-in (Overview cluster card)
      if (f.clusterUnits && !f.clusterUnits.has(r.unit)) return false;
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

  // -------- PART 82 — Sidebar filter panel + table-area toolbar -------- //
  // Replaces the pre-PART-82 three-row `.table-toolbar` block. Layout is
  // now a flex row: [sidebar filter panel] [table area]. The panel port
  // mirrors the census-map Filters panel (js/geography.js:227
  // renderFilterPanel) — four collapsible sections, per-row counts,
  // Reset button, info popovers, on-screen combining-rule hint.
  //
  // Fixes applied here vs the old toolbar:
  //   * Duplicate "Problematic Figures" utility chip DROPPED — the
  //     cluster chip stays. Utility = content_warning>0 (47). Cluster
  //     = tags.clusters.problematic_figures OR content_warning>0 (51).
  //     The cluster is the superset and is the canonical entry (Overview
  //     cluster carousel + About-tab cluster methodology). The utility
  //     chip re-named the SUBSET with the same label — dropping it
  //     preserves the canonical name.
  //   * "Phipps Staff & Trainees (preliminary)" DROPPED — identical
  //     predicate to "Trained at Phipps" after Stage B.1 tightened the
  //     filter to trained_at_phipps only.
  //   * Multi-select clusters + periods (was: one active at a time).
  //   * Reset button (was: none — user had to clear each chip).
  //   * Count on every option (was: counts only on the 16 cluster/period
  //     chips).
  //
  // The row drawer path (openRowDrawer, PART 78 uncertainty note, PART
  // 81 cluster_deferred note) is UNCHANGED. Institution-type drill-in
  // banner + cluster drill-in banner are preserved above the table.
  const CHEVRON_SVG = '<svg class="chevron" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 4l3 3 3-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const SIDEBAR_COLLAPSED_LS_KEY = "md-individuals-sidebar-collapsed-v1";

  function buildToolbar(rootEl) {
    const dom = state.dom;
    // Wrap #individuals-app as a flex row: [panel | table area].
    rootEl.classList.add("individuals-layout");

    // ---- 1. Sidebar panel ---- //
    const panel = MD.el("div", { class: "individuals-filters" });
    dom.panel = panel;

    const panelHead = MD.el("div", { class: "panel-head" });
    panelHead.appendChild(MD.el("span", { class: "panel-title", text: "Filters" }));
    dom.panelActive = MD.el("span", { class: "panel-active-summary", text: "" });
    panelHead.appendChild(dom.panelActive);
    // PART 87 — combining-rule now lives in a panel-head info popover,
    // not as a persistent .panel-hint under the head. Same rule text as
    // PART 86 (Layer/Analytical clusters OR-within, Attributes AND-
    // within, sections AND-across).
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
      "<b>How filters combine.</b> <b>Series &amp; Status</b> holds two subgroups. " +
      "The five <em>series/status</em> options (Series I, In Series II folders, In Series III folders, Phipps Staff " +
      "&amp; Trainees, Co-named Correspondents) <em>add</em> within the section (OR: a row " +
      "matches if it satisfies any of the selected options). The two <em>narrowing</em> " +
      "options (Wikipedia link present, Content warning present) always <em>narrow</em> " +
      "(AND: a row must also carry the flag). <b>Analytical clusters</b> — options " +
      "<em>add</em> within the section (OR). <b>Across sections</b> — AND: a row must " +
      "satisfy every section that has at least one option selected.";
    headInfoBtn.addEventListener("click", ev => {
      ev.stopPropagation();
      const wasOpen = !headPopover.hidden;
      // Close any other popover first.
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

    // PART 85 — sections mount inside a scrollable wrapper so the
    // panel head + hint remain fixed at the top of the sidebar while
    // the (long) list of sections scrolls internally. This is what
    // keeps sidebar height matched to the table card's height while
    // still showing every section.
    dom.panelSections = MD.el("div", { class: "panel-sections" });
    panel.appendChild(dom.panelSections);

    // ---- section builder ---- //
    dom.sections = {};
    function buildSection(key, title, popoverHtml, options, defaultOpen) {
      const section = MD.el("div", {
        class: "section",
        "data-section": key,
        "data-open": defaultOpen === false ? "false" : "true"
      });
      const head = MD.el("div", { class: "section-head" });
      // J-9 (D5): the chevron, title and count are a real toggle button; the info button stays beside it
      const toggleBtn = MD.el("button", { type: "button", class: "section-toggle",
        "aria-expanded": defaultOpen === false ? "false" : "true" });
      toggleBtn.innerHTML = CHEVRON_SVG;
      toggleBtn.appendChild(MD.el("span", { class: "section-title", text: title }));
      const badge = MD.el("span", { class: "section-badge", text: "0" });
      toggleBtn.appendChild(badge);
      head.appendChild(toggleBtn);
      const infoBtn = MD.el("button", {
        class: "info-btn", type: "button",
        "aria-label": "About " + title,
        "aria-expanded": "false",
        title: "About this section"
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
        // close any other popover first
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
      const listbox = MD.el("div", { class: "listbox" });
      const optRows = new Map();  // optKey -> DOM
      options.forEach(opt => {
        // PART 88 — non-clickable subgroup divider rendered inline between
        // options. Used inside Series & Status to visually separate the
        // OR-within series/status options from the AND-with-everything
        // narrowing options (Wikipedia link present, Content warning
        // present).
        if (opt.type === "separator") {
          listbox.appendChild(MD.el("div", {
            class: "subgroup-divider",
            role: "presentation"
          }, [
            MD.el("span", { class: "subgroup-line" }),
            MD.el("span", { class: "subgroup-label", text: opt.label || "" }),
            MD.el("span", { class: "subgroup-line" })
          ]));
          return;
        }
        const row = MD.el("button", {
          type: "button",
          class: "row" + (opt.sub ? " has-sub" : ""),
          "data-opt-key": String(opt.key),
          "aria-pressed": "false",
          // PART 89 — optional per-option hover tooltip (MD.initTooltip
          // reads data-tooltip). Used to explain the Series I / II / III
          // options with wording derived from the finding aid's own
          // series titles.
          "data-tooltip": opt.tip || null
        });
        const label = MD.el("span", { class: "row-label" });
        label.appendChild(MD.el("span", { class: "row-label-main", text: opt.label }));
        // PART 83 — optional per-option explainer, rendered under the label.
        // Used on "Individuals in Institutions" (Layer section) so the
        // meaning of the rename doesn't hide inside the info popover.
        if (opt.sub) {
          label.appendChild(MD.el("span", { class: "row-sub", text: opt.sub }));
        }
        const count = MD.el("span", { class: "row-count", text: MD.fmtInt(opt.count) });
        row.appendChild(label);
        row.appendChild(count);
        row.addEventListener("click", () => {
          const set = state.filters[key];
          if (set.has(opt.key)) set.delete(opt.key);
          else set.add(opt.key);
          updateSidebarStates();
          rerender();
        });
        listbox.appendChild(row);
        optRows.set(opt.key, row);
      });
      body.appendChild(listbox);
      section.appendChild(body);

      dom.sections[key] = { section, head, badge, listbox, optRows };
      return section;
    }

    // ---- Series & Status section ---- //
    // PART 88 — merges the pre-PART-88 Layer + Attributes sections. The
    // PART 87 "Individuals in Institutions" option (KC layer, 252 rows)
    // splits into "Series II" (KC rows whose institutional_unit points
    // at a Series II folder; 196) and "Series III" (KC rows pointing at
    // a Series III folder; 56) — the two counts sum to 252 exactly.
    // "Extended (new)" is renamed "Co-named Correspondents" (matches
    // MD.displaySeries for __isExtended rows, which now returns
    // "Co-named"). "Wikipedia link present" and "Content warning
    // present" move here from the retired Attributes section, but keep
    // their AND-narrow semantic — a subgroup divider between the two
    // subgroups (see buildSection's `{type:"separator"}` handling)
    // makes the OR-vs-AND split visible in the sidebar.
    // PART 89 — subgroup divider removed. The mixed OR/AND semantics
    // are unchanged (see applyFiltersAndSort's seriesStatus branch);
    // the two narrowing options (Wikipedia link present, Content
    // warning present) sit inline with the others but keep the
    // AND-with-everything behaviour. The rule is stated in the
    // section info popover.
    const seriesStatusOpts = [
      { key: "series1", label: "Series I",  count: countRows(r => r.isSeries1),
        tip: "Series I — Correspondence with individuals and related material. Correspondents with their own folder in the finding aid." },
      { key: "series2", label: "In Series II folders", count: countRows(r => r.isSeries2KC),
        tip: "Individuals in institutions filed in Series II, Correspondence with societies and other organizations: named in a society's or organization's folder, with no folder of their own." },
      { key: "series3", label: "In Series III folders", count: countRows(r => r.isSeries3KC),
        tip: "Individuals in institutions filed in Series III, Corporate correspondence: named in a corporate or institutional folder (universities, hospitals, government, journals, foundations), with no folder of their own." },
      { key: "phipps",  label: "Phipps Staff & Trainees",   count: countRows(r => r.trained) },
      { key: "conamed", label: "Co-named Correspondents",     count: countRows(r => r.source_layer === "extended") },
      { key: "wiki",            label: "Wikipedia link present",   count: countRows(r => !!r.wiki) },
      { key: "content_warning", label: "Content warning present",  count: countRows(r => r.content_warning && r.content_warning.length) }
    ];
    dom.panelSections.appendChild(buildSection(
      "seriesStatus", "Series & Status",
      "<b>Series &amp; Status</b> combines two subgroups. " +
      "<b>Series I</b>, <b>In Series II folders</b>, <b>In Series III folders</b>, <b>Phipps Staff &amp; Trainees</b> and <b>Co-named Correspondents</b> <em>add</em> " +
      "within the section (OR: a row matches if it satisfies any of the selected options). " +
      "<b>Wikipedia link present</b> and <b>Content warning present</b> always <em>narrow</em> " +
      "(AND: the row must also carry the flag) — for example, <b>Series I + Wikipedia link present</b> " +
      "returns Series I people with a Wikipedia link, not the union. " +
      "<b>Series I</b> — correspondents with their own folder in the finding aid. " +
      "<b>In Series II folders</b> and <b>In Series III folders</b> — together, the individuals in institutions: people with " +
      "no folder of their own, named in a society's or organization's folder (Series II) or a corporate or institutional " +
      "folder (Series III). " +
      // PART 261 — the counts are the table's own (they were typed in, and had drifted)
      "<b>Phipps Staff &amp; Trainees</b> — the full Phipps cohort roster (" + MD.fmtInt(countRows(r => r.trained)) +
      "), including " + MD.fmtInt(countRows(r => r.trained && r.source_layer === "cohort_only")) + " roster-only " +
      "members, with no correspondence in the finding aid (amber row background in the table); overlaps Series I " +
      "(" + MD.fmtInt(countRows(r => r.trained && r.isSeries1)) + " rows in both), so counts do not sum to the table total. " +
      "<b>Co-named Correspondents</b> — people named beside another correspondent in a folder's description, " +
      "or among a folder's enclosures (added May 2026; formerly &ldquo;extended&rdquo;).",
      seriesStatusOpts
    ));

    // ---- Analytical clusters section ---- //
    // Reuse the buildClusterChipDefs data (member sets keyed by label).
    // PART 86 — the pre-PART-86 "Period" section is merged into
    // Analytical clusters. Period options (JHU Founding Generation,
    // JHU Contemporaries, Worcester Era, New York Years) are membership
    // sets by unit-ID just like the analytical clusters, so they share
    // the same OR-within predicate. state.clusterMemberSets already
    // carries all 18 label -> Set entries; the sidebar rendering just
    // stops splitting them across two sections.
    const clusterDefs = buildClusterChipDefs(state.data);
    // PART 204 (task 9) — a cluster's members as this tab's rows: each record stands for its person's row. PART 291
    // (H-3): and only the rows the tab lists, so an institution's record (Canadian Connections' four) is not counted
    const listed = MD.individualsListed || (() => true);
    clusterDefs.forEach(def => { def.set = new Set([...toRows(def.set)].filter(r => listed(r))); });
    state.clusterMemberSets = new Map();
    clusterDefs.forEach(def => state.clusterMemberSets.set(def.label, def.set));

    const analyticalOpts = clusterDefs
      .map(d => ({ key: d.label, label: d.label, count: d.set.size }))
      .sort((a, b) => b.count - a.count);
    dom.panelSections.appendChild(buildSection(
      "clusters", "Analytical clusters",
      "<b>Analytical clusters.</b> " + (clusterDefs.filter(d => d.row === "analytical").length - 2) + " topic clusters, each defined on the Clusters tab (Cultural Anthropology, which has no card there, on the About tab), and: <b>Canadian Connections</b>: Series I correspondents whose record gives Canada as their country of work, birthplace, second country of work or country of research base, or flags a Canadian connection; <b>2nd Generation Lineage</b>: psychiatrists trained at an institution while a member of Meyer's Phipps cohort led it, or at the Phipps under John C. Whitehorn, his successor, who also corresponded with Meyer; and four groupings by the stages of Meyer's career: <b>Worcester Era</b> (1895–1902), <b>New York Years</b> (1902–1910), <b>JHU Contemporaries</b> (his Johns Hopkins years, 1910–1941) and <b>JHU Founding Generation</b> (the founders of the Johns Hopkins medical institutions and their successors, to the opening of the Phipps Clinic in 1913). The Clusters and About tabs give each rule. <em>Choices add within this section (OR).</em>",
      analyticalOpts
    ));

    rootEl.appendChild(panel);

    // Collapsed strip (shown when panel is collapsed to give width back
    // to the table). One button, click to expand.
    const collapseStrip = MD.el("div", { class: "individuals-filters-collapsed" });
    collapseStrip.appendChild(MD.el("button", {
      class: "panel-expand-btn", type: "button",
      title: "Show filters",
      onclick: toggleSidebarCollapse
    }, "Filters ›"));
    dom.collapseStrip = collapseStrip;
    rootEl.appendChild(collapseStrip);

    // ---- 2. Table area ---- //
    const tableArea = MD.el("div", { class: "individuals-table-area" });
    dom.tableArea = tableArea;

    const toolsBar = MD.el("div", { class: "table-tools-bar" });
    dom.search = MD.el("input", {
      type: "search", class: "table-search",
      placeholder: "Search name or institution…",
      "aria-label": "Search individuals",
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

    // PART 85 — Fullscreen control. Same visual language as the maps'
    // .md-fullscreen-btn but rendered as a stand-alone chip (no
    // leaflet-bar wrapper). Target is #individuals-app so sidebar +
    // table expand together; browser Fullscreen API (Escape exits).
    // The is-fs class on the control swaps the icon.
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

    // Institution-type drill-in banner (Overview donut) + cluster drill-in
    // banner (Overview cluster card): mounted inside the table area so they
    // appear above the table header, not next to the sidebar panel.
    dom.instTypeBanner = MD.el("div", { class: "filter-banner", style: "display:none;" });
    tableArea.appendChild(dom.instTypeBanner);
    dom.clusterBanner = MD.el("div", { class: "filter-banner cluster-banner", style: "display:none;" });
    tableArea.appendChild(dom.clusterBanner);

    rootEl.appendChild(tableArea);

    // Persistent collapsed state (localStorage) — restore before first
    // render so the table lays out at its intended width.
    // J-9 (D13): with no saved choice, the sidebar starts collapsed on a window under 900 px
    state.sidebarCollapsed = window.innerWidth < 900;
    try {
      const saved = localStorage.getItem(SIDEBAR_COLLAPSED_LS_KEY);
      if (saved !== null) state.sidebarCollapsed = saved === "1";
    } catch (e) { /* private mode / blocked storage — keep the default */ }
    applyCollapsedState();
    updateSidebarStates();

    // PART 85 — sidebar/table alignment. The table's natural height is
    // driven by the vertical scroll frame (SCROLL_HEIGHT + tools bar +
    // vt-header + padding + border). We measure that once at boot and
    // set --individuals-h on the flex container; the sidebar inherits
    // via height: 100% and scrolls its .panel-sections internally.
    // Re-measured on fullscreenchange (fullscreen expands the vt-scroller
    // to flex-fill) and on window resize (viewport-driven padding
    // changes). ResizeObserver stays on the table area so any future
    // internal size drift also re-syncs.
    function syncContainerHeight() {
      if (document.fullscreenElement === rootEl) {
        rootEl.style.removeProperty("--individuals-h");
        return;
      }
      // Natural height = sum of table children + padding + border.
      const cs = getComputedStyle(tableArea);
      const padTop = parseFloat(cs.paddingTop) || 0;
      const padBot = parseFloat(cs.paddingBottom) || 0;
      const borderTop = parseFloat(cs.borderTopWidth) || 0;
      const borderBot = parseFloat(cs.borderBottomWidth) || 0;
      const kids = [toolsBar, dom.instTypeBanner, dom.clusterBanner,
                    tableArea.querySelector(".vt-header"),
                    tableArea.querySelector(".vt-scroller")];
      let inner = 0;
      kids.forEach(el => {
        if (!el) return;
        if (el.style.display === "none") return;
        inner += el.offsetHeight;
      });
      const total = inner + padTop + padBot + borderTop + borderBot;
      if (total > 0) rootEl.style.setProperty("--individuals-h", total + "px");
    }
    // Defer to next frame so the just-mounted scroll frame has a size.
    requestAnimationFrame(syncContainerHeight);
    // Re-sync on fullscreenchange (in and out) and on window resize.
    document.addEventListener("fullscreenchange", () => {
      // Toggle the is-fs class on the control for icon swap.
      fsControl.classList.toggle("is-fs", document.fullscreenElement === rootEl);
      requestAnimationFrame(syncContainerHeight);
    });
    window.addEventListener("resize", () => requestAnimationFrame(syncContainerHeight));
  }

  // Module-scope factory for the analytical + period cluster definitions.
  // Extracted from the pre-PART-82 buildToolbar so buildSidebar can request
  // the same 14 + 4 sets by label. The member sets themselves are unchanged.
  function buildClusterChipDefs(data) {
    const defs = clusterChipDefs(data);
    // PART 291 (list 1 #34, H-3) — the Clusters tab's exclusions (js/charts.js): Kafka, Wilmanns, the Committee for
    // National Morale, the other Adolf Meyer, the duplicate Einstein and Hobson records
    const X = MD.clusterMembershipExclusions || new Set();
    defs.forEach(def => X.forEach(u => def.set.delete(u)));
    return defs;
  }
  function clusterChipDefs(data) {
    const d = data || {};
    const buildClusterMembers = (clusterKey) => {
      const v5 = (d.allSeries || [])
        .filter(n => (n.tags && n.tags.clusters || []).includes(clusterKey))
        .map(n => n.unit);
      const ext = (d.extendedCorrespondents || [])
        .filter(e => (e.tags && e.tags.clusters || []).includes(clusterKey))
        .map(e => e.match_unit_id || e.ext_id);
      return new Set([...v5, ...ext]);
    };
    // Nobel Laureates — explicit roster (mirrors Overview card hardcoded set).
    const nobelSet = new Set([
      "I/581","I/622","I/734","I/2713","I/2766","I/3029","I/3524","I/4016",
      "I/21","I/1828","I/1973","I/2706",
      "EXT/0626","KC_100"
    ]);
    // PART 5.2 — clusters that include KC layer.
    const buildClusterMembersWithKC = (clusterKey) => {
      const v5 = (d.allSeries || [])
        .filter(n => (n.tags && n.tags.clusters || []).includes(clusterKey))
        .map(n => n.unit);
      const ext = (d.extendedCorrespondents || [])
        .filter(e => (e.tags && e.tags.clusters || []).includes(clusterKey))
        .map(e => e.match_unit_id || e.ext_id);
      const kc = (d.keycontacts || [])
        .filter(k => (k.tags && k.tags.clusters || []).includes(clusterKey))
        .map(k => k.keycontact_id);
      return new Set([...v5, ...ext, ...kc]);
    };
    // (PART 87's buildCanadianBranchSet helper removed at PART 89.
    // Canadian Connections is back to the pre-PART-87 five-signal
    // union built via buildClusterMembersWithKC("canadian_branch");
    // see the cluster-def entry below for the reasoning.)
    return [
      { row: "analytical", label: "Mental Hygiene Movement",
        set: buildClusterMembers("mental_hygiene_movement") },
      { row: "analytical", label: "Progressive Reform",
        set: buildClusterMembers("progressive_reform") },
      { row: "analytical", label: "Immigrant & Refugee Scholars",
        set: buildClusterMembers("refugee_scholars") },
      { row: "analytical", label: "APA Presidents",
        set: buildClusterMembers("apa_presidents") },
      { row: "analytical", label: "Nobel Laureates",
        set: nobelSet },
      { row: "analytical", label: "Politicians",
        set: buildClusterMembersWithKC("politicians") },
      { row: "analytical", label: "Legal Scholars / Judges",
        set: buildClusterMembersWithKC("legal_scholars_judges") },
      { row: "analytical", label: "Cultural Figures",
        set: buildClusterMembersWithKC("cultural_figures") },
      { row: "analytical", label: "Psychologists",
        set: buildClusterMembersWithKC("psychologists") },
      // PART 190 — the two clusters data/cluster_additions.json adds (PART 185), after Psychologists as on the Clusters tab
      { row: "analytical", label: "Psychical Research",
        set: buildClusterMembersWithKC("psychical_research") },
      { row: "analytical", label: "Heterodox Movements",
        set: buildClusterMembersWithKC("heterodox_movements") },
      // PART 256 — Pre-Hopkins Staff & Trainees (PREMEYER_people; data/cluster_additions.json), after them as on the Clusters tab
      { row: "analytical", label: "Pre-Hopkins Staff & Trainees",
        set: buildClusterMembersWithKC("pre_hopkins") },
      { row: "analytical", label: "Scientific Luminaries",
        set: buildClusterMembersWithKC("scientific_luminaries") },
      { row: "analytical", label: "Medical Luminaries",
        set: buildClusterMembersWithKC("medical_luminaries") },
      { row: "analytical", label: "Problematic Figures",
        set: buildClusterMembersWithKC("problematic_figures") },
      { row: "analytical", label: "Cultural Anthropology",
        set: buildClusterMembersWithKC("cultural_anthropology") },
      // PART 89 — renamed "Canadian Branch" -> "Canadian Connections"
      // and restored the pre-PART-87 five-signal union definition
      // (country + canadian_connection flag + birthplace_country +
      // secondary_country + analytical_origin_country). This restores
      // the 17 individuals PART 87's strict-address rule removed —
      // Hincks, Chisholm, Osler, Cullen, MacCurdy, and the rest —
      // whose Canadian identity is birthplace-, secondary-country-,
      // or analytical-origin-derived rather than current-address-
      // derived. Set built via buildClusterMembersWithKC (allSeries +
      // extended + KC layers, filtered by tags.clusters.canadian_
      // branch). PART 89 also keeps the pre-PART-89 internal cluster
      // tag key `canadian_branch` unchanged (data field). Count: 101.
      { row: "analytical", label: "Canadian Connections",
        set: buildClusterMembersWithKC("canadian_branch") },
      // PART 88 — moved from Attributes into Analytical clusters. PART 189: its members are the SECONDGEN release's
      // headline records, joined to tags.clusters at load (data/cluster_additions.json); meyer_lineage_g2 is not read
      { row: "analytical", label: "2nd Generation Lineage",
        set: buildClusterMembersWithKC("g2_lineage") },
      { row: "period", label: "JHU Founding Generation",
        set: buildClusterMembers("jhu_founding_generation") },
      { row: "period", label: "JHU Contemporaries",
        set: buildClusterMembers("jhu_contemporaries") },
      { row: "period", label: "Worcester Era",
        set: buildClusterMembers("worcester_era") },
      { row: "period", label: "New York Years",
        set: buildClusterMembers("new_york_years") }
    ];
  }

  // PART 102 — shared with the Correspondents: Volume & Timing tab so both
  // tabs use one definition of the 19 analytical clusters.
  MD.buildClusterChipDefs = buildClusterChipDefs;

  // Row-count helper for the sidebar sections.
  function countRows(pred) {
    let n = 0;
    for (const r of state.rows) if (pred(r)) n++;
    return n;
  }

  function resetAllFilters() {
    state.filters.seriesStatus.clear();
    state.filters.clusters.clear();
    state.filters.institutionType = null;
    state.filters.clusterUnits = null;
    state.filters.clusterLabel = null;
    // Close any open info popovers.
    if (state.dom.panel) {
      state.dom.panel.querySelectorAll(".info-popover").forEach(p => p.hidden = true);
      state.dom.panel.querySelectorAll(".info-btn.on").forEach(b => b.classList.remove("on"));
    }
    updateSidebarStates();
    updateInstTypeBanner();
    updateClusterBanner();
    rerender();
  }

  function toggleSidebarCollapse() {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_LS_KEY, state.sidebarCollapsed ? "1" : "0");
    } catch (e) { /* ignore blocked storage */ }
    applyCollapsedState();
  }

  function applyCollapsedState() {
    const rootEl = document.getElementById("individuals-app");
    if (!rootEl) return;
    rootEl.classList.toggle("sidebar-collapsed", state.sidebarCollapsed);
  }

  function updateSidebarStates() {
    if (!state.dom.sections) return;
    const f = state.filters;
    let anyActive = 0;
    const sectionMap = {
      seriesStatus: f.seriesStatus,
      clusters:     f.clusters
    };
    Object.keys(sectionMap).forEach(sk => {
      const set = sectionMap[sk];
      const info = state.dom.sections[sk];
      if (!info) return;
      const has = set.size > 0;
      // Row active/dim states
      info.optRows.forEach((row, key) => {
        const active = set.has(key);
        row.classList.toggle("is-active", active);
        row.classList.toggle("is-dim", has && !active);
        row.setAttribute("aria-pressed", active ? "true" : "false");
      });
      // Section badge count
      info.badge.textContent = MD.fmtInt(set.size);
      info.badge.classList.toggle("on", has);
      anyActive += set.size;
    });
    // Panel-head activity summary
    if (state.dom.panelActive) {
      state.dom.panelActive.textContent = anyActive ? ("· " + anyActive + " active") : "";
    }
    if (state.dom.panelReset) {
      state.dom.panelReset.disabled = anyActive === 0
        && !f.institutionType && !f.clusterUnits;
    }
  }

  // PART 82 — shim for callers of the pre-sidebar chip-state updater.
  // Redirects to the sidebar-aware updater + the banner refreshers.
  function updateChipStates() {
    updateSidebarStates();
    updateInstTypeBanner();
    updateClusterBanner();
  }

  function updateInstTypeBanner() {
    const banner = state.dom.instTypeBanner;
    if (!banner) return;
    const t = state.filters.institutionType;
    if (!t) { banner.style.display = "none"; return; }
    MD.empty(banner);
    banner.style.display = "flex";
    const swatch = MD.el("span", {
      class: "swatch-dot",
      style: "background:" + MD.instTypes.colourFor(t)
    });
    banner.appendChild(swatch);
    banner.appendChild(MD.el("span", {
      text: "Filtered by institution type: " + t
    }));
    banner.appendChild(MD.el("button", {
      class: "banner-close", "aria-label": "Clear filter",
      onclick: () => { state.filters.institutionType = null; updateInstTypeBanner(); rerender(); }
    }, "× clear"));
  }

  function buildScrollFrame(rootEl) {
    const dom = state.dom;
    const gridTemplate = COLS.map(c => c.w).join(" ");

    // PART 86 — header now lives INSIDE the scroller instead of being a
    // sibling, wrapped together with the row-spacer inside a .vt-content
    // whose `min-width: max-content` establishes a shared horizontal
    // scroll context. The header is `position: sticky; top: 0` so it
    // pins to the top on vertical scroll while moving horizontally with
    // the rows. This is what keeps the header and body columns in sync
    // when the grid template overflows the table area's width (which
    // happens at 1400 px viewport because the grid minimums sum to more
    // than the available table width).
    // J-3 (D4) — table semantics for the virtual table: each header cell is a columnheader holding a
    // real <button> (its click bubbles to the cell's handler) and carries aria-sort; each row's name is
    // a <button> that opens the drawer (its click bubbles to the row's handler).
    const header = MD.el("div", { class: "vt-header", role: "row", "aria-rowindex": "1", style: "grid-template-columns:" + gridTemplate + ";" });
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
      th.appendChild(MD.el("button", { type: "button", class: "vt-sort-btn" },
        [c.label, MD.el("span", { class: "sort-arrow", "aria-hidden": "true", text: " " })]));
      if (c.sub) th.appendChild(MD.el("span", { class: "vt-th-sub", text: c.sub }));
      if (c.tip) th.setAttribute("data-tooltip", c.tip);
      header.appendChild(th);
    });
    dom.header = header;

    const scroller = MD.el("div", { class: "vt-scroller" });
    const content  = MD.el("div", { class: "vt-content", role: "table", "aria-label": "Individuals" });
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

    // Throttled scroll handler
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
      arrow.textContent = sorted ? (state.sortDir === 1 ? " ▲" : " ▼") : "";
      if (sorted) th.setAttribute("aria-sort", state.sortDir === 1 ? "ascending" : "descending");
      else th.removeAttribute("aria-sort");
    });
  }

  // -------- Per-render row rendering ----------------------------------- //
  function rerender() {
    applyFiltersAndSort();
    state.dom.spacer.style.height = (state.filtered.length * ROW_HEIGHT) + "px";
    state.dom.scroller.scrollTop = 0;
    renderVisibleRows();
    state.dom.meta.textContent =
      MD.fmtInt(state.filtered.length) + " of " + MD.fmtInt(state.rows.length) + " shown";
    state.dom.content.setAttribute("aria-rowcount", String(state.filtered.length + 1));
  }

  function renderVisibleRows() {
    // PART 86 — the scroll container now holds the sticky header + the
    // row-spacer inside a shared .vt-content, so `scrollTop` measures
    // from the top of .vt-content (i.e. from the top of the header).
    // Rows sit inside .vt-spacer, whose top offset within .vt-content
    // is the header's height. Subtract that to get the row-relative
    // scroll offset. Viewport height is now dynamic (scroller is flex-
    // sized, not the pre-PART-86 fixed SCROLL_HEIGHT).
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
    const row = MD.el("div", {
      class: "vt-row" +
        (r.isInferred ? " row-inferred" : "") +
        (r.isTrainee ? " row-trainee" : "") +
        // PART 3.x spot-check-4: cohort-only rows get faint amber shading.
        (r.source_layer === "cohort_only" ? " row-cohort-only" : "") +
        // PART 4.1 Phase 2 (2026-05-15): extended-correspondent rows get
        // amber-rose accent (distinct from cohort-only amber). Stratum:
        // extracted from RTF encl. blocks / S-II/III multi-correspondent.
        (r.source_layer === "extended" ? " row-extended" : ""),
      style: "grid-template-columns:" + state.dom.gridTemplate +
             "; top:" + (idx * ROW_HEIGHT) + "px;",
      role: "row", "aria-rowindex": String(idx + 2),
      onclick: () => openRowDrawer(r)
    });

    const tt = MD.content.tooltips || {};
    const seriesDesc = MD.content.seriesDescriptions || {};

    // Last name (with optional CDN badge + tier badge for tagged rows)
    const tierBadge = r.cw_severity ? MD.el("span", {
      class: "tier-badge tier-badge-" + r.cw_severity,
      // PART 236 — the tier's name, in the legend pyramid's words
      "data-tooltip": "Tier " + r.cw_severity + (TIER_NAMES[r.cw_severity] ? ", " + TIER_NAMES[r.cw_severity] : "") +
        (r.cw_category ? " — " + r.cw_category.replace(/_/g, " ") : "")
    }, r.cw_severity) : null;
    row.appendChild(MD.el("div", { class: "vt-td" }, [
      MD.el("button", { type: "button", class: "vt-open", "aria-haspopup": "dialog",
        "aria-label": r.lastname + (r.firstname ? ", " + r.firstname : "") }, r.lastname),
      r.canadian ? MD.el("span", {
        class: "canadian-badge",
        "data-tooltip": tt.canadian
      }, "CDN") : null,
      tierBadge
    ]));

    row.appendChild(MD.el("div", { class: "vt-td", text: r.firstname }));

    // Series cell — every stratum gets a styled badge + tooltip.
    const seriesCell = MD.el("div", { class: "vt-td" });
    const seriesClass = MD.SERIES_CLASS[r.series] || "";
    seriesCell.appendChild(MD.el("span", {
      class: "series-label " + seriesClass,
      "data-tooltip": seriesDesc[r.series] || r.series
    }, r.series));
    if (r.isInferred) {
      // PART 83 — the redundant "filed inst." sub-badge is dropped. The
      // primary badge now reads "In Institutions" (via MD.displaySeries),
      // which already carries the same information; a sub-badge saying
      // the same thing added noise, not clarity. Extended / cohort-only /
      // trainee rows keep their sub-badges (they carry independent
      // provenance detail: extraction type, source workbook, trainee flag).
    } else if (r.source_layer === "extended") {
      // PART 4.1 Phase 2 — extended-correspondent badge (Encl. / Co-corr.)
      seriesCell.appendChild(MD.el("span", {
        class: "inferred-badge extended-badge",
        "data-tooltip": r.source_tooltip || "Co-named correspondent: named in a folder's description or among its enclosures"
      }, r.source_badge_text || "Ext."));
    } else if (r.source_layer === "cohort_only") {
      // PART 3.x spot-check-5 (2026-05-15): badge label now sourced from
      // r.source_identification rather than literal "cohort-only" text.
      // Asterisked surnames in the Cohort Master Sheet source workbook
      // were identified via APA membership directories (1950 + 1963);
      // non-asterisked were identified via Hopkins annual reports.
      // The badge text surfaces this distinction at-a-glance:
      //   apa_directories       → "APA"
      //   hopkins_annual_reports→ "Hopkins"
      //   (other/missing)       → "Cohort" (fallback)
      const badgeText =
        r.source_identification === "apa_directories" ? "APA" :
        r.source_identification === "hopkins_annual_reports" ? "Hopkins reports" :
        "Roster";
      seriesCell.appendChild(MD.el("span", {
        class: "inferred-badge cohort-only-badge",
        "data-tooltip": "Roster only: on the Phipps cohort roster, with no correspondence in the finding aid. Source of their Phipps years: " + (r.source_identification_label || "the cohort master database") + "."
      }, badgeText));
    } else if (r.isTrainee) {
      seriesCell.appendChild(MD.el("span", {
        class: "inferred-badge",
        "data-tooltip": tt.trainee
      }, "trainee"));
    }
    row.appendChild(seriesCell);

    row.appendChild(MD.el("div", { class: "vt-td", text: r.primary_institution }));
    row.appendChild(MD.el("div", { class: "vt-td", text: r.secondary_institution || "" }));  // PART 7.9 CL2
    row.appendChild(MD.el("div", { class: "vt-td", text: r.tertiary_institution || "" }));   // PART 7.9 CL3
    row.appendChild(MD.el("div", { class: "vt-td", text: r.city }));
    row.appendChild(MD.el("div", { class: "vt-td", text: r.country }));
    row.appendChild(MD.el("div", { class: "vt-td col-num", text: r.date_start != null ? String(r.date_start) : "—" }));
    row.appendChild(MD.el("div", { class: "vt-td col-num", text: r.date_end != null ? String(r.date_end) : "—" }));
    row.appendChild(MD.el("div", {
      class: "vt-td col-num col-folders",
      text: r.weight ? MD.fmtInt(r.weight) : "—"
    }));
    row.appendChild(MD.el("div", {
      class: "vt-td",
      text: r.trained ? "Yes" : "",
      "data-tooltip": r.trained ? tt.phipps_yes : null
    }));

    // Wiki cell: arrow link if URL present; gap flag if high-folder-count
    // and missing (likely historically significant figure).
    const wikiCell = MD.el("div", { class: "vt-td" });
    if (r.wiki) {
      wikiCell.appendChild(MD.el("a", {
        href: r.wiki, target: "_blank", rel: "noopener noreferrer",
        "data-tooltip": tt.wikiOpen,
        "aria-label": tt.wikiOpen,
        onclick: e => e.stopPropagation()
      }, "↗"));
    } else if (r.weight >= 10 && r.isSeries1) {
      // Threshold: 10+ folders, in Series I, no wiki — flag as a gap.
      wikiCell.appendChild(MD.el("span", {
        class: "wiki-gap-flag",
        "data-tooltip": tt.wiki_gap
      }, "?"));
    }
    row.appendChild(wikiCell);
    Array.from(row.children).forEach(td => td.setAttribute("role", "cell"));   // J-3 (D4)

    return row;
  }

  // -------- Drawer (Stage A v5) ---------------------------------------- //
  // PART 196/198 — a row opens the shared person drawer (js/person_drawer.js); the Individuals drawer it replaced is retired
  function openRowDrawer(r) {
    MD.openPersonDrawer(r.id, { from: "individuals" });
  }

  // -------- Download --------------------------------------------------- //
  function downloadFiltered() {
    // PART 104 — name_note carries what the drawer shows beside the name:
    // the uncertainty note for a name with the cataloguer's "?", and the
    // finding-aid subject removed from a keycontact name.
    const nameNote = r => [
      (r.display_name || (r.firstname + " " + r.lastname)).indexOf("?") !== -1 ? MD.UNCERTAIN_NAME_NOTE : "",
      r.nameSubject ? "Subject in the finding aid: " + r.nameSubject : ""
    ].filter(Boolean).join(" ");
    MD.downloadCSV("meyerian-diaspora-individuals.csv", state.filtered.map(r => ({
      node_id: r.id, lastname: r.lastname, firstname: r.firstname,
      name_note: nameNote(r),
      series: r.series,
      corresponding_location_1: r.primary_institution,
      corresponding_location_2: r.secondary_institution || "",
      corresponding_location_3: r.tertiary_institution || "",
      city: r.city, country: r.country,
      date_start: r.date_start || "", date_end: r.date_end || "",
      folders_or_contexts: r.weight,
      trained_at_hopkins: r.trained ? "Yes" : "",
      wikipedia_url: r.wiki,
      canadian_connection: r.canadian ? "Yes" : "",
      // PART 88 — pre-PART-88 Extended rows were mis-labelled "Series I"
      // in the CSV because the stratum check only tested isInferred /
      // isTrainee (Extended rows have all three flags false). Add an
      // explicit branch that reads source_layer.
      stratum: r.isInferred                    ? "In Institutions" :
               r.isTrainee                     ? "Roster only" :
               r.source_layer === "extended"   ? "Co-named Correspondent" :
                                                 "Series I"
    })));
  }

  // -------- External entry points -------------------------------------- //
  // Exposed so the Overview donut-click handler can drill in here.
  MD.individualsApplyInstTypeFilter = function (instType) {
    state.filters.institutionType = instType || null;
    if (state.dom.instTypeBanner) {
      updateInstTypeBanner();
      rerender();
    }
  };

  // Stage B.1: cluster-card drill-in (Overview "View all in Individuals →").
  // Accepts a Set of unit IDs + a human-readable label; restricts the table
  // to those rows and shows a clear banner with a one-click clear button.
  // PART 204 (task 9) — ids as this tab's rows: each record goes to the row that stands for its person (MD.person,
  // MD.individualsListed); a record of a person with no row here (an institution unit) is kept as it is
  function toRows(set) {
    if (!set || !MD.person || !MD.individualsListed) return set;
    return new Set([...set].map(u => { const r = MD.person.standIn(u, MD.individualsListed); return MD.individualsListed(r) ? r : u; }));
  }
  MD.individualsApplyClusterFilter = function (unitsSet, label) {
    unitsSet = toRows(unitsSet);
    state.filters.clusterUnits = unitsSet && unitsSet.size ? unitsSet : null;
    state.filters.clusterLabel = label || null;
    if (state.dom.clusterBanner) {
      updateClusterBanner();
      rerender();
    }
  };

  function updateClusterBanner() {
    const banner = state.dom.clusterBanner;
    if (!banner) return;
    // PART 82 — the pre-sidebar toolbar synced a `[data-cluster-chip]`
    // active state here so the banner's × close would visually clear the
    // matching chip. The sidebar cluster section is its own multi-select
    // surface and is not driven by the Overview drill-in, so no DOM sync
    // is needed here anymore; drill-in and sidebar are independent AND
    // filters (see applyFiltersAndSort).
    const set = state.filters.clusterUnits;
    if (!set || !set.size) { banner.style.display = "none"; return; }
    MD.empty(banner);
    banner.style.display = "flex";
    banner.appendChild(MD.el("span", { class: "swatch-dot",
      style: "background:#2c7a7a;" }));
    banner.appendChild(MD.el("span", { text:
      "Filtered by cluster: " + (state.filters.clusterLabel || "(unnamed)") +
      " · " + set.size + " rows"
    }));
    banner.appendChild(MD.el("button", {
      class: "banner-close", "aria-label": "Clear cluster filter",
      onclick: () => {
        state.filters.clusterUnits = null;
        state.filters.clusterLabel = null;
        updateClusterBanner();
        rerender();
      }
    }, "× clear"));
  }

  MD.tabInit.individuals = function (data) {
    const rootEl = document.getElementById("individuals-app");
    if (!rootEl) return;
    MD.empty(rootEl);
    // Data-driven cluster/period sets come from
    // data.allSeries.tags.clusters + extendedCorrespondents +
    // keycontacts. buildToolbar (now buildSidebar) reads state.data.
    state.data = data;
    state.rows = buildRows(data);
    buildToolbar(rootEl);
    // PART 82 — scroll frame mounts inside the flex table area so its
    // width follows the panel's collapsed/expanded state, not the whole
    // #individuals-app row.
    buildScrollFrame(state.dom.tableArea);
    updateChipStates();
    updateHeaderSortArrows();
    rerender();
  };

})(window);
