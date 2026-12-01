// server/config/db.js
// Dual-mode database layer:
// 1. Attempts MySQL connection pool using mysql2/promise.
// 2. If MySQL is connected, queries execute directly on MySQL.
// 3. If MySQL is not reachable, seamlessly operates via an in-memory/JSON store
//    pre-loaded with the 20 realistic seed reports so that the server runs immediately
//    with full functionality (all views, reports, voting, tracking, resolve, analytics).

'use strict';

const mysql = require('mysql2/promise');
const path  = require('path');
const fs    = require('fs');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const { REPORTS, ensureSeedImages, enrichReport } = require('../seed/reportsData');
ensureSeedImages();

let isMySQLConnected = false;
let rawPool = null;

try {
  const dbUrl = process.env.TIDB_DATABASE_URL || process.env.DATABASE_URL || '';
  const hasExplicitHost = Boolean(dbUrl || process.env.DB_HOST);
  const isTiDB = Boolean(
    dbUrl ||
    (process.env.DB_HOST && process.env.DB_HOST.includes('tidb')) ||
    process.env.DB_PORT === '4000' ||
    process.env.DB_SSL === 'true' ||
    process.env.TIDB_ENABLE_SSL === 'true'
  );

  if (hasExplicitHost) {
    let poolConfig;

    if (dbUrl) {
      poolConfig = {
        uri: dbUrl,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        enableKeepAlive: true,
        keepAliveInitialDelay: 10000,
        ssl: {
          minVersion: 'TLSv1.2',
          rejectUnauthorized: true,
        },
      };
    } else {
      poolConfig = {
        host:               process.env.DB_HOST,
        user:               process.env.DB_USER     || 'root',
        password:           process.env.DB_PASSWORD || '',
        database:           process.env.DB_NAME     || 'ecopulse',
        port:               parseInt(process.env.DB_PORT || (isTiDB ? '4000' : '3306'), 10),
        waitForConnections: true,
        connectionLimit:    10,
        queueLimit:         0,
        enableKeepAlive:    true,
        keepAliveInitialDelay: 10000,
        timezone:           '+05:30',
        charset:            'utf8mb4',
        decimalNumbers:     true,
      };

      if (isTiDB) {
        poolConfig.ssl = {
          minVersion: 'TLSv1.2',
          rejectUnauthorized: true,
        };
      }
    }

    rawPool = mysql.createPool(poolConfig);

    rawPool.getConnection()
      .then(async conn => {
        isMySQLConnected = true;
        const targetType = isTiDB ? 'TiDB Serverless / Cloud' : 'MySQL';
        console.log(`✅ [DB] Connected to ${targetType} database successfully.`);
        conn.release();
        await syncWithRemoteDatabase(rawPool);
      })
      .catch(err => {
        isMySQLConnected = false;
        console.warn(`⚠️  [DB] Database not reachable (${err.message}).`);
        console.log('    ⚡ Seamlessly running with in-memory persistence pre-seeded with 20 hotspots.');
        console.log('    ℹ️  To connect TiDB: Set TIDB_DATABASE_URL or DB_HOST, DB_USER, DB_PASSWORD, DB_PORT=4000.');
      });
  } else {
    console.log('ℹ️  [DB] No remote DB env configured; running with local JSON-backed persistence.');
  }
} catch (err) {
  isMySQLConnected = false;
  console.warn('⚠️  [DB] Could not initialize database pool: ' + err.message);
}

// ── In-Memory / File Fallback Store ──────────────────────────────────────────
let memReports = [];
let memConfirmations = new Set();
let nextId = 1;
const CACHE_FILE = path.join(__dirname, '../../uploads/reports-cache.json');

