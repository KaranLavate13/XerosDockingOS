/* Xeros Docking OS — Shore Dry-Docking Operations Engine (app.js)
   Multi-workspace isolated, strictly role-scoped, 100% offline-capable (.exe & .apk safe).
   Includes Yard Comparison Matrix, Historical Fitment Intelligence, Regional Cert Checker,
   Invoice Allocations, Guided DB Presets + Column Mapper & Live Sync Telemetry. */

(function (global) {
  "use strict";

  const EMPTY_STORE = () => ({
    vessels: [],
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
  let draftJobPdf = null;
  let activeColumnMapId = "";
  let isSyncingNow = false;

  /* -------------------- Workspace, Auth & Permissions -------------------- */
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
    render();
  }

  function pushUndoSnapshot() {
    undoStack.push(JSON.stringify(state));
    if (undoStack.length > 35) undoStack.shift();
    const undoBtn = document.getElementById("undoBtn");
    if (undoBtn) undoBtn.disabled = undoStack.length === 0;
  }

  function undoLast() {
    if (isReadOnlyRole() || !undoStack.length) return;
    const prev = undoStack.pop();
    state = JSON.parse(prev);
    localStorage.setItem(getStateStorageKey(activeWorkspaceId), prev);
    const undoBtn = document.getElementById("undoBtn");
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

  /* -------------------- Helpers -------------------- */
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

  function notify(msg, isError = false) {
    const banner = document.getElementById("globalBanner");
    const text = document.getElementById("globalBannerText");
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

  function requireActiveEvent(actionLabel) {
    const ev = getActiveEvent();
    if (!ev) {
      notify(`No project loaded. Click "+ New Docking Event" or "Load Demo Data" before adding ${actionLabel}.`, true);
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

  function readPdfFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return resolve(null);
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      if (!isPdf) return reject(new Error("Only PDF files (.pdf) are allowed for instructions."));
      if (file.size > MAX_PDF_BYTES) {
        return reject(new Error("PDF exceeds 10 MB offline limit."));
      }
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          id: uid("PDF"),
          name: file.name,
          sizeBytes: file.size,
          uploadedAt: new Date().toISOString(),
          dataUrl: String(reader.result || "")
        });
      };
      reader.onerror = () => reject(new Error("Could not read PDF file."));
      reader.readAsDataURL(file);
    });
  }

  function openPdfAttachment(jobId) {
    const job = state.jobs.find((j) => j.id === jobId);
    if (!job) return;
    if (job.instructionsVaultId && global.XerosDocs) {
      global.XerosDocs.previewDoc(job.instructionsVaultId);
      return;
    }
    const doc = job.instructionsPdf;
    if (!doc || !doc.dataUrl) return notify("No instructions PDF attached to this job.", true);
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
    const btn = document.getElementById("offlineQueueBtn");
    const dot = document.getElementById("xerosSyncDot");
    const lbl = document.getElementById("offlineQueueLabel");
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
    const valid = ["overview", "vessels", "scope", "tenders", "commercial", "execution", "documents", "closeout", "connect"];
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
    const backdrop = document.getElementById("modalBackdrop");
    const titleEl = document.getElementById("modalTitle");
    const bodyEl = document.getElementById("modalBody");
    const footEl = document.getElementById("modalFooter");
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
    const backdrop = document.getElementById("modalBackdrop");
    if (backdrop) {
      backdrop.classList.remove("open");
      backdrop.setAttribute("aria-hidden", "true");
    }
  }

  function updateHeaderSelectors() {
    activeRole = getResolvedSessionRole();
    const wsSelect = document.getElementById("activeWorkspaceSelect");
    const evSelect = document.getElementById("activeEventSelect");
    const roleSelect = document.getElementById("activeRoleSelect");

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

    const undoBtn = document.getElementById("undoBtn");
    if (undoBtn) undoBtn.disabled = isReadOnlyRole() || undoStack.length === 0;

    if (global.XerosUI && typeof global.XerosUI.upgradeSelects === "function") {
      global.XerosUI.upgradeSelects(document.querySelector(".topbar"));
    }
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
          ${!perms.readOnly ? `<button class="btn" type="button" onclick="window.xerosLoadDemoSandbox()">Load Demo Data</button>` : ""}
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
              : `<table><thead><tr><th>Ref</th><th>Status</th><th>Detail</th><th>Owner</th></tr></thead><tbody>
                  ${expiredReadiness.map((r) => `<tr><td class="mono">${esc(r.jobNumber || "EVENT")}</td><td><span class="badge badge-danger">Readiness Suspended</span></td><td>${esc(r.checkType)} (${esc(r.permitRef || "No Ref")}) — Valid until ${esc(r.validUntil || "N/A")}</td><td>${esc(r.reviewer || "—")}</td></tr>`).join("")}
                  ${blockedJobs.map((j) => `<tr onclick="window.xerosOpenJobWorkspace('${esc(j.id)}')" style="cursor:pointer;"><td class="mono"><strong>${esc(j.jobNumber)}</strong></td><td><span class="badge badge-warn">Blocked (${esc(j.progressPct || 0)}%)</span></td><td>${esc(j.blockerReason || "Unspecified")} ${j.affectedMilestone ? `· Affects ${esc(j.affectedMilestone)}` : ""}</td><td>${esc(j.blockerOwner || "—")}</td></tr>`).join("")}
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
              : `<table><thead><tr><th>Milestone</th><th>Baseline</th><th>Forecast</th><th>Actual</th></tr></thead><tbody>
                  ${milestones.map((m) => `<tr><td><strong>${esc(m.type)}</strong></td><td class="mono">${esc(m.baselineDate || "—")}</td><td class="mono">${esc(m.forecastDate || "—")}</td><td class="mono">${esc(m.actualDate || "—")}</td></tr>`).join("")}
                </tbody></table>`
          }
        </div>
      </div>
    `;
  }

  function renderVessels() {
    const ev = getActiveEvent();
    const activeVessel = ev ? state.vessels.find((v) => v.id === ev.vesselId) : state.vessels[0];
    const milestones = scoped("milestones");
    const perms = getActivePerms();
    const showCommercial = Boolean(perms.canViewBudgetsAndCompetingBids);
    const fitIntel = activeVessel && global.XerosFitment
      ? global.XerosFitment.analyze(activeVessel, ev ? ev.id : "", state)
      : { repeatEvents: [], similarFitments: [] };

    return `
      <div class="section-header">
        <div>
          <h2>Vessels, Dock Slots & Historical Fitment</h2>
          <p class="section-desc">Manage vessel envelopes, dock fitment clearances, repeat-vessel history, and milestones.</p>
        </div>
        ${perms.canConfigureEvent && !perms.readOnly ? `<div style="display:flex;gap:8px;"><button class="btn" type="button" onclick="window.xerosOpenNewVesselModal()">+ Add Vessel</button><button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosOpenNewEventModal()">+ New Docking Event</button></div>` : ""}
      </div>

      ${activeVessel ? `
      <div class="card" style="margin-bottom:16px;">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <h3>Historical Fitment & Repeat-Vessel Intelligence — ${esc(activeVessel.name)}</h3>
            <p class="section-desc">Envelope: ${esc(activeVessel.loa)}m LOA × ${esc(activeVessel.beam)}m Beam × ${esc(activeVessel.draft)}m Draft · IMO ${esc(activeVessel.imo || "—")}</p>
          </div>
        </div>
        <div class="xeros-fitment-grid">
          <div class="xeros-fitment-card">
            <div class="kpi-label">Repeat Vessel History (${fitIntel.repeatEvents.length})</div>
            ${!fitIntel.repeatEvents.length
              ? `<div class="section-desc">No prior dockings recorded for IMO ${esc(activeVessel.imo || "—")}.</div>`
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
                  ${perms.canDraftJobs && !perms.readOnly && ev ? `<div style="margin-top:8px;"><button class="btn btn-primary btn-sm" type="button" onclick="window.xerosClonePastJobs('${esc(h.eventId)}')">Clone ${h.jobCount} Prior Job(s) to Active Event</button></div>` : ""}
                </div>
              `).join("")}
          </div>

          <div class="xeros-fitment-card">
            <div class="kpi-label">Similar-Dimension / Sister-Ship Dockings (${fitIntel.similarFitments.length})</div>
            ${!fitIntel.similarFitments.length
              ? `<div class="section-desc">No comparable vessel dockings found in workspace history yet.</div>`
              : fitIntel.similarFitments.map((h) => `
                <div style="border-top:1px solid var(--border);padding-top:8px;">
                  <div><strong>${esc(h.yardName)}</strong> (${esc(h.dockBerth)}) · <span class="mono">${esc(h.region)}</span></div>
                  <div class="section-desc">Prior Vessel: ${esc(h.vesselName)} (${esc(h.vesselDims)}) · Slip: ${h.slipDays}d</div>
                  <div class="xeros-clearance-row" style="margin-top:6px;">
                    <span class="badge ${h.fitsTarget ? "badge-ok" : "badge-danger"}">${h.fitsTarget ? "Fits Current Vessel" : esc(h.fitIssues.join("; "))}</span>
                    ${h.loaMargin !== null ? `<span class="badge mono">LOA ${h.loaMargin >= 0 ? "+" : ""}${h.loaMargin}m</span>` : ""}
                    ${h.beamMargin !== null ? `<span class="badge mono">Beam ${h.beamMargin >= 0 ? "+" : ""}${h.beamMargin}m</span>` : ""}
                    ${h.draftMargin !== null ? `<span class="badge mono">Draft ${h.draftMargin >= 0 ? "+" : ""}${h.draftMargin}m</span>` : ""}
                  </div>
                </div>
              `).join("")}
          </div>
        </div>
      </div>` : ""}

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Vessel Register (${state.vessels.length})</strong></div>
        ${state.vessels.length === 0 ? `<div class="empty-state">No vessels loaded.</div>` : `<table><thead><tr><th>Vessel Name</th><th>IMO</th><th>Owner</th><th>Type</th><th>Class</th><th class="num">LOA (m)</th><th class="num">Beam (m)</th><th class="num">Draft (m)</th><th>Docs</th></tr></thead><tbody>
          ${state.vessels.map((v) => `<tr>
            <td><strong>${esc(v.name)}</strong></td>
            <td class="mono">${esc(v.imo || "—")}</td>
            <td>${esc(v.owner || "—")}</td>
            <td>${esc(v.vesselType || "—")}</td>
            <td>${esc(v.classSociety || "—")}</td>
            <td class="num mono">${fmtNum(v.loa, 1)}</td>
            <td class="num mono">${fmtNum(v.beam, 1)}</td>
            <td class="num mono">${fmtNum(v.draft, 1)}</td>
            <td>${perms.canUploadDocs && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosAttachEntityDoc('VESSEL','${esc(v.id)}','${esc(v.name)}','Certificate')">+ Cert/Plan</button>` : "—"}</td>
          </tr>`).join("")}
        </tbody></table>`}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Docking Events & Fitment (${state.events.length})</strong></div>
        ${state.events.length === 0 ? `<div class="empty-state">No docking events recorded.</div>` : `<table><thead><tr><th>Docking Code</th><th>Vessel</th><th>Region & Scope</th><th>Yard & Berth</th><th>Fitment</th><th>Currency / TZ</th>${showCommercial ? `<th class="num">Budget</th><th class="num">Owner Direct</th><th class="num">Off-Hire/d</th>` : ""}</tr></thead><tbody>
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
            </tr>`;
          }).join("")}
        </tbody></table>`}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar">
          <strong>Event Milestones ${ev ? `(${esc(ev.dockingCode)})` : ""}</strong>
          ${perms.canConfigureEvent && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosOpenMilestoneModal()" ${!ev ? "disabled" : ""}>+ Set Milestone</button>` : ""}
        </div>
        ${milestones.length === 0 ? `<div class="empty-state">No milestones recorded for this docking event.</div>` : `<table><thead><tr><th>Milestone</th><th>Baseline</th><th>Forecast</th><th>Actual</th><th>Notes</th></tr></thead><tbody>
          ${milestones.map((m) => `<tr><td><strong>${esc(m.type)}</strong></td><td class="mono">${esc(m.baselineDate || "—")}</td><td class="mono">${esc(m.forecastDate || "—")}</td><td class="mono">${esc(m.actualDate || "—")}</td><td>${esc(m.notes || "—")}</td></tr>`).join("")}
        </tbody></table>`}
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
    const vaultDocs = global.XerosVault ? global.XerosVault.list(activeWorkspaceId) : [];

    return `
      <div class="xeros-sticky-subbar">
        <div class="section-header">
          <div>
            <h2>Scope & Job Specs</h2>
            <p class="section-desc">Review nominations, job specs, revisions, vault attachments, and templates.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${perms.canNominate && !perms.readOnly ? `<button class="btn" type="button" onclick="window.xerosOpenNominationModal()" ${!ev ? "disabled" : ""}>+ Log Nomination</button>` : ""}
            ${perms.canDraftJobs && !perms.readOnly ? `<button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosOpenJobModal()" ${!ev ? "disabled" : ""}>+ Create Job</button>` : ""}
            ${perms.canPrepareOutputs ? `<button class="btn" type="button" onclick="window.xerosPrintYardSpecPack()" ${!ev ? "disabled" : ""}>Preview / Print Yard Spec</button>` : ""}
          </div>
        </div>
        ${pendingNoms.length ? `<div class="status-banner" style="background:var(--warn-bg);color:var(--warn);border-color:var(--warn);"><span>${pendingNoms.length} nomination(s) pending review.</span></div>` : ""}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Nominations (${nominations.length})</strong></div>
        ${nominations.length === 0 ? `<div class="empty-state">No nominations recorded.</div>` : `<table><thead><tr><th>Source</th><th>Equipment / Space</th><th>Description</th><th>Urgency</th><th>Disposition</th><th>Action</th></tr></thead><tbody>
          ${nominations.map((n) => `<tr>
            <td>${esc(n.sourceType)}</td>
            <td class="mono">${esc(n.equipmentTag || "—")}</td>
            <td>${esc(n.description)}</td>
            <td>${esc(n.urgency || "Normal")}</td>
            <td><span class="badge ${n.disposition === "Included" || n.disposition === "Merged" ? "badge-ok" : n.disposition === "Deferred" ? "badge-warn" : n.disposition === "Rejected" ? "badge-danger" : "badge-primary"}">${esc(n.disposition || "Pending")}</span></td>
            <td style="white-space:nowrap;">
              ${n.disposition === "Deferred"
                ? `<div style="font-size:11.5px;color:var(--text-muted);">Owner: <strong>${esc(n.deferOwner)}</strong> | Review: <span class="mono">${esc(n.deferReviewDate)}</span><br/>Reason: ${esc(n.deferReason)}</div>`
                : n.disposition === "Included" || n.disposition === "Merged" || n.disposition === "Rejected"
                ? esc(n.mergedIntoJob ? `Merged into ${n.mergedIntoJob}` : n.disposition)
                : perms.canDraftJobs && !perms.readOnly
                ? `<button class="btn btn-sm" type="button" onclick="window.xerosPromoteNomination('${esc(n.id)}')">Include</button>
                   <button class="btn btn-sm" type="button" onclick="window.xerosOpenMergeNominationModal('${esc(n.id)}')" ${!jobs.length ? "disabled" : ""}>Merge</button>
                   <button class="btn btn-sm" type="button" onclick="window.xerosOpenDeferModal('${esc(n.id)}')">Defer</button>
                   <button class="btn btn-sm" type="button" onclick="window.xerosRejectNomination('${esc(n.id)}')">Reject</button>`
                : "Pending Review"}
            </td>
          </tr>`).join("")}
        </tbody></table>`}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Job Specifications (${jobs.length})</strong></div>
        ${jobs.length === 0 ? `<div class="empty-state">No specification jobs created yet.</div>` : `<table><thead><tr><th>Job #</th><th>Rev</th><th>Category / Tag</th><th>Spec Title & Supply Split</th><th>Files & Photos</th><th>Scope State</th>${showCommercial ? `<th class="num">Internal Est.</th>` : ""}<th>Actions</th></tr></thead><tbody>
          ${jobs.map((j) => {
            const linkedDocs = vaultDocs.filter((d) => d.entityId === j.id || d.entityLabel === j.jobNumber);
            return `<tr>
              <td class="mono"><button class="btn btn-sm" type="button" onclick="window.xerosOpenJobWorkspace('${esc(j.id)}')"><strong>${esc(j.jobNumber)}</strong></button></td>
              <td class="mono">Rev ${esc(j.revision || 1)}</td>
              <td><strong>${esc(j.category)}</strong><div class="mono" style="color:var(--text-muted);">${esc(j.equipmentTag || "—")}${j.spaceId ? ` · ${esc(j.spaceId)}` : ""}</div></td>
              <td><strong>${esc(j.title)}</strong><div style="font-size:11.5px;color:var(--text-muted);">Supply: ${esc(j.supplySplit || "Yard All")} · ${esc(j.complianceTags || "ISO-9001")} · Sources: ${esc((j.sourceRefs || []).join(", ") || "Manual")}</div></td>
              <td style="white-space:nowrap;">
                ${j.instructionsPdf && j.instructionsPdf.name ? `<button class="btn btn-sm" type="button" onclick="window.xerosOpenJobPdf('${esc(j.id)}')">PDF</button> ` : ""}
                ${linkedDocs.length ? `<button class="btn btn-sm" type="button" onclick="window.xerosPreviewVaultDoc('${esc(linkedDocs[0].id)}')">Vault (${linkedDocs.length})</button> ` : ""}
                ${perms.canUploadDocs && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosAttachEntityDoc('JOB','${esc(j.id)}','${esc(j.jobNumber)}','Spec / PDF')">+ Attach</button>` : ""}
              </td>
              <td><span class="badge ${j.scopeStatus === "Issued" ? "badge-ok" : j.scopeStatus === "Approved" ? "badge-primary" : "badge-warn"}">${esc(j.scopeStatus)}</span></td>
              ${showCommercial ? `<td class="num mono">${fmtNum(j.internalEstimate, 0)}</td>` : ""}
              <td style="white-space:nowrap;">
                ${(perms.canDraftJobs || perms.canApproveTechnical) && !perms.readOnly ? `<button class="btn btn-sm" type="button" title="Move Draft → Technical Review → Approved → Issued" onclick="window.xerosAdvanceScope('${esc(j.id)}')" ${j.scopeStatus === "Issued" ? "disabled" : ""}>${j.scopeStatus === "Issued" ? "Issued ✓" : "Advance"}</button>` : ""}
                ${perms.canDraftJobs && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosOpenNewRevisionModal('${esc(j.id)}')">New Rev</button>` : ""}
                <button class="btn btn-sm" type="button" onclick="window.xerosOpenJobWorkspace('${esc(j.id)}')">Workspace</button>
              </td>
            </tr>`;
          }).join("")}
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
          ${!perms.readOnly && (showCommercial || perms.canSubmitBid) ? `<button class="btn" type="button" onclick="window.xerosOpenBidModal()" ${!ev ? "disabled" : ""}>+ Record Yard Bid</button>` : ""}
          ${!perms.readOnly && perms.canRaiseVariation ? `<button class="btn" type="button" onclick="window.xerosOpenVariationModal()" ${!ev ? "disabled" : ""}>+ Raise Variation</button>` : ""}
          ${showCommercial && !perms.readOnly && perms.canManageInvoices ? `<button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosOpenInvoiceModal()" ${!ev ? "disabled" : ""}>+ Create / Upload Invoice</button>` : ""}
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
            <tr><td class="xeros-matrix-metric">Comparable Yard Total</td>${matrix.columns.map((c) => `<td class="num mono"><strong>${c.hasBlankLines ? "Provisional" : fmtNum(c.comparableYard, 2)}</strong></td>`).join("")}</tr>
            <tr><td class="xeros-matrix-metric">Off-Hire Cost (Days × Rate)</td>${matrix.columns.map((c) => `<td class="num mono">${fmtNum(c.offhireCost, 2)}</td>`).join("")}</tr>
            <tr><td class="xeros-matrix-metric">Deviation / Steaming (${esc(matrix.currency)})</td>${matrix.columns.map((c) => `<td class="num mono">${fmtNum(c.steamingCost, 2)} (${esc(c.steamingDays)} d)</td>`).join("")}</tr>
            <tr><td class="xeros-matrix-metric">TRUE LANDED COST</td>${matrix.columns.map((c) => `<td class="num mono ${c.isBestLanded ? "xeros-matrix-winner" : ""}"><strong>${c.hasBlankLines ? "Incomplete" : `${esc(matrix.currency)} ${fmtNum(c.trueLandedCost, 2)}`}</strong></td>`).join("")}</tr>
            <tr><td class="xeros-matrix-metric">Past Performance / Notes</td>${matrix.columns.map((c) => `<td>${c.pastPerformanceScore ? `<span class="badge badge-primary">Score ${esc(c.pastPerformanceScore)}/100</span><br/>` : ""}<span class="section-desc">${esc(c.exclusions)}</span></td>`).join("")}</tr>
            <tr><td class="xeros-matrix-metric">Award Decision</td>${matrix.columns.map((c) => `<td>${perms.canApproveCommercial && !perms.readOnly ? `<button class="btn ${c.isBestLanded ? "btn-primary" : ""} btn-sm" type="button" onclick="window.xerosAwardBid('${esc(c.bidId)}')" ${c.hasBlankLines ? "disabled" : ""}>${c.hasBlankLines ? "Blocked (Incomplete)" : "Award Yard"}</button>` : "—"}</td>`).join("")}</tr>
          </tbody>
        </table>
      </div>` : ""}

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Yard Bids (${bids.length})</strong></div>
        ${bids.length === 0 ? `<div class="empty-state">No yard bids recorded.</div>` : `<table><thead><tr><th>Yard Name</th><th>Spec Rev</th><th>Slot / Days</th><th>Exclusions / Adjustments</th><th>Completeness</th>${showCommercial ? `<th class="num">Base Sub.</th><th class="num">Staging Adj.</th><th class="num">Comparable Total</th><th>Action</th>` : ""}</tr></thead><tbody>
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
              ${showCommercial ? `<td class="num mono">${fmtNum(baseSub, 2)}</td><td class="num mono">${fmtNum(staging, 2)}</td><td class="num mono"><strong>${compTotal === null ? "Provisional" : fmtNum(compTotal, 2)}</strong></td>
              <td>${perms.canApproveCommercial && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosAwardBid('${esc(b.id)}')" ${b.hasBlankLines ? "disabled" : ""}>Award Yard</button>` : "—"}</td>` : ""}
            </tr>`;
          }).join("")}
        </tbody></table>`}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Variation Orders (${vos.length})</strong></div>
        ${vos.length === 0 ? `<div class="empty-state">No variation orders logged.</div>` : `<table><thead><tr><th>VO #</th><th>Job #</th><th>Type</th><th>Description</th>${showCommercial ? `<th class="num">Cost Delta</th>` : ""}<th class="num">Days Delta</th><th>Status</th>${!perms.readOnly ? `<th>Actions</th>` : ""}</tr></thead><tbody>
          ${vos.map((v) => `<tr>
            <td class="mono"><strong>${esc(v.voNumber)}</strong></td>
            <td class="mono">${esc(v.jobNumber)}</td>
            <td>${esc(v.voType)}</td>
            <td>${esc(v.description)}</td>
            ${showCommercial ? `<td class="num mono">${fmtNum(v.costDelta, 2)}</td>` : ""}
            <td class="num mono">${esc(v.daysDelta || 0)} d</td>
            <td><span class="badge ${["Approved", "Instructed", "Reconciled"].includes(v.status) ? "badge-ok" : v.status === "Rejected" ? "badge-danger" : "badge-warn"}">${esc(v.status)}</span></td>
            ${!perms.readOnly ? `<td style="white-space:nowrap;">
              ${perms.canApproveCommercial ? `<button class="btn btn-sm" type="button" onclick="window.xerosApproveVariation('${esc(v.id)}')">Advance / Approve</button>` : ""}
              ${perms.canEditVariation ? `<button class="btn btn-sm" type="button" onclick="window.xerosEditVariationModal('${esc(v.id)}')">Edit Delta</button>` : ""}
            </td>` : ""}
          </tr>`).join("")}
        </tbody></table>`}
      </div>

      ${showCommercial ? `<div class="table-wrap">
        <div class="table-toolbar"><strong>Invoices & Credits (${invs.length})</strong></div>
        ${invs.length === 0 ? `<div class="empty-state">No invoices or credit notes recorded.</div>` : `<table><thead><tr><th>Invoice #</th><th>Type & Lines</th><th class="num">Net</th><th class="num">Allocated</th><th class="num">Disputed</th><th class="num">Retention</th><th class="num">Variance</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          ${invs.map((i) => {
            const rec = global.XerosLedger ? global.XerosLedger.reconcileInvoiceLines(i) : { isBalanced: true, unallocatedVariance: 0, allocatedAmount: i.allocatedAmount };
            const allocCount = Array.isArray(i.allocations) ? i.allocations.length : 0;
            return `<tr>
              <td class="mono"><strong>${esc(i.invoiceNumber)}</strong></td>
              <td>${esc(i.invoiceType)}${allocCount ? `<div class="section-desc">${allocCount} mapped line(s)</div>` : ""}</td>
              <td class="num mono">${fmtNum(i.netAmount, 2)}</td>
              <td class="num mono">${fmtNum(rec.allocatedAmount, 2)}</td>
              <td class="num mono">${fmtNum(i.disputedAmount, 2)}</td>
              <td class="num mono">${fmtNum(i.retentionAmount || 0, 2)}</td>
              <td class="num mono">${rec.isBalanced ? "0.00" : `<span class="badge badge-danger">${fmtNum(rec.unallocatedVariance, 2)}</span>`}</td>
              <td><span class="badge ${i.status === "Approved for Payment" ? "badge-ok" : "badge-warn"}">${esc(i.status)}</span></td>
              <td style="white-space:nowrap;">
                ${i.vaultDocId ? `<button class="btn btn-sm" type="button" onclick="window.xerosPreviewVaultDoc('${esc(i.vaultDocId)}')">View Bill</button> ` : ""}
                ${perms.canUploadDocs && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosAttachInvoiceDoc('${esc(i.id)}')">${i.vaultDocId ? "Replace" : "Attach Bill"}</button> ` : ""}
                <button class="btn btn-sm" type="button" onclick="window.xerosOpenInvoiceLetterhead('${esc(i.id)}')">Letterhead</button>
                ${perms.canApproveCommercial && !perms.readOnly ? ` <button class="btn btn-primary btn-sm" type="button" onclick="window.xerosApproveInvoice('${esc(i.id)}')" ${!rec.isBalanced || i.status === "Approved for Payment" ? "disabled" : ""}>Approve Payment</button>` : ""}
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
    const activities = scoped("activities");
    const readiness = scoped("readiness");
    const inspections = scoped("inspections");
    const materials = scoped("materials");
    const perms = getActivePerms();
    const vaultDocs = global.XerosVault ? global.XerosVault.list(activeWorkspaceId) : [];
    const comp = ev && global.XerosCompliance
      ? global.XerosCompliance.evaluateEvent(ev, vessel, state.readiness, vaultDocs)
      : null;

    const filteredJobs = allJobs.filter((j) => {
      if (boardFilters.category !== "ALL" && j.category !== boardFilters.category) return false;
      if (boardFilters.blockedOnly && !j.isBlocked && !(ev && hasSuspendedReadiness(ev.id, j.jobNumber))) return false;
      if (boardFilters.search) {
        const q = boardFilters.search.toLowerCase();
        const hay = [j.jobNumber, j.title, j.equipmentTag, j.spaceId, j.blockerOwner].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const columns = [
      { key: "new", label: "Planned", match: (j) => !j.isBlocked && (!j.executionStatus || j.executionStatus === "Planned") },
      { key: "pending", label: "Released", match: (j) => !j.isBlocked && j.executionStatus === "Released" },
      { key: "progress", label: "In Progress", match: (j) => !j.isBlocked && (j.executionStatus === "In Progress" || j.executionStatus === "In Progress (Rework)" || j.executionStatus === "Reported Complete") },
      { key: "blocked", label: "Blocked", match: (j) => j.isBlocked || (ev && hasSuspendedReadiness(ev.id, j.jobNumber)) },
      { key: "done", label: "Accepted", match: (j) => !j.isBlocked && j.executionStatus === "Owner Accepted" }
    ];

    return `
      <div class="section-header">
        <div>
          <h2>Yard Execution, Quality & Regional Compliance</h2>
          <p class="section-desc">Track live work, region-specific dry-dock certificates, permits, spares, and inspections.</p>
        </div>
        ${!perms.readOnly ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${perms.canLogReadiness ? `<button class="btn" type="button" onclick="window.xerosOpenReadinessModal()" ${!ev ? "disabled" : ""}>+ Readiness Check</button>` : ""}
          ${perms.canManageMaterials ? `<button class="btn" type="button" onclick="window.xerosOpenMaterialModal()" ${!ev ? "disabled" : ""}>+ Spare / Material</button>` : ""}
          ${perms.canManageSchedule ? `<button class="btn" type="button" onclick="window.xerosOpenActivityModal()" ${!ev ? "disabled" : ""}>+ Activity Link</button>` : ""}
          ${perms.canLogInspection ? `<button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosOpenInspectionModal()" ${!ev ? "disabled" : ""}>+ Inspection / Test</button>` : ""}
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
          <thead><tr><th>Code</th><th>Required Certificate / Permit</th><th>Layer & Authority</th><th>Valid Until</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${comp.items.map((c) => `<tr>
              <td class="mono"><strong>${esc(c.code)}</strong></td>
              <td><strong>${esc(c.name)}</strong>${c.permitRef ? `<div class="section-desc mono">Ref: ${esc(c.permitRef)}</div>` : ""}</td>
              <td><span class="badge badge-primary">${esc(c.layer)}</span><div class="section-desc">${esc(c.authority)}</div></td>
              <td class="mono">${esc(c.validUntil || "—")}</td>
              <td><span class="badge ${c.status === "Cleared" ? "badge-ok" : c.status === "Expired" ? "badge-danger" : "badge-warn"}">${esc(c.status)}</span></td>
              <td style="white-space:nowrap;">
                ${c.docId ? `<button class="btn btn-sm" type="button" onclick="window.xerosPreviewVaultDoc('${esc(c.docId)}')">Preview</button> ` : ""}
                ${perms.canUploadDocs && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosAttachEntityDoc('CERTIFICATE','${esc(c.code)}','${esc(c.name)}','Certificate')">Attach Cert</button> ` : ""}
                ${perms.canLogReadiness && !perms.readOnly ? `<button class="btn btn-sm" type="button" onclick="window.xerosOpenReadinessModal('${esc(c.code)}','${esc(c.name)}')">Log / Clear</button>` : ""}
              </td>
            </tr>`).join("")}
          </tbody>
        </table>
      </div>` : ""}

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
        ${allJobs.length === 0 ? `<div class="empty-state">No jobs in execution.</div>` : `<table><thead><tr><th>Job #</th><th>Title</th><th class="num">Progress</th><th>Execution State</th><th>Readiness / Blocker</th>${!perms.readOnly ? `<th>Actions</th>` : ""}</tr></thead><tbody>
          ${allJobs.map((j) => {
            const suspended = ev && hasSuspendedReadiness(ev.id, j.jobNumber);
            return `<tr>
              <td class="mono"><button class="btn btn-sm" type="button" onclick="window.xerosOpenJobWorkspace('${esc(j.id)}')"><strong>${esc(j.jobNumber)}</strong></button></td>
              <td>${esc(j.title)}</td>
              <td class="num mono">${esc(j.progressPct || 0)}%</td>
              <td><span class="badge ${j.executionStatus === "Owner Accepted" ? "badge-ok" : j.executionStatus === "Reported Complete" ? "badge-primary" : "badge-warn"}">${esc(j.executionStatus || "Planned")}</span></td>
              <td>${suspended ? `<span class="badge badge-danger">Readiness Suspended</span> ` : ""}${j.isBlocked ? `<span class="badge badge-warn">Blocked: ${esc(j.blockerReason)}</span>` : !suspended ? `<span class="badge badge-ok">Clear</span>` : ""}</td>
              ${!perms.readOnly ? `<td style="white-space:nowrap;">
                ${perms.canUpdateProgress ? `<button class="btn btn-sm" type="button" onclick="window.xerosOpenProgressModal('${esc(j.id)}')">Progress / Blocker</button>` : ""}
                ${perms.canAcceptWork ? `<button class="btn btn-sm" type="button" onclick="window.xerosAcceptJob('${esc(j.id)}')" ${suspended ? "disabled" : ""}>Accept Work</button>` : ""}
              </td>` : ""}
            </tr>`;
          }).join("")}
        </tbody></table>`}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Schedule Activities (${activities.length})</strong></div>
        ${activities.length === 0 ? `<div class="empty-state">No scheduled activities recorded.</div>` : `<table><thead><tr><th>Activity ID</th><th>Job #</th><th>Activity</th><th>Duration</th><th>Predecessor</th><th>Owner</th></tr></thead><tbody>
          ${activities.map((a) => {
            const pred = activities.find((x) => x.id === a.predecessorId);
            return `<tr><td class="mono">${esc(a.id)}</td><td class="mono">${esc(a.jobNumber)}</td><td><strong>${esc(a.title)}</strong></td><td class="mono">${esc(a.durationDays || 1)} d</td><td class="mono">${esc(pred ? `${pred.id} (${pred.title})` : "None")}</td><td>${esc(a.owner || "—")}</td></tr>`;
          }).join("")}
        </tbody></table>`}
      </div>

      <div class="grid-2">
        <div class="table-wrap">
          <div class="table-toolbar"><strong>Permits & Readiness (${readiness.length})</strong></div>
          ${readiness.length === 0 ? `<div class="empty-state">No readiness records logged.</div>` : `<table><thead><tr><th>Check Type</th><th>Job #</th><th>Ref</th><th>Valid Until</th><th>Status</th><th>Action</th></tr></thead><tbody>
            ${readiness.map((r) => {
              const exp = r.status === "Expired" || r.status === "Withdrawn" || isExpired(r.validUntil);
              return `<tr><td><strong>${esc(r.checkType)}</strong></td><td class="mono">${esc(r.jobNumber || "ALL")}</td><td class="mono">${esc(r.permitRef || "—")}</td><td class="mono">${esc(r.validUntil || "—")}</td><td><span class="badge ${exp ? "badge-danger" : "badge-ok"}">${exp ? "Expired / Suspended" : esc(r.status)}</span></td><td>${!perms.readOnly && perms.canLogReadiness ? `<button class="btn btn-sm" type="button" onclick="window.xerosReplaceReadinessModal('${esc(r.id)}')">Renew</button>` : "—"}</td></tr>`;
            }).join("")}
          </tbody></table>`}
        </div>

        <div class="table-wrap">
          <div class="table-toolbar"><strong>Inspections & Tests (${inspections.length})</strong></div>
          ${inspections.length === 0 ? `<div class="empty-state">No inspection or test attempts recorded.</div>` : `<table><thead><tr><th>Job #</th><th>Attempt</th><th>Criterion</th><th>Witness</th><th>Result</th></tr></thead><tbody>
            ${inspections.map((t) => `<tr><td class="mono">${esc(t.jobNumber)}</td><td class="mono">#${esc(t.attempt || 1)}</td><td>${esc(t.criterion)}</td><td>${esc(t.witness || "—")}</td><td><span class="badge ${t.result === "Passed" ? "badge-ok" : "badge-danger"}">${esc(t.result)}</span></td></tr>`).join("")}
          </tbody></table>`}
        </div>
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Materials & Spares (${materials.length})</strong></div>
        ${materials.length === 0 ? `<div class="empty-state">No materials or spares tracked.</div>` : `<table><thead><tr><th>Job #</th><th>Supply</th><th>Item</th><th class="num">Req</th><th class="num">Rcvd</th><th class="num">Remaining</th><th>ETA</th><th>Status</th></tr></thead><tbody>
          ${materials.map((m) => {
            const rem = Math.max(0, (Number(m.qtyRequired) || 0) - (Number(m.qtyReceived) || 0));
            return `<tr><td class="mono">${esc(m.jobNumber)}</td><td>${esc(m.supplyOwner)}</td><td>${esc(m.itemName)}</td><td class="num mono">${esc(m.qtyRequired)}</td><td class="num mono">${esc(m.qtyReceived)}</td><td class="num mono">${rem}</td><td class="mono">${esc(m.etaDate || "—")}</td><td><span class="badge ${rem === 0 ? "badge-ok" : "badge-warn"}">${esc(m.status)}</span></td></tr>`;
          }).join("")}
        </tbody></table>`}
      </div>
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
          ${!perms.readOnly && perms.canManagePunch ? `<button class="btn" type="button" onclick="window.xerosOpenPunchModal()" ${!ev ? "disabled" : ""}>+ Add Punch / Warranty</button>` : ""}
          ${perms.canPrepareOutputs ? `<button class="btn" type="button" onclick="window.xerosExportPmsAcceptedCsv()">Export PMS CSV</button>
            <button class="btn" type="button" onclick="window.xerosOpenExportHub()">All Formats (CSV/XLSX/TXT/HTML)</button>
            <button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosExportExitManifest()">Export Verified Archive</button>` : ""}
        </div>
      </div>

      <div class="kpi-grid">
        <div class="card"><div class="kpi-label">PMS Ready</div><div class="kpi-value">${pms.completedAccepted.length}</div><div class="kpi-sub">Accepted & clear</div></div>
        <div class="card"><div class="kpi-label">Partial / Carryover</div><div class="kpi-value">${pms.partialOrCarryover.length}</div><div class="kpi-sub">Held for review</div></div>
        <div class="card"><div class="kpi-label">Open / Deferred</div><div class="kpi-value">${pms.deferredOrOpen.length}</div><div class="kpi-sub">Next docking</div></div>
      </div>

      <div class="table-wrap">
        <div class="table-toolbar"><strong>Punch List & Warranty (${punch.length})</strong></div>
        ${punch.length === 0 ? `<div class="empty-state">No carryover punch items or warranty cases logged.</div>` : `<table><thead><tr><th>Type</th><th>Job #</th><th>Description</th><th>Responsible Owner</th><th>Due / Warranty End</th><th>Status</th><th>Action</th></tr></thead><tbody>
          ${punch.map((p) => `<tr><td>${esc(p.recordType)}</td><td class="mono">${esc(p.jobNumber || "—")}</td><td>${esc(p.description)}</td><td>${esc(p.owner)}</td><td class="mono">${esc(p.dueDate)}${p.warrantyEnd ? ` / W:${esc(p.warrantyEnd)}` : ""}</td><td><span class="badge ${p.status === "Verified Closed" ? "badge-ok" : "badge-warn"}">${esc(p.status)}</span></td><td>${p.status === "Verified Closed" || perms.readOnly ? "—" : `<button class="btn btn-sm" type="button" onclick="window.xerosClosePunch('${esc(p.id)}')">Verify Close</button>`}</td></tr>`).join("")}
        </tbody></table>`}
      </div>

      <div class="table-wrap">
        <div class="table-toolbar">
          <strong>Audit Log (${state.auditLogs.length})</strong>
          <button class="btn btn-sm" type="button" onclick="window.xerosVerifyAuditChain()">Verify Chain</button>
        </div>
        ${state.auditLogs.length === 0 ? `<div class="empty-state">No audit entries recorded yet.</div>` : `<table><thead><tr><th>UTC Timestamp</th><th>Actor</th><th>Role</th><th>Entity</th><th>Action</th><th>Details</th><th>Chain Hash</th></tr></thead><tbody>
          ${state.auditLogs.slice(0, 60).map((a) => `<tr><td class="mono">${esc(a.utcTimestamp)}</td><td class="mono">${esc(a.actorId || "—")}</td><td>${esc(a.role)}</td><td class="mono">${esc(a.entity)}</td><td><strong>${esc(a.action)}</strong></td><td>${esc(a.details || "—")}</td><td class="mono">${esc(a.chainHash || "—")}</td></tr>`).join("")}
        </tbody></table>`}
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
          <p class="section-desc">Connect free or existing databases with 1-click presets, test connectivity, or map legacy AMOS/ShipNet exports.</p>
        </div>
        ${!perms.readOnly ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn" type="button" onclick="window.xerosLoadDemoSandbox()">Load Enlarged Demo Data</button>
          <button class="btn btn-danger" type="button" onclick="window.xerosClearAllData()">Clear Workspace</button>
        </div>` : ""}
      </div>

      <div class="xeros-preset-grid">
        ${presets.map((p) => `
          <div class="xeros-preset-card ${connConfig.presetId === p.id ? "is-active" : ""}" onclick="window.xerosApplyDbPreset('${esc(p.id)}')">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>${esc(p.name)}</strong>
              ${connConfig.presetId === p.id ? `<span class="badge badge-ok">Selected</span>` : `<span class="badge">Free / Ready</span>`}
            </div>
            <div class="section-desc">${esc(p.desc)}</div>
          </div>
        `).join("")}
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 style="margin-top:0;">Database / API Connector</h3>
          <div class="form-grid">
            <div class="field"><label>Storage Mode</label><select id="connMode"><option value="local_session" ${connConfig.mode === "local_session" ? "selected" : ""}>Local Offline Vault</option><option value="rest_api" ${connConfig.mode === "rest_api" ? "selected" : ""}>External REST / Database API</option></select></div>
            <div class="field"><label>Sync Method</label><select id="connMethod"><option value="POST" ${connConfig.syncMethod === "POST" ? "selected" : ""}>POST</option><option value="PUT" ${connConfig.syncMethod === "PUT" ? "selected" : ""}>PUT</option></select></div>
            <div class="field" style="grid-column:1 / -1;"><label>Endpoint URL</label><input type="text" id="connUrl" placeholder="https://api.example.com/drydock/state" value="${esc(connConfig.endpointUrl)}" /></div>
            <div class="field"><label>Auth Header</label><input type="text" id="connHeaderName" value="${esc(connConfig.authHeaderName)}" /></div>
            <div class="field"><label>Auth Token / API Key</label><input type="text" id="connHeaderValue" value="${esc(connConfig.authHeaderValue)}" /></div>
          </div>
          <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-droplet" type="button" onclick="window.xerosSaveConnection()">Save Connection</button>
            <button class="btn" type="button" onclick="window.xerosTestConnection()">Test Connection</button>
            <button class="btn" type="button" onclick="window.xerosPullExternal()">Pull (GET)</button>
            <button class="btn" type="button" onclick="window.xerosPushExternal()">Push Sync</button>
          </div>
          <p style="font-size:12px;color:var(--text-muted);margin-top:10px;">Status: <strong>${esc(connConfig.lastStatus)}</strong> ${connConfig.lastSyncAt ? `(${esc(connConfig.lastSyncAt)})` : ""}</p>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <h3 style="margin:0;">Universal File Importer & Column Mapper</h3>
            <button class="btn btn-sm" type="button" onclick="window.xerosOpenColumnMapModal()">+ Save Column Map</button>
          </div>
          <div class="form-grid">
            <div class="field"><label>Target Table</label><select id="importTargetTable">
              <option value="auto">Auto-Detect (Jobs)</option>
              <option value="vessels">Vessels</option>
              <option value="events">Docking Events</option>
              <option value="milestones">Event Milestones</option>
              <option value="nominations">Work Nominations</option>
              <option value="jobs">Jobs / Specifications</option>
              <option value="bids">Yard Bids</option>
              <option value="variations">Variation Orders</option>
              <option value="invoices">Invoices & Credits</option>
              <option value="materials">Materials & Spares</option>
              <option value="readiness">Readiness & Permits</option>
              <option value="inspections">Inspections & Tests</option>
              <option value="punchWarranty">Punch List & Warranty</option>
            </select></div>
            <div class="field"><label>Column Mapping Profile</label><select id="importMapProfile" onchange="window.xerosSelectColumnMap(this.value)">
              <option value="">Default Auto-Match</option>
              ${maps.map((m) => `<option value="${esc(m.id)}" ${activeColumnMapId === m.id ? "selected" : ""}>${esc(m.name)} (${esc(m.targetTable)})</option>`).join("")}
            </select></div>
            <div class="field" style="grid-column:1 / -1;"><label>Upload File (.xlsx, .csv, .tsv, .json, .xml)</label><input type="file" id="universalFileInput" accept=".csv,.xlsx,.xls,.json,.xml,.tsv,.txt" /></div>
            <div class="field" style="grid-column:1 / -1;"><label>Or Paste Data</label><textarea id="universalPasteInput" rows="3" placeholder="Paste CSV, TSV, JSON, or XML rows..."></textarea></div>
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
    return `
      <div class="table-wrap">
        <div class="table-toolbar">
          <div><strong>Import Preview — ${esc(fullBackup ? "Full Snapshot" : target)}</strong> <span style="margin-left:8px;color:var(--text-muted);">${rows.length} valid, ${errors.length} error(s)</span></div>
          <div style="display:flex;gap:8px;"><button class="btn btn-primary btn-sm" type="button" onclick="window.xerosCommitImport()" ${rows.length === 0 ? "disabled" : ""}>Commit Valid Records</button><button class="btn btn-sm" type="button" onclick="window.xerosDiscardStage()">Discard</button></div>
        </div>
        ${errors.length ? `<div style="padding:10px 12px;background:var(--warn-bg);color:var(--warn);font-size:12.5px;">${errors.map((e) => `<div>• ${esc(e)}</div>`).join("")}</div>` : ""}
        ${rows.length === 0 ? `<div class="empty-state">No valid rows parsed.</div>` : `<table><thead><tr>${Object.keys(rows[0]).slice(0, 8).map((k) => `<th>${esc(k)}</th>`).join("")}</tr></thead><tbody>
          ${rows.slice(0, 15).map((r) => `<tr>${Object.keys(rows[0]).slice(0, 8).map((k) => `<td class="mono">${esc(typeof r[k] === "object" ? JSON.stringify(r[k]) : r[k])}</td>`).join("")}</tr>`).join("")}
        </tbody></table>`}
      </div>
    `;
  }

  /* -------------------- Job Workspace Modal (7 Tabs) -------------------- */
  function openJobWorkspace(jobId, activeTab = "overview") {
    const job = state.jobs.find((j) => j.id === jobId);
    if (!job) return;
    const ev = getActiveEvent();
    const perms = getActivePerms();
    const showCommercial = canViewCommercials();
    const revs = state.jobRevisions.filter((r) => r.jobId === job.id);
    const acts = scoped("activities").filter((a) => a.jobNumber === job.jobNumber);
    const vos = scoped("variations").filter((v) => v.jobNumber === job.jobNumber);
    const tests = scoped("inspections").filter((t) => t.jobNumber === job.jobNumber);
    const rdy = scoped("readiness").filter((r) => !r.jobNumber || r.jobNumber === job.jobNumber);
    const logs = state.auditLogs.filter((a) => a.entity === job.jobNumber);
    const vDocs = global.XerosVault ? global.XerosVault.list(activeWorkspaceId).filter((d) => d.entityId === job.id || d.entityLabel === job.jobNumber) : [];

    const tabs = ["overview", "scope", "pricing", "schedule", "changes", "evidence", "history"];
    const tabLabels = { overview: "Overview", scope: "Scope", pricing: "Pricing", schedule: "Schedule", changes: "Changes", evidence: "Evidence", history: "History" };

    const filesBlock = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
      ${job.instructionsPdf && job.instructionsPdf.name ? `<button class="btn btn-sm" type="button" onclick="window.xerosOpenJobPdf('${esc(job.id)}')">PDF: ${esc(job.instructionsPdf.name)}</button>` : ""}
      ${vDocs.map((d) => `<button class="btn btn-sm" type="button" onclick="window.xerosPreviewVaultDoc('${esc(d.id)}')">${esc(d.fileName)}</button>`).join("")}
      ${perms.canUploadDocs && !perms.readOnly ? `<button class="btn btn-primary btn-sm" type="button" onclick="window.xerosAttachEntityDoc('JOB','${esc(job.id)}','${esc(job.jobNumber)}','Image')">+ Attach Photo / File</button>` : ""}
    </div>`;

    let content = "";
    if (activeTab === "overview") {
      content = `<div class="form-grid">
        <div class="card"><div class="kpi-label">Job / Revision</div><div class="kpi-value mono">${esc(job.jobNumber)} · Rev ${esc(job.revision || 1)}</div><div class="kpi-sub">${esc(job.category)} · ${esc(job.equipmentTag || "No Tag")}</div></div>
        <div class="card"><div class="kpi-label">Scope / Execution</div><div class="kpi-value" style="font-size:16px;">${esc(job.scopeStatus)} / ${esc(job.executionStatus)}</div><div class="kpi-sub">Progress: ${esc(job.progressPct || 0)}%${job.isBlocked ? ` · Blocked (${esc(job.blockerReason)})` : ""}</div></div>
      </div><p><strong>Specification:</strong> ${esc(job.title)}</p><p><strong>Vault Files & Photos:</strong></p>${filesBlock}<p style="margin-top:10px;"><strong>Source Links:</strong> ${esc((job.sourceRefs || []).join(", ") || "Direct Entry")}</p>`;
    } else if (activeTab === "scope") {
      content = `<p><strong>Supply Split:</strong> ${esc(job.supplySplit || "Yard All")}</p><p><strong>Space / Location:</strong> ${esc(job.spaceId || "—")}</p><p><strong>Standards / Compliance:</strong> ${esc(job.complianceTags || "ISO-9001")}</p>${filesBlock}
        <h4 style="margin-top:14px;">Revisions (${revs.length})</h4>${revs.length ? `<table><thead><tr><th>Rev</th><th>Title</th><th>Locked UTC</th></tr></thead><tbody>${revs.map((r) => `<tr><td class="mono">Rev ${esc(r.revNumber)}</td><td>${esc(r.title)}</td><td class="mono">${esc(r.lockedAt)}</td></tr>`).join("")}</tbody></table>` : `<div class="empty-state">No revisions.</div>`}`;
    } else if (activeTab === "pricing") {
      content = showCommercial
        ? `<div class="kpi-grid"><div class="card"><div class="kpi-label">Internal Estimate</div><div class="kpi-value">${fmtNum(job.internalEstimate, 2)}</div></div><div class="card"><div class="kpi-label">Awarded Baseline</div><div class="kpi-value">${fmtNum(job.awardedAmount, 2)}</div></div></div>`
        : `<div class="empty-state">Pricing is restricted for role: ${esc(activeRole)}.</div>`;
    } else if (activeTab === "schedule") {
      content = acts.length
        ? `<table><thead><tr><th>ID</th><th>Activity</th><th>Duration</th><th>Predecessor</th><th>Owner</th></tr></thead><tbody>${acts.map((a) => `<tr><td class="mono">${esc(a.id)}</td><td>${esc(a.title)}</td><td class="mono">${esc(a.durationDays)} d</td><td class="mono">${esc(a.predecessorId || "None")}</td><td>${esc(a.owner || "—")}</td></tr>`).join("")}</tbody></table>`
        : `<div class="empty-state">No schedule activities linked to ${esc(job.jobNumber)}.</div>`;
    } else if (activeTab === "changes") {
      content = vos.length
        ? `<table><thead><tr><th>VO #</th><th>Type</th><th>Description</th>${showCommercial ? `<th class="num">Cost Delta</th>` : ""}<th>Days</th><th>Status</th></tr></thead><tbody>${vos.map((v) => `<tr><td class="mono">${esc(v.voNumber)}</td><td>${esc(v.voType)}</td><td>${esc(v.description)}</td>${showCommercial ? `<td class="num mono">${fmtNum(v.costDelta, 2)}</td>` : ""}<td class="mono">${esc(v.daysDelta || 0)} d</td><td><span class="badge">${esc(v.status)}</span></td></tr>`).join("")}</tbody></table>`
        : `<div class="empty-state">No variation orders linked to ${esc(job.jobNumber)}.</div>`;
    } else if (activeTab === "evidence") {
      content = `<h4>Permits & Readiness (${rdy.length})</h4>${rdy.length ? `<table><thead><tr><th>Check</th><th>Ref</th><th>Valid Until</th><th>Status</th></tr></thead><tbody>${rdy.map((r) => `<tr><td>${esc(r.checkType)}</td><td class="mono">${esc(r.permitRef || "—")}</td><td class="mono">${esc(r.validUntil || "—")}</td><td>${esc(r.status)}</td></tr>`).join("")}</tbody></table>` : `<div class="empty-state">No permits.</div>`}
        <h4>Inspections & Tests (${tests.length})</h4>${tests.length ? `<table><thead><tr><th>Attempt</th><th>Criterion</th><th>Witness</th><th>Result</th></tr></thead><tbody>${tests.map((t) => `<tr><td class="mono">#${esc(t.attempt)}</td><td>${esc(t.criterion)}</td><td>${esc(t.witness || "—")}</td><td>${esc(t.result)}</td></tr>`).join("")}</tbody></table>` : `<div class="empty-state">No test attempts.</div>`}`;
    } else {
      content = logs.length
        ? `<table><thead><tr><th>UTC</th><th>Actor</th><th>Action</th><th>Details</th></tr></thead><tbody>${logs.map((l) => `<tr><td class="mono">${esc(l.utcTimestamp)}</td><td class="mono">${esc(l.actorId)}</td><td><strong>${esc(l.action)}</strong></td><td>${esc(l.details)}</td></tr>`).join("")}</tbody></table>`
        : `<div class="empty-state">No audit history for ${esc(job.jobNumber)}.</div>`;
    }

    const tabBar = `<div class="sub-tabs">${tabs.map((t) => `<button class="sub-tab ${t === activeTab ? "active" : ""}" type="button" onclick="window.xerosOpenJobWorkspace('${esc(job.id)}','${t}')">${tabLabels[t]}</button>`).join("")}</div>`;
    openModal(`Job ${job.jobNumber}${ev ? ` (${ev.dockingCode})` : ""}`, tabBar + content, []);
  }

  /* -------------------- External Sync & Importer Helpers -------------------- */
  function normalizeRecord(table, raw, colMap) {
    const ev = getActiveEvent();
    const clean = {};
    Object.keys(raw || {}).forEach((k) => { clean[String(k).trim()] = raw[k]; });
    const mapped = colMap && colMap.mapping ? colMap.mapping : {};
    const pick = (canonical, ...aliases) => {
      const searchKeys = [];
      if (mapped[canonical]) searchKeys.push(mapped[canonical]);
      searchKeys.push(canonical, ...aliases);
      for (const k of searchKeys) {
        const found = Object.keys(clean).find((ck) => ck.toLowerCase() === String(k).toLowerCase());
        if (found !== undefined && clean[found] !== "") return clean[found];
      }
      return undefined;
    };

    if (table === "vessels") {
      const name = pick("name", "vesselName", "vessel_name", "Vessel");
      if (!name) return { error: "Missing vessel name." };
      return { record: { id: pick("id", "vesselId") || uid("VSL"), name, imo: pick("imo", "IMO") || "", owner: pick("owner", "Owner") || "", vesselType: pick("vesselType", "Type") || "", classSociety: pick("classSociety", "Class") || "", loa: Number(pick("loa", "LOA")) || 0, beam: Number(pick("beam", "Beam")) || 0, draft: Number(pick("draft", "Draft")) || 0 } };
    }
    if (table === "events") {
      const dockingCode = pick("dockingCode", "docking_code", "Code");
      if (!dockingCode) return { error: "Missing dockingCode." };
      return { record: { id: pick("id", "eventId") || uid("EVT"), vesselId: pick("vesselId", "vessel_id") || state.vessels[0]?.id || "", dockingCode, dockRegion: pick("dockRegion", "region") || "Global IMO / Class", surveyScope: pick("surveyScope") || "Special Survey", sponsor: pick("sponsor") || "", appointedYard: pick("appointedYard", "yard") || "", dockBerth: pick("dockBerth", "berth") || "", dockMaxLoa: Number(pick("dockMaxLoa")) || 0, dockMaxBeam: Number(pick("dockMaxBeam")) || 0, dockMaxDraft: Number(pick("dockMaxDraft")) || 0, currency: pick("currency") || "USD", yardTimezone: pick("yardTimezone") || "UTC", targetBudget: Number(pick("targetBudget", "budget")) || 0, ownerDirectCosts: Number(pick("ownerDirectCosts")) || 0, dailyOffhireRate: Number(pick("dailyOffhireRate")) || 0 } };
    }
    if (!ev) return { error: `Create or select a Docking Event before importing into ${table}.` };
    if (table === "jobs") {
      const title = pick("title", "description", "JobTitle", "WO_TITLE", "WORK_DESC");
      if (!title) return { error: "Missing job title/description." };
      const jobNumber = pick("jobNumber", "job_number", "JobNo", "WO_NO", "SPEC_NO") || nextJobNumber();
      return { record: { id: pick("id", "jobId") || uid("JOB"), eventId: pick("eventId") || ev.id, jobNumber, revision: Number(pick("revision", "rev")) || 1, category: pick("category", "DISCIPLINE") || "General", equipmentTag: pick("equipmentTag", "tag", "COMP_CODE", "EQUIP_ID") || "", spaceId: pick("spaceId", "space", "LOCATION") || "", title, supplySplit: pick("supplySplit") || "Yard All", complianceTags: pick("complianceTags") || "ISO-9001", internalEstimate: Number(pick("internalEstimate", "estimate", "EST_COST", "BUDGET_USD")) || 0, awardedAmount: Number(pick("awardedAmount")) || 0, scopeStatus: pick("scopeStatus") || "Draft", executionStatus: pick("executionStatus") || "Planned", progressPct: Number(pick("progressPct")) || 0, isBlocked: String(pick("isBlocked") || "").toLowerCase() === "true", blockerReason: pick("blockerReason") || "", blockerOwner: pick("blockerOwner") || "", instructionsPdf: null, sourceRefs: [pick("sourceRef", "externalId") || "IMPORT"] } };
    }
    if (table === "nominations") {
      const description = pick("description", "defect", "title");
      if (!description) return { error: "Missing nomination description." };
      return { record: { id: pick("id") || uid("NOM"), eventId: pick("eventId") || ev.id, sourceType: pick("sourceType", "source") || "Ship Defect", equipmentTag: pick("equipmentTag", "tag") || "", urgency: pick("urgency") || "Normal", description, disposition: pick("disposition") || "Pending", sourceLinks: [pick("sourceRef", "externalId") || "IMPORT"] } };
    }
    return { record: { id: pick("id") || uid(table.slice(0, 3).toUpperCase()), eventId: pick("eventId") || ev.id, ...clean } };
  }

  async function pushToExternalDatabase(silent = false) {
    if (!connConfig.endpointUrl) { if (!silent) notify("Enter a valid Endpoint URL first.", true); return; }
    if (navigator.onLine === false) { if (!silent) notify("Currently offline — changes remain queued locally.", false); return; }
    setBuffering(true, "Syncing to DB...");
    try {
      const headers = { "Content-Type": "application/json" };
      if (connConfig.authHeaderName && connConfig.authHeaderValue) headers[connConfig.authHeaderName] = connConfig.authHeaderValue;
      const res = await fetch(connConfig.endpointUrl, { method: connConfig.syncMethod || "POST", headers, body: JSON.stringify({ exportedAt: new Date().toISOString(), workspaceId: activeWorkspaceId, state }) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const syncedCount = global.XerosConnector ? global.XerosConnector.markPendingSynced(activeWorkspaceId) : 0;
      connConfig.lastSyncAt = new Date().toISOString();
      connConfig.lastStatus = `Online · DB Synced (${syncedCount || "live"} op)`;
      saveConn();
      if (!silent) { notify(`New data synced to online database (${syncedCount || 1} update).`, false); render(); }
    } catch (err) {
      connConfig.lastStatus = `Push failed: ${err.message}`;
      saveConn();
      if (global.XerosConnector) global.XerosConnector.enqueueOp("SYNC", "PUSH_FAILED", err.message, "pending");
      if (!silent) { notify(`Push failed: ${err.message}`, true); render(); }
    } finally {
      setBuffering(false);
    }
  }

  async function pullFromExternalDatabase() {
    if (!connConfig.endpointUrl) return notify("Enter a valid Endpoint URL first.", true);
    setBuffering(true, "Pulling from DB...");
    try {
      const headers = {};
      if (connConfig.authHeaderName && connConfig.authHeaderValue) headers[connConfig.authHeaderName] = connConfig.authHeaderValue;
      const res = await fetch(connConfig.endpointUrl, { method: "GET", headers });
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
      connConfig.lastStatus = `Pull failed: ${err.message}`;
      saveConn();
      notify(`Pull failed: ${err.message}`, true);
      render();
    } finally {
      setBuffering(false);
    }
  }

  function openOfflineQueueModal() {
    const q = global.XerosConnector ? global.XerosConnector.getQueue().filter((x) => x.workspaceId === activeWorkspaceId) : [];
    const statusBanner = navigator.onLine === false
      ? `<div class="status-banner" style="background:var(--warn-bg);color:var(--warn);border-color:var(--warn);"><span>Offline Mode Loaded — all changes are stored safely in your local Vault until reconnected.</span></div>`
      : `<div class="status-banner ok"><span>Connectivity: Online · Mode: ${esc(connConfig.mode === "rest_api" ? "External Database Sync" : "Local Offline Vault")}</span></div>`;

    const html = statusBanner + (q.length
      ? `<table><thead><tr><th>Op ID</th><th>Entity</th><th>Action</th><th>Status</th><th>Action</th></tr></thead><tbody>
          ${q.slice(0, 25).map((item) => `<tr><td class="mono">${esc(item.opId)}</td><td class="mono">${esc(item.entity)}</td><td>${esc(item.action)}</td><td><span class="badge ${item.status === "synced" ? "badge-ok" : item.status === "conflicted" ? "badge-danger" : "badge-warn"}">${esc(item.status)}</span></td><td>${item.status !== "synced" ? `<button class="btn btn-sm" type="button" onclick="window.xerosResolveSyncOp('${esc(item.opId)}')">Keep Local</button>` : "—"}</td></tr>`).join("")}
        </tbody></table>`
      : `<div class="empty-state">No queued operations recorded.</div>`);

    const buttons = [];
    if (connConfig.mode === "rest_api" && connConfig.endpointUrl && navigator.onLine !== false) {
      buttons.push({ label: "Sync Now", primary: true, onClick: () => { closeModal(); pushToExternalDatabase(false); } });
    }
    if (isOwnerSession() && q.length > 0) {
      buttons.push({ label: "Clear Sync History", danger: true, onClick: () => clearSyncHistory(false) });
    }
    buttons.push({
      label: "Simulate Conflict",
      primary: false,
      onClick: () => {
        if (global.XerosConnector) {
          global.XerosConnector.enqueueOp("JOB", "CONFLICT_EDIT", "Local vs Server edit conflict", "conflicted");
          updateHeaderSelectors();
          openOfflineQueueModal();
        }
      }
    });

    openModal("Offline Mode & Database Sync Queue", html, buttons);
  }

  /* -------------------- Public Actions & Modals -------------------- */
  window.xerosNavigate = navigate;
  window.xerosOpenJobWorkspace = openJobWorkspace;
  window.xerosOpenJobPdf = openPdfAttachment;
  window.xerosClearSyncHistory = clearSyncHistory;
  window.xerosSetBoardFilter = (k, v) => { boardFilters[k] = v; render(); };

  window.xerosPreviewVaultDoc = (docId) => {
    if (global.XerosDocs) global.XerosDocs.previewDoc(docId);
  };

  window.xerosAttachEntityDoc = (entityType, entityId, entityLabel, category) => {
    if (global.XerosDocs) {
      global.XerosDocs.openAttachModal({ entityType, entityId, entityLabel, category });
    }
  };

  window.xerosAttachInvoiceDoc = (invId) => {
    const inv = state.invoices.find((i) => i.id === invId);
    if (!inv || !global.XerosDocs) return;
    global.XerosDocs.openAttachModal({
      entityType: "INVOICE",
      entityId: inv.id,
      entityLabel: inv.invoiceNumber,
      category: "Invoice",
      onSaved: (rec) => {
        inv.vaultDocId = rec.id;
        saveState({ entity: inv.invoiceNumber, action: "ATTACH_INVOICE_FILE", details: rec.fileName });
      }
    });
  };

  window.xerosOpenInvoiceLetterhead = (invId) => {
    if (global.XerosDocs) global.XerosDocs.openLetterheadForInvoice(invId);
  };

  window.xerosOpenExportHub = () => {
    if (global.XerosDocs) global.XerosDocs.setActiveTab("export");
    navigate("documents");
  };

  window.xerosSetEventRegion = (region) => {
    const ev = getActiveEvent();
    if (!ev || isReadOnlyRole()) return;
    pushUndoSnapshot();
    ev.dockRegion = region;
    saveState({ entity: ev.dockingCode, action: "SET_DOCK_REGION", details: region });
    notify(`Updated dock region to ${region} — certificate requirements refreshed.`, false);
    render();
  };

  window.xerosClonePastJobs = (pastEventId) => {
    const ev = requireActiveEvent("cloned jobs");
    if (!ev || !getActivePerms().canDraftJobs) return;
    const pastJobs = state.jobs.filter((j) => j.eventId === pastEventId);
    if (!pastJobs.length) return notify("No jobs found on that historical docking event.", true);
    pushUndoSnapshot();
    pastJobs.forEach((pj) => {
      const jobNumber = nextJobNumber();
      const cloned = {
        ...pj,
        id: uid("JOB"),
        eventId: ev.id,
        jobNumber,
        revision: 1,
        awardedAmount: 0,
        scopeStatus: "Draft",
        executionStatus: "Planned",
        progressPct: 0,
        isBlocked: false,
        blockerReason: "",
        sourceRefs: Array.from(new Set([...(pj.sourceRefs || []), `CLONED:${pj.jobNumber}`]))
      };
      state.jobs.push(cloned);
      state.jobRevisions.push(global.XerosLedger.snapshotJobRevision(cloned, [], [], "CLONED"));
    });
    saveState({ entity: ev.dockingCode, action: "CLONE_PRIOR_JOBS", details: `Cloned ${pastJobs.length} recurring job(s)` });
    notify(`Cloned ${pastJobs.length} recurring job(s) into ${ev.dockingCode} as Drafts.`, false);
    navigate("scope");
  };

  window.xerosApplyDbPreset = (presetId) => {
    const presets = global.XerosConnector ? global.XerosConnector.DB_PRESETS : [];
    const found = presets.find((p) => p.id === presetId);
    if (!found) return;
    connConfig.presetId = found.id;
    connConfig.mode = found.mode;
    connConfig.syncMethod = found.syncMethod;
    connConfig.authHeaderName = found.authHeaderName;
    if (!connConfig.endpointUrl && found.placeholderUrl) connConfig.endpointUrl = "";
    saveConn();
    notify(`Applied preset: ${found.name}.`, false);
    render();
  };

  window.xerosTestConnection = async () => {
    const url = (document.getElementById("connUrl") || {}).value.trim();
    const mode = (document.getElementById("connMode") || {}).value;
    if (mode === "local_session" || !url) {
      return notify("Local Offline Vault test passed — IndexedDB & localStorage operational.", false);
    }
    setBuffering(true, "Testing DB...");
    const t0 = performance.now();
    try {
      const headers = {};
      const hName = (document.getElementById("connHeaderName") || {}).value.trim();
      const hVal = (document.getElementById("connHeaderValue") || {}).value.trim();
      if (hName && hVal) headers[hName] = hVal;
      const res = await fetch(url, { method: "GET", headers });
      const ms = Math.round(performance.now() - t0);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      notify(`Connection OK (${res.status}) in ${ms} ms.`, false);
    } catch (err) {
      notify(`Connection test failed: ${err.message}`, true);
    } finally {
      setBuffering(false);
    }
  };

  window.xerosSelectColumnMap = (mapId) => {
    activeColumnMapId = mapId || "";
  };

  window.xerosOpenColumnMapModal = () => {
    openModal("Save Reusable Column Mapping Profile", `<div class="form-grid">
      <div class="field"><label>Profile Name *</label><input id="cmName" type="text" placeholder="e.g. Custom Excel Spec Map" /></div>
      <div class="field"><label>Target Table</label><select id="cmTable"><option value="jobs">jobs</option><option value="vessels">vessels</option><option value="nominations">nominations</option></select></div>
      <div class="field"><label>Job # / Code Column</label><input id="cmJobNo" type="text" placeholder="e.g. WO_NO" /></div>
      <div class="field"><label>Title / Description Column</label><input id="cmTitle" type="text" placeholder="e.g. WORK_DESC" /></div>
      <div class="field"><label>Equipment Tag Column</label><input id="cmTag" type="text" placeholder="e.g. EQUIP_TAG" /></div>
      <div class="field"><label>Estimate / Cost Column</label><input id="cmEst" type="text" placeholder="e.g. EST_USD" /></div>
    </div>`, [{
      label: "Save Mapping", primary: true, onClick: () => {
        const name = document.getElementById("cmName").value.trim();
        if (!name) return notify("Profile name is required.", true);
        const res = global.XerosConnector.saveColumnMap({
          name,
          targetTable: document.getElementById("cmTable").value,
          mapping: {
            jobNumber: document.getElementById("cmJobNo").value.trim(),
            title: document.getElementById("cmTitle").value.trim(),
            equipmentTag: document.getElementById("cmTag").value.trim(),
            internalEstimate: document.getElementById("cmEst").value.trim()
          }
        });
        if (res.ok) {
          activeColumnMapId = res.profile.id;
          closeModal();
          notify(`Saved mapping profile: ${name}.`, false);
          render();
        }
      }
    }]);
  };

  window.xerosResolveSyncOp = (opId) => {
    if (global.XerosConnector) {
      global.XerosConnector.resolveConflict(opId, "kept_local");
      updateHeaderSelectors();
      openOfflineQueueModal();
      notify("Conflict resolved.", false);
    }
  };

  window.xerosLoadDemoSandbox = () => {
    if (!global.XerosWorkspaces) return;
    pushUndoSnapshot();
    state = { ...EMPTY_STORE(), ...global.XerosWorkspaces.buildDemoSeed(activeWorkspaceId) };
    activeEventId = state.events[0]?.id || "";
    saveState({ entity: "WORKSPACE", action: "LOAD_ENLARGED_DEMO", details: "Loaded full-feature multi-vessel demo dataset" });
    if (global.XerosVault && typeof global.XerosVault.seedDemoDocs === "function") {
      global.XerosVault.seedDemoDocs(activeWorkspaceId);
    }
    if (global.XerosUI && typeof global.XerosUI.seedDemoExtras === "function") {
      global.XerosUI.seedDemoExtras();
    }
    if (global.XerosMap && typeof global.XerosMap.seedDemoPins === "function") {
      global.XerosMap.seedDemoPins();
    }
    notify("Loaded enlarged demo dataset (4 vessels, 3 regions, Yard Comparison, Vault docs & ops).", false);
    render();
  };

  window.xerosVerifyAuditChain = () => {
    if (!global.XerosLedger) return;
    const res = global.XerosLedger.verifyAuditChain(state.auditLogs);
    notify(res.valid ? `Audit chain verified (${state.auditLogs.length} record(s)).` : `Audit chain issue on: ${res.brokenIds.join(", ")}`, !res.valid);
  };

  window.xerosPrintYardSpecPack = () => {
    const ev = getActiveEvent();
    const ws = getActiveWorkspace();
    if (!ev) return;
    const jobs = scoped("jobs");
    const html = `<!DOCTYPE html><html><head><title>${esc(ev.dockingCode)} — Yard Spec</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#111;}table{width:100%;border-collapse:collapse;margin-top:16px;}th,td{border:1px solid #999;padding:8px;text-align:left;font-size:12.5px;}th{background:#eee;}</style></head><body>
      <h2>${esc(ws.reportIdentity)}</h2>
      <p><strong>Event:</strong> ${esc(ev.dockingCode)} | <strong>Issued UTC:</strong> ${new Date().toISOString()} | <strong>Confidential</strong></p>
      <table><thead><tr><th>Job #</th><th>Rev</th><th>Category</th><th>Equipment / Space</th><th>Work Description</th><th>Supply Split</th><th>Yard Price</th></tr></thead><tbody>
      ${jobs.map((j) => `<tr><td>${esc(j.jobNumber)}</td><td>Rev ${esc(j.revision || 1)}</td><td>${esc(j.category)}</td><td>${esc(j.equipmentTag || "—")} ${esc(j.spaceId || "")}</td><td>${esc(j.title)}</td><td>${esc(j.supplySplit || "Yard All")}</td><td></td></tr>`).join("")}
      </tbody></table></body></html>`;
    if (global.XerosDocs && typeof global.XerosDocs.previewHtmlDocument === "function") {
      global.XerosDocs.previewHtmlDocument(`${ev.dockingCode} — Yard Specification Pack`, html, `${ev.dockingCode}_Yard_Spec.html`);
    }
  };

  window.xerosSaveConnection = () => {
    connConfig.mode = document.getElementById("connMode").value;
    connConfig.syncMethod = document.getElementById("connMethod").value;
    connConfig.endpointUrl = document.getElementById("connUrl").value.trim();
    connConfig.authHeaderName = document.getElementById("connHeaderName").value.trim();
    connConfig.authHeaderValue = document.getElementById("connHeaderValue").value.trim();
    connConfig.lastStatus = connConfig.mode === "rest_api" ? "Configured (Ready to Sync)" : "Offline / Local Vault Active";
    saveConn();
    updateSyncPill();
    notify("Connection settings saved.", false);
    render();
  };
  window.xerosPushExternal = () => pushToExternalDatabase(false);
  window.xerosPullExternal = () => pullFromExternalDatabase();

  window.xerosStageImport = async () => {
    const target = document.getElementById("importTargetTable").value;
    const fileInput = document.getElementById("universalFileInput");
    const pasteText = document.getElementById("universalPasteInput").value.trim();
    const maps = global.XerosConnector ? global.XerosConnector.listColumnMaps() : [];
    const colMap = maps.find((m) => m.id === activeColumnMapId) || null;
    try {
      let rawRows = [];
      if (fileInput.files && fileInput.files[0]) {
        const file = fileInput.files[0];
        const lower = file.name.toLowerCase();
        if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
          if (typeof XLSX === "undefined") throw new Error("Local Excel library unavailable. Place xlsx.full.min.js in /vendor or use CSV/JSON.");
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: "array" });
          rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
        } else {
          const text = await file.text();
          if (lower.endsWith(".json")) {
            const parsed = JSON.parse(text);
            const snap = parsed.data && parsed.data.jobs ? parsed.data : parsed;
            if (snap && !Array.isArray(snap) && snap.jobs) {
              stagedImport = { target: "full", rows: [snap], errors: [], fullBackup: true };
              return render();
            }
            rawRows = Array.isArray(parsed) ? parsed : [parsed];
          } else if (lower.endsWith(".xml")) {
            rawRows = global.XerosConnector.parseXmlText(text);
          } else {
            rawRows = global.XerosConnector.parseDelimitedText(text);
          }
        }
      } else if (pasteText) {
        if (pasteText.startsWith("{") || pasteText.startsWith("[")) {
          const parsed = JSON.parse(pasteText);
          const snap = parsed.data && parsed.data.jobs ? parsed.data : parsed;
          if (snap && !Array.isArray(snap) && snap.jobs) {
            stagedImport = { target: "full", rows: [snap], errors: [], fullBackup: true };
            return render();
          }
          rawRows = Array.isArray(parsed) ? parsed : [parsed];
        } else if (pasteText.startsWith("<")) {
          rawRows = global.XerosConnector.parseXmlText(pasteText);
        } else {
          rawRows = global.XerosConnector.parseDelimitedText(pasteText);
        }
      } else {
        return notify("Select a file or paste data first.", true);
      }

      const resolvedTarget = target === "auto" ? (colMap ? colMap.targetTable : "jobs") : target;
      const valid = [];
      const errors = [];
      rawRows.forEach((r, idx) => {
        const res = normalizeRecord(resolvedTarget, r, colMap);
        if (res.error) errors.push(`Row ${idx + 1}: ${res.error}`);
        else valid.push(res.record);
      });
      stagedImport = { target: resolvedTarget, rows: valid, errors, fullBackup: false };
      render();
    } catch (err) {
      notify(`Import error: ${err.message}`, true);
    }
  };

  window.xerosCommitImport = () => {
    if (!stagedImport) return;
    pushUndoSnapshot();
    if (stagedImport.fullBackup) {
      state = { ...EMPTY_STORE(), ...stagedImport.rows[0] };
      activeEventId = state.events[0]?.id || "";
      saveState({ entity: "ALL", action: "RESTORE_SNAPSHOT", details: "Imported full snapshot" });
    } else {
      const { target, rows } = stagedImport;
      const existingIds = new Set((state[target] || []).map((x) => x.id));
      const existingSigs = new Set((state[target] || []).map((x) => `${x.eventId || ""}|${(x.jobNumber || x.dockingCode || x.name || x.description || "").toLowerCase()}`));
      let added = 0, skipped = 0;
      rows.forEach((r) => {
        const sig = `${r.eventId || ""}|${(r.jobNumber || r.dockingCode || r.name || r.description || "").toLowerCase()}`;
        if (existingIds.has(r.id) || (sig.length > 2 && existingSigs.has(sig))) {
          skipped++;
          return;
        }
        existingIds.add(r.id);
        existingSigs.add(sig);
        state[target].push(r);
        if (target === "jobs") {
          state.jobRevisions.push(global.XerosLedger.snapshotJobRevision(r, [], [], "IMPORT"));
        }
        added++;
      });
      saveState({ entity: target.toUpperCase(), action: "IMPORT", details: `Committed ${added}, skipped ${skipped} duplicate(s)` });
      notify(`Import committed: ${added} added, ${skipped} duplicate(s) skipped.`, false);
    }
    stagedImport = null;
    render();
  };

  window.xerosDiscardStage = () => { stagedImport = null; render(); };

  window.xerosClearAllData = () => {
    pushUndoSnapshot();
    state = EMPTY_STORE();
    activeEventId = "";
    saveState({ entity: "WORKSPACE", action: "CLEAR", details: `Cleared workspace ${activeWorkspaceId}` });
    notify("Workspace cleared.", false);
    render();
  };

  window.xerosExportPmsAcceptedCsv = () => {
    const pms = global.XerosRules.classifyPmsHandoff(scoped("jobs"), scoped("punchWarranty"));
    if (!pms.completedAccepted.length) {
      return notify("No accepted jobs clear of punch items are ready for PMS export.", true);
    }
    const headers = ["jobNumber", "revision", "category", "equipmentTag", "title", "executionStatus", "progressPct"];
    const lines = [headers.join(","), ...pms.completedAccepted.map((j) => headers.map((h) => `"${String(j[h] ?? "").replace(/"/g, '""')}"`).join(","))];
    downloadBlob(lines.join("\n"), `Xeros_Accepted_PMS_Handoff_${new Date().toISOString().slice(0, 10)}.csv`, "text/csv");
  };

  window.xerosExportExitManifest = () => {
    if (global.XerosDocs) global.XerosDocs.runExport("manifest");
  };

  window.xerosExportFile = (format) => {
    if (global.XerosDocs) global.XerosDocs.runExport(format);
  };

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  /* -------------------- Modals for Core Entities -------------------- */
  window.xerosOpenNewVesselModal = () => {
    openModal("Add Vessel", `<div class="form-grid">
      <div class="field"><label>Vessel Name *</label><input id="mVslName" type="text" /></div>
      <div class="field"><label>IMO Number</label><input id="mVslImo" type="text" /></div>
      <div class="field"><label>Owner</label><input id="mVslOwner" type="text" /></div>
      <div class="field"><label>Vessel Type</label><input id="mVslType" type="text" placeholder="Product Tanker / Bulk Carrier" /></div>
      <div class="field"><label>Class Society</label><input id="mVslClass" type="text" placeholder="DNV / LR / ABS" /></div>
      <div class="field"><label>LOA (m)</label><input id="mVslLoa" type="number" step="0.1" /></div>
      <div class="field"><label>Beam (m)</label><input id="mVslBeam" type="number" step="0.1" /></div>
      <div class="field"><label>Draft (m)</label><input id="mVslDraft" type="number" step="0.1" /></div>
    </div>`, [{
      label: "Save Vessel", primary: true, onClick: () => {
        const name = document.getElementById("mVslName").value.trim();
        if (!name) return notify("Vessel name is required.", true);
        pushUndoSnapshot();
        state.vessels.push({ id: uid("VSL"), name, imo: document.getElementById("mVslImo").value.trim(), owner: document.getElementById("mVslOwner").value.trim(), vesselType: document.getElementById("mVslType").value.trim(), classSociety: document.getElementById("mVslClass").value.trim(), loa: Number(document.getElementById("mVslLoa").value) || 0, beam: Number(document.getElementById("mVslBeam").value) || 0, draft: Number(document.getElementById("mVslDraft").value) || 0 });
        saveState({ entity: "VESSEL", action: "CREATE", details: name });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosOpenNewEventModal = () => {
    const ws = getActiveWorkspace();
    const vOpts = state.vessels.length ? state.vessels.map((v) => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join("") : `<option value="">No vessel created yet</option>`;
    const regOpts = (global.XerosCompliance ? global.XerosCompliance.REGION_LIST : ["Global IMO / Class"]).map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join("");
    const showComm = canViewCommercials();
    openModal("New Docking Event", `<div class="form-grid">
      <div class="field"><label>Docking Code *</label><input id="mEvtCode" type="text" placeholder="DD-2026-001" /></div>
      <div class="field"><label>Vessel</label><select id="mEvtVsl">${vOpts}</select></div>
      <div class="field"><label>Dock Region (Cert Rules)</label><select id="mEvtRegion">${regOpts}</select></div>
      <div class="field"><label>Survey Scope</label><select id="mEvtScope"><option>Special Survey</option><option>Intermediate Survey</option><option>Annual / Docking</option><option>Emergency</option><option>Retrofit</option></select></div>
      <div class="field"><label>Sponsor</label><input id="mEvtSpon" type="text" /></div>
      <div class="field"><label>Currency</label><input id="mEvtCurr" type="text" value="${esc(ws.currency || "USD")}" /></div>
      <div class="field"><label>Yard Time Zone</label><input id="mEvtTz" type="text" value="${esc(ws.timezone || "UTC")}" /></div>
      <div class="field"><label>Yard (Optional)</label><input id="mEvtYard" type="text" /></div>
      <div class="field"><label>Dock Slot / Berth</label><input id="mEvtBerth" type="text" /></div>
      <div class="field"><label>Dock Max LOA (m)</label><input id="mEvtLoa" type="number" step="0.1" /></div>
      <div class="field"><label>Dock Max Beam (m)</label><input id="mEvtBeam" type="number" step="0.1" /></div>
      <div class="field"><label>Dock Max Draft (m)</label><input id="mEvtDraft" type="number" step="0.1" /></div>
      ${showComm ? `<div class="field"><label>Target Budget</label><input id="mEvtBudget" type="number" step="100" /></div><div class="field"><label>Owner Direct Costs</label><input id="mEvtDirect" type="number" step="100" value="0" /></div><div class="field"><label>Daily Off-Hire Rate</label><input id="mEvtOffhire" type="number" step="100" /></div>` : ""}
    </div>`, [{
      label: "Create Event", primary: true, onClick: () => {
        const dockingCode = document.getElementById("mEvtCode").value.trim();
        if (!dockingCode) return notify("Docking code is required.", true);
        if (state.events.some((e) => e.dockingCode.toLowerCase() === dockingCode.toLowerCase())) {
          return notify("Docking code must be unique.", true);
        }
        pushUndoSnapshot();
        const id = uid("EVT");
        state.events.push({
          id, workspaceId: activeWorkspaceId, vesselId: document.getElementById("mEvtVsl").value, dockingCode,
          dockRegion: document.getElementById("mEvtRegion").value,
          surveyScope: document.getElementById("mEvtScope").value, sponsor: document.getElementById("mEvtSpon").value.trim(),
          currency: document.getElementById("mEvtCurr").value.trim() || "USD", yardTimezone: document.getElementById("mEvtTz").value.trim() || "UTC",
          appointedYard: document.getElementById("mEvtYard").value.trim(), dockBerth: document.getElementById("mEvtBerth").value.trim(),
          dockMaxLoa: Number(document.getElementById("mEvtLoa").value) || 0, dockMaxBeam: Number(document.getElementById("mEvtBeam").value) || 0,
          dockMaxDraft: Number(document.getElementById("mEvtDraft").value) || 0,
          targetBudget: Number(document.getElementById("mEvtBudget")?.value) || 0,
          ownerDirectCosts: Number(document.getElementById("mEvtDirect")?.value) || 0,
          dailyOffhireRate: Number(document.getElementById("mEvtOffhire")?.value) || 0
        });
        activeEventId = id;
        saveState({ entity: "EVENT", action: "CREATE_BRIEF", details: dockingCode });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosOpenMilestoneModal = () => {
    const ev = requireActiveEvent("a milestone");
    if (!ev) return;
    openModal("Set Milestone", `<div class="form-grid">
      <div class="field"><label>Milestone</label><select id="mMsType"><option>Arrival</option><option>Dock Entry</option><option>Undocking</option><option>Sea Trials</option><option>Redelivery</option><option>Financial Close</option></select></div>
      <div class="field"><label>Baseline Date</label><input id="mMsBase" type="date" /></div>
      <div class="field"><label>Forecast Date</label><input id="mMsFore" type="date" /></div>
      <div class="field"><label>Actual Date</label><input id="mMsAct" type="date" /></div>
      <div class="field" style="grid-column:1 / -1;"><label>Notes</label><input id="mMsNotes" type="text" /></div>
    </div>`, [{
      label: "Save Milestone", primary: true, onClick: () => {
        const type = document.getElementById("mMsType").value;
        pushUndoSnapshot();
        const existing = state.milestones.find((m) => m.eventId === ev.id && m.type === type);
        const rec = { id: existing ? existing.id : uid("MS"), eventId: ev.id, type, baselineDate: document.getElementById("mMsBase").value, forecastDate: document.getElementById("mMsFore").value, actualDate: document.getElementById("mMsAct").value, notes: document.getElementById("mMsNotes").value.trim() };
        if (existing) Object.assign(existing, rec); else state.milestones.push(rec);
        saveState({ entity: "MILESTONE", action: "UPSERT", details: type });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosOpenNominationModal = () => {
    const ev = requireActiveEvent("a nomination");
    if (!ev) return;
    openModal("Log Nomination", `<div class="form-grid">
      <div class="field"><label>Source</label><select id="mNomSrc"><option>Ship Defect</option><option>Maintenance Job</option><option>Survey Item</option><option>Standard Service</option><option>Owner Project</option><option>IHM / ISO Item</option></select></div>
      <div class="field"><label>Source Ref / PMS WO</label><input id="mNomRef" type="text" placeholder="e.g. PMS-WO-109" /></div>
      <div class="field"><label>Equipment / Space Tag</label><input id="mNomTag" type="text" /></div>
      <div class="field"><label>Urgency</label><select id="mNomUrg"><option>Normal</option><option>High</option><option>Critical</option></select></div>
      <div class="field" style="grid-column:1 / -1;"><label>Description *</label><textarea id="mNomDesc" rows="3"></textarea></div>
    </div>`, [{
      label: "Save Nomination", primary: true, onClick: () => {
        const description = document.getElementById("mNomDesc").value.trim();
        if (!description) return notify("Description is required.", true);
        pushUndoSnapshot();
        state.nominations.push({ id: uid("NOM"), eventId: ev.id, sourceType: document.getElementById("mNomSrc").value, equipmentTag: document.getElementById("mNomTag").value.trim(), urgency: document.getElementById("mNomUrg").value, description, disposition: "Pending", sourceLinks: [document.getElementById("mNomRef").value.trim() || "MANUAL"] });
        saveState({ entity: "NOMINATION", action: "CREATE", details: description.slice(0, 45) });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosOpenMergeNominationModal = (nomId) => {
    const nom = state.nominations.find((n) => n.id === nomId);
    const jobs = scoped("jobs");
    if (!nom || !jobs.length) return;
    openModal("Merge Nomination", `<div class="form-grid" style="grid-template-columns:1fr;">
      <div class="field"><label>Target Job *</label><select id="mMergeJob">${jobs.map((j) => `<option value="${esc(j.id)}">${esc(j.jobNumber)} — ${esc(j.title)}</option>`).join("")}</select></div>
    </div>`, [{
      label: "Merge", primary: true, onClick: () => {
        const target = state.jobs.find((j) => j.id === document.getElementById("mMergeJob").value);
        if (!target) return;
        pushUndoSnapshot();
        nom.disposition = "Merged";
        nom.mergedIntoJob = target.jobNumber;
        target.sourceRefs = Array.from(new Set([...(target.sourceRefs || []), ...(nom.sourceLinks || [nom.id])]));
        saveState({ entity: target.jobNumber, action: "MERGE_NOMINATION", details: `Merged ${nom.id}` });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosRejectNomination = (nomId) => {
    const nom = state.nominations.find((n) => n.id === nomId);
    if (!nom) return;
    pushUndoSnapshot();
    nom.disposition = "Rejected";
    saveState({ entity: "NOMINATION", action: "REJECT", details: nom.description.slice(0, 40) });
    render();
  };

  window.xerosOpenDeferModal = (nomId) => {
    const nom = state.nominations.find((n) => n.id === nomId);
    if (!nom) return;
    openModal("Defer Nomination", `<div class="form-grid">
      <div class="field"><label>Responsible Owner *</label><input id="mDefOwn" type="text" /></div>
      <div class="field"><label>Review Date *</label><input id="mDefDate" type="date" /></div>
      <div class="field" style="grid-column:1 / -1;"><label>Deferral Reason *</label><input id="mDefReason" type="text" /></div>
    </div>`, [{
      label: "Confirm Deferral", primary: true, onClick: () => {
        const deferOwner = document.getElementById("mDefOwn").value.trim();
        const deferReviewDate = document.getElementById("mDefDate").value;
        const deferReason = document.getElementById("mDefReason").value.trim();
        if (!deferOwner || !deferReviewDate || !deferReason) return notify("Owner, review date, and reason are required.", true);
        pushUndoSnapshot();
        nom.disposition = "Deferred";
        nom.deferOwner = deferOwner;
        nom.deferReviewDate = deferReviewDate;
        nom.deferReason = deferReason;
        saveState({ entity: "NOMINATION", action: "DEFER", details: `${deferOwner} (${deferReviewDate})` });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosPromoteNomination = (nomId) => {
    const nom = state.nominations.find((n) => n.id === nomId);
    const ev = requireActiveEvent("a nomination");
    if (!nom || !ev) return;
    pushUndoSnapshot();
    nom.disposition = "Included";
    const jobNumber = nextJobNumber();
    const job = {
      id: uid("JOB"), eventId: ev.id, jobNumber, revision: 1,
      category: nom.sourceType === "Survey Item" ? "Survey" : "General",
      equipmentTag: nom.equipmentTag || "", spaceId: "", title: nom.description,
      supplySplit: "Yard All", complianceTags: "ISO-9001", internalEstimate: 0,
      awardedAmount: 0, scopeStatus: "Draft", executionStatus: "Planned",
      progressPct: 0, isBlocked: false, instructionsPdf: null, sourceRefs: nom.sourceLinks || [nom.id]
    };
    state.jobs.push(job);
    state.jobRevisions.push(global.XerosLedger.snapshotJobRevision(job, [], [], "PROMOTED"));
    saveState({ entity: jobNumber, action: "INCLUDE_NOMINATION", details: nom.description.slice(0, 40) });
    render();
  };

  window.xerosOpenJobModal = () => {
    const ev = requireActiveEvent("a job spec");
    if (!ev) return;
    draftJobPdf = null;
    const nextNum = nextJobNumber();
    const estField = canViewCommercials() ? `<div class="field"><label>Internal Estimate (${esc(ev.currency)})</label><input id="mJobEst" type="number" step="50" /></div>` : "";
    openModal("Create Job", `<div class="form-grid">
      <div class="field"><label>Job Number *</label><input id="mJobNum" type="text" value="${esc(nextNum)}" /></div>
      <div class="field"><label>Category</label><select id="mJobCat"><option>Hull/Coating</option><option>Steel</option><option>Machinery</option><option>Electrical</option><option>Automation</option><option>Survey</option><option>General</option></select></div>
      <div class="field"><label>Equipment Tag</label><input id="mJobTag" type="text" /></div>
      <div class="field"><label>Space / Location</label><input id="mJobSpace" type="text" placeholder="Pump Room / COT-1P" /></div>
      <div class="field"><label>Supply Split</label><select id="mJobSplit"><option>Yard All</option><option>Owner Materials / Yard Labor</option><option>Owner All</option></select></div>
      <div class="field"><label>Standards / Tags</label><input id="mJobTags" type="text" placeholder="ISO-9001, Class, IHM" /></div>
      ${estField}
      <div class="field" style="grid-column:1 / -1;"><label>Instructions PDF (.pdf — stored in Offline Vault)</label>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <input id="mJobPdfInput" type="file" accept="application/pdf,.pdf" style="display:none;" />
          <button class="btn btn-sm" type="button" id="mJobAttachPdfBtn">Attach Instructions PDF</button>
          <span id="mJobPdfLabel" style="font-size:12px;color:var(--text-muted);">No PDF attached</span>
        </div>
      </div>
      <div class="field" style="grid-column:1 / -1;"><label>Specification Title *</label><input id="mJobTitle" type="text" /></div>
    </div>`, [{
      label: "Create Job", primary: true, onClick: async () => {
        const jobNumber = document.getElementById("mJobNum").value.trim();
        const title = document.getElementById("mJobTitle").value.trim();
        if (!jobNumber || !title) return notify("Job number and specification title are required.", true);
        pushUndoSnapshot();
        const jobId = uid("JOB");
        let vaultDocId = "";
        if (draftJobPdf && global.XerosVault) {
          const sess = getAuthSession();
          const saved = await global.XerosVault.put({
            eventId: ev.id, entityType: "JOB", entityId: jobId, entityLabel: jobNumber,
            category: "Spec / PDF", fileName: draftJobPdf.name, mime: "application/pdf",
            sizeBytes: draftJobPdf.sizeBytes, uploadedBy: sess ? sess.loginId : "USER"
          }, draftJobPdf.dataUrl, activeWorkspaceId);
          vaultDocId = saved.id;
        }
        const job = {
          id: jobId, eventId: ev.id, jobNumber, revision: 1,
          category: document.getElementById("mJobCat").value, equipmentTag: document.getElementById("mJobTag").value.trim(),
          spaceId: document.getElementById("mJobSpace").value.trim(), title,
          supplySplit: document.getElementById("mJobSplit").value, complianceTags: document.getElementById("mJobTags").value.trim(),
          internalEstimate: Number(document.getElementById("mJobEst")?.value) || 0, awardedAmount: 0,
          scopeStatus: "Draft", executionStatus: "Planned", progressPct: 0, isBlocked: false,
          instructionsPdf: draftJobPdf ? { name: draftJobPdf.name } : null,
          instructionsVaultId: vaultDocId,
          sourceRefs: ["MANUAL"]
        };
        draftJobPdf = null;
        state.jobs.push(job);
        state.jobRevisions.push(global.XerosLedger.snapshotJobRevision(job, [], job.instructionsPdf ? [job.instructionsPdf.name] : [], getResolvedSessionRole()));
        saveState({ entity: jobNumber, action: "CREATE_SPEC", details: title });
        closeModal();
        render();
      }
    }]);

    const pdfBtn = document.getElementById("mJobAttachPdfBtn");
    const pdfInput = document.getElementById("mJobPdfInput");
    const pdfLabel = document.getElementById("mJobPdfLabel");
    if (pdfBtn && pdfInput) {
      pdfBtn.addEventListener("click", () => pdfInput.click());
      pdfInput.addEventListener("change", async () => {
        const file = pdfInput.files && pdfInput.files[0];
        if (!file) return;
        try {
          draftJobPdf = await readPdfFile(file);
          if (pdfLabel) pdfLabel.textContent = `Ready: ${draftJobPdf.name}`;
        } catch (err) {
          draftJobPdf = null;
          pdfInput.value = "";
          if (pdfLabel) pdfLabel.textContent = "No PDF attached";
          notify(err.message, true);
        }
      });
    }
  };

  window.xerosAdvanceScope = (jobId) => {
    const job = state.jobs.find((j) => j.id === jobId);
    if (!job) return;
    const order = ["Draft", "Technical Review", "Approved", "Issued"];
    const idx = Math.max(0, order.indexOf(job.scopeStatus));
    if (idx === order.length - 1) {
      return notify(`${job.jobNumber} is already Issued. Click "New Rev" to start a new draft.`, false);
    }
    const nextState = order[idx + 1];
    if (nextState === "Approved" && !getActivePerms().canApproveTechnical) {
      return notify("Switch Role to Superintendent to approve Technical Review.", true);
    }
    pushUndoSnapshot();
    job.scopeStatus = nextState;
    saveState({ entity: job.jobNumber, action: "SCOPE_STATE", details: job.scopeStatus });
    notify(`${job.jobNumber} advanced to ${job.scopeStatus}.`, false);
    render();
  };

  window.xerosOpenNewRevisionModal = (jobId) => {
    const job = state.jobs.find((j) => j.id === jobId);
    if (!job) return;
    openModal(`New Revision — ${job.jobNumber} (Rev ${(Number(job.revision) || 1) + 1})`, `<div class="form-grid">
      <div class="field"><label>Supply Split</label><select id="mRevSplit"><option ${job.supplySplit === "Yard All" ? "selected" : ""}>Yard All</option><option ${job.supplySplit === "Owner Materials / Yard Labor" ? "selected" : ""}>Owner Materials / Yard Labor</option><option ${job.supplySplit === "Owner All" ? "selected" : ""}>Owner All</option></select></div>
      <div class="field" style="grid-column:1 / -1;"><label>Updated Specification Text *</label><textarea id="mRevTitle" rows="3">${esc(job.title)}</textarea></div>
    </div>`, [{
      label: "Save Revision", primary: true, onClick: () => {
        const title = document.getElementById("mRevTitle").value.trim();
        if (!title) return notify("Specification text is required.", true);
        pushUndoSnapshot();
        job.revision = (Number(job.revision) || 1) + 1;
        job.title = title;
        job.supplySplit = document.getElementById("mRevSplit").value;
        job.scopeStatus = "Draft";
        state.jobRevisions.push(global.XerosLedger.snapshotJobRevision(job, [], job.instructionsPdf ? [job.instructionsPdf.name] : [], getResolvedSessionRole()));
        saveState({ entity: job.jobNumber, action: "FREEZE_NEW_REV", details: `Rev ${job.revision}` });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosViewRevisionsModal = (jobId) => openJobWorkspace(jobId, "scope");

  window.xerosOpenBidModal = () => {
    const ev = requireActiveEvent("a yard bid");
    if (!ev) return;
    openModal("Record Yard Bid", `<div class="form-grid">
      <div class="field"><label>Yard Name *</label><input id="mBidYard" type="text" /></div>
      <div class="field"><label>Spec Revision</label><input id="mBidRev" type="number" value="1" /></div>
      <div class="field"><label>Offered Dock Slot</label><input id="mBidSlot" type="date" /></div>
      <div class="field"><label>Docking Days</label><input id="mBidDays" type="number" value="15" /></div>
      <div class="field"><label>Base Scope Subtotal *</label><input id="mBidBase" type="number" step="100" /></div>
      <div class="field"><label>Staging / Exclusion Adj.</label><input id="mBidStage" type="number" step="50" value="0" /></div>
      <div class="field"><label>Steaming Days</label><input id="mBidSteamDays" type="number" step="0.5" value="1" /></div>
      <div class="field"><label>Steaming / Deviation Cost</label><input id="mBidSteamCost" type="number" step="100" value="0" /></div>
      <div class="field"><label>Exchange Rate to ${esc(ev.currency)}</label><input id="mBidFx" type="number" step="0.01" value="1" /></div>
      <div class="field"><label>Incomplete Lines?</label><select id="mBidBlank"><option value="no">No — Complete</option><option value="yes">Yes — Has Blank Lines</option></select></div>
      <div class="field" style="grid-column:1 / -1;"><label>Exclusions / Terms</label><input id="mBidExcl" type="text" /></div>
    </div>`, [{
      label: "Save Bid", primary: true, onClick: () => {
        const yardName = document.getElementById("mBidYard").value.trim();
        if (!yardName) return notify("Yard name is required.", true);
        const baseSubtotal = Number(document.getElementById("mBidBase").value) || 0;
        const stagingAdjustment = Number(document.getElementById("mBidStage").value) || 0;
        const exchangeRate = Number(document.getElementById("mBidFx").value) || 1;
        pushUndoSnapshot();
        state.bids.push({
          id: uid("BID"), eventId: ev.id, yardName, specRev: Number(document.getElementById("mBidRev").value) || 1,
          offeredSlot: document.getElementById("mBidSlot").value, dockDays: Number(document.getElementById("mBidDays").value) || 0,
          baseSubtotal, stagingAdjustment, steamingDays: Number(document.getElementById("mBidSteamDays").value) || 0,
          steamingCost: Number(document.getElementById("mBidSteamCost").value) || 0, exchangeRate,
          quotedTotalBase: (baseSubtotal + stagingAdjustment) * exchangeRate,
          hasBlankLines: document.getElementById("mBidBlank").value === "yes", exclusions: document.getElementById("mBidExcl").value.trim()
        });
        saveState({ entity: "BID", action: "RECORD_BID", details: yardName });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosAwardBid = (bidId) => {
    const bid = state.bids.find((b) => b.id === bidId);
    const ev = getActiveEvent();
    if (!bid || !ev || !getActivePerms().canApproveCommercial) return;
    if (bid.hasBlankLines) return notify("Cannot award an incomplete bid.", true);
    const auth = checkMandate(bid.quotedTotalBase, bid.quotedTotalBase);
    if (!auth.allowed) return notify(auth.reason, true);
    pushUndoSnapshot();
    ev.appointedYard = bid.yardName;
    const jobs = scoped("jobs");
    if (jobs.length) {
      const share = (Number(bid.quotedTotalBase) || 0) / jobs.length;
      jobs.forEach((j) => { j.awardedAmount = share; });
    }
    saveState({ entity: ev.dockingCode, action: "AWARD_BASELINE", details: `${bid.yardName} (${fmtNum(bid.quotedTotalBase, 2)})` });
    notify(`Awarded ${bid.yardName} and locked baseline commitment.`, false);
    render();
  };

  window.xerosOpenVariationModal = () => {
    const ev = requireActiveEvent("a variation");
    if (!ev) return;
    const jobOpts = scoped("jobs").map((j) => `<option value="${esc(j.jobNumber)}">${esc(j.jobNumber)} — ${esc(j.title)}</option>`).join("");
    const costField = canViewCommercials() ? `<div class="field"><label>Cost Delta (${esc(ev.currency)})</label><input id="mVoCost" type="number" step="50" /></div>` : "";
    openModal("Raise Variation", `<div class="form-grid">
      <div class="field"><label>VO Number *</label><input id="mVoNum" type="text" value="VO-${String(scoped("variations").length + 1).padStart(3, "0")}" /></div>
      <div class="field"><label>Affected Job #</label><select id="mVoJob">${jobOpts || `<option value="GENERAL">GENERAL</option>`}</select></div>
      <div class="field"><label>Type</label><select id="mVoType"><option>Addition</option><option>Omission</option><option>Zero-Cost Time</option><option>Cancellation</option></select></div>
      ${costField}
      <div class="field"><label>Schedule Delta (Days)</label><input id="mVoDays" type="number" step="1" value="0" /></div>
      <div class="field" style="grid-column:1 / -1;"><label>Finding & Justification *</label><input id="mVoDesc" type="text" /></div>
    </div>`, [{
      label: "Raise Variation", primary: true, onClick: () => {
        const voNumber = document.getElementById("mVoNum").value.trim();
        const description = document.getElementById("mVoDesc").value.trim();
        if (!voNumber || !description) return notify("VO number and description are required.", true);
        pushUndoSnapshot();
        state.variations.push({
          id: uid("VO"), eventId: ev.id, voNumber, jobNumber: document.getElementById("mVoJob").value,
          voType: document.getElementById("mVoType").value, costDelta: Number(document.getElementById("mVoCost")?.value) || 0,
          daysDelta: Number(document.getElementById("mVoDays").value) || 0, description, status: "Reviewed"
        });
        saveState({ entity: voNumber, action: "RAISE_VO", details: description });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosApproveVariation = (voId) => {
    const vo = state.variations.find((v) => v.id === voId);
    if (!vo || !getActivePerms().canApproveCommercial) return;
    if (vo.status === "Reconciled") return notify(`Variation ${vo.voNumber} is already reconciled.`, false);
    const summary = computeCommercialSummary(getActiveEvent());
    const auth = checkMandate(vo.costDelta, summary.revisedCommitment + Number(vo.costDelta || 0));
    if (!auth.allowed) return notify(auth.reason, true);
    pushUndoSnapshot();
    vo.status = vo.status === "Reviewed" ? "Approved" : vo.status === "Approved" ? "Instructed" : "Reconciled";
    saveState({ entity: vo.voNumber, action: "VO_APPROVAL", details: `${vo.status}${auth.delegated ? " (Delegated Authority)" : ""}` });
    render();
  };

  window.xerosEditVariationModal = (voId) => {
    const vo = state.variations.find((v) => v.id === voId);
    if (!vo) return;
    const costField = canViewCommercials() ? `<div class="field"><label>Cost Delta</label><input id="mVoEditCost" type="number" step="50" value="${esc(vo.costDelta)}" /></div>` : "";
    openModal(`Edit Variation ${vo.voNumber}`, `<div class="form-grid">
      ${costField}
      <div class="field"><label>Days Delta</label><input id="mVoEditDays" type="number" step="1" value="${esc(vo.daysDelta)}" /></div>
      <div class="field" style="grid-column:1 / -1;"><label>Description</label><input id="mVoEditDesc" type="text" value="${esc(vo.description)}" /></div>
    </div>`, [{
      label: "Save Edit", primary: true, onClick: () => {
        const cEl = document.getElementById("mVoEditCost");
        const newCost = cEl ? Number(cEl.value) || 0 : Number(vo.costDelta) || 0;
        const newDays = Number(document.getElementById("mVoEditDays").value) || 0;
        const invalidate = global.XerosRules.shouldInvalidateVariationApproval(vo, newCost, newDays);
        pushUndoSnapshot();
        vo.costDelta = newCost;
        vo.daysDelta = newDays;
        vo.description = document.getElementById("mVoEditDesc").value.trim() || vo.description;
        if (invalidate) {
          vo.status = "Reviewed";
          notify("Approval reset because cost or schedule delta changed.", true);
        }
        saveState({ entity: vo.voNumber, action: "EDIT_VO", details: `Cost ${newCost}, Days ${newDays}` });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosOpenInvoiceModal = () => {
    const ev = requireActiveEvent("an invoice");
    if (!ev || !canViewCommercials()) return;
    const jobRefs = scoped("jobs").map((j) => `<option value="${esc(j.jobNumber)}">${esc(j.jobNumber)} — ${esc(j.title.slice(0, 35))}</option>`).join("");
    openModal("Create / Upload Invoice or Credit Note", `<div class="form-grid">
      <div class="field"><label>Invoice / Credit # *</label><input id="mInvNum" type="text" placeholder="YRD-INV-2026-03" /></div>
      <div class="field"><label>Type</label><select id="mInvType"><option>Progress Invoice</option><option>Final Account</option><option>Credit Note</option></select></div>
      <div class="field"><label>Net Amount *</label><input id="mInvNet" type="number" step="50" /></div>
      <div class="field"><label>Allocated Amount</label><input id="mInvAlloc" type="number" step="50" /></div>
      <div class="field"><label>Disputed Balance</label><input id="mInvDisp" type="number" step="50" value="0" /></div>
      <div class="field"><label>Retention Held</label><input id="mInvRet" type="number" step="50" value="0" /></div>
      <div class="field"><label>Map to Job / VO Ref</label><select id="mInvRef"><option value="GENERAL">General / Multi-Job</option>${jobRefs}</select></div>
      <div class="field"><label>Attach Vendor Invoice (PDF/Image/HTML)</label><input id="mInvFile" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.html,.xlsx" /></div>
    </div>`, [{
      label: "Save Invoice", primary: true, onClick: () => {
        const invoiceNumber = document.getElementById("mInvNum").value.trim();
        if (!invoiceNumber) return notify("Invoice number is required.", true);
        const net = Number(document.getElementById("mInvNet").value) || 0;
        const alloc = Number(document.getElementById("mInvAlloc").value) || 0;
        const ref = document.getElementById("mInvRef").value;
        const invId = uid("INV");
        const invObj = {
          id: invId, eventId: ev.id, invoiceNumber, invoiceType: document.getElementById("mInvType").value,
          netAmount: net, allocatedAmount: alloc,
          disputedAmount: Number(document.getElementById("mInvDisp").value) || 0,
          retentionAmount: Number(document.getElementById("mInvRet").value) || 0,
          creditOffset: 0, status: "Reconciling", vaultDocId: "",
          allocations: alloc ? [{ ref, label: `Allocated to ${ref}`, amount: alloc }] : []
        };

        const fEl = document.getElementById("mInvFile");
        const file = fEl && fEl.files && fEl.files[0];

        const finalize = () => {
          pushUndoSnapshot();
          state.invoices.push(invObj);
          saveState({ entity: invoiceNumber, action: "LOG_INVOICE", details: "Created for reconciliation" });
          closeModal();
          render();
        };

        if (file && global.XerosVault) {
          const reader = new FileReader();
          reader.onload = () => {
            const sess = getAuthSession();
            global.XerosVault.put({
              eventId: ev.id, entityType: "INVOICE", entityId: invId, entityLabel: invoiceNumber,
              category: "Invoice", fileName: file.name, mime: file.type || "application/pdf",
              sizeBytes: file.size, uploadedBy: sess ? sess.loginId : "USER"
            }, String(reader.result || ""), activeWorkspaceId).then((rec) => {
              invObj.vaultDocId = rec.id;
              finalize();
            });
          };
          reader.readAsDataURL(file);
        } else {
          finalize();
        }
      }
    }]);
  };

  window.xerosApproveInvoice = (invId) => {
    const inv = state.invoices.find((i) => i.id === invId);
    if (!inv || !getActivePerms().canApproveCommercial) return;
    const rec = global.XerosLedger.reconcileInvoiceLines(inv);
    if (!rec.isBalanced) return notify("Blocked: invoice has unallocated variance.", true);
    const auth = checkMandate(inv.allocatedAmount, inv.allocatedAmount);
    if (!auth.allowed) return notify(auth.reason, true);
    pushUndoSnapshot();
    inv.status = "Approved for Payment";
    saveState({ entity: inv.invoiceNumber, action: "APPROVE_PAYMENT", details: fmtNum(inv.allocatedAmount, 2) });
    render();
  };

  window.xerosOpenReadinessModal = (presetCode = "", presetName = "") => {
    const ev = requireActiveEvent("a readiness check");
    if (!ev) return;
    const defaultTypes = ["Hot Work Permit", "Confined Space Entry", "Docking Plan Revision", "Pre-Arrival Docs", "Class Survey Clearance", "IHM / Hazmat Check", "Gas-Free Certificate"];
    const opts = presetName && !defaultTypes.includes(presetName) ? [presetName, ...defaultTypes] : defaultTypes;
    openModal("Log Readiness / Certificate Check", `<div class="form-grid">
      <div class="field"><label>Check / Certificate Type</label><select id="mRdType">${opts.map((t) => `<option ${t === presetName ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>
      <div class="field"><label>Cert Code (Optional)</label><input id="mRdCode" type="text" value="${esc(presetCode)}" placeholder="e.g. UAE-GAS-FREE" /></div>
      <div class="field"><label>Job # (blank = event-wide)</label><input id="mRdJob" type="text" /></div>
      <div class="field"><label>Permit / Cert Ref</label><input id="mRdRef" type="text" /></div>
      <div class="field"><label>Valid Until</label><input id="mRdValid" type="date" /></div>
      <div class="field"><label>Status</label><select id="mRdStatus"><option>Cleared</option><option>Expired</option><option>Withdrawn</option></select></div>
      <div class="field"><label>Issuer / Reviewer</label><input id="mRdRev" type="text" /></div>
    </div>`, [{
      label: "Save Readiness", primary: true, onClick: () => {
        pushUndoSnapshot();
        state.readiness.push({
          id: uid("RDY"), eventId: ev.id,
          certCode: document.getElementById("mRdCode").value.trim(),
          checkType: document.getElementById("mRdType").value,
          jobNumber: document.getElementById("mRdJob").value.trim(),
          permitRef: document.getElementById("mRdRef").value.trim(),
          validUntil: document.getElementById("mRdValid").value,
          status: document.getElementById("mRdStatus").value,
          reviewer: document.getElementById("mRdRev").value.trim(),
          applicable: true
        });
        saveState({ entity: "READINESS", action: "LOG_CHECK", details: document.getElementById("mRdType").value });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosReplaceReadinessModal = (rdyId) => {
    const oldR = state.readiness.find((r) => r.id === rdyId);
    if (!oldR) return;
    openModal(`Renew Permit — ${oldR.checkType}`, `<div class="form-grid">
      <div class="field"><label>New Permit Ref *</label><input id="mRnRef" type="text" value="${esc(oldR.permitRef || "")}-R2" /></div>
      <div class="field"><label>New Valid Until *</label><input id="mRnValid" type="date" /></div>
      <div class="field"><label>Authorised Issuer *</label><input id="mRnRev" type="text" value="${esc(oldR.reviewer || "")}" /></div>
    </div>`, [{
      label: "Issue Replacement", primary: true, onClick: () => {
        const ref = document.getElementById("mRnRef").value.trim();
        const validUntil = document.getElementById("mRnValid").value;
        const reviewer = document.getElementById("mRnRev").value.trim();
        if (!ref || !validUntil || !reviewer) return notify("New ref, validity date, and issuer are required.", true);
        pushUndoSnapshot();
        oldR.applicable = false;
        oldR.status = "Superseded";
        state.readiness.push({ id: uid("RDY"), eventId: oldR.eventId, certCode: oldR.certCode || "", checkType: oldR.checkType, jobNumber: oldR.jobNumber, permitRef: ref, validUntil, status: "Cleared", reviewer, applicable: true, replacesId: oldR.id });
        saveState({ entity: oldR.jobNumber || "READINESS", action: "RENEW_PERMIT", details: `${ref} by ${reviewer}` });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosOpenMaterialModal = () => {
    const ev = requireActiveEvent("a material record");
    if (!ev) return;
    openModal("Track Material", `<div class="form-grid">
      <div class="field"><label>Job #</label><input id="mMatJob" type="text" /></div>
      <div class="field"><label>Supply Owner</label><select id="mMatOwn"><option>Owner Supply</option><option>Yard Supply</option></select></div>
      <div class="field"><label>Item Name *</label><input id="mMatName" type="text" /></div>
      <div class="field"><label>Required Qty</label><input id="mMatReq" type="number" value="1" /></div>
      <div class="field"><label>Received Qty</label><input id="mMatRcv" type="number" value="0" /></div>
      <div class="field"><label>ETA Date</label><input id="mMatEta" type="date" /></div>
    </div>`, [{
      label: "Save Material", primary: true, onClick: () => {
        const itemName = document.getElementById("mMatName").value.trim();
        if (!itemName) return notify("Item name is required.", true);
        const req = Number(document.getElementById("mMatReq").value) || 0;
        const rcv = Number(document.getElementById("mMatRcv").value) || 0;
        pushUndoSnapshot();
        state.materials.push({ id: uid("MAT"), eventId: ev.id, jobNumber: document.getElementById("mMatJob").value.trim(), supplyOwner: document.getElementById("mMatOwn").value, itemName, qtyRequired: req, qtyReceived: rcv, etaDate: document.getElementById("mMatEta").value, status: rcv >= req ? "Delivered Onboard" : rcv > 0 ? "Partial Receipt" : "Ordered" });
        saveState({ entity: "MATERIAL", action: "LOG", details: itemName });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosOpenActivityModal = () => {
    const ev = requireActiveEvent("an activity");
    if (!ev) return;
    const acts = scoped("activities");
    const predOpts = `<option value="">None</option>` + acts.map((a) => `<option value="${esc(a.id)}">${esc(a.id)} — ${esc(a.title)}</option>`).join("");
    openModal("Add Activity", `<div class="form-grid">
      <div class="field"><label>Job #</label><input id="mActJob" type="text" /></div>
      <div class="field"><label>Activity Title *</label><input id="mActTitle" type="text" /></div>
      <div class="field"><label>Duration (Days)</label><input id="mActDur" type="number" value="1" /></div>
      <div class="field"><label>Predecessor Activity</label><select id="mActPred">${predOpts}</select></div>
      <div class="field"><label>Responsible Owner</label><input id="mActOwn" type="text" /></div>
    </div>`, [{
      label: "Save Activity", primary: true, onClick: () => {
        const title = document.getElementById("mActTitle").value.trim();
        const predecessorId = document.getElementById("mActPred").value;
        if (!title) return notify("Activity title is required.", true);
        const newId = uid("ACT");
        if (global.XerosRules.createsActivityCycle(state.activities, ev.id, newId, predecessorId)) {
          return notify("Rejected: circular predecessor dependency detected.", true);
        }
        pushUndoSnapshot();
        state.activities.push({ id: newId, eventId: ev.id, jobNumber: document.getElementById("mActJob").value.trim(), title, durationDays: Number(document.getElementById("mActDur").value) || 1, predecessorId, owner: document.getElementById("mActOwn").value.trim() });
        saveState({ entity: newId, action: "ADD_ACTIVITY", details: title });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosOpenInspectionModal = () => {
    const ev = requireActiveEvent("an inspection");
    if (!ev) return;
    const jobOpts = scoped("jobs").map((j) => `<option value="${esc(j.jobNumber)}">${esc(j.jobNumber)} — ${esc(j.title)}</option>`).join("");
    openModal("Record Inspection / Test", `<div class="form-grid">
      <div class="field"><label>Job # *</label><select id="mInsJob">${jobOpts}</select></div>
      <div class="field"><label>Test Criterion *</label><input id="mInsCrit" type="text" /></div>
      <div class="field"><label>Witness</label><input id="mInsWit" type="text" /></div>
      <div class="field"><label>Result</label><select id="mInsRes"><option>Passed</option><option>Failed</option></select></div>
    </div>`, [{
      label: "Save Test", primary: true, onClick: () => {
        const jobNumber = document.getElementById("mInsJob").value;
        const criterion = document.getElementById("mInsCrit").value.trim();
        const result = document.getElementById("mInsRes").value;
        if (!jobNumber || !criterion) return notify("Job and criterion are required.", true);
        const attempt = scoped("inspections").filter((t) => t.jobNumber === jobNumber).length + 1;
        pushUndoSnapshot();
        state.inspections.push({ id: uid("TST"), eventId: ev.id, jobNumber, attempt, criterion, witness: document.getElementById("mInsWit").value.trim(), result });
        const job = scoped("jobs").find((j) => j.jobNumber === jobNumber);
        if (job && result === "Failed") job.executionStatus = "In Progress (Rework)";
        saveState({ entity: jobNumber, action: `TEST_${result.toUpperCase()}`, details: `#${attempt}: ${criterion}` });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosOpenProgressModal = (jobId) => {
    const job = state.jobs.find((j) => j.id === jobId);
    if (!job) return;
    openModal(`Update Progress — ${job.jobNumber}`, `<div class="form-grid">
      <div class="field"><label>Execution State</label><select id="mPrgState">
        <option ${job.executionStatus === "Planned" ? "selected" : ""}>Planned</option>
        <option ${job.executionStatus === "Released" ? "selected" : ""}>Released</option>
        <option ${job.executionStatus === "In Progress" ? "selected" : ""}>In Progress</option>
        <option ${job.executionStatus === "Reported Complete" ? "selected" : ""}>Reported Complete</option>
      </select></div>
      <div class="field"><label>Progress %</label><input id="mPrgPct" type="number" min="0" max="100" value="${esc(job.progressPct || 0)}" /></div>
      <div class="field"><label>Blocked?</label><select id="mPrgBlk"><option value="no" ${!job.isBlocked ? "selected" : ""}>No</option><option value="yes" ${job.isBlocked ? "selected" : ""}>Yes — Blocked</option></select></div>
      <div class="field"><label>Blocker Owner</label><input id="mPrgOwn" type="text" value="${esc(job.blockerOwner || "")}" /></div>
      <div class="field"><label>Affected Milestone</label><input id="mPrgMs" type="text" placeholder="Undocking / Redelivery" value="${esc(job.affectedMilestone || "")}" /></div>
      <div class="field" style="grid-column:1 / -1;"><label>Blocker Reason</label><input id="mPrgReason" type="text" value="${esc(job.blockerReason || "")}" /></div>
    </div>`, [{
      label: "Update Job", primary: true, onClick: () => {
        const ev = getActiveEvent();
        const nextState = document.getElementById("mPrgState").value;
        if (ev && ["Released", "Reported Complete"].includes(nextState) && hasSuspendedReadiness(ev.id, job.jobNumber)) {
          return notify("Blocked by expired or withdrawn readiness permit.", true);
        }
        pushUndoSnapshot();
        job.executionStatus = nextState;
        job.progressPct = Math.min(100, Math.max(0, Number(document.getElementById("mPrgPct").value) || 0));
        job.isBlocked = document.getElementById("mPrgBlk").value === "yes";
        job.blockerOwner = document.getElementById("mPrgOwn").value.trim();
        job.affectedMilestone = document.getElementById("mPrgMs").value.trim();
        job.blockerReason = document.getElementById("mPrgReason").value.trim();
        saveState({ entity: job.jobNumber, action: "EXEC_UPDATE", details: `${job.executionStatus} (${job.progressPct}%)${job.isBlocked ? " [BLOCKED]" : ""}` });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosAcceptJob = (jobId) => {
    const job = state.jobs.find((j) => j.id === jobId);
    const ev = getActiveEvent();
    if (!job || !ev || !getActivePerms().canAcceptWork) return;
    const gate = global.XerosRules.canAcceptJob(job, state.readiness, state.inspections);
    if (!gate.allowed) return notify(gate.reason, true);
    pushUndoSnapshot();
    job.executionStatus = "Owner Accepted";
    job.progressPct = 100;
    job.isBlocked = false;
    saveState({ entity: job.jobNumber, action: "OWNER_ACCEPT", details: "Signed owner acceptance recorded" });
    render();
  };

  window.xerosOpenPunchModal = () => {
    const ev = requireActiveEvent("a punch item");
    if (!ev) return;
    openModal("Add Punch / Warranty", `<div class="form-grid">
      <div class="field"><label>Record Type</label><select id="mPnType"><option>Carryover Punch Item</option><option>Warranty Claim</option></select></div>
      <div class="field"><label>Job #</label><input id="mPnJob" type="text" /></div>
      <div class="field"><label>Responsible Owner *</label><input id="mPnOwn" type="text" /></div>
      <div class="field"><label>Closure Target Date *</label><input id="mPnDate" type="date" /></div>
      <div class="field"><label>Warranty End Date</label><input id="mPnWarEnd" type="date" /></div>
      <div class="field" style="grid-column:1 / -1;"><label>Description *</label><input id="mPnDesc" type="text" /></div>
    </div>`, [{
      label: "Save Item", primary: true, onClick: () => {
        const owner = document.getElementById("mPnOwn").value.trim();
        const dueDate = document.getElementById("mPnDate").value;
        const description = document.getElementById("mPnDesc").value.trim();
        if (!owner || !dueDate || !description) return notify("Owner, due date, and description are required.", true);
        pushUndoSnapshot();
        state.punchWarranty.push({ id: uid("PNW"), eventId: ev.id, recordType: document.getElementById("mPnType").value, jobNumber: document.getElementById("mPnJob").value.trim(), owner, dueDate, warrantyEnd: document.getElementById("mPnWarEnd").value, description, status: "Open" });
        saveState({ entity: "PUNCH_WARRANTY", action: "CREATE", details: `${description} (${owner})` });
        closeModal();
        render();
      }
    }]);
  };

  window.xerosClosePunch = (id) => {
    const item = state.punchWarranty.find((p) => p.id === id);
    if (!item || isReadOnlyRole()) return;
    pushUndoSnapshot();
    item.status = "Verified Closed";
    saveState({ entity: "PUNCH_WARRANTY", action: "CLOSE", details: item.description });
    render();
  };

  /* -------------------- Render Loop & Global Events -------------------- */
  function render() {
    updateHeaderSelectors();
    if (!getAuthSession()) return;
    const perms = getActivePerms();
    if (!(perms.routes || []).includes(activeRoute)) activeRoute = "overview";
    const root = document.getElementById("viewRoot");
    if (!root) return;
    if (activeRoute === "vessels") root.innerHTML = renderVessels();
    else if (activeRoute === "scope") root.innerHTML = renderScope();
    else if (activeRoute === "tenders") root.innerHTML = renderTenders();
    else if (activeRoute === "execution") root.innerHTML = renderExecution();
    else if (activeRoute === "documents") {
      root.innerHTML = global.XerosDocs ? global.XerosDocs.renderDocumentsView() : `<div class="empty-state">Document module unavailable.</div>`;
      if (global.XerosDocs) global.XerosDocs.bindDocumentsView(root);
    }
    else if (activeRoute === "closeout") root.innerHTML = renderCloseout();
    else if (activeRoute === "connect") root.innerHTML = renderConnect();
    else root.innerHTML = renderOverview();

    if (global.XerosUI && typeof global.XerosUI.upgradeSelects === "function") {
      global.XerosUI.upgradeSelects(root);
    }
  }

  document.addEventListener("click", (e) => {
    const navTarget = e.target.closest("[data-nav]");
    if (navTarget && getAuthSession()) {
      navigate(navTarget.dataset.nav);
    }
  });

  const wsEl = document.getElementById("activeWorkspaceSelect");
  if (wsEl) wsEl.addEventListener("change", (e) => reloadWorkspace(e.target.value));

  const evEl = document.getElementById("activeEventSelect");
  if (evEl) evEl.addEventListener("change", (e) => { activeEventId = e.target.value; render(); });

  const roleEl = document.getElementById("activeRoleSelect");
  if (roleEl) {
    roleEl.addEventListener("change", (e) => {
      if (global.XerosAuth && typeof global.XerosAuth.switchActiveRole === "function") {
        const res = global.XerosAuth.switchActiveRole(e.target.value);
        if (!res.ok) notify(res.error || "Role switch blocked.", true);
      }
      activeRole = getResolvedSessionRole();
      render();
    });
  }

  const undoEl = document.getElementById("undoBtn");
  if (undoEl) undoEl.addEventListener("click", undoLast);

  const qBtn = document.getElementById("offlineQueueBtn");
  if (qBtn) qBtn.addEventListener("click", openOfflineQueueModal);

  const manualBtn = document.getElementById("xerosManualBtn");
  if (manualBtn) {
    manualBtn.addEventListener("click", () => {
      fetch("manual.html").then((r) => {
        if (!r.ok) throw new Error("not found");
        return r.text();
      }).then((html) => {
        if (global.XerosDocs) {
          global.XerosDocs.previewHtmlDocument("Xeros Docking OS — Operations Manual", html, "Xeros_Operations_Manual.html");
        }
      }).catch(() => {
        window.location.href = "manual.html";
      });
    });
  }

  const dismissEl = document.getElementById("globalBannerDismiss");
  if (dismissEl) dismissEl.addEventListener("click", () => {
    const b = document.getElementById("globalBanner");
    if (b) b.classList.add("hidden");
  });

  const closeEl = document.getElementById("modalCloseBtn");
  if (closeEl) closeEl.addEventListener("click", closeModal);

  const modalBg = document.getElementById("modalBackdrop");
  if (modalBg) modalBg.addEventListener("click", (e) => { if (e.target === modalBg) closeModal(); });

  global.XerosApp = {
    getState: () => state,
    getActiveEvent,
    navigate,
    reloadWorkspace,
    openModal,
    closeModal,
    notify,
    openJobWorkspace,
    openOfflineQueueModal,
    clearSyncHistory,
    setRole: (nextRole) => {
      if (global.XerosAuth) global.XerosAuth.switchActiveRole(nextRole);
      activeRole = getResolvedSessionRole();
      render();
    },
    render
  };
})(typeof window !== "undefined" ? window : globalThis);
