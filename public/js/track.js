/**
 * public/js/track.js
 * View — Citizen Grievance Ticket Tracker
 * Features:
 *   - Search by Ticket Number, numeric Report ID, or Citizen Phone
 *   - Visual 4-stage civic progress stepper
 *   - Administrative hierarchy card (District, Taluka, Village/Ward)
 *   - Live Before/After photo comparison & verified officer sign-off
 *   - Quick-share and escalation notice generation
 */
(function (global) {
  'use strict';

  var initialized = false;

  function el(id) { return document.getElementById(id); }

  function renderTimeline(timeline, currentStatus) {
    if (!Array.isArray(timeline) || !timeline.length) return '';

    return (
      '<div class="track-timeline">' +
        timeline.map(function (step) {
          var stepCls = step.completed ? 'step--done' : (step.current ? 'step--active' : 'step--pending');
          var icon = step.completed ? '✓' : step.step;
          var timeStr = step.timestamp ? EcoAPI.formatDate(step.timestamp) : (step.completed ? 'Completed' : 'Pending');

          var officerBadgeHtml = '';
          if (step.officer_level) {
            officerBadgeHtml =
              '<div style="margin:4px 0 6px;">' +
                '<span class="officer-level-badge officer-level-badge--l' + step.officer_level + '">' +
                  EcoAPI.escHtml(step.officer_badge_text || ('Level ' + step.officer_level)) +
                '</span>' +
              '</div>';
          }

          return (
            '<div class="track-step ' + stepCls + '">' +
              '<div class="track-step__marker">' + icon + '</div>' +
              '<div class="track-step__content">' +
                '<div class="track-step__header">' +
                  '<span class="track-step__title">' + EcoAPI.escHtml(step.title) + '</span>' +
                  '<span class="track-step__time">' + timeStr + '</span>' +
                '</div>' +
                officerBadgeHtml +
                '<p class="track-step__desc">' + EcoAPI.escHtml(step.description) + '</p>' +
              '</div>' +
            '</div>'
          );
        }).join('') +
      '</div>'
    );
  }

  function renderTicketDetails(data, timeline, audits, relatedTickets) {
    var container = el('ticketResultContainer');
    if (!container) return;

    var statusCls = data.status === 'Resolved' ? 'resolved' : (data.status === 'In Progress' ? 'inprogress' : 'reported');
    var emoji = EcoAPI.categoryEmoji(data.category);
    var aqi = EcoAPI.aqiLabel(data.aqi_reading);

    var relatedHtml = '';
    if (relatedTickets && relatedTickets.length > 1) {
      relatedHtml =
        '<div style="background:var(--slate-50);border:1px solid var(--slate-200);border-radius:8px;padding:10px 14px;margin-bottom:14px;">' +
          '<div style="font-size:12px;font-weight:700;color:var(--slate-700);margin-bottom:6px;">📋 Multiple grievances found for this query (' + relatedTickets.length + '):</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            relatedTickets.map(function (rt) {
              var isCurrent = rt.ticket_number === data.ticket_number;
              return '<button type="button" class="track-chip-sample track-related-chip" data-ticket="' + EcoAPI.escHtml(rt.ticket_number) + '" style="' + (isCurrent ? 'background:var(--emerald);color:#fff;border-color:var(--emerald);font-weight:700;' : '') + '">' +
                EcoAPI.escHtml(rt.ticket_number) + ' (' + EcoAPI.escHtml(rt.status) + ')' +
              '</button>';
            }).join('') +
          '</div>' +
        '</div>';
    }

    // Mask phone number for civic privacy e.g. +91 98*****410
    var contact = data.complainant_contact ? String(data.complainant_contact) : '';
    var maskedContact = contact.length > 5
      ? contact.slice(0, 5) + '*****' + contact.slice(-3)
      : (contact || 'Not provided');

    // Photo section
    var photosHtml = '';
    if (data.status === 'Resolved' && data.after_image_url) {
      photosHtml =
        '<div class="track-photos-grid">' +
          '<div class="track-photo-card">' +
            '<span class="track-photo-card__label">Original Evidence (Before)</span>' +
            '<img class="track-photo-img" src="' + EcoAPI.escHtml(data.before_image_url) + '" alt="Before photo" />' +
          '</div>' +
          '<div class="track-photo-card track-photo-card--verified">' +
            '<span class="track-photo-card__label">Municipal Resolution (After)</span>' +
            '<img class="track-photo-img" src="' + EcoAPI.escHtml(data.after_image_url) + '" alt="After photo" />' +
          '</div>' +
        '</div>';
    } else if (data.before_image_url) {
      photosHtml =
        '<div class="track-photos-single">' +
          '<span class="track-photo-card__label">Uploaded Evidence Photo</span>' +
          '<img class="track-photo-img" src="' + EcoAPI.escHtml(data.before_image_url) + '" alt="Before photo" />' +
        '</div>';
    }

    // Official Level-Wise Resolution & Audit Trail
    var resolutionHtml = '';
    var hasAudits = (audits && (audits.dispatchOfficer || audits.resolveOfficer || (audits.customNotes && audits.customNotes.length))) || data.resolution_notes;

    if (hasAudits) {
      var auditCardsHtml = '';

      if (audits && audits.dispatchOfficer) {
        var dLvl = audits.dispatchOfficer.level || 1;
        auditCardsHtml +=
          '<div class="track-audit-level-card">' +
            '<div class="track-audit-level-card__header">' +
              '<span class="officer-level-badge officer-level-badge--l' + dLvl + '">' + EcoAPI.escHtml(audits.dispatchOfficer.level_name) + '</span>' +
              '<span class="track-audit-level-card__tag">🚚 Field Squad Dispatched</span>' +
            '</div>' +
            '<div class="track-audit-level-card__name">' + EcoAPI.escHtml(audits.dispatchOfficer.name) + ' &bull; <span style="font-weight:400;color:var(--slate-600);">' + EcoAPI.escHtml(audits.dispatchOfficer.designation) + '</span></div>' +
            '<div class="track-audit-level-card__body">Field mitigation squad mobilized for site inspection and containment in ' + EcoAPI.escHtml(data.ward || data.village) + '.</div>' +
          '</div>';
      }

      if (audits && audits.resolveOfficer) {
        var rLvl = audits.resolveOfficer.level || 3;
        auditCardsHtml +=
          '<div class="track-audit-level-card track-audit-level-card--resolved">' +
            '<div class="track-audit-level-card__header">' +
              '<span class="officer-level-badge officer-level-badge--l' + rLvl + '">' + EcoAPI.escHtml(audits.resolveOfficer.level_name) + '</span>' +
              '<span class="track-audit-level-card__tag">🛡️ Certified Resolution Audit</span>' +
            '</div>' +
            '<div class="track-audit-level-card__name">' + EcoAPI.escHtml(audits.resolveOfficer.name) + ' &bull; <span style="font-weight:400;color:var(--slate-600);">' + EcoAPI.escHtml(audits.resolveOfficer.designation) + '</span></div>' +
            (data.resolved_at ? '<div class="track-audit-level-card__time">Verified & Signed Off: ' + EcoAPI.formatDate(data.resolved_at) + '</div>' : '') +
          '</div>';
      }

      if (audits && audits.customNotes && audits.customNotes.length) {
        auditCardsHtml +=
          '<div class="track-resolution-box__body" style="margin-top:10px;padding:10px 12px;background:#FFF;border-radius:6px;border:1px solid var(--slate-200);">' +
            '<strong>Official Remarks:</strong><br>' +
            audits.customNotes.map(function(n) { return EcoAPI.escHtml(n); }).join('<br>') +
          '</div>';
      } else if (!audits && data.resolution_notes) {
        auditCardsHtml +=
          '<div class="track-resolution-box__body">' + EcoAPI.escHtml(data.resolution_notes) + '</div>';
      }

      resolutionHtml =
        '<div class="track-resolution-box">' +
          '<div class="track-resolution-box__title">🛡️ Official Level-Wise Action & Municipal Audit Trail</div>' +
          auditCardsHtml +
          (data.resolved_at && (!audits || !audits.resolveOfficer) ? '<div class="track-resolution-box__time">Verified on: ' + EcoAPI.formatDate(data.resolved_at) + '</div>' : '') +
        '</div>';
    }

    // ── Citizen Ground-Truth Verification ────────────────────────────────────
    var citizenAuditHtml = '';
    if (data.status === 'Resolved' || data.citizen_verified === 'Disputed' || data.citizen_verified === 'Confirmed') {
      if (data.citizen_verified === 'Confirmed') {
        citizenAuditHtml =
          '<div class="citizen-audit-card citizen-audit-card--confirmed">' +
            '<div class="citizen-audit-status">✅ <strong>Citizen Ground Audit: Confirmed Completed</strong></div>' +
            '<p class="citizen-audit-text">' + EcoAPI.escHtml(data.citizen_feedback || 'Residents confirmed that the area was cleaned and problem was resolved on ground.') + '</p>' +
          '</div>';
      } else if (data.citizen_verified === 'Disputed') {
        citizenAuditHtml =
          '<div class="citizen-audit-card citizen-audit-card--disputed">' +
            '<div class="citizen-audit-status">⚠️ <strong>Citizen Ground Audit: Work Reported NOT Done</strong></div>' +
            '<p class="citizen-audit-text"><strong>Citizen Contest Remarks:</strong> ' + EcoAPI.escHtml(data.citizen_feedback || 'Work was not completed on-site.') + '</p>' +
            '<div class="citizen-audit-notice">🚨 This grievance has been reopened and queued for mandatory municipal re-inspection! (Reopen count: ' + (data.reopen_count || 1) + ')</div>' +
          '</div>';
      } else {
        citizenAuditHtml =
          '<div class="citizen-audit-card" id="citizenAuditBox">' +
            '<div class="citizen-audit-card__header">' +
              '<span class="citizen-audit-icon">🗳️</span>' +
              '<div>' +
                '<div class="citizen-audit-title">Citizen Ground-Truth Verification</div>' +
                '<div class="citizen-audit-subtitle">Municipal authority has reported this grievance as resolved. Has the work actually been completed on ground?</div>' +
              '</div>' +
            '</div>' +
            '<div class="citizen-audit-actions" id="auditActionBtns">' +
              '<button type="button" class="btn btn--emerald btn--md" id="btnConfirmWorkDone">👍 Yes, Work is Done & Cleaned</button>' +
              '<button type="button" class="btn btn--crimson btn--md" id="btnDisputeWorkNotDone">👎 No, Work Not Done (Dispute / Reopen)</button>' +
            '</div>' +
            '<div id="disputeFormBox" hidden style="margin-top:14px;">' +
              '<label class="form-label required" style="font-size:12px;font-weight:700;">Please describe what is still not resolved:</label>' +
              '<textarea class="form-textarea" id="disputeReasonInput" rows="2" placeholder="e.g. Garbage was left behind, burning resumed, dust is still blowing..."></textarea>' +
              '<div style="display:flex;gap:8px;margin-top:8px;">' +
                '<button type="button" class="btn btn--crimson btn--sm" id="btnSubmitDispute">Submit Contest & Reopen Ticket</button>' +
                '<button type="button" class="btn btn--ghost btn--sm" id="btnCancelDispute">Cancel</button>' +
              '</div>' +
            '</div>' +
          '</div>';
      }
    }

    container.innerHTML =
      relatedHtml +
      '<div class="ticket-card">' +
        // Card Header
        '<div class="ticket-card__header">' +
          '<div>' +
            '<div class="ticket-card__badge-row">' +
              '<span class="ticket-badge ticket-badge--' + statusCls + '">' + EcoAPI.escHtml(data.status) + '</span>' +
              (data.exif_verified ? '<span class="ticket-badge ticket-badge--exif">📷 EXIF Verified</span>' : '') +
              (data.aqi_reading !== null && data.aqi_reading !== undefined ? '<span class="ticket-badge ticket-badge--aqi">AQI ' + data.aqi_reading + ' (' + aqi.text + ')</span>' : '') +
              '<span class="ticket-badge ticket-badge--conf">🗳️ ' + (data.confirmations || 1) + ' Confirmations</span>' +
            '</div>' +
            '<h2 class="ticket-card__ticket-no">' + EcoAPI.escHtml(data.ticket_number || ('#EP-' + data.id)) + '</h2>' +
            '<div class="ticket-card__title">' + emoji + ' ' + EcoAPI.escHtml(data.title) + '</div>' +
          '</div>' +
          '<div class="ticket-card__actions">' +
            '<button class="btn btn--primary btn--sm" id="trackDownloadSlipBtn">📥 Download Slip</button>' +
            '<button class="btn btn--secondary btn--sm" id="trackCopyNoticeBtn">📋 Copy Notice</button>' +
            '<button class="btn btn--emerald btn--sm" id="trackShareWhatsappBtn">💬 WhatsApp</button>' +
          '</div>' +
        '</div>' +

        // Stepper Timeline
        '<div class="ticket-card__section">' +
          '<h3 class="ticket-card__section-title">Grievance Resolution Progress</h3>' +
          renderTimeline(timeline, data.status) +
        '</div>' +

        // Details grid (State, District, Taluka, Village, Citizen)
        '<div class="ticket-card__section">' +
          '<h3 class="ticket-card__section-title">Administrative & Jurisdiction Details</h3>' +
          '<div class="ticket-info-grid">' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">State / UT</span>' +
              '<span class="ticket-info-val">' + EcoAPI.escHtml(data.state || 'Maharashtra') + '</span>' +
            '</div>' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">District</span>' +
              '<span class="ticket-info-val">' + EcoAPI.escHtml(data.district || 'Pune') + '</span>' +
            '</div>' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">Taluka / Zone</span>' +
              '<span class="ticket-info-val">' + EcoAPI.escHtml(data.taluka || data.ward) + '</span>' +
            '</div>' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">Village / Locality</span>' +
              '<span class="ticket-info-val">' + EcoAPI.escHtml(data.village || data.ward) + '</span>' +
            '</div>' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">Category</span>' +
              '<span class="ticket-info-val">' + emoji + ' ' + EcoAPI.escHtml(data.category) + '</span>' +
            '</div>' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">Complainant</span>' +
              '<span class="ticket-info-val">' + EcoAPI.escHtml(data.complainant_name || 'Anonymous Citizen') + '</span>' +
            '</div>' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">Registered Contact</span>' +
              '<span class="ticket-info-val">' + EcoAPI.escHtml(maskedContact) + '</span>' +
            '</div>' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">Registered On</span>' +
              '<span class="ticket-info-val">' + EcoAPI.formatDate(data.created_at) + '</span>' +
            '</div>' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">GPS Coordinates</span>' +
              '<span class="ticket-info-val" style="font-family:var(--font-mono);">' + Number(data.latitude).toFixed(5) + ', ' + Number(data.longitude).toFixed(5) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +

        // Description
        '<div class="ticket-card__section">' +
          '<h3 class="ticket-card__section-title">Grievance Description</h3>' +
          '<div class="ticket-desc-box">' + EcoAPI.escHtml(data.description) + '</div>' +
        '</div>' +

        // Photos & Resolution
        photosHtml +
        resolutionHtml +
        citizenAuditHtml +

      '</div>';

    container.removeAttribute('hidden');

    // Attach related ticket chip handlers
    container.querySelectorAll('.track-related-chip').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tkt = btn.getAttribute('data-ticket');
        var inp = el('trackQueryInput');
        if (inp) inp.value = tkt;
        trackSearch(tkt);
      });
    });

    // Attach button handlers
    var dlSlipBtn = el('trackDownloadSlipBtn');
    if (dlSlipBtn) {
      dlSlipBtn.addEventListener('click', function () {
        EcoAPI.downloadTicketSlip(data);
      });
    }

    var copyNoticeBtn = el('trackCopyNoticeBtn');
    if (copyNoticeBtn) {
      copyNoticeBtn.addEventListener('click', function () {
        var notice = [
          '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
          '📢 EcoPulse Grievance Status: ' + (data.ticket_number || '#' + data.id),
          '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
          'Status      : ' + data.status,
          'Category    : ' + data.category,
          'District    : ' + (data.district || 'Pune'),
          'Taluka      : ' + (data.taluka || data.ward),
          'Ward/Area   : ' + (data.village || data.ward),
          'Confirmations: ' + (data.confirmations || 1),
          'Reported On : ' + EcoAPI.formatDate(data.created_at),
          'Coordinates : ' + data.latitude + ', ' + data.longitude,
          'Details     : ' + data.title,
          '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
        ].join('\n');

        navigator.clipboard.writeText(notice)
          .then(function () { EcoAPI.showToast('Grievance summary copied!', 'success'); })
          .catch(function () { EcoAPI.showToast('Copied to clipboard!', 'info'); });
      });
    }

    var whatsappBtn = el('trackShareWhatsappBtn');
    if (whatsappBtn) {
      whatsappBtn.addEventListener('click', function () {
        var text = encodeURIComponent(
          '📢 EcoPulse Pollution Grievance Tracker\n' +
          'Ticket: ' + (data.ticket_number || '#' + data.id) + '\n' +
          'Status: ' + data.status + '\n' +
          'Issue: ' + data.title + ' (' + data.ward + ')\n' +
          'Track status: ' + window.location.origin
        );
        window.open('https://api.whatsapp.com/send?text=' + text, '_blank');
      });
    }

    // ── Citizen Ground Verification Handlers ─────────────────────────────────
    var btnConfirm = el('btnConfirmWorkDone');
    if (btnConfirm) {
      btnConfirm.addEventListener('click', function () {
        btnConfirm.disabled = true;
        EcoAPI.citizenVerifyReport(data.id, 'yes', 'Citizen confirmed work is completed.')
          .then(function (res) {
            EcoAPI.showToast(res.message, 'success');
            trackSearch(data.ticket_number || data.id);
          })
          .catch(function (err) {
            btnConfirm.disabled = false;
            EcoAPI.showToast(err.message || 'Could not record verification.', 'error');
          });
      });
    }

    var btnDispute = el('btnDisputeWorkNotDone');
    var disputeBox = el('disputeFormBox');
    if (btnDispute && disputeBox) {
      btnDispute.addEventListener('click', function () {
        disputeBox.removeAttribute('hidden');
        if (el('auditActionBtns')) el('auditActionBtns').style.display = 'none';
      });
    }

    var btnCancel = el('btnCancelDispute');
    if (btnCancel && disputeBox) {
      btnCancel.addEventListener('click', function () {
        disputeBox.setAttribute('hidden', '');
        if (el('auditActionBtns')) el('auditActionBtns').style.display = '';
      });
    }

    var btnSubmitDispute = el('btnSubmitDispute');
    if (btnSubmitDispute) {
      btnSubmitDispute.addEventListener('click', function () {
        var reason = el('disputeReasonInput') ? el('disputeReasonInput').value.trim() : '';
        if (!reason) {
          EcoAPI.showToast('Please state what is still not completed.', 'warning');
          return;
        }
        btnSubmitDispute.disabled = true;
        btnSubmitDispute.textContent = 'Submitting...';
        EcoAPI.citizenVerifyReport(data.id, 'no', reason)
          .then(function (res) {
            EcoAPI.showToast(res.message, 'success', 5000);
            trackSearch(data.ticket_number || data.id);
          })
          .catch(function (err) {
            btnSubmitDispute.disabled = false;
            btnSubmitDispute.textContent = 'Submit Contest & Reopen Ticket';
            EcoAPI.showToast(err.message || 'Could not submit dispute.', 'error');
          });
      });
    }
  }

  var isSearching = false;

  function renderRecentTicketChips() {
    var container = el('trackRecentTicketsRow');
    if (!container) return;
    try {
      var recents = JSON.parse(localStorage.getItem('ep_recent_tickets') || '[]');
      if (recents && recents.length > 0) {
        container.innerHTML =
          '<span class="track-samples-label" style="color:var(--emerald-d);font-weight:700;">🎫 Your Filed Grievances:</span>' +
          recents.map(function(t) {
            return '<button type="button" class="track-chip-sample track-chip-recent" data-ticket="' + EcoAPI.escHtml(t) + '">' + EcoAPI.escHtml(t) + '</button>';
          }).join('');
        container.removeAttribute('hidden');

        container.querySelectorAll('.track-chip-recent').forEach(function(btn) {
          btn.addEventListener('click', function() {
            var tkt = btn.getAttribute('data-ticket');
            var input = el('trackQueryInput');
            if (input) input.value = tkt;
            trackSearch(tkt);
          });
        });
      } else {
        container.setAttribute('hidden', '');
      }
    } catch (_e) {}
  }

  function trackSearch(query) {
    if (!query) return;
    if (isSearching) return;
    isSearching = true;

    var container = el('ticketResultContainer');
    var feedback  = el('trackFeedback');
    var searchBtn = el('trackSearchBtn');

    if (feedback) feedback.setAttribute('hidden', '');
    if (container) {
      container.removeAttribute('hidden');
      container.innerHTML = '<div class="ticket-card" style="text-align:center;padding:48px 20px;"><div class="btn--loading" style="display:inline-block;width:32px;height:32px;border-width:3px;"></div><p style="margin-top:14px;color:var(--slate-500);font-size:14px;">Fetching grievance timeline & municipal audit records…</p></div>';
    }

    if (searchBtn) {
      searchBtn.classList.add('btn--loading');
      searchBtn.disabled = true;
    }

    EcoAPI.trackTicket(query)
      .then(function (res) {
        isSearching = false;
        if (searchBtn) {
          searchBtn.classList.remove('btn--loading');
          searchBtn.disabled = false;
        }
        renderTicketDetails(res.data, res.timeline, res.audits, res.related_tickets);
      })
      .catch(function (err) {
        isSearching = false;
        if (searchBtn) {
          searchBtn.classList.remove('btn--loading');
          searchBtn.disabled = false;
        }
        if (container) container.setAttribute('hidden', '');
        if (feedback) {
          feedback.className = 'form-feedback form-feedback--error';
          feedback.textContent = '❌ ' + (err.message || 'Ticket not found.');
          feedback.removeAttribute('hidden');
        }
        EcoAPI.showToast(err.message || 'Ticket not found.', 'warning');
      });
  }

  function setupTrackForm() {
    var form  = el('trackForm');
    var input = el('trackQueryInput');

    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var q = input ? input.value.trim() : '';
        var cleanQ = q.replace(/^[#\s]+|[#\s]+$/g, '');
        if (cleanQ) trackSearch(cleanQ);
      });
    }

    // Quick sample tickets
    document.querySelectorAll('.track-chip-sample').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tkt = btn.getAttribute('data-ticket');
        if (input) input.value = tkt;
        trackSearch(tkt);
      });
    });
  }

  function init() {
    if (initialized) {
      renderRecentTicketChips();
      return;
    }
    initialized = true;
    setupTrackForm();
    renderRecentTicketChips();
  }

  // Hook for external call (e.g. from report submission success)
  global.EcoTrack = {
    loadTicket: function (ticketNo) {
      init();
      var clean = String(ticketNo || '').trim().replace(/^[#\s]+|[#\s]+$/g, '');
      var input = el('trackQueryInput');
      if (input) input.value = clean;
      trackSearch(clean);
    }
  };

  document.addEventListener('viewActivated', function (e) {
    if (e.detail === 'track') {
      init();
      renderRecentTicketChips();
    }
  });

}(window));
