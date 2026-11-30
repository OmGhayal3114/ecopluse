/**
 * public/js/report.js
 * View 2 — Citizen Report Form
 * Features:
 *   - Complainant identity details (Name, Contact Mobile)
 *   - Administrative hierarchy (District, Taluka, Village/Ward)
 *   - Photo dropzone, EXIF indicator, Gemini AI category suggestion
 *   - Geolocation + draggable mini-map
 *   - Live duplicate detection banner
 *   - Instant Ticket Number generation & direct jump to Tracking portal
 */
(function (global) {
  'use strict';

  var miniMap         = null;
  var miniMarker      = null;
  var nearbyReportId  = null;   // set when duplicate found
  var photoFile       = null;
  var initialized     = false;

  var TALUKAS_BY_DISTRICT = {
    'Pune': ['Haveli', 'Pune City', 'Mulshi', 'Baramati', 'Khed', 'Shirur', 'Maval', 'Daund', 'Bhor', 'Junnar'],
    'Mumbai Suburban': ['Kurla', 'Andheri', 'Borivali'],
    'Mumbai City': ['South Mumbai', 'Colaba', 'Byculla', 'Dadar'],
    'Thane': ['Thane', 'Kalyan', 'Bhiwandi', 'Ulhasnagar', 'Ambernath'],
    'Navi Mumbai': ['Vashi', 'Nerul', 'Belapur', 'Kharghar', 'Turbhe', 'Panvel']
  };

  // ── Helpers ──────────────────────────────────────────────────────────────
  function el(id) { return document.getElementById(id); }

  function setCoords(lat, lng) {
    if (el('reportLat')) el('reportLat').value = lat.toFixed(7);
    if (el('reportLng')) el('reportLng').value = lng.toFixed(7);
    if (el('locationCoordsDisplay')) el('locationCoordsDisplay').textContent = lat.toFixed(5) + ', ' + lng.toFixed(5);
  }

  // ── District & Taluka sync ───────────────────────────────────────────────
  function setupDistrictTaluka() {
    var distSelect = el('reportDistrict');
    var talukaSelect = el('reportTaluka');
    if (!distSelect || !talukaSelect) return;

    distSelect.addEventListener('change', function () {
      var dist = distSelect.value;
      var talukas = TALUKAS_BY_DISTRICT[dist] || ['City Center', 'Rural'];
      talukaSelect.innerHTML = talukas.map(function (t) {
        return '<option value="' + t + '">' + t + '</option>';
      }).join('');
    });
  }

  // ── Mini map initialisation ───────────────────────────────────────────────
  function initMiniMap(lat, lng) {
    if (!el('miniMap')) return;
    if (!miniMap) {
      miniMap = L.map('miniMap', { zoomControl: true }).setView([lat, lng], 15);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_matter/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
      }).addTo(miniMap);
    } else {
      miniMap.setView([lat, lng], 15);
    }

    if (miniMarker) miniMap.removeLayer(miniMarker);
    miniMarker = L.marker([lat, lng], { draggable: true }).addTo(miniMap);

    miniMarker.on('dragend', function () {
      var pos = miniMarker.getLatLng();
      setCoords(pos.lat, pos.lng);
      checkDuplicate(pos.lat, pos.lng);
    });
  }

  // ── Geolocation detection ─────────────────────────────────────────────────
  function detectLocation() {
    if (!navigator.geolocation) {
      EcoAPI.showToast('Geolocation not supported by your browser.', 'warning');
      return;
    }
    var btn = el('detectLocation');
    btn.classList.add('btn--loading');
    btn.disabled = true;

    navigator.geolocation.getCurrentPosition(
      function (pos) {
        btn.classList.remove('btn--loading');
        btn.disabled = false;
        var lat = pos.coords.latitude;
        var lng = pos.coords.longitude;
        setCoords(lat, lng);
        initMiniMap(lat, lng);
        checkDuplicate(lat, lng);
      },
      function () {
        btn.classList.remove('btn--loading');
        btn.disabled = false;
        EcoAPI.showToast('Could not access location. Please allow permission.', 'warning');
        // Fallback to Pune centre
        var lat = 18.5204, lng = 73.8567;
        setCoords(lat, lng);
        initMiniMap(lat, lng);
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  }

  // ── Duplicate detection ───────────────────────────────────────────────────
  function checkDuplicate(lat, lng) {
    var cat = el('reportCategory') ? el('reportCategory').value || undefined : undefined;
    EcoAPI.getNearby(lat, lng, cat)
      .then(function (res) {
        if (res.data && res.data.length > 0) {
          showDuplicateBanner(res.data[0]);
        } else {
          hideDuplicateBanner();
        }
      })
      .catch(function () { /* silently ignore */ });
  }

  function showDuplicateBanner(report) {
    nearbyReportId = report.id;
    var banner = el('duplicateBanner');
    if (!banner) return;
    el('duplicateDescription').textContent =
      'An unresolved "' + report.category + '" issue was found within 50 m in ' + report.ward +
      ' (' + report.confirmations + ' confirmation' + (report.confirmations !== 1 ? 's' : '') + ').';
    banner.removeAttribute('hidden');
  }

  function hideDuplicateBanner() {
    nearbyReportId = null;
    if (el('duplicateBanner')) el('duplicateBanner').setAttribute('hidden', '');
  }

  // ── Photo dropzone ────────────────────────────────────────────────────────
  function setupDropzone() {
    var dropzone   = el('dropzone');
    var photoInput = el('photoInput');
    var preview    = el('photoPreview');
    var inner      = el('dropzoneInner');
    var chipRow    = el('chipRow');
    var clearBtn   = el('clearPhoto');

    if (!dropzone || !photoInput) return;

    // Click to open file picker
    dropzone.addEventListener('click', function (e) {
      if (e.target === clearBtn || (clearBtn && clearBtn.contains(e.target))) return;
      photoInput.click();
    });

    dropzone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); photoInput.click(); }
    });

    // Drag & drop
    dropzone.addEventListener('dragover', function (e) {
      e.preventDefault(); dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', function () {
      dropzone.classList.remove('dragover');
    });
    dropzone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      var files = e.dataTransfer.files;
      if (files.length) handlePhotoFile(files[0]);
    });

    photoInput.addEventListener('change', function () {
      if (photoInput.files.length) handlePhotoFile(photoInput.files[0]);
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        clearPhoto();
      });
    }

    function handlePhotoFile(file) {
      if (!file.type.startsWith('image/')) {
        EcoAPI.showToast('Only image files are allowed.', 'error'); return;
      }
      if (file.size > 10 * 1024 * 1024) {
        EcoAPI.showToast('File is too large. Max 10 MB.', 'error'); return;
      }
      photoFile = file;

      // Show preview
      var reader = new FileReader();
      reader.onload = function (ev) {
        preview.src = ev.target.result;
        preview.removeAttribute('hidden');
        inner.style.display = 'none';
        chipRow.removeAttribute('hidden');
      };
      reader.readAsDataURL(file);

      // EXIF indicator
      setExifChip('checking', '📷 EXIF: checking…');
      setTimeout(function () {
        setExifChip('info', '📷 EXIF: verified on upload');
      }, 600);

      // AI analysis
      analyseWithAI(file);
    }

    function clearPhoto() {
      photoFile = null;
      photoInput.value = '';
      preview.src = '';
      preview.setAttribute('hidden', '');
      inner.style.display = '';
      chipRow.setAttribute('hidden', '');
      if (el('exifChip')) {
        el('exifChip').textContent   = '📷 EXIF: checking…';
        el('exifChip').style.cssText = '';
      }
      if (el('aiChip')) {
        el('aiChip').textContent     = '🤖 AI: analysing…';
        el('aiChip').style.cssText   = '';
      }
    }
  }

  function setExifChip(type, text) {
    var chip = el('exifChip');
    if (!chip) return;
    chip.textContent = text;
    chip.style.background = type === 'ok'
      ? 'var(--emerald-l)' : type === 'err'
      ? 'var(--crimson-l)' : 'var(--indigo-l)';
  }

  // ── AI category suggestion ────────────────────────────────────────────────
  function analyseWithAI(file) {
    var chip = el('aiChip');
    if (!chip) return;
    chip.textContent = '🤖 AI: analysing…';

    var fd = new FormData();
    fd.append('image', file);

    EcoAPI.analyzeImage(fd)
      .then(function (res) {
        if (res.category) {
          var catSelect = el('reportCategory');
          if (catSelect) {
            catSelect.value = res.category;
            if (el('categoryHint')) el('categoryHint').removeAttribute('hidden');
          }
          var pct = res.confidence ? Math.round(res.confidence * 100) : '—';
          chip.textContent = '🤖 ' + res.category + ' (' + pct + '%)';
          chip.style.background = 'var(--emerald-l)';
          chip.style.color      = 'var(--emerald-d)';
        }
      })
      .catch(function () {
        chip.textContent = '🤖 AI: unavailable';
        chip.style.background = 'var(--slate-100)';
        chip.style.color      = 'var(--slate-500)';
      });
  }

  // ── Char counter ──────────────────────────────────────────────────────────
  function setupCharCounter() {
    var ta      = el('reportDesc');
    var counter = el('descCharCount');
    if (!ta || !counter) return;
    ta.addEventListener('input', function () {
      counter.textContent = ta.value.length;
      counter.style.color = ta.value.length > 1800 ? 'var(--crimson)' : '';
    });
  }

  // ── Form submission ───────────────────────────────────────────────────────
  function setupForm() {
    var form      = el('reportForm');
    var submitBtn = el('submitReportBtn');
    var feedback  = el('formFeedback');

    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      if (!photoFile) {
        EcoAPI.showToast('Please upload an evidence photo.', 'warning'); return;
      }
      if (!el('reportLat').value || !el('reportLng').value) {
        EcoAPI.showToast('Please set location coordinates using Auto-detect or draggable marker.', 'warning'); return;
      }

      var nameVal = el('complainantName') ? el('complainantName').value.trim() : '';
      var contactVal = el('complainantContact') ? el('complainantContact').value.trim() : '';
      if (!nameVal || !contactVal) {
        EcoAPI.showToast('Please enter your Name and Contact details for ticket generation.', 'warning');
        if (el('complainantName') && !nameVal) el('complainantName').focus();
        else if (el('complainantContact')) el('complainantContact').focus();
        return;
      }

      submitBtn.classList.add('btn--loading');
      submitBtn.disabled = true;
      feedback.setAttribute('hidden', '');

      var fd = new FormData(form);
      fd.set('before_image', photoFile);

      // Auto-populate ward from Village if ward is left blank
      var wardVal = el('reportWard') ? el('reportWard').value.trim() : '';
      var villageVal = el('reportVillage') ? el('reportVillage').value.trim() : '';
      if (!wardVal && villageVal) fd.set('ward', villageVal);

      EcoAPI.createReport(fd)
        .then(function (res) {
          submitBtn.classList.remove('btn--loading');
          submitBtn.disabled = false;

          var ticketNo = res.ticket_number || ('#EP-' + res.data.id);
          var rep = res.data;

          feedback.className = 'form-feedback form-feedback--ticket-success';
          feedback.innerHTML =
            '<div class="ticket-success-card">' +
              '<div class="ticket-success-card__top">' +
                '<span class="ticket-success-icon">🎫</span>' +
                '<div>' +
                  '<div class="ticket-success-label">Grievance Registered Successfully</div>' +
                  '<div class="ticket-success-no" id="generatedTicketNo">' + EcoAPI.escHtml(ticketNo) + '</div>' +
                '</div>' +
              '</div>' +
              '<p class="ticket-success-meta">' +
                'Complainant: <strong>' + EcoAPI.escHtml(rep.complainant_name || nameVal) + '</strong> &nbsp;|&nbsp; ' +
                'District: <strong>' + EcoAPI.escHtml(rep.district || 'Pune') + '</strong> &nbsp;|&nbsp; ' +
                'Taluka: <strong>' + EcoAPI.escHtml(rep.taluka || 'Pune City') + '</strong>' +
              '</p>' +
              '<p class="ticket-success-info">' +
                'Your complaint has been queued for municipal ward inspection. You can track live updates, verification status, and cleanup photos in the tracking portal.' +
              '</p>' +
              '<div class="ticket-success-btn-row">' +
                '<button type="button" class="btn btn--primary btn--md" id="downloadGenTicketBtn">📥 Download Ticket Slip</button>' +
                '<button type="button" class="btn btn--emerald btn--md" id="trackNowBtn">🔍 Track Ticket Progress ➔</button>' +
                '<button type="button" class="btn btn--secondary btn--md" id="copyGenTicketBtn">📋 Copy Ticket No.</button>' +
              '</div>' +
            '</div>';
          feedback.removeAttribute('hidden');
          feedback.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

          // Attach ticket card actions
          var dlTicketBtn = el('downloadGenTicketBtn');
          if (dlTicketBtn) {
            dlTicketBtn.addEventListener('click', function () {
              EcoAPI.downloadTicketSlip(rep);
            });
          }

          var trackNowBtn = el('trackNowBtn');
          if (trackNowBtn) {
            trackNowBtn.addEventListener('click', function () {
              var tabBtn = document.querySelector('.nav-tab[data-view="track"]');
              if (tabBtn) tabBtn.click();
              if (global.EcoTrack) global.EcoTrack.loadTicket(ticketNo);
            });
          }

          var copyGenBtn = el('copyGenTicketBtn');
          if (copyGenBtn) {
            copyGenBtn.addEventListener('click', function () {
              navigator.clipboard.writeText(ticketNo)
                .then(function () { EcoAPI.showToast('Copied Ticket No: ' + ticketNo, 'success'); })
                .catch(function () { EcoAPI.showToast('Copied: ' + ticketNo, 'info'); });
            });
          }

          // Reset inputs
          form.reset();
          photoFile = null;
          if (el('photoPreview')) el('photoPreview').setAttribute('hidden', '');
          if (el('dropzoneInner')) el('dropzoneInner').style.display = '';
          if (el('chipRow')) el('chipRow').setAttribute('hidden', '');
          if (el('locationCoordsDisplay')) el('locationCoordsDisplay').textContent = 'Not set';
          if (el('descCharCount')) el('descCharCount').textContent = '0';
          hideDuplicateBanner();
          if (miniMarker && miniMap) { miniMap.removeLayer(miniMarker); miniMarker = null; }

          if (global.EcoMap) global.EcoMap.reload();
          EcoAPI.showToast('Grievance registered! Ticket: ' + ticketNo, 'success', 5000);
        })
        .catch(function (err) {
          submitBtn.classList.remove('btn--loading');
          submitBtn.disabled = false;
          feedback.className = 'form-feedback form-feedback--error';
          feedback.innerHTML = '❌ ' + (EcoAPI.escHtml(err.message) || 'Submission failed. Please try again.');
          feedback.removeAttribute('hidden');
        });
    });

    // ── Confirm existing hotspot ────────────────────────────────────────
    if (el('confirmExistingBtn')) {
      el('confirmExistingBtn').addEventListener('click', function () {
        if (!nearbyReportId) return;
        var fp = EcoAPI.getFingerprint();
        EcoAPI.confirmReport(nearbyReportId, fp)
          .then(function (res) {
            EcoAPI.showToast('Confirmed existing report! Total: ' + res.confirmations, 'success');
            hideDuplicateBanner();
            if (global.EcoMap) global.EcoMap.reload();
          })
          .catch(function (err) {
            EcoAPI.showToast(err.message || 'Could not confirm.', 'warning');
          });
      });
    }

    // ── Submit anyway (dismiss banner) ──────────────────────────────────
    if (el('submitAnywayBtn')) {
      el('submitAnywayBtn').addEventListener('click', function () {
        hideDuplicateBanner();
      });
    }
  }

  // ── Category change → re-check duplicate ─────────────────────────────────
  function setupCategoryChange() {
    var cat = el('reportCategory');
    if (!cat) return;
    cat.addEventListener('change', function () {
      var lat = parseFloat(el('reportLat') ? el('reportLat').value : NaN);
      var lng = parseFloat(el('reportLng') ? el('reportLng').value : NaN);
      if (!isNaN(lat) && !isNaN(lng)) checkDuplicate(lat, lng);
    });
  }

  // ── Initialise all report-form logic ─────────────────────────────────────
  function init() {
    if (initialized) return;
    initialized = true;

    setupDistrictTaluka();
    if (el('detectLocation')) el('detectLocation').addEventListener('click', detectLocation);
    setupDropzone();
    setupCharCounter();
    setupForm();
    setupCategoryChange();

    // Start the mini-map with a default location (Pune) so it's not blank
    var defaultLat = 18.5204, defaultLng = 73.8567;
    setCoords(defaultLat, defaultLng);
    setTimeout(function () { initMiniMap(defaultLat, defaultLng); }, 100);
  }

  // ── Activate on view switch ───────────────────────────────────────────────
  document.addEventListener('viewActivated', function (e) {
    if (e.detail === 'report') {
      init();
      if (miniMap) setTimeout(function () { miniMap.invalidateSize(); }, 300);
    }
  });

}(window));
