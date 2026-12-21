/* findings-aq.js: Report AQ (notable facts and profiles), outside the Findings tab: a records strip on Home and sixteen
   profile cards on People. Every figure comes from data/findings/AQ_records.json, written and checked by
   scripts/build_findings.py (most countries recomputed from the rev1127.17 master; founders = Report V's 57). */
(function (window) {
  "use strict";
  const MCT = window.MCT;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const link = p => p.pid ? '<a href="#paths/' + p.pid + '">' + esc(p.name) + "</a>" : esc(p.name);
  const A0 = 1900, A1 = 1990, at = y => Math.max(0, Math.min(100, 100 * (y - A0) / (A1 - A0)));

  function records(R) {
    const el = document.getElementById("aq-records");
    if (!el) return;
    el.innerHTML = R.tiles.map(t => '<div class="stat"><span class="stat-num">' + (t.value >= 1000 && t.value < 1900 ? t.value.toLocaleString("en-US") : t.value) +
      '</span><span class="stat-label">' + esc(t.label) + '</span><span class="stat-sub">' + esc(t.unit) + (t.people.length && t.unit ? ": " : "") +
      t.people.map(link).join(", ") + "</span></div>").join("");
  }

  function profiles(R) {
    const el = document.getElementById("aq-profiles");
    if (!el) return;
    const facts = q => [q.rank && q.rank !== "X" ? q.rank : null, q.positions != null ? q.positions + " positions" : null,
      q.institutions != null ? q.institutions + " institutions" : null, q.countries ? q.countries.split("; ").length + (q.countries.includes(";") ? " countries" : " country") : null,
      q.articles ? q.articles + " articles" : null, q.trainees ? q.trainees + (q.trainees === 1 ? " trainee" : " trainees") : null, q.founder ? "founder" : null,
      q.feet >= 1 ? Math.round(q.feet).toLocaleString("en-US") + " ft of papers" : null].filter(Boolean).join(" · ");
    el.innerHTML = R.profiles.map(q => {
      const life = q.birth ? '<span class="aq-life" style="left:' + at(q.birth) + "%;width:" + (at(q.death || 1990) - at(q.birth)) + '%"></span>' : "";
      const hop = q.arrive ? '<span class="aq-hop" style="left:' + at(q.arrive) + "%;width:" + Math.max(0.8, at((q.leave || q.arrive) + 1) - at(q.arrive)) + '%"></span>' : "";
      return '<div class="aq-card"><div class="aq-name"><a href="#paths/' + q.pid + '">' + esc(q.name.replace(/ X /, " ")) + "</a> <span class=\"aq-years\">" +
        (q.birth || "?") + "–" + (q.death || "") + "</span></div>" +
        '<div class="aq-bar" title="Life ' + (q.birth || "?") + "–" + (q.death || "") + "; at Hopkins " + (q.arrive || "?") + "–" + (q.leave || "?") + '">' + life + hop + "</div>" + '<div class="aq-axis"><span>1900</span><span>1945</span><span>1990</span></div>' +
        '<div class="aq-meta">' + esc(q.nationality) + (q.specialism && q.specialism !== "X" ? "; " + esc(q.specialism) : "") + "</div>" +
        '<div class="aq-facts">' + esc(facts(q)) + "</div></div>";
    }).join("");
  }

  const go = () => MCT.findingsGet("AQ_records.json").then(R => { records(R); profiles(R); })
    .catch(e => console.error("AQ:", e));
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})(window);
