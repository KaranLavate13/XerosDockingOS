/* Xeros Docking OS — Document Vault, Row Modals, Letterhead Studio & Exports (xeros-docs.js)
   Full replacement for project root xeros-docs.js.
   100% offline-capable IndexedDB Vault integration, safe srcdoc/write previews,
   branded Letterhead Studio, and CSV/JSON/Manifest export helpers. */

(function (global) {
  "use strict";

  var activeTab = "vault";
  var letterState = {
    docType: "Docking Specification Cover",
    docRef: "SPEC-2026-001",
    recipient: "Drydock World Coastal Yard",
    subject: "Dry-Docking Scope, Safety & Commercial Transmittal",
    notes: "All work must comply with Class rules, approved docking plan, and active gas-free permits.",
    includeJobs: true,
    includeInvoices: false
  };

  function uid(prefix) {
    return (prefix || "DOC") + "-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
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

  function getWorkspace() {
    if (global.XerosWorkspaces && typeof global.XerosWorkspaces.getActiveWorkspace === "function") {
      return global.XerosWorkspaces.getActiveWorkspace();
    }
    return { id: "WS-DEFAULT", name: "Primary Workspace", ownerOrg: "Xeros Maritime", currency: "USD", timezone: "UTC" };
  }

  function getAppState() {
    if (global.XerosApp && typeof global.XerosApp.getState === "function") {
      return global.XerosApp.getState();
    }
    return { vessels: [], yards: [], events: [], jobs: [], invoices: [], variations: [], readiness: [], auditLogs: [] };
  }

  function getActiveEvent() {
    if (global.XerosApp && typeof global.XerosApp.getActiveEvent === "function") {
      return global.XerosApp.getActiveEvent();
    }
    var st = getAppState();
    return (st.events && st.events[0]) || null;
  }

  function getSession() {
    return global.XerosAuth && typeof global.XerosAuth.getSession === "function" ? global.XerosAuth.getSession() : null;
  }

  function getPerms() {
    if (!global.XerosAuth || typeof global.XerosAuth.getPermissions !== "function") {
      return { canUploadDocs: true, canManageLetterhead: true, canPrepareOutputs: true, readOnly: false };
    }
    var sess = getSession();
    var role = global.XerosAuth.getActiveRole ? global.XerosAuth.getActiveRole(sess) : (sess && sess.role);
    return global.XerosAuth.getPermissions(role);
  }

  function notify(msg, isErr) {
    if (global.XerosApp && typeof global.XerosApp.notify === "function") {
      global.XerosApp.notify(msg, Boolean(isErr));
    }
  }

  function listDocs(wsId) {
    if (!global.XerosVault || typeof global.XerosVault.list !== "function") return [];
    return global.XerosVault.list(wsId || getWorkspaceId()) || [];
  }

  function countDocsFor(entityType, entityId, filterCategory) {
    var wsId = getWorkspaceId();
    var docs = listDocs(wsId);
    return docs.filter(function (d) {
      if (entityType && d.entityType !== entityType) return false;
      if (entityId && d.entityId !== entityId) return false;
      if (filterCategory && filterCategory !== "ALL" && d.category !== filterCategory) return false;
      return true;
    }).length;
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error("No file selected."));
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || "")); };
      reader.onerror = function () { reject(new Error("Unable to read selected file.")); };
      reader.readAsDataURL(file);
    });
  }

  function extractHtmlFromDataUrl(dataUrl) {
    if (!dataUrl || typeof dataUrl !== "string") return "";
    if (dataUrl.indexOf("data:text/html") !== 0) return dataUrl;
    var commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) return "";
    var meta = dataUrl.slice(0, commaIdx);
    var body = dataUrl.slice(commaIdx + 1);
    if (meta.indexOf(";base64") !== -1) {
      try { return atob(body); } catch (e) { return ""; }
    }
    try { return decodeURIComponent(body); } catch (e) { return body; }
  }

  function closePreviewBackdrop() {
    var existing = document.getElementById("xerosPreviewBackdrop");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  function previewHtmlDocument(title, htmlContent, downloadName) {
    closePreviewBackdrop();
    var html = extractHtmlFromDataUrl(htmlContent || "");
    if (!html || !html.trim()) {
      html = "<!DOCTYPE html><html><head><meta charset=\"UTF-8\" /><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f1e29;}</style></head><body><h3>Empty document preview</h3></body></html>";
    }

    var backdrop = document.createElement("div");
    backdrop.id = "xerosPreviewBackdrop";
    backdrop.className = "xeros-preview-backdrop";

    var modal = document.createElement("div");
    modal.className = "xeros-preview-modal";

    var header = document.createElement("div");
    header.className = "modal-header";
    var h3 = document.createElement("h3");
    h3.textContent = title || "Document Preview";

    var actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "8px";
    actions.style.flexWrap = "wrap";

    var printBtn = document.createElement("button");
    printBtn.className = "btn btn-primary btn-sm";
    printBtn.type = "button";
    printBtn.textContent = "Print / Save PDF";

    var dlBtn = document.createElement("button");
    dlBtn.className = "btn btn-sm";
    dlBtn.type = "button";
    dlBtn.textContent = "Download HTML";

    var closeBtn = document.createElement("button");
    closeBtn.className = "btn btn-sm";
    closeBtn.type = "button";
    closeBtn.textContent = "Close";

    actions.appendChild(printBtn);
    actions.appendChild(dlBtn);
    actions.appendChild(closeBtn);
    header.appendChild(h3);
    header.appendChild(actions);

    var stage = document.createElement("div");
    stage.className = "xeros-preview-stage";

    var iframe = document.createElement("iframe");
    iframe.setAttribute("title", title || "Document Preview");
    iframe.style.width = "100%";
    iframe.style.height = "100%";
    iframe.style.border = "0";
    iframe.style.borderRadius = "8px";
    iframe.style.background = "#ffffff";

    stage.appendChild(iframe);
    modal.appendChild(header);
    modal.appendChild(stage);
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    try {
      iframe.srcdoc = html;
    } catch (e) {
      try {
        var doc = iframe.contentDocument || iframe.contentWindow.document;
        doc.open();
        doc.write(html);
        doc.close();
      } catch (err) {}
    }

    setTimeout(function () {
      try {
        var d = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
        if (d && (!d.body || !d.body.innerHTML.trim())) {
          d.open();
          d.write(html);
          d.close();
        }
      } catch (e) {}
    }, 80);

    printBtn.onclick = function () {
      try {
        if (iframe.contentWindow) {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
          return;
        }
      } catch (e) {}
      var w = window.open("", "_blank");
      if (w) {
        w.document.open();
        w.document.write(html);
        w.document.close();
        w.focus();
        w.print();
      }
    };

    dlBtn.onclick = function () {
      var blob = new Blob([html], { type: "text/html;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = downloadName || ((title || "document").replace(/[^a-z0-9_-]+/gi, "_") + ".html");
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    };

    closeBtn.onclick = closePreviewBackdrop;
    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop) closePreviewBackdrop();
    });
  }

  function previewDoc(docId) {
    if (!global.XerosVault || typeof global.XerosVault.getData !== "function") return;
    var wsId = getWorkspaceId();
    var meta = listDocs(wsId).find(function (d) { return d.id === docId; });
    if (!meta) return notify("Document metadata not found.", true);

    global.XerosVault.getData(docId).then(function (dataUrl) {
      var mime = String(meta.mime || "").toLowerCase();
      var name = String(meta.fileName || "").toLowerCase();
      if (mime.indexOf("text/html") === 0 || name.endsWith(".html") || name.endsWith(".htm")) {
        previewHtmlDocument(meta.fileName || meta.entityLabel || "Document Preview", dataUrl, meta.fileName);
        return;
      }

      closePreviewBackdrop();
      var backdrop = document.createElement("div");
      backdrop.id = "xerosPreviewBackdrop";
      backdrop.className = "xeros-preview-backdrop";

      var modal = document.createElement("div");
      modal.className = "xeros-preview-modal";

      var header = document.createElement("div");
      header.className = "modal-header";
      var h3 = document.createElement("h3");
      h3.textContent = meta.fileName || "File Preview";

      var actions = document.createElement("div");
      actions.style.display = "flex";
      actions.style.gap = "8px";

      var dl = document.createElement("a");
      dl.className = "btn btn-sm";
      dl.href = dataUrl || "#";
      dl.download = meta.fileName || "download";
      dl.textContent = "Download";

      var closeBtn = document.createElement("button");
      closeBtn.className = "btn btn-sm";
      closeBtn.type = "button";
      closeBtn.textContent = "Close";
      closeBtn.onclick = closePreviewBackdrop;

      actions.appendChild(dl);
      actions.appendChild(closeBtn);
      header.appendChild(h3);
      header.appendChild(actions);

      var stage = document.createElement("div");
      stage.className = "xeros-preview-stage";

      if (mime.indexOf("image/") === 0 || /\.(png|jpg|jpeg|gif|webp|svg)$/i.test(name)) {
        var img = document.createElement("img");
        img.src = dataUrl;
        img.alt = meta.fileName || "Document";
        stage.appendChild(img);
      } else {
        var embed = document.createElement("embed");
        embed.src = dataUrl;
        embed.type = meta.mime || "application/pdf";
        stage.appendChild(embed);
      }

      modal.appendChild(header);
      modal.appendChild(stage);
      backdrop.appendChild(modal);
      document.body.appendChild(backdrop);

      backdrop.addEventListener("click", function (e) {
        if (e.target === backdrop) closePreviewBackdrop();
      });
    });
  }

  function openAttachModal(opts, afterRefresh) {
    var o = opts || {};
    var perms = getPerms();
    if (perms.readOnly || !perms.canUploadDocs) {
      return notify("Document upload is restricted for your active role.", true);
    }
    if (!global.XerosApp || typeof global.XerosApp.openModal !== "function") return;

    var ev = getActiveEvent();
    var bodyHtml =
      '<div class="form-grid">' +
        '<div class="field"><label>Category</label><select id="docCat">' +
          ["Certificate", "ISO Certificate", "Job Instruction", "Manual", "Invoice", "Screenshot / Photo", "Report"].map(function (c) {
            return '<option value="' + esc(c) + '"' + (o.category === c ? " selected" : "") + ">" + esc(c) + "</option>";
          }).join("") +
        "</select></div>" +
        '<div class="field"><label>Expiry Date (Optional)</label><input id="docExpiry" type="date" /></div>' +
        '<div class="field" style="grid-column:1 / -1;"><label>File (PDF, Image, HTML, Spec) *</label><input id="docFileInput" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.html,.htm,.csv,.txt" /></div>' +
        '<div class="field" style="grid-column:1 / -1;"><label>Notes</label><input id="docNotes" type="text" placeholder="Reference, surveyor, or revision notes" /></div>' +
      "</div>";

    global.XerosApp.openModal("Upload to Offline Vault — " + (o.entityLabel || o.entityType || "Record"), bodyHtml, [{
      label: "Upload & Save",
      primary: true,
      onClick: function () {
        var inp = document.getElementById("docFileInput");
        var file = inp && inp.files && inp.files[0];
        if (!file) return notify("Select a file first.", true);
        readFileAsDataUrl(file).then(function (dataUrl) {
          var sess = getSession();
          var wsId = getWorkspaceId();
          var rec = {
            id: uid("DOC"),
            workspaceId: wsId,
            eventId: o.eventId || (ev ? ev.id : ""),
            entityType: o.entityType || "EVENT",
            entityId: o.entityId || (ev ? ev.id : ""),
            entityLabel: o.entityLabel || "",
            category: (document.getElementById("docCat") || {}).value || o.category || "Report",
            fileName: file.name,
            mime: file.type || "application/octet-stream",
            sizeBytes: file.size || dataUrl.length,
            expiryDate: (document.getElementById("docExpiry") || {}).value || "",
            notes: (document.getElementById("docNotes") || {}).value.trim() || "",
            uploadedBy: sess ? sess.loginId : "USER"
          };
          return global.XerosVault.put(rec, dataUrl, wsId).then(function (saved) {
            if (typeof o.onSaved === "function") o.onSaved(saved);
            notify("Saved " + saved.fileName + " to Offline Vault.", false);
            if (typeof afterRefresh === "function") afterRefresh();
            else if (global.XerosApp && typeof global.XerosApp.render === "function") global.XerosApp.render();
          });
        }).catch(function (err) {
          notify(err.message || "Upload failed.", true);
        });
      }
    }]);
  }

  function openRowDocsModal(opts) {
    var o = opts || {};
    var wsId = getWorkspaceId();
    var allDocs = listDocs(wsId).filter(function (d) {
      if (o.entityType && d.entityType !== o.entityType) return false;
      if (o.entityId && d.entityId !== o.entityId) return false;
      if (o.filterCategory && o.filterCategory !== "ALL" && d.category !== o.filterCategory) return false;
      return true;
    });

    var perms = getPerms();
    var rowsHtml = allDocs.length
      ? "<table><thead><tr><th>File Name</th><th>Category</th><th>Expiry</th><th>Uploaded</th><th>Actions</th></tr></thead><tbody>" +
        allDocs.map(function (d) {
          return "<tr>" +
            "<td><strong>" + esc(d.fileName) + '</strong><div class="section-desc">' + esc(d.notes || "") + "</div></td>" +
            '<td><span class="badge badge-primary">' + esc(d.category) + "</span></td>" +
            '<td class="mono">' + esc(d.expiryDate || "—") + "</td>" +
            '<td class="mono">' + esc(d.uploadedBy || "—") + "</td>" +
            '<td style="white-space:nowrap;">' +
              '<button class="btn btn-sm" type="button" onclick="window.xerosPreviewVaultDoc(\'' + esc(d.id) + "')\">Preview</button> " +
              (!perms.readOnly ? '<button class="btn btn-danger btn-sm" type="button" onclick="window.xerosDeleteVaultDoc(\'' + esc(d.id) + "')\">Delete</button>" : "") +
            "</td>" +
          "</tr>";
        }).join("") +
        "</tbody></table>"
      : '<div class="empty-state">No files attached to ' + esc(o.entityLabel || o.entityType || "this record") + " yet.</div>";

    var buttons = [];
    if (!perms.readOnly && perms.canUploadDocs) {
      buttons.push({
        label: "+ Upload File",
        primary: true,
        onClick: function () {
          openAttachModal(o, function () { openRowDocsModal(o); });
        }
      });
    }

    if (global.XerosApp && typeof global.XerosApp.openModal === "function") {
      global.XerosApp.openModal("Vault Files — " + (o.entityLabel || o.entityType || "Record"), rowsHtml, buttons);
    }
  }

  function buildLetterheadHtml(cfg, override) {
    var ws = getWorkspace();
    var ev = getActiveEvent();
    var st = getAppState();
    var vessel = ev ? (st.vessels || []).find(function (v) { return v.id === ev.vesselId; }) : null;
    var jobs = ev ? (st.jobs || []).filter(function (j) { return j.eventId === ev.id; }) : [];
    var invs = ev ? (st.invoices || []).filter(function (i) { return i.eventId === ev.id; }) : [];

    var docType = (override && override.docType) || letterState.docType;
    var docRef = (override && override.docRef) || letterState.docRef;
    var recipient = (override && override.recipient) || letterState.recipient;
    var subject = (override && override.subject) || letterState.subject;
    var notes = (override && override.notes) || letterState.notes;
    var accent = (cfg && cfg.accentColor) || "#17586b";

    var logoHtml = cfg && cfg.logoDataUrl
      ? '<img src="' + cfg.logoDataUrl + '" class="xeros-lh-logo" alt="Company Logo" />'
      : '<div style="font-size:18px;font-weight:800;color:' + esc(accent) + ';">' + esc((cfg && cfg.companyName) || ws.ownerOrg || "Xeros Maritime") + "</div>";

    var jobsTable = (override && override.jobsOverride)
      ? '<table class="xeros-lh-table"><thead><tr><th>Job #</th><th>Title</th><th>Supply Split</th><th>Status</th></tr></thead><tbody>' +
        override.jobsOverride.map(function (j) {
          return "<tr><td>" + esc(j.jobNumber) + "</td><td>" + esc(j.title) + "</td><td>" + esc(j.supplySplit || "Yard All") + "</td><td>" + esc(j.scopeStatus || "Issued") + "</td></tr>";
        }).join("") + "</tbody></table>"
      : (letterState.includeJobs && jobs.length
        ? '<table class="xeros-lh-table"><thead><tr><th>Job #</th><th>Rev</th><th>Category</th><th>Specification Title</th><th>Status</th></tr></thead><tbody>' +
          jobs.map(function (j) {
            return "<tr><td>" + esc(j.jobNumber) + "</td><td>Rev " + esc(j.revision || 1) + "</td><td>" + esc(j.category) + "</td><td>" + esc(j.title) + "</td><td>" + esc(j.scopeStatus) + "</td></tr>";
          }).join("") + "</tbody></table>"
        : "");

    var invTable = (override && override.invoiceOverride)
      ? '<table class="xeros-lh-table"><thead><tr><th>Invoice #</th><th>Type</th><th>Net Amount</th><th>Allocated</th><th>Status</th></tr></thead><tbody>' +
        "<tr><td>" + esc(override.invoiceOverride.invoiceNumber) + "</td><td>" + esc(override.invoiceOverride.invoiceType) + "</td><td>" + esc(override.invoiceOverride.netAmount) + "</td><td>" + esc(override.invoiceOverride.allocatedAmount) + "</td><td>" + esc(override.invoiceOverride.status) + "</td></tr>" +
        "</tbody></table>"
      : (letterState.includeInvoices && invs.length
        ? '<table class="xeros-lh-table"><thead><tr><th>Invoice #</th><th>Type</th><th>Net</th><th>Allocated</th><th>Status</th></tr></thead><tbody>' +
          invs.map(function (i) {
            return "<tr><td>" + esc(i.invoiceNumber) + "</td><td>" + esc(i.invoiceType) + "</td><td>" + esc(i.netAmount) + "</td><td>" + esc(i.allocatedAmount) + "</td><td>" + esc(i.status) + "</td></tr>";
          }).join("") + "</tbody></table>"
        : "");

    return (
      '<!DOCTYPE html><html><head><meta charset="UTF-8" /><style>' +
      "body{font-family:Arial,sans-serif;margin:0;padding:24px;color:#0f1e29;background:#ffffff;font-size:12.5px;}" +
      ".xeros-lh-header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:14px;border-bottom:2.5px solid " + esc(accent) + ";margin-bottom:16px;}" +
      ".xeros-lh-logo{max-height:54px;max-width:160px;object-fit:contain;}" +
      ".xeros-lh-meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;background:#eef3f7;border:1px solid #c5d1da;border-radius:6px;padding:10px 12px;margin-bottom:14px;}" +
      ".xeros-lh-table{width:100%;border-collapse:collapse;margin:12px 0;}" +
      ".xeros-lh-table th,.xeros-lh-table td{border:1px solid #c5d1da;padding:7px 9px;text-align:left;font-size:12px;}" +
      ".xeros-lh-table th{background:#dfe7ed;}" +
      ".xeros-lh-footer{margin-top:22px;padding-top:10px;border-top:1px solid #c5d1da;font-size:11px;color:#495e6c;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;}" +
      "</style></head><body>" +
      '<div class="xeros-lh-header">' +
        "<div>" + logoHtml + '<div style="font-size:11.5px;color:#495e6c;margin-top:4px;">' + esc((cfg && cfg.tagline) || "") + "</div>" +
        '<div style="font-size:11px;color:#495e6c;">' + esc((cfg && cfg.address) || "") + " · " + esc((cfg && cfg.phone) || "") + " · " + esc((cfg && cfg.email) || "") + "</div></div>" +
        '<div style="text-align:right;"><div style="font-size:15px;font-weight:800;color:' + esc(accent) + ';">' + esc(docType) + "</div>" +
        '<div style="font-family:monospace;font-size:12px;">Ref: ' + esc(docRef) + "</div>" +
        '<div style="font-size:11px;color:#495e6c;">Workspace: ' + esc(ws.name) + "</div></div>" +
      "</div>" +
      '<div class="xeros-lh-meta">' +
        "<div><strong>To:</strong> " + esc(recipient) + "</div>" +
        "<div><strong>Vessel:</strong> " + esc(vessel ? (vessel.name + " (IMO " + vessel.imo + ")") : "—") + "</div>" +
        "<div><strong>Project:</strong> " + esc(ev ? ev.dockingCode : "—") + "</div>" +
        "<div><strong>Subject:</strong> " + esc(subject) + "</div>" +
      "</div>" +
      "<p>" + esc(notes) + "</p>" +
      jobsTable + invTable +
      ((cfg && cfg.bankDetails) ? '<div style="margin-top:12px;font-size:11.5px;color:#495e6c;"><strong>Remittance / Bank:</strong> ' + esc(cfg.bankDetails) + "</div>" : "") +
      '<div class="xeros-lh-footer">' +
        "<div><strong>Signatory:</strong> " + esc((cfg && cfg.signatoryName) || "") + " (" + esc((cfg && cfg.signatoryTitle) || "") + ")</div>" +
        "<div>" + esc((cfg && cfg.footerText) || "") + "</div>" +
      "</div></body></html>"
    );
  }

  function openLetterheadForInvoice(invId) {
    var st = getAppState();
    var inv = (st.invoices || []).find(function (i) { return i.id === invId; });
    if (!inv) return notify("Invoice not found.", true);
    var cfg = global.XerosWorkspaces ? global.XerosWorkspaces.getLetterheadConfig(getWorkspaceId()) : {};
    var html = buildLetterheadHtml(cfg, {
      docType: "Verified Invoice Transmittal",
      docRef: inv.invoiceNumber,
      recipient: (getActiveEvent() && getActiveEvent().appointedYard) || "Shipyard Accounts",
      subject: "Invoice Reconciliation — " + inv.invoiceNumber,
      notes: "Status: " + inv.status + " · Net: " + inv.netAmount + " · Allocated: " + inv.allocatedAmount,
      invoiceOverride: inv
    });
    previewHtmlDocument("Invoice Letterhead — " + inv.invoiceNumber, html, inv.invoiceNumber + "_Letterhead.html");
  }

  function runExport(format) {
    var st = getAppState();
    var ws = getWorkspace();
    var ev = getActiveEvent();
    var jobs = ev ? (st.jobs || []).filter(function (j) { return j.eventId === ev.id; }) : (st.jobs || []);

    if (format === "csv") {
      var headers = ["JobNumber", "Revision", "Category", "EquipmentTag", "Title", "SupplySplit", "ScopeStatus", "ExecutionStatus", "ProgressPct"];
      var lines = [headers.join(",")].concat(jobs.map(function (j) {
        return headers.map(function (h) {
          var v = j[h.charAt(0).toLowerCase() + h.slice(1)] !== undefined ? j[h.charAt(0).toLowerCase() + h.slice(1)] : (j[h] || "");
          return '"' + String(v).replace(/"/g, '""') + '"';
        }).join(",");
      }));
      var blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = (ev ? ev.dockingCode : ws.id) + "_PMS_Handoff.csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      notify("Exported PMS CSV.", false);
      return;
    }

    if (format === "json") {
      var jBlob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), workspace: ws, state: st }, null, 2)], { type: "application/json" });
      var jUrl = URL.createObjectURL(jBlob);
      var ja = document.createElement("a");
      ja.href = jUrl;
      ja.download = ws.id + "_Snapshot.json";
      document.body.appendChild(ja);
      ja.click();
      document.body.removeChild(ja);
      setTimeout(function () { URL.revokeObjectURL(jUrl); }, 1000);
      notify("Exported JSON snapshot.", false);
      return;
    }

    var manifest = global.XerosConnector && typeof global.XerosConnector.buildExitManifest === "function"
      ? global.XerosConnector.buildExitManifest(ws, st, global.XerosAuth ? global.XerosAuth.getSecurityLog() : [])
      : { exportedAt: new Date().toISOString(), workspace: ws, state: st };
    var mBlob = new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" });
    var mUrl = URL.createObjectURL(mBlob);
    var ma = document.createElement("a");
    ma.href = mUrl;
    ma.download = ws.id + "_Verified_Exit_Manifest.json";
    document.body.appendChild(ma);
    ma.click();
    document.body.removeChild(ma);
    setTimeout(function () { URL.revokeObjectURL(mUrl); }, 1000);
    notify("Exported Verified Exit Manifest.", false);
  }

  function renderDocumentsView() {
    var wsId = getWorkspaceId();
    var docs = listDocs(wsId);
    var cfg = global.XerosWorkspaces ? global.XerosWorkspaces.getLetterheadConfig(wsId) : {};

    var tabsHtml =
      '<div class="sub-tabs">' +
        '<button class="sub-tab' + (activeTab === "vault" ? " active" : "") + '" type="button" data-doc-tab="vault">Offline Vault (' + docs.length + ")</button>" +
        '<button class="sub-tab' + (activeTab === "letterhead" ? " active" : "") + '" type="button" data-doc-tab="letterhead">Letterhead Studio</button>' +
        '<button class="sub-tab' + (activeTab === "export" ? " active" : "") + '" type="button" data-doc-tab="export">Export Center</button>' +
      "</div>";

    var bodyHtml = "";
    if (activeTab === "vault") {
      bodyHtml =
        '<div class="xeros-dropzone" id="xerosVaultDropzone" style="margin-bottom:14px;">' +
          '<strong>Click or Drop Files into Offline IndexedDB Vault</strong>' +
          '<div class="section-desc">PDF, Certificates, ISO Docs, Drawings, Photos & Manuals · Persists across reloads.</div>' +
          '<input type="file" id="xerosVaultFileInput" style="display:none;" multiple />' +
        "</div>" +
        '<div class="xeros-vault-grid">' +
          (docs.length
            ? docs.map(function (d) {
                return '<div class="xeros-vault-item">' +
                  '<div class="xeros-vault-thumb">' + esc(d.category || "DOC") + "</div>" +
                  "<div><strong>" + esc(d.fileName) + '</strong><div class="section-desc">' + esc(d.entityType) + " · " + esc(d.entityLabel || d.entityId || "—") + "</div></div>" +
                  '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;">' +
                    '<button class="btn btn-sm" type="button" onclick="window.xerosPreviewVaultDoc(\'' + esc(d.id) + "')\">Preview</button>" +
                    '<button class="btn btn-danger btn-sm" type="button" onclick="window.xerosDeleteVaultDoc(\'' + esc(d.id) + "')\">Delete</button>" +
                  "</div>" +
                "</div>";
              }).join("")
            : '<div class="empty-state" style="grid-column:1 / -1;">No documents in Vault yet.</div>') +
        "</div>";
    } else if (activeTab === "letterhead") {
      var sheetHtml = buildLetterheadHtml(cfg, null).replace(/^[\s\S]*<body>/, "").replace(/<\/body><\/html>$/, "");
      bodyHtml =
        '<div class="xeros-studio-grid">' +
          '<div class="card">' +
            '<h3 style="margin-top:0;">Letterhead Settings</h3>' +
            '<div class="form-grid">' +
              '<div class="field"><label>Company Name</label><input id="lhCompany" type="text" value="' + esc((cfg && cfg.companyName) || "") + '" /></div>' +
              '<div class="field"><label>Tagline</label><input id="lhTagline" type="text" value="' + esc((cfg && cfg.tagline) || "") + '" /></div>' +
              '<div class="field"><label>Signatory</label><input id="lhSignatory" type="text" value="' + esc((cfg && cfg.signatoryName) || "") + '" /></div>' +
              '<div class="field"><label>Accent Color</label><input id="lhAccent" type="text" value="' + esc((cfg && cfg.accentColor) || "#17586b") + '" /></div>' +
              '<div class="field" style="grid-column:1 / -1;"><label>Address</label><input id="lhAddress" type="text" value="' + esc((cfg && cfg.address) || "") + '" /></div>' +
              '<div class="field" style="grid-column:1 / -1;"><label>Upload Logo Image</label><input id="lhLogoFile" type="file" accept="image/*" /></div>' +
            "</div>" +
            '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">' +
              '<button class="btn btn-primary btn-droplet btn-sm" id="lhSaveBtn" type="button">Save Letterhead</button>' +
              '<button class="btn btn-sm" id="lhPreviewBtn" type="button">Full Preview / Print</button>' +
            "</div>" +
          "</div>" +
          '<div class="xeros-letter-sheet">' + sheetHtml + "</div>" +
        "</div>";
    } else {
      bodyHtml =
        '<div class="xeros-export-grid">' +
          '<div class="card"><strong>PMS Handoff CSV</strong><div class="section-desc">Accepted and planned job specifications.</div><div style="margin-top:10px;"><button class="btn btn-primary btn-sm" type="button" onclick="window.xerosExportFile(\'csv\')">Download CSV</button></div></div>' +
          '<div class="card"><strong>Workspace JSON Snapshot</strong><div class="section-desc">Full scoped state backup for offline transfer.</div><div style="margin-top:10px;"><button class="btn btn-sm" type="button" onclick="window.xerosExportFile(\'json\')">Download JSON</button></div></div>' +
          '<div class="card"><strong>Verified Exit Manifest</strong><div class="section-desc">Includes audit chain verification & Vault metadata.</div><div style="margin-top:10px;"><button class="btn btn-sm" type="button" onclick="window.xerosExportFile(\'manifest\')">Download Manifest</button></div></div>' +
        "</div>";
    }

    return (
      '<div class="section-header"><div><h2>Vault, Letterhead & Export</h2><p class="section-desc">Manage offline files, branded letterhead sheets, and portable exports.</p></div></div>' +
      tabsHtml +
      bodyHtml
    );
  }

  function bindDocumentsView(root) {
    if (!root) return;
    root.querySelectorAll("[data-doc-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeTab = btn.getAttribute("data-doc-tab") || "vault";
        if (global.XerosApp && typeof global.XerosApp.render === "function") global.XerosApp.render();
      });
    });

    var dropzone = root.querySelector("#xerosVaultDropzone");
    var fileInput = root.querySelector("#xerosVaultFileInput");
    if (dropzone && fileInput) {
      dropzone.addEventListener("click", function () { fileInput.click(); });
      fileInput.addEventListener("change", function () {
        var files = Array.prototype.slice.call(fileInput.files || []);
        if (!files.length) return;
        var ev = getActiveEvent();
        var sess = getSession();
        var wsId = getWorkspaceId();
        Promise.all(files.map(function (f) {
          return readFileAsDataUrl(f).then(function (dataUrl) {
            return global.XerosVault.put({
              id: uid("DOC"),
              workspaceId: wsId,
              eventId: ev ? ev.id : "",
              entityType: "EVENT",
              entityId: ev ? ev.id : wsId,
              entityLabel: ev ? ev.dockingCode : wsId,
              category: "Report",
              fileName: f.name,
              mime: f.type || "application/octet-stream",
              sizeBytes: f.size || dataUrl.length,
              uploadedBy: sess ? sess.loginId : "USER"
            }, dataUrl, wsId);
          });
        })).then(function () {
          notify("Uploaded " + files.length + " file(s) to Vault.", false);
          if (global.XerosApp && typeof global.XerosApp.render === "function") global.XerosApp.render();
        });
      });
    }

    var saveBtn = root.querySelector("#lhSaveBtn");
    if (saveBtn && global.XerosWorkspaces) {
      saveBtn.addEventListener("click", function () {
        var wsId = getWorkspaceId();
        var patch = {
          companyName: (document.getElementById("lhCompany") || {}).value.trim(),
          tagline: (document.getElementById("lhTagline") || {}).value.trim(),
          signatoryName: (document.getElementById("lhSignatory") || {}).value.trim(),
          accentColor: (document.getElementById("lhAccent") || {}).value.trim() || "#17586b",
          address: (document.getElementById("lhAddress") || {}).value.trim()
        };
        var logoInp = document.getElementById("lhLogoFile");
        var logoFile = logoInp && logoInp.files && logoInp.files[0];
        if (logoFile) {
          readFileAsDataUrl(logoFile).then(function (dataUrl) {
            patch.logoDataUrl = dataUrl;
            global.XerosWorkspaces.saveLetterheadConfig(patch, wsId);
            notify("Letterhead saved with logo.", false);
            if (global.XerosApp && typeof global.XerosApp.render === "function") global.XerosApp.render();
          });
        } else {
          global.XerosWorkspaces.saveLetterheadConfig(patch, wsId);
          notify("Letterhead saved.", false);
          if (global.XerosApp && typeof global.XerosApp.render === "function") global.XerosApp.render();
        }
      });
    }

    var prevBtn = root.querySelector("#lhPreviewBtn");
    if (prevBtn && global.XerosWorkspaces) {
      prevBtn.addEventListener("click", function () {
        var cfg = global.XerosWorkspaces.getLetterheadConfig(getWorkspaceId());
        previewHtmlDocument("Letterhead Preview", buildLetterheadHtml(cfg, null), "Xeros_Letterhead.html");
      });
    }
  }

  global.xerosDeleteVaultDoc = function (docId) {
    if (!global.XerosVault || typeof global.XerosVault.remove !== "function") return;
    global.XerosVault.remove(docId, getWorkspaceId()).then(function () {
      notify("Deleted file from Offline Vault.", false);
      if (global.XerosApp && typeof global.XerosApp.render === "function") global.XerosApp.render();
    });
  };

  global.XerosDocs = {
    countDocsFor: countDocsFor,
    openAttachModal: openAttachModal,
    openRowDocsModal: openRowDocsModal,
    previewDoc: previewDoc,
    previewHtmlDocument: previewHtmlDocument,
    openLetterheadForInvoice: openLetterheadForInvoice,
    runExport: runExport,
    setActiveTab: function (tab) { activeTab = tab || "vault"; },
    renderDocumentsView: renderDocumentsView,
    bindDocumentsView: bindDocumentsView
  };
})(typeof window !== "undefined" ? window : globalThis);
