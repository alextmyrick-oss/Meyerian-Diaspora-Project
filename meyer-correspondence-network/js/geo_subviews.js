/* geo_subviews.js — three sub-views for the Geography tab.

   Integrated approach:
     - "institutions" reuses the existing full-tab renderer registered
       as MD.tabInit.geography (js/geography.js). The parent app.js
       already ran that once as a tabInit; we wrap it so it slots into
       the sub-view lifecycle instead. The mount is #geography-app,
       inside #geography-institutions.parchment-map (so the tile filter
       now applies to that Leaflet instance).

     - "census" and "diffusion" are iframed instances of the standalone
       map_census.html and map_diffusion.html pages. They keep working
       standalone AND appear here. Iframes give three benefits over
       inline embedding for this first pass:
         (1) exact byte-for-byte behavioural parity with the standalone
             pages the researcher has been iterating on;
         (2) WebGL context lifecycle is trivially bounded to the iframe
             document - removing the iframe (PART 184; it was clearing
             iframe.src, which added browser history entries) releases the deck.gl
             context so it does NOT count toward the browser's per-page
             ~16-context cap even after many sub-view switches;
         (3) fit-to-window math reads clientWidth/clientHeight of the
             iframe's own document body, which is always visible when
             the iframe is loaded - no display:none reads NaN pitfall.

     Trade-off: iframes are heavier per-view than inline mounts and the
     standalone HTML files remain the canonical implementation. When
     inline embedding becomes worth the additional refactor cost,
     MD.subViews.geography.census / .diffusion can be swapped without
     changing the sub-view API or the parent DOM. */
