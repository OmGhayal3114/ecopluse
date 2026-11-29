// server/seed/seedData.js
// Seeds 20 realistic Pune/Mumbai pollution reports with SVG placeholder images

'use strict';

const path = require('path');
const fs   = require('fs');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

// ── SVG placeholder image generator ─────────────────────────────────────────
const UPLOADS_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

/** Colour per category */
const CATEGORY_COLORS = {
  'Garbage Burning':   { bg: '#1a0a00', smoke: '#888', label: '#F59E0B' },
  'Construction Dust': { bg: '#1a1200', smoke: '#d4b483', label: '#F59E0B' },
  'Industrial Smoke':  { bg: '#0a0a1a', smoke: '#6688aa', label: '#6366F1' },
  'Illegal Dumping':   { bg: '#0a1a00', smoke: '#88aa66', label: '#10B981' },
};

/** Colour per status */
const STATUS_COLORS = {
  'Reported':    '#EF4444',
  'In Progress': '#F59E0B',
  'Resolved':    '#10B981',
};

function generateSVG(category, status, label) {
  const c = CATEGORY_COLORS[category] || CATEGORY_COLORS['Garbage Burning'];
  const sc = STATUS_COLORS[status] || '#888';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">
  <rect width="600" height="400" fill="${c.bg}"/>
  <!-- smoke plumes -->
  <ellipse cx="200" cy="180" rx="60" ry="90" fill="${c.smoke}" opacity="0.5"/>
  <ellipse cx="250" cy="140" rx="50" ry="80" fill="${c.smoke}" opacity="0.4"/>
  <ellipse cx="350" cy="170" rx="70" ry="100" fill="${c.smoke}" opacity="0.45"/>
  <!-- ground -->
  <rect x="0" y="310" width="600" height="90" fill="#111"/>
  <!-- status badge -->
  <rect x="16" y="16" width="130" height="30" rx="8" fill="${sc}" opacity="0.9"/>
  <text x="81" y="36" font-family="Inter,sans-serif" font-size="13" fill="white" text-anchor="middle">${status}</text>
  <!-- category label -->
  <text x="300" y="360" font-family="Inter,sans-serif" font-size="18" fill="${c.label}" text-anchor="middle" font-weight="bold">${category}</text>
  <!-- ward label -->
  <text x="300" y="385" font-family="Inter,sans-serif" font-size="13" fill="#94A3B8" text-anchor="middle">${label}</text>
</svg>`;
}

function saveSVG(filename, svg) {
  const p = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(p)) fs.writeFileSync(p, svg, 'utf8');
  return `/uploads/${filename}`;
}

// ── Seed data ────────────────────────────────────────────────────────────────
const REPORTS = [
  // ─── PUNE ────────────────────────────────────────────────────────────────
  {
    title:       'Open garbage burning near Kothrud depot',
    description: 'Large pile of mixed waste being openly burned near the PMPML bus depot, thick black smoke billowing towards residential areas since early morning.',
    category:    'Garbage Burning',
    ward:        'Kothrud',
    latitude:    18.5074,
    longitude:   73.8077,
    status:      'Reported',
    confirmations: 7,
    aqi_reading:   168,
    exif_verified: false,
  },
  {
    title:       'Construction dust cloud on Baner road',
    description: 'Uncovered excavation site on the main Baner–Pashan road creating severe dust hazard for commuters. No water sprinklers deployed despite PMC mandate.',
    category:    'Construction Dust',
    ward:        'Baner',
    latitude:    18.5590,
    longitude:   73.7868,
    status:      'In Progress',
    confirmations: 12,
    aqi_reading:   142,
    exif_verified: true,
  },
  {
    title:       'Industrial effluent smoke — Hinjawadi Phase 2',
    description: 'Factory chimney emitting dense yellowish smoke throughout the night shift. Residents report stinging eyes and respiratory irritation.',
    category:    'Industrial Smoke',
    ward:        'Hinjawadi',
    latitude:    18.5912,
    longitude:   73.7889,
    status:      'Reported',
    confirmations: 15,
    aqi_reading:   201,
    exif_verified: true,
  },
  {
    title:       'Illegal dumping on Hadapsar–Solapur highway shoulder',
    description: 'Construction debris and chemical waste bags dumped illegally along a 200-metre stretch of highway shoulder near the toll naka.',
    category:    'Illegal Dumping',
    ward:        'Hadapsar',
    latitude:    18.5020,
    longitude:   73.9360,
    status:      'Resolved',
    confirmations: 9,
    aqi_reading:   89,
    exif_verified: false,
    resolution_notes: 'PMC cleanup crew cleared the debris on 25-Nov-2026. Area marked for regular surveillance.',
  },
  {
    title:       'Evening garbage pyre — Viman Nagar lane 7',
    description: 'Residents burning household garbage mixed with plastic bags in an open plot every evening causing AQI spikes in the neighbourhood.',
    category:    'Garbage Burning',
    ward:        'Viman Nagar',
    latitude:    18.5679,
    longitude:   73.9143,
    status:      'In Progress',
    confirmations: 6,
    aqi_reading:   155,
    exif_verified: false,
  },
  {
    title:       'Metro rail construction dust — Shivajinagar',
    description: 'Metro pillar-casting work without adequate dust suppression. Fine particulate matter settling on shops and vehicles along FC Road.',
    category:    'Construction Dust',
    ward:        'Shivajinagar',
    latitude:    18.5308,
    longitude:   73.8474,
    status:      'Reported',
    confirmations: 20,
    aqi_reading:   179,
    exif_verified: true,
  },
  {
    title:       'Industrial boiler smoke — Pimpri MIDC',
    description: 'Two industrial units running outdated coal boilers with no scrubbers. Smoke exceeds permissible limits as measured by portable sensor.',
    category:    'Industrial Smoke',
    ward:        'Pimpri',
    latitude:    18.6298,
    longitude:   73.7997,
    status:      'Reported',
    confirmations: 11,
    aqi_reading:   223,
    exif_verified: true,
  },
  {
    title:       'Nullah-side illegal dumping — Yerawada',
    description: 'Household and medical waste bags dumped beside the Mula river tributary. Risk of water contamination and vector breeding during monsoon.',
    category:    'Illegal Dumping',
    ward:        'Yerawada',
    latitude:    18.5436,
    longitude:   73.8820,
    status:      'In Progress',
    confirmations: 8,
    aqi_reading:   null,
    exif_verified: false,
  },
  {
    title:       'Stubble burning — Kondhwa agricultural patch',
    description: 'Farmers burning crop residue on the urban fringe of Kondhwa. Visible from 2 km, AQI monitor at Bharati hospital spiked to 195.',
    category:    'Garbage Burning',
    ward:        'Kondhwa',
    latitude:    18.4710,
    longitude:   73.8763,
    status:      'Resolved',
    confirmations: 5,
    aqi_reading:   195,
    exif_verified: false,
    resolution_notes: 'Maharashtra Pollution Control Board issued notice. Burning stopped after two days.',
  },
  {
    title:       'Dust from unmaintained road — Kharadi IT Park',
    description: 'Broken road surface near Kharadi bypass causes daily dust storm during peak traffic. No maintenance work in past 8 months.',
    category:    'Construction Dust',
    ward:        'Kharadi',
    latitude:    18.5516,
    longitude:   73.9436,
    status:      'Reported',
    confirmations: 14,
    aqi_reading:   133,
    exif_verified: false,
  },
  // ─── MUMBAI ──────────────────────────────────────────────────────────────
  {
    title:       'Dharavi workshop cluster — industrial smoke',
    description: 'Multiple leather-tanning and recycling units burning waste materials in the open. Toxic fumes reported by school children nearby.',
    category:    'Industrial Smoke',
    ward:        'Dharavi',
    latitude:    19.0407,
    longitude:   72.8530,
    status:      'Reported',
    confirmations: 18,
    aqi_reading:   245,
    exif_verified: true,
  },
  {
    title:       'Deonar dumping ground fire',
    description: 'Spontaneous fire at the Deonar municipal landfill, visible from Chembur and Govandi. Acrid smoke spreading across eastern suburbs.',
    category:    'Garbage Burning',
    ward:        'Deonar',
    latitude:    19.0690,
    longitude:   72.9140,
    status:      'In Progress',
    confirmations: 32,
    aqi_reading:   312,
    exif_verified: true,
  },
  {
    title:       'Coastal road reclamation dust — Marine Drive',
    description: 'Reclamation and pile-driving work for coastal road project producing heavy dust. Footpath walkers and joggers highly affected.',
    category:    'Construction Dust',
    ward:        'Marine Lines',
    latitude:    18.9394,
    longitude:   72.8232,
    status:      'Resolved',
    confirmations: 10,
    aqi_reading:   118,
    exif_verified: true,
    resolution_notes: 'BMC installed water-misting screens along site perimeter. Dust levels reduced to acceptable limits.',
  },
  {
    title:       'Illegal chemical waste dump — Turbhe MIDC',
    description: 'Barrels of unidentified chemical waste abandoned near nullah inlet in Turbhe industrial area. Strong chemical odour reported.',
    category:    'Illegal Dumping',
    ward:        'Turbhe',
    latitude:    19.0640,
    longitude:   73.0199,
    status:      'In Progress',
    confirmations: 22,
    aqi_reading:   null,
    exif_verified: true,
  },
  {
    title:       'Open burning at Malad construction site',
    description: 'Site workers burning wood scrap and packaging material at night. Night-time AQI readings at the nearby sensor exceed 200.',
    category:    'Garbage Burning',
    ward:        'Malad',
    latitude:    19.1870,
    longitude:   72.8480,
    status:      'Reported',
    confirmations: 4,
    aqi_reading:   188,
    exif_verified: false,
  },
  {
    title:       'BKC metro construction dust cloud',
    description: 'Soil excavation for metro line 3 extension at BKC without adequate dust suppression. Office workers report dusty interiors.',
    category:    'Construction Dust',
    ward:        'Bandra Kurla Complex',
    latitude:    19.0680,
    longitude:   72.8694,
    status:      'In Progress',
    confirmations: 16,
    aqi_reading:   161,
    exif_verified: true,
  },
  {
    title:       'Taloja MIDC factory smoke — night shift',
    description: 'Chemical plant in Taloja MIDC emitting grey smoke continuously after midnight. MPCB sensor data correlates with spike at 02:00.',
    category:    'Industrial Smoke',
    ward:        'Taloja',
    latitude:    19.0295,
    longitude:   73.1020,
    status:      'Reported',
    confirmations: 9,
    aqi_reading:   218,
    exif_verified: false,
  },
  {
    title:       'Navi Mumbai hill-slope illegal dumping',
    description: 'Construction rubble and domestic waste dumped on natural hillslope forest area near Kharghar. Fire risk during summer.',
    category:    'Illegal Dumping',
    ward:        'Kharghar',
    latitude:    19.0474,
    longitude:   73.0658,
    status:      'Resolved',
    confirmations: 7,
    aqi_reading:   null,
    exif_verified: false,
    resolution_notes: 'NMMC deployed JCB to clear debris. Forest department planted saplings at the site.',
  },
  {
    title:       'Slum garbage pile fire — Dharavi cross lane',
    description: 'Residents set fire to uncollected garbage pile after two weeks of no collection. Fire spread to adjacent polythene storage.',
    category:    'Garbage Burning',
    ward:        'Dharavi',
    latitude:    19.0421,
    longitude:   72.8552,
    status:      'Resolved',
    confirmations: 13,
    aqi_reading:   199,
    exif_verified: false,
    resolution_notes: 'BMC garbage collection frequency increased to daily. Fire safely extinguished.',
  },
  {
    title:       'Cement truck spillage dust — Thane Ghodbunder Road',
    description: 'Uncovered cement trucks spilling dry cement powder on road. Vehicles and pedestrians coated in white dust.',
    category:    'Construction Dust',
    ward:        'Thane West',
    latitude:    19.2403,
    longitude:   72.9777,
    status:      'In Progress',
    confirmations: 11,
    aqi_reading:   147,
    exif_verified: true,
  },
];

// Ensure placeholder SVG files exist immediately
function ensureSeedImages() {
  for (let i = 0; i < REPORTS.length; i++) {
    const r = REPORTS[i];
    const beforeFilename = `seed-before-${i + 1}.svg`;
    saveSVG(beforeFilename, generateSVG(r.category, r.status, r.ward));

    if (r.status === 'Resolved') {
      const afterFilename = `seed-after-${i + 1}.svg`;
      saveSVG(afterFilename, generateSVG(r.category, 'Resolved', `${r.ward} — Cleaned`));
    }
  }
}
ensureSeedImages();

// ── Main seeding function ─────────────────────────────────────────────────────
async function seed() {
  console.log('\n🌱 EcoPulse — Starting database seed...\n');
  ensureSeedImages();

  let pool;
  try {
    pool = require('../config/db');
  } catch (e) {
    console.error('Cannot load db:', e.message);
    return;
  }

  try {
    // Clear existing data
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    await pool.query('TRUNCATE TABLE confirmations');
    await pool.query('TRUNCATE TABLE reports');
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('   ✓ Cleared existing data');

    for (let i = 0; i < REPORTS.length; i++) {
      const r = REPORTS[i];
      const beforeUrl = `/uploads/seed-before-${i + 1}.svg`;
      const afterUrl = r.status === 'Resolved' ? `/uploads/seed-after-${i + 1}.svg` : null;

      const daysAgo   = Math.floor(Math.random() * 30);
      const hoursAgo  = Math.floor(Math.random() * 24);
      const createdAt = new Date(Date.now() - (daysAgo * 86400 + hoursAgo * 3600) * 1000);

      const [result] = await pool.query(
        `INSERT INTO reports
           (title, description, category, ward, latitude, longitude,
            before_image_url, after_image_url, status, confirmations,
            exif_verified, aqi_reading, resolution_notes,
            created_at, resolved_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.title, r.description, r.category, r.ward,
          r.latitude, r.longitude,
          beforeUrl, afterUrl,
          r.status, r.confirmations,
          r.exif_verified ? 1 : 0,
          r.aqi_reading || null,
          r.resolution_notes || null,
          createdAt,
          r.status === 'Resolved' ? new Date() : null,
        ]
      );

      const reportId = result.insertId;
      for (let v = 0; v < r.confirmations - 1; v++) {
        try {
          await pool.query(
            'INSERT INTO confirmations (report_id, voter_fingerprint) VALUES (?, ?)',
            [reportId, `seed-voter-${i}-${v}`]
          );
        } catch (_) { /* skip dup */ }
      }

      console.log(`   ✓ [${String(i + 1).padStart(2, '0')}] "${r.title.slice(0, 60)}..." — ${r.status}`);
    }

    console.log(`\n✅ Seeding complete! Inserted ${REPORTS.length} reports.\n`);
  } catch (err) {
    console.warn('\nℹ️ Seed notice:', err.message);
    console.log('   (If MySQL is running, make sure schema.sql has been imported into ecopulse db)');
  }
}

if (require.main === module) {
  seed();
}

module.exports = { seed, REPORTS, generateSVG, saveSVG, ensureSeedImages };
