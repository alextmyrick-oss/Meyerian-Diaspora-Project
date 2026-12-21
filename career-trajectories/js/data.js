/* data.js: loads the derived JSON once and computes every live count from it.
   Exposes window.MCT.data (a Promise) and MCT.live (filled when it resolves).
   Rules (Alex, 2026-10-10/11):
   - Counts cover the analytical cohort: Hurd (00138), Meyer (00205) and Whitehorn (00317) are shown, never counted.
   - Rows split across several places share orig_step; statistics count each original step once.
   - Post steps exclude Birth and Medical degree.
   - Places tile: distinct mapped locations (coordinates), unmappable excluded (Precision "X" = "Unknown"/"X", and "Not mappable").
   - Career moves (Alex, 2026-11-01): built in scripts/build_data.py (data/moves.json); every position after a person's
     first is one career move (promotions and concurrent posts included; birth and degree are not positions); a move
     "changed place" when its site, city or region differs from the previous dated, placed position's.
   - Exact sites (Alex, 2026-11-01): a City-precision post or degree with a site on the Institution Locations sheet has
     the site's coordinates in lat/lon and its city point in clat/clon; s.site names the site.
   - Countries and territories: modern countries of City, Region and Country places; Area places excluded.
   - Years covered: first post start to last post end (all posts, not the 1908–1966 title span). */
