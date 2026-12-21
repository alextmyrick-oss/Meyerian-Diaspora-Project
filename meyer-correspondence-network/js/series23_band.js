/* series23_band.js — the Series II/III band builder and the tables it needs.

   PART 120: split out of js/network.js so it can load with the page. app.js
   counts the band at boot for the dashboard's live counts (and the
   Correspondents: Volume & Timing explainer), while js/network.js itself is
   fetched only when that tab is first opened. The code is unchanged from
   PART 105-119. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};

  // Catalogue groupings in the finding aid: not institutions, not drawn.
  const GROUPING_UNITS = new Set(["III/282", "III/283", "III/284", "III/285", "II/521"]);

  // PART 204 (task 9) — who is the same person is no longer listed here: data/same_person.json, read at load into MD.person
  // (js/same_person.js), replaces PART 105's SERIES1_SAME_PERSON (13 key contacts who are Series I correspondents) and
  // KC_SAME_PERSON (Folks, Bullis, Hobson). A person with a Series I unit stays one dot, at that unit; their Series II/III
  // folders are listed in its details panel. Identity questions left open on purpose (the file's kept_apart) are shown in
  // the details panel.
  const UNRESOLVED = new Proxy({}, { get: (t, id) => {
    const k = MD.person && MD.person.keptApart(String(id)).find(x => (x.records || []).some(r => r !== id && /^I\//.test(r)));
    return k ? k.note : undefined;
  } });

  // Shared with app.js (live counts): one band person per key contact (or
  // merged pair) who is not already a Series I dot. Links come from
  // data/series23_folder_links.json, deduplicated by unit + folder.
  MD.buildSeries23Band = function (data) {
    const file = data && data.series23Links;
    if (!file || !Array.isArray(file.links)) return null;
    // PART 204 (task 9) — key contacts grouped by person (MD.person): a key contact merged into another record keeps its
    // links, which go to its person. A person whose record is a Series I unit is that dot (series1); anyone else is one
    // row of the band, under their first key contact (a synthetic survivor — Beers, Laughlin — is not drawn: its key
    // contact stands in).
    const P = MD.person;
    const own = k => !k.not_a_person && !(k.superseded_by && !k._same_person);
    const kcs = (data.keycontacts || []).filter(own);
    const kcById = new Map(kcs.map(k => [k.keycontact_id, k]));
    const byUnit = new Map((data.allSeries || []).map(r => [r.unit, r]));
    const linksOf = new Map();
    file.links.forEach(l => { if (!linksOf.has(l.person_id)) linksOf.set(l.person_id, []); linksOf.get(l.person_id).push(l); });
    const personOf = id => (P ? P.of(id) : id);
    const s1Of = id => { const s = personOf(id), r = byUnit.get(s); return r && /^I\//.test(s) && r.series === "I" ? s : null; };
    const groups = new Map();
    kcs.forEach(k => {
      const g = personOf(k.keycontact_id);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(k.keycontact_id);
    });
    // the band row's id and name: the person's first key contact in the index's order (the survivor first)
    groups.forEach((ids, g) => {
      const order = P ? P.records(g) : ids;
      ids.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
    });
    const RANK = { exact: 0, normalised: 1, fuzzy: 2 };
    const people = [], series1 = new Map();
    groups.forEach((ids, g) => {
      // own_unit is re-read against every record of the person, so a merged
      // pair's second institution counts as theirs too.
      const homes = new Set(ids.map(id => kcById.get(id).institutional_unit));
      const byFolder = new Map();
      ids.forEach(id => (linksOf.get(id) || []).forEach(l => {
        const key = l.unit + "|" + l.folder, had = byFolder.get(key);
        if (!had || RANK[l.match] < RANK[had.match]) byFolder.set(key, Object.assign({}, l, { own_unit: homes.has(l.unit) }));
      }));
      const lead = ids[0], home = kcById.get(lead).institutional_unit;
      const unitNo = u => { const [s, n] = u.split("/"); return s.length * 10000 + (+n || 0); };
      const links = [...byFolder.values()].sort((a, b) =>
        (b.own_unit - a.own_unit) || ((b.unit === home) - (a.unit === home)) ||
        unitNo(a.unit) - unitNo(b.unit) || (parseInt(a.folder.replace(/\D+/, ""), 10) - parseInt(b.folder.replace(/\D+/, ""), 10)));
      const s1 = s1Of(lead);
      if (s1) { series1.set(s1, { kcIds: ids, links }); return; }
      const k = kcById.get(lead);
      const nm = MD.splitKeycontactName(k.name);
      const years0 = links.map(l => l.year_start).filter(y => y != null);
      const years1 = links.map(l => l.year_end).filter(y => y != null);
      people.push({
        id: "S23:" + lead, band: true, kcIds: ids, kc: k, name: nm.name, person: g,
        subjects: [...new Set(ids.map(id => MD.splitKeycontactName(kcById.get(id).name).subject).filter(Boolean))],
        units: [...new Set(ids.map(id => kcById.get(id).institutional_unit))],
        links, entries: links.length, named: links.reduce((s, l) => s + (l.folders_in_entry || 1), 0),
        y0: years0.length ? Math.min(...years0) : null, y1: years1.length ? Math.max(...years1) : null
      });
    });
    people.sort((a, b) => b.named - a.named || a.name.localeCompare(b.name));
    return { people, series1, records: kcs.length };
  };

  MD.series23 = { UNRESOLVED, GROUPING_UNITS };
  MD.starCatalogueGroupings = GROUPING_UNITS;     // for the explainer's live counts (app.js)
})(window);
