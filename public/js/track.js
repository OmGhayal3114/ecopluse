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

          return (
            '<div class="track-step ' + stepCls + '">' +
              '<div class="track-step__marker">' + icon + '</div>' +
              '<div class="track-step__content">' +
                '<div class="track-step__header">' +
                  '<span class="track-step__title">' + EcoAPI.escHtml(step.title) + '</span>' +
                  '<span class="track-step__time">' + timeStr + '</span>' +
                '</div>' +
                '<p class="track-step__desc">' + EcoAPI.escHtml(step.description) + '</p>' +
              '</div>' +
            '</div>'
          );
        }).join('') +
      '</div>'
    );
  }

  function renderTicketDetails(data, timeline) {
    var container = el('ticketResultContainer');
    if (!container) return;

    var statusCls = data.status === 'Resolved' ? 'resolved' : (data.status === 'In Progress' ? 'inprogress' : 'reported');
    var emoji = EcoAPI.categoryEmoji(data.category);
    var aqi = EcoAPI.aqiLabel(data.aqi_reading);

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

    // Resolution notes
    var resolutionHtml = '';
    if (data.resolution_notes) {
      resolutionHtml =
        '<div class="track-resolution-box">' +
          '<div class="track-resolution-box__title">🛡️ Official Resolution & Municipal Audit Sign-Off</div>' +
          '<div class="track-resolution-box__body">' + EcoAPI.escHtml(data.resolution_notes) + '</div>' +
          (data.resolved_at ? '<div class="track-resolution-box__time">Verified on: ' + EcoAPI.formatDate(data.resolved_at) + '</div>' : '') +
        '</div>';
    }

    container.innerHTML =
      '<div class="ticket-card">' +
        // Card Header
        '<div class="ticket-card__header">' +
          '<div>' +
            '<div class="ticket-card__badge-row">' +
              '<span class="ticket-badge ticket-badge--' + statusCls + '">' + EcoAPI.escHtml(data.status) + '</span>' +
              (data.exif_verified ? '<span class="ticket-badge ticket-badge--exif">📷 EXIF Verified</span>' : '') +
              (data.aqi_reading !== null ? '<span class="ticket-badge ticket-badge--aqi">AQI ' + data.aqi_reading + ' (' + aqi.text + ')</span>' : '') +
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

        // Details grid (District, Taluka, Village, Citizen)
        '<div class="ticket-card__section">' +
          '<h3 class="ticket-card__section-title">Administrative & Jurisdiction Details</h3>' +
          '<div class="ticket-info-grid">' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">District</span>' +
              '<span class="ticket-info-val">' + EcoAPI.escHtml(data.district || 'Pune') + '</span>' +
            '</div>' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">Taluka</span>' +
              '<span class="ticket-info-val">' + EcoAPI.escHtml(data.taluka || data.ward) + '</span>' +
            '</div>' +
            '<div class="ticket-info-item">' +
              '<span class="ticket-info-label">Village / Ward</span>' +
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

      '</div>';

    container.removeAttribute('hidden');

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
  }

  function trackSearch(query) {
    if (!query) return;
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
        if (searchBtn) {
          searchBtn.classList.remove('btn--loading');
          searchBtn.disabled = false;
        }
        renderTicketDetails(res.data, res.timeline);
      })
      .catch(function (err) {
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
        if (q) trackSearch(q);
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
    if (initialized) return;
    initialized = true;
    setupTrackForm();
  }

  // Hook for external call (e.g. from report submission success)
  global.EcoTrack = {
    loadTicket: function (ticketNo) {
      init();
      var input = el('trackQueryInput');
      if (input) input.value = ticketNo;
      trackSearch(ticketNo);
    }
  };

  document.addEventListener('viewActivated', function (e) {
    if (e.detail === 'track') {
      init();
    }
  });

}(window));
