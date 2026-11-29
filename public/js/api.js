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
    return request('/reports/track/' + encodeURIComponent(ticketNumber));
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
    return request('/auth/logout', { method: 'POST' })
      .finally(function () {
        clearOfficerSession();
      });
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

  // ── Expose global ──────────────────────────────────────────────────────────
  global.EcoAPI = {
    getReports:    getReports,
    getNearby:     getNearby,
    createReport:  createReport,
    analyzeImage:  analyzeImage,
    confirmReport: confirmReport,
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
  };

}(window));
