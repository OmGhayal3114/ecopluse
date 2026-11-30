// server/seed/seedData.js
// Seeds 20 realistic Pune/Mumbai pollution reports into MySQL / TiDB Cloud

'use strict';

const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const {
  REPORTS,
  CATEGORY_COLORS,
  STATUS_COLORS,
  generateSVG,
  saveSVG,
  enrichReport,
  ensureSeedImages
} = require('./reportsData');

async function seed() {
  console.log('🌱 EcoPulse Seeding Initiated...');
  ensureSeedImages();
  console.log('   ✓ Seed SVG images generated');

  const dbUrl = process.env.TIDB_DATABASE_URL || process.env.DATABASE_URL;
  const isTiDB = Boolean(
    dbUrl ||
    (process.env.DB_HOST && process.env.DB_HOST.includes('tidb')) ||
    process.env.DB_PORT === '4000' ||
    process.env.DB_SSL === 'true'
  );

  let connection;
  try {
    const config = dbUrl ? {
      uri: dbUrl,
      ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true }
    } : {
      host:     process.env.DB_HOST || 'localhost',
      port:     parseInt(process.env.DB_PORT || (isTiDB ? '4000' : '3306'), 10),
      user:     process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'ecopulse',
      ssl: isTiDB ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : false
    };

    connection = await mysql.createConnection(config);
    console.log(`   ✓ Connected to ${isTiDB ? 'TiDB Serverless Cloud' : 'MySQL'} successfully.`);
  } catch (err) {
    console.error('❌ Could not connect to database for seeding:', err.message);
    return;
  }

  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    await connection.query('DELETE FROM confirmations');
    await connection.query('DELETE FROM reports');
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('   ✓ Cleared existing records from reports and confirmations');

    for (let i = 0; i < REPORTS.length; i++) {
      const enriched = enrichReport(REPORTS[i], i);
      const beforeUrl = `/uploads/seed-before-${i + 1}.svg`;
      const afterUrl  = enriched.status === 'Resolved' ? `/uploads/seed-after-${i + 1}.svg` : null;

      const daysAgo   = (i * 1.4) % 25;
      const createdAt = new Date(Date.now() - daysAgo * 86400000);
      const resolvedAt = enriched.status === 'Resolved' ? new Date(createdAt.getTime() + 14 * 3600000) : null;

      const [result] = await connection.query(
        `INSERT INTO reports
           (id, ticket_number, title, description, category,
            district, taluka, village, ward,
            complainant_name, complainant_contact,
            latitude, longitude,
            before_image_url, after_image_url, status, confirmations,
            exif_verified, aqi_reading, resolution_notes,
            created_at, resolved_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          enriched.id,
          enriched.ticket_number,
          enriched.title,
          enriched.description,
          enriched.category,
          enriched.district,
          enriched.taluka,
          enriched.village,
          enriched.ward,
          enriched.complainant_name,
          enriched.complainant_contact,
          enriched.latitude,
          enriched.longitude,
          beforeUrl,
          afterUrl,
          enriched.status,
          enriched.confirmations,
          enriched.exif_verified ? 1 : 0,
          enriched.aqi_reading || null,
          enriched.resolution_notes || null,
          createdAt,
          resolvedAt
        ]
      );

      const reportId = result.insertId || enriched.id;
      for (let v = 0; v < enriched.confirmations - 1; v++) {
        try {
          await connection.query(
            'INSERT INTO confirmations (report_id, voter_fingerprint) VALUES (?, ?)',
            [reportId, `seed-voter-${i}-${v}`]
          );
        } catch (_) { /* skip dup */ }
      }

      console.log(`   ✓ [${String(i + 1).padStart(2, '0')}] ${enriched.ticket_number} — ${enriched.ward} (${enriched.status})`);
    }

    console.log(`\n🎉 Seeding complete! Successfully inserted ${REPORTS.length} reports into database.\n`);
  } catch (err) {
    console.error('❌ Error during seeding:', err.message);
  } finally {
    if (connection) await connection.end();
  }
}

if (require.main === module) {
  seed();
}

module.exports = {
  seed,
  REPORTS,
  CATEGORY_COLORS,
  STATUS_COLORS,
  generateSVG,
  saveSVG,
  enrichReport,
  ensureSeedImages
};
