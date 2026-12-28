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
      routes: ["overview", "vessels", "fitment", "scope", "tenders", "execution", "documents", "closeout", "connect"],
      cards: ["jobs", "approvals", "readiness"],
      sections: ["blockers", "milestones", "vessels", "events", "nominations", "jobs", "bids", "variations", "activities", "readiness", "inspections", "materials", "punchWarranty", "auditLogs"],
      canImportExport: true, canPrepareOutputs: true, canManageLetterhead: true, canUploadDocs: true,
      canConfigureEvent: true, canNominate: true, canDraftJobs: true, canApproveTechnical: false,
      canSubmitBid: false, canRaiseVariation: true, canEditVariation: true, canApproveCommercial: false,
      canManageInvoices: false, canLogReadiness: true, canManageMaterials: true, canManageSchedule: true,
      canLogInspection: false, canUpdateProgress: true, canAcceptWork: false, canManagePunch: true,
      canViewBudgetsAndCompetingBids: false, canAdminister: false, readOnly: false
    },
    "Master and ship staff": {
      routes: ["overview", "vessels", "fitment", "scope", "execution", "documents", "closeout"],
      cards: ["jobs", "readiness"],
      sections: ["blockers", "milestones", "vessels", "events", "nominations", "jobs", "activities", "readiness", "inspections", "materials", "punchWarranty"],
      canImportExport: false, canPrepareOutputs: false, canManageLetterhead: false, canUploadDocs: true,
      canConfigureEvent: false, canNominate: true, canDraftJobs: false, canApproveTechnical: false,
      canSubmitBid: false, canRaiseVariation: false, canEditVariation: false, canApproveCommercial: false,
      canManageInvoices: false, canLogReadiness: true, canManageMaterials: true, canManageSchedule: false,
      canLogInspection: false, canUpdateProgress: true, canAcceptWork: false, canManagePunch: true,
      canViewBudgetsAndCompetingBids: false, canAdminister: false, readOnly: false
    },
    "Superintendent": {
      routes: ["overview", "vessels", "fitment", "scope", "tenders", "execution", "documents", "closeout"],
      cards: ["jobs", "approvals", "commitment", "offhire", "readiness"],
      sections: ["blockers", "milestones", "vessels", "events", "nominations", "jobs", "bids", "variations", "invoices", "activities", "readiness", "inspections", "materials", "punchWarranty", "auditLogs"],
      canImportExport: false, canPrepareOutputs: true, canManageLetterhead: true, canUploadDocs: true,
      canConfigureEvent: true, canNominate: true, canDraftJobs: true, canApproveTechnical: true,
      canSubmitBid: false, canRaiseVariation: true, canEditVariation: true, canApproveCommercial: true,
      canManageInvoices: false, canLogReadiness: true, canManageMaterials: true, canManageSchedule: true,
      canLogInspection: true, canUpdateProgress: true, canAcceptWork: true, canManagePunch: true,
      canViewBudgetsAndCompetingBids: true, canAdminister: false, readOnly: false
    },
    "Procurement and finance": {
      routes: ["overview", "fitment", "scope", "tenders", "execution", "documents", "closeout"],
      cards: ["jobs", "approvals", "commitment", "offhire"],
      sections: ["milestones", "jobs", "bids", "variations", "invoices", "materials", "punchWarranty", "auditLogs"],
      canImportExport: false, canPrepareOutputs: true, canManageLetterhead: true, canUploadDocs: true,
      canConfigureEvent: false, canNominate: false, canDraftJobs: false, canApproveTechnical: false,
      canSubmitBid: true, canRaiseVariation: true, canEditVariation: true, canApproveCommercial: true,
      canManageInvoices: true, canLogReadiness: false, canManageMaterials: true, canManageSchedule: false,
      canLogInspection: false, canUpdateProgress: false, canAcceptWork: false, canManagePunch: false,
      canViewBudgetsAndCompetingBids: true, canAdminister: false, readOnly: false
    },
    "Shipyard and contractors": {
      routes: ["overview", "scope", "tenders", "execution", "documents"],
      cards: ["jobs", "readiness"],
      sections: ["blockers", "milestones", "jobs", "bids", "variations", "activities", "readiness", "inspections", "materials"],
      canImportExport: false, canPrepareOutputs: false, canManageLetterhead: false, canUploadDocs: true,
      canConfigureEvent: false, canNominate: false, canDraftJobs: false, canApproveTechnical: false,
      canSubmitBid: true, canRaiseVariation: true, canEditVariation: true, canApproveCommercial: false,
      canManageInvoices: false, canLogReadiness: true, canManageMaterials: true, canManageSchedule: true,
      canLogInspection: false, canUpdateProgress: true, canAcceptWork: false, canManagePunch: false,
      canViewBudgetsAndCompetingBids: false, canAdminister: false, readOnly: false
    },
    "Surveyor or witness": {
      routes: ["overview", "vessels", "fitment", "scope", "execution", "documents", "closeout"],
      cards: ["jobs", "readiness"],
      sections: ["blockers", "milestones", "vessels", "events", "jobs", "readiness", "inspections", "punchWarranty"],
      canImportExport: false, canPrepareOutputs: false, canManageLetterhead: false, canUploadDocs: true,
      canConfigureEvent: false, canNominate: false, canDraftJobs: false, canApproveTechnical: false,
      canSubmitBid: false, canRaiseVariation: false, canEditVariation: false, canApproveCommercial: false,
      canManageInvoices: false, canLogReadiness: true, canManageMaterials: false, canManageSchedule: false,
      canLogInspection: true, canUpdateProgress: false, canAcceptWork: true, canManagePunch: true,
      canViewBudgetsAndCompetingBids: false, canAdminister: false, readOnly: false
    },
    "Administrator and auditor": {
      routes: ["overview", "vessels", "fitment", "scope", "tenders", "execution", "documents", "closeout"],
      cards: ["jobs", "approvals", "commitment", "offhire", "readiness"],
      sections: ["blockers", "milestones", "vessels", "events", "nominations", "jobs", "bids", "variations", "invoices", "activities", "readiness", "inspections", "materials", "punchWarranty", "auditLogs"],
      canImportExport: false, canPrepareOutputs: true, canManageLetterhead: false, canUploadDocs: false,
      canConfigureEvent: false, canNominate: false, canDraftJobs: false, canApproveTechnical: false,
      canSubmitBid: false, canRaiseVariation: false, canEditVariation: false, canApproveCommercial: false,
      canManageInvoices: false, canLogReadiness: false, canManageMaterials: false, canManageSchedule: false,
      canLogInspection: false, canUpdateProgress: false, canAcceptWork: false, canManagePunch: false,
      canViewBudgetsAndCompetingBids: true, canAdminister: true, readOnly: true
    }
  };

  /* -------------------- Shared Utilities -------------------- */
  function uid(prefix) {
    return (prefix || "ID") + "-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
  }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function hashChain(str) {
    var h = 2166136261, s = String(str || ""), i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, "0");
  }
  function safeParse(raw, fallback) {
    try { return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
  }
  function todayIso() { return new Date().toISOString().slice(0, 10); }
  function daysBetween(dateA, dateB) {
    if (!dateA || !dateB) return 0;
    var a = new Date(dateA).getTime(), b = new Date(dateB).getTime();
    return (Number.isNaN(a) || Number.isNaN(b)) ? 0 : Math.round((b - a) / 86400000);
  }

  /* -------------------- Customer Workspaces & Letterhead -------------------- */
  function defaultWorkspaces() {
    return [{
      id: "WS-DEFAULT", name: "Primary Customer Workspace", ownerOrg: "Valad Maritime Technical Management",
      currency: "USD", timezone: "UTC+05:30", jobPrefix: "J", reportIdentity: "XEROS DOCKING OPS — CONTROLLED ISSUE",
      licenceTier: "Enterprise", maxVessels: 25, maxProjects: 50, renewalDate: "2027-12-31",
      modules: ["Scope", "Tenders", "Execution", "TankerSurvey", "Closeout", "PMSHandoff", "Vault", "Letterhead"],
      supportGrants: [], configVersion: 2, createdAt: new Date().toISOString()
    }];
  }
  function listWorkspaces() {
    var list = safeParse(localStorage.getItem(WORKSPACE_KEY), null);
    if (!Array.isArray(list) || !list.length) {
      list = defaultWorkspaces();
      try { localStorage.setItem(WORKSPACE_KEY, JSON.stringify(list)); } catch (e) {}
    }
    return list;
  }
  function saveWorkspaces(list) { try { localStorage.setItem(WORKSPACE_KEY, JSON.stringify(list)); } catch (e) {} }
  function getActiveWorkspaceId() {
    var wsList = listWorkspaces(), saved = localStorage.getItem(ACTIVE_WS_KEY);
    return (saved && wsList.some(function (w) { return w.id === saved; })) ? saved : wsList[0].id;
  }
  function setActiveWorkspaceId(wsId) {
    if (!listWorkspaces().some(function (w) { return w.id === wsId; })) return false;
    try { localStorage.setItem(ACTIVE_WS_KEY, wsId); } catch (e) {}
    return true;
  }
  function getActiveWorkspace() { var id = getActiveWorkspaceId(), list = listWorkspaces(); return list.find(function (w) { return w.id === id; }) || list[0]; }
  function getWorkspaceStateKey(wsId) { var id = wsId || getActiveWorkspaceId(); return id === "WS-DEFAULT" ? LEGACY_STATE_KEY : ("xeros_docking_os_state_" + id); }
  function createWorkspace(opts) {
    var o = opts || {}, name = String(o.name || "").trim();
    if (!name) return { ok: false, error: "Workspace name is required." };
    var list = listWorkspaces();
    var ws = {
      id: uid("WS"), name: name, ownerOrg: String(o.ownerOrg || name).trim(),
      currency: String(o.currency || "USD").trim().toUpperCase(), timezone: String(o.timezone || "UTC").trim(),
      jobPrefix: String(o.jobPrefix || "J").trim().toUpperCase(),
      reportIdentity: String(o.reportIdentity || (name + " — Dry-Docking Pack")).trim(),
      licenceTier: String(o.licenceTier || "Standard").trim(), maxVessels: Number(o.maxVessels) || 10,
      maxProjects: Number(o.maxProjects) || 20, renewalDate: String(o.renewalDate || "2027-12-31"),
      modules: Array.isArray(o.modules) && o.modules.length ? o.modules : ["Scope", "Tenders", "Execution", "Closeout", "Vault", "Letterhead"],
      supportGrants: [], configVersion: 2, createdAt: new Date().toISOString()
    };
    list.push(ws); saveWorkspaces(list);
    return { ok: true, workspace: ws };
  }
  function grantSupportAccess(wsId, opts) {
    var o = opts || {}, reason = String(o.reason || "").trim(), expiresAt = String(o.expiresAt || "").trim();
    if (!reason || !expiresAt) return { ok: false, error: "Reason and expiry date are required for support access." };
    var list = listWorkspaces(), ws = list.find(function (w) { return w.id === wsId; });
    if (!ws) return { ok: false, error: "Workspace not found." };
    ws.supportGrants = Array.isArray(ws.supportGrants) ? ws.supportGrants : [];
    var grant = { id: uid("SUP"), grantedBy: o.grantedBy || "ADMIN", reason: reason, expiresAt: expiresAt, grantedAt: new Date().toISOString(), revoked: false };
    ws.supportGrants.unshift(grant); saveWorkspaces(list);
    return { ok: true, grant: grant };
  }
  function defaultLetterhead(ws) {
    var w = ws || getActiveWorkspace();
    return {
      companyName: (w && w.ownerOrg) || "Valad Maritime Technical Management",
      tagline: "Shore to Sea · Dry-Docking Command & Technical Superintendency",
      address: "Suite 402, Maritime Trade Tower, Mumbai 400080, India",
      phone: "+91 22 4890 1200", email: "drydock.ops@valadmaritime.example", website: "www.valadmaritime.example",
      imoCompanyId: "IMO-CO-6049281", taxId: "GSTIN / VAT: 27AABCV1042M1Z5",
      bankDetails: "Bank: Standard Chartered Maritime Desk | SWIFT: SCBLINBB | A/C: 522-0481920-01 (USD)",
      signatoryName: "Capt. Vikram Deshmukh", signatoryTitle: "Fleet Technical Superintendent",
      accentColor: "#17586b", footerText: "ISO 9001:2015 Controlled Document · Generated Offline via Xeros Docking OS",
      logoDataUrl: "", stampDataUrl: ""
    };
  }
  function getLetterheadConfig(wsId) {
    var id = wsId || getActiveWorkspaceId();
    return Object.assign(defaultLetterhead(getActiveWorkspace()), safeParse(localStorage.getItem(LETTERHEAD_PREFIX + id), {}) || {});
  }
  function saveLetterheadConfig(patch, wsId) {
    var id = wsId || getActiveWorkspaceId(), next = Object.assign(getLetterheadConfig(id), patch || {});
    try { localStorage.setItem(LETTERHEAD_PREFIX + id, JSON.stringify(next)); } catch (e) {}
    return next;
  }

  /* -------------------- IndexedDB Binary File Vault (XerosVault) -------------------- */
  var memBlobFallback = {};
  function openVaultDb() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB unavailable"));
      var req = indexedDB.open(VAULT_DB_NAME, 1);
      req.onupgradeneeded = function (e) {
        if (!e.target.result.objectStoreNames.contains(VAULT_STORE_NAME)) e.target.result.createObjectStore(VAULT_STORE_NAME, { keyPath: "id" });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("IndexedDB open failed")); };
    });
  }
  function getVaultMetaKey(wsId) { return VAULT_META_PREFIX + (wsId || getActiveWorkspaceId()); }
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
  function saveVaultMeta(list, wsId) { try { localStorage.setItem(getVaultMetaKey(wsId), JSON.stringify(list)); } catch (e) {} }
  function putVaultRecord(meta, dataUrl, wsId) {
    var id = meta.id || uid("DOC");
    var rec = Object.assign({
      id: id, workspaceId: wsId || getActiveWorkspaceId(), eventId: "", entityType: "EVENT",
      entityId: "", entityLabel: "", category: "Report", fileName: "document.txt",
      mime: "application/octet-stream", sizeBytes: 0, expiryDate: "", notes: "",
      uploadedBy: "SYSTEM", uploadedAt: new Date().toISOString()
    }, meta, { id: id });
    var list = listVaultDocs(rec.workspaceId), idx = list.findIndex(function (x) { return x.id === id; });
    if (idx !== -1) list[idx] = rec; else list.unshift(rec);
    saveVaultMeta(list, rec.workspaceId);
    memBlobFallback[id] = dataUrl || "";
    return openVaultDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(VAULT_STORE_NAME, "readwrite");
        tx.objectStore(VAULT_STORE_NAME).put({ id: id, workspaceId: rec.workspaceId, dataUrl: dataUrl || "" });
        tx.oncomplete = function () { db.close(); resolve(rec); };
        tx.onerror = function () { db.close(); resolve(rec); };
      });
    }).catch(function () { return rec; });
  }
  function getVaultFileData(docId) {
    return openVaultDb().then(function (db) {
      return new Promise(function (resolve) {
        var req = db.transaction(VAULT_STORE_NAME, "readonly").objectStore(VAULT_STORE_NAME).get(docId);
        req.onsuccess = function () { db.close(); resolve((req.result && req.result.dataUrl) || memBlobFallback[docId] || ""); };
        req.onerror = function () { db.close(); resolve(memBlobFallback[docId] || ""); };
      });
    }).catch(function () { return memBlobFallback[docId] || ""; });
  }
  function deleteVaultDoc(docId, wsId) {
    var targetWs = wsId || getActiveWorkspaceId();
    saveVaultMeta(listVaultDocs(targetWs).filter(function (x) { return x.id !== docId; }), targetWs);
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

  function buildDemoHtml(title, accent, subtitle, rows) {
    return "data:text/html;charset=utf-8," + encodeURIComponent(
      '<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;padding:24px;background:#f6f8fa;color:#0f1e29;">' +
      '<div style="border:2px solid ' + accent + ';padding:20px;border-radius:10px;background:#eef3f7;">' +
      '<h2 style="margin:0 0 6px;color:' + accent + ';">' + title + "</h2>" +
      '<p style="color:#495e6c;margin:0 0 14px;">' + subtitle + "</p>" +
      '<table border="1" cellspacing="0" cellpadding="8" style="width:100%;border-collapse:collapse;">' +
      rows.map(function (r) { return '<tr><th style="width:34%;text-align:left;background:#dfe7ed;">' + r[0] + "</th><td>" + r[1] + "</td></tr>"; }).join("") +
      "</table></div></body></html>"
    );
  }

  function seedDemoVaultDocs(wsId) {
    var targetWs = wsId || getActiveWorkspaceId();
    var svgPhoto = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">' +
      '<rect width="640" height="360" fill="#0b161e"/>' +
      '<rect x="24" y="24" width="592" height="312" rx="12" fill="#10212d" stroke="#b89762" stroke-width="2"/>' +
      '<path d="M80 230 L560 230 L520 290 L120 290 Z" fill="#8b2d3a" stroke="#e6eef3" stroke-width="2"/>' +
      '<rect x="150" y="150" width="340" height="80" fill="#17384c" stroke="#5aa3b8" stroke-width="2"/>' +
      '<text x="320" y="95" fill="#e6eef3" font-family="Arial" font-size="22" font-weight="bold" text-anchor="middle">MT VALAD HORIZON — UNDERWATER HULL BLASTING</text>' +
      '<text x="320" y="128" fill="#b89762" font-family="monospace" font-size="14" text-anchor="middle">JOB J-043 · SA 2.5 PROFILE · DFT 260 MICRONS · WITNESSED DNV</text>' +
      '<text x="320" y="266" fill="#fef08a" font-family="monospace" font-size="13" text-anchor="middle">DEMO INSPECTION PHOTO · STORED IN OFFLINE INDEXEDDB VAULT</text></svg>'
    );

    var seeds = [
      { id: "DOC-DEMO-INV1", eventId: "EVT-DEMO-01", entityType: "INVOICE", entityId: "INV-D1", entityLabel: "YRD-INV-2026-01", category: "Invoice", fileName: "YRD-INV-2026-01_Progress_Bill.html", mime: "text/html", uploadedBy: "proc.fin", notes: "Balanced progress invoice mapped to J-043 & J-042", url: buildDemoHtml("DRYDOCK WORLD YARD A — PROGRESS INVOICE #YRD-INV-2026-01", "#8d6e3f", "MT VALAD HORIZON (IMO 9842110) · DD-2026-HORIZON", [["J-043 Hull Blasting & Coating", "40,000.00 USD"], ["J-042 BV-14 Overhaul (50%)", "20,000.00 USD"], ["Net Invoice Total", "<strong>60,000.00 USD</strong>"]]) },
      { id: "DOC-DEMO-PHOTO1", eventId: "EVT-DEMO-01", entityType: "JOB", entityId: "JOB-DEMO-02", entityLabel: "J-043", category: "Image", fileName: "J-043_Hull_Blasting_DFT_260um.svg", mime: "image/svg+xml", uploadedBy: "supt.dock", notes: "Post-blast SA 2.5 coating verification photo", url: svgPhoto },
      { id: "DOC-DEMO-CERT1", eventId: "EVT-DEMO-01", entityType: "CERTIFICATE", entityId: "UAE-GAS-FREE", entityLabel: "UAE Gas-Free Cert", category: "Certificate", fileName: "UAE_Trakhees_GasFree_411.html", mime: "text/html", expiryDate: "2027-01-15", uploadedBy: "survey.cls", notes: "Issued by approved chemist for UAE dry-docking", url: buildDemoHtml("TRAKHEES / CIVIL DEFENCE — GAS-FREE & HOT WORK CLEARANCE", "#1b664b", "Ref: UAE-GF-2026-411 · MT VALAD HORIZON", [["Spaces Tested", "Pump Room, COT-2P, Aft Peak"], ["Readings", "O2 20.9% · LEL 0% · H2S 0 ppm"], ["Valid Until", "2027-01-15"]]) },
      { id: "DOC-DEMO-ISO9001", eventId: "EVT-DEMO-01", entityType: "YARD", entityId: "YRD-DEMO-01", entityLabel: "Dock #1 — Graving Dock 1", category: "ISO Certificate", fileName: "ISO_9001_2015_QMS_Certificate.html", mime: "text/html", expiryDate: "2028-04-30", uploadedBy: "owner.xeros", notes: "Integrated Yard QMS / EMS / OHS accreditation", url: buildDemoHtml("ISO 9001:2015 / 14001 / 45001 — YARD ACCREDITATION", "#17586b", "Drydock World Coastal Yard · Consecutive Shore Docks #1–#5", [["QMS Scope", "Ship repair, steel renewal, blasting & outfitting"], ["EMS / OHS", "Grit containment, washwater bunding & PTW"]]) },
      { id: "DOC-DEMO-INST1", eventId: "EVT-DEMO-01", entityType: "JOB", entityId: "JOB-DEMO-01", entityLabel: "J-042", category: "Job Instruction", fileName: "J-042_BV14_Work_Instruction.html", mime: "text/html", uploadedBy: "supt.dock", notes: "Hydrostatic test & valve overhaul work instruction", url: buildDemoHtml("JOB INSTRUCTION — J-042 (BALLAST VALVE BV-14)", "#17586b", "Supply: Owner Materials / Yard Labor", [["Hydro Test", "1.5x working pressure for 30 min witnessed by DNV"], ["Safety", "Active Gas-Free & Lockout-Tagout required"]]) },
      { id: "DOC-DEMO-MAN1", eventId: "EVT-DEMO-01", entityType: "EQUIPMENT", entityId: "EQP-DEMO-01", entityLabel: "Simplex Aft Sterntube Seal", category: "Manual", fileName: "OEM_Simplex_Seal_Manual.html", mime: "text/html", uploadedBy: "owner.xeros", notes: "Torque specs & header tank test procedure", url: buildDemoHtml("OEM MAINTENANCE MANUAL — SIMPLEX STERNTUBE SEAL", "#8d6e3f", "SFI 633 · Stern Tube", [["Torque", "Cross-torque clamp ring bolts to 85 Nm"], ["Verification", "24h static oil head pressure test before float-off"]]) }
    ];

    return Promise.all(seeds.map(function (s) {
      return putVaultRecord({
        id: s.id, eventId: s.eventId, entityType: s.entityType, entityId: s.entityId,
        entityLabel: s.entityLabel, category: s.category, fileName: s.fileName,
        mime: s.mime, sizeBytes: s.url.length, expiryDate: s.expiryDate || "",
        notes: s.notes, uploadedBy: s.uploadedBy
      }, s.url, targetWs);
    }));
  }

  /* -------------------- Region-Aware Certificate Compliance & Water-Entry Gate -------------------- */
  var REGION_LIST = ["UAE / Middle East", "Singapore", "India", "EU / UK", "China", "USA", "Turkey", "Global IMO / Class"];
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
    if (/dubai|uae|bahrain|drydock world/.test(text)) return "UAE / Middle East";
    if (/singapore|tuas|keppel|seatrium/.test(text)) return "Singapore";
    if (/cochin|mumbai|pipavav|india/.test(text)) return "India";
    if (/tuzla|yalova|turkey/.test(text)) return "Turkey";
    if (/shanghai|zhoushan|cosco|china/.test(text)) return "China";
    if (/rotterdam|lisbon|brest|uk/.test(text)) return "EU / UK";
    if (/norfolk|galveston|usa/.test(text)) return "USA";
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
    var region = detectRegion(ev), vType = String((vessel && vessel.vesselType) || "").toLowerCase(), scope = String((ev && ev.surveyScope) || ""), reqs = [];
    GLOBAL_CERTS.forEach(function (c) { if (c.scope === "ALL" || c.scope === scope) reqs.push(Object.assign({ layer: "Global IMO / Class" }, c)); });
    (REGIONAL_CERTS[region] || []).forEach(function (c) { reqs.push(Object.assign({ layer: "Regional (" + region + ")" }, c)); });
    if (vType.indexOf("tanker") !== -1) VESSEL_TYPE_CERTS.Tanker.forEach(function (c) { reqs.push(Object.assign({ layer: "Vessel Type (Tanker)" }, c)); });
    else if (vType.indexOf("bulk") !== -1) VESSEL_TYPE_CERTS.Bulk.forEach(function (c) { reqs.push(Object.assign({ layer: "Vessel Type (Bulk)" }, c)); });
    else if (/gas|lng|lpg/.test(vType)) VESSEL_TYPE_CERTS.Gas.forEach(function (c) { reqs.push(Object.assign({ layer: "Vessel Type (Gas)" }, c)); });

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
      var matchedDoc = evDocs.find(function (d) { return d.entityId === req.code || (matchedRdy && d.entityId === matchedRdy.id); });
      var status = "Missing", validUntil = (matchedRdy && matchedRdy.validUntil) || (matchedDoc && matchedDoc.expiryDate) || "";
      if (matchedRdy) {
        if (matchedRdy.status === "Expired" || matchedRdy.status === "Withdrawn" || isExpired(validUntil)) status = "Expired";
        else if (validUntil && daysBetween(today, validUntil) <= 14) status = "Expiring Soon";
        else status = "Cleared";
      } else if (matchedDoc) status = isExpired(validUntil) ? "Expired" : "Cleared";
      return Object.assign({}, req, { status: status, validUntil: validUntil, permitRef: (matchedRdy && matchedRdy.permitRef) || (matchedDoc && matchedDoc.fileName) || "", readinessId: matchedRdy ? matchedRdy.id : "", docId: matchedDoc ? matchedDoc.id : "" });
    });

    return {
      region: region, total: items.length,
      cleared: items.filter(function (x) { return x.status === "Cleared"; }).length,
      expiring: items.filter(function (x) { return x.status === "Expiring Soon"; }).length,
      expired: items.filter(function (x) { return x.status === "Expired"; }).length,
      missing: items.filter(function (x) { return x.status === "Missing"; }).length,
      items: items
    };
  }

  function evaluateVesselWaterClearance(vessel, events, readinessList, vaultDocs) {
    if (!vessel) return { cleared: false, label: "No Vessel", missingCount: 1 };
    var docs = (vaultDocs || []).filter(function (d) { return d.entityType === "VESSEL" && d.entityId === vessel.id; });
    var ev = (events || []).find(function (e) { return e.vesselId === vessel.id; });
    var evR = ev ? (readinessList || []).filter(function (r) { return r.eventId === ev.id && r.applicable !== false; }) : [];
    var expired = evR.some(function (r) { return r.status === "Expired" || r.status === "Withdrawn" || isExpired(r.validUntil); });
    var hasValidDoc = docs.some(function (d) { return !d.expiryDate || !isExpired(d.expiryDate); });
    var cleared = !expired && (hasValidDoc || evR.some(function (r) { return r.status === "Cleared"; }));
    return { cleared: cleared, label: cleared ? "Cleared for Water" : (expired ? "Float-Off Hold (Expired)" : "Float-Off Hold (Certs)") };
  }

  /* -------------------- Historical Fitment & Enlarged Demo Seed -------------------- */
  function analyzeHistoricalFitment(targetVessel, currentEventId, stateObj) {
    var st = stateObj || {}, vessels = st.vessels || [], events = st.events || [], jobs = st.jobs || [], vos = st.variations || [], milestones = st.milestones || [];
    if (!targetVessel) return { repeatEvents: [], similarFitments: [] };
    function summarizePastEvent(ev, vsl) {
      var evJobs = jobs.filter(function (j) { return j.eventId === ev.id; });
      var evVos = vos.filter(function (v) { return v.eventId === ev.id; });
      var evMs = milestones.filter(function (m) { return m.eventId === ev.id; });
      var award = evJobs.reduce(function (s, j) { return s + (Number(j.awardedAmount) || 0); }, 0);
      var voNet = evVos.filter(function (v) { return ["Approved", "Instructed", "Reconciled"].indexOf(v.status) !== -1; }).reduce(function (s, v) { return s + (Number(v.costDelta) || 0); }, 0);
      var offhire = calcOffHireExposure(evMs, ev.dailyOffhireRate);
      var fit = checkDockFitment(targetVessel, ev);
      return {
        eventId: ev.id, dockingCode: ev.dockingCode, vesselName: vsl ? vsl.name : "Unknown",
        vesselImo: vsl ? vsl.imo : "", vesselType: vsl ? vsl.vesselType : "",
        vesselDims: vsl ? (vsl.loa + "m × " + vsl.beam + "m × " + vsl.draft + "m") : "—",
        yardName: ev.appointedYard || "Unassigned Yard", dockBerth: ev.dockBerth || "—",
        region: detectRegion(ev), surveyScope: ev.surveyScope || "—", jobCount: evJobs.length,
        awardTotal: round2(award), voOverrunPct: award > 0 ? round2((voNet / award) * 100) : 0,
        slipDays: offhire.slipDays, fitsTarget: fit.fits, fitIssues: fit.issues,
        loaMargin: ev.dockMaxLoa ? round2(Number(ev.dockMaxLoa) - Number(targetVessel.loa || 0)) : null,
        beamMargin: ev.dockMaxBeam ? round2(Number(ev.dockMaxBeam) - Number(targetVessel.beam || 0)) : null,
        draftMargin: ev.dockMaxDraft ? round2(Number(ev.dockMaxDraft) - Number(targetVessel.draft || 0)) : null
      };
    }
    var repeatEvents = [], similarFitments = [];
    events.forEach(function (ev) {
      if (ev.id === currentEventId) return;
      var evVessel = vessels.find(function (v) { return v.id === ev.vesselId; });
      if (!evVessel) return;
      if (evVessel.id === targetVessel.id || (targetVessel.imo && evVessel.imo && String(targetVessel.imo).trim() === String(evVessel.imo).trim())) {
        repeatEvents.push(summarizePastEvent(ev, evVessel));
      } else {
        var loaDiff = targetVessel.loa && evVessel.loa ? Math.abs(evVessel.loa - targetVessel.loa) / targetVessel.loa : 1;
        var beamDiff = targetVessel.beam && evVessel.beam ? Math.abs(evVessel.beam - targetVessel.beam) / targetVessel.beam : 1;
        var sameType = String(targetVessel.vesselType || "").toLowerCase() === String(evVessel.vesselType || "").toLowerCase();
        if ((loaDiff <= 0.12 && beamDiff <= 0.12) || (sameType && checkDockFitment(targetVessel, ev).fits)) similarFitments.push(summarizePastEvent(ev, evVessel));
      }
    });
    return { repeatEvents: repeatEvents, similarFitments: similarFitments };
  }

  function buildDemoSeed(wsId) {
    var v1 = "VSL-DEMO-01", v2 = "VSL-DEMO-02", v3 = "VSL-DEMO-03", v4 = "VSL-DEMO-04";
    var eActive = "EVT-DEMO-01", eHist = "EVT-DEMO-HIST-2024", eIndia = "EVT-DEMO-INDIA-2026";
    var j1 = "JOB-DEMO-01", j2 = "JOB-DEMO-02", j3 = "JOB-DEMO-03", j4 = "JOB-DEMO-04", j5 = "JOB-DEMO-05", j6 = "JOB-DEMO-06", jHist1 = "JOB-HIST-01", jHist2 = "JOB-HIST-02", jInd1 = "JOB-IND-01";
    return {
      vessels: [
        { id: v1, name: "MT VALAD HORIZON", imo: "9842110", owner: "Horizon Tankers Ltd", vesselType: "Product Tanker", classSociety: "DNV", loa: 183.0, beam: 32.2, draft: 11.4 },
        { id: v2, name: "MT VALAD MERIDIAN", imo: "9842122", owner: "Horizon Tankers Ltd", vesselType: "Product Tanker", classSociety: "DNV", loa: 185.0, beam: 32.2, draft: 11.5 },
        { id: v3, name: "MV BHARAT CREST", imo: "9731044", owner: "Deccan Bulk Shipping", vesselType: "Bulk Carrier", classSociety: "LR", loa: 190.0, beam: 32.3, draft: 12.1 },
        { id: v4, name: "MT ARABIAN GULF", imo: "9688421", owner: "Gulf Energy Carriers", vesselType: "Crude Tanker", classSociety: "ABS", loa: 248.0, beam: 44.0, draft: 14.2 }
      ],
      yards: [
        { id: "YRD-DEMO-01", facilityName: "Drydock World Coastal Yard", dockNumber: 1, dockName: "Graving Dock 1", dockType: "Graving Dock", maxLoa: 210, maxBeam: 36, maxDraft: 11.8, capacityMt: 45000, craneMt: 60, region: "UAE / Middle East", isoStatus: "ISO 9001 / 14001 / 45001", occupiedBy: "" },
        { id: "YRD-DEMO-02", facilityName: "Drydock World Coastal Yard", dockNumber: 2, dockName: "Graving Dock 2", dockType: "Graving Dock", maxLoa: 240, maxBeam: 40, maxDraft: 12.5, capacityMt: 70000, craneMt: 80, region: "UAE / Middle East", isoStatus: "ISO 9001 / 14001 / 45001", occupiedBy: "MT VALAD HORIZON" },
        { id: "YRD-DEMO-03", facilityName: "Drydock World Coastal Yard", dockNumber: 3, dockName: "Floating Dock 3", dockType: "Floating Dock", maxLoa: 195, maxBeam: 34, maxDraft: 10.5, capacityMt: 28000, craneMt: 40, region: "UAE / Middle East", isoStatus: "ISO 9001 / 14001", occupiedBy: "" },
        { id: "YRD-DEMO-04", facilityName: "Drydock World Coastal Yard", dockNumber: 4, dockName: "Repair Berth 4", dockType: "Repair Berth", maxLoa: 280, maxBeam: 48, maxDraft: 15.0, capacityMt: 120000, craneMt: 100, region: "UAE / Middle East", isoStatus: "ISO 9001 / 45001", occupiedBy: "MT ARABIAN GULF" },
        { id: "YRD-DEMO-05", facilityName: "Drydock World Coastal Yard", dockNumber: 5, dockName: "Slipway Bay 5", dockType: "Slipway", maxLoa: 120, maxBeam: 22, maxDraft: 6.5, capacityMt: 9000, craneMt: 25, region: "UAE / Middle East", isoStatus: "ISO 9001", occupiedBy: "" }
      ],
      equipment: [
        { id: "EQP-DEMO-01", eventId: eActive, sfiCode: "633", name: "Simplex Aft Sterntube Seal", maker: "SKF Marine", location: "Stern Tube", status: "Overhaul In Progress", nextServiceDate: "2029-12-01", certExpiry: "2027-12-20" },
        { id: "EQP-DEMO-02", eventId: eActive, sfiCode: "721", name: "Ballast Valve BV-14 (DN350)", maker: "Nakakita", location: "Pump Room", status: "Awaiting Seal Kit", nextServiceDate: "2027-06-15", certExpiry: "2027-01-15" },
        { id: "EQP-DEMO-03", eventId: eActive, sfiCode: "651", name: "Main Engine Turbocharger #1", maker: "ABB A170-L", location: "Engine Room", status: "Scheduled", nextServiceDate: "2027-03-01", certExpiry: "2028-05-10" }
      ],
      events: [
        { id: eActive, workspaceId: wsId || "WS-DEFAULT", vesselId: v1, dockingCode: "DD-2026-HORIZON", dockRegion: "UAE / Middle East", surveyScope: "Special Survey", sponsor: "Technical Director", appointedYard: "Drydock World Yard A", dockBerth: "Graving Dock 2", dockMaxLoa: 240, dockMaxBeam: 40, dockMaxDraft: 12.5, currency: "USD", yardTimezone: "UTC+04:00", targetBudget: 145000, dailyOffhireRate: 18500, ownerDirectCosts: 14000, lat: 25.2528, lng: 55.2708 },
        { id: eHist, workspaceId: wsId || "WS-DEFAULT", vesselId: v1, dockingCode: "DD-2024-HORIZON", dockRegion: "Singapore", surveyScope: "Intermediate Survey", sponsor: "Fleet Manager", appointedYard: "Keppel Tuas Shipyard", dockBerth: "Tuas Dock 1", dockMaxLoa: 250, dockMaxBeam: 42, dockMaxDraft: 13.0, currency: "USD", yardTimezone: "UTC+08:00", targetBudget: 115000, dailyOffhireRate: 17000, ownerDirectCosts: 9500, lat: 1.2644, lng: 103.6352 },
        { id: eIndia, workspaceId: wsId || "WS-DEFAULT", vesselId: v3, dockingCode: "DD-2026-CREST", dockRegion: "India", surveyScope: "Special Survey", sponsor: "Operations VP", appointedYard: "Cochin Shipyard Limited", dockBerth: "Dry Dock 1", dockMaxLoa: 255, dockMaxBeam: 42.8, dockMaxDraft: 12.8, currency: "USD", yardTimezone: "UTC+05:30", targetBudget: 165000, dailyOffhireRate: 15500, ownerDirectCosts: 11000, lat: 9.9562, lng: 76.2903 }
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
        { id: j1, eventId: eActive, jobNumber: "J-042", revision: 2, category: "Machinery", equipmentTag: "BV-14", spaceId: "Pump Room", title: "Ballast valve BV-14 removal, workshop overhaul, refit & pressure test", supplySplit: "Owner Materials / Yard Labor", complianceTags: "ISO-9001, Class", internalEstimate: 22000, awardedAmount: 24000, scopeStatus: "Issued", executionStatus: "In Progress", progressPct: 60, isBlocked: true, blockerReason: "Awaiting owner-supplied Viton seal kit", blockerOwner: "Procurement", affectedMilestone: "Undocking", instructionsPdf: null, sourceRefs: ["PMS-WO-4410"] },
        { id: j2, eventId: eActive, jobNumber: "J-043", revision: 1, category: "Hull/Coating", equipmentTag: "HULL-UW", spaceId: "Underwater Hull", title: "100 m2 underwater hull blasting, epoxy coating & sea chest anodes including staging", supplySplit: "Yard All", complianceTags: "ISO-8501, Class, AFS", internalEstimate: 38000, awardedAmount: 40000, scopeStatus: "Issued", executionStatus: "Owner Accepted", progressPct: 100, isBlocked: false, instructionsPdf: null, sourceRefs: ["STD-COAT-01", "OWN-2026-11"] },
        { id: j3, eventId: eActive, jobNumber: "J-044", revision: 1, category: "Steel", equipmentTag: "COT-2P", spaceId: "Cargo Tank 2P", title: "2.4 MT under-deck longitudinal stiffener steel renewal & vacuum box test", supplySplit: "Yard All", complianceTags: "IACS UR Z10, Class", internalEstimate: 19500, awardedAmount: 21000, scopeStatus: "Issued", executionStatus: "Reported Complete", progressPct: 95, isBlocked: false, instructionsPdf: null, sourceRefs: ["ESP-2026-01"] },
        { id: j4, eventId: eActive, jobNumber: "J-045", revision: 1, category: "Machinery", equipmentTag: "TAILSHAFT", spaceId: "Stern Tube", title: "Tailshaft withdrawal, sterntube simplex seal renewal & rudder clearance check", supplySplit: "Owner Materials / Yard Labor", complianceTags: "Class Special Survey", internalEstimate: 15000, awardedAmount: 15000, scopeStatus: "Approved", executionStatus: "Released", progressPct: 25, isBlocked: false, instructionsPdf: null, sourceRefs: ["CLS-SS-2026"] },
        { id: j5, eventId: eActive, jobNumber: "J-046", revision: 1, category: "Electrical", equipmentTag: "MSB-440V", spaceId: "Engine Control Room", title: "Main switchboard 440V breaker thermography, cleaning & megger insulation test", supplySplit: "Yard All", complianceTags: "IEC-60092, Class", internalEstimate: 6500, awardedAmount: 0, scopeStatus: "Technical Review", executionStatus: "Planned", progressPct: 0, isBlocked: false, instructionsPdf: null, sourceRefs: ["PMS-WO-4501"] },
        { id: j6, eventId: eActive, jobNumber: "J-047", revision: 1, category: "Automation", equipmentTag: "ODME-01", spaceId: "Cargo Control Room", title: "Oil Discharge Monitoring Equipment (ODME) calibration & MARPOL class witness", supplySplit: "Owner All", complianceTags: "MARPOL Annex I", internalEstimate: 4800, awardedAmount: 0, scopeStatus: "Draft", executionStatus: "Planned", progressPct: 0, isBlocked: false, instructionsPdf: null, sourceRefs: ["MARPOL-2026"] },
        { id: jHist1, eventId: eHist, jobNumber: "J-011", revision: 1, category: "Hull/Coating", equipmentTag: "HULL-UW", spaceId: "Underwater Hull", title: "Full flat-bottom hydro-washing, touch-up anti-corrosive & silicone anti-fouling", supplySplit: "Yard All", complianceTags: "ISO-8501, AFS", internalEstimate: 54000, awardedAmount: 58000, scopeStatus: "Issued", executionStatus: "Owner Accepted", progressPct: 100, isBlocked: false, instructionsPdf: null, sourceRefs: ["DD-2024"] },
        { id: jHist2, eventId: eHist, jobNumber: "J-012", revision: 1, category: "Machinery", equipmentTag: "SEACHEST", spaceId: "Engine Room", title: "Overhaul 14 shipside sea valves & pressure test to 1.5x working pressure", supplySplit: "Owner Materials / Yard Labor", complianceTags: "Class", internalEstimate: 31000, awardedAmount: 34000, scopeStatus: "Issued", executionStatus: "Owner Accepted", progressPct: 100, isBlocked: false, instructionsPdf: null, sourceRefs: ["DD-2024"] },
        { id: jInd1, eventId: eIndia, jobNumber: "J-001", revision: 1, category: "Steel", equipmentTag: "HOLD-3", spaceId: "Cargo Hold #3", title: "Hatch coaming compression bar renewal & ultrasonic hose tightness test", supplySplit: "Yard All", complianceTags: "LR ESP", internalEstimate: 28000, awardedAmount: 0, scopeStatus: "Draft", executionStatus: "Planned", progressPct: 0, isBlocked: false, instructionsPdf: null, sourceRefs: ["ESP-BLK-03"] }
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
        { id: "BID-D1", eventId: eActive, yardName: "Drydock World Yard A", specRev: 2, offeredSlot: "2026-12-03", dockDays: 15, baseSubtotal: 100000, stagingAdjustment: 0, steamingDays: 1, steamingCost: 14000, quotedTotalBase: 100000, currency: "USD", exchangeRate: 1, hasBlankLines: false, exclusions: "All staging, craneage & shore power included", pastPerformanceScore: 92 },
        { id: "BID-D2", eventId: eActive, yardName: "Harbor Repair Yard B", specRev: 2, offeredSlot: "2026-12-05", dockDays: 18, baseSubtotal: 92000, stagingAdjustment: 8500, steamingDays: 2, steamingCost: 22000, quotedTotalBase: 100500, currency: "USD", exchangeRate: 1, hasBlankLines: false, exclusions: "Staging (+6,000) & wharf crane (+2,500) priced separately", pastPerformanceScore: 79 },
        { id: "BID-D3", eventId: eActive, yardName: "Gulf Marine Yard C", specRev: 1, offeredSlot: "2026-12-08", dockDays: 16, baseSubtotal: 88000, stagingAdjustment: 4000, steamingDays: 1.5, steamingCost: 18000, quotedTotalBase: 92000, currency: "USD", exchangeRate: 1, hasBlankLines: true, exclusions: "Blank pricing on J-044 steel & gas-freeing", pastPerformanceScore: 74 }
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
        { id: "INV-D1", eventId: eActive, invoiceNumber: "YRD-INV-2026-01", invoiceType: "Progress Invoice", netAmount: 60000, allocatedAmount: 60000, disputedAmount: 0, retentionAmount: 3000, creditOffset: 0, status: "Approved for Payment", vaultDocId: "DOC-DEMO-INV1", allocations: [{ ref: "J-043", label: "Underwater hull blasting & coating", amount: 40000 }, { ref: "J-042", label: "Ballast valve BV-14 overhaul (milestone)", amount: 20000 }] },
        { id: "INV-D2", eventId: eActive, invoiceNumber: "YRD-INV-2026-02", invoiceType: "Progress Invoice", netAmount: 29500, allocatedAmount: 21000, disputedAmount: 4000, retentionAmount: 1050, creditOffset: 0, status: "Reconciling", vaultDocId: "", allocations: [{ ref: "J-044", label: "COT-2P steel renewal base scope", amount: 21000 }] },
        { id: "INV-D3", eventId: eActive, invoiceNumber: "YRD-CRN-2026-01", invoiceType: "Credit Note", netAmount: -3000, allocatedAmount: -3000, disputedAmount: 0, retentionAmount: 0, creditOffset: 0, status: "Approved for Payment", vaultDocId: "", allocations: [{ ref: "VO-002", label: "Boot-top blast area omission credit", amount: -3000 }] }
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
        { id: "AUD-D1", utcTimestamp: new Date().toISOString(), actorId: "owner.xeros", role: "Customer project engineer", entity: "DEMO", action: "LOAD_FULL_SANDBOX", details: "Loaded 5-dock shore yard, 4 vessels, machinery & vault docs", prevHash: "GENESIS", chainHash: hashChain("GENESIS|DEMO|FULL") }
      ]
    };
  }

  /* -------------------- Auth, Ledger, Rules & Connector (2 Presets Only) -------------------- */
  function makeAccountRecord(opts) {
    var id = String(opts.loginId || "").trim(), pass = String(opts.password || "");
    var roleList = Array.isArray(opts.roles) && opts.roles.length ? opts.roles : [opts.role];
    return {
      loginId: id, displayName: String(opts.displayName || "").trim(),
      passwordHash: hashChain(id.toLowerCase() + "::" + pass), role: opts.role, assignedRole: opts.role,
      roles: opts.isOwnerMaster ? ROLES.slice() : roleList, isOwnerMaster: Boolean(opts.isOwnerMaster),
      orgId: String(opts.orgId || "").trim(), workspaceIds: opts.workspaceIds || [],
      vesselIds: opts.vesselIds || [], eventIds: opts.eventIds || [],
      approvalLimit: Number(opts.approvalLimit) || 0, deputyForId: opts.deputyForId || "",
      deputyFrom: opts.deputyFrom || "", deputyUntil: opts.deputyUntil || "",
      active: opts.active !== false, createdAt: new Date().toISOString()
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
    if (!parsed) { var fresh = { users: buildSeedUsers(), session: null, securityLog: [] }; saveAuth(fresh); return fresh; }
    return { users: Array.isArray(parsed.users) && parsed.users.length ? parsed.users : buildSeedUsers(), session: parsed.session || null, securityLog: Array.isArray(parsed.securityLog) ? parsed.securityLog : [] };
  }
  function saveAuth(auth) { try { localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); } catch (e) {} }
  function logSecurity(auth, actorId, role, action, detail) {
    auth.securityLog.unshift({ id: uid("SEC"), utcTimestamp: new Date().toISOString(), actorId: actorId || "UNAUTHENTICATED", role: role || "", action: action, detail: detail || "" });
  }
  function loginWithCredentials(loginId, password) {
    var cleanId = String(loginId || "").trim(), cleanPass = String(password || ""), auth = loadAuth(), match = null, i;
    for (i = 0; i < auth.users.length; i++) {
      var u = auth.users[i];
      if (u.active !== false && u.loginId.toLowerCase() === cleanId.toLowerCase() && u.passwordHash === hashChain(u.loginId.toLowerCase() + "::" + cleanPass)) { match = u; break; }
    }
    if (!match) { logSecurity(auth, cleanId || "UNKNOWN", "", "LOGIN_FAILED", "Invalid login ID or password"); saveAuth(auth); return { ok: false, error: "Invalid login ID or password." }; }
    var isOwner = Boolean(match.isOwnerMaster);
    auth.session = {
      loginId: match.loginId, displayName: match.displayName || "", role: match.role, assignedRole: match.role,
      allowedRoles: isOwner ? ROLES.slice() : (match.roles || [match.role]).slice(),
      isOwnerMaster: isOwner, orgId: match.orgId || "", approvalLimit: Number(match.approvalLimit) || 0,
      deputyForId: match.deputyForId || "", deputyFrom: match.deputyFrom || "", deputyUntil: match.deputyUntil || "",
      loggedInAt: new Date().toISOString()
    };
    logSecurity(auth, match.loginId, match.role, "LOGIN_SUCCESS", isOwner ? "Owner session started" : "Role session started");
    saveAuth(auth); return { ok: true, session: auth.session };
  }
  function switchActiveRole(nextRole) {
    if (ROLES.indexOf(nextRole) === -1) return { ok: false, error: "Invalid role." };
    var auth = loadAuth();
    if (!auth.session) return { ok: false, error: "Not signed in." };
    var allowed = auth.session.isOwnerMaster ? ROLES : (auth.session.allowedRoles || [auth.session.assignedRole]);
    if (allowed.indexOf(nextRole) === -1) return { ok: false, error: "Role switch not authorized." };
    auth.session.role = nextRole; logSecurity(auth, auth.session.loginId, nextRole, "SWITCH_ROLE", nextRole); saveAuth(auth);
    return { ok: true, session: auth.session };
  }
  function logout() { var auth = loadAuth(), prev = auth.session; auth.session = null; logSecurity(auth, prev ? prev.loginId : "USER", prev ? prev.role : "", "LOGOUT", "Session ended"); saveAuth(auth); }
  function getSession() {
    var auth = loadAuth(); if (!auth.session) return null;
    var allowed = auth.session.isOwnerMaster ? ROLES : (auth.session.allowedRoles || [auth.session.assignedRole]);
    if (allowed.indexOf(auth.session.role) === -1) { auth.session.role = auth.session.assignedRole; saveAuth(auth); }
    return auth.session;
  }
  function getActiveRole(s) { s = s || getSession(); return s ? (s.isOwnerMaster || (s.allowedRoles || []).indexOf(s.role) !== -1 ? s.role : s.assignedRole) : ""; }
  function getPermissions(role) { var s = getSession(), target = s ? (s.isOwnerMaster ? (role || s.role) : getActiveRole(s)) : role; return ACCESS_MATRIX[target] || ACCESS_MATRIX["Customer project engineer"]; }
  function createUserAccount(opts) {
    var o = opts || {}, cleanId = String(o.loginId || "").trim(), cleanPass = String(o.password || "");
    if (!cleanId || cleanPass.length < 4) return { ok: false, error: "Login ID and password (4+ chars) are required." };
    var auth = loadAuth();
    if (!auth.session || getActiveRole(auth.session) !== "Administrator and auditor") return { ok: false, error: "Admin role required." };
    if (auth.users.some(function (u) { return u.loginId.toLowerCase() === cleanId.toLowerCase(); })) return { ok: false, error: "Login ID already exists." };
    var user = makeAccountRecord(o); auth.users.push(user); logSecurity(auth, auth.session.loginId, o.role, "CREATE_ACCOUNT", cleanId); saveAuth(auth);
    return { ok: true, user: user };
  }
  function toggleUserActive(loginId) {
    var auth = loadAuth(), target = auth.users.find(function (u) { return u.loginId === loginId; });
    if (!target || target.isOwnerMaster) return { ok: false, error: "Cannot disable owner account." };
    target.active = target.active === false; saveAuth(auth); return { ok: true, active: target.active };
  }
  function checkApprovalAuthority(amount, sess, cumulativeExposure) {
    var s = sess || getSession();
    if (!s) return { allowed: false, reason: "Authentication required." };
    if (s.isOwnerMaster) return { allowed: true, delegated: false, effectiveLimit: Infinity };
    var auth = loadAuth(), effectiveLimit = Number(s.approvalLimit) || 0, delegated = false, today = todayIso();
    if (s.deputyForId && (!s.deputyFrom || today >= s.deputyFrom) && (!s.deputyUntil || today <= s.deputyUntil)) {
      var p = auth.users.find(function (u) { return u.loginId === s.deputyForId && u.active !== false; });
      if (p && Number(p.approvalLimit) > effectiveLimit) { effectiveLimit = Number(p.approvalLimit); delegated = true; }
    }
    var checkVal = Math.max(Math.abs(Number(amount) || 0), Math.abs(Number(cumulativeExposure) || 0));
    if (effectiveLimit > 0 && checkVal > effectiveLimit) return { allowed: false, delegated: delegated, effectiveLimit: effectiveLimit, reason: "Amount exceeds mandate limit (" + effectiveLimit.toLocaleString() + ")." };
    return { allowed: true, delegated: delegated, effectiveLimit: effectiveLimit };
  }

  function snapshotJobRevision(job, priceLines, attachments, approvedBy) {
    var j = job || {};
    var snap = { id: uid("REV"), jobId: j.id || "", jobNumber: j.jobNumber || "", revNumber: Number(j.revision) || 1, title: j.title || "", category: j.category || "General", equipmentTag: j.equipmentTag || "", spaceId: j.spaceId || "", supplySplit: j.supplySplit || "Yard All", complianceTags: j.complianceTags || "", internalEstimate: round2(j.internalEstimate), priceLines: (priceLines || []).slice(), attachments: (attachments || []).slice(), approvedBy: String(approvedBy || ""), lockedAt: new Date().toISOString() };
    snap.digest = hashChain(JSON.stringify([snap.jobId, snap.revNumber, snap.title, snap.supplySplit, snap.lockedAt]));
    return snap;
  }
  function summarizeBidLines(bidLines, exchangeRate) {
    var rate = Number(exchangeRate) > 0 ? Number(exchangeRate) : 1, baseSubtotal = 0, stagingAdjustment = 0, optionalSubtotal = 0, unansweredCount = 0, excludedCount = 0;
    (bidLines || []).forEach(function (line) {
      var raw = line.unitPrice !== undefined ? line.unitPrice : line.amount, qty = line.qty !== undefined && line.qty !== "" ? Number(line.qty) : 1;
      if (line.excluded) { excludedCount++; stagingAdjustment += (Number(line.stagingAdjustment) || 0) * rate; return; }
      if (raw === "" || raw === null || raw === undefined || Number.isNaN(Number(raw))) { if (!line.optional) unansweredCount++; return; }
      var t = Number(raw) * (Number.isNaN(qty) ? 1 : qty) * rate;
      if (line.optional) optionalSubtotal += t; else baseSubtotal += t;
      stagingAdjustment += (Number(line.stagingAdjustment) || 0) * rate;
    });
    return { isComplete: unansweredCount === 0, comparableTotal: round2(baseSubtotal + stagingAdjustment), baseSubtotal: round2(baseSubtotal), stagingAdjustment: round2(stagingAdjustment), optionalSubtotal: round2(optionalSubtotal), unansweredCount: unansweredCount, excludedCount: excludedCount };
  }
  function buildYardComparisonMatrix(ev, bids, jobs) {
    var dailyRate = Number((ev && ev.dailyOffhireRate) || 0), budget = Number((ev && ev.targetBudget) || 0);
    var estSum = (jobs || []).reduce(function (s, j) { return s + (Number(j.internalEstimate) || 0); }, 0);
    var columns = (bids || []).map(function (b) {
      var fx = Number(b.exchangeRate) > 0 ? Number(b.exchangeRate) : 1;
      var baseSub = round2((b.baseSubtotal !== undefined ? Number(b.baseSubtotal) : Number(b.quotedTotalBase || 0)) * fx);
      var staging = round2(Number(b.stagingAdjustment || 0) * fx), comparableYard = round2(baseSub + staging);
      var dockDays = Number(b.dockDays || 0), offhireCost = round2(dockDays * dailyRate), steamingCost = round2(Number(b.steamingCost || 0));
      return { bidId: b.id, yardName: b.yardName, specRev: b.specRev || 1, offeredSlot: b.offeredSlot || "—", dockDays: dockDays, steamingDays: Number(b.steamingDays || 0), baseSubtotal: baseSub, stagingAdjustment: staging, comparableYard: comparableYard, offhireCost: offhireCost, steamingCost: steamingCost, trueLandedCost: round2(comparableYard + offhireCost + steamingCost), varianceVsBudget: budget > 0 ? round2(comparableYard - budget) : 0, varianceVsEst: estSum > 0 ? round2(comparableYard - estSum) : 0, hasBlankLines: Boolean(b.hasBlankLines), exclusions: b.exclusions || "None", pastPerformanceScore: Number(b.pastPerformanceScore || 0), isBestLanded: false, isLowestBase: false };
    });
    var completeCols = columns.filter(function (c) { return !c.hasBlankLines; });
    if (completeCols.length) {
      var minLanded = Math.min.apply(null, completeCols.map(function (c) { return c.trueLandedCost; }));
      var minBase = Math.min.apply(null, completeCols.map(function (c) { return c.baseSubtotal; }));
      completeCols.forEach(function (c) { if (c.trueLandedCost === minLanded) c.isBestLanded = true; if (c.baseSubtotal === minBase) c.isLowestBase = true; });
    }
    return { currency: (ev && ev.currency) || "USD", dailyOffhireRate: dailyRate, internalEstimateTotal: round2(estSum), budget: round2(budget), columns: columns };
  }
  function reconcileInvoiceLines(invoice, allocations) {
    var inv = invoice || {}, net = round2(inv.netAmount), disp = round2(inv.disputedAmount), ret = round2(inv.retentionAmount), off = round2(inv.creditOffset);
    var list = Array.isArray(allocations) && allocations.length ? allocations : (Array.isArray(inv.allocations) ? inv.allocations : []);
    var alloc = round2(list.length ? list.reduce(function (s, l) { return s + (Number((l || {}).amount) || 0); }, 0) : (Number(inv.allocatedAmount) || 0));
    var variance = round2(net - alloc - disp);
    return { isBalanced: Math.abs(variance) < 0.01, canSettle: Math.abs(variance) < 0.01 && disp >= 0, netAmount: net, allocatedAmount: alloc, disputedAmount: disp, retentionAmount: ret, creditOffset: off, unallocatedVariance: variance, netCashPayable: round2(alloc - ret - off) };
  }
  function computeCostWaterfall(ev, jobs, variations, invoices, milestones) {
    if (!ev) return { currency: "USD", budget: 0, originalAward: 0, approvedAdditions: 0, approvedOmissions: 0, revisedCommitment: 0, pendingVariations: 0, expectedYardCost: 0, ownerDirectCosts: 0, totalDockingCost: 0, invoicedApproved: 0, disputedTotal: 0, retentionHeld: 0, uninvoicedCommitment: 0, offhireDaysSlip: 0, offhireExposure: 0 };
    var jL = (jobs || []).filter(function (j) { return j.eventId === ev.id; }), vL = (variations || []).filter(function (v) { return v.eventId === ev.id; }), iL = (invoices || []).filter(function (i) { return i.eventId === ev.id; }), mL = (milestones || []).filter(function (m) { return m.eventId === ev.id; });
    var award = round2(jL.reduce(function (s, j) { return s + (Number(j.awardedAmount) || 0); }, 0));
    var adds = round2(vL.filter(function (v) { return ["Approved", "Instructed", "Reconciled"].indexOf(v.status) !== -1 && Number(v.costDelta) > 0; }).reduce(function (s, v) { return s + Number(v.costDelta); }, 0));
    var omis = round2(vL.filter(function (v) { return ["Approved", "Instructed", "Reconciled"].indexOf(v.status) !== -1 && Number(v.costDelta) < 0; }).reduce(function (s, v) { return s + Math.abs(Number(v.costDelta)); }, 0));
    var rev = round2(award + adds - omis), pend = round2(vL.filter(function (v) { return ["Raised", "Priced", "Reviewed"].indexOf(v.status) !== -1; }).reduce(function (s, v) { return s + (Number(v.costDelta) || 0); }, 0));
    var invApp = round2(iL.filter(function (i) { return i.status === "Approved for Payment"; }).reduce(function (s, i) { return s + (Number(i.allocatedAmount) || 0); }, 0));
    var offhire = calcOffHireExposure(mL, ev.dailyOffhireRate);
    return { currency: ev.currency || "USD", budget: round2(ev.targetBudget), originalAward: award, approvedAdditions: adds, approvedOmissions: omis, revisedCommitment: rev, pendingVariations: pend, expectedYardCost: round2(rev + pend), ownerDirectCosts: round2(ev.ownerDirectCosts || 0), totalDockingCost: round2(rev + pend + (Number(ev.ownerDirectCosts) || 0)), invoicedApproved: invApp, disputedTotal: round2(iL.reduce(function (s, i) { return s + (Number(i.disputedAmount) || 0); }, 0)), retentionHeld: round2(iL.reduce(function (s, i) { return s + (Number(i.retentionAmount) || 0); }, 0)), uninvoicedCommitment: round2(Math.max(0, rev - invApp)), offhireDaysSlip: offhire.slipDays, offhireExposure: offhire.exposureAmount };
  }
  function appendAuditRecord(auditLogs, entry) {
    var logs = Array.isArray(auditLogs) ? auditLogs : [], prev = logs.length && logs[0].chainHash ? logs[0].chainHash : "GENESIS", e = entry || {};
    var rec = { id: uid("AUD"), utcTimestamp: new Date().toISOString(), actorId: e.actorId || "SYSTEM", role: e.role || "", entity: e.entity || "SYSTEM", action: e.action || "UPDATE", details: e.details || "", prevHash: prev };
    rec.chainHash = hashChain([prev, rec.utcTimestamp, rec.actorId, rec.role, rec.entity, rec.action, rec.details].join("|"));
    logs.unshift(rec); return rec;
  }
  function verifyAuditChain(auditLogs) {
    var logs = Array.isArray(auditLogs) ? auditLogs : [], broken = [], i;
    for (i = logs.length - 1; i >= 0; i--) {
      var r = logs[i]; if (!r || !r.chainHash) continue;
      var expPrev = i === logs.length - 1 ? "GENESIS" : ((logs[i + 1] && logs[i + 1].chainHash) || "GENESIS");
      if (r.prevHash !== expPrev || r.chainHash !== hashChain([r.prevHash || expPrev, r.utcTimestamp, r.actorId || "SYSTEM", r.role || "", r.entity || "SYSTEM", r.action || "UPDATE", r.details || ""].join("|"))) broken.push(r.id || String(i));
    }
    return { valid: broken.length === 0, brokenIds: broken };
  }
  function isExpired(d) { return d ? String(d) < todayIso() : false; }
  function checkDockFitment(v, e) {
    v = v || {}; e = e || {}; var issues = [];
    if (e.dockMaxLoa && Number(v.loa) > Number(e.dockMaxLoa)) issues.push("LOA " + v.loa + "m exceeds " + e.dockMaxLoa + "m");
    if (e.dockMaxBeam && Number(v.beam) > Number(e.dockMaxBeam)) issues.push("Beam " + v.beam + "m exceeds " + e.dockMaxBeam + "m");
    if (e.dockMaxDraft && Number(v.draft) > Number(e.dockMaxDraft)) issues.push("Draft " + v.draft + "m exceeds " + e.dockMaxDraft + "m");
    return { fits: issues.length === 0, issues: issues };
  }
  function calcOffHireExposure(ms, rate) {
    var r = (ms || []).find(function (m) { return m.type === "Redelivery"; });
    if (!r || !r.baselineDate || !(r.actualDate || r.forecastDate)) return { slipDays: 0, exposureAmount: 0 };
    var d = Math.max(0, daysBetween(r.baselineDate, r.actualDate || r.forecastDate));
    return { slipDays: d, exposureAmount: round2(d * (Number(rate) || 0)) };
  }
  function createsActivityCycle(acts, evId, actId, predId) {
    if (!predId) return false; if (actId && actId === predId) return true;
    var map = {}, seen = {}; (acts || []).forEach(function (a) { if (a.eventId === evId) map[a.id] = a.predecessorId; });
    if (actId) seen[actId] = true; var cur = predId;
    while (cur) { if (seen[cur]) return true; seen[cur] = true; cur = map[cur]; }
    return false;
  }
  function checkJobReadiness(list, evId, jNo) {
    var s = (list || []).filter(function (r) { return r.eventId === evId && r.applicable !== false && (!jNo || !r.jobNumber || r.jobNumber === jNo) && (r.status === "Expired" || r.status === "Withdrawn" || isExpired(r.validUntil)); });
    return { isClear: s.length === 0, suspendedItems: s };
  }
  function canAcceptJob(job, rdy, tests) {
    if (!job) return { allowed: false, reason: "Missing job record." };
    if (!checkJobReadiness(rdy, job.eventId, job.jobNumber).isClear) return { allowed: false, reason: "Blocked by expired or withdrawn readiness permit/certificate." };
    var jt = (tests || []).filter(function (t) { return t.eventId === job.eventId && t.jobNumber === job.jobNumber; });
    if (jt.length && jt[jt.length - 1].result === "Failed") return { allowed: false, reason: "Latest test failed; rework and passing retest required." };
    return { allowed: true, reason: "" };
  }
  function shouldInvalidateVariationApproval(prev, nc, nd) {
    return Boolean(prev && ["Approved", "Instructed", "Reconciled"].indexOf(prev.status) !== -1 && (Number(prev.costDelta) !== Number(nc) || Number(prev.daysDelta || 0) !== Number(nd || 0)));
  }
  function classifyPmsHandoff(jobs, punch) {
    var openP = {}; (punch || []).forEach(function (p) { if (p.status !== "Verified Closed" && p.jobNumber) openP[p.jobNumber] = true; });
    var completedAccepted = [], partialOrCarryover = [], deferredOrOpen = [];
    (jobs || []).forEach(function (j) {
      if (j.executionStatus === "Owner Accepted" && !openP[j.jobNumber]) completedAccepted.push(j);
      else if (j.executionStatus === "Owner Accepted" || j.executionStatus === "Reported Complete" || Number(j.progressPct) > 0) partialOrCarryover.push(j);
      else deferredOrOpen.push(j);
    });
    return { completedAccepted: completedAccepted, partialOrCarryover: partialOrCarryover, deferredOrOpen: deferredOrOpen };
  }

  var DB_PRESETS = [
    { id: "local_session", name: "100% Offline Local Vault", desc: "Zero internet required. Stores state in localStorage & files in IndexedDB.", mode: "local_session", syncMethod: "POST", authHeaderName: "Authorization", placeholderUrl: "" },
    { id: "rest_api", name: "Existing ERP / SQL REST Bridge", desc: "Connect to AMOS, ShipNet, Oracle, or SQL Server middleware JSON endpoint.", mode: "rest_api", syncMethod: "POST", authHeaderName: "Authorization", placeholderUrl: "https://your-erp-bridge.company.com/api/drydock/state" }
  ];
  function listColumnMaps() {
    var list = safeParse(localStorage.getItem(MAP_PROFILES_KEY), null);
    if (!Array.isArray(list) || !list.length) {
      list = [
        { id: "MAP-AMOS-JOBS", name: "SpecTec AMOS Jobs Export", targetTable: "jobs", mapping: { jobNumber: "WO_NO", title: "WO_TITLE", equipmentTag: "COMP_CODE", category: "DISCIPLINE", internalEstimate: "EST_COST" } },
        { id: "MAP-SHIPNET-JOBS", name: "ShipNet Dry-Dock Spec CSV", targetTable: "jobs", mapping: { jobNumber: "SPEC_NO", title: "WORK_DESC", equipmentTag: "EQUIP_ID", spaceId: "LOCATION", internalEstimate: "BUDGET_USD" } }
      ];
      try { localStorage.setItem(MAP_PROFILES_KEY, JSON.stringify(list)); } catch (e) {}
    }
    return list;
  }
  function saveColumnMap(profile) {
    if (!profile || !profile.name) return { ok: false, error: "Profile name is required." };
    var list = listColumnMaps(), rec = Object.assign({ id: uid("MAP"), targetTable: "jobs", mapping: {} }, profile);
    var idx = list.findIndex(function (x) { return x.id === rec.id; });
    if (idx !== -1) list[idx] = rec; else list.unshift(rec);
    try { localStorage.setItem(MAP_PROFILES_KEY, JSON.stringify(list)); } catch (e) {}
    return { ok: true, profile: rec };
  }
  function getConnConfig() {
    var cfg = Object.assign({ presetId: "local_session", mode: "local_session", endpointUrl: "", authHeaderName: "Authorization", authHeaderValue: "", syncMethod: "POST", lastSyncAt: null, lastStatus: "Offline / Local Vault Ready" }, safeParse(localStorage.getItem(CONN_KEY), {}));
    if (cfg.presetId !== "local_session" && cfg.presetId !== "rest_api") cfg.presetId = cfg.mode === "rest_api" ? "rest_api" : "local_session";
    return cfg;
  }
  function saveConnConfig(patch) { var next = Object.assign(getConnConfig(), patch || {}); try { localStorage.setItem(CONN_KEY, JSON.stringify(next)); } catch (e) {} return next; }
  function getQueue() { var list = safeParse(localStorage.getItem(QUEUE_KEY), []); return Array.isArray(list) ? list : []; }
  function saveQueue(list) { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(list)); } catch (e) {} }
  function enqueueOp(entity, action, payload, status) {
    var q = getQueue(), cfg = getConnConfig();
    var item = { opId: uid("OP"), workspaceId: getActiveWorkspaceId(), entity: entity || "STATE", action: action || "UPDATE", payloadSummary: String(payload || ""), status: status || (navigator.onLine === false ? "pending" : (cfg.mode === "rest_api" && cfg.endpointUrl ? "pending" : "synced")), createdAt: new Date().toISOString() };
    q.unshift(item); if (q.length > 60) q.length = 60; saveQueue(q); return item;
  }
  function markPendingSynced(wsId) {
    var targetWs = wsId || getActiveWorkspaceId(), q = getQueue(), count = 0;
    q.forEach(function (item) { if (item.workspaceId === targetWs && item.status === "pending") { item.status = "synced"; item.syncedAt = new Date().toISOString(); count++; } });
    saveQueue(q); return count;
  }
  function resolveConflict(opId, resolution) {
    var q = getQueue(), item = q.find(function (x) { return x.opId === opId; });
    if (!item) return false; item.status = "synced"; item.resolution = resolution || "kept_local"; item.resolvedAt = new Date().toISOString(); saveQueue(q); return true;
  }
  function parseDelimitedText(text) {
    var lines = String(text || "").replace(/\r\n/g, "\n").split("\n").filter(function (l) { return l.trim().length > 0; });
    if (lines.length < 2) return [];
    var sep = lines[0].indexOf("\t") !== -1 ? "\t" : (lines[0].indexOf(";") !== -1 && lines[0].indexOf(",") === -1 ? ";" : ",");
    function splitLine(line) {
      var out = [], cur = "", inQ = false, i;
      for (i = 0; i < line.length; i++) { var ch = line[i]; if (ch === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; } else if (ch === sep && !inQ) { out.push(cur.trim()); cur = ""; } else cur += ch; }
      out.push(cur.trim()); return out;
    }
    var headers = splitLine(lines[0]);
    return lines.slice(1).map(function (line) { var vals = splitLine(line), obj = {}; headers.forEach(function (h, idx) { if (h) obj[h] = vals[idx] !== undefined ? vals[idx] : ""; }); return obj; });
  }
  function parseXmlText(text) {
    var doc = new DOMParser().parseFromString(String(text || ""), "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("Invalid XML structure.");
    return Array.from(doc.documentElement.children).map(function (node) { var obj = {}; Array.from(node.attributes).forEach(function (a) { obj[a.name] = a.value; }); Array.from(node.children).forEach(function (c) { obj[c.tagName] = c.textContent.trim(); }); return obj; });
  }
  function buildExitManifest(workspace, stateObj, secLogs) {
    var ws = workspace || getActiveWorkspace(), st = stateObj || {}, counts = {};
    Object.keys(st).forEach(function (k) { counts[k] = Array.isArray(st[k]) ? st[k].length : 0; });
    var manifest = { exportedAtUtc: new Date().toISOString(), workspace: ws, letterhead: getLetterheadConfig(ws.id), vaultDocuments: listVaultDocs(ws.id), recordCounts: counts, auditChainVerification: verifyAuditChain(st.auditLogs || []), data: st, securityLog: Array.isArray(secLogs) ? secLogs : [] };
    manifest.manifestDigest = hashChain(JSON.stringify([ws.id, manifest.exportedAtUtc, counts])); return manifest;
  }

  global.XerosWorkspaces = { listWorkspaces: listWorkspaces, getActiveWorkspaceId: getActiveWorkspaceId, setActiveWorkspaceId: setActiveWorkspaceId, getActiveWorkspace: getActiveWorkspace, getWorkspaceStateKey: getWorkspaceStateKey, createWorkspace: createWorkspace, grantSupportAccess: grantSupportAccess, getLetterheadConfig: getLetterheadConfig, saveLetterheadConfig: saveLetterheadConfig, buildDemoSeed: buildDemoSeed };
  global.XerosVault = { list: listVaultDocs, put: putVaultRecord, getData: getVaultFileData, remove: deleteVaultDoc, seedDemoDocs: seedDemoVaultDocs };
  global.XerosCompliance = { REGION_LIST: REGION_LIST, detectRegion: detectRegion, evaluateEvent: evaluateEventCompliance, evaluateVesselWaterClearance: evaluateVesselWaterClearance };
  global.XerosFitment = { analyze: analyzeHistoricalFitment };
  global.XerosAuth = { ROLES: ROLES, ACCESS_MATRIX: ACCESS_MATRIX, loginWithCredentials: loginWithCredentials, switchActiveRole: switchActiveRole, logout: logout, getSession: getSession, getActiveRole: getActiveRole, getPermissions: getPermissions, canAccessRoute: function (r, rt) { return (getPermissions(r).routes || []).indexOf(rt) !== -1; }, createUserAccount: createUserAccount, toggleUserActive: toggleUserActive, checkApprovalAuthority: checkApprovalAuthority, listUsers: function () { return loadAuth().users; }, getSecurityLog: function () { return loadAuth().securityLog; } };
  global.XerosLedger = { hashChain: hashChain, snapshotJobRevision: snapshotJobRevision, summarizeBidLines: summarizeBidLines, buildYardComparisonMatrix: buildYardComparisonMatrix, reconcileInvoiceLines: reconcileInvoiceLines, computeCostWaterfall: computeCostWaterfall, appendAuditRecord: appendAuditRecord, verifyAuditChain: verifyAuditChain };
  global.XerosRules = { isExpired: isExpired, checkDockFitment: checkDockFitment, calcOffHireExposure: calcOffHireExposure, createsActivityCycle: createsActivityCycle, checkJobReadiness: checkJobReadiness, canAcceptJob: canAcceptJob, shouldInvalidateVariationApproval: shouldInvalidateVariationApproval, classifyPmsHandoff: classifyPmsHandoff };
  global.XerosConnector = { DB_PRESETS: DB_PRESETS, getConfig: getConnConfig, saveConfig: saveConnConfig, listColumnMaps: listColumnMaps, saveColumnMap: saveColumnMap, getQueue: getQueue, enqueueOp: enqueueOp, markPendingSynced: markPendingSynced, resolveConflict: resolveConflict, parseDelimitedText: parseDelimitedText, parseXmlText: parseXmlText, buildExitManifest: buildExitManifest };
  global.XerosBridge = { evaluateBid: summarizeBidLines, evaluateInvoice: reconcileInvoiceLines, applyRevisionSnapshot: function (job, store, lines, files, approver) { store.jobRevisions = store.jobRevisions || []; var snap = snapshotJobRevision(job, lines, files, approver); store.jobRevisions.push(snap); return snap; }, logDecision: function (store, entry) { store.auditLogs = store.auditLogs || []; return appendAuditRecord(store.auditLogs, entry); } };
})(typeof window !== "undefined" ? window : globalThis);
