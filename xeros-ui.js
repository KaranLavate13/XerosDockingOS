/* Xeros Docking OS — Unified UI Controller & Liquid-Glass Dropdowns (xeros-ui.js)
   Login gate, collapsible sidebar drawer, Universal Frosted Liquid-Glass Select (XerosGlassSelect),
   strict role/scope isolation, Admin Users/Workspaces, Work Library, Clarifications/Addenda,
   Daily Reports, Tanker/Survey Workflows & Enlarged Demo Extras. */

(function (global) {
  "use strict";

  var DRAWER_KEY = "xeros_docking_os_drawer_v1";
  var isBusy = false;
  var guardsInstalled = false;
  var rootObserver = null;
  var enforceTimer = null;
  var activeGlassMenu = null;
  var glassEventsBound = false;

  function uid(prefix) {
    return prefix + "-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  function esc(val) {
    return String(val === null || val === undefined ? "" : val)
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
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

  function getPerms(role) {
    if (global.XerosAuth && typeof global.XerosAuth.getPermissions === "function") {
      return global.XerosAuth.getPermissions(role);
    }
    return { routes: ["overview"], cards: ["jobs"], sections: ["blockers", "milestones"], canViewBudgetsAndCompetingBids: false, readOnly: true };
  }

  function getWorkspaceId() {
    return global.XerosWorkspaces && typeof global.XerosWorkspaces.getActiveWorkspaceId === "function"
      ? global.XerosWorkspaces.getActiveWorkspaceId()
      : "WS-DEFAULT";
  }

  function getActiveEventId() {
    var sel = document.getElementById("activeEventSelect");
    return sel ? sel.value : "";
  }

  function getAppState() {
    return global.XerosApp && typeof global.XerosApp.getState === "function" ? global.XerosApp.getState() : null;
  }

  function showBanner(msg, isError) {
    if (global.XerosApp && typeof global.XerosApp.notify === "function") {
      global.XerosApp.notify(msg, Boolean(isError));
      return;
    }
    var b = document.getElementById("globalBanner");
    var t = document.getElementById("globalBannerText");
    if (!b || !t) return;
    t.textContent = msg;
    b.classList.remove("hidden", "error", "ok");
    b.classList.add(isError ? "error" : "ok");
  }

  function setHidden(el, shouldHide) {
    if (!el) return;
    el.classList.toggle("hidden", Boolean(shouldHide));
    el.style.display = shouldHide ? "none" : "";
  }

  function openUiModal(title, bodyHtml, buttons) {
    closeAllSelectMenus();
    if (global.XerosApp && typeof global.XerosApp.openModal === "function") {
      global.XerosApp.openModal(title, bodyHtml, buttons || []);
      return;
    }
    var backdrop = document.getElementById("modalBackdrop");
    var titleEl = document.getElementById("modalTitle");
    var bodyEl = document.getElementById("modalBody");
    var footEl = document.getElementById("modalFooter");
    if (!backdrop || !titleEl || !bodyEl || !footEl) return;
    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    footEl.innerHTML = "";
    (buttons || []).forEach(function (b) {
      var btn = document.createElement("button");
      btn.className = "btn" + (b.primary ? " btn-primary btn-droplet" : "");
      btn.type = "button";
      btn.textContent = b.label;
      btn.addEventListener("click", b.onClick);
      footEl.appendChild(btn);
    });
    var closeBtn = document.createElement("button");
    closeBtn.className = "btn";
    closeBtn.type = "button";
    closeBtn.textContent = "Close";
    closeBtn.addEventListener("click", closeUiModal);
    footEl.appendChild(closeBtn);
    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
    upgradeSelects(bodyEl);
  }

  function closeUiModal() {
    closeAllSelectMenus();
    if (global.XerosApp && typeof global.XerosApp.closeModal === "function") {
      global.XerosApp.closeModal();
      return;
    }
    var backdrop = document.getElementById("modalBackdrop");
    if (backdrop) {
      backdrop.classList.remove("open");
      backdrop.setAttribute("aria-hidden", "true");
    }
  }

  /* -------------------- Universal Liquid-Glass Dropdown Engine (XerosGlassSelect) -------------------- */
  function closeAllSelectMenus() {
    if (!activeGlassMenu) return;
    if (activeGlassMenu.menu && activeGlassMenu.menu.parentNode) {
      activeGlassMenu.menu.parentNode.removeChild(activeGlassMenu.menu);
    }
    if (activeGlassMenu.trigger) {
      activeGlassMenu.trigger.setAttribute("aria-expanded", "false");
    }
    activeGlassMenu = null;
  }

  function bindGlobalGlassMenuEvents() {
    if (glassEventsBound) return;
    glassEventsBound = true;

    document.addEventListener("mousedown", function (e) {
      if (!activeGlassMenu) return;
      if (activeGlassMenu.menu.contains(e.target) || activeGlassMenu.trigger.contains(e.target)) return;
      closeAllSelectMenus();
    });

    document.addEventListener("keydown", function (e) {
      if (!activeGlassMenu) return;
      var opts = Array.prototype.slice.call(activeGlassMenu.menu.querySelectorAll(".xeros-gs-option:not(:disabled)"));
      if (e.key === "Escape") {
        e.preventDefault();
        var trg = activeGlassMenu.trigger;
        closeAllSelectMenus();
        if (trg) trg.focus();
        return;
      }
      if (!opts.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        var delta = e.key === "ArrowDown" ? 1 : -1;
        activeGlassMenu.focusIdx = (activeGlassMenu.focusIdx + delta + opts.length) % opts.length;
        opts.forEach(function (el, idx) { el.classList.toggle("is-focused", idx === activeGlassMenu.focusIdx); });
        opts[activeGlassMenu.focusIdx].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter" || e.key === " ") {
        if (activeGlassMenu.focusIdx >= 0 && opts[activeGlassMenu.focusIdx]) {
          e.preventDefault();
          opts[activeGlassMenu.focusIdx].click();
        }
      }
    });

    window.addEventListener("resize", closeAllSelectMenus);
    window.addEventListener("scroll", function (e) {
      if (!activeGlassMenu) return;
      if (e.target && activeGlassMenu.menu && activeGlassMenu.menu.contains(e.target)) return;
      closeAllSelectMenus();
    }, true);
  }

  function getSelectedText(select) {
    if (!select || !select.options || !select.options.length) return "—";
    var idx = select.selectedIndex >= 0 ? select.selectedIndex : 0;
    return select.options[idx] ? select.options[idx].textContent : "—";
  }

  function syncGlassTrigger(select) {
    if (!select || !select._xerosGlassTrigger) return;
    var trigger = select._xerosGlassTrigger;
    var lbl = trigger.querySelector(".xeros-gs-label");
    if (lbl) lbl.textContent = getSelectedText(select);
    trigger.disabled = Boolean(select.disabled);
    trigger.setAttribute("title", getSelectedText(select));
  }

  function openGlassMenu(select, trigger) {
    if (!select || select.disabled) return;
    if (activeGlassMenu && activeGlassMenu.select === select) {
      closeAllSelectMenus();
      return;
    }
    closeAllSelectMenus();
    bindGlobalGlassMenuEvents();

    var portal = document.getElementById("xerosPortalRoot") || document.body;
    var menu = document.createElement("div");
    menu.className = "xeros-gs-menu";
    menu.setAttribute("role", "listbox");

    var options = Array.prototype.slice.call(select.options || []);
    var selectedIdx = select.selectedIndex >= 0 ? select.selectedIndex : 0;

    options.forEach(function (opt, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "xeros-gs-option" + (idx === selectedIdx ? " is-selected is-focused" : "");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", idx === selectedIdx ? "true" : "false");
      btn.disabled = Boolean(opt.disabled);
      btn.innerHTML =
        "<span>" + esc(opt.textContent) + "</span>" +
        (idx === selectedIdx ? '<span class="xeros-gs-check">✓</span>' : "");

      btn.addEventListener("click", function () {
        if (opt.disabled) return;
        var changed = select.selectedIndex !== idx;
        select.selectedIndex = idx;
        select.value = opt.value;
        syncGlassTrigger(select);
        closeAllSelectMenus();
        if (changed) {
          select.dispatchEvent(new Event("change", { bubbles: true }));
        }
        trigger.focus();
      });
      menu.appendChild(btn);
    });

    portal.appendChild(menu);

    var rect = trigger.getBoundingClientRect();
    var vw = window.innerWidth || document.documentElement.clientWidth;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var menuWidth = Math.max(rect.width, 185);
    menu.style.minWidth = Math.min(menuWidth, vw - 16) + "px";
    menu.style.maxWidth = Math.min(Math.max(rect.width + 80, 320), vw - 16) + "px";

    var mRect = menu.getBoundingClientRect();
    var spaceBelow = vh - rect.bottom - 10;
    var spaceAbove = rect.top - 10;
    var topPos = (spaceBelow >= mRect.height || spaceBelow >= spaceAbove)
      ? (rect.bottom + 5)
      : Math.max(8, rect.top - mRect.height - 5);

    var leftPos = rect.left;
    if (leftPos + mRect.width > vw - 8) {
      leftPos = Math.max(8, vw - mRect.width - 8);
    }

    menu.style.top = Math.round(topPos) + "px";
    menu.style.left = Math.round(leftPos) + "px";

    trigger.setAttribute("aria-expanded", "true");
    activeGlassMenu = { menu: menu, trigger: trigger, select: select, focusIdx: selectedIdx };

    var selEl = menu.querySelector(".is-selected");
    if (selEl) selEl.scrollIntoView({ block: "nearest" });
  }

  function upgradeSelects(scopeEl) {
    var root = scopeEl || document;
    if (!root || typeof root.querySelectorAll !== "function") return;
    var selects = root.querySelectorAll("select");
    selects.forEach(function (sel) {
      if (sel.getAttribute("data-native-select") === "1") return;
      if (sel._xerosGlassWrapper && sel._xerosGlassWrapper.parentNode === sel.parentNode) {
        syncGlassTrigger(sel);
        return;
      }

      sel.classList.add("xeros-native-select-hidden");
      sel.setAttribute("tabindex", "-1");
      sel.setAttribute("aria-hidden", "true");

      var wrapper = document.createElement("div");
      wrapper.className = "xeros-glass-select";

      var trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "xeros-gs-trigger";
      trigger.setAttribute("aria-haspopup", "listbox");
      trigger.setAttribute("aria-expanded", "false");
      if (sel.getAttribute("aria-label")) {
        trigger.setAttribute("aria-label", sel.getAttribute("aria-label"));
      }
      trigger.innerHTML =
        '<span class="xeros-gs-label">' + esc(getSelectedText(sel)) + "</span>" +
        '<svg class="xeros-gs-chevron" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 8 10 12 14 8"/></svg>';

      trigger.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        openGlassMenu(sel, trigger);
      });

      trigger.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openGlassMenu(sel, trigger);
        }
      });

      sel.addEventListener("change", function () {
        syncGlassTrigger(sel);
      });

      wrapper.appendChild(trigger);
      if (sel.parentNode) {
        sel.parentNode.insertBefore(wrapper, sel.nextSibling);
      }
      sel._xerosGlassWrapper = wrapper;
      sel._xerosGlassTrigger = trigger;
      syncGlassTrigger(sel);
    });
  }

  /* -------------------- Scoped Storage for Extras + Demo Seeder -------------------- */
  function libStoreKey() {
    var wsId = getWorkspaceId();
    return wsId === "WS-DEFAULT" ? "xeros_docking_os_lib_clarify_v1" : ("xeros_docking_os_lib_clarify_" + wsId);
  }

  function opsStoreKey() {
    var wsId = getWorkspaceId();
    return wsId === "WS-DEFAULT" ? "xeros_docking_os_daily_tanker_v1" : ("xeros_docking_os_daily_tanker_" + wsId);
  }

  function loadLibStore() {
    try {
      var parsed = JSON.parse(localStorage.getItem(libStoreKey()) || "{}");
      return {
        templates: Array.isArray(parsed.templates) ? parsed.templates : [],
        clarifications: Array.isArray(parsed.clarifications) ? parsed.clarifications : [],
        addenda: Array.isArray(parsed.addenda) ? parsed.addenda : []
      };
    } catch (e) {
      return { templates: [], clarifications: [], addenda: [] };
    }
  }

  function saveLibStore(store) {
    try { localStorage.setItem(libStoreKey(), JSON.stringify(store)); } catch (e) {}
  }

  function loadOpsStore() {
    try {
      var parsed = JSON.parse(localStorage.getItem(opsStoreKey()) || "{}");
      return {
        dailyReports: Array.isArray(parsed.dailyReports) ? parsed.dailyReports : [],
        tanks: Array.isArray(parsed.tanks) ? parsed.tanks : [],
        measuredRepairs: Array.isArray(parsed.measuredRepairs) ? parsed.measuredRepairs : [],
        cargoLines: Array.isArray(parsed.cargoLines) ? parsed.cargoLines : []
      };
    } catch (e) {
      return { dailyReports: [], tanks: [], measuredRepairs: [], cargoLines: [] };
    }
  }

  function saveOpsStore(store) {
    try { localStorage.setItem(opsStoreKey(), JSON.stringify(store)); } catch (e) {}
  }

  function seedDemoExtras() {
    var eActive = "EVT-DEMO-01";
    saveLibStore({
      templates: [
        { id: "TPL-D1", code: "TPL-001", version: 2, category: "Hull/Coating", vesselPackage: "Product Tanker", supplySplit: "Yard All", title: "Underwater Hull HP Wash, SA 2.5 Spot Blast & Silicone Anti-Fouling", scopeText: "Include full dock bottom staging, salt test (<30 mg/m2), DFT readings witnessed by paint rep.", complianceTags: "ISO-8501, AFS", createdAt: new Date().toISOString() },
        { id: "TPL-D2", code: "TPL-002", version: 1, category: "Machinery", vesselPackage: "All Vessels", supplySplit: "Owner Materials / Yard Labor", title: "Sea Chest Grating Removal, Cleaning & Shipside Valve Overhaul", scopeText: "Lap seats, renew gaskets/bolts, hydro test to 1.5x WP in presence of Class Surveyor.", complianceTags: "Class, ISO-9001", createdAt: new Date().toISOString() },
        { id: "TPL-D3", code: "TPL-003", version: 1, category: "Machinery", vesselPackage: "Tanker / Bulk", supplySplit: "Owner Materials / Yard Labor", title: "Tailshaft Withdrawal, Sterntube Seal Renewal & Rudder Clearances", scopeText: "Take poker gauge & pintle clearances before/after dismantling; dye-check cone.", complianceTags: "Special Survey", createdAt: new Date().toISOString() },
        { id: "TPL-D4", code: "TPL-004", version: 1, category: "Steel", vesselPackage: "Tanker ESP", supplySplit: "Yard All", title: "Cargo Oil Tank (COT) Close-Up ESP Survey & UT Thickness Gauging", scopeText: "Provide raft/staging access, approved UTM operator, and grade AH36 renewal rate per kg.", complianceTags: "IACS UR Z10", createdAt: new Date().toISOString() }
      ],
      clarifications: [
        { id: "CLQ-D1", eventId: eActive, ref: "CLQ-001", jobNumber: "J-043", visibility: "All Yards", yardName: "All Participating Yards", dueDate: "2026-11-25", query: "Confirm whether high-pressure washing & anti-fouling staging is included in J-043 lump sum.", answer: "Confirmed: All dock floor staging, cherry pickers, and disposal of blast grit must be included in J-043.", createdAt: "2026-11-22T08:00:00.000Z", answeredAt: "2026-11-23T10:15:00.000Z" },
        { id: "CLQ-D2", eventId: eActive, ref: "CLQ-002", jobNumber: "J-042", visibility: "Single Yard", yardName: "Drydock World Coastal Yard", dueDate: "2026-11-27", query: "Will owner deliver Viton seal kit before vessel enters Graving Dock 2?", answer: "Partial kit (1 of 2) delivered; balance ETA 2026-12-29 via air freight.", createdAt: "2026-11-24T09:00:00.000Z", answeredAt: "2026-11-25T14:20:00.000Z" },
        { id: "CLQ-D3", eventId: eActive, ref: "CLQ-003", jobNumber: "J-044", visibility: "All Yards", yardName: "", dueDate: "2026-12-08", query: "Confirm minimum steel grade certification required for COT-2P stiffeners.", answer: "", createdAt: "2026-12-04T07:30:00.000Z" }
      ],
      addenda: [
        { id: "ADD-D1", eventId: eActive, addendumNumber: "ADD-01", specRev: 2, changedJobs: "J-042, J-043", summary: "Updated BV-14 supply split to Owner Materials / Yard Labor and merged sea chest anodes into J-043.", acknowledgements: [{ actorId: "yard.exec", orgId: "Drydock World Coastal Yard", utcTimestamp: "2026-11-26T11:00:00.000Z" }], issuedAt: "2026-11-25T16:00:00.000Z" },
        { id: "ADD-D2", eventId: eActive, addendumNumber: "ADD-02", specRev: 2, changedJobs: "J-044", summary: "Added unit rate schedule for additional AH36 steel renewals above 2.4 MT baseline.", acknowledgements: [], issuedAt: "2026-12-01T12:00:00.000Z" }
      ]
    });

    saveOpsStore({
      dailyReports: [
        { id: "DRP-D2", eventId: eActive, reportDate: "2026-12-12", revision: 1, yesterdayWork: "J-044 weld rework completed and passed DNV MPI retest #2; J-045 tailshaft pulled.", nextShiftWork: "Install aft simplex seal ring on J-045; expedite BV-14 Viton seal kit customs clearance.", blockersAndSpares: "BV-14 seal kit 1/2 received (Procurement chasing air waybill).", forecastRedelivery: "2026-12-23", frozen: false },
        { id: "DRP-D1", eventId: eActive, reportDate: "2026-12-11", revision: 1, yesterdayWork: "J-043 underwater hull epoxy final coat completed (DFT 260um) & Owner Accepted.", nextShiftWork: "Grind and re-weld failed COT-2P seam on J-044 for DNV witness retest.", blockersAndSpares: "IHM permit on J-044 expired — renewal requested from Safety Officer.", forecastRedelivery: "2026-12-23", frozen: true, frozenAt: "2026-12-11T19:00:00.000Z" }
      ],
      tanks: [
        { id: "TNK-D1", eventId: eActive, spaceId: "COT-2P", service: "Cargo Oil Tank", coating: "Phenolic Epoxy", drawingRev: "ESP-R4", disposition: "Steel Renewal 2.4 MT + Spot Coat", permitStatus: "Gas-Free Cleared / Hot Work Active", findings: "Pitting on under-deck longitudinal #4–#7" },
        { id: "TNK-D2", eventId: eActive, spaceId: "WBT-3S", service: "Water Ballast", coating: "PSPC Epoxy", drawingRev: "WB-R2", disposition: "Anode Renewal Only", permitStatus: "CSE Cleared", findings: "Coating Good (>95% intact); 12 zinc anodes depleted" },
        { id: "TNK-D3", eventId: eActive, spaceId: "Pump Room", service: "Cargo & Ballast Pumps", coating: "Alkyd Deck", drawingRev: "PR-R1", disposition: "BV-14 Overhaul", permitStatus: "UAE-GF-2026-411 Cleared", findings: "Valve seat scoring found upon opening" }
      ],
      measuredRepairs: [
        { id: "MSR-D1", eventId: eActive, jobNumber: "J-044", location: "COT-2P Under-Deck Longitudinals", unit: "kg", estQty: 2400, measQty: 3080, signedQty: 3080, status: "Signed by Supt & Yard" },
        { id: "MSR-D2", eventId: eActive, jobNumber: "J-043", location: "Underwater Flat Bottom & Boot-Top", unit: "m2", estQty: 100, measQty: 92, signedQty: 92, status: "Verified (-8 m2 Omission VO-002)" }
      ],
      cargoLines: [
        { id: "CRG-D1", eventId: eActive, systemName: "Cargo Pump #2 & Discharge Line", tag: "CP-02", vesselPackage: "Product Tanker", testRef: "Hydro 14 bar / 30 min", witness: "DNV Surveyor", result: "Passed" },
        { id: "CRG-D2", eventId: eActive, systemName: "IGS Deck Water Seal & P/V Valves", tag: "IGS-PV-04", vesselPackage: "Product Tanker", testRef: "Bench Lift Set Pressure", witness: "Chief Officer", result: "Pending" }
      ]
    });
  }

  /* -------------------- Collapsible Sidebar Drawer -------------------- */
  function loadDrawerPref() {
    try { return localStorage.getItem(DRAWER_KEY) === "true"; } catch (e) { return false; }
  }

  function saveDrawerPref(expanded) {
    try { localStorage.setItem(DRAWER_KEY, expanded ? "true" : "false"); } catch (e) {}
  }

  function setDrawerExpanded(expanded) {
    var nav = document.getElementById("mainNav");
    var btn = document.getElementById("xerosMenuToggleBtn");
    if (!nav) return;
    nav.classList.toggle("collapsed", !expanded);
    nav.style.display = expanded ? "flex" : "none";
    saveDrawerPref(Boolean(expanded));
    if (btn) {
      btn.setAttribute("aria-expanded", expanded ? "true" : "false");
      btn.textContent = expanded ? "✕ Menu" : "☰ Menu";
    }
  }

  function ensureShellLayout(sess) {
    var nav = document.getElementById("mainNav");
    var mainEl = document.querySelector("main.container");
    var brand = document.querySelector(".topbar .brand");
    if (!nav || !mainEl) return;

    var menuBtn = document.getElementById("xerosMenuToggleBtn");
    if (!menuBtn && brand && brand.parentElement) {
      menuBtn = document.createElement("button");
      menuBtn.id = "xerosMenuToggleBtn";
      menuBtn.className = "btn btn-sm";
      menuBtn.type = "button";
      menuBtn.textContent = "☰ Menu";
      menuBtn.addEventListener("click", function () {
        setDrawerExpanded(nav.classList.contains("collapsed"));
      });
      brand.parentElement.insertBefore(menuBtn, brand);
    }

    var shell = document.getElementById("xerosWorkspaceShell");
    if (!shell && mainEl.parentElement) {
      shell = document.createElement("div");
      shell.id = "xerosWorkspaceShell";
      shell.className = "xeros-workspace-shell";
      nav.className = "xeros-side-drawer";
      mainEl.classList.add("xeros-main-pane");
      mainEl.parentElement.insertBefore(shell, mainEl);
      shell.appendChild(nav);
      shell.appendChild(mainEl);
      document.body.classList.add("xeros-shell-active");
    }

    if (!sess) {
      setHidden(menuBtn, true);
      setHidden(nav, true);
      return;
    }

    setHidden(menuBtn, false);
    nav.classList.remove("hidden");
    setDrawerExpanded(loadDrawerPref());
  }

  /* -------------------- Topbar Controls & Admin Provisioning -------------------- */
  function ensureTopbarControls(sess) {
    var controls = document.querySelector(".topbar-controls");
    if (!controls) return;

    var wsGrp = document.getElementById("workspaceGroup");
    var evGrp = document.getElementById("eventGroup");
    var roleGrp = document.getElementById("roleGroup");
    var roleSel = document.getElementById("activeRoleSelect");
    var queueBtn = document.getElementById("offlineQueueBtn");
    var undoBtn = document.getElementById("undoBtn");
    var manualBtn = document.getElementById("xerosManualBtn");
    var dbBtn = controls.querySelector('[data-nav="connect"]');

    var logoutBtn = document.getElementById("xerosLogoutBtn");
    if (!logoutBtn) {
      logoutBtn = document.createElement("button");
      logoutBtn.id = "xerosLogoutBtn";
      logoutBtn.className = "btn btn-sm";
      logoutBtn.type = "button";
      logoutBtn.textContent = "Logout";
      logoutBtn.addEventListener("click", function () {
        closeAllSelectMenus();
        if (global.XerosAuth) global.XerosAuth.logout();
        enforce();
      });
      controls.appendChild(logoutBtn);
    }

    var adminBtn = document.getElementById("xerosAdminUsersBtn");

    if (!sess) {
      setHidden(wsGrp, true);
      setHidden(evGrp, true);
      setHidden(roleGrp, true);
      setHidden(queueBtn, true);
      setHidden(undoBtn, true);
      setHidden(manualBtn, true);
      setHidden(dbBtn, true);
      setHidden(logoutBtn, true);
      if (adminBtn) setHidden(adminBtn, true);
      return;
    }

    var role = getActiveRole(sess);
    var perms = getPerms(role);
    var multiRole = Boolean(sess.isOwnerMaster || (Array.isArray(sess.allowedRoles) && sess.allowedRoles.length > 1));

    setHidden(wsGrp, !(sess.isOwnerMaster || role === "Administrator and auditor"));
    setHidden(evGrp, false);
    setHidden(roleGrp, !multiRole);
    if (roleSel) roleSel.disabled = !multiRole;
    setHidden(queueBtn, false);
    setHidden(undoBtn, Boolean(perms.readOnly));
    setHidden(manualBtn, false);
    setHidden(dbBtn, !perms.canImportExport);
    setHidden(logoutBtn, false);

    if (role === "Administrator and auditor") {
      if (!adminBtn) {
        adminBtn = document.createElement("button");
        adminBtn.id = "xerosAdminUsersBtn";
        adminBtn.className = "btn btn-sm";
        adminBtn.type = "button";
        adminBtn.textContent = "Users & Workspaces";
        adminBtn.addEventListener("click", function () { openAdminModal("users"); });
        controls.insertBefore(adminBtn, logoutBtn);
      }
      setHidden(adminBtn, false);
    } else if (adminBtn) {
      setHidden(adminBtn, true);
    }

    upgradeSelects(controls);
  }

  function openAdminModal(activeTab) {
    var tab = activeTab || "users";
    var users = global.XerosAuth ? global.XerosAuth.listUsers() : [];
    var roles = global.XerosAuth ? global.XerosAuth.ROLES : [];
    var secLogs = global.XerosAuth ? global.XerosAuth.getSecurityLog() : [];
    var workspaces = global.XerosWorkspaces ? global.XerosWorkspaces.listWorkspaces() : [];
    var activeWs = global.XerosWorkspaces ? global.XerosWorkspaces.getActiveWorkspace() : null;

    var tabBar =
      '<div class="sub-tabs">' +
        '<button class="sub-tab' + (tab === "users" ? " active" : "") + '" type="button" data-adm-tab="users">Users & Delegation</button>' +
        '<button class="sub-tab' + (tab === "workspaces" ? " active" : "") + '" type="button" data-adm-tab="workspaces">Workspaces & Support</button>' +
        '<button class="sub-tab' + (tab === "security" ? " active" : "") + '" type="button" data-adm-tab="security">Security Log (' + secLogs.length + ")</button>" +
      "</div>";

    var body = "";
    if (tab === "users") {
      var roleOpts = roles.map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + "</option>"; }).join("");
      var userRows = users.map(function (u) {
        var badge = u.isOwnerMaster ? '<span class="badge badge-primary">Owner (All Roles)</span>' : '<span class="badge">' + esc(u.role) + "</span>";
        var toggleBtn = u.isOwnerMaster ? "—" : '<button class="btn btn-sm" type="button" data-adm-toggle="' + esc(u.loginId) + '">' + (u.active !== false ? "Disable" : "Enable") + "</button>";
        return "<tr>" +
          '<td class="mono"><strong>' + esc(u.loginId) + "</strong></td>" +
          "<td>" + badge + "</td>" +
          "<td>" + esc(u.orgId || "—") + "</td>" +
          '<td class="num mono">' + (Number(u.approvalLimit) || 0).toLocaleString() + "</td>" +
          '<td class="mono">' + esc(u.deputyForId ? (u.deputyForId + " (" + (u.deputyUntil || "Open") + ")") : "—") + "</td>" +
          '<td><span class="badge ' + (u.active !== false ? "badge-ok" : "badge-danger") + '">' + (u.active !== false ? "Active" : "Disabled") + "</span></td>" +
          "<td>" + toggleBtn + "</td>" +
        "</tr>";
      }).join("");

      body =
        '<div class="card" style="margin-bottom:14px;">' +
          '<div style="font-weight:700;margin-bottom:8px;">Add User Account</div>' +
          '<div class="form-grid">' +
            '<div class="field"><label for="admNewId">Login ID *</label><input id="admNewId" type="text" placeholder="e.g. supt.west" /></div>' +
            '<div class="field"><label for="admNewName">Display Name</label><input id="admNewName" type="text" placeholder="e.g. Capt. A. Mehta" /></div>' +
            '<div class="field"><label for="admNewPass">Password (min 4) *</label><input id="admNewPass" type="password" /></div>' +
            '<div class="field"><label for="admNewRole">Assigned Role *</label><select id="admNewRole">' + roleOpts + "</select></div>" +
            '<div class="field"><label for="admNewOrg">Organisation / Yard</label><input id="admNewOrg" type="text" placeholder="Yard or Owner Org" /></div>' +
            '<div class="field"><label for="admNewLimit">Approval Limit</label><input id="admNewLimit" type="number" step="100" value="0" /></div>' +
            '<div class="field"><label for="admDepFor">Deputy For (Login ID)</label><input id="admDepFor" type="text" placeholder="Optional" /></div>' +
            '<div class="field"><label for="admDepUntil">Deputy Valid Until</label><input id="admDepUntil" type="date" /></div>' +
          "</div>" +
          '<div style="margin-top:10px;"><button class="btn btn-primary btn-droplet btn-sm" id="admCreateUserBtn" type="button">Create Account</button></div>' +
        "</div>" +
        '<div class="table-wrap"><div class="table-toolbar"><strong>Accounts (' + users.length + ")</strong></div>" +
        '<table><thead><tr><th>Login ID</th><th>Role</th><th>Org</th><th class="num">Limit</th><th>Deputy</th><th>Status</th><th>Action</th></tr></thead><tbody>' +
        (userRows || '<tr><td colspan="7" class="empty-state">No accounts found.</td></tr>') +
        "</tbody></table></div>";
    } else if (tab === "workspaces") {
      var wsRows = workspaces.map(function (w) {
        return "<tr>" +
          '<td class="mono"><strong>' + esc(w.id) + "</strong></td>" +
          "<td><strong>" + esc(w.name) + '</strong><div style="font-size:11.5px;color:var(--text-muted);">' + esc(w.ownerOrg) + "</div></td>" +
          '<td class="mono">' + esc(w.currency) + " / " + esc(w.timezone) + "</td>" +
          "<td>" + esc(w.licenceTier) + " (" + esc(w.maxVessels) + " vsl)</td>" +
          '<td class="mono">' + esc(w.renewalDate || "—") + "</td>" +
          '<td><button class="btn btn-sm" type="button" data-ws-switch="' + esc(w.id) + '">Open</button></td>' +
        "</tr>";
      }).join("");

      var grants = (activeWs && Array.isArray(activeWs.supportGrants) ? activeWs.supportGrants : []);
      var grantRows = grants.map(function (g) {
        return '<tr><td class="mono">' + esc(g.id) + "</td><td>" + esc(g.reason) + '</td><td class="mono">' + esc(g.expiresAt) + "</td><td>" + esc(g.grantedBy) + "</td></tr>";
      }).join("");

      body =
        '<div class="card" style="margin-bottom:14px;">' +
          '<div style="font-weight:700;margin-bottom:8px;">New Customer Workspace</div>' +
          '<div class="form-grid">' +
            '<div class="field"><label for="wsName">Workspace Name *</label><input id="wsName" type="text" placeholder="e.g. Pacific Tankers" /></div>' +
            '<div class="field"><label for="wsOwner">Organisation</label><input id="wsOwner" type="text" /></div>' +
            '<div class="field"><label for="wsCurr">Currency</label><input id="wsCurr" type="text" value="USD" /></div>' +
            '<div class="field"><label for="wsTz">Time Zone</label><input id="wsTz" type="text" value="UTC+08:00" /></div>' +
            '<div class="field"><label for="wsPrefix">Job Prefix</label><input id="wsPrefix" type="text" value="J" /></div>' +
            '<div class="field"><label for="wsTier">Plan</label><select id="wsTier"><option>Standard</option><option>Enterprise</option><option>Fleet Pro</option></select></div>' +
          "</div>" +
          '<div style="margin-top:10px;"><button class="btn btn-primary btn-droplet btn-sm" id="admCreateWsBtn" type="button">Create Workspace</button></div>' +
        "</div>" +
        '<div class="table-wrap"><div class="table-toolbar"><strong>Workspaces (' + workspaces.length + ")</strong></div>" +
        "<table><thead><tr><th>ID</th><th>Workspace</th><th>Curr / TZ</th><th>Plan</th><th>Renewal</th><th>Action</th></tr></thead><tbody>" +
        wsRows + "</tbody></table></div>" +
        '<div class="card">' +
          '<div style="font-weight:700;margin-bottom:8px;">Temporary Support Access — ' + esc(activeWs ? activeWs.name : "") + "</div>" +
          '<div class="form-grid">' +
            '<div class="field"><label for="supReason">Reason *</label><input id="supReason" type="text" placeholder="e.g. Data migration check" /></div>' +
            '<div class="field"><label for="supExpiry">Expires *</label><input id="supExpiry" type="date" /></div>' +
          "</div>" +
          '<div style="margin-top:10px;"><button class="btn btn-sm" id="admGrantSupBtn" type="button">Approve Support Access</button></div>' +
          (grants.length ? '<table style="margin-top:10px;"><thead><tr><th>Grant ID</th><th>Reason</th><th>Expires</th><th>Approved By</th></tr></thead><tbody>' + grantRows + "</tbody></table>" : "") +
        "</div>";
    } else {
      var logRows = secLogs.slice(0, 40).map(function (l) {
        return '<tr><td class="mono">' + esc(l.utcTimestamp) + '</td><td class="mono">' + esc(l.actorId) + "</td><td>" + esc(l.role || "—") + "</td><td><strong>" + esc(l.action) + "</strong></td><td>" + esc(l.detail || "—") + "</td></tr>";
      }).join("");
      body = '<div class="table-wrap" style="margin-bottom:0;"><div class="table-toolbar"><strong>Security Log</strong></div>' +
        "<table><thead><tr><th>UTC Timestamp</th><th>Actor</th><th>Role</th><th>Event</th><th>Detail</th></tr></thead><tbody>" +
        (logRows || '<tr><td colspan="5" class="empty-state">No security events recorded yet.</td></tr>') + "</tbody></table></div>";
    }

    openUiModal("Users, Workspaces & Security", tabBar + body, []);

    var modalBody = document.getElementById("modalBody");
    if (!modalBody) return;
    upgradeSelects(modalBody);

    modalBody.querySelectorAll("[data-adm-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () { openAdminModal(btn.getAttribute("data-adm-tab")); });
    });

    var createBtn = modalBody.querySelector("#admCreateUserBtn");
    if (createBtn) {
      createBtn.addEventListener("click", function () {
        var res = global.XerosAuth.createUserAccount({
          loginId: (document.getElementById("admNewId") || {}).value,
          displayName: (document.getElementById("admNewName") || {}).value,
          password: (document.getElementById("admNewPass") || {}).value,
          role: (document.getElementById("admNewRole") || {}).value,
          orgId: (document.getElementById("admNewOrg") || {}).value,
          approvalLimit: Number((document.getElementById("admNewLimit") || {}).value) || 0,
          deputyForId: (document.getElementById("admDepFor") || {}).value,
          deputyUntil: (document.getElementById("admDepUntil") || {}).value
        });
        showBanner(res.ok ? ("Account " + res.user.loginId + " created.") : (res.error || "Failed to create account."), !res.ok);
        if (res.ok) openAdminModal("users");
      });
    }

    modalBody.querySelectorAll("[data-adm-toggle]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var res = global.XerosAuth.toggleUserActive(btn.getAttribute("data-adm-toggle"));
        showBanner(res.ok ? "Account status updated." : res.error, !res.ok);
        openAdminModal("users");
      });
    });

    var wsBtn = modalBody.querySelector("#admCreateWsBtn");
    if (wsBtn) {
      wsBtn.addEventListener("click", function () {
        var res = global.XerosWorkspaces.createWorkspace({
          name: (document.getElementById("wsName") || {}).value,
          ownerOrg: (document.getElementById("wsOwner") || {}).value,
          currency: (document.getElementById("wsCurr") || {}).value,
          timezone: (document.getElementById("wsTz") || {}).value,
          jobPrefix: (document.getElementById("wsPrefix") || {}).value,
          licenceTier: (document.getElementById("wsTier") || {}).value
        });
        showBanner(res.ok ? ("Workspace " + res.workspace.name + " created.") : res.error, !res.ok);
        if (res.ok) {
          if (global.XerosApp) global.XerosApp.reloadWorkspace(res.workspace.id);
          openAdminModal("workspaces");
        }
      });
    }

    modalBody.querySelectorAll("[data-ws-switch]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-ws-switch");
        if (global.XerosApp) global.XerosApp.reloadWorkspace(id);
        closeUiModal();
        showBanner("Switched workspace.", false);
      });
    });

    var supBtn = modalBody.querySelector("#admGrantSupBtn");
    if (supBtn) {
      supBtn.addEventListener("click", function () {
        var sess = getSession();
        var res = global.XerosWorkspaces.grantSupportAccess(getWorkspaceId(), {
          grantedBy: sess ? sess.loginId : "ADMIN",
          reason: (document.getElementById("supReason") || {}).value,
          expiresAt: (document.getElementById("supExpiry") || {}).value
        });
        showBanner(res.ok ? "Support access recorded." : res.error, !res.ok);
        if (res.ok) openAdminModal("workspaces");
      });
    }
  }

  /* -------------------- Role & Scope Enforcement -------------------- */
  function isActionPermitted(actionName, perms) {
    if (!perms) return false;
    var ro = Boolean(perms.readOnly);
    switch (actionName) {
      case "xerosSaveConnection":
      case "xerosPullExternal":
      case "xerosPushExternal":
      case "xerosApplyDbPreset":
      case "xerosTestConnection":
      case "xerosOpenColumnMapModal":
      case "xerosStageImport":
      case "xerosCommitImport":
      case "xerosDiscardStage":
      case "xerosClearAllData":
        return Boolean(perms.canImportExport) && !ro;
      case "xerosLoadDemoSandbox":
        return !ro;
      case "xerosExportPmsAcceptedCsv":
      case "xerosExportFile":
      case "xerosExportExitManifest":
      case "xerosPrintYardSpecPack":
      case "xerosOpenExportHub":
        return Boolean(perms.canPrepareOutputs || perms.canImportExport);
      case "xerosAttachEntityDoc":
      case "xerosAttachInvoiceDoc":
        return Boolean(perms.canUploadDocs) && !ro;
      case "xerosOpenNewEventModal":
      case "xerosOpenNewVesselModal":
      case "xerosOpenNewYardModal":
      case "xerosEditYardModal":
      case "xerosOpenMilestoneModal":
        return Boolean(perms.canConfigureEvent) && !ro;
      case "xerosSetEventRegion":
        return Boolean(perms.canConfigureEvent || perms.canLogReadiness) && !ro;
      case "xerosOpenNominationModal":
        return Boolean(perms.canNominate) && !ro;
      case "xerosOpenJobModal":
      case "xerosPromoteNomination":
      case "xerosOpenMergeNominationModal":
      case "xerosRejectNomination":
      case "xerosOpenDeferModal":
      case "xerosOpenNewRevisionModal":
      case "xerosClonePastJobs":
        return Boolean(perms.canDraftJobs) && !ro;
      case "xerosAdvanceScope":
        return Boolean(perms.canDraftJobs || perms.canApproveTechnical) && !ro;
      case "xerosOpenBidModal":
        return Boolean(perms.canSubmitBid || perms.canViewBudgetsAndCompetingBids) && !ro;
      case "xerosAwardBid":
      case "xerosApproveVariation":
        return Boolean(perms.canApproveCommercial) && !ro;
      case "xerosOpenVariationModal":
        return Boolean(perms.canRaiseVariation) && !ro;
      case "xerosEditVariationModal":
        return Boolean(perms.canEditVariation) && !ro;
      case "xerosOpenInvoiceModal":
      case "xerosApproveInvoice":
        return Boolean(perms.canManageInvoices || perms.canApproveCommercial) && !ro;
      case "xerosOpenReadinessModal":
      case "xerosReplaceReadinessModal":
        return Boolean(perms.canLogReadiness) && !ro;
      case "xerosOpenMaterialModal":
      case "xerosOpenEquipmentModal":
        return Boolean(perms.canManageMaterials) && !ro;
      case "xerosOpenActivityModal":
        return Boolean(perms.canManageSchedule) && !ro;
      case "xerosOpenInspectionModal":
        return Boolean(perms.canLogInspection) && !ro;
      case "xerosOpenProgressModal":
        return Boolean(perms.canUpdateProgress) && !ro;
      case "xerosAcceptJob":
        return Boolean(perms.canAcceptWork) && !ro;
      case "xerosOpenPunchModal":
      case "xerosClosePunch":
        return Boolean(perms.canManagePunch) && !ro;
      default:
        return true;
    }
  }

  function installRuntimeGuards() {
    if (guardsInstalled) return;
    guardsInstalled = true;
    var guarded = [
      "xerosSaveConnection", "xerosPullExternal", "xerosPushExternal", "xerosApplyDbPreset", "xerosTestConnection",
      "xerosOpenColumnMapModal", "xerosStageImport", "xerosCommitImport", "xerosDiscardStage", "xerosClearAllData",
      "xerosLoadDemoSandbox", "xerosAttachEntityDoc", "xerosAttachInvoiceDoc", "xerosSetEventRegion", "xerosClonePastJobs",
      "xerosOpenNewEventModal", "xerosOpenNewVesselModal", "xerosOpenNewYardModal", "xerosEditYardModal", "xerosOpenMilestoneModal",
      "xerosOpenNominationModal", "xerosOpenJobModal", "xerosPromoteNomination", "xerosOpenMergeNominationModal", "xerosRejectNomination",
      "xerosOpenDeferModal", "xerosOpenNewRevisionModal", "xerosAdvanceScope", "xerosOpenBidModal", "xerosAwardBid",
      "xerosOpenVariationModal", "xerosApproveVariation", "xerosEditVariationModal", "xerosOpenInvoiceModal",
      "xerosApproveInvoice", "xerosOpenReadinessModal", "xerosReplaceReadinessModal", "xerosOpenMaterialModal", "xerosOpenEquipmentModal",
      "xerosOpenActivityModal", "xerosOpenInspectionModal", "xerosOpenProgressModal", "xerosAcceptJob",
      "xerosOpenPunchModal", "xerosClosePunch"
    ];
    guarded.forEach(function (fnName) {
      var orig = global[fnName];
      if (typeof orig !== "function") return;
      global[fnName] = function () {
        var sess = getSession();
        var role = getActiveRole(sess);
        var perms = getPerms(role);
        if (!sess || !isActionPermitted(fnName, perms)) {
          showBanner("Action restricted for role: " + (role || "Unauthenticated"), true);
          return;
        }
        return orig.apply(this, arguments);
      };
    });
  }

  function applyRoleAndScopeFilter(root, sess, role, perms) {
    var allowed = perms.routes || [];
    document.querySelectorAll("#mainNav [data-nav]").forEach(function (btn) {
      var route = btn.getAttribute("data-nav");
      var show = allowed.indexOf(route) !== -1 && (route !== "connect" || Boolean(perms.canImportExport));
      setHidden(btn, !show);
    });

    if (!perms.canViewBudgetsAndCompetingBids) {
      var blockedCols = ["budget", "owner direct", "off-hire/d", "internal est.", "base sub.", "staging adj.", "comparable total", "cost delta"];
      root.querySelectorAll("table").forEach(function (tbl) {
        var ths = Array.prototype.slice.call(tbl.querySelectorAll("thead th"));
        var idxs = [];
        ths.forEach(function (th, i) {
          if (blockedCols.indexOf(th.textContent.trim().toLowerCase()) !== -1) idxs.push(i);
        });
        if (!idxs.length) return;
        idxs.reverse().forEach(function (idx) {
          if (ths[idx]) ths[idx].remove();
          tbl.querySelectorAll("tbody tr").forEach(function (tr) {
            if (tr.cells[idx]) tr.cells[idx].remove();
          });
        });
      });
    }

    if (role === "Shipyard and contractors" && sess.orgId) {
      var org = String(sess.orgId).trim().toLowerCase();
      root.querySelectorAll(".table-wrap").forEach(function (w) {
        var bar = w.querySelector(".table-toolbar");
        if (!bar || bar.textContent.toLowerCase().indexOf("yard bids") === -1) return;
        var visible = 0;
        w.querySelectorAll("tbody tr").forEach(function (tr) {
          var yardText = tr.cells[0] ? tr.cells[0].textContent.trim().toLowerCase() : "";
          if (yardText.indexOf(org) === -1 && org.indexOf(yardText) === -1) {
            tr.remove();
          } else {
            visible++;
          }
        });
        var titleEl = bar.querySelector("strong");
        if (titleEl) titleEl.textContent = "Your Yard Bids (" + visible + ")";
      });
    }
  }

  /* -------------------- Work Library Templates -------------------- */
  function buildWorkLibrarySection(role, perms) {
    var store = loadLibStore();
    var templates = store.templates;
    var activeEvId = getActiveEventId();
    var canManage = (!perms.readOnly && Boolean(perms.canDraftJobs)) || role === "Administrator and auditor";
    var canCopy = !perms.readOnly && Boolean(perms.canDraftJobs) && Boolean(activeEvId);

    var wrap = document.createElement("div");
    wrap.id = "xerosWorkLibrarySection";
    wrap.className = "table-wrap";
    wrap.innerHTML =
      '<div class="table-toolbar">' +
        "<strong>Work Library Templates (" + templates.length + ")</strong>" +
        (canManage ? '<button class="btn btn-sm" id="xerosAddTemplateBtn" type="button">+ New Template</button>' : "") +
      "</div>" +
      (!templates.length
        ? '<div class="empty-state">No reusable templates saved yet.</div>'
        : "<table><thead><tr><th>Code / Ver</th><th>Category / Package</th><th>Scope Text</th><th>Supply & Standards</th><th>Actions</th></tr></thead><tbody>" +
          templates.map(function (t) {
            return "<tr>" +
              '<td class="mono"><strong>' + esc(t.code) + '</strong><div style="color:var(--text-muted);font-size:11px;">v' + esc(t.version || 1) + "</div></td>" +
              "<td><strong>" + esc(t.category) + '</strong><div style="color:var(--text-muted);font-size:11.5px;">' + esc(t.vesselPackage || "All Vessels") + "</div></td>" +
              "<td><strong>" + esc(t.title) + '</strong><div style="color:var(--text-muted);font-size:11.5px;">' + esc(t.scopeText || "") + "</div></td>" +
              "<td>" + esc(t.supplySplit || "Yard All") + '<div class="mono" style="color:var(--text-muted);font-size:11px;">' + esc(t.complianceTags || "—") + "</div></td>" +
              '<td style="white-space:nowrap;">' +
                (canCopy ? '<button class="btn btn-primary btn-droplet btn-sm" type="button" data-lib-copy="' + esc(t.id) + '">Copy to Event</button> ' : "") +
                (canManage ? '<button class="btn btn-sm" type="button" data-lib-edit="' + esc(t.id) + '">Update</button>' : "—") +
              "</td>" +
            "</tr>";
          }).join("") +
          "</tbody></table>");

    var addBtn = wrap.querySelector("#xerosAddTemplateBtn");
    if (addBtn) addBtn.addEventListener("click", function () { openTemplateModal(null); });
    wrap.querySelectorAll("[data-lib-copy]").forEach(function (b) { b.addEventListener("click", function () { copyTemplateToEvent(b.getAttribute("data-lib-copy")); }); });
    wrap.querySelectorAll("[data-lib-edit]").forEach(function (b) { b.addEventListener("click", function () { openTemplateModal(b.getAttribute("data-lib-edit")); }); });
    return wrap;
  }

  function openTemplateModal(templateId) {
    var store = loadLibStore();
    var ex = templateId ? store.templates.find(function (t) { return t.id === templateId; }) : null;
    var nextCode = ex ? ex.code : "TPL-" + String(store.templates.length + 1).padStart(3, "0");
    var html =
      '<div class="form-grid">' +
        '<div class="field"><label>Template Code *</label><input id="libCode" type="text" value="' + esc(nextCode) + '" /></div>' +
        '<div class="field"><label>Category</label><select id="libCat">' +
          ["General Services", "Hull/Coating", "Steel", "Deck", "Machinery", "Electrical", "Automation", "Survey"].map(function (c) {
            return "<option" + (ex && ex.category === c ? " selected" : "") + ">" + c + "</option>";
          }).join("") +
        "</select></div>" +
        '<div class="field"><label>Vessel Package</label><input id="libPkg" type="text" value="' + esc(ex ? ex.vesselPackage : "All Vessels") + '" /></div>' +
        '<div class="field"><label>Supply Split</label><select id="libSplit">' +
          ["Yard All", "Owner Materials / Yard Labor", "Owner All"].map(function (s) {
            return "<option" + (ex && ex.supplySplit === s ? " selected" : "") + ">" + s + "</option>";
          }).join("") +
        "</select></div>" +
        '<div class="field" style="grid-column:1 / -1;"><label>Template Title *</label><input id="libTitle" type="text" value="' + esc(ex ? ex.title : "") + '" /></div>' +
        '<div class="field" style="grid-column:1 / -1;"><label>Reusable Scope Text *</label><textarea id="libScope" rows="3">' + esc(ex ? ex.scopeText : "") + "</textarea></div>" +
        '<div class="field" style="grid-column:1 / -1;"><label>Standards / Tags</label><input id="libTags" type="text" value="' + esc(ex ? ex.complianceTags : "ISO-9001") + '" /></div>' +
      "</div>";

    openUiModal(ex ? "Update Template" : "New Template", html, [{
      label: ex ? "Save New Version" : "Save Template",
      primary: true,
      onClick: function () {
        var code = (document.getElementById("libCode") || {}).value.trim();
        var title = (document.getElementById("libTitle") || {}).value.trim();
        var scopeText = (document.getElementById("libScope") || {}).value.trim();
        if (!code || !title || !scopeText) return showBanner("Code, title, and scope text are required.", true);
        var cur = loadLibStore();
        if (ex) {
          var target = cur.templates.find(function (t) { return t.id === ex.id; });
          if (target) {
            target.code = code; target.category = document.getElementById("libCat").value;
            target.vesselPackage = document.getElementById("libPkg").value.trim() || "All Vessels";
            target.supplySplit = document.getElementById("libSplit").value; target.title = title;
            target.scopeText = scopeText; target.complianceTags = document.getElementById("libTags").value.trim();
            target.version = (Number(target.version) || 1) + 1;
          }
        } else {
          cur.templates.push({ id: uid("TPL"), code: code, version: 1, category: document.getElementById("libCat").value, vesselPackage: document.getElementById("libPkg").value.trim() || "All Vessels", supplySplit: document.getElementById("libSplit").value, title: title, scopeText: scopeText, complianceTags: document.getElementById("libTags").value.trim(), createdAt: new Date().toISOString() });
        }
        saveLibStore(cur); closeUiModal(); showBanner(ex ? "Template updated." : "Template saved.", false); enforce();
      }
    }]);
  }

  function copyTemplateToEvent(templateId) {
    var evId = getActiveEventId(), st = getAppState(), tpl = loadLibStore().templates.find(function (t) { return t.id === templateId; });
    if (!evId || !st || !tpl) return showBanner("Select an active docking event first.", true);
    var ws = global.XerosWorkspaces ? global.XerosWorkspaces.getActiveWorkspace() : { jobPrefix: "J" };
    var jobNumber = (ws.jobPrefix || "J") + "-" + String((st.jobs || []).filter(function (j) { return j.eventId === evId; }).length + 1).padStart(3, "0");
    var job = { id: uid("JOB"), eventId: evId, jobNumber: jobNumber, revision: 1, category: tpl.category, equipmentTag: "", spaceId: "", title: tpl.title + (tpl.scopeText ? " — " + tpl.scopeText : ""), supplySplit: tpl.supplySplit || "Yard All", complianceTags: tpl.complianceTags || "", sourceRefs: [tpl.code + " v" + (tpl.version || 1)], internalEstimate: 0, awardedAmount: 0, scopeStatus: "Draft", executionStatus: "Planned", progressPct: 0, isBlocked: false, instructionsPdf: null };
    st.jobs.push(job); st.jobRevisions.push(global.XerosLedger.snapshotJobRevision(job, [], [], "TEMPLATE"));
    var sess = getSession();
    global.XerosLedger.appendAuditRecord(st.auditLogs, { actorId: sess ? sess.loginId : "SYSTEM", role: getActiveRole(sess), entity: jobNumber, action: "COPY_FROM_LIBRARY", details: tpl.code });
    try { localStorage.setItem(global.XerosWorkspaces.getWorkspaceStateKey(getWorkspaceId()), JSON.stringify(st)); } catch (e) {}
    showBanner("Copied " + tpl.code + " as " + jobNumber + ".", false);
    if (global.XerosApp) global.XerosApp.render();
  }

  /* -------------------- Tender Clarifications & Addenda -------------------- */
  function buildClarificationsSection(sess, role, perms) {
    var evId = getActiveEventId(), store = loadLibStore(), isYard = role === "Shipyard and contractors", orgId = String((sess && sess.orgId) || "").trim().toLowerCase();
    var clarifications = store.clarifications.filter(function (c) {
      if (c.eventId !== evId) return false;
      if (isYard && c.visibility !== "All Yards") { var y = String(c.yardName || "").toLowerCase(); return Boolean(orgId) && (y.indexOf(orgId) !== -1 || orgId.indexOf(y) !== -1); }
      return true;
    });
    var addenda = store.addenda.filter(function (a) { return a.eventId === evId; });
    var canLog = !perms.readOnly && Boolean(evId) && ["Customer project engineer", "Superintendent", "Procurement and finance", "Shipyard and contractors"].indexOf(role) !== -1;
    var canAnswer = !perms.readOnly && Boolean(evId) && ["Customer project engineer", "Superintendent", "Procurement and finance"].indexOf(role) !== -1;

    var container = document.createElement("div");
    container.id = "xerosClarificationsSection";
    container.innerHTML =
      '<div class="table-wrap"><div class="table-toolbar"><strong>Tender Clarifications (' + clarifications.length + ")</strong>" + (canLog ? '<button class="btn btn-sm" id="xerosLogClarBtn" type="button">+ Log Query</button>' : "") + "</div>" +
      (!clarifications.length ? '<div class="empty-state">No tender clarifications logged.</div>' : "<table><thead><tr><th>Ref</th><th>Job #</th><th>Visibility / Yard</th><th>Query & Answer</th><th>Due</th><th>Status</th><th>Action</th></tr></thead><tbody>" + clarifications.map(function (c) {
        return '<tr><td class="mono"><strong>' + esc(c.ref) + '</strong></td><td class="mono">' + esc(c.jobNumber || "ALL") + "</td><td>" + esc(c.visibility) + (c.yardName ? '<div style="font-size:11.5px;color:var(--text-muted);">' + esc(c.yardName) + "</div>" : "") + "</td><td><strong>Q:</strong> " + esc(c.query) + (c.answer ? '<div style="margin-top:3px;color:var(--ok);"><strong>A:</strong> ' + esc(c.answer) + "</div>" : "") + '</td><td class="mono">' + esc(c.dueDate || "—") + "</td><td>" + (c.answer ? '<span class="badge badge-ok">Answered</span>' : '<span class="badge badge-warn">Open</span>') + "</td><td>" + (!c.answer && canAnswer ? '<button class="btn btn-sm" type="button" data-clar-ans="' + esc(c.id) + '">Answer</button>' : "—") + "</td></tr>";
      }).join("") + "</tbody></table>") + "</div>" +
      '<div class="table-wrap"><div class="table-toolbar"><strong>Tender Addenda (' + addenda.length + ")</strong>" + (canAnswer ? '<button class="btn btn-primary btn-droplet btn-sm" id="xerosIssueAddBtn" type="button">+ Issue Addendum</button>' : "") + "</div>" +
      (!addenda.length ? '<div class="empty-state">No tender addenda issued.</div>' : "<table><thead><tr><th>Addendum #</th><th>Spec Rev</th><th>Changed Jobs</th><th>Summary</th><th>Acknowledgements</th><th>Action</th></tr></thead><tbody>" + addenda.map(function (a) {
        var acks = Array.isArray(a.acknowledgements) ? a.acknowledgements : [], acked = isYard && acks.some(function (x) { return x.actorId === (sess ? sess.loginId : ""); });
        return '<tr><td class="mono"><strong>' + esc(a.addendumNumber) + '</strong></td><td class="mono">Rev ' + esc(a.specRev || 1) + '</td><td class="mono">' + esc(a.changedJobs || "ALL") + "</td><td>" + esc(a.summary) + "</td><td>" + (acks.length ? acks.map(function (x) { return esc(x.orgId || x.actorId); }).join(", ") : "None yet") + "</td><td>" + (isYard && !acked ? '<button class="btn btn-primary btn-sm" type="button" data-add-ack="' + esc(a.id) + '">Acknowledge</button>' : acked ? '<span class="badge badge-ok">Acknowledged</span>' : "—") + "</td></tr>";
      }).join("") + "</tbody></table>") + "</div>";

    var logBtn = container.querySelector("#xerosLogClarBtn"); if (logBtn) logBtn.addEventListener("click", function () { openClarificationModal(sess, role); });
    var issBtn = container.querySelector("#xerosIssueAddBtn"); if (issBtn) issBtn.addEventListener("click", openAddendumModal);
    container.querySelectorAll("[data-clar-ans]").forEach(function (b) { b.addEventListener("click", function () { openAnswerModal(b.getAttribute("data-clar-ans")); }); });
    container.querySelectorAll("[data-add-ack]").forEach(function (b) { b.addEventListener("click", function () { acknowledgeAddendum(b.getAttribute("data-add-ack"), sess); }); });
    return container;
  }

  function openClarificationModal(sess, role) {
    var evId = getActiveEventId();
    if (!evId) return;
    var isYard = role === "Shipyard and contractors";
    var ref = "CLQ-" + String(loadLibStore().clarifications.length + 1).padStart(3, "0");
    var singleSel = isYard ? " selected" : "";
    var orgVal = esc(isYard && sess ? sess.orgId : "");
    var html = `<div class="form-grid"><div class="field"><label>Ref</label><input id="clRef" type="text" value="${esc(ref)}" /></div><div class="field"><label>Job #</label><input id="clJob" type="text" /></div><div class="field"><label>Visibility</label><select id="clVis"><option value="All Yards">All Yards</option><option value="Single Yard"${singleSel}>Single Yard</option></select></div><div class="field"><label>Yard</label><input id="clYard" type="text" value="${orgVal}" /></div><div class="field"><label>Due</label><input id="clDue" type="date" /></div><div class="field" style="grid-column:1/-1;"><label>Query *</label><textarea id="clQuery" rows="3"></textarea></div></div>`;
    openUiModal("Log Clarification", html, [{
      label: "Submit",
      primary: true,
      onClick: function () {
        var q = document.getElementById("clQuery").value.trim();
        if (!q) return;
        var cur = loadLibStore();
        cur.clarifications.push({
          id: uid("CLQ"),
          eventId: evId,
          ref: document.getElementById("clRef").value.trim() || ref,
          jobNumber: document.getElementById("clJob").value.trim() || "ALL",
          visibility: document.getElementById("clVis").value,
          yardName: document.getElementById("clYard").value.trim(),
          dueDate: document.getElementById("clDue").value,
          query: q,
          answer: "",
          createdAt: new Date().toISOString()
        });
        saveLibStore(cur);
        closeUiModal();
        enforce();
      }
    }]);
  }

  function openAnswerModal(clarId) {
    openUiModal("Answer Clarification", '<div class="form-grid" style="grid-template-columns:1fr;"><div class="field"><label>Answer *</label><textarea id="clAnsText" rows="3"></textarea></div><div class="field"><label>Visibility</label><select id="clAnsVis"><option value="All Yards">All Yards</option><option value="Single Yard">Single Yard Only</option></select></div></div>', [{
      label: "Save",
      primary: true,
      onClick: function () {
        var ans = document.getElementById("clAnsText").value.trim();
        if (!ans) return;
        var cur = loadLibStore(), item = cur.clarifications.find(function (c) { return c.id === clarId; });
        if (item) { item.answer = ans; item.visibility = document.getElementById("clAnsVis").value; item.answeredAt = new Date().toISOString(); saveLibStore(cur); }
        closeUiModal();
        enforce();
      }
    }]);
  }

  function openAddendumModal() {
    var evId = getActiveEventId();
    if (!evId) return;
    var num = "ADD-" + String(loadLibStore().addenda.length + 1).padStart(2, "0");
    openUiModal("Issue Addendum", '<div class="form-grid"><div class="field"><label>Addendum #</label><input id="adNum" type="text" value="' + esc(num) + '" /></div><div class="field"><label>Rev</label><input id="adRev" type="number" value="2" /></div><div class="field" style="grid-column:1/-1;"><label>Changed Jobs *</label><input id="adJobs" type="text" /></div><div class="field" style="grid-column:1/-1;"><label>Summary *</label><textarea id="adSum" rows="3"></textarea></div></div>', [{
      label: "Issue",
      primary: true,
      onClick: function () {
        var jobs = document.getElementById("adJobs").value.trim(), sum = document.getElementById("adSum").value.trim();
        if (!jobs || !sum) return;
        var cur = loadLibStore();
        cur.addenda.push({ id: uid("ADD"), eventId: evId, addendumNumber: document.getElementById("adNum").value.trim() || num, specRev: +document.getElementById("adRev").value || 2, changedJobs: jobs, summary: sum, acknowledgements: [], issuedAt: new Date().toISOString() });
        saveLibStore(cur);
        closeUiModal();
        enforce();
      }
    }]);
  }

  function acknowledgeAddendum(addId, sess) {
    var cur = loadLibStore(), item = cur.addenda.find(function (a) { return a.id === addId; });
    if (!item || !sess) return;
    item.acknowledgements = item.acknowledgements || [];
    item.acknowledgements.push({ actorId: sess.loginId, orgId: sess.orgId || sess.loginId, utcTimestamp: new Date().toISOString() });
    saveLibStore(cur);
    enforce();
  }

  /* -------------------- Daily Reports & Tanker/Survey Ops -------------------- */
  function buildExecutionOpsSection(perms) {
    var evId = getActiveEventId(), store = loadOpsStore();
    var reports = store.dailyReports.filter(function (r) { return r.eventId === evId; });
    var tanks = store.tanks.filter(function (t) { return t.eventId === evId; });
    var repairs = store.measuredRepairs.filter(function (m) { return m.eventId === evId; });
    var cargo = store.cargoLines.filter(function (c) { return c.eventId === evId; });
    var canWrite = !perms.readOnly && Boolean(evId);

    var box = document.createElement("div");
    box.id = "xerosDailyTankerSection";
    box.innerHTML =
      '<div class="table-wrap"><div class="table-toolbar"><strong>Daily Reports (' + reports.length + ")</strong>" + (canWrite ? '<button class="btn btn-sm" id="xerosAddDailyBtn" type="button">+ Daily Report</button>' : "") + "</div>" +
      (!reports.length ? '<div class="empty-state">No daily reports recorded.</div>' : "<table><thead><tr><th>Date</th><th>Rev</th><th>Yesterday & Next Shift</th><th>Blockers & Spares</th><th>Forecast Redelivery</th><th>Status</th><th>Action</th></tr></thead><tbody>" + reports.map(function (r) {
        return '<tr><td class="mono"><strong>' + esc(r.reportDate) + '</strong></td><td class="mono">Rev ' + esc(r.revision || 1) + "</td><td><strong>Prev:</strong> " + esc(r.yesterdayWork) + '<div style="color:var(--text-muted);font-size:11.5px;"><strong>Next:</strong> ' + esc(r.nextShiftWork) + "</div></td><td>" + esc(r.blockersAndSpares || "—") + '</td><td class="mono">' + esc(r.forecastRedelivery || "—") + "</td><td>" + (r.frozen ? '<span class="badge badge-ok">Frozen</span>' : '<span class="badge badge-warn">Draft</span>') + "</td><td>" + (!r.frozen && canWrite ? '<button class="btn btn-sm" type="button" data-rep-freeze="' + esc(r.id) + '">Freeze</button>' : "—") + "</td></tr>";
      }).join("") + "</tbody></table>") + "</div>" +
      '<div class="grid-2"><div class="table-wrap"><div class="table-toolbar"><strong>Tank & Space Register (' + tanks.length + ")</strong>" + (canWrite ? '<button class="btn btn-sm" id="xerosAddTankBtn" type="button">+ Add Tank / Space</button>' : "") + "</div>" +
      (!tanks.length ? '<div class="empty-state">No tank or space records logged.</div>' : "<table><thead><tr><th>Space ID</th><th>Service & Coating</th><th>Dwg Rev</th><th>Findings & Disposition</th><th>Permit / Access</th></tr></thead><tbody>" + tanks.map(function (t) {
        return '<tr><td class="mono"><strong>' + esc(t.spaceId) + "</strong></td><td>" + esc(t.service) + '<div style="color:var(--text-muted);font-size:11.5px;">' + esc(t.coating || "—") + '</div></td><td class="mono">' + esc(t.drawingRev || "—") + "</td><td>" + esc(t.findings || "—") + '<div style="color:var(--primary);font-size:11.5px;">' + esc(t.disposition || "Pending") + "</div></td><td>" + esc(t.permitStatus || "—") + "</td></tr>";
      }).join("") + "</tbody></table>") + "</div>" +
      '<div class="table-wrap"><div class="table-toolbar"><strong>Measured Repairs & Cargo Systems (' + (repairs.length + cargo.length) + ")</strong>" + (canWrite ? '<div><button class="btn btn-sm" id="xerosAddMeasuredBtn" type="button">+ Measured</button> <button class="btn btn-sm" id="xerosAddCargoBtn" type="button">+ Cargo</button></div>' : "") + "</div>" +
      (!repairs.length && !cargo.length ? '<div class="empty-state">No measured repairs or cargo tests logged.</div>' : "<table><thead><tr><th>Type</th><th>Ref / Tag</th><th>Item / Location</th><th>Est / Meas / Signed</th><th>Witness / Result</th></tr></thead><tbody>" + repairs.map(function (m) {
        return '<tr><td><span class="badge badge-primary">Measured</span></td><td class="mono">' + esc(m.jobNumber || "—") + "</td><td>" + esc(m.location) + " (" + esc(m.unit) + ')</td><td class="mono">' + esc(m.estQty) + " / " + esc(m.measQty) + " / " + esc(m.signedQty || m.measQty) + "</td><td>" + esc(m.status || "Measured") + "</td></tr>";
      }).join("") + cargo.map(function (c) {
        return '<tr><td><span class="badge badge-ok">Cargo</span></td><td class="mono">' + esc(c.tag) + "</td><td>" + esc(c.systemName) + " · " + esc(c.testRef || "—") + '</td><td class="mono">' + esc(c.vesselPackage) + "</td><td>" + esc(c.witness || "—") + " · " + esc(c.result) + "</td></tr>";
      }).join("") + "</tbody></table>") + "</div></div>";

    var dBtn = box.querySelector("#xerosAddDailyBtn"); if (dBtn) dBtn.addEventListener("click", openDailyReportModal);
    var tBtn = box.querySelector("#xerosAddTankBtn"); if (tBtn) tBtn.addEventListener("click", openTankModal);
    var mBtn = box.querySelector("#xerosAddMeasuredBtn"); if (mBtn) mBtn.addEventListener("click", openMeasuredModal);
    var cBtn = box.querySelector("#xerosAddCargoBtn"); if (cBtn) cBtn.addEventListener("click", openCargoModal);
    box.querySelectorAll("[data-rep-freeze]").forEach(function (b) {
      b.addEventListener("click", function () {
        var cur = loadOpsStore(), r = cur.dailyReports.find(function (x) { return x.id === b.getAttribute("data-rep-freeze"); });
        if (r) { r.frozen = true; r.frozenAt = new Date().toISOString(); saveOpsStore(cur); }
        enforce();
      });
    });
    return box;
  }

  function openDailyReportModal() {
    var evId = getActiveEventId(), today = new Date().toISOString().slice(0, 10);
    if (!evId) return;
    openUiModal("New Daily Report", '<div class="form-grid"><div class="field"><label>Date *</label><input id="drDate" type="date" value="' + today + '" /></div><div class="field"><label>Redelivery</label><input id="drRedel" type="date" /></div><div class="field" style="grid-column:1/-1;"><label>Yesterday *</label><input id="drPrev" type="text" /></div><div class="field" style="grid-column:1/-1;"><label>Next Shift *</label><input id="drNext" type="text" /></div><div class="field" style="grid-column:1/-1;"><label>Blockers</label><input id="drBlk" type="text" /></div></div>', [{
      label: "Save", primary: true,
      onClick: function () {
        var prev = document.getElementById("drPrev").value.trim(), next = document.getElementById("drNext").value.trim();
        if (!prev || !next) return;
        var cur = loadOpsStore(), repDate = document.getElementById("drDate").value || today, rev = cur.dailyReports.filter(function (r) { return r.eventId === evId && r.reportDate === repDate; }).length + 1;
        cur.dailyReports.unshift({ id: uid("DRP"), eventId: evId, reportDate: repDate, revision: rev, yesterdayWork: prev, nextShiftWork: next, blockersAndSpares: document.getElementById("drBlk").value.trim(), forecastRedelivery: document.getElementById("drRedel").value, frozen: false });
        saveOpsStore(cur); closeUiModal(); enforce();
      }
    }]);
  }

  function openTankModal() {
    var evId = getActiveEventId();
    if (!evId) return;
    openUiModal("Add Tank / Space", '<div class="form-grid"><div class="field"><label>Space ID *</label><input id="tkId" type="text" /></div><div class="field"><label>Service</label><input id="tkSvc" type="text" /></div><div class="field"><label>Coating</label><input id="tkCoat" type="text" /></div><div class="field"><label>Dwg Rev</label><input id="tkDwg" type="text" /></div><div class="field"><label>Disposition</label><input id="tkDisp" type="text" /></div><div class="field"><label>Permit</label><input id="tkPerm" type="text" /></div><div class="field" style="grid-column:1/-1;"><label>Findings</label><input id="tkFind" type="text" /></div></div>', [{
      label: "Save", primary: true,
      onClick: function () {
        var spaceId = document.getElementById("tkId").value.trim();
        if (!spaceId) return;
        var cur = loadOpsStore();
        cur.tanks.push({ id: uid("TNK"), eventId: evId, spaceId: spaceId, service: document.getElementById("tkSvc").value.trim() || "Space", coating: document.getElementById("tkCoat").value.trim(), drawingRev: document.getElementById("tkDwg").value.trim(), disposition: document.getElementById("tkDisp").value.trim(), permitStatus: document.getElementById("tkPerm").value.trim(), findings: document.getElementById("tkFind").value.trim() });
        saveOpsStore(cur); closeUiModal(); enforce();
      }
    }]);
  }

  function openMeasuredModal() {
    var evId = getActiveEventId();
    if (!evId) return;
    openUiModal("Log Measured Repair", '<div class="form-grid"><div class="field"><label>Job #</label><input id="mrJob" type="text" /></div><div class="field"><label>Location *</label><input id="mrLoc" type="text" /></div><div class="field"><label>Unit</label><select id="mrUnit"><option>kg</option><option>m2</option><option>m</option></select></div><div class="field"><label>Est</label><input id="mrEst" type="number" value="0" /></div><div class="field"><label>Meas</label><input id="mrMeas" type="number" value="0" /></div><div class="field"><label>Signed</label><input id="mrSign" type="number" value="0" /></div></div>', [{
      label: "Save", primary: true,
      onClick: function () {
        var loc = document.getElementById("mrLoc").value.trim();
        if (!loc) return;
        var cur = loadOpsStore();
        cur.measuredRepairs.push({ id: uid("MSR"), eventId: evId, jobNumber: document.getElementById("mrJob").value.trim(), location: loc, unit: document.getElementById("mrUnit").value, estQty: +document.getElementById("mrEst").value || 0, measQty: +document.getElementById("mrMeas").value || 0, signedQty: +document.getElementById("mrSign").value || 0, status: "Measured" });
        saveOpsStore(cur); closeUiModal(); enforce();
      }
    }]);
  }

  function openCargoModal() {
    var evId = getActiveEventId();
    if (!evId) return;
    openUiModal("Log Cargo Test", '<div class="form-grid"><div class="field"><label>System *</label><input id="cgSys" type="text" /></div><div class="field"><label>Tag *</label><input id="cgTag" type="text" /></div><div class="field"><label>Package</label><select id="cgPkg"><option>Oil Tanker</option><option>Product Tanker</option><option>Chemical Tanker</option><option>Gas Carrier</option></select></div><div class="field"><label>Test Ref</label><input id="cgTest" type="text" /></div><div class="field"><label>Witness</label><input id="cgWit" type="text" /></div><div class="field"><label>Result</label><select id="cgRes"><option>Pending</option><option>Passed</option><option>Failed</option></select></div></div>', [{
      label: "Save", primary: true,
      onClick: function () {
        var sys = document.getElementById("cgSys").value.trim(), tag = document.getElementById("cgTag").value.trim();
        if (!sys || !tag) return;
        var cur = loadOpsStore();
        cur.cargoLines.push({ id: uid("CRG"), eventId: evId, systemName: sys, tag: tag, vesselPackage: document.getElementById("cgPkg").value, testRef: document.getElementById("cgTest").value.trim(), witness: document.getElementById("cgWit").value.trim(), result: document.getElementById("cgRes").value });
        saveOpsStore(cur); closeUiModal(); enforce();
      }
    }]);
  }

  /* -------------------- Login Screen & Main Enforcement Loop -------------------- */
  function mountLoginScreen(root) {
    if (root.querySelector("#xerosLoginForm")) return;
    root.innerHTML =
      '<div class="card login-shell">' +
        "<h2>Sign In — Xeros Docking OS</h2>" +
        '<p class="section-desc" style="margin:0 0 16px;">Enter your Login ID and Password.</p>' +
        '<form id="xerosLoginForm" autocomplete="on">' +
          '<div class="form-grid" style="grid-template-columns:1fr;">' +
            '<div class="field"><label for="loginUserId">Login ID</label><input id="loginUserId" type="text" autocomplete="username" placeholder="Enter Login ID" required /></div>' +
            '<div class="field"><label for="loginPassword">Password</label><input id="loginPassword" type="password" autocomplete="current-password" placeholder="Enter password" required /></div>' +
          "</div>" +
          '<div id="loginErrorBox" class="status-banner error hidden" style="margin-top:12px;"></div>' +
          '<div style="margin-top:16px;"><button class="btn btn-primary btn-droplet" id="loginSubmitBtn" type="submit" style="width:100%;">Sign In</button></div>' +
        "</form>" +
      "</div>";

    var form = document.getElementById("xerosLoginForm");
    if (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var idVal = (document.getElementById("loginUserId") || {}).value || "";
        var pwVal = (document.getElementById("loginPassword") || {}).value || "";
        if (!global.XerosAuth) return;
        var res = global.XerosAuth.loginWithCredentials(idVal, pwVal);
        if (!res.ok) {
          var box = document.getElementById("loginErrorBox");
          if (box) { box.textContent = res.error || "Invalid login ID or password."; setHidden(box, false); }
          return;
        }
        enforce();
      });
    }
  }

  function injectTabExtras(root, sess, role, perms) {
    var hash = window.location.hash.replace(/^#/, "") || "overview";
    if (hash === "commercial") hash = "tenders";
    ["xerosWorkLibrarySection", "xerosClarificationsSection", "xerosDailyTankerSection"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.remove();
    });

    if (hash === "scope" && (perms.routes || []).indexOf("scope") !== -1) root.appendChild(buildWorkLibrarySection(role, perms));
    else if (hash === "tenders" && (perms.routes || []).indexOf("tenders") !== -1) root.appendChild(buildClarificationsSection(sess, role, perms));
    else if (hash === "execution" && (perms.routes || []).indexOf("execution") !== -1) root.appendChild(buildExecutionOpsSection(perms));
  }

  function scheduleEnforce() {
    if (enforceTimer) clearTimeout(enforceTimer);
    enforceTimer = setTimeout(enforce, 15);
  }

  function enforce() {
    if (isBusy) return;
    if (enforceTimer) { clearTimeout(enforceTimer); enforceTimer = null; }
    var sess = getSession(), root = document.getElementById("viewRoot");
    if (!root) return;

    isBusy = true;
    if (rootObserver) rootObserver.disconnect();
    try {
      closeAllSelectMenus();
      installRuntimeGuards();
      ensureTopbarControls(sess);
      ensureShellLayout(sess);

      if (!sess) {
        mountLoginScreen(root);
        if (global.XerosMap && typeof global.XerosMap.refresh === "function") global.XerosMap.refresh();
        return;
      }

      var role = getActiveRole(sess), perms = getPerms(role);
      if (root.querySelector("#xerosLoginForm") || !root.innerHTML.trim()) {
        if (global.XerosApp && typeof global.XerosApp.render === "function") global.XerosApp.render();
      }

      applyRoleAndScopeFilter(root, sess, role, perms);
      injectTabExtras(root, sess, role, perms);
      if (global.XerosMap && typeof global.XerosMap.refresh === "function") global.XerosMap.refresh();
      upgradeSelects(document);
    } finally {
      isBusy = false;
      if (rootObserver && root) rootObserver.observe(root, { childList: true, subtree: false });
    }
  }

  function init() {
    var root = document.getElementById("viewRoot");
    if (root) {
      rootObserver = new MutationObserver(function () { if (!isBusy) scheduleEnforce(); });
      rootObserver.observe(root, { childList: true, subtree: false });
    }
    window.addEventListener("hashchange", scheduleEnforce);
    enforce();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  global.XerosUI = {
    enforce: enforce,
    openAdminModal: openAdminModal,
    toggleDrawer: setDrawerExpanded,
    upgradeSelects: upgradeSelects,
    closeAllSelectMenus: closeAllSelectMenus,
    seedDemoExtras: seedDemoExtras
  };
})(typeof window !== "undefined" ? window : globalThis);
