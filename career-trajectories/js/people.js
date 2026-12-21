/* people.js: the People tab. Sidebar filters with counts and Reset, searchable sortable table,
   drill-down banner (from the Overview donut), and a drawer with the person's full trajectory.
   Patterns from kit/gallery.html (Explore tab). Filter counts are people in the analytical cohort;
   Hurd, Meyer and Whitehorn are listed (marked "not counted") but never counted. */
(function (window) {
  "use strict";
  const MCT = window.MCT, P = MD.plot, C = MD.palette;
  const NONE = "None recorded";
  const SRC_HOP = "Hopkins records", SRC_DIR = "APA directory only";
  const esc = t => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  // Sector swatch: a filled circle, as on the map and in the drawer (js/markers.js; Alex, 2026-10-16).
  const swatch = (colour, tip) => '<span style="display:inline-block;vertical-align:-2px;margin-right:4px;line-height:0"' +
    (tip ? ' data-tooltip="' + esc(tip) + '"' : "") + ">" + MCT.cityMarkers.swatchSvg("circle", colour, 12) + "</span>";
  const years = (a, b) => a == null ? "—" : (b == null || b === a ? String(a) : a + "–" + b);

  function init(D) {
    const PERIOD_ORDER = ["1908–12", "1913–19", "1920–29", "1930–41", D.meta.no_arrival_label];

    // ---------- Person rows ----------
    const stepsBy = new Map();
    D.steps.forEach(s => { if (!stepsBy.has(s.pid)) stepsBy.set(s.pid, []); stepsBy.get(s.pid).push(s); });
    const rows = D.people.map(p => {
      const st = stepsBy.get(p.pid) || [];
      const post = st.filter(s => s.post && s.original);
      const groups = D.priority.filter(g => post.some(s => s.groups.includes(g)));
      const colourGroups = D.priority.filter(g => post.some(s => s.colour_group === g));   // map colours of their posts
      return {
        p, pid: p.pid, name: p.name, counted: p.counted, groups, colourGroups, nGroups: groups.length,
        period: p.meyer_period, periodRank: PERIOD_ORDER.indexOf(p.meyer_period),
        arrival: p.hopkins_arrival, departure: p.hopkins_departure,
        nationality: p.nationality || NONE, gender: p.gender || NONE,
        birth: p.birth_year, death: p.death_year, posts: post.length,
        countries: p.countries_worked.length ? p.countries_worked : [NONE], nCountries: p.countries_worked.length,
        source: p.directory_only ? SRC_DIR : SRC_HOP
      };
    });
    const byPid = new Map(rows.map(r => [r.pid, r]));

    // ---------- Filters ----------
    const byCount = key => {
      const n = new Map();
      rows.filter(r => r.counted).forEach(r => [].concat(r[key]).forEach(v => n.set(v, (n.get(v) || 0) + 1)));
      return [...n.keys()].sort((a, b) => (a === NONE) - (b === NONE) || n.get(b) - n.get(a) || String(a).localeCompare(b));
    };
    const FILTERS = [
      { key: "sector", values: D.priority, of: r => r.groups, colour: g => D.colours.get(g) },
      { key: "period", values: PERIOD_ORDER, of: r => [r.period] },
      { key: "source", values: [SRC_HOP, SRC_DIR], of: r => [r.source] },
      { key: "gender", values: byCount("gender"), of: r => [r.gender] },
      { key: "nationality", values: byCount("nationality"), of: r => [r.nationality] },
      { key: "country", values: byCount("countries"), of: r => r.countries }
    ];
    // byColour: a drill-down from "Sectors as shown on the maps" (Alex, 2026-10-16): people with a post whose map colour
    // is that sector. It has no filter list of its own, so its banner stays until it is cleared.
    // byPids: a group of people sent from the Findings tab (Alex, 2026-12-17, plan decision 3: a group of more than 12 opens
    // here). Like byColour, it has no filter list, so its banner stays until it is cleared.
    const state = { sel: Object.fromEntries(FILTERS.map(f => [f.key, new Set()])), q: "", sort: "name", dir: 1, banner: null, byColour: null, byPids: null };

    const matches = (r, except) => FILTERS.every(f => f.key === except || !state.sel[f.key].size || f.of(r).some(v => state.sel[f.key].has(v))) &&
      (!state.q || r.name.toLowerCase().includes(state.q)) && (!state.byColour || r.colourGroups.includes(state.byColour)) &&
      (!state.byPids || state.byPids.pids.has(r.pid));

    function render() {
      const shown = rows.filter(r => matches(r));
      const k = state.sort;
      shown.sort((a, b) => {
        const x = a[k], y = b[k];
        if (x == null && y != null) return 1;
        if (y == null && x != null) return -1;
        return (x > y ? 1 : x < y ? -1 : 0) * state.dir || a.name.localeCompare(b.name);
      });
      document.querySelector("#pp-table tbody").innerHTML = shown.map(r =>
        '<tr data-pid="' + r.pid + '" tabindex="0"><td>' + esc(r.name) + (r.counted ? "" : ' <span class="badge b-stone" data-tooltip="Shown in the table and on the career maps, left out of every count.">not counted</span>') +
        "</td><td>" + (r.groups.map(g => swatch(D.colours.get(g), g)).join("") || "—") +
        "</td><td>" + esc(r.period) + '</td><td class="num">' + years(r.arrival, r.departure) +
        "</td><td>" + esc(r.nationality) + "</td><td>" + esc(r.gender) + '</td><td class="num">' + (r.birth || "—") +
        '</td><td class="num">' + (r.death || "—") + '</td><td class="num">' + r.posts + '</td><td class="num">' + r.nCountries + "</td></tr>").join("") ||
        // No match (sweep 2026-10-18): say so rather than leave an empty table.
        '<tr class="is-empty"><td colspan="10" style="color:var(--txt-mid)">No one matches these filters' + (state.q ? " and this search" : "") + ". Reset the filters or clear the search.</td></tr>";
      document.querySelectorAll("#pp-table th").forEach(th => {
        const on = th.dataset.k === state.sort; th.classList.toggle("is-sorted", on);
        th.querySelector(".sort-arrow").textContent = on ? (state.dir > 0 ? "▲" : "▼") : "";
      });
      const countedShown = shown.filter(r => r.counted).length, extra = shown.length - countedShown;
      document.getElementById("pp-meta").textContent = P.fmtInt(countedShown) + " of " + P.fmtInt(D.live.people) + " shown" +
        (extra ? " · plus " + extra + " not counted" : "");

      let changed = 0;
      FILTERS.forEach(f => {
        const base = rows.filter(r => r.counted && matches(r, f.key));
        const n = new Map();
        base.forEach(r => new Set(f.of(r)).forEach(v => n.set(v, (n.get(v) || 0) + 1)));
        const sel = state.sel[f.key];
        document.getElementById("pf-list-" + f.key).innerHTML = f.values.map(v => {
          const c = n.get(v) || 0;
          return '<button class="row' + (sel.has(v) ? " is-active" : "") + (c || sel.has(v) ? "" : " is-dim") + '" data-v="' + esc(v) + '"' + (c || sel.has(v) ? "" : " disabled") + ">" +
            (f.colour ? '<span class="sw" style="background:' + f.colour(v) + '"></span>' : "") +
            '<span class="row-label">' + esc(v) + '</span><span class="row-count">' + P.fmtInt(c) + "</span></button>";
        }).join("");
        const badge = document.getElementById("pf-badge-" + f.key);
        badge.textContent = sel.size ? sel.size + " / " + f.values.length : f.values.length;
        badge.classList.toggle("on", !!sel.size);
        changed += sel.size;
      });
      if (state.byColour) changed++;
      if (state.byPids) changed++;
      document.getElementById("pp-summary").textContent = changed ? "· " + changed + " changed" : "";
      document.getElementById("pp-reset").disabled = !changed;

      const b = document.getElementById("pp-banner"), bannerSector = state.byColour || state.banner;
      b.hidden = !bannerSector && !state.byPids;
      document.getElementById("pp-banner-dot").hidden = !bannerSector;
      if (!bannerSector && state.byPids) {
        document.getElementById("pp-banner-text").innerHTML = "From Findings: <strong>" + esc(state.byPids.label) + "</strong> · " +
          P.plural(countedShown, "person", "people") + (extra ? " (plus " + extra + " not counted)" : "");
      } else if (bannerSector) {
        document.getElementById("pp-banner-dot").style.background = D.colours.get(bannerSector);
        document.getElementById("pp-banner-text").innerHTML = (state.byColour ? "Posts shown in this colour on the maps: <strong>" : "Filtered by sector: <strong>") +
          esc(bannerSector) + "</strong> · " + P.plural(countedShown, "person", "people") + (extra ? " (plus " + extra + " not counted)" : "");
      }
    }

    // ---------- Drawer ----------
    const drawer = document.getElementById("pp-drawer");
    function stepLine(group) {
      const s = group[0];
      const placeNames = group.filter(x => x.mapped_place).map(x => {
        const pl = D.places.get(x.mapped_place), lab = MCT.placeLabel(pl, x);
        const note = pl.precision === "City" ? "" : " (" + (pl.precision === "Area (approximate)" ? "approximate area" : pl.precision.toLowerCase()) + ", drawn as an outline)";
        return '<span data-tooltip="As recorded: ' + esc(s.place) + '">' + esc(lab.full) + "</span>" + note;
      });
      const where = placeNames.length ? placeNames.join("; ") :
        '<span data-tooltip="Not drawn on any map.">' + esc(s.place) + " (not mappable)</span>";
      const when = s.dated ? years(s.start, s.end) + (s.end == null ? " (no end year)" : "") : "Undated";
      const what = [s.title, s.institution].filter(Boolean).map(esc).join(", ") || "—";
      // Swatch matching the Career Paths map (js/markers.js stepSwatch): circle, ring, star, diamond or dash.
      const tip = !group.some(x => x.mapped_place) ? "Not mappable: not drawn on any map."
        : s.post ? "Sectors: " + s.sectors.join("; ") + ". Colour = first sector by priority." : s.stage;
      const sw = '<span style="display:inline-block;vertical-align:-2px;margin-right:4px;line-height:0" data-tooltip="' + esc(tip) + '">' +
        MCT.cityMarkers.stepSwatch(group, s.post ? D.colours.get(s.colour_group) : MCT.STYLE.NEUTRAL_COLOUR, 12) + "</span>";
      return "<li>" + sw + "<strong>" + when + "</strong> · " + esc(s.stage) + "<br>" + what + "<br>" + where + "</li>";
    }
    function openDrawer(pid) {
      const r = byPid.get(pid); if (!r) return;
      const p = r.p;
      const st = (stepsBy.get(pid) || []).slice().sort((a, b) => a.step - b.step);
      const groups = [];
      st.forEach(s => { if (s.original) groups.push([s]); else groups[groups.length - 1].push(s); });
      const undated = groups.filter(g => !g[0].dated).length, unmapped = groups.filter(g => !g.some(x => x.mapped_place)).length;
      const dl = [
        ["Born", p.birth_year || "—"], ["Died", p.death_year || "—"], ["Gender", r.gender], ["Nationality", r.nationality],
        ["Medical degree", [p.medical_school, p.md_year, p.md_country].filter(Boolean).join(", ") || "—"],
        ["At Hopkins", years(p.hopkins_arrival, p.hopkins_departure)], ["Meyer period", p.meyer_period],
        ["APA grade", p.apa_grade || "—"], ["Countries worked in", p.countries_worked.join(", ") || NONE]
      ];
      document.getElementById("pp-drawer-body").innerHTML =
        "<h3>" + esc(p.name) + "</h3><div class=\"detail-sub\">" + esc(p.pid) + " · " + esc(p.meyer_period) + (p.counted ? "" : " · not counted") + "</div>" +
        (p.directory_only ? '<p class="drawer-subtitle"><strong>* Directory-only claimant:</strong> Hopkins training known only from this person&rsquo;s APA directory entries, not found in the Hopkins annual or superintendents&rsquo; reports, so there is no ladder data.</p>' : "") +
        '<p class="drawer-subtitle">' + P.plural(groups.length, "step") + " in the order of the Career Trajectory sheet" +
        (undated ? "; " + undated + " undated" : "") + (unmapped ? "; " + unmapped + " at places that cannot be mapped" : "") + ". " +
        '<a href="#paths/' + p.pid + '">Show on map</a> · <a href="#paths/' + p.pid + '" data-add-pid="' + p.pid + '">Add to comparison</a></p>' +
        "<dl>" + dl.map(([k, v]) => "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>").join("") + "</dl>" +
        '<div class="section-title">Trajectory</div><ul>' + groups.map(stepLine).join("") + "</ul>";
      drawer.classList.add("is-open"); drawer.setAttribute("aria-hidden", "false");
      document.querySelectorAll("#pp-table tbody tr").forEach(tr => tr.classList.toggle("is-selected", tr.dataset.pid === pid));
      history.replaceState(null, "", "#people/" + pid);
    }
    function closeDrawer() {
      if (!drawer.classList.contains("is-open")) return;
      drawer.classList.remove("is-open"); drawer.setAttribute("aria-hidden", "true");
      document.querySelectorAll("#pp-table tbody tr.is-selected").forEach(tr => tr.classList.remove("is-selected"));
      if (location.hash.startsWith("#people/")) history.replaceState(null, "", "#people");
    }
    MCT.closePeopleDrawer = closeDrawer;
    document.getElementById("pp-drawer-close").onclick = closeDrawer;
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });
    // "Add to comparison" (Alex, 2026-10-17): the people already on Career Paths plus this one (MCT.cpPids, kept by
    // js/career-map.js; up to 12 there). With no one there yet it opens this person alone, as "Show on map" does.
    drawer.addEventListener("click", e => {
      const add = e.target.closest("a[data-add-pid]");
      if (add) {
        e.preventDefault();
        const pids = (MCT.cpPids || []).filter(x => x !== add.dataset.addPid).concat([add.dataset.addPid]);
        closeDrawer(); location.hash = "#paths/" + pids.join(",");
        return;
      }
      if (e.target.closest('a[href^="#paths/"]')) closeDrawer();
    });

    // ---------- Wiring ----------
    FILTERS.forEach(f => document.getElementById("pf-list-" + f.key).addEventListener("click", e => {
      const b = e.target.closest(".row"); if (!b || b.disabled) return;
      const sel = state.sel[f.key], v = b.dataset.v;
      sel.has(v) ? sel.delete(v) : sel.add(v);
      state.banner = null; render();
    }));
    document.getElementById("pp-search").addEventListener("input", e => { state.q = e.target.value.trim().toLowerCase(); render(); });
    document.querySelectorAll("#pp-table th").forEach(th => th.addEventListener("click", () => {
      state.dir = state.sort === th.dataset.k ? -state.dir : 1; state.sort = th.dataset.k; render();
    }));
    document.querySelector("#pp-table tbody").addEventListener("click", e => { const tr = e.target.closest("tr[data-pid]"); if (tr) openDrawer(tr.dataset.pid); });
    const clearAll = () => { FILTERS.forEach(f => state.sel[f.key].clear()); state.banner = null; state.byColour = null; state.byPids = null; render(); };
    document.getElementById("pp-reset").onclick = clearAll;
    document.getElementById("pp-banner-close").onclick = clearAll;
    document.querySelectorAll("#pp-layout .section-head").forEach(h => h.addEventListener("click", () => {
      const s = h.parentElement; s.dataset.open = s.dataset.open === "true" ? "false" : "true";
    }));
    const lay = document.getElementById("pp-layout");
    let collapsed = false; try { collapsed = localStorage.getItem("mct.sidebar") === "1"; } catch (e) {}
    const setCollapsed = v => { lay.classList.toggle("sidebar-collapsed", v); try { localStorage.setItem("mct.sidebar", v ? "1" : "0"); } catch (e) {} };
    setCollapsed(collapsed);
    document.getElementById("pp-collapse").onclick = () => setCollapsed(true);
    document.getElementById("pp-expand").onclick = () => setCollapsed(false);

    // On every show: apply a drill-down from the Overview donut, or open the drawer named in the hash.
    MCT.onShow = MCT.onShow || {};
    MCT.onShow.people = () => {
      if (MCT.drill && MCT.drill.pids) {
        FILTERS.forEach(f => state.sel[f.key].clear());
        state.banner = null; state.byColour = null;
        state.byPids = { pids: new Set(MCT.drill.pids), label: MCT.drill.label };
        MCT.drill = null;
        render();
      }
      if (MCT.drill && MCT.drill.sector) {
        FILTERS.forEach(f => state.sel[f.key].clear());
        state.banner = null; state.byColour = null; state.byPids = null;
        if (MCT.drill.by === "colour") state.byColour = MCT.drill.sector;          // map colour (the donut)
        else { state.sel.sector.add(MCT.drill.sector); state.banner = MCT.drill.sector; }   // any listing (the bars)
        MCT.drill = null;
        render();
      }
      const pid = location.hash.split("/")[1];
      if (pid) openDrawer(pid);
    };
    render();
  }

  MCT.registerTab("people", init);
})(window);
