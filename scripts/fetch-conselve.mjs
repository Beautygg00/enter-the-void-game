import fs from 'node:fs';
import path from 'node:path';

const gameDir = path.resolve(import.meta.dirname, '..');
const outFile = path.resolve(gameDir, 'src', 'data', 'conselve-osm.json');
fs.mkdirSync(path.dirname(outFile), { recursive: true });

// Piazza Cesare Battisti, Conselve (PD)
const CENTER_LAT = 45.2298;
const CENTER_LON = 11.8722;
const RADIUS_M = 260;
const SCALE = 0.55;

const METERS_PER_LAT = 111132.0;
const METERS_PER_LON = 111320.0 * Math.cos((CENTER_LAT * Math.PI) / 180);

function project(lat, lon) {
  const x = (lon - CENTER_LON) * METERS_PER_LON * SCALE;
  const z = -(lat - CENTER_LAT) * METERS_PER_LAT * SCALE;
  return [Number(x.toFixed(2)), Number(z.toFixed(2))];
}

function buildFallbackData() {
  return {
    source: 'fallback',
    center: { lat: CENTER_LAT, lon: CENTER_LON, scale: SCALE },
    buildings: [
      { id: 'duomo', name: 'Duomo di San Lorenzo', kind: 'duomo', x: 28, z: -18, w: 18, d: 28, h: 12 },
      { id: 'campanile', name: 'Campanile', kind: 'duomo', x: 40, z: -6, w: 5.5, d: 5.5, h: 26 },
      { id: 'comune', name: 'Municipio di Conselve', kind: 'comune', x: -24, z: -28, w: 22, d: 12, h: 9.5 },
      { id: 'portici-bar', name: 'Bar dei Portici', kind: 'bar', x: -30, z: 2, w: 12, d: 22, h: 8 },
      { id: 'portici-sud', name: 'Portici Sud', kind: 'portici', x: -28, z: 28, w: 14, d: 14, h: 8 },
      { id: 'supermercato', name: 'Supermercato Ciano', kind: 'supermarket', x: 26, z: 28, w: 20, d: 16, h: 7.5 },
      { id: 'palazzo-nord', name: 'Via Roma Nord', kind: 'building', x: 2, z: -46, w: 28, d: 12, h: 9 },
      { id: 'palazzo-est', name: 'Condominio Est', kind: 'building', x: 48, z: 10, w: 12, d: 24, h: 10 },
      { id: 'palazzo-sud', name: 'Vicolo Sud', kind: 'building', x: -4, z: 46, w: 26, d: 12, h: 8 },
      { id: 'garage-ovest', name: 'Parcheggio Notturno', kind: 'building', x: -48, z: -14, w: 12, d: 26, h: 7 },
      { id: 'edifici-se', name: 'Case Via Matteotti', kind: 'building', x: 46, z: -36, w: 14, d: 14, h: 8 },
      { id: 'edifici-so', name: 'Case Via Vittorio Emanuele', kind: 'building', x: -46, z: 38, w: 14, d: 14, h: 8 },
    ],
    roads: [
      { name: 'Via Roma', width: 9, points: [[-58, -10], [-16, -10], [0, -8], [16, -10], [58, -10]] },
      { name: 'Piazza Cesare Battisti', width: 14, points: [[-18, -10], [-18, 18], [14, 18], [14, -10], [-18, -10]] },
      { name: 'Via Matteotti', width: 8, points: [[0, -58], [0, -10], [2, 18], [2, 58]] },
      { name: 'Via Vittorio Emanuele', width: 7, points: [[-58, 20], [-18, 20], [14, 22], [58, 22]] },
    ],
  };
}

