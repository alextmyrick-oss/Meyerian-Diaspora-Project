/* findings-layers.js: the "Findings layer" menu of the Places map (plan decision 2, Alex 2026-12-17): a report's map is
   a layer on Places, not a map of its own. Shared by js/places-map.js (draws the layer) and js/findings.js (its "See on
   the Places map" buttons link to #places/<layer id>).

   MCT.findingsGet(name): fetches data/findings/<name> once, for every caller.
   MCT.FINDINGS_LAYERS: [{ id, report, label, load() }]. load() resolves to
     { items: [{ key, name, lat, lon, n, where, pointNote, peak, people: [{pid, name, first, last}] }],
       title, status, legendNotes: [html], zooms: [{label, lat, lon, zoom}] }
   Every number comes from the layer's report files; nothing is computed here but a person's first and last year at an
   institution, read off the report's own year-by-year list of who was there. */
(function (window) {
  "use strict";
  const MCT = window.MCT;
  const BASE = (MCT.DATA_BASE || "data/") + "findings/";
  const cache = new Map();
  MCT.findingsGet = name => {
    if (!cache.has(name)) cache.set(name, fetch(BASE + name + "?v=" + MCT.ASSET_V).then(r => {
      if (!r.ok) throw new Error("findings/" + name + ": HTTP " + r.status);
      return r.json();
    }));
    return cache.get(name);
  };

  // A field layer (the field template): data/findings/<X>_layer.json, written by build_findings.field_layer().
  // Circle area = people with a post there; a gold ring marks a hospital where one of them headed the field's service.
  const fieldLayer = (file, o) => () => MCT.findingsGet(file).then(L => {
    const items = L.items.map(x => {
      const heads = new Set(x.heads.map(h => h.pid));
      return {
        key: x.name, name: x.name, n: x.people.length, lat: x.lat, lon: x.lon, where: x.place, marked: heads.size > 0,
        pointNote: x.where === "site" ? "Exact site, from the Institution Locations sheet" : "City point",
        tipLines: [P.plural(x.posts, o.countWord || "post")].concat(heads.size ? [heads.size + " " + o.headShort] : []),
        stats: [[x.posts, (o.countWord || "post") + "s"]].concat(heads.size ? [[heads.size, o.headShort]] : []),
        people: x.people.map(p => ({ pid: p.pid, name: p.name, first: p.first, last: p.last, note: heads.has(p.pid) ? o.headNote : "" }))
      };
    });
    const nHeads = new Set(L.items.flatMap(x => x.heads.map(h => h.pid))).size, nMarked = items.filter(i => i.marked).length;
    return {
      items, title: o.title, markLabel: o.markLabel,
      status: "Report " + o.report + " · " + items.length + " " + o.places + "; " +
        (o.markStatus ? o.markStatus(nMarked, nHeads) : nMarked + " ringed in gold, where " + o.markLabel.charAt(0).toLowerCase() +
        o.markLabel.slice(1) + " (" + nHeads + " people in all).") + " Circle area = " + (o.circle || "cohort members with a post there") + "." +
        (L.unknown_institution_posts ? " " + P.plural(L.unknown_institution_posts, "post") + " at an unrecorded " + o.placeOne + " not drawn." : "") +
        (L.unplaced_posts ? " " + P.plural(L.unplaced_posts, "post") + " with no city recorded not drawn." : "") +
        (L.skipped_posts ? " " + P.plural(L.skipped_posts, "post") + " " + L.skip_reason + " not drawn." : "") +
        ((L.not_mapped || []).length ? " " + L.not_mapped.map(x => x.name + " (" + x.people.length + " people)").join(", ") +
          " not mapped: a national service with many sites." : ""),
      legendNotes: ["Circle area = " + (o.circle || "cohort members with a post there") + "; each " + o.placeOne + " at its exact site where the Institution Locations sheet gives one, otherwise its city."]
        .concat(o.notes || []),
      zooms: o.zooms || []
    };
  });
  const P = MD.plot;

  MCT.FINDINGS_LAYERS = [
    {
      id: "institutions", report: "E", label: "Institutions with 5 or more cohort members (Report E)",
      load: () => Promise.all(["E_institutions.json", "U_clusters_by_year.json", "E_point_overrides.json"].map(MCT.findingsGet))
        .then(([E, U, OV]) => {
          const items = E.institutions_5plus_list.map(x => {
            const ov = OV.points[x.institution];
            // Each person's years there: first and last year the report's series lists them at this institution.
            const yrs = new Map();
            U.series[x.institution].forEach(y => y.pids.forEach(pid => {
              const v = yrs.get(pid);
              yrs.set(pid, v ? [Math.min(v[0], y.year), Math.max(v[1], y.year)] : [y.year, y.year]);
            }));
            return {
              key: x.institution, name: x.institution, n: x.members,
              lat: ov ? ov.lat : x.lat, lon: ov ? ov.lon : x.lon,
              where: x.city + ", " + x.country,
              pointNote: ov ? "Drawn at " + ov.site + "; the report’s point was " + ov.why.replace(/^the report's point is /, "") + "."
                            : x.point === "site" ? "Exact site, from the Institution Locations sheet" : "City centre",
              peak: { n: x.peak_members, year: x.peak_year },
              people: x.people.map(p => ({ pid: p.pid, name: p.name, first: (yrs.get(p.pid) || [])[0], last: (yrs.get(p.pid) || [])[1] }))
            };
          });
          const svc = E.national_services.map(s => ({
            "United States Army": "Army", "Veterans Administration": "VA", "United States Navy": "Navy",
            "United States Public Health Service": "PHS" }[s.service] || s.service) + " " + s.members).join(", ");
          return {
            items,
            title: "Institutions with 5 or more cohort members",
            status: "Report E · " + E.institutions_5plus + " institutions took five or more cohort members; together they employed " +
              E.people_at_5plus + " of the " + E.people + " people followed. Circle area = members. National services (" + svc +
              ") not mapped: they had many sites. Counted from each person’s arrival at Hopkins; Hopkins posts and training posts excluded.",
            legendNotes: [
              "Circle area = cohort members who worked there (counted from arrival at Hopkins; Hopkins and training posts excluded).",
              "National services (" + svc + ") not mapped: they had many sites.",
              "Sharing an institution in a year is co-location, not proof of collaboration."
            ].concat(Object.keys(OV.points).length ? ["Cornell is drawn at its Medical College in New York City; the report’s point was the Ithaca campus."] : []),
            zooms: [{ label: "New York", lat: 40.76, lon: -73.96, zoom: 11 }, { label: "Baltimore", lat: 39.31, lon: -76.66, zoom: 10 }]
          };
        })
    },
    {
      id: "general-hospitals", report: "AJ", label: "General hospital psychiatry: hospitals, heads of psychiatry ringed (Report AJ)",
      load: fieldLayer("AJ_layer.json", { report: "AJ", title: "General hospitals where the cohort worked", places: "general hospitals",
        placeOne: "hospital", headShort: "headed psychiatry", headNote: "head of psychiatry", headPlural: "heads of a psychiatric service",
        markLabel: "A cohort member headed its psychiatric service",
        notes: ["Posts outside Hopkins, from each person’s arrival there; undated posts included."],
        zooms: [{ label: "New York", lat: 40.76, lon: -73.96, zoom: 11 }, { label: "Baltimore", lat: 39.31, lon: -76.62, zoom: 11 },
                { label: "Boston", lat: 42.35, lon: -71.08, zoom: 11 }] })
    },
    {
      id: "universities", report: "AH", label: "University psychiatry: universities, head-level posts ringed (Report AH)",
      load: fieldLayer("AH_layer.json", { report: "AH", title: "Universities where the cohort taught", places: "universities and colleges",
        placeOne: "university", headShort: "held a head-level post", headNote: "head-level post", headPlural: "holders of a head-level post",
        markLabel: "A cohort member held a head-level post there",
        notes: ["University and teaching posts outside Hopkins, from each person’s arrival there; undated posts included."],
        zooms: [{ label: "New York", lat: 40.79, lon: -73.96, zoom: 12 }, { label: "Baltimore", lat: 39.30, lon: -76.62, zoom: 12 },
                { label: "Boston", lat: 42.34, lon: -71.10, zoom: 12 }] })
    },
    {
      id: "clinics", report: "AI", label: "Psychiatric clinics: clinics, head-level posts ringed (Report AI)",
      load: fieldLayer("AI_layer.json", { report: "AI", title: "Psychiatric clinics where the cohort worked", places: "clinics and psychopathic hospitals",
        placeOne: "clinic", headShort: "held a head-level post", headNote: "head-level post",
        markLabel: "A cohort member held a head-level post there",
        notes: ["Clinic posts outside Hopkins (the Phipps excluded), from each person’s arrival there; undated posts included."],
        zooms: [{ label: "New York", lat: 40.80, lon: -73.95, zoom: 11 }, { label: "Baltimore", lat: 39.33, lon: -76.62, zoom: 11 },
                { label: "London", lat: 51.50, lon: -0.10, zoom: 11 }] })
    },
    {
      id: "neurology", report: "AK", label: "Neurology and neuropsychiatry: institutions, head-level posts ringed (Report AK)",
      load: fieldLayer("AK_layer.json", { report: "AK", title: "Where the cohort worked in neurology", places: "institutions",
        placeOne: "institution", headShort: "held a head-level post", headNote: "head-level post",
        markLabel: "A cohort member held a head-level post there",
        notes: ["Neurological and neuropsychiatric posts outside Hopkins, from each person’s arrival there; undated posts included."],
        zooms: [{ label: "New York", lat: 40.80, lon: -73.95, zoom: 11 }, { label: "London", lat: 51.52, lon: -0.12, zoom: 12 },
                { label: "Baltimore", lat: 39.31, lon: -76.62, zoom: 11 }] })
    },
    {
      id: "public-service", report: "AM", label: "Public service: government, education and other bodies, head-level posts ringed (Report AM)",
      load: fieldLayer("AM_layer.json", { report: "AM", title: "Where the cohort served the public", places: "bodies",
        placeOne: "body", headShort: "held a head-level post", headNote: "head-level post",
        markLabel: "A cohort member held a head-level post there",
        notes: ["Government, education, foundation and industry posts outside Hopkins, from each person’s arrival there; undated posts included."],
        zooms: [{ label: "Washington", lat: 38.95, lon: -77.05, zoom: 10 }, { label: "New York", lat: 40.76, lon: -73.96, zoom: 11 },
                { label: "Baltimore", lat: 39.31, lon: -76.62, zoom: 11 }] })
    },
    {
      id: "child-guidance", report: "W", label: "Child guidance, mental hygiene and community clinics, head-level posts ringed (Report W)",
      load: fieldLayer("W_layer.json", { report: "W", title: "Child guidance, mental hygiene and community clinics", places: "institutions",
        placeOne: "institution", headShort: "held a head-level post", headNote: "head-level post",
        markLabel: "A cohort member held a head-level post there",
        notes: ["All strands together: child guidance, mental hygiene organisations, community clinics, college mental health and welfare agencies."],
        zooms: [{ label: "New York", lat: 40.76, lon: -73.96, zoom: 11 }, { label: "Baltimore", lat: 39.31, lon: -76.62, zoom: 11 },
                { label: "Boston", lat: 42.35, lon: -71.08, zoom: 11 }] })
    },
    {
      id: "state-hospitals", report: "X", label: "State hospitals, superintendencies ringed (Report X)",
      load: fieldLayer("X_layer.json", { report: "X", title: "State hospitals where the cohort worked", places: "hospitals and institutions",
        placeOne: "hospital", headShort: "superintendent", headNote: "superintendent",
        markLabel: "A cohort member was its superintendent",
        notes: ["State hospitals and institutions for mental deficiency, epilepsy, tuberculosis and old age; posts from each person’s arrival at Hopkins."],
        zooms: [{ label: "Maryland", lat: 39.25, lon: -76.75, zoom: 8 }, { label: "Washington", lat: 38.88, lon: -77.0, zoom: 11 }] })
    },
    {
      id: "medical-schools", report: "Z", label: "Medical schools where the cohort qualified, Johns Hopkins ringed (Report Z)",
      load: fieldLayer("Z_layer.json", { report: "Z", title: "Medical schools where the cohort qualified", places: "medical schools",
        placeOne: "school", headShort: "Hopkins graduates", headNote: "", countWord: "graduate", circle: "cohort members who qualified there",
        markLabel: "Johns Hopkins", markStatus: (n, h) => "the Johns Hopkins schools ringed in gold (" + h + " people).",
        notes: ["Each school at the report’s own point. The 32 without a recorded school are not drawn."],
        zooms: [{ label: "Baltimore", lat: 39.30, lon: -76.61, zoom: 11 }, { label: "Europe", lat: 50.5, lon: 8, zoom: 4 }] })
    },
    {
      id: "final-cities", report: "T", label: "Final cities of the 217 who settled (Report T)",
      load: fieldLayer("T_layer.json", { report: "T", title: "Final cities of those who settled", places: "final cities",
        placeOne: "city", headShort: "", headNote: "", countWord: "person", circle: "people who settled there",
        markLabel: "", markStatus: () => "217 people who stayed ten years or more.",
        notes: ["A final city is where the record ends, about 1963, not a home address. Years in the list: settled from, to the last record."],
        zooms: [{ label: "Northeast", lat: 40.6, lon: -74.5, zoom: 6 }, { label: "Europe", lat: 50.5, lon: 2, zoom: 4 }] })
    },
    {
      id: "canada", report: "G", label: "Canada: every place a cohort member worked, first heads ringed (Report G)",
      load: fieldLayer("G_layer.json", { report: "G", title: "Meyer’s trainees in Canada", places: "places",
        placeOne: "place", headShort: "first head", headNote: "first head", countWord: "post", circle: "cohort members with a post there",
        markLabel: "A cohort member was the first head of a new psychiatric hospital or department there",
        markStatus: () => "Winnipeg, Toronto, Montreal and Halifax ringed in gold: Mathers 1919, Farrar 1925, Cameron 1943, Jones 1949.",
        notes: ["All 163 posts held in Canada. Grenfell Mission service in Labrador (then Newfoundland) is not counted as Canadian."],
        zooms: [{ label: "Ontario and Quebec", lat: 45, lon: -76, zoom: 6 }, { label: "Canada", lat: 52, lon: -95, zoom: 3 }] })
    }
  ];
})(window);
