// server/middleware/upload.js
// Multer disk storage + EXIF extraction via exifr

'use strict';

const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const exifr   = require('exifr');

// ── Storage destination ──────────────────────────────────────────────────────
const UPLOADS_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename:    (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

// ── File filter: images only ─────────────────────────────────────────────────
const fileFilter = (_req, file, cb) => {
  const allowed = /jpeg|jpg|png|gif|webp/i;
  const extOk   = allowed.test(path.extname(file.originalname));
  const mimeOk  = allowed.test(file.mimetype);
  if (extOk && mimeOk) {
    cb(null, true);
  } else {
    cb(new Error('Only image files (jpeg, jpg, png, gif, webp) are allowed.'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

// ── EXIF extraction helper ───────────────────────────────────────────────────
/**
 * Attempts to read GPS + DateTimeOriginal from an uploaded file.
 * Returns { exif_verified, exif_timestamp, exif_lat, exif_lng } or nulls on failure.
 */
async function extractExif(filePath) {
  try {
    const exif = await exifr.parse(filePath, {
      pick: ['GPSLatitude', 'GPSLongitude', 'DateTimeOriginal', 'GPS'],
      gps:  true,
    });

    if (!exif) return { exif_verified: false, exif_timestamp: null, exif_lat: null, exif_lng: null };

    const gps = await exifr.gps(filePath).catch(() => null);
    const lat  = gps ? gps.latitude  : null;
    const lng  = gps ? gps.longitude : null;
    const dt   = exif.DateTimeOriginal ? new Date(exif.DateTimeOriginal) : null;

    const exif_verified  = !!(lat && lng && dt);
    const exif_timestamp = dt && !isNaN(dt.getTime())
      ? dt.toISOString().slice(0, 19).replace('T', ' ')
      : null;

    return { exif_verified, exif_timestamp, exif_lat: lat, exif_lng: lng };
  } catch (_err) {
    return { exif_verified: false, exif_timestamp: null, exif_lat: null, exif_lng: null };
  }
}

module.exports = { upload, extractExif };