(function (window) {
  "use strict";
  const MD = window.MD = window.MD || {};
  MD.subViews = MD.subViews || {};

  // ── Map height: measure, don't estimate --------------------------- //
  // Reads the actual bottom of #geography .subtab-nav at runtime and
  // exposes it as --geo-map-h, so the map fills from the sub-nav down
  // to the viewport bottom. Called on each sub-view show and on
  // window resize.
  function setGeoMapHeight() {
    const nav = document.querySelector("#geography .subtab-nav");
    if (!nav) return;
    const bottom = nav.getBoundingClientRect().bottom;
    const h = Math.max(0, window.innerHeight - bottom);
    document.documentElement.style.setProperty("--geo-map-h", h + "px");
    // Any Leaflet map inside a currently-visible sub-view needs to
    // re-measure after we resize its container.
    document.querySelectorAll("#geography .subtab-panel.is-active .leaflet-container")
      .forEach(el => { if (el._leaflet_id && window.L && L.map) {
        // Leaflet stores the map instance on the DOM node's ._leaflet_events
        // handler set; direct access needs a walk. Simpler: dispatch a
        // window resize to piggyback on the map's own resize listener.
      }});
    window.dispatchEvent(new Event("_geoMapHeightApplied"));
  }
  // Listen for real window resize + the app's own hashchange (a
  // sub-view switch may reveal a differently-sized panel).
  window.addEventListener("resize", setGeoMapHeight);
  // Expose for callers (sub-view init / activate hooks below).
  MD.setGeoMapHeight = setGeoMapHeight;

  // ── Helpers -------------------------------------------------------- //
  // PART 184: the iframe is created with its src and removed on deactivate, never re-pointed. Changing an existing iframe's
  // src (to the map, or to about:blank) adds an entry to the browser's history, so Back stepped through the maps' loads
  // instead of the tabs; a new iframe's first load and a removal add none.
  function ensureIframe(mountId, src) {
    const mount = document.getElementById(mountId);
    if (!mount) return null;
    let iframe = mount.querySelector("iframe");
    if (!iframe) {
      iframe = document.createElement("iframe");
      iframe.src = src;
      iframe.setAttribute("loading", "eager");
      iframe.setAttribute("title", /census/.test(src) ? "Correspondents census map" : "Correspondence diffusion map");
      // allowfullscreen lets the map inside each iframe
      // (map_diffusion.html, map_census.html) satisfy its own
      // requestFullscreen calls from the parts28-30 top-left
      // fullscreen button. Without this, requestFullscreen inside
      // the iframe throws.
      iframe.setAttribute("allow", "fullscreen");
      iframe.setAttribute("allowfullscreen", "");
      // J-9 (D2) — when the keyboard moves into the map, bring the whole map into view: its top under the tab bar
      // (the header then condenses and --geo-map-h fits the map to the window, so its controls are on screen)
      const intoView = () => {
        const r = iframe.getBoundingClientRect(), tabs = document.querySelector(".tabs");
        const top = tabs ? tabs.getBoundingClientRect().bottom : 0;
        if (r.top > top + 1 || r.bottom > window.innerHeight + 1) window.scrollTo({ top: window.scrollY + r.top - top, behavior: "instant" });
      };
      iframe.addEventListener("load", () => {        // the map is same-origin: listen in its document
        // again once the header has condensed (it moves the map up as the page scrolls)
        try { iframe.contentDocument.addEventListener("focusin", () => { if (document.activeElement === iframe) { intoView(); setTimeout(intoView, 300); } }); }
        catch (e) { /* not reachable: leave the page where it is */ }
      });
      mount.appendChild(iframe);
    }
    // Re-activating while the iframe is still there does nothing, so playback / scroll state survive; deactivate (below)
    // removes it, and the next activate makes a new one.
    return iframe;
  }

  // Removing the iframe destroys its document, and with it the deck.gl WebGL context (DESIGN_AND_MAP_RULES rule 6), as
  // blanking its src did, without a history entry (PART 184)
  function clearIframe(mountId) {
    const mount = document.getElementById(mountId);
    if (!mount) return;
    const iframe = mount.querySelector("iframe");
    if (iframe) iframe.remove();
  }

  // ── Sub-view registrations ---------------------------------------- //
  MD.subViews.geography = {
    diffusion: {
      label: "Correspondence diffusion",
      mount: "geography-diffusion",
      isDefault: true,
      init: function () {
        setGeoMapHeight();
        ensureIframe("geography-diffusion", "map_diffusion.html?v=20261101-part312");
      },
      activate: function () {
        setGeoMapHeight();
        ensureIframe("geography-diffusion", "map_diffusion.html?v=20261101-part312");
      },
      deactivate: function () {
        clearIframe("geography-diffusion");
      },
    },

    institutions: {
      label: "Institutions",
      mount: "geography-institutions",
      init: function (data) {
        setGeoMapHeight();
        // Delegate to the existing full-tab renderer. It mounts into
        // #geography-app, which lives inside the institutions
        // subtab-panel (class="parchment-map", so the tile filter
        // applies to this Leaflet instance).
        const fn = MD.tabInit && MD.tabInit.geography;
        // PART 294 (L-3): the institution sites arrive first (js/app.js MD.loadInstitutionSites)
        const go = () => { if (typeof fn === "function") fn(data); };
        // The map is drawn into the visible panel, so its deck is fresh: no rebuild (a rebuild here leaves the first deck's
        // map listeners calling a finalized deck). A return from hidden is activate()'s, as before.
        if (data && data.institutionSites === undefined && MD.loadInstitutionSites)
          MD.loadInstitutionSites().then(s => { data.institutionSites = s; go(); });
        else go();
      },
      activate: function () {
        setGeoMapHeight();
        // deck.gl overlay rebuild (part-64). While the subview was
        // hidden, .subtab-panel dropped .is-active and the tab
        // section may have been display:none, taking mapWrap to
        // 0x0. deck.gl 8.9.35 does not recover its internal
        // viewport from a display:none → display:block transition
        // (verified: setProps + explicit canvas.width/height +
        // _onResize all leave deckI.width stuck at 0). The
        // canonical fix — mirroring the census / diffusion iframe
        // deactivate below — is to rebuild the deck instance when
        // the panel returns. rebuildDeck was exposed at part-64
        // for this hook. Runs on every activate (including the
        // first, right after init); on the first activate the
        // deck is fresh anyway, so the rebuild is a no-op cost.
        if (MD.geography?.state?.rebuildDeck) {
          MD.geography.state.rebuildDeck();
        }
      },
      // deck.gl active while the subview is visible; rebuildDeck
      // on activate covers the display:none recovery so no
      // separate deactivate is needed.
    },

    census: {
      label: "Correspondents census",
      mount: "geography-census",
      init: function () {
        setGeoMapHeight();
        ensureIframe("geography-census", "map_census.html?v=20261101-part312");
      },
      activate: function () {
        setGeoMapHeight();
        ensureIframe("geography-census", "map_census.html?v=20261101-part312");
      },
      deactivate: function () {
        // Removing the iframe (PART 184; it was blanked) releases the deck.gl WebGL context that
        // map_census holds. Without this, switching among sub-views
        // would keep accumulating live contexts until the browser cap
        // is hit.
        clearIframe("geography-census");
      },
    },
  };

})(window);
