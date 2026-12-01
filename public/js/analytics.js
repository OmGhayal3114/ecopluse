/**
 * public/js/analytics.js
 * View 4 — Ward Accountability & Analytics
 * Features: summary KPIs, Chart.js bar + doughnut charts,
 *           ward responsiveness leaderboard with grades.
 */
(function () {
  'use strict';

  var initialized   = false;
  var wardBarChart  = null;
  var categoryChart = null;
  var statusChart   = null;

  function el(id) { return document.getElementById(id); }

  // ── Colour palette (must match design system) ─────────────────────────────
  var COLOURS = {
    emerald:  '#10B981',
    amber:    '#F59E0B',
    crimson:  '#EF4444',
    indigo:   '#6366F1',
    slate:    '#64748B',
    reported:   '#EF4444',
    inProgress: '#F59E0B',
    resolved:   '#10B981',
  };

  var CATEGORY_COLOURS = {
    'Garbage Burning':   COLOURS.crimson,
    'Construction Dust': COLOURS.amber,
    'Industrial Smoke':  COLOURS.indigo,
    'Illegal Dumping':   COLOURS.emerald,
  };

  // ── Chart.js global defaults ──────────────────────────────────────────────
  if (typeof Chart !== 'undefined') {
    Chart.defaults.font.family    = "'Inter', system-ui, sans-serif";
    Chart.defaults.font.size      = 12;
    Chart.defaults.color          = '#64748B';
    Chart.defaults.plugins.legend.labels.padding = 16;
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    Chart.defaults.plugins.tooltip.padding   = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 6;
    Chart.defaults.plugins.tooltip.titleFont = { weight: '600' };
  }

  // ── Summary KPIs ──────────────────────────────────────────────────────────
  function renderKPIs(summary) {
    el('akTotal')         && (el('akTotal').textContent         = summary.total         || 0);
    el('akResolved')      && (el('akResolved').textContent      = summary.resolved       || 0);
    el('akRate')          && (el('akRate').textContent          = (summary.resolution_rate || 0) + '%');
    el('akAQI')           && (el('akAQI').textContent           = summary.avg_aqi        || '—');
    el('akConfirmations') && (el('akConfirmations').textContent = summary.total_confirmations || 0);
  }

  // ── Ward bar chart (Chart.js) ─────────────────────────────────────────────
  function renderWardBarChart(wardStats) {
    var canvas = el('wardBarChart');
    if (!canvas) return;

    var labels   = wardStats.map(function (w) { return w.ward; });
    var totalArr = wardStats.map(function (w) { return w.total; });
    var resolArr = wardStats.map(function (w) { return w.resolved; });

    if (wardBarChart) wardBarChart.destroy();
    wardBarChart = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Total Reported',
            data:  totalArr,
            backgroundColor: 'rgba(239,68,68,.2)',
            borderColor:     COLOURS.crimson,
            borderWidth: 1.5,
            borderRadius: 4,
          },
          {
            label: 'Resolved',
            data:  resolArr,
            backgroundColor: 'rgba(16,185,129,.25)',
            borderColor:     COLOURS.emerald,
            borderWidth: 1.5,
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top' },
          tooltip: {
            callbacks: {
              footer: function (items) {
                var idx = items[0].dataIndex;
                var w   = wardStats[idx];
                return 'Resolution rate: ' + (w.resolution_rate || 0) + '%' +
                       (w.avg_turnaround_hours ? '\nAvg turnaround: ' + w.avg_turnaround_hours + 'h' : '');
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { maxRotation: 40, font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(0,0,0,.05)' },
            ticks: { stepSize: 1 },
          },
        },
      },
    });
  }

  // ── Category doughnut chart ───────────────────────────────────────────────
  function renderCategoryDoughnut(catBreakdown) {
    var canvas = el('categoryDoughnut');
    if (!canvas) return;

    var labels = catBreakdown.map(function (c) { return c.category; });
    var values = catBreakdown.map(function (c) { return c.total; });
    var colors = catBreakdown.map(function (c) { return CATEGORY_COLOURS[c.category] || COLOURS.slate; });

    if (categoryChart) categoryChart.destroy();
    categoryChart = new Chart(canvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data:            values,
          backgroundColor: colors.map(function (c) { return c + 'CC'; }),
          borderColor:     colors,
          borderWidth: 2,
          hoverOffset: 8,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: { position: 'bottom', labels: { font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                var cat = catBreakdown[ctx.dataIndex];
                return ' ' + ctx.label + ': ' + ctx.raw + ' (' + (cat.avg_confirmations || 0) + ' avg conf.)';
              },
            },
          },
        },
      },
    });
  }

  // ── Status bar chart ──────────────────────────────────────────────────────
  function renderStatusBarChart(summary) {
    var canvas = el('statusBarChart');
    if (!canvas) return;

    if (statusChart) statusChart.destroy();
    statusChart = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: ['Reported', 'In Progress', 'Resolved'],
        datasets: [{
          label: 'Reports',
          data: [
            summary.reported    || 0,
            summary.in_progress || 0,
            summary.resolved    || 0,
          ],
          backgroundColor: [
            'rgba(239,68,68,.22)',
            'rgba(245,158,11,.22)',
            'rgba(16,185,129,.22)',
          ],
          borderColor: [COLOURS.crimson, COLOURS.amber, COLOURS.emerald],
          borderWidth: 1.5,
          borderRadius: 6,
        }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, grid: { color: 'rgba(0,0,0,.05)' }, ticks: { stepSize: 1 } },
          y: { grid: { display: false } },
        },
      },
    });
  }

  // ── Grade logic ───────────────────────────────────────────────────────────
  function getGrade(rate) {
    if (rate >= 80) return { letter: 'A', cls: 'grade-A' };
    if (rate >= 60) return { letter: 'B', cls: 'grade-B' };
    if (rate >= 40) return { letter: 'C', cls: 'grade-C' };
    if (rate >= 20) return { letter: 'D', cls: 'grade-D' };
    return                { letter: 'F', cls: 'grade-F' };
  }

  // ── Ward leaderboard ──────────────────────────────────────────────────────
  function renderLeaderboard(wardStats) {
    var tbody = el('leaderboardBody');
    if (!tbody) return;

    if (!wardStats.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:24px;color:#94A3B8;">No data available.</td></tr>';
      return;
    }

    tbody.innerHTML = wardStats.map(function (w, i) {
      var rank    = i + 1;
      var rankCls = rank === 1 ? 'rank-cell--gold' : rank === 2 ? 'rank-cell--silver' : rank === 3 ? 'rank-cell--bronze' : '';
      var rate    = w.resolution_rate || 0;
      var grade   = getGrade(rate);
      var turnaround = w.avg_turnaround_hours !== null && w.avg_turnaround_hours !== undefined
        ? w.avg_turnaround_hours + 'h'
        : '—';

      var barFillCls = rate >= 60 ? '' : rate >= 30 ? 'progress-bar__fill--amber' : 'progress-bar__fill--crimson';

      return (
        '<tr>' +
          '<td class="rank-cell ' + rankCls + '">' +
            (rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] + ' ' : '') + rank +
          '</td>' +
          '<td style="font-weight:600;">' + EcoAPI.escHtml(w.ward) + '</td>' +
          '<td style="font-family:var(--font-mono);font-weight:600;">' + w.total + '</td>' +
          '<td style="font-family:var(--font-mono);color:var(--emerald-d);">' + w.resolved + '</td>' +
          '<td>' +
            '<div class="progress-bar-wrap">' +
              '<div class="progress-bar"><div class="progress-bar__fill ' + barFillCls + '" style="width:' + rate + '%"></div></div>' +
              '<span style="font-family:var(--font-mono);font-size:12px;min-width:40px;text-align:right;">' + rate + '%</span>' +
            '</div>' +
          '</td>' +
          '<td style="font-family:var(--font-mono);">' + turnaround + '</td>' +
          '<td><span class="grade-badge ' + grade.cls + '">' + grade.letter + '</span></td>' +
        '</tr>'
      );
    }).join('');
  }

  // ── Load analytics data ───────────────────────────────────────────────────
  function loadAnalytics() {
    // Show skeletons
    var tbody = el('leaderboardBody');
    if (tbody) tbody.innerHTML = '<tr class="table-skeleton"><td colspan="7"><div class="skeleton-row"></div></td></tr>';

    EcoAPI.getAnalytics()
      .then(function (res) {
        var d = res.data;
        renderKPIs(d.summary);
        renderWardBarChart(d.ward_stats);
        renderCategoryDoughnut(d.category_breakdown);
        renderStatusBarChart(d.summary);
        renderLeaderboard(d.ward_stats);
      })
      .catch(function (err) {
        EcoAPI.showToast('Analytics load failed: ' + err.message, 'error');
      });
  }

  // ── Initialise ────────────────────────────────────────────────────────────
  function init() {
    if (initialized) return;
    initialized = true;

    loadAnalytics();
    el('analyticsRefresh') && el('analyticsRefresh').addEventListener('click', loadAnalytics);
  }

  // ── Activate on view switch ───────────────────────────────────────────────
  document.addEventListener('viewActivated', function (e) {
    if (e.detail === 'analytics') {
      if (!initialized) init();
      else loadAnalytics();
    }
  });

}());
