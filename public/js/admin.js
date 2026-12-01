/**
 * public/js/admin.js
 * View 3 — Authority Resolution Dashboard (Protected Portal)
 * Features:
 *   - Secure Authority Login Gate protecting resolution actions
 *   - Officer Session display & Logout
 *   - Sortable triage table, severity scoring (confirmations * 2 + age in days)
 *   - Resolve modal with Before/After photo comparison & official audit notes
 */
(function (global) {
  'use strict';

  var allReports      = [];
  var sortCol         = 'confirmations';
  var sortAsc         = false;
  var initialized     = false;
  var resolveTargetId = null;
  var afterFile       = null;

  function el(id) { return document.getElementById(id); }

  // ── Authority Authentication UI State ──────────────────────────────────────
  function updateAuthUI() {
    var loginGate = el('authorityLoginGate');
    var dashContent = el('authorityDashboardContent');
    var isAuth = EcoAPI.isAuthorityAuthenticated();

    if (isAuth) {
      var officer = EcoAPI.getOfficer() || { name: 'Authorized Officer', id: 'TALUKA-7041', department: 'Sanitation Dept', level: 2, level_name: 'Level 2 — Taluka Officer' };
      if (loginGate) {
        loginGate.style.display = 'none';
        loginGate.setAttribute('hidden', '');
      }
      if (dashContent) {
        dashContent.style.display = 'block';
        dashContent.removeAttribute('hidden');
      }

      if (el('officerNameDisplay')) {
        el('officerNameDisplay').textContent = (officer.name || 'Officer');
      }
      if (el('officerLevelBadgeDisplay')) {
        var lvl = parseInt(officer.level, 10) || 2;
        el('officerLevelBadgeDisplay').className = 'officer-level-badge officer-level-badge--l' + lvl;
        el('officerLevelBadgeDisplay').textContent = officer.level_name || ('Level ' + lvl + ' Officer');
      }
      if (el('officerMetaDisplay')) {
        var meta = (officer.id || 'TALUKA-7041') + ' • ' + (officer.designation || 'Zonal Officer') + ' • ' + (officer.jurisdiction || officer.department || 'PMC');
        el('officerMetaDisplay').textContent = meta;
      }
      loadReports();
    } else {
      if (loginGate) {
        loginGate.style.display = 'flex';
        loginGate.removeAttribute('hidden');
      }
      if (dashContent) {
        dashContent.style.display = 'none';
        dashContent.setAttribute('hidden', '');
      }
      if (el('authPassword')) el('authPassword').value = '';
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function setupAuthForms() {
    var form     = el('authorityLoginForm');
    var submitBtn= el('authLoginBtn');
    var feedback = el('authFeedback');
    var autoFill = el('autoFillCredsBtn');
    var logoutBtn= el('officerLogoutBtn');

    // Level-wise Quick Selectors
    ['pillLevel1', 'pillLevel2', 'pillLevel3'].forEach(function(pillId) {
      var pill = el(pillId);
      if (!pill) return;
      pill.addEventListener('click', function () {
        document.querySelectorAll('.auth-level-pill').forEach(function(p) { p.classList.remove('active'); });
        pill.classList.add('active');
        if (el('authOfficerId')) el('authOfficerId').value = pill.getAttribute('data-email');
        if (el('authPassword')) el('authPassword').value = pill.getAttribute('data-pass');
        if (feedback) feedback.setAttribute('hidden', '');
        EcoAPI.showToast(pill.textContent.trim() + ' credentials selected.', 'info', 1800);
      });
    });

    if (autoFill) {
      autoFill.addEventListener('click', function () {
        if (el('authOfficerId')) el('authOfficerId').value = 'admin';
        if (el('authPassword')) el('authPassword').value = 'admin';
        if (feedback) feedback.setAttribute('hidden', '');
        EcoAPI.showToast('Super-admin credentials populated.', 'info', 2000);
      });
    }

    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var id = el('authOfficerId') ? el('authOfficerId').value.trim() : '';
        var pwd = el('authPassword') ? el('authPassword').value.trim() : '';

        if (!id || !pwd) {
          if (feedback) {
            feedback.className = 'form-feedback form-feedback--error';
            feedback.textContent = 'Please enter Officer ID/Email and Password.';
            feedback.removeAttribute('hidden');
          }
          return;
        }

        if (submitBtn) {
          submitBtn.classList.add('btn--loading');
          submitBtn.disabled = true;
        }
        if (feedback) feedback.setAttribute('hidden', '');

        EcoAPI.loginAuthority(id, pwd)
          .then(function (res) {
            if (submitBtn) {
              submitBtn.classList.remove('btn--loading');
              submitBtn.disabled = false;
            }
            EcoAPI.showToast(res.message || 'Access granted to Authority Dashboard.', 'success');
            updateAuthUI();
          })
          .catch(function (err) {
            if (submitBtn) {
              submitBtn.classList.remove('btn--loading');
              submitBtn.disabled = false;
            }
            if (feedback) {
              feedback.className = 'form-feedback form-feedback--error';
              feedback.textContent = '❌ ' + (err.message || 'Invalid officer credentials. Access denied.');
              feedback.removeAttribute('hidden');
            }
          });
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', function (e) {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        EcoAPI.clearOfficerSession();
        updateAuthUI();
        EcoAPI.logoutAuthority();
        EcoAPI.showToast('Officer session signed out.', 'info', 2500);
      });
    }
  }

  // ── Severity score = confirmations * 2 + age-in-days ─────────────────────
  function severity(r) {
    return (r.confirmations || 1) * 2 + EcoAPI.ageDays(r.created_at);
  }

  // ── Build triage table rows ───────────────────────────────────────────────
  function renderTable(reports) {
    var tbody = el('triageBody');
    if (!tbody) return;

    if (!reports.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:32px;color:#94A3B8;">No reports match current criteria.</td></tr>';
      return;
    }

    var officer = EcoAPI.getOfficer() || { level: 2 };
    var lvl = parseInt(officer.level, 10) || 2;

    tbody.innerHTML = reports.map(function (r) {
      var sev  = severity(r);
      var sevCls = sev >= 20 ? 'severity-score--high' : sev >= 10 ? 'severity-score--medium' : 'severity-score--low';
      var statusCls = r.status === 'Resolved' ? 'resolved' : r.status === 'In Progress' ? 'inprogress' : 'reported';
      var age  = EcoAPI.ageDays(r.created_at);
      var aqi  = r.aqi_reading !== null && r.aqi_reading !== undefined ? r.aqi_reading : '—';
      
      var actionBtns = '';
      if (r.status === 'Resolved') {
        actionBtns = '<span style="color:var(--emerald-d);font-size:12px;font-weight:700;">✓ Audited & Closed</span>';
      } else if (r.status === 'Reported') {
        actionBtns = '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '<button class="btn btn--secondary btn--sm dispatch-btn" data-id="' + r.id + '" title="Dispatch Ward Field Squad">🚚 Dispatch Squad</button>' +
          '<button class="btn btn--emerald btn--sm resolve-btn" data-id="' + r.id + '" title="Upload Cleanup Photo & Mark Resolved">✅ Resolve & Audit</button>' +
          '</div>';
      } else if (r.status === 'In Progress') {
        actionBtns = '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
          '<button class="btn btn--emerald btn--sm resolve-btn" data-id="' + r.id + '" title="Upload Cleanup Photo & Mark Resolved">✅ Final Resolve & Audit</button>' +
          '<span style="color:var(--amber-d);font-size:11px;font-weight:600;">🚚 In Field</span>' +
          '</div>';
      }

      var statusBadge = '<span class="status-badge status-badge--' + statusCls + '">' + EcoAPI.escHtml(r.status) + '</span>';
      if (r.citizen_verified === 'Disputed') {
        statusBadge += '<br><span style="display:inline-block;font-size:10px;background:#FEE2E2;color:#DC2626;padding:2px 6px;border-radius:4px;font-weight:700;margin-top:3px;border:1px solid #FCA5A5;">⚠️ REOPENED BY CITIZEN</span>';
      }

      return (
        '<tr>' +
          '<td><span class="severity-score ' + sevCls + '">' + sev + '</span></td>' +
          '<td>' +
            '<div style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;" title="' + EcoAPI.escHtml(r.title) + '">' + EcoAPI.escHtml(r.title.slice(0, 50)) + (r.title.length > 50 ? '…' : '') + '</div>' +
            (r.ticket_number ? '<div style="margin-top:3px;"><a href="#" class="admin-track-link" data-ticket="' + EcoAPI.escHtml(r.ticket_number) + '" style="font-family:var(--font-mono);font-size:11px;color:var(--emerald-d);text-decoration:underline;">🎫 ' + EcoAPI.escHtml(r.ticket_number) + '</a></div>' : '') +
          '</td>' +
          '<td>' + EcoAPI.categoryEmoji(r.category) + ' ' + EcoAPI.escHtml(r.category) + '</td>' +
          '<td>' + EcoAPI.escHtml(r.district || r.ward) + ' &bull; ' + EcoAPI.escHtml(r.ward) + '</td>' +
          '<td>' + statusBadge + '</td>' +
          '<td style="font-family:var(--font-mono);">' + age + 'd</td>' +
          '<td style="font-family:var(--font-mono);">' + aqi + '</td>' +
          '<td>' + actionBtns + '</td>' +
        '</tr>'
      );
    }).join('');

    // Attach track link handlers
    tbody.querySelectorAll('.admin-track-link').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        var tkt = link.getAttribute('data-ticket');
        if (window.switchView) window.switchView('track');
        if (global.EcoTrack) global.EcoTrack.loadTicket(tkt);
      });
    });

    // Attach dispatch button handlers
    tbody.querySelectorAll('.dispatch-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = parseInt(btn.dataset.id, 10);
        btn.disabled = true;
        btn.textContent = 'Dispatching…';
        EcoAPI.updateReportStatus(id, 'In Progress', 'Ward inspection conducted; field mitigation squad dispatched.')
          .then(function (res) {
            EcoAPI.showToast(res.message || 'Grievance marked In Progress! Squad dispatched.', 'success');
            loadReports();
            if (global.EcoMap) global.EcoMap.reload();
          })
          .catch(function (err) {
            btn.disabled = false;
            btn.textContent = '🚚 Dispatch Squad';
            EcoAPI.showToast(err.message || 'Could not update status.', 'error');
          });
      });
    });

    // Attach resolve button handlers
    tbody.querySelectorAll('.resolve-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = parseInt(btn.dataset.id, 10);
        openResolveModal(id);
      });
    });
  }

  // ── Sort helper ───────────────────────────────────────────────────────────
  function sortReports(col) {
    if (sortCol === col) { sortAsc = !sortAsc; }
    else { sortCol = col; sortAsc = false; }

    allReports.sort(function (a, b) {
      var av = col === 'confirmations' ? severity(a) : a[col];
      var bv = col === 'confirmations' ? severity(b) : b[col];
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ?  1 : -1;
      return 0;
    });
    applyStatusFilter();
  }

  function applyStatusFilter() {
    var filter = el('adminStatusFilter') ? el('adminStatusFilter').value : '';
    var filtered = filter ? allReports.filter(function (r) { return r.status === filter; }) : allReports;
    renderTable(filtered);
  }

  // ── Load reports ──────────────────────────────────────────────────────────
  function loadReports() {
    if (!EcoAPI.isAuthorityAuthenticated()) return;

    var tbody = el('triageBody');
    if (tbody) tbody.innerHTML = '<tr class="table-skeleton"><td colspan="8"><div class="skeleton-row"></div></td></tr>';

    EcoAPI.getReports()
      .then(function (res) {
        allReports = (res.data || []).sort(function (a, b) { return severity(b) - severity(a); });
        applyStatusFilter();
      })
      .catch(function (err) {
        EcoAPI.showToast('Failed to load reports: ' + err.message, 'error');
      });
  }

  // ── Resolve modal ─────────────────────────────────────────────────────────
  function openResolveModal(id) {
    if (!EcoAPI.isAuthorityAuthenticated()) {
      EcoAPI.showToast('Authority authentication required to resolve reports.', 'warning');
      updateAuthUI();
      return;
    }

    resolveTargetId = id;
    afterFile       = null;

    // Reset modal state
    if (el('afterPhotoInput')) el('afterPhotoInput').value = '';
    if (el('afterPreviewImg')) el('afterPreviewImg').setAttribute('hidden', '');
    if (el('afterDropzoneInner')) el('afterDropzoneInner').style.display = '';
    if (el('resolutionNotes')) el('resolutionNotes').value = '';
    if (el('modalFeedback')) el('modalFeedback').setAttribute('hidden', '');
    var submitBtn = el('submitResolveBtn');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.classList.remove('btn--loading');
    }

    // Populate info block
    var report = allReports.find(function (r) { return r.id === id; });
    var officer = EcoAPI.getOfficer() || { name: 'Officer', id: 'PMC-7041' };

    if (report) {
      el('modalReportInfo').innerHTML =
        '<strong>#' + report.id + ' — ' + EcoAPI.escHtml(report.title) + '</strong><br>' +
        EcoAPI.categoryEmoji(report.category) + ' ' + EcoAPI.escHtml(report.category) +
        ' &nbsp;|&nbsp; 📍 ' + EcoAPI.escHtml(report.ward) +
        ' &nbsp;|&nbsp; 🗳 ' + report.confirmations + ' confirmations' +
        ' &nbsp;|&nbsp; Reported: ' + EcoAPI.daysAgo(report.created_at) + '<br>' +
        '<small style="color:var(--emerald-d);font-weight:600;">Resolving Official: ' + EcoAPI.escHtml(officer.name) + ' (' + EcoAPI.escHtml(officer.id) + ')</small>' +
        (report.citizen_verified === 'Disputed'
          ? '<div style="margin-top:8px;padding:8px 10px;background:#FEF2F2;border:1px solid #FECACA;border-radius:6px;color:#991B1B;font-size:11.5px;">' +
            '⚠️ <strong>Reopened by Citizen Audit:</strong> ' + EcoAPI.escHtml(report.citizen_feedback || 'Work reported not done on-site.') +
            '</div>'
          : '');

      var beforeImg = el('modalBeforeImg');
      beforeImg.style.display = '';
      beforeImg.src = report.before_image_url || '';
      beforeImg.onerror = function () { beforeImg.style.display = 'none'; };
    }

    el('resolveModalBackdrop').removeAttribute('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeResolveModal() {
    el('resolveModalBackdrop').setAttribute('hidden', '');
    document.body.style.overflow = '';
    resolveTargetId = null;
    afterFile       = null;
  }

  // ── After photo dropzone in modal ─────────────────────────────────────────
  function setupAfterDropzone() {
    var afterDropzone = el('afterDropzone');
    var afterInput    = el('afterPhotoInput');
    var afterPreview  = el('afterPreviewImg');
    var afterInner    = el('afterDropzoneInner');

    if (!afterDropzone || !afterInput) return;

    afterDropzone.addEventListener('click', function (e) {
      if (e.target === afterInput) return;
      afterInput.click();
    });
    afterDropzone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); afterInput.click(); }
    });
    afterDropzone.addEventListener('dragover', function (e) {
      e.preventDefault(); afterDropzone.classList.add('dragover');
    });
    afterDropzone.addEventListener('dragleave', function () {
      afterDropzone.classList.remove('dragover');
    });
    afterDropzone.addEventListener('drop', function (e) {
      e.preventDefault();
      afterDropzone.classList.remove('dragover');
      if (e.dataTransfer.files.length) handleAfterFile(e.dataTransfer.files[0]);
    });
    afterInput.addEventListener('change', function () {
      if (afterInput.files.length) handleAfterFile(afterInput.files[0]);
    });

    function handleAfterFile(file) {
      afterFile = file;
      var reader = new FileReader();
      reader.onload = function (ev) {
        afterPreview.src = ev.target.result;
        afterPreview.removeAttribute('hidden');
        afterInner.style.display = 'none';
      };
      reader.readAsDataURL(file);
    }
  }

  // ── Submit resolve ────────────────────────────────────────────────────────
  function setupResolveSubmit() {
    var submitBtn = el('submitResolveBtn');
    if (!submitBtn) return;

    submitBtn.addEventListener('click', function () {
      if (!EcoAPI.isAuthorityAuthenticated()) {
        EcoAPI.showToast('Authority session required. Please sign in.', 'error');
        closeResolveModal();
        updateAuthUI();
        return;
      }

      if (!afterFile) {
        EcoAPI.showToast('Please upload an "After" cleanup photo.', 'warning'); return;
      }
      if (!resolveTargetId) return;

      var fd = new FormData();
      fd.append('after_image', afterFile);
      fd.append('resolution_notes', el('resolutionNotes').value || '');

      submitBtn.classList.add('btn--loading');
      submitBtn.disabled = true;
      el('modalFeedback').setAttribute('hidden', '');

      EcoAPI.resolveReport(resolveTargetId, fd)
        .then(function () {
          submitBtn.classList.remove('btn--loading');
          submitBtn.disabled = false;
          EcoAPI.showToast('Issue marked Resolved and audited with Officer ID!', 'success');
          closeResolveModal();
          loadReports();
          if (global.EcoMap) global.EcoMap.reload();
        })
        .catch(function (err) {
          submitBtn.classList.remove('btn--loading');
          submitBtn.disabled = false;
          var fb = el('modalFeedback');
          fb.className = 'form-feedback form-feedback--error';
          fb.textContent = '❌ ' + (err.message || 'Failed to resolve. Unauthorized or invalid session.');
          fb.removeAttribute('hidden');
          if (err.message && err.message.toLowerCase().includes('unauthorized')) {
            setTimeout(function () {
              closeResolveModal();
              updateAuthUI();
            }, 1500);
          }
        });
    });
  }

  // ── Sortable column headers ───────────────────────────────────────────────
  function setupSortableHeaders() {
    document.querySelectorAll('.triage-table th.sortable').forEach(function (th) {
      th.addEventListener('click', function () {
        sortReports(th.dataset.col);
      });
    });
  }

  // ── Initialise ───────────────────────────────────────────────────────────
  function init() {
    if (initialized) return;
    initialized = true;

    setupAuthForms();
    updateAuthUI();

    if (el('adminRefresh')) el('adminRefresh').addEventListener('click', loadReports);
    if (el('adminStatusFilter')) el('adminStatusFilter').addEventListener('change', applyStatusFilter);

    // Modal open/close
    if (el('closeResolveModal')) el('closeResolveModal').addEventListener('click', closeResolveModal);
    if (el('cancelResolveModal')) el('cancelResolveModal').addEventListener('click', closeResolveModal);
    if (el('resolveModalBackdrop')) {
      el('resolveModalBackdrop').addEventListener('click', function (e) {
        if (e.target === el('resolveModalBackdrop')) closeResolveModal();
      });
    }

    // ESC key
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && el('resolveModalBackdrop') && !el('resolveModalBackdrop').hasAttribute('hidden')) {
        closeResolveModal();
      }
    });

    setupAfterDropzone();
    setupResolveSubmit();
    setupSortableHeaders();
  }

  // ── Activate on view switch & page load ─────────────────────────────────
  document.addEventListener('viewActivated', function (e) {
    if (e.detail === 'admin') {
      init();
      updateAuthUI();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      init();
    });
  } else {
    init();
  }

}(window));
