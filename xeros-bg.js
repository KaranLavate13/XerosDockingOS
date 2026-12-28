/* Xeros Docking OS — Coded Welding-Helm Logo, Splash/Buffer Animations & Vector Backdrop (xeros-bg.js)
   Zero external image or video dependencies. Unique SVG IDs per instance, non-blocking backdrop,
   guaranteed splash unmount so login inputs are always clickable. */

(function (global) {
  "use strict";

  var STAGE_ID = "xerosBgVectorStage";
  var SPLASH_ID = "xerosSplashOverlay";
  var BUFFER_ID = "xerosBufferLoader";
  var EXTRA_CSS_ID = "xerosBgAnimExtraCss";
  var HOLD_MS = 1850;
  var ZOOM_MS = 650; // Total landing animation duration: 2.5s

  function injectExtraKeyframes() {
    if (document.getElementById(EXTRA_CSS_ID)) return;
    var st = document.createElement("style");
    st.id = EXTRA_CSS_ID;
    st.textContent = [
      "@keyframes xerosWelderSway { 0%, 100% { transform: rotate(-2.4deg) translateY(0px); } 50% { transform: rotate(2.4deg) translateY(1.2px); } }",
      "@keyframes xerosSparkBurst { 0%, 100% { opacity: 0.35; transform: scale(0.78) rotate(0deg); } 45% { opacity: 1; transform: scale(1.18) rotate(12deg); } 75% { opacity: 0.7; transform: scale(0.92) rotate(-8deg); } }",
      "@keyframes xerosRayFlash { 0%, 100% { opacity: 0.2; } 30% { opacity: 1; } 60% { opacity: 0.45; } }",
      ".xeros-welder-anim { transform-box: fill-box; transform-origin: 50% 85%; animation: xerosWelderSway 2.4s ease-in-out infinite; }",
      ".xeros-spark-burst { transform-box: fill-box; transform-origin: center; animation: xerosSparkBurst 0.55s ease-in-out infinite; }",
      ".xeros-ray-flash { animation: xerosRayFlash 0.42s ease-in-out infinite; }"
    ].join(" ");
    document.head.appendChild(st);
  }

  /* -------------------- Coded Maritime Welding-Helm SVG Emblem -------------------- */
  function buildEmblemSvg(prefix, animated) {
    var p = String(prefix || "x");
    var topArcId = p + "-top-arc";
    var botArcId = p + "-bot-arc";
    var glowId = p + "-spark-glow";
    var welderCls = animated ? ' class="xeros-welder-anim"' : "";
    var sparkCls = animated ? ' class="xeros-spark-burst"' : "";
    var rayCls = animated ? ' class="xeros-ray-flash"' : "";

    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" role="img" aria-label="Xeros Docking OS Emblem">',
      "<defs>",
      '<path id="' + topArcId + '" d="M 30,122 A 90,90 0 1,1 210,122" />',
      '<path id="' + botArcId + '" d="M 24,126 A 96,96 0 0,0 216,126" />',
      '<radialGradient id="' + glowId + '" cx="50%" cy="50%" r="50%">',
      '<stop offset="0%" stop-color="#ffffff" stop-opacity="1" />',
      '<stop offset="40%" stop-color="#fef08a" stop-opacity="0.95" />',
      '<stop offset="72%" stop-color="#38bdf8" stop-opacity="0.7" />',
      '<stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />',
      "</radialGradient>",
      "</defs>",

      /* Clean white badge face */
      '<circle cx="120" cy="120" r="116" fill="#ffffff" />',

      /* Curved top & bottom brand lettering */
      '<text fill="#0d4f82" font-family="Arial, Helvetica, sans-serif" font-size="21.5" font-weight="900" letter-spacing="1.4">',
      '<textPath href="#' + topArcId + '" startOffset="50%" text-anchor="middle">XEROS DOCKING OS</textPath>',
      "</text>",
      '<text fill="#0d4f82" font-family="Arial, Helvetica, sans-serif" font-size="21.5" font-weight="900" letter-spacing="1.4">',
      '<textPath href="#' + botArcId + '" startOffset="50%" text-anchor="middle">XEROS DOCKING OS</textPath>',
      "</text>",

      /* Wooden Ship Helm Wheel (left arc + spokes + handles) */
      '<g stroke="#1e293b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">',
      '<path d="M 120,66 L 120,45" stroke="#7c4a21" stroke-width="5.5" />',
      '<path d="M 120,66 L 120,45" stroke="#1e293b" stroke-width="1.3" fill="none" />',
      '<circle cx="120" cy="44" r="3.6" fill="#9a5f2d" />',

      '<path d="M 82,82 L 66,66" stroke="#7c4a21" stroke-width="5.5" />',
      '<circle cx="65" cy="65" r="3.6" fill="#9a5f2d" />',

      '<path d="M 66,120 L 45,120" stroke="#7c4a21" stroke-width="5.5" />',
      '<circle cx="44" cy="120" r="3.6" fill="#9a5f2d" />',

      '<path d="M 158,82 L 173,67" stroke="#7c4a21" stroke-width="5.5" />',
      '<circle cx="174" cy="66" r="3.6" fill="#9a5f2d" />',

      '<line x1="120" y1="68" x2="120" y2="112" stroke="#8f5727" stroke-width="4" />',
      '<line x1="83" y1="83" x2="108" y2="108" stroke="#8f5727" stroke-width="4" />',
      '<line x1="68" y1="120" x2="102" y2="120" stroke="#8f5727" stroke-width="4" />',

      '<path d="M 156,77 A 55,55 0 1,0 82,162" fill="none" stroke="#1e293b" stroke-width="11" />',
      '<path d="M 156,77 A 55,55 0 1,0 82,162" fill="none" stroke="#925928" stroke-width="7.2" />',
      "</g>",

      /* Compass letters on wheel rim */
      '<g fill="#38bdf8" font-family="Arial, sans-serif" font-size="7.5" font-weight="800" text-anchor="middle">',
      '<text x="120" y="70">N</text>',
      '<text x="84" y="86">NW</text>',
      '<text x="69" y="123">W</text>',
      "</g>",

      /* Cyan sweeping outer hose / arc wrapping bottom & right */
      '<path d="M 156,77 C 194,104 192,166 144,185 C 115,195 86,184 78,162" fill="none" stroke="#0f172a" stroke-width="8.5" stroke-linecap="round" />',
      '<path d="M 156,77 C 194,104 192,166 144,185 C 115,195 86,184 78,162" fill="none" stroke="#22c3ee" stroke-width="5" stroke-linecap="round" />',
      '<path d="M 156,77 C 185,104 182,158 140,176 C 116,185 94,177 83,161" fill="none" stroke="#0f172a" stroke-width="5.2" stroke-linecap="round" />',
      '<path d="M 156,77 C 185,104 182,158 140,176 C 116,185 94,177 83,161" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round" />',

      /* Welder figure (animated subtle working sway) */
      "<g" + welderCls + ' stroke="#0f172a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">',
      '<path d="M 94,100 C 102,88 138,88 148,100 L 160,126 L 146,134 L 138,120 L 141,142 L 101,142 L 103,118 L 93,128 L 82,118 Z" fill="#18b6e8" />',
      '<path d="M 88,118 L 101,128 L 112,129 L 114,137 L 99,138 L 86,127 Z" fill="#8b1d1d" />',
      '<path d="M 146,120 L 134,127 L 122,126 L 120,134 L 136,136 L 150,129 Z" fill="#8b1d1d" />',
      '<line x1="112" y1="131" x2="120" y2="137" stroke="#0f172a" stroke-width="2.2" />',
      '<path d="M 107,84 C 107,72 135,72 136,85 L 137,104 C 137,111 128,115 121,115 C 113,115 106,110 106,102 Z" fill="#2d3748" />',
      '<rect x="113" y="88" width="16" height="10" rx="2" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.8" />',
      "</g>",

      /* Gridded world globe */
      '<g stroke="#0f172a" stroke-width="1.7">',
      '<ellipse cx="120" cy="154" rx="41" ry="21" fill="#0d69a3" />',
      '<path d="M 92,146 C 98,140 109,140 112,147 C 110,154 103,156 105,163 C 99,165 92,159 90,153 Z" fill="#77b84c" stroke-width="1.2" />',
      '<path d="M 124,142 C 134,138 148,142 152,150 C 149,157 141,158 139,165 C 132,166 127,159 124,152 Z" fill="#77b84c" stroke-width="1.2" />',
      '<ellipse cx="120" cy="154" rx="26" ry="21" fill="none" stroke-width="1.2" />',
      '<ellipse cx="120" cy="154" rx="12" ry="21" fill="none" stroke-width="1.2" />',
      '<line x1="79" y1="154" x2="161" y2="154" stroke-width="1.2" />',
      '<path d="M 85,144 Q 120,149 155,144" fill="none" stroke-width="1.1" />',
      '<path d="M 85,164 Q 120,159 155,164" fill="none" stroke-width="1.1" />',
      "</g>",

      /* Welding arc & flickering sparks at top of globe */
      '<g transform="translate(120, 134)">',
      '<circle cx="0" cy="0" r="19" fill="url(#' + glowId + ')" class="' + (animated ? "xeros-arc-flicker" : "") + '" />',
      "<g" + rayCls + ' stroke="#ffffff" stroke-width="1.6" stroke-linecap="round">',
      '<line x1="-14" y1="-5" x2="-6" y2="-2" />',
      '<line x1="14" y1="-6" x2="6" y2="-2" />',
      '<line x1="-11" y1="6" x2="-5" y2="2" />',
      '<line x1="12" y1="5" x2="5" y2="2" />',
      '<line x1="0" y1="-13" x2="0" y2="-6" />',
      "</g>",
      "<g" + sparkCls + ">",
      '<polygon points="0,-10 2.6,-2.6 10,0 2.6,2.6 0,10 -2.6,2.6 -10,0 -2.6,-2.6" fill="#ffffff" stroke="#38bdf8" stroke-width="0.9" />',
      '<circle cx="0" cy="0" r="3.4" fill="#fef08a" />',
      "</g>",
      "</g>",
      "</svg>"
    ].join("");
  }

  function applyBrandLogoAndFavicon() {
    var fav = document.getElementById("xerosFavicon");
    if (!fav && document.head) {
      fav = document.createElement("link");
      fav.id = "xerosFavicon";
      fav.rel = "icon";
      fav.type = "image/svg+xml";
      document.head.appendChild(fav);
    }
    if (fav) {
      fav.href = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(buildEmblemSvg("fav", false));
    }

    var mark = document.getElementById("xerosBrandMark") || document.querySelector(".topbar .brand .brand-mark");
    if (mark && !mark.querySelector("svg")) {
      mark.innerHTML = buildEmblemSvg("hdr", false);
    }
  }

  /* -------------------- Background Vector Stage (Strictly Non-Blocking) -------------------- */
  function renderBgIcon(x, y, scale, kind) {
    var inner = "";
    if (kind === "vessel") {
      inner = '<g class="xbg-drift"><path class="xbg-stroke" d="M2 16h20l-2.5 4h-15z"/><path class="xbg-stroke" d="M12 4v12M12 5l6.5 7.5H12z"/></g>';
    } else if (kind === "swell") {
      inner = '<g class="xbg-wave"><path class="xbg-stroke" d="M2 11c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 4.5-2 5 0"/><path class="xbg-stroke" d="M2 16.5c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 4.5-2 5 0"/></g>';
    } else if (kind === "helm") {
      inner = '<g class="xbg-turn"><circle class="xbg-stroke" cx="12" cy="12" r="6.5"/><circle class="xbg-stroke" cx="12" cy="12" r="2"/><path class="xbg-stroke" d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22M4.9 4.9l2.4 2.4M16.7 16.7l2.4 2.4M19.1 4.9l-2.4 2.4M7.3 16.7l-2.4 2.4"/></g>';
    } else if (kind === "anchor") {
      inner = '<g class="xbg-swing"><circle class="xbg-stroke" cx="12" cy="5.5" r="2"/><path class="xbg-stroke" d="M12 7.5V20M8 10.5h8M5.5 15a6.5 6.5 0 0 0 13 0"/></g>';
    } else if (kind === "telemetry") {
      inner = '<g><rect class="xbg-stroke xbg-b1" x="3.5" y="10" width="3" height="9"/><rect class="xbg-stroke xbg-b2" x="10.5" y="5" width="3" height="14"/><rect class="xbg-stroke xbg-b3" x="17.5" y="8" width="3" height="11"/></g>';
    } else {
      inner = '<g><path class="xbg-stroke" d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14"/></g>';
    }
    return '<g transform="translate(' + x + "," + y + ") scale(" + scale + ')">' + inner + "</g>";
  }

  function mountVectorBackdrop() {
    if (document.getElementById(STAGE_ID)) return;
    var stage = document.createElement("div");
    stage.id = STAGE_ID;
    stage.setAttribute("aria-hidden", "true");
    var placements = [
      [110, 130, 2.2, "vessel"],
      [430, 210, 2.0, "swell"],
      [790, 125, 2.3, "helm"],
      [1140, 200, 2.1, "anchor"],
      [1310, 115, 2.0, "telemetry"],
      [210, 520, 2.1, "code"],
      [560, 610, 2.2, "anchor"],
      [910, 540, 2.1, "vessel"],
      [1240, 620, 2.0, "swell"]
    ];
    var parts = ['<svg viewBox="0 0 1440 820" preserveAspectRatio="xMidYMid slice">'];
    var i;
    for (i = 0; i < placements.length; i++) {
      parts.push(renderBgIcon(placements[i][0], placements[i][1], placements[i][2], placements[i][3]));
    }
    parts.push("</svg>");
    stage.innerHTML = parts.join("");
    document.body.insertBefore(stage, document.body.firstChild);
  }

  /* -------------------- Coded Landing Splash & Live Buffer Loader -------------------- */
  function ensureBufferLoader() {
    if (document.getElementById(BUFFER_ID)) return;
    var loader = document.createElement("div");
    loader.id = BUFFER_ID;
    loader.className = "xeros-buffer-loader";
    loader.setAttribute("role", "status");
    loader.setAttribute("aria-live", "polite");
    loader.innerHTML = buildEmblemSvg("buf", true) + '<span id="xerosBufferText">Syncing...</span>';
    document.body.appendChild(loader);
  }

  function setBuffering(active, label) {
    ensureBufferLoader();
    var loader = document.getElementById(BUFFER_ID);
    var txt = document.getElementById("xerosBufferText");
    if (!loader) return;
    if (txt && label) txt.textContent = String(label);
    else if (txt && active) txt.textContent = "Syncing...";
    loader.classList.toggle("active", Boolean(active));
  }

  function dismissSplash(overlay, immediate) {
    if (!overlay || overlay.getAttribute("data-closing") === "1") return;
    overlay.setAttribute("data-closing", "1");

    function hardRemove() {
      overlay.classList.add("done");
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }

    if (immediate) {
      hardRemove();
      return;
    }

    var stage = overlay.querySelector(".xeros-splash-stage");
    if (stage) stage.classList.add("zooming");
    setTimeout(hardRemove, ZOOM_MS);
  }

  function mountSplashScreen() {
    var existing = document.getElementById(SPLASH_ID);
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    var overlay = document.createElement("div");
    overlay.id = SPLASH_ID;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", "Loading Xeros Docking OS");
    overlay.innerHTML =
      '<div class="xeros-splash-stage">' +
        '<div class="xeros-splash-emblem">' + buildEmblemSvg("spl", true) + "</div>" +
        '<div class="xeros-splash-caption">XEROS DOCKING OS</div>' +
        '<button class="xeros-splash-skip" type="button">Skip Intro</button>' +
      "</div>";

    var skipBtn = overlay.querySelector(".xeros-splash-skip");
    if (skipBtn) {
      skipBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        dismissSplash(overlay, true);
      });
    }

    overlay.addEventListener("click", function () {
      dismissSplash(overlay, true);
    });

    function onKey(e) {
      if (e.key === "Escape") {
        document.removeEventListener("keydown", onKey);
        dismissSplash(overlay, true);
      }
    }
    document.addEventListener("keydown", onKey);

    document.body.appendChild(overlay);

    setTimeout(function () {
      dismissSplash(overlay, false);
    }, HOLD_MS);

    /* Hard safety guarantee so splash can never remain stuck over the login form */
    setTimeout(function () {
      document.removeEventListener("keydown", onKey);
      if (overlay && overlay.parentNode) {
        overlay.classList.add("done");
        overlay.parentNode.removeChild(overlay);
      }
    }, HOLD_MS + ZOOM_MS + 350);
  }

  function init() {
    injectExtraKeyframes();
    applyBrandLogoAndFavicon();
    mountVectorBackdrop();
    ensureBufferLoader();
    mountSplashScreen();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.XerosBg = {
    refresh: function () {
      applyBrandLogoAndFavicon();
      mountVectorBackdrop();
    },
    setBuffering: setBuffering,
    replaySplash: mountSplashScreen,
    getLogoSvg: buildEmblemSvg
  };
  global.XerosBgAnimation = global.XerosBg;
  global.XerosSplashBrand = global.XerosBg;
})(typeof window !== "undefined" ? window : globalThis);
