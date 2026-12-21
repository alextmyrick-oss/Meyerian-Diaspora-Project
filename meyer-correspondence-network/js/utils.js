/* utils.js — shared helpers for parsing, formatting, and DOM work.
   Exposed on a global namespace `MD` so other tab modules can grab what
   they need without a build step. */
(function (window) {
  "use strict";

  const MD = window.MD = window.MD || {};

  // -------- Data palette ------------------------------------------------ //
  // Institution-type colours are NOT here. PART 122: the one source is
  // js/institution_types.js (MD.instTypes.colourFor / colours / types, with
  // NONE_COLOUR and OTHER_COLOUR); the hand-picked top 8, the Tableau
  // expansion and the 39-type map that lived here are removed.

  // Edge-type tiered palette. TRAINED_UNDER gets the most distinctive color
  // because mentorship is the dissertation's mechanism-of-diffusion claim.
  MD.EDGE_TYPE_STYLE = {
    // Primary (saturated)
    "TRAINED_UNDER":              { color: "#0e6b6b", width: 1.6, tier: "primary" },
    "CORRESPONDED_WITH":          { color: "#c87f3a", width: 1.0, tier: "primary" },
    "KEY_CONTACT_AT":             { color: "#5e4e8a", width: 1.3, tier: "primary" },
    // Secondary (muted)
    "INSTITUTIONALLY_AFFILIATED": { color: "#7a8a9a", width: 0.8, tier: "secondary" },
    "ORGANIZATIONALLY_CONNECTED": { color: "#8a8a6b", width: 0.8, tier: "secondary" },
    "CO_CORRESPONDED":            { color: "#a08080", width: 0.8, tier: "secondary" },
    "EDITORIAL_RELATIONSHIP":     { color: "#6b6b80", width: 0.8, tier: "secondary" },
    // Structural background
    "SUB_UNIT_OF":                { color: "#c0c0c0", width: 0.7, tier: "structural" }
  };
  MD.edgeStyle = function (etype) {
    return MD.EDGE_TYPE_STYLE[etype] ||
      { color: "#bbbbbb", width: 0.7, tier: "structural" };
  };

  MD.NODE_TYPE_FALLBACK_COLOR = {
    INDIVIDUAL: "#3a4a5a",
    INSTITUTION: "#9a958c"
  };

  MD.CANADIAN_COLOR = "#b3372e";
  MD.ACCENT = "#0e6b6b";

  // -------- ID helpers (v5: unit-based) ---------------------------------- //
  // v5 prosopography uses the Unit field as the canonical identifier:
  //   - Series I individual:   unit starts "I/"   (e.g. "I/3315")
  //   - Series II subject row: unit starts "II/"  (subject / topical folder)
  //   - Series III institution row: unit starts "III/"
  //   - Keycontact (inferred): KC_### IDs in the separate keycontacts JSON
  MD.isSeriesIIndividual = function (id) {
    return /^I\/\d+/.test(id);
  };
  MD.isSeriesIIRow = function (id) {
    return /^II\/\d+/.test(id);
  };
  MD.isSeriesIIIRow = function (id) {
    return /^III\/\d+/.test(id);
  };
  // Inferred = appears in the separate Keycontacts JSON. The check by unit
  // alone is not sufficient (Keycontacts are referenced to II/III units
  // but are themselves separate KC_### entities). This helper is kept for
  // API symmetry but the table code routes inferred rendering via the
  // Keycontacts data slice directly.
  MD.isInferredIndividual = function (id) {
    return typeof id === "string" && id.indexOf("KC_") === 0;
  };

  // PART 104 — key-contact names as displayed. Seven v5 keycontact names
  // carry the finding aid's subject annotation after the name ("H. Edmund
  // Bullis re research"). Every surface shows the name without it and sorts
  // on the cleaned surname; `subject` keeps the removed text so the
  // person's drawer can show it. The data file is not changed. A trailing
  // generational suffix (Jr/Sr/II/III/IV) or the cataloguer's "(?)" never
  // becomes the surname: the suffix is dropped from the name columns (as
  // before), the "(?)" stays attached to the surname ("Clarke (?)").
  MD.splitKeycontactName = function (raw) {
    const full = String(raw || "").trim();
    const m = full.match(/^(.+?)\s+re\s+(.+)$/);
    const name = m ? m[1].trim() : full;
    const parts = name.split(/\s+/);
    let mark = "";
    if (parts.length > 2 && parts[parts.length - 1] === "(?)") mark = " " + parts.pop();
    if (parts.length > 2 && /^(jr|sr|ii|iii|iv)\.?$/i.test(parts[parts.length - 1])) parts.pop();
    return {
      name,
      subject: m ? "re " + m[2].trim() : "",
      lastname: parts.length > 1 ? parts[parts.length - 1] + mark : name,
      firstname: parts.length > 1 ? parts.slice(0, -1).join(" ") : ""
    };
  };

  // The note shown beside any name that carries the cataloguer's "?"
  // (PART 78 wording; drawers and the Individuals CSV use it).
  MD.UNCERTAIN_NAME_NOTE = "The name is reproduced as it appears in the finding aid; " +
    "the question mark records the archivist's uncertainty about the reading.";
  // PART 147 — a note as shown to the reader, without the verification workflow's internal
  // tags. The v5 notes (hist_sig_note) interleave biographical prose with machine annotations:
  // leading labels ("[Phase 2a session-17 (WIKI_MENTION)]: ", "[PART 3.4 …]", "[Stage …]",
  // "[Session …]", "[CLEANUP …]", "[CORRECTION …]", "[Verification …]"), inline tokens
  // ("[cluster:…]", "[…_subcategory: …]", "[meyer_direct_role:…]", "[meyer_network_indirect:…]",
  // "[meyer_lineage_G2:…]", "[diaspora:…]", "[content-warning:…]", "[synthetic_row:…]",
  // "[latent]", "{DEEP_LINK}" …) and whole verification lines ("Phase 2-verify …",
  // "Yes — <name>", "confirmed via …", "archive_url upgraded", "slug-name match"). Display
  // only: the data keep every tag. Ordinary brackets ("[1849]", "[I/3604]") are left alone.
  const NOTE_LEAD = /^\[(?:Phase|PART|Stage|Session|CLEANUP|CORRECTION|Verification)\b[^\]]*\]:?\s*/i;
  const NOTE_TAG = new RegExp("\\[(?:cluster|meyer_[a-z_]+|diaspora|content[-_]warning|[a-z_]+_subcategory|synthetic_row|" +
    "meyer_lineage_G\\d|phipps_TB_clinic_not_meyer|latent)\\b[^\\]]*\\]" +
    "|\\[(?:Phase|PART|Stage|Session|CLEANUP|CORRECTION|Verification)\\b[^\\]]*\\]|\\[DEEP_LINK\\]|\\{DEEP_LINK\\}|\\(DEEP_LINK\\)", "gi");
  const NOTE_ADMIN_LINE = /^(Phase\s+[\d.]+[-\w]*\s|confirmed via\s|archive_url\s+upgraded|slug-name match|Yes\s*[—–-]\s)/i;
  MD.cleanInternalNote = function (raw) {
    if (!raw) return "";
    return String(raw).split(/\r?\n/).map(line => {
      const l = line.trim().replace(NOTE_LEAD, "").replace(NOTE_TAG, "").replace(/\s+/g, " ").replace(/^[\s;,]+|[\s;,]+$/g, "");
      return NOTE_ADMIN_LINE.test(l) ? "" : l;
    }).filter(Boolean).join(" ");
  };

  MD.isTraineeOnly = function () {
    // v5 has no separate "trainee-only" stratum; cohort identification
    // lives in the Phipps Candidate Inventory (loaded separately) and
    // surfaces in Stage C, not Stage A.
    return false;
  };
  MD.isMeyer = function () {
    // Meyer is the central figure; not represented as a v5 row.
    return false;
  };

  // Normalize the `series` cell into a user-facing label. The source CSV
  // uses internal codes (EXTRACTED, EXTRACTED_PARENT, EXTRACTED_S1,
  // TRAINEE_ONLY, CENTRAL) that read as artifacts to a viewer. Map them.
  MD.SERIES_LABELS = {
    "I":                "I",
    "II":               "II",
    "III":              "III",
    "EXTRACTED":        "In Institutions",
    "EXTRACTED_PARENT": "Extracted Parent",
    "EXTRACTED_S1":     "Extracted",
    "TRAINEE_ONLY":     "Trainee-only",
    "CENTRAL":          "Central"
  };
  MD.SERIES_DESCRIPTIONS = {
    "I":               "Series I — individual correspondent with a dedicated finding-aid folder.",
    "II":              "Series II — subject and topical folders.",
    "III":             "Series III — institutions and organizations.",
    "In Institutions": "Individuals in Institutions — no folder of their own; their Meyer correspondence was filed inside an institution's folder in Series II or III.",
    "Extracted Parent": "Extracted Parent — parent institution reconstructed from the affiliation pattern of its sub-units.",
    "Extracted":       "Extracted — institution reconstructed from Series I affiliation patterns rather than appearing as its own S2/S3 unit.",
    "Trainee-only":    "Trainee-only — Phipps Clinic trainee documented through the Cohort Master Sheets, with no Series I correspondence folder.",
    "Roster only":     "Roster only: on the Phipps cohort roster, with no correspondence in the finding aid.",
    // PART 88 — the pre-PART-88 "Extended" label renamed to "Co-named".
    "Co-named":        "Co-named Correspondent — recovered from a folder narrative (RTF enclosure block or multi-correspondent folder description) in the PART 4 re-parse (May 2026).",
    "Central":         "Central — Adolf Meyer himself."
  };
  MD.displaySeries = function (node) {
    if (!node) return "";
    // PART 83 — Keycontact rows render as "In Institutions" (previously
    // "Inferred"). Same underlying stratum (KC layer, s-inferred CSS
    // class); only the user-facing label changed. Internal data field
    // r.isInferred and code identifiers are unchanged.
    if (node.__isKeycontact) return "In Institutions";
    // PART 3.x spot-check-4 (2026-05-15): cohort-only Phipps Cohort/Roster
    // entries (figures present in the Cohort Master Sheet but absent from
    // v5 finding-aid correspondence). Rendered in Individuals tab with a
    // distinct series label.
    if (node.__isCohortOnly) return "Roster only";
    // PART 88 — the pre-PART-88 "Extended" stratum renamed to "Co-named
    // Correspondent" (badge form: "Co-named"). Same underlying stratum
    // (source_layer:"extended", .row-extended CSS row shading, .extended-
    // badge sub-pill); only the user-facing label changed.
    if (node.__isExtended) return "Co-named";
    return MD.SERIES_LABELS[node.series] || node.series || "";
  };

  // v5: individuals are Series I rows + Keycontacts. Series II/III are
  // subject / institutional rows and surface in the Institutions tab.
  MD.isPersonNode = function (n) {
    return n.node_type === "INDIVIDUAL" || n.__isKeycontact === true;
  };

  // Resolve any "II/123", "III/47", "I/843" code embedded in a freeform
  // string to the matching node's display_name. Codes that don't resolve
  // are left as-is. Used by the inferred-correspondent drawer to surface
  // institutional-context names rather than raw unit codes.
  MD.resolveUnitCodes = function (text, byId) {
    if (!text) return text;
    return text.replace(/\b([IVX]+)\/(\d+)\b/g, (m, ser, num) => {
      const node = byId.get(m);
      return node ? `${node.display_name} (${m})` : m;
    });
  };

  // -------- Parsing helpers ---------------------------------------------- //
  // PapaParse defaults give us strings; coerce here for the small set of
  // fields the dashboard treats as numeric.
  MD.toInt = function (v) {
    if (v === null || v === undefined || v === "") return null;
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : null;
  };
  MD.toFloat = function (v) {
    if (v === null || v === undefined || v === "") return null;
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  };
  MD.boolish = function (v) {
    if (v === true || v === false) return v;
    if (!v) return false;
    const s = String(v).trim().toLowerCase();
    return s === "yes" || s === "true" || s === "1" || s === "y";
  };

  // -------- DOM helpers --------------------------------------------------- //
  MD.el = function (tag, attrs, children) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        if (k === "class") e.className = attrs[k];
        else if (k === "html") e.innerHTML = attrs[k];
        else if (k === "text") e.textContent = attrs[k];
        else if (k === "data") {
          for (const dk in attrs[k]) e.dataset[dk] = attrs[k][dk];
        } else if (k.indexOf("on") === 0 && typeof attrs[k] === "function") {
          e.addEventListener(k.slice(2), attrs[k]);
        } else if (attrs[k] !== null && attrs[k] !== undefined) {
          e.setAttribute(k, attrs[k]);
        }
      }
    }
    if (children) {
      const arr = Array.isArray(children) ? children : [children];
      arr.forEach(c => {
        if (c == null) return;
        e.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
      });
    }
    return e;
  };

  MD.empty = function (node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  };

  // J-3 (D4) — the Individuals and Institutions tables are virtual: their rows are rebuilt as they scroll,
  // and moving focus (Tab) scrolls them. Run the rebuild, then put focus back on the same control of the
  // same row (rows carry aria-rowindex) if it was in the rows before, without scrolling again.
  const ROW_FOCUSABLE = 'button, a[href], [tabindex]:not([tabindex="-1"])';
  MD.vtRebuild = function (rowMount, rebuild) {
    const f = document.activeElement;
    let keep = null;
    if (f && f !== document.body && rowMount.contains(f)) {
      const row = f.closest("[aria-rowindex]");
      if (row) keep = { at: row.getAttribute("aria-rowindex"), i: Array.from(row.querySelectorAll(ROW_FOCUSABLE)).indexOf(f) };
    }
    rebuild();
    if (MD.makeTooltipsFocusable) MD.makeTooltipsFocusable(rowMount);
    if (keep) {
      const row = rowMount.querySelector('[aria-rowindex="' + keep.at + '"]');
      const t = row && row.querySelectorAll(ROW_FOCUSABLE)[Math.max(0, keep.i)];
      if (t) t.focus({ preventScroll: true });
    }
  };

  // -------- Formatting --------------------------------------------------- //
  MD.fmtInt = function (n) {
    if (n == null || !Number.isFinite(n)) return "—";
    return n.toLocaleString("en-US");
  };
  MD.fmtDateRange = function (start, end) {
    if (!start && !end) return "—";
    if (start && end && start === end) return start;
    return (start || "?") + "–" + (end || "?");
  };

  // -------- CSV download ------------------------------------------------- //
  // Convert a JS array-of-objects back to CSV; used by table "Download
  // filtered results" buttons. PapaParse provides Papa.unparse which we
  // delegate to since it handles quoting correctly.
  MD.downloadCSV = function (filename, rows) {
    const csv = window.Papa.unparse(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // -------- Detail drawer (shared across tabs) --------------------------- //
  // Single floating drawer on the right; tab modules call MD.openDrawer with
  // a {title, subtitle, sections: [{label, body}]} structure. Body can be
  // a DOM node or a string (treated as text).
  let drawerEl = null;
  function ensureDrawer() {
    if (drawerEl) return drawerEl;
    drawerEl = MD.el("aside", { class: "detail-drawer", role: "dialog", "aria-modal": "false", "aria-labelledby": "detail-drawer-title" });
    document.body.appendChild(drawerEl);
    return drawerEl;
  }
  // PART 268 — a person's Phipps stays as text ("1929–1931; 1948–1963"), with a first arrival given two ways where the
  // evidence differs ("1927 or 1928 – 1939": the researcher's ruling for Marshall, the standing both-dates rule)
  MD.phippsStaysText = function (stays, arrivalAlso) {
    return (stays || []).filter(s => s && (s[0] || s[1])).map(([a, b], i) => {
      const also = i === 0 && arrivalAlso && a && arrivalAlso !== a;
      const from = also ? [a, arrivalAlso].sort((x, y) => x - y).join(" or ") : (a || b);
      const to = b || a;
      return also ? from + " – " + to : String(from) === String(to) ? String(from) : from + "–" + to;
    }).join("; ");
  };

  // J-4 (D6) — the drawer stays non-modal. Opening it moves focus to its close button (a redraw of the
  // same drawer only keeps focus inside it); closing it returns focus to whatever opened it, when focus
  // was in the drawer. Closed, it is visibility: hidden after its slide (css/style.css), so out of the Tab order.
  let drawerOpener = null;
  MD.openDrawer = function (spec) {
    const d = ensureDrawer();
    const a = document.activeElement;
    const hadFocus = d.contains(a);
    if (!hadFocus && !spec.keepScroll) drawerOpener = a && a !== document.body ? a : null;
    MD.empty(d);
    // PART 197 — a drawer opens at its top, by any route (the one element kept the last drawer's scroll). spec.keepScroll:
    // the same drawer drawn again (the shared person drawer, once its folders have loaded) stays where the reader is.
    if (!spec.keepScroll) d.scrollTop = 0;
    const close = MD.el("button", {
      class: "close-btn", "aria-label": "Close detail panel",
      onclick: () => MD.closeDrawer()
    }, "×");
    d.appendChild(close);
    if (spec.title) d.appendChild(MD.el("h3", { id: "detail-drawer-title", text: spec.title }));
    if (spec.subtitle) d.appendChild(MD.el("p", { class: "detail-sub", text: spec.subtitle }));
    if (Array.isArray(spec.sections)) {
      spec.sections.forEach(s => {
        if (s.label) d.appendChild(MD.el("div", { class: "section-title", text: s.label }));
        if (s.body instanceof Node) d.appendChild(s.body);
        else if (typeof s.body === "string") d.appendChild(MD.el("p", { text: s.body }));
      });
    }
    d.classList.add("is-open");
    if (hadFocus || !spec.keepScroll) close.focus({ preventScroll: true });
  };
  MD.closeDrawer = function () {
    if (!drawerEl) return;
    const wasOpen = drawerEl.classList.contains("is-open");
    const hadFocus = drawerEl.contains(document.activeElement);
    drawerEl.classList.remove("is-open");
    if (wasOpen && hadFocus) {
      const o = drawerOpener;
      if (o && o.isConnected && o.getClientRects().length) o.focus({ preventScroll: true });
    }
  };
  // PART 153 — Escape closes the drawer; not while typing in a field, and not while a modal
  // overlay is open (Escape closes that first, e.g. the Clusters tab's "Choose a cluster")
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape" || e.defaultPrevented || !drawerEl || !drawerEl.classList.contains("is-open")) return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    if (document.querySelector("dialog[open]")) return;
    MD.closeDrawer();
  });

  // -------- Inline tooltip system --------------------------------------- //
  // Replaces native title="..." (which uses a slow OS-level tooltip with
  // a delay, and some browsers render the cursor as a "?" without showing
  // the actual text). Any element with `data-tooltip="..."` shows a
  // styled near-cursor tooltip on mouseenter. Initialize once at boot.
  let tooltipEl = null;
  let tooltipTarget = null;
  // J-9 (D9) — the tooltips work from the keyboard too. An element that carries one and cannot take focus
  // is given tabindex 0 (unless it says data-tooltip-focus="child": a control inside it takes focus);
  // focus shows the tooltip under the element and describes the focused control by it (aria-describedby);
  // Escape hides it. The tooltip is visibility: hidden while not shown (css/style.css).
  const TIP_FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";
  MD.makeTooltipsFocusable = function (root) {
    if (!root || !root.querySelectorAll) return;
    const list = Array.from(root.querySelectorAll("[data-tooltip]"));
    if (root.matches && root.matches("[data-tooltip]")) list.push(root);
    list.forEach(el => {
      if (!el.dataset.tooltip || el.getAttribute("data-tooltip-focus") === "child" || el.matches(TIP_FOCUSABLE)) return;
      el.setAttribute("tabindex", "0");
    });
  };
  const TIP_ID = "md-tooltip";
  function describe(el, on) {
    const ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter(x => x && x !== TIP_ID);
    if (on) ids.push(TIP_ID);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" ")); else el.removeAttribute("aria-describedby");
  }
  MD.initTooltip = function () {
    if (tooltipEl) return;
    tooltipEl = MD.el("div", { class: "md-tooltip", role: "tooltip", id: TIP_ID });
    document.body.appendChild(tooltipEl);

    MD.makeTooltipsFocusable(document.body);
    new MutationObserver(muts => muts.forEach(m => {
      if (m.type === "attributes") MD.makeTooltipsFocusable(m.target);
      else m.addedNodes.forEach(n => { if (n.nodeType === 1) MD.makeTooltipsFocusable(n); });
    })).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-tooltip"] });

    let focused = null;
    const hide = () => { tooltipTarget = null; tooltipEl.classList.remove("is-visible"); };
    document.addEventListener("focusin", e => {
      const tgt = e.target.closest && e.target.closest("[data-tooltip]");
      if (!tgt || !tgt.dataset.tooltip) return;
      tooltipTarget = tgt;
      tooltipEl.textContent = tgt.dataset.tooltip;
      tooltipEl.classList.add("is-visible");
      focused = e.target;
      describe(focused, true);
      const r = tgt.getBoundingClientRect();
      positionTooltip({ clientX: r.left - 14, clientY: r.bottom - 12 });
    });
    document.addEventListener("focusout", e => {
      if (!focused || e.target !== focused) return;
      describe(focused, false);
      if (tooltipTarget && tooltipTarget.contains(focused)) hide();
      focused = null;
    });
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape" || !tooltipEl.classList.contains("is-visible")) return;
      hide();
      e.preventDefault();   // this Escape only dismisses the tooltip (not an open drawer as well)
    }, true);               // capture: before the drawers' own Escape handlers

    document.addEventListener("mouseover", e => {
      const tgt = e.target.closest && e.target.closest("[data-tooltip]");
      if (!tgt || tgt === tooltipTarget) return;
      tooltipTarget = tgt;
      tooltipEl.textContent = tgt.dataset.tooltip || "";
      tooltipEl.classList.add("is-visible");
      positionTooltip(e);
    });
    document.addEventListener("mouseout", e => {
      const tgt = e.target.closest && e.target.closest("[data-tooltip]");
      if (!tgt) return;
      // Only hide if we're leaving for an element NOT inside the same target
      if (e.relatedTarget && tgt.contains(e.relatedTarget)) return;
      tooltipTarget = null;
      tooltipEl.classList.remove("is-visible");
    });
    document.addEventListener("mousemove", e => {
      if (!tooltipTarget) return;
      positionTooltip(e);
    });
    document.addEventListener("scroll", () => {
      if (tooltipTarget) {
        tooltipTarget = null;
        tooltipEl.classList.remove("is-visible");
      }
    }, true);
  };
  function positionTooltip(e) {
    if (!tooltipEl) return;
    const x = e.clientX + 14, y = e.clientY + 18;
    const tw = tooltipEl.offsetWidth, th = tooltipEl.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    tooltipEl.style.left = Math.min(x, vw - tw - 8) + "px";
    tooltipEl.style.top = Math.min(y, vh - th - 8) + "px";
  }

  // -------- Content (long-form copy) ----------------------------------- //
  // Tab explainers, series descriptions, and tooltip definitions live in
  // data/content.json so non-developers can edit copy without touching JS.
  // App.js fetches it at boot; modules read MD.content.<key>.
  MD.content = {
    tabExplainers: {},
    seriesDescriptions: {},
    tooltips: {}
  };

  // PART 81 — cluster_deferred reasons are stored as
  //   "<machine_key> (<researcher prose>)"
  // where machine_key is one of:
  //   biographical_identification_unconfirmed
  //   biographical_identification_unconfirmed_strict_ID
  //   biographical_identification_unconfirmed_via_context_inference
  // The drawer notes show the researcher prose only, so the note reads as
  // English rather than starting with a snake-case symbol. If the reason
  // doesn't match the expected shape, returned verbatim so nothing is lost.
  MD.humanizeDeferredReason = function (reason) {
    const s = String(reason || "").trim();
    const m = /^([a-z_A-Z]+)\s*\(([\s\S]+)\)\s*$/.exec(s);
    let body = m ? m[2] : s;
    body = body.trim();
    if (body && !/[.!?]$/.test(body)) body += ".";
    return body;
  };

  // Series-label CSS class lookup. Used to style each badge by stratum.
  MD.SERIES_CLASS = {
    "I":                "s-i",
    "II":               "s-ii",
    "III":              "s-iii",
    "In Institutions":  "s-inferred",   // PART 83 rename; CSS class kept
    // PART 88 — the "Co-named" primary badge has no distinctive
    // stratum class (matches the pre-PART-88 "Extended" behaviour: the
    // primary badge stays unstyled and the amber-rose .extended-badge
    // sub-pill carries the visual signal).
    "Trainee-only":     "s-trainee",
    "Extracted":        "s-extracted",
    "Extracted Parent": "s-extracted",
    "Central":          "s-central"
  };

  // -------- Lookups built once and cached -------------------------------- //
  // v5: no edges yet; "degree" is proxied by total_folders for individuals
  // and by affiliates_count + key_contacts_count for institutions. Network
  // graph (Stage C) will introduce a real edge model regenerated from v5.
  MD.buildIndex = function (rows) {
    const byId = new Map();
    rows.forEach(n => byId.set(n.unit || n.node_id, n));
    const totalDeg = new Map();
    rows.forEach(n => {
      const id = n.unit || n.node_id;
      totalDeg.set(id, Number(n.total_folders) || 0);
    });
    return { byId, totalDeg };
  };

})(window);
