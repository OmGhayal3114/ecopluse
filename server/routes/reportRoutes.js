// server/routes/reportRoutes.js
'use strict';

const express = require('express');
const router  = express.Router();
const { upload } = require('../middleware/upload');
const { requireAuthority } = require('../middleware/auth');
const ctrl    = require('../controllers/reportController');

// ── Analytics (before /:id to avoid conflict) ───────────────────────────────
router.get('/analytics',              ctrl.getAnalytics);

// ── Reports collection ───────────────────────────────────────────────────────
router.get('/',                       ctrl.getReports);
router.get('/nearby',                 ctrl.getNearbyReports);
router.post('/',  upload.single('before_image'), ctrl.createReport);

// ── Image analysis ───────────────────────────────────────────────────────────
router.post('/analyze-image', upload.single('image'), ctrl.analyzeImage);

// ── Grievance Tracking ───────────────────────────────────────────────────
router.get('/track/:ticketNumber',    ctrl.trackTicket);

// ── Single report ────────────────────────────────────────────────────────────
router.get('/:id',                    ctrl.getReportById);
router.post('/:id/confirm',           ctrl.confirmReport);
router.post('/:id/citizen-verify',    ctrl.citizenVerifyReport);

// ── Protected Resolution & Triage: Authority Officers ──────────────────────
router.patch('/:id/status',  requireAuthority, ctrl.updateReportStatus);
router.patch('/:id/resolve', requireAuthority, upload.single('after_image'), ctrl.resolveReport);

module.exports = router;
