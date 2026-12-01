/**
 * public/js/api.js
 * Centralised fetch wrapper for all EcoPulse backend endpoints.
 * Exposes a global `EcoAPI` object used by all other modules.
 */
(function (global) {
  'use strict';

  var BASE = '/api';

  // ── Authority Session Helpers ──────────────────────────────────────────────
  var TOKEN_KEY   = 'ep_officer_token';
  var PROFILE_KEY = 'ep_officer_profile';

  function getAuthToken() {
    return localStorage.getItem(TOKEN_KEY) || null;
  }

  function getOfficer() {
    try {
      var raw = localStorage.getItem(PROFILE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_e) {
      return null;
    }
  }

  function setOfficerSession(token, officer) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (officer) localStorage.setItem(PROFILE_KEY, JSON.stringify(officer));
  }

  function clearOfficerSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(PROFILE_KEY);
  }

  function isAuthorityAuthenticated() {
    return Boolean(getAuthToken());
  }

  // ── Toast helper (defined early so API errors can use it) ──────────────────
  function showToast(msg, type, duration) {
    type     = type     || 'info';
    duration = duration || 4000;
    var container = document.getElementById('toastContainer');
    if (!container) return;

    // Prevent duplicate spam of identical toasts
    var existing = container.querySelectorAll('.toast__msg');
    for (var i = 0; i < existing.length; i++) {
      if (existing[i].textContent === msg) return;
    }
    while (container.childElementCount >= 3) {
      if (container.firstElementChild) container.removeChild(container.firstElementChild);
    }

    var icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    var toast  = document.createElement('div');
    toast.className = 'toast toast--' + type;
    toast.innerHTML =
      '<span class="toast__icon">' + (icons[type] || 'ℹ️') + '</span>' +
      '<span class="toast__msg">' + msg + '</span>' +
      '<button class="toast__close" aria-label="Dismiss">✕</button>';

    toast.querySelector('.toast__close').addEventListener('click', function () {
      removeToast(toast);
    });

    container.appendChild(toast);
    setTimeout(function () { removeToast(toast); }, duration);
    return toast;
  }

  function removeToast(toast) {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(20px)';
    toast.style.transition = 'all .2s ease';
    setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 220);
  }

  // ── Core fetch helper ──────────────────────────────────────────────────────
  /**
   * @param {string} endpoint  — e.g. '/reports'
   * @param {object} [opts]    — fetch options (method, body, headers …)
   * @returns {Promise<any>}
   */
  function request(endpoint, opts) {
    opts = opts || {};
    var url = BASE + endpoint;
    var headers = Object.assign({}, opts.headers || {});

    // Attach authority token if available
    var token = getAuthToken();
    if (token && !headers['Authorization']) {
      headers['Authorization'] = 'Bearer ' + token;
    }

    var fetchOpts = Object.assign({}, opts, { headers: headers });

    return fetch(url, fetchOpts)
      .then(function (res) {
        var contentType = res.headers.get('content-type') || '';
        var isJSON = contentType.indexOf('application/json') !== -1;
        if (!res.ok) {
          return (isJSON ? res.json() : res.text()).then(function (body) {
            var msg = (typeof body === 'object' ? body.message : body) || ('HTTP ' + res.status);
            throw new Error(msg);
          });
        }
        return isJSON ? res.json() : res.text();
      });
  }

  // ── API methods ───────────────────────────────────────────────────────────

  /** GET /reports with optional filter params object */
  function getReports(params) {
    var qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request('/reports' + qs);
  }

  /** GET /reports/nearby?lat=&lng=&category= */
  function getNearby(lat, lng, category) {
    var p = { lat: lat, lng: lng };
    if (category) p.category = category;
    return request('/reports/nearby?' + new URLSearchParams(p).toString());
  }

  /** POST /reports (FormData) */
  function createReport(formData) {
    return request('/reports', { method: 'POST', body: formData });
  }

  /** POST /reports/analyze-image (FormData with 'image' field) */
  function analyzeImage(formData) {
    return request('/reports/analyze-image', { method: 'POST', body: formData });
  }

  /** POST /reports/:id/confirm */
  function confirmReport(id, fingerprint) {
    return request('/reports/' + id + '/confirm', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ voter_fingerprint: fingerprint }),
    });
  }

  /** POST /reports/:id/citizen-verify (Citizen confirms or disputes work completion) */
  function citizenVerifyReport(id, confirmation, feedback) {
    return request('/reports/' + id + '/citizen-verify', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ confirmation: confirmation, feedback: feedback }),
    });
  }

  /** PATCH /reports/:id/status (Authority: updates status to In Progress with field notes) */
  function updateReportStatus(id, status, notes) {
    return request('/reports/' + id + '/status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: status, notes: notes })
    });
  }

  /** PATCH /reports/:id/resolve (FormData with after_image + resolution_notes) */
  function resolveReport(id, formData) {
    return request('/reports/' + id + '/resolve', { method: 'PATCH', body: formData });
  }

  /** GET /reports/analytics */
  function getAnalytics() {
    return request('/analytics');
  }

  /** GET /reports/track/:ticketNumber */
  function trackTicket(ticketNumber) {
    var clean = String(ticketNumber || '').trim().replace(/^[#\s]+|[#\s]+$/g, '');
    return request('/reports/track/' + encodeURIComponent(clean));
  }

  /** GET /reports/:id */
  function getReportById(id) {
    return request('/reports/' + id);
  }

  // ── Authority Authentication ───────────────────────────────────────────────
  /** POST /auth/login */
  function loginAuthority(identifier, password) {
    return request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: identifier, password: password })
    }).then(function (res) {
      if (res.token && res.officer) {
        setOfficerSession(res.token, res.officer);
      }
      return res;
    });
  }

  /** GET /auth/me */
  function checkAuthority() {
    return request('/auth/me');
  }

  /** POST /auth/logout */
  function logoutAuthority() {
    clearOfficerSession();
    return request('/auth/logout', { method: 'POST' }).catch(function () {});
  }

  // ── Browser fingerprint (simple, deterministic, privacy-safe) ─────────────
  function getFingerprint() {
    var stored = localStorage.getItem('ep_fp');
    if (stored) return stored;
    var fp = 'fp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
    localStorage.setItem('ep_fp', fp);
    return fp;
  }

  // ── Utility helpers exposed to other modules ───────────────────────────────
  function formatDate(ts) {
    if (!ts) return '—';
    return new Date(ts).toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  }

  function daysAgo(ts) {
    if (!ts) return '—';
    var diff = Date.now() - new Date(ts).getTime();
    var days = Math.floor(diff / 86400000);
    if (days === 0) return 'Today';
    if (days === 1) return '1 day ago';
    return days + ' days ago';
  }

  function ageDays(ts) {
    if (!ts) return 0;
    return Math.floor((Date.now() - new Date(ts).getTime()) / 86400000);
  }

  function escHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function aqiLabel(val) {
    if (val === null || val === undefined) return { text: 'N/A', cls: '' };
    if (val <= 50)  return { text: 'Good',       cls: 'emerald' };
    if (val <= 100) return { text: 'Moderate',   cls: 'amber'   };
    if (val <= 150) return { text: 'Unhealthy+', cls: 'amber'   };
    if (val <= 200) return { text: 'Unhealthy',  cls: 'crimson' };
    return                  { text: 'Hazardous', cls: 'crimson' };
  }

  function categoryEmoji(cat) {
    return { 'Garbage Burning': '🔥', 'Construction Dust': '🏗', 'Industrial Smoke': '🏭', 'Illegal Dumping': '🗑' }[cat] || '📍';
  }

  // ── Official Grievance Ticket Slip Generator & Downloader ───────────────────
  function downloadTicketSlip(data) {
    if (!data) return;
    var ticketNo = data.ticket_number || ('#EP-' + (data.id || '2026'));
    var dateStr  = data.created_at ? formatDate(data.created_at) : new Date().toLocaleString('en-IN');
    var catEmoji = categoryEmoji(data.category);
    var category = escHtml(data.category || 'Environmental Grievance');
    var state    = escHtml(data.state || 'Maharashtra');
    var district = escHtml(data.district || 'Pune');
    var taluka   = escHtml(data.taluka || data.ward || 'Pune City');
    var village  = escHtml(data.village || data.ward || 'N/A');
    var complainant = escHtml(data.complainant_name || 'Anonymous Citizen');
    var contact = escHtml(data.complainant_contact || 'N/A');
    var lat = data.latitude ? Number(data.latitude).toFixed(5) : '—';
    var lng = data.longitude ? Number(data.longitude).toFixed(5) : '—';
    var title = escHtml(data.title || 'Pollution Grievance');
    var desc = escHtml(data.description || 'No description provided.');
    var status = escHtml(data.status || 'Reported');
    var aqi = data.aqi_reading !== null && data.aqi_reading !== undefined ? data.aqi_reading : 'N/A';
    var confs = data.confirmations || 1;
    var statusColor = status === 'Resolved' ? '#10B981' : (status === 'In Progress' ? '#F59E0B' : '#EF4444');

    var slipHtml = '<!DOCTYPE html>' +
'<html lang="en">' +
'<head>' +
'  <meta charset="UTF-8">' +
'  <title>Grievance Slip — ' + ticketNo + '</title>' +
'  <style>' +
'    * { box-sizing: border-box; margin: 0; padding: 0; }' +
'    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; background: #f1f5f9; color: #1e293b; padding: 24px; }' +
'    .print-bar { max-width: 760px; margin: 0 auto 20px; display: flex; gap: 12px; justify-content: flex-end; }' +
'    .btn-action { display: inline-flex; align-items: center; gap: 8px; padding: 10px 18px; border-radius: 8px; font-weight: 600; font-size: 14px; cursor: pointer; border: none; text-decoration: none; }' +
'    .btn-print { background: #0f172a; color: #ffffff; }' +
'    .btn-download { background: #10b981; color: #ffffff; }' +
'    .receipt { max-width: 760px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #cbd5e1; overflow: hidden; }' +
'    .tricolor-stripe { height: 6px; background: linear-gradient(90deg, #ff9933 33.3%, #ffffff 33.3%, #ffffff 66.6%, #138808 66.6%); }' +
'    .header { padding: 28px 32px 20px; border-bottom: 2px dashed #cbd5e1; display: flex; justify-content: space-between; align-items: flex-start; }' +
'    .brand-title { font-size: 20px; font-weight: 800; color: #0f172a; }' +
'    .brand-sub { font-size: 12px; color: #64748b; margin-top: 4px; text-transform: uppercase; font-weight: 600; }' +
'    .badge-official { display: inline-block; background: #f8fafc; border: 1px solid #cbd5e1; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; margin-top: 8px; }' +
'    .ticket-badge-box { text-align: right; }' +
'    .ticket-label { font-size: 11px; text-transform: uppercase; font-weight: 700; color: #64748b; }' +
'    .ticket-num { font-family: monospace; font-size: 20px; font-weight: 800; color: #0284c7; background: #e0f2fe; padding: 6px 14px; border-radius: 8px; border: 1px solid #bae6fd; display: inline-block; margin-top: 4px; }' +
'    .status-pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; color: #fff; background: ' + statusColor + '; margin-top: 6px; }' +
'    .body { padding: 28px 32px; }' +
'    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; margin-bottom: 20px; }' +
'    .item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; }' +
'    .item-label { font-size: 11px; color: #64748b; font-weight: 600; text-transform: uppercase; margin-bottom: 4px; }' +
'    .item-value { font-size: 14px; font-weight: 700; color: #1e293b; }' +
'    .section-title { font-size: 13px; font-weight: 800; text-transform: uppercase; color: #0f172a; margin: 20px 0 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }' +
'    .desc-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; font-size: 13.5px; line-height: 1.6; color: #334155; }' +
'    .footer { padding: 20px 32px; background: #f8fafc; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #64748b; }' +
'    .security-stamp { display: flex; align-items: center; gap: 8px; font-weight: 600; color: #059669; }' +
'    @media print {' +
'      body { background: #fff; padding: 0; }' +
'      .print-bar { display: none !important; }' +
'      .receipt { box-shadow: none; border: 1px solid #ccc; max-width: 100%; border-radius: 0; }' +
'    }' +
'  </style>' +
'</head>' +
'<body>' +
'  <div class="print-bar">' +
'    <button class="btn-action btn-print" onclick="window.print()">🖨️ Print / Save as PDF</button>' +
'    <button class="btn-action btn-download" id="dlBtn">💾 Save Offline Slip (.html)</button>' +
'  </div>' +
'  <div class="receipt">' +
'    <div class="tricolor-stripe"></div>' +
'    <div class="header">' +
'      <div>' +
'        <div class="brand-title">🌿 EcoPulse — Civic Redressal Cell</div>' +
'        <div class="brand-sub">Pollution Control & Municipal Grievance Tracking</div>' +
'        <div class="badge-official">Official Grievance Acknowledgment Slip</div>' +
'      </div>' +
'      <div class="ticket-badge-box">' +
'        <div class="ticket-label">Grievance Ticket No.</div>' +
'        <div class="ticket-num">' + ticketNo + '</div>' +
'        <div><span class="status-pill">' + status + '</span></div>' +
'      </div>' +
'    </div>' +
'    <div class="body">' +
'      <div class="section-title">Jurisdiction & Complainant Details</div>' +
'      <div class="grid">' +
'        <div class="item"><div class="item-label">Complainant Name</div><div class="item-value">' + complainant + '</div></div>' +
'        <div class="item"><div class="item-label">Contact Number</div><div class="item-value">' + contact + '</div></div>' +
'        <div class="item"><div class="item-label">State / UT</div><div class="item-value">' + state + '</div></div>' +
'        <div class="item"><div class="item-label">District</div><div class="item-value">' + district + '</div></div>' +
'        <div class="item"><div class="item-label">Taluka / Zone</div><div class="item-value">' + taluka + '</div></div>' +
'        <div class="item"><div class="item-label">Village / Locality</div><div class="item-value">' + village + '</div></div>' +
'        <div class="item"><div class="item-label">Registration Date & Time</div><div class="item-value">' + dateStr + '</div></div>' +
'      </div>' +
'      <div class="section-title">Incident Particulars</div>' +
'      <div class="grid">' +
'        <div class="item"><div class="item-label">Pollution Category</div><div class="item-value">' + catEmoji + ' ' + category + '</div></div>' +
'        <div class="item"><div class="item-label">Air Quality Index (AQI)</div><div class="item-value">' + aqi + '</div></div>' +
'        <div class="item"><div class="item-label">GPS Coordinates</div><div class="item-value">' + lat + ', ' + lng + '</div></div>' +
'        <div class="item"><div class="item-label">Community Confirmations</div><div class="item-value">' + confs + ' Citizen(s)</div></div>' +
'      </div>' +
'      <div class="section-title">Grievance Description</div>' +
'      <div class="desc-box"><strong>' + title + '</strong><br>' + desc + '</div>' +
'    </div>' +
'    <div class="footer">' +
'      <div class="security-stamp"><span>🛡️</span> Digitally Certified Grievance Record &bull; EcoPulse</div>' +
'      <div>Track Live: EcoPulse Redressal Portal</div>' +
'    </div>' +
'  </div>' +
'  <script>' +
'    document.getElementById("dlBtn").addEventListener("click", function() {' +
'      var blob = new Blob([document.documentElement.outerHTML], { type: "text/html" });' +
'      var a = document.createElement("a");' +
'      a.href = URL.createObjectURL(blob);' +
'      a.download = "EcoPulse-Ticket-' + ticketNo + '.html";' +
'      a.click();' +
'    });' +
'  <\/script>' +
'</body>' +
'</html>';

    // Direct download blob
    try {
      var blob = new Blob([slipHtml], { type: 'text/html' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'EcoPulse-Ticket-' + ticketNo + '.html';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { document.body.removeChild(a); }, 100);
    } catch (_err) { /* fallback to window */ }

    // Also open printable preview window
    try {
      var printWin = window.open('', '_blank', 'width=840,height=900,menubar=no,toolbar=no,location=no');
      if (printWin) {
        printWin.document.write(slipHtml);
        printWin.document.close();
      }
    } catch (_e) { /* ignore popup blocker */ }

    showToast('Downloaded Grievance Slip for ' + ticketNo, 'success');
  }

  // ── Expose global ──────────────────────────────────────────────────────────
  global.EcoAPI = {
    getReports:    getReports,
    getNearby:     getNearby,
    createReport:  createReport,
    analyzeImage:  analyzeImage,
    confirmReport: confirmReport,
    citizenVerifyReport: citizenVerifyReport,
    updateReportStatus: updateReportStatus,
    resolveReport: resolveReport,
    getAnalytics:  getAnalytics,
    getReportById: getReportById,
    trackTicket:   trackTicket,
    loginAuthority: loginAuthority,
    checkAuthority: checkAuthority,
    logoutAuthority: logoutAuthority,
    getAuthToken:  getAuthToken,
    getOfficer:    getOfficer,
    setOfficerSession: setOfficerSession,
    clearOfficerSession: clearOfficerSession,
    isAuthorityAuthenticated: isAuthorityAuthenticated,
    getFingerprint: getFingerprint,
    showToast:     showToast,
    formatDate:    formatDate,
    daysAgo:       daysAgo,
    ageDays:       ageDays,
    escHtml:       escHtml,
    aqiLabel:      aqiLabel,
    categoryEmoji: categoryEmoji,
    downloadTicketSlip: downloadTicketSlip,
  };

}(window));
