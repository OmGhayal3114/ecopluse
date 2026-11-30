// server/seed/reportsData.js
// Standalone seed reports and SVG generation utilities

'use strict';

const path = require('path');
const fs   = require('fs');

const UPLOADS_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const CATEGORY_COLORS = {
  'Garbage Burning':   { bg: '#1a0a00', smoke: '#888', label: '#F59E0B' },
  'Construction Dust': { bg: '#1a1200', smoke: '#d4b483', label: '#F59E0B' },
  'Industrial Smoke':  { bg: '#0a0a1a', smoke: '#6688aa', label: '#6366F1' },
  'Illegal Dumping':   { bg: '#0a1a00', smoke: '#88aa66', label: '#10B981' },
};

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
  <ellipse cx="200" cy="180" rx="60" ry="90" fill="${c.smoke}" opacity="0.5"/>
  <ellipse cx="250" cy="140" rx="50" ry="80" fill="${c.smoke}" opacity="0.4"/>
  <ellipse cx="350" cy="170" rx="70" ry="100" fill="${c.smoke}" opacity="0.45"/>
  <rect x="0" y="310" width="600" height="90" fill="#111"/>
  <rect x="16" y="16" width="130" height="30" rx="8" fill="${sc}" opacity="0.9"/>
  <text x="81" y="36" font-family="Inter,sans-serif" font-size="13" fill="white" text-anchor="middle">${status}</text>
  <text x="300" y="360" font-family="Inter,sans-serif" font-size="18" fill="${c.label}" text-anchor="middle" font-weight="bold">${category}</text>
  <text x="300" y="385" font-family="Inter,sans-serif" font-size="13" fill="#94A3B8" text-anchor="middle">${label}</text>
