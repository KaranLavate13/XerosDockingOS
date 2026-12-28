/* Xeros Docking OS — Shore Dry-Docking Operations Engine (app.js)
   Full replacement for project root app.js.
   Multi-workspace isolated, strictly role-scoped, 100% offline-capable (.exe & .apk safe).
   Includes Dimensioned Shore Dock Chart, Dedicated Yard & Vessel Fitment + Cloning Tab,
   Yard Comparison Matrix, Regional Cert Checker, Machinery Register, Live Sync Telemetry,
   and 5-second click-anchored single-line red prerequisite warnings. */

(function (global) {
  "use strict";

  const EMPTY_STORE = () => ({
    vessels: [],
    yards: [],
    equipment: [],
    events: [],
    milestones: [],
    nominations: [],
    jobs: [],
    jobRevisions: [],
    activities: [],
    bids: [],
    variations: [],
    invoices: [],
    materials: [],
    readiness: [],
    inspections: [],
    punchWarranty: [],
    auditLogs: []
  });

  const MAX_PDF_BYTES = 10 * 1024 * 1024;
  const QUEUE_KEY = "xeros_docking_os_offline_queue_v1";

  let activeWorkspaceId = getWorkspaceId();
  let state = loadState(activeWorkspaceId);
  let connConfig = loadConn();
  let undoStack = [];
  let activeRoute = parseRoute();
  let activeEventId = state.events[0]?.id || "";
  let activeRole = getResolvedSessionRole();
  let stagedImport = null;
  let boardFilters = { search: "", category: "ALL", blockedOnly: false };
  let fitmentFilters = { vesselId: state.vessels[0]?.id || "", yardId: "" };
  let draftJobPdf = null;
  let activeColumnMapId = "";
  let isSyncingNow = false;

  /* -------------------- Workspace, Auth & Permissions -------------------- */
  function byId(id) {
    return document.getElementById(id);
  }

  function getWorkspaceId() {
    if (global.XerosWorkspaces && typeof global.XerosWorkspaces.getActiveWorkspaceId === "function") {
      return global.XerosWorkspaces.getActiveWorkspaceId();
    }
    return "WS-DEFAULT";
  }

  function getActiveWorkspace() {
    if (global.XerosWorkspaces && typeof global.XerosWorkspaces.getActiveWorkspace === "function") {
      return global.XerosWorkspaces.getActiveWorkspace();
    }
    return { id: "WS-DEFAULT", name: "Primary Workspace", currency: "USD", timezone: "UTC", jobPrefix: "J", reportIdentity: "XEROS DOCKING OPS" };
  }

  function getStateStorageKey(wsId) {
    if (global.XerosWorkspaces && typeof global.XerosWorkspaces.getWorkspaceStateKey === "function") {
      return global.XerosWorkspaces.getWorkspaceStateKey(wsId || activeWorkspaceId);
    }
    return "xeros_docking_os_state_v3";
  }

  function getAuthSession() {
    return global.XerosAuth && typeof global.XerosAuth.getSession === "function" ? global.XerosAuth.getSession() : null;
  }

  function isOwnerSession() {
    const s = getAuthSession();
    return Boolean(s && s.isOwnerMaster);
  }

  function getResolvedSessionRole() {
    const session = getAuthSession();
    if (!session) return "Customer project engineer";
    if (global.XerosAuth && typeof global.XerosAuth.getActiveRole === "function") {
      return global.XerosAuth.getActiveRole(session);
    }
    return session.isOwnerMaster ? session.role : (session.assignedRole || session.role);
  }

  function getActivePerms() {
    const role = getResolvedSessionRole();
    activeRole = role;
    if (global.XerosAuth && typeof global.XerosAuth.getPermissions === "function") {
      return global.XerosAuth.getPermissions(role);
    }
    return { routes: ["overview"], cards: ["jobs"], sections: ["blockers", "milestones"], canViewBudgetsAndCompetingBids: false, readOnly: true };
  }

  function canViewCommercials() {
    return Boolean(getActivePerms().canViewBudgetsAndCompetingBids);
  }

  function isReadOnlyRole() {
    return Boolean(getActivePerms().readOnly);
  }

  function checkMandate(amount, cumulative) {
    if (global.XerosAuth && typeof global.XerosAuth.checkApprovalAuthority === "function") {
      return global.XerosAuth.checkApprovalAuthority(amount, getAuthSession(), cumulative);
    }
    return { allowed: true, reason: "" };
  }

  /* -------------------- Storage, Undo & Offline Queue -------------------- */
  function loadState(wsId) {
    try {
      const raw = localStorage.getItem(getStateStorageKey(wsId));
      if (!raw) return EMPTY_STORE();
      return { ...EMPTY_STORE(), ...JSON.parse(raw) };
    } catch {
      return EMPTY_STORE();
    }
  }

  function saveState(auditEntry = null, skipQueue = false) {
    if (auditEntry) {
      const session = getAuthSession();
      const rec = {
        actorId: session ? session.loginId : "SYSTEM",
        role: getResolvedSessionRole(),
        ...auditEntry
      };
      if (global.XerosLedger && typeof global.XerosLedger.appendAuditRecord === "function") {
        state.auditLogs = Array.isArray(state.auditLogs) ? state.auditLogs : [];
        global.XerosLedger.appendAuditRecord(state.auditLogs, rec);
      } else {
        state.auditLogs.unshift({ id: uid("AUD"), utcTimestamp: new Date().toISOString(), ...rec });
      }
      if (!skipQueue && global.XerosConnector && typeof global.XerosConnector.enqueueOp === "function") {
        global.XerosConnector.enqueueOp(auditEntry.entity, auditEntry.action, auditEntry.details);
      }
    }
    try {
      localStorage.setItem(getStateStorageKey(activeWorkspaceId), JSON.stringify(state));
    } catch {
      notify("Browser storage limit reached. Export a JSON snapshot or move heavy files to the Offline Vault.", true);
    }
    updateHeaderSelectors();
    if (connConfig.mode === "rest_api" && connConfig.endpointUrl && auditEntry && navigator.onLine !== false) {
      pushToExternalDatabase(true);
    }
  }

  function clearSyncHistory(confirmed = false) {
    if (!isOwnerSession()) {
      notify("Access denied: only the Owner can clear sync history.", true);
      return;
    }
    if (confirmed !== true) {
      openModal(
        "Confirm Clear Sync History",
        `<div class="status-banner error" style="margin-bottom:12px;"><span>Are you sure you want to clear the sync history for this workspace?</span></div>
         <p style="margin:0;color:var(--text-muted);">This permanently deletes all sync queue records for the current workspace and cannot be undone.</p>`,
        [
          { label: "Yes, Clear Sync History", danger: true, onClick: () => clearSyncHistory(true) },
          { label: "Back", primary: false, onClick: openOfflineQueueModal }
        ]
      );
      return;
    }
    try {
      const raw = localStorage.getItem(QUEUE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      const remaining = Array.isArray(list) ? list.filter((x) => x.workspaceId !== activeWorkspaceId) : [];
      localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
    } catch {
      notify("Could not clear sync history from browser storage.", true);
      return;
    }
    saveState({ entity: "SYNC_QUEUE", action: "CLEAR_HISTORY", details: `Cleared sync history for ${activeWorkspaceId}` }, true);
    notify("Sync history cleared for this workspace.", false);
    openOfflineQueueModal();
  }

  function reloadWorkspace(nextWsId) {
    if (nextWsId && global.XerosWorkspaces) {
      global.XerosWorkspaces.setActiveWorkspaceId(nextWsId);
    }
    activeWorkspaceId = getWorkspaceId();
    state = loadState(activeWorkspaceId);
    undoStack = [];
    stagedImport = null;
    draftJobPdf = null;
    activeEventId = state.events[0]?.id || "";
    fitmentFilters.vesselId = state.vessels[0]?.id || "";
    render();
  }

  function pushUndoSnapshot() {
    undoStack.push(JSON.stringify(state));
    if (undoStack.length > 35) undoStack.shift();
    const undoBtn = byId("undoBtn");
    if (undoBtn) undoBtn.disabled = undoStack.length === 0;
  }

  function undoLast() {
    if (isReadOnlyRole() || !undoStack.length) return;
    const prev = undoStack.pop();
    state = JSON.parse(prev);
    localStorage.setItem(getStateStorageKey(activeWorkspaceId), prev);
    const undoBtn = byId("undoBtn");
    if (undoBtn) undoBtn.disabled = undoStack.length === 0;
    notify("Reverted last change.", false);
    render();
  }

  function loadConn() {
    if (global.XerosConnector && typeof global.XerosConnector.getConfig === "function") {
      return global.XerosConnector.getConfig();
    }
    return { presetId: "local_session", mode: "local_session", endpointUrl: "", authHeaderName: "Authorization", authHeaderValue: "", syncMethod: "POST", lastSyncAt: null, lastStatus: "Offline / Local Vault Ready" };
  }

  function saveConn() {
    if (global.XerosConnector && typeof global.XerosConnector.saveConfig === "function") {
      connConfig = global.XerosConnector.saveConfig(connConfig);
    }
  }

  /* -------------------- Helpers & Click-Anchored Warnings -------------------- */
  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  }

  function esc(val) {
    if (val === null || val === undefined) return "";
    return String(val)
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function fmtNum(n, decimals = 2) {
    if (n === null || n === undefined || n === "" || Number.isNaN(Number(n))) return "—";
    return Number(n).toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }

  function showClickWarning(message, anchorEl, ev) {
    const singleLine = String(message || "Complete the previous step first.").replace(/\s+/g, " ").trim();
    const pop = document.createElement("div");
    pop.className = "xeros-click-warn";
    pop.setAttribute("role", "alert");
    pop.textContent = singleLine;

    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;
    if (ev && typeof ev.clientX === "number" && typeof ev.clientY === "number" && (ev.clientX || ev.clientY)) {
      x = ev.clientX;
      y = ev.clientY;
    } else if (anchorEl && typeof anchorEl.getBoundingClientRect === "function") {
      const r = anchorEl.getBoundingClientRect();
      x = r.left + r.width / 2;
      y = r.top;
    }

    const pad = 14;
    pop.style.left = `${Math.max(pad, Math.min(window.innerWidth - pad, x))}px`;
    pop.style.top = `${Math.max(pad + 28, Math.min(window.innerHeight - pad, y))}px`;
    document.body.appendChild(pop);

    window.setTimeout(() => pop.classList.add("is-hiding"), 5000);
    window.setTimeout(() => {
      if (pop.parentNode) pop.parentNode.removeChild(pop);
    }, 5450);
  }

  function getClickEvent(ev) {
    if (ev && typeof ev.clientX === "number") return ev;
    if (typeof window !== "undefined" && window.event && typeof window.event.clientX === "number") return window.event;
    return null;
  }

  function rowDocBtn(entityType, entityId, entityLabel, label = "Files", category = "Report", filterCategory = "ALL") {
    const count = global.XerosDocs && typeof global.XerosDocs.countDocsFor === "function"
      ? global.XerosDocs.countDocsFor(entityType, entityId, filterCategory)
      : 0;
    return `<button class="btn btn-doc-pill" type="button" onclick="window.xerosOpenRowDocs('${esc(entityType)}','${esc(entityId)}','${esc(entityLabel)}','${esc(category)}','${esc(filterCategory)}',event)">${esc(label)}${count ? ` (${count})` : ""}</button>`;
  }

  function notify(msg, isError = false) {
    const banner = byId("globalBanner");
    const text = byId("globalBannerText");
    if (!banner || !text) return;
    text.textContent = msg;
    banner.classList.remove("hidden", "error", "ok");
    banner.classList.add(isError ? "error" : "ok");
  }

  function setBuffering(active, label) {
    isSyncingNow = Boolean(active);
    updateSyncPill();
    if (global.XerosBg && typeof global.XerosBg.setBuffering === "function") {
      global.XerosBg.setBuffering(Boolean(active), label);
    }
  }

  function getActiveEvent() {
    if (!activeEventId && state.events.length) activeEventId = state.events[0].id;
    return state.events.find((e) => e.id === activeEventId) || null;
  }

  function requireActiveEvent(actionLabel, clickEv, anchorEl) {
    const ev = getActiveEvent();
    if (!ev) {
      const msg = `No docking event loaded; create one or load demo data in Data Connection & Import before ${actionLabel}.`;
      showClickWarning(msg, anchorEl, clickEv);
      notify(msg, true);
      return null;
    }
    return ev;
  }

  function scoped(collection) {
    const ev = getActiveEvent();
    if (!ev) return [];
    return (state[collection] || []).filter((item) => item.eventId === ev.id);
  }

  function isExpired(dateStr) {
    return global.XerosRules ? global.XerosRules.isExpired(dateStr) : (dateStr ? dateStr < new Date().toISOString().slice(0, 10) : false);
  }

  function hasSuspendedReadiness(eventId, jobNumber = null) {
    if (global.XerosRules && typeof global.XerosRules.checkJobReadiness === "function") {
      return !global.XerosRules.checkJobReadiness(state.readiness, eventId, jobNumber).isClear;
    }
    return false;
  }

  function computeCommercialSummary(ev) {
    if (global.XerosLedger && typeof global.XerosLedger.computeCostWaterfall === "function") {
      return global.XerosLedger.computeCostWaterfall(ev, state.jobs, state.variations, state.invoices, state.milestones);
    }
    return { currency: "USD", budget: 0, originalAward: 0, approvedAdditions: 0, approvedOmissions: 0, revisedCommitment: 0, pendingVariations: 0, expectedYardCost: 0, ownerDirectCosts: 0, totalDockingCost: 0, invoicedApproved: 0, disputedTotal: 0, retentionHeld: 0, uninvoicedCommitment: 0, offhireDaysSlip: 0, offhireExposure: 0 };
  }

  function nextJobNumber() {
    const ws = getActiveWorkspace();
    const prefix = ws.jobPrefix || "J";
    const existing = scoped("jobs").length;
    return `${prefix}-${String(existing + 1).padStart(3, "0")}`;
  }

  function openPdfAttachment(jobId, ev) {
    const clickEv = getClickEvent(ev);
    const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null;
    const job = state.jobs.find((j) => j.id === jobId);
    if (!job) return;
    if (job.instructionsVaultId && global.XerosDocs) {
      global.XerosDocs.previewDoc(job.instructionsVaultId);
      return;
    }
    const doc = job.instructionsPdf;
    if (!doc || !doc.dataUrl) {
      showClickWarning(`No PDF attached to ${job.jobNumber}; upload a job instruction file first.`, anchor, clickEv);
      return;
    }
    if (global.XerosDocs && typeof global.XerosDocs.previewHtmlDocument === "function") {
      global.XerosDocs.previewHtmlDocument(
        doc.name || job.jobNumber,
        `<!DOCTYPE html><html><body style="margin:0;height:100vh;"><embed src="${doc.dataUrl}" type="application/pdf" width="100%" height="100%" /></body></html>`,
        doc.name || `${job.jobNumber}.pdf`
      );
      return;
    }
    const a = document.createElement("a");
    a.href = doc.dataUrl;
    a.download = doc.name || `${job.jobNumber}_instructions.pdf`;
    a.click();
  }

  /* -------------------- Live Connectivity & Sync Telemetry Pill -------------------- */
  function updateSyncPill() {
    const btn = byId("offlineQueueBtn");
    const dot = byId("xerosSyncDot");
    const lbl = byId("offlineQueueLabel");
    if (!btn || !dot || !lbl) return;

    const q = global.XerosConnector ? global.XerosConnector.getQueue().filter((x) => x.workspaceId === activeWorkspaceId) : [];
    const pending = q.filter((x) => x.status === "pending").length;
    const conflicts = q.filter((x) => x.status === "conflicted").length;
    const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
    const hasRemote = connConfig.mode === "rest_api" && Boolean(connConfig.endpointUrl);

    dot.className = "xeros-sync-dot";
    btn.classList.remove("btn-danger");

    if (conflicts > 0) {
      dot.classList.add("is-conflict");
      btn.classList.add("btn-danger");
      lbl.textContent = `Sync Attention (${conflicts})`;
    } else if (isSyncingNow) {
      dot.classList.add("is-syncing");
      lbl.textContent = "Syncing to DB...";
    } else if (isOffline) {
      dot.classList.add("is-offline");
      lbl.textContent = pending ? `Offline · ${pending} Pending` : "Offline Mode · Local Vault";
    } else if (hasRemote) {
      if (pending > 0) {
        dot.classList.add("is-offline");
        lbl.textContent = `Online · ${pending} Queued`;
      } else {
        dot.classList.add("is-synced");
        const hhmm = connConfig.lastSyncAt ? connConfig.lastSyncAt.slice(11, 16) : "Live";
        lbl.textContent = `Online · DB Synced (${hhmm})`;
      }
    } else {
      dot.classList.add("is-local");
      lbl.textContent = `Local Mode · Ready (${q.length})`;
    }
  }

  window.addEventListener("offline", () => {
    updateSyncPill();
    notify("Offline mode active — all data and Vault files continue running locally.", false);
  });

  window.addEventListener("online", () => {
    updateSyncPill();
    if (connConfig.mode === "rest_api" && connConfig.endpointUrl) {
      notify("Connection restored — syncing queued changes to online database...", false);
      pushToExternalDatabase(false);
    } else {
      notify("Connection restored — Local Mode active.", false);
    }
  });

  /* -------------------- Routing & Modals -------------------- */
  function parseRoute() {
    const hash = window.location.hash.replace(/^#/, "");
    const valid = ["overview", "vessels", "fitment", "scope", "tenders", "commercial", "execution", "documents", "closeout", "connect"];
    if (valid.includes(hash)) return hash === "commercial" ? "tenders" : hash;
    return "overview";
  }

  function navigate(route) {
    const perms = getActivePerms();
    const normalized = route === "commercial" ? "tenders" : route;
    activeRoute = (perms.routes || []).includes(normalized) ? normalized : "overview";
    if (window.location.hash !== `#${activeRoute}`) {
      window.location.hash = activeRoute;
    }
    document.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.nav === activeRoute);
    });
    render();
  }

  window.addEventListener("hashchange", () => {
    activeRoute = parseRoute();
    render();
  });

  function openModal(title, bodyHtml, buttons = []) {
    const backdrop = byId("modalBackdrop");
    const titleEl = byId("modalTitle");
    const bodyEl = byId("modalBody");
    const footEl = byId("modalFooter");
    if (!backdrop || !titleEl || !bodyEl || !footEl) return;

    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    footEl.innerHTML = "";

    buttons.forEach((b) => {
      const btn = document.createElement("button");
      btn.className = `btn ${b.danger ? "btn-danger" : b.primary ? "btn-primary btn-droplet" : ""}`;
      btn.type = "button";
      btn.textContent = b.label;
      btn.onclick = b.onClick;
      footEl.appendChild(btn);
    });

    const cancel = document.createElement("button");
    cancel.className = "btn";
    cancel.type = "button";
    cancel.textContent = "Close";
    cancel.onclick = closeModal;
    footEl.appendChild(cancel);

    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
    if (global.XerosUI && typeof global.XerosUI.upgradeSelects === "function") {
      global.XerosUI.upgradeSelects(bodyEl);
    }
  }

  function closeModal() {
    const backdrop = byId("modalBackdrop");
    if (backdrop) {
      backdrop.classList.remove("open");
      backdrop.setAttribute("aria-hidden", "true");
    }
  }

  function updateHeaderSelectors() {
    activeRole = getResolvedSessionRole();
    const wsSelect = byId("activeWorkspaceSelect");
    const evSelect = byId("activeEventSelect");
    const roleSelect = byId("activeRoleSelect");

    if (wsSelect && global.XerosWorkspaces) {
      const wsList = global.XerosWorkspaces.listWorkspaces();
      wsSelect.innerHTML = wsList.map((w) => `<option value="${esc(w.id)}" ${w.id === activeWorkspaceId ? "selected" : ""}>${esc(w.name)}</option>`).join("");
    }

    if (evSelect) {
      if (!state.events.length) {
        evSelect.innerHTML = `<option value="">No project loaded</option>`;
        activeEventId = "";
      } else {
        if (!state.events.some((e) => e.id === activeEventId)) activeEventId = state.events[0].id;
        evSelect.innerHTML = state.events.map((e) => {
          const v = state.vessels.find((x) => x.id === e.vesselId);
          return `<option value="${esc(e.id)}" ${e.id === activeEventId ? "selected" : ""}>${esc(e.dockingCode)} — ${esc(v ? v.name : "Unassigned")}</option>`;
        }).join("");
      }
    }

    if (roleSelect) {
      const session = getAuthSession();
      const allowed = session
        ? (session.isOwnerMaster ? global.XerosAuth.ROLES : (session.allowedRoles || [session.assignedRole]))
        : [activeRole];
      roleSelect.innerHTML = allowed.map((r) => `<option value="${esc(r)}" ${r === activeRole ? "selected" : ""}>${esc(r)}</option>`).join("");
      roleSelect.value = activeRole;
      roleSelect.disabled = allowed.length <= 1;
    }

    updateSyncPill();

    const undoBtn = byId("undoBtn");
    if (undoBtn) undoBtn.disabled = isReadOnlyRole() || undoStack.length === 0;

    if (global.XerosUI && typeof global.XerosUI.upgradeSelects === "function") {
      global.XerosUI.upgradeSelects(document.querySelector(".topbar"));
    }
  }

  /* -------------------- Dimensioned Shore Dock SVG Diagram -------------------- */
  function buildDimensionedDockSvg(y) {
    const loa = Number(y.maxLoa) || 200;
    const beam = Number(y.maxBeam) || 34;
    const draft = Number(y.maxDraft) || 11;
    const stroke = y.occupiedBy ? "#8d6e3f" : "#17586b";
    return `<svg class="xeros-dock-dim-svg" viewBox="0 0 240 96" role="img" aria-label="Dock ${esc(y.dockNumber)} dimensions ${loa}m by ${beam}m by ${draft}m">
      <defs>
        <marker id="arr-${esc(y.id)}" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto-start-reverse">
          <path d="M0,1 L6,3 L0,5 Z" fill="${stroke}" />
        </marker>
      </defs>
      <rect x="34" y="24" width="168" height="34" rx="4" fill="rgba(23,88,107,0.12)" stroke="${stroke}" stroke-width="1.5" />
      <line x1="34" y1="14" x2="202" y2="14" stroke="${stroke}" stroke-width="1.2" marker-start="url(#arr-${esc(y.id)})" marker-end="url(#arr-${esc(y.id)})" />
      <text x="118" y="10" text-anchor="middle" font-size="9" font-weight="700" fill="${stroke}" font-family="monospace">LOA ${loa}m</text>
      <line x1="216" y1="24" x2="216" y2="58" stroke="${stroke}" stroke-width="1.2" marker-start="url(#arr-${esc(y.id)})" marker-end="url(#arr-${esc(y.id)})" />
      <text x="118" y="45" text-anchor="middle" font-size="8.5" font-weight="700" fill="currentColor" font-family="monospace">Beam ${beam}m</text>
      <line x1="18" y1="24" x2="18" y2="84" stroke="${stroke}" stroke-width="1.2" marker-start="url(#arr-${esc(y.id)})" marker-end="url(#arr-${esc(y.id)})" />
      <text x="118" y="76" text-anchor="middle" font-size="8.5" font-weight="700" fill="currentColor" font-family="monospace">Draft ${draft}m · Crane ${Number(y.craneMt) || 0}MT</text>
    </svg>`;
  }

  /* -------------------- Views -------------------- */
  function renderOverview() {
    const ev = getActiveEvent();
    const jobs = scoped("jobs");
    const vos = scoped("variations");
    const punch = scoped("punchWarranty");
    const readiness = scoped("readiness");
    const milestones = scoped("milestones");
    const summary = computeCommercialSummary(ev);
    const perms = getActivePerms();
    const showCommercial = Boolean(perms.canViewBudgetsAndCompetingBids);
    const region = ev && global.XerosCompliance ? global.XerosCompliance.detectRegion(ev) : "Global IMO / Class";

    const blockedJobs = jobs.filter((j) => j.isBlocked);
    const pendingTech = jobs.filter((j) => j.scopeStatus === "Technical Review").length;
    const pendingComm = vos.filter((v) => ["Raised", "Priced", "Reviewed"].includes(v.status)).length;
    const expiredReadiness = readiness.filter((r) => r.applicable !== false && (r.status === "Expired" || r.status === "Withdrawn" || isExpired(r.validUntil)));
    const openPunch = punch.filter((p) => p.status !== "Verified Closed");
    const redelivery = milestones.find((m) => m.type === "Redelivery");

    const kpiCards = [
      `<div class="card kpi-card-link" onclick="window.xerosNavigate('execution')">
        <div class="kpi-label">Active Repair Jobs</div>
        <div class="kpi-value">${jobs.length}</div>
        <div class="kpi-sub">${jobs.filter((j) => j.executionStatus === "Owner Accepted").length} accepted · ${blockedJobs.length} blocked</div>
      </div>`,
      `<div class="card kpi-card-link" onclick="window.xerosNavigate('${showCommercial ? "tenders" : "scope"}')">
        <div class="kpi-label">Pending Approvals</div>
        <div class="kpi-value">${pendingTech + (showCommercial ? pendingComm : 0)}</div>
        <div class="kpi-sub">${pendingTech} tech spec${showCommercial ? ` · ${pendingComm} commercial VO` : ""}</div>
      </div>`
    ];

    if (showCommercial) {
      kpiCards.push(
        `<div class="card kpi-card-link" onclick="window.xerosNavigate('tenders')">
          <div class="kpi-label">Revised Commitment (${esc(summary.currency)})</div>
          <div class="kpi-value">${fmtNum(summary.revisedCommitment, 0)}</div>
          <div class="kpi-sub">Total w/ pending & owner: ${fmtNum(summary.totalDockingCost, 0)}</div>
        </div>`,
        `<div class="card kpi-card-link" onclick="window.xerosNavigate('vessels')">
          <div class="kpi-label">Off-Hire Slip & Exposure</div>
          <div class="kpi-value">${summary.offhireDaysSlip} d</div>
          <div class="kpi-sub">${esc(summary.currency)} ${fmtNum(summary.offhireExposure, 0)} · Forecast: ${esc(redelivery ? (redelivery.actualDate || redelivery.forecastDate || "—") : "—")}</div>
        </div>`
      );
    }

    kpiCards.push(
      `<div class="card kpi-card-link" onclick="window.xerosNavigate('execution')">
        <div class="kpi-label">Readiness & Region</div>
        <div class="kpi-value">${expiredReadiness.length}</div>
        <div class="kpi-sub">${esc(region)} · ${openPunch.length} open punch/warranty</div>
      </div>`
    );

    return `
      <div class="section-header">
        <div>
          <h2>Overview</h2>
          <p class="section-desc">${
            ev
              ? `Project: <strong>${esc(ev.dockingCode)}</strong> · Yard: <strong>${esc(ev.appointedYard || "Unassigned")}</strong> · Region: <strong>${esc(region)}</strong>${showCommercial ? ` · Off-Hire: <strong>${esc(summary.currency)} ${fmtNum(ev.dailyOffhireRate, 0)}/d</strong>` : ""}`
              : "Live summary of jobs, blockers, milestones, and offline readiness."
          }</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${perms.canConfigureEvent && !perms.readOnly ? `<button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosOpenNewEventModal()">+ New Docking Event</button>` : ""}
        </div>
      </div>

      <div class="kpi-grid">${kpiCards.join("")}</div>

      <div class="grid-2">
        <div class="table-wrap">
          <div class="table-toolbar">
            <strong>Blockers & Suspended Readiness</strong>
            ${(perms.routes || []).includes("execution") ? `<button class="btn btn-sm" type="button" onclick="window.xerosNavigate('execution')">Open Execution</button>` : ""}
          </div>
          ${
            blockedJobs.length === 0 && expiredReadiness.length === 0
              ? `<div class="empty-state">No blockers or expired readiness items recorded.</div>`
              : `<table><thead><tr><th>Ref</th><th>Status</th><th>Detail</th><th>Docs</th></tr></thead><tbody>
                  ${expiredReadiness.map((r) => `<tr><td class="mono">${esc(r.jobNumber || "EVENT")}</td><td><span class="badge badge-danger">Readiness Suspended</span></td><td>${esc(r.checkType)} (${esc(r.permitRef || "No Ref")}) — Valid until ${esc(r.validUntil || "N/A")}</td><td>${rowDocBtn("READINESS", r.id, r.checkType, "Certs", "Certificate")}</td></tr>`).join("")}
                  ${blockedJobs.map((j) => `<tr onclick="window.xerosOpenJobWorkspace('${esc(j.id)}')" style="cursor:pointer;"><td class="mono"><strong>${esc(j.jobNumber)}</strong></td><td><span class="badge badge-warn">Blocked (${esc(j.progressPct || 0)}%)</span></td><td>${esc(j.blockerReason || "Unspecified")} ${j.affectedMilestone ? `· Affects ${esc(j.affectedMilestone)}` : ""}</td><td onclick="event.stopPropagation()">${rowDocBtn("JOB", j.id, j.jobNumber, "Shots", "Screenshot / Photo")}</td></tr>`).join("")}
                </tbody></table>`
          }
        </div>

        <div class="table-wrap">
          <div class="table-toolbar">
            <strong>Milestones</strong>
            ${(perms.routes || []).includes("vessels") ? `<button class="btn btn-sm" type="button" onclick="window.xerosNavigate('vessels')">Manage Milestones</button>` : ""}
          </div>
          ${
            milestones.length === 0
              ? `<div class="empty-state">No milestones recorded yet.</div>`
              : `<table><thead><tr><th>Milestone</th><th>Baseline</th><th>Forecast</th><th>Actual</th><th>Docs</th></tr></thead><tbody>
                  ${milestones.map((m) => `<tr><td><strong>${esc(m.type)}</strong></td><td class="mono">${esc(m.baselineDate || "—")}</td><td class="mono">${esc(m.forecastDate || "—")}</td><td class="mono">${esc(m.actualDate || "—")}</td><td>${rowDocBtn("MILESTONE", m.id, m.type, "Certs", "Certificate")}</td></tr>`).join("")}
                </tbody></table>`
          }
        </div>
      </div>
    `;
  }

  function renderVessels() {
    const ev = getActiveEvent();
    const yards = (state.yards || []).slice().sort((a, b) => (Number(a.dockNumber) || 0) - (Number(b.dockNumber) || 0));
    const milestones = scoped("milestones");
    const perms = getActivePerms();
    const showCommercial = Boolean(perms.canViewBudgetsAndCompetingBids);
    const vaultDocs = global.XerosVault && typeof global.XerosVault.list === "function" ? global.XerosVault.list(activeWorkspaceId) : [];

    const shoreChartHtml = yards.length
      ? `<div class="card" style="margin-bottom:16px;">
          <div class="section-header" style="margin-bottom:8px;">
            <div>
              <h3>Consecutive Shore Dock Chart (${yards.length} Numbered Bays)</h3>
              <p class="section-desc">Graphical port layout with arrow-indicated LOA, beam, draft, occupancy & ISO certificates.</p>
            </div>
          </div>
          <div class="xeros-shore-chart">
            ${yards.map((y) => {
              const occupied = Boolean(y.occupiedBy);
              return `<div class="xeros-dock-bay ${occupied ? "is-occupied" : ""}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                  <span class="xeros-dock-num">Dock #${esc(y.dockNumber)}</span>
                  <span class="badge ${occupied ? "badge-brass" : "badge-ok"}">${occupied ? "Occupied" : "Open"}</span>
                </div>
                <div><strong>${esc(y.dockName)}</strong><div class="section-desc">${esc(y.facilityName || "Shore Yard")} · ${esc(y.dockType || "Dock")}</div></div>
                ${buildDimensionedDockSvg(y)}
                <div class="mono" style="font-size:11px;">Cap: ${fmtNum(y.capacityMt, 0)} MT · Crane: ${fmtNum(y.craneMt, 0)} MT</div>
                <div class="section-desc">${occupied ? `Vessel: <strong>${esc(y.occupiedBy)}</strong>` : "Available bay"} · ${esc(y.isoStatus || "ISO-9001")}</div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:auto;">
                  ${perms.canConfigureEvent && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosEditYardModal('${esc(y.id)}')">Edit</button>` : ""}
                  ${rowDocBtn("YARD", y.id, `Dock #${y.dockNumber} — ${y.dockName}`, "ISO Certs", "ISO Certificate")}
                </div>
              </div>`;
            }).join("")}
          </div>
        </div>`
      : "";

    return `
      <div class="section-header">
        <div>
          <h2>Vessels & Shore Yards</h2>
          <p class="section-desc">Manage vessel envelopes, water-entry gates, consecutive shore yards, and milestones.</p>
        </div>
        ${perms.canConfigureEvent && !perms.readOnly ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn" type="button" onclick="window.xerosOpenNewVesselModal()">+ Add Vessel</button>
          <button class="btn" type="button" onclick="window.xerosOpenNewYardModal()">+ Add Yard / Dock</button>
          <button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosOpenNewEventModal()">+ New Docking Event</button>
        </div>` : ""}
      </div>

      ${shoreChartHtml}

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Vessel Register & Water-Entry Clearance (${state.vessels.length})</strong></div>
        ${state.vessels.length === 0 ? `<div class="empty-state">No vessels loaded.</div>` : `<table><thead><tr><th>Vessel Name</th><th>IMO</th><th>Owner</th><th>Type</th><th>Class</th><th class="num">LOA (m)</th><th class="num">Beam (m)</th><th class="num">Draft (m)</th><th>Water-Entry Gate</th><th>Docs</th></tr></thead><tbody>
          ${state.vessels.map((v) => {
            const wc = global.XerosCompliance && typeof global.XerosCompliance.evaluateVesselWaterClearance === "function"
              ? global.XerosCompliance.evaluateVesselWaterClearance(v, state.events, state.readiness, vaultDocs)
              : { cleared: false, label: "Check" };
            return `<tr>
              <td><strong>${esc(v.name)}</strong></td>
              <td class="mono">${esc(v.imo || "—")}</td>
              <td>${esc(v.owner || "—")}</td>
              <td>${esc(v.vesselType || "—")}</td>
              <td>${esc(v.classSociety || "—")}</td>
              <td class="num mono">${fmtNum(v.loa, 1)}</td>
              <td class="num mono">${fmtNum(v.beam, 1)}</td>
              <td class="num mono">${fmtNum(v.draft, 1)}</td>
              <td><span class="badge ${wc.cleared ? "badge-ok" : "badge-danger"}">${esc(wc.label)}</span></td>
              <td>${rowDocBtn("VESSEL", v.id, v.name, "Certs/Plans", "Certificate")}</td>
            </tr>`;
          }).join("")}
        </tbody></table>`}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Docking Events & Fitment (${state.events.length})</strong></div>
        ${state.events.length === 0 ? `<div class="empty-state">No docking events recorded.</div>` : `<table><thead><tr><th>Docking Code</th><th>Vessel</th><th>Region & Scope</th><th>Yard & Berth</th><th>Fitment</th><th>Currency / TZ</th>${showCommercial ? `<th class="num">Budget</th><th class="num">Owner Direct</th><th class="num">Off-Hire/d</th>` : ""}<th>Docs</th></tr></thead><tbody>
          ${state.events.map((e) => {
            const v = state.vessels.find((x) => x.id === e.vesselId);
            const fit = global.XerosRules ? global.XerosRules.checkDockFitment(v, e) : { fits: true, issues: [] };
            const hasLimits = e.dockMaxLoa || e.dockMaxBeam || e.dockMaxDraft;
            const reg = global.XerosCompliance ? global.XerosCompliance.detectRegion(e) : (e.dockRegion || "Global");
            return `<tr>
              <td class="mono"><strong>${esc(e.dockingCode)}</strong></td>
              <td>${esc(v ? v.name : "—")}</td>
              <td><span class="badge badge-primary">${esc(reg)}</span><div class="section-desc">${esc(e.surveyScope || "—")}</div></td>
              <td>${esc(e.appointedYard || "Unassigned")}${e.dockBerth ? ` · ${esc(e.dockBerth)}` : ""}</td>
              <td>${!hasLimits ? `<span class="badge">Unset</span>` : fit.fits ? `<span class="badge badge-ok">Fits Dock</span>` : `<span class="badge badge-danger" title="${esc(fit.issues.join("; "))}">Fitment Exceeded</span>`}</td>
              <td class="mono">${esc(e.currency || "USD")} / ${esc(e.yardTimezone || "UTC")}</td>
              ${showCommercial ? `<td class="num mono">${fmtNum(e.targetBudget, 0)}</td><td class="num mono">${fmtNum(e.ownerDirectCosts || 0, 0)}</td><td class="num mono">${fmtNum(e.dailyOffhireRate, 0)}</td>` : ""}
              <td>${rowDocBtn("EVENT", e.id, e.dockingCode, "Files", "Report")}</td>
            </tr>`;
          }).join("")}
        </tbody></table>`}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar">
          <strong>Event Milestones ${ev ? `(${esc(ev.dockingCode)})` : ""}</strong>
          ${perms.canConfigureEvent && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosOpenMilestoneModal(event)" ${!ev ? "disabled" : ""}>+ Set Milestone</button>` : ""}
        </div>
        ${milestones.length === 0 ? `<div class="empty-state">No milestones recorded for this docking event.</div>` : `<table><thead><tr><th>Milestone</th><th>Baseline</th><th>Forecast</th><th>Actual</th><th>Notes</th><th>Docs</th></tr></thead><tbody>
          ${milestones.map((m) => `<tr><td><strong>${esc(m.type)}</strong></td><td class="mono">${esc(m.baselineDate || "—")}</td><td class="mono">${esc(m.forecastDate || "—")}</td><td class="mono">${esc(m.actualDate || "—")}</td><td>${esc(m.notes || "—")}</td><td>${rowDocBtn("MILESTONE", m.id, m.type, "Certs", "Certificate")}</td></tr>`).join("")}
        </tbody></table>`}
      </div>
    `;
  }

  function renderFitment() {
    const ev = getActiveEvent();
    const perms = getActivePerms();
    const showCommercial = Boolean(perms.canViewBudgetsAndCompetingBids);
    const vessels = state.vessels || [];
    const yards = (state.yards || []).slice().sort((a, b) => (Number(a.dockNumber) || 0) - (Number(b.dockNumber) || 0));

    if (!fitmentFilters.vesselId && vessels[0]) fitmentFilters.vesselId = vessels[0].id;
    const selectedVessel = vessels.find((v) => v.id === fitmentFilters.vesselId) || vessels[0] || null;

    const fitIntel = selectedVessel && global.XerosFitment
      ? global.XerosFitment.analyze(selectedVessel, ev ? ev.id : "", state)
      : { repeatEvents: [], similarFitments: [] };

    const pastEvents = (state.events || []).filter((e) => !ev || e.id !== ev.id);

    const yardComparisonRows = yards.map((y) => {
      const loaOk = !selectedVessel || !y.maxLoa || Number(selectedVessel.loa) <= Number(y.maxLoa);
      const beamOk = !selectedVessel || !y.maxBeam || Number(selectedVessel.beam) <= Number(y.maxBeam);
      const draftOk = !selectedVessel || !y.maxDraft || Number(selectedVessel.draft) <= Number(y.maxDraft);
      const fits = loaOk && beamOk && draftOk;
      const loaMargin = selectedVessel && y.maxLoa ? (Number(y.maxLoa) - Number(selectedVessel.loa)).toFixed(1) : "—";
      const beamMargin = selectedVessel && y.maxBeam ? (Number(y.maxBeam) - Number(selectedVessel.beam)).toFixed(1) : "—";
      const draftMargin = selectedVessel && y.maxDraft ? (Number(y.maxDraft) - Number(selectedVessel.draft)).toFixed(1) : "—";
      return `<tr>
        <td class="mono"><strong>Dock #${esc(y.dockNumber)}</strong></td>
        <td><strong>${esc(y.dockName)}</strong><div class="section-desc">${esc(y.facilityName || "Shore Yard")} · ${esc(y.dockType || "Dock")}</div></td>
        <td class="mono">${fmtNum(y.maxLoa, 1)}m × ${fmtNum(y.maxBeam, 1)}m × ${fmtNum(y.maxDraft, 1)}m</td>
        <td class="mono">${loaMargin}m / ${beamMargin}m / ${draftMargin}m</td>
        <td>${y.occupiedBy ? `<span class="badge badge-brass">Occupied (${esc(y.occupiedBy)})</span>` : `<span class="badge badge-ok">Open</span>`}</td>
        <td>${fits ? `<span class="badge badge-ok">Fits Vessel</span>` : `<span class="badge badge-danger">Exceeds Envelope</span>`}</td>
        <td>${perms.canConfigureEvent && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosDuplicateYardToEvent('${esc(y.id)}',event)">Apply Bay to Event</button>` : "—"}</td>
      </tr>`;
    }).join("");

    return `
      <div class="section-header">
        <div>
          <h2>Yard & Vessel Fitment</h2>
          <p class="section-desc">Compare vessel envelopes against all shore docks, inspect repeat-vessel history, and duplicate scopes from prior vessels or yards.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <label style="font-size:12px;font-weight:700;color:var(--text-muted);">Target Vessel:</label>
          <select onchange="window.xerosSetFitmentVessel(this.value)">
            ${vessels.map((v) => `<option value="${esc(v.id)}" ${selectedVessel && v.id === selectedVessel.id ? "selected" : ""}>${esc(v.name)} (${esc(v.loa)}m × ${esc(v.beam)}m)</option>`).join("")}
          </select>
        </div>
      </div>

      <div class="table-wrap">
        <div class="table-toolbar">
          <strong>Vessel vs. Shore Dock Comparison Matrix ${selectedVessel ? `(${esc(selectedVessel.name)} · IMO ${esc(selectedVessel.imo || "—")})` : ""}</strong>
        </div>
        ${yards.length === 0 ? `<div class="empty-state">No shore docks configured yet.</div>` : `<table><thead><tr><th>Bay</th><th>Dock & Facility</th><th>Max Envelope (L×B×D)</th><th>Clearance Margins</th><th>Occupancy</th><th>Fitment</th><th>Action</th></tr></thead><tbody>${yardComparisonRows}</tbody></table>`}
      </div>

      <div class="xeros-fitment-grid">
        <div class="xeros-fitment-card">
          <div class="kpi-label">Repeat Vessel History (${fitIntel.repeatEvents.length})</div>
          ${!fitIntel.repeatEvents.length
            ? `<div class="section-desc">No prior dockings recorded for this vessel.</div>`
            : fitIntel.repeatEvents.map((h) => `
              <div style="border-top:1px solid var(--border);padding-top:8px;">
                <div><strong>${esc(h.dockingCode)}</strong> · ${esc(h.yardName)} (${esc(h.dockBerth)})</div>
                <div class="section-desc">${esc(h.region)} · ${esc(h.surveyScope)} · ${h.jobCount} jobs · Slip: ${h.slipDays}d${showCommercial ? ` · VO Overrun: ${h.voOverrunPct}%` : ""}</div>
                <div class="xeros-clearance-row" style="margin-top:6px;">
                  <span class="badge ${h.fitsTarget ? "badge-ok" : "badge-danger"}">${h.fitsTarget ? "Berth Fits" : "Exceeds Berth"}</span>
                  ${h.loaMargin !== null ? `<span class="badge mono">LOA ${h.loaMargin >= 0 ? "+" : ""}${h.loaMargin}m</span>` : ""}
                  ${h.beamMargin !== null ? `<span class="badge mono">Beam ${h.beamMargin >= 0 ? "+" : ""}${h.beamMargin}m</span>` : ""}
                  ${h.draftMargin !== null ? `<span class="badge mono">Draft ${h.draftMargin >= 0 ? "+" : ""}${h.draftMargin}m</span>` : ""}
                </div>
                ${perms.canDraftJobs && !perms.readOnly ? `<div style="margin-top:8px;"><button class="btn btn-primary btn-sm" type="button" onclick="window.xerosClonePastJobs('${esc(h.eventId)}',event)">Duplicate ${h.jobCount} Job(s) to Active Event</button></div>` : ""}
              </div>
            `).join("")}
        </div>

        <div class="xeros-fitment-card">
          <div class="kpi-label">Duplicate From Previous Vessel / Yard Event (${pastEvents.length})</div>
          ${!pastEvents.length
            ? `<div class="section-desc">No other docking events available to duplicate.</div>`
            : pastEvents.map((pe) => {
              const pv = vessels.find((v) => v.id === pe.vesselId);
              const pJobs = state.jobs.filter((j) => j.eventId === pe.id);
              return `<div style="border-top:1px solid var(--border);padding-top:8px;">
                <div><strong>${esc(pe.dockingCode)}</strong> · ${esc(pv ? pv.name : "Vessel")}</div>
                <div class="section-desc">${esc(pe.appointedYard || "Yard")} (${esc(pe.dockBerth || "Berth")}) · ${pJobs.length} job(s)</div>
                ${perms.canDraftJobs && !perms.readOnly ? `<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-sm" type="button" onclick="window.xerosClonePastJobs('${esc(pe.id)}',event)">Clone Jobs</button>
                  <button class="btn btn-sm" type="button" onclick="window.xerosDuplicateEventYardProfile('${esc(pe.id)}',event)">Copy Yard & Limits</button>
                </div>` : ""}
              </div>`;
            }).join("")}
        </div>
      </div>
    `;
  }

  function renderScope() {
    const ev = getActiveEvent();
    const nominations = scoped("nominations");
    const pendingNoms = nominations.filter((n) => !n.disposition || n.disposition === "Pending");
    const jobs = scoped("jobs");
    const perms = getActivePerms();
    const showCommercial = Boolean(perms.canViewBudgetsAndCompetingBids);

    return `
      <div class="xeros-sticky-subbar">
        <div class="section-header">
          <div>
            <h2>Scope & Job Specs</h2>
            <p class="section-desc">Review nominations, job specs, revisions, vault attachments, and templates.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${perms.canNominate && !perms.readOnly ? `<button class="btn" type="button" onclick="window.xerosOpenNominationModal(event)">+ Log Nomination</button>` : ""}
            ${perms.canDraftJobs && !perms.readOnly ? `<button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosOpenJobModal(event)">+ Create Job</button>` : ""}
            ${perms.canPrepareOutputs ? `<button class="btn" type="button" onclick="window.xerosPrintYardSpecPack(event)">Preview / Print Yard Spec</button>` : ""}
          </div>
        </div>
        ${pendingNoms.length ? `<div class="status-banner" style="background:var(--warn-bg);color:var(--warn);border-color:var(--warn);"><span>${pendingNoms.length} nomination(s) pending review.</span></div>` : ""}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Nominations (${nominations.length})</strong></div>
        ${nominations.length === 0 ? `<div class="empty-state">No nominations recorded.</div>` : `<table><thead><tr><th>Source</th><th>Equipment / Space</th><th>Description</th><th>Urgency</th><th>Disposition</th><th>Docs</th><th>Action</th></tr></thead><tbody>
          ${nominations.map((n) => `<tr>
            <td>${esc(n.sourceType)}</td>
            <td class="mono">${esc(n.equipmentTag || "—")}</td>
            <td>${esc(n.description)}</td>
            <td>${esc(n.urgency || "Normal")}</td>
            <td><span class="badge ${n.disposition === "Included" || n.disposition === "Merged" ? "badge-ok" : n.disposition === "Deferred" ? "badge-warn" : n.disposition === "Rejected" ? "badge-danger" : "badge-primary"}">${esc(n.disposition || "Pending")}</span></td>
            <td>${rowDocBtn("NOMINATION", n.id, n.equipmentTag || n.id, "Shots/PDF", "Screenshot / Photo")}</td>
            <td style="white-space:nowrap;">
              ${n.disposition === "Deferred"
                ? `<div style="font-size:11.5px;color:var(--text-muted);">Owner: <strong>${esc(n.deferOwner)}</strong> | Review: <span class="mono">${esc(n.deferReviewDate)}</span></div>`
                : n.disposition === "Included" || n.disposition === "Merged" || n.disposition === "Rejected"
                ? esc(n.mergedIntoJob ? `Merged into ${n.mergedIntoJob}` : n.disposition)
                : perms.canDraftJobs && !perms.readOnly
                ? `<button class="btn btn-sm" type="button" onclick="window.xerosPromoteNomination('${esc(n.id)}',event)">Include</button>
                   <button class="btn btn-sm" type="button" onclick="window.xerosOpenMergeNominationModal('${esc(n.id)}',event)">Merge</button>
                   <button class="btn btn-sm" type="button" onclick="window.xerosOpenDeferModal('${esc(n.id)}')">Defer</button>
                   <button class="btn btn-sm" type="button" onclick="window.xerosRejectNomination('${esc(n.id)}')">Reject</button>`
                : "Pending Review"}
            </td>
          </tr>`).join("")}
        </tbody></table>`}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Job Specifications (${jobs.length})</strong></div>
        ${jobs.length === 0 ? `<div class="empty-state">No specification jobs created yet.</div>` : `<table><thead><tr><th>Job #</th><th>Rev</th><th>Category / Tag</th><th>Spec Title & Supply Split</th><th>Instructions & Files</th><th>Scope State</th>${showCommercial ? `<th class="num">Internal Est.</th>` : ""}<th>Actions</th></tr></thead><tbody>
          ${jobs.map((j) => `<tr>
            <td class="mono"><button class="btn btn-sm" type="button" onclick="window.xerosOpenJobWorkspace('${esc(j.id)}')"><strong>${esc(j.jobNumber)}</strong></button></td>
            <td class="mono">Rev ${esc(j.revision || 1)}</td>
            <td><strong>${esc(j.category)}</strong><div class="mono" style="color:var(--text-muted);">${esc(j.equipmentTag || "—")}${j.spaceId ? ` · ${esc(j.spaceId)}` : ""}</div></td>
            <td><strong>${esc(j.title)}</strong><div style="font-size:11.5px;color:var(--text-muted);">Supply: ${esc(j.supplySplit || "Yard All")} · ${esc(j.complianceTags || "ISO-9001")}</div></td>
            <td style="white-space:nowrap;">
              ${j.instructionsPdf && j.instructionsPdf.name ? `<button class="btn btn-sm" type="button" onclick="window.xerosOpenJobPdf('${esc(j.id)}',event)">PDF</button> ` : ""}
              ${rowDocBtn("JOB", j.id, j.jobNumber, "Instructions", "Job Instruction", "Job Instruction")}
              ${rowDocBtn("JOB", j.id, j.jobNumber, "Files", "Report")}
            </td>
            <td><span class="badge ${j.scopeStatus === "Issued" ? "badge-ok" : j.scopeStatus === "Approved" ? "badge-primary" : "badge-warn"}">${esc(j.scopeStatus)}</span></td>
            ${showCommercial ? `<td class="num mono">${fmtNum(j.internalEstimate, 0)}</td>` : ""}
            <td style="white-space:nowrap;">
              ${(perms.canDraftJobs || perms.canApproveTechnical) && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosAdvanceScope('${esc(j.id)}',event)" ${j.scopeStatus === "Issued" ? "disabled" : ""}>${j.scopeStatus === "Issued" ? "Issued ✓" : "Advance"}</button>` : ""}
              ${perms.canDraftJobs && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosOpenNewRevisionModal('${esc(j.id)}')">New Rev</button>` : ""}
            </td>
          </tr>`).join("")}
        </tbody></table>`}
      </div>
    `;
  }

  function renderTenders() {
    const ev = getActiveEvent();
    const bids = scoped("bids");
    const vos = scoped("variations");
    const invs = scoped("invoices");
    const summary = computeCommercialSummary(ev);
    const perms = getActivePerms();
    const showCommercial = Boolean(perms.canViewBudgetsAndCompetingBids);
    const matrix = showCommercial && global.XerosLedger
      ? global.XerosLedger.buildYardComparisonMatrix(ev, bids, scoped("jobs"))
      : null;

    return `
      <div class="section-header">
        <div>
          <h2>Tenders, Yard Comparison & Commercials</h2>
          <p class="section-desc">Compare landed yard costs (bids + exclusions + off-hire), manage VOs, and reconcile invoices.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${!perms.readOnly && (showCommercial || perms.canSubmitBid) ? `<button class="btn" type="button" onclick="window.xerosOpenBidModal(event)">+ Record Yard Bid</button>` : ""}
          ${!perms.readOnly && perms.canRaiseVariation ? `<button class="btn" type="button" onclick="window.xerosOpenVariationModal(event)">+ Raise Variation</button>` : ""}
          ${showCommercial && !perms.readOnly && perms.canManageInvoices ? `<button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosOpenInvoiceModal(event)">+ Create / Upload Invoice</button>` : ""}
        </div>
      </div>

      ${showCommercial ? `<div class="kpi-grid">
        <div class="card"><div class="kpi-label">Original Award</div><div class="kpi-value">${fmtNum(summary.originalAward, 0)}</div><div class="kpi-sub">Budget: ${fmtNum(summary.budget, 0)} (${esc(summary.currency)})</div></div>
        <div class="card"><div class="kpi-label">Revised Commitment</div><div class="kpi-value">${fmtNum(summary.revisedCommitment, 0)}</div><div class="kpi-sub">+${fmtNum(summary.approvedAdditions, 0)} / -${fmtNum(summary.approvedOmissions, 0)} approved VOs</div></div>
        <div class="card"><div class="kpi-label">Expected Yard / Total</div><div class="kpi-value">${fmtNum(summary.expectedYardCost, 0)}</div><div class="kpi-sub">Pending: ${fmtNum(summary.pendingVariations, 0)} · Owner Direct: ${fmtNum(summary.ownerDirectCosts, 0)}</div></div>
        <div class="card"><div class="kpi-label">Approved Invoiced</div><div class="kpi-value">${fmtNum(summary.invoicedApproved, 0)}</div><div class="kpi-sub">Uninvoiced: ${fmtNum(summary.uninvoicedCommitment, 0)} · Disputed: ${fmtNum(summary.disputedTotal, 0)}</div></div>
      </div>` : ""}

      ${showCommercial && matrix && matrix.columns.length ? `
      <div class="table-wrap">
        <div class="table-toolbar">
          <strong>Side-by-Side Yard Comparison Matrix (Landed Cost @ ${esc(matrix.currency)} ${fmtNum(matrix.dailyOffhireRate, 0)}/day Off-Hire)</strong>
          <span class="badge badge-primary">Internal Est. Baseline: ${esc(matrix.currency)} ${fmtNum(matrix.internalEstimateTotal, 0)}</span>
        </div>
        <table class="xeros-matrix-table">
          <thead>
            <tr>
              <th class="xeros-matrix-metric">Evaluation Metric</th>
              ${matrix.columns.map((c) => `<th class="${c.isBestLanded ? "xeros-matrix-winner" : c.hasBlankLines ? "xeros-matrix-provisional" : ""}">
                <div>${esc(c.yardName)}</div>
                <div style="margin-top:4px;">${c.isBestLanded ? `<span class="badge badge-ok">Best Landed Value</span>` : c.hasBlankLines ? `<span class="badge badge-danger">Provisional / Incomplete</span>` : `<span class="badge">Complete</span>`}</div>
              </th>`).join("")}
            </tr>
          </thead>
          <tbody>
            <tr><td class="xeros-matrix-metric">Offered Slot & Dock Days</td>${matrix.columns.map((c) => `<td class="mono">${esc(c.offeredSlot)} · <strong>${esc(c.dockDays)} d</strong></td>`).join("")}</tr>
            <tr><td class="xeros-matrix-metric">Base Quoted Subtotal</td>${matrix.columns.map((c) => `<td class="num mono">${fmtNum(c.baseSubtotal, 2)}${c.isLowestBase ? ` <span class="badge badge-primary">Lowest Base</span>` : ""}</td>`).join("")}</tr>
            <tr><td class="xeros-matrix-metric">Normalized Exclusions / Staging</td>${matrix.columns.map((c) => `<td class="num mono">+${fmtNum(c.stagingAdjustment, 2)}</td>`).join("")}</tr>
            <tr><td class="xeros-matrix-metric">TRUE LANDED COST</td>${matrix.columns.map((c) => `<td class="num mono ${c.isBestLanded ? "xeros-matrix-winner" : ""}"><strong>${c.hasBlankLines ? "Incomplete" : `${esc(matrix.currency)} ${fmtNum(c.trueLandedCost, 2)}`}</strong></td>`).join("")}</tr>
            <tr><td class="xeros-matrix-metric">Award Decision</td>${matrix.columns.map((c) => `<td>${perms.canApproveCommercial && !perms.readOnly ? `<button class="btn ${c.isBestLanded ? "btn-primary" : ""} btn-sm" type="button" onclick="window.xerosAwardBid('${esc(c.bidId)}',event)">${c.hasBlankLines ? "Award (Blocked)" : "Award Yard"}</button>` : "—"}</td>`).join("")}</tr>
          </tbody>
        </table>
      </div>` : ""}

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Yard Bids (${bids.length})</strong></div>
        ${bids.length === 0 ? `<div class="empty-state">No yard bids recorded.</div>` : `<table><thead><tr><th>Yard Name</th><th>Spec Rev</th><th>Slot / Days</th><th>Exclusions</th><th>Status</th>${showCommercial ? `<th class="num">Base Sub.</th><th class="num">Staging Adj.</th><th class="num">Comparable Total</th>` : ""}<th>Docs</th></tr></thead><tbody>
          ${bids.map((b) => {
            const baseSub = b.baseSubtotal !== undefined ? Number(b.baseSubtotal) : Number(b.quotedTotalBase || 0);
            const staging = Number(b.stagingAdjustment || 0);
            const compTotal = b.hasBlankLines ? null : (baseSub + staging) * (Number(b.exchangeRate) || 1);
            return `<tr>
              <td><strong>${esc(b.yardName)}</strong></td>
              <td class="mono">Rev ${esc(b.specRev || 1)}</td>
              <td>${esc(b.offeredSlot || "—")} (${esc(b.dockDays || "—")} d)</td>
              <td>${esc(b.exclusions || "None noted")}</td>
              <td>${b.hasBlankLines ? `<span class="badge badge-danger">Incomplete</span>` : `<span class="badge badge-ok">Complete</span>`}</td>
              ${showCommercial ? `<td class="num mono">${fmtNum(baseSub, 2)}</td><td class="num mono">${fmtNum(staging, 2)}</td><td class="num mono"><strong>${compTotal === null ? "Provisional" : fmtNum(compTotal, 2)}</strong></td>` : ""}
              <td>${rowDocBtn("BID", b.id, b.yardName, "Quote", "Report")}</td>
            </tr>`;
          }).join("")}
        </tbody></table>`}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Variation Orders (${vos.length})</strong></div>
        ${vos.length === 0 ? `<div class="empty-state">No variation orders logged.</div>` : `<table><thead><tr><th>VO #</th><th>Job #</th><th>Type</th><th>Description</th>${showCommercial ? `<th class="num">Cost Delta</th>` : ""}<th class="num">Days Delta</th><th>Status</th><th>Docs</th>${!perms.readOnly ? `<th>Actions</th>` : ""}</tr></thead><tbody>
          ${vos.map((v) => `<tr>
            <td class="mono"><strong>${esc(v.voNumber)}</strong></td>
            <td class="mono">${esc(v.jobNumber)}</td>
            <td>${esc(v.voType)}</td>
            <td>${esc(v.description)}</td>
            ${showCommercial ? `<td class="num mono">${fmtNum(v.costDelta, 2)}</td>` : ""}
            <td class="num mono">${esc(v.daysDelta || 0)} d</td>
            <td><span class="badge ${["Approved", "Instructed", "Reconciled"].includes(v.status) ? "badge-ok" : v.status === "Rejected" ? "badge-danger" : "badge-warn"}">${esc(v.status)}</span></td>
            <td>${rowDocBtn("VO", v.id, v.voNumber, "Files", "Report")}</td>
            ${!perms.readOnly ? `<td style="white-space:nowrap;">
              ${perms.canApproveCommercial ? `<button class="btn btn-sm" type="button" onclick="window.xerosApproveVariation('${esc(v.id)}',event)">Advance</button>` : ""}
              ${perms.canEditVariation ? `<button class="btn btn-sm" type="button" onclick="window.xerosEditVariationModal('${esc(v.id)}')">Edit</button>` : ""}
            </td>` : ""}
          </tr>`).join("")}
        </tbody></table>`}
      </div>

      ${showCommercial ? `<div class="table-wrap">
        <div class="table-toolbar"><strong>Invoices & Credits (${invs.length})</strong></div>
        ${invs.length === 0 ? `<div class="empty-state">No invoices or credit notes recorded.</div>` : `<table><thead><tr><th>Invoice #</th><th>Type</th><th class="num">Net</th><th class="num">Allocated</th><th class="num">Disputed</th><th class="num">Variance</th><th>Status</th><th>Docs</th><th>Actions</th></tr></thead><tbody>
          ${invs.map((i) => {
            const rec = global.XerosLedger ? global.XerosLedger.reconcileInvoiceLines(i) : { isBalanced: true, unallocatedVariance: 0, allocatedAmount: i.allocatedAmount };
            return `<tr>
              <td class="mono"><strong>${esc(i.invoiceNumber)}</strong></td>
              <td>${esc(i.invoiceType)}</td>
              <td class="num mono">${fmtNum(i.netAmount, 2)}</td>
              <td class="num mono">${fmtNum(rec.allocatedAmount, 2)}</td>
              <td class="num mono">${fmtNum(i.disputedAmount, 2)}</td>
              <td class="num mono">${rec.isBalanced ? "0.00" : `<span class="badge badge-danger">${fmtNum(rec.unallocatedVariance, 2)}</span>`}</td>
              <td><span class="badge ${i.status === "Approved for Payment" ? "badge-ok" : "badge-warn"}">${esc(i.status)}</span></td>
              <td>${rowDocBtn("INVOICE", i.id, i.invoiceNumber, "Invoice", "Invoice")}</td>
              <td style="white-space:nowrap;">
                <button class="btn btn-sm" type="button" onclick="window.xerosOpenInvoiceLetterhead('${esc(i.id)}')">Letterhead</button>
                ${perms.canApproveCommercial && !perms.readOnly ? ` <button class="btn btn-primary btn-sm" type="button" onclick="window.xerosApproveInvoice('${esc(i.id)}',event)">Approve</button>` : ""}
              </td>
            </tr>`;
          }).join("")}
        </tbody></table>`}
      </div>` : ""}
    `;
  }

  function renderExecution() {
    const ev = getActiveEvent();
    const vessel = ev ? state.vessels.find((v) => v.id === ev.vesselId) : null;
    const allJobs = scoped("jobs");
    const equipment = scoped("equipment");
    const activities = scoped("activities");
    const readiness = scoped("readiness");
    const inspections = scoped("inspections");
    const materials = scoped("materials");
    const perms = getActivePerms();
    const vaultDocs = global.XerosVault && typeof global.XerosVault.list === "function" ? global.XerosVault.list(activeWorkspaceId) : [];
    const comp = ev && global.XerosCompliance ? global.XerosCompliance.evaluateEvent(ev, vessel, state.readiness, vaultDocs) : null;

    const filteredJobs = allJobs.filter((j) => {
      if (boardFilters.category !== "ALL" && j.category !== boardFilters.category) return false;
      if (boardFilters.blockedOnly && !j.isBlocked && !(ev && hasSuspendedReadiness(ev.id, j.jobNumber))) return false;
      if (boardFilters.search) {
        const q = boardFilters.search.toLowerCase();
        if (![j.jobNumber, j.title, j.equipmentTag, j.spaceId, j.blockerOwner].join(" ").toLowerCase().includes(q)) return false;
      }
      return true;
    });

    const columns = [
      { key: "new", label: "Planned", match: (j) => !j.isBlocked && (!j.executionStatus || j.executionStatus === "Planned") },
      { key: "pending", label: "Released", match: (j) => !j.isBlocked && j.executionStatus === "Released" },
      { key: "progress", label: "In Progress", match: (j) => !j.isBlocked && ["In Progress", "In Progress (Rework)", "Reported Complete"].includes(j.executionStatus) },
      { key: "blocked", label: "Blocked", match: (j) => j.isBlocked || (ev && hasSuspendedReadiness(ev.id, j.jobNumber)) },
      { key: "done", label: "Accepted", match: (j) => !j.isBlocked && j.executionStatus === "Owner Accepted" }
    ];

    return `
      <div class="section-header">
        <div>
          <h2>Yard Execution, Certs & Machinery Maintenance</h2>
          <p class="section-desc">Track live work, region-specific certificates, machinery manuals, spares, and inspections.</p>
        </div>
        ${!perms.readOnly ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${perms.canManageMaterials ? `<button class="btn" type="button" onclick="window.xerosOpenEquipmentModal(event)">+ Machinery / Part</button>` : ""}
          ${perms.canLogReadiness ? `<button class="btn" type="button" onclick="window.xerosOpenReadinessModal(event)">+ Readiness Check</button>` : ""}
          ${perms.canManageMaterials ? `<button class="btn" type="button" onclick="window.xerosOpenMaterialModal(event)">+ Spare / Material</button>` : ""}
          ${perms.canManageSchedule ? `<button class="btn" type="button" onclick="window.xerosOpenActivityModal(event)">+ Activity Link</button>` : ""}
          ${perms.canLogInspection ? `<button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosOpenInspectionModal(event)">+ Inspection / Test</button>` : ""}
        </div>` : ""}
      </div>

      ${comp ? `
      <div class="table-wrap">
        <div class="xeros-region-bar">
          <div>
            <strong>Regional Dry-Dock Certificate Checker (${esc(comp.region)})</strong>
            <div class="section-desc">Cleared: ${comp.cleared} · Expiring: ${comp.expiring} · Expired: ${comp.expired} · Missing: ${comp.missing}</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <label style="font-size:11.5px;font-weight:700;color:var(--text-muted);">Dock Region:</label>
            <select onchange="window.xerosSetEventRegion(this.value)" ${perms.readOnly ? "disabled" : ""}>
              ${global.XerosCompliance.REGION_LIST.map((r) => `<option value="${esc(r)}" ${r === comp.region ? "selected" : ""}>${esc(r)}</option>`).join("")}
            </select>
          </div>
        </div>
        <table>
          <thead><tr><th>Code</th><th>Required Certificate / Permit</th><th>Layer & Authority</th><th>Valid Until</th><th>Status</th><th>Docs</th></tr></thead>
          <tbody>
            ${comp.items.map((c) => `<tr>
              <td class="mono"><strong>${esc(c.code)}</strong></td>
              <td><strong>${esc(c.name)}</strong>${c.permitRef ? `<div class="section-desc mono">Ref: ${esc(c.permitRef)}</div>` : ""}</td>
              <td><span class="badge badge-primary">${esc(c.layer)}</span><div class="section-desc">${esc(c.authority)}</div></td>
              <td class="mono">${esc(c.validUntil || "—")}</td>
              <td><span class="badge ${c.status === "Cleared" ? "badge-ok" : c.status === "Expired" ? "badge-danger" : "badge-warn"}">${esc(c.status)}</span></td>
              <td style="white-space:nowrap;">${rowDocBtn("CERTIFICATE", c.code, c.name, "Cert", "Certificate")}</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </div>` : ""}

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Machinery, Equipment & Parts Register (${equipment.length})</strong></div>
        ${equipment.length === 0 ? `<div class="empty-state">No machinery or parts logged for this event.</div>` : `<table><thead><tr><th>SFI</th><th>Equipment / Part</th><th>Maker / Location</th><th>Next Service / Cert</th><th>Status</th><th>Manuals & Certs</th></tr></thead><tbody>
          ${equipment.map((m) => `<tr>
            <td class="mono">${esc(m.sfiCode || "—")}</td>
            <td><strong>${esc(m.name)}</strong></td>
            <td>${esc(m.maker || "—")} · ${esc(m.location || "—")}</td>
            <td class="mono">Svc ${esc(m.nextServiceDate || "—")} · Cert ${esc(m.certExpiry || "—")}</td>
            <td><span class="badge badge-primary">${esc(m.status)}</span></td>
            <td style="white-space:nowrap;">${rowDocBtn("EQUIPMENT", m.id, m.name, "Manuals", "Manual", "Manual")} ${rowDocBtn("EQUIPMENT", m.id, m.name, "Certs", "Certificate")}</td>
          </tr>`).join("")}
        </tbody></table>`}
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="board-filters">
          <input id="boardSearchInput" type="text" placeholder="Search job #, tag, space, owner..." value="${esc(boardFilters.search)}" oninput="window.xerosSetBoardFilter('search', this.value)" />
          <select onchange="window.xerosSetBoardFilter('category', this.value)">
            ${["ALL", "Hull/Coating", "Steel", "Machinery", "Electrical", "Automation", "Survey", "General"].map((c) => `<option value="${c}" ${boardFilters.category === c ? "selected" : ""}>${c === "ALL" ? "All Trades" : c}</option>`).join("")}
          </select>
          <label class="xeros-glass-switch">
            <input type="checkbox" ${boardFilters.blockedOnly ? "checked" : ""} onchange="window.xerosSetBoardFilter('blockedOnly', this.checked)" />
            <span class="xeros-switch-track"><span class="xeros-switch-thumb"></span></span>
            <span class="xeros-switch-label">Blocked Only</span>
          </label>
        </div>
        <div class="kanban-grid">
          ${columns.map((col) => {
            const list = filteredJobs.filter(col.match);
            return `<div class="kanban-col">
              <div class="kanban-col-head"><span>${col.label}</span><span class="badge">${list.length}</span></div>
              ${list.length === 0 ? `<div style="font-size:12px;color:var(--text-muted);padding:10px 4px;">No jobs</div>` : list.map((j) => {
                const susp = ev && hasSuspendedReadiness(ev.id, j.jobNumber);
                return `<div class="kanban-card ${j.isBlocked || susp ? "is-blocked" : ""}" onclick="window.xerosOpenJobWorkspace('${esc(j.id)}')">
                  <div style="display:flex;justify-content:space-between;align-items:center;"><strong class="mono">${esc(j.jobNumber)}</strong><span class="badge">${esc(j.progressPct || 0)}%</span></div>
                  <div style="font-size:12.5px;font-weight:600;">${esc(j.title)}</div>
                  <div style="font-size:11.5px;color:var(--text-muted);">${esc(j.category)}${j.equipmentTag ? ` · ${esc(j.equipmentTag)}` : ""}</div>
                  ${susp ? `<span class="badge badge-danger">Permit Suspended</span>` : j.isBlocked ? `<span class="badge badge-warn">Blocked: ${esc(j.blockerReason)}</span>` : ""}
                </div>`;
              }).join("")}
            </div>`;
          }).join("")}
        </div>
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Jobs in Execution (${allJobs.length})</strong></div>
        <table><thead><tr><th>Job #</th><th>Title</th><th class="num">Progress</th><th>Execution State</th><th>Docs</th>${!perms.readOnly ? `<th>Actions</th>` : ""}</tr></thead><tbody>
          ${allJobs.map((j) => {
            const suspended = ev && hasSuspendedReadiness(ev.id, j.jobNumber);
            return `<tr>
              <td class="mono"><button class="btn btn-sm" type="button" onclick="window.xerosOpenJobWorkspace('${esc(j.id)}')"><strong>${esc(j.jobNumber)}</strong></button></td>
              <td>${esc(j.title)}</td>
              <td class="num mono">${esc(j.progressPct || 0)}%</td>
              <td><span class="badge ${j.executionStatus === "Owner Accepted" ? "badge-ok" : "badge-warn"}">${esc(j.executionStatus || "Planned")}</span></td>
              <td>${rowDocBtn("JOB", j.id, j.jobNumber, "Shots/PDF", "Screenshot / Photo")}</td>
              ${!perms.readOnly ? `<td style="white-space:nowrap;">
                ${perms.canUpdateProgress ? `<button class="btn btn-sm" type="button" onclick="window.xerosOpenProgressModal('${esc(j.id)}')">Progress</button>` : ""}
                ${perms.canAcceptWork ? `<button class="btn btn-sm" type="button" onclick="window.xerosAcceptJob('${esc(j.id)}',event)">${suspended ? "Accept (Hold)" : "Accept"}</button>` : ""}
              </td>` : ""}
            </tr>`;
          }).join("")}
        </tbody></table>
      </div>

      <div class="grid-2">
        <div class="table-wrap">
          <div class="table-toolbar"><strong>Permits & Readiness (${readiness.length})</strong></div>
          <table><thead><tr><th>Check Type</th><th>Valid Until</th><th>Status</th><th>Docs</th><th>Action</th></tr></thead><tbody>
            ${readiness.map((r) => {
              const exp = r.status === "Expired" || r.status === "Withdrawn" || isExpired(r.validUntil);
              return `<tr><td><strong>${esc(r.checkType)}</strong></td><td class="mono">${esc(r.validUntil || "—")}</td><td><span class="badge ${exp ? "badge-danger" : "badge-ok"}">${exp ? "Expired" : esc(r.status)}</span></td><td>${rowDocBtn("READINESS", r.id, r.checkType, "Cert", "Certificate")}</td><td>${!perms.readOnly && perms.canLogReadiness ? `<button class="btn btn-sm" type="button" onclick="window.xerosReplaceReadinessModal('${esc(r.id)}')">Renew</button>` : "—"}</td></tr>`;
            }).join("")}
          </tbody></table>
        </div>

        <div class="table-wrap">
          <div class="table-toolbar"><strong>Inspections (${inspections.length}) & Spares (${materials.length})</strong></div>
          <table><thead><tr><th>Ref</th><th>Detail</th><th>Result</th><th>Docs</th></tr></thead><tbody>
            ${inspections.map((t) => `<tr><td class="mono">${esc(t.jobNumber)} #${esc(t.attempt || 1)}</td><td>${esc(t.criterion)}</td><td><span class="badge ${t.result === "Passed" ? "badge-ok" : "badge-danger"}">${esc(t.result)}</span></td><td>${rowDocBtn("INSPECTION", t.id, t.criterion, "Report", "Screenshot / Photo")}</td></tr>`).join("")}
            ${materials.map((m) => `<tr><td class="mono">${esc(m.jobNumber)}</td><td>${esc(m.itemName)} (${esc(m.qtyReceived)}/${esc(m.qtyRequired)})</td><td><span class="badge">${esc(m.status)}</span></td><td>${rowDocBtn("MATERIAL", m.id, m.itemName, "PDF", "Report")}</td></tr>`).join("")}
          </tbody></table>
        </div>
      </div>
      ${activities.length ? `<div class="table-wrap"><div class="table-toolbar"><strong>Schedule Activities (${activities.length})</strong></div><table><thead><tr><th>ID</th><th>Job #</th><th>Activity</th><th>Duration</th><th>Owner</th></tr></thead><tbody>${activities.map((a) => `<tr><td class="mono">${esc(a.id)}</td><td class="mono">${esc(a.jobNumber)}</td><td>${esc(a.title)}</td><td class="mono">${esc(a.durationDays)} d</td><td>${esc(a.owner || "—")}</td></tr>`).join("")}</tbody></table></div>` : ""}
    `;
  }

  function renderCloseout() {
    const ev = getActiveEvent();
    const punch = scoped("punchWarranty");
    const jobs = scoped("jobs");
    const perms = getActivePerms();
    const pms = global.XerosRules ? global.XerosRules.classifyPmsHandoff(jobs, punch) : { completedAccepted: [], partialOrCarryover: [], deferredOrOpen: [] };

    return `
      <div class="section-header">
        <div>
          <h2>Closeout & Reports</h2>
          <p class="section-desc">Close punch items, export PMS handoff, launch multi-format exports, and verify audit logs.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${!perms.readOnly && perms.canManagePunch ? `<button class="btn" type="button" onclick="window.xerosOpenPunchModal(event)">+ Add Punch / Warranty</button>` : ""}
          ${perms.canPrepareOutputs ? `<button class="btn" type="button" onclick="window.xerosExportPmsAcceptedCsv()">Export PMS CSV</button>
            <button class="btn" type="button" onclick="window.xerosOpenExportHub()">All Formats</button>
            <button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosExportExitManifest()">Export Verified Archive</button>` : ""}
        </div>
      </div>

      <div class="kpi-grid">
        <div class="card"><div class="kpi-label">PMS Ready</div><div class="kpi-value">${pms.completedAccepted.length}</div></div>
        <div class="card"><div class="kpi-label">Partial / Carryover</div><div class="kpi-value">${pms.partialOrCarryover.length}</div></div>
        <div class="card"><div class="kpi-label">Open / Deferred</div><div class="kpi-value">${pms.deferredOrOpen.length}</div></div>
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Punch List & Warranty (${punch.length})</strong></div>
        ${punch.length === 0 ? `<div class="empty-state">No carryover punch items or warranty cases logged.</div>` : `<table><thead><tr><th>Type</th><th>Job #</th><th>Description</th><th>Owner</th><th>Due</th><th>Status</th><th>Docs</th><th>Action</th></tr></thead><tbody>
          ${punch.map((p) => `<tr><td>${esc(p.recordType)}</td><td class="mono">${esc(p.jobNumber || "—")}</td><td>${esc(p.description)}</td><td>${esc(p.owner)}</td><td class="mono">${esc(p.dueDate)}</td><td><span class="badge ${p.status === "Verified Closed" ? "badge-ok" : "badge-warn"}">${esc(p.status)}</span></td><td>${rowDocBtn("PUNCH", p.id, p.description, "Files", "Screenshot / Photo")}</td><td>${p.status === "Verified Closed" || perms.readOnly ? "—" : `<button class="btn btn-sm" type="button" onclick="window.xerosClosePunch('${esc(p.id)}')">Verify Close</button>`}</td></tr>`).join("")}
        </tbody></table>`}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Audit Log (${state.auditLogs.length})</strong><button class="btn btn-sm" type="button" onclick="window.xerosVerifyAuditChain()">Verify Chain</button></div>
        <table><thead><tr><th>UTC Timestamp</th><th>Actor</th><th>Role</th><th>Entity</th><th>Action</th><th>Details</th><th>Chain Hash</th></tr></thead><tbody>
          ${state.auditLogs.slice(0, 60).map((a) => `<tr><td class="mono">${esc(a.utcTimestamp)}</td><td class="mono">${esc(a.actorId || "—")}</td><td>${esc(a.role)}</td><td class="mono">${esc(a.entity)}</td><td><strong>${esc(a.action)}</strong></td><td>${esc(a.details || "—")}</td><td class="mono">${esc(a.chainHash || "—")}</td></tr>`).join("")}
        </tbody></table>
      </div>
    `;
  }

  function renderConnect() {
    const perms = getActivePerms();
    const presets = global.XerosConnector ? global.XerosConnector.DB_PRESETS : [];
    const maps = global.XerosConnector ? global.XerosConnector.listColumnMaps() : [];
    return `
      <div class="section-header">
        <div>
          <h2>Data Connection, Column Mapper & Import</h2>
          <p class="section-desc">Connect offline vault or existing ERP/SQL REST bridge, load demo sandbox data, or map AMOS/ShipNet exports.</p>
        </div>
        ${!perms.readOnly ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn" type="button" onclick="window.xerosLoadDemoSandbox()">Load Demo Data</button>
          <button class="btn btn-danger" type="button" onclick="window.xerosClearAllData()">Clear Workspace</button>
        </div>` : ""}
      </div>

      <div class="xeros-preset-grid">
        ${presets.map((p) => `<div class="xeros-preset-card ${connConfig.presetId === p.id ? "is-active" : ""}" onclick="window.xerosApplyDbPreset('${esc(p.id)}')">
          <div style="display:flex;justify-content:space-between;align-items:center;"><strong>${esc(p.name)}</strong><span class="badge ${connConfig.presetId === p.id ? "badge-ok" : ""}">${connConfig.presetId === p.id ? "Selected" : "Ready"}</span></div>
          <div class="section-desc">${esc(p.desc)}</div>
        </div>`).join("")}
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 style="margin-top:0;">Database / API Connector</h3>
          <div class="form-grid">
            <div class="field"><label>Storage Mode</label><select id="connMode"><option value="local_session" ${connConfig.mode === "local_session" ? "selected" : ""}>Local Offline Vault</option><option value="rest_api" ${connConfig.mode === "rest_api" ? "selected" : ""}>External REST / Database API</option></select></div>
            <div class="field"><label>Sync Method</label><select id="connMethod"><option value="POST" ${connConfig.syncMethod === "POST" ? "selected" : ""}>POST</option><option value="PUT" ${connConfig.syncMethod === "PUT" ? "selected" : ""}>PUT</option></select></div>
            <div class="field" style="grid-column:1 / -1;"><label>Endpoint URL</label><input type="text" id="connUrl" value="${esc(connConfig.endpointUrl)}" /></div>
            <div class="field"><label>Auth Header</label><input type="text" id="connHeaderName" value="${esc(connConfig.authHeaderName)}" /></div>
            <div class="field"><label>Auth Token / API Key</label><input type="text" id="connHeaderValue" value="${esc(connConfig.authHeaderValue)}" /></div>
          </div>
          <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosSaveConnection()">Save Connection</button>
            <button class="btn" type="button" onclick="window.xerosTestConnection()">Test Connection</button>
            <button class="btn" type="button" onclick="window.xerosPullExternal()">Pull (GET)</button>
            <button class="btn" type="button" onclick="window.xerosPushExternal()">Push Sync</button>
          </div>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <h3 style="margin:0;">Universal File Importer & Column Mapper</h3>
            <button class="btn btn-sm" type="button" onclick="window.xerosOpenColumnMapModal()">+ Save Column Map</button>
          </div>
          <div class="form-grid">
            <div class="field"><label>Target Table</label><select id="importTargetTable"><option value="auto">Auto-Detect (Jobs)</option>${["vessels", "yards", "equipment", "events", "milestones", "nominations", "jobs", "bids", "variations", "invoices", "materials", "readiness", "inspections", "punchWarranty"].map((t) => `<option value="${t}">${t}</option>`).join("")}</select></div>
            <div class="field"><label>Column Mapping Profile</label><select id="importMapProfile" onchange="window.xerosSelectColumnMap(this.value)"><option value="">Default Auto-Match</option>${maps.map((m) => `<option value="${esc(m.id)}" ${activeColumnMapId === m.id ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select></div>
            <div class="field" style="grid-column:1 / -1;"><label>Upload File</label><input type="file" id="universalFileInput" accept=".csv,.xlsx,.xls,.json,.xml,.tsv,.txt" /></div>
            <div class="field" style="grid-column:1 / -1;"><label>Or Paste Data</label><textarea id="universalPasteInput" rows="3"></textarea></div>
          </div>
          <div style="margin-top:12px;"><button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosStageImport()">Preview Import</button></div>
        </div>
      </div>

      ${renderStagedPreview()}
    `;
  }

  function renderStagedPreview() {
    if (!stagedImport) return "";
    const { target, rows, errors, fullBackup } = stagedImport;
    return `<div class="table-wrap"><div class="table-toolbar"><div><strong>Import Preview — ${esc(fullBackup ? "Full Snapshot" : target)}</strong> · ${rows.length} valid, ${errors.length} error(s)</div><div><button class="btn btn-primary btn-sm" type="button" onclick="window.xerosCommitImport()" ${rows.length === 0 ? "disabled" : ""}>Commit</button> <button class="btn btn-sm" type="button" onclick="window.xerosDiscardStage()">Discard</button></div></div>${rows.length ? `<table><thead><tr>${Object.keys(rows[0]).slice(0, 8).map((k) => `<th>${esc(k)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 15).map((r) => `<tr>${Object.keys(rows[0]).slice(0, 8).map((k) => `<td class="mono">${esc(typeof r[k] === "object" ? JSON.stringify(r[k]) : r[k])}</td>`).join("")}</tr>`).join("")}</tbody></table>` : ""}</div>`;
  }

  function openJobWorkspace(jobId, activeTab = "overview") {
    const job = state.jobs.find((j) => j.id === jobId);
    if (!job) return;
    const tabs = ["overview", "scope", "pricing", "schedule", "changes", "evidence", "history"];
    const filesBlock = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">${rowDocBtn("JOB", job.id, job.jobNumber, "Instructions", "Job Instruction", "Job Instruction")}${rowDocBtn("JOB", job.id, job.jobNumber, "Shots/PDF", "Screenshot / Photo")}</div>`;
    openModal(`Job ${job.jobNumber}`, `<div class="sub-tabs">${tabs.map((t) => `<button class="sub-tab ${t === activeTab ? "active" : ""}" type="button" onclick="window.xerosOpenJobWorkspace('${esc(job.id)}','${t}')">${t}</button>`).join("")}</div><p><strong>${esc(job.title)}</strong></p>${filesBlock}`, []);
  }

  function yardFormHtml(y = {}) {
    return `<div class="form-grid">
      <div class="field"><label>Facility Name</label><input id="mYardFac" type="text" value="${esc(y.facilityName || "Drydock World Coastal Yard")}" /></div>
      <div class="field"><label>Dock # (Shore Order) *</label><input id="mYardNum" type="number" min="1" value="${esc(y.dockNumber || (state.yards.length + 1))}" /></div>
      <div class="field"><label>Dock Name *</label><input id="mYardName" type="text" value="${esc(y.dockName || "")}" /></div>
      <div class="field"><label>Type</label><select id="mYardType">${["Graving Dock", "Floating Dock", "Repair Berth", "Slipway"].map((t) => `<option ${y.dockType === t ? "selected" : ""}>${t}</option>`).join("")}</select></div>
      <div class="field"><label>Max LOA (m)</label><input id="mYardLoa" type="number" step="0.1" value="${esc(y.maxLoa || 220)}" /></div>
      <div class="field"><label>Max Beam (m)</label><input id="mYardBeam" type="number" step="0.1" value="${esc(y.maxBeam || 36)}" /></div>
      <div class="field"><label>Max Draft (m)</label><input id="mYardDraft" type="number" step="0.1" value="${esc(y.maxDraft || 12)}" /></div>
      <div class="field"><label>Capacity (MT)</label><input id="mYardCap" type="number" value="${esc(y.capacityMt || 50000)}" /></div>
      <div class="field"><label>Crane (MT)</label><input id="mYardCrane" type="number" value="${esc(y.craneMt || 60)}" /></div>
      <div class="field"><label>ISO Certs</label><input id="mYardIso" type="text" value="${esc(y.isoStatus || "ISO 9001 / 14001 / 45001")}" /></div>
      <div class="field"><label>Occupied By</label><input id="mYardOcc" type="text" value="${esc(y.occupiedBy || "")}" /></div>
    </div>`;
  }
  function readYardForm(existing = {}) {
    return {
      ...existing,
      facilityName: byId("mYardFac").value.trim(),
      dockNumber: Number(byId("mYardNum").value) || 1,
      dockName: byId("mYardName").value.trim(),
      dockType: byId("mYardType").value,
      maxLoa: Number(byId("mYardLoa").value) || 0,
      maxBeam: Number(byId("mYardBeam").value) || 0,
      maxDraft: Number(byId("mYardDraft").value) || 0,
      capacityMt: Number(byId("mYardCap").value) || 0,
      craneMt: Number(byId("mYardCrane").value) || 0,
      isoStatus: byId("mYardIso").value.trim(),
      occupiedBy: byId("mYardOcc").value.trim()
    };
  }

  window.xerosOpenNewYardModal = () => {
    openModal("Add Shore Yard / Dock", yardFormHtml(), [{
      label: "Save Yard", primary: true, onClick: () => {
        const rec = readYardForm({ id: uid("YRD"), region: "UAE / Middle East" });
        if (!rec.dockName) return notify("Dock name is required.", true);
        pushUndoSnapshot();
        state.yards.push(rec);
        saveState({ entity: `DOCK-${rec.dockNumber}`, action: "ADD_YARD", details: rec.dockName });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosEditYardModal = (yardId) => {
    const y = state.yards.find((x) => x.id === yardId);
    if (!y) return;
    openModal(`Edit Dock #${y.dockNumber}`, yardFormHtml(y), [{
      label: "Update Yard", primary: true, onClick: () => {
        const rec = readYardForm(y);
        if (!rec.dockName) return notify("Dock name is required.", true);
        pushUndoSnapshot();
        Object.assign(y, rec);
        saveState({ entity: `DOCK-${y.dockNumber}`, action: "EDIT_YARD", details: y.dockName });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosOpenEquipmentModal = (ev) => {
    const clickEv = getClickEvent(ev);
    const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null;
    const activeEv = requireActiveEvent("adding machinery/part", clickEv, anchor);
    if (!activeEv) return;
    openModal("Add Machinery, Part or Equipment", `<div class="form-grid">
      <div class="field"><label>SFI Code</label><input id="mEqSfi" type="text" value="633" /></div>
      <div class="field"><label>Equipment / Part *</label><input id="mEqName" type="text" /></div>
      <div class="field"><label>Maker / Model</label><input id="mEqMaker" type="text" /></div>
      <div class="field"><label>Location</label><input id="mEqLoc" type="text" /></div>
      <div class="field"><label>Next Service</label><input id="mEqSvc" type="date" /></div>
      <div class="field"><label>Cert Expiry</label><input id="mEqExp" type="date" /></div>
    </div>`, [{
      label: "Save Equipment", primary: true, onClick: () => {
        const name = byId("mEqName").value.trim();
        if (!name) return notify("Name is required.", true);
        pushUndoSnapshot();
        state.equipment.push({ id: uid("EQP"), eventId: activeEv.id, sfiCode: byId("mEqSfi").value.trim(), name, maker: byId("mEqMaker").value.trim(), location: byId("mEqLoc").value.trim(), status: "Active", nextServiceDate: byId("mEqSvc").value, certExpiry: byId("mEqExp").value });
        saveState({ entity: "EQUIPMENT", action: "ADD", details: name });
        closeModal();
        render();
      }
    }]);
  };

  function normalizeRecord(table, raw, colMap) {
    const ev = getActiveEvent();
    const clean = {};
    Object.keys(raw || {}).forEach((k) => { clean[String(k).trim()] = raw[k]; });
    const mapped = colMap && colMap.mapping ? colMap.mapping : {};
    const pick = (canonical, ...aliases) => {
      for (const k of [mapped[canonical], canonical, ...aliases]) {
        if (!k) continue;
        const found = Object.keys(clean).find((ck) => ck.toLowerCase() === String(k).toLowerCase());
        if (found !== undefined && clean[found] !== "") return clean[found];
      }
      return undefined;
    };
    if (table === "vessels") {
      const name = pick("name", "vesselName", "Vessel");
      if (!name) return { error: "Missing vessel name." };
      return { record: { id: pick("id") || uid("VSL"), name, imo: pick("imo") || "", owner: pick("owner") || "", vesselType: pick("vesselType") || "", classSociety: pick("classSociety") || "", loa: Number(pick("loa")) || 0, beam: Number(pick("beam")) || 0, draft: Number(pick("draft")) || 0 } };
    }
    if (!ev) return { error: `Select a Docking Event before importing into ${table}.` };
    if (table === "jobs") {
      const title = pick("title", "description", "WO_TITLE", "WORK_DESC");
      if (!title) return { error: "Missing job title." };
      return { record: { id: pick("id") || uid("JOB"), eventId: ev.id, jobNumber: pick("jobNumber", "WO_NO", "SPEC_NO") || nextJobNumber(), revision: 1, category: pick("category") || "General", equipmentTag: pick("equipmentTag", "COMP_CODE") || "", spaceId: pick("spaceId", "LOCATION") || "", title, supplySplit: "Yard All", internalEstimate: Number(pick("internalEstimate", "EST_COST")) || 0, awardedAmount: 0, scopeStatus: "Draft", executionStatus: "Planned", progressPct: 0, isBlocked: false, instructionsPdf: null } };
    }
    return { record: { id: uid(table.slice(0, 3).toUpperCase()), eventId: ev.id, ...clean } };
  }

  async function pushToExternalDatabase(silent = false) {
    if (!connConfig.endpointUrl || navigator.onLine === false) return;
    setBuffering(true, "Syncing to DB...");
    try {
      const headers = { "Content-Type": "application/json" };
      if (connConfig.authHeaderName && connConfig.authHeaderValue) headers[connConfig.authHeaderName] = connConfig.authHeaderValue;
      const res = await fetch(connConfig.endpointUrl, { method: connConfig.syncMethod || "POST", headers, body: JSON.stringify({ exportedAt: new Date().toISOString(), workspaceId: activeWorkspaceId, state }) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (global.XerosConnector) global.XerosConnector.markPendingSynced(activeWorkspaceId);
      connConfig.lastSyncAt = new Date().toISOString();
      connConfig.lastStatus = "Online · DB Synced";
      saveConn();
      if (!silent) { notify("Synced to online database.", false); render(); }
    } catch (err) {
      connConfig.lastStatus = `Push failed: ${err.message}`;
      saveConn();
      if (!silent) notify(`Push failed: ${err.message}`, true);
    } finally {
      setBuffering(false);
    }
  }

  async function pullFromExternalDatabase() {
    if (!connConfig.endpointUrl) return notify("Enter a valid Endpoint URL first.", true);
    setBuffering(true, "Pulling from DB...");
    try {
      const res = await fetch(connConfig.endpointUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      pushUndoSnapshot();
      state = { ...EMPTY_STORE(), ...(payload.state ? payload.state : payload) };
      connConfig.lastSyncAt = new Date().toISOString();
      connConfig.lastStatus = "Online · Pulled from DB";
      saveConn();
      saveState({ entity: "DATABASE", action: "PULL_SYNC", details: connConfig.endpointUrl }, true);
      notify("Pulled latest records from online database.", false);
      render();
    } catch (err) {
      notify(`Pull failed: ${err.message}`, true);
    } finally {
      setBuffering(false);
    }
  }

  function openOfflineQueueModal() {
    const q = global.XerosConnector ? global.XerosConnector.getQueue().filter((x) => x.workspaceId === activeWorkspaceId) : [];
    const html = (q.length
      ? `<table><thead><tr><th>Op ID</th><th>Entity</th><th>Action</th><th>Status</th></tr></thead><tbody>${q.slice(0, 25).map((item) => `<tr><td class="mono">${esc(item.opId)}</td><td class="mono">${esc(item.entity)}</td><td>${esc(item.action)}</td><td><span class="badge">${esc(item.status)}</span></td></tr>`).join("")}</tbody></table>`
      : `<div class="empty-state">No queued operations recorded.</div>`);
    const buttons = [];
    if (connConfig.mode === "rest_api" && connConfig.endpointUrl && navigator.onLine !== false) {
      buttons.push({ label: "Sync Now", primary: true, onClick: () => { closeModal(); pushToExternalDatabase(false); } });
    }
    if (isOwnerSession() && q.length > 0) {
      buttons.push({ label: "Clear Sync History", danger: true, onClick: () => clearSyncHistory(false) });
    }
    openModal("Offline Mode & Database Sync Queue", html, buttons);
  }

  /* -------------------- Public Actions, Warnings & Modals -------------------- */
  window.xerosNavigate = navigate;
  window.xerosOpenJobWorkspace = openJobWorkspace;
  window.xerosOpenJobPdf = openPdfAttachment;
  window.xerosClearSyncHistory = clearSyncHistory;
  window.xerosSetBoardFilter = (k, v) => { boardFilters[k] = v; render(); };
  window.xerosSetFitmentVessel = (vesselId) => { fitmentFilters.vesselId = vesselId; render(); };

  window.xerosOpenRowDocs = (entityType, entityId, entityLabel, category, filterCategory, ev) => {
    const clickEv = getClickEvent(ev);
    const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null;
    if (!global.XerosDocs || typeof global.XerosDocs.openRowDocsModal !== "function") {
      showClickWarning(`Vault modal unavailable for ${entityLabel || entityType}; check xeros-docs.js load order.`, anchor, clickEv);
      return;
    }
    const wsId = getWorkspaceId();
    const docs = global.XerosVault && typeof global.XerosVault.list === "function" ? global.XerosVault.list(wsId) : [];
    const matched = docs.filter((d) =>
      (!entityType || d.entityType === entityType) &&
      (!entityId || d.entityId === entityId) &&
      (!filterCategory || filterCategory === "ALL" || d.category === filterCategory)
    );
    if (!matched.length && (isReadOnlyRole() || !(global.XerosAuth && global.XerosAuth.getPermissions(activeRole).canUploadDocs))) {
      showClickWarning(`No ${entityLabel || entityType} files attached; switch to an upload-enabled role first.`, anchor, clickEv);
      return;
    }
    global.XerosDocs.openRowDocsModal({ entityType, entityId, entityLabel, category, filterCategory });
  };

  window.xerosDuplicateYardToEvent = (yardId, ev) => {
    const clickEv = getClickEvent(ev);
    const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null;
    const activeEv = requireActiveEvent("applying a dock bay", clickEv, anchor);
    const y = state.yards.find((x) => x.id === yardId);
    if (!activeEv || !y || isReadOnlyRole()) return;
    pushUndoSnapshot();
    activeEv.appointedYard = y.facilityName || y.dockName;
    activeEv.dockBerth = `Dock #${y.dockNumber} — ${y.dockName}`;
    activeEv.dockMaxLoa = y.maxLoa;
    activeEv.dockMaxBeam = y.maxBeam;
    activeEv.dockMaxDraft = y.maxDraft;
    if (y.region) activeEv.dockRegion = y.region;
    saveState({ entity: activeEv.dockingCode, action: "APPLY_DOCK_PROFILE", details: activeEv.dockBerth });
    notify(`Applied ${activeEv.dockBerth} dimensions to ${activeEv.dockingCode}.`, false);
    render();
  };

  window.xerosDuplicateEventYardProfile = (sourceEventId, ev) => {
    const clickEv = getClickEvent(ev);
    const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null;
    const activeEv = requireActiveEvent("copying a yard profile", clickEv, anchor);
    const src = state.events.find((e) => e.id === sourceEventId);
    if (!activeEv || !src || isReadOnlyRole()) return;
    pushUndoSnapshot();
    activeEv.appointedYard = src.appointedYard;
    activeEv.dockBerth = src.dockBerth;
    activeEv.dockMaxLoa = src.dockMaxLoa;
    activeEv.dockMaxBeam = src.dockMaxBeam;
    activeEv.dockMaxDraft = src.dockMaxDraft;
    activeEv.dockRegion = src.dockRegion;
    activeEv.currency = src.currency || activeEv.currency;
    saveState({ entity: activeEv.dockingCode, action: "COPY_YARD_PROFILE", details: `From ${src.dockingCode}` });
    notify(`Copied yard & envelope from ${src.dockingCode}.`, false);
    render();
  };

  window.xerosClonePastJobs = (pastEventId, ev) => {
    const clickEv = getClickEvent(ev);
    const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null;
    const activeEv = requireActiveEvent("cloning jobs", clickEv, anchor);
    if (!activeEv || !getActivePerms().canDraftJobs) return;
    const pastJobs = state.jobs.filter((j) => j.eventId === pastEventId);
    if (!pastJobs.length) {
      showClickWarning("Source docking event has 0 jobs to clone; add jobs there first.", anchor, clickEv);
      return;
    }
    pushUndoSnapshot();
    pastJobs.forEach((pj) => {
      const jobNumber = nextJobNumber();
      const cloned = { ...pj, id: uid("JOB"), eventId: activeEv.id, jobNumber, revision: 1, awardedAmount: 0, scopeStatus: "Draft", executionStatus: "Planned", progressPct: 0, isBlocked: false, blockerReason: "" };
      state.jobs.push(cloned);
      state.jobRevisions.push(global.XerosLedger.snapshotJobRevision(cloned, [], [], "CLONED"));
    });
    saveState({ entity: activeEv.dockingCode, action: "CLONE_PRIOR_JOBS", details: `Cloned ${pastJobs.length} job(s)` });
    navigate("scope");
  };

  window.xerosPreviewVaultDoc = (docId) => { if (global.XerosDocs) global.XerosDocs.previewDoc(docId); };
  window.xerosAttachEntityDoc = (entityType, entityId, entityLabel, category) => {
    if (global.XerosDocs) global.XerosDocs.openAttachModal({ entityType, entityId, entityLabel, category });
  };
  window.xerosAttachInvoiceDoc = (invId) => {
    const inv = state.invoices.find((i) => i.id === invId);
    if (!inv || !global.XerosDocs) return;
    global.XerosDocs.openAttachModal({ entityType: "INVOICE", entityId: inv.id, entityLabel: inv.invoiceNumber, category: "Invoice", onSaved: (rec) => { inv.vaultDocId = rec.id; saveState({ entity: inv.invoiceNumber, action: "ATTACH_INVOICE_FILE", details: rec.fileName }); } });
  };
  window.xerosOpenInvoiceLetterhead = (invId) => { if (global.XerosDocs) global.XerosDocs.openLetterheadForInvoice(invId); };
  window.xerosOpenExportHub = () => { if (global.XerosDocs) global.XerosDocs.setActiveTab("export"); navigate("documents"); };
  window.xerosSetEventRegion = (region) => { const ev = getActiveEvent(); if (!ev || isReadOnlyRole()) return; pushUndoSnapshot(); ev.dockRegion = region; saveState({ entity: ev.dockingCode, action: "SET_DOCK_REGION", details: region }); render(); };
  window.xerosApplyDbPreset = (presetId) => {
    const found = (global.XerosConnector ? global.XerosConnector.DB_PRESETS : []).find((p) => p.id === presetId); if (!found) return;
    connConfig.presetId = found.id; connConfig.mode = found.mode; connConfig.syncMethod = found.syncMethod; connConfig.authHeaderName = found.authHeaderName;
    saveConn(); render();
  };
  window.xerosTestConnection = async () => {
    const url = (byId("connUrl") || {}).value.trim();
    if ((byId("connMode") || {}).value === "local_session" || !url) return notify("Local Offline Vault test passed.", false);
    setBuffering(true, "Testing DB...");
    try { const res = await fetch(url); notify(`Connection OK (${res.status}).`, !res.ok); } catch (err) { notify(err.message, true); } finally { setBuffering(false); }
  };
  window.xerosSelectColumnMap = (mapId) => { activeColumnMapId = mapId || ""; };
  window.xerosOpenColumnMapModal = () => {
    openModal("Save Reusable Column Mapping Profile", `<div class="form-grid"><div class="field"><label>Name *</label><input id="cmName" type="text" /></div><div class="field"><label>Job # Col</label><input id="cmJobNo" type="text" value="WO_NO" /></div><div class="field"><label>Title Col</label><input id="cmTitle" type="text" value="WO_TITLE" /></div></div>`, [{
      label: "Save", primary: true, onClick: () => {
        const name = byId("cmName").value.trim(); if (!name) return;
        const res = global.XerosConnector.saveColumnMap({ name, targetTable: "jobs", mapping: { jobNumber: byId("cmJobNo").value.trim(), title: byId("cmTitle").value.trim() } });
        if (res.ok) { activeColumnMapId = res.profile.id; closeModal(); render(); }
      }
    }]);
  };
  window.xerosLoadDemoSandbox = () => {
    if (!global.XerosWorkspaces) return;
    pushUndoSnapshot();
    state = { ...EMPTY_STORE(), ...global.XerosWorkspaces.buildDemoSeed(activeWorkspaceId) };
    activeEventId = state.events[0]?.id || "";
    fitmentFilters.vesselId = state.vessels[0]?.id || "";
    saveState({ entity: "WORKSPACE", action: "LOAD_ENLARGED_DEMO", details: "Loaded 5-dock shore yard, 4 vessels, machinery & vault docs" });
    if (global.XerosVault && typeof global.XerosVault.seedDemoDocs === "function") global.XerosVault.seedDemoDocs(activeWorkspaceId);
    if (global.XerosUI && typeof global.XerosUI.seedDemoExtras === "function") global.XerosUI.seedDemoExtras();
    if (global.XerosMap && typeof global.XerosMap.seedDemoPins === "function") global.XerosMap.seedDemoPins();
    notify("Loaded demo dataset + Vault docs.", false);
    render();
  };
  window.xerosVerifyAuditChain = () => {
    const res = global.XerosLedger.verifyAuditChain(state.auditLogs);
    notify(res.valid ? `Audit chain verified (${state.auditLogs.length}).` : `Broken: ${res.brokenIds.join(", ")}`, !res.valid);
  };
  window.xerosPrintYardSpecPack = (ev) => {
    const clickEv = getClickEvent(ev);
    const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null;
    const activeEv = requireActiveEvent("printing a yard spec pack", clickEv, anchor);
    const ws = getActiveWorkspace();
    if (!activeEv) return;
    const vessel = state.vessels.find((v) => v.id === activeEv.vesselId);
    const jobs = scoped("jobs");
    const rowsHtml = jobs.length
      ? jobs.map((j) => `
          <tr>
            <td style="font-family:monospace;font-weight:700;">${esc(j.jobNumber)}</td>
            <td>Rev ${esc(j.revision || 1)}</td>
            <td>${esc(j.category || "General")}</td>
            <td style="font-family:monospace;">${esc(j.equipmentTag || "—")}</td>
            <td>${esc(j.title)}</td>
            <td>${esc(j.supplySplit || "Yard All")}</td>
            <td>${esc(j.scopeStatus || "Draft")}</td>
          </tr>`).join("")
      : `<tr><td colspan="7" style="text-align:center;color:#495e6c;padding:16px;">No job specifications added to this event yet.</td></tr>`;

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>${esc(activeEv.dockingCode)} — Yard Specification Pack</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 28px; color: #0f1e29; background: #ffffff; margin: 0; font-size: 12.5px; }
    h2 { margin: 0 0 4px; color: #17586b; }
    .meta { color: #495e6c; margin-bottom: 16px; font-size: 12px; border-bottom: 2px solid #17586b; padding-bottom: 10px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { background: #dfe7ed; color: #0f1e29; font-size: 11px; text-transform: uppercase; letter-spacing: 0.4px; text-align: left; padding: 8px 10px; border: 1px solid #b6c4ce; }
    td { padding: 8px 10px; border: 1px solid #c5d1da; vertical-align: top; }
    tbody tr:nth-child(even) td { background: #f6f8fa; }
  </style>
</head>
<body>
  <h2>${esc(ws.reportIdentity || "XEROS DOCKING OPS")} — ${esc(activeEv.dockingCode)}</h2>
  <div class="meta">
    Vessel: <strong>${esc(vessel ? vessel.name : "Unassigned")}</strong>  | 
    Yard: <strong>${esc(activeEv.appointedYard || "Unassigned")}</strong>  | 
    Berth: <strong>${esc(activeEv.dockBerth || "—")}</strong>  | 
    Jobs: <strong>${jobs.length}</strong>
  </div>
  <table>
    <thead>
      <tr>
        <th>Job #</th>
        <th>Rev</th>
        <th>Category</th>
        <th>Tag</th>
        <th>Specification Title</th>
        <th>Supply Split</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
</body>
</html>`;

    if (global.XerosDocs && typeof global.XerosDocs.previewHtmlDocument === "function") {
      global.XerosDocs.previewHtmlDocument(`${activeEv.dockingCode} — Yard Spec Pack`, html, `${activeEv.dockingCode}_Yard_Spec.html`);
    }
  };
  window.xerosSaveConnection = () => {
    connConfig.mode = byId("connMode").value; connConfig.syncMethod = byId("connMethod").value;
    connConfig.endpointUrl = byId("connUrl").value.trim(); connConfig.authHeaderName = byId("connHeaderName").value.trim();
    connConfig.authHeaderValue = byId("connHeaderValue").value.trim(); saveConn(); updateSyncPill(); notify("Connection saved.", false); render();
  };
  window.xerosPushExternal = () => pushToExternalDatabase(false);
  window.xerosPullExternal = () => pullFromExternalDatabase();
  window.xerosStageImport = async () => {
    const fileInput = byId("universalFileInput"), pasteText = (byId("universalPasteInput") || {}).value.trim();
    const colMap = (global.XerosConnector.listColumnMaps() || []).find((m) => m.id === activeColumnMapId) || null;
    try {
      let rawRows = [];
      if (fileInput && fileInput.files && fileInput.files[0]) {
        const file = fileInput.files[0];
        if (/\.xlsx?$/i.test(file.name)) { const wb = XLSX.read(await file.arrayBuffer(), { type: "array" }); rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" }); }
        else if (/\.json$/i.test(file.name)) { const p = JSON.parse(await file.text()); rawRows = Array.isArray(p) ? p : [p]; }
        else rawRows = global.XerosConnector.parseDelimitedText(await file.text());
      } else if (pasteText) rawRows = pasteText.startsWith("[") || pasteText.startsWith("{") ? [].concat(JSON.parse(pasteText)) : global.XerosConnector.parseDelimitedText(pasteText);
      else return notify("Select a file or paste data first.", true);
      const target = (byId("importTargetTable") || {}).value === "auto" ? (colMap ? colMap.targetTable : "jobs") : (byId("importTargetTable") || {}).value;
      const valid = [], errors = [];
      rawRows.forEach((r, idx) => { const res = normalizeRecord(target, r, colMap); if (res.error) errors.push(`Row ${idx + 1}: ${res.error}`); else valid.push(res.record); });
      stagedImport = { target, rows: valid, errors, fullBackup: false };
      render();
    } catch (err) { notify(`Import error: ${err.message}`, true); }
  };
  window.xerosCommitImport = () => {
    if (!stagedImport) return; pushUndoSnapshot();
    state[stagedImport.target] = (state[stagedImport.target] || []).concat(stagedImport.rows);
    saveState({ entity: stagedImport.target.toUpperCase(), action: "IMPORT", details: `${stagedImport.rows.length} rows` });
    stagedImport = null; render();
  };
  window.xerosDiscardStage = () => { stagedImport = null; render(); };
  window.xerosClearAllData = () => { pushUndoSnapshot(); state = EMPTY_STORE(); activeEventId = ""; saveState({ entity: "WORKSPACE", action: "CLEAR", details: activeWorkspaceId }); render(); };
  window.xerosExportPmsAcceptedCsv = () => { if (global.XerosDocs) global.XerosDocs.runExport("csv"); };
  window.xerosExportExitManifest = () => { if (global.XerosDocs) global.XerosDocs.runExport("manifest"); };
  window.xerosExportFile = (format) => { if (global.XerosDocs) global.XerosDocs.runExport(format); };
  window.xerosOpenNewVesselModal = () => {
    openModal("Add Vessel", `<div class="form-grid"><div class="field"><label>Name *</label><input id="mVslName" type="text" /></div><div class="field"><label>IMO</label><input id="mVslImo" type="text" /></div><div class="field"><label>Owner</label><input id="mVslOwner" type="text" /></div><div class="field"><label>Type</label><input id="mVslType" type="text" value="Product Tanker" /></div><div class="field"><label>Class</label><input id="mVslClass" type="text" value="DNV" /></div><div class="field"><label>LOA</label><input id="mVslLoa" type="number" step="0.1" /></div><div class="field"><label>Beam</label><input id="mVslBeam" type="number" step="0.1" /></div><div class="field"><label>Draft</label><input id="mVslDraft" type="number" step="0.1" /></div></div>`, [{
      label: "Save Vessel", primary: true, onClick: () => {
        const name = byId("mVslName").value.trim(); if (!name) return;
        pushUndoSnapshot(); state.vessels.push({ id: uid("VSL"), name, imo: byId("mVslImo").value.trim(), owner: byId("mVslOwner").value.trim(), vesselType: byId("mVslType").value.trim(), classSociety: byId("mVslClass").value.trim(), loa: +byId("mVslLoa").value || 0, beam: +byId("mVslBeam").value || 0, draft: +byId("mVslDraft").value || 0 });
        saveState({ entity: "VESSEL", action: "CREATE", details: name }); closeModal(); render();
      }
    }]);
  };
  window.xerosOpenNewEventModal = () => {
    const ws = getActiveWorkspace();
    openModal("New Docking Event", `<div class="form-grid"><div class="field"><label>Code *</label><input id="mEvtCode" type="text" /></div><div class="field"><label>Vessel</label><select id="mEvtVsl">${state.vessels.map((v) => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join("")}</select></div><div class="field"><label>Region</label><select id="mEvtRegion">${global.XerosCompliance.REGION_LIST.map((r) => `<option>${esc(r)}</option>`).join("")}</select></div><div class="field"><label>Yard</label><input id="mEvtYard" type="text" /></div><div class="field"><label>Berth</label><input id="mEvtBerth" type="text" /></div></div>`, [{
      label: "Create Event", primary: true, onClick: () => {
        const code = byId("mEvtCode").value.trim(); if (!code) return;
        pushUndoSnapshot(); const id = uid("EVT");
        state.events.push({ id, workspaceId: activeWorkspaceId, vesselId: byId("mEvtVsl").value, dockingCode: code, dockRegion: byId("mEvtRegion").value, surveyScope: "Special Survey", appointedYard: byId("mEvtYard").value.trim(), dockBerth: byId("mEvtBerth").value.trim(), currency: ws.currency || "USD", yardTimezone: ws.timezone || "UTC", targetBudget: 0, ownerDirectCosts: 0, dailyOffhireRate: 0 });
        activeEventId = id; saveState({ entity: "EVENT", action: "CREATE_BRIEF", details: code }); closeModal(); render();
      }
    }]);
  };
  window.xerosOpenMilestoneModal = (ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const activeEv = requireActiveEvent("setting a milestone", clickEv, anchor); if (!activeEv) return; openModal("Set Milestone", `<div class="form-grid"><div class="field"><label>Type</label><select id="mMsType"><option>Arrival</option><option>Dock Entry</option><option>Undocking</option><option>Redelivery</option></select></div><div class="field"><label>Baseline</label><input id="mMsBase" type="date" /></div><div class="field"><label>Forecast</label><input id="mMsFore" type="date" /></div><div class="field"><label>Actual</label><input id="mMsAct" type="date" /></div></div>`, [{ label: "Save", primary: true, onClick: () => { pushUndoSnapshot(); const t = byId("mMsType").value, ex = state.milestones.find((m) => m.eventId === activeEv.id && m.type === t), rec = { id: ex ? ex.id : uid("MS"), eventId: activeEv.id, type: t, baselineDate: byId("mMsBase").value, forecastDate: byId("mMsFore").value, actualDate: byId("mMsAct").value }; if (ex) Object.assign(ex, rec); else state.milestones.push(rec); saveState({ entity: "MILESTONE", action: "UPSERT", details: t }); closeModal(); render(); } }]); };
  window.xerosOpenNominationModal = (ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const activeEv = requireActiveEvent("logging a nomination", clickEv, anchor); if (!activeEv) return; openModal("Log Nomination", `<div class="form-grid"><div class="field"><label>Source</label><select id="mNomSrc"><option>Ship Defect</option><option>Survey Item</option><option>Owner Project</option></select></div><div class="field"><label>Tag</label><input id="mNomTag" type="text" /></div><div class="field" style="grid-column:1/-1;"><label>Description *</label><textarea id="mNomDesc" rows="3"></textarea></div></div>`, [{ label: "Save", primary: true, onClick: () => { const d = byId("mNomDesc").value.trim(); if (!d) return; pushUndoSnapshot(); state.nominations.push({ id: uid("NOM"), eventId: activeEv.id, sourceType: byId("mNomSrc").value, equipmentTag: byId("mNomTag").value.trim(), description: d, disposition: "Pending" }); saveState({ entity: "NOMINATION", action: "CREATE", details: d.slice(0, 40) }); closeModal(); render(); } }]); };
  window.xerosOpenMergeNominationModal = (nomId, ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const nom = state.nominations.find((n) => n.id === nomId), jobs = scoped("jobs"); if (!nom) return; if (!jobs.length) { showClickWarning("Create at least one job in the active event before merging a nomination.", anchor, clickEv); return; } openModal("Merge", `<select id="mMergeJob">${jobs.map((j) => `<option value="${esc(j.id)}">${esc(j.jobNumber)}</option>`).join("")}</select>`, [{ label: "Merge", primary: true, onClick: () => { const t = state.jobs.find((j) => j.id === byId("mMergeJob").value); pushUndoSnapshot(); nom.disposition = "Merged"; nom.mergedIntoJob = t.jobNumber; saveState({ entity: t.jobNumber, action: "MERGE_NOMINATION", details: nom.id }); closeModal(); render(); } }]); };
  window.xerosRejectNomination = (nomId) => { const nom = state.nominations.find((n) => n.id === nomId); if (!nom) return; pushUndoSnapshot(); nom.disposition = "Rejected"; saveState({ entity: "NOMINATION", action: "REJECT", details: nom.id }); render(); };
  window.xerosOpenDeferModal = (nomId) => { const nom = state.nominations.find((n) => n.id === nomId); if (!nom) return; openModal("Defer", `<div class="form-grid"><div class="field"><label>Owner *</label><input id="mDefOwn" type="text" /></div><div class="field"><label>Date *</label><input id="mDefDate" type="date" /></div><div class="field" style="grid-column:1/-1;"><label>Reason *</label><input id="mDefReason" type="text" /></div></div>`, [{ label: "Save", primary: true, onClick: () => { pushUndoSnapshot(); Object.assign(nom, { disposition: "Deferred", deferOwner: byId("mDefOwn").value.trim(), deferReviewDate: byId("mDefDate").value, deferReason: byId("mDefReason").value.trim() }); saveState({ entity: "NOMINATION", action: "DEFER", details: nom.deferOwner }); closeModal(); render(); } }]); };
  window.xerosPromoteNomination = (nomId, ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const nom = state.nominations.find((n) => n.id === nomId), activeEv = requireActiveEvent("promoting a nomination", clickEv, anchor); if (!nom || !activeEv) return; pushUndoSnapshot(); nom.disposition = "Included"; const jobNumber = nextJobNumber(), job = { id: uid("JOB"), eventId: activeEv.id, jobNumber, revision: 1, category: "General", title: nom.description, supplySplit: "Yard All", scopeStatus: "Draft", executionStatus: "Planned", progressPct: 0, isBlocked: false, instructionsPdf: null }; state.jobs.push(job); state.jobRevisions.push(global.XerosLedger.snapshotJobRevision(job, [], [], "PROMOTED")); saveState({ entity: jobNumber, action: "INCLUDE_NOMINATION", details: nom.description.slice(0, 40) }); render(); };
  window.xerosOpenJobModal = (ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const activeEv = requireActiveEvent("creating a job", clickEv, anchor); if (!activeEv) return; openModal("Create Job", `<div class="form-grid"><div class="field"><label>Job # *</label><input id="mJobNum" type="text" value="${esc(nextJobNumber())}" /></div><div class="field"><label>Category</label><select id="mJobCat"><option>Hull/Coating</option><option>Steel</option><option>Machinery</option><option>Electrical</option><option>General</option></select></div><div class="field"><label>Tag</label><input id="mJobTag" type="text" /></div><div class="field"><label>Supply Split</label><select id="mJobSplit"><option>Yard All</option><option>Owner Materials / Yard Labor</option><option>Owner All</option></select></div><div class="field" style="grid-column:1/-1;"><label>Title *</label><input id="mJobTitle" type="text" /></div></div>`, [{ label: "Create", primary: true, onClick: () => { const jobNumber = byId("mJobNum").value.trim(), title = byId("mJobTitle").value.trim(); if (!jobNumber || !title) return; pushUndoSnapshot(); const job = { id: uid("JOB"), eventId: activeEv.id, jobNumber, revision: 1, category: byId("mJobCat").value, equipmentTag: byId("mJobTag").value.trim(), title, supplySplit: byId("mJobSplit").value, internalEstimate: 0, awardedAmount: 0, scopeStatus: "Draft", executionStatus: "Planned", progressPct: 0, isBlocked: false, instructionsPdf: null }; state.jobs.push(job); state.jobRevisions.push(global.XerosLedger.snapshotJobRevision(job, [], [], activeRole)); saveState({ entity: jobNumber, action: "CREATE_SPEC", details: title }); closeModal(); render(); } }]); };
  window.xerosAdvanceScope = (jobId, ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const job = state.jobs.find((j) => j.id === jobId), order = ["Draft", "Technical Review", "Approved", "Issued"], idx = job ? order.indexOf(job.scopeStatus) : -1; if (idx < 0 || idx === 3) return; if (order[idx + 1] === "Approved" && !getActivePerms().canApproveTechnical) { showClickWarning("Switch Role to Superintendent before approving a job spec.", anchor, clickEv); return; } pushUndoSnapshot(); job.scopeStatus = order[idx + 1]; saveState({ entity: job.jobNumber, action: "SCOPE_STATE", details: job.scopeStatus }); render(); };
  window.xerosOpenNewRevisionModal = (jobId) => { const job = state.jobs.find((j) => j.id === jobId); if (!job) return; openModal(`New Rev — ${job.jobNumber}`, `<textarea id="mRevTitle" rows="3" style="width:100%;">${esc(job.title)}</textarea>`, [{ label: "Save Rev", primary: true, onClick: () => { pushUndoSnapshot(); job.revision = (Number(job.revision) || 1) + 1; job.title = byId("mRevTitle").value.trim() || job.title; job.scopeStatus = "Draft"; state.jobRevisions.push(global.XerosLedger.snapshotJobRevision(job, [], [], activeRole)); saveState({ entity: job.jobNumber, action: "FREEZE_NEW_REV", details: `Rev ${job.revision}` }); closeModal(); render(); } }]); };
  window.xerosOpenBidModal = (ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const activeEv = requireActiveEvent("recording a yard bid", clickEv, anchor); if (!activeEv) return; openModal("Record Yard Bid", `<div class="form-grid"><div class="field"><label>Yard *</label><input id="mBidYard" type="text" /></div><div class="field"><label>Days</label><input id="mBidDays" type="number" value="15" /></div><div class="field"><label>Base *</label><input id="mBidBase" type="number" /></div><div class="field"><label>Staging Adj.</label><input id="mBidStage" type="number" value="0" /></div><div class="field"><label>Incomplete?</label><select id="mBidBlank"><option value="no">No</option><option value="yes">Yes</option></select></div></div>`, [{ label: "Save", primary: true, onClick: () => { const yardName = byId("mBidYard").value.trim(); if (!yardName) return; const base = +byId("mBidBase").value || 0, stg = +byId("mBidStage").value || 0; pushUndoSnapshot(); state.bids.push({ id: uid("BID"), eventId: activeEv.id, yardName, dockDays: +byId("mBidDays").value || 0, baseSubtotal: base, stagingAdjustment: stg, quotedTotalBase: base + stg, exchangeRate: 1, hasBlankLines: byId("mBidBlank").value === "yes" }); saveState({ entity: "BID", action: "RECORD_BID", details: yardName }); closeModal(); render(); } }]); };
  window.xerosAwardBid = (bidId, ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const bid = state.bids.find((b) => b.id === bidId), activeEv = getActiveEvent(); if (!bid || !activeEv) return; if (bid.hasBlankLines) { showClickWarning("Bid has blank/incomplete pricing lines; complete all lines before awarding.", anchor, clickEv); return; } const auth = checkMandate(bid.quotedTotalBase, bid.quotedTotalBase); if (!auth.allowed) { showClickWarning(auth.reason || "Approval mandate limit exceeded for this award.", anchor, clickEv); return; } pushUndoSnapshot(); activeEv.appointedYard = bid.yardName; scoped("jobs").forEach((j) => { j.awardedAmount = (Number(bid.quotedTotalBase) || 0) / Math.max(1, scoped("jobs").length); }); saveState({ entity: activeEv.dockingCode, action: "AWARD_BASELINE", details: bid.yardName }); render(); };
  window.xerosOpenVariationModal = (ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const activeEv = requireActiveEvent("raising a variation", clickEv, anchor); if (!activeEv) return; openModal("Raise Variation", `<div class="form-grid"><div class="field"><label>VO #</label><input id="mVoNum" type="text" value="VO-${String(scoped("variations").length + 1).padStart(3, "0")}" /></div><div class="field"><label>Job #</label><select id="mVoJob">${scoped("jobs").map((j) => `<option>${esc(j.jobNumber)}</option>`).join("")}</select></div>${canViewCommercials() ? `<div class="field"><label>Cost Delta</label><input id="mVoCost" type="number" /></div>` : ""}<div class="field" style="grid-column:1/-1;"><label>Description *</label><input id="mVoDesc" type="text" /></div></div>`, [{ label: "Save", primary: true, onClick: () => { const d = byId("mVoDesc").value.trim(); if (!d) return; pushUndoSnapshot(); state.variations.push({ id: uid("VO"), eventId: activeEv.id, voNumber: byId("mVoNum").value.trim(), jobNumber: byId("mVoJob").value, voType: "Addition", costDelta: byId("mVoCost") ? (+byId("mVoCost").value || 0) : 0, daysDelta: 0, description: d, status: "Reviewed" }); saveState({ entity: byId("mVoNum").value.trim(), action: "RAISE_VO", details: d }); closeModal(); render(); } }]); };
  window.xerosApproveVariation = (voId, ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const vo = state.variations.find((v) => v.id === voId); if (!vo || vo.status === "Reconciled") return; const auth = checkMandate(vo.costDelta, vo.costDelta); if (!auth.allowed) { showClickWarning(auth.reason || "VO cost exceeds your approval mandate limit.", anchor, clickEv); return; } pushUndoSnapshot(); vo.status = vo.status === "Reviewed" ? "Approved" : vo.status === "Approved" ? "Instructed" : "Reconciled"; saveState({ entity: vo.voNumber, action: "VO_APPROVAL", details: vo.status }); render(); };
  window.xerosEditVariationModal = (voId) => { const vo = state.variations.find((v) => v.id === voId); if (!vo) return; openModal(`Edit ${vo.voNumber}`, `<div class="form-grid">${canViewCommercials() ? `<div class="field"><label>Cost</label><input id="mVoEditCost" type="number" value="${esc(vo.costDelta)}" /></div>` : ""}<div class="field"><label>Days</label><input id="mVoEditDays" type="number" value="${esc(vo.daysDelta || 0)}" /></div></div>`, [{ label: "Save", primary: true, onClick: () => { const nc = byId("mVoEditCost") ? (+byId("mVoEditCost").value || 0) : vo.costDelta, nd = +byId("mVoEditDays").value || 0; const inv = global.XerosRules.shouldInvalidateVariationApproval(vo, nc, nd); pushUndoSnapshot(); vo.costDelta = nc; vo.daysDelta = nd; if (inv) vo.status = "Reviewed"; saveState({ entity: vo.voNumber, action: "EDIT_VO", details: `${nc}` }); closeModal(); render(); } }]); };
  window.xerosOpenInvoiceModal = (ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const activeEv = requireActiveEvent("logging an invoice", clickEv, anchor); if (!activeEv || !canViewCommercials()) return; openModal("Create Invoice", `<div class="form-grid"><div class="field"><label>Invoice # *</label><input id="mInvNum" type="text" /></div><div class="field"><label>Net *</label><input id="mInvNet" type="number" /></div><div class="field"><label>Allocated *</label><input id="mInvAlloc" type="number" /></div><div class="field"><label>Disputed</label><input id="mInvDisp" type="number" value="0" /></div></div>`, [{ label: "Save", primary: true, onClick: () => { const n = byId("mInvNum").value.trim(); if (!n) return; pushUndoSnapshot(); state.invoices.push({ id: uid("INV"), eventId: activeEv.id, invoiceNumber: n, invoiceType: "Progress Invoice", netAmount: +byId("mInvNet").value || 0, allocatedAmount: +byId("mInvAlloc").value || 0, disputedAmount: +byId("mInvDisp").value || 0, retentionAmount: 0, creditOffset: 0, status: "Reconciling", vaultDocId: "" }); saveState({ entity: n, action: "LOG_INVOICE", details: n }); closeModal(); render(); } }]); };
  window.xerosApproveInvoice = (invId, ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const inv = state.invoices.find((i) => i.id === invId); if (!inv) return; const rec = global.XerosLedger ? global.XerosLedger.reconcileInvoiceLines(inv) : { isBalanced: true, unallocatedVariance: 0 }; if (!rec.isBalanced) { showClickWarning(`Invoice variance is ${rec.unallocatedVariance}; reconcile allocations to 0.00 before approving.`, anchor, clickEv); return; } if (inv.status === "Approved for Payment") { showClickWarning("Invoice is already approved for payment.", anchor, clickEv); return; } pushUndoSnapshot(); inv.status = "Approved for Payment"; saveState({ entity: inv.invoiceNumber, action: "APPROVE_PAYMENT", details: `${inv.allocatedAmount}` }); render(); };
  window.xerosOpenReadinessModal = (ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const activeEv = requireActiveEvent("logging a readiness check", clickEv, anchor); if (!activeEv) return; openModal("Log Readiness Check", `<div class="form-grid"><div class="field"><label>Type</label><input id="mRdType" type="text" value="Gas-Free Certificate" /></div><div class="field"><label>Ref</label><input id="mRdRef" type="text" /></div><div class="field"><label>Valid Until</label><input id="mRdValid" type="date" /></div><div class="field"><label>Status</label><select id="mRdStatus"><option>Cleared</option><option>Expired</option><option>Withdrawn</option></select></div></div>`, [{ label: "Save", primary: true, onClick: () => { pushUndoSnapshot(); state.readiness.push({ id: uid("RDY"), eventId: activeEv.id, checkType: byId("mRdType").value.trim(), permitRef: byId("mRdRef").value.trim(), validUntil: byId("mRdValid").value, status: byId("mRdStatus").value, applicable: true }); saveState({ entity: "READINESS", action: "LOG_CHECK", details: byId("mRdType").value.trim() }); closeModal(); render(); } }]); };
  window.xerosReplaceReadinessModal = (rdyId) => { const oldR = state.readiness.find((r) => r.id === rdyId); if (!oldR) return; openModal("Renew Permit", `<div class="form-grid"><div class="field"><label>Ref *</label><input id="mRnRef" type="text" value="${esc(oldR.permitRef || "")}-R2" /></div><div class="field"><label>Valid *</label><input id="mRnValid" type="date" /></div></div>`, [{ label: "Renew", primary: true, onClick: () => { pushUndoSnapshot(); oldR.applicable = false; oldR.status = "Superseded"; state.readiness.push({ id: uid("RDY"), eventId: oldR.eventId, certCode: oldR.certCode || "", checkType: oldR.checkType, permitRef: byId("mRnRef").value.trim(), validUntil: byId("mRnValid").value, status: "Cleared", applicable: true }); saveState({ entity: "READINESS", action: "RENEW_PERMIT", details: byId("mRnRef").value.trim() }); closeModal(); render(); } }]); };
  window.xerosOpenMaterialModal = (ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const activeEv = requireActiveEvent("tracking material", clickEv, anchor); if (!activeEv) return; openModal("Track Material", `<div class="form-grid"><div class="field"><label>Job #</label><input id="mMatJob" type="text" /></div><div class="field"><label>Item *</label><input id="mMatName" type="text" /></div><div class="field"><label>Req</label><input id="mMatReq" type="number" value="1" /></div><div class="field"><label>Rcvd</label><input id="mMatRcv" type="number" value="0" /></div></div>`, [{ label: "Save", primary: true, onClick: () => { const name = byId("mMatName").value.trim(); if (!name) return; pushUndoSnapshot(); state.materials.push({ id: uid("MAT"), eventId: activeEv.id, jobNumber: byId("mMatJob").value.trim(), supplyOwner: "Owner Supply", itemName: name, qtyRequired: +byId("mMatReq").value || 1, qtyReceived: +byId("mMatRcv").value || 0, status: "Ordered" }); saveState({ entity: "MATERIAL", action: "LOG", details: name }); closeModal(); render(); } }]); };
  window.xerosOpenActivityModal = (ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const activeEv = requireActiveEvent("adding an activity", clickEv, anchor); if (!activeEv) return; openModal("Add Activity", `<div class="form-grid"><div class="field"><label>Job #</label><input id="mActJob" type="text" /></div><div class="field"><label>Title *</label><input id="mActTitle" type="text" /></div><div class="field"><label>Days</label><input id="mActDur" type="number" value="1" /></div></div>`, [{ label: "Save", primary: true, onClick: () => { const t = byId("mActTitle").value.trim(); if (!t) return; pushUndoSnapshot(); state.activities.push({ id: uid("ACT"), eventId: activeEv.id, jobNumber: byId("mActJob").value.trim(), title: t, durationDays: +byId("mActDur").value || 1, predecessorId: "", owner: "Yard" }); saveState({ entity: "ACT", action: "ADD_ACTIVITY", details: t }); closeModal(); render(); } }]); };
  window.xerosOpenInspectionModal = (ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const activeEv = requireActiveEvent("logging an inspection", clickEv, anchor); if (!activeEv) return; openModal("Log Inspection", `<div class="form-grid"><div class="field"><label>Job #</label><select id="mInsJob">${scoped("jobs").map((j) => `<option>${esc(j.jobNumber)}</option>`).join("")}</select></div><div class="field"><label>Criterion *</label><input id="mInsCrit" type="text" /></div><div class="field"><label>Result</label><select id="mInsRes"><option>Passed</option><option>Failed</option></select></div></div>`, [{ label: "Save", primary: true, onClick: () => { const c = byId("mInsCrit").value.trim(); if (!c) return; pushUndoSnapshot(); state.inspections.push({ id: uid("TST"), eventId: activeEv.id, jobNumber: byId("mInsJob").value, attempt: 1, criterion: c, result: byId("mInsRes").value }); saveState({ entity: "TEST", action: "LOG", details: c }); closeModal(); render(); } }]); };
  window.xerosOpenProgressModal = (jobId) => { const job = state.jobs.find((j) => j.id === jobId); if (!job) return; openModal(`Progress ${job.jobNumber}`, `<div class="form-grid"><div class="field"><label>State</label><select id="mPrgState"><option>Planned</option><option>Released</option><option>In Progress</option><option>Reported Complete</option></select></div><div class="field"><label>%</label><input id="mPrgPct" type="number" value="${esc(job.progressPct || 0)}" /></div><div class="field"><label>Blocked?</label><select id="mPrgBlk"><option value="no">No</option><option value="yes">Yes</option></select></div><div class="field"><label>Reason</label><input id="mPrgReason" type="text" value="${esc(job.blockerReason || "")}" /></div></div>`, [{ label: "Save", primary: true, onClick: () => { pushUndoSnapshot(); job.executionStatus = byId("mPrgState").value; job.progressPct = +byId("mPrgPct").value || 0; job.isBlocked = byId("mPrgBlk").value === "yes"; job.blockerReason = byId("mPrgReason").value.trim(); saveState({ entity: job.jobNumber, action: "EXEC_UPDATE", details: job.executionStatus }); closeModal(); render(); } }]); };
  window.xerosAcceptJob = (jobId, ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const job = state.jobs.find((j) => j.id === jobId); if (!job) return; const suspended = hasSuspendedReadiness(job.eventId, job.jobNumber); if (suspended) { showClickWarning(`Permit expired/suspended for ${job.jobNumber}; renew readiness certificate before accepting.`, anchor, clickEv); return; } pushUndoSnapshot(); job.executionStatus = "Owner Accepted"; job.progressPct = 100; job.isBlocked = false; saveState({ entity: job.jobNumber, action: "OWNER_ACCEPT", details: "Accepted" }); render(); };
  window.xerosOpenPunchModal = (ev) => { const clickEv = getClickEvent(ev); const anchor = clickEv && clickEv.target ? clickEv.target.closest("button") : null; const activeEv = requireActiveEvent("adding a punch item", clickEv, anchor); if (!activeEv) return; openModal("Add Punch", `<div class="form-grid"><div class="field"><label>Type</label><select id="mPnType"><option>Carryover Punch Item</option><option>Warranty Claim</option></select></div><div class="field"><label>Owner *</label><input id="mPnOwn" type="text" /></div><div class="field"><label>Due *</label><input id="mPnDate" type="date" /></div><div class="field" style="grid-column:1/-1;"><label>Desc *</label><input id="mPnDesc" type="text" /></div></div>`, [{ label: "Save", primary: true, onClick: () => { pushUndoSnapshot(); state.punchWarranty.push({ id: uid("PNW"), eventId: activeEv.id, recordType: byId("mPnType").value, owner: byId("mPnOwn").value.trim(), dueDate: byId("mPnDate").value, description: byId("mPnDesc").value.trim(), status: "Open" }); saveState({ entity: "PUNCH_WARRANTY", action: "CREATE", details: byId("mPnDesc").value.trim() }); closeModal(); render(); } }]); };
  window.xerosClosePunch = (id) => { const item = state.punchWarranty.find((p) => p.id === id); if (!item) return; pushUndoSnapshot(); item.status = "Verified Closed"; saveState({ entity: "PUNCH_WARRANTY", action: "CLOSE", details: item.description }); render(); };

  /* -------------------- Render Loop & Safe Global Event Wiring -------------------- */
  function render() {
    updateHeaderSelectors();
    if (!getAuthSession()) return;
    const perms = getActivePerms();
    if (!(perms.routes || []).includes(activeRoute)) activeRoute = "overview";
    const root = byId("viewRoot");
    if (!root) return;

    if (activeRoute === "vessels") root.innerHTML = renderVessels();
    else if (activeRoute === "fitment") root.innerHTML = renderFitment();
    else if (activeRoute === "scope") root.innerHTML = renderScope();
    else if (activeRoute === "tenders") root.innerHTML = renderTenders();
    else if (activeRoute === "execution") root.innerHTML = renderExecution();
    else if (activeRoute === "documents") {
      root.innerHTML = global.XerosDocs ? global.XerosDocs.renderDocumentsView() : `<div class="empty-state">Document module unavailable.</div>`;
      if (global.XerosDocs) global.XerosDocs.bindDocumentsView(root);
    } else if (activeRoute === "closeout") root.innerHTML = renderCloseout();
    else if (activeRoute === "connect") root.innerHTML = renderConnect();
    else root.innerHTML = renderOverview();

    if (global.XerosUI && typeof global.XerosUI.upgradeSelects === "function") {
      global.XerosUI.upgradeSelects(root);
    }
  }

  function bindStaticEvents() {
    const wsEl = byId("activeWorkspaceSelect");
    if (wsEl && !wsEl._bound) { wsEl._bound = true; wsEl.addEventListener("change", (e) => reloadWorkspace(e.target.value)); }

    const evEl = byId("activeEventSelect");
    if (evEl && !evEl._bound) { evEl._bound = true; evEl.addEventListener("change", (e) => { activeEventId = e.target.value; render(); }); }

    const roleEl = byId("activeRoleSelect");
    if (roleEl && !roleEl._bound) {
      roleEl._bound = true;
      roleEl.addEventListener("change", (e) => {
        if (global.XerosAuth && typeof global.XerosAuth.switchActiveRole === "function") {
          const res = global.XerosAuth.switchActiveRole(e.target.value);
          if (!res.ok) notify(res.error || "Role switch blocked.", true);
        }
        activeRole = getResolvedSessionRole();
        render();
      });
    }

    const undoEl = byId("undoBtn");
    if (undoEl && !undoEl._bound) { undoEl._bound = true; undoEl.addEventListener("click", undoLast); }

    const qBtn = byId("offlineQueueBtn");
    if (qBtn && !qBtn._bound) { qBtn._bound = true; qBtn.addEventListener("click", openOfflineQueueModal); }

    const mBtn = byId("xerosManualBtn");
    if (mBtn && !mBtn._bound) {
      mBtn._bound = true;
      mBtn.addEventListener("click", () => {
        if (global.XerosDocs && typeof global.XerosDocs.previewHtmlDocument === "function") {
          fetch("manual.html")
            .then((r) => (r.ok ? r.text() : Promise.reject(new Error("Manual not found"))))
            .then((h) => global.XerosDocs.previewHtmlDocument("Operations Manual", h, "Manual.html"))
            .catch(() => {
              const fallback = `<!DOCTYPE html><html><head><meta charset="UTF-8" /><title>Operations Manual</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f1e29;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #b6c4ce;padding:8px;text-align:left;}th{background:#dfe7ed;}</style></head><body><h2>Xeros Docking OS — Operations Manual</h2><table><thead><tr><th>Module</th><th>Purpose</th></tr></thead><tbody><tr><td>Overview</td><td>KPIs, blockers, milestones, and role desk</td></tr><tr><td>Vessels & Shore Yards</td><td>Dimensioned dock chart, vessels, and events</td></tr><tr><td>Yard & Vessel Fitment</td><td>Envelope comparisons and scope cloning</td></tr><tr><td>Vault, Letterhead & Export</td><td>Offline IndexedDB vault, letterhead studio, and exports</td></tr></tbody></table></body></html>`;
              global.XerosDocs.previewHtmlDocument("Operations Manual", fallback, "Manual.html");
            });
        } else {
          window.location.href = "manual.html";
        }
      });
    }

    const gDis = byId("globalBannerDismiss");
    if (gDis && !gDis._bound) { gDis._bound = true; gDis.addEventListener("click", () => { const b = byId("globalBanner"); if (b) b.classList.add("hidden"); }); }

    const mClose = byId("modalCloseBtn");
    if (mClose && !mClose._bound) { mClose._bound = true; mClose.addEventListener("click", closeModal); }

    const mBg = byId("modalBackdrop");
    if (mBg && !mBg._bound) { mBg._bound = true; mBg.addEventListener("click", (e) => { if (e.target === mBg) closeModal(); }); }
  }

  document.addEventListener("click", (e) => {
    const navTarget = e.target.closest("[data-nav]");
    if (navTarget && getAuthSession()) {
      navigate(navTarget.dataset.nav);
    }
  });

  global.XerosApp = {
    getState: () => state,
    getActiveEvent,
    navigate,
    reloadWorkspace,
    openModal,
    closeModal,
    notify,
    showClickWarning,
    openJobWorkspace,
    openOfflineQueueModal,
    setRole: (r) => {
      if (global.XerosAuth && typeof global.XerosAuth.switchActiveRole === "function") global.XerosAuth.switchActiveRole(r);
      activeRole = getResolvedSessionRole();
      render();
    },
    render
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { bindStaticEvents(); if (getAuthSession()) render(); });
  } else {
    bindStaticEvents();
    if (getAuthSession()) render();
  }
})(typeof window !== "undefined" ? window : globalThis);
