/* meyer_passport.js — the Homepage's Meyer slide as an open passport (PART 307, task 25; the researcher's pick M1 from
   homepage_variants.html, PART 306).

   The slide's two pages (index.html) lie on the Clusters passports' aged paper (js/passport_wear.js), drawn here in SVG at
   the spread's own size and redrawn whenever that size changes: the paper tone, a broad yellowed patch, mottled yellowing
   and grain, darkened edges, the centre fold (down the middle on a wide screen, across it once the pages stack below
   960 px), foxing kept to the margins and the fold so none falls under the text, a creased corner, and a frayed, nicked
   outline as a mask. The photograph is held by old paper photo corners like the passports'. Seeded, so the wear is the
   same on every visit. css/style.css .meyer-passport* lays the pages out. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  const SEED = 0x4D45;

  const f1 = n => (Math.round(n * 10) / 10).toString();
  const svgUrl = s => 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) + '")';
  function mulberry32(a) {
    a >>>= 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- the paper, at the spread's size: fold.v is a fold down the middle (pages side by side), fold.at its offset ----
  function paperSvg(W, H, fold, seed) {
    const r = mulberry32(seed), o = [];
    o.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none"><defs>' +
      '<filter id="m" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.005 0.008" numOctaves="3" seed="' + Math.floor(r() * 997) + '"/>' +
      '<feColorMatrix type="matrix" values="0 0 0 0 0.56  0 0 0 0 0.38  0 0 0 0 0.13  0 0 0 0.62 -0.2"/></filter>' +
      '<filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="' + Math.floor(r() * 997) + '"/>' +
      '<feColorMatrix type="matrix" values="0 0 0 0 0.36  0 0 0 0 0.26  0 0 0 0 0.12  0 0 0 0.16 0"/></filter>' +
      '<filter id="e" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="11"/></filter>' +
      '<radialGradient id="fx"><stop offset="0" stop-color="rgb(112,70,28)"/><stop offset="0.5" stop-color="rgb(128,84,36)" stop-opacity="0.5"/><stop offset="1" stop-color="rgb(140,96,44)" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="y"><stop offset="0" stop-color="rgb(214,168,86)" stop-opacity="0.2"/><stop offset="1" stop-color="rgb(214,168,86)" stop-opacity="0"/></radialGradient>' +
      (fold.v
        ? '<linearGradient id="fd" x1="0" y1="0" x2="1" y2="0">'
        : '<linearGradient id="fd" x1="0" y1="0" x2="0" y2="1">') +
      '<stop offset="0" stop-color="rgb(90,60,22)" stop-opacity="0"/><stop offset="0.42" stop-color="rgb(90,60,22)" stop-opacity="0.08"/>' +
      '<stop offset="0.5" stop-color="rgb(80,52,18)" stop-opacity="0.34"/><stop offset="0.58" stop-color="rgb(90,60,22)" stop-opacity="0.08"/>' +
      '<stop offset="1" stop-color="rgb(90,60,22)" stop-opacity="0"/></linearGradient></defs>');
    o.push('<rect width="' + W + '" height="' + H + '" fill="#ecdcbb"/>');
    o.push('<ellipse cx="' + f1(W * (0.2 + 0.6 * r())) + '" cy="' + f1(H * (0.2 + 0.6 * r())) + '" rx="' + f1(W * 0.45) + '" ry="' + f1(H * 0.5) + '" fill="url(#y)"/>');
    o.push('<rect width="' + W + '" height="' + H + '" filter="url(#m)"/>');
    o.push('<rect width="' + W + '" height="' + H + '" filter="url(#g)"/>');
    o.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="none" stroke="rgb(118,76,28)" stroke-opacity="0.62" stroke-width="40" filter="url(#e)"/>');
    if (fold.v) {
      o.push('<rect x="' + f1(fold.at - 26) + '" y="0" width="52" height="' + H + '" fill="url(#fd)"/>');
      o.push('<line x1="' + f1(fold.at + 1.5) + '" y1="0" x2="' + f1(fold.at + 1.5) + '" y2="' + H + '" stroke="rgb(255,248,230)" stroke-opacity="0.45" stroke-width="1"/>');
    } else {
      o.push('<rect x="0" y="' + f1(fold.at - 26) + '" width="' + W + '" height="52" fill="url(#fd)"/>');
      o.push('<line x1="0" y1="' + f1(fold.at + 1.5) + '" x2="' + W + '" y2="' + f1(fold.at + 1.5) + '" stroke="rgb(255,248,230)" stroke-opacity="0.45" stroke-width="1"/>');
    }
    // foxing: specks and spots in the outer margins and along the fold, where no text is printed
    const n = Math.round((W + H) / 18);
    for (let i = 0; i < n; i++) {
      const u = r(), big = r() < 0.18, rad = big ? 2.6 + r() * 4.2 : 0.6 + r() * 2;
      let x, y;
      if (u < 0.32) { x = r() < 0.5 ? 4 + r() * 22 : W - 4 - r() * 22; y = r() * H; }
      else if (u < 0.6) { x = r() * W; y = r() < 0.5 ? 4 + r() * 20 : H - 4 - r() * 20; }
      else if (fold.v) { x = fold.at + (r() - 0.5) * 30; y = r() * H; }
      else { x = r() * W; y = fold.at + (r() - 0.5) * 30; }
      o.push('<circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + f1(rad) + '" fill="url(#fx)" opacity="' + (0.3 + r() * 0.35).toFixed(2) + '"/>');
    }
    // a creased corner, bottom right
    const d = 26 + r() * 10;
    o.push('<path d="M' + W + " " + f1(H - d) + " L" + f1(W - d) + " " + H + '" stroke="rgb(120,82,34)" stroke-opacity="0.38" stroke-width="1.2" fill="none"/>');
    o.push('<path d="M' + W + " " + f1(H - d) + " L" + f1(W - d) + " " + H + " L" + W + " " + H + 'Z" fill="rgb(120,82,34)" fill-opacity="0.10"/>');
    o.push("</svg>");
    return o.join("");
  }

  // ---- the frayed outline (a mask): a rounded rectangle whose edge is pulled inwards unevenly, with a few nicks ----
  function edgeSvg(W, H, seed) {
    const r = mulberry32(seed ^ 0x5F3759DF), R = 9, step = 5, pts = [];
    const nicks = [];
    for (let i = 0; i < 7; i++) nicks.push({ s: r() * 2 * (W + H), w: 3 + r() * 5, d: 1.2 + r() * 2.2 });
    let s = 0;
    const inset = () => { let d = 0.5 + r() * 1.9; for (const k of nicks) { const q = Math.abs(s - k.s); if (q < k.w) d += k.d * (1 - q / k.w); } return d; };
    const side = (x0, y0, x1, y1, nx, ny) => {
      const len = Math.hypot(x1 - x0, y1 - y0), m = Math.max(1, Math.round(len / step));
      for (let i = 0; i < m; i++) { const t = i / m, d = inset(); pts.push([x0 + (x1 - x0) * t + nx * d, y0 + (y1 - y0) * t + ny * d]); s += len / m; }
    };
    const arc = (cx, cy, a0) => { for (let i = 0; i < 4; i++) { const a = a0 + i * Math.PI / 8, d = inset(); pts.push([cx + Math.cos(a) * (R - d), cy + Math.sin(a) * (R - d)]); s += R * Math.PI / 8; } };
    side(R, 0, W - R, 0, 0, 1); arc(W - R, R, -Math.PI / 2);
    side(W, R, W, H - R, -1, 0); arc(W - R, H - R, 0);
    side(W - R, H, R, H, 0, -1); arc(R, H - R, Math.PI / 2);
    side(0, H - R, 0, R, 1, 0); arc(R, R, Math.PI);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none"><path d="M' +
      pts.map(p => f1(p[0]) + " " + f1(p[1])).join("L") + 'Z" fill="#000"/></svg>';
  }

  // ---- an old paper photo corner (after js/passport_wear.js): a triangle with a slightly torn hypotenuse ----
  function cornerSvg(pos, r) {
    const L = 40, pts = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8, j = i === 0 || i === 8 ? 0 : (r() - 0.5) * 1.6; pts.push([L * (1 - t) + j * 0.7, L * t + j * 0.7]); }
    const k = 2 + Math.floor(r() * 5); pts.splice(k, 1, [pts[k][0] - 1.6, pts[k][1] - 1.6]);
    const edge = pts.map(p => f1(p[0]) + "," + f1(p[1])).join(" ");
    const tf = { tl: "", tr: "translate(40 0) scale(-1 1)", bl: "translate(0 40) scale(1 -1)", br: "translate(40 40) scale(-1 -1)" }[pos];
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><linearGradient id="cf" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#c4a979"/><stop offset="0.7" stop-color="#d0b98d"/><stop offset="1" stop-color="#dbc69c"/></linearGradient></defs>' +
      '<g transform="' + tf + '"><polygon points="0,0 ' + edge + '" fill="url(#cf)"/>' +
      '<polyline points="0,40 0,0 40,0" fill="none" stroke="#9c8156" stroke-width="1" stroke-opacity="0.6"/>' +
      '<polyline points="' + edge + '" fill="none" stroke="#8f7449" stroke-width="0.9" stroke-opacity="0.85" stroke-linejoin="round"/></g></svg>';
  }

  // dress(root): the photo corners once, and the paper whenever the spread's size or its fold changes (a hidden tab
  // measures 0 and is drawn when it is shown)
  function dress(root) {
    if (!root) return;
    const cr = mulberry32(0xC0A11E5);
    root.querySelectorAll(".meyer-passport-corner").forEach(el => {
      const pos = (el.className.match(/meyer-passport-corner-(tl|tr|bl|br)/) || [])[1];
      if (pos) el.style.backgroundImage = svgUrl(cornerSvg(pos, cr));
    });
    root.querySelectorAll(".meyer-passport").forEach(book => {
      let last = "";
      const draw = () => {
        const W = Math.round(book.offsetWidth), H = Math.round(book.offsetHeight);
        if (!W || !H) return;
        const wide = getComputedStyle(book).gridTemplateColumns.split(" ").length > 1;
        const fold = wide ? { v: true, at: book.querySelector(".meyer-passport-text-page").offsetWidth }
                          : { v: false, at: book.querySelector(".meyer-passport-photo-page").offsetHeight };
        const key = W + "x" + H + (fold.v ? "v" : "h") + fold.at;
        if (key === last) return;
        last = key;
        book.style.backgroundImage = svgUrl(paperSvg(W, H, fold, SEED));
        const mask = svgUrl(edgeSvg(W, H, SEED));
        book.style.webkitMaskImage = mask;
        book.style.maskImage = mask;
      };
      if (typeof ResizeObserver === "function") new ResizeObserver(draw).observe(book);
      draw();
    });
  }

  MD.meyerPassport = { dress };
})(window);
