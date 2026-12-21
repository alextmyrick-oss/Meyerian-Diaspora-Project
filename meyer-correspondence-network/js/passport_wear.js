/* passport_wear.js — the aged passport sheet (PART 166–167; researcher's pick: the heavy wear level).

   renderMemberCard (js/charts.js) hands every passport to MD.passportWear.dress(). The passport is
   900 × 638 (~1.41:1, a real open passport; css/style.css). dress() wraps its pages in a sheet masked
   to a frayed outline (so the card's drop shadow follows it) and draws the paper behind them, entirely
   in SVG and CSS (no image files): uneven, blotchy yellowing; darkened, frayed and nicked edges and
   rounded corners; a creased, shadowed centre fold; a faint engraved wave pattern (guilloche); a
   creased corner; old paper photo corners holding the photo's four corners (PART 183; they replaced two
   eyelets through it), and a faint stamp across the photo's corner. Once the card is laid out, the darker marks (foxing, ghost impressions of invented stamps,
   a guilloche rosette, a water tide-line) are placed only in the paper its text leaves free. The
   fields' inks are darkened in css/style.css so every line keeps at least 4.5:1 against the paper.

   Each card's wear is seeded by its record id, so it is the same every time and differs between
   people. The stamps' wording is invented: no real seals or agency names. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  const W = 900, H = 638;                     // the sheet, CSS px (the passport card)

  // fray: edge jitter (px) · nicks: small tears · corner: corner radius (px) · paper: base tone
  // yellow: one broad yellowed area · mottle: uneven yellowing · grain: paper fibre
  // edge / edgeW: edge darkening opacity / width · fox: foxing spots / their opacity
  // guil: guilloche opacity · ghosts: ghost stamps / their opacity (PART 180: halved, 0.17 to 0.085, so the cluster stamps
  // stand out) · fold: centre fold depth
  // tide: a water tide-line · dogear: a creased corner · rust: (PART 183: the eyelets are gone; kept so each card's wear
  // draws as before)
  // photoGhost: a stamp pressed across the photo's corner (PART 180: halved, 0.46 to 0.23)
  const BASE = { fray: 2.5, nicks: 9, corner: 11, paper: "#ecdcbb", yellow: 0.17, mottle: 0.165, grain: 0.07,
              edge: 0.62, edgeW: 22, edgeRough: 6, fox: 95, foxA: 0.46, guil: 0.11, ghosts: 4, ghostA: 0.085,
              fold: 0.34, tide: 1, dogear: 1, rust: 0.34, photoGhost: 0.23 };
  const SEED_TAG = "|heavy";                  // kept from the PART 166 variant, so each passport ages as it did there

  // ---- seeded randomness: the same card always ages the same way ----
  function hashSeed(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const f1 = n => (Math.round(n * 10) / 10).toString();
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const svgUrl = s => 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) + '")';

  // ---- the frayed outline: a rounded rectangle whose edge is pulled inwards unevenly ----
  function edgePath(rnd, P) {
    const per = 2 * (W + H), ph = [rnd() * 6.283, rnd() * 6.283, rnd() * 6.283];
    const nicks = [];
    for (let i = 0; i < P.nicks; i++) nicks.push({ s: rnd() * per, w: 3 + rnd() * 6, d: 0.8 + rnd() * (P.fray * 0.8 + 0.8) });
    const inset = s => {
      let d = P.fray * (0.45 + 0.22 * Math.sin(s * 0.023 + ph[0]) + 0.14 * Math.sin(s * 0.071 + ph[1]) + 0.08 * Math.sin(s * 0.19 + ph[2]))
            + P.fray * 0.45 * rnd();
      for (const n of nicks) { const u = Math.abs(s - n.s); if (u < n.w) d += n.d * (1 - u / n.w); }
      return Math.max(0, d);
    };
    const R = [0, 1, 2, 3].map(() => P.corner * (0.55 + 0.9 * rnd()));
    const pts = [];
    let s = 0;
    const line = (x0, y0, x1, y1, nx, ny) => {
      const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / 4));
      for (let i = 0; i < n; i++) {
        const t = i / n, d = inset(s + t * len);
        pts.push([x0 + (x1 - x0) * t + nx * d, y0 + (y1 - y0) * t + ny * d]);
      }
      s += len;
    };
    const arc = (cx, cy, r, a0, a1) => {
      const len = r * Math.abs(a1 - a0), n = Math.max(2, Math.round(len / 3));
      for (let i = 0; i < n; i++) {
        const a = a0 + (a1 - a0) * i / n, d = inset(s + len * i / n);
        pts.push([cx + Math.cos(a) * (r - d), cy + Math.sin(a) * (r - d)]);
      }
      s += len;
    };
    const P2 = Math.PI / 2;
    line(R[0], 0, W - R[1], 0, 0, 1);            arc(W - R[1], R[1], R[1], -P2, 0);
    line(W, R[1], W, H - R[2], -1, 0);           arc(W - R[2], H - R[2], R[2], 0, P2);
    line(W - R[2], H, R[3], H, 0, -1);           arc(R[3], H - R[3], R[3], P2, 2 * P2);
    line(0, H - R[3], 0, R[0], 1, 0);            arc(R[0], R[0], R[0], 2 * P2, 3 * P2);
    return "M" + pts.map(p => f1(p[0]) + " " + f1(p[1])).join("L") + "Z";
  }

  // ---- invented ghost stamps (no real seals or agency names) ----
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const INKS = ["92,58,128", "38,60,120", "150,48,40", "44,74,64"];
  const RINGS = ["OFFICE OF TRANSIT · No. 7 · ", "PORT REGISTRY · ENTRY · ", "VISÉ AU DÉPART · BUREAU 3 · ", "ARRIVALS · HALL B · "];
  function stamp(kind, x, y, rot, ink, op, rnd, k) {
    const date = (1 + Math.floor(rnd() * 28)) + " " + MONTHS[Math.floor(rnd() * 12)] + " " + (1894 + Math.floor(rnd() * 45));
    const no = 1000 + Math.floor(rnd() * 8999);
    const g = (body) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})" opacity="${op.toFixed(3)}" ` +
      `filter="url(#ink)" fill="none" stroke="rgb(${ink})" font-family="Courier New, Courier, monospace">${body}</g>`;
    const txt = (t, ty, size, extra) => `<text x="0" y="${ty}" text-anchor="middle" font-size="${size}" fill="rgb(${ink})" stroke="none"${extra || ""}>${esc(t)}</text>`;
    if (kind === 0) {                                          // round, ring text and a date
      const r = 44 + rnd() * 10, tr = r - 11, id = "rp" + k;
      return g(`<circle r="${f1(r)}" stroke-width="2.2"/><circle r="${f1(r - 4)}" stroke-width="0.8"/><circle r="${f1(r * 0.6)}" stroke-width="1.2"/>` +
        `<path id="${id}" d="M ${f1(-tr)} 0 a ${f1(tr)} ${f1(tr)} 0 1 1 ${f1(2 * tr)} 0 a ${f1(tr)} ${f1(tr)} 0 1 1 ${f1(-2 * tr)} 0" stroke="none"/>` +
        `<text font-size="8.5" letter-spacing="1.2" fill="rgb(${ink})" stroke="none"><textPath href="#${id}" xlink:href="#${id}">${esc(RINGS[Math.floor(rnd() * RINGS.length)].repeat(2))}</textPath></text>` +
        txt(date, 3, 9, ' font-weight="700"') + txt("✦", -11, 9));
    }
    if (kind === 1) {                                          // oblong, three lines
      return g(`<rect x="-78" y="-34" width="156" height="68" rx="3" stroke-width="2.4"/><rect x="-73" y="-29" width="146" height="58" rx="2" stroke-width="0.8"/>` +
        txt("EXAMINED", -10, 13, ' font-weight="700" letter-spacing="3"') + txt(date, 6, 11) + txt("No. " + no, 20, 9));
    }
    if (kind === 2) {                                          // oval
      return g(`<ellipse rx="62" ry="36" stroke-width="2"/><ellipse rx="56" ry="30" stroke-width="0.8"/>` +
        txt("TRANSIT", -4, 13, ' font-weight="700" letter-spacing="2.5"') + txt("VISA No " + no, 12, 9));
    }
    return g(`<path d="M 0 -50 L 52 36 L -52 36 Z" stroke-width="2.2" stroke-linejoin="round"/>` +        // triangle
      txt("DEPARTED", 4, 10.5, ' font-weight="700" letter-spacing="1.5"') + txt(date, 20, 9));
  }

  // ---- the sheet: paper, wear and print, drawn behind the pages' content ----
  function sheetSvg(seed, rnd, P, edgeD) {
    const o = [];
    o.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`);
    o.push("<defs>");
    o.push(`<filter id="mottle" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.0055 0.0085" numOctaves="3" seed="${seed % 997}"/>` +
           `<feColorMatrix type="matrix" values="0 0 0 0 0.60 0 0 0 0 0.44 0 0 0 0 0.16 ${(P.mottle * 2.6).toFixed(3)} 0 0 0 ${(-P.mottle * 0.85).toFixed(3)}"/></filter>`);
    o.push(`<filter id="grain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${(seed >>> 4) % 997}"/>` +
           `<feColorMatrix type="matrix" values="0 0 0 0 0.42 0 0 0 0 0.33 0 0 0 0 0.20 ${(P.grain * 3).toFixed(3)} 0 0 0 ${(-P.grain * 1.25).toFixed(3)}"/></filter>`);
    o.push(`<filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${f1(P.edgeW / 7.5)}"/></filter>`);
    o.push(`<filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="2" seed="${(seed >>> 8) % 997}" result="t"/>` +
           `<feDisplacementMap in="SourceGraphic" in2="t" scale="${P.edgeRough}" xChannelSelector="R" yChannelSelector="G"/></filter>`);
    o.push(`<filter id="ink" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.11" numOctaves="2" seed="${(seed >>> 12) % 997}" result="n"/>` +
           `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.4 0 0 0 -0.75" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`);
    o.push(`<filter id="blur2"><feGaussianBlur stdDeviation="0.6"/></filter>`);
    o.push(`<radialGradient id="corner"><stop offset="0" stop-color="rgb(110,74,30)" stop-opacity="1"/><stop offset="1" stop-color="rgb(110,74,30)" stop-opacity="0"/></radialGradient>`);
    o.push(`<radialGradient id="yellow"><stop offset="0" stop-color="rgb(196,150,62)" stop-opacity="1"/><stop offset="1" stop-color="rgb(196,150,62)" stop-opacity="0"/></radialGradient>`);
    // the centre fold: shadow either side of the crease, a bright ridge on it
    const fs = P.fold;
    o.push(`<linearGradient id="fold" x1="0" x2="1" y1="0" y2="0">` +
           `<stop offset="0" stop-color="rgb(90,60,24)" stop-opacity="0"/><stop offset="0.3" stop-color="rgb(90,60,24)" stop-opacity="${(fs * 0.35).toFixed(3)}"/>` +
           `<stop offset="0.46" stop-color="rgb(74,48,18)" stop-opacity="${Math.min(0.8, fs * 1.2).toFixed(3)}"/><stop offset="0.5" stop-color="rgb(58,38,14)" stop-opacity="${Math.min(0.85, fs * 1.75).toFixed(3)}"/>` +
           `<stop offset="0.53" stop-color="rgb(250,244,226)" stop-opacity="${Math.min(0.8, fs * 0.9).toFixed(3)}"/><stop offset="0.6" stop-color="rgb(90,60,24)" stop-opacity="${(fs * 0.55).toFixed(3)}"/>` +
           `<stop offset="1" stop-color="rgb(90,60,24)" stop-opacity="0"/></linearGradient>`);
    // each page darkens slightly towards the spine (the paper curves into the binding)
    o.push(`<linearGradient id="curveL" x1="0" x2="1"><stop offset="0.72" stop-color="rgb(120,86,40)" stop-opacity="0"/><stop offset="1" stop-color="rgb(120,86,40)" stop-opacity="${(fs * 0.35).toFixed(3)}"/></linearGradient>`);
    o.push(`<linearGradient id="curveR" x1="0" x2="1"><stop offset="0" stop-color="rgb(120,86,40)" stop-opacity="${(fs * 0.35).toFixed(3)}"/><stop offset="0.28" stop-color="rgb(120,86,40)" stop-opacity="0"/></linearGradient>`);
    // guilloche: two interfering wave trains repeated over the sheet
    o.push(`<pattern id="guil" width="96" height="14" patternUnits="userSpaceOnUse">` +
           `<path d="M0 7 C 12 1, 36 1, 48 7 S 84 13, 96 7" fill="none" stroke="rgb(58,98,92)" stroke-width="0.55"/>` +
           `<path d="M0 7 C 12 13, 36 13, 48 7 S 84 1, 96 7" fill="none" stroke="rgb(58,98,92)" stroke-width="0.4"/></pattern>`);
    o.push("</defs>");

    o.push(`<rect width="${W}" height="${H}" fill="${P.paper}"/>`);
    // one broad yellowed area, as from long exposure on one side
    const yx = rnd() < 0.5 ? rnd() * 160 : W - rnd() * 160, yy = rnd() * H;
    o.push(`<ellipse cx="${f1(yx)}" cy="${f1(yy)}" rx="${f1(380 + rnd() * 160)}" ry="${f1(300 + rnd() * 120)}" fill="url(#yellow)" opacity="${P.yellow.toFixed(3)}"/>`);
    o.push(`<rect width="${W}" height="${H}" filter="url(#mottle)"/>`);
    o.push(`<rect x="0" width="450" height="${H}" fill="url(#curveL)"/>`);
    o.push(`<rect x="450" width="450" height="${H}" fill="url(#curveR)"/>`);
    // guilloche: an engraved wave pattern behind everything
    o.push(`<rect width="${W}" height="${H}" fill="url(#guil)" opacity="${P.guil.toFixed(3)}"/>`);
    // darkened, worn edges and corners — kept to the margin band outside the printed frame's inner
    // rule (14 px in), which no text enters (text starts 20 px in)
    o.push(`<path d="${edgeD}" fill="none" stroke="rgb(116,80,32)" stroke-opacity="${P.edge.toFixed(3)}" stroke-width="${P.edgeW}" filter="url(#soft)"/>`);
    o.push(`<path d="${edgeD}" fill="none" stroke="rgb(92,62,24)" stroke-opacity="${(P.edge * 0.9).toFixed(3)}" stroke-width="2.4" filter="url(#rough)"/>`);
    [[0, 0], [W, 0], [W, H], [0, H]].forEach(([cx, cy]) => {
      const r = 22 + rnd() * 22;
      o.push(`<circle cx="${cx}" cy="${cy}" r="${f1(r)}" fill="url(#corner)" opacity="${(P.edge * (0.55 + 0.45 * rnd())).toFixed(3)}"/>`);
    });
    // the centre fold
    o.push(`<rect x="404" width="92" height="${H}" fill="url(#fold)"/>`);
    o.push(`<path d="M 449.6 0 L 449.6 ${H}" stroke="rgb(58,38,14)" stroke-opacity="${Math.min(1, fs * 1.1).toFixed(3)}" stroke-width="0.9" filter="url(#rough)"/>` +
           `<path d="M 451.4 0 L 451.4 ${H}" stroke="rgb(255,251,240)" stroke-opacity="${Math.min(0.7, fs * 1.1).toFixed(3)}" stroke-width="1.4" filter="url(#blur2)"/>`);
    // a creased corner (heavy)
    if (P.dogear) {
      const a = 46 + rnd() * 30, b = 40 + rnd() * 30;
      const lft = rnd() < 0.5;
      const x0 = lft ? 0 : W, sgn = lft ? 1 : -1;
      o.push(`<path d="M ${x0} ${f1(H - b)} L ${f1(x0 + sgn * a)} ${H}" stroke="rgb(80,54,20)" stroke-opacity="0.22" stroke-width="1.1" fill="none"/>` +
             `<path d="M ${x0} ${f1(H - b - 1.4)} L ${f1(x0 + sgn * (a + 1.4))} ${H}" stroke="rgb(255,251,240)" stroke-opacity="0.5" stroke-width="0.9" fill="none"/>`);
    }
    o.push(`<rect width="${W}" height="${H}" filter="url(#grain)"/>`);
    o.push("</svg>");
    return o.join("");
  }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }

  // ---- marks placed after layout, only in paper the text leaves free ----
  // Foxing, ghost stamps, the rosette and the tide-line are darker than the even wear, so they are
  // kept clear of every glyph, icon, rule and stamp on the card: each card is measured once it has a
  // size (its cluster may be hidden when it is built), and the marks go where nothing is printed.
  function freeAreas(sheet) {
    const base = sheet.getBoundingClientRect();
    if (!base.width) return null;
    const k = W / base.width;
    const rects = [], hidden = [];
    const add = (r, list) => { if (r.width && r.height) (list || rects).push([(r.left - base.left) * k, (r.top - base.top) * k, (r.right - base.left) * k, (r.bottom - base.top) * k]); };
    const tw = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      if (!t.nodeValue.trim()) continue;
      range.selectNodeContents(t);
      for (const r of range.getClientRects()) add(r);
    }
    sheet.querySelectorAll(".member-card-footer, .member-card-source-icons, .member-card-wiki-icon, .passport-stamp, .pw-photo-ghost, " +
      ".legend-card-figure text, .legend-card-figure polygon, .legend-card-figure circle, .legend-card-figure line, .legend-card-image").forEach(e => add(e.getBoundingClientRect()));
    sheet.querySelectorAll(".passport-photo-frame:not(.low-res-inset), .pw-photo-wrap, .passport-photo-frame.low-res-inset .passport-photo").forEach(e => add(e.getBoundingClientRect(), hidden));
    return { rects, hidden };
  }
  const near = (x, y, r, rects, pad) => rects.some(q => Math.hypot(Math.max(q[0] - x, 0, x - q[2]), Math.max(q[1] - y, 0, y - q[3])) < r + pad);
  const inside = (x, y, rects) => rects.some(q => x > q[0] && x < q[2] && y > q[1] && y < q[3]);

  function marksSvg(P, rnd, free) {
    const o = [`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs>` +
      `<filter id="ink" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.11" numOctaves="2" seed="${Math.floor(rnd() * 997)}" result="n"/>` +
      `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.4 0 0 0 -0.75" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>` +
      `<filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="2" seed="${Math.floor(rnd() * 997)}" result="t"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="t" scale="4" xChannelSelector="R" yChannelSelector="G"/></filter>` +
      `<radialGradient id="fox"><stop offset="0" stop-color="rgb(112,70,28)" stop-opacity="1"/><stop offset="0.5" stop-color="rgb(128,84,36)" stop-opacity="0.5"/><stop offset="1" stop-color="rgb(140,96,44)" stop-opacity="0"/></radialGradient></defs>`];
    const T = free.rects, Hd = free.hidden;
    const fits = (x, y, r, pad) => !near(x, y, r, T, pad);
    const pick = (tries, gen, r, pad) => { for (let i = 0; i < tries; i++) { const [x, y] = gen(); if (fits(x, y, r, pad) && !inside(x, y, Hd)) return [x, y]; } return null; };
    // the rosette, in the left page's largest empty stretch
    {
      const Rr = 58 + rnd() * 8, rr = 17 + Math.floor(rnd() * 4), dd = 44 + rnd() * 8, ext = Rr - rr + dd;
      const at = pick(60, () => [70 + rnd() * 310, 120 + rnd() * 440], ext, 4);
      if (at) {
        const pts = [], turns = rr / gcd(Math.round(Rr), rr), steps = Math.min(900, Math.round(turns * 120));
        for (let i = 0; i <= steps; i++) {
          const t = i / steps * turns * 2 * Math.PI;
          pts.push(f1(at[0] + (Rr - rr) * Math.cos(t) + dd * Math.cos((Rr - rr) / rr * t)) + " " + f1(at[1] + (Rr - rr) * Math.sin(t) - dd * Math.sin((Rr - rr) / rr * t)));
        }
        o.push(`<path d="M${pts.join("L")}" fill="none" stroke="rgb(58,98,92)" stroke-width="0.5" opacity="${(P.guil * 0.95).toFixed(3)}"/>`);
      }
    }
    // ghost stamps: across the fold, on the left page, or pressed half off the right page's margin
    const RAD = [56, 86, 64, 58];
    const where = [
      () => [430 + rnd() * 40, 60 + rnd() * 520],                     // across the fold
      () => [70 + rnd() * 310, 90 + rnd() * 480],                     // left page
      () => rnd() < 0.5 ? [870 + rnd() * 40, 60 + rnd() * 500] : [480 + rnd() * 380, -10 + rnd() * 26]   // right page margin
    ];
    for (let i = 0; i < P.ghosts; i++) {
      const kind = Math.floor(rnd() * 4);
      const at = pick(50, where[i === 0 ? 0 : i % 2 ? 1 : 2], RAD[kind], 3) || pick(50, where[2], RAD[kind], 3);
      if (at) o.push(stamp(kind, at[0], at[1], -28 + rnd() * 56, INKS[Math.floor(rnd() * INKS.length)], P.ghostA * (0.75 + 0.25 * rnd()), rnd, i));
    }
    // a tide-line (heavy), low on the left page or at a corner
    if (P.tide) {
      const rx = 60 + rnd() * 40, ry = 44 + rnd() * 26;
      const at = pick(60, () => rnd() < 0.5 ? [20 + rnd() * 120, 470 + rnd() * 160] : [rnd() * 60, rnd() * 640], Math.max(rx, ry) + 4, 3);
      if (at) o.push(`<ellipse cx="${f1(at[0])}" cy="${f1(at[1])}" rx="${f1(rx)}" ry="${f1(ry)}" fill="rgb(196,160,96)" fill-opacity="0.07" stroke="rgb(150,108,48)" stroke-opacity="0.22" stroke-width="2.2" filter="url(#rough)" transform="rotate(${f1(-20 + rnd() * 40)} ${f1(at[0])} ${f1(at[1])})"/>`);
    }
    // foxing: specks and spots, thicker towards the edges and the fold, never on the text
    for (let i = 0; i < P.fox; i++) {
      const big = rnd() < 0.2;
      const r = big ? 3 + rnd() * 5.5 : 0.7 + rnd() * 2.4;
      const gen = () => {
        const u = rnd();
        if (u < 0.3) return [rnd() < 0.5 ? rnd() * 36 : W - rnd() * 36, rnd() * H];
        if (u < 0.5) return [rnd() * W, rnd() < 0.5 ? rnd() * 30 : H - rnd() * 22];
        if (u < 0.62) return [430 + rnd() * 40, rnd() * H];
        return [rnd() * 450, rnd() * H];
      };
      const at = pick(25, gen, r, 3);
      if (!at) continue;
      const a = Math.min(0.9, P.foxA * (0.65 + 0.7 * rnd()) * (big ? 0.9 : 1.15));
      o.push(`<circle cx="${f1(at[0])}" cy="${f1(at[1])}" r="${f1(r)}" fill="url(#fox)" opacity="${a.toFixed(3)}"/>`);
      if (big && rnd() < 0.6) {
        for (let j = 0; j < 3; j++) {
          const x = at[0] + (rnd() - 0.5) * 18, y = at[1] + (rnd() - 0.5) * 18, rs = 0.6 + rnd() * 1.2;
          if (fits(x, y, rs, 3)) o.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rs)}" fill="url(#fox)" opacity="${(a * 0.8).toFixed(3)}"/>`);
        }
      }
    }
    o.push("</svg>");
    return o.join("");
  }

  function addMarks(cardEl, sheet, paper, P, seed, paperUrl) {
    if (cardEl.hasAttribute("data-pw-marks")) return true;
    const free = freeAreas(sheet);
    if (!free) return false;
    paper.style.backgroundImage = svgUrl(marksSvg(P, mulberry32(seed ^ 0x9E3779B9), free)) + ", " + paperUrl;
    cardEl.setAttribute("data-pw-marks", "1");
    return true;
  }

  // PART 183: an old paper photo corner, a small right-angled pocket over one of the photo's corners and a little past its
  // edges (css/style.css): paper a little darker than the page, lighter towards its long edge, that edge slightly worn and
  // nicked, with a darker line and a pale highlight inside it, its folded outer edges faintly ruled, and a light grain. Drawn as the top-left corner (in a 40 × 40 box) and turned for the others in the SVG, so
  // the shadow the CSS casts falls the same way (down and right) on all four
  function cornerSvg(pos, r) {
    const L = 40, pts = [];
    for (let i = 0; i <= 8; i++) {                 // the long edge, from (L, 0) to (0, L), a little uneven
      const t = i / 8, j = i === 0 || i === 8 ? 0 : (r() - 0.5) * 1.6;
      pts.push([L * (1 - t) + j * 0.7, L * t + j * 0.7]);
    }
    const nick = 2 + Math.floor(r() * 5), nk = pts[nick];   // one small nick in the worn edge
    pts.splice(nick, 1, [nk[0] - 1.6, nk[1] - 1.6]);
    const edge = pts.map(p => f1(p[0]) + "," + f1(p[1])).join(" ");
    const tf = { tl: "", tr: `translate(${L} 0) scale(-1 1)`, bl: `translate(0 ${L}) scale(1 -1)`, br: `translate(${L} ${L}) scale(-1 -1)` }[pos];
    const g = Math.floor(r() * 997);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${L}"><defs>` +
      `<linearGradient id="cf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4a979"/><stop offset="0.7" stop-color="#d0b98d"/><stop offset="1" stop-color="#dbc69c"/></linearGradient>` +
      `<filter id="cg" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${g}" result="n"/>` +
      `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0.42 0 0 0 0 0.32 0 0 0 0 0.18 0 0 0 0.16 0" result="s"/><feComposite in="s" in2="SourceGraphic" operator="in" result="t"/>` +
      `<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="t"/></feMerge></filter></defs>` +
      `<g transform="${tf}"><polygon points="0,0 ${edge}" fill="url(#cf)" filter="url(#cg)"/>` +
      `<polyline points="0,${L} 0,0 ${L},0" fill="none" stroke="#9c8156" stroke-width="1" stroke-opacity="0.6"/>` +   // the pocket's folded outer edges
      `<polyline points="${edge}" fill="none" stroke="#8f7449" stroke-width="0.9" stroke-opacity="0.85" stroke-linejoin="round"/>` +
      `<polyline points="${pts.map(p => f1(p[0] - 1.3) + "," + f1(p[1] - 1.3)).join(" ")}" fill="none" stroke="#f1e5c8" stroke-width="0.7" stroke-opacity="0.55"/></g></svg>`;
  }

  function photoGhostSvg(rnd, P) {
    const ink = INKS[Math.floor(rnd() * 2)];
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="-70 -70 140 140"><defs>` +
      `<filter id="ink" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.11" numOctaves="2" seed="${Math.floor(rnd() * 997)}" result="n"/>` +
      `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.4 0 0 0 -0.7" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter></defs>` +
      stamp(0, 0, 0, -20 + rnd() * 40, ink, 1, rnd, 9) + "</svg>";
  }

  // opts (optional): any of P's settings to change for this card (the Problematic Figures legend
  // passes a lighter fold: its text runs across it), `ready`, a promise the marks wait for (the
  // legend's pyramid is inlined once fetched; its text must be in place before the marks avoid it),
  // and `beforeMarks`, run once the card is laid out, before the marks.
  function dress(cardEl, unit, photoFrame, opts) {
    if (!cardEl) return;
    const P = Object.assign({}, BASE, opts || {});
    const seed = hashSeed(String(unit || "") + SEED_TAG);
    const rnd = mulberry32(seed);
    const edgeD = edgePath(rnd, P);
    const sheet = document.createElement("div");
    sheet.className = "pw-sheet";
    const mask = svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${edgeD}" fill="#000"/></svg>`);
    sheet.style.webkitMaskImage = mask;
    sheet.style.maskImage = mask;
    const paper = document.createElement("div");
    paper.className = "pw-paper";
    paper.setAttribute("aria-hidden", "true");
    const paperUrl = svgUrl(sheetSvg(seed, rnd, P, edgeD));
    paper.style.backgroundImage = paperUrl;
    sheet.appendChild(paper);
    while (cardEl.firstChild) sheet.appendChild(cardEl.firstChild);
    cardEl.appendChild(sheet);
    cardEl.classList.add("pw-dressed");

    // PART 183: four paper photo corners holding the photo (on the inset portrait itself when it is a small one), none on
    // the blank silhouette. They sit inside the photo's rectangle, so they cannot reach its credit or a stamp's lettering
    // (both kept off the photo); a stamp in the band may print over a corner's paper
    if (photoFrame) {
      let host = photoFrame;
      const img = photoFrame.querySelector(".passport-photo");
      if (img && photoFrame.classList.contains("low-res-inset")) {
        host = document.createElement("span");
        host.className = "pw-photo-wrap";
        img.parentNode.insertBefore(host, img);
        host.appendChild(img);
      }
      if (P.rust) { rnd(); rnd(); }                 // the two draws the eyelets made, so the rest of the wear is unchanged
      if (img && !photoFrame.classList.contains("silhouette")) {
        const crnd = mulberry32(seed ^ 0x2C0A11E5);
        ["tl", "tr", "bl", "br"].forEach(pos => {
          const e = document.createElement("span");
          e.className = "pw-corner pw-corner-" + pos;
          e.setAttribute("aria-hidden", "true");
          e.style.backgroundImage = svgUrl(cornerSvg(pos, crnd));
          host.appendChild(e);
        });
      }
      // a faint stamp pressed across the photo's lower corner
      const page = photoFrame.parentNode;
      if (P.photoGhost && page && !photoFrame.classList.contains("low-res-inset")) {
        const g = document.createElement("span");
        g.className = "pw-photo-ghost";
        g.setAttribute("aria-hidden", "true");
        g.style.backgroundImage = svgUrl(photoGhostSvg(rnd, P));
        g.style.opacity = String(P.photoGhost);
        page.appendChild(g);
      }
    }
    // the marks need the laid-out text: once the card has a size (now, or when its cluster is shown),
    // and once anything the card is still loading is in place
    let ready = !(opts && opts.ready), placed = !(opts && opts.beforeMarks);
    // opts.beforeMarks(sheet): what is settled after layout before the marks, which keep clear of it
    // (PART 171: the passport's added fields that fit, then the cluster stamps); false while the card
    // has no size yet
    const go = () => {
      if (!ready) return;
      if (!placed) placed = opts.beforeMarks(sheet);
      if (placed && addMarks(cardEl, sheet, paper, P, seed, paperUrl)) ro.disconnect();
    };
    const ro = new ResizeObserver(go);
    ro.observe(sheet);
    if (!ready) Promise.resolve(opts.ready).catch(() => null).then(() => { ready = true; go(); });
  }

  MD.passportWear = { dress };
})(window);
