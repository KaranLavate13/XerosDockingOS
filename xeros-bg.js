/* Xeros Docking OS — Video Splash, Frame-Captured Logo, Favicon & Buffer Loader (xeros-bg.js)
   Full replacement for project root xeros-bg.js.
   Plays output (1).mp4 on every refresh/launch (~3s), restores the rotating globe & marine
   repair crest immediately, captures video frames safely for the logo/favicon, and keeps
   the non-blocking background vector stage + live sync buffer indicator active. */

(function (global) {
  "use strict";

  var SPLASH_VIDEO_SOURCES = ["output (1).mp4", "output%20(1).mp4"];
  var LOGO_CACHE_KEY = "xeros_docking_os_captured_logo_v1";
  var SPLASH_MIN_MS = 2800;
  var SPLASH_MAX_MS = 3500;

  var splashDismissed = false;
  var splashDismissTimer = null;
  var splashHardTimer = null;
  var bufferCount = 0;
  var capturedLogoDataUrl = loadCachedLogo();

  function loadCachedLogo() {
    try {
      var cached = localStorage.getItem(LOGO_CACHE_KEY) || "";
      if (cached.indexOf("data:image/") === 0) return cached;
    } catch (e) {}
    return "";
  }

  function saveCachedLogo(dataUrl) {
    if (!dataUrl || dataUrl.indexOf("data:image/") !== 0) return;
    try {
      localStorage.setItem(LOGO_CACHE_KEY, dataUrl);
    } catch (e) {}
  }

  function buildCrestSvg(size) {
    var s = size || 200;
    return (
      '<svg viewBox="0 0 200 200" width="' + s + '" height="' + s + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      "<defs>" +
      '<linearGradient id="xerosBrassGrad" x1="0%" y1="0%" x2="100%" y2="100%">' +
      '<stop offset="0%" stop-color="#e3c996"/>' +
      '<stop offset="52%" stop-color="#b89762"/>' +
      '<stop offset="100%" stop-color="#7c5d2f"/>' +
      "</linearGradient>" +
      '<linearGradient id="xerosSteelGrad" x1="0%" y1="0%" x2="0%" y2="100%">' +
      '<stop offset="0%" stop-color="#6ab3c7"/>' +
      '<stop offset="100%" stop-color="#17586b"/>' +
      "</linearGradient>" +
      '<clipPath id="xerosGlobeClip">' +
      '<circle cx="100" cy="94" r="62"/>' +
      "</clipPath>" +
      "</defs>" +
      '<circle cx="100" cy="94" r="78" fill="none" stroke="url(#xerosBrassGrad)" stroke-width="1.8" opacity="0.72"/>' +
      '<circle cx="100" cy="94" r="72" fill="none" stroke="url(#xerosSteelGrad)" stroke-width="1.2" stroke-dasharray="6 6" opacity="0.6"/>' +
      '<g clip-path="url(#xerosGlobeClip)">' +
      '<circle cx="100" cy="94" r="62" fill="rgba(9, 22, 31, 0.88)" stroke="url(#xerosSteelGrad)" stroke-width="2.2"/>' +
      '<g class="xeros-helm-spin" stroke="#5aa3b8" stroke-width="1.2" fill="none" opacity="0.62">' +
      '<ellipse cx="100" cy="94" rx="22" ry="62"/>' +
      '<ellipse cx="100" cy="94" rx="44" ry="62"/>' +
      '<line x1="38" y1="94" x2="162" y2="94"/>' +
      '<line x1="42" y1="68" x2="158" y2="68"/>' +
      '<line x1="42" y1="120" x2="158" y2="120"/>' +
      "</g>" +
      '<path d="M36 124 Q58 116 80 124 T124 124 T168 124 L168 160 L36 160 Z" fill="rgba(23, 88, 107, 0.65)"/>' +
      '<path d="M36 124 Q58 116 80 124 T124 124 T168 124" fill="none" stroke="#6ab3c7" stroke-width="2"/>' +
      "</g>" +
      '<circle cx="100" cy="94" r="62" fill="none" stroke="url(#xerosBrassGrad)" stroke-width="2.4"/>' +
      '<path d="M56 124 L144 124 L132 142 L68 142 Z" fill="rgba(11, 22, 30, 0.94)" stroke="url(#xerosBrassGrad)" stroke-width="2"/>' +
      '<rect x="74" y="112" width="30" height="12" rx="2" fill="rgba(23, 88, 107, 0.9)" stroke="#e6eef3" stroke-width="1.2"/>' +
      '<circle cx="118" cy="92" r="7.5" fill="url(#xerosBrassGrad)"/>' +
      '<path d="M108 122 L111 103 C111 100 125 100 125 103 L128 122 Z" fill="url(#xerosBrassGrad)"/>' +
      '<path d="M111 109 L94 96" stroke="#e6eef3" stroke-width="3.2" stroke-linecap="round"/>' +
      '<circle cx="92" cy="95" r="5" fill="none" stroke="#e6eef3" stroke-width="2.4"/>' +
      '<path d="M88 92 L92 95" stroke="rgba(9, 22, 31, 0.95)" stroke-width="2.8" stroke-linecap="round"/>' +
      '<path d="M48 162 Q74 154 100 162 T152 162" fill="none" stroke="#5aa3b8" stroke-width="2.2" stroke-linecap="round" opacity="0.88"/>' +
      '<path d="M62 172 Q81 167 100 172 T138 172" fill="none" stroke="url(#xerosBrassGrad)" stroke-width="1.8" stroke-linecap="round" opacity="0.72"/>' +
      "</svg>"
    );
  }

  function renderSvgBrandMark() {
    var svg64 = buildCrestSvg(64);
    var dataSvg = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg64);
    var fav = document.getElementById("xerosFavicon");
    if (fav) fav.href = dataSvg;

    var mark = document.getElementById("xerosBrandMark");
    if (mark) {
      mark.innerHTML = buildCrestSvg(36);
    }
  }

  function applyLogoImage(dataUrl) {
    if (!dataUrl || dataUrl.indexOf("data:image/") !== 0) {
      renderSvgBrandMark();
      return;
    }
    capturedLogoDataUrl = dataUrl;
    saveCachedLogo(dataUrl);

    var fav = document.getElementById("xerosFavicon");
    if (fav) fav.href = dataUrl;

    var mark = document.getElementById("xerosBrandMark");
    if (mark) {
      mark.innerHTML = "";
      var img = document.createElement("img");
      img.src = dataUrl;
      img.alt = "Xeros Docking OS Logo";
      img.style.width = "100%";
      img.style.height = "100%";
      img.style.objectFit = "cover";
      img.style.display = "block";
      img.onerror = function () {
        capturedLogoDataUrl = "";
        try { localStorage.removeItem(LOGO_CACHE_KEY); } catch (e) {}
        renderSvgBrandMark();
      };
      mark.appendChild(img);
    }
  }

  function captureFrameFromVideo(videoEl) {
    if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) return false;
    try {
      var canvas = document.createElement("canvas");
      canvas.width = Math.min(videoEl.videoWidth, 256);
      canvas.height = Math.min(videoEl.videoHeight, 256);
      var ctx = canvas.getContext("2d");
      if (!ctx) return false;
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      var dataUrl = canvas.toDataURL("image/png");
      if (dataUrl && dataUrl.indexOf("data:image/png") === 0 && dataUrl.length > 512) {
        applyLogoImage(dataUrl);
        return true;
      }
    } catch (e) {
      renderSvgBrandMark();
    }
    return false;
  }

  function applyFaviconAndBrandMark() {
    if (capturedLogoDataUrl) {
      applyLogoImage(capturedLogoDataUrl);
      return;
    }
    renderSvgBrandMark();
  }

  function ensureBackgroundStage() {
    if (document.getElementById("xerosBgVectorStage")) return;
    var stage = document.createElement("div");
    stage.id = "xerosBgVectorStage";
    stage.setAttribute("aria-hidden", "true");
    stage.innerHTML =
      '<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">' +
      '<g class="xbg-stroke" opacity="0.55">' +
      '<path d="M-40 760 Q180 730 380 760 T780 760 T1180 760 T1520 760"/>' +
      '<path d="M-40 805 Q220 780 460 805 T940 805 T1480 805"/>' +
      '<circle cx="720" cy="450" r="240"/>' +
      '<ellipse cx="720" cy="450" rx="110" ry="240"/>' +
      '<line x1="480" y1="450" x2="960" y2="450"/>' +
      "</g>" +
      "</svg>";
    document.body.insertBefore(stage, document.body.firstChild);
  }

  function ensureBufferLoader() {
    if (document.getElementById("xerosBufferLoader")) return;
    var loader = document.createElement("div");
    loader.id = "xerosBufferLoader";
    loader.className = "xeros-buffer-loader";
    loader.setAttribute("role", "status");
    loader.setAttribute("aria-live", "polite");
    loader.innerHTML = buildCrestSvg(26) + '<span id="xerosBufferLabel">Syncing...</span>';
    document.body.appendChild(loader);
  }

  function setBuffering(active, label) {
    ensureBufferLoader();
    if (active) bufferCount++;
    else bufferCount = Math.max(0, bufferCount - 1);

    var loader = document.getElementById("xerosBufferLoader");
    var lbl = document.getElementById("xerosBufferLabel");
    if (lbl && label) lbl.textContent = label;
    if (loader) loader.classList.toggle("active", bufferCount > 0);
  }

  function clearSplashTimers() {
    if (splashDismissTimer) { clearTimeout(splashDismissTimer); splashDismissTimer = null; }
    if (splashHardTimer) { clearTimeout(splashHardTimer); splashHardTimer = null; }
  }

  function dismissSplash(immediate) {
    if (splashDismissed) return;
    splashDismissed = true;
    clearSplashTimers();

    var overlay = document.getElementById("xerosSplashOverlay");
    var stage = overlay && overlay.querySelector(".xeros-splash-stage");
    if (!overlay) return;

    if (immediate || !stage) {
      overlay.classList.add("done");
      return;
    }
    stage.classList.add("zooming");
    setTimeout(function () {
      overlay.classList.add("done");
    }, 550);
  }

  function attachVideoSources(videoEl, onExhausted) {
    var idx = 0;
    function tryNext() {
      if (idx >= SPLASH_VIDEO_SOURCES.length) {
        onExhausted();
        return;
      }
      var src = SPLASH_VIDEO_SOURCES[idx++];
      videoEl.src = src;
      videoEl.load();
      var p = videoEl.play();
      if (p && typeof p.catch === "function") {
        p.catch(function () {});
      }
    }
    videoEl.addEventListener("error", tryNext);
    tryNext();
  }

  function ensureSplashOverlay() {
    clearSplashTimers();
    splashDismissed = false;

    var existing = document.getElementById("xerosSplashOverlay");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    var overlay = document.createElement("div");
    overlay.id = "xerosSplashOverlay";
    overlay.innerHTML =
      '<div class="xeros-splash-stage">' +
      '<div class="xeros-splash-emblem" id="xerosSplashEmblem">' +
      '<video id="xerosSplashVideo" autoplay muted playsinline loop preload="auto" style="width:100%;height:100%;object-fit:cover;display:block;"></video>' +
      '<div id="xerosSplashCrestFallback" style="position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;opacity:0.35;">' +
      buildCrestSvg(188) +
      "</div>" +
      "</div>" +
      '<div class="xeros-splash-wordmark">XEROS</div>' +
      '<div class="xeros-splash-caption">SHORE DOCKING COMMAND · OFFLINE VAULT</div>' +
      '<button class="xeros-splash-skip" type="button" id="xerosSplashSkipBtn">Enter Dock</button>' +
      "</div>";
    document.body.appendChild(overlay);

    var videoEl = document.getElementById("xerosSplashVideo");
    var fallbackEl = document.getElementById("xerosSplashCrestFallback");

    if (videoEl) {
      videoEl.addEventListener("loadeddata", function () {
        if (fallbackEl) fallbackEl.style.opacity = "0";
        captureFrameFromVideo(videoEl);
      });
      videoEl.addEventListener("timeupdate", function () {
        if (videoEl.currentTime >= 0.45 && videoEl.currentTime <= 2.4) {
          captureFrameFromVideo(videoEl);
        }
      });
      attachVideoSources(videoEl, function () {
        if (videoEl && videoEl.parentNode) videoEl.parentNode.removeChild(videoEl);
        if (fallbackEl) fallbackEl.style.opacity = "1";
        renderSvgBrandMark();
      });
    }

    var skip = document.getElementById("xerosSplashSkipBtn");
    if (skip) {
      skip.addEventListener("click", function () {
        captureFrameFromVideo(videoEl);
        dismissSplash(true);
      });
    }
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) {
        captureFrameFromVideo(videoEl);
        dismissSplash(true);
      }
    });

    splashDismissTimer = setTimeout(function () {
      captureFrameFromVideo(videoEl);
      dismissSplash(false);
    }, SPLASH_MIN_MS);

    splashHardTimer = setTimeout(function () {
      dismissSplash(true);
    }, SPLASH_MAX_MS);
  }

  function init() {
    applyFaviconAndBrandMark();
    ensureBackgroundStage();
    ensureBufferLoader();
    ensureSplashOverlay();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.XerosBg = {
    setBuffering: setBuffering,
    dismissSplash: dismissSplash,
    replaySplash: ensureSplashOverlay,
    getCapturedLogo: function () { return capturedLogoDataUrl; }
  };
})(typeof window !== "undefined" ? window : globalThis);
