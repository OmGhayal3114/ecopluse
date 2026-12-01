/**
 * public/js/map.js
 * Leaflet.js map, custom markers, heatmap, popups, sidebar logic.
 * Depends on: api.js, Leaflet 1.9, Leaflet.heat
 */
(function (global) {
  'use strict';

  var map        = null;
  var markersLayer = null;
  var heatLayer  = null;
  var allReports = [];
  var lastFilteredReports = [];
  var loadSeq    = 0;
  var mapInited  = false;

  // ── Status → colour mapping ──────────────────────────────────────────────
  var STATUS_COLOUR = {
    'Reported':   '#EF4444',
    'In Progress':'#F59E0B',
    'Resolved':   '#10B981',
  };

  // ── Build a custom divIcon marker ────────────────────────────────────────
  function buildIcon(report) {
    var status  = report.status || 'Reported';
    var colour  = STATUS_COLOUR[status] || '#64748B';
    var emoji   = EcoAPI.categoryEmoji(report.category);
    var verified = report.confirmations >= 3;
    var cls  = 'ep-marker ep-marker--' + status.replace(' ', '').toLowerCase();
    if (verified) cls += ' ep-marker--verified';
    return L.divIcon({
      className: '',
      html:
        '<div class="' + cls + '" style="background:' + colour + '">' +
          '<span class="ep-marker__inner">' + emoji + '</span>' +
        '</div>',
      iconSize:   [32, 32],
      iconAnchor: [16, 32],
      popupAnchor:[0, -34],
    });
  }

  // ── Popup HTML ───────────────────────────────────────────────────────────
  function buildPopupHTML(r) {
    var statusCls = r.status === 'Resolved' ? 'resolved' : r.status === 'In Progress' ? 'inprogress' : 'reported';
    var aqi = EcoAPI.aqiLabel(r.aqi_reading);

    // Before/After comparison when resolved
    var photoHtml = '';
    if (r.status === 'Resolved' && r.after_image_url) {
      photoHtml =
        '<div class="ep-popup__comparison">' +
          '<div class="ep-popup__comparison-slot">' +
            '<div class="ep-popup__comparison-label">Before</div>' +
            '<img class="ep-popup__comparison-img" src="' + EcoAPI.escHtml(r.before_image_url) + '" alt="Before" onerror="this.src=\'\'" />' +
          '</div>' +
          '<div class="ep-popup__comparison-slot">' +
            '<div class="ep-popup__comparison-label">After</div>' +
            '<img class="ep-popup__comparison-img" src="' + EcoAPI.escHtml(r.after_image_url) + '" alt="After" onerror="this.src=\'\'" />' +
          '</div>' +
        '</div>';
    } else if (r.before_image_url) {
      photoHtml = '<img class="ep-popup__img" src="' + EcoAPI.escHtml(r.before_image_url) + '" alt="Before photo" onerror="this.style.display=\'none\'" />';
    } else {
      photoHtml = '<div class="ep-popup__img-placeholder">' + EcoAPI.categoryEmoji(r.category) + '</div>';
    }

    var badges = '';
    badges += '<span class="ep-popup__badge badge--' + statusCls + '">' + EcoAPI.escHtml(r.status) + '</span>';
    if (r.exif_verified) badges += '<span class="ep-popup__badge badge--exif">📷 EXIF ✓</span>';
    if (r.aqi_reading !== null && r.aqi_reading !== undefined) {
      badges += '<span class="ep-popup__badge badge--aqi">AQI ' + r.aqi_reading + '</span>';
    }
    if (r.confirmations >= 3) badges += '<span class="ep-popup__badge badge--verified">🔥 ' + r.confirmations + ' Confirmed</span>';

    var desc = EcoAPI.escHtml((r.description || '').slice(0, 140) + (r.description && r.description.length > 140 ? '…' : ''));

    return (
      '<div class="ep-popup">' +
        photoHtml +
        '<div class="ep-popup__body">' +
          '<div class="ep-popup__badges">' + badges + '</div>' +
          '<div class="ep-popup__title">' + EcoAPI.escHtml(r.title) + '</div>' +
          '<div class="ep-popup__desc">' + desc + '</div>' +
          '<div class="ep-popup__meta">' +
            '📍 ' + EcoAPI.escHtml(r.ward) + ' &nbsp;•&nbsp; ' +
            EcoAPI.escHtml(r.category) + '<br>' +
            '🕐 ' + EcoAPI.daysAgo(r.created_at) + ' &nbsp;•&nbsp; ' +
            '🗳 ' + r.confirmations + ' confirmation' + (r.confirmations !== 1 ? 's' : '') +
          '</div>' +
          '<div class="ep-popup__actions">' +
            (r.status !== 'Resolved'
              ? '<button class="ep-popup__btn ep-popup__btn--confirm" data-id="' + r.id + '">+1 Confirm</button>'
              : '') +
            '<button class="ep-popup__btn ep-popup__btn--track" data-ticket="' + EcoAPI.escHtml(r.ticket_number || ('#EP-' + r.id)) + '">🔍 Track Ticket</button>' +
            '<button class="ep-popup__btn ep-popup__btn--escalate" data-id="' + r.id + '" data-escalate="true">📋 Copy Notice</button>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  // ── Popup button event binder ────────────────────────────────────────────
  function bindPopupEvents(marker, r) {
    var popup = marker.getPopup();
    var root  = popup ? popup.getElement() : document;
    if (!root) root = document;

    // Confirm button
    var confirmBtn = root.querySelector('.ep-popup__btn--confirm[data-id="' + r.id + '"]');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        var fp = EcoAPI.getFingerprint();
        confirmBtn.disabled = true;
        confirmBtn.textContent = '…';
        EcoAPI.confirmReport(r.id, fp)
          .then(function (res) {
            r.confirmations = res.confirmations;
            marker.setIcon(buildIcon(r));
            EcoAPI.showToast('Confirmed! Total: ' + res.confirmations, 'success');
            if (popup) {
              popup.setContent(buildPopupHTML(r));
              bindPopupEvents(marker, r);
            }
          })
          .catch(function (err) {
            EcoAPI.showToast(err.message || 'Could not confirm', 'warning');
            confirmBtn.disabled = false;
            confirmBtn.textContent = '+1 Confirm';
          });
      });
    }

    // Escalation notice copy button
    var escalateBtn = root.querySelector('.ep-popup__btn--escalate[data-id="' + r.id + '"]');
    if (escalateBtn) {
      escalateBtn.addEventListener('click', function () {
        var notice = buildEscalationNotice(r);
        navigator.clipboard.writeText(notice)
          .then(function () { EcoAPI.showToast('Escalation notice copied to clipboard!', 'success'); })
          .catch(function () {
            var ta = document.createElement('textarea');
            ta.value = notice; document.body.appendChild(ta);
            ta.select(); document.execCommand('copy');
            document.body.removeChild(ta);
            EcoAPI.showToast('Copied!', 'success');
          });
      });
    }

    // Track Ticket button
    var ticketVal = r.ticket_number || ('#EP-' + r.id);
    var trackBtn  = root.querySelector('.ep-popup__btn--track[data-ticket="' + ticketVal + '"]');
    if (trackBtn) {
      trackBtn.addEventListener('click', function () {
        if (typeof global.switchView === 'function') global.switchView('track');
        else {
          var tabBtn = document.querySelector('.nav-tab[data-view="track"]');
          if (tabBtn) tabBtn.click();
        }
        if (global.EcoTrack) global.EcoTrack.loadTicket(r.ticket_number || r.id);
      });
    }
  }

  // ── Render marker layer ──────────────────────────────────────────────────
  function renderMarkers(reports) {
    if (markersLayer) {
      markersLayer.clearLayers();
    } else {
      markersLayer = L.layerGroup().addTo(map);
    }

    reports.forEach(function (r) {
      var marker = L.marker([r.latitude, r.longitude], { icon: buildIcon(r) });

      marker.bindPopup(buildPopupHTML(r), {
        maxWidth:    360,
        minWidth:    280,
        className:   'ep-leaflet-popup',
        closeButton: true,
      });

      marker.on('popupopen', function () {
        bindPopupEvents(marker, r);
      });

      markersLayer.addLayer(marker);
    });
  }

  // ── Render heatmap layer ─────────────────────────────────────────────────
  function renderHeatmap(reports) {
    if (heatLayer) { map.removeLayer(heatLayer); heatLayer = null; }
    var pts = reports.map(function (r) {
      return [r.latitude, r.longitude, Math.min(r.confirmations / 10, 1.0)];
    });
    heatLayer = L.heatLayer(pts, {
      radius: 30, blur: 20, maxZoom: 14,
      gradient: { 0.3: '#10B981', 0.6: '#F59E0B', 0.9: '#EF4444' },
    }).addTo(map);
  }

  // ── Escalation notice text ───────────────────────────────────────────────
  function buildEscalationNotice(r) {
    var mapUrl = 'https://www.openstreetmap.org/?mlat=' + r.latitude + '&mlon=' + r.longitude + '&zoom=17';
    return [
      '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
      '📢 EcoPulse Pollution Escalation Notice',
      '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
      'Report ID   : #' + r.id,
      'Title       : ' + r.title,
      'Category    : ' + r.category,
      'Ward        : ' + r.ward,
      'Status      : ' + r.status,
      'Confirmations: ' + r.confirmations,
      'Reported    : ' + EcoAPI.formatDate(r.created_at),
      'AQI Reading : ' + (r.aqi_reading !== null && r.aqi_reading !== undefined ? r.aqi_reading : 'N/A'),
      'Coordinates : ' + r.latitude + ', ' + r.longitude,
      'Map Link    : ' + mapUrl,
      '',
      'Description :',
      r.description,
      '',
      'This notice was auto-generated by EcoPulse — Pollution Hotspot Reporter.',
      'Please take prompt action as per municipal guidelines.',
      '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    ].join('\n');
  }

  // ── Populate sidebar hotspot list ────────────────────────────────────────
  function populateHotspotList(reports) {
    var list = document.getElementById('hotspotList');
    if (!list) return;

    // Top 10 by confirmations, non-resolved first
    var top = reports.slice().sort(function (a, b) {
      if (a.status === 'Resolved' && b.status !== 'Resolved') return 1;
      if (b.status === 'Resolved' && a.status !== 'Resolved') return -1;
      return b.confirmations - a.confirmations;
    }).slice(0, 10);

    if (!top.length) {
      list.innerHTML = '<p style="font-size:13px;color:#94A3B8;padding:10px;">No hotspots match current filters.</p>';
      return;
    }

    list.innerHTML = top.map(function (r, i) {
      var cnt = r.confirmations;
      var cls = cnt >= 10 ? 'hotspot-badge--red' : cnt >= 5 ? 'hotspot-badge--amb' : 'hotspot-badge--grn';
      return (
        '<div class="hotspot-item" data-id="' + r.id + '" data-lat="' + r.latitude + '" data-lng="' + r.longitude + '" role="listitem" tabindex="0">' +
          '<span class="hotspot-rank">' + (i + 1) + '</span>' +
          '<div class="hotspot-info">' +
            '<div class="hotspot-title">' + EcoAPI.escHtml(r.title) + '</div>' +
            '<div class="hotspot-meta">' + EcoAPI.categoryEmoji(r.category) + ' ' + EcoAPI.escHtml(r.ward) + ' • ' + EcoAPI.daysAgo(r.created_at) + '</div>' +
          '</div>' +
          '<span class="hotspot-badge ' + cls + '">' + cnt + '🗳</span>' +
        '</div>'
      );
    }).join('');

    // Click to flyTo
    list.querySelectorAll('.hotspot-item').forEach(function (el) {
      el.addEventListener('click', function () {
        var lat = parseFloat(el.dataset.lat);
        var lng = parseFloat(el.dataset.lng);
        map.flyTo([lat, lng], 16, { duration: 1.2 });
      });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') el.click();
      });
    });
  }

  // ── KPI counters ─────────────────────────────────────────────────────────
  function updateKPIs(reports) {
    var active  = reports.filter(function (r) { return r.status !== 'Resolved'; }).length;
    var resolved= reports.filter(function (r) { return r.status === 'Resolved'; }).length;
    var totalConf = reports.reduce(function (s, r) { return s + r.confirmations; }, 0);
    var aqiVals = reports.filter(function (r) { return r.aqi_reading !== null; }).map(function (r) { return r.aqi_reading; });
    var avgAqi  = aqiVals.length ? Math.round(aqiVals.reduce(function (s, v) { return s + v; }, 0) / aqiVals.length) : '—';

    var el = function (id) { return document.getElementById(id); };
    el('kpiHotspots')     && (el('kpiHotspots').textContent     = active);
    el('kpiConfirmations')&& (el('kpiConfirmations').textContent = totalConf);
    el('kpiResolved')     && (el('kpiResolved').textContent      = resolved);
    el('kpiAQI')          && (el('kpiAQI').textContent           = avgAqi);
  }

  // ── Gather active filters ────────────────────────────────────────────────
  function gatherFilters() {
    var params = {};
    // Category pill
    var activePill = document.querySelector('#categoryFilters .pill.active');
    if (activePill && activePill.dataset.cat !== 'all') params.category = activePill.dataset.cat;
    // State filter (Pan-India)
    var sf = document.getElementById('mapStateFilter');
    if (sf && sf.value) params.state = sf.value;
    // Time filter
    var tf = document.getElementById('timeFilter');
    if (tf && tf.value) params.timeframe = tf.value;
    return params;
  }

  // ── Apply pins vs heatmap synchronously based on current toggle ──────────
  function applyMapLayer() {
    if (!map) return;
    var toggle = document.getElementById('heatmapToggle');
    var heatOn = Boolean(toggle && toggle.checked);
    var optPins = document.getElementById('optPins');
    var optHeat = document.getElementById('optHeat');
    optPins && optPins.classList.toggle('active', !heatOn);
    optHeat && optHeat.classList.toggle('active',  heatOn);

    if (heatOn) {
      if (markersLayer) markersLayer.clearLayers();
      renderHeatmap(lastFilteredReports);
    } else {
      if (heatLayer) { map.removeLayer(heatLayer); heatLayer = null; }
      renderMarkers(lastFilteredReports);
    }
  }

  // ── Load & render all reports ────────────────────────────────────────────
  function loadReports() {
    var params = gatherFilters();
    var reqId = ++loadSeq;

    // Which statuses are checked?
    var checked = [];
    document.querySelectorAll('#statusFilters input[type="checkbox"]').forEach(function (cb) {
      if (cb.checked) checked.push(cb.value);
    });

    EcoAPI.getReports(params)
      .then(function (res) {
        if (reqId !== loadSeq) return; // Ignore stale out-of-order response
        allReports = res.data || [];
        // Filter by status client-side (server supports single status only)
        var filtered = allReports.filter(function (r) { return checked.indexOf(r.status) !== -1; });

        // Filter by state if selected
        if (params.state) {
          filtered = filtered.filter(function (r) {
            return (r.state || '').toLowerCase() === params.state.toLowerCase();
          });
        }

        lastFilteredReports = filtered;
        updateKPIs(filtered);
        populateHotspotList(filtered);
        applyMapLayer();
      })
      .catch(function (err) {
        if (reqId !== loadSeq) return;
        EcoAPI.showToast('Map load error: ' + err.message, 'error');
      });
  }

  // ── Initialise map ───────────────────────────────────────────────────────
  function initMap() {
    if (mapInited) return;
    mapInited = true;

    map = L.map('leafletMap', {
      center:  [18.5204, 73.8567],  // Pune, India
      zoom:    12,
      zoomControl: true,
    });

    // High-visibility standard OpenStreetMap tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    markersLayer = L.layerGroup().addTo(map);

    loadReports();

    // ── Current user location helper (supports auto-detect & manual FAB) ───
    var userLocationMarker = null;
    var userAccuracyCircle = null;

    function detectCurrentLocation(silent) {
      if (!navigator.geolocation) {
        if (!silent) EcoAPI.showToast('Geolocation not supported by your browser.', 'warning');
        return;
      }

      var btn = document.getElementById('locateMe');
      if (btn && !silent) btn.style.opacity = '0.6';

      navigator.geolocation.getCurrentPosition(
        function (pos) {
          if (btn) btn.style.opacity = '1';
          var lat = pos.coords.latitude;
          var lng = pos.coords.longitude;
          var acc = pos.coords.accuracy || 60;

          global.EcoUserLocation = { lat: lat, lng: lng, accuracy: acc };
          document.dispatchEvent(new CustomEvent('ecoLocationDetected', { detail: global.EcoUserLocation }));

          if (userLocationMarker) map.removeLayer(userLocationMarker);
          if (userAccuracyCircle) map.removeLayer(userAccuracyCircle);

          userAccuracyCircle = L.circle([lat, lng], {
            radius: acc,
            color: '#2563EB',
            fillColor: '#93C5FD',
            fillOpacity: 0.25,
            weight: 1.5
          }).addTo(map);

          var userIcon = L.divIcon({
            className: '',
            html: '<div class="ep-current-location-marker"><div class="ep-current-location-radar"></div><div class="ep-current-location-dot"></div></div>',
            iconSize: [28, 28],
            iconAnchor: [14, 14]
          });

          userLocationMarker = L.marker([lat, lng], { icon: userIcon }).addTo(map);
          userLocationMarker.bindPopup('<b>📍 Your Current Location</b><br>Accuracy radius: ~' + Math.round(acc) + ' m');
          if (!silent) userLocationMarker.openPopup();

          map.flyTo([lat, lng], silent ? 13 : 15, { duration: 1.2 });
          if (!silent) EcoAPI.showToast('📍 Located your current position!', 'success');
        },
        function (err) {
          if (btn) btn.style.opacity = '1';
          if (!silent) {
            var msg = err.code === 1 ? 'Location permission denied by browser.' : 'Could not obtain GPS location.';
            EcoAPI.showToast(msg, 'warning');
          }
        },
        { timeout: 10000, enableHighAccuracy: true }
      );
    }

    // Automatically detect current location when map opens
    detectCurrentLocation(true);

    // ── Heatmap toggle ─────────────────────────────────────────────────────
    var toggle  = document.getElementById('heatmapToggle');
    if (toggle) {
      toggle.addEventListener('change', function () {
        applyMapLayer();
      });
    }

    // ── Category pills ─────────────────────────────────────────────────────
    document.getElementById('categoryFilters').addEventListener('click', function (e) {
      var pill = e.target.closest('.pill');
      if (!pill) return;
      document.querySelectorAll('#categoryFilters .pill').forEach(function (p) { p.classList.remove('active'); });
      pill.classList.add('active');
      loadReports();
    });

    // ── Apply / Reset filters ──────────────────────────────────────────────
    document.getElementById('applyFilters').addEventListener('click', loadReports);
    document.getElementById('resetFilters').addEventListener('click', function () {
      document.querySelectorAll('#categoryFilters .pill').forEach(function (p) { p.classList.remove('active'); });
      document.querySelector('#categoryFilters .pill--all').classList.add('active');
      document.querySelectorAll('#statusFilters input').forEach(function (cb) { cb.checked = true; });
      var sf = document.getElementById('mapStateFilter');
      if (sf) sf.value = '';
      document.getElementById('timeFilter').value = '';
      loadReports();
    });

    // State, Timeframe & Status auto-apply
    var stateFilterEl = document.getElementById('mapStateFilter');
    if (stateFilterEl) stateFilterEl.addEventListener('change', loadReports);
    var timeFilterEl = document.getElementById('timeFilter');
    if (timeFilterEl) timeFilterEl.addEventListener('change', loadReports);
    document.querySelectorAll('#statusFilters input').forEach(function (cb) {
      cb.addEventListener('change', loadReports);
    });

    // ── Locate me FAB (Visual Current Location Radar Marker) ────────────────
    document.getElementById('locateMe').addEventListener('click', function () {
      detectCurrentLocation(false);
    });

    // ── Refresh FAB ───────────────────────────────────────────────────────
    document.getElementById('refreshMap').addEventListener('click', function () {
      loadReports();
      EcoAPI.showToast('Map refreshed.', 'info', 2000);
    });

    // ── Sidebar toggle ────────────────────────────────────────────────────
    var sidebar     = document.getElementById('mapSidebar');
    var sidebarBtn  = document.getElementById('sidebarToggle');
    if (sidebarBtn) {
      sidebarBtn.addEventListener('click', function () {
        var collapsed = sidebar.classList.toggle('collapsed');
        sidebarBtn.setAttribute('aria-expanded', !collapsed);
        setTimeout(function () { map.invalidateSize(); }, 300);
      });
    }
  }

  // ── View activation hook ─────────────────────────────────────────────────
  document.addEventListener('viewActivated', function (e) {
    if (e.detail === 'map') {
      if (!mapInited) initMap();
      else if (map) {
        setTimeout(function () {
          map.invalidateSize();
        }, 200);
      }
    }
  });

  // Also init on load if map view is already active
  window.addEventListener('load', function () {
    var mapView = document.getElementById('view-map');
    if (mapView && mapView.classList.contains('active')) {
      initMap();
    }
  });

  // ── Expose for other modules (e.g. report.js needs to call loadReports) ──
  global.EcoMap = { reload: function () { if (map) loadReports(); } };

}(window));
