/* second_generation.js — PART 189: the second-generation Meyer trainees of data/SECONDGEN_meyer_people.json (loaded by
   scripts/import_secondgen.py, which compares versions first; js/app.js reads it into MD.secondGenRelease), on the
   passports and in the person drawers. Release 1.1.0 was provisional; PART 200: from 1.2.1 every record's status is "final",
   and the labels follow the release (MD.secondGen.final()). The release's links (wikipedia_url, other_urls, with url_notes'
   evidence) are shown in the drawer section; a Wikipedia link the dashboard lacked reaches the passport only through the
   override layer and scripts/fetch_member_enrichment.py's person and date checks.

   The 2nd Generation Lineage cluster's members are the release's headline: true records whose Series I unit is listed in
   data/cluster_additions.json (clusters.g2_lineage); headline records kept out until checked are in held.g2_lineage. A
   member's passport shows its tier, the cohort member, the institution and the term, the training clause as read, "probable
   match" where the name matched by initials only, and is labelled provisional. Every one of the release's people gets a
   drawer section; the non-headline groups appear only there, under their dashboard_group, and are never counted as second
   generation. Cohort members are named through data/cohort_person_id_crosswalk.json: the release's cohort_pid is the
   cohort master database's Person_ID, not the roster's own number. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  // the release's tiers (its README)
  const TIERS = {
    A: "psychiatric training at Phipps or Johns Hopkins, 1942–1960 (Whitehorn's tenure; Kanner's child psychiatry included)",
    B: "trained at an institution or department while a cohort member was its head",
    "B-service": "the cohort member headed one service only",
    C: "the cohort member was deputy head, professor or clinical director",
    UNDATED: "trained at a cohort-led institution, but the directory prints no year for that training, so it cannot be placed in the cohort member's term",
    BOUNDARY: "trained at Phipps in Meyer's own years (1913–1941) but not in the cohort: a candidate for review of the cohort itself"
  };
  let byUnit = null;
  function index() {
    if (byUnit) return byUnit;
    byUnit = new Map();
    const rel = MD.secondGenRelease;
    ((rel && rel.records) || []).forEach(r => (r.meyer_finding_aid || []).forEach(u => byUnit.set(u.unit, r)));
    return byUnit;
  }
  const members = () => new Set(((MD.clusterAdditions || {}).g2_lineage || []).map(m => m.id));
  const heldOf = unit => ((MD.clusterAdditionsHeld || {}).g2_lineage || []).find(m => m.id === unit) || null;
  const cohortName = l => { const x = (MD.cohortPersonIds || {})[l.cohort_pid]; return (x && x.name) || l.cohort_member || ""; };
  const span = t => String(t || "").replace(/-/g, "–");
  const probable = r => /initials/i.test(r.name_match_level || "");
  const bestLinks = r => (r.second_generation_links || []).filter(l => l.tier === r.best_tier);
  // PART 200 — the release is final when every record says so (1.2.1); 1.1.0's were provisional
  const final = () => { const rs = (MD.secondGenRelease || {}).records || []; return rs.length > 0 && rs.every(r => r.status === "final"); };

  // which of the release's people a dashboard unit is, and how it shows: "member" (in the cluster), "held" (a headline record
  // kept out until checked) or "group" (a non-headline record: the drawer only, under its dashboard_group)
  function lookup(unit) {
    const r = index().get(unit);
    if (!r) return null;
    if (r.headline && members().has(unit)) return { r, status: "member" };
    if (r.headline) return { r, status: "held", held: heldOf(unit) };
    return { r, status: "group" };
  }

  // a member's passport lines: the lineage (always shown) and the training clause as read (kept if it fits)
  function passportLines(unit) {
    const x = lookup(unit);
    if (!x || x.status !== "member") return null;
    const r = x.r, l = bestLinks(r)[0] || (r.second_generation_links || [])[0];
    const lineage = ["Tier " + r.best_tier, l ? `trained under ${cohortName(l)}, ${l.institution}, ${span(l.cohort_term)}` : ""]
      .filter(Boolean).join(" · ") + (probable(r) ? " · probable match" : "");
    const ev = (r.training_evidence || []).find(e => String(e.training_clause_as_read || "").trim());
    return { lineage, training: ev ? `“${ev.training_clause_as_read.trim()}” (APA ${ev.directory})` : "" };
  }

  // the drawer's section, for every one of the release's people
  function drawerSection(unit) {
    const x = lookup(unit);
    if (!x) return null;
    const r = x.r, rel = MD.secondGenRelease || {};
    const body = MD.el("div", { class: "sg-drawer" });
    const p = (t, cls) => body.appendChild(MD.el("p", cls ? { class: cls, text: t } : { text: t }));
    if (x.status === "held")
      p("Held back from the 2nd Generation Lineage cluster until checked: " + (((x.held || {}).held_because) || []).join("; ") + ".", "sg-note");
    if (x.status === "group") p(`Not counted as second generation: ${r.dashboard_group}.`, "sg-note");
    p(`Tier ${r.best_tier}: ${TIERS[r.best_tier] || ""}.`);
    const links = (r.second_generation_links || []).filter(l => l.institution);
    if (links.length) {
      const ul = MD.el("ul", { class: "sg-links" });
      links.forEach(l => ul.appendChild(MD.el("li", { text: [l.cohort_member ? cohortName(l) : "", l.institution, span(l.cohort_term)]
        .filter(Boolean).join(", ") + ` (tier ${l.tier})` })));
      body.appendChild(ul);
    }
    (r.training_evidence || []).forEach(ev => {
      const t = String(ev.training_clause_as_read || "").trim();
      p(`Training, as read in the APA directory of ${ev.directory}, page ${ev.pdf_page}: ` + (t ? `“${t}”` : "no clause read in this release") + ".");
    });
    // PART 200 — 1.2.0 added a third level: surname and first name, unique in the finding aid and in each directory
    p("Name match: " + (probable(r) ? "probable (surname and initials agree)"
      : /unique/i.test(r.name_match_level || "") ? "surname and first name (no second name given; the name is unique in both sources)"
      : "surname, first name and second name or initial") +
      ((r.evidence_basis || []).length ? `. Evidence: ${r.evidence_basis.join(", ")}.` : "."));
    if (r.birth_year_flag) p("Birth year: " + r.birth_year_flag + ".");
    // PART 200 — the links the release found, with its evidence for them
    const found = [r.wikipedia_url, ...(r.other_urls || [])].filter(Boolean);
    if (found.length) {
      const box = MD.el("div", { class: "sg-links-found" });
      box.appendChild(MD.el("div", { class: "pd-h", text: "Links the release found" }));
      const ul = MD.el("ul", { class: "sg-links" });
      found.forEach(u => {
        const li = MD.el("li");
        li.appendChild(MD.el("a", { href: u, target: "_blank", rel: "noopener noreferrer", text: u === r.wikipedia_url ? "Wikipedia ↗" : u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") + " ↗" }));
        ul.appendChild(li);
      });
      box.appendChild(ul);
      if (r.url_notes) box.appendChild(MD.el("p", { class: "sg-note", text: "The release's evidence: " + r.url_notes }));
      body.appendChild(box);
    }
    p(final() ? `Release ${rel.version} (${rel.generated}), final.`
              : `Provisional: release ${rel.version} (${rel.generated}). The tier, the links and the training may change when the last page-image check is merged.`, "sg-note");
    const label = x.status === "group" ? r.dashboard_group.charAt(0).toUpperCase() + r.dashboard_group.slice(1)
      : x.status === "held" ? "Second generation, held back" : "Second generation";
    return { label: final() ? label : label + " · provisional", body };
  }

  MD.secondGen = { lookup, passportLines, drawerSection, tiers: TIERS, final };
})(window);
