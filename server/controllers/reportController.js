// server/controllers/reportController.js
// All business logic for the reports resource

'use strict';

const path  = require('path');
const fetch = require('node-fetch');
const pool  = require('../config/db');
const { extractExif, saveUploadedFile } = require('../middleware/upload');

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Haversine distance in metres between two lat/lng pairs */
function haversineMetres(lat1, lon1, lat2, lon2) {
  const R   = 6371000;
  const toR = d => (d * Math.PI) / 180;
  const dLat = toR(lat2 - lat1);
  const dLon = toR(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Fetch live AQI from Open-Meteo Air Quality API */
async function fetchAQI(lat, lng) {
  try {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&hourly=us_aqi&timezone=Asia%2FKolkata&forecast_days=1`;
    const res  = await fetch(url, { timeout: 5000 });
    if (!res.ok) return null;
    const data = await res.json();
    const vals = data?.hourly?.us_aqi;
    if (Array.isArray(vals) && vals.length) {
      // Return most recent non-null reading
      for (let i = vals.length - 1; i >= 0; i--) {
        if (vals[i] !== null) return vals[i];
      }
    }
    return null;
  } catch (_) {
    return null; // graceful fallback
  }
}

/** Build an image URL path relative to /uploads/ */
function imageUrl(filename) {
  return filename ? `/uploads/${filename}` : null;
}

/** Smart category heuristic when Gemini key is absent */
function heuristicCategory(filename = '', mimetype = '') {
  const name = filename.toLowerCase();
  if (name.includes('burn') || name.includes('fire') || name.includes('smoke')) {
    return { category: 'Garbage Burning', confidence: 0.72 };
  }
  if (name.includes('dust') || name.includes('const') || name.includes('build')) {
    return { category: 'Construction Dust', confidence: 0.68 };
  }
  if (name.includes('dump') || name.includes('trash') || name.includes('waste')) {
    return { category: 'Illegal Dumping', confidence: 0.70 };
  }
  if (name.includes('factory') || name.includes('industry') || name.includes('chimney')) {
    return { category: 'Industrial Smoke', confidence: 0.75 };
  }
  // default to most-common category
  return { category: 'Garbage Burning', confidence: 0.50 };
}

// ── Controllers ──────────────────────────────────────────────────────────────

/**
 * GET /api/reports
 * Query params: category, status, timeframe (24h|nighttime|stale_7d), ward
 */
async function getReports(req, res, next) {
  try {
    const { category, status, timeframe, ward } = req.query;

    let sql    = 'SELECT * FROM reports WHERE 1=1';
    const args = [];

    if (category) { sql += ' AND category = ?'; args.push(category); }
    if (status)   { sql += ' AND status = ?';   args.push(status);   }
    if (ward)     { sql += ' AND ward = ?';      args.push(ward);     }

    if (timeframe === '24h') {
      sql += ' AND created_at >= NOW() - INTERVAL 1 DAY';
    } else if (timeframe === 'nighttime') {
      sql += ' AND HOUR(created_at) BETWEEN 20 AND 23 OR HOUR(created_at) BETWEEN 0 AND 5';
    } else if (timeframe === 'stale_7d') {
      sql += " AND status != 'Resolved' AND created_at <= NOW() - INTERVAL 7 DAY";
    }

    sql += ' ORDER BY confirmations DESC, created_at DESC';

    const [rows] = await pool.query(sql, args);
    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reports/nearby
 * Query params: lat, lng, category (optional)
 * Uses Haversine in JS over a small bounded bounding-box fetch.
 */
async function getNearbyReports(req, res, next) {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const { category } = req.query;

    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ success: false, message: 'lat and lng are required.' });
    }

    // Bounding box ≈ 50 m buffer in degrees
    const latDelta = 0.0005;
    const lngDelta = 0.0005;

    let sql  = `SELECT * FROM reports
                WHERE status != 'Resolved'
                  AND latitude  BETWEEN ? AND ?
                  AND longitude BETWEEN ? AND ?`;
    const args = [lat - latDelta, lat + latDelta, lng - lngDelta, lng + lngDelta];

    if (category) { sql += ' AND category = ?'; args.push(category); }

    const [rows] = await pool.query(sql, args);

    // Precise Haversine filter ≤ 50 m
    const nearby = rows.filter(r =>
      haversineMetres(lat, lng, r.latitude, r.longitude) <= 50
    );

    res.json({ success: true, count: nearby.length, data: nearby });
  } catch (err) {
    next(err);
  }
}

/** State code mapping for Pan-India ticket prefix */
const STATE_PREFIX_CODES = {
  'Maharashtra': 'MH', 'Delhi (NCT)': 'DL', 'Karnataka': 'KA', 'Uttar Pradesh': 'UP',
  'Tamil Nadu': 'TN', 'Gujarat': 'GJ', 'West Bengal': 'WB', 'Telangana': 'TS',
  'Rajasthan': 'RJ', 'Kerala': 'KL', 'Punjab': 'PB', 'Haryana': 'HR',
  'Madhya Pradesh': 'MP', 'Bihar': 'BR', 'Odisha': 'OD', 'Andhra Pradesh': 'AP',
  'Assam': 'AS', 'Chhattisgarh': 'CG', 'Jharkhand': 'JH', 'Uttarakhand': 'UK',
  'Himachal Pradesh': 'HP', 'Goa': 'GA', 'Jammu and Kashmir': 'JK', 'Chandigarh': 'CH',
  'Ladakh': 'LA', 'Puducherry': 'PY'
};

/** Generate unique civic ticket number (Pan-India format e.g. EP-2026-MH-PUN-GB-1043) */
function generateTicketNumber(state = 'Maharashtra', district = 'Pune', category = 'Garbage Burning') {
  const stCode = STATE_PREFIX_CODES[state] || (state ? state.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase() : 'IN');
  const distClean = (district || 'PUN').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'DST';
  const catCode = category === 'Garbage Burning' ? 'GB'
                : category === 'Construction Dust' ? 'CD'
                : category === 'Industrial Smoke' ? 'IS'
                : 'ID';
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `EP-2026-${stCode}-${distClean}-${catCode}-${randomSuffix}`;
}

/**
 * POST /api/reports
 * Requires multipart/form-data with field "before_image".
 */
async function createReport(req, res, next) {
  try {
    const {
      title, description, category, ward, latitude, longitude,
      complainant_name, complainant_contact, state, district, taluka, village
    } = req.body;

    const actualWard = ward || village || 'General Area';

    // Validate required fields
    if (!title || !description || !category || !actualWard || !latitude || !longitude) {
      return res.status(400).json({ success: false, message: 'Missing required fields (title, description, category, locality/village, location).' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'before_image photo is required.' });
    }

    const lat  = parseFloat(latitude);
    const lng  = parseFloat(longitude);
    const imageSource = req.file.buffer || req.file.path;

    // Extract EXIF metadata
    const { exif_verified, exif_timestamp } = await extractExif(imageSource);

    // Fetch live AQI (non-blocking, falls back to null)
    const aqi_reading = await fetchAQI(lat, lng);

    const ticket_number = generateTicketNumber(state, district, category);
    const storedImageUrl = saveUploadedFile(req.file);

    // Insert report
    const [result] = await pool.query(
      `INSERT INTO reports
         (ticket_number, title, description, category, state, district, taluka, village, ward,
          complainant_name, complainant_contact, latitude, longitude,
          before_image_url, exif_verified, exif_timestamp, aqi_reading)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ticket_number,
        title, description, category,
        state || 'Maharashtra',
        district || 'Pune',
        taluka || 'City Center',
        village || actualWard,
        actualWard,
        complainant_name || 'Anonymous Citizen',
        complainant_contact || '',
        lat, lng,
        storedImageUrl,
        exif_verified,
        exif_timestamp,
        aqi_reading,
      ]
    );

    const [rows] = await pool.query('SELECT * FROM reports WHERE id = ?', [result.insertId]);
    res.status(201).json({
      success: true,
      ticket_number,
      data: rows[0],
      message: `Grievance registered. Your tracking Ticket Number is ${ticket_number}.`
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reports/analyze-image
 * Accepts: multipart/form-data with field "image"
 * Returns: { category, confidence }
 */
async function analyzeImage(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image uploaded.' });
    }

    const apiKey = process.env.GEMINI_API_KEY;

    if (apiKey && apiKey !== 'your_gemini_api_key_here') {
      // ── Real Gemini Vision analysis ─────────────────────────────────────
      try {
        const { GoogleGenerativeAI } = require('@google/generative-ai');
        const fs = require('fs');
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

        const imageData = req.file.buffer || (req.file.path && fs.readFileSync(req.file.path));
        const base64    = imageData.toString('base64');
        const mimeType  = req.file.mimetype || 'image/jpeg';

        const prompt = `You are an environmental pollution classifier. 
Analyze this image and classify it into exactly ONE of these categories:
- Garbage Burning
- Construction Dust
- Industrial Smoke
- Illegal Dumping

Respond ONLY with valid JSON in this exact format (no markdown, no extra text):
{"category": "...", "confidence": 0.XX}
Where confidence is a decimal between 0 and 1.`;

        const result = await model.generateContent([
          prompt,
          { inlineData: { mimeType, data: base64 } },
        ]);

        const text = result.response.text().trim();
        // Strip possible markdown code fences
        const jsonText = text.replace(/```json|```/g, '').trim();
        const parsed   = JSON.parse(jsonText);

        const validCategories = ['Garbage Burning', 'Construction Dust', 'Industrial Smoke', 'Illegal Dumping'];
        if (!validCategories.includes(parsed.category)) throw new Error('Invalid category from Gemini');

        return res.json({ success: true, source: 'gemini', ...parsed });
      } catch (geminiErr) {
        console.warn('[analyzeImage] Gemini call failed, falling back to heuristic:', geminiErr.message);
      }
    }

    // ── Heuristic fallback ───────────────────────────────────────────────
    const result = heuristicCategory(req.file.originalname, req.file.mimetype);
    res.json({ success: true, source: 'heuristic', ...result });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/reports/:id/confirm
 * Body: { voter_fingerprint }
 */
async function confirmReport(req, res, next) {
  const id          = parseInt(req.params.id, 10);
  const fingerprint = req.body.voter_fingerprint || req.ip;

  try {
    // Check report exists
    const [reports] = await pool.query('SELECT id, confirmations FROM reports WHERE id = ?', [id]);
    if (!reports.length) return res.status(404).json({ success: false, message: 'Report not found.' });

    // Insert fingerprint (throws on UNIQUE duplicate)
    await pool.query(
      'INSERT INTO confirmations (report_id, voter_fingerprint) VALUES (?, ?)',
      [id, fingerprint]
    );

    // Increment counter
    await pool.query('UPDATE reports SET confirmations = confirmations + 1 WHERE id = ?', [id]);

    const [updated] = await pool.query('SELECT confirmations FROM reports WHERE id = ?', [id]);
    res.json({ success: true, confirmations: updated[0].confirmations });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'You have already confirmed this report.' });
    }
    next(err);
  }
}

/**
 * POST /api/reports/:id/citizen-verify
 * Body: { confirmation: 'yes' | 'no', feedback: string }
 * Enables citizens to verify whether municipal work was genuinely completed on ground.
 */
async function citizenVerifyReport(req, res, next) {
  const id = parseInt(req.params.id, 10);
  const { confirmation, feedback } = req.body;

  if (!confirmation || !['yes', 'no'].includes(String(confirmation).toLowerCase())) {
    return res.status(400).json({ success: false, message: 'Confirmation must be "yes" or "no".' });
  }

  try {
    const [reports] = await pool.query('SELECT * FROM reports WHERE id = ?', [id]);
    if (!reports.length) return res.status(404).json({ success: false, message: 'Grievance report not found.' });

    const report = reports[0];
    const isDone = String(confirmation).toLowerCase() === 'yes';

    if (isDone) {
      await pool.query(
        `UPDATE reports
         SET citizen_verified = 'Confirmed',
             citizen_feedback = ?
         WHERE id = ?`,
        [feedback ? String(feedback).slice(0, 500) : 'Citizen ground audit: Confirmed work completed successfully.', id]
      );

      const [updated] = await pool.query('SELECT * FROM reports WHERE id = ?', [id]);
      return res.json({
        success: true,
        citizen_verified: 'Confirmed',
        data: updated[0],
        message: 'Thank you! Your citizen ground verification confirming the cleanup has been recorded.'
      });
    } else {
      const reason = feedback ? String(feedback).trim() : 'Work reported incomplete on-site';
      const disputeAudit = `\n[⚠️ CITIZEN AUDIT DISPUTE (${new Date().toLocaleDateString('en-IN')}): Ground verification reported WORK NOT DONE — "${reason}". Reopened for municipal re-inspection.]`;

      await pool.query(
        `UPDATE reports
         SET citizen_verified = 'Disputed',
             status = 'In Progress',
             reopen_count = COALESCE(reopen_count, 0) + 1,
             citizen_feedback = ?,
             resolution_notes = CONCAT(COALESCE(resolution_notes, ''), ?)
         WHERE id = ?`,
        [reason, disputeAudit, id]
      );

      const [updated] = await pool.query('SELECT * FROM reports WHERE id = ?', [id]);
      return res.json({
        success: true,
        citizen_verified: 'Disputed',
        data: updated[0],
        message: 'Grievance reopened! Your feedback that work is incomplete has been dispatched to authorities for re-inspection.'
      });
    }
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/reports/:id/status
 * Level-wise action: Updates status (e.g. 'In Progress') with field dispatch notes and officer audit.
 */
async function updateReportStatus(req, res, next) {
  const id = parseInt(req.params.id, 10);
  const { status, notes } = req.body;

  if (!status || !['Reported', 'In Progress'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Valid status ("Reported", "In Progress") is required.' });
  }

  try {
    const [reports] = await pool.query('SELECT * FROM reports WHERE id = ?', [id]);
    if (!reports.length) return res.status(404).json({ success: false, message: 'Report not found.' });
    if (reports[0].status === 'Resolved') {
      return res.status(400).json({ success: false, message: 'Resolved grievances cannot be modified.' });
    }

    const officer = req.officer;
    const officerAudit = officer
      ? `\n[${officer.level_name || 'Officer'}: ${officer.name} (${officer.id}), ${officer.designation} — Field Squad Dispatched]`
      : '';
    const updatedNotes = notes ? (notes + officerAudit) : officerAudit.trim();

    await pool.query(
      `UPDATE reports
       SET status = ?,
           resolution_notes = CONCAT(COALESCE(resolution_notes, ''), '\n', ?)
       WHERE id = ?`,
      [status, updatedNotes, id]
    );

    const [updated] = await pool.query('SELECT * FROM reports WHERE id = ?', [id]);
    res.json({
      success: true,
      message: `Status updated to ${status} by ${officer ? officer.name : 'Officer'}.`,
      data: updated[0]
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/reports/:id/resolve
 * Requires multipart/form-data with field "after_image" + body field "resolution_notes"
 */
async function resolveReport(req, res, next) {
  const id = parseInt(req.params.id, 10);

  try {
    const [reports] = await pool.query('SELECT id, status FROM reports WHERE id = ?', [id]);
    if (!reports.length) return res.status(404).json({ success: false, message: 'Report not found.' });
    if (reports[0].status === 'Resolved') {
      return res.status(400).json({ success: false, message: 'Report is already resolved.' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'after_image photo is required.' });
    }

    const { resolution_notes } = req.body;
    const officer = req.officer;
    const officerAudit = officer
      ? `\n[Verified Resolution by: ${officer.name} (${officer.id}), ${officer.designation} (${officer.level_name || 'District Level'})]`
      : '';
    const finalNotes = (resolution_notes ? resolution_notes + officerAudit : officerAudit.trim()) || null;

    await pool.query(
      `UPDATE reports
       SET status = 'Resolved',
           after_image_url   = ?,
           resolution_notes  = ?,
           resolved_at       = NOW()
       WHERE id = ?`,
      [saveUploadedFile(req.file), finalNotes, id]
    );

    const [updated] = await pool.query('SELECT * FROM reports WHERE id = ?', [id]);
    res.json({ success: true, data: updated[0] });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/analytics
 * Returns aggregated KPIs, category breakdown, ward stats
 */
async function getAnalytics(req, res, next) {
  try {
    const [[statusRow]] = await pool.query(`
      SELECT
        COUNT(*)                                                AS total,
        SUM(status = 'Reported')                               AS reported,
        SUM(status = 'In Progress')                            AS in_progress,
        SUM(status = 'Resolved')                               AS resolved,
        SUM(confirmations)                                     AS total_confirmations,
        SUM(exif_verified)                                     AS exif_verified_count,
        ROUND(AVG(aqi_reading))                                AS avg_aqi,
        ROUND(SUM(status = 'Resolved') / COUNT(*) * 100, 1)   AS resolution_rate
      FROM reports
    `);

    const [categoryBreakdown] = await pool.query(`
      SELECT category,
             COUNT(*)                           AS total,
             SUM(status = 'Resolved')           AS resolved,
             ROUND(AVG(confirmations), 1)       AS avg_confirmations,
             ROUND(AVG(aqi_reading))            AS avg_aqi
      FROM reports
      GROUP BY category
      ORDER BY total DESC
    `);

    const [wardStats] = await pool.query(`
      SELECT ward,
             COUNT(*)                                              AS total,
             SUM(status = 'Reported')                             AS reported,
             SUM(status = 'In Progress')                          AS in_progress,
             SUM(status = 'Resolved')                             AS resolved,
             ROUND(SUM(status = 'Resolved') / COUNT(*) * 100, 1) AS resolution_rate,
             ROUND(AVG(
               CASE WHEN resolved_at IS NOT NULL
                    THEN TIMESTAMPDIFF(HOUR, created_at, resolved_at)
               END
             ), 1)                                                AS avg_turnaround_hours
      FROM reports
      GROUP BY ward
      ORDER BY resolution_rate DESC, total DESC
    `);

    res.json({
      success: true,
      data: {
        summary:           statusRow,
        category_breakdown: categoryBreakdown,
        ward_stats:         wardStats,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reports/:id
 * Single report by ID
 */
async function getReportById(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const [rows] = await pool.query('SELECT * FROM reports WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Report not found.' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/reports/track/:ticketNumber
 * Looks up a ticket by ticket_number, numeric ID, or phone number and generates tracking timeline.
 */
async function trackTicket(req, res, next) {
  try {
    const queryStr = String(req.params.ticketNumber || '').trim();
    if (!queryStr) {
      return res.status(400).json({ success: false, message: 'Ticket number, ID, or Phone is required.' });
    }

    const numId = parseInt(queryStr, 10);
    const [rows] = await pool.query(
      `SELECT * FROM reports
       WHERE ticket_number = ?
          OR id = ?
          OR complainant_contact = ?
       ORDER BY created_at DESC`,
      [queryStr, isNaN(numId) ? -1 : numId, queryStr]
    );

    if (!rows || !rows.length) {
      return res.status(404).json({
        success: false,
        message: `No grievance ticket found for "${queryStr}". Please check your Ticket ID or contact number.`
      });
    }

    const report = rows[0];

    // Compute progress timeline milestones with official administrative hierarchy
    const timeline = [
      {
        step: 1,
        title: 'Citizen Grievance Registered',
        description: 'Citizen report filed with verified photo evidence and GPS coordinates.',
        timestamp: report.created_at,
        completed: true,
        current: report.status === 'Reported' && (report.confirmations || 1) < 3
      },
      {
        step: 2,
        title: 'Community Verification & Triage',
        description: `${report.confirmations || 1} community confirmation(s) recorded. Severity score evaluated for zonal prioritization.`,
        timestamp: report.confirmations > 1 ? report.created_at : null,
        completed: (report.confirmations || 1) >= 3 || report.status === 'In Progress' || report.status === 'Resolved',
        current: report.status === 'Reported' && (report.confirmations || 1) >= 3
      },
      {
        step: 3,
        title: 'Level 1 & 2: Field Squad Inspection & Action',
        description: `Designated Ward Officer (L1) & Taluka Squad (L2) dispatched for dust suppression, fire containment, or waste clearance in ${report.ward}.`,
        timestamp: report.status === 'In Progress' || report.status === 'Resolved' ? report.created_at : null,
        completed: report.status === 'In Progress' || report.status === 'Resolved',
        current: report.status === 'In Progress'
      },
      {
        step: 4,
        title: 'Level 3: District Audit & Certified Resolution',
        description: report.status === 'Resolved'
          ? (report.resolution_notes || 'Cleaned up and verified with timestamped photographic proof and district supervisor sign-off.')
          : 'Pending physical cleanup and Level 3 supervisor verification.',
        timestamp: report.resolved_at || null,
        completed: report.status === 'Resolved',
        current: report.status === 'Resolved'
      }
    ];

    res.json({
      success: true,
      ticket_number: report.ticket_number,
      data: report,
      timeline
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getReports,
  getNearbyReports,
  createReport,
  analyzeImage,
  confirmReport,
  citizenVerifyReport,
  updateReportStatus,
  resolveReport,
  getAnalytics,
  getReportById,
  trackTicket,
};
