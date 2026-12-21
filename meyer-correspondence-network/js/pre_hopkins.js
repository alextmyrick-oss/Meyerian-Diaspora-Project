/* pre_hopkins.js — PART 256, PART 258: Pre-Hopkins Staff & Trainees, the staff and trainees of the institutions where Meyer
   worked before Johns Hopkins, in his years there, in the person drawers. Two sources, and a third by ruling:

   - the APA directories: data/PREMEYER_people.json (loaded by scripts/import_premeyer.py, which compares versions first;
     js/app.js reads it into MD.preMeyerRelease), its people matched to records in data/premeyer_links.json (MD.preMeyerLinks:
     "member", "held" or "drawer");
   - the finding aid: data/pre_hopkins_evidence.json (MD.preHopkinsEvidence, scripts/build_pre_hopkins.py), every record whose
     heading or folder line names one of the posts with a date in Meyer's years there, or in the Worcester Era or New York
     Years tag, with how it shows ("member", "directory" or "drawer") and, for the drawer only, why it is not counted.

   - PART 312: a published source, S.D. Lamb's Pathologist of the Mind (2014), for three Worcester trainees the researcher
     ruled in; their evidence records carry it (literature: source, says) and their drawers cite it.

   The cluster's members are in data/cluster_additions.json (clusters.pre_hopkins); the release's counted person held out is
   in held.pre_hopkins. Everyone else here is shown in the drawer only and never counted. Readings the release excluded after
   its image check are not shown. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  const TITLE = "Pre-Hopkins Staff & Trainees";
  const CORE = "core";
  // the finding aid's series for a source line, not its file name (data/series1_findingaid.txt:10058 → "finding aid, Series I")
  const faRef = t => { const f = /series([123])_findingaid/.exec(String(t || "")); return f ? "finding aid, Series " + ["I", "II", "III"][f[1] - 1] : "finding aid"; };
  const POST = {
    kankakee: "the Illinois Eastern Hospital for the Insane, Kankakee", worcester: "the Worcester Insane Hospital",
    worcester_city: "Worcester", clark: "Clark University", institute: "the Pathological / Psychiatric Institute, Ward's Island",
    manhattan_institute: "the Manhattan State Hospital and the Institute, Ward's Island", manhattan: "the Manhattan State Hospital, Ward's Island",
    cornell: "Cornell University Medical College"
  };
  const GROUP_NOTE = {
    "wider link: Manhattan State Hospital": "On the Manhattan State Hospital's staff during Meyer's Ward's Island years (1902–1910), with " +
      "nothing in the entry tying them to his Institute: a wider link, shown here and never counted.",
    "no year printed": "The entry names one of Meyer's posts before Johns Hopkins but prints no year for it, so it cannot be placed in " +
      "his years there: shown here and never counted."
  };
  let byId = null;
  function release() {
    if (byId) return byId;
    byId = new Map();
    ((MD.preMeyerRelease && MD.preMeyerRelease.records) || []).forEach(r => byId.set(r.id, r));
    return byId;
  }
  const link = id => ((MD.preMeyerLinks && MD.preMeyerLinks.links) || {})[id] || null;
  const evidence = id => ((MD.preHopkinsEvidence && MD.preHopkinsEvidence.records) || {})[id] || null;
  const memberOf = id => ((MD.clusterAdditions || {}).pre_hopkins || []).find(m => m.id === id) || null;
  const heldOf = id => ((MD.clusterAdditionsHeld || {}).pre_hopkins || []).find(m => m.id === id) || null;
  const years = t => String(t || "").replace(/\s*\|\|\s*/g, "; ").replace(/-/g, "–");

  // what the record has: its release person (the directories) and its finding-aid evidence
  function lookup(id) {
    const l = link(id), r = l && release().get(l.pm), ev = evidence(id);
    return r || ev ? { r: r || null, l: l || null, ev: ev || null, member: memberOf(id) } : null;
  }

  function folderLine(f) {
    const d = years(f.dates) + (f.source_reads ? ` (the finding aid prints “${f.source_reads}”; corrected)` : "");
    return `Folder ${f.label}, ${d}: “${String(f.text || "").trim()}” (${String(f.ref || "").replace(/^data\//, "")})`;
  }

  // the drawer's section, for every record with evidence (ids: all of the person's records)
  function drawerSection(ids) {
    const id = (ids || []).find(x => lookup(x));
    if (!id) return null;
    const x = lookup(id), rel = MD.preMeyerRelease || {};
    const mid = (ids || []).find(memberOf);
    const m = mid ? memberOf(mid) : null;
    const body = MD.el("div", { class: "sg-drawer" });
    const p = (t, cls) => body.appendChild(MD.el("p", cls ? { class: cls, text: t } : { text: t }));
    const ul = items => { const u = MD.el("ul", { class: "sg-links" }); items.forEach(t => u.appendChild(MD.el("li", { text: t }))); body.appendChild(u); };
    if (m) p(`In the ${TITLE} cluster: at ${POST[m.group] || "one of Meyer's posts"}, during Meyer's years there, as ` +
             (m.basis === "finding aid" ? "the finding aid of his papers records it."
              : m.basis === "literature" ? "a published history records it, by the researcher's ruling (PART 312)."
              : "their APA directory entry prints it."));
    else if (x.l && x.l.status === "held")
      p(`Counted by the release, but held out of the ${TITLE} cluster: ${(((heldOf(id) || {}).held_because) || []).join("; ") || "by the researcher's ruling"}.`, "sg-note");
    else if (x.ev && x.ev.note) p(x.ev.note, "sg-note");
    else if (x.r) p(GROUP_NOTE[x.r.group] || "Shown here and never counted.", "sg-note");
    // the directories
    if (x.r) {
      const shown = (x.r.readings || []).filter(y => !/^excluded/i.test(y.group || ""));
      if (shown.length) {
        p("In the APA Biographical Directories:");
        ul(shown.map(y => `${y.site}, ${years(y.years_as_printed)}: “${String(y.text_as_printed || "").trim()}” ` +
          `(${y.directory}, page ${y.pdf_page})` + (y.group === CORE ? "" : `; ${y.group}`) + "."));
      }
      if (x.r.names_meyer) p("The entry names Meyer.");
      p("Name match: " + (x.l.probable ? "probable (surname and initials agree)" : /unique|no second name/i.test(x.l.name_match_level || "")
        ? "surname and first name (no second name given)" : "surname, first name and second name or initial") +
        (/^matched by/.test(x.l.basis || "") ? "; " + x.l.basis + "." : "; the release's own Series I unit.") +
        ` Release ${rel.version} (${rel.generated}), record ${x.r.id}.`, "sg-note");
    }
    // PART 312 — the published source the researcher's ruling rests on
    const lit = x.ev && x.ev.literature;
    if (lit) { p("In the literature:"); ul([`${lit.source}, ${lit.says}.`]); }
    // the finding aid
    const fa = (x.ev && x.ev.finding_aid) || [];
    if (fa.length) {
      p("In the finding aid of Meyer's papers:");
      fa.forEach(e => ul([`“${e.heading}” (${faRef(e.heading_ref)}): ${POST[e.post] || e.post}, ${e.strength === "strong" ? "counted" : "not counted"}; ${e.why}.`]
        .concat((e.folders || []).slice(0, 6).map(folderLine)).concat((e.folders || []).length > 6 ? [`and ${(e.folders || []).length - 6} more folders in Meyer's years there.`] : [])));
    }
    if (x.ev && x.ev.tags && !fa.length) p("In the " + x.ev.tags.map(t => t === "worcester_era" ? "Worcester Era" : "New York Years").join(" and ") + " tag.", "sg-note");
    if (!lit) p("Being on a post's staff shows presence during Meyer's years there, not a working relationship, unless the source names Meyer.", "sg-note");
    const label = m ? "Before Johns Hopkins" : x.l && x.l.status === "held" ? "Before Johns Hopkins, held out" : "Before Johns Hopkins, not counted";
    return { label, body };
  }

  // the "why in this cluster" lines for a member
  function reasonLines(id) {
    const m = memberOf(id);
    if (!m) return null;
    const s = (m.sources || [])[0] || {};
    if (m.basis === "literature")      // PART 312
      return [`At ${POST[m.group] || "one of Meyer's posts"}, during Meyer's years there, by the researcher's ruling (PART 312): ` +
              `${s.literature}, ${s.says}.`];
    if (m.basis === "finding aid")
      return [`At ${POST[m.group] || "one of Meyer's posts"}, during Meyer's years there, as the finding aid records it: “${s.heading || ""}” ` +
              `(${faRef(s.finding_aid)}); ${s.why || ""}.`,
              (s.folders || []).slice(0, 2).map(folderLine).join("; ") + "."];
    const x = lookup(id);
    const core = ((x && x.r && x.r.readings) || []).filter(y => y.group === CORE);
    return [`At ${POST[m.group] || "one of Meyer's posts"}, during Meyer's years there, as their APA directory entry prints it: ` +
            core.map(y => `“${String(y.text_as_printed || "").trim()}” (APA ${y.directory}, page ${y.pdf_page})`).join("; ") + ".",
            `From the pre-Hopkins directories release ${(MD.preMeyerRelease || {}).version || ""}, record ${x && x.r ? x.r.id : ""}` + (m.probable ? "; a probable match (surname and initials)." : ".")];
  }

  MD.preHopkins = { lookup, drawerSection, reasonLines, title: TITLE };
})(window);
