/* person_drawer.js — PART 196 (task 19; live since PART 198): one drawer for
   a person, opened from every entry point: the passport, the rings' names and dots, the Individuals table, the
   Correspondents chart, the census map, the Institutions tab and the Institutions map.

   It is built from the passport's data:
   - the passport's fields, every one (MD.passportFields; the passport drops some for room);
   - the approved narrative note (data/narrative_notes.json, PART 198) with its sources, above the note as recorded;
   - every folder in the finding aid (data/finding_aid_folders.json, fetched the first time the drawer opens);
   - the people named in each folder (extended correspondents' source_references) and the Series II/III folders naming
     the person (data/series23_folder_links.json);
   - each cluster with the reason the person is in it;
   - the Phipps roster, the second-generation release and the Problematic Figures framework (its content warning
     first);
   - the sources.
   A person with several records (Series I, key contact, extended correspondent, roster entry) opens as one person, on
   the record that stands for them (PART 204: MD.person, data/same_person.json, js/same_person.js).

   MD.openPersonDrawer(id, ctx)   ctx: { from, cluster, namedIn, institution } */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  const VERSION = ((document.currentScript && document.currentScript.src.match(/[?&]v=([^&]+)/)) || [])[1] || "";
  const el = (t, a, c) => MD.el(t, a, c);
  const listed = v => { const s = String(v == null ? "" : v).trim(); return !s || /^not listed$/i.test(s) ? "" : s; };
  const folderKey = f => String(f || "").replace(/^Folders?\s+/i, "").trim();
  const usa = s => String(s || "").replace(/\bUSA\b/g, "U.S.A.").replace(/\bUnited States( of America)?\b/g, "U.S.A.");
  const span = (a, b) => a && b ? (a === b ? String(a) : a + "–" + b) : String(a || b || "");
  const dash = t => String(t || "").replace(/(\d{4})-(\d{4})/g, "$1–$2");
  // S7 — a lone capital initial takes its full stop at display, and a run of initials closes up ("J.B."); the data keep
  // their spelling
  const initialStops = s => String(s == null ? "" : s).replace(/\b([A-Z])(?=\s|$)/g, "$1.").replace(/\b([A-Z]\.)\s+(?=[A-Z]\.)/g, "$1");
  // D4 — the override notes and release names as a reader sees them: dates for work-step numbers, no file names,
  // task numbers or "v5"; the data keep the notes as written
  const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const plain = t => String(t == null ? "" : t)
    .replace(/\bPART \d+[\w.]*\s*\((\d{4})-(\d{2})-(\d{2})\)/g, (m, y, mo, d) => +d + " " + MONTH[+mo - 1] + " " + y)
    .replace(/\bPART \d+[\w.]*\s*\((\d{1,2} [A-Z][a-z]+)\)/g, "a change of $1").replace(/([.!?]\s+)a change of/g, "$1A change of")
    .replace(/\s*\((?:PART \d+[\w.]*|task \d+[^()]*)\)/g, "")
    .replace(/\s*\([^()]*?[\w\/.-]+\.(?:html|json|js|py|md|csv|txt|xlsx)\b[^()]*\)/g, "")
    .replace(/\bPART \d+[\w.]*[:,]?\s*/g, "").replace(/\btask \d+\s+(?=ruling)/g, "")
    .replace(/\bSECONDGEN_meyer_people\b/g, "the second-generation release").replace(/\bPREMEYER_people\b/g, "the pre-Hopkins release")
    .replace(/\bv5's\b/g, "the prosopography's").replace(/\bv5\b/g, "the prosopography");
  // D4 — where a cluster addition's source line is: the finding aid's series, or the kind of record, not a file name
  const srcOf = s => { const f = /series([123])_findingaid/.exec(s.line || "");
    return f ? "finding aid, Series " + ["I", "II", "III"][f[1] - 1] : s.line ? "finding aid"
      : s.record ? (/member_enrichment/.test(s.record) ? "Wikidata" : /tags\.clusters/.test(s.record) ? "the tag on their record"
        : /note/.test(s.record) ? "the note on their record" : "their record") : s.reference || ""; };
  // D2 — a sub-category as a label, not its key
  const SUB_LABELS = { vienna_circle: "Vienna", berlin_emigres: "Berlin", german_emigres: "elsewhere in Germany", russian_emigres: "Russia",
    russian: "Russia", austrian_emigres: "Austria", hungarian_emigres: "Hungary", swiss_emigres: "Switzerland", spanish_emigres: "Spain",
    physiology_or_medicine: "Physiology or Medicine", peace: "Peace", physics: "Physics",
    physics_astronomy: "physics and astronomy", chemistry_biochemistry: "chemistry and biochemistry",
    mathematics_biostatistics: "mathematics and biostatistics", physiology_neuroscience: "physiology and neuroscience",
    genetics_evolution_embryology: "genetics, evolution and embryology", physical_anthropology: "physical anthropology",
    zoology_entomology_botany: "zoology, entomology and botany", clinical_internal_medicine: "internal medicine",
    surgery_neurosurgery: "surgery and neurosurgery", pediatrics_obs_gyn: "pediatrics and obstetrics", public_health_epidemiology: "public health",
    medical_education_administration: "medical education and administration",
    ncmh_founders_us_leadership: "National Committee founders and leaders", cncmh_canadian_mental_hygiene: "the Canadian committee",
    child_guidance_movement: "child guidance", international_mental_hygiene: "the international movement",
    us_state_mental_hygiene_apparatus: "state mental hygiene bodies", phipps_trained_mhm_cohort: "Phipps-trained",
    yale_mental_hygiene_dept: "Yale's mental hygiene department", pf_intersection: "overlap with Problematic Figures",
    psychiatric_social_work: "psychiatric social work", carryover_prior_parts: "", edge_cases: "",
    american_social_hygiene_association: "the American Social Hygiene Association", birth_control_planned_parenthood: "birth control",
    anti_eugenics_boundary: "opposition to eugenics", federal_public_health_psychiatry: "federal public health",
    forensic_psychiatry_federal_prison: "forensic psychiatry and federal prisons", prison_reform_state_forensic: "prison reform",
    hull_house_settlement_circle: "the Hull House circle", hull_house: "the Hull House circle", industrial_labor_hygiene: "industrial hygiene",
    juvenile_justice_reform: "juvenile justice", progressive_education_reform: "progressive education",
    veterans_administration: "the Veterans Administration", social_work_pioneers: "social work",
    us_childrens_bureau_sheppard_towner: "the U.S. Children's Bureau", predecessors: "before Meyer", contemporaries: "Meyer's contemporaries",
    trainees: "Meyer's trainees", post_meyer: "after Meyer", us_presidents: "U.S. president", us_cabinet: "U.S. cabinet",
    us_sub_cabinet: "U.S. sub-cabinet", us_childrens_bureau_directors: "U.S. Children's Bureau", us_congress: "U.S. Congress",
    state_governors: "state governors", state_sub_cabinet: "state cabinet officials", major_city_sub_cabinet: "New York City officials",
    us_ambassadors: "U.S. ambassadors", foreign_heads_of_state_ministers: "foreign heads of state and ministers",
    federal_judges: "federal judges", state_judges: "state judges", law_school_deans_faculty: "law school deans and faculty",
    legal_reform_advocates: "legal reform", forensic_psychiatry_boundary: "forensic psychiatry", novelists_fiction_writers: "novelists",
    essayists_cultural_critics: "essayists and critics", playwrights_theater: "theatre", visual_artists: "visual arts",
    dance_performing_arts: "dance", psychiatric_art_curatorial_boundary: "psychiatric art",
    applied_industrial_vocational: "applied and industrial psychology", clinical_abnormal_psychology: "clinical psychology",
    comparative_neuropsychology: "comparative and neuropsychology", developmental_educational_psychology: "developmental and educational psychology",
    experimental_psychology: "experimental psychology", foundational_american_psychology: "foundational American psychology",
    gestalt_psychology: "Gestalt psychology", clark_university: "Clark University" };
  const subLabel = s => { const t = String(s).split(/\s*\+\s*/).map(x => x.replace(/^edge_cases:?/, "")).filter(Boolean)
    .map(x => x in SUB_LABELS ? SUB_LABELS[x] : x.replace(/_/g, " ")).filter(Boolean).join("; ");
    return t.charAt(0).toUpperCase() + t.slice(1); };
  // D5 — the note's basis in words
  const basisText = b => { const s = String(b).trim();
    if (/^Both\b/i.test(s)) return "Wikipedia and an archive";
    if (/^Aggregate$/i.test(s)) return "Several sources";
    const t = s.replace(/^Archive\b/, "An archive").replace(/\bKeycontact\b[^+]*?(?=\s*\+|$)/g, "an institution's folder")
      .replace(/\bPhipps Cohort\/Roster\b/g, "the Phipps cohort roster").replace(/\bCohort Master\b/g, "the cohort master database").replace(/\s*\+\s*/g, " and ");
    return t.charAt(0).toUpperCase() + t.slice(1); };
  // PART 272 (task 11) — a folder's dates as the override layer corrects them (data/v5_field_overrides.json
  // _finding_aid_source_corrections, the researcher's confirmed rulings), worded as js/pre_hopkins.js words them
  const folderDates = (unit, folder, dates) => {
    const c = (((MD.v5FieldOverrides || {})[unit] || {})._finding_aid_source_corrections || [])
      .find(x => x.folder && folderKey(x.folder) === folderKey(folder) && /^date/.test(x.field_affected || ""));
    return c ? dash(String(c.corrected_to)) + " (the finding aid prints “" + c.source_reads + "”; corrected)" : dash(dates);
  };
  // PART 272 (task 11) — the source data's own QA flags (v5 qa_flags), shown as written; the synthetic rows' markers are left out
  const qaFlags = r => String((r && r.qa_flags) || "").split(/;\s*/).filter(f => f && !/^synthetic_row/.test(f));
  // PART 236 — the tiers in the legend pyramid's words (images/legends/tier_pyramid.svg), the researcher's ruling: the tiers
  // follow the pyramid framework (they replace the older labels, "Active perpetrator of substantive harm" … "Problematic role
  // outside psychiatric domain", which the approved entries' letters still use)
  const TIERS = { A: ["Extermination", "designed or administered policy whose intended outcome was the death of a class of people"],
                  B: ["Coercion at scale", "compulsory intervention enacted upon populations, without exterminatory intent"],
                  C: ["Harm in care", "practitioners who killed or permanently damaged patients in their care"],
                  D: ["Advocacy and theory", "published or institutional work that shaped harmful practice at one remove"],
                  E: ["Association and adjacency", "membership, endorsement, or proximity without direct participation"] };
  const harmOf = t => t && t.content_warning_category ? String(t.content_warning_category).replace(/_/g, " ") : "";

  // ---------- the records, indexed once
  let IX = null;
  function index() {
    if (IX) return IX;
    const D = MD.data || {};
    const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
    const s1 = new Map(), kc = new Map(), ext = new Map(), roster = new Map(), rosterByUnit = new Map();
    // a roster-only entry with a hand-made synthetic record (Phyllis Greenacre: SYNTH/Greenacre) opens on that record
    (D.allSeries || []).forEach(r => s1.set(r.unit, r));
    (D.keycontacts || []).forEach(k => kc.set(k.keycontact_id, k));
    (D.extendedCorrespondents || []).forEach(e => ext.set(e.ext_id, e));
    (D.cohortRoster || []).forEach(c => {
      roster.set("COHORT/" + c.cohort_pid, c);
      if (c.v5_crosswalk && c.v5_crosswalk.unit) rosterByUnit.set(c.v5_crosswalk.unit, c);
      else if (c.synthetic_unit_reference) rosterByUnit.set(c.synthetic_unit_reference, c);
    });
    const named = new Map(), links = new Map();
    ext.forEach(e => (e.source_references || []).forEach(s => push(named, s.unit + "|" + folderKey(s.folder), e)));
    ((D.series23Links && D.series23Links.links) || []).forEach(l => push(links, l.person_id, l));
    // rank by folders among Series I people, as the Correspondents chart ranks them (ties share a rank)
    const isPerson = (MD.instTypes && MD.instTypes.isSeriesIPerson) || (r => r.series === "I" && r.node_type === "INDIVIDUAL");
    const ppl = (D.allSeries || []).filter(isPerson).map(r => [r.unit, +r.total_folders || 0]).sort((a, b) => b[1] - a[1]);
    const rank = new Map(), ties = new Map();
    ppl.forEach(([u, f], i) => { rank.set(u, i && ppl[i - 1][1] === f ? rank.get(ppl[i - 1][0]) : i + 1); ties.set(f, (ties.get(f) || 0) + 1); });
    IX = { s1, kc, ext, roster, rosterByUnit, named, links, rank, ties, people: ppl.length };
    return IX;
  }

  // ---------- one person from any of their records
  // PART 204 (task 9) — the same-person index (MD.person: data/same_person.json and v5's own links) gives the record that
  // stands for the person and all their records, the survivor first; the drawer keeps the ones it can read
  function resolve(id) {
    const X = index(), PI = MD.person;
    id = String(id || "");
    const s = PI ? PI.of(id) : id;
    const known = x => X.s1.has(x) || X.kc.has(x) || X.ext.has(x) || X.roster.has(x);
    const ids = (PI ? PI.records(s) : [s]).filter(known);
    return { id: s, ids: ids.length ? ids : [s] };
  }
  function record(id) {
    const X = index();
    if (X.s1.has(id)) return X.s1.get(id);
    if (X.kc.has(id)) return X.kc.get(id);
    if (X.ext.has(id)) return X.ext.get(id);
    const rr = MD.rosterRecord && MD.rosterRecord(id);
    if (rr) return rr;
    const c = X.roster.get(id);
    return c ? { unit: id, display_name: [c.first, c.middle, c.last].filter(Boolean).join(" "), cohort_only: true } : null;
  }
  const nameOf = (id, r) => {
    r = r || record(id);
    if (!r) return id;
    if (r.keycontact_id) return initialStops(MD.splitKeycontactName(r.name).name);
    return initialStops(r.display_name || [r.firstname, r.lastname].filter(Boolean).join(" ") || id);
  };

  // ---------- every folder (fetched once)
  let FOLDERS = null, folderLoad = null;
  function folders() {
    if (FOLDERS) return Promise.resolve(FOLDERS);
    if (!folderLoad) folderLoad = fetch("data/finding_aid_folders.json" + (VERSION ? "?v=" + VERSION : ""))
      .then(r => r.ok ? r.json() : null).then(j => (FOLDERS = (j && j.units) || {})).catch(() => (FOLDERS = {}));
    return folderLoad;
  }
  // PART 294 (list 1 #50, L-2) — the narrative notes (9.5 MB), fetched the first time a drawer opens, not at boot
  let notesLoad = null;
  function notes() {
    if (MD.narrativeNotes) return Promise.resolve(MD.narrativeNotes);
    if (!notesLoad) notesLoad = fetch("data/narrative_notes.json" + (VERSION ? "?v=" + VERSION : ""))
      .then(r => { if (!r.ok) throw new Error("narrative_notes.json " + r.status); return r.json(); })
      .then(j => (MD.narrativeNotes = j))
      .catch(e => { console.info("[narrative_notes] not loaded; drawers show the notes as recorded:", e.message); return (MD.narrativeNotes = {}); });
    return notesLoad;
  }

  // ---------- small builders
  const link = (id, text) => el("button", { type: "button", class: "pd-link", onclick: () => MD.openPersonDrawer(id, { from: "drawer" }) }, text ? initialStops(text) : nameOf(id));
  const ext = (href, text) => el("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
  function dl(rows) {
    const d = el("dl", { class: "pd-dl" });
    rows.filter(([, v]) => v != null && v !== "" && !(Array.isArray(v) && !v.length)).forEach(([k, v]) => {
      d.appendChild(el("dt", {}, k));
      d.appendChild(el("dd", {}, Array.isArray(v) ? v : [v]));
    });
    return d.children.length ? d : null;
  }
  const para = (text, cls) => el("p", { class: cls || "pd-p", text });

  // ---------- why the person is in a cluster
  // PART 292 (list 1 #31, K-11) — a sub-category shows only under its own cluster. A note's tag names its cluster
  // ("[mhm_subcategory: …]"); a record's cluster_subcategory belongs to the cluster its label is given to elsewhere: by
  // the note tags and the records with one cluster, then by the records with one cluster besides Problematic Figures
  const SUB_PREFIX = { mhm: "mental_hygiene_movement", pr: "progressive_reform", refugee: "refugee_scholars", apa: "apa_presidents",
                       nobel: "nobel_laureates" };
  const noteSubs = r => [...String(r.hist_sig_note || "").matchAll(/\[([a-z_]+)_subcategory:\s*([^\]]+)\]/g)]
    .map(m => [SUB_PREFIX[m[1]] || m[1], m[2].trim()]);
  let subOwner = null;
  function ownerOf(v) {
    if (!subOwner) {
      const d = MD.data || {}, all = [].concat(d.allSeries || [], d.keycontacts || [], d.extendedCorrespondents || []);
      const votes = new Map(), vote = (v, k) => { const m = votes.get(v) || new Map(); m.set(k, (m.get(k) || 0) + 1); votes.set(v, m); };
      const clOf = r => (r.tags && r.tags.clusters) || [];
      all.forEach(r => noteSubs(r).forEach(([k, v]) => vote(v, k)));
      all.forEach(r => { const cl = clOf(r); if (r.cluster_subcategory && cl.length === 1) vote(r.cluster_subcategory, cl[0]); });
      all.forEach(r => {
        const cl = clOf(r).filter(k => k !== "problematic_figures");
        if (r.cluster_subcategory && !votes.has(r.cluster_subcategory) && cl.length === 1) vote(r.cluster_subcategory, cl[0]);
      });
      subOwner = new Map([...votes].map(([v, m]) => [v, [...m].sort((a, b) => b[1] - a[1])[0][0]]));
    }
    return subOwner.get(v);
  }
  const SUB = (r, key) => {
    if (!r) return "";
    const own = listed(r[key + "_subcategory"]) || listed((noteSubs(r).find(([k]) => k === key) || [])[1]);
    if (own) return own;
    const v = listed(r.cluster_subcategory);
    return v && ownerOf(v) === key ? v : "";
  };
  // PART 292 (K-11) — a record's cluster_role_note, cleaned as the notes are (MD.cleanInternalNote): no markdown
  // asterisks, "and" for "+", no bracket or closing dash clause that names a record code, a file, a field or a work step,
  // and no sentence that still does
  const ROLE_INTERNAL = /\b(?:KC_\d+|EXT\/\d+|SYNTH\/|COHORT\/|PART\s*\d|Phase\s*\d|Session\s*\d|Q\d+\b|v5\b|[\w\/.-]+\.(?:json|js|py|csv|md|html)\b|[a-z]+_[a-z_]+|tags\.|pre-write|standing rule|sub-?cat|boundary placement|routed to|PF (?:flag|list|intersection)|Sci Lum|Med Lum|dual-record|catch-?all|institutional unit|tagged per|source_references|secondary_kc|encl\b|RTF|re-parse|keying|disposition|precedent|cross-reference|bridge:|verified per|surfaces (?:in|at)|caught by|apply\b)/i;
  function roleNote(raw) {
    let s = String(raw || "").replace(/\*+/g, "").replace(/\s\+\s/g, " and ").replace(/`/g, "");
    for (let i = 0; i < 2; i++) s = s.replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, m => ROLE_INTERNAL.test(m) ? "" : m);
    s = s.replace(/\s+[—–]\s+[^—–.;]*?(?=[.;]\s|[.;]?$)/g, m => ROLE_INTERNAL.test(m) ? "" : m);
    return (MD.cleanInternalNote(s).match(/(?:\b[A-Z]\.|[^.!?]|[.!?](?!\s|$))+(?:[.!?]+(?=\s|$)|$)/g) || [])
      .map(x => x.trim()).filter(x => /[A-Za-z]{3}/.test(x) && !ROLE_INTERNAL.test(x)).join(" ");
  }
  // PART 295 (list 1 #24, K-6) — a cluster card's sub-category line (js/charts.js), counted from its members' records with
  // the drawer's reading (SUB): each person once per value; "a + b" counts in each part, "edge_cases:x" as x
  const SUB_FOLD = { hull_house: "hull_house_settlement_circle" };
  MD.subcatCounts = function (cl) {
    const out = {}, PI = MD.person;
    (cl && cl.members_set ? [...cl.members_set] : []).forEach(pid => {
      const vals = new Set();
      (PI ? PI.records(pid) : [pid]).forEach(id => String(SUB(record(id), cl.key) || "").split("+")
        .map(v => v.trim().replace(/^edge_cases:/, "")).filter(Boolean).forEach(v => vals.add(SUB_FOLD[v] || v)));
      vals.forEach(v => { out[v] = (out[v] || 0) + 1; });
    });
    return out;
  };
  MD.drawerRoleNote = roleNote; MD.drawerSubcategory = SUB;      // for scripts/check_drawer_notes (and the console)
  function reason(cl, P) {
    const X = index(), via = P.ids.find(u => MD.memberOfCluster(cl, u)) || P.id;
    const r = record(via) || {};
    const through = via !== P.id && /^(I|II|III)\//.test(via) ? " (through their unit " + via + ")" : "";
    const add = ((MD.clusterAdditions || {})[cl.key] || []).find(m => P.ids.includes(m.id));
    if (cl.key === "phipps_cohort") {
      const c = X.roster.get(P.ids.find(u => u.startsWith("COHORT/"))) || X.rosterByUnit.get(P.id);
      const rp = (MD.rosterPassports && (MD.rosterPassports.people || {})[c ? "COHORT/" + c.cohort_pid : ""]) || null;
      // PART 261 — the cohort master's stays (a second stay included) where the entry carries them
      const yrs = c && c.phipps_stays && c.phipps_stays.length ? MD.phippsStaysText(c.phipps_stays, c.phipps_arrival_also)   // PART 268
        : c && (c.phipps_arrival || c.phipps_departure) ? span(c.phipps_arrival, c.phipps_departure)
        : rp && rp.phipps_years.length ? MD.phippsStaysText(rp.phipps_years, rp.phipps_arrival_also) : "";
      return [c ? "On the Phipps cohort roster as " + [c.first, c.middle, c.last].filter(Boolean).join(" ") + " (" + c.cohort_pid + ")" +
                  (yrs ? ", at the Phipps Clinic " + yrs : "") + "." : "On the Phipps cohort roster" + through + ".",
              (c && c.directory_only) || (rp && rp.directory_only) ? "A directory-only claimant: the Phipps time rests on their own APA directory entry, not on the Hopkins reports." : ""];
    }
    if (cl.key === "top_communications")
      return ["One of the 25 Series I correspondents with the most folders: " + (+r.total_folders || 0) + " folders, rank " + X.rank.get(via) + "."];
    if (cl.key === "top_significance")
      return ["One of the 30 best-documented correspondents, by a score that counts a Wikipedia link, an archive link and a substantive note" + through + "."];
    if (cl.key === "problematic") {
      const t = r.tags || {};
      return ["Problematic Figures, tier " + (t.content_warning_severity || "?") + (TIERS[t.content_warning_severity] ? ", " + TIERS[t.content_warning_severity][0] : "") +
              (harmOf(t) ? " (" + harmOf(t) + ")" : "") + "."];
    }
    // PART 256 — Pre-Hopkins Staff & Trainees: the counted reading as the APA directory prints it (js/pre_hopkins.js)
    if (cl.key === "pre_hopkins" && MD.preHopkins) {
      const lines = P.ids.map(x => MD.preHopkins.reasonLines(x)).find(Boolean);
      if (lines) return lines;
    }
    if (add && cl.key === "g2_lineage") {
      const s = (add.sources || [])[0] || {};
      const cw = MD.cohortPersonIds || {};
      // PART 303 — a leader the release links to but the cohort leaves out (Whitehorn, by the researcher's ruling) is named
      // without "of Meyer's Phipps cohort"
      return [(s.links || []).map(l => "Tier " + l.tier + ": trained at " + l.institution + " while " +
                ((cw[l.cohort_pid] && cw[l.cohort_pid].name) || l.cohort_member) +
                (cw[l.cohort_pid] && cw[l.cohort_pid].in_roster === false ? "" : " of Meyer's Phipps cohort") +
                " headed it (" + span(...String(l.cohort_term).split("-")) + ").").join(" "),
              "From the " + (MD.secondGen && MD.secondGen.final() ? "" : "provisional ") + "second-generation data release " + String(add.basis || "").replace(/^\S+\s*/, "") + ", record " + (s.record || "") + "; finding aid " + (s.finding_aid || "") + "."];
    }
    if (add) {
      const lines = (add.sources || []).map(s => "“" + String(s.text || "").trim() + "”" + (srcOf(s) ? " (" + srcOf(s) + ")" : ""));
      return ["From the " + (add.basis || "finding aid") + ":"].concat(lines, add.note ? [add.note] : []);
    }
    const tagged = P.ids.map(u => record(u)).find(x => x && x.tags && (x.tags.clusters || []).includes(cl.key));
    if (!tagged) return ["On the cluster's list" + through + "."];               // a cluster defined by its own list (Nobel Laureates)
    const sub = SUB(tagged, cl.key);
    const tid = tagged.unit && /^(I|II|III)\//.test(tagged.unit) ? tagged.unit : "";
    return ["In this cluster by the tag on their record" + (tid && tid !== P.id ? " " + tid : "") + "." +
              (sub && subLabel(sub) ? " Subcategory: " + subLabel(sub) + "." : ""),
            roleNote(tagged.cluster_role_note)];
  }

  // ---------- the drawer
  let openToken = 0;
  MD.openPersonDrawer = function (id, ctx) {
    ctx = ctx || {};
    const P = resolve(id), rec = record(P.id);
    if (!rec) { MD.openDrawer({ title: String(id), sections: [{ body: para("No record for " + id + ".") }] }); return Promise.resolve(); }
    const token = ++openToken;
    // a new person opens at the top of the drawer (MD.openDrawer); the redraw once the folders arrive keeps the place
    const draw = (fa, again) => { if (token === openToken) MD.openDrawer(Object.assign(build(P, rec, ctx, fa), { keepScroll: !!again })); };
    draw(FOLDERS, false);
    return FOLDERS && MD.narrativeNotes ? Promise.resolve() : Promise.all([folders(), notes()]).then(([fa]) => draw(fa, true));
  };

  function build(P, rec, ctx, FA) {
    const X = index(), u = P.id, sections = [];
    const fields = MD.passportFields ? MD.passportFields(rec) : [];
    const F = label => (fields.find(f => f.label === label) || {}).value || "";
    const title = nameOf(u, rec);
    const clusters = MD.peopleClusters ? MD.peopleClusters().filter(cl => P.ids.some(x => MD.memberOfCluster(cl, x))) : [];

    // header: the name's "?", where it was opened from, the content warning first, portrait, life, clusters
    const head = el("div", { class: "pd-head" });
    if (title.indexOf("?") !== -1) head.appendChild(para(MD.UNCERTAIN_NAME_NOTE, "drawer-uncertainty-note"));
    const from = { passport: "the passport", rings: "the rings", individuals: "the Individuals table", correspondents: "Correspondents: Volume & Timing",
                   census: "the Correspondents census map", institutions: "the Institutions tab", geography: "the Institutions map", drawer: "another drawer",
                   lineage: "the lineage views" }[ctx.from];   // PART 285: the 2nd Generation Lineage's lineage panel
    const inCl = ctx.cluster && (MD.peopleClusters() || []).find(cl => cl.key === ctx.cluster);
    if (from) head.appendChild(para("Opened from " + from + (inCl ? " of " + inCl.title : "") + (ctx.institution ? ", " + ctx.institution : "") +
      (ctx.namedIn ? "; placed on the rings by the " + ctx.namedIn + " folder" + (ctx.namedIn === 1 ? "" : "s") + " naming them" : "") + ".", "pd-context"));
    const pfRec = P.ids.map(x => record(x)).find(x => x && x.tags && x.tags.content_warning_severity) || null;
    const pfText = (pfRec && pfRec.pf_explanation) || F("Content warning");
    if (pfRec || pfText) {
      const t = pfRec ? pfRec.tags : {};
      const box = el("div", { class: "pd-warning" });
      box.appendChild(el("strong", {}, "Content warning" + (t.content_warning_severity ? " · Problematic Figures, tier " + t.content_warning_severity : "")));
      const T = TIERS[t.content_warning_severity];
      if (T) box.appendChild(para(T[0] + ": " + T[1] + "." + (harmOf(t) ? " Harm: " + harmOf(t) + "." : "")));
      if (pfText) box.appendChild(para(pfText));
      head.appendChild(box);
    }
    const pm = (MD.portraits || {})[u];
    const top = el("div", { class: "pd-top" });
    if (pm && pm.image_path) {
      const fig = el("figure", { class: "pd-portrait" });
      fig.appendChild(el("img", { src: pm.image_path, alt: "Portrait of " + title, loading: "lazy" }));
      if (pm.attribution_text) fig.appendChild(el("figcaption", {}, pm.attribution_page ? ext(pm.attribution_page, pm.attribution_text) : pm.attribution_text));
      top.appendChild(fig);
    }
    // PART 237: a passport date shown as "1874 or 1875" (the researcher's standing rule) keeps both years here
    const yr = v => ((/\b(\d{4}(?: or \d{4})?)\b/.exec(v || "")) || [])[1];
    const life = [yr(F("Born")), yr(F("Died"))];
    const side = el("div", { class: "pd-top-text" });
    if (life[0] || life[1]) side.appendChild(para((life[0] || "?") + (/ or /.test(life.join("")) ? " – " : "–") + (life[1] || "?"), "pd-life"));
    if (clusters.length) {
      const chips = el("div", { class: "pd-chips" });
      clusters.forEach(cl => chips.appendChild(el("button", { type: "button", class: "pd-chip", title: "Show their passport in " + cl.title,
        onclick: () => { MD.closeDrawer(); MD.showPersonInCluster(cl.key, P.ids.find(x => MD.memberOfCluster(cl, x)) || u); } }, cl.title)));
      side.appendChild(chips);
    }
    top.appendChild(side);
    head.appendChild(top);
    sections.push({ body: head });

    // about them: the passport's own fields (all of them), then the note as recorded
    const PLACE = new Set(["Meyer Correspondence", "Series", "Folder", "Written from", "Institution", "Role", "Content warning",
                           "Second generation, provisional", "Second generation", "Training as read", "Phipps Clinic", "Post", "Posts", "Source"]);
    const about = dl(fields.filter(f => !PLACE.has(f.label)).map(f => [f.label, f.value]));
    // PART 206 — a key contact's note is its record's note field; its historical_significance_basis is a label ("Both",
    // "Wikipedia", "Archive (…)"), shown below as the note's basis
    const note = MD.cleanInternalNote(rec.hist_sig_note || (rec.keycontact_id ? rec.note : "") || "");
    // PART 198 — the approved narrative note (task 19): its sentences with their source numbers ("1, 2"), the sources under
    // it; the note as recorded stays one click away
    const NN = MD.narrativeNotes || {}, notesLoading = !MD.narrativeNotes;       // PART 294: null until the first drawer
    const nn = NN[u] || P.ids.map(x => NN[x]).find(Boolean);
    if (about || note || nn || notesLoading) {
      const box = el("div");
      if (notesLoading) box.appendChild(para("Loading the note…", "pd-muted"));
      if (nn) {
        const story = el("div", { class: "pd-story" });
        (nn.paragraphs || []).forEach(par => {
          const p = el("p");
          par.forEach(([text, refs], i) => {
            if (i) p.appendChild(document.createTextNode(" "));
            String(text).split(/\*(.+?)\*/).forEach((bit, k) => p.appendChild(k % 2 ? el("em", {}, bit) : document.createTextNode(bit)));
            if (refs && refs.length) p.appendChild(el("sup", { class: "pd-sup" }, refs.join(", ")));
          });
          story.appendChild(p);
        });
        const src = el("ol", { class: "pd-note-src" });
        (nn.sources || []).forEach(t => {
          const li = el("li");
          String(t).split(/\*(.+?)\*/).forEach((bit, k) => li.appendChild(k % 2 ? el("em", {}, bit) : document.createTextNode(bit)));
          src.appendChild(li);
        });
        story.appendChild(el("div", { class: "pd-h" }, "Sources for this note"));
        story.appendChild(src);
        box.appendChild(story);
      }
      if (about) box.appendChild(about);
      if (note && nn) {
        const d = el("details", { class: "pd-original" });
        d.appendChild(el("summary", {}, "The note as recorded"));
        d.appendChild(para(note, "hist-note-prose"));
        box.appendChild(d);
      } else if (note && !notesLoading) { box.appendChild(el("h4", { class: "pd-h" }, "Note, as recorded")); box.appendChild(para(note, "hist-note-prose")); }
      sections.push({ label: "About them", body: box });
    }

    // with Meyer: the correspondence, every folder and the people named in it; the folders elsewhere naming them
    const meyer = el("div");
    const corr = F("Meyer Correspondence");
    if (corr) meyer.appendChild(para(corr, "pd-corr"));
    if (X.rank.has(u) && +rec.total_folders) {
      const n = X.ties.get(+rec.total_folders) - 1;
      meyer.appendChild(para("Rank " + X.rank.get(u) + " of " + MD.fmtInt(X.people) + " Series I correspondents by folder count" +
        (n ? " (shared with " + MD.fmtInt(n) + " other" + (n === 1 ? "" : "s") + ")" : "") + ".", "pd-muted"));
    }
    const unitFolders = FA && FA[u];
    // every finding-aid unit the person has (PART 199: Vera Mather has two), the main one first
    const units = [u].concat(P.ids.filter(x => x !== u && /^(I|II|III)\//.test(x))).filter(x => /^(I|II|III)\//.test(x));
    if (units.length && !FA) meyer.appendChild(para("Loading the folders…", "pd-muted"));
    units.forEach((unit, k) => {
      const uf = FA && FA[unit];
      if (!uf) return;
      if (k) {
        const r2 = record(unit) || {};
        meyer.appendChild(el("h4", { class: "pd-h" }, "Also their unit " + unit + (+r2.total_folders ? " (" + r2.total_folders + " folder" + (+r2.total_folders === 1 ? "" : "s") + ")" : "")));
      }
      meyer.appendChild(para("The finding aid: " + uf.heading, "pd-muted"));
      const ol = el("ol", { class: "pd-folders" });
      uf.folders.forEach(([label, text, dates]) => {
        const li = el("li");
        li.appendChild(el("div", { class: "pd-folder-head" }, "Folder " + label + (dates ? " · " + folderDates(unit, label, dates) : "")));
        li.appendChild(el("div", { class: "pd-folder-text" }, text));
        const who = (X.named.get(unit + "|" + label) || []);
        if (who.length) {
          const w = el("div", { class: "pd-named" }, "Named in it: ");
          who.forEach((e, i) => {      // by their own record's name where they have one (the extended record drops the initials' stops)
            if (i) w.appendChild(document.createTextNode(", "));
            w.appendChild(e.match_unit_id && record(e.match_unit_id) ? link(e.match_unit_id) : link(e.ext_id, e.display_name));
          });
          li.appendChild(w);
        }
        ol.appendChild(li);
      });
      meyer.appendChild(ol);
    });
    if (rec.cohort_only && !corr) meyer.appendChild(para("No folder of their own in the Meyer Papers.", "pd-corr"));
    // the folder links of every record of the person: a key contact's, and (PART 288) a Series I person's links given to
    // them by a ruling (Appleton H. Pierce's two Veterans Bureau folders)
    const ls = P.ids.flatMap(k => X.links.get(k) || []);
    if (ls.length) {
      meyer.appendChild(el("h4", { class: "pd-h" }, (u.startsWith("KC_") ? "Folders that name them" : "Also named in Series II/III folders") +
        " (" + ls.length + ")"));
      const ol = el("ol", { class: "pd-folders" });
      ls.forEach(l => {
        const li = el("li");
        li.appendChild(el("div", { class: "pd-folder-head" }, l.unit + " " + l.institution + " · " + l.folder + " · " + (l.folder_date ? dash(l.folder_date) : "no date")));
        li.appendChild(el("div", { class: "pd-folder-text" }, l.folder_text));
        // PART 299 — the evidence for each ruling travels with its link (Pierce: the psychiatric directories; Cochran: the name)
        if (l.reassigned) li.appendChild(para("Named as “" + l.matched_text + "”; given to this person by the researcher's ruling" +
          (l.reassigned_evidence ? ", on the evidence of " + l.reassigned_evidence : "") + ".", "pd-corr"));
        else if (l.match === "fuzzy") li.appendChild(para("Loose match (“" + l.matched_text + "”): check that this is the same person.", "pd-flag"));
        ol.appendChild(li);
      });
      meyer.appendChild(ol);
    }
    const refs = P.ids.filter(x => x.startsWith("EXT/")).flatMap(x => (X.ext.get(x).source_references || []).map(s => [x, s]));
    if (refs.length) {
      meyer.appendChild(el("h4", { class: "pd-h" }, "Named in other correspondents' folders (" + refs.length + ")"));
      const ol = el("ol", { class: "pd-folders" });
      refs.forEach(([, s]) => {
        const li = el("li");
        li.appendChild(el("div", { class: "pd-folder-head" }, [record(s.unit) ? link(s.unit) : link(s.unit, s.primary_correspondent), " · " + s.unit + ", " + s.folder + " · " + (s.date_range ? folderDates(s.unit, s.folder, s.date_range) : "no date") +
          (s.extraction_type === "encl" ? " · enclosure" : "")]));
        ol.appendChild(li);
      });
      meyer.appendChild(ol);
    }
    if (meyer.children.length) sections.push({ label: "With Meyer", body: meyer });

    // places and posts
    const rp = rec.roster_passport || P.ids.map(x => MD.rosterPassports && (MD.rosterPassports.people || {})[x]).find(Boolean) || null;
    const insts = [["primary_institution", "institution_type"], ["secondary_institution"], ["tertiary_institution"]]
      .map(([f, t]) => listed(rec[f]) ? listed(rec[f]) + (t && listed(rec[t]) ? " (" + listed(rec[t]) + ")" : "") : "").filter(Boolean);
    const seen = new Set();
    const roles = [rec.role_1, rec.role_2, rec.role_3, rec.role].map(listed).filter(x => x && !/^(\?|xerox)$/i.test(x) && !seen.has(x) && seen.add(x));
    const places = el("div");
    const pl = dl([
      ["Written from", F("Written from") || usa([rec.city, rec.state, rec.country].map(listed).filter(Boolean).join(", "))],
      ["Institutions", [...new Set(insts)].join("; ") || listed(rec.institution_name) + (rec.institutional_unit ? " (" + rec.institutional_unit + ")" : "")],
      ["Roles", roles.join("; ")],
      ["Role category", listed(rec.role_category)],
      ["Also at", usa([rec.secondary_city, rec.secondary_country].map(listed).filter(Boolean).join(", "))],
      ["Other places", (rec.alternate_locations || []).map(a => [a.institution, a.city, a.state].map(listed).filter(Boolean).join(", ")).filter(Boolean).join("; ")],
      ["Posts at Phipps and the Johns Hopkins Hospital", rp ? rp.posts.map(p => p.title.replace(/ - /g, " – ") + (p.from || p.to ? ", " + span(p.from, p.to) : "")).join("; ") : ""],
      ["Posts at the School of Medicine", rp ? rp.school_posts.map(p => p.title + (p.from || p.to ? ", " + span(p.from, p.to) : "")).join("; ") : ""]
    ]);
    if (pl) { places.appendChild(pl); sections.push({ label: "Places and posts", body: places }); }
    // PART 266 (task 21) — a roster-only person's facts and career, from the cohort master database: Cohort Master Totals and
    // the Career Trajectory sheet's posts in its order (data/roster_passports.json), as the career trajectories dashboard
    // reads them; the sheet's stage labels and the derived moves are not shown
    if (rp && rp.career) {
      const f = rp.facts || {}, box = el("div");
      const yrs = s => !s.dated ? "undated" : s.end == null || s.end === s.start ? String(s.start) + (s.end == null ? "–?" : "") : s.start + "–" + s.end;
      const facts = dl([
        ["Born", f.born ? (f.born_also ? [f.born, f.born_also].sort((a, b) => a - b).join(" or ") : String(f.born)) +
          (f.birthplace ? ", " + f.birthplace : "") : f.birthplace || ""],
        ["Died", f.died ? String(f.died) : ""],
        ["Nationality", f.nationality || ""],
        ["Medical degree", [f.medical_school, f.md_year, f.md_country].filter(Boolean).join(", ")],
        ["APA grade", f.apa_grade || ""],
        ["Countries worked in", (f.countries_worked || []).join(", ")]
      ]);
      if (facts) box.appendChild(facts);
      if (rp.career.length) {
        const nu = rp.career.filter(s => !s.dated).length;
        box.appendChild(el("p", { class: "pd-small" }, "From the cohort master database's Career Trajectory sheet, in its order: " +
          rp.career.length + (rp.career.length === 1 ? " post" : " posts") + (nu ? ", " + nu + " undated" : "") + "."));
        const ul = el("ul", { class: "pd-career" });
        rp.career.forEach(s => ul.appendChild(el("li", {}, [el("span", { class: "pd-career-y" }, yrs(s)),
          [s.title, s.institution].filter(Boolean).join(", ") + (s.place ? " · " + s.place : "")])));
        box.appendChild(ul);
      }
      (rp.career_left_out || []).forEach(n => box.appendChild(el("p", { class: "pd-small" }, n)));
      sections.push({ label: "Career", body: box });
    }

    // why they are here: each cluster and its reason; the Phipps roster; the second-generation release
    if (clusters.length) {
      const box = el("div");
      clusters.forEach(cl => {
        const item = el("div", { class: "pd-reason" });
        item.appendChild(el("button", { type: "button", class: "pd-chip", onclick: () => { MD.closeDrawer(); MD.showPersonInCluster(cl.key, P.ids.find(x => MD.memberOfCluster(cl, x)) || u); } }, cl.title));
        reason(cl, P).filter(Boolean).forEach(t => item.appendChild(para(t)));
        box.appendChild(item);
      });
      sections.push({ label: "Why they are in each cluster", body: box });
    }
    const sg = MD.secondGen && P.ids.map(x => MD.secondGen.drawerSection(x)).find(Boolean);
    if (sg) sections.push(sg);
    const ph = MD.preHopkins && MD.preHopkins.drawerSection(P.ids);         // PART 256: every release person with a record
    if (ph) sections.push(ph);

    // sources and data notes
    const enr = (MD.enrichment || {})[u] || {};
    const wiki = (MD.wikiUrlOverrides || {})[u] || rec.wikipedia_url;
    const ov = (MD.v5FieldOverrides || {})[u] || {};
    const corrections = Object.keys(ov).filter(k => k.startsWith("_") && typeof ov[k] === "string").map(k => ov[k]);
    // PART 200 — and the corrections in data/manual_enrichment_overrides.json that carry a note for display
    // ("_correction…" keys; its older "_provenance" notes are internal and stay out)
    const mo = (MD.manualEnrichmentOverrides || {})[u] || {};
    Object.keys(mo).filter(k => k.startsWith("_correction") && typeof mo[k] === "string").forEach(k => corrections.push(mo[k]));
    // PART 272 (task 11) — a "corrections" list in the override (the researcher's correction to the record's own text, not
    // applied to it): shown here, with what the record says
    (Array.isArray(ov.corrections) ? ov.corrections : []).forEach(c => c && c.correction && corrections.push(
      "The record's note says “" + (c.source_text || "") + "”; corrected (" + [c.corrected_by, c.corrected_date].filter(Boolean).join(", ") +
      "): " + c.correction));
    // PART 267 — Phipps years joined with the master's Career Trajectory rows at the Phipps (the researcher's ruling;
    // scripts/build_cohort_roster.py, data/cohort_roster_from_master.json phipps_years_correction)
    const rc = index().roster.get(P.ids.find(i => i.startsWith("COHORT/"))) || index().rosterByUnit.get(P.id);
    if (rc && rc.phipps_years_correction) corrections.push(rc.phipps_years_correction);
    const sg2 = MD.secondGen && MD.secondGen.lookup(u);
    const src = dl([
      ["Finding aid", units.map(x => "Adolf Meyer Collection, Series " + x.split("/")[0] + ", unit " + x + (FA && FA[x] ? ": “" + FA[x].heading + "”" : "")).join("; ")],
      ["Wikipedia", wiki ? ext(wiki, "Wikipedia article ↗") : ""],
      ["Wikidata", enr.wikidata_qid ? ext("https://www.wikidata.org/wiki/" + enr.wikidata_qid, enr.wikidata_qid + " ↗") : ""],
      ["Other source", enr.source_url ? ext(enr.source_url, enr.source_url) : ""],
      [rec.archive_institution ? "Archive — " + rec.archive_institution : "Archive", rec.archive_url ? ext(rec.archive_url, "Finding aid or catalogue ↗") : listed(rec.archive_institution) ? "Named in the record; no link recorded" : ""],
      ["Portrait", pm && pm.attribution_text ? (pm.attribution_page ? ext(pm.attribution_page, pm.attribution_text) : pm.attribution_text) : ""],
      ["Data release", [sg2 ? "Second-generation release " + ((MD.secondGenRelease || {}).version || "") + ", record " + sg2.r.id + (MD.secondGen.final() ? "" : " (provisional)") : "",
                   (() => { const x = MD.preHopkins && P.ids.map(i => MD.preHopkins.lookup(i)).find(Boolean);       // PART 256
                            return x && x.r ? "Pre-Hopkins directories release " + ((MD.preMeyerRelease || {}).version || "") + ", record " + x.r.id : ""; })()].filter(Boolean).join("; ")],
      ["Cohort master database", rp ? [el("div", { class: "pd-small" }, "Entry " + rp.master_pid + " of the researcher's cohort master database; its sources:")]
        .concat((rp.sources || []).map(s => el("div", { class: "pd-small" }, [s.type, s.source, s.year, s.pages ? "p. " + s.pages : ""].filter(Boolean).join(" · ")))) : ""],
      ["Corrections applied", corrections.length ? corrections.map(c => el("div", { class: "pd-small" }, plain(c))) : ""],
      // PART 272 (task 11): the v5 qa_flags, never shown before
      ["Flagged in the source data", qaFlags(rec).join("; ")],
      // PART 204 (task 9) — the records joined as this person (data/same_person.json), and identity questions kept apart
      ["Same person", (() => { const E = MD.person && MD.person.entry(u); if (!E) return "";
        return [el("div", { class: "pd-small" }, "Joined as one person: " + Object.keys(E.records || {}).map(k => E.records[k] + " (" + k + ")").join("; ") + "."),
                el("div", { class: "pd-small" }, E.basis || ""), el("div", { class: "pd-small" }, E.ruling || "")]; })()],
      ["Kept apart", (() => { const K = MD.person ? [...new Set(P.ids.flatMap(x => MD.person.keptApart(x)))] : [];
        return K.length ? K.map(k => el("div", { class: "pd-small" }, k.note + (k.ruling ? " (" + k.ruling + ")" : ""))) : ""; })()],
      ["Identification", rec.cluster_deferred && rec.cluster_deferred.reason && MD.humanizeDeferredReason ? "Uncertain identification — " + MD.humanizeDeferredReason(rec.cluster_deferred.reason) : ""],
      ["Birth year", sg2 && sg2.r.birth_year_flag ? "The release: " + sg2.r.birth_year_flag + "." : ""],
      ["Basis of the note", listed(rec.historical_significance_basis) && !/^none$/i.test(String(rec.historical_significance_basis).trim()) ? basisText(rec.historical_significance_basis) : ""]
    ]);
    if (src) sections.push({ label: "Sources", body: src });

    return { title, subtitle: [...new Set(P.ids.flatMap(x => /^(I|II|III)\//.test(x) ? [x]
      : x.startsWith("KC_") && /^(II|III)\//.test((record(x) || {}).institutional_unit || "") ? [record(x).institutional_unit] : []))].join(" · "), sections };
  }

  // the census map (a frame) asks the page to open a person
  window.addEventListener("message", e => {
    if (e.origin !== window.location.origin || !e.data || e.data.type !== "md-open-person") return;
    MD.openPersonDrawer(e.data.unit, { from: "census" });
  });
})(window);
