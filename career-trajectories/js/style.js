/* style.js: every visual value still awaiting Alex's pick, in one place. Swap a pick here and every
   map follows. Values marked PROVISIONAL are placeholders (Alex, 2026-10-12: "outline fill B, ring
   width B, neutral style B" until the picks are given together). Values marked NOT YET OFFERED have
   had no variants page; they will need one before they are final.
   Colours come from kit constants only (MD.palette). */
(function (window) {
  "use strict";
  const MCT = window.MCT = window.MCT || {};
  const C = MD.palette;

  MCT.STYLE = {
    // Region, country and area outlines: fill opacity of the step's sector colour (0-255).
    OUTLINE_FILL_ALPHA: 51,          // decided 2026-10-25 (keep current): variant B, 20% (preview/outline-style.html)
    OUTLINE_WIDTH_PX: 2,             // fixed across the outline variants

    // City markers on Career Paths (Alex, 2026-10-15): a fixed-size pie dot, equal slices, one per sector
    // colour, earliest first, clockwise from 12 o'clock, with the count of steps at the place beside it.
    PIE_RADIUS_PX: 7,                // Alex, 2026-11-01: 10.5 -> 7 (smaller position dots; was the middle of 7 / 10.5 / 14)
    NEUTRAL_CENTRE_RADIUS_PX: 4.5,   // not used live since 2026-10-16 (was the grey centre dot); kept for the preview pages
    NEUTRAL_CENTRE_SHAPE_PX: 8,      // height of the birth star / degree diamond beside a pie; scales with the pie (12 at 10.5 px, 2026-11-01: 8 at 7 px)
    SHAPE_GAP_PX: 1.33,              // gap between a pie and the star or diamond beside it (2 at 10.5 px, scaled to 7 px, 2026-11-01)
    RING_RADIUS_PX: 5,               // approved 2026-10-16 (js/markers.js): hollow ring at a path endpoint on a region, country or area place
    RING_WIDTH_PX: 2.5,              // approved 2026-10-16: its stroke; a second colour at the point adds a ring this much wider
    COUNT_FONT_PX: 11,               // the step count beside a marker

    // Birth and medical degree (no sector colour). Decided 2026-10-16 (pending pick 4): birth a star, medical
    // degree a diamond (js/markers.js), in the kit's neutral grey with a dark rim; region and country birth or
    // degree places keep a neutral outline in the same colour.
    NEUTRAL_STYLE: "shapes",
    NEUTRAL_COLOUR: C.NONE_COLOUR,   // #d3d1ca, the kit's "None recorded" grey

    // Candidate sector palettes (preview/sector-palette.html; generated and measured by scripts/sector_palettes.py).
    // 24 colours each, in priority order (the order of meta.priority). PENDING: the live colours remain
    // MD.palette.assign() until Alex picks one.
    SECTOR_PALETTES: {
      // A, maximum contrast: greedy max-min CIEDE2000 under normal vision AND deuteranopia, muted old-map gamut
      A: [
      "#174d84",  // Johns Hopkins
      "#72c2d2",  // Training
      "#52834d",  // Asylum Positions
      "#a06771",  // Mental Deficiency Institutions
      "#7e3d5a",  // Epilepsy Positions
      "#d0acbe",  // Tuberculosis Institutions
      "#ad97ac",  // Geriatric Positions
      "#b88996",  // Neurological Positions
      "#76a0d7",  // Neuropsychiatry Positions
      "#1f553e",  // Women's & Children's Positions
      "#8b9172",  // Community Clinics
      "#606782",  // Mental Hygiene
      "#6f5440",  // Legal-Parole-Juvenile Roles
      "#5880bc",  // Military Positions
      "#e6a6a8",  // Government Positions
      "#249e9b",  // Research Positions
      "#8d8946",  // Corporate and Industrial
      "#7a6622",  // Philanthropic Group Positions
      "#196da4",  // Education Positions
      "#5b4a02",  // Psychiatric Clinics
      "#9c4f70",  // General Hospital Positions
      "#c9926c",  // University Medical Schools
      "#2a5157",  // University and Other Teaching
      "#658e86"   // Miscellaneous and Unknown
      ],
      // B, colour families: clinical greens, neurology violets, specialised institutions in earth reds to sand, public and military in olive and slate, academic and research teals; Johns Hopkins (Prussian blue) and Training (ochre) their own hues
      B: [
      "#01598b",  // Johns Hopkins
      "#d9a94a",  // Training
      "#af6c3f",  // Asylum Positions
      "#cc8d5d",  // Mental Deficiency Institutions
      "#e2ba8c",  // Epilepsy Positions
      "#c4776f",  // Tuberculosis Institutions
      "#cca297",  // Geriatric Positions
      "#615087",  // Neurological Positions
      "#af8fc1",  // Neuropsychiatry Positions
      "#6ca889",  // Women's & Children's Positions
      "#b0c384",  // Community Clinics
      "#8cc4d5",  // Mental Hygiene
      "#5a8da8",  // Legal-Parole-Juvenile Roles
      "#7a7338",  // Military Positions
      "#106877",  // Government Positions
      "#0c9aa3",  // Research Positions
      "#61593c",  // Corporate and Industrial
      "#a9688b",  // Philanthropic Group Positions
      "#a1d6d4",  // Education Positions
      "#2b5f34",  // Psychiatric Clinics
      "#608746",  // General Hospital Positions
      "#047473",  // University Medical Schools
      "#6db8ae",  // University and Other Teaching
      "#a39385"   // Miscellaneous and Unknown
      ],
      // C, frequency-weighted: the ten most-listed groups get the most distinct stronger colours, the rest quieter ones
      C: [
      "#045290",  // Johns Hopkins
      "#4eb9ce",  // Training
      "#597bc0",  // Asylum Positions
      "#7ea2a2",  // Mental Deficiency Institutions
      "#84788a",  // Epilepsy Positions
      "#c1a4ab",  // Tuberculosis Institutions
      "#6f9384",  // Geriatric Positions
      "#688452",  // Neurological Positions
      "#c0a69d",  // Neuropsychiatry Positions
      "#055c3c",  // Women's & Children's Positions
      "#6f9292",  // Community Clinics
      "#997276",  // Mental Hygiene
      "#8c92af",  // Legal-Parole-Juvenile Roles
      "#53aa93",  // Military Positions
      "#b3a7ba",  // Government Positions
      "#a59077",  // Research Positions
      "#93816f",  // Corporate and Industrial
      "#8a9785",  // Philanthropic Group Positions
      "#5b847b",  // Education Positions
      "#5a5006",  // Psychiatric Clinics
      "#8e546d",  // General Hospital Positions
      "#d1a279",  // University Medical Schools
      "#1d9297",  // University and Other Teaching
      "#8fa6b8"   // Miscellaneous and Unknown
      ]
    },

    // "Colour by: One sector" split colours.
    SPLIT_COLOURS: null,             // 2026-10-16: one-sector mode replaced by two Overview charts (pending pick 1 closed)

    // Future "everyone, animated" map (not built yet). Decided 2026-10-16 (pending pick 10): look A1 of
    // preview/glow.html, "umber map by lamplight". The values below are the ones on that page.
    GLOW: {
      LOOK: "A1 umber map by lamplight",
      BASEMAP: "CARTO dark_nolabels + dark_only_labels, washed to brown ink (tiles: sepia(0.95) saturate(1.5) hue-rotate(-14deg) brightness(1.15) contrast(1.05); labels: sepia(1) saturate(1.6) hue-rotate(-10deg) brightness(1.25)); ground #1c130b",
      PERSON_RGB: [255, 204, 120],          // gaslight gold, one light per person (people at one city share a light)
      PERSON_HALO_RGB: [255, 184, 96],
      HUB_RAMP: [[0, [120, 78, 24]], [0.4, [236, 172, 76]], [0.75, [250, 220, 160]], [1, [255, 242, 212]]],   // gold to pale cream
      HALF_LIFE_YEARS: 6,                   // heat: + person-years at a place, fading with this half-life
      TRAVEL_YEARS: 0.35,                   // time to move to a new city post
      SPEED_DEFAULT: 1.5,                   // years per second (user control 0.25 to 5)
      CITY_POSTS_ONLY: true,                // region, country and area posts do not move a person's light
      EVERYONE: true,                       // all 330 people, Hurd, Meyer and Whitehorn included (maps count everyone)
      END_RULE: "map_end",                  // a post with no end year runs until the next dated post or death (step.map_end, js/data.js)
      // Built 2026-10-17 as the In Motion tab (js/motion-map.js). Glow sizes and alphas as on preview/glow.html:
      HUB_HALO: [[1, 0.35], [0.62, 0.6], [0.36, 1]],   // three soft rings: [radius scale, alpha scale], outermost first
      HUB_HALO_RADIUS: [6, 44],             // px: 6 + 44 x sqrt(heat), heat 0-1
      HUB_HALO_ALPHA: 40,                   // x ring alpha scale x min(1, 0.3 + heat)
      HUB_CORE_RADIUS: [2, 16],             // px: 2 + 16 x sqrt(heat)
      HUB_MIN_HEAT: 0.004,                  // cooler places are not drawn
      PERSON_RADIUS_PX: 1.7, PERSON_MOVING_RADIUS_PX: 2, PERSON_ALPHA: 230,
      PERSON_HALO_RADIUS_PX: 4.5, PERSON_HALO_ALPHA: 55,
      GROUND: "#1c130b",
      // NEW on the In Motion tab (not on the preview), decided 2026-10-25 (keep current) (PENDING_PICKS.md 17):
      STAR_YEARS: 2,                        // a birth star shows at the birthplace for this many years, fading out
      STAR_PX: 9, STAR_RGB: [255, 226, 160],
      FADE_IN_YEARS: 0.3,                   // a light fades in over this time when it first appears
      PICK_RADIUS_PX: 7,                    // hover and click reach around a light
      SITE_GROUP_PX: 14                     // sites of one city closer than this on screen share one light and glow (2026-11-01)
    },

    // Career path (Alex, 2026-10-15: variant A of preview/path-arrows.html): thin, crisp dashed line with
    // faint arrowheads along each segment; segments bow right of travel, repeats further out (js/paths.js).
    PATH_COLOUR: MD.map.PARCHMENT_PALETTE.HUB.slice(0, 3),   // oxblood #6E1E14 (Alex, 2026-10-15, variant A of preview/path-colour.html)
    // Highlights that followed the cyan trace colour now take the oxblood: the current-step ring on Career Paths
    // and the selected-place ring on Places (the timeline row is css/overrides.css).
    HIGHLIGHT: MD.map.PARCHMENT_PALETTE.HUB.slice(0, 3).concat([240]),
    PATH_WIDTH_PX: 1.5,
    PATH_DASH: [3, 3],               // dash and gap, in multiples of the line width (4.5 px each)
    PATH_ARROW_SPACING_PX: 160,      // about one arrow per 160 screen px, at least one per segment
    PATH_ARROW_PX: 10,
    PATH_ARROW_ALPHA: 130,           // faint: about half opacity
    PATH_HOVER_PX: 12,               // invisible hover strip along each segment
    // Places map move lines (Alex, 2026-10-16): lighter than Career Paths for busy years; same oxblood and dash.
    PLACES_MOVE_WIDTH_PX: 1,
    PLACES_MOVE_ARROW_PX: 7,
    PLACES_MOVE_ARROW_SPACING_PX: 220,
    PLACES_MOVE_FADED_ALPHA: 0.2,    // a line from the previous year (Single year), so this year's moves stand out
    PATH_BOW: 0.15,                  // NOT YET OFFERED: arc control-point offset x chord length
    PATH_BOW_STEP: 0.12,             // NOT YET OFFERED: added for each repeat trip on the same route and direction
    CURRENT_STEP_RADIUS_PX: 11,      // REMOVED from Career Paths 2026-10-16 (pending pick 6); kept for the preview pages
    PLAY_STEP_MS: 1200,              // decided 2026-10-25 (keep current): time per step when playing a career

    // Career Paths comparison (Alex, 2026-10-17; 12 since 2026-11-01): up to 12 people at once, each in a fixed person colour (path, dots, rings,
    // outlines, timeline swatches). Palette re-chosen from scratch for 12 people (Alex, 2026-11-01) by scripts/person_palette.py:
    // max-min search over a CIELAB pool, scoring a pair by the smaller of 0.4 x CIEDE2000 (normal vision) and its CIEDE2000
    // under red-green colour blindness (deuteranopia, protanopia); every colour at least 3:1 on both parchment grounds and
    // at least 22 (all visions) from the oxblood. Closest pairs: normal vision 19.8 (#fe2d00 / #ad6a65), red-green 7.9
    // (#ad6a65 / #a27d4c), tritanopia 7.0 (the same pair). Assigned in the order people are added; a removed person's
    // colour is freed.
    PERSON_COLOURS: ["#fe2d00", "#199575", "#9212d4", "#412b55", "#097887", "#114b7e", "#718401", "#897daa",
                     "#f228a2", "#ad6a65", "#1d85e9", "#a27d4c"],
    COMPARE_MAX: 12,
    COMPARE_PLAY_YEAR_MS: 400,       // decided 2026-10-25 (keep current): time per year when playing several careers together
    // Comparison design C (Alex, 2026-10-20): small solid dots in the person's colour; "Show sectors" turns them into small
    // pies edged in the person's colour. Overlap rings were removed from the map ("Where they crossed paths" lists them).
    COMPARE_DOT_RADIUS_PX: 5,        // "about 5 px radius"
    COMPARE_SHAPE_PX: 8,             // "about 8 px": birth star and degree diamond in the person's colour
    COMPARE_EDGE_PX: 1.5,            // decided 2026-10-25 (keep current): the person-colour edge round a small pie (Show sectors on)
    COMPARE_OUTLINE_PX: 1.25,        // decided 2026-10-25 (keep current): thin unfilled region, country and area outline in the person's colour
    COMPARE_OFFSET_PX: 7,            // decided 2026-10-25 (keep current): neighbouring people's dots at one place sit this far apart
    FOCUS_DIM: 0.45,                 // decided 2026-10-25 (keep current): opacity of the rest of the map while a timeline row or crossing is focused

    // Moves Over Time (animated arcs; MD.palette.arcLayers colours and widths).
    MOVE_VISIBLE_YEARS: 1,           // decided 2026-10-25 (keep current): an arc shows from its year for this many years
    MOVES_SPEED_DEFAULT: 3,          // from the source map: years per second (DESIGN_SPEC §5.2)
    MOVES_SPEED_MIN: 1, MOVES_SPEED_MAX: 10, MOVES_SPEED_STEP: 0.5,  // from the source map

    // Findings, Report A (2026-12-17): colour of each outcome's verdict on "What changed and what didn't".
    // Decided 2026-12-17 (Alex): variant A of preview/verdict-colours.html (kit navy, kit mid-blue, kit "None recorded"
    // grey).
    VERDICT_COLOURS: { "Solid": "#002D72", "Suggestive": "#4f76b8", "No trend": C.NONE_COLOUR },
    VERDICT_RIM: "#4a4640",          // kit chart text: a thin rim so the pale grey dots read on white

    // Findings, Report F and every later women/men comparison (2026-12-17): one colour for women and one for men.
    // Decided 2026-12-17 (Alex): variant 1A of preview/gender-colours.html (kit dark gold for women, kit navy for men).
    SEX_COLOURS: { women: "#b8860b", men: "#002D72" },
    // Report F, "The ladder": highest academic rank, top to bottom of the ladder. Decided 2026-12-17 (Alex): variant 2B of
    // preview/gender-colours.html (kit navy steps; instructor in kit gold, the rank the caption is about; none in kit grey).
    RANK_COLOURS: { "Professor": "#002D72", "Associate professor": "#4f76b8", "Assistant professor": "#9fb8de",
                    "Instructor, assistant or lecturer": "#F0B323", "No academic rank recorded": C.NONE_COLOUR },

    // Places, "Findings layer" circles (Report E first; 2026-12-17). NOT YET OFFERED: kit navy at about 55% with a white
    // rim, area = the layer's count, largest drawn first so small circles stay on top and clickable.
    FINDINGS_LAYER_FILL: [0, 45, 114, 140],
    FINDINGS_LAYER_STROKE: [255, 255, 255, 235],    // kit MAP.MULTI_STROKE
    FINDINGS_LAYER_MAX_RADIUS_PX: 7,                // the layer's largest count, at every zoom (26, 14, 8, 5; Alex's pick e of preview/map-labels.html, 20 Dec)
    FINDINGS_LAYER_MIN_RADIUS_PX: 1.5,              // the smallest circle, so one person stays visible (clicks pick within 4 px)
    FINDINGS_LAYER_MARK_WIDTH_PX: 1.2,              // the gold ring's width
    FINDINGS_LAYER_MARK: [240, 179, 35, 255],       // NOT YET OFFERED: kit gold ring on a marked circle (e.g. AJ's heads of psychiatry)

    // Map labels (js/map-labels.js). Decided 2026-12-20 (Alex): pick e of preview/map-labels.html, on every map: CARTO's
    // no-labels basemap and the maps' own names, only for places on the map being shown. Kit ink (#3B2A1D) for places, the
    // muted sepia uppercase the basemap used for countries and states or provinces.
    MAP_LABELS: "cohort",                           // "cohort" = light_nolabels + ours; "basemap" = CARTO light_all with its own names
    MAP_LABEL_PLACE_FONT: "500 11px Inter, system-ui, sans-serif",
    MAP_LABEL_PLACE_PX: 11,
    MAP_LABEL_COUNTRY_FONT: "600 10px Inter, system-ui, sans-serif",
    MAP_LABEL_COUNTRY_SPACING: 1.2,                 // px between letters (CSS letter-spacing)
    MAP_LABEL_REGION_FONT: "500 9px Inter, system-ui, sans-serif",
    MAP_LABEL_REGION_SPACING: 0.9,
    MAP_LABEL_REGION_PX: 10,
    MAP_LABEL_REGION_ZOOM_SHIFT: 0.5,               // states and provinces from half a zoom after Natural Earth's label zoom
    MAP_LABEL_PAD_PX: 2,                            // clear space kept round every label
    MAP_LABEL_MAX_BY_ZOOM: [[3, 6], [4, 12], [5, 25], [6, 45]],  // [below this zoom, at most this many place names]; then no cap

    // Place highlight (js/map-highlight.js). Decided 2026-12-20 (Alex): pick C of preview/highlight-places.html, on every map
    // with city dots: the "Highlight places" switch and the "Find a place" box.
    // Kit gold only (--gold #F0B323): a ring and a soft glow round each dot; a searched place also pulses.
    HIGHLIGHT_GOLD: [240, 179, 35],
    HIGHLIGHT_RING_GAP_PX: 2,                       // ring radius = the dot's radius + this
    HIGHLIGHT_RING_WIDTH_PX: 2,
    HIGHLIGHT_GLOW: [[5, 70], [10, 32]],            // [px beyond the dot, alpha 0-255], inner to outer
    HIGHLIGHT_PULSE_MS: 1400,                       // one pulse; none when the reader asks for reduced motion
    HIGHLIGHT_PULSE_GROW_PX: 12                     // how far the pulse ring spreads before it fades
  };
})(window);