</svg>`;
}

function saveSVG(filename, svg) {
  const p = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(p)) fs.writeFileSync(p, svg, 'utf8');
  return `/uploads/${filename}`;
}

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
    latitude:    18.4967,
    longitude:   73.9417,
    status:      'Reported',
    confirmations: 4,
    aqi_reading:   null,
    exif_verified: false,
  },
  {
    title:       'Heavy smoke emission from metal casting unit in Bhosari MIDC',
    description: 'Unfiltered stack emissions from a small-scale foundry in Bhosari industrial area blanket surrounding residential pockets in dark soot.',
    category:    'Industrial Smoke',
    ward:        'Bhosari',
    latitude:    18.6298,
    longitude:   73.8478,
    status:      'In Progress',
    confirmations: 19,
    aqi_reading:   225,
    exif_verified: true,
  },
  {
    title:       'Biomedical & plastic waste dump on canal bank',
    description: 'Syringes, medicine packaging and heavy plastic sacks piled up and scattered along the Mutha right-bank canal behind residential societies.',
    category:    'Illegal Dumping',
    ward:        'Swargate',
    latitude:    18.5018,
    longitude:   73.8636,
    status:      'Resolved',
    confirmations: 9,
    aqi_reading:   115,
    exif_verified: true,
    resolution_notes: 'PMC Solid Waste team cleared 4 truckloads; fenced canal bank and installed CCTV notice boards.',
  },
  {
    title:       'Nightly dry-leaf burning along Viman Nagar joggers park',
    description: 'Park maintenance staff burning accumulated leaves and plastic cups every evening around 9 PM, causing heavy smog in surrounding housing societies.',
    category:    'Garbage Burning',
    ward:        'Viman Nagar',
    latitude:    18.5679,
    longitude:   73.9143,
    status:      'Reported',
    confirmations: 6,
    aqi_reading:   155,
    exif_verified: false,
  },
  {
    title:       'Dust bowl at Wakad flyover underpass construction',
    description: 'Continuous heavy truck movement with uncovered earth loads. Ambient air hazy throughout daytime; roadside shopkeepers wearing masks.',
    category:    'Construction Dust',
    ward:        'Wakad',
    latitude:    18.5987,
    longitude:   73.7628,
    status:      'In Progress',
    confirmations: 11,
    aqi_reading:   178,
    exif_verified: false,
  },
  {
    title:       'Plastic scrap burning in Katraj ghat fringe',
    description: 'Informal scrap recyclers burning cable insulation and polyvinyl waste in an abandoned quarry pit behind Katraj snake park.',
    category:    'Garbage Burning',
    ward:        'Katraj',
    latitude:    18.4529,
    longitude:   73.8553,
    status:      'Reported',
    confirmations: 8,
    aqi_reading:   189,
    exif_verified: true,
  },
  {
    title:       'Demolition dust from old textile mill redevelopment',
    description: 'Hydraulic breakers demolishing multi-storey factory without perimeter dust sheets or misting guns. Surrounding schools impacted.',
    category:    'Construction Dust',
    ward:        'Shivajinagar',
    latitude:    18.5314,
    longitude:   73.8446,
    status:      'Resolved',
    confirmations: 22,
    aqi_reading:   98,
    exif_verified: true,
    resolution_notes: 'Stop-work notice issued by MPCB until anti-smog guns and 30-ft green mesh screens were commissioned on-site.',
  },
  {
    title:       'Chakan auto-component painting emissions',
    description: 'Volatile organic solvent fumes vented directly at ground level by unorganised paint booths during afternoon shifts.',
    category:    'Industrial Smoke',
    ward:        'Chakan',
    latitude:    18.7597,
    longitude:   73.8580,
    status:      'Reported',
    confirmations: 5,
    aqi_reading:   210,
    exif_verified: false,
  },

  // ─── MUMBAI & MMR ────────────────────────────────────────────────────────
  {
    title:       'Deonar dumping ground peripheral smouldering',
    description: 'Persistent low-intensity methane and waste fire on eastern ridge of Deonar landfill emitting acrid white smoke across Govandi and Chembur.',
    category:    'Garbage Burning',
    ward:        'Deonar',
    latitude:    19.0657,
    longitude:   72.9234,
    status:      'In Progress',
    confirmations: 34,
    aqi_reading:   285,
    exif_verified: true,
  },
  {
    title:       'Coastal road reclamation stone-crushing dust',
    description: 'Crusher unit operating without water atomisers near Marine Drive interchange; fine silica dust coating promenade and parked vehicles.',
    category:    'Construction Dust',
    ward:        'Marine Lines',
    latitude:    18.9438,
    longitude:   72.8232,
    status:      'In Progress',
    confirmations: 16,
    aqi_reading:   165,
    exif_verified: true,
  },
  {
    title:       'TTC industrial area chemical smell & flare stack',
    description: 'Dye manufacturing plant emitting pungent sulfurous gas cloud during early morning hours; visible purple flare from auxiliary stack.',
    category:    'Industrial Smoke',
    ward:        'Turbhe',
    latitude:    19.0833,
    longitude:   73.0167,
    status:      'Reported',
    confirmations: 21,
    aqi_reading:   240,
    exif_verified: true,
  },
  {
    title:       'Debris dumping in Malad mangrove buffer zone',
    description: 'Dumper trucks unloading foundation rubble directly into CRZ-I mangrove patch under cover of darkness along Marve road link.',
    category:    'Illegal Dumping',
    ward:        'Malad',
    latitude:    19.1864,
    longitude:   72.8484,
    status:      'Reported',
    confirmations: 13,
    aqi_reading:   null,
    exif_verified: true,
  },
  {
    title:       'Leather tanning scrap incineration in 60 Feet Road lane',
    description: 'Micro-units burning chromium-treated leather shavings and glue tins in narrow alleyways, producing foul pungent black fumes.',
    category:    'Garbage Burning',
    ward:        'Dharavi',
    latitude:    19.0434,
    longitude:   72.8567,
    status:      'Reported',
    confirmations: 18,
    aqi_reading:   260,
    exif_verified: false,
  },
  {
    title:       'High-rise tower construction without perimeter curtains',
    description: '45-storey residential tower casting concrete and plastering without wind screens; constant dust plume drifting into metro station.',
    category:    'Construction Dust',
    ward:        'Bandra Kurla Complex',
    latitude:    19.0600,
    longitude:   72.8680,
    status:      'Resolved',
    confirmations: 27,
    aqi_reading:   105,
    exif_verified: true,
    resolution_notes: 'BMC K-East ward imposed fine; developer installed 100% monofilament netting and dry-sweep extraction.',
  },
  {
    title:       'Petrochemical flare over-emission — Taloja MIDC',
    description: 'Industrial estate flare burning intensely with unburnt hydrocarbon smoke plume stretching towards Kharghar hills.',
    category:    'Industrial Smoke',
    ward:        'Taloja',
    latitude:    19.0833,
    longitude:   73.1167,
    status:      'In Progress',
    confirmations: 8,
    aqi_reading:   218,
    exif_verified: true,
  },
  {
    title:       'Quarry dust from stone mines along Kharghar hills',
    description: 'Unregulated rock blasting and vehicle convoys kicking up thick mineral dust affecting nearby educational campus and residential towers.',
    category:    'Construction Dust',
    ward:        'Kharghar',
    latitude:    19.0438,
    longitude:   73.0694,
    status:      'Reported',
    confirmations: 7,
    aqi_reading:   152,
    exif_verified: false,
  },
  {
    title:       'Slum clearance debris dumped along Thane creek wetland',
    description: 'Tons of broken brick, tiles and rusted corrugated iron sheets dumped right on the intertidal mudflat edge.',
    category:    'Illegal Dumping',
    ward:        'Thane West',
    latitude:    19.2183,
    longitude:   72.9781,
    status:      'Resolved',
    confirmations: 14,
    aqi_reading:   92,
    exif_verified: true,
    resolution_notes: 'Thane Municipal Corporation cleared 120 tonnes of debris; installed warning boards with ₹50,000 fine notice.',
  },
];

function enrichReport(r, i) {
  const id = i + 1;
  const isMumbai = ['Dharavi', 'Deonar', 'Marine Lines', 'Turbhe', 'Malad', 'Bandra Kurla Complex', 'Taloja', 'Kharghar', 'Thane West'].includes(r.ward);
  const distCode = isMumbai ? (r.ward === 'Thane West' ? 'THA' : 'MUM') : 'PUN';
  const catCode  = r.category === 'Garbage Burning' ? 'GB'
                 : r.category === 'Construction Dust' ? 'CD'
                 : r.category === 'Industrial Smoke' ? 'IS'
                 : 'ID';
  const ticket_number = `EP-2026-${distCode}-${catCode}-${1000 + id * 43}`;
  const district = isMumbai ? (r.ward === 'Thane West' ? 'Thane' : 'Mumbai') : 'Pune';
  const taluka   = isMumbai ? (r.ward === 'Thane West' ? 'Thane' : 'Kurla') : 'Haveli';
  const village  = r.ward;
  const complainant_name = `Citizen ${id}`;
  const complainant_contact = `+91 98${String(20000000 + id * 12345).slice(0, 8)}`;

  return {
    ...r,
    id,
    ticket_number,
    district,
    taluka,
    village,
    complainant_name,
    complainant_contact
  };
}

function ensureSeedImages() {
  for (let i = 0; i < REPORTS.length; i++) {
    const r = REPORTS[i];
    const beforeFilename = `seed-before-${i + 1}.svg`;
    const beforeSVG = generateSVG(r.category, r.status, `${r.ward} — Initial Report`);
    saveSVG(beforeFilename, beforeSVG);

    if (r.status === 'Resolved') {
      const afterFilename = `seed-after-${i + 1}.svg`;
      const afterSVG = generateSVG(r.category, 'Resolved', `${r.ward} — Verified Remediation`);
      saveSVG(afterFilename, afterSVG);
    }
  }
}

module.exports = {
  REPORTS,
  CATEGORY_COLORS,
  STATUS_COLORS,
  generateSVG,
  saveSVG,
  enrichReport,
  ensureSeedImages
};