(function (window) {
  "use strict";
  const MCT = window.MCT = window.MCT || {};
  const V = MCT.ASSET_V;
  const NEUTRAL = new Set(["Birth", "Medical degree"]);
  const COUNTRY_PRECISIONS = new Set(["City", "Region", "Country"]);

  const BASE = MCT.DATA_BASE || "data/";   // pages outside the project root set this (e.g. "../data/")
  // Place labels: today's country on maps and in tooltips, with the historical name or country at the time
  // where it differs (Alex, 2026-10-16):
  //  - a label part with an explicit date range ("until 1918", "1922-37", "from 1925", "(1917-28)") is shown
  //    only when the step's years overlap the range; for an undated step, or a label for a whole place
  //    (no step given), it is shown with its dates;
  //  - a historical name with no date range is always shown, as "historical name: X";
  //  - date ranges for 13 labels come from data/overrides.json (approved 2026-10-16); a label flagged
  //    always_show there (Little America) is shown as written.
  const STATE_COUNTRIES = new Set(["United States", "Canada", "Australia"]);
  // Parse "Russian Empire (until 1917); Soviet Union 1922-91" into parts with year ranges (null = open).
  function parts(text) {
    return text.split(";").map(t => t.trim()).filter(Boolean).map(t => {
      let from = null, to = null, m;
      if ((m = t.match(/\buntil\s+(\d{4})\b/))) to = +m[1];
      else if ((m = t.match(/\bfrom\s+(\d{4})\b/))) from = +m[1];
      else if ((m = t.match(/\b(\d{4})\s*[-–]\s*(\d{2,4})\b/))) { from = +m[1]; to = m[2].length === 2 ? +(m[1].slice(0, 2) + m[2]) : +m[2]; }
      const bare = t.replace(/\s*\((?:[^()]*\b)?(?:until|from)\s+\d{4}\)|\s*\(\d{4}\s*[-–]\s*\d{2,4}\)/, "")
                    .replace(/\s*,?\s*\b(?:until|from)\s+\d{4}\b/, "").replace(/\s*,?\s*\b\d{4}\s*[-–]\s*\d{2,4}\b/, "").trim();
      return { text: t, bare, from, to, ranged: from !== null || to !== null };
    });
  }
  const overlaps = (pt, s) => {
    const a = s.start, b = s.end != null ? s.end : s.start;
    return (pt.from === null || b >= pt.from) && (pt.to === null || a <= pt.to);
  };
  MCT.placeLabel = function (p, step) {
    if (!p) return { modern: "", full: "" };
    let modern;
    if (p.precision === "City" && p.city) {
      modern = p.city + (STATE_COUNTRIES.has(p.country) && p.region && p.region !== p.city ? ", " + p.region : "") +
               (p.country ? ", " + p.country : "");
    } else {
      modern = p.name + (p.country && p.name.indexOf(p.country) < 0 ? ", " + p.country : "");
    }
    const always = p.always_show || [], dated = step && step.dated;
    let full = modern;
    if (p.historical_name) {
      if (always.includes("historical_name")) full = p.historical_name + " (now " + modern + ")";
      else {
        const ps = parts(p.historical_name);
        if (!ps.some(x => x.ranged)) full = modern + " · historical name: " + p.historical_name;
        else {
          const shown = dated ? ps.filter(x => x.ranged && overlaps(x, step)).map(x => x.bare) : ps.map(x => x.text);
          if (shown.length) full = shown.join("; ") + " (now " + modern + ")";
        }
      }
    }
    if (p.country_then) {
      if (always.includes("country_then")) full += " · at the time: " + p.country_then;
      else {
        const ps = parts(p.country_then);
        const shown = !ps.some(x => x.ranged) ? ps.map(x => x.text)
          : dated ? ps.filter(x => x.ranged && overlaps(x, step)).map(x => x.text) : ps.map(x => x.text);
        if (shown.length) full += " · at the time: " + shown.join("; ");
      }
    }
    // A place recorded only at country level reads "recorded only as <Country>" (Alex, 2026-10-27); since 2026-10-30 such
    // steps are not on any map, so this is used for the timeline's note.
    const tip = p.precision === "Country" ? "recorded only as " + [...new Set(p.name.split(", "))].join(", ") + full.slice(modern.length) : full;
    return { modern, full, tip };
  };
  MCT._labelParts = parts;
  // A step's place for tooltips (Alex, 2026-11-01): the exact site, then the place label ("Phipps Building (...),
  // Baltimore, Maryland, United States"); the place label alone where the step has no site.
  MCT.siteLabel = function (s, places, which) {
    const lab = MCT.placeLabel(places.get(s.mapped_place), s)[which || "full"];
    return s.site ? s.site + ", " + lab : lab;
  };
  // Distances (Alex, 2026-10-30): any distance (from Baltimore, kilometres moved) is measured only from steps recorded to a
  // city or a region; country-level and approximate-area steps are left out and counted in the caption ("N posts recorded
  // only as a country or a broad area are not measured"). No figure on the dashboard measures distance yet; this is the
  // test any that does must use. Career moves (Alex, 2026-11-01): only a move that changed place is measured, between
  // rows at an exact site, a city or a region (moves.json "measurable").
  MCT.measurable = s => !!s.mapped_place && (s.precision === "City" || s.precision === "Region");
  // The fixed note on each map for steps it does not show because they are recorded only as a country.
  MCT.countryNote = (n, allPosts) => n ? P_plural(n, allPosts ? "post" : "step") + " recorded only as a country " + (n === 1 ? "is" : "are") + " not shown" : "";
  function P_plural(n, w) { return n.toLocaleString("en-GB") + " " + w + (n === 1 ? "" : "s"); }
  // A small fixed note in the map's top-right corner (a Leaflet control), for the line above.
  MCT.addCountryNote = function (map) {
    const C = L.Control.extend({ options: { position: "topright" }, onAdd() { const d = L.DomUtil.create("div", "map-country-note leaflet-control"); d.hidden = true; return d; } });
    const c = new C(); c.addTo(map);
    return text => { const el = c.getContainer(); el.textContent = text; el.hidden = !text; };
  };   // for checks
  // The outline file (scripts/build_outlines.py) is built separately; it must come from the same workbook as the rest.
  // Called wherever it is loaded; a mismatch shows the "Data out of date" notice (Alex, 2026-10-18).
  MCT.checkOutlines = function (geo, D) {
    if (!geo || !D || geo.source_sha256 === D.builtFrom) return;
    console.error("data/outlines.geojson was built from a different workbook:", geo.source_sha256);
    const n = document.getElementById("stale-notice"); if (n) n.hidden = false;
  };

  // data/steps.json is stored compactly (scripts/steps_format.py, Alex 2026-10-18): one array of values per step in the
  // order of `fields`, text values as positions in the shared `strings` list, `dated` as 1/0 and `orig_step` as
  // step - orig_step. This turns it back into exactly the step objects the old file held. The old object form still reads.
  const STRING_FIELDS = new Set(["pid", "stage", "title", "institution", "place", "mapped_place", "site", "city", "country", "precision", "colour_group"]);
  const LIST_FIELDS = new Set(["sectors", "groups"]);
  function decodeSteps(file) {
    if (file.steps) return file.steps;
    if (file.format !== "rows-1") throw new Error("steps.json: unknown format " + file.format);
    const S = file.strings, F = file.fields;
    return file.rows.map(row => {
      const s = {};
      F.forEach((f, i) => {
        const v = row[i];
        s[f] = STRING_FIELDS.has(f) ? (v === null ? null : S[v]) : LIST_FIELDS.has(f) ? v.map(j => S[j]) : f === "dated" ? v === 1 : v;
      });
      s.orig_step = s.step - s.orig_step;
      return s;
    });
  }
  MCT.decodeSteps = decodeSteps;

  const get = name => fetch(BASE + name + "?v=" + V).then(r => {
    if (!r.ok) throw new Error(name + ": HTTP " + r.status);
    return r.json();
  });

  MCT.data = Promise.all(["meta.json", "people.json", "steps.json", "places.json", "moves.json"].map(get))
    .then(([meta, peopleFile, stepsFile, placesFile, movesFile]) => {
      // Stale-data guard: every file must come from the same workbook.
      const hashes = new Set([meta, peopleFile, stepsFile, placesFile, movesFile].map(f => f.source_sha256));
      const stale = hashes.size !== 1;
      if (stale) console.error("Derived data files were built from different workbooks:", [...hashes]);

      const excluded = peopleFile.excluded_from_counts;
      const people = peopleFile.people;
      const byPid = new Map(people.map(p => [p.pid, p]));
      const steps = decodeSteps(stepsFile);
      steps.forEach(s => {
        s.counted = !(s.pid in excluded);
        s.original = s.orig_step === s.step;
        s.post = !NEUTRAL.has(s.stage);
        // Country-level steps (Alex, 2026-10-30): counted, never placed or measured. Their coordinates (the capital, in
        // rev1127.4) are not a place in the record, so no map draws them, joins a path through them or starts or ends a
        // move at them; counts by country, sector and step still include them.
        s.countryOnly = s.precision === "Country";
        s.placed = !!s.mapped_place && !s.countryOnly;
      });
      const places = new Map(placesFile.places.map(p => [p.name, p]));

      // Map end year of a dated post (Alex, 2026-10-16; maps only, never statistics): its end year if recorded;
      // otherwise until the person's next dated post starts or their death year, whichever comes first; if
      // neither exists, its start year only. Split rows share their original step's value.
      const postsBy = new Map();
      steps.forEach(s => { if (s.post && s.dated && s.original) { if (!postsBy.has(s.pid)) postsBy.set(s.pid, []); postsBy.get(s.pid).push(s); } });
      const mapEnd = new Map();
      postsBy.forEach((ps, pid) => {
        ps.sort((a, b) => a.start - b.start || a.orig_step - b.orig_step);
        const death = byPid.get(pid) ? byPid.get(pid).death_year : null;
        ps.forEach((s, i) => {
          if (s.end != null) { mapEnd.set(pid + "|" + s.orig_step, s.end); return; }
          const next = ps.slice(i + 1).find(n => n.start >= s.start);
          const ends = [next ? next.start : null, death].filter(y => y != null && y >= s.start);
          mapEnd.set(pid + "|" + s.orig_step, ends.length ? Math.min(...ends) : s.start);
        });
      });
      steps.forEach(s => { s.map_end = s.post && s.dated ? mapEnd.get(s.pid + "|" + s.orig_step) : null; });

      const countedRows = steps.filter(s => s.counted);
      const counted = countedRows.filter(s => s.original);
      const post = counted.filter(s => s.post);
      const postDated = post.filter(s => s.dated);
      const distinct = arr => new Set(arr).size;

      const live = {
        people: people.filter(p => p.counted).length,
        people_all: people.length,
        people_excluded: Object.keys(excluded).length,
        directory_only: people.filter(p => p.counted && p.directory_only).length,
        steps: counted.length,
        post_steps: post.length,
        dated_steps: counted.filter(s => s.dated).length,
        undated: counted.filter(s => !s.dated).length,
        unmappable: counted.filter(s => !s.mapped_place).length,
        country_only: counted.filter(s => s.countryOnly).length,
        country_only_posts: counted.filter(s => s.countryOnly && s.post).length,
        places: distinct(countedRows.filter(s => s.mapped_place).map(s => s.mapped_place)),
        locations: distinct(countedRows.filter(s => s.placed).map(s => s.clat + "," + s.clon)),
        sites: distinct(countedRows.filter(s => s.site).map(s => s.lat + "," + s.lon)),
        moves: movesFile.moves.filter(m => !(m.pid in excluded)).length,
        moves_changed: movesFile.moves.filter(m => !(m.pid in excluded) && m.changed).length,
        moves_undated: movesFile.moves.filter(m => !(m.pid in excluded) && m.year == null).length,
        countries: distinct(countedRows.filter(s => COUNTRY_PRECISIONS.has(s.precision) && s.country).map(s => s.country)),
        sectors: distinct(post.flatMap(s => s.sectors)),
        colour_groups: meta.priority.length,
        year_first: Math.min(...postDated.map(s => s.start)),
        year_last: Math.max(...postDated.filter(s => s.end != null).map(s => s.end))
      };
      live.years = live.year_first + "–" + live.year_last;
      // Maps draw and count everyone on the sheet, Hurd, Meyer and Whitehorn included (Alex, 2026-10-16).
      live.map_people = people.length;
      live.map_moves = movesFile.moves.length;
      live.map_moves_changed = movesFile.moves.filter(m => m.changed).length;
      const noEnd = steps.filter(s => s.post && s.dated && s.original && s.end == null);
      live.map_no_end = noEnd.length;
      live.map_extended = noEnd.filter(s => s.map_end > s.start).length;
      live.map_extended_mean = live.map_extended ? noEnd.filter(s => s.map_end > s.start).reduce((a, s) => a + s.map_end - s.start, 0) / live.map_extended : 0;
      // Posts with no end year, analytical cohort (the About page's method note; Alex, 2026-10-18): how many, and how
      // many the map rule extends beyond their start year.
      const noEndCohort = noEnd.filter(s => s.counted);
      live.no_end = noEndCohort.length;
      live.no_end_extended = noEndCohort.filter(s => s.map_end > s.start).length;
      // Undated steps by whether they can be drawn: cohort, and everyone (the maps).
      const allOrig = steps.filter(s => s.original);
      live.undated_drawn = counted.filter(s => !s.dated && s.placed).length;
      live.undated_unmappable = counted.filter(s => !s.dated && !s.mapped_place).length;
      live.map_undated = allOrig.filter(s => !s.dated).length;
      live.map_undated_drawn = allOrig.filter(s => !s.dated && s.placed).length;
      live.map_country_only = allOrig.filter(s => s.countryOnly).length;
      live.map_country_only_posts = allOrig.filter(s => s.countryOnly && s.post).length;
      live.map_unmappable = allOrig.filter(s => !s.mapped_place).length;
      live.map_locations = distinct(steps.filter(s => s.placed).map(s => s.clat + "," + s.clon));
      live.map_sites = distinct(steps.filter(s => s.site).map(s => s.lat + "," + s.lon));
      live.map_rows_at_site = steps.filter(s => s.site).length;
      live.map_rows_city_point = steps.filter(s => s.placed && s.precision === "City" && !s.site).length;
      live.unmappable_names = [...new Set(allOrig.filter(s => !s.mapped_place).map(s => s.place))].map(n => "\u201c" + n + "\u201d").join(", ");
      // Births and medical degrees the Places map draws by default (Full span, regions hidden: city rows only).
      live.map_births_drawn = steps.filter(s => s.stage === "Birth" && s.mapped_place && s.precision === "City").length;
      live.map_degrees_drawn = steps.filter(s => s.stage === "Medical degree" && s.mapped_place && s.precision === "City").length;

      // In Motion: people with no birth star (no Birth step at a city with a year, from the step or Cohort Master Totals).
      live.motion_no_star = people.filter(p => !steps.some(s => s.pid === p.pid && s.stage === "Birth" && s.mapped_place &&
        s.precision === "City" && (s.dated || p.birth_year != null))).length;
      live.glow_half_life = MCT.STYLE && MCT.STYLE.GLOW ? MCT.STYLE.GLOW.HALF_LIFE_YEARS : null;
      MCT.live = live;
      // Colour groups: assigned once, in priority order, shared by every chart, legend, swatch and map.
      const colours = MD.palette.assign(meta.priority);
      // Career moves: m.to / m.from hold sheet step ids; toRows / fromRows are the step rows (site coordinates in lat/lon).
      const moves = movesFile.moves;
      const rowOf = new Map(steps.map(s => [s.pid + "|" + s.step, s]));
      moves.forEach(m => {
        m.counted = !(m.pid in excluded);
        m.toRows = m.to.map(k => rowOf.get(m.pid + "|" + k));
        m.fromRows = m.from.map(k => rowOf.get(m.pid + "|" + k));
      });
      // Moves Over Time draws a dot at every place reached by a move that changed place, cities or not.
      const noncity = moves.filter(m => m.changed && m.toRows.some(r => r.precision !== "City"));
      live.map_moves_noncity = noncity.length;
      live.map_noncity_reached = distinct(noncity.flatMap(m => m.toRows.filter(r => r.precision !== "City").map(r => r.mapped_place)));
      return { meta, people, byPid, steps, places, moves, excluded, live, stale, builtFrom: [...hashes][0],
               priority: meta.priority, colourGroups: meta.colour_groups, colours };
    });
})(window);
