// server/middleware/upload.js
// Multer memory storage + EXIF extraction via exifr
// Supports local filesystem and serverless read-only environments (e.g. Vercel)

'use strict';

const multer = require('multer');
const path   = require('path');
const fs     = require('fs');
const exifr  = require('exifr');

const UPLOADS_DIR = path.join(__dirname, '../../uploads');

// Use memoryStorage so uploads work seamlessly on read-only environments (Vercel)
const storage = multer.memoryStorage();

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

/**
 * Persists an uploaded file.
 * In environments with a writable disk, writes to /uploads/<filename>.
 * In read-only serverless environments (e.g. Vercel /var/task), returns a base64 data URI
 * that gets stored directly in TiDB Cloud (LONGTEXT column).
 */
function saveUploadedFile(file) {
  if (!file) return null;
  const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
  const ext = path.extname(file.originalname) || '.jpg';
  const filename = `${unique}${ext}`;

  // If already a disk file
  if (file.path && fs.existsSync(file.path)) {
    return `/uploads/${file.filename || filename}`;
  }

  // Attempt local disk write
  try {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    const targetPath = path.join(UPLOADS_DIR, filename);
    fs.writeFileSync(targetPath, file.buffer);
    return `/uploads/${filename}`;
  } catch (_e) {
    // Fallback for Vercel / Lambda read-only filesystems (EROFS):
    // Produce a base64 data URI so images are stored permanently in TiDB Cloud
    const mime = file.mimetype || 'image/jpeg';
    return `data:${mime};base64,${file.buffer.toString('base64')}`;
  }
}

/**
 * Attempts to read GPS + DateTimeOriginal from an uploaded file (buffer or filePath).
 * Returns { exif_verified, exif_timestamp, exif_lat, exif_lng } or nulls on failure.
 */
async function extractExif(source) {
  try {
    if (!source) return { exif_verified: false, exif_timestamp: null, exif_lat: null, exif_lng: null };

    const exif = await exifr.parse(source, {
      pick: ['GPSLatitude', 'GPSLongitude', 'DateTimeOriginal', 'GPS'],
      gps:  true,
    });

    if (!exif) return { exif_verified: false, exif_timestamp: null, exif_lat: null, exif_lng: null };

    const gps = await exifr.gps(source).catch(() => null);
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

module.exports = { upload, saveUploadedFile, extractExif };