async function syncWithRemoteDatabase(poolInstance) {
  if (!poolInstance) return;
  try {
    const [remoteRows] = await poolInstance.query('SELECT * FROM reports');
    const remoteTicketSet = new Set((remoteRows || []).map(r => r.ticket_number));

    const memTicketMap = new Map();
    memReports.forEach(r => {
      if (r.ticket_number) memTicketMap.set(r.ticket_number, r);
    });

    // 1. Remote reports not in memReports -> add to memReports
    for (const r of (remoteRows || [])) {
      if (!memTicketMap.has(r.ticket_number)) {
        memReports.push({
          ...r,
          created_at: r.created_at ? new Date(r.created_at) : new Date(),
          resolved_at: r.resolved_at ? new Date(r.resolved_at) : null,
        });
        memTicketMap.set(r.ticket_number, r);
      } else {
        const local = memTicketMap.get(r.ticket_number);
        if (r.status === 'Resolved' && local.status !== 'Resolved') {
          local.status = 'Resolved';
          local.after_image_url = r.after_image_url;
          local.resolution_notes = r.resolution_notes;
          local.resolved_at = r.resolved_at ? new Date(r.resolved_at) : new Date();
        }
      }
    }

    // 2. MemReports not in remote TiDB -> insert into remote database
    for (const r of memReports) {
      if (!remoteTicketSet.has(r.ticket_number)) {
        try {
          await poolInstance.query(
            `INSERT INTO reports
               (ticket_number, title, description, category, state, district, taluka, village, ward,
                complainant_name, complainant_contact, latitude, longitude,
                before_image_url, after_image_url, status, confirmations, exif_verified, exif_timestamp,
                aqi_reading, resolution_notes, created_at, resolved_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              r.ticket_number,
              r.title,
              r.description,
              r.category,
              r.state || 'Maharashtra',
              r.district || 'Pune',
              r.taluka || 'Haveli',
              r.village || r.ward,
              r.ward,
              r.complainant_name || 'Citizen',
              r.complainant_contact || '',
              r.latitude,
              r.longitude,
              r.before_image_url,
              r.after_image_url || null,
              r.status || 'Reported',
              r.confirmations || 1,
              r.exif_verified ? 1 : 0,
              r.exif_timestamp || null,
              r.aqi_reading || null,
              r.resolution_notes || null,
              r.created_at || new Date(),
              r.resolved_at || null
            ]
          );
        } catch (_err) {}
      }
    }

    persistMemStore();
    console.log(`✅ [DB] Database synchronized: ${memReports.length} reports in unified sync.`);
  } catch (err) {
    console.warn('[DB] Bi-directional sync error:', err.message);
  }
}

function persistMemStore() {
  try {
    const dir = path.dirname(CACHE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(memReports, null, 2), 'utf8');
  } catch (e) {
    console.warn('[DB] Could not persist reports cache to disk:', e.message);
  }
}

function initMemStore() {
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const raw = fs.readFileSync(CACHE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        memReports = parsed.map(r => ({
          ...r,
          created_at: r.created_at ? new Date(r.created_at) : new Date(),
          resolved_at: r.resolved_at ? new Date(r.resolved_at) : null,
        }));
        nextId = Math.max(...memReports.map(r => Number(r.id) || 0), 0) + 1;
        return;
      }
    }
  } catch (e) {
    console.warn('[DB] Could not load reports cache from disk, falling back to seed data:', e.message);
  }

  memReports = REPORTS.map((r, i) => {
    const id = i + 1;
    const daysAgo = (i * 1.4) % 25;
    const created_at = new Date(Date.now() - daysAgo * 86400000);
    const resolved_at = r.status === 'Resolved' ? new Date(created_at.getTime() + 14 * 3600000) : null;
    const isMumbai = ['Dharavi', 'Deonar', 'Marine Lines', 'Turbhe', 'Malad', 'Bandra Kurla Complex', 'Taloja', 'Kharghar', 'Thane West'].includes(r.ward);
    const distCode = isMumbai ? 'MUM' : 'PUN';
    const catCode  = r.category === 'Garbage Burning' ? 'GB'
                   : r.category === 'Construction Dust' ? 'CD'
                   : r.category === 'Industrial Smoke' ? 'IS'
                   : 'ID';
    const ticket_number = `EP-2026-${distCode}-${catCode}-${1000 + id * 43}`;

    return {
      id,
      ticket_number,
      title: r.title,
      description: r.description,
      category: r.category,
      state: 'Maharashtra',
      district: isMumbai ? (r.ward === 'Thane West' ? 'Thane' : 'Mumbai') : 'Pune',
      taluka: isMumbai ? (r.ward === 'Thane West' ? 'Thane' : 'Kurla') : 'Haveli',
      village: r.ward,
      ward: r.ward,
      complainant_name: `Citizen ${id}`,
      complainant_contact: `+91 98${String(20000000 + id * 12345).slice(0, 8)}`,
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      before_image_url: `/uploads/seed-before-${id}.svg`,
      after_image_url: r.status === 'Resolved' ? `/uploads/seed-after-${id}.svg` : null,
      status: r.status,
      confirmations: r.confirmations || 1,
      exif_verified: Boolean(r.exif_verified),
      exif_timestamp: r.exif_verified ? created_at.toISOString().slice(0, 19).replace('T', ' ') : null,
      aqi_reading: r.aqi_reading || null,
      resolution_notes: r.resolution_notes || null,
      created_at,
      resolved_at,
    };
  });
  nextId = memReports.length + 1;
  persistMemStore();
}
initMemStore();

// ── Query Engine for Local Store Fallback ────────────────────────────────────
async function memQuery(sql, args = []) {
  const norm = sql.trim().replace(/\s+/g, ' ');

  // Ticket tracking lookup: WHERE ticket_number = ? OR id = ? OR complainant_contact = ?
  if (norm.includes('ticket_number = ?') || (norm.includes('complainant_contact = ?') && norm.includes('reports'))) {
    const rawVal = String(args[0] || '').trim();
    const cleanSearch = rawVal.replace(/^[#\s]+|[#\s]+$/g, '').trim().toLowerCase();
    const digitsOnly = cleanSearch.replace(/\D/g, '');
    const numVal = (!isNaN(Number(cleanSearch)) && Number(cleanSearch) > 0 && Number(cleanSearch) < 1000000) ? Number(cleanSearch) : -1;

    const found = memReports.filter(r => {
      const tNo = String(r.ticket_number || '').trim().toLowerCase();
      const matchTicket = tNo === cleanSearch || tNo.includes(cleanSearch) || (cleanSearch.length >= 4 && tNo.endsWith(cleanSearch));
      const matchId = (r.id === numVal && numVal > 0);
      const contactDigits = String(r.complainant_contact || '').replace(/\D/g, '');
      const matchContact = digitsOnly.length >= 7 && (
        contactDigits.includes(digitsOnly) ||
        digitsOnly.includes(contactDigits) ||
        (digitsOnly.length >= 10 && contactDigits.endsWith(digitsOnly.slice(-10)))
      );
      return matchTicket || matchId || matchContact;
    });
    return [found];
  }

  // 1. SELECT * FROM reports WHERE 1=1 ...
  if (norm.startsWith('SELECT * FROM reports WHERE 1=1')) {
    let res = [...memReports];
    let argIdx = 0;

    if (norm.includes('category = ?')) {
      const cat = args[argIdx++];
      res = res.filter(r => r.category === cat);
    }
    if (norm.includes('status = ?')) {
      const st = args[argIdx++];
      res = res.filter(r => r.status === st);
    }
    if (norm.includes('state = ?')) {
      const stateVal = String(args[argIdx++] || '').toLowerCase();
      res = res.filter(r => String(r.state || 'Maharashtra').toLowerCase() === stateVal);
    }
    if (norm.includes('ward = ?')) {
      const wd = args[argIdx++];
      res = res.filter(r => r.ward === wd);
    }
    if (norm.includes('INTERVAL 1 DAY')) {
      const dayAgo = Date.now() - 86400000;
      res = res.filter(r => new Date(r.created_at).getTime() >= dayAgo);
    } else if (norm.includes('BETWEEN 20 AND 23')) {
      res = res.filter(r => {
        const h = new Date(r.created_at).getHours();
        return (h >= 20 && h <= 23) || (h >= 0 && h <= 5);
      });
    } else if (norm.includes('INTERVAL 7 DAY')) {
      const weekAgo = Date.now() - 7 * 86400000;
      res = res.filter(r => r.status !== 'Resolved' && new Date(r.created_at).getTime() <= weekAgo);
    }

    res.sort((a, b) => b.confirmations - a.confirmations || new Date(b.created_at) - new Date(a.created_at));
    return [res];
  }

  // 2. Nearby reports bounding box
  if (norm.includes('latitude BETWEEN ? AND ?') && norm.includes('status != \'Resolved\'')) {
    const [minLat, maxLat, minLng, maxLng, category] = args;
    let res = memReports.filter(r =>
      r.status !== 'Resolved' &&
      r.latitude >= minLat && r.latitude <= maxLat &&
      r.longitude >= minLng && r.longitude <= maxLng
    );
    if (category) res = res.filter(r => r.category === category);
    return [res];
  }

  // 3. Single report: SELECT * FROM reports WHERE id = ?
  if (norm.startsWith('SELECT * FROM reports WHERE id = ?')) {
    const id = Number(args[0]);
    const found = memReports.filter(r => r.id === id);
    return [found];
  }

  // 4. Single report: SELECT id, confirmations FROM reports WHERE id = ?
  if (norm.startsWith('SELECT id, confirmations FROM reports WHERE id = ?')) {
    const id = Number(args[0]);
    const found = memReports.filter(r => r.id === id).map(r => ({ id: r.id, confirmations: r.confirmations }));
    return [found];
  }

  // 5. Single report: SELECT id, status... FROM reports WHERE id = ?
  if (norm.startsWith('SELECT id, status') && norm.includes('FROM reports WHERE id = ?')) {
    const id = Number(args[0]);
    const found = memReports.filter(r => r.id === id).map(r => ({ id: r.id, status: r.status, resolution_notes: r.resolution_notes }));
    return [found];
  }

  // 6. Single report confirmations: SELECT confirmations FROM reports WHERE id = ?
  if (norm.startsWith('SELECT confirmations FROM reports WHERE id = ?')) {
    const id = Number(args[0]);
    const found = memReports.filter(r => r.id === id).map(r => ({ confirmations: r.confirmations }));
    return [found];
  }

  // 7. INSERT INTO reports ...
  if (norm.startsWith('INSERT INTO reports')) {
    let newReport;
    if (args.length >= 15) {
      // Extended fields: ticket_number, title, description, category, state, district, taluka, village, ward, complainant_name, complainant_contact, latitude, longitude, before_image_url, exif_verified, exif_timestamp, aqi_reading
      const [
        ticket_number, title, description, category, state, district, taluka, village, ward,
        complainant_name, complainant_contact, latitude, longitude,
        before_image_url, exif_verified, exif_timestamp, aqi_reading
      ] = args;

      newReport = {
        id: nextId++,
        ticket_number,
        title,
        description,
        category,
        state: state || 'Maharashtra',
        district: district || 'Pune',
        taluka: taluka || 'Haveli',
        village: village || ward,
        ward,
        complainant_name: complainant_name || 'Citizen',
        complainant_contact: complainant_contact || '',
        latitude: Number(latitude),
        longitude: Number(longitude),
        before_image_url,
        after_image_url: null,
        status: 'Reported',
        confirmations: 1,
        exif_verified: Boolean(exif_verified),
        exif_timestamp: exif_timestamp || null,
        aqi_reading: aqi_reading || null,
        resolution_notes: null,
        created_at: new Date(),
        resolved_at: null,
      };
    } else {
      const [
        title, description, category, ward, latitude, longitude,
        before_image_url, exif_verified, exif_timestamp, aqi_reading
      ] = args;

      newReport = {
        id: nextId++,
        ticket_number: `EP-2026-PUN-GB-${Math.floor(1000 + Math.random() * 9000)}`,
        title,
        description,
        category,
        district: 'Pune',
        taluka: 'Pune City',
        village: ward,
        ward,
        complainant_name: 'Citizen',
        complainant_contact: '',
        latitude: Number(latitude),
        longitude: Number(longitude),
        before_image_url,
        after_image_url: null,
        status: 'Reported',
        confirmations: 1,
        exif_verified: Boolean(exif_verified),
        exif_timestamp: exif_timestamp || null,
        aqi_reading: aqi_reading || null,
        resolution_notes: null,
        created_at: new Date(),
        resolved_at: null,
      };
    }

    memReports.unshift(newReport);
    persistMemStore();
    return [{ insertId: newReport.id }];
  }

  // 8. INSERT INTO confirmations
  if (norm.startsWith('INSERT INTO confirmations')) {
    const [report_id, voter_fingerprint] = args;
    const key = `${report_id}:${voter_fingerprint}`;
    if (memConfirmations.has(key)) {
      const err = new Error('Duplicate entry');
      err.code = 'ER_DUP_ENTRY';
      throw err;
    }
    memConfirmations.add(key);
    return [{ insertId: Date.now() }];
  }

  // 9. UPDATE reports SET confirmations = confirmations + 1
  if (norm.startsWith('UPDATE reports SET confirmations = confirmations + 1')) {
    const id = Number(args[0]);
    const rep = memReports.find(r => r.id === id);
    if (rep) {
      rep.confirmations += 1;
      persistMemStore();
    }
    return [{ affectedRows: rep ? 1 : 0 }];
  }

  // 10. UPDATE reports SET status = 'Resolved' ...
  if (norm.startsWith('UPDATE reports') && norm.includes("status = 'Resolved'")) {
    const [after_image_url, resolution_notes, id] = args;
    const rep = memReports.find(r => r.id === Number(id));
    if (rep) {
      rep.status = 'Resolved';
      rep.after_image_url = after_image_url;
      rep.resolution_notes = resolution_notes;
      rep.resolved_at = new Date();
      persistMemStore();
    }
    return [{ affectedRows: rep ? 1 : 0 }];
  }

  // 10b. UPDATE reports SET citizen_verified ...
  if (norm.startsWith('UPDATE reports') && norm.toLowerCase().includes('citizen_verified')) {
    if (norm.toLowerCase().includes('disputed')) {
      const [feedback, disputeAudit, id] = args;
      const rep = memReports.find(r => r.id === Number(id));
      if (rep) {
        rep.citizen_verified = 'Disputed';
        rep.status = 'In Progress';
        rep.reopen_count = (rep.reopen_count || 0) + 1;
        rep.citizen_feedback = feedback;
        rep.resolution_notes = (rep.resolution_notes || '') + disputeAudit;
        persistMemStore();
      }
      return [{ affectedRows: rep ? 1 : 0 }];
    } else {
      const [feedback, id] = args;
      const rep = memReports.find(r => r.id === Number(id));
      if (rep) {
        rep.citizen_verified = 'Confirmed';
        rep.citizen_feedback = feedback;
        persistMemStore();
      }
      return [{ affectedRows: rep ? 1 : 0 }];
    }
  }

  // 10c. UPDATE reports SET status = ?, resolution_notes = CONCAT...
  if (norm.startsWith('UPDATE reports') && norm.toLowerCase().includes('set status = ?')) {
    const [status, updatedNotes, id] = args;
    const rep = memReports.find(r => r.id === Number(id));
    if (rep) {
      rep.status = status;
      rep.resolution_notes = (rep.resolution_notes ? rep.resolution_notes + '\n' : '') + updatedNotes;
      persistMemStore();
    }
    return [{ affectedRows: rep ? 1 : 0 }];
  }

  // 11. Analytics KPI summary
  if (norm.includes('COUNT(*) AS total') || (norm.includes('resolution_rate') && norm.includes('total'))) {
    const total = memReports.length;
    const reported = memReports.filter(r => r.status === 'Reported').length;
    const in_progress = memReports.filter(r => r.status === 'In Progress').length;
    const resolved = memReports.filter(r => r.status === 'Resolved').length;
    const total_confirmations = memReports.reduce((s, r) => s + (r.confirmations || 0), 0);
    const exif_verified_count = memReports.filter(r => r.exif_verified).length;
    const aqiItems = memReports.filter(r => r.aqi_reading !== null).map(r => r.aqi_reading);
    const avg_aqi = aqiItems.length ? Math.round(aqiItems.reduce((s, v) => s + v, 0) / aqiItems.length) : null;
    const resolution_rate = total ? Math.round((resolved / total) * 1000) / 10 : 0;

    return [[{
      total,
      reported,
      in_progress,
      resolved,
      total_confirmations,
      exif_verified_count,
      avg_aqi,
      resolution_rate,
    }]];
  }

  // 12. Analytics category breakdown
  if (norm.includes('GROUP BY category')) {
    const cats = {};
    for (const r of memReports) {
      if (!cats[r.category]) cats[r.category] = { category: r.category, total: 0, resolved: 0, confSum: 0, aqiSum: 0, aqiCount: 0 };
      cats[r.category].total += 1;
      if (r.status === 'Resolved') cats[r.category].resolved += 1;
      cats[r.category].confSum += r.confirmations || 0;
      if (r.aqi_reading) {
        cats[r.category].aqiSum += r.aqi_reading;
        cats[r.category].aqiCount += 1;
      }
    }
    const breakdown = Object.values(cats).map(c => ({
      category: c.category,
      total: c.total,
      resolved: c.resolved,
      avg_confirmations: c.total ? Math.round((c.confSum / c.total) * 10) / 10 : 0,
      avg_aqi: c.aqiCount ? Math.round(c.aqiSum / c.aqiCount) : null,
    })).sort((a, b) => b.total - a.total);

    return [breakdown];
  }

  // 13. Analytics ward breakdown
  if (norm.includes('GROUP BY ward')) {
    const wards = {};
    for (const r of memReports) {
      if (!wards[r.ward]) {
        wards[r.ward] = { ward: r.ward, total: 0, reported: 0, in_progress: 0, resolved: 0, turnSum: 0, turnCount: 0 };
      }
      wards[r.ward].total += 1;
      if (r.status === 'Reported') wards[r.ward].reported += 1;
      if (r.status === 'In Progress') wards[r.ward].in_progress += 1;
      if (r.status === 'Resolved') {
        wards[r.ward].resolved += 1;
        if (r.resolved_at && r.created_at) {
          const hours = (new Date(r.resolved_at) - new Date(r.created_at)) / 3600000;
          wards[r.ward].turnSum += hours;
          wards[r.ward].turnCount += 1;
        }
      }
    }
    const wardStats = Object.values(wards).map(w => ({
      ward: w.ward,
      total: w.total,
      reported: w.reported,
      in_progress: w.in_progress,
      resolved: w.resolved,
      resolution_rate: w.total ? Math.round((w.resolved / w.total) * 1000) / 10 : 0,
      avg_turnaround_hours: w.turnCount ? Math.round((w.turnSum / w.turnCount) * 10) / 10 : 18.5,
    })).sort((a, b) => b.resolution_rate - a.resolution_rate || b.total - a.total);

    return [wardStats];
  }

  // 14. TRUNCATE / Maintenance
  if (norm.includes('TRUNCATE') || norm.includes('FOREIGN_KEY_CHECKS')) {
    if (norm.includes('TRUNCATE TABLE reports')) initMemStore();
    if (norm.includes('TRUNCATE TABLE confirmations')) memConfirmations.clear();
    return [[]];
  }

  return [[]];
}

// ── Exported Pool Interface ──────────────────────────────────────────────────
const pool = {
  async query(sql, args) {
    if (rawPool) {
      try {
        const res = await rawPool.query(sql, args);
        const trimmed = (typeof sql === 'string' ? sql.trim().toUpperCase() : '');
        if (trimmed.startsWith('INSERT') || trimmed.startsWith('UPDATE') || trimmed.startsWith('DELETE')) {
          try {
            await memQuery(sql, args);
            if (trimmed.startsWith('INSERT') && res && res[0] && res[0].insertId && memReports.length > 0) {
              memReports[0].id = res[0].insertId;
              persistMemStore();
            }
          } catch (_e) {}
        }
        return res;
      } catch (err) {
        console.warn('[DB] MySQL query error, using local fallback store:', err.message);
        return memQuery(sql, args);
      }
    }
    return memQuery(sql, args);
  },
  memQuery,
  async getConnection() {
    if (rawPool) {
      try {
        return await rawPool.getConnection();
      } catch (err) {
        console.warn('[DB] getConnection error, using stub:', err.message);
      }
    }
    return {
      release() {},
      async query(sql, args) { return pool.query(sql, args); }
    };
  },
  async end() {
    if (rawPool) return rawPool.end();
  }
};

module.exports = pool;
