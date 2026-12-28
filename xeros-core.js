/* Xeros Docking OS — Core Engine (xeros-core.js)
   Auth & RBAC, Multi-Workspace Isolation, IndexedDB Binary Vault (XerosVault),
   Commercial Ledger & Yard Comparison Matrix, Historical Fitment Intelligence,
   Region-Aware Certificate Compliance, Guided DB Connector & Enlarged Demo Seed. */

(function (global) {
  "use strict";

  var AUTH_KEY = "xeros_docking_os_auth_v1";
  var CONN_KEY = "xeros_docking_os_connector_v1";
  var WORKSPACE_KEY = "xeros_docking_os_workspaces_v1";
  var ACTIVE_WS_KEY = "xeros_docking_os_active_ws_v1";
  var QUEUE_KEY = "xeros_docking_os_offline_queue_v1";
  var LEGACY_STATE_KEY = "xeros_docking_os_state_v3";
  var MAP_PROFILES_KEY = "xeros_docking_os_col_maps_v1";
  var LETTERHEAD_PREFIX = "xeros_docking_os_letterhead_";
  var VAULT_META_PREFIX = "xeros_docking_os_vault_meta_";
  var VAULT_DB_NAME = "xeros_docking_vault_v1";
  var VAULT_STORE_NAME = "files";

  var ROLES = [
    "Customer project engineer",
    "Master and ship staff",
    "Superintendent",
    "Procurement and finance",
    "Shipyard and contractors",
    "Surveyor or witness",
    "Administrator and auditor"
  ];

  var ACCESS_MATRIX = {
    "Customer project engineer": {
      routes: ["overview", "vessels", "scope", "tenders", "execution", "documents", "closeout", "connect"],
      cards: ["jobs", "approvals", "readiness"],
      sections: ["blockers", "milestones", "vessels", "events", "nominations", "jobs", "bids", "variations", "activities", "readiness", "inspections", "materials", "punchWarranty", "auditLogs"],
      canImportExport: true,
      canPrepareOutputs: true,
      canManageLetterhead: true,
      canUploadDocs: true,
      canConfigureEvent: true,
      canNominate: true,
      canDraftJobs: true,
      canApproveTechnical: false,
      canSubmitBid: false,
      canRaiseVariation: true,
      canEditVariation: true,
      canApproveCommercial: false,
      canManageInvoices: false,
      canLogReadiness: true,
      canManageMaterials: true,
      canManageSchedule: true,
      canLogInspection: false,
      canUpdateProgress: true,
      canAcceptWork: false,
      canManagePunch: true,
      canViewBudgetsAndCompetingBids: false,
      canAdminister: false,
      readOnly: false
    },
    "Master and ship staff": {
      routes: ["overview", "vessels", "scope", "execution", "documents", "closeout"],
      cards: ["jobs", "readiness"],
      sections: ["blockers", "milestones", "vessels", "events", "nominations", "jobs", "activities", "readiness", "inspections", "materials", "punchWarranty"],
      canImportExport: false,
      canPrepareOutputs: false,
      canManageLetterhead: false,
      canUploadDocs: true,
      canConfigureEvent: false,
      canNominate: true,
      canDraftJobs: false,
      canApproveTechnical: false,
      canSubmitBid: false,
      canRaiseVariation: false,
      canEditVariation: false,
      canApproveCommercial: false,
      canManageInvoices: false,
      canLogReadiness: true,
      canManageMaterials: true,
      canManageSchedule: false,
      canLogInspection: false,
      canUpdateProgress: true,
      canAcceptWork: false,
      canManagePunch: true,
      canViewBudgetsAndCompetingBids: false,
      canAdminister: false,
      readOnly: false
    },
    "Superintendent": {
      routes: ["overview", "vessels", "scope", "tenders", "execution", "documents", "closeout"],
      cards: ["jobs", "approvals", "commitment", "offhire", "readiness"],
      sections: ["blockers", "milestones", "vessels", "events", "nominations", "jobs", "bids", "variations", "invoices", "activities", "readiness", "inspections", "materials", "punchWarranty", "auditLogs"],
      canImportExport: false,
      canPrepareOutputs: true,
      canManageLetterhead: true,
      canUploadDocs: true,
      canConfigureEvent: true,
      canNominate: true,
      canDraftJobs: true,
      canApproveTechnical: true,
      canSubmitBid: false,
      canRaiseVariation: true,
      canEditVariation: true,
      canApproveCommercial: true,
      canManageInvoices: false,
      canLogReadiness: true,
      canManageMaterials: true,
      canManageSchedule: true,
      canLogInspection: true,
      canUpdateProgress: true,
      canAcceptWork: true,
      canManagePunch: true,
      canViewBudgetsAndCompetingBids: true,
      canAdminister: false,
      readOnly: false
    },
    "Procurement and finance": {
      routes: ["overview", "scope", "tenders", "execution", "documents", "closeout"],
      cards: ["jobs", "approvals", "commitment", "offhire"],
      sections: ["milestones", "jobs", "bids", "variations", "invoices", "materials", "punchWarranty", "auditLogs"],
      canImportExport: false,
      canPrepareOutputs: true,
      canManageLetterhead: true,
      canUploadDocs: true,
      canConfigureEvent: false,
      canNominate: false,
      canDraftJobs: false,
      canApproveTechnical: false,
      canSubmitBid: true,
      canRaiseVariation: true,
      canEditVariation: true,
      canApproveCommercial: true,
      canManageInvoices: true,
      canLogReadiness: false,
      canManageMaterials: true,
      canManageSchedule: false,
      canLogInspection: false,
      canUpdateProgress: false,
      canAcceptWork: false,
      canManagePunch: false,
      canViewBudgetsAndCompetingBids: true,
      canAdminister: false,
      readOnly: false
    },
    "Shipyard and contractors": {
      routes: ["overview", "scope", "tenders", "execution", "documents"],
      cards: ["jobs", "readiness"],
      sections: ["blockers", "milestones", "jobs", "bids", "variations", "activities", "readiness", "inspections", "materials"],
      canImportExport: false,
      canPrepareOutputs: false,
      canManageLetterhead: false,
      canUploadDocs: true,
      canConfigureEvent: false,
      canNominate: false,
      canDraftJobs: false,
      canApproveTechnical: false,
      canSubmitBid: true,
      canRaiseVariation: true,
      canEditVariation: true,
      canApproveCommercial: false,
      canManageInvoices: false,
      canLogReadiness: true,
      canManageMaterials: true,
      canManageSchedule: true,
      canLogInspection: false,
      canUpdateProgress: true,
      canAcceptWork: false,
      canManagePunch: false,
      canViewBudgetsAndCompetingBids: false,
      canAdminister: false,
      readOnly: false
    },
    "Surveyor or witness": {
      routes: ["overview", "vessels", "scope", "execution", "documents", "closeout"],
      cards: ["jobs", "readiness"],
      sections: ["blockers", "milestones", "vessels", "events", "jobs", "readiness", "inspections", "punchWarranty"],
      canImportExport: false,
      canPrepareOutputs: false,
      canManageLetterhead: false,
      canUploadDocs: true,
      canConfigureEvent: false,
      canNominate: false,
      canDraftJobs: false,
      canApproveTechnical: false,
      canSubmitBid: false,
      canRaiseVariation: false,
      canEditVariation: false,
      canApproveCommercial: false,
      canManageInvoices: false,
      canLogReadiness: true,
      canManageMaterials: false,
      canManageSchedule: false,
      canLogInspection: true,
      canUpdateProgress: false,
      canAcceptWork: true,
      canManagePunch: true,
      canViewBudgetsAndCompetingBids: false,
      canAdminister: false,
      readOnly: false
    },
    "Administrator and auditor": {
      routes: ["overview", "vessels", "scope", "tenders", "execution", "documents", "closeout"],
      cards: ["jobs", "approvals", "commitment", "offhire", "readiness"],
      sections: ["blockers", "milestones", "vessels", "events", "nominations", "jobs", "bids", "variations", "invoices", "activities", "readiness", "inspections", "materials", "punchWarranty", "auditLogs"],
      canImportExport: false,
      canPrepareOutputs: true,
      canManageLetterhead: false,
      canUploadDocs: false,
      canConfigureEvent: false,
      canNominate: false,
      canDraftJobs: false,
      canApproveTechnical: false,
      canSubmitBid: false,
      canRaiseVariation: false,
      canEditVariation: false,
      canApproveCommercial: false,
      canManageInvoices: false,
      canLogReadiness: false,
      canManageMaterials: false,
      canManageSchedule: false,
      canLogInspection: false,
      canUpdateProgress: false,
      canAcceptWork: false,
      canManagePunch: false,
      canViewBudgetsAndCompetingBids: true,
      canAdminister: true,
      readOnly: true
    }
  };

  /* -------------------- Shared Utilities -------------------- */
  function uid(prefix) {
    return (prefix || "ID") + "-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function hashChain(str) {
    var h = 2166136261;
    var s = String(str || "");
    var i;
    for (i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  }

  function safeParse(raw, fallback) {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function daysBetween(dateA, dateB) {
    if (!dateA || !dateB) return 0;
    var a = new Date(dateA).getTime();
    var b = new Date(dateB).getTime();
    if (Number.isNaN(a) || Number.isNaN(b)) return 0;
    return Math.round((b - a) / 86400000);
  }

  /* -------------------- Customer Workspaces & Letterhead -------------------- */
  function defaultWorkspaces() {
    return [
      {
        id: "WS-DEFAULT",
        name: "Primary Customer Workspace",
        ownerOrg: "Valad Maritime Technical Management",
        currency: "USD",
        timezone: "UTC+05:30",
        jobPrefix: "J",
        reportIdentity: "XEROS DOCKING OPS — CONTROLLED ISSUE",
        licenceTier: "Enterprise",
        maxVessels: 25,
        maxProjects: 50,
        renewalDate: "2027-12-31",
        modules: ["Scope", "Tenders", "Execution", "TankerSurvey", "Closeout", "PMSHandoff", "Vault", "Letterhead"],
        supportGrants: [],
        configVersion: 2,
        createdAt: new Date().toISOString()
      }
    ];
  }

  function listWorkspaces() {
    var list = safeParse(localStorage.getItem(WORKSPACE_KEY), null);
    if (!Array.isArray(list) || !list.length) {
      list = defaultWorkspaces();
      try { localStorage.setItem(WORKSPACE_KEY, JSON.stringify(list)); } catch (e) {}
    }
    return list;
  }

  function saveWorkspaces(list) {
    try { localStorage.setItem(WORKSPACE_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function getActiveWorkspaceId() {
    var wsList = listWorkspaces();
    var saved = localStorage.getItem(ACTIVE_WS_KEY);
    if (saved && wsList.some(function (w) { return w.id === saved; })) {
      return saved;
    }
    return wsList[0].id;
  }

  function setActiveWorkspaceId(wsId) {
    var wsList = listWorkspaces();
    if (!wsList.some(function (w) { return w.id === wsId; })) return false;
    try { localStorage.setItem(ACTIVE_WS_KEY, wsId); } catch (e) {}
    return true;
  }

  function getActiveWorkspace() {
    var id = getActiveWorkspaceId();
    var list = listWorkspaces();
    return list.find(function (w) { return w.id === id; }) || list[0];
  }

  function getWorkspaceStateKey(wsId) {
    var id = wsId || getActiveWorkspaceId();
    return id === "WS-DEFAULT" ? LEGACY_STATE_KEY : ("xeros_docking_os_state_" + id);
  }

  function createWorkspace(opts) {
    var o = opts || {};
    var name = String(o.name || "").trim();
    if (!name) return { ok: false, error: "Workspace name is required." };
    var list = listWorkspaces();
    var ws = {
      id: uid("WS"),
      name: name,
      ownerOrg: String(o.ownerOrg || name).trim(),
      currency: String(o.currency || "USD").trim().toUpperCase(),
      timezone: String(o.timezone || "UTC").trim(),
      jobPrefix: String(o.jobPrefix || "J").trim().toUpperCase(),
      reportIdentity: String(o.reportIdentity || (name + " — Dry-Docking Pack")).trim(),
      licenceTier: String(o.licenceTier || "Standard").trim(),
      maxVessels: Number(o.maxVessels) || 10,
      maxProjects: Number(o.maxProjects) || 20,
      renewalDate: String(o.renewalDate || "2027-12-31"),
      modules: Array.isArray(o.modules) && o.modules.length ? o.modules : ["Scope", "Tenders", "Execution", "Closeout", "Vault", "Letterhead"],
      supportGrants: [],
      configVersion: 2,
      createdAt: new Date().toISOString()
    };
    list.push(ws);
    saveWorkspaces(list);
    return { ok: true, workspace: ws };
  }

  function grantSupportAccess(wsId, opts) {
    var o = opts || {};
    var reason = String(o.reason || "").trim();
    var expiresAt = String(o.expiresAt || "").trim();
    if (!reason || !expiresAt) return { ok: false, error: "Reason and expiry date are required for support access." };
    var list = listWorkspaces();
    var ws = list.find(function (w) { return w.id === wsId; });
    if (!ws) return { ok: false, error: "Workspace not found." };
    ws.supportGrants = Array.isArray(ws.supportGrants) ? ws.supportGrants : [];
    var grant = {
      id: uid("SUP"),
      grantedBy: o.grantedBy || "ADMIN",
      reason: reason,
      expiresAt: expiresAt,
      grantedAt: new Date().toISOString(),
      revoked: false
    };
    ws.supportGrants.unshift(grant);
    saveWorkspaces(list);
    return { ok: true, grant: grant };
  }

  function defaultLetterhead(ws) {
    var w = ws || getActiveWorkspace();
    return {
      companyName: (w && w.ownerOrg) || "Valad Maritime Technical Management",
      tagline: "Shore Dry-Docking Operations & Technical Superintendency",
      address: "Suite 402, Maritime Trade Tower, Mumbai 400080, India",
      phone: "+91 22 4890 1200",
      email: "drydock.ops@valadmaritime.example",
      website: "www.valadmaritime.example",
      imoCompanyId: "IMO-CO-6049281",
      taxId: "GSTIN / VAT: 27AABCV1042M1Z5",
      bankDetails: "Bank: Standard Chartered Maritime Desk | SWIFT: SCBLINBB | A/C: 522-0481920-01 (USD)",
      signatoryName: "Capt. Vikram Deshmukh",
      signatoryTitle: "Fleet Technical Superintendent",
      accentColor: "#0a6c8a",
      footerText: "ISO 9001:2015 Controlled Document · Generated Offline via Xeros Docking OS",
      logoDataUrl: "",
      stampDataUrl: ""
    };
  }

  function getLetterheadConfig(wsId) {
    var id = wsId || getActiveWorkspaceId();
    var saved = safeParse(localStorage.getItem(LETTERHEAD_PREFIX + id), null);
    return Object.assign(defaultLetterhead(getActiveWorkspace()), saved || {});
  }

  function saveLetterheadConfig(patch, wsId) {
    var id = wsId || getActiveWorkspaceId();
    var next = Object.assign(getLetterheadConfig(id), patch || {});
    try { localStorage.setItem(LETTERHEAD_PREFIX + id, JSON.stringify(next)); } catch (e) {}
    return next;
  }

  /* -------------------- IndexedDB Binary File Vault (XerosVault) -------------------- */
  var memBlobFallback = {};

  function openVaultDb() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === "undefined") {
        return reject(new Error("IndexedDB unavailable"));
      }
      var req = indexedDB.open(VAULT_DB_NAME, 1);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(VAULT_STORE_NAME)) {
          db.createObjectStore(VAULT_STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("IndexedDB open failed")); };
    });
  }

  function getVaultMetaKey(wsId) {
    return VAULT_META_PREFIX + (wsId || getActiveWorkspaceId());
  }

  function listVaultDocs(wsId, filter) {
    var list = safeParse(localStorage.getItem(getVaultMetaKey(wsId)), []);
    if (!Array.isArray(list)) list = [];
    if (!filter) return list;
    return list.filter(function (d) {
      if (filter.eventId && d.eventId && d.eventId !== filter.eventId) return false;
      if (filter.entityType && d.entityType !== filter.entityType) return false;
      if (filter.entityId && d.entityId !== filter.entityId) return false;
      if (filter.category && filter.category !== "ALL" && d.category !== filter.category) return false;
      return true;
    });
  }

  function saveVaultMeta(list, wsId) {
    try { localStorage.setItem(getVaultMetaKey(wsId), JSON.stringify(list)); } catch (e) {}
  }

  function putVaultRecord(meta, dataUrl, wsId) {
    var id = meta.id || uid("DOC");
    var rec = Object.assign({
      id: id,
      workspaceId: wsId || getActiveWorkspaceId(),
      eventId: "",
      entityType: "EVENT",
      entityId: "",
      entityLabel: "",
      category: "Report",
      fileName: "document.txt",
      mime: "application/octet-stream",
      sizeBytes: 0,
      expiryDate: "",
      notes: "",
      uploadedBy: "SYSTEM",
      uploadedAt: new Date().toISOString()
    }, meta, { id: id });

    var list = listVaultDocs(rec.workspaceId);
    var idx = list.findIndex(function (x) { return x.id === id; });
    if (idx !== -1) list[idx] = rec;
    else list.unshift(rec);
    saveVaultMeta(list, rec.workspaceId);

    memBlobFallback[id] = dataUrl || "";

    return openVaultDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(VAULT_STORE_NAME, "readwrite");
        tx.objectStore(VAULT_STORE_NAME).put({ id: id, workspaceId: rec.workspaceId, dataUrl: dataUrl || "" });
        tx.oncomplete = function () { db.close(); resolve(rec); };
        tx.onerror = function () { db.close(); resolve(rec); };
      });
    }).catch(function () {
      return rec;
    });
  }

  function getVaultFileData(docId) {
    return openVaultDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(VAULT_STORE_NAME, "readonly");
        var req = tx.objectStore(VAULT_STORE_NAME).get(docId);
        req.onsuccess = function () {
          db.close();
          if (req.result && req.result.dataUrl) resolve(req.result.dataUrl);
          else resolve(memBlobFallback[docId] || "");
        };
        req.onerror = function () {
          db.close();
          resolve(memBlobFallback[docId] || "");
        };
      });
    }).catch(function () {
      return memBlobFallback[docId] || "";
    });
  }

  function deleteVaultDoc(docId, wsId) {
    var targetWs = wsId || getActiveWorkspaceId();
    var next = listVaultDocs(targetWs).filter(function (x) { return x.id !== docId; });
    saveVaultMeta(next, targetWs);
    delete memBlobFallback[docId];
    return openVaultDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(VAULT_STORE_NAME, "readwrite");
        tx.objectStore(VAULT_STORE_NAME).delete(docId);
        tx.oncomplete = function () { db.close(); resolve(true); };
        tx.onerror = function () { db.close(); resolve(true); };
      });
    }).catch(function () { return true; });
  }

  function seedDemoVaultDocs(wsId) {
    var targetWs = wsId || getActiveWorkspaceId();
    var svgPhoto = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">' +
      '<rect width="640" height="360" fill="#0d2238"/>' +
      '<rect x="24" y="24" width="592" height="312" rx="12" fill="#132f4c" stroke="#38bdf8" stroke-width="2"/>' +
      '<path d="M80 230 L560 230 L520 290 L120 290 Z" fill="#991b1b" stroke="#f8fafc" stroke-width="2"/>' +
      '<rect x="150" y="150" width="340" height="80" fill="#1e3a5f" stroke="#93c5fd" stroke-width="2"/>' +
      '<text x="320" y="95" fill="#f8fafc" font-family="Arial" font-size="22" font-weight="bold" text-anchor="middle">MT VALAD HORIZON — UNDERWATER HULL BLASTING</text>' +
      '<text x="320" y="128" fill="#38bdf8" font-family="monospace" font-size="14" text-anchor="middle">JOB J-043 · SA 2.5 PROFILE · DFT 260 MICRONS · WITNESSED DNV</text>' +
      '<text x="320" y="266" fill="#fef08a" font-family="monospace" font-size="13" text-anchor="middle">DEMO INSPECTION PHOTO · STORED IN OFFLINE INDEXEDDB VAULT</text>' +
      '</svg>'
    );
    var htmlInv = "data:text/html;charset=utf-8," + encodeURIComponent(
      '<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;padding:24px;color:#111;">' +
      '<h2 style="color:#0a6c8a;margin-top:0;">DRYDOCK WORLD YARD A — PROGRESS INVOICE #YRD-INV-2026-01</h2>' +
      '<p><strong>Vessel:</strong> MT VALAD HORIZON (IMO 9842110) | <strong>Project:</strong> DD-2026-HORIZON</p>' +
      '<table border="1" cellspacing="0" cellpadding="8" style="width:100%;border-collapse:collapse;">' +
      '<tr style="background:#eef4f8;"><th>Line Ref</th><th>Description</th><th>Allocated (USD)</th></tr>' +
      '<tr><td>J-043</td><td>100 m2 Underwater Hull Blasting & Epoxy Coating</td><td align="right">40,000.00</td></tr>' +
      '<tr><td>J-042</td><td>Ballast Valve BV-14 Overhaul (50% Milestone)</td><td align="right">20,000.00</td></tr>' +
      '<tr><td colspan="2" align="right"><strong>Net Invoice Total</strong></td><td align="right"><strong>60,000.00</strong></td></tr>' +
      '</table></body></html>'
    );
    var htmlCert = "data:text/html;charset=utf-8," + encodeURIComponent(
      '<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;padding:24px;color:#111;">' +
      '<h2 style="color:#0f7648;margin-top:0;">TRAKHEES / CIVIL DEFENCE — GAS-FREE & HOT WORK CLEARANCE</h2>' +
      '<p><strong>Certificate Ref:</strong> UAE-GF-2026-411 | <strong>Vessel:</strong> MT VALAD HORIZON</p>' +
      '<p><strong>Spaces Tested:</strong> Pump Room, COT-2P, Aft Peak | <strong>O2:</strong> 20.9% | <strong>LEL:</strong> 0% | <strong>H2S:</strong> 0 ppm</p>' +
      '<p><strong>Status:</strong> Safe for Men & Hot Work (Valid until 2027-01-15)</p></body></html>'
    );

    return Promise.all([
      putVaultRecord({
        id: "DOC-DEMO-INV1", eventId: "EVT-DEMO-01", entityType: "INVOICE", entityId: "INV-D1",
        entityLabel: "YRD-INV-2026-01", category: "Invoice", fileName: "YRD-INV-2026-01_Progress_Bill.html",
        mime: "text/html", sizeBytes: htmlInv.length, uploadedBy: "proc.fin",
        notes: "Balanced progress invoice mapped to J-043 & J-042"
      }, htmlInv, targetWs),
      putVaultRecord({
        id: "DOC-DEMO-PHOTO1", eventId: "EVT-DEMO-01", entityType: "JOB", entityId: "JOB-DEMO-02",
        entityLabel: "J-043", category: "Image", fileName: "J-043_Hull_Blasting_DFT_260um.svg",
        mime: "image/svg+xml", sizeBytes: svgPhoto.length, uploadedBy: "supt.dock",
        notes: "Post-blast SA 2.5 coating verification photo"
      }, svgPhoto, targetWs),
      putVaultRecord({
        id: "DOC-DEMO-CERT1", eventId: "EVT-DEMO-01", entityType: "CERTIFICATE", entityId: "UAE-GAS-FREE",
        entityLabel: "UAE Gas-Free Cert", category: "Certificate", fileName: "UAE_Trakhees_GasFree_411.html",
        mime: "text/html", sizeBytes: htmlCert.length, expiryDate: "2027-01-15", uploadedBy: "survey.cls",
        notes: "Issued by approved chemist for UAE dry-docking"
      }, htmlCert, targetWs)
    ]);
  }

  /* -------------------- Region-Aware Dry-Dock Certificate Compliance -------------------- */
  var REGION_LIST = [
    "UAE / Middle East",
    "Singapore",
    "India",
    "EU / UK",
    "China",
    "USA",
    "Turkey",
    "Global IMO / Class"
  ];

  var GLOBAL_CERTS = [
    { code: "IMO-DOCK-PLAN", name: "Class-Approved Docking Plan & Block Loading", authority: "Classification Society", mandatory: true, scope: "ALL" },
    { code: "IMO-IHM", name: "Inventory of Hazardous Materials (IHM Part I)", authority: "IMO HKC / Flag", mandatory: true, scope: "ALL" },
    { code: "IMO-AFS", name: "International Anti-Fouling System (AFS) Certificate", authority: "IMO / Class", mandatory: true, scope: "ALL" },
    { code: "IMO-IOPP", name: "IOPP & Sludge/Bilge Readiness Declaration", authority: "MARPOL Annex I", mandatory: true, scope: "ALL" },
    { code: "IMO-BWMC", name: "Ballast Water Management Certificate (BWMC)", authority: "IMO BWM Conv.", mandatory: true, scope: "ALL" },
    { code: "IMO-SAFCON", name: "Cargo Ship Safety Construction (SAFCON) & Load Line", authority: "Flag / Class", mandatory: true, scope: "Special Survey" }
  ];

  var REGIONAL_CERTS = {
    "UAE / Middle East": [
      { code: "UAE-TRAKHEES", name: "Trakhees / DMCA Port Dry-Docking Clearance", authority: "Dubai Port / Trakhees", mandatory: true },
      { code: "UAE-GAS-FREE", name: "Civil Defence / Approved Chemist Gas-Free Certificate", authority: "UAE Civil Defence", mandatory: true },
      { code: "UAE-SLOPS", name: "Port Authority Slops & Sludge Disposal Manifest", authority: "DP World / Port Env.", mandatory: true }
    ],
    "Singapore": [
      { code: "SG-MPA-HOT", name: "MPA Hot Work & Repair Permit", authority: "MPA Singapore", mandatory: true },
      { code: "SG-MOM-GAS", name: "MOM-Approved Safety Assessor Gas-Free Certificate", authority: "MOM Singapore", mandatory: true },
      { code: "SG-CSE", name: "Confined Space Entry Assessor Sign-Off (WSH Act)", authority: "MOM WSH", mandatory: true }
    ],
    "India": [
      { code: "IN-DGS-CLR", name: "DG Shipping / Port Trust Dry-Dock Entry Clearance", authority: "DG Shipping India", mandatory: true },
      { code: "IN-PESO-GAS", name: "PESO-Approved Chemist Gas-Free Certificate", authority: "PESO India", mandatory: true },
      { code: "IN-DOCK-LIFT", name: "Dock Safety Inspector Lifting Gear & Staging Cert", authority: "DGFASLI / Dock Safety", mandatory: true }
    ],
    "EU / UK": [
      { code: "EU-SRR-IHM", name: "EU Ship Recycling Regulation (EU SRR) IHM Statement", authority: "EU Flag / RO", mandatory: true },
      { code: "EU-BPR-PAINT", name: "EU Biocidal Products Regulation Hull Coating Compliance", authority: "ECHA / Port Env.", mandatory: true },
      { code: "EU-HSE-PTW", name: "Port State HSE Permit-to-Work & Waste Transfer Note", authority: "Local HSE / Harbour Master", mandatory: true }
    ],
    "China": [
      { code: "CN-MSA-NOTIF", name: "China MSA Dry-Docking & Repair Filing Notice", authority: "China MSA", mandatory: true },
      { code: "CN-CHEM-GAS", name: "MSA-Accredited Marine Chemist Gas-Free Certificate", authority: "China MSA Chemist", mandatory: true },
      { code: "CN-POLLUTION", name: "Hull Hydro-Blasting Waste Water & Anti-Pollution Permit", authority: "Local Ecology Bureau", mandatory: true }
    ],
    "USA": [
      { code: "US-NFPA-CHEM", name: "NFPA Certified Marine Chemist Certificate", authority: "NFPA / USCG", mandatory: true },
      { code: "US-OSHA-SCP", name: "OSHA Shipyard Competent Person (29 CFR 1915) Log", authority: "OSHA", mandatory: true },
      { code: "US-VGP-HULL", name: "USCG COI / EPA VGP Hull Coating & Washwater Permit", authority: "USCG / EPA", mandatory: true }
    ],
    "Turkey": [
      { code: "TR-HARBOUR", name: "Harbour Master (Liman Baskanligi) Dry-Dock Permit", authority: "Turkish Harbour Master", mandatory: true },
      { code: "TR-GAS-FREE", name: "Accredited Chemist Gas-Free & Hot Work Certificate", authority: "Tuzla / Yalova Authority", mandatory: true },
      { code: "TR-ENV-WASTE", name: "Ministry of Environment Hazardous Waste Transfer Form", authority: "MoEU Turkey", mandatory: true }
    ],
    "Global IMO / Class": []
  };

  var VESSEL_TYPE_CERTS = {
    "Tanker": [
      { code: "VSL-TNK-ESP", name: "Enhanced Survey Programme (ESP) Thickness Gauging Plan", authority: "Class (IACS UR Z10)", mandatory: true },
      { code: "VSL-TNK-IGS", name: "Inert Gas System (IGS) Purging & Tank Cleaning Cert", authority: "Master / Marine Chemist", mandatory: true }
    ],
    "Bulk": [
      { code: "VSL-BLK-ESP", name: "Bulk Carrier ESP Hold Structure & Hatch Cover UT Plan", authority: "Class (IACS UR Z10.2)", mandatory: true }
    ],
    "Gas": [
      { code: "VSL-GAS-IGC", name: "IGC Code Cryogenic Gas-Freeing & Warm-Up Certificate", authority: "Class / Gas Chemist", mandatory: true }
    ]
  };

  function detectRegion(ev) {
    if (!ev) return "Global IMO / Class";
    if (ev.dockRegion && REGION_LIST.indexOf(ev.dockRegion) !== -1) return ev.dockRegion;
    var text = (String(ev.appointedYard || "") + " " + String(ev.dockBerth || "") + " " + String(ev.dockingCode || "")).toLowerCase();
    if (text.indexOf("dubai") !== -1 || text.indexOf("uae") !== -1 || text.indexOf("bahrain") !== -1 || text.indexOf("drydock world") !== -1) return "UAE / Middle East";
    if (text.indexOf("singapore") !== -1 || text.indexOf("tuas") !== -1 || text.indexOf("keppel") !== -1 || text.indexOf("seatrium") !== -1) return "Singapore";
    if (text.indexOf("cochin") !== -1 || text.indexOf("mumbai") !== -1 || text.indexOf("pipavav") !== -1 || text.indexOf("india") !== -1) return "India";
    if (text.indexOf("tuzla") !== -1 || text.indexOf("yalova") !== -1 || text.indexOf("turkey") !== -1) return "Turkey";
    if (text.indexOf("shanghai") !== -1 || text.indexOf("zhoushan") !== -1 || text.indexOf("cosco") !== -1 || text.indexOf("china") !== -1) return "China";
    if (text.indexOf("rotterdam") !== -1 || text.indexOf("lisbon") !== -1 || text.indexOf("brest") !== -1 || text.indexOf("uk") !== -1) return "EU / UK";
    if (text.indexOf("norfolk") !== -1 || text.indexOf("galveston") !== -1 || text.indexOf("usa") !== -1) return "USA";

    var lat = Number(ev.lat), lng = Number(ev.lng);
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && (lat !== 0 || lng !== 0)) {
      if (lat >= 22 && lat <= 28 && lng >= 48 && lng <= 60) return "UAE / Middle East";
      if (lat >= 0.8 && lat <= 2.2 && lng >= 103 && lng <= 104.6) return "Singapore";
      if (lat >= 7 && lat <= 24 && lng >= 68 && lng <= 89) return "India";
      if (lat >= 36 && lat <= 42 && lng >= 26 && lng <= 32) return "Turkey";
      if (lat >= 18 && lat <= 42 && lng >= 108 && lng <= 125) return "China";
      if (lat >= 35 && lat <= 62 && lng >= -11 && lng <= 25) return "EU / UK";
      if (lat >= 24 && lat <= 49 && lng >= -125 && lng <= -66) return "USA";
    }
    return "Global IMO / Class";
  }

  function evaluateEventCompliance(ev, vessel, readinessList, vaultDocs) {
    var region = detectRegion(ev);
    var vType = String((vessel && vessel.vesselType) || "").toLowerCase();
    var scope = String((ev && ev.surveyScope) || "");
    var reqs = [];

    GLOBAL_CERTS.forEach(function (c) {
      if (c.scope === "ALL" || c.scope === scope) {
        reqs.push(Object.assign({ layer: "Global IMO / Class" }, c));
      }
    });
    (REGIONAL_CERTS[region] || []).forEach(function (c) {
      reqs.push(Object.assign({ layer: "Regional (" + region + ")" }, c));
    });
    if (vType.indexOf("tanker") !== -1) {
      VESSEL_TYPE_CERTS.Tanker.forEach(function (c) { reqs.push(Object.assign({ layer: "Vessel Type (Tanker)" }, c)); });
    } else if (vType.indexOf("bulk") !== -1) {
      VESSEL_TYPE_CERTS.Bulk.forEach(function (c) { reqs.push(Object.assign({ layer: "Vessel Type (Bulk)" }, c)); });
    } else if (vType.indexOf("gas") !== -1 || vType.indexOf("lng") !== -1 || vType.indexOf("lpg") !== -1) {
      VESSEL_TYPE_CERTS.Gas.forEach(function (c) { reqs.push(Object.assign({ layer: "Vessel Type (Gas)" }, c)); });
    }

    var evReadiness = (readinessList || []).filter(function (r) { return ev && r.eventId === ev.id && r.applicable !== false; });
    var evDocs = (vaultDocs || []).filter(function (d) { return ev && d.eventId === ev.id; });
    var today = todayIso();

    var items = reqs.map(function (req) {
      var matchedRdy = evReadiness.find(function (r) {
        return (r.certCode && r.certCode === req.code) ||
          String(r.checkType || "").toLowerCase().indexOf(req.name.toLowerCase().slice(0, 14)) !== -1 ||
          (req.code.indexOf("GAS") !== -1 && String(r.checkType || "").toLowerCase().indexOf("gas") !== -1) ||
          (req.code.indexOf("DOCK-PLAN") !== -1 && String(r.checkType || "").toLowerCase().indexOf("docking plan") !== -1) ||
          (req.code.indexOf("IHM") !== -1 && String(r.checkType || "").toLowerCase().indexOf("ihm") !== -1);
      });
      var matchedDoc = evDocs.find(function (d) {
        return d.entityId === req.code || (matchedRdy && d.entityId === matchedRdy.id);
      });

      var status = "Missing";
      var validUntil = (matchedRdy && matchedRdy.validUntil) || (matchedDoc && matchedDoc.expiryDate) || "";
      if (matchedRdy) {
        if (matchedRdy.status === "Expired" || matchedRdy.status === "Withdrawn" || isExpired(validUntil)) {
          status = "Expired";
        } else if (validUntil && daysBetween(today, validUntil) <= 14) {
          status = "Expiring Soon";
        } else {
          status = "Cleared";
        }
      } else if (matchedDoc) {
        if (validUntil && isExpired(validUntil)) status = "Expired";
        else status = "Cleared";
      }

      return Object.assign({}, req, {
        status: status,
        validUntil: validUntil,
        permitRef: (matchedRdy && matchedRdy.permitRef) || (matchedDoc && matchedDoc.fileName) || "",
        readinessId: matchedRdy ? matchedRdy.id : "",
        docId: matchedDoc ? matchedDoc.id : ""
      });
    });

    return {
      region: region,
      total: items.length,
      cleared: items.filter(function (x) { return x.status === "Cleared"; }).length,
      expiring: items.filter(function (x) { return x.status === "Expiring Soon"; }).length,
      expired: items.filter(function (x) { return x.status === "Expired"; }).length,
      missing: items.filter(function (x) { return x.status === "Missing"; }).length,
      items: items
    };
  }

  /* -------------------- Historical Yard Fitment & Repeat-Vessel Engine -------------------- */
  function analyzeHistoricalFitment(targetVessel, currentEventId, stateObj) {
    var st = stateObj || {};
    var vessels = Array.isArray(st.vessels) ? st.vessels : [];
    var events = Array.isArray(st.events) ? st.events : [];
    var jobs = Array.isArray(st.jobs) ? st.jobs : [];
    var vos = Array.isArray(st.variations) ? st.variations : [];
    var milestones = Array.isArray(st.milestones) ? st.milestones : [];

    if (!targetVessel) return { repeatEvents: [], similarFitments: [] };

    function summarizePastEvent(ev, vsl) {
      var evJobs = jobs.filter(function (j) { return j.eventId === ev.id; });
      var evVos = vos.filter(function (v) { return v.eventId === ev.id; });
      var evMs = milestones.filter(function (m) { return m.eventId === ev.id; });
      var award = evJobs.reduce(function (s, j) { return s + (Number(j.awardedAmount) || 0); }, 0);
      var voNet = evVos.filter(function (v) { return ["Approved", "Instructed", "Reconciled"].indexOf(v.status) !== -1; })
        .reduce(function (s, v) { return s + (Number(v.costDelta) || 0); }, 0);
      var overrunPct = award > 0 ? round2((voNet / award) * 100) : 0;
      var offhire = calcOffHireExposure(evMs, ev.dailyOffhireRate);
      var fit = checkDockFitment(targetVessel, ev);
      var loaMargin = ev.dockMaxLoa ? round2(Number(ev.dockMaxLoa) - Number(targetVessel.loa || 0)) : null;
      var beamMargin = ev.dockMaxBeam ? round2(Number(ev.dockMaxBeam) - Number(targetVessel.beam || 0)) : null;
      var draftMargin = ev.dockMaxDraft ? round2(Number(ev.dockMaxDraft) - Number(targetVessel.draft || 0)) : null;

      return {
        eventId: ev.id,
        dockingCode: ev.dockingCode,
        vesselName: vsl ? vsl.name : "Unknown",
        vesselImo: vsl ? vsl.imo : "",
        vesselType: vsl ? vsl.vesselType : "",
        vesselDims: vsl ? (vsl.loa + "m × " + vsl.beam + "m × " + vsl.draft + "m") : "—",
        yardName: ev.appointedYard || "Unassigned Yard",
        dockBerth: ev.dockBerth || "—",
        region: detectRegion(ev),
        surveyScope: ev.surveyScope || "—",
        jobCount: evJobs.length,
        awardTotal: round2(award),
        voOverrunPct: overrunPct,
        slipDays: offhire.slipDays,
        fitsTarget: fit.fits,
        fitIssues: fit.issues,
        loaMargin: loaMargin,
        beamMargin: beamMargin,
        draftMargin: draftMargin
      };
    }

    var repeatEvents = [];
    var similarFitments = [];

    events.forEach(function (ev) {
      if (ev.id === currentEventId) return;
      var evVessel = vessels.find(function (v) { return v.id === ev.vesselId; });
      if (!evVessel) return;

      var isSameVessel = evVessel.id === targetVessel.id ||
        (targetVessel.imo && evVessel.imo && String(targetVessel.imo).trim() === String(evVessel.imo).trim());

      if (isSameVessel) {
        repeatEvents.push(summarizePastEvent(ev, evVessel));
        return;
      }

      var loaDiff = targetVessel.loa && evVessel.loa ? Math.abs(evVessel.loa - targetVessel.loa) / targetVessel.loa : 1;
      var beamDiff = targetVessel.beam && evVessel.beam ? Math.abs(evVessel.beam - targetVessel.beam) / targetVessel.beam : 1;
      var sameType = String(targetVessel.vesselType || "").toLowerCase() === String(evVessel.vesselType || "").toLowerCase();
      var fitCheck = checkDockFitment(targetVessel, ev);

      if ((loaDiff <= 0.12 && beamDiff <= 0.12) || (sameType && fitCheck.fits)) {
        similarFitments.push(summarizePastEvent(ev, evVessel));
      }
    });

    return {
      repeatEvents: repeatEvents,
      similarFitments: similarFitments
    };
  }

  /* -------------------- Enlarged Full-Feature Demo Seed -------------------- */
  function buildDemoSeed(wsId) {
    var v1 = "VSL-DEMO-01";
    var v2 = "VSL-DEMO-02";
    var v3 = "VSL-DEMO-03";
    var v4 = "VSL-DEMO-04";

    var eActive = "EVT-DEMO-01";
    var eHist = "EVT-DEMO-HIST-2024";
    var eIndia = "EVT-DEMO-INDIA-2026";

    var j1 = "JOB-DEMO-01";
    var j2 = "JOB-DEMO-02";
    var j3 = "JOB-DEMO-03";
    var j4 = "JOB-DEMO-04";
    var j5 = "JOB-DEMO-05";
    var j6 = "JOB-DEMO-06";
    var jHist1 = "JOB-HIST-01";
    var jHist2 = "JOB-HIST-02";
    var jInd1 = "JOB-IND-01";

    return {
      vessels: [
        { id: v1, name: "MT VALAD HORIZON", imo: "9842110", owner: "Horizon Tankers Ltd", vesselType: "Product Tanker", classSociety: "DNV", loa: 183.0, beam: 32.2, draft: 11.4 },
        { id: v2, name: "MT VALAD MERIDIAN", imo: "9842122", owner: "Horizon Tankers Ltd", vesselType: "Product Tanker", classSociety: "DNV", loa: 185.0, beam: 32.2, draft: 11.5 },
        { id: v3, name: "MV BHARAT CREST", imo: "9731044", owner: "Deccan Bulk Shipping", vesselType: "Bulk Carrier", classSociety: "LR", loa: 190.0, beam: 32.3, draft: 12.1 },
        { id: v4, name: "MT ARABIAN GULF", imo: "9688421", owner: "Gulf Energy Carriers", vesselType: "Crude Tanker", classSociety: "ABS", loa: 248.0, beam: 44.0, draft: 14.2 }
      ],
      events: [
        {
          id: eActive, workspaceId: wsId || "WS-DEFAULT", vesselId: v1, dockingCode: "DD-2026-HORIZON",
          dockRegion: "UAE / Middle East", surveyScope: "Special Survey", sponsor: "Technical Director",
          appointedYard: "Drydock World Yard A", dockBerth: "Graving Dock 2",
          dockMaxLoa: 240, dockMaxBeam: 40, dockMaxDraft: 12.5,
          currency: "USD", yardTimezone: "UTC+04:00", targetBudget: 145000, dailyOffhireRate: 18500,
          ownerDirectCosts: 14000, lat: 25.2528, lng: 55.2708
        },
        {
          id: eHist, workspaceId: wsId || "WS-DEFAULT", vesselId: v1, dockingCode: "DD-2024-HORIZON",
          dockRegion: "Singapore", surveyScope: "Intermediate Survey", sponsor: "Fleet Manager",
          appointedYard: "Keppel Tuas Shipyard", dockBerth: "Tuas Dock 1",
          dockMaxLoa: 250, dockMaxBeam: 42, dockMaxDraft: 13.0,
          currency: "USD", yardTimezone: "UTC+08:00", targetBudget: 115000, dailyOffhireRate: 17000,
          ownerDirectCosts: 9500, lat: 1.2644, lng: 103.6352
        },
        {
          id: eIndia, workspaceId: wsId || "WS-DEFAULT", vesselId: v3, dockingCode: "DD-2026-CREST",
          dockRegion: "India", surveyScope: "Special Survey", sponsor: "Operations VP",
          appointedYard: "Cochin Shipyard Limited", dockBerth: "Dry Dock 1",
          dockMaxLoa: 255, dockMaxBeam: 42.8, dockMaxDraft: 12.8,
          currency: "USD", yardTimezone: "UTC+05:30", targetBudget: 165000, dailyOffhireRate: 15500,
          ownerDirectCosts: 11000, lat: 9.9562, lng: 76.2903
        }
      ],
      milestones: [
        { id: "MS-D1", eventId: eActive, type: "Arrival", baselineDate: "2026-12-01", forecastDate: "2026-12-01", actualDate: "2026-12-01", notes: "Arrived on schedule; gas-freeing commenced" },
        { id: "MS-D2", eventId: eActive, type: "Dock Entry", baselineDate: "2026-12-03", forecastDate: "2026-12-03", actualDate: "2026-12-03", notes: "Keel blocks verified by DNV & Supt" },
        { id: "MS-D3", eventId: eActive, type: "Undocking", baselineDate: "2026-12-18", forecastDate: "2026-12-20", actualDate: "", notes: "2-day forecast slip on coating cure & BV-14 seal" },
        { id: "MS-D4", eventId: eActive, type: "Redelivery", baselineDate: "2026-12-21", forecastDate: "2026-12-23", actualDate: "", notes: "Pending sea trials & cargo pump test" },
        { id: "MS-H1", eventId: eHist, type: "Dock Entry", baselineDate: "2024-06-05", forecastDate: "2024-06-05", actualDate: "2024-06-05", notes: "Tuas Dock 1" },
        { id: "MS-H2", eventId: eHist, type: "Redelivery", baselineDate: "2024-06-19", forecastDate: "2024-06-20", actualDate: "2024-06-20", notes: "1-day minor slip" },
        { id: "MS-I1", eventId: eIndia, type: "Arrival", baselineDate: "2027-02-10", forecastDate: "2027-02-10", actualDate: "", notes: "Planned Q1 arrival" }
      ],
      nominations: [
        { id: "NOM-D1", eventId: eActive, sourceType: "Ship Defect", equipmentTag: "BV-14", description: "Ballast valve BV-14 overhaul in pump room", urgency: "High", disposition: "Included", sourceLinks: ["PMS-WO-4410"] },
        { id: "NOM-D2", eventId: eActive, sourceType: "Survey Item", equipmentTag: "COT-2P", description: "Cargo Oil Tank 2P bulkhead steel gauging & spot coating", urgency: "Critical", disposition: "Pending", sourceLinks: ["ESP-2026-02"] },
        { id: "NOM-D3", eventId: eActive, sourceType: "Maintenance Job", equipmentTag: "ME-TC1", description: "Main Engine Turbocharger #1 rotor balancing & bearing renewal", urgency: "High", disposition: "Included", sourceLinks: ["PMS-WO-4489"] },
        { id: "NOM-D4", eventId: eActive, sourceType: "Owner Project", equipmentTag: "SW-COOL", description: "Sea chest grating renewal & sacrificial zinc anodes", urgency: "Normal", disposition: "Merged", mergedIntoJob: "J-043", sourceLinks: ["OWN-2026-11"] },
        { id: "NOM-D5", eventId: eActive, sourceType: "Ship Defect", equipmentTag: "AC-CHIL2", description: "Accommodation chiller #2 condenser tube chemical cleaning", urgency: "Normal", disposition: "Deferred", deferOwner: "Chief Engineer", deferReviewDate: "2027-03-15", deferReason: "Can be completed afloat at next discharge port", sourceLinks: ["DEF-992"] },
        { id: "NOM-D6", eventId: eActive, sourceType: "Standard Service", equipmentTag: "GYRO-2", description: "Bridge gyro repeater cosmetic bezel replacement", urgency: "Normal", disposition: "Rejected", sourceLinks: ["DEF-915"] }
      ],
      jobs: [
        {
          id: j1, eventId: eActive, jobNumber: "J-042", revision: 2, category: "Machinery", equipmentTag: "BV-14",
          spaceId: "Pump Room", title: "Ballast valve BV-14 removal, workshop overhaul, refit & pressure test",
          supplySplit: "Owner Materials / Yard Labor", complianceTags: "ISO-9001, Class", internalEstimate: 22000,
          awardedAmount: 24000, scopeStatus: "Issued", executionStatus: "In Progress", progressPct: 60,
          isBlocked: true, blockerReason: "Awaiting owner-supplied Viton seal kit", blockerOwner: "Procurement",
          affectedMilestone: "Undocking", instructionsPdf: null, sourceRefs: ["PMS-WO-4410"]
        },
        {
          id: j2, eventId: eActive, jobNumber: "J-043", revision: 1, category: "Hull/Coating", equipmentTag: "HULL-UW",
          spaceId: "Underwater Hull", title: "100 m2 underwater hull blasting, epoxy coating & sea chest anodes including staging",
          supplySplit: "Yard All", complianceTags: "ISO-8501, Class, AFS", internalEstimate: 38000,
          awardedAmount: 40000, scopeStatus: "Issued", executionStatus: "Owner Accepted", progressPct: 100,
          isBlocked: false, blockerReason: "", blockerOwner: "", affectedMilestone: "", instructionsPdf: null, sourceRefs: ["STD-COAT-01", "OWN-2026-11"]
        },
        {
          id: j3, eventId: eActive, jobNumber: "J-044", revision: 1, category: "Steel", equipmentTag: "COT-2P",
          spaceId: "Cargo Tank 2P", title: "2.4 MT under-deck longitudinal stiffener steel renewal & vacuum box test",
          supplySplit: "Yard All", complianceTags: "IACS UR Z10, Class", internalEstimate: 19500,
          awardedAmount: 21000, scopeStatus: "Issued", executionStatus: "Reported Complete", progressPct: 95,
          isBlocked: false, blockerReason: "", blockerOwner: "", affectedMilestone: "", instructionsPdf: null, sourceRefs: ["ESP-2026-01"]
        },
        {
          id: j4, eventId: eActive, jobNumber: "J-045", revision: 1, category: "Machinery", equipmentTag: "TAILSHAFT",
          spaceId: "Stern Tube", title: "Tailshaft withdrawal, sterntube simplex seal renewal & rudder clearance check",
          supplySplit: "Owner Materials / Yard Labor", complianceTags: "Class Special Survey", internalEstimate: 15000,
          awardedAmount: 15000, scopeStatus: "Approved", executionStatus: "Released", progressPct: 25,
          isBlocked: false, blockerReason: "", blockerOwner: "", affectedMilestone: "", instructionsPdf: null, sourceRefs: ["CLS-SS-2026"]
        },
        {
          id: j5, eventId: eActive, jobNumber: "J-046", revision: 1, category: "Electrical", equipmentTag: "MSB-440V",
          spaceId: "Engine Control Room", title: "Main switchboard 440V breaker thermography, cleaning & megger insulation test",
          supplySplit: "Yard All", complianceTags: "IEC-60092, Class", internalEstimate: 6500,
          awardedAmount: 0, scopeStatus: "Technical Review", executionStatus: "Planned", progressPct: 0,
          isBlocked: false, blockerReason: "", blockerOwner: "", affectedMilestone: "", instructionsPdf: null, sourceRefs: ["PMS-WO-4501"]
        },
        {
          id: j6, eventId: eActive, jobNumber: "J-047", revision: 1, category: "Automation", equipmentTag: "ODME-01",
          spaceId: "Cargo Control Room", title: "Oil Discharge Monitoring Equipment (ODME) calibration & MARPOL class witness",
          supplySplit: "Owner All", complianceTags: "MARPOL Annex I", internalEstimate: 4800,
          awardedAmount: 0, scopeStatus: "Draft", executionStatus: "Planned", progressPct: 0,
          isBlocked: false, blockerReason: "", blockerOwner: "", affectedMilestone: "", instructionsPdf: null, sourceRefs: ["MARPOL-2026"]
        },
        {
          id: jHist1, eventId: eHist, jobNumber: "J-011", revision: 1, category: "Hull/Coating", equipmentTag: "HULL-UW",
          spaceId: "Underwater Hull", title: "Full flat-bottom hydro-washing, touch-up anti-corrosive & silicone anti-fouling",
          supplySplit: "Yard All", complianceTags: "ISO-8501, AFS", internalEstimate: 54000,
          awardedAmount: 58000, scopeStatus: "Issued", executionStatus: "Owner Accepted", progressPct: 100,
          isBlocked: false, blockerReason: "", blockerOwner: "", affectedMilestone: "", instructionsPdf: null, sourceRefs: ["DD-2024"]
        },
        {
          id: jHist2, eventId: eHist, jobNumber: "J-012", revision: 1, category: "Machinery", equipmentTag: "SEACHEST",
          spaceId: "Engine Room", title: "Overhaul 14 shipside sea valves & pressure test to 1.5x working pressure",
          supplySplit: "Owner Materials / Yard Labor", complianceTags: "Class", internalEstimate: 31000,
          awardedAmount: 34000, scopeStatus: "Issued", executionStatus: "Owner Accepted", progressPct: 100,
          isBlocked: false, blockerReason: "", blockerOwner: "", affectedMilestone: "", instructionsPdf: null, sourceRefs: ["DD-2024"]
        },
        {
          id: jInd1, eventId: eIndia, jobNumber: "J-001", revision: 1, category: "Steel", equipmentTag: "HOLD-3",
          spaceId: "Cargo Hold #3", title: "Hatch coaming compression bar renewal & ultrasonic hose tightness test",
          supplySplit: "Yard All", complianceTags: "LR ESP", internalEstimate: 28000,
          awardedAmount: 0, scopeStatus: "Draft", executionStatus: "Planned", progressPct: 0,
          isBlocked: false, blockerReason: "", blockerOwner: "", affectedMilestone: "", instructionsPdf: null, sourceRefs: ["ESP-BLK-03"]
        }
      ],
      jobRevisions: [
        { id: "REV-D1", jobId: j1, jobNumber: "J-042", revNumber: 1, title: "Ballast valve BV-14 overhaul & refit", supplySplit: "Yard All", lockedAt: "2026-11-15T09:00:00.000Z" },
        { id: "REV-D2", jobId: j1, jobNumber: "J-042", revNumber: 2, title: "Ballast valve BV-14 removal, workshop overhaul, refit & pressure test", supplySplit: "Owner Materials / Yard Labor", lockedAt: "2026-11-20T09:00:00.000Z" },
        { id: "REV-D3", jobId: j2, jobNumber: "J-043", revNumber: 1, title: "100 m2 underwater hull blasting, epoxy coating & sea chest anodes including staging", supplySplit: "Yard All", lockedAt: "2026-11-20T09:05:00.000Z" }
      ],
      activities: [
        { id: "ACT-D1", eventId: eActive, jobNumber: "J-042", title: "Isolate ballast line & remove BV-14", durationDays: 2, predecessorId: "", owner: "Yard Mechanical" },
        { id: "ACT-D2", eventId: eActive, jobNumber: "J-042", title: "Install Viton seal kit & hydro test", durationDays: 1, predecessorId: "ACT-D1", owner: "Yard Mechanical" },
        { id: "ACT-D3", eventId: eActive, jobNumber: "J-044", title: "Crop & renew 2.4 MT stiffeners COT-2P", durationDays: 4, predecessorId: "", owner: "Yard Steel Team" },
        { id: "ACT-D4", eventId: eActive, jobNumber: "J-044", title: "NDT MPI & vacuum box class witness", durationDays: 1, predecessorId: "ACT-D3", owner: "DNV Surveyor" }
      ],
      bids: [
        {
          id: "BID-D1", eventId: eActive, yardName: "Drydock World Yard A", specRev: 2,
          offeredSlot: "2026-12-03", dockDays: 15, baseSubtotal: 100000, stagingAdjustment: 0,
          steamingDays: 1, steamingCost: 14000, quotedTotalBase: 100000, currency: "USD",
          exchangeRate: 1, hasBlankLines: false, exclusions: "All staging, craneage & shore power included",
          pastPerformanceScore: 92
        },
        {
          id: "BID-D2", eventId: eActive, yardName: "Harbor Repair Yard B", specRev: 2,
          offeredSlot: "2026-12-05", dockDays: 18, baseSubtotal: 92000, stagingAdjustment: 8500,
          steamingDays: 2, steamingCost: 22000, quotedTotalBase: 100500, currency: "USD",
          exchangeRate: 1, hasBlankLines: false, exclusions: "Staging (+6,000) & wharf crane (+2,500) priced separately",
          pastPerformanceScore: 79
        },
        {
          id: "BID-D3", eventId: eActive, yardName: "Gulf Marine Yard C", specRev: 1,
          offeredSlot: "2026-12-08", dockDays: 16, baseSubtotal: 88000, stagingAdjustment: 4000,
          steamingDays: 1.5, steamingCost: 18000, quotedTotalBase: 92000, currency: "USD",
          exchangeRate: 1, hasBlankLines: true, exclusions: "Blank pricing on J-044 steel & gas-freeing",
          pastPerformanceScore: 74
        }
      ],
      variations: [
        { id: "VO-D1", eventId: eActive, voNumber: "VO-001", jobNumber: "J-042", voType: "Addition", costDelta: 8000, daysDelta: 1, description: "Spindle machining and seat build-up found on opening", status: "Approved" },
        { id: "VO-D2", eventId: eActive, voNumber: "VO-002", jobNumber: "J-043", voType: "Omission", costDelta: -3000, daysDelta: 0, description: "Reduced spot blast area on boot-top", status: "Approved" },
        { id: "VO-D3", eventId: eActive, voNumber: "VO-003", jobNumber: "J-042", voType: "Addition", costDelta: 2000, daysDelta: 1, description: "Additional flange bolts & spiral-wound gasket set", status: "Reviewed" },
        { id: "VO-D4", eventId: eActive, voNumber: "VO-004", jobNumber: "J-044", voType: "Addition", costDelta: 6500, daysDelta: 1, description: "Extra 680 kg corroded web frame renewal in COT-2P", status: "Instructed" },
        { id: "VO-D5", eventId: eActive, voNumber: "VO-005", jobNumber: "J-045", voType: "Zero-Cost Time", costDelta: 0, daysDelta: 1, description: "Weather hold during tailshaft crane lift", status: "Reviewed" },
        { id: "VO-H1", eventId: eHist, voNumber: "VO-2024-01", jobNumber: "J-012", voType: "Addition", costDelta: 7400, daysDelta: 1, description: "Overboard valve seat renewal", status: "Reconciled" }
      ],
      invoices: [
        {
          id: "INV-D1", eventId: eActive, invoiceNumber: "YRD-INV-2026-01", invoiceType: "Progress Invoice",
          netAmount: 60000, allocatedAmount: 60000, disputedAmount: 0, retentionAmount: 3000, creditOffset: 0,
          status: "Approved for Payment", vaultDocId: "DOC-DEMO-INV1",
          allocations: [
            { ref: "J-043", label: "Underwater hull blasting & coating", amount: 40000 },
            { ref: "J-042", label: "Ballast valve BV-14 overhaul (milestone)", amount: 20000 }
          ]
        },
        {
          id: "INV-D2", eventId: eActive, invoiceNumber: "YRD-INV-2026-02", invoiceType: "Progress Invoice",
          netAmount: 29500, allocatedAmount: 21000, disputedAmount: 4000, retentionAmount: 1050, creditOffset: 0,
          status: "Reconciling", vaultDocId: "",
          allocations: [
            { ref: "J-044", label: "COT-2P steel renewal base scope", amount: 21000 }
          ]
        },
        {
          id: "INV-D3", eventId: eActive, invoiceNumber: "YRD-CRN-2026-01", invoiceType: "Credit Note",
          netAmount: -3000, allocatedAmount: -3000, disputedAmount: 0, retentionAmount: 0, creditOffset: 0,
          status: "Approved for Payment", vaultDocId: "",
          allocations: [
            { ref: "VO-002", label: "Boot-top blast area omission credit", amount: -3000 }
          ]
        }
      ],
      materials: [
        { id: "MAT-D1", eventId: eActive, jobNumber: "J-042", supplyOwner: "Owner Supply", itemName: "BV-14 Viton Seal Kit", qtyRequired: 2, qtyReceived: 1, etaDate: "2026-12-29", status: "Partial Receipt" },
        { id: "MAT-D2", eventId: eActive, jobNumber: "J-045", supplyOwner: "Owner Supply", itemName: "Simplex Aft Sterntube Seal Ring Set", qtyRequired: 1, qtyReceived: 1, etaDate: "2026-12-02", status: "Delivered Onboard" },
        { id: "MAT-D3", eventId: eActive, jobNumber: "J-044", supplyOwner: "Yard Supply", itemName: "Grade AH36 Marine Steel Plate 12mm (MT)", qtyRequired: 3, qtyReceived: 3, etaDate: "2026-12-04", status: "Delivered Onboard" }
      ],
      readiness: [
        { id: "RDY-D1", eventId: eActive, certCode: "UAE-GAS-FREE", checkType: "Gas-Free & Confined Space Entry", jobNumber: "J-042", permitRef: "UAE-GF-2026-411", validUntil: "2027-01-15", status: "Cleared", reviewer: "Chief Officer / Chemist", applicable: true },
        { id: "RDY-D2", eventId: eActive, certCode: "IMO-DOCK-PLAN", checkType: "Docking Plan Revision", jobNumber: "", permitRef: "DNV-DP-9842110-R4", validUntil: "2028-06-30", status: "Cleared", reviewer: "DNV Surveyor", applicable: true },
        { id: "RDY-D3", eventId: eActive, certCode: "UAE-TRAKHEES", checkType: "Trakhees / DMCA Dry-Dock Clearance", jobNumber: "", permitRef: "TRK-2026-8841", validUntil: "2027-01-20", status: "Cleared", reviewer: "Port Authority", applicable: true },
        { id: "RDY-D4", eventId: eActive, certCode: "IMO-IHM", checkType: "IHM / Hazmat Check", jobNumber: "J-044", permitRef: "IHM-2025-110", validUntil: "2026-12-10", status: "Expired", reviewer: "Yard Safety Officer", applicable: true }
      ],
      inspections: [
        { id: "TST-D1", eventId: eActive, jobNumber: "J-043", attempt: 1, criterion: "DFT Coating Gauge 250 microns", witness: "DNV Surveyor", result: "Passed" },
        { id: "TST-D2", eventId: eActive, jobNumber: "J-044", attempt: 1, criterion: "Vacuum Box & MPI Weld Seam Test", witness: "DNV Surveyor", result: "Failed" },
        { id: "TST-D3", eventId: eActive, jobNumber: "J-044", attempt: 2, criterion: "Vacuum Box & MPI Retest After Weld Grind/Re-Weld", witness: "DNV Surveyor", result: "Passed" }
      ],
      punchWarranty: [
        { id: "PNW-D1", eventId: eActive, recordType: "Carryover Punch Item", jobNumber: "J-042", owner: "Chief Engineer", dueDate: "2027-01-15", description: "Recheck gland packing after 48h sea operation", status: "Open", warrantyEnd: "2027-12-21" },
        { id: "PNW-D2", eventId: eActive, recordType: "Warranty Claim", jobNumber: "J-043", owner: "Drydock World Yard A", dueDate: "2027-06-30", description: "12-month underwater epoxy blistering warranty coverage", status: "Open", warrantyEnd: "2027-12-21" }
      ],
      auditLogs: [
        { id: "AUD-D1", utcTimestamp: new Date().toISOString(), actorId: "owner.xeros", role: "Customer project engineer", entity: "DEMO", action: "LOAD_FULL_SANDBOX", details: "Loaded enlarged multi-vessel & multi-region demo workspace", prevHash: "GENESIS", chainHash: hashChain("GENESIS|DEMO|FULL") }
      ]
    };
  }

  /* -------------------- Auth & Role Governance -------------------- */
  function makeAccountRecord(opts) {
    var id = String(opts.loginId || "").trim();
    var pass = String(opts.password || "");
    var roleList = Array.isArray(opts.roles) && opts.roles.length ? opts.roles : [opts.role];
    return {
      loginId: id,
      displayName: String(opts.displayName || "").trim(),
      passwordHash: hashChain(id.toLowerCase() + "::" + pass),
      role: opts.role,
      assignedRole: opts.role,
      roles: opts.isOwnerMaster ? ROLES.slice() : roleList,
      isOwnerMaster: Boolean(opts.isOwnerMaster),
      orgId: String(opts.orgId || "").trim(),
      workspaceIds: Array.isArray(opts.workspaceIds) ? opts.workspaceIds : [],
      vesselIds: Array.isArray(opts.vesselIds) ? opts.vesselIds : [],
      eventIds: Array.isArray(opts.eventIds) ? opts.eventIds : [],
      approvalLimit: Number(opts.approvalLimit) || 0,
      deputyForId: String(opts.deputyForId || "").trim(),
      deputyFrom: String(opts.deputyFrom || "").trim(),
      deputyUntil: String(opts.deputyUntil || "").trim(),
      active: opts.active !== false,
      createdAt: new Date().toISOString()
    };
  }

  function buildSeedUsers() {
    return [
      makeAccountRecord({ loginId: "owner.xeros", displayName: "Owner Master", password: "Owner#2026", role: "Customer project engineer", isOwnerMaster: true, orgId: "XEROS-OWNER", approvalLimit: 999999999 }),
      makeAccountRecord({ loginId: "cpe.user", displayName: "Project Engineer", password: "Cpe#2026", role: "Customer project engineer", orgId: "OWNER-OPS" }),
      makeAccountRecord({ loginId: "master.ship", displayName: "Vessel Master", password: "Master#2026", role: "Master and ship staff", orgId: "VESSEL-CMD" }),
      makeAccountRecord({ loginId: "supt.dock", displayName: "Superintendent", password: "Supt#2026", role: "Superintendent", orgId: "OWNER-SUPT", approvalLimit: 1000000 }),
      makeAccountRecord({ loginId: "proc.fin", displayName: "Procurement Lead", password: "Proc#2026", role: "Procurement and finance", orgId: "OWNER-FIN", approvalLimit: 5000000 }),
      makeAccountRecord({ loginId: "yard.exec", displayName: "Drydock World Yard A", password: "Yard#2026", role: "Shipyard and contractors", orgId: "Drydock World Yard A" }),
      makeAccountRecord({ loginId: "survey.cls", displayName: "Class Surveyor", password: "Survey#2026", role: "Surveyor or witness", orgId: "CLASS-SURVEY" }),
      makeAccountRecord({ loginId: "admin.aud", displayName: "Admin & Auditor", password: "Audit#2026", role: "Administrator and auditor", orgId: "XEROS-AUDIT" })
    ];
  }

  function loadAuth() {
    var parsed = safeParse(localStorage.getItem(AUTH_KEY), null);
    if (!parsed) {
      var fresh = { users: buildSeedUsers(), session: null, securityLog: [] };
      saveAuth(fresh);
      return fresh;
    }
    var users = Array.isArray(parsed.users) && parsed.users.length ? parsed.users : buildSeedUsers();
    return {
      users: users,
      session: parsed.session || null,
      securityLog: Array.isArray(parsed.securityLog) ? parsed.securityLog : []
    };
  }

  function saveAuth(auth) {
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); } catch (e) {}
  }

  function logSecurity(auth, actorId, role, action, detail) {
    auth.securityLog.unshift({
      id: uid("SEC"),
      utcTimestamp: new Date().toISOString(),
      actorId: actorId || "UNAUTHENTICATED",
      role: role || "",
      action: action,
      detail: detail || ""
    });
  }

  function loginWithCredentials(loginId, password) {
    var cleanId = String(loginId || "").trim();
    var cleanPass = String(password || "");
    var auth = loadAuth();
    var match = null;
    var i;
    for (i = 0; i < auth.users.length; i++) {
      var u = auth.users[i];
      if (
        u.active !== false &&
        u.loginId.toLowerCase() === cleanId.toLowerCase() &&
        u.passwordHash === hashChain(u.loginId.toLowerCase() + "::" + cleanPass)
      ) {
        match = u;
        break;
      }
    }
    if (!match) {
      logSecurity(auth, cleanId || "UNKNOWN", "", "LOGIN_FAILED", "Invalid login ID or password");
      saveAuth(auth);
      return { ok: false, error: "Invalid login ID or password." };
    }
    var isOwner = Boolean(match.isOwnerMaster);
    var allowedRoles = isOwner ? ROLES.slice() : (Array.isArray(match.roles) && match.roles.length ? match.roles.slice() : [match.role]);
    auth.session = {
      loginId: match.loginId,
      displayName: match.displayName || "",
      role: match.role,
      assignedRole: match.role,
      allowedRoles: allowedRoles,
      isOwnerMaster: isOwner,
      orgId: match.orgId || "",
      workspaceIds: Array.isArray(match.workspaceIds) ? match.workspaceIds : [],
      vesselIds: Array.isArray(match.vesselIds) ? match.vesselIds : [],
      eventIds: Array.isArray(match.eventIds) ? match.eventIds : [],
      approvalLimit: Number(match.approvalLimit) || 0,
      deputyForId: match.deputyForId || "",
      deputyFrom: match.deputyFrom || "",
      deputyUntil: match.deputyUntil || "",
      loggedInAt: new Date().toISOString()
    };
    logSecurity(auth, match.loginId, match.role, "LOGIN_SUCCESS", isOwner ? "Owner session started" : "Role session started");
    saveAuth(auth);
    return { ok: true, session: auth.session };
  }

  function switchActiveRole(nextRole) {
    if (ROLES.indexOf(nextRole) === -1) return { ok: false, error: "Invalid role." };
    var auth = loadAuth();
    if (!auth.session) return { ok: false, error: "Not signed in." };
    var allowed = auth.session.isOwnerMaster ? ROLES : (auth.session.allowedRoles || [auth.session.assignedRole]);
    if (allowed.indexOf(nextRole) === -1) {
      logSecurity(auth, auth.session.loginId, auth.session.assignedRole, "ROLE_CHANGE_BLOCKED", "Blocked switch to " + nextRole);
      saveAuth(auth);
      return { ok: false, error: "Role switch not authorized for this account." };
    }
    auth.session.role = nextRole;
    logSecurity(auth, auth.session.loginId, nextRole, "SWITCH_ROLE", "Switched active role to " + nextRole);
    saveAuth(auth);
    return { ok: true, session: auth.session };
  }

  function logout() {
    var auth = loadAuth();
    var prev = auth.session;
    auth.session = null;
    logSecurity(auth, prev ? prev.loginId : "USER", prev ? prev.role : "", "LOGOUT", "Session ended");
    saveAuth(auth);
  }

  function getSession() {
    var auth = loadAuth();
    if (!auth.session) return null;
    var allowed = auth.session.isOwnerMaster ? ROLES : (auth.session.allowedRoles || [auth.session.assignedRole]);
    if (allowed.indexOf(auth.session.role) === -1) {
      auth.session.role = auth.session.assignedRole;
      saveAuth(auth);
    }
    return auth.session;
  }

  function getActiveRole(sess) {
    var s = sess || getSession();
    if (!s) return "";
    return s.isOwnerMaster || (Array.isArray(s.allowedRoles) && s.allowedRoles.indexOf(s.role) !== -1)
      ? s.role
      : (s.assignedRole || s.role);
  }

  function getPermissions(role) {
    var s = getSession();
    var target = s ? (s.isOwnerMaster ? (role || s.role) : getActiveRole(s)) : role;
    return ACCESS_MATRIX[target] || ACCESS_MATRIX["Customer project engineer"];
  }

  function canAccessRoute(role, route) {
    var perms = getPermissions(role);
    return (perms.routes || []).indexOf(route) !== -1;
  }

  function createUserAccount(opts) {
    var o = opts || {};
    var cleanId = String(o.loginId || "").trim();
    var cleanPass = String(o.password || "");
    if (!cleanId) return { ok: false, error: "Login ID is required." };
    if (!cleanPass || cleanPass.length < 4) return { ok: false, error: "Password must be at least 4 characters." };
    if (ROLES.indexOf(o.role) === -1) return { ok: false, error: "Invalid specification role." };
    var auth = loadAuth();
    var activeRole = auth.session ? getActiveRole(auth.session) : "";
    if (!auth.session || activeRole !== "Administrator and auditor") {
      return { ok: false, error: "Switch to or sign in as Administrator and auditor to provision accounts." };
    }
    if (auth.users.some(function (u) { return u.loginId.toLowerCase() === cleanId.toLowerCase(); })) {
      return { ok: false, error: "Login ID already exists." };
    }
    var user = makeAccountRecord(o);
    auth.users.push(user);
    logSecurity(auth, auth.session.loginId, o.role, "CREATE_ACCOUNT", "Provisioned " + cleanId + (o.deputyForId ? " (Deputy for " + o.deputyForId + ")" : ""));
    saveAuth(auth);
    return { ok: true, user: user };
  }

  function toggleUserActive(loginId) {
    var auth = loadAuth();
    var target = auth.users.find(function (u) { return u.loginId === loginId; });
    if (!target || target.isOwnerMaster) return { ok: false, error: "Cannot disable master owner account." };
    target.active = target.active === false;
    logSecurity(auth, auth.session ? auth.session.loginId : "ADMIN", target.role, target.active ? "ENABLE_ACCOUNT" : "DISABLE_ACCOUNT", loginId);
    saveAuth(auth);
    return { ok: true, active: target.active };
  }

  function checkApprovalAuthority(amount, sess, cumulativeExposure) {
    var s = sess || getSession();
    if (!s) return { allowed: false, reason: "Authentication required." };
    if (s.isOwnerMaster) return { allowed: true, delegated: false, effectiveLimit: Infinity };
    var auth = loadAuth();
    var effectiveLimit = Number(s.approvalLimit) || 0;
    var delegated = false;
    var today = todayIso();
    if (s.deputyForId && (!s.deputyFrom || today >= s.deputyFrom) && (!s.deputyUntil || today <= s.deputyUntil)) {
      var principal = auth.users.find(function (u) { return u.loginId === s.deputyForId && u.active !== false; });
      if (principal && Number(principal.approvalLimit) > effectiveLimit) {
        effectiveLimit = Number(principal.approvalLimit);
        delegated = true;
      }
    }
    var checkVal = Math.max(Math.abs(Number(amount) || 0), Math.abs(Number(cumulativeExposure) || 0));
    if (effectiveLimit > 0 && checkVal > effectiveLimit) {
      return {
        allowed: false,
        delegated: delegated,
        effectiveLimit: effectiveLimit,
        reason: "Amount (" + checkVal.toLocaleString() + ") exceeds mandate limit (" + effectiveLimit.toLocaleString() + "). Escalate to budget holder."
      };
    }
    return { allowed: true, delegated: delegated, effectiveLimit: effectiveLimit };
  }

  /* -------------------- Commercial Ledger, Yard Matrix & Audit Chain -------------------- */
  function snapshotJobRevision(job, priceLines, attachments, approvedBy) {
    var j = job || {};
    var snap = {
      id: uid("REV"),
      jobId: j.id || "",
      jobNumber: j.jobNumber || "",
      revNumber: Number(j.revision) || 1,
      title: j.title || "",
      category: j.category || "General",
      equipmentTag: j.equipmentTag || "",
      spaceId: j.spaceId || "",
      supplySplit: j.supplySplit || "Yard All",
      complianceTags: j.complianceTags || "",
      internalEstimate: round2(j.internalEstimate),
      priceLines: Array.isArray(priceLines) ? priceLines.map(function (l) { return Object.assign({}, l); }) : [],
      attachments: Array.isArray(attachments) ? attachments.slice() : [],
      approvedBy: String(approvedBy || ""),
      lockedAt: new Date().toISOString()
    };
    snap.digest = hashChain(JSON.stringify([snap.jobId, snap.revNumber, snap.title, snap.supplySplit, snap.lockedAt]));
    return snap;
  }

  function summarizeBidLines(bidLines, exchangeRate) {
    var rate = Number(exchangeRate) > 0 ? Number(exchangeRate) : 1;
    var list = Array.isArray(bidLines) ? bidLines : [];
    var baseSubtotal = 0, stagingAdjustment = 0, optionalSubtotal = 0, unansweredCount = 0, excludedCount = 0, i;
    for (i = 0; i < list.length; i++) {
      var line = list[i] || {};
      var isOptional = Boolean(line.optional);
      var isExcluded = Boolean(line.excluded);
      var rawPrice = line.unitPrice !== undefined ? line.unitPrice : line.amount;
      var qty = line.qty !== undefined && line.qty !== "" ? Number(line.qty) : 1;
      if (isExcluded) {
        excludedCount++;
        if (line.stagingAdjustment) stagingAdjustment += Number(line.stagingAdjustment) * rate;
        continue;
      }
      if (rawPrice === "" || rawPrice === null || rawPrice === undefined || Number.isNaN(Number(rawPrice))) {
        if (!isOptional) unansweredCount++;
        continue;
      }
      var lineTotal = Number(rawPrice) * (Number.isNaN(qty) ? 1 : qty) * rate;
      if (isOptional) optionalSubtotal += lineTotal;
      else baseSubtotal += lineTotal;
      if (line.stagingAdjustment) stagingAdjustment += Number(line.stagingAdjustment) * rate;
    }
    return {
      isComplete: unansweredCount === 0,
      comparableTotal: round2(baseSubtotal + stagingAdjustment),
      baseSubtotal: round2(baseSubtotal),
      stagingAdjustment: round2(stagingAdjustment),
      optionalSubtotal: round2(optionalSubtotal),
      unansweredCount: unansweredCount,
      excludedCount: excludedCount
    };
  }

  function buildYardComparisonMatrix(ev, bids, jobs) {
    var list = Array.isArray(bids) ? bids : [];
    var dailyRate = Number((ev && ev.dailyOffhireRate) || 0);
    var budget = Number((ev && ev.targetBudget) || 0);
    var estSum = (Array.isArray(jobs) ? jobs : []).reduce(function (s, j) { return s + (Number(j.internalEstimate) || 0); }, 0);

    var columns = list.map(function (b) {
      var fx = Number(b.exchangeRate) > 0 ? Number(b.exchangeRate) : 1;
      var baseSub = round2((b.baseSubtotal !== undefined ? Number(b.baseSubtotal) : Number(b.quotedTotalBase || 0)) * fx);
      var staging = round2(Number(b.stagingAdjustment || 0) * fx);
      var comparableYard = round2(baseSub + staging);
      var dockDays = Number(b.dockDays || 0);
      var offhireCost = round2(dockDays * dailyRate);
      var steamingCost = round2(Number(b.steamingCost || 0));
      var trueLandedCost = round2(comparableYard + offhireCost + steamingCost);
      var varianceVsBudget = budget > 0 ? round2(comparableYard - budget) : 0;
      var varianceVsEst = estSum > 0 ? round2(comparableYard - estSum) : 0;

      return {
        bidId: b.id,
        yardName: b.yardName,
        specRev: b.specRev || 1,
        offeredSlot: b.offeredSlot || "—",
        dockDays: dockDays,
        steamingDays: Number(b.steamingDays || 0),
        baseSubtotal: baseSub,
        stagingAdjustment: staging,
        comparableYard: comparableYard,
        offhireCost: offhireCost,
        steamingCost: steamingCost,
        trueLandedCost: trueLandedCost,
        varianceVsBudget: varianceVsBudget,
        varianceVsEst: varianceVsEst,
        hasBlankLines: Boolean(b.hasBlankLines),
        exclusions: b.exclusions || "None",
        pastPerformanceScore: Number(b.pastPerformanceScore || 0),
        isBestLanded: false,
        isLowestBase: false
      };
    });

    var completeCols = columns.filter(function (c) { return !c.hasBlankLines; });
    if (completeCols.length) {
      var minLanded = Math.min.apply(null, completeCols.map(function (c) { return c.trueLandedCost; }));
      var minBase = Math.min.apply(null, completeCols.map(function (c) { return c.baseSubtotal; }));
      completeCols.forEach(function (c) {
        if (c.trueLandedCost === minLanded) c.isBestLanded = true;
        if (c.baseSubtotal === minBase) c.isLowestBase = true;
      });
    }

    return {
      currency: (ev && ev.currency) || "USD",
      dailyOffhireRate: dailyRate,
      internalEstimateTotal: round2(estSum),
      budget: round2(budget),
      columns: columns
    };
  }

  function reconcileInvoiceLines(invoice, allocations) {
    var inv = invoice || {};
    var netAmount = round2(inv.netAmount);
    var disputedAmount = round2(inv.disputedAmount);
    var retentionAmount = round2(inv.retentionAmount);
    var creditOffset = round2(inv.creditOffset);
    var list = Array.isArray(allocations) && allocations.length
      ? allocations
      : (Array.isArray(inv.allocations) ? inv.allocations : []);
    var allocatedSum = list.length
      ? list.reduce(function (s, l) { return s + (Number((l || {}).amount) || 0); }, 0)
      : (Number(inv.allocatedAmount) || 0);
    allocatedSum = round2(allocatedSum);
    var unallocatedVariance = round2(netAmount - allocatedSum - disputedAmount);
    var isBalanced = Math.abs(unallocatedVariance) < 0.01;
    var netCashPayable = round2(allocatedSum - retentionAmount - creditOffset);
    return {
      isBalanced: isBalanced,
      canSettle: isBalanced && disputedAmount >= 0,
      netAmount: netAmount,
      allocatedAmount: allocatedSum,
      disputedAmount: disputedAmount,
      retentionAmount: retentionAmount,
      creditOffset: creditOffset,
      unallocatedVariance: unallocatedVariance,
      netCashPayable: netCashPayable
    };
  }

  function computeCostWaterfall(ev, jobs, variations, invoices, milestones) {
    if (!ev) {
      return {
        currency: "USD", budget: 0, originalAward: 0, approvedAdditions: 0, approvedOmissions: 0,
        revisedCommitment: 0, pendingVariations: 0, expectedYardCost: 0, ownerDirectCosts: 0,
        totalDockingCost: 0, invoicedApproved: 0, disputedTotal: 0, retentionHeld: 0,
        uninvoicedCommitment: 0, offhireDaysSlip: 0, offhireExposure: 0
      };
    }
    var jList = (jobs || []).filter(function (j) { return j.eventId === ev.id; });
    var vList = (variations || []).filter(function (v) { return v.eventId === ev.id; });
    var iList = (invoices || []).filter(function (i) { return i.eventId === ev.id; });
    var mList = (milestones || []).filter(function (m) { return m.eventId === ev.id; });

    var originalAward = round2(jList.reduce(function (s, j) { return s + (Number(j.awardedAmount) || 0); }, 0));
    var approvedAdditions = round2(vList.filter(function (v) { return ["Approved", "Instructed", "Reconciled"].indexOf(v.status) !== -1 && Number(v.costDelta) > 0; }).reduce(function (s, v) { return s + Number(v.costDelta); }, 0));
    var approvedOmissions = round2(vList.filter(function (v) { return ["Approved", "Instructed", "Reconciled"].indexOf(v.status) !== -1 && Number(v.costDelta) < 0; }).reduce(function (s, v) { return s + Math.abs(Number(v.costDelta)); }, 0));
    var revisedCommitment = round2(originalAward + approvedAdditions - approvedOmissions);
    var pendingVariations = round2(vList.filter(function (v) { return ["Raised", "Priced", "Reviewed"].indexOf(v.status) !== -1; }).reduce(function (s, v) { return s + (Number(v.costDelta) || 0); }, 0));
    var expectedYardCost = round2(revisedCommitment + pendingVariations);
    var ownerDirectCosts = round2(ev.ownerDirectCosts || 0);
    var totalDockingCost = round2(expectedYardCost + ownerDirectCosts);
    var invoicedApproved = round2(iList.filter(function (i) { return i.status === "Approved for Payment"; }).reduce(function (s, i) { return s + (Number(i.allocatedAmount) || 0); }, 0));
    var disputedTotal = round2(iList.reduce(function (s, i) { return s + (Number(i.disputedAmount) || 0); }, 0));
    var retentionHeld = round2(iList.reduce(function (s, i) { return s + (Number(i.retentionAmount) || 0); }, 0));
    var offhire = calcOffHireExposure(mList, ev.dailyOffhireRate);

    return {
      currency: ev.currency || "USD",
      budget: round2(ev.targetBudget),
      originalAward: originalAward,
      approvedAdditions: approvedAdditions,
      approvedOmissions: approvedOmissions,
      revisedCommitment: revisedCommitment,
      pendingVariations: pendingVariations,
      expectedYardCost: expectedYardCost,
      ownerDirectCosts: ownerDirectCosts,
      totalDockingCost: totalDockingCost,
      invoicedApproved: invoicedApproved,
      disputedTotal: disputedTotal,
      retentionHeld: retentionHeld,
      uninvoicedCommitment: round2(Math.max(0, revisedCommitment - invoicedApproved)),
      offhireDaysSlip: offhire.slipDays,
      offhireExposure: offhire.exposureAmount
    };
  }

  function appendAuditRecord(auditLogs, entry) {
    var logs = Array.isArray(auditLogs) ? auditLogs : [];
    var prevHash = logs.length > 0 && logs[0] && logs[0].chainHash ? logs[0].chainHash : "GENESIS";
    var e = entry || {};
    var rec = {
      id: uid("AUD"),
      utcTimestamp: new Date().toISOString(),
      actorId: e.actorId || "SYSTEM",
      role: e.role || "",
      entity: e.entity || "SYSTEM",
      action: e.action || "UPDATE",
      details: e.details || "",
      prevHash: prevHash
    };
    rec.chainHash = hashChain([rec.prevHash, rec.utcTimestamp, rec.actorId, rec.role, rec.entity, rec.action, rec.details].join("|"));
    logs.unshift(rec);
    return rec;
  }

  function verifyAuditChain(auditLogs) {
    var logs = Array.isArray(auditLogs) ? auditLogs : [];
    var broken = [];
    var i;
    for (i = logs.length - 1; i >= 0; i--) {
      var rec = logs[i];
      if (!rec || !rec.chainHash) continue;
      var expectedPrev = i === logs.length - 1 ? "GENESIS" : ((logs[i + 1] && logs[i + 1].chainHash) || "GENESIS");
      var recomputed = hashChain([rec.prevHash || expectedPrev, rec.utcTimestamp, rec.actorId || "SYSTEM", rec.role || "", rec.entity || "SYSTEM", rec.action || "UPDATE", rec.details || ""].join("|"));
      if (rec.prevHash !== expectedPrev || rec.chainHash !== recomputed) broken.push(rec.id || String(i));
    }
    return { valid: broken.length === 0, brokenIds: broken };
  }

  /* -------------------- Domain Rules -------------------- */
  function isExpired(dateStr) {
    if (!dateStr) return false;
    return String(dateStr) < todayIso();
  }

  function checkDockFitment(vessel, ev) {
    var v = vessel || {}, e = ev || {}, issues = [];
    if (e.dockMaxLoa && Number(v.loa) > Number(e.dockMaxLoa)) issues.push("LOA " + v.loa + "m exceeds " + e.dockMaxLoa + "m");
    if (e.dockMaxBeam && Number(v.beam) > Number(e.dockMaxBeam)) issues.push("Beam " + v.beam + "m exceeds " + e.dockMaxBeam + "m");
    if (e.dockMaxDraft && Number(v.draft) > Number(e.dockMaxDraft)) issues.push("Draft " + v.draft + "m exceeds " + e.dockMaxDraft + "m");
    return { fits: issues.length === 0, issues: issues };
  }

  function calcOffHireExposure(milestones, dailyRate) {
    var redelivery = (Array.isArray(milestones) ? milestones : []).find(function (m) { return m.type === "Redelivery"; });
    if (!redelivery || !redelivery.baselineDate || !(redelivery.actualDate || redelivery.forecastDate)) {
      return { slipDays: 0, exposureAmount: 0 };
    }
    var slipDays = Math.max(0, Math.round((new Date(redelivery.actualDate || redelivery.forecastDate) - new Date(redelivery.baselineDate)) / 86400000));
    return { slipDays: slipDays, exposureAmount: round2(slipDays * (Number(dailyRate) || 0)) };
  }

  function createsActivityCycle(activities, eventId, activityId, predecessorId) {
    if (!predecessorId) return false;
    if (activityId && activityId === predecessorId) return true;
    var map = {};
    (activities || []).forEach(function (a) { if (a.eventId === eventId) map[a.id] = a.predecessorId; });
    var visited = {};
    if (activityId) visited[activityId] = true;
    var cur = predecessorId;
    while (cur) {
      if (visited[cur]) return true;
      visited[cur] = true;
      cur = map[cur];
    }
    return false;
  }

  function checkJobReadiness(readinessList, eventId, jobNumber) {
    var suspended = (Array.isArray(readinessList) ? readinessList : []).filter(function (r) {
      return r.eventId === eventId &&
        r.applicable !== false &&
        (!jobNumber || !r.jobNumber || r.jobNumber === jobNumber) &&
        (r.status === "Expired" || r.status === "Withdrawn" || isExpired(r.validUntil));
    });
    return { isClear: suspended.length === 0, suspendedItems: suspended };
  }

  function canAcceptJob(job, readinessList, inspections) {
    if (!job) return { allowed: false, reason: "Missing job record." };
    var gate = checkJobReadiness(readinessList, job.eventId, job.jobNumber);
    if (!gate.isClear) return { allowed: false, reason: "Blocked by expired or withdrawn readiness permit/certificate." };
    var jobTests = (Array.isArray(inspections) ? inspections : []).filter(function (t) { return t.eventId === job.eventId && t.jobNumber === job.jobNumber; });
    if (jobTests.length && jobTests[jobTests.length - 1].result === "Failed") {
      return { allowed: false, reason: "Latest test failed; rework and passing retest required." };
    }
    return { allowed: true, reason: "" };
  }

  function shouldInvalidateVariationApproval(prevVo, nextCostDelta, nextDaysDelta) {
    if (!prevVo) return false;
    var wasApproved = ["Approved", "Instructed", "Reconciled"].indexOf(prevVo.status) !== -1;
    var changed = Number(prevVo.costDelta) !== Number(nextCostDelta) || Number(prevVo.daysDelta || 0) !== Number(nextDaysDelta || 0);
    return wasApproved && changed;
  }

  function classifyPmsHandoff(jobs, punchList) {
    var openPunchJobs = {};
    (punchList || []).forEach(function (p) {
      if (p.status !== "Verified Closed" && p.jobNumber) openPunchJobs[p.jobNumber] = true;
    });
    var completedAccepted = [];
    var partialOrCarryover = [];
    var deferredOrOpen = [];
    (jobs || []).forEach(function (j) {
      if (j.executionStatus === "Owner Accepted" && !openPunchJobs[j.jobNumber]) {
        completedAccepted.push(j);
      } else if (j.executionStatus === "Owner Accepted" || j.executionStatus === "Reported Complete" || Number(j.progressPct) > 0) {
        partialOrCarryover.push(j);
      } else {
        deferredOrOpen.push(j);
      }
    });
    return { completedAccepted: completedAccepted, partialOrCarryover: partialOrCarryover, deferredOrOpen: deferredOrOpen };
  }

  /* -------------------- Connector, Presets, Column Maps & Offline Queue -------------------- */
  var DB_PRESETS = [
    {
      id: "local_session",
      name: "100% Offline Local Vault",
      desc: "Zero internet required. Stores state in localStorage & files in IndexedDB.",
      mode: "local_session",
      syncMethod: "POST",
      authHeaderName: "Authorization",
      placeholderUrl: ""
    },
    {
      id: "rest_api",
      name: "Existing ERP / SQL REST Bridge",
      desc: "Connect to AMOS, ShipNet, Oracle, or SQL Server middleware JSON endpoint.",
      mode: "rest_api",
      syncMethod: "POST",
      authHeaderName: "Authorization",
      placeholderUrl: "https://your-erp-bridge.company.com/api/drydock/state"
    },
    {
      id: "supabase_rest",
      name: "Supabase Free Postgres REST",
      desc: "Free-tier cloud Postgres via PostgREST API (no credit card needed).",
      mode: "rest_api",
      syncMethod: "POST",
      authHeaderName: "apikey",
      placeholderUrl: "https://YOUR_PROJECT.supabase.co/rest/v1/xeros_snapshots"
    },
    {
      id: "apps_script",
      name: "Google Sheets Free Web App",
      desc: "Zero-cost Google Apps Script JSON webhook backed by Google Sheets.",
      mode: "rest_api",
      syncMethod: "POST",
      authHeaderName: "X-API-Key",
      placeholderUrl: "https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec"
    }
  ];

  function defaultColumnMaps() {
    return [
      {
        id: "MAP-AMOS-JOBS",
        name: "SpecTec AMOS Jobs Export",
        targetTable: "jobs",
        mapping: { jobNumber: "WO_NO", title: "WO_TITLE", equipmentTag: "COMP_CODE", category: "DISCIPLINE", internalEstimate: "EST_COST" }
      },
      {
        id: "MAP-SHIPNET-JOBS",
        name: "ShipNet Dry-Dock Spec CSV",
        targetTable: "jobs",
        mapping: { jobNumber: "SPEC_NO", title: "WORK_DESC", equipmentTag: "EQUIP_ID", spaceId: "LOCATION", internalEstimate: "BUDGET_USD" }
      }
    ];
  }

  function listColumnMaps() {
    var list = safeParse(localStorage.getItem(MAP_PROFILES_KEY), null);
    if (!Array.isArray(list) || !list.length) {
      list = defaultColumnMaps();
      try { localStorage.setItem(MAP_PROFILES_KEY, JSON.stringify(list)); } catch (e) {}
    }
    return list;
  }

  function saveColumnMap(profile) {
    if (!profile || !profile.name) return { ok: false, error: "Profile name is required." };
    var list = listColumnMaps();
    var rec = Object.assign({ id: uid("MAP"), targetTable: "jobs", mapping: {} }, profile);
    var idx = list.findIndex(function (x) { return x.id === rec.id; });
    if (idx !== -1) list[idx] = rec;
    else list.unshift(rec);
    try { localStorage.setItem(MAP_PROFILES_KEY, JSON.stringify(list)); } catch (e) {}
    return { ok: true, profile: rec };
  }

  function getConnConfig() {
    var def = {
      presetId: "local_session",
      mode: "local_session",
      endpointUrl: "",
      authHeaderName: "Authorization",
      authHeaderValue: "",
      syncMethod: "POST",
      lastSyncAt: null,
      lastStatus: "Offline / Local Vault Ready"
    };
    return Object.assign(def, safeParse(localStorage.getItem(CONN_KEY), {}));
  }

  function saveConnConfig(patch) {
    var next = Object.assign(getConnConfig(), patch || {});
    try { localStorage.setItem(CONN_KEY, JSON.stringify(next)); } catch (e) {}
    return next;
  }

  function getQueue() {
    var list = safeParse(localStorage.getItem(QUEUE_KEY), []);
    return Array.isArray(list) ? list : [];
  }

  function saveQueue(list) {
    try { localStorage.setItem(QUEUE_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function enqueueOp(entity, action, payload, status) {
    var q = getQueue();
    var cfg = getConnConfig();
    var resolvedStatus = status || (navigator.onLine === false ? "pending" : (cfg.mode === "rest_api" && cfg.endpointUrl ? "pending" : "synced"));
    var item = {
      opId: uid("OP"),
      workspaceId: getActiveWorkspaceId(),
      entity: entity || "STATE",
      action: action || "UPDATE",
      payloadSummary: String(payload || ""),
      status: resolvedStatus,
      createdAt: new Date().toISOString()
    };
    q.unshift(item);
    if (q.length > 60) q.length = 60;
    saveQueue(q);
    return item;
  }

  function markPendingSynced(wsId) {
    var targetWs = wsId || getActiveWorkspaceId();
    var q = getQueue();
    var count = 0;
    q.forEach(function (item) {
      if (item.workspaceId === targetWs && item.status === "pending") {
        item.status = "synced";
        item.syncedAt = new Date().toISOString();
        count++;
      }
    });
    saveQueue(q);
    return count;
  }

  function resolveConflict(opId, resolution) {
    var q = getQueue();
    var item = q.find(function (x) { return x.opId === opId; });
    if (!item) return false;
    item.status = "synced";
    item.resolution = resolution || "kept_local";
    item.resolvedAt = new Date().toISOString();
    saveQueue(q);
    return true;
  }

  function parseDelimitedText(text) {
    var lines = String(text || "").replace(/\r\n/g, "\n").split("\n").filter(function (l) { return l.trim().length > 0; });
    if (lines.length < 2) return [];
    var sep = lines[0].indexOf("\t") !== -1 ? "\t" : (lines[0].indexOf(";") !== -1 && lines[0].indexOf(",") === -1 ? ";" : ",");
    function splitLine(line) {
      var out = [], cur = "", inQ = false, i;
      for (i = 0; i < line.length; i++) {
        var ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ;
        } else if (ch === sep && !inQ) {
          out.push(cur.trim()); cur = "";
        } else cur += ch;
      }
      out.push(cur.trim());
      return out;
    }
    var headers = splitLine(lines[0]);
    return lines.slice(1).map(function (line) {
      var vals = splitLine(line), obj = {};
      headers.forEach(function (h, idx) { if (h) obj[h] = vals[idx] !== undefined ? vals[idx] : ""; });
      return obj;
    });
  }

  function parseXmlText(text) {
    var doc = new DOMParser().parseFromString(String(text || ""), "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("Invalid XML structure.");
    return Array.from(doc.documentElement.children).map(function (node) {
      var obj = {};
      Array.from(node.attributes).forEach(function (a) { obj[a.name] = a.value; });
      Array.from(node.children).forEach(function (c) { obj[c.tagName] = c.textContent.trim(); });
      return obj;
    });
  }

  function buildExitManifest(workspace, stateObj, secLogs) {
    var ws = workspace || getActiveWorkspace();
    var st = stateObj || {};
    var counts = {};
    Object.keys(st).forEach(function (k) { counts[k] = Array.isArray(st[k]) ? st[k].length : 0; });
    var manifest = {
      exportedAtUtc: new Date().toISOString(),
      workspace: ws,
      letterhead: getLetterheadConfig(ws.id),
      vaultDocuments: listVaultDocs(ws.id),
      recordCounts: counts,
      auditChainVerification: verifyAuditChain(st.auditLogs || []),
      data: st,
      securityLog: Array.isArray(secLogs) ? secLogs : []
    };
    manifest.manifestDigest = hashChain(JSON.stringify([ws.id, manifest.exportedAtUtc, counts]));
    return manifest;
  }

  /* -------------------- Global Exports -------------------- */
  global.XerosWorkspaces = {
    listWorkspaces: listWorkspaces,
    getActiveWorkspaceId: getActiveWorkspaceId,
    setActiveWorkspaceId: setActiveWorkspaceId,
    getActiveWorkspace: getActiveWorkspace,
    getWorkspaceStateKey: getWorkspaceStateKey,
    createWorkspace: createWorkspace,
    grantSupportAccess: grantSupportAccess,
    getLetterheadConfig: getLetterheadConfig,
    saveLetterheadConfig: saveLetterheadConfig,
    buildDemoSeed: buildDemoSeed
  };

  global.XerosVault = {
    list: listVaultDocs,
    put: putVaultRecord,
    getData: getVaultFileData,
    remove: deleteVaultDoc,
    seedDemoDocs: seedDemoVaultDocs
  };

  global.XerosCompliance = {
    REGION_LIST: REGION_LIST,
    detectRegion: detectRegion,
    evaluateEvent: evaluateEventCompliance
  };

  global.XerosFitment = {
    analyze: analyzeHistoricalFitment
  };

  global.XerosAuth = {
    ROLES: ROLES,
    ACCESS_MATRIX: ACCESS_MATRIX,
    loginWithCredentials: loginWithCredentials,
    switchActiveRole: switchActiveRole,
    logout: logout,
    getSession: getSession,
    getActiveRole: getActiveRole,
    getPermissions: getPermissions,
    canAccessRoute: canAccessRoute,
    createUserAccount: createUserAccount,
    toggleUserActive: toggleUserActive,
    checkApprovalAuthority: checkApprovalAuthority,
    listUsers: function () { return loadAuth().users; },
    getSecurityLog: function () { return loadAuth().securityLog; }
  };

  global.XerosLedger = {
    hashChain: hashChain,
    snapshotJobRevision: snapshotJobRevision,
    summarizeBidLines: summarizeBidLines,
    buildYardComparisonMatrix: buildYardComparisonMatrix,
    reconcileInvoiceLines: reconcileInvoiceLines,
    computeCostWaterfall: computeCostWaterfall,
    appendAuditRecord: appendAuditRecord,
    verifyAuditChain: verifyAuditChain
  };

  global.XerosRules = {
    isExpired: isExpired,
    checkDockFitment: checkDockFitment,
    calcOffHireExposure: calcOffHireExposure,
    createsActivityCycle: createsActivityCycle,
    checkJobReadiness: checkJobReadiness,
    canAcceptJob: canAcceptJob,
    shouldInvalidateVariationApproval: shouldInvalidateVariationApproval,
    classifyPmsHandoff: classifyPmsHandoff
  };

  global.XerosConnector = {
    DB_PRESETS: DB_PRESETS,
    getConfig: getConnConfig,
    saveConfig: saveConnConfig,
    listColumnMaps: listColumnMaps,
    saveColumnMap: saveColumnMap,
    getQueue: getQueue,
    enqueueOp: enqueueOp,
    markPendingSynced: markPendingSynced,
    resolveConflict: resolveConflict,
    parseDelimitedText: parseDelimitedText,
    parseXmlText: parseXmlText,
    buildExitManifest: buildExitManifest
  };

  global.XerosBridge = {
    evaluateBid: summarizeBidLines,
    evaluateInvoice: reconcileInvoiceLines,
    applyRevisionSnapshot: function (job, store, lines, files, approver) {
      store.jobRevisions = store.jobRevisions || [];
      var snap = snapshotJobRevision(job, lines, files, approver);
      store.jobRevisions.push(snap);
      return snap;
    },
    logDecision: function (store, entry) {
      store.auditLogs = store.auditLogs || [];
      return appendAuditRecord(store.auditLogs, entry);
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
