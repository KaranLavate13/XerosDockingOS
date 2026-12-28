/* Xeros Docking OS — Dual-Layer Tactical Maritime Map & Role Process Desk (xeros-map.js)
   100% Offline-Capable: Local Vendor Leaflet + Online Esri Satellite with Automatic
   Zero-Dependency Interactive Offline SVG Maritime Vector Map Fallback,
   Region Auto-Detection, Enlarged Demo Pins & Role-Tailored Operations Desk. */

(function (global) {
  "use strict";

  var PINS_PREFIX = "xeros_docking_os_map_pins_";
  var THEME_KEY = "xeros_docking_os_theme_v1";
  var MAP_MODE_KEY = "xeros_docking_os_map_mode_v1";

  var leafletMap = null;
  var leafletMarkers = {};
  var leafletLoading = false;
  var leafletLoaded = false;
  var leafletFailed = false;
  var selectedPinId = "";
  var svgView = { x: 430, y: 120, w: 320, h: 160 };

  var WORLD_POLYGONS = [
    "55,62 95,52 155,58 215,72 248,96 268,125 256,154 235,176 226,195 215,214 232,226 222,235 202,222 186,204 176,184 152,162 130,136 105,112 72,96 52,82",
    "318,22 368,20 392,42 374,76 342,84 324,62",
    "244,234 276,228 312,248 344,274 352,306 334,344 308,386 286,422 272,418 264,376 258,332 246,294 238,262",
    "466,118 486,98 518,86 558,74 596,76 618,92 612,118 586,128 564,142 544,140 526,150 502,148 484,154 468,144",
    "472,98 486,96 490,114 474,118",
    "468,162 508,156 556,162 592,174 612,202 642,224 634,256 612,286 594,328 564,368 542,366 528,332 518,292 504,264 476,256 456,232 454,196",
    "624,306 636,304 634,334 622,336",
    "582,138 618,128 656,116 710,92 786,80 864,86 922,102 908,130 868,148 846,174 824,198 794,218 776,238 758,222 746,204 724,206 706,228 688,204 670,186 648,184 628,202 606,192 596,170 578,156",
    "868,136 882,140 878,164 862,170",
    "766,248 790,264 784,274 758,256",
    "792,276 824,280 822,288 790,284",
    "808,244 832,246 830,270 806,268",
    "838,206 850,214 848,236 834,230",
    "812,306 854,296 894,308 916,338 906,374 878,386 842,374 810,362 802,334",
    "946,382 960,378 954,406 940,404"
  ];

  var SHIPPING_CHOKEPOINTS = [
    { name: "Suez", lat: 30.0, lng: 32.5 },
    { name: "Hormuz", lat: 26.5, lng: 56.3 },
    { name: "Malacca", lat: 2.5, lng: 101.2 },
    { name: "Gibraltar", lat: 35.9, lng: -5.6 },
    { name: "Panama", lat: 9.1, lng: -79.7 }
  ];

  function esc(val) {
    return String(val === null || val === undefined ? "" : val)
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function uid(prefix) {
    return prefix + "-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  function getWorkspaceId() {
    return global.XerosWorkspaces && typeof global.XerosWorkspaces.getActiveWorkspaceId === "function"
      ? global.XerosWorkspaces.getActiveWorkspaceId()
      : "WS-DEFAULT";
  }

  function getSession() {
    return global.XerosAuth && typeof global.XerosAuth.getSession === "function" ? global.XerosAuth.getSession() : null;
  }

  function getActiveRole(sess) {
    if (!sess) return "";
    return global.XerosAuth && typeof global.XerosAuth.getActiveRole === "function"
      ? global.XerosAuth.getActiveRole(sess)
      : (sess.assignedRole || sess.role);
  }

  function getPerms(role) {
    if (global.XerosAuth && typeof global.XerosAuth.getPermissions === "function") {
      return global.XerosAuth.getPermissions(role);
    }
    return { routes: ["overview"], readOnly: true, canViewBudgetsAndCompetingBids: false };
  }

  function getAppState() {
    return global.XerosApp && typeof global.XerosApp.getState === "function" ? global.XerosApp.getState() : null;
  }

  function getActiveEvent() {
    return global.XerosApp && typeof global.XerosApp.getActiveEvent === "function" ? global.XerosApp.getActiveEvent() : null;
  }

  function notify(msg, isErr) {
    if (global.XerosApp && typeof global.XerosApp.notify === "function") {
      global.XerosApp.notify(msg, Boolean(isErr));
    }
  }

  /* -------------------- Theme Switcher & Topbar Identity -------------------- */
  function applyTheme(theme) {
    var dark = theme === "dark";
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    document.body.classList.toggle("xeros-dark-mode", dark);
    document.body.classList.toggle("xeros-comfort-light", !dark);
    try { localStorage.setItem(THEME_KEY, dark ? "dark" : "light"); } catch (e) {}
    var btn = document.getElementById("xerosThemeToggleBtn");
    if (btn) btn.textContent = dark ? "Light Mode" : "Dark Mode";
  }

  function ensureThemeAndIdentity(sess) {
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "light") applyTheme(saved);
    } catch (e) {}

    var controls = document.querySelector(".topbar-controls");
    if (controls && !document.getElementById("xerosThemeToggleBtn")) {
      var tBtn = document.createElement("button");
      tBtn.id = "xerosThemeToggleBtn";
      tBtn.className = "btn btn-sm";
      tBtn.type = "button";
      tBtn.textContent = document.body.classList.contains("xeros-dark-mode") ? "Light Mode" : "Dark Mode";
      tBtn.addEventListener("click", function () {
        applyTheme(document.body.classList.contains("xeros-dark-mode") ? "light" : "dark");
        if (leafletMap) {
          setTimeout(function () { try { leafletMap.invalidateSize(); } catch (e) {} }, 120);
        }
      });
      var logoutBtn = document.getElementById("xerosLogoutBtn");
      if (logoutBtn && logoutBtn.parentNode === controls) controls.insertBefore(tBtn, logoutBtn);
      else controls.appendChild(tBtn);
    }

    var brand = document.querySelector(".topbar .brand");
    var idBox = document.getElementById("xerosBrandIdentity");
    if (!sess) {
      if (idBox) idBox.remove();
      return;
    }
    var role = getActiveRole(sess);
    if (brand && !idBox) {
      idBox = document.createElement("div");
      idBox.id = "xerosBrandIdentity";
      idBox.className = "xeros-brand-identity";
      brand.appendChild(idBox);
    }
    if (idBox) {
      idBox.innerHTML =
        '<span class="xeros-id-name">' + esc(sess.displayName || sess.loginId) + "</span>" +
        '<span class="xeros-id-role">' + esc(role) + (sess.isOwnerMaster ? " · Owner" : "") + "</span>";
    }
  }

  /* -------------------- Pins Storage & Demo Seeder -------------------- */
  function pinsKey() { return PINS_PREFIX + getWorkspaceId(); }

  function loadPins() {
    try {
      var parsed = JSON.parse(localStorage.getItem(pinsKey()) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function savePins(list) {
    try { localStorage.setItem(pinsKey(), JSON.stringify(list)); } catch (e) {}
  }

  function seedDemoPins() {
    var pins = [
      { id: "PIN-DEMO-UAE", name: "Drydock World Coastal Yard (Dock #2)", type: "Shipyard", lat: 25.2528, lng: 55.2708, region: "UAE / Middle East", notes: "Active Project DD-2026-HORIZON · 240m × 40m × 12.5m" },
      { id: "PIN-DEMO-VSL", name: "MT VALAD HORIZON (IMO 9842110)", type: "Vessel", lat: 25.2680, lng: 55.2490, region: "UAE / Middle East", notes: "183m Product Tanker · Special Survey · In Graving Dock 2" },
      { id: "PIN-DEMO-SG", name: "Keppel Tuas Shipyard (Tuas Dock 1)", type: "Shipyard", lat: 1.2644, lng: 103.6352, region: "Singapore", notes: "Historical DD-2024-HORIZON · 250m × 42m × 13.0m" },
      { id: "PIN-DEMO-IN", name: "Cochin Shipyard Limited (Dry Dock 1)", type: "Shipyard", lat: 9.9562, lng: 76.2903, region: "India", notes: "Planned DD-2026-CREST (MV BHARAT CREST) · 255m × 42.8m" },
      { id: "PIN-DEMO-HQ", name: "Valad Maritime Technical HQ", type: "Office", lat: 19.1663, lng: 72.9526, region: "India", notes: "Shore Technical Superintendency & Commercial Desk (Mumbai)" }
    ];
    savePins(pins);
    selectedPinId = pins[0].id;
    return pins;
  }

  function getMergedPins() {
    var stored = loadPins();
    var st = getAppState();
    var merged = stored.slice();
    if (st && Array.isArray(st.events)) {
      st.events.forEach(function (ev) {
        if (ev.lat && ev.lng && !merged.some(function (p) { return p.eventId === ev.id || (Math.abs(p.lat - ev.lat) < 0.02 && Math.abs(p.lng - ev.lng) < 0.02); })) {
          merged.push({
            id: "EVT-PIN-" + ev.id,
            eventId: ev.id,
            name: (ev.appointedYard || ev.dockingCode) + " (" + ev.dockingCode + ")",
            type: "Shipyard",
            lat: Number(ev.lat),
            lng: Number(ev.lng),
            region: global.XerosCompliance ? global.XerosCompliance.detectRegion(ev) : (ev.dockRegion || "Global IMO / Class"),
            notes: (ev.dockBerth || "Dock Slot") + " · " + (ev.surveyScope || "Dry-Docking")
          });
        }
      });
    }
    return merged;
  }

  function getPreferredMapMode() {
    try {
      var saved = localStorage.getItem(MAP_MODE_KEY);
      if (saved === "vector" || saved === "satellite") return saved;
    } catch (e) {}
    return "satellite";
  }

  function setPreferredMapMode(mode) {
    try { localStorage.setItem(MAP_MODE_KEY, mode); } catch (e) {}
  }

  function shouldUseOfflineVector() {
    if (getPreferredMapMode() === "vector") return true;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
    if (leafletFailed) return true;
    return false;
  }

  /* -------------------- Projection Helpers (Offline Vector Map) -------------------- */
  function projectLatLng(lat, lng) {
    var x = ((Number(lng) + 180) / 360) * 1000;
    var y = ((90 - Number(lat)) / 180) * 500;
    return { x: Math.max(4, Math.min(996, x)), y: Math.max(4, Math.min(496, y)) };
  }

  function clampSvgView() {
    svgView.w = Math.max(70, Math.min(1000, svgView.w));
    svgView.h = svgView.w * 0.5;
    svgView.x = Math.max(0, Math.min(1000 - svgView.w, svgView.x));
    svgView.y = Math.max(0, Math.min(500 - svgView.h, svgView.y));
  }

  function focusSvgOnPin(pin) {
    if (!pin) return;
    var pt = projectLatLng(pin.lat, pin.lng);
    svgView.w = 180;
    svgView.h = 90;
    svgView.x = pt.x - svgView.w / 2;
    svgView.y = pt.y - svgView.h / 2;
    clampSvgView();
  }

  function pinColor(type) {
    if (type === "Vessel") return "#5ec2cf";
    if (type === "Office") return "#cfa25a";
    return "#1e8f61";
  }

  /* -------------------- Offline Interactive Vector Map Renderer -------------------- */
  function renderOfflineVectorMap(canvas, pins) {
    destroyLeaflet();
    canvas.innerHTML = "";
    var isDark = document.body.classList.contains("xeros-dark-mode");
    var landFill = isDark ? "rgba(28, 48, 62, 0.92)" : "rgba(166, 180, 174, 0.92)";
    var landStroke = isDark ? "rgba(94, 194, 207, 0.36)" : "rgba(22, 97, 112, 0.38)";
    var gridStroke = isDark ? "rgba(162, 200, 210, 0.12)" : "rgba(23, 35, 43, 0.11)";
    var labelFill = isDark ? "#98aeb5" : "#3a4c56";

    clampSvgView();

    var wrap = document.createElement("div");
    wrap.className = "xeros-offline-map-wrap";

    var modeLabel = (typeof navigator !== "undefined" && navigator.onLine === false)
      ? "Offline Tactical Vector Chart · 0 KB Network"
      : "Tactical Vector Chart · Local Offline Mode";

    var gridLines = [];
    var gx, gy;
    for (gx = 100; gx < 1000; gx += 100) gridLines.push('<line x1="' + gx + '" y1="0" x2="' + gx + '" y2="500" stroke="' + gridStroke + '" stroke-width="0.6" />');
    for (gy = 50; gy < 500; gy += 50) gridLines.push('<line x1="0" y1="' + gy + '" x2="1000" y2="' + gy + '" stroke="' + gridStroke + '" stroke-width="0.6" />');

    var polySvg = WORLD_POLYGONS.map(function (pts) { return '<polygon points="' + pts + '" fill="' + landFill + '" stroke="' + landStroke + '" stroke-width="0.9" />'; }).join("");
    var chokeSvg = SHIPPING_CHOKEPOINTS.map(function (c) {
      var p = projectLatLng(c.lat, c.lng);
      return '<g opacity="0.75"><circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="1.8" fill="#cfa25a" /><text x="' + (p.x + 3.2).toFixed(1) + '" y="' + (p.y + 1.2).toFixed(1) + '" fill="' + labelFill + '" font-size="4.4" font-family="monospace">' + esc(c.name) + "</text></g>";
    }).join("");

    var pinSvg = pins.map(function (pin) {
      var pt = projectLatLng(pin.lat, pin.lng);
      var col = pinColor(pin.type);
      var isSel = pin.id === selectedPinId;
      return '<g class="xeros-svg-pin" data-pin-id="' + esc(pin.id) + '" style="cursor:pointer;">' +
        (isSel ? '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="9.5" fill="none" stroke="' + col + '" stroke-width="1.2" opacity="0.68" />' : "") +
        '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="' + (isSel ? "5.2" : "4.0") + '" fill="' + col + '" stroke="#f4efe4" stroke-width="1.2" />' +
        '<text x="' + (pt.x + 7).toFixed(1) + '" y="' + (pt.y + 1.8).toFixed(1) + '" fill="' + (isDark ? "#e8e3d8" : "#17232b") + '" font-size="5.8" font-weight="700" font-family="Arial,sans-serif">' + esc(pin.name.slice(0, 26)) + "</text></g>";
    }).join("");

    var selectedPin = pins.find(function (p) { return p.id === selectedPinId; }) || pins[0] || null;
    var infoCard = selectedPin
      ? '<div style="position:absolute;left:10px;bottom:10px;z-index:6;max-width:74%;padding:8px 11px;border-radius:11px;background:var(--glass-popup);backdrop-filter:blur(10px);border:1px solid var(--rim-cool);font-size:11.5px;line-height:1.35;">' +
          '<div style="font-weight:700;color:var(--text);">' + esc(selectedPin.name) + ' <span class="badge badge-primary" style="margin-left:4px;">' + esc(selectedPin.type) + "</span></div>" +
          '<div class="mono" style="color:var(--text-muted);font-size:10.5px;">' + Number(selectedPin.lat).toFixed(4) + ", " + Number(selectedPin.lng).toFixed(4) + " · Region: " + esc(selectedPin.region || "Global IMO / Class") + "</div>" +
          (selectedPin.notes ? '<div style="color:var(--text-muted);margin-top:2px;">' + esc(selectedPin.notes) + "</div>" : "") +
        "</div>"
      : "";

    wrap.innerHTML =
      '<div class="xeros-offline-map-badge">' + esc(modeLabel) + "</div>" +
      infoCard +
      '<div class="xeros-offline-map-controls"><button class="btn btn-sm" type="button" data-vmap-act="in">+</button><button class="btn btn-sm" type="button" data-vmap-act="out">−</button><button class="btn btn-sm" type="button" data-vmap-act="reset">World</button></div>' +
      '<svg class="xeros-offline-map-svg" viewBox="' + svgView.x.toFixed(1) + " " + svgView.y.toFixed(1) + " " + svgView.w.toFixed(1) + " " + svgView.h.toFixed(1) + '" preserveAspectRatio="xMidYMid slice">' +
      gridLines.join("") + '<line x1="0" y1="250" x2="1000" y2="250" stroke="' + landStroke + '" stroke-width="0.7" stroke-dasharray="4 4" />' + polySvg + chokeSvg + pinSvg + "</svg>";

    canvas.appendChild(wrap);

    var svgEl = wrap.querySelector("svg");
    function updateViewBox() {
      clampSvgView();
      if (svgEl) svgEl.setAttribute("viewBox", svgView.x.toFixed(1) + " " + svgView.y.toFixed(1) + " " + svgView.w.toFixed(1) + " " + svgView.h.toFixed(1));
    }

    wrap.querySelectorAll("[data-vmap-act]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var act = btn.getAttribute("data-vmap-act"), cx = svgView.x + svgView.w / 2, cy = svgView.y + svgView.h / 2;
        if (act === "in") svgView.w *= 0.72;
        else if (act === "out") svgView.w *= 1.38;
        else svgView = { x: 0, y: 0, w: 1000, h: 500 };
        svgView.h = svgView.w * 0.5; svgView.x = cx - svgView.w / 2; svgView.y = cy - svgView.h / 2;
        updateViewBox();
      });
    });

    wrap.querySelectorAll(".xeros-svg-pin").forEach(function (g) {
      g.addEventListener("click", function (e) {
        e.stopPropagation();
        selectedPinId = g.getAttribute("data-pin-id") || "";
        var sel = document.getElementById("xerosMapTargetSelect");
        if (sel) { sel.value = selectedPinId; sel.dispatchEvent(new Event("change", { bubbles: true })); }
        renderOfflineVectorMap(canvas, pins);
      });
    });

    var dragging = false, startX = 0, startY = 0, origX = 0, origY = 0;
    wrap.addEventListener("mousedown", function (e) { if (!e.target.closest("button,.xeros-svg-pin")) { dragging = true; startX = e.clientX; startY = e.clientY; origX = svgView.x; origY = svgView.y; } });
    window.addEventListener("mousemove", function (e) { if (!dragging) return; var r = wrap.getBoundingClientRect(); if (!r.width || !r.height) return; svgView.x = origX - ((e.clientX - startX) / r.width) * svgView.w; svgView.y = origY - ((e.clientY - startY) / r.height) * svgView.h; updateViewBox(); });
    window.addEventListener("mouseup", function () { dragging = false; });
    wrap.addEventListener("wheel", function (e) { e.preventDefault(); var cx = svgView.x + svgView.w / 2, cy = svgView.y + svgView.h / 2; svgView.w *= e.deltaY > 0 ? 1.15 : 0.85; svgView.h = svgView.w * 0.5; svgView.x = cx - svgView.w / 2; svgView.y = cy - svgView.h / 2; updateViewBox(); }, { passive: false });
  }

  /* -------------------- Online Leaflet Satellite Engine -------------------- */
  function destroyLeaflet() {
    if (leafletMap) { try { leafletMap.remove(); } catch (e) {} leafletMap = null; leafletMarkers = {}; }
  }

  function ensureLeafletAssets(onReady, onFail) {
    if (typeof global.L !== "undefined") { leafletLoaded = true; return onReady(); }
    if (leafletFailed) return onFail();
    if (leafletLoading) return setTimeout(function () { if (typeof global.L !== "undefined") onReady(); else onFail(); }, 900);
    leafletLoading = true;

    function loadScript(src, fallbackSrc) {
      var s = document.createElement("script"); s.src = src; s.async = true;
      s.onload = function () { leafletLoading = false; leafletLoaded = typeof global.L !== "undefined"; if (leafletLoaded) onReady(); else { leafletFailed = true; onFail(); } };
      s.onerror = function () { if (fallbackSrc && navigator.onLine !== false) loadScript(fallbackSrc, null); else { leafletLoading = false; leafletFailed = true; onFail(); } };
      document.head.appendChild(s);
    }
    if (!document.querySelector('link[data-xeros-leaflet="1"]')) {
      var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "vendor/leaflet.css"; l.setAttribute("data-xeros-leaflet", "1");
      l.onerror = function () { if (navigator.onLine !== false) l.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"; };
      document.head.appendChild(l);
    }
    loadScript("vendor/leaflet.js", "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js");
  }

  function renderSatelliteMap(canvas, pins) {
    destroyLeaflet(); canvas.innerHTML = "";
    try {
      var L = global.L, centerPin = pins.find(function (p) { return p.id === selectedPinId; }) || pins[0] || { lat: 20.0, lng: 60.0 };
      leafletMap = L.map(canvas, { zoomControl: true, attributionControl: false }).setView([centerPin.lat, centerPin.lng], pins.length ? 4 : 2);
      var tileLayer = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18 });
      var tileErrors = 0;
      tileLayer.on("tileerror", function () { tileErrors++; if (tileErrors >= 4) { setPreferredMapMode("vector"); renderOfflineVectorMap(canvas, pins); } });
      tileLayer.addTo(leafletMap);
      leafletMarkers = {};
      pins.forEach(function (pin) {
        var marker = L.circleMarker([pin.lat, pin.lng], { radius: pin.id === selectedPinId ? 9 : 7, fillColor: pinColor(pin.type), color: "#f4efe4", weight: 2, opacity: 1, fillOpacity: 0.92 }).addTo(leafletMap);
        marker.bindPopup("<strong>" + esc(pin.name) + "</strong><br/><span>" + esc(pin.type) + " · " + esc(pin.region || "Global") + "</span>");
        marker.on("click", function () { selectedPinId = pin.id; });
        leafletMarkers[pin.id] = marker;
      });
      setTimeout(function () { if (leafletMap) leafletMap.invalidateSize(); }, 120);
    } catch (e) { renderOfflineVectorMap(canvas, pins); }
  }

  function renderMapCanvas(pins) {
    var canvas = document.getElementById("xerosSatMapCanvas");
    if (!canvas) return;
    if (shouldUseOfflineVector()) return renderOfflineVectorMap(canvas, pins);
    ensureLeafletAssets(function () { var c = document.getElementById("xerosSatMapCanvas"); if (c) renderSatelliteMap(c, pins); }, function () { var c = document.getElementById("xerosSatMapCanvas"); if (c) renderOfflineVectorMap(c, pins); });
  }

  function openPinModal() {
    var perms = getPerms(getActiveRole(getSession()));
    if (perms.readOnly) return notify("Pinning restricted for Read-Only role.", true);
    if (!global.XerosApp || typeof global.XerosApp.openModal !== "function") return;
    global.XerosApp.openModal("Pin Shipyard, Vessel or Office", '<div class="form-grid"><div class="field"><label>Name *</label><input id="mpName" type="text" /></div><div class="field"><label>Type</label><select id="mpType"><option>Shipyard</option><option>Vessel</option><option>Office</option></select></div><div class="field"><label>Lat *</label><input id="mpLat" type="number" step="0.0001" /></div><div class="field"><label>Lng *</label><input id="mpLng" type="number" step="0.0001" /></div><div class="field" style="grid-column:1/-1;"><label>Notes</label><input id="mpNotes" type="text" /></div></div>', [{
      label: "Save Pin", primary: true,
      onClick: function () {
        var name = (document.getElementById("mpName") || {}).value.trim(), lat = Number((document.getElementById("mpLat") || {}).value), lng = Number((document.getElementById("mpLng") || {}).value);
        if (!name || Number.isNaN(lat) || Number.isNaN(lng)) return notify("Name, Latitude, and Longitude are required.", true);
        var region = global.XerosCompliance ? global.XerosCompliance.detectRegion({ appointedYard: name, lat: lat, lng: lng }) : "Global IMO / Class";
        var list = loadPins(), pin = { id: uid("PIN"), name: name, type: (document.getElementById("mpType") || {}).value || "Shipyard", lat: lat, lng: lng, region: region, notes: (document.getElementById("mpNotes") || {}).value.trim() };
        list.unshift(pin); savePins(list); selectedPinId = pin.id; focusSvgOnPin(pin); global.XerosApp.closeModal(); refresh();
      }
    }]);
  }

  function buildRoleProcessSteps(role, st, ev) {
    var evId = ev ? ev.id : "";
    var jobs = st && evId ? (st.jobs || []).filter(function (j) { return j.eventId === evId; }) : [];
    var noms = st && evId ? (st.nominations || []).filter(function (n) { return n.eventId === evId && (!n.disposition || n.disposition === "Pending"); }) : [];
    var vos = st && evId ? (st.variations || []).filter(function (v) { return v.eventId === evId && ["Raised", "Priced", "Reviewed"].indexOf(v.status) !== -1; }) : [];
    var rdyExp = st && evId ? (st.readiness || []).filter(function (r) { return r.eventId === evId && r.applicable !== false && (r.status === "Expired" || r.status === "Withdrawn" || (global.XerosRules && global.XerosRules.isExpired(r.validUntil))); }) : [];
    var vaultCount = global.XerosVault ? global.XerosVault.list(getWorkspaceId()).length : 0;

    if (role === "Superintendent") return [{ title: "Technical Spec Approvals", sub: jobs.filter(function (j) { return j.scopeStatus === "Technical Review"; }).length + " awaiting", btn: "Scope", route: "scope" }, { title: "Yard Comparison & VOs", sub: vos.length + " pending VO(s)", btn: "Tenders", route: "tenders" }, { title: "Certs & Machinery", sub: rdyExp.length + " alert(s)", btn: "Execution", route: "execution" }, { title: "Vault & Letterhead", sub: vaultCount + " file(s)", btn: "Vault", route: "documents" }];
    if (role === "Administrator and auditor") return [{ title: "Audit Chain", sub: (st ? (st.auditLogs || []).length : 0) + " records", btn: "Closeout", route: "closeout" }, { title: "Vault", sub: vaultCount + " file(s)", btn: "Vault", route: "documents" }, { title: "Users & Workspaces", sub: "Provision accounts", btn: "Admin", action: "admin" }];
    return [{ title: "Shore Yards & Fitment", sub: "5 docks · repeat ships", btn: "Vessels", route: "vessels" }, { title: "Nominations & Specs", sub: noms.length + " pending · " + jobs.length + " job(s)", btn: "Scope", route: "scope" }, { title: "Certs & Machinery", sub: rdyExp.length + " alert(s)", btn: "Execution", route: "execution" }, { title: "Vault & Exports", sub: vaultCount + " file(s)", btn: "Docs Hub", route: "documents" }, { title: "DB & AMOS Map", sub: "Offline / REST", btn: "Connect", route: "connect" }];
  }

  function refresh() {
    var sess = getSession();
    ensureThemeAndIdentity(sess);
    if (!sess) { destroyLeaflet(); return; }
    var hash = window.location.hash.replace(/^#/, "") || "overview";
    if (hash !== "overview") { destroyLeaflet(); return; }
    var root = document.getElementById("viewRoot");
    if (!root || root.querySelector("#xerosLoginForm")) return;

    var existing = document.getElementById("xerosOverviewSplitGrid");
    if (existing) existing.remove();

    var pins = getMergedPins();
    if (!selectedPinId && pins.length) { selectedPinId = pins[0].id; focusSvgOnPin(pins[0]); }
    var role = getActiveRole(sess), perms = getPerms(role), st = getAppState(), ev = getActiveEvent(), steps = buildRoleProcessSteps(role, st, ev), isVector = shouldUseOfflineVector();

    var grid = document.createElement("div");
    grid.id = "xerosOverviewSplitGrid";
    grid.className = "xeros-split-map-grid";
    grid.innerHTML =
      '<div class="card" id="xerosSatMapCard" style="display:flex;flex-direction:column;gap:10px;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;"><div><strong>Global Shipyard & Vessel Tactical Map</strong><div class="section-desc">Online Satellite with automatic Offline Vector fallback & region detection.</div></div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><select id="xerosMapTargetSelect" aria-label="Map Target">' + (pins.length ? pins.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === selectedPinId ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") : '<option value="">No pins</option>') + '</select><button class="btn btn-sm" id="xerosMapZoomBtn" type="button"' + (!pins.length ? " disabled" : "") + '>Zoom</button>' + (!perms.readOnly ? '<button class="btn btn-primary btn-sm" id="xerosMapPinBtn" type="button">+ Pin</button>' : "") + '<button class="btn btn-sm" id="xerosMapModeBtn" type="button">' + (isVector ? "Satellite" : "Offline Vector") + '</button></div></div><div id="xerosSatMapCanvas"></div></div>' +
      '<div class="card xeros-role-side-panel"><div><strong>Role Process Desk — ' + esc(role) + '</strong><div class="section-desc">Guided sequence for your active role.</div></div>' + steps.map(function (s, idx) { return '<div class="xeros-step-row"><div><strong>' + (idx + 1) + ". " + esc(s.title) + '</strong><div class="section-desc">' + esc(s.sub) + '</div></div><button class="btn btn-sm" type="button" data-desk-route="' + esc(s.route || "") + '" data-desk-action="' + esc(s.action || "") + '">' + esc(s.btn) + "</button></div>"; }).join("") + "</div>";

    var kpiGrid = root.querySelector(".kpi-grid");
    if (kpiGrid && kpiGrid.parentNode === root) root.insertBefore(grid, kpiGrid.nextSibling); else root.appendChild(grid);

    var targetSel = grid.querySelector("#xerosMapTargetSelect");
    if (targetSel) targetSel.addEventListener("change", function (e) { selectedPinId = e.target.value; });
    var zoomBtn = grid.querySelector("#xerosMapZoomBtn");
    if (zoomBtn) zoomBtn.addEventListener("click", function () { var pin = pins.find(function (p) { return p.id === selectedPinId; }) || pins[0]; if (!pin) return; if (leafletMap && !shouldUseOfflineVector()) { leafletMap.setView([pin.lat, pin.lng], 12, { animate: true }); if (leafletMarkers[pin.id]) leafletMarkers[pin.id].openPopup(); } else { focusSvgOnPin(pin); renderMapCanvas(pins); } });
    var pinBtn = grid.querySelector("#xerosMapPinBtn"); if (pinBtn) pinBtn.addEventListener("click", openPinModal);
    var modeBtn = grid.querySelector("#xerosMapModeBtn");
    if (modeBtn) modeBtn.addEventListener("click", function () { var next = shouldUseOfflineVector() ? "satellite" : "vector"; if (next === "satellite" && navigator.onLine === false) return notify("Offline — Tactical Vector Chart remains active.", false); leafletFailed = false; setPreferredMapMode(next); refresh(); });
    grid.querySelectorAll("[data-desk-route]").forEach(function (btn) { btn.addEventListener("click", function () { if (btn.getAttribute("data-desk-action") === "admin" && global.XerosUI) return global.XerosUI.openAdminModal("users"); var r = btn.getAttribute("data-desk-route"); if (r && global.XerosApp) global.XerosApp.navigate(r); }); });
    if (global.XerosUI && typeof global.XerosUI.upgradeSelects === "function") global.XerosUI.upgradeSelects(grid);
    renderMapCanvas(pins);
  }

  window.addEventListener("online", function () { if (getPreferredMapMode() === "satellite") { leafletFailed = false; refresh(); } });
  window.addEventListener("offline", refresh);

  global.XerosMap = { refresh: refresh, seedDemoPins: seedDemoPins, openPinModal: openPinModal };
})(typeof window !== "undefined" ? window : globalThis);
