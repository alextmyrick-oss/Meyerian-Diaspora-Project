/* passport_stamps.js — a stamp for each cluster a person belongs to (PART 170–182).

   18 original designs (no real seals or agency names), each its own shape and its own muted ink,
   so they are told apart without colour; each carries the cluster's name and an invented detail.
   All are ink stamps, as a rubber hand-stamp leaves them, the ink uneven across the impression: the
   mail and postage looks (perforations, a postmark's cancellation lines, a ticket's notched corners
   and dashed border, a stamp's denomination, "MAIL" and "POST") were redrawn in PART 174, and in
   PART 175 the last of them (Cultural Figures' scalloped edge, Phipps's frame within a frame and its
   corner ornaments, Most Communications' "MANY LETTERS").
   The Problematic Figures octagon carries the severity letter (A–E), its rules heavier at the
   higher tiers, in its tier's colours (PART 180, the researcher's pick (a) of the PART 179 variants):
   its rules in the tier pyramid's own colour (TIER_RING), its lettering, the letter included, in the
   same colour darkened only as far as 4.5:1 on the paper needs (TIER_LETTER). Every word on a stamp
   is at least MIN_TEXT (10) CSS px, with no glyph compression; the lettering carries a lighter ink
   texture than the borders, so no word breaks up.

   The ink is strong (PART 180, pick (2) of the PART 179 variants): every stamp fully opaque, a full
   impression (INK), its rules 1.4 times their drawn weight and a 0.55 px stroke round its letters.

   PART 185 adds two, for the clusters data/cluster_additions.json lists, the researcher's picks of the variants: Psychical
   Research a quatrefoil in Prussian blue, Heterodox Movements a cartouche (corners cut inward) in wine. Their inks are as
   dark as the others' and 8.8 and 7.4 from the nearest in use (CIEDE2000); the stamps are told apart by shape first.
   PART 256 adds Pre-Hopkins Staff & Trainees (the researcher's pick of the PART 255 variants): a stepped tablet in bottle
   green #0f4e28, 8.5 from the nearest ink in use (Most Extensively Documented's).

   Every stamp is an ink imprint pressed onto the passport (PART 176): ink multiplied into the paper
   beneath, which shows through; no label, slip, backing, fill or shadow. Every stamp prints in its own
   dark ink (PART 182: the pale and cream inks on photographs are gone).

   The passport photo (PART 182, the researcher's pick of the PART 181 variants, adjusted: layout D) is
   75% of the page's width, 338 × 433 (a passport photo's 0.78 aspect), centred, its foot at the top of
   a plain paper band, the bottom quarter of the right page; its credit sits in the margin above it
   (css/style.css). On the right page, stamps go only in that band: one may reach up over the photo's
   foot by its frame, up to CROSS (60) px, never by its lettering. The Problematic Figures lettering is
   darkened, stamp by stamp, as far as 4.5:1 against the paper actually beneath it needs (fitPfInk).

   Placement (place(), run by js/passport_wear.js once the card is laid out, before the wear marks):
     - no stamp covers any of the passport's text (fields, name, footer, photo credit);
     - no stamp crosses the spine (the centre fold);
     - no stamp on the right page above the paper band (CROSS px into it excepted), so none over the
       face, the neck or the collar;
     - no stamp's lettering on the photo or the blank portrait (4 px round it);
     - no two stamps overlap;
     - the Problematic Figures stamp lies on plain paper only, never on the photo or the blank
       portrait, in its tier's colours; where the full octagon (152 px) has no room, a compact one
       (110 px, "TIER" for "SEVERITY") goes instead (PART 178);
     - the larger stamps are placed first.
   Every position is tested (a 4 px step, against the blocked cells on a 2 px grid). The Problematic
   Figures stamp goes first; the first pass then scatters the others, slightly tilted, anywhere free,
   the larger first; if one is left over, the stamps claim the room in priority order (PART 172):
   Problematic Figures, then Phipps Staff & Trainees, then the rest, smallest first. Packed and scattered passes are compared stamp by stamp
   in that order, and the one placing the higher-priority stamps is kept. A stamp that still cannot
   be placed goes under the overflow rules (PART 187, the researcher's): it may sit on the photo or
   the blank portrait except its top quarter (the face), cross the spine (by its frame; its lettering
   keeps off the fold and the photo's corners, and where it lies on a photo must read 3:1 or better as
   seen, PART 188), overlap other stamps a little and touch the text's edges, but never cover any text;
   overlap and text clearance are measured by the stamps' drawn shapes, no overlap above 20% of the
   smaller shape, and the statistical clusters' stamps (Most Extensively Documented, Most
   Communications with Meyer) give way to the subject clusters' (PART 191); the least overlap is taken, and at
   least half of every stamp's lettering stays clear of the others (data-overflow on the stamp,
   data-stamps-overflow on the card). One that cannot go even so is left off, never forced: the card
   records it (data-stamps-unplaced, with the reason) and scripts/check_passports.py reports it. Placement is seeded by the person, so a person's
   stamps sit in the same places on every one of their passports. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  const MIN_TEXT = 10;
  const W = 900, H = 638, SPINE = 450, SPINE_CLEAR = 6;
  // PART 182: the right page's plain paper band, its bottom quarter (the photo's foot is its top, css/style.css), and the
  // right page above it, where no stamp goes: a stamp in the band may reach up over the photo's foot by CROSS px, its frame
  // only (its lettering stays on the paper; 60 px, layout D). It replaces the face zone (PART 176: the top half of the
  // right page)
  const BAND_TOP = H * 0.75, CROSS = 60;
  const FACE = [SPINE, 0, W, BAND_TOP - CROSS];
  // the Problematic Figures stamp's colours (PART 180): its rules in images/legends/tier_pyramid.svg's colour for the tier,
  // its lettering that colour darkened (sRGB scaled) only as far as 4.5:1 against paper at 0.8 of its base tone needs (the
  // darkest paper measured beside the stamp's lettering is 0.83); at full strength the B and C letters would read ~2.7:1
  const TIER_RING = { A: "#A62E35", B: "#C77D40", C: "#B88840", D: "#6A6660", E: "#4A6C89" };
  const TIER_LETTER = { A: "#a62e35", B: "#87552c", C: "#7b5b2b", D: "#66625c", E: "#476884" };
  // the ink (PART 180, strength (2) of the PART 179 variants): speck / press, the frame's ink texture (the speckle's and the
  // pressure's offset; live before was -0.42 / 0.18) · letter, the lettering's texture offset (was 0.15) · rules, × the
  // drawn weight · stroke, CSS px round each letter. The stamps print fully opaque (css/style.css .pw-cstamp)
  const INK = { speck: 0.15, press: 0.66, letter: 0.8, rules: 1.4, stroke: 0.55 };

  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const f1 = n => (Math.round(n * 10) / 10).toString();
  const svgUrl = s => 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) + '")';
  function hashSeed(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---- drawing helpers: coordinates centred on 0,0; text returned apart from the frame ----
  const FONT = "Courier New, Courier, monospace";
  // when COLLECT is set, T() and ring() note the box each piece of lettering takes (stamp-local CSS px, a little generous;
  // PART 182: a stamp's lettering is kept off the photo)
  let COLLECT = null;
  const advance = (text, s, ls) => [...text].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2000 && ch !== "·" ? s : 0.6 * s) + (ls || 0), 0);
  function T(text, y, size, opts) {
    opts = opts || {};
    if (COLLECT) {
      const s = Math.max(size, MIN_TEXT), w = advance(text, s, opts.ls), x = opts.x || 0;
      COLLECT.push([x - w / 2 - 1, y - 0.82 * s, x + w / 2 + 1, y + 0.25 * s]);
    }
    return `<text x="${opts.x || 0}" y="${y}" text-anchor="middle" font-family="${FONT}" font-size="${Math.max(size, MIN_TEXT)}"` +
           (opts.bold === false ? "" : ` font-weight="700"`) + (opts.ls ? ` letter-spacing="${opts.ls}"` : "") +
           ` fill="currentColor" stroke="none">${esc(text)}</text>`;
  }
  // text along the top (dir 1) or bottom (dir -1) of a circle of radius r, centred on the arc
  function ring(id, r, text, size, dir, ls) {
    if (COLLECT) {                                       // each letter's box round its place on the arc
      const sz = Math.max(size, MIN_TEXT), adv = 0.6 * sz + (ls || 1), n = [...text].length, rr = r + (dir > 0 ? 0.3 : -0.3) * sz, hs = 0.6 * sz;
      for (let i = 0; i < n; i++) {
        const dd = -n * adv / 2 + (i + 0.5) * adv, th = dir > 0 ? -Math.PI / 2 + dd / r : Math.PI / 2 - dd / r;
        COLLECT.push([Math.cos(th) * rr - hs, Math.sin(th) * rr - hs, Math.cos(th) * rr + hs, Math.sin(th) * rr + hs]);
      }
    }
    const d = dir > 0 ? `M ${f1(-r)} 0 A ${f1(r)} ${f1(r)} 0 0 1 ${f1(r)} 0` : `M ${f1(-r)} 0 A ${f1(r)} ${f1(r)} 0 0 0 ${f1(r)} 0`;
    return `<path id="${id}" d="${d}" fill="none" stroke="none"/><text font-family="${FONT}" font-size="${Math.max(size, MIN_TEXT)}" font-weight="700" letter-spacing="${ls || 1}" fill="currentColor" stroke="none">` +
           `<textPath href="#${id}" xlink:href="#${id}" startOffset="50%" text-anchor="middle">${esc(text)}</textPath></text>`;
  }
  const poly = (pts, sw) => `<polygon points="${pts.map(p => f1(p[0]) + "," + f1(p[1])).join(" ")}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linejoin="round"/>`;
  const circ = (r, sw) => `<circle r="${r}" fill="none" stroke="currentColor" stroke-width="${sw}"/>`;
  const line = (x0, y, x1, sw) => `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="currentColor" stroke-width="${sw || 0.9}"/>`;
  // a pointed oval (vesica): two arcs meeting at (±hw, 0), hh high above and below the axis
  function vesica(hw, hh, sw) {
    const R = (hw * hw + hh * hh) / (2 * hh);
    return `<path d="M ${-hw} 0 A ${f1(R)} ${f1(R)} 0 0 1 ${hw} 0 A ${f1(R)} ${f1(R)} 0 0 1 ${-hw} 0 Z" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linejoin="miter"/>`;
  }
  // PART 185: a quatrefoil, four half-circles on the sides of a square of half-side r (Psychical Research)
  const quatre = (r, sw) => `<path d="M ${-r} ${-r} A ${r} ${r} 0 0 1 ${r} ${-r} A ${r} ${r} 0 0 1 ${r} ${r} A ${r} ${r} 0 0 1 ${-r} ${r} A ${r} ${r} 0 0 1 ${-r} ${-r} Z" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linejoin="round"/>`;
  // PART 185: a cartouche, a box whose corners are cut by quarter-circles turned inward (Heterodox Movements)
  const cartouche = (hw, hh, k, sw) => `<path d="M ${-hw + k} ${-hh} L ${hw - k} ${-hh} A ${k} ${k} 0 0 0 ${hw} ${-hh + k} L ${hw} ${hh - k} A ${k} ${k} 0 0 0 ${hw - k} ${hh} L ${-hw + k} ${hh} A ${k} ${k} 0 0 0 ${-hw} ${hh - k} L ${-hw} ${-hh + k} A ${k} ${k} 0 0 0 ${-hw + k} ${-hh} Z" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linejoin="round"/>`;
  // PART 256: a stepped tablet, three steps rising to the top (Pre-Hopkins Staff & Trainees); k insets it
  const stepped = k => [[-94 + k, 60 - k], [94 - k, 60 - k], [94 - k, -18 + k], [62 - k, -18 + k], [62 - k, -39 + k], [31 - k, -39 + k],
                        [31 - k, -60 + k], [-31 + k, -60 + k], [-31 + k, -39 + k], [-62 + k, -39 + k], [-62 + k, -18 + k], [-94 + k, -18 + k]];
  const STAR = "★";

  // ---- the designs (18 in PART 170–182; Psychical Research and Heterodox Movements PART 185, 2nd Generation Lineage PART 189, Pre-Hopkins PART 256): w × h in CSS px (the stamp's natural size), its ink, frame and lettering ----
  // inks are muted and dark (relative luminance 0.04-0.06), so the lettering stands clear of worn paper
  const PF_STROKES = { A: [3.6, 1.7], B: [3.1, 1.5], C: [2.6, 1.3], D: [2.2, 1.1], E: [1.8, 0.9] };
  const oct = r => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos((i + 0.5) * Math.PI / 4) * r, Math.sin((i + 0.5) * Math.PI / 4) * r]);
  const hex = r => [0, 1, 2, 3, 4, 5].map(i => [Math.cos(i * Math.PI / 3) * r, Math.sin(i * Math.PI / 3) * r]);
  const DESIGNS = {
    nobel_laureates: { shape: "round, two rings, text on the rim", ink: "#54400e", w: 124, h: 124,
      frame: () => circ(59, 2.6) + circ(53.5, 0.9) + circ(33, 1.4),
      text: () => ring("nt", 41, "NOBEL LAUREATES", 11, 1, 1.2) + ring("nb", 45, "LAUREATE ROLL", 10, -1, 1.2) +
        T(STAR, -4, 14, { bold: false }) + T("PRIZE", 13, 12, { ls: 1 }) },
    phipps_cohort: { shape: "wide box, corners cut, one heavy border", ink: "#1f3f6b", w: 198, h: 112,
      frame: () => poly([[-82, -54], [82, -54], [97, -39], [97, 39], [82, 54], [-82, 54], [-97, 39], [-97, -39]], 3.4) + line(-60, 14, 60),
      text: () => T("PHIPPS STAFF", -14, 15, { ls: 1.5 }) + T("& TRAINEES", 6, 15, { ls: 1.5 }) + T("CLINIC ROLL · 1913", 32, 10, { bold: false }) },
    top_communications: { shape: "double ring with a sunburst of short rays", ink: "#3b3b3b", w: 144, h: 144,
      frame: () => circ(56, 2.6) + circ(50.5, 0.9) + Array.from({ length: 32 }, (_, i) => {
        const a = i / 32 * 2 * Math.PI, c = Math.cos(a), sn = Math.sin(a);
        return `<line x1="${f1(c * 60)}" y1="${f1(sn * 60)}" x2="${f1(c * 69)}" y2="${f1(sn * 69)}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`;
      }).join(""),
      text: () => ring("tt", 40, "MOST COMMUNICATIONS", 10, 1, 0.2) + ring("tb", 44, "WITH MEYER", 10, -1, 1) +
        T("CLOSE", -2, 12, { ls: 1 }) + T("CONTACT", 13, 12, { ls: 1 }) },
    scientific_luminaries: { shape: "hexagon", ink: "#224a43", w: 156, h: 134,
      frame: () => poly(hex(76), 3.2) + poly(hex(69), 0.9) + line(-44, 19, 44),
      text: () => T("✦", -30, 11, { bold: false }) + T("SCIENTIFIC", -8, 14, { ls: 1 }) + T("LUMINARIES", 10, 14, { ls: 1 }) + T("LABORATORY", 34, 10, { bold: false, ls: 0.5 }) },
    medical_luminaries: { shape: "round with a band across", ink: "#6e2828", w: 164, h: 128,
      frame: () => circ(62, 2.4) + circ(57, 0.8) + `<rect x="-80" y="-14" width="160" height="28" fill="none" stroke="currentColor" stroke-width="2"/>` +
        `<rect x="-76" y="-10" width="152" height="20" fill="none" stroke="currentColor" stroke-width="0.7"/>`,
      text: () => ring("mt", 48, "MEDICAL LUMINARIES", 10, 1, 0.3) + T("WARD & CLINIC", 4, 12, { ls: 0.6 }) + T("✦ ✦ ✦", 42, 10, { bold: false }) },
    mental_hygiene_movement: { shape: "oval", ink: "#354619", w: 186, h: 118,
      frame: () => `<ellipse rx="90" ry="56" fill="none" stroke="currentColor" stroke-width="2.4"/><ellipse rx="83" ry="49" fill="none" stroke="currentColor" stroke-width="0.8"/>` + line(-54, 15, 54),
      text: () => T("MENTAL HYGIENE", -11, 14, { ls: 1 }) + T("MOVEMENT", 7, 14, { ls: 2 }) + T("COMMITTEE FILE", 32, 10, { bold: false }) },
    progressive_reform: { shape: "ribbon banner with forked ends", ink: "#663510", w: 236, h: 66,
      frame: () => `<path d="M -116 -22 L -92 -22 L -92 28 L -116 28 L -105 3 Z M 116 -22 L 92 -22 L 92 28 L 116 28 L 105 3 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>` +
        `<rect x="-94" y="-31" width="188" height="53" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="-88" y="-25" width="176" height="41" fill="none" stroke="currentColor" stroke-width="0.8"/>`,
      text: () => T("PROGRESSIVE REFORM", -4, 14, { ls: 0.6 }) + T("SETTLEMENT HOUSE", 11, 10, { bold: false }) },
    refugee_scholars: { shape: "triangle", ink: "#4b3a6b", w: 200, h: 174,
      frame: () => poly([[0, -86], [98, 84], [-98, 84]], 2.5) + poly([[0, -72], [86, 76], [-86, 76]], 0.9),
      text: () => T(STAR, -22, 12, { bold: false }) + T("IMMIGRANT", 6, 12, { ls: 1 }) + T("& REFUGEE", 22, 12, { ls: 1 }) + T("SCHOLARS", 38, 12, { ls: 1 }) +
        T("TRANSIT VISA", 60, 10, { bold: false }) },
    apa_presidents: { shape: "shield", ink: "#263f63", w: 132, h: 154,
      frame: () => `<path d="M -62 -72 L 62 -72 L 62 6 C 62 42, 30 64, 0 76 C -30 64, -62 42, -62 6 Z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>` +
        `<path d="M -55 -65 L 55 -65 L 55 5 C 55 37, 27 57, 0 68 C -27 57, -55 37, -55 5 Z" fill="none" stroke="currentColor" stroke-width="0.9" stroke-linejoin="round"/>` + line(-36, 5, 36),
      text: () => T("APA", -28, 28, { ls: 2 }) + T("PRESIDENTS", -6, 13, { ls: 0.6 }) + T("THE CHAIR", 23, 10, { bold: false, ls: 1 }) + T(STAR, 45, 10, { bold: false }) },
    politicians: { shape: "capsule, rounded ends", ink: "#5a2a4a", w: 198, h: 94,
      frame: () => `<rect x="-96" y="-44" width="192" height="88" rx="44" fill="none" stroke="currentColor" stroke-width="2.8"/>` +
        `<rect x="-89" y="-37" width="178" height="74" rx="37" fill="none" stroke="currentColor" stroke-width="0.9"/>` + line(-60, 13.5, 60),
      text: () => T(STAR, -20, 10, { bold: false }) + T("POLITICIANS", 6, 17, { ls: 2 }) + T("ELECTED · APPOINTED", 27, 10, { bold: false }) },
    legal_scholars_judges: { shape: "arched tablet", ink: "#3f3a2e", w: 132, h: 160,
      frame: () => `<path d="M -62 78 L -62 -18 A 62 62 0 0 1 62 -18 L 62 78 Z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>` +
        `<path d="M -55 71 L -55 -18 A 55 55 0 0 1 55 -18 L 55 71 Z" fill="none" stroke="currentColor" stroke-width="0.9" stroke-linejoin="round"/>` + line(-40, 27, 40),
      text: () => T(STAR, -44, 12, { bold: false }) + T("LEGAL", -20, 15, { ls: 2 }) + T("SCHOLARS", -2, 13, { ls: 1 }) + T("& JUDGES", 15, 13, { ls: 1 }) +
        T("BENCH & BAR", 47, 10, { bold: false, ls: 0.5 }) },
    cultural_figures: { shape: "pointed oval", ink: "#6e2c47", w: 202, h: 118,
      frame: () => vesica(98, 56, 2.6) + vesica(88, 47, 0.9) + line(-40, 17, 40),
      text: () => T("✦", -26, 10, { bold: false }) + T("CULTURAL", -8, 14, { ls: 1 }) + T("FIGURES", 9, 14, { ls: 1.5 }) + T("ARTS & LETTERS", 32, 10, { bold: false }) },
    psychologists: { shape: "diamond", ink: "#184a54", w: 176, h: 176,
      frame: () => poly([[0, -86], [86, 0], [0, 86], [-86, 0]], 2.5) + poly([[0, -77], [77, 0], [0, 77], [-77, 0]], 0.9) + line(-46, 11, 46),
      text: () => T("✦", -26, 11, { bold: false }) + T("PSYCHOLOGISTS", 3, 13, { ls: 0.4 }) + T("MIND & CONDUCT", 28, 10, { bold: false }) },
    // PART 185 (the researcher's picks of the variants: shape (a), ink (2) for each)
    psychical_research: { shape: "quatrefoil", ink: "#0a4c6a", w: 158, h: 158,
      frame: () => quatre(37, 2.5) + quatre(31, 0.9),
      text: () => T("✦", -40, 11, { bold: false }) + T("PSYCHICAL", -12, 14, { ls: 1 }) + T("RESEARCH", 5, 14, { ls: 1.5 }) + T("SITTINGS", 25, 10, { bold: false, ls: 1 }) },
    heterodox_movements: { shape: "cartouche, corners cut inward", ink: "#70132e", w: 226, h: 122,
      frame: () => cartouche(108, 55, 16, 2.6) + cartouche(100, 47, 14, 0.9) + line(-58, 17, 58),
      text: () => T("HETERODOX", -12, 15, { ls: 1.5 }) + T("MOVEMENTS", 7, 15, { ls: 1.5 }) + T("TRACTS & PAMPHLETS", 37, 10, { bold: false }) },
    g2_lineage: { shape: "slanted box", ink: "#4f421c", w: 220, h: 86,
      frame: () => poly([[-86, -40], [108, -40], [86, 40], [-108, 40]], 2.5) + poly([[-79, -33], [99, -33], [79, 33], [-99, 33]], 0.9),
      text: () => T("2ND GENERATION", -10, 14, { ls: 0.8 }) + T("LINEAGE", 7, 14, { ls: 3 }) + T("LINE OF DESCENT", 24, 10, { bold: false }) },
    // PART 256 (the researcher's pick of the PART 255 variants: shape (a), ink (3))
    pre_hopkins: { shape: "stepped tablet", ink: "#0f4e28", w: 196, h: 128,
      frame: () => poly(stepped(0), 2.5) + poly(stepped(7), 0.9) + line(-58, 30, 58),
      text: () => T(STAR, -27, 12, { bold: false }) + T("PRE-HOPKINS", 2, 15, { ls: 1 }) + T("STAFF & TRAINEES", 21, 12, { ls: 0.4 }) +
        T("1893–1910", 48, 10, { bold: false, ls: 1 }) },
    problematic: { shape: "octagon, rules heavier by severity", ink: "#6a1a1a", w: 152, h: 152,
      frame: o => { const sw = PF_STROKES[o && o.severity] || [2.4, 1.0]; return poly(oct(74), sw[0]) + poly(oct(65), sw[1]); },
      text: o => { const k = o && o.severity;
        return T("PROBLEMATIC", -30, 12, { ls: 0.4 }) + T("FIGURE", -15, 12, { ls: 2 }) + (k ? T(k, 26, 36) : T("✦", 22, 24, { bold: false })) +
          T("SEVERITY", 46, 10, { bold: false, ls: 1 }); },
      // PART 178: a compact octagon (110 px) where the full one has no plain paper; "SEVERITY" will not fit at 10 px
      compact: { w: 110, h: 110,
        frame: o => { const sw = PF_STROKES[o && o.severity] || [2.4, 1.0]; return poly(oct(54), sw[0] * 0.85) + poly(oct(47), sw[1]); },
        text: o => { const k = o && o.severity;
          return T("PROBLEMATIC", -18, 10) + T("FIGURE", -6, 10, { ls: 1.5 }) + (k ? T(k, 24, 28) : T("✦", 20, 18, { bold: false })) +
            T("TIER", 38, 10, { bold: false, ls: 1 }); } } },
    top_significance: { shape: "rounded box ruled into three bands", ink: "#2a4a3a", w: 214, h: 126,
      frame: () => `<rect x="-104" y="-60" width="208" height="120" rx="9" fill="none" stroke="currentColor" stroke-width="2.8"/>` +
        line(-104, -32, 104, 1.4) + line(-104, 26, 104, 1.4),
      text: () => T("MOST EXTENSIVELY", -41, 12, { ls: 0.6 }) + T("DOCUMENTED", -6, 16, { ls: 1.4 }) + T("CORRESPONDENTS", 14, 12, { ls: 0.6 }) + T("ARCHIVE COPY", 47, 10, { bold: false, ls: 1 }) }
  };
  const ORDER = ["nobel_laureates", "phipps_cohort", "top_communications", "scientific_luminaries", "medical_luminaries", "mental_hygiene_movement",
                 "progressive_reform", "refugee_scholars", "apa_presidents", "politicians", "legal_scholars_judges", "cultural_figures",
                 "psychologists", "psychical_research", "heterodox_movements", "g2_lineage", "pre_hopkins", "problematic", "top_significance"];


  // one design as a standalone SVG: ink only (PART 176: no label, backing, fill or shadow). The frame inks firmly and
  // unevenly, a speckle over a slow variation in pressure, as a rubber hand-stamp leaves it (PART 174); the lettering keeps
  // a light texture, so no word breaks up. opts.letters === false leaves the lettering out; opts.mask draws only the
  // lettering, flat in that colour (both for scripts/check_passports.py, which measures the lettering's contrast on paper).
  function stampSvg(key, opts) {
    opts = opts || {};
    const D = DESIGNS[key] && opts.compact && DESIGNS[key].compact ? Object.assign({}, DESIGNS[key], DESIGNS[key].compact) : DESIGNS[key];
    if (!D) return null;
    const seed = (opts.seed == null ? 7 : opts.seed) % 997, w = D.w, h = D.h;
    // the Problematic Figures stamp in its tier's colours (PART 180), its rules in one and its lettering in the other
    const tier = key === "problematic" && !opts.mask && TIER_RING[opts.severity] ? opts.severity : null;
    const ink = tier ? TIER_RING[tier] : opts.ink || D.ink, letterInk = tier ? opts.letterInk || TIER_LETTER[tier] : ink;
    const head = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="${-w / 2} ${-h / 2} ${w} ${h}" color="${ink}">`;
    // the letters' stroke (bolder lettering, PART 180), in the mask too, so the check measures the letters as drawn
    if (opts.mask) return head + `<style>text{fill:${opts.mask};stroke:${opts.mask};stroke-width:${INK.stroke};stroke-linejoin:round}</style>${D.text(opts)}</svg>`;
    const K = INK;
    const frameInk = `<filter id="inkf" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.13" numOctaves="2" seed="${seed}" result="n"/>` +
      `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3.6 0 0 0 ${K.speck}" result="m"/>` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="2" seed="${(seed + 11) % 997}" result="p"/>` +
      `<feColorMatrix in="p" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.5 0 0 0 ${K.press}" result="pm"/>` +
      `<feComposite in="SourceGraphic" in2="m" operator="in" result="s"/><feComposite in="s" in2="pm" operator="in"/></filter>`;
    const letterFilter = `<filter id="inkt" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.13" numOctaves="2" seed="${seed}" result="n"/>` +
      `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 4 0 0 0 ${K.letter}" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`;
    // the rules at INK.rules times the weight each design draws them
    const frame = D.frame(opts).replace(/stroke-width="([\d.]+)"/g, (m, v) => `stroke-width="${f1(+v * INK.rules)}"`);
    return head + `<style>text{stroke:currentColor;stroke-width:${INK.stroke};stroke-linejoin:round}</style>` +
      `<defs>${frameInk}${letterFilter}</defs><g filter="url(#inkf)">${frame}</g>` +
      (opts.letters === false ? "" : `<g filter="url(#inkt)"${letterInk !== ink ? ` color="${letterInk}"` : ""}>${D.text(opts)}</g>`) + `</svg>`;
  }

  // ---- what the card leaves free: its text, and where the photo (or the blank portrait) is ----
  function readCard(sheet) {
    const base = sheet.getBoundingClientRect();
    if (!base.width) return null;
    const k = W / base.width, rel = r => [(r.left - base.left) * k, (r.top - base.top) * k, (r.right - base.left) * k, (r.bottom - base.top) * k];
    const text = [];
    const tw = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      if (!t.nodeValue.trim() || (t.parentElement && t.parentElement.closest(".passport-stamp"))) continue;
      range.selectNodeContents(t);
      for (const r of range.getClientRects()) if (r.width && r.height) text.push(rel(r));
    }
    sheet.querySelectorAll(".member-card-footer, .member-card-source-icons").forEach(e => text.push(rel(e.getBoundingClientRect())));
    const frame = sheet.querySelector(".passport-photo-frame"), img = frame && frame.querySelector(".passport-photo");
    const photo = frame ? rel((img && frame.classList.contains("low-res-inset") ? img : frame).getBoundingClientRect()) : null;
    const real = img && !frame.classList.contains("silhouette") ? { r: photo, img, lowRes: frame.classList.contains("low-res-inset") } : null;
    return { text, photo, real };
  }

  // PART 188: the photo as drawn, on the placement grid (one sample per 2 px cell; null where it is not): the img drawn as the
  // page draws it (object-fit cover at its object-position, or contain inside an inset's border and padding; its filter).
  // The photo has loaded by now (js/charts.js passes its load as the wear's `ready`, which runs before the stamps)
  function photoRgb(sheet, img) {
    if (!img || !img.complete || !img.naturalWidth) return null;
    try {
      const base = sheet.getBoundingClientRect(), r = img.getBoundingClientRect(), cs = getComputedStyle(img);
      const k = W / base.width, sc = img.offsetWidth ? r.width / img.offsetWidth : 1, n = v => (parseFloat(v) || 0) * sc * k;
      const x0 = (r.left - base.left) * k + n(cs.borderLeftWidth) + n(cs.paddingLeft), y0 = (r.top - base.top) * k + n(cs.borderTopWidth) + n(cs.paddingTop);
      const cw = r.width * k - n(cs.borderLeftWidth) - n(cs.paddingLeft) - n(cs.borderRightWidth) - n(cs.paddingRight);
      const ch = r.height * k - n(cs.borderTopWidth) - n(cs.paddingTop) - n(cs.borderBottomWidth) - n(cs.paddingBottom);
      const nw = img.naturalWidth, nh = img.naturalHeight, fit = cs.objectFit;
      const f = fit === "cover" ? Math.max(cw / nw, ch / nh) : fit === "contain" ? Math.min(cw / nw, ch / nh) : null;
      const dw = f ? nw * f : cw, dh = f ? nh * f : ch;
      const pos = (cs.objectPosition || "50% 50%").split(/\s+/).map(v => /%$/.test(v) ? parseFloat(v) / 100 : null);
      const dx = x0 + (cw - dw) * (pos[0] == null ? 0.5 : pos[0]), dy = y0 + (ch - dh) * (pos[1] == null ? 0.5 : pos[1]);
      const cv = document.createElement("canvas"); cv.width = GW; cv.height = GH;
      const g = cv.getContext("2d");
      g.beginPath(); g.rect(x0 / G, y0 / G, cw / G, ch / G); g.clip();
      if (cs.filter && cs.filter !== "none") g.filter = cs.filter;
      g.drawImage(img, dx / G, dy / G, dw / G, dh / G);
      return g.getImageData(0, 0, GW, GH).data;
    } catch (e) { return null; }
  }
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);

  // ---- placement: what is blocked, on a 2 px grid as summed-area tables, so every position is tested exactly ----
  const G = 2, GW = W / G, GH = Math.ceil(H / G), R = GW + 1;
  function table(mask) {
    const s = new Int32Array((GW + 1) * (GH + 1));
    for (let y = 0; y < GH; y++) { let row = 0; for (let x = 0; x < GW; x++) { row += mask[y * GW + x]; s[(y + 1) * (GW + 1) + x + 1] = s[y * (GW + 1) + x + 1] + row; } }
    return s;
  }
  // cells a box (CSS px) reaches, clamped to the sheet
  const cells = b => [Math.max(0, Math.floor(b[0] / G)), Math.max(0, Math.floor(b[1] / G)), Math.min(GW, Math.ceil(b[2] / G)), Math.min(GH, Math.ceil(b[3] / G))];
  const at = (t, c0, r0, c1, r1) => c1 <= c0 || r1 <= r0 ? 0 : t[r1 * R + c1] - t[r0 * R + c1] - t[r1 * R + c0] + t[r0 * R + c0];
  const sum = (t, c) => at(t, c[0], c[1], c[2], c[3]);
  function mark(mask, r, pad) { const c = cells([r[0] - pad, r[1] - pad, r[2] + pad, r[3] + pad]); for (let y = c[1]; y < c[3]; y++) mask.fill(1, y * GW + c[0], y * GW + c[2]); }
  // the fixed obstacles: the 12 px margin, the spine (a 6 px clearance each side of the fold), the right page above its paper
  // band (FACE), every text box padded 4 px
  function obstacles(free) {
    const m = new Uint8Array(GW * GH);
    [[0, 0, W, 12], [0, H - 12, W, H], [0, 0, 12, H], [W - 12, 0, W, H], [SPINE - SPINE_CLEAR, 0, SPINE + SPINE_CLEAR, H], FACE].forEach(r => mark(m, r, 0));
    free.text.forEach(r => mark(m, r, 4));
    return m;
  }
  // how much two boxes overlap (CSS px²)
  const area = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  // one stamp layer on the sheet: b is its place (centre, turn, compact), spec what stampSvg draws
  function addLayer(sheet, b, cls, spec) {
    const D = b.compact ? DESIGNS[b.key].compact : DESIGNS[b.key], el = document.createElement("span");
    el.className = cls;
    el.setAttribute("aria-hidden", "true");
    el.dataset.spec = JSON.stringify(spec);
    el.style.width = D.w + "px"; el.style.height = D.h + "px";
    el.style.left = f1(b.cx - D.w / 2) + "px"; el.style.top = f1(b.cy - D.h / 2) + "px";
    el.style.transform = `rotate(${f1(b.rot)}deg)`;
    el.style.backgroundImage = svgUrl(stampSvg(b.key, spec));
    sheet.appendChild(el);
    return el;
  }
  // each design's lettering boxes (PART 182: kept off the photo), and a stamp-local box turned with the stamp, as a sheet box
  const LBX = {};
  function letterBoxes(key, severity, compact) {
    const k = key + "|" + (severity || "") + (compact ? "|c" : "");
    if (!LBX[k]) {
      const D = compact && DESIGNS[key].compact ? DESIGNS[key].compact : DESIGNS[key];
      COLLECT = []; D.text({ severity }); LBX[k] = COLLECT; COLLECT = null;
    }
    return LBX[k];
  }
  function turned(b, cx, cy, rot, pad) {
    const co = Math.cos(rot * Math.PI / 180), si = Math.sin(rot * Math.PI / 180), xs = [], ys = [];
    [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].forEach(([x, y]) => { xs.push(cx + x * co - y * si); ys.push(cy + x * si + y * co); });
    return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
  }

  // ---- PART 191: each design's drawn shape. Its frame's closed parts (rings, outlines, banners, bands) filled and every
  // rule stroked at the width it prints (INK.rules): the stamp's silhouette, lettering inside it. The overflow pass measures
  // overlap and text clearance by it, not by the stamp's rectangular box; scripts/check_passports.py draws the same shape
  const SHAPE_PARTS = {};
  function shapeParts(key, compact) {
    const k = key + (compact ? "|c" : "");
    if (SHAPE_PARTS[k]) return SHAPE_PARTS[k];
    const D = compact && DESIGNS[key].compact ? Object.assign({}, DESIGNS[key], DESIGNS[key].compact) : DESIGNS[key];
    const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${D.frame({ severity: "C" })}</svg>`, "image/svg+xml");
    const num = (el, a) => parseFloat(el.getAttribute(a) || "0"), parts = [];
    [...doc.documentElement.children].forEach(el => {
      const t = el.tagName, p = new Path2D();
      let closed = true;
      if (t === "path") p.addPath(new Path2D(el.getAttribute("d")));
      else if (t === "polygon") {
        el.getAttribute("points").trim().split(/\s+/).map(q => q.split(",").map(Number)).forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]));
        p.closePath();
      } else if (t === "circle") p.arc(num(el, "cx"), num(el, "cy"), num(el, "r"), 0, 2 * Math.PI);
      else if (t === "ellipse") p.ellipse(num(el, "cx"), num(el, "cy"), num(el, "rx"), num(el, "ry"), 0, 0, 2 * Math.PI);
      else if (t === "rect") {
        const r = num(el, "rx");
        if (r) p.roundRect(num(el, "x"), num(el, "y"), num(el, "width"), num(el, "height"), r);
        else p.rect(num(el, "x"), num(el, "y"), num(el, "width"), num(el, "height"));
      } else if (t === "line") { p.moveTo(num(el, "x1"), num(el, "y1")); p.lineTo(num(el, "x2"), num(el, "y2")); closed = false; }
      else return;
      parts.push({ p, closed, sw: num(el, "stroke-width") * INK.rules });
    });
    return (SHAPE_PARTS[k] = { parts, w: D.w, h: D.h });
  }
  // a design's shape drawn in black on a 2D context whose origin is the stamp's centre (turned by the caller)
  function drawShape(g, key, compact) {
    g.fillStyle = g.strokeStyle = "#000"; g.lineJoin = "round"; g.lineCap = "round";
    shapeParts(key, compact).parts.forEach(q => { if (q.closed) g.fill(q.p); if (q.sw) { g.lineWidth = q.sw; g.stroke(q.p); } });
  }
  // the shape at a turn on the placement grid (a cell counts when the shape touches it): its cells, row runs and local
  // summed-area table; the grid's origin is the turned stamp's box corner, as place() lays boxes out
  const SHAPES = {};
  function shapeGrid(key, compact, rot) {
    const k = key + (compact ? "|c" : "") + "|" + rot;
    if (SHAPES[k]) return SHAPES[k];
    const S = shapeParts(key, compact), a = Math.abs(rot * Math.PI / 180);
    const bw = S.w * Math.cos(a) + S.h * Math.sin(a), bh = S.w * Math.sin(a) + S.h * Math.cos(a);
    const cw = Math.ceil(bw / G), ch = Math.ceil(bh / G);
    const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
    const g = cv.getContext("2d");
    g.setTransform(1 / G, 0, 0, 1 / G, bw / 2 / G, bh / 2 / G);
    g.rotate(rot * Math.PI / 180);
    drawShape(g, key, compact);
    const px = g.getImageData(0, 0, cw, ch).data, m = new Uint8Array(cw * ch), runs = [];
    let n = 0;
    for (let i = 0; i < cw * ch; i++) if (px[4 * i + 3] > 0) { m[i] = 1; n++; }
    for (let y = 0; y < ch; y++) {
      const r = [];
      for (let x = 0; x < cw;) { if (m[y * cw + x]) { const x0 = x; while (x < cw && m[y * cw + x]) x++; r.push(x0, x); } else x++; }
      runs.push(r);
    }
    const sat = new Int32Array((cw + 1) * (ch + 1));
    for (let y = 0; y < ch; y++) { let row = 0; for (let x = 0; x < cw; x++) { row += m[y * cw + x]; sat[(y + 1) * (cw + 1) + x + 1] = sat[y * (cw + 1) + x + 1] + row; } }
    return (SHAPES[k] = { cw, ch, m, runs, sat, n });
  }
  // cells of a sheet table T under a shape laid with its grid origin at cell (ox, oy)
  function underShape(T, S, ox, oy) {
    let n = 0;
    for (let y = 0; y < S.ch; y++) { const r = S.runs[y]; for (let i = 0; i < r.length; i += 2) n += at(T, ox + r[i], oy + y, ox + r[i + 1], oy + y + 1); }
    return n;
  }
  // cells of a shape (laid at ox, oy) inside a sheet cell rectangle c
  function shapeIn(S, ox, oy, c) {
    const c0 = Math.max(0, c[0] - ox), r0 = Math.max(0, c[1] - oy), c1 = Math.min(S.cw, c[2] - ox), r1 = Math.min(S.ch, c[3] - oy);
    if (c1 <= c0 || r1 <= r0) return 0;
    const w = S.cw + 1;
    return S.sat[r1 * w + c1] - S.sat[r0 * w + c1] - S.sat[r1 * w + c0] + S.sat[r0 * w + c0];
  }

  // the Problematic Figures stamp first, on plain paper (PART 178), then the rest, their lettering off the photo (PART 182)
  function place(sheet, unit, keys, severity) {
    const card = sheet.closest(".member-card");
    if (!keys || !keys.length) return true;
    const free = readCard(sheet);
    if (!free) return false;
    const rnd = mulberry32(hashSeed(String(unit) + "|stamps"));
    const PFK = "problematic";
    // the obstacles: the text, the spine, the face and the margins; for the Problematic Figures stamp, the photo or the
    // blank portrait too (plain paper only)
    const base = obstacles(free), forPF = base.slice();
    if (free.photo) mark(forPF, free.photo, 4);
    const inP = new Uint8Array(GW * GH);
    if (free.photo) mark(inP, free.photo, 0);
    const photoT = table(inP);
    // where a stamp's lettering may not go (PART 182): the photo or the blank portrait, 4 px round it
    const nearPhoto = new Uint8Array(GW * GH);
    if (free.photo) mark(nearPhoto, free.photo, 4);
    const nearT = table(nearPhoto);
    // every valid position of one design (or its compact form) at the given turns, on a 4 px step, with its cost; the
    // cheapest is kept. The cost is told how many cells of the photo the stamp covers. With paperLetters, none of the
    // stamp's lettering may touch the photo
    function spot(key, rots, blockedT, cost, compact, paperLetters) {
      const D = compact ? DESIGNS[key].compact : DESIGNS[key], lb = paperLetters && free.photo ? letterBoxes(key, severity, compact) : null;
      let best = null;
      rots.forEach(rot => {
        const a = Math.abs(rot * Math.PI / 180), bw = D.w * Math.cos(a) + D.h * Math.sin(a), bh = D.w * Math.sin(a) + D.h * Math.cos(a);
        const lt = lb ? lb.map(q => turned(q, 0, 0, rot, 2)) : null;
        for (let y0 = 12; y0 + bh <= H - 12; y0 += 4) for (let x0 = 12; x0 + bw <= W - 12; x0 += 4) {
          const c = cells([x0, y0, x0 + bw, y0 + bh]);
          if (sum(blockedT, c)) continue;
          const cx = x0 + bw / 2, cy = y0 + bh / 2;
          if (lt && lt.some(q => sum(nearT, cells([cx + q[0], cy + q[1], cx + q[2], cy + q[3]])))) continue;
          const box = [x0, y0, x0 + bw, y0 + bh], k = cost(box, rot, sum(photoT, c));
          if (!best || k < best.cost) best = { cx, cy, rot, box, cost: k };
        }
      });
      return best;
    }
    const byArea = ORDER.filter(k => keys.includes(k) && k !== PFK).sort((a, b) => DESIGNS[b].w * DESIGNS[b].h - DESIGNS[a].w * DESIGNS[a].h);
    const lead = keys.includes(PFK) ? [PFK] : [];
    // one pass: each stamp in turn at its cheapest free position, the stamps already placed blocking it (padded 3 px)
    function pass(order, rotsOf, cost) {
      const mO = base.slice(), mP = forPF.slice(), placed = [], unplaced = [];
      let tO = table(mO), tP = table(mP);
      order.forEach(key => {
        const rots = rotsOf(), cf = (box, rot, n) => cost(box, rot, n, key === PFK ? tP : tO);
        let b = spot(key, rots, key === PFK ? tP : tO, cf, false, key !== PFK);
        if (!b && key === PFK) { b = spot(key, rots, tP, cf, true); if (b) b.compact = true; }   // the compact one, on paper
        if (!b) { unplaced.push(key); return; }
        placed.push(Object.assign({ key }, b));
        mark(mO, b.box, 3); mark(mP, b.box, 3); tO = table(mO); tP = table(mP);
      });
      return { placed, unplaced };
    }
    const scatterCost = (box, rot, n) => n * G * G + Math.abs(rot) * 2 + rnd() * 40;
    const packCost = (bx, by) => (box, rot, n, t) =>
      -sum(t, cells([box[0] - 4, box[1] - 4, box[2] + 4, box[3] + 4])) + n * G * G / 400 + (bx * box[0] + by * box[1]) * 0.05 + rnd() * 2;
    // the Problematic Figures stamp first, then the scatter: a slight tilt, anywhere free at random, the larger stamps first
    let res = pass(lead.concat(byArea), () => [(rnd() - 0.5) * 16, 0], scatterCost);
    // when they do not all fit, the stamps claim the room in priority order (PART 172): Problematic Figures, then Phipps
    // Staff & Trainees, then the rest, smallest first. Passes in that order (packed square against the edges, the text
    // and each other, pushed towards each side in turn, or scattered) and in random orders (Problematic Figures still
    // first) are compared stamp by stamp in priority order: the pass that places the higher-priority stamp wins; a tie
    // keeps the earlier pass.
    if (res.unplaced.length) {
      const rank = k => (k === PFK ? 0 : k === "phipps_cohort" ? 1 : 2), sz = k => DESIGNS[k].w * DESIGNS[k].h;
      const all = lead.concat(byArea), prio = all.slice().sort((a, b) => rank(a) - rank(b) || sz(a) - sz(b));
      const score = r => prio.map(k => (r.placed.some(q => q.key === k) ? "1" : "0")).join("");
      const tries = [[prio, [0, 0]], [prio, [0, -1]], [prio, [0, 1]], [prio, [-1, 0]], [prio, [1, 0]], [prio, null]];
      for (let i = 0; i < 6; i++) tries.push([lead.concat(byArea.map(k => [rnd(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1])), [0, 0]]);
      let best = score(res);
      tries.forEach(([order, bias]) => {
        const r = bias ? pass(order, () => [0], packCost(bias[0], bias[1])) : pass(order, () => [(rnd() - 0.5) * 16, 0], scatterCost);
        const sc = score(r);
        if (sc > best) { res = r; best = sc; }
      });
      res.unplaced = prio.filter(k => res.unplaced.includes(k));
    }
    // PART 187 — overflow (the researcher's rules, 2026-10-13), only for a stamp the rules above leave off, which then still
    // apply to every other stamp. It may sit on the photo or the blank portrait but not on its top quarter (the face), cross
    // the spine, overlap other stamps a little, and touch the text's edges (the 4 px clearance waived): it never covers any
    // text. Of the positions left, the one with the least overlap is taken (overlapping the Problematic Figures stamp counts
    // three times), then the one with the least lettering on the photo, not across the spine, least turned; and at least half
    // of every stamp's lettering stays clear of the other stamps. One that cannot go even so is left off, as before.
    // A stamp may cross the spine by its frame only: the fold's crease and each page's ruled border beside it (about 15 px
    // from the fold) are dark, so its lettering keeps FOLD px from the fold (a letter beside either reads under 4.5:1).
    // PART 191 (the researcher's refinements, 2026-10-14): overlap and text clearance are measured by each stamp's drawn
    // shape, not its box (shapeGrid); no overlap may exceed 20% of the smaller stamp's shape, besides the lettering rule; and
    // in this pass the statistical clusters (Most Extensively Documented, Most Communications with Meyer) give way to the
    // subject clusters: a subject cluster's stamp is placed first.
    const overflow = [], FOLD = 24, STATISTICAL = new Set(["top_significance", "top_communications"]);
    if (res.unplaced.length) {
      // the fixed bounds, by the stamp's box: the 12 px margin and the photo's (or blank portrait's) top quarter
      const mX = new Uint8Array(GW * GH);
      [[0, 0, W, 12], [0, H - 12, W, H], [0, 0, 12, H], [W - 12, 0, W, H]].forEach(r => mark(mX, r, 0));
      mark(mX, free.photo ? [free.photo[0], free.photo[1], free.photo[2], free.photo[1] + (free.photo[3] - free.photo[1]) / 4] : FACE, 0);
      const tX = table(mX);
      // the text, by the stamp's shape: no part of the shape on a text box (its edge may be touched)
      const mT = new Uint8Array(GW * GH);
      free.text.forEach(r => mark(mT, r, 0));
      const tT = table(mT);
      // nor under the photo's paper corners (PART 183, js/passport_wear.js: 30 px, 22 on an inset portrait, set 3 px past the
      // photo's edges; the top two lie in its top quarter already), 2 px round them
      const ph = free.photo, cs = free.real ? (free.real.lowRes ? 22 : 30) : 0;
      const cornersX = cs ? [[ph[0] - 5, ph[3] - cs + 1, ph[0] - 1 + cs, ph[3] + 5], [ph[2] + 1 - cs, ph[3] - cs + 1, ph[2] + 5, ph[3] + 5]] : [];
      // PART 188 (the researcher's rule): overflow lettering on a photo must read 3:1 or better as seen. Each cell of the photo
      // is judged by the stamp's ink laid on it (multiplied, as the page lays it) against the photo there: "light" where that
      // reads 3.5:1 or better (a margin over 3:1). The least-overlap position is found as before (PART 187); if its lettering
      // lies on the photo and under half its photo cells are light, the stamp goes to the paper instead: the least-overlap
      // position with none of its lettering on the photo (a photo's light parts are mostly its faces, so they are not
      // sought out). A photo that cannot be read counts as dark. The blank silhouette, a mid-tone figure on light paper (ink
      // on it reads about 4.7:1), is not judged
      const rgb = free.real ? photoRgb(sheet, free.real.img) : null;
      const onP = new Uint8Array(GW * GH);
      if (free.real) mark(onP, free.real.r, 0);
      const onPT = table(onP), lightT = {};
      const lightOf = key => {
        if (lightT[key]) return lightT[key];
        const m = new Uint8Array(GW * GH), kk = [1, 3, 5].map(i => parseInt(DESIGNS[key].ink.slice(i, i + 2), 16) / 255);
        if (rgb) for (let i = 0; i < GW * GH; i++) {
          if (!onP[i] || rgb[4 * i + 3] < 128) continue;
          const c = [rgb[4 * i], rgb[4 * i + 1], rgb[4 * i + 2]];
          if ((lum(c) + 0.05) / (lum(c.map((v, j) => v * kk[j])) + 0.05) >= 3.5) m[i] = 1;
        }
        return (lightT[key] = table(m));
      };
      const lettersOf = (key, compact, cx, cy, rot) => letterBoxes(key, severity, compact).map(q => turned(q, cx, cy, rot, 0));
      // a stamp laid on the sheet: its shape, the shape's cells as a sheet table, its lettering's cells
      const lay = p => {
        const S = shapeGrid(p.key, !!p.compact, p.rot), ox = Math.round(p.box[0] / G), oy = Math.round(p.box[1] / G);
        const m = new Uint8Array(GW * GH);
        for (let y = 0; y < S.ch && oy + y < GH; y++) for (let x = 0; x < S.cw && ox + x < GW; x++) if (S.m[y * S.cw + x]) m[(oy + y) * GW + ox + x] = 1;
        return { p, S, T: table(m), letters: lettersOf(p.key, p.compact, p.cx, p.cy, p.rot).map(cells) };
      };
      const laid = res.placed.map(lay);
      const cellsN = c => Math.max(0, c[2] - c[0]) * Math.max(0, c[3] - c[1]);
      // the share of a stamp's lettering (its cells) under the other stamps' shapes and, if given, a shape being tried.
      // Placement keeps 55% of every stamp's lettering clear (the check counts the letters' own pixels and needs half)
      const coveredBy = (letters, others, S, ox, oy) => {
        let tot = 0, cov = 0;
        letters.forEach(c => { const a = cellsN(c); tot += a;
          cov += Math.min(a, others.reduce((n, o) => n + sum(o.T, c), 0) + (S ? shapeIn(S, ox, oy, c) : 0)); });
        return tot ? cov / tot : 0;
      };
      // one search: every position at five turns, the least overlap first; with paperOnly, none whose lettering touches the
      // photo (PART 188)
      const search = (key, paperOnly) => {
        const D = DESIGNS[key];
        let best = null;
        [0, -4, 4, -8, 8].forEach(rot => {
          const S = shapeGrid(key, false, rot);
          const a = Math.abs(rot * Math.PI / 180), bw = D.w * Math.cos(a) + D.h * Math.sin(a), bh = D.w * Math.sin(a) + D.h * Math.cos(a);
          for (let y0 = 12; y0 + bh <= H - 12; y0 += 4) for (let x0 = 12; x0 + bw <= W - 12; x0 += 4) {
            const box = [x0, y0, x0 + bw, y0 + bh];
            if (sum(tX, cells(box))) continue;
            const ox = x0 / G, oy = y0 / G;
            if (underShape(tT, S, ox, oy)) continue;                                      // no part of it on text
            // its overlap with each stamp laid, by shape (cells): none above 20% of the smaller of the two shapes
            let ov = 0, capped = false;
            for (const q of laid) {
              if (box[2] <= q.p.box[0] || box[0] >= q.p.box[2] || box[3] <= q.p.box[1] || box[1] >= q.p.box[3]) continue;
              const o = underShape(q.T, S, ox, oy);
              if (o > 0.2 * Math.min(S.n, q.S.n)) { capped = true; break; }
              ov += o * (q.p.key === PFK ? 3 : 1);
            }
            if (capped || (best && ov > best.ov)) continue;
            const cx = x0 + bw / 2, cy = y0 + bh / 2, mine = lettersOf(key, false, cx, cy, rot);
            if (mine.some(l => l[0] < SPINE + FOLD && l[2] > SPINE - FOLD)) continue;    // its lettering off the fold
            if (cornersX.some(q => mine.some(l => area(l, q) > 0))) continue;            // and off the photo's corners
            const nP = free.real ? mine.reduce((n, l) => n + sum(onPT, cells(l)), 0) : 0;
            if (paperOnly && nP) continue;
            if (ov && (coveredBy(mine.map(cells), laid) > 0.45 ||
                       laid.some(q => coveredBy(q.letters, laid.filter(o => o !== q), S, ox, oy) > 0.45))) continue;
            const k = (free.photo ? mine.reduce((n, l) => n + area(l, free.photo), 0) : 0) +
                      (box[0] < SPINE && box[2] > SPINE ? 300 : 0) + Math.abs(rot) * 4 + rnd() * 2;
            if (!best || ov < best.ov || k < best.k) best = { key, cx, cy, rot, box, ov, k, nP, mine, overflow: true };
          }
        });
        return best;
      };
      // PART 188: lettering on the photo reads 3:1 when half or more of its photo cells are light
      const legible = b => !b.nP || b.mine.reduce((n, l) => n + sum(lightOf(b.key), cells(l)), 0) >= b.nP / 2;
      // PART 191: the subject clusters' stamps first, the statistical clusters' after (the order otherwise as above)
      res.unplaced.slice().sort((a, b) => STATISTICAL.has(a) - STATISTICAL.has(b)).forEach(key => {
        let best = search(key, false);
        if (best && !legible(best)) { best = search(key, true); if (best) best.toPaper = true; }
        if (!best) return;
        delete best.mine;
        res.placed.push(best);
        laid.push(lay(best));
        res.unplaced = res.unplaced.filter(k => k !== key);
        overflow.push(key);
      });
    }
    // why each one left over could not go: room for it alone (its other stamps took it), or none at all
    const why = key => (key === PFK ? "no plain paper clear of the text, the spine and the photo (the left page or the band below the photo), even for the compact stamp"
      : spot(key, [0, 4, -4], table(base), () => 0, false, true) ? "room taken by its other stamps"
      : "no room on the paper (the left page round its text, or the band below the photo) with its lettering off the photo") +
      (key === PFK ? "" : ", nor under the overflow rules");
    const unplaced = res.unplaced.map(key => key + ":" + why(key));
    // the stamps, each in its own ink; which have lettering on the photo is recorded (none should: scripts/check_passports.py)
    const layer = (b, cls, spec) => addLayer(sheet, b, cls, spec);
    const letterOn = b => {
      if (!free.photo || b.key === PFK) return 0;
      const boxes = letterBoxes(b.key, severity, b.compact).map(q => turned(q, b.cx, b.cy, b.rot, 0));
      const tot = boxes.reduce((a, q) => a + area(q, q), 0), on = boxes.reduce((a, q) => a + area(q, free.photo), 0);
      return tot ? on / tot : 0;
    };
    const onPhoto = [], overflowOnPhoto = [];
    res.placed.forEach(b => {
      const seed = hashSeed(unit + b.key);
      const spec = { key: b.key, seed, severity, ink: b.key === PFK ? TIER_LETTER[severity] || DESIGNS[PFK].ink : undefined, compact: b.compact || undefined };
      const share = letterOn(b);
      if (share > 0) (b.overflow ? overflowOnPhoto : onPhoto).push(b.key + ":" + Math.round(100 * share));
      const el = layer(b, "passport-stamp pw-cstamp", spec);
      el.dataset.cluster = b.key; el.dataset.seed = String(seed); el.dataset.rot = f1(b.rot);
      if (b.overflow) el.dataset.overflow = "1";                          // PART 187: placed under the overflow rules
      if (b.toPaper) el.dataset.overflowPaper = "1";                      // PART 188: sent to the paper, its photo place illegible
      if (spec.ink) el.dataset.ink = spec.ink;
      if (b.compact) el.dataset.compact = "1";
    });
    // the Problematic Figures lettering, darkened as far as the paper beneath it needs (once the paper image is read)
    const pf = res.placed.find(b => b.key === PFK), pfEl = pf && sheet.querySelector('.passport-stamp[data-cluster="problematic"]');
    if (pfEl && card) {
      card.dataset.stampsInk = "pending";
      paperPixels(sheet).then(px => {
        const spec = JSON.parse(pfEl.dataset.spec), base = spec.ink;
        const ink = px ? fitPfInk(base, px, letterBoxes(PFK, severity, pf.compact).map(q => turned(q, pf.cx, pf.cy, pf.rot, 0))) : base;
        if (ink !== base) {
          spec.letterInk = spec.ink = ink;
          pfEl.dataset.spec = JSON.stringify(spec); pfEl.dataset.ink = ink;
          pfEl.style.backgroundImage = svgUrl(stampSvg(PFK, spec));
        }
        delete card.dataset.stampsInk;
      });
    }
    if (card) {
      card.dataset.stamps = String(res.placed.length);
      if (severity) card.dataset.stampSeverity = severity;
      if (unplaced.length) card.dataset.stampsUnplaced = unplaced.join("|"); else delete card.dataset.stampsUnplaced;
      card.dataset.stampsOnPhoto = onPhoto.join("|");                     // lettering on the photograph (key:% of it)
      card.dataset.stampsOverflow = overflow.join("|");                   // PART 187: the stamps placed under the overflow rules
      card.dataset.stampsOverflowOnPhoto = overflowOnPhoto.join("|");     // and their lettering on the photo, allowed (key:%)
      card.dataset.stampFace = FACE.map(f1).join(",");                    // the zone above the band (scripts/check_passports.py)
    }
    return true;
  }
  // PART 182: the paper actually beneath the stamps: js/passport_wear.js's paper image (the sheet, its yellowing and browned
  // edges; the wear's marks come after the stamps and keep clear of them), read once per card at the sheet's 900 × 638
  const PAPERS = new WeakMap();
  function paperPixels(sheet) {
    if (PAPERS.has(sheet)) return PAPERS.get(sheet);
    const el = sheet.querySelector(".pw-paper"), urls = el ? el.style.backgroundImage.match(/url\("[^"]+"\)/g) || [] : [];
    const src = urls.length ? urls[urls.length - 1].slice(5, -2) : null;
    const p = !src ? Promise.resolve(null) : new Promise(done => {
      const im = new Image();
      im.onload = () => {
        try { const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"); g.drawImage(im, 0, 0, W, H); done(g.getImageData(0, 0, W, H).data); }
        catch (e) { done(null); }
      };
      im.onerror = () => done(null);
      im.src = src;
    });
    PAPERS.set(sheet, p);
    return p;
  }
  // the tier's lettering ink, darkened (sRGB scaled) only as far as 4.5:1 (4.6, a little margin) against the darkest paper
  // within 2 px of the lettering needs, the ink multiplied into that paper as the page lays it
  function fitPfInk(base, px, boxes) {
    let dark = null, dl = 2;
    boxes.forEach(q => {
      for (let y = Math.max(0, Math.floor(q[1] - 2)); y < Math.min(H, Math.ceil(q[3] + 2)); y++)
        for (let x = Math.max(0, Math.floor(q[0] - 2)); x < Math.min(W, Math.ceil(q[2] + 2)); x++) {
          const i = 4 * (y * W + x), c = [px[i], px[i + 1], px[i + 2]], l = lum(c);
          if (l < dl) { dl = l; dark = c; }
        }
    });
    if (!dark) return base;
    const b = [1, 3, 5].map(i => parseInt(base.slice(i, i + 2), 16));
    for (let k = 1; k > 0; k -= 0.01) {
      const ink = b.map(v => Math.round(v * k)), laid = ink.map((v, j) => v * dark[j] / 255);
      if ((dl + 0.05) / (lum(laid) + 0.05) >= 4.6) return "#" + ink.map(v => v.toString(16).padStart(2, "0")).join("");
    }
    return "#000000";
  }
  // for scripts/check_passports.py: every stamp layer on a card again, without its lettering (resolves when drawn)
  function hideLetters(cardEl) {
    return Promise.all([...cardEl.querySelectorAll(".pw-cstamp")].map(el => {
      const spec = el.dataset.spec ? JSON.parse(el.dataset.spec) : { key: el.dataset.cluster, seed: +el.dataset.seed, severity: cardEl.dataset.stampSeverity || null };
      const url = svgUrl(stampSvg(spec.key, Object.assign({}, spec, { letters: false })));
      el.style.backgroundImage = url;
      const im = new Image(); im.src = url.slice(5, -2); return im.decode().catch(() => null);
    }));
  }

  MD.passportStamps = { MIN_TEXT, designs: DESIGNS, order: ORDER, stampSvg, place, face: FACE, hideLetters,
                        tierRing: TIER_RING, tierLetter: TIER_LETTER, pfInk: sev => TIER_LETTER[sev] || null, cross: CROSS,
                        drawShape };                                          // PART 191: for scripts/check_passports.py
})(window);
