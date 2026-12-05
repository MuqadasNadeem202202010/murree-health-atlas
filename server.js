const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), override: true });
const express = require('express');
const { Pool } = require('pg');

const app = express();

// ---- DATABASE_URL ko khud parse karo ----
const raw = (process.env.DATABASE_URL || '').trim().replace(/^["']|["']$/g, '');
let cfg;
let isLocal = false;

try {
  const u = new URL(raw);
  isLocal = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname);
  cfg = {
    host: u.hostname,
    port: Number(u.port) || 5432,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace('/', ''),
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 3
  };
  if (isLocal) process.env.PGSSLMODE = 'disable';
  console.log('DB host:', u.hostname, '| db:', cfg.database, '| user:', cfg.user);
  console.log('DB mode:', isLocal ? 'LOCAL (no SSL)' : 'CLOUD (SSL)');
} catch (e) {
  console.error('DATABASE_URL galat ya khali hai. .env file check karo:', e.message);
  cfg = {};
}

const pool = new Pool(cfg);

app.use(express.static(path.join(__dirname, 'public')));

// GeoJSON of all facilities (optional ?category=Pharmacy)
app.get('/api/hospitals', async (req, res) => {
  try {
    const params = [];
    let where = '';
    if (req.query.category) {
      params.push(req.query.category);
      where = 'WHERE category = $1';
    }
    const sql = `
      SELECT json_build_object(
        'type', 'FeatureCollection',
        'features', COALESCE(json_agg(json_build_object(
          'type', 'Feature',
          'geometry', ST_AsGeoJSON(geom)::json,
          'properties', json_build_object(
            'id', id, 'name', name, 'category', category,
            'address', address, 'area', area, 'timings', timings,
            'open_24h', open_24h, 'rating', rating
          )
        )), '[]'::json)
      ) AS fc
      FROM healthcare_facilities ${where};`;
    const { rows } = await pool.query(sql, params);
    res.json(rows[0].fc);
  } catch (err) {
    console.error('DB ERROR:', err.message);
    res.status(500).json({ error: 'Database error', detail: err.message });
  }
});

// 5 nearest facilities (optional ?only24=1 for 24-hour emergency only)
app.get('/api/nearby', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);
    const only24 = req.query.only24 === '1';
    if (Number.isNaN(lat) || Number.isNaN(lon)) {
      return res.status(400).json({ error: 'lat and lon required' });
    }
    const sql = `
      SELECT id, name, category,
             ROUND(ST_Distance(geom::geography,
               ST_SetSRID(ST_MakePoint($1::float8, $2::float8), 4326)::geography)) AS distance_m
      FROM healthcare_facilities
      WHERE ($3::boolean = FALSE OR open_24h = TRUE)
      ORDER BY geom <-> ST_SetSRID(ST_MakePoint($1::float8, $2::float8), 4326)
      LIMIT 5;`;
    const { rows } = await pool.query(sql, [lon, lat, only24]);
    res.json(rows);
  } catch (err) {
    console.error('DB ERROR:', err.message);
    res.status(500).json({ error: 'Database error', detail: err.message });
  }
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Atlas running: http://localhost:${port}`));
}

module.exports = app;