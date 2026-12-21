/* same_person.js — PART 204 (task 9): one index of the records that are the same person.

   Built at load from data/same_person.json (the researcher's joins: a survivor and the records it absorbs) and from
   v5's own links (the roster's v5_crosswalk and synthetic_unit_reference, the extended correspondents' match_unit_id
   and superseded_by). Every tab asks it the same two questions: whose record is this (of), and which records are this
   person's (records). It replaces SERIES1_SAME_PERSON and KC_SAME_PERSON (js/series23_band.js), WALL_SAME_PERSON
   (js/charts.js) and the synthetic records' naming rule. scripts/v5_loader.py builds the same index for the Python
   builders (load_same_person, PersonIndex).

   Loaded by index.html (js/app.js sets MD.person) and map_census.html. No dependencies. */
(function (root) {
  "use strict";

  function build(file, opts) {
    file = file || {};
    opts = opts || {};
    const of = new Map(), recs = new Map(), byId = new Map(), keptApart = new Map(), fileAlso = new Set();
    const people = Array.isArray(file.people) ? file.people : [];
    const add = (s, id) => {
      if (!recs.has(s)) recs.set(s, [s]);
      if (!recs.get(s).includes(id)) recs.get(s).push(id);
      of.set(id, s);
    };
    // 1. the file: its survivor stands for the person
    people.forEach(p => {
      if (!p || !p.survivor) return;
      if (of.has(p.survivor) && of.get(p.survivor) !== p.survivor)
        console.warn("[same_person] " + p.survivor + " is a survivor and also merged into " + of.get(p.survivor));
      of.set(p.survivor, p.survivor);
      if (!recs.has(p.survivor)) recs.set(p.survivor, [p.survivor]);
      byId.set(p.survivor, p);
      (p.also || []).forEach(a => {
        if (of.has(a)) { console.warn("[same_person] " + a + " is in two people; kept with " + of.get(a)); return; }
        add(p.survivor, a);
        fileAlso.add(a);
        byId.set(a, p);
      });
    });
    const final = id => { let k = id, n = 0; while (of.has(k) && of.get(k) !== k && n++ < 8) k = of.get(k); return k; };
    const link = (id, target) => {
      if (!id || !target || of.has(id)) return;           // the file wins
      add(final(target), id);
    };
    // 2. v5's own links, folded in
    (opts.roster || []).forEach(c => {
      const pid = "COHORT/" + c.cohort_pid;
      if (c.v5_crosswalk && c.v5_crosswalk.unit && !c.v5_crosswalk.synthetic_row) link(pid, c.v5_crosswalk.unit);
      else if (c.synthetic_unit_reference) link(pid, c.synthetic_unit_reference);
    });
    const ext = opts.ext || [];
    ext.forEach(e => { if (e.match_unit_id && /^existing_/.test(e.match_status || "")) link(e.ext_id, e.match_unit_id); });
    ext.forEach(e => { if (e.superseded_by && !fileAlso.has(e.ext_id)) link(e.ext_id, e.superseded_by); });
    // 3. the rulings that keep records apart
    (file.kept_apart || []).forEach(k => (k.records || []).forEach(id => {
      if (!keptApart.has(id)) keptApart.set(id, []);
      keptApart.get(id).push(k);
    }));

    const ix = {
      people,
      /** the record that stands for the person */
      of: id => final(String(id || "")),
      /** all the person's records, the survivor first (the file's order, then v5's links) */
      records: id => { const s = final(String(id || "")); return (recs.get(s) || [s]).slice(); },
      /** a record another one stands for */
      isMerged: id => final(String(id || "")) !== String(id || ""),
      /** merged by the file (not by v5's own links) */
      mergedByFile: id => fileAlso.has(String(id || "")),
      /** the file's entry for the person (basis, ruling), or null */
      entry: id => byId.get(String(id || "")) || byId.get(final(String(id || ""))) || null,
      /** the person's first record that a view can show (ok(id) true), else the survivor */
      standIn: (id, ok) => { const r = ix.records(id); return r.find(x => ok(x)) || r[0]; },
      /** Phipps follows the person: any of their records is a roster entry */
      isPhipps: id => ix.records(id).some(x => x.startsWith("COHORT/")),
      /** the person's roster entries */
      rosterOf: id => ix.records(id).filter(x => x.startsWith("COHORT/")),
      keptApart: id => keptApart.get(String(id || "")) || [],
      size: () => people.length
    };
    return ix;
  }

  // At load, after the overrides, aliases and cluster additions: each record the file merges is marked as standing for
  // its survivor (superseded_by, as the PART 79/165 filters read it, with _same_person beside it), and the survivor takes
  // the merged record's content warnings (its passport's Problematic Figures stamp reads them). Cluster tags stay on each
  // record: the clusters map their members to people (js/charts.js applyClusterExclusions), so copying them would count a
  // person twice wherever records are counted by tag. Two Series I units: one person, folders added and
  // dates spanned (the researcher's ruling 3); the survivor keeps its own figures in _own_* and lists its units in
  // person_units. v5's own links need nothing here: their filters already treat them as one.
  function apply(ix, data) {
    const rec = new Map();
    (data.allSeries || []).forEach(r => rec.set(r.unit, r));
    (data.keycontacts || []).forEach(k => rec.set(k.keycontact_id, k));
    (data.ext || []).forEach(e => rec.set(e.ext_id, e));
    const isS1 = r => r && r.series === "I" && r.node_type === "INDIVIDUAL" && !String(r.unit || "").startsWith("SYNTH/");
    const num = v => { const n = parseInt(v, 10); return isNaN(n) ? null : n; };
    let merged = 0;
    ix.people.forEach(p => {
      const s = rec.get(p.survivor);
      (p.also || []).forEach(a => {
        const r = rec.get(a);
        if (!r) return;                                   // roster entries have no record here
        if (!r.superseded_by) r.superseded_by = p.survivor;
        r._same_person = p.survivor;
        merged++;
        if (!s) return;
        const st = s.tags = Object.assign({}, s.tags || {}), rt = r.tags || {};
        ["content_warning"].forEach(f => {
          const more = (rt[f] || []).filter(x => !(st[f] || []).includes(x));
          if (more.length) st[f] = (st[f] || []).concat(more);
          if (f === "content_warning" && more.length) s._content_warning_from = (s._content_warning_from || []).concat(a);
        });
        ["content_warning_severity", "content_warning_category"].forEach(f => { if (rt[f] && !st[f]) st[f] = rt[f]; });
        if (isS1(s) && isS1(r)) {
          if (s._own_total_folders == null) {
            s._own_total_folders = s.total_folders; s._own_date_start = s.date_start; s._own_date_end = s.date_end;
            s.person_units = [s.unit];
          }
          s.person_units.push(r.unit);
          s.total_folders = (Number(s.total_folders) || 0) + (Number(r.total_folders) || 0);
          const y0 = [num(s.date_start), num(r.date_start)].filter(y => y != null), y1 = [num(s.date_end), num(r.date_end)].filter(y => y != null);
          if (y0.length) s.date_start = Math.min(...y0);
          if (y1.length) s.date_end = Math.max(...y1);
        }
      });
    });
    return merged;
  }

  root.SamePerson = { build, apply };
})(window);
