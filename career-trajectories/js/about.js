/* about.js: fills the About page's figures from the data at load ([data-about] spans).
   No number on the page is typed. */
(function (window) {
  "use strict";
  const MCT = window.MCT, P = MD.plot;

  function init(D) {
    const counted = D.steps.filter(s => s.counted);
    const split = new Map();
    counted.forEach(s => { if (s.mapped_place) split.set(s.pid + "|" + s.orig_step, (split.get(s.pid + "|" + s.orig_step) || 0) + 1); });
    const precision = new Map();
    new Map(counted.filter(s => s.mapped_place).map(s => [s.mapped_place, s.precision])).forEach(p => precision.set(p, (precision.get(p) || 0) + 1));
    const order = ["City", "Region", "Country", "Area (approximate)"];
    const unmappableNames = [...new Set(counted.filter(s => !s.mapped_place).map(s => s.place))];
    const people = D.people.filter(p => p.counted);
    const values = {
      step_rows: P.fmtInt(counted.length),
      split_steps: P.fmtInt([...split.values()].filter(n => n > 1).length),
      no_end: P.plural(counted.filter(s => s.original && s.post && s.dated && s.end == null).length, "post"),
      no_arrival: P.plural(people.filter(p => p.meyer_period === D.meta.no_arrival_label).length, "person", "people"),
      priority: D.priority.join(", "),
      precision: (parts => parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1])(order.filter(k => precision.get(k)).map(k =>
        P.fmtInt(precision.get(k)) + " are recorded to " + (k === "City" ? "a city" : k === "Region" ? "a region" : k === "Country" ? "a country only (counted, never placed)" : "an approximate area"))),
      unmappable_names: unmappableNames.map(n => "“" + n + "”").join(", "),
      sha: D.meta.source_sha256,
      built: D.meta.built,
      build: MCT.BUILD,
      sources_rows: P.fmtInt(D.meta.summary.sources_rows_counted),
      sources_people: P.fmtInt(D.meta.summary.sources_people_counted),
      sources_types: Object.entries(D.meta.summary.sources_by_type_counted).map(([k, n]) => k + " " + P.fmtInt(n)).join(", "),
      sources_unattributed: D.meta.summary.sources_unattributed
        ? "The sheet also has " + P.plural(D.meta.summary.sources_unattributed, "row") + " not attributed to anyone." : ""
    };
    const fill = (k, v) => document.querySelectorAll('[data-about="' + k + '"]').forEach(el => { el.textContent = v; });
    Object.entries(values).forEach(([k, v]) => fill(k, v));

    Promise.all([fetch("data/outlines.geojson?v=" + MCT.ASSET_V).then(r => r.json()),
                 fetch("data/overrides.json?v=" + MCT.ASSET_V).then(r => r.json())]).then(([geo, ov]) => {
      MCT.checkOutlines(geo, D);
      fill("outlines", P.fmtInt(geo.features.length));
      fill("hand_drawn", P.fmtInt(geo.features.filter(f => f.properties.hand_drawn).length));
      const pl = ov.place_labels || [], nr = pl.filter(o => !o.always_show).length, na = pl.length - nr;
      // Added steps (Alex, 2026-10-21): steps not on the sheet, each with its source note.
      const ad = ov.added_steps || [], adPeople = [...new Set(ad.map(o => o.person_id))].map(pid => D.byPid.get(pid).name);
      fill("overrides", (ov.overrides.length ? P.plural(ov.overrides.length, "step correction") : "no step corrections") +
        (ad.length ? ", " + P.plural(ad.length, "added step") + " (" + adPeople.join("; ") + ")" : "") +
        (pl.length ? " and " + P.plural(pl.length, "Places-sheet label entry", "Places-sheet label entries") + " (" + P.plural(nr, "date range") +
          (na ? ", " + na + " marked always shown" : "") + "), each with its source" : ""));
    });
  }

  MCT.registerTab("about", init);
})(window);
