// server/routes/authRoutes.js
// Authentication endpoints for Municipal Authority Officers

'use strict';

const express = require('express');
const router = express.Router();
const { OFFICERS, generateToken, verifyToken } = require('../middleware/auth');

/**
 * POST /api/auth/login
 * Body: { identifier, password }
 */
router.post('/login', (req, res) => {
  const { identifier, password } = req.body;

  if (!identifier || !password) {
    return res.status(400).json({
      success: false,
      message: 'Officer ID or Email and Password are required.'
    });
  }

  const cleanId = String(identifier).trim().toLowerCase();
  const cleanPass = String(password).trim();

  const officer = OFFICERS.find(o =>
    (o.email.toLowerCase() === cleanId || o.id.toLowerCase() === cleanId) &&
    o.password === cleanPass
  );

  if (!officer) {
    return res.status(401).json({
      success: false,
      message: 'Invalid Authority credentials. Please verify Officer ID and password.'
    });
  }

  const token = generateToken(officer);
  const { password: _p, ...officerProfile } = officer;

  res.json({
    success: true,
    message: `Welcome Officer ${officer.name}. Access granted to Resolution Dashboard.`,
    token,
    officer: officerProfile
  });
});

/**
 * GET /api/auth/me
 * Checks token validity and returns current officer session
 */
router.get('/me', (req, res) => {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authenticated.' });
  }

  const officer = verifyToken(token);
  if (!officer) {
    return res.status(401).json({ success: false, message: 'Invalid or expired session.' });
  }

  res.json({ success: true, officer });
});

/**
 * POST /api/auth/logout
 */
router.post('/logout', (_req, res) => {
  res.json({ success: true, message: 'Officer session ended successfully.' });
});

module.exports = router;
