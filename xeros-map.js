/* Xeros Docking OS — Satellite Map, Role Process Desk, Theme & Identity (xeros-map.js)
   Workspace-isolated pins, Leaflet Esri satellite imagery + country borders,
   non-flickering in-place updates, Soft Day / Dark theme sync & topbar identity banner. */

(function (global) {
  "use strict";

  var LEGACY_PINS_KEY = "xeros_docking_os_map_pins_v1";
  var THEME_KEY = "xeros_docking_os_theme_v1";
  var LEAFLET_CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
  var LEAFLET_JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
  var ESRI_SAT_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
  var ESRI_LABELS_URL = "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
  var COUNTRIES_GEOJSON = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson";

  var mapInstance = null;
  var markersLayer = null;
  var bordersLayer = null;
  var leafletPromise = null;
  var cachedCountriesGeo = null;
  var isMounting = false;
  var mountedCanvasRef = null;

  function uid(prefix) {
    return prefix + "-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 5).toUpperCase();
  }

  function esc(val) {
    return String(val === null || val === undefined ? "" : val)
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function getWorkspaceId() {
    if (global.XerosWorkspaces && typeof global.XerosWorkspaces.getActiveWorkspaceId === "function") {
      return global.XerosWorkspaces.getActiveWorkspaceId();
    }
    return "WS-DEFAULT";
  }

  function getPinsStorageKey() {
    var wsId = getWorkspaceId();
    return wsId === "WS-DEFAULT" ? LEGACY_PINS_KEY : ("xeros_docking_os_map_pins_" + wsId);
  }

  function loadTheme() {
    try {
      return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
    } catch (e) {
      return "light";
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme === "dark" ? "dark" : "light");
    } catch (e) {}
  }

  function loadPins() {
    try {
      var parsed = JSON.parse(localStorage.getItem(getPinsStorageKey()) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function savePins(pins) {
    try {
      localStorage.setItem(getPinsStorageKey(), JSON.stringify(pins));
    } catch (e) {}
  }

  function getSession() {
    return global.XerosAuth && typeof global.XerosAuth.getSession === "function" ? global.XerosAuth.getSession() : null;
  }

  function getActiveRole(sess) {
    if (!sess) return "";
    if (global.XerosAuth && typeof global.XerosAuth.getActiveRole === "function") {
      return global.XerosAuth.getActiveRole(sess);
    }
    return sess.isOwnerMaster ? sess.role : (sess.assignedRole || sess.role);
  }

  function getDisplayName(sess) {
    if (!sess) return "";
    if (sess.displayName) return String(sess.displayName).trim();
    if (sess.name) return String(sess.name).trim();
    var raw = String(sess.loginId || "").trim();
    var first = raw.split(".")[0] || raw || "User";
    return first.charAt(0).toUpperCase() + first.slice(1);
  }

  function getPerms(role) {
    if (global.XerosAuth && typeof global.XerosAuth.getPermissions === "function") {
      return global.XerosAuth.getPermissions(role);
    }
    return { routes: ["overview"], readOnly: true };
  }

  function getAppState() {
    return global.XerosApp && typeof global.XerosApp.getState === "function" ? global.XerosApp.getState() : null;
  }

  function notifyMsg(msg, isError) {
    if (global.XerosApp && typeof global.XerosApp.notify === "function") {
      global.XerosApp.notify(msg, Boolean(isError));
      return;
    }
    var banner = document.getElementById("globalBanner");
    var txt = document.getElementById("globalBannerText");
    if (banner && txt) {
      txt.textContent = msg;
      banner.classList.remove("hidden", "error", "ok");
      banner.classList.add(isError ? "error" : "ok");
    }
  }

  /* -------------------- Theme & Topbar Identity -------------------- */
  function getBorderStyle(isDark) {
    return isDark
      ? { color: "#93c5fd", weight: 1.2, opacity: 0.85, fillColor: "#1d4ed8", fillOpacity: 0.08 }
      : { color: "#334155", weight: 1.2, opacity: 0.85, fillColor: "#64748b", fillOpacity: 0.14 };
  }

  function applyTheme(theme) {
    var isDark = theme === "dark";
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    document.body.classList.toggle("xeros-dark-mode", isDark);
    document.body.classList.toggle("xeros-comfort-light", !isDark);

    var btn = document.getElementById("xerosThemeToggleBtn");
    if (btn) {
      btn.textContent = isDark ? "Soft Day Mode" : "Dark Mode";
      btn.setAttribute("aria-pressed", isDark ? "true" : "false");
    }

    if (bordersLayer && mapInstance) {
      bordersLayer.setStyle(function () {
        return getBorderStyle(isDark);
      });
    }
  }

  function setTheme(theme) {
    var normalized = theme === "dark" ? "dark" : "light";
    saveTheme(normalized);
    applyTheme(normalized);
  }

  function ensureThemeButton() {
    var controls = document.querySelector(".topbar-controls");
    if (!controls) return;
    var btn = document.getElementById("xerosThemeToggleBtn");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "xerosThemeToggleBtn";
      btn.className = "btn btn-sm";
      btn.type = "button";
      btn.addEventListener("click", function () {
        setTheme(loadTheme() === "dark" ? "light" : "dark");
      });
      var logoutBtn = document.getElementById("xerosLogoutBtn");
      controls.insertBefore(btn, logoutBtn || null);
    }
    applyTheme(loadTheme());
  }

  function syncTopbarIdentity(sess, role) {
    var brand = document.querySelector(".topbar .brand");
    var slot = document.getElementById("xerosBrandIdentityBanner");
    if (!sess || !brand) {
      if (slot) slot.remove();
      return;
    }
    if (!slot) {
      slot = document.createElement("div");
      slot.id = "xerosBrandIdentityBanner";
      slot.className = "xeros-brand-identity";
      brand.appendChild(slot);
    }
    var html =
      '<span class="xeros-id-name">' + esc(getDisplayName(sess)) + "</span>" +
      '<span class="xeros-id-role">' + esc(role) + "</span>";
    if (slot.innerHTML !== html) {
      slot.innerHTML = html;
    }
  }

  /* -------------------- Leaflet Loader & Pin Helpers -------------------- */
  function ensureLeafletLoaded() {
    if (global.L && typeof global.L.map === "function") return Promise.resolve(global.L);
    if (leafletPromise) return leafletPromise;

    leafletPromise = new Promise(function (resolve, reject) {
      if (!document.getElementById("xerosLeafletCss")) {
        var link = document.createElement("link");
        link.id = "xerosLeafletCss";
        link.rel = "stylesheet";
        link.href = LEAFLET_CSS;
        document.head.appendChild(link);
      }

      var existing = document.getElementById("xerosLeafletJs");
      if (existing) {
        existing.addEventListener("load", function () {
          if (global.L) resolve(global.L);
          else reject(new Error("Leaflet failed to initialize."));
        });
        existing.addEventListener("error", function () {
          leafletPromise = null;
          reject(new Error("Offline or blocked: unable to load Leaflet map library."));
        });
        return;
      }

      var script = document.createElement("script");
      script.id = "xerosLeafletJs";
      script.src = LEAFLET_JS;
      script.async = true;
      script.onload = function () {
        if (global.L) resolve(global.L);
        else {
          leafletPromise = null;
          reject(new Error("Leaflet global unavailable."));
        }
      };
      script.onerror = function () {
        leafletPromise = null;
        reject(new Error("Offline or blocked: unable to load Leaflet satellite map."));
      };
      document.head.appendChild(script);
    });

    return leafletPromise;
  }

  function deriveAllPins() {
    var pins = loadPins().slice();
    var st = getAppState();
    if (!st || !Array.isArray(st.events)) return pins;

    st.events.forEach(function (ev) {
      if (ev.lat !== undefined && ev.lat !== "" && ev.lng !== undefined && ev.lng !== "" && !Number.isNaN(Number(ev.lat)) && !Number.isNaN(Number(ev.lng))) {
        var vsl = (st.vessels || []).find(function (v) { return v.id === ev.vesselId; });
        var label = (ev.appointedYard || ev.dockBerth || ev.dockingCode) + (vsl ? " (" + vsl.name + ")" : "");
        var autoId = "AUTO-" + ev.id;
        if (!pins.some(function (p) { return p.id === autoId; })) {
          pins.push({
            id: autoId,
            auto: true,
            kind: "Dock / Yard",
            name: label,
            lat: Number(ev.lat),
            lng: Number(ev.lng),
            zoom: 13
          });
        }
      }
    });

    return pins;
  }

  function flyToTarget(targetId) {
    var pins = deriveAllPins();
    if (targetId === "WORLD") {
      if (mapInstance) mapInstance.setView([20, 10], 2, { animate: false });
      return;
    }
    if (!pins.length) {
      notifyMsg("No dock, vessel, yard, or office targets pinned yet. Add a pin first.", true);
      return;
    }
    if (!targetId) {
      notifyMsg("Select a specific dock, vessel, yard, or office target to zoom in.", true);
      return;
    }
    var found = pins.find(function (p) { return p.id === targetId; });
    if (!found) {
      notifyMsg("Selected target was not found. Pick a valid target from the list.", true);
      return;
    }
    if (mapInstance) {
      mapInstance.setView([found.lat, found.lng], found.zoom || 13, { animate: false });
    }
  }

  function destroyMapInstance() {
    if (mapInstance) {
      mapInstance.off();
      mapInstance.remove();
      mapInstance = null;
      markersLayer = null;
      bordersLayer = null;
      mountedCanvasRef = null;
    }
  }

  function loadCountryBorders(L) {
    if (!mapInstance || bordersLayer) return;
    bordersLayer = L.geoJSON(null, {
      interactive: false,
      style: function () {
        return getBorderStyle(loadTheme() === "dark");
      }
    }).addTo(mapInstance);

    if (cachedCountriesGeo) {
      bordersLayer.addData(cachedCountriesGeo);
      return;
    }

    fetch(COUNTRIES_GEOJSON)
      .then(function (resp) { return resp.ok ? resp.json() : null; })
      .then(function (geo) {
        if (geo) cachedCountriesGeo = geo;
        if (geo && bordersLayer && mapInstance) bordersLayer.addData(geo);
      })
      .catch(function () {});
  }

  function renderMarkers(L) {
    if (!mapInstance || !L) return;
    if (markersLayer) markersLayer.clearLayers();
    else markersLayer = L.layerGroup().addTo(mapInstance);

    var pins = deriveAllPins();
    pins.forEach(function (p) {
      var fill = p.kind === "Office" ? "#38bdf8" : p.kind === "Vessel" ? "#fbbf24" : "#f97316";
      var marker = L.circleMarker([p.lat, p.lng], {
        radius: 7,
        color: "#f8fafc",
        weight: 2,
        fillColor: fill,
        fillOpacity: 0.95
      }).addTo(markersLayer);
      marker.bindPopup(
        "<strong>" + esc(p.name) + "</strong><br/>" +
        esc(p.kind) + " · " + Number(p.lat).toFixed(4) + ", " + Number(p.lng).toFixed(4)
      );
    });
  }

  function syncTargetSelect(container, pins, selectedId) {
    var sel = container.querySelector("#xerosMapTargetSelect");
    if (!sel) return;
    var currentVal = selectedId !== undefined ? selectedId : sel.value;
    var opts = [
      '<option value="">Select Dock / Yard / Vessel / Office</option>',
      '<option value="WORLD">World Overview</option>'
    ];
    pins.forEach(function (p) {
      opts.push('<option value="' + esc(p.id) + '">' + esc(p.kind + ": " + p.name) + "</option>");
    });
    sel.innerHTML = opts.join("");
    if (currentVal && (currentVal === "WORLD" || pins.some(function (p) { return p.id === currentVal; }))) {
      sel.value = currentVal;
    }
  }

  /* -------------------- Role Process Desk -------------------- */
  function renderRoleProcessDeskContent(panel, role, perms) {
    var st = getAppState() || { events: [], jobs: [], variations: [], readiness: [], punchWarranty: [] };
    var evSel = document.getElementById("activeEventSelect");
    var evId = evSel ? evSel.value : "";

    var jobs = (st.jobs || []).filter(function (j) { return !evId || j.eventId === evId; });
    var blockedCount = jobs.filter(function (j) { return j.isBlocked; }).length;
    var vos = (st.variations || []).filter(function (v) { return !evId || v.eventId === evId; });
    var pendingVos = vos.filter(function (v) { return ["Raised", "Priced", "Reviewed"].indexOf(v.status) !== -1; }).length;
    var readiness = (st.readiness || []).filter(function (r) { return !evId || r.eventId === evId; });
    var expiredRdy = readiness.filter(function (r) {
      return r.applicable !== false && (r.status === "Expired" || r.status === "Withdrawn" || (global.XerosRules && global.XerosRules.isExpired(r.validUntil)));
    }).length;
    var punch = (st.punchWarranty || []).filter(function (p) { return (!evId || p.eventId === evId) && p.status !== "Verified Closed"; });

    var routes = perms.routes || [];
    var rows = [];

    if (routes.indexOf("scope") !== -1) {
      rows.push(
        '<div class="xeros-step-row">' +
          '<div><strong>Jobs & Scope</strong><div class="section-desc">' + jobs.length + " total · " + blockedCount + " blocked</div></div>" +
          '<button class="btn btn-sm" type="button" data-side-nav="scope">Open Scope</button>' +
        "</div>"
      );
    }

    if (routes.indexOf("tenders") !== -1 && perms.canViewBudgetsAndCompetingBids) {
      rows.push(
        '<div class="xeros-step-row">' +
          '<div><strong>Tenders & Variations</strong><div class="section-desc">' + vos.length + " total · " + pendingVos + " pending</div></div>" +
          '<button class="btn btn-sm" type="button" data-side-nav="tenders">Open Commercials</button>' +
        "</div>"
      );
    }

    if (routes.indexOf("execution") !== -1) {
      rows.push(
        '<div class="xeros-step-row">' +
          '<div><strong>Execution & Permits</strong><div class="section-desc">' + expiredRdy + " expired / suspended</div></div>" +
          '<button class="btn btn-sm" type="button" data-side-nav="execution">Open Board</button>' +
        "</div>"
      );
    }

    if (routes.indexOf("closeout") !== -1) {
      rows.push(
        '<div class="xeros-step-row">' +
          '<div><strong>Closeout & Punch</strong><div class="section-desc">' + punch.length + " open carryover items</div></div>" +
          '<button class="btn btn-sm" type="button" data-side-nav="closeout">Open Closeout</button>' +
        "</div>"
      );
    }

    var quickActions = [];
    if (!perms.readOnly && perms.canConfigureEvent) quickActions.push({ label: "+ Event", fn: "xerosOpenNewEventModal" });
    if (!perms.readOnly && perms.canNominate) quickActions.push({ label: "+ Nomination", fn: "xerosOpenNominationModal" });
    if (!perms.readOnly && perms.canDraftJobs) quickActions.push({ label: "+ Job Spec", fn: "xerosOpenJobModal" });
    if (!perms.readOnly && perms.canRaiseVariation) quickActions.push({ label: "+ Variation", fn: "xerosOpenVariationModal" });
    if (!perms.readOnly && perms.canLogReadiness) quickActions.push({ label: "+ Readiness", fn: "xerosOpenReadinessModal" });
    if (!perms.readOnly && perms.canLogInspection) quickActions.push({ label: "+ Inspection", fn: "xerosOpenInspectionModal" });
    if (!perms.readOnly && perms.canManagePunch) quickActions.push({ label: "+ Punch", fn: "xerosOpenPunchModal" });

    var quickHtml = quickActions.slice(0, 4).map(function (a) {
      return '<button class="btn btn-primary btn-droplet btn-sm" type="button" data-side-action="' + esc(a.fn) + '">' + esc(a.label) + "</button>";
    }).join("");

    panel.innerHTML =
      '<div><h3 style="margin:0 0 2px;">Role Process Desk</h3><div class="section-desc">Scoped to <strong>' + esc(role) + "</strong>" + (perms.readOnly ? " (Read-Only)" : "") + "</div></div>" +
      '<div style="display:flex;flex-direction:column;gap:8px;flex:1;">' + rows.join("") + "</div>" +
      (quickHtml ? '<div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:4px;">' + quickHtml + "</div>" : "");

    panel.querySelectorAll("[data-side-nav]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var r = btn.getAttribute("data-side-nav");
        if (typeof global.xerosNavigate === "function") global.xerosNavigate(r);
        else window.location.hash = r;
      });
    });

    panel.querySelectorAll("[data-side-action]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var fn = btn.getAttribute("data-side-action");
        if (typeof global[fn] === "function") global[fn]();
      });
    });
  }

  /* -------------------- Split Map Card Builder & Mount -------------------- */
  function buildSplitCard(role, perms) {
    var canEditPins = !perms.readOnly;
    var split = document.createElement("div");
    split.id = "xerosSatelliteMapCard";
    split.className = "xeros-split-map-grid";

    var mapCard = document.createElement("div");
    mapCard.className = "card";
    mapCard.innerHTML =
      '<div class="section-header" style="margin-bottom:10px;">' +
        '<div><h3 style="margin:0 0 2px;">Satellite Operations Map</h3><div class="section-desc">Country boundaries, pan & zoom to dock, vessel, yard, or office.</div></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
          '<select id="xerosMapTargetSelect" aria-label="Zoom to target"></select>' +
          '<button class="btn btn-primary btn-droplet btn-sm" id="xerosMapZoomInBtn" type="button">Zoom to Target</button>' +
          (canEditPins ? '<button class="btn btn-sm" id="xerosRemovePinBtn" type="button" title="Remove selected custom pin">Remove Pin</button>' : "") +
        "</div>" +
      "</div>" +
      '<div id="xerosSatMapCanvas"></div>' +
      (canEditPins
        ? '<div class="form-grid" style="margin-top:10px;align-items:end;">' +
            '<div class="field"><label for="xerosPinKind">Type</label><select id="xerosPinKind"><option value="Yard / Dock">Yard / Dock</option><option value="Vessel">Vessel</option><option value="Office">Office</option></select></div>' +
            '<div class="field"><label for="xerosPinName">Name *</label><input id="xerosPinName" type="text" placeholder="Dock, Vessel, Yard or Office" /></div>' +
            '<div class="field"><label for="xerosPinLat">Lat *</label><input id="xerosPinLat" type="number" step="0.0001" placeholder="25.2528" /></div>' +
            '<div class="field"><label for="xerosPinLng">Lng *</label><input id="xerosPinLng" type="number" step="0.0001" placeholder="55.2708" /></div>' +
            '<div class="field"><button class="btn btn-sm" id="xerosAddMapPinBtn" type="button">+ Pin & Zoom</button></div>' +
          "</div>"
        : "");

    var desk = document.createElement("div");
    desk.id = "xerosRoleProcessDesk";
    desk.className = "card xeros-role-side-panel";
    renderRoleProcessDeskContent(desk, role, perms);

    split.appendChild(mapCard);
    split.appendChild(desk);
    bindMapCardEvents(split);
    return split;
  }

  function bindMapCardEvents(container) {
    var sel = container.querySelector("#xerosMapTargetSelect");
    if (sel) {
      sel.addEventListener("change", function () {
        if (sel.value) flyToTarget(sel.value);
      });
    }

    var zoomBtn = container.querySelector("#xerosMapZoomInBtn");
    if (zoomBtn) {
      zoomBtn.addEventListener("click", function () {
        var s = container.querySelector("#xerosMapTargetSelect");
        flyToTarget(s ? s.value : "");
      });
    }

    var removeBtn = container.querySelector("#xerosRemovePinBtn");
    if (removeBtn) {
      removeBtn.addEventListener("click", function () {
        var s = container.querySelector("#xerosMapTargetSelect");
        var id = s ? s.value : "";
        if (!id || id === "WORLD" || id.indexOf("AUTO-") === 0) {
          notifyMsg("Select a custom-added pin to remove (event-linked pins are managed in Docking Events).", true);
          return;
        }
        var next = loadPins().filter(function (p) { return p.id !== id; });
        savePins(next);
        var updated = deriveAllPins();
        syncTargetSelect(container, updated, "");
        if (global.L) renderMarkers(global.L);
        notifyMsg("Removed custom map pin.", false);
      });
    }

    var addBtn = container.querySelector("#xerosAddMapPinBtn");
    if (addBtn) {
      addBtn.addEventListener("click", function () {
        var nameEl = container.querySelector("#xerosPinName");
        var kindEl = container.querySelector("#xerosPinKind");
        var latEl = container.querySelector("#xerosPinLat");
        var lngEl = container.querySelector("#xerosPinLng");
        var nameVal = nameEl ? nameEl.value.trim() : "";
        var kindVal = kindEl ? kindEl.value : "Yard / Dock";
        var latVal = Number(latEl ? latEl.value : NaN);
        var lngVal = Number(lngEl ? lngEl.value : NaN);

        if (!nameVal || Number.isNaN(latVal) || Number.isNaN(lngVal) || latVal < -90 || latVal > 90 || lngVal < -180 || lngVal > 180) {
          notifyMsg("Enter a valid name and latitude (-90 to 90) / longitude (-180 to 180).", true);
          return;
        }

        var current = loadPins();
        var newPin = { id: uid("PIN"), kind: kindVal, name: nameVal, lat: latVal, lng: lngVal, zoom: 14 };
        current.push(newPin);
        savePins(current);

        if (nameEl) nameEl.value = "";
        if (latEl) latEl.value = "";
        if (lngEl) lngEl.value = "";

        var all = deriveAllPins();
        syncTargetSelect(container, all, newPin.id);
        if (global.L) renderMarkers(global.L);
        flyToTarget(newPin.id);
        notifyMsg("Pinned " + nameVal + " to operations map.", false);
      });
    }
  }

  function mountLeafletOnCanvas(container) {
    var canvasEl = container.querySelector("#xerosSatMapCanvas");
    if (!canvasEl) return;
    var pins = deriveAllPins();
    syncTargetSelect(container, pins, pins.length ? pins[0].id : "");

    ensureLeafletLoaded().then(function (L) {
      if (!document.body.contains(canvasEl)) return;
      destroyMapInstance();

      var startCenter = pins.length ? [pins[0].lat, pins[0].lng] : [20, 10];
      var startZoom = pins.length ? (pins[0].zoom || 12) : 2;

      mapInstance = L.map(canvasEl, {
        center: startCenter,
        zoom: startZoom,
        minZoom: 2,
        maxZoom: 18,
        zoomAnimation: false,
        fadeAnimation: false,
        markerZoomAnimation: false,
        worldCopyJump: false
      });
      mountedCanvasRef = canvasEl;

      L.tileLayer(ESRI_SAT_URL, { maxZoom: 18, updateWhenIdle: false, keepBuffer: 4, attribution: "Tiles © Esri" }).addTo(mapInstance);
      L.tileLayer(ESRI_LABELS_URL, { maxZoom: 18, opacity: 0.85, updateWhenIdle: false, keepBuffer: 4 }).addTo(mapInstance);
      loadCountryBorders(L);
      renderMarkers(L);
      applyTheme(loadTheme());

      setTimeout(function () {
        if (mapInstance) mapInstance.invalidateSize({ animate: false });
      }, 60);
    }).catch(function (err) {
      if (document.body.contains(canvasEl)) {
        canvasEl.innerHTML = '<div class="empty-state">' + esc(err.message) + "</div>";
      }
    });
  }

  /* -------------------- Main Refresh Entrypoint -------------------- */
  function refresh() {
    if (isMounting) return;
    ensureThemeButton();

    var sess = getSession();
    var root = document.getElementById("viewRoot");
    if (!sess || !root || root.querySelector("#xerosLoginForm")) {
      syncTopbarIdentity(null, "");
      destroyMapInstance();
      return;
    }

    var role = getActiveRole(sess);
    var perms = getPerms(role);
    syncTopbarIdentity(sess, role);

    var hash = window.location.hash.replace(/^#/, "") || "overview";
    if (hash === "commercial") hash = "tenders";
    var shouldShow = Boolean(perms && (perms.routes || []).indexOf(hash) !== -1 && (hash === "overview" || hash === "vessels"));
    var existing = document.getElementById("xerosSatelliteMapCard");

    if (!shouldShow) {
      if (existing) {
        destroyMapInstance();
        existing.remove();
      }
      return;
    }

    if (existing && document.body.contains(existing)) {
      var desk = existing.querySelector("#xerosRoleProcessDesk");
      if (desk) renderRoleProcessDeskContent(desk, role, perms);
      var pins = deriveAllPins();
      syncTargetSelect(existing, pins);
      var canvasEl = existing.querySelector("#xerosSatMapCanvas");
      if (mapInstance && mountedCanvasRef === canvasEl) {
        if (global.L) renderMarkers(global.L);
        mapInstance.invalidateSize({ animate: false });
      } else {
        mountLeafletOnCanvas(existing);
      }
      return;
    }

    isMounting = true;
    try {
      var splitEl = buildSplitCard(role, perms);
      var grid2 = root.querySelector(".grid-2");
      if (hash === "overview" && grid2 && grid2.parentElement === root) {
        root.insertBefore(splitEl, grid2);
      } else {
        root.appendChild(splitEl);
      }
      mountLeafletOnCanvas(splitEl);
    } finally {
      isMounting = false;
    }
  }

  function init() {
    ensureThemeButton();
    refresh();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.XerosMap = {
    refresh: refresh,
    flyTo: flyToTarget,
    setTheme: setTheme,
    getTheme: loadTheme
  };
  global.XerosSatelliteMap = global.XerosMap;
})(typeof window !== "undefined" ? window : globalThis);
