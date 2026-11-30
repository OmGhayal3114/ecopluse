// server/middleware/auth.js
// Official authority authentication & JWT/HMAC token validation

'use strict';

const crypto = require('crypto');
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const SECRET = process.env.JWT_SECRET || 'ecopulse-civic-secret-key-2026';

// Registered municipal authority officers categorized by administrative level
const OFFICERS = [
  // ── Level 1: Ward Level (Field Sanitary & Pollution Inspector) ────────────
  {
    id: 'WARD-4101',
    name: 'Sachin K. Jadhav',
    email: 'ward.officer@pmc.gov.in',
    password: 'Ward@EcoPulse2026',
    level: 1,
    level_name: 'Level 1 — Ward Inspector',
    department: 'Ward Sanitary & Field Inspection Cell',
    designation: 'Ward Field Inspector (L1)',
    jurisdiction: 'Kothrud, Baner, Swargate Wards',
    badge_color: '#3B82F6'
  },

  // ── Level 2: Taluka / Zonal Level (Assistant Municipal Commissioner) ──────
  {
    id: 'TALUKA-7041',
    name: 'Rajesh V. Patil',
    email: (process.env.AUTHORITY_EMAIL || 'officer@pmc.gov.in').toLowerCase(),
    password: process.env.AUTHORITY_PASSWORD || 'PMC@EcoPulse2026',
    level: 2,
    level_name: 'Level 2 — Taluka / Zonal Officer',
    department: 'Sanitation & Solid Waste Management',
    designation: 'Taluka Executive Officer (L2)',
    jurisdiction: 'Haveli Taluka & PMC Central Zone',
    badge_color: '#F59E0B'
  },

  // ── Level 3: District Level (District Environmental Commissioner / MPCB) ─
  {
    id: 'DIST-9001',
    name: 'Dr. Sunita M. Shinde, IAS',
    email: 'district.head@maharashtra.gov.in',
    password: 'District@EcoPulse2026',
    level: 3,
    level_name: 'Level 3 — District Commissioner',
    department: 'Pollution Control & Environment Directorate',
    designation: 'District Environmental Commissioner (L3)',
    jurisdiction: 'District Collectorate & MMR Region',
    badge_color: '#10B981'
  },

  // ── Super Administrator (All Levels) ──────────────────────────────────────
  {
    id: 'ADMIN-001',
    name: 'Municipal Administrator (Demo)',
    email: 'admin',
    password: 'admin',
    level: 3,
    level_name: 'Level 3 — Super Authority',
    department: 'Apex Municipal Operations Cell',
    designation: 'Senior Authority Commissioner',
    jurisdiction: 'All Districts & Wards',
    badge_color: '#6366F1'
  }
];

function generateToken(officer) {
  const expiresAt = Date.now() + (24 * 60 * 60 * 1000); // 24-hour validity
  const payload = `${officer.id}|${officer.email}|${expiresAt}`;
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
  return Buffer.from(`${payload}|${sig}`).toString('base64');
}

function verifyToken(token) {
  if (!token) return null;
  try {
    const raw = Buffer.from(token, 'base64').toString('utf8');
    const parts = raw.split('|');
    if (parts.length !== 4) return null;
    const [id, email, expiresAtStr, sig] = parts;
    const expiresAt = parseInt(expiresAtStr, 10);
    if (Date.now() > expiresAt) return null;

    const payload = `${id}|${email}|${expiresAtStr}`;
    const expectedSig = crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
    if (sig !== expectedSig) return null;

    const officer = OFFICERS.find(o => o.id === id && o.email === email);
    if (officer) {
      const { password, ...safeOfficer } = officer;
      return safeOfficer;
    }
    return { id, email, name: 'Municipal Officer', department: 'Municipal Authority' };
  } catch (_e) {
    return null;
  }
}

function requireAuthority(req, res, next) {
  const authHeader = req.headers['authorization'] || '';
  let token = null;

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.query && req.query.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access denied: Only authorized municipal officers can resolve pollution hotspots. Please sign in via the Authority Portal.'
    });
  }

  const officer = verifyToken(token);
  if (!officer) {
    return res.status(401).json({
      success: false,
      message: 'Session expired or invalid credentials. Please sign in again as an authorized municipal officer.'
    });
  }

  req.officer = officer;
  next();
}

module.exports = {
  OFFICERS,
  generateToken,
  verifyToken,
  requireAuthority
};
