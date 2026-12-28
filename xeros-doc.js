/* Xeros Docking OS — Document Vault, Letterhead Studio & Multi-Format Export Hub (xeros-docs.js)
   100% Offline-Capable (.exe & .apk safe — zero blocked popups, IndexedDB vault, RBAC-redacted exports). */

(function (global) {
  "use strict";

  var activeDocsTab = "vault";
  var vaultFilter = { category: "ALL", search: "" };
  var letterState = {
    template: "invoice",
    recipientName: "Drydock World Yard A",
    recipientAddress: "Port Rashid Dry Docks, Dubai, UAE",
    docRef: "XER-2026-001",
    docDate: new Date().toISOString().slice(0, 10),
    subject: "",
    customBody: "",
    includeBank: true,
    linkedInvoiceId: ""
  };
  var exportState = {
    scope: "event",
    table: "jobs"
  };

  var COMMERCIAL_FIELDS = [
    "targetBudget", "dailyOffhireRate", "ownerDirectCosts",
    "internalEstimate", "awardedAmount", "baseSubtotal",
    "stagingAdjustment", "quotedTotalBase", "steamingCost",
    "costDelta", "netAmount", "allocatedAmount", "disputedAmount", "retentionAmount"
  ];

  function esc(val) {
    if (val === null || val === undefined) return "";
    return String(val)
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function fmtNum(n, dec) {
    var d = dec === undefined ? 2 : dec;
    if (n === null || n === undefined || n === "" || Number.isNaN(Number(n))) return "0.00";
    return Number(n).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function fmtBytes(b) {
    var n = Number(b) || 0;
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }

  function getWorkspace() {
    return global.XerosWorkspaces ? global.XerosWorkspaces.getActiveWorkspace() : { id: "WS-DEFAULT", name: "Primary Workspace", currency: "USD" };
  }

  function getSession() {
    return global.XerosAuth ? global.XerosAuth.getSession() : null;
  }

  function getPerms() {
    if (!global.XerosAuth) return { readOnly: true, canViewBudgetsAndCompetingBids: false, canUploadDocs: false, canManageLetterhead: false, canPrepareOutputs: false };
    var sess = getSession();
    var role = sess ? global.XerosAuth.getActiveRole(sess) : "";
    return global.XerosAuth.getPermissions(role);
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

  function downloadBlob(content, filename, mime) {
    var blob = content instanceof Blob ? content : new Blob([content], { type: mime || "application/octet-stream" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 150);
  }

  function printHtml(htmlString) {
    var frame = document.createElement("iframe");
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    document.body.appendChild(frame);
    var doc = frame.contentWindow || frame.contentDocument;
    if (doc.document) doc = doc.document;
    doc.open();
    doc.write(htmlString);
    doc.close();
    setTimeout(function () {
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch (e) {
        notify("Print dialog unavailable in this shell; use Download HTML instead.", true);
      }
      setTimeout(function () {
        if (frame.parentNode) frame.parentNode.removeChild(frame);
      }, 1500);
    }, 250);
  }

  /* -------------------- File Reader + Image Compressor -------------------- */
  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error("No file selected."));
      if (file.size > 15 * 1024 * 1024) {
        return reject(new Error("File exceeds 15 MB offline vault limit."));
      }
      var isRaster = /^image\/(jpeg|jpg|png|webp)$/i.test(file.type || "");
      var reader = new FileReader();
      reader.onload = function () {
        var rawUrl = String(reader.result || "");
        if (!isRaster || file.size < 850 * 1024) {
          return resolve({ dataUrl: rawUrl, sizeBytes: file.size, mime: file.type || "application/octet-stream" });
        }
        var img = new Image();
        img.onload = function () {
          try {
            var maxDim = 1600;
            var w = img.width, h = img.height;
            if (w > maxDim || h > maxDim) {
              var ratio = Math.min(maxDim / w, maxDim / h);
              w = Math.round(w * ratio);
              h = Math.round(h * ratio);
            }
            var canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            canvas.getContext("2d").drawImage(img, 0, 0, w, h);
            var compressed = canvas.toDataURL("image/jpeg", 0.82);
            resolve({ dataUrl: compressed, sizeBytes: Math.round(compressed.length * 0.75), mime: "image/jpeg" });
          } catch (e) {
            resolve({ dataUrl: rawUrl, sizeBytes: file.size, mime: file.type || "image/jpeg" });
          }
        };
        img.onerror = function () {
          resolve({ dataUrl: rawUrl, sizeBytes: file.size, mime: file.type || "application/octet-stream" });
        };
        img.src = rawUrl;
      };
      reader.onerror = function () { reject(new Error("Failed to read file.")); };
      reader.readAsDataURL(file);
    });
  }

  /* -------------------- In-App Preview Lightbox (Zero Popups) -------------------- */
  function closePreview() {
    var portal = document.getElementById("xerosPortalRoot");
    if (!portal) return;
    var existing = portal.querySelector(".xeros-preview-backdrop");
    if (existing) existing.remove();
  }

  function showPreviewLightbox(title, stageHtml, actions) {
    closePreview();
    var portal = document.getElementById("xerosPortalRoot") || document.body;
    var backdrop = document.createElement("div");
    backdrop.className = "xeros-preview-backdrop";
    backdrop.innerHTML =
      '<div class="xeros-preview-modal" role="dialog" aria-modal="true">' +
        '<div class="modal-header">' +
          "<h3>" + esc(title) + "</h3>" +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;" id="xerosPreviewActions"></div>' +
        "</div>" +
        '<div class="xeros-preview-stage">' + stageHtml + "</div>" +
      "</div>";

    var actBar = backdrop.querySelector("#xerosPreviewActions");
    (actions || []).forEach(function (a) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-sm" + (a.primary ? " btn-primary" : "");
      btn.textContent = a.label;
      btn.addEventListener("click", a.onClick);
      actBar.appendChild(btn);
    });
    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "btn btn-sm";
    closeBtn.textContent = "Close";
    closeBtn.addEventListener("click", closePreview);
    actBar.appendChild(closeBtn);

    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop) closePreview();
    });
    portal.appendChild(backdrop);
  }

  function previewHtmlDocument(title, htmlString, fileName) {
    var safeSrc = htmlString.replace(/"/g, '"');
    showPreviewLightbox(
      title || "Document Preview",
      '<iframe sandbox="allow-same-origin allow-modals" srcdoc="' + safeSrc + '"></iframe>',
      [
        { label: "Print / Save PDF", primary: true, onClick: function () { printHtml(htmlString); } },
        { label: "Download HTML", onClick: function () { downloadBlob(htmlString, fileName || "Xeros_Document.html", "text/html"); } }
      ]
    );
  }

  function previewDoc(docId) {
    if (!global.XerosVault) return;
    var ws = getWorkspace();
    var meta = global.XerosVault.list(ws.id).find(function (d) { return d.id === docId; });
    if (!meta) return notify("Document metadata not found in vault.", true);
    global.XerosVault.getData(docId).then(function (dataUrl) {
      if (!dataUrl) return notify("File binary is missing from offline storage.", true);
      var mime = String(meta.mime || "").toLowerCase();
      var stage = "";
      var actions = [
        { label: "Download File", primary: true, onClick: function () { downloadDataUrl(dataUrl, meta.fileName); } }
      ];
      if (mime.indexOf("image/") === 0) {
        stage = '<img src="' + dataUrl + '" alt="' + esc(meta.fileName) + '" />';
      } else if (mime.indexOf("pdf") !== -1) {
        stage = '<iframe src="' + dataUrl + '"></iframe>';
      } else if (mime.indexOf("text/html") !== -1) {
        var decoded = "";
        try {
          decoded = dataUrl.indexOf(";base64,") !== -1
            ? atob(dataUrl.split(";base64,")[1])
            : decodeURIComponent(dataUrl.split(",")[1] || "");
        } catch (e) { decoded = "<p>Preview unavailable. Click Download File.</p>"; }
        actions.unshift({ label: "Print / PDF", onClick: function () { printHtml(decoded); } });
        stage = '<iframe sandbox="allow-same-origin" srcdoc="' + decoded.replace(/"/g, '"') + '"></iframe>';
      } else if (mime.indexOf("text/") === 0 || mime.indexOf("json") !== -1 || mime.indexOf("xml") !== -1) {
        var txt = "";
        try {
          txt = dataUrl.indexOf(";base64,") !== -1
            ? atob(dataUrl.split(";base64,")[1])
            : decodeURIComponent(dataUrl.split(",")[1] || "");
        } catch (e) { txt = "Unable to decode text preview."; }
        stage = '<pre style="width:100%;height:100%;margin:0;padding:16px;overflow:auto;background:#ffffff;color:#111;border-radius:8px;font-size:12px;">' + esc(txt) + "</pre>";
      } else {
        stage = '<div class="card" style="max-width:440px;text-align:center;"><h3>' + esc(meta.fileName) + '</h3><p class="section-desc">Type: ' + esc(meta.mime) + " · Size: " + fmtBytes(meta.sizeBytes) + "</p><p>Direct browser preview is not supported for this binary format. Click <strong>Download File</strong> above to open it locally.</p></div>";
      }
      showPreviewLightbox(meta.fileName + " (" + meta.category + ")", stage, actions);
    });
  }

  function downloadDataUrl(dataUrl, fileName) {
    var a = document.createElement("a");
    a.href = dataUrl;
    a.download = fileName || "download";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); }, 120);
  }

  function downloadDoc(docId) {
    if (!global.XerosVault) return;
    var ws = getWorkspace();
    var meta = global.XerosVault.list(ws.id).find(function (d) { return d.id === docId; });
    if (!meta) return notify("Document not found.", true);
    global.XerosVault.getData(docId).then(function (dataUrl) {
      if (!dataUrl) return notify("Document binary unavailable.", true);
      downloadDataUrl(dataUrl, meta.fileName);
    });
  }

  function openAttachModal(opts) {
    var o = opts || {};
    var perms = getPerms();
    if (perms.readOnly || !perms.canUploadDocs) {
      return notify("Upload restricted for current role.", true);
    }
    var ev = getActiveEvent();
    var evId = o.eventId || (ev ? ev.id : "");
    var categories = ["Certificate", "Invoice", "Report", "Image", "Spec / PDF", "Letter / Legal"];
    var selectedCat = o.category || "Report";

    var html =
      '<div class="form-grid">' +
        '<div class="field"><label>Category</label><select id="vltCat">' +
          categories.map(function (c) { return '<option value="' + esc(c) + '"' + (c === selectedCat ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") +
        "</select></div>" +
        '<div class="field"><label>Linked Record</label><input id="vltLabel" type="text" value="' + esc(o.entityLabel || (ev ? ev.dockingCode : "Workspace")) + '" /></div>' +
        '<div class="field"><label>Certificate / Permit Expiry (Optional)</label><input id="vltExp" type="date" /></div>' +
        '<div class="field"><label>Notes</label><input id="vltNotes" type="text" placeholder="Surveyor ref, invoice ref, photo location..." /></div>' +
        '<div class="field" style="grid-column:1 / -1;"><label>Select File (PDF, Image, Excel, CSV, Report — up to 15 MB) *</label><input id="vltFile" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.xlsx,.xls,.csv,.docx,.txt,.html,.json" /></div>' +
      "</div>";

    if (global.XerosApp && typeof global.XerosApp.openModal === "function") {
      global.XerosApp.openModal("Attach Document to Offline Vault", html, [{
        label: "Upload & Save",
        primary: true,
        onClick: function () {
          var fEl = document.getElementById("vltFile");
          var file = fEl && fEl.files && fEl.files[0];
          if (!file) return notify("Select a file to upload.", true);
          readFileAsDataUrl(file).then(function (res) {
            var sess = getSession();
            return global.XerosVault.put({
              eventId: evId,
              entityType: o.entityType || "EVENT",
              entityId: o.entityId || evId,
              entityLabel: (document.getElementById("vltLabel") || {}).value || file.name,
              category: (document.getElementById("vltCat") || {}).value || selectedCat,
              fileName: file.name,
              mime: res.mime,
              sizeBytes: res.sizeBytes,
              expiryDate: (document.getElementById("vltExp") || {}).value || "",
              notes: (document.getElementById("vltNotes") || {}).value || "",
              uploadedBy: sess ? sess.loginId : "USER"
            }, res.dataUrl, getWorkspace().id);
          }).then(function (savedRec) {
            global.XerosApp.closeModal();
            notify("Saved " + savedRec.fileName + " to Offline Vault.", false);
            if (typeof o.onSaved === "function") o.onSaved(savedRec);
            if (global.XerosApp) global.XerosApp.render();
          }).catch(function (err) {
            notify(err.message || "Upload failed.", true);
          });
        }
      }]);
    }
  }

  /* -------------------- Letterhead & Maritime Document Generator -------------------- */
  function buildLetterHtml(standalone) {
    var ws = getWorkspace();
    var lh = global.XerosWorkspaces ? global.XerosWorkspaces.getLetterheadConfig(ws.id) : {};
    var st = getAppState() || { vessels: [], jobs: [], variations: [], invoices: [], milestones: [] };
    var ev = getActiveEvent();
    var vessel = ev ? (st.vessels || []).find(function (v) { return v.id === ev.vesselId; }) : null;
    var evJobs = ev ? (st.jobs || []).filter(function (j) { return j.eventId === ev.id; }) : [];
    var evVos = ev ? (st.variations || []).filter(function (v) { return v.eventId === ev.id; }) : [];
    var evInvs = ev ? (st.invoices || []).filter(function (i) { return i.eventId === ev.id; }) : [];
    var perms = getPerms();
    var showComm = Boolean(perms.canViewBudgetsAndCompetingBids);
    var accent = lh.accentColor || "#0a6c8a";

    var tpl = letterState.template || "invoice";
    var docTitleMap = {
      invoice: "COMMERCIAL INVOICE / SETTLEMENT STATEMENT",
      itt: "INVITATION TO TENDER (ITT) — DRY-DOCKING SPECIFICATION",
      award: "LETTER OF AWARD & DRY-DOCK APPOINTMENT",
      vo: "FORMAL VARIATION ORDER (AWO) INSTRUCTION",
      delay: "NOTICE OF SCHEDULE DELAY & OFF-HIRE RESERVATION",
      redelivery: "VESSEL REDELIVERY & WORK ACCEPTANCE CERTIFICATE"
    };
    var docTitle = docTitleMap[tpl] || "OFFICIAL MARITIME CORRESPONDENCE";
    var vName = vessel ? vessel.name + " (IMO " + (vessel.imo || "—") + ")" : "Unassigned Vessel";
    var evCode = ev ? ev.dockingCode : "NO-EVENT";
    var curr = (ev && ev.currency) || ws.currency || "USD";

    var bodyBlock = "";
    if (tpl === "invoice") {
      var inv = evInvs.find(function (i) { return i.id === letterState.linkedInvoiceId; }) || evInvs[0] || null;
      var lines = inv && Array.isArray(inv.allocations) && inv.allocations.length
        ? inv.allocations
        : evJobs.slice(0, 8).map(function (j) { return { ref: j.jobNumber, label: j.title, amount: showComm ? (j.awardedAmount || j.internalEstimate || 0) : 0 }; });
      var subtotal = lines.reduce(function (s, l) { return s + (Number(l.amount) || 0); }, 0);
      var ret = inv ? (Number(inv.retentionAmount) || 0) : 0;
      var netPay = subtotal - ret;
      bodyBlock =
        '<p><strong>Invoice Reference:</strong> ' + esc(inv ? inv.invoiceNumber : letterState.docRef) +
        '  |  <strong>Type:</strong> ' + esc(inv ? inv.invoiceType : "Progress Statement") + "</p>" +
        '<table class="xeros-lh-table"><thead><tr><th>Ref</th><th>Work Description / Allocation</th><th style="text-align:right;">Amount (' + esc(curr) + ")</th></tr></thead><tbody>" +
        (lines.length ? lines.map(function (l) {
          return '<tr><td><strong>' + esc(l.ref) + "</strong></td><td>" + esc(l.label) + '</td><td style="text-align:right;">' + (showComm ? fmtNum(l.amount, 2) : "Restricted") + "</td></tr>";
        }).join("") : '<tr><td colspan="3">No allocated invoice lines yet.</td></tr>') +
        '<tr><td colspan="2" style="text-align:right;"><strong>Allocated Subtotal</strong></td><td style="text-align:right;"><strong>' + (showComm ? fmtNum(subtotal, 2) : "—") + "</strong></td></tr>" +
        '<tr><td colspan="2" style="text-align:right;">Retention Held</td><td style="text-align:right;">-' + (showComm ? fmtNum(ret, 2) : "—") + "</td></tr>" +
        '<tr><td colspan="2" style="text-align:right;background:#f1f5f9;"><strong>NET PAYABLE (' + esc(curr) + ')</strong></td><td style="text-align:right;background:#f1f5f9;"><strong>' + (showComm ? fmtNum(netPay, 2) : "—") + "</strong></td></tr>" +
        "</tbody></table>" +
        (letterState.includeBank && lh.bankDetails ? '<p style="margin-top:10px;padding:8px 10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;"><strong>Remittance / Bank Details:</strong><br/>' + esc(lh.bankDetails) + "</p>" : "");
    } else if (tpl === "itt") {
      bodyBlock =
        "<p>Dear Sir / Madam,</p>" +
        "<p>We invite your shipyard to submit a firm, itemized commercial and technical quotation for the upcoming dry-docking of <strong>" + esc(vName) + "</strong> under project <strong>" + esc(evCode) + "</strong> (" + esc(ev ? ev.surveyScope : "Dry-Docking") + ").</p>" +
        '<table class="xeros-lh-table"><thead><tr><th>Job #</th><th>Rev</th><th>Category</th><th>Scope Summary</th><th>Supply Split</th></tr></thead><tbody>' +
        (evJobs.length ? evJobs.map(function (j) {
          return "<tr><td><strong>" + esc(j.jobNumber) + "</strong></td><td>Rev " + esc(j.revision || 1) + "</td><td>" + esc(j.category) + "</td><td>" + esc(j.title) + "</td><td>" + esc(j.supplySplit || "Yard All") + "</td></tr>";
        }).join("") : '<tr><td colspan="5">Attach specification lines in Scope & Job Specs.</td></tr>') +
        "</tbody></table>" +
        "<p>All staging, craneage, shore power, and gas-freeing exclusions must be priced explicitly. Incomplete bids with blank mandatory lines will be marked provisional.</p>";
    } else if (tpl === "award") {
      var summary = global.XerosLedger && ev ? global.XerosLedger.computeCostWaterfall(ev, st.jobs, st.variations, st.invoices, st.milestones) : { originalAward: 0 };
      bodyBlock =
        "<p>Dear Management,</p>" +
        "<p>Following technical and commercial evaluation, we are pleased to formally appoint <strong>" + esc(ev && ev.appointedYard ? ev.appointedYard : letterState.recipientName) + "</strong> for the dry-docking of <strong>" + esc(vName) + "</strong> (" + esc(evCode) + ") at berth <strong>" + esc(ev ? ev.dockBerth || "TBD" : "TBD") + "</strong>.</p>" +
        (showComm ? "<p><strong>Locked Baseline Award Commitment:</strong> " + esc(curr) + " " + fmtNum(summary.originalAward, 2) + " covering " + evJobs.length + " specification job(s).</p>" : "") +
        "<p>No additional work or variation order shall be executed without written approval and recorded VO number via Xeros Docking OS.</p>";
    } else if (tpl === "vo") {
      bodyBlock =
        "<p>Dear Yard Project Manager,</p>" +
        "<p>This formal instruction confirms the current Variation Order (AWO) register for <strong>" + esc(vName) + "</strong> (" + esc(evCode) + "):</p>" +
        '<table class="xeros-lh-table"><thead><tr><th>VO #</th><th>Job #</th><th>Type</th><th>Description</th><th>Days</th>' + (showComm ? '<th style="text-align:right;">Cost Delta</th>' : "") + "<th>Status</th></tr></thead><tbody>" +
        (evVos.length ? evVos.map(function (v) {
          return "<tr><td><strong>" + esc(v.voNumber) + "</strong></td><td>" + esc(v.jobNumber) + "</td><td>" + esc(v.voType) + "</td><td>" + esc(v.description) + "</td><td>" + esc(v.daysDelta || 0) + " d</td>" + (showComm ? '<td style="text-align:right;">' + fmtNum(v.costDelta, 2) + "</td>" : "") + "<td>" + esc(v.status) + "</td></tr>";
        }).join("") : '<tr><td colspan="7">No variation orders logged.</td></tr>') +
        "</tbody></table>";
    } else if (tpl === "delay") {
      var offhire = global.XerosRules && ev ? global.XerosRules.calcOffHireExposure((st.milestones || []).filter(function (m) { return m.eventId === ev.id; }), ev.dailyOffhireRate) : { slipDays: 0, exposureAmount: 0 };
      bodyBlock =
        "<p>Dear Yard Management,</p>" +
        "<p>Please take formal notice that the current forecast redelivery schedule for <strong>" + esc(vName) + "</strong> (" + esc(evCode) + ") reflects a delay of <strong>" + esc(offhire.slipDays) + " day(s)</strong> beyond the agreed baseline milestone.</p>" +
        (showComm ? "<p>At the vessel's daily off-hire rate of <strong>" + esc(curr) + " " + fmtNum(ev ? ev.dailyOffhireRate : 0, 2) + "/day</strong>, current off-hire exposure stands at <strong>" + esc(curr) + " " + fmtNum(offhire.exposureAmount, 2) + "</strong>.</p>" : "") +
        "<p>All contractual rights, liquidated damages, and off-hire remedies remain expressly reserved pending recovery plan submission.</p>";
    } else {
      var accepted = evJobs.filter(function (j) { return j.executionStatus === "Owner Accepted"; });
      bodyBlock =
        "<p>This certificate confirms that dry-docking works for <strong>" + esc(vName) + "</strong> (" + esc(evCode) + ") have been inspected and witnessed, with <strong>" + accepted.length + " of " + evJobs.length + "</strong> job(s) formally Owner Accepted.</p>" +
        "<p>Any remaining carryover punch items and warranty claims recorded in the Closeout Register remain binding on the appointed shipyard until verified closed.</p>";
    }

    var extraNote = letterState.customBody ? '<p style="white-space:pre-line;margin-top:10px;">' + esc(letterState.customBody) + "</p>" : "";

    var inner =
      '<div class="xeros-letter-sheet">' +
        '<div class="xeros-lh-header" style="border-bottom-color:' + esc(accent) + ';">' +
          '<div style="display:flex;gap:12px;align-items:center;">' +
            (lh.logoDataUrl ? '<img class="xeros-lh-logo" src="' + lh.logoDataUrl + '" alt="Company Logo" />' : "") +
            '<div>' +
              '<div style="font-size:17px;font-weight:800;color:' + esc(accent) + ';">' + esc(lh.companyName) + "</div>" +
              '<div style="font-size:11.5px;color:#475569;">' + esc(lh.tagline) + "</div>" +
              '<div style="font-size:11px;color:#64748b;margin-top:3px;">' + esc(lh.address) + "</div>" +
            "</div>" +
          "</div>" +
          '<div style="text-align:right;font-size:11px;color:#334155;">' +
            "<div>" + esc(lh.phone) + "</div>" +
            "<div>" + esc(lh.email) + "</div>" +
            "<div>" + esc(lh.website) + "</div>" +
            '<div style="margin-top:3px;"><strong>' + esc(lh.imoCompanyId) + "</strong></div>" +
            "<div>" + esc(lh.taxId) + "</div>" +
          "</div>" +
        "</div>" +
        '<div style="font-size:14px;font-weight:800;letter-spacing:0.4px;color:' + esc(accent) + ';margin-bottom:10px;">' + esc(letterState.subject || docTitle) + "</div>" +
        '<div class="xeros-lh-meta">' +
          '<div><strong>To:</strong> ' + esc(letterState.recipientName) + "<br/>" + esc(letterState.recipientAddress) + "</div>" +
          '<div><strong>Ref:</strong> ' + esc(letterState.docRef) + "<br/><strong>Date:</strong> " + esc(letterState.docDate) + "<br/><strong>Vessel / Event:</strong> " + esc(vName) + " · " + esc(evCode) + "</div>" +
        "</div>" +
        bodyBlock +
        extraNote +
        '<div style="margin-top:24px;display:flex;justify-content:space-between;align-items:flex-end;gap:16px;">' +
          '<div>' +
            (lh.stampDataUrl ? '<img src="' + lh.stampDataUrl + '" alt="Signature" style="max-height:52px;display:block;margin-bottom:4px;" />' : '<div style="height:34px;border-bottom:1px solid #94a3b8;width:190px;margin-bottom:5px;"></div>') +
            "<strong>" + esc(lh.signatoryName) + "</strong><br/>" +
            '<span style="font-size:11.5px;color:#475569;">' + esc(lh.signatoryTitle) + "</span>" +
          "</div>" +
          '<div style="text-align:right;font-size:11px;color:#64748b;">Issued UTC: ' + new Date().toISOString().slice(0, 16).replace("T", " ") + "Z</div>" +
        "</div>" +
        '<div class="xeros-lh-footer"><span>' + esc(lh.footerText) + "</span><span>Workspace: " + esc(ws.name) + "</span></div>" +
      "</div>";

    if (!standalone) return inner;
    return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>' + esc(letterState.docRef + " - " + docTitle) + '</title><style>body{font-family:Arial,Helvetica,sans-serif;margin:0;padding:24px;background:#f8fafc;color:#111827;}.xeros-letter-sheet{max-width:820px;margin:0 auto;background:#fff;padding:28px;border:1px solid #cbd5e1;border-radius:8px;font-size:12.5px;line-height:1.5;}.xeros-lh-header{display:flex;justify-content:space-between;gap:16px;padding-bottom:14px;border-bottom:2.5px solid ' + esc(accent) + ';margin-bottom:16px;}.xeros-lh-logo{max-height:54px;max-width:160px;object-fit:contain;}.xeros-lh-meta{display:grid;grid-template-columns:1fr 1fr;gap:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px;margin-bottom:14px;}.xeros-lh-table{width:100%;border-collapse:collapse;margin:12px 0;}.xeros-lh-table th,.xeros-lh-table td{border:1px solid #cbd5e1;padding:6px 8px;font-size:12px;text-align:left;}.xeros-lh-table th{background:#f1f5f9;}.xeros-lh-footer{margin-top:22px;padding-top:10px;border-top:1px solid #cbd5e1;font-size:11px;color:#475569;display:flex;justify-content:space-between;}@media print{body{background:#fff;padding:0;}.xeros-letter-sheet{border:none;max-width:none;padding:0;}}</style></head><body>' + inner + "</body></html>";
  }

  /* -------------------- RBAC-Safe Multi-Format Export Engine -------------------- */
  function buildExportPayload() {
    var st = getAppState() || {};
    var ev = getActiveEvent();
    var perms = getPerms();
    var showComm = Boolean(perms.canViewBudgetsAndCompetingBids);
    var tables = Object.keys(st);
    var out = {};

    tables.forEach(function (key) {
      if (key === "invoices" && !showComm) return;
      var rows = Array.isArray(st[key]) ? st[key] : [];
      if (exportState.scope === "event" && ev) {
        if (key === "vessels") rows = rows.filter(function (v) { return v.id === ev.vesselId; });
        else if (key === "events") rows = rows.filter(function (e) { return e.id === ev.id; });
        else if (key !== "auditLogs" && key !== "jobRevisions") rows = rows.filter(function (r) { return r.eventId === ev.id; });
      }
      if (!showComm) {
        rows = rows.map(function (r) {
          var copy = Object.assign({}, r);
          COMMERCIAL_FIELDS.forEach(function (f) { delete copy[f]; });
          return copy;
        });
      }
      out[key] = rows;
    });

    if (exportState.scope === "table") {
      var single = {};
      single[exportState.table] = out[exportState.table] || [];
      return single;
    }
    return out;
  }

  function toCsv(rows) {
    if (!rows || !rows.length) return "Status\nNo records in selected scope";
    var keys = Object.keys(rows[0]).filter(function (k) { return k !== "instructionsPdf"; });
    var lines = [keys.join(",")];
    rows.forEach(function (r) {
      lines.push(keys.map(function (k) {
        var v = r[k];
        if (v && typeof v === "object") v = JSON.stringify(v);
        return '"' + String(v === null || v === undefined ? "" : v).replace(/"/g, '""') + '"';
      }).join(","));
    });
    return lines.join("\n");
  }

  function runExport(format) {
    var ws = getWorkspace();
    var ev = getActiveEvent();
    var payload = buildExportPayload();
    var stamp = new Date().toISOString().slice(0, 10);
    var baseName = "Xeros_" + (exportState.scope === "event" && ev ? ev.dockingCode : ws.id) + "_" + stamp;

    if (format === "json") {
      downloadBlob(JSON.stringify(payload, null, 2), baseName + ".json", "application/json");
      return notify("Exported JSON (" + baseName + ".json).", false);
    }

    if (format === "manifest") {
      var manifest = global.XerosConnector.buildExitManifest(ws, payload, global.XerosAuth ? global.XerosAuth.getSecurityLog() : []);
      downloadBlob(JSON.stringify(manifest, null, 2), baseName + "_ExitManifest.json", "application/json");
      return notify("Exported verified Exit Manifest (Digest: " + manifest.manifestDigest + ").", false);
    }

    if (format === "csv") {
      var targetKey = exportState.scope === "table" ? exportState.table : (payload.jobs && payload.jobs.length ? "jobs" : Object.keys(payload)[0]);
      downloadBlob(toCsv(payload[targetKey] || []), baseName + "_" + targetKey + ".csv", "text/csv");
      return notify("Exported CSV (" + targetKey + ").", false);
    }

    if (format === "xlsx") {
      if (typeof XLSX === "undefined") {
        return notify("Local SheetJS library unavailable. Place xlsx.full.min.js in /vendor or export CSV/HTML.", true);
      }
      var wb = XLSX.utils.book_new();
      Object.keys(payload).forEach(function (k) {
        var rows = payload[k].length ? payload[k].map(function (r) {
          var flat = {};
          Object.keys(r).forEach(function (f) {
            if (f === "instructionsPdf") return;
            flat[f] = r[f] && typeof r[f] === "object" ? JSON.stringify(r[f]) : r[f];
          });
          return flat;
        }) : [{ Status: "Empty" }];
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), k.slice(0, 31));
      });
      XLSX.writeFile(wb, baseName + ".xlsx");
      return notify("Exported Excel Workbook (" + baseName + ".xlsx).", false);
    }

    if (format === "txt") {
      var lines = [
        "================================================================",
        "XEROS DOCKING OS — OFFLINE DATA DIGEST",
        "Workspace: " + ws.name + " | Exported UTC: " + new Date().toISOString(),
        "Scope: " + exportState.scope.toUpperCase() + (ev ? " | Active Project: " + ev.dockingCode : ""),
        "================================================================",
        ""
      ];
      Object.keys(payload).forEach(function (k) {
        lines.push("## " + k.toUpperCase() + " (" + payload[k].length + " record(s))");
        if (!payload[k].length) {
          lines.push("  (none)");
        } else {
          payload[k].forEach(function (r, idx) {
            var summary = Object.keys(r).filter(function (f) { return f !== "instructionsPdf" && f !== "allocations"; }).slice(0, 6).map(function (f) {
              return f + "=" + (typeof r[f] === "object" ? JSON.stringify(r[f]) : r[f]);
            }).join(" | ");
            lines.push("  " + (idx + 1) + ". " + summary);
          });
        }
        lines.push("");
      });
      downloadBlob(lines.join("\n"), baseName + ".txt", "text/plain");
      return notify("Exported Plain Text digest (" + baseName + ".txt).", false);
    }

    if (format === "html" || format === "print") {
      var lh = global.XerosWorkspaces ? global.XerosWorkspaces.getLetterheadConfig(ws.id) : { companyName: ws.name, accentColor: "#0a6c8a" };
      var sections = Object.keys(payload).map(function (k) {
        var rows = payload[k];
        if (!rows.length) return "<h3>" + esc(k.toUpperCase()) + " (0)</h3><p>No records.</p>";
        var cols = Object.keys(rows[0]).filter(function (c) { return c !== "instructionsPdf" && c !== "allocations"; }).slice(0, 8);
        return "<h3>" + esc(k.toUpperCase()) + " (" + rows.length + ")</h3>" +
          "<table><thead><tr>" + cols.map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>" +
          rows.map(function (r) {
            return "<tr>" + cols.map(function (c) { return "<td>" + esc(typeof r[c] === "object" ? JSON.stringify(r[c]) : r[c]) + "</td>"; }).join("") + "</tr>";
          }).join("") + "</tbody></table>";
      }).join("");

      var dossierHtml = '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>' + esc(baseName) + '</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#111827;font-size:12.5px;}h1{color:' + esc(lh.accentColor || "#0a6c8a") + ';margin:0 0 4px;}h3{margin:18px 0 6px;color:#0f172a;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}table{width:100%;border-collapse:collapse;margin-bottom:12px;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;font-size:11.5px;}th{background:#f1f5f9;}</style></head><body>' +
        "<h1>" + esc(lh.companyName || ws.name) + " — Dry-Docking Data Dossier</h1>" +
        "<p><strong>Workspace:</strong> " + esc(ws.name) + " | <strong>Scope:</strong> " + esc(exportState.scope) + " | <strong>Generated UTC:</strong> " + new Date().toISOString() + "</p>" +
        sections + "</body></html>";

      if (format === "print") {
        printHtml(dossierHtml);
        return;
      }
      downloadBlob(dossierHtml, baseName + "_Dossier.html", "text/html");
      return notify("Exported standalone offline HTML dossier.", false);
    }
  }

  /* -------------------- Documents Route View Renderer -------------------- */
  function renderDocumentsView() {
    var ws = getWorkspace();
    var ev = getActiveEvent();
    var perms = getPerms();
    var lh = global.XerosWorkspaces ? global.XerosWorkspaces.getLetterheadConfig(ws.id) : {};
    var docs = global.XerosVault ? global.XerosVault.list(ws.id) : [];
    var filteredDocs = docs.filter(function (d) {
      if (vaultFilter.category !== "ALL" && d.category !== vaultFilter.category) return false;
      if (vaultFilter.search) {
        var q = vaultFilter.search.toLowerCase();
        var hay = [d.fileName, d.entityLabel, d.category, d.notes, d.uploadedBy].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var tabsHtml =
      '<div class="sub-tabs">' +
        '<button class="sub-tab' + (activeDocsTab === "vault" ? " active" : "") + '" type="button" data-docs-tab="vault">Document & Certificate Vault (' + docs.length + ")</button>" +
        '<button class="sub-tab' + (activeDocsTab === "letterhead" ? " active" : "") + '" type="button" data-docs-tab="letterhead">Letterhead & Formal Letters</button>' +
        '<button class="sub-tab' + (activeDocsTab === "export" ? " active" : "") + '" type="button" data-docs-tab="export">Multi-Format Export Hub</button>' +
      "</div>";

    var bodyHtml = "";
    if (activeDocsTab === "vault") {
      bodyHtml =
        (perms.canUploadDocs && !perms.readOnly
          ? '<div class="xeros-dropzone" id="xerosVaultDropzone" style="margin-bottom:14px;">' +
              '<strong>Drop PDFs, Certificates, Yard Invoices, Reports or Photos here</strong>' +
              '<div class="section-desc">Stored 100% offline in IndexedDB Vault (up to 15 MB/file · auto-compresses heavy photos). Click to browse.</div>' +
            "</div>"
          : "") +
        '<div class="board-filters">' +
          '<input id="xerosVaultSearch" type="text" placeholder="Search filename, cert, job, notes..." value="' + esc(vaultFilter.search) + '" />' +
          '<select id="xerosVaultCatFilter">' +
            ["ALL", "Certificate", "Invoice", "Report", "Image", "Spec / PDF", "Letter / Legal"].map(function (c) {
              return '<option value="' + esc(c) + '"' + (vaultFilter.category === c ? " selected" : "") + ">" + (c === "ALL" ? "All Categories" : esc(c)) + "</option>";
            }).join("") +
          "</select>" +
        "</div>" +
        (!filteredDocs.length
          ? '<div class="card"><div class="empty-state">No files stored in this workspace vault yet. Upload a certificate, invoice, PDF, or photo above.</div></div>'
          : '<div class="xeros-vault-grid">' +
              filteredDocs.map(function (d) {
                var isImg = String(d.mime || "").indexOf("image/") === 0;
                var expBadge = d.expiryDate
                  ? (global.XerosRules && global.XerosRules.isExpired(d.expiryDate)
                      ? '<span class="badge badge-danger">Expired ' + esc(d.expiryDate) + "</span>"
                      : '<span class="badge badge-ok">Valid ' + esc(d.expiryDate) + "</span>")
                  : "";
                return '<div class="xeros-vault-item">' +
                  '<div class="xeros-vault-thumb" data-vault-thumb="' + esc(d.id) + '">' + (isImg ? "IMG" : esc((d.fileName.split(".").pop() || "FILE").toUpperCase())) + "</div>" +
                  '<div style="font-weight:700;font-size:13px;">' + esc(d.fileName) + "</div>" +
                  '<div style="display:flex;gap:5px;flex-wrap:wrap;"><span class="badge badge-primary">' + esc(d.category) + '</span><span class="badge">' + esc(d.entityLabel || d.entityType) + "</span>" + expBadge + "</div>" +
                  '<div class="section-desc">' + fmtBytes(d.sizeBytes) + " · By " + esc(d.uploadedBy) + (d.notes ? " · " + esc(d.notes) : "") + "</div>" +
                  '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:4px;">' +
                    '<button class="btn btn-primary btn-sm" type="button" data-vault-preview="' + esc(d.id) + '">Preview</button>' +
                    '<button class="btn btn-sm" type="button" data-vault-dl="' + esc(d.id) + '">Download</button>' +
                    (!perms.readOnly && perms.canUploadDocs ? '<button class="btn btn-danger btn-sm" type="button" data-vault-del="' + esc(d.id) + '">Delete</button>' : "") +
                  "</div>" +
                "</div>";
              }).join("") +
            "</div>");
    } else if (activeDocsTab === "letterhead") {
      var st = getAppState() || { invoices: [] };
      var evInvs = ev ? (st.invoices || []).filter(function (i) { return i.eventId === ev.id; }) : [];
      var canEditLh = Boolean(perms.canManageLetterhead && !perms.readOnly);
      bodyHtml =
        '<div class="xeros-studio-grid">' +
          '<div class="card">' +
            '<h3 style="margin:0 0 10px;">Letterhead & Document Controls</h3>' +
            '<div class="form-grid">' +
              '<div class="field" style="grid-column:1 / -1;"><label>Document Template</label><select id="lhTplSelect">' +
                '<option value="invoice"' + (letterState.template === "invoice" ? " selected" : "") + ">Invoice / Settlement Statement</option>" +
                '<option value="itt"' + (letterState.template === "itt" ? " selected" : "") + ">Invitation to Tender (ITT)</option>" +
                '<option value="award"' + (letterState.template === "award" ? " selected" : "") + ">Letter of Award / Appointment</option>" +
                '<option value="vo"' + (letterState.template === "vo" ? " selected" : "") + ">Formal Variation Order Instruction</option>" +
                '<option value="delay"' + (letterState.template === "delay" ? " selected" : "") + ">Notice of Delay / Off-Hire</option>" +
                '<option value="redelivery"' + (letterState.template === "redelivery" ? " selected" : "") + ">Redelivery & Acceptance Certificate</option>" +
              "</select></div>" +
              (letterState.template === "invoice" && evInvs.length
                ? '<div class="field" style="grid-column:1 / -1;"><label>Pull From Logged Invoice</label><select id="lhInvSelect"><option value="">Auto-Build From Active Event Jobs</option>' +
                    evInvs.map(function (i) { return '<option value="' + esc(i.id) + '"' + (letterState.linkedInvoiceId === i.id ? " selected" : "") + ">" + esc(i.invoiceNumber) + " (" + esc(i.invoiceType) + ")</option>"; }).join("") +
                  "</select></div>"
                : "") +
              '<div class="field"><label>Doc Reference</label><input id="lhDocRef" type="text" value="' + esc(letterState.docRef) + '" /></div>' +
              '<div class="field"><label>Date</label><input id="lhDocDate" type="date" value="' + esc(letterState.docDate) + '" /></div>' +
              '<div class="field"><label>Recipient / Yard</label><input id="lhRecip" type="text" value="' + esc(letterState.recipientName) + '" /></div>' +
              '<div class="field"><label>Recipient Address</label><input id="lhRecipAddr" type="text" value="' + esc(letterState.recipientAddress) + '" /></div>' +
              '<div class="field" style="grid-column:1 / -1;"><label>Additional Clause / Body Note</label><textarea id="lhCustomBody" rows="2" placeholder="Optional custom paragraph...">' + esc(letterState.customBody) + "</textarea></div>" +
            "</div>" +
            '<hr style="border:0;border-top:1px solid var(--border);margin:14px 0;" />' +
            '<h4 style="margin:0 0 8px;">Workspace Letterhead Identity</h4>' +
            '<div class="form-grid">' +
              '<div class="field"><label>Company Legal Name</label><input id="lhCompName" type="text" value="' + esc(lh.companyName) + '"' + (canEditLh ? "" : " disabled") + " /></div>" +
              '<div class="field"><label>IMO Co. ID / Reg</label><input id="lhImoId" type="text" value="' + esc(lh.imoCompanyId) + '"' + (canEditLh ? "" : " disabled") + " /></div>" +
              '<div class="field" style="grid-column:1 / -1;"><label>Address</label><input id="lhAddress" type="text" value="' + esc(lh.address) + '"' + (canEditLh ? "" : " disabled") + " /></div>" +
              '<div class="field"><label>Phone</label><input id="lhPhone" type="text" value="' + esc(lh.phone) + '"' + (canEditLh ? "" : " disabled") + " /></div>" +
              '<div class="field"><label>Email</label><input id="lhEmail" type="text" value="' + esc(lh.email) + '"' + (canEditLh ? "" : " disabled") + " /></div>" +
              '<div class="field"><label>Tax / VAT / GST ID</label><input id="lhTax" type="text" value="' + esc(lh.taxId) + '"' + (canEditLh ? "" : " disabled") + " /></div>" +
              '<div class="field"><label>Accent Color</label><input id="lhAccent" type="text" value="' + esc(lh.accentColor || "#0a6c8a") + '"' + (canEditLh ? "" : " disabled") + " /></div>" +
              '<div class="field" style="grid-column:1 / -1;"><label>Bank / Wire Details</label><input id="lhBank" type="text" value="' + esc(lh.bankDetails) + '"' + (canEditLh ? "" : " disabled") + " /></div>" +
              '<div class="field"><label>Signatory Name</label><input id="lhSigName" type="text" value="' + esc(lh.signatoryName) + '"' + (canEditLh ? "" : " disabled") + " /></div>" +
              '<div class="field"><label>Signatory Title</label><input id="lhSigTitle" type="text" value="' + esc(lh.signatoryTitle) + '"' + (canEditLh ? "" : " disabled") + " /></div>" +
              (canEditLh
                ? '<div class="field"><label>Company Logo (PNG/SVG)</label><input id="lhLogoFile" type="file" accept="image/*" /></div>' +
                  '<div class="field"><label>Signature / Stamp Image</label><input id="lhStampFile" type="file" accept="image/*" /></div>'
                : "") +
            "</div>" +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">' +
              (canEditLh ? '<button class="btn btn-primary btn-sm" id="lhSaveProfileBtn" type="button">Save Letterhead</button>' : "") +
              '<button class="btn btn-sm" id="lhPrintBtn" type="button">Print / Save PDF</button>' +
              '<button class="btn btn-sm" id="lhDlHtmlBtn" type="button">Download HTML</button>' +
              (!perms.readOnly && perms.canUploadDocs ? '<button class="btn btn-sm" id="lhArchiveVaultBtn" type="button">Archive to Vault</button>' : "") +
            "</div>" +
          "</div>" +
          '<div>' + buildLetterHtml(false) + "</div>" +
        "</div>";
    } else {
      bodyHtml =
        '<div class="card" style="margin-bottom:14px;">' +
          '<h3 style="margin:0 0 10px;">Export Scope & RBAC Redaction</h3>' +
          '<div class="form-grid">' +
            '<div class="field"><label>Data Scope</label><select id="expScopeSel">' +
              '<option value="event"' + (exportState.scope === "event" ? " selected" : "") + ">Active Docking Event Only" + (ev ? " (" + esc(ev.dockingCode) + ")" : "") + "</option>" +
              '<option value="workspace"' + (exportState.scope === "workspace" ? " selected" : "") + ">Entire Workspace (" + esc(ws.name) + ")</option>" +
              '<option value="table"' + (exportState.scope === "table" ? " selected" : "") + ">Single Selected Table</option>" +
            "</select></div>" +
            '<div class="field"><label>Table (for CSV / Single-Table Scope)</label><select id="expTableSel">' +
              ["jobs", "vessels", "events", "milestones", "nominations", "bids", "variations", "invoices", "readiness", "inspections", "materials", "punchWarranty", "auditLogs"].map(function (t) {
                if (t === "invoices" && !perms.canViewBudgetsAndCompetingBids) return "";
                return '<option value="' + t + '"' + (exportState.table === t ? " selected" : "") + ">" + t + "</option>";
              }).join("") +
            "</select></div>" +
          "</div>" +
          '<p class="section-desc" style="margin-top:8px;">RBAC Protection: ' + (perms.canViewBudgetsAndCompetingBids ? "Full commercial & operational fields enabled for your role." : "Commercial pricing & invoice columns are automatically redacted for your role.") + "</p>" +
        "</div>" +
        '<div class="xeros-export-grid">' +
          '<div class="card"><div class="kpi-label">Excel Workbook</div><div style="font-weight:700;margin:4px 0;">Multi-Sheet .XLSX</div><p class="section-desc">All tables in separate formatted sheets via offline SheetJS.</p><button class="btn btn-primary btn-sm" type="button" data-run-export="xlsx" style="margin-top:8px;">Download .XLSX</button></div>' +
          '<div class="card"><div class="kpi-label">Spreadsheet / ERP</div><div style="font-weight:700;margin:4px 0;">Standard .CSV</div><p class="section-desc">Clean RFC-4180 CSV ready for Excel, AMOS, ShipNet, or SQL bulk load.</p><button class="btn btn-sm" type="button" data-run-export="csv" style="margin-top:8px;">Download .CSV</button></div>' +
          '<div class="card"><div class="kpi-label">Structured Backup</div><div style="font-weight:700;margin:4px 0;">Raw .JSON & Exit Manifest</div><p class="section-desc">Machine-readable backup or hash-verified Exit Manifest with audit chain.</p><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;"><button class="btn btn-sm" type="button" data-run-export="json">.JSON</button><button class="btn btn-sm" type="button" data-run-export="manifest">Exit Manifest</button></div></div>' +
          '<div class="card"><div class="kpi-label">Ship-to-Shore Satcom</div><div style="font-weight:700;margin:4px 0;">Plain Text (.TXT)</div><p class="section-desc">Ultra-lightweight readable digest for low-bandwidth vessel email.</p><button class="btn btn-sm" type="button" data-run-export="txt" style="margin-top:8px;">Download .TXT</button></div>' +
          '<div class="card"><div class="kpi-label">Zero-Dependency Dossier</div><div style="font-weight:700;margin:4px 0;">Standalone .HTML</div><p class="section-desc">Single offline web dossier with letterhead & tables; opens in any browser.</p><button class="btn btn-sm" type="button" data-run-export="html" style="margin-top:8px;">Download .HTML</button></div>' +
          '<div class="card"><div class="kpi-label">Hardcopy / PDF</div><div style="font-weight:700;margin:4px 0;">Print / Save as PDF</div><p class="section-desc">Print-formatted executive pack directly from the app (no popups).</p><button class="btn btn-sm" type="button" data-run-export="print" style="margin-top:8px;">Print / PDF</button></div>' +
        "</div>";
    }

    return (
      '<div class="section-header">' +
        '<div><h2>Vault, Letterhead & Export Hub</h2><p class="section-desc">Offline IndexedDB file vault, branded maritime letters & invoices, and multi-format data exports.</p></div>' +
        (perms.canUploadDocs && !perms.readOnly ? '<button class="btn btn-primary btn-sm" id="xerosVaultTopUploadBtn" type="button">+ Upload File / Certificate</button>' : "") +
      "</div>" +
      tabsHtml +
      bodyHtml
    );
  }

  function hydrateImageThumbs(root) {
    if (!global.XerosVault || !root) return;
    var ws = getWorkspace();
    var docs = global.XerosVault.list(ws.id);
    root.querySelectorAll("[data-vault-thumb]").forEach(function (el) {
      var id = el.getAttribute("data-vault-thumb");
      var meta = docs.find(function (d) { return d.id === id; });
      if (!meta || String(meta.mime || "").indexOf("image/") !== 0) return;
      global.XerosVault.getData(id).then(function (url) {
        if (url && document.body.contains(el)) {
          el.innerHTML = '<img src="' + url + '" alt="' + esc(meta.fileName) + '" />';
        }
      });
    });
  }

  function bindDocumentsView(root) {
    if (!root) return;

    root.querySelectorAll("[data-docs-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeDocsTab = btn.getAttribute("data-docs-tab");
        if (global.XerosApp) global.XerosApp.render();
      });
    });

    var topUp = root.querySelector("#xerosVaultTopUploadBtn");
    if (topUp) topUp.addEventListener("click", function () { openAttachModal({}); });

    var dz = root.querySelector("#xerosVaultDropzone");
    if (dz) {
      dz.addEventListener("click", function () { openAttachModal({}); });
      dz.addEventListener("dragover", function (e) { e.preventDefault(); dz.classList.add("drag-over"); });
      dz.addEventListener("dragleave", function () { dz.classList.remove("drag-over"); });
      dz.addEventListener("drop", function (e) {
        e.preventDefault();
        dz.classList.remove("drag-over");
        var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (!file) return;
        readFileAsDataUrl(file).then(function (res) {
          var ev = getActiveEvent();
          var sess = getSession();
          var cat = /^image\//i.test(res.mime) ? "Image" : (/pdf/i.test(res.mime) ? "Spec / PDF" : "Report");
          return global.XerosVault.put({
            eventId: ev ? ev.id : "",
            entityType: "EVENT",
            entityId: ev ? ev.id : "",
            entityLabel: ev ? ev.dockingCode : "Workspace",
            category: cat,
            fileName: file.name,
            mime: res.mime,
            sizeBytes: res.sizeBytes,
            uploadedBy: sess ? sess.loginId : "USER"
          }, res.dataUrl, getWorkspace().id);
        }).then(function (saved) {
          notify("Uploaded " + saved.fileName + " to Offline Vault.", false);
          if (global.XerosApp) global.XerosApp.render();
        }).catch(function (err) { notify(err.message, true); });
      });
    }

    var vSearch = root.querySelector("#xerosVaultSearch");
    if (vSearch) vSearch.addEventListener("input", function (e) { vaultFilter.search = e.target.value; if (global.XerosApp) global.XerosApp.render(); });

    var vCat = root.querySelector("#xerosVaultCatFilter");
    if (vCat) vCat.addEventListener("change", function (e) { vaultFilter.category = e.target.value; if (global.XerosApp) global.XerosApp.render(); });

    root.querySelectorAll("[data-vault-preview]").forEach(function (b) {
      b.addEventListener("click", function () { previewDoc(b.getAttribute("data-vault-preview")); });
    });
    root.querySelectorAll("[data-vault-dl]").forEach(function (b) {
      b.addEventListener("click", function () { downloadDoc(b.getAttribute("data-vault-dl")); });
    });
    root.querySelectorAll("[data-vault-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-vault-del");
        global.XerosVault.remove(id, getWorkspace().id).then(function () {
          notify("Removed file from vault.", false);
          if (global.XerosApp) global.XerosApp.render();
        });
      });
    });

    hydrateImageThumbs(root);

    /* Letterhead bindings */
    function syncLetterFields() {
      var tplEl = root.querySelector("#lhTplSelect");
      var invEl = root.querySelector("#lhInvSelect");
      if (tplEl) letterState.template = tplEl.value;
      if (invEl) letterState.linkedInvoiceId = invEl.value;
      letterState.docRef = (root.querySelector("#lhDocRef") || {}).value || letterState.docRef;
      letterState.docDate = (root.querySelector("#lhDocDate") || {}).value || letterState.docDate;
      letterState.recipientName = (root.querySelector("#lhRecip") || {}).value || "";
      letterState.recipientAddress = (root.querySelector("#lhRecipAddr") || {}).value || "";
      letterState.customBody = (root.querySelector("#lhCustomBody") || {}).value || "";
    }

    ["#lhTplSelect", "#lhInvSelect", "#lhDocRef", "#lhDocDate", "#lhRecip", "#lhRecipAddr", "#lhCustomBody"].forEach(function (sel) {
      var el = root.querySelector(sel);
      if (el) el.addEventListener("change", function () { syncLetterFields(); if (global.XerosApp) global.XerosApp.render(); });
    });

    var saveLhBtn = root.querySelector("#lhSaveProfileBtn");
    if (saveLhBtn) {
      saveLhBtn.addEventListener("click", function () {
        syncLetterFields();
        global.XerosWorkspaces.saveLetterheadConfig({
          companyName: (root.querySelector("#lhCompName") || {}).value || "",
          imoCompanyId: (root.querySelector("#lhImoId") || {}).value || "",
          address: (root.querySelector("#lhAddress") || {}).value || "",
          phone: (root.querySelector("#lhPhone") || {}).value || "",
          email: (root.querySelector("#lhEmail") || {}).value || "",
          taxId: (root.querySelector("#lhTax") || {}).value || "",
          accentColor: (root.querySelector("#lhAccent") || {}).value || "#0a6c8a",
          bankDetails: (root.querySelector("#lhBank") || {}).value || "",
          signatoryName: (root.querySelector("#lhSigName") || {}).value || "",
          signatoryTitle: (root.querySelector("#lhSigTitle") || {}).value || ""
        }, getWorkspace().id);
        notify("Workspace letterhead profile saved.", false);
        if (global.XerosApp) global.XerosApp.render();
      });
    }

    var logoIn = root.querySelector("#lhLogoFile");
    if (logoIn) {
      logoIn.addEventListener("change", function () {
        if (!logoIn.files || !logoIn.files[0]) return;
        readFileAsDataUrl(logoIn.files[0]).then(function (r) {
          global.XerosWorkspaces.saveLetterheadConfig({ logoDataUrl: r.dataUrl }, getWorkspace().id);
          notify("Company logo updated.", false);
          if (global.XerosApp) global.XerosApp.render();
        }).catch(function (err) { notify(err.message, true); });
      });
    }

    var stampIn = root.querySelector("#lhStampFile");
    if (stampIn) {
      stampIn.addEventListener("change", function () {
        if (!stampIn.files || !stampIn.files[0]) return;
        readFileAsDataUrl(stampIn.files[0]).then(function (r) {
          global.XerosWorkspaces.saveLetterheadConfig({ stampDataUrl: r.dataUrl }, getWorkspace().id);
          notify("Signature / stamp updated.", false);
          if (global.XerosApp) global.XerosApp.render();
        }).catch(function (err) { notify(err.message, true); });
      });
    }

    var lhPrint = root.querySelector("#lhPrintBtn");
    if (lhPrint) lhPrint.addEventListener("click", function () { syncLetterFields(); printHtml(buildLetterHtml(true)); });

    var lhDl = root.querySelector("#lhDlHtmlBtn");
    if (lhDl) lhDl.addEventListener("click", function () {
      syncLetterFields();
      downloadBlob(buildLetterHtml(true), (letterState.docRef || "Xeros_Letter") + ".html", "text/html");
    });

    var lhArch = root.querySelector("#lhArchiveVaultBtn");
    if (lhArch) {
      lhArch.addEventListener("click", function () {
        syncLetterFields();
        var htmlDoc = buildLetterHtml(true);
        var dataUrl = "data:text/html;charset=utf-8," + encodeURIComponent(htmlDoc);
        var ev = getActiveEvent();
        var sess = getSession();
        global.XerosVault.put({
          eventId: ev ? ev.id : "",
          entityType: letterState.template === "invoice" ? "INVOICE" : "LETTER",
          entityId: letterState.docRef,
          entityLabel: letterState.docRef,
          category: letterState.template === "invoice" ? "Invoice" : "Letter / Legal",
          fileName: (letterState.docRef || "Xeros_Doc") + "_" + letterState.template + ".html",
          mime: "text/html",
          sizeBytes: htmlDoc.length,
          notes: "Generated via Letterhead Studio",
          uploadedBy: sess ? sess.loginId : "USER"
        }, dataUrl, getWorkspace().id).then(function () {
          notify("Archived letterhead document to Offline Vault.", false);
          activeDocsTab = "vault";
          if (global.XerosApp) global.XerosApp.render();
        });
      });
    }

    /* Export Hub bindings */
    var expScope = root.querySelector("#expScopeSel");
    if (expScope) expScope.addEventListener("change", function (e) { exportState.scope = e.target.value; if (global.XerosApp) global.XerosApp.render(); });

    var expTbl = root.querySelector("#expTableSel");
    if (expTbl) expTbl.addEventListener("change", function (e) { exportState.table = e.target.value; });

    root.querySelectorAll("[data-run-export]").forEach(function (btn) {
      btn.addEventListener("click", function () { runExport(btn.getAttribute("data-run-export")); });
    });
  }

  global.XerosDocs = {
    renderDocumentsView: renderDocumentsView,
    bindDocumentsView: bindDocumentsView,
    openAttachModal: openAttachModal,
    previewDoc: previewDoc,
    previewHtmlDocument: previewHtmlDocument,
    downloadDoc: downloadDoc,
    printHtml: printHtml,
    runExport: runExport,
    openLetterheadForInvoice: function (invoiceId) {
      activeDocsTab = "letterhead";
      letterState.template = "invoice";
      letterState.linkedInvoiceId = invoiceId || "";
      if (global.XerosApp) global.XerosApp.navigate("documents");
    },
    setActiveTab: function (tab) {
      activeDocsTab = tab || "vault";
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