async function fetchOSM() {
  const query = `[out:json][timeout:16];(way["building"](around:${RADIUS_M},${CENTER_LAT},${CENTER_LON});way["highway"](around:${RADIUS_M},${CENTER_LAT},${CENTER_LON}););out body;>;out skel qt;`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
        'User-Agent': 'EnterTheVoidBootleg/0.1 (local game build)',
      },
      body: 'data=' + encodeURIComponent(query),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const nodes = new Map();
    const ways = [];
    for (const el of data.elements || []) {
      if (el.type === 'node') nodes.set(el.id, [el.lat, el.lon]);
      if (el.type === 'way') ways.push(el);
    }

    const rawBuildings = [];
    const roads = [];

    for (const way of ways) {
      const pts = (way.nodes || []).map((id) => nodes.get(id)).filter(Boolean).map(([la, lo]) => project(la, lo));
      if (pts.length < 2) continue;
      const tags = way.tags || {};

      if (tags.building) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const [x, z] of pts) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
        const w = Math.max(4, Math.min(24, maxX - minX));
        const d = Math.max(4, Math.min(24, maxZ - minZ));
        const x = (minX + maxX) * 0.5;
        const z = (minZ + maxZ) * 0.5;
        // Keep central Piazza Cesare Battisti open & walkable
        if (Math.abs(x) < 18 && Math.abs(z) < 18) continue;
        if (Math.abs(x) > 54 || Math.abs(z) > 54) continue;
        const name = tags.name || '';
        const lower = name.toLowerCase();
        let kind = 'building';
        if (tags.amenity === 'place_of_worship' || lower.includes('duomo') || lower.includes('chiesa') || lower.includes('lorenzo')) {
          kind = 'duomo';
        } else if (tags.amenity === 'townhall' || lower.includes('municipio') || lower.includes('comune')) {
          kind = 'comune';
        } else if (tags.shop === 'supermarket' || lower.includes('supermercato')) {
          kind = 'supermarket';
        }
        const levels = Number(tags['building:levels']) || (kind === 'duomo' ? 4 : 2);
        rawBuildings.push({
          id: `osm-${way.id}`,
          name: name || 'Edificio Conselve',
          kind,
          x: Number(x.toFixed(2)),
          z: Number(z.toFixed(2)),
          w: Number(w.toFixed(2)),
          d: Number(d.toFixed(2)),
          h: Math.min(18, Math.max(6, levels * 3.5)),
        });
      } else if (tags.highway && !['footway', 'steps', 'path', 'cycleway'].includes(tags.highway)) {
        const clipped = pts.filter(([x, z]) => Math.abs(x) <= 65 && Math.abs(z) <= 65);
        if (clipped.length >= 2) {
          roads.push({
            name: tags.name || tags.highway,
            width: tags.highway === 'primary' || tags.highway === 'secondary' ? 8 : 6,
            points: clipped,
          });
        }
      }
    }

    if (rawBuildings.length < 4) {
      throw new Error('Insufficient OSM buildings returned');
    }

    const fallback = buildFallbackData();
    const buildings = rawBuildings.slice(0, 24);
    if (!buildings.some((b) => b.kind === 'duomo')) buildings.push(fallback.buildings.find((b) => b.kind === 'duomo'));
    if (!buildings.some((b) => b.kind === 'comune')) buildings.push(fallback.buildings.find((b) => b.kind === 'comune'));
    if (!buildings.some((b) => b.kind === 'supermarket')) buildings.push(fallback.buildings.find((b) => b.kind === 'supermarket'));
    buildings.push(fallback.buildings.find((b) => b.id === 'portici-bar'));

    return {
      source: 'osm',
      center: { lat: CENTER_LAT, lon: CENTER_LON, scale: SCALE },
      buildings,
      roads: roads.slice(0, 24),
    };
  } finally {
    clearTimeout(timer);
  }
}

try {
  const result = await fetchOSM();
  fs.writeFileSync(outFile, JSON.stringify(result, null, 2));
  console.log(`Saved Conselve layout (source=${result.source}, buildings=${result.buildings.length}, roads=${result.roads.length})`);
} catch (err) {
  console.warn(`OSM fetch failed (${err.message}); writing Conselve fallback.`);
  const fallback = buildFallbackData();
  fs.writeFileSync(outFile, JSON.stringify(fallback, null, 2));
  console.log(`Saved Conselve fallback layout (buildings=${fallback.buildings.length}, roads=${fallback.roads.length})`);
}
