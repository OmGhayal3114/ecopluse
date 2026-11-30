# 🌿 EcoPulse — Pollution Hotspot Reporter

A production-ready, full-stack civic-tech web application for community-driven pollution reporting, verification, and municipal accountability.

---

## ✨ Feature Highlights

| Feature | Details |
|---|---|
| **Live Map** | Leaflet.js with colour-coded custom markers (Reported/In Progress/Resolved) |
| **Heatmap Toggle** | Leaflet.heat intensity overlay driven by confirmation counts |
| **AI Category Suggestion** | Gemini 1.5 Flash vision analysis (heuristic fallback if no key) |
| **EXIF Verification** | GPS + timestamp extraction from photo metadata via exifr |
| **Live AQI** | Open-Meteo Air Quality API (graceful fallback to null) |
| **Duplicate Detection** | Haversine 50 m proximity check before submission |
| **Confirmation System** | Browser-fingerprinted one-click upvotes with de-duplication |
| **Authority Dashboard** | Sortable triage table + Before/After resolve modal |
| **Ward Analytics** | Chart.js bar + doughnut charts, responsiveness leaderboard with grades |
| **Seed Data** | 20 realistic Pune/Mumbai reports with SVG placeholder images |

---

## 🗂 Project Structure

```
ecopulse/
├── server/
│   ├── config/db.js              # MySQL connection pool (mysql2/promise)
│   ├── controllers/reportController.js
│   ├── middleware/upload.js      # Multer image storage + exifr extraction
│   ├── routes/reportRoutes.js
│   ├── seed/seedData.js          # 20 realistic seed reports
│   ├── schema.sql                # Complete MySQL DDL
│   └── server.js                 # Express app entry point
├── public/
│   ├── index.html                # SPA shell (4 views)
│   ├── css/styles.css            # Full civic-tech stylesheet
│   └── js/
│       ├── api.js                # Centralised fetch wrapper
│       ├── map.js                # Leaflet map, markers, heatmap
│       ├── report.js             # Form, dropzone, AI, geolocation
│       ├── admin.js              # Triage table, resolve modal
│       └── analytics.js         # Chart.js charts, leaderboard
├── uploads/                      # Uploaded evidence photos
├── .env.example
├── package.json
└── README.md
```

---

## ⚙️ Prerequisites

- **Node.js** ≥ 18.0.0
- **MySQL** ≥ 8.0 (or MariaDB ≥ 10.5)
- **npm** ≥ 9.0

---

## 🚀 Setup & Run

### 1 — Clone / navigate to the project

```bash
cd ecopulse
```

### 2 — Install dependencies

```bash
npm install
```

### 3 — Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
PORT=3000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=ecopulse
GEMINI_API_KEY=your_gemini_api_key_here   # optional — heuristic fallback if absent
```

### ⚡ Using TiDB Serverless Cloud (Free Cloud MySQL)
EcoPulse has native zero-config support for **TiDB Serverless Cloud** (100% MySQL-compatible, SSL/TLS enabled, 5GB free):
1. Sign up for free at **[https://tidbcloud.com](https://tidbcloud.com)** and create a Serverless cluster.
2. In the TiDB Cloud web console, open the **SQL Editor** and execute `server/schema.sql`.
3. In your `.env` (or cloud host environment variables on Render/Railway), set:
```env
DB_HOST=gateway01.ap-southeast-1.prod.aws.tidbcloud.com
DB_PORT=4000
DB_USER=your_cluster_prefix.root
DB_PASSWORD=your_tidb_password
DB_NAME=ecopulse
DB_SSL=true
```
*(Or simply provide the full connection URL: `TIDB_DATABASE_URL=mysql://[user]:[password]@[host]:4000/ecopulse?ssl={"rejectUnauthorized":true}`)*

---

### 4 — Create the database & schema

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS ecopulse CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p ecopulse < server/schema.sql
```

> **Windows PowerShell:**
> ```powershell
> mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS ecopulse CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
> mysql -u root -p ecopulse < server\schema.sql
> ```

### 5 — Seed the database (20 sample reports)

```bash
npm run seed
```

This will:
- Generate SVG placeholder "before" and "after" images in `/uploads`
- Insert 20 realistic Pune/Mumbai pollution reports spread across the last 30 days

### 6 — Start the server

```bash
# Production
npm start

# Development (auto-restart with nodemon)
npm run dev
```

### 7 — Open the app

```
http://localhost:3000
```

---

## 🌐 API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET`  | `/api/health` | Server health check |
| `GET`  | `/api/reports` | List reports (filters: `category`, `status`, `timeframe`, `ward`) |
| `GET`  | `/api/reports/nearby` | Haversine 50 m duplicate check (`lat`, `lng`, `category`) |
| `GET`  | `/api/reports/:id` | Single report |
| `POST` | `/api/reports` | Submit new report (multipart: `before_image` + fields) |
| `POST` | `/api/reports/analyze-image` | AI/heuristic category suggestion (multipart: `image`) |
| `POST` | `/api/reports/:id/confirm` | Upvote with fingerprint de-duplication |
| `PATCH`| `/api/reports/:id/resolve` | Resolve with after_image + resolution_notes |
| `GET`  | `/api/analytics` | Aggregated KPIs, category breakdown, ward stats |

### Filter params for `GET /api/reports`

| Param | Values |
|-------|--------|
| `category` | `Garbage Burning` \| `Construction Dust` \| `Industrial Smoke` \| `Illegal Dumping` |
| `status` | `Reported` \| `In Progress` \| `Resolved` |
| `timeframe` | `24h` \| `nighttime` \| `stale_7d` |
| `ward` | Any ward name string |

---

## 🎨 Design System

| Token | Hex | Usage |
|-------|-----|-------|
| Deep Slate | `#0F172A` | Navbar, primary dark |
| Surface | `#F8FAFC` | Page background |
| Emerald | `#10B981` | Resolved status, success |
| Amber | `#F59E0B` | Reported / In Progress |
| Crimson | `#EF4444` | Verified hotspots (≥3 confirmations) |
| Indigo | `#6366F1` | Industrial Smoke, EXIF badge |
| **Fonts** | Inter + JetBrains Mono | Body + data/code |

---

## 🔑 Gemini AI Integration

Set `GEMINI_API_KEY` in `.env` to enable real Gemini 1.5 Flash vision analysis.

If the key is absent or invalid, the backend falls back to a **deterministic filename/mime heuristic** that still returns a category and confidence score — the UI shows the same chip regardless.

---

## 📸 Image Storage

Uploaded photos are saved to `/uploads/` using Multer disk storage with:
- Random unique filenames (timestamp + random suffix)
- 10 MB per-file size limit
- JPEG / PNG / WebP / GIF allowed

For production, replace Multer disk storage with S3 / GCS by swapping the `storage` engine in `server/middleware/upload.js`.

---

## 🧪 Development Tips

```bash
# Check API health
curl http://localhost:3000/api/health

# List all reports
curl http://localhost:3000/api/reports

# Check analytics
curl http://localhost:3000/api/analytics

# Submit a test report (requires an image file)
curl -X POST http://localhost:3000/api/reports \
  -F "title=Test report" \
  -F "description=Test description" \
  -F "category=Garbage Burning" \
  -F "ward=Kothrud" \
  -F "latitude=18.5074" \
  -F "longitude=73.8077" \
  -F "before_image=@/path/to/test.jpg"
```

---

## 📝 License

MIT — Free to use, modify, and deploy.
