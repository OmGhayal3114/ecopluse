// server/middleware/auth.js
// Official authority authentication & JWT/HMAC token validation

'use strict';

const crypto = require('crypto');
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const SECRET = process.env.JWT_SECRET || 'ecopulse-civic-secret-key-2026';

// Registered municipal authority officers for testing and official operations
const OFFICERS = [
  {
    id: 'PMC-7041',
    name: 'Rajesh V. Patil',
    email: (process.env.AUTHORITY_EMAIL || 'officer@pmc.gov.in').toLowerCase(),
    password: process.env.AUTHORITY_PASSWORD || 'PMC@EcoPulse2026',
    department: 'Sanitation & Solid Waste Management',
    designation: 'Senior Ward Officer',
    jurisdiction: 'Pune Municipal Corporation (All Wards)'
  },
  {
    id: 'BMC-3092',
    name: 'Sunita M. Shinde',
    email: 'inspector@mcgm.gov.in',
    password: 'BMC@EcoPulse2026',
    department: 'Pollution Control & Environment Cell',
    designation: 'Zonal Environmental Inspector',
    jurisdiction: 'Brihanmumbai Municipal Corporation (Mumbai Zones)'
  },
  {
    id: 'DEMO-001',
    name: 'Municipal Field Officer (Demo)',
    email: 'admin',
    password: 'admin',
    department: 'Municipal Operations',
    designation: 'Authorized Inspector',
    jurisdiction: 'Pune & Mumbai Central'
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
