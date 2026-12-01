import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ORIGIN_LAT = 32.881116;
const ORIGIN_LON = -117.237586;
const COS_LAT = Math.cos((ORIGIN_LAT * Math.PI) / 180);
const METERS_PER_LON = 111320 * COS_LAT;
const METERS_PER_LAT = 110540;

function project(lat, lon) {
  return [
    Math.round((lon - ORIGIN_LON) * METERS_PER_LON * 100) / 100,
    Math.round(-(lat - ORIGIN_LAT) * METERS_PER_LAT * 100) / 100,
  ];
}

function unproject(x, z) {
  return [
    ORIGIN_LAT - z / METERS_PER_LAT,
    ORIGIN_LON + x / METERS_PER_LON,
  ];
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchBuffer(url, headers = {}, retries = 3) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastErr = err;
      await sleep(1000 * (i + 1));
    }
  }
  throw lastErr;
}

// Pure-JS PNG decoder for 8-bit RGB/RGBA non-interlaced Terrarium tiles
function decodePng(buf) {
  const sig = buf.subarray(0, 8);
  if (!sig.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    throw new Error('Invalid PNG signature');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idats = [];

  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }

  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const pixels = new Uint8Array(width * height * bpp);

  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  };

  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[inPos++];
    const rowStart = y * stride;
    const prevStart = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[inPos++];
      const a = x >= bpp ? pixels[rowStart + x - bpp] : 0;
      const b = y > 0 ? pixels[prevStart + x] : 0;
      const c = y > 0 && x >= bpp ? pixels[prevStart + x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paeth(a, b, c)) & 0xff;
      pixels[rowStart + x] = recon;
    }
  }

  return { width, height, bpp, pixels };
}

async function buildTerrain() {
  console.log('Fetching AWS Terrarium z14 tiles...');
  const zoom = 14;
  const tiles = new Map();
  for (const tx of [2855, 2856]) {
    for (const ty of [6605, 6606]) {
      const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zoom}/${tx}/${ty}.png`;
      const buf = await fetchBuffer(url);
      tiles.set(`${tx},${ty}`, decodePng(buf));
    }
  }

  const sampleTileElev = (lat, lon) => {
    const n = 2 ** zoom;
    const fx = ((lon + 180) / 360) * n;
    const latRad = (lat * Math.PI) / 180;
    const fy = ((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n;

    const tx = Math.floor(fx);
    const ty = Math.floor(fy);
    const tile = tiles.get(`${tx},${ty}`);
    if (!tile) return 0;

    const px = (fx - tx) * tile.width - 0.5;
    const py = (fy - ty) * tile.height - 0.5;
    const x0 = Math.max(0, Math.min(tile.width - 1, Math.floor(px)));
    const y0 = Math.max(0, Math.min(tile.height - 1, Math.floor(py)));
    const x1 = Math.min(tile.width - 1, x0 + 1);
    const y1 = Math.min(tile.height - 1, y0 + 1);
    const wx = Math.max(0, Math.min(1, px - x0));
    const wy = Math.max(0, Math.min(1, py - y0));

    const elevAt = (ix, iy) => {
      const idx = (iy * tile.width + ix) * tile.bpp;
      const r = tile.pixels[idx];
      const g = tile.pixels[idx + 1];
      const b = tile.pixels[idx + 2];
      return r * 256 + g + b / 256 - 32768;
    };

    const e00 = elevAt(x0, y0);
    const e10 = elevAt(x1, y0);
    const e01 = elevAt(x0, y1);
    const e11 = elevAt(x1, y1);
    const e0 = e00 * (1 - wx) + e10 * wx;
    const e1 = e01 * (1 - wx) + e11 * wx;
    return e0 * (1 - wy) + e1 * wy;
  };

  const cols = 160;
  const rows = 160;
  const minX = -1650;
  const maxX = 1150;
  const minZ = -1150;
  const maxZ = 1250;

  const rawGrid = new Float64Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const z = minZ + (r / (rows - 1)) * (maxZ - minZ);
    for (let c = 0; c < cols; c++) {
      const x = minX + (c / (cols - 1)) * (maxX - minX);
      const [lat, lon] = unproject(x, z);
      rawGrid[r * cols + c] = Math.max(0, sampleTileElev(lat, lon));
    }
  }

  // Light 3x3 Gaussian pass to remove Terrarium quantization steps while keeping bluffs crisp
  const smoothed = new Float64Array(cols * rows);
  const kernel = [1, 2, 1, 2, 4, 2, 1, 2, 1];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let sum = 0;
      let wsum = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = Math.max(0, Math.min(rows - 1, r + dr));
          const cc = Math.max(0, Math.min(cols - 1, c + dc));
          const w = kernel[(dr + 1) * 3 + (dc + 1)];
          sum += rawGrid[rr * cols + cc] * w;
          wsum += w;
        }
      }
      const val = sum / wsum;
      smoothed[r * cols + c] = val < 0.35 ? 0 : val;
    }
  }

  // Sample exact origin elevation from smoothed grid
  const gc = ((0 - minX) / (maxX - minX)) * (cols - 1);
  const gr = ((0 - minZ) / (maxZ - minZ)) * (rows - 1);
  const c0 = Math.floor(gc);
  const r0 = Math.floor(gr);
  const wx = gc - c0;
  const wz = gr - r0;
  const o0 = smoothed[r0 * cols + c0] * (1 - wx) + smoothed[r0 * cols + c0 + 1] * wx;
  const o1 = smoothed[(r0 + 1) * cols + c0] * (1 - wx) + smoothed[(r0 + 1) * cols + c0 + 1] * wx;
  const originElev = Math.round((o0 * (1 - wz) + o1 * wz) * 100) / 100;

  const heights = new Array(cols * rows);
  for (let i = 0; i < smoothed.length; i++) {
    heights[i] = Math.round((smoothed[i] - originElev) * 10) / 10;
  }

  const westOceanRaw = smoothed[Math.floor(rows / 2) * cols];
  console.log(`Terrain built: Geisel originElev=${originElev}m, westOceanRaw=${westOceanRaw.toFixed(2)}m`);

  return { cols, rows, minX, maxX, minZ, maxZ, originElev, heights };
}

function polygonArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    area += x1 * z2 - x2 * z1;
  }
  return Math.abs(area) * 0.5;
}

function simplifyPolyline(pts, tol, closed = false) {
  if (pts.length <= (closed ? 4 : 2)) return pts;
  const sqTol = tol * tol;
  const perpDistSq = (p, a, b) => {
    let dx = b[0] - a[0];
    let dz = b[1] - a[1];
    if (dx !== 0 || dz !== 0) {
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
      dx = a[0] + t * dx - p[0];
      dz = a[1] + t * dz - p[1];
    } else {
      dx = p[0] - a[0];
      dz = p[1] - a[1];
    }
    return dx * dx + dz * dz;
  };

  const dp = (arr) => {
    if (arr.length <= 2) return arr;
    let maxDist = 0;
    let idx = 0;
    const end = arr.length - 1;
    for (let i = 1; i < end; i++) {
      const d = perpDistSq(arr[i], arr[0], arr[end]);
      if (d > maxDist) {
        maxDist = d;
        idx = i;
      }
    }
    if (maxDist > sqTol) {
      const left = dp(arr.slice(0, idx + 1));
      const right = dp(arr.slice(idx));
      return left.slice(0, -1).concat(right);
    }
    return [arr[0], arr[end]];
  };

  if (!closed) return dp(pts);
  const ring = pts.concat([pts[0]]);
  const simplified = dp(ring);
  simplified.pop();
  return simplified.length >= 3 ? simplified : pts;
}

function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function classifyBuildingStyle(tags) {
  const name = (tags.name || '').toLowerCase();
  const btype = (tags.building || '').toLowerCase();

  if (btype === 'parking' || name.includes('parking')) return 'parking';
  if (
    name.includes('rimac') ||
    name.includes('gym') ||
    name.includes('canyonview') ||
    name.includes('natatorium') ||
    name.includes('spanos')
  ) {
    return 'athletic';
  }
  if (
    name.includes('muir') ||
    name.includes('applied physics') ||
    name.includes('peterson') ||
    name.includes('mandeville') ||
    name.includes('solis') ||
    name.includes('york') ||
    name.includes('galbraith') ||
    name.includes('urey') ||
    name.includes('bonner') ||
    name.includes('mayer') ||
    name.includes('tioga') ||
    name.includes('tenaya') ||
    name.includes('pacific hall')
  ) {
    return 'brutalist';
  }
  if (
    name.includes('design & innovation') ||
    name.includes('franklin antonio') ||
    name.includes('tata') ||
    name.includes('halicioglu') ||
    name.includes('sixth') ||
    name.includes('mosaic') ||
    name.includes('catalyst') ||
    name.includes('tapest') ||
    name.includes('kaleidoscope') ||
    name.includes('north torrey pines') ||
    name.includes('ridge walk') ||
    name.includes('pepper canyon west') ||
    name.includes('radisson') ||
    name.includes('structural') ||
    name.includes('jacobs') ||
    name.includes('biomed')
  ) {
    return 'modern';
  }
  if (
    btype === 'apartments' ||
    btype === 'dormitory' ||
    btype === 'residential' ||
    name.includes('hall') ||
    name.includes('house') ||
    name.includes('village') ||
    name.includes('mesa') ||
    name.includes('arbor') ||
    name.includes('oceanview')
  ) {
    if (name.includes('center hall') || name.includes('warren lecture') || name.includes('peterson')) {
      return 'sandstone';
    }
    return 'residential';
  }
  return 'sandstone';
}

function parseHeight(tags, area) {
  if (tags.height) {
    const m = String(tags.height).match(/[\d.]+/);
    if (m) {
      const h = parseFloat(m[0]);
      if (h > 2 && h < 120) return Math.round(h * 10) / 10;
    }
  }
  if (tags['building:levels']) {
    const lvl = parseFloat(String(tags['building:levels']));
    if (lvl > 0 && lvl < 40) return Math.round(lvl * 3.8 * 10) / 10;
  }
  const name = (tags.name || '').toLowerCase();
  if (name.includes('jacobs hall')) return 27.5;
  if (name.includes('tioga') || name.includes('tenaya')) return 34;
  if (name.includes('rimac')) return 20;
  if (name.includes('price center')) return 17;
  if (name.includes('parking')) return 18;
  if (area > 3500) return 18;
  if (area > 1400) return 14;
  if (area > 500) return 11.5;
  return 8.5;
}

async function fetchOsmCampus() {
  const minLat = 32.8715;
  const maxLat = 32.8895;
  const minLon = -117.2465;
  const maxLon = -117.2295;
  const rows = 3;
  const cols = 3;

  const nodeMap = new Map();
  const wayMap = new Map();
  const relMap = new Map();

  console.log('Fetching OpenStreetMap 3x3 grid for UC San Diego...');
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const bMinLat = minLat + (r / rows) * (maxLat - minLat);
      const bMaxLat = minLat + ((r + 1) / rows) * (maxLat - minLat);
      const bMinLon = minLon + (c / cols) * (maxLon - minLon);
      const bMaxLon = minLon + ((c + 1) / cols) * (maxLon - minLon);
      const url = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bMinLon.toFixed(5)},${bMinLat.toFixed(5)},${bMaxLon.toFixed(5)},${bMaxLat.toFixed(5)}`;
      process.stdout.write(`  Tile (${r + 1},${c + 1})... `);
      const buf = await fetchBuffer(url, { 'User-Agent': 'UCSD-Simulator/1.0' }, 4);
      const data = JSON.parse(buf.toString('utf8'));
      for (const el of data.elements) {
        if (el.type === 'node') nodeMap.set(el.id, el);
        else if (el.type === 'way') wayMap.set(el.id, el);
        else if (el.type === 'relation') relMap.set(el.id, el);
      }
      console.log(`${data.elements.length} elements`);
      await sleep(500);
    }
  }

  console.log(`Deduplicated OSM: ${nodeMap.size} nodes, ${wayMap.size} ways, ${relMap.size} relations`);

  const wayToCoords = (way) => {
    const pts = [];
    for (const nid of way.nodes || []) {
      const n = nodeMap.get(nid);
      if (n) pts.push(project(n.lat, n.lon));
    }
    return pts;
  };

  const buildings = [];
  const roads = [];
  const areas = [];
  const snakePathSegments = [];
  const rawTrees = [];
  const seenTreeKey = new Set();

  const addBuilding = (pts, tags) => {
    if (pts.length < 3) return;
    const simp = simplifyPolyline(pts, 0.35, true);
    const area = polygonArea(simp);
    if (area < 12) return;
    const name = tags.name || '';
    const lname = name.toLowerCase();
    const skipHero = lname === 'geisel library' || lname === 'fallen star';
    const style = classifyBuildingStyle(tags);
    const height = parseHeight(tags, area);
    buildings.push({
      name: name || undefined,
      style,
      height,
      skipHero: skipHero || undefined,
      poly: simp.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]),
    });
  };

  const seenBuildingWayIds = new Set();

  // Handle multipolygon building relations first (like complex courtyard buildings)
  for (const rel of relMap.values()) {
    const tags = rel.tags || {};
    if (tags.type !== 'multipolygon') continue;
    if (tags.building) {
      for (const m of rel.members || []) {
        if (m.type === 'way' && m.role === 'outer') {
          const w = wayMap.get(m.ref);
          if (w) {
            seenBuildingWayIds.add(w.id);
            const pts = wayToCoords(w);
            if (pts.length >= 4 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
              pts.pop();
            }
            addBuilding(pts, Object.keys(w.tags || {}).length ? { ...tags, ...w.tags } : tags);
          }
        }
      }
    }
  }

  for (const w of wayMap.values()) {
    const tags = w.tags || {};
    const pts = wayToCoords(w);
    if (pts.length < 2) continue;

    // Buildings
    if (tags.building && !seenBuildingWayIds.has(w.id)) {
      const ring = [...pts];
      if (ring.length >= 4 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) {
        ring.pop();
      }
      addBuilding(ring, tags);
      continue;
    }

    // Snake Path explicit segments
    if ((tags.name || '').toLowerCase() === 'snake path' && (tags.highway === 'footway' || tags.highway === 'path')) {
      snakePathSegments.push(pts.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]));
    }

    // Light rail trolley
    if (tags.railway === 'light_rail') {
      const simp = simplifyPolyline(pts, 0.5, false);
      roads.push({
        kind: 'trolley',
        name: tags.name || undefined,
        pts: simp.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]),
      });
      continue;
    }

    // Roads and walkways
    if (tags.highway) {
      const h = tags.highway;
      let kind = null;
      if (h === 'pedestrian') kind = 'pedestrian';
      else if (h === 'footway' || h === 'path' || h === 'steps') kind = 'footway';
      else if (h === 'cycleway') kind = 'cycleway';
      else if (['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service', 'trunk', 'primary_link', 'secondary_link'].includes(h)) {
        kind = 'road';
      }
      if (kind) {
        const isClosed = pts.length >= 4 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
        if (isClosed && (tags.area === 'yes' || kind === 'pedestrian')) {
          const ring = pts.slice(0, -1);
          const simp = simplifyPolyline(ring, 0.5, true);
          if (polygonArea(simp) > 30) {
            areas.push({
              kind: 'plaza',
              name: tags.name || undefined,
              poly: simp.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]),
            });
          }
        } else {
          const simp = simplifyPolyline(pts, 0.5, false);
          roads.push({
            kind,
            name: tags.name || undefined,
            pts: simp.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]),
          });
        }
      }
      continue;
    }

    // Landuse / leisure / natural polygons
    const isClosed = pts.length >= 4 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
    if (isClosed) {
      const ring = pts.slice(0, -1);
      const simp = simplifyPolyline(ring, 0.7, true);
      const area = polygonArea(simp);
      if (area < 40) continue;

      const lname = (tags.name || '').toLowerCase();
      let kind = null;
      if (tags.natural === 'water' || tags.water) kind = 'water';
      else if (tags.natural === 'wood' || tags.landuse === 'forest') kind = 'forest';
      else if (
        tags.leisure === 'park' ||
        tags.leisure === 'pitch' ||
        tags.leisure === 'garden' ||
        tags.landuse === 'grass' ||
        tags.landuse === 'recreation_ground' ||
        tags.landuse === 'meadow' ||
        lname.includes('lawn') ||
        lname.includes('field')
      ) {
        kind = 'lawn';
      } else if (lname.includes('plaza') || lname.includes('mall')) {
        kind = 'plaza';
      }

      if (kind) {
        areas.push({
          kind,
          name: tags.name || undefined,
          poly: simp.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]),
        });
      }
    }
  }

  // Trees from OSM nodes
  for (const n of nodeMap.values()) {
    const t = n.tags || {};
    if (t.natural === 'tree') {
      const [x, z] = project(n.lat, n.lon);
      const key = `${Math.round(x)}_${Math.round(z)}`;
      if (!seenTreeKey.has(key)) {
        seenTreeKey.add(key);
        rawTrees.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
      }
    }
  }

  // Deterministic seeded RNG to populate forest polygons (Eucalyptus Grove, canyons) cleanly without hitting buildings
  let seed = 19601118;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const bldBoxes = buildings.map((b) => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of b.poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    return { minX: minX - 3, maxX: maxX + 3, minZ: minZ - 3, maxZ: maxZ + 3, poly: b.poly };
  });

  const hitsBuilding = (x, z) => {
    for (const box of bldBoxes) {
      if (x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ) {
        if (pointInPolygon(x, z, box.poly)) return true;
      }
    }
    return false;
  };

  const forestAreas = areas.filter((a) => a.kind === 'forest');
  for (const fa of forestAreas) {
    if (rawTrees.length >= 1750) break;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of fa.poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const target = Math.min(90, Math.floor(polygonArea(fa.poly) / 180));
    let placed = 0;
    for (let attempt = 0; attempt < target * 4 && placed < target && rawTrees.length < 1750; attempt++) {
      const tx = minX + rand() * (maxX - minX);
      const tz = minZ + rand() * (maxZ - minZ);
      if (pointInPolygon(tx, tz, fa.poly) && !hitsBuilding(tx, tz)) {
        rawTrees.push([Math.round(tx * 10) / 10, Math.round(tz * 10) / 10]);
        placed++;
      }
    }
  }

  // Extract landmark coordinates directly from OSM nodes/ways with verified fallbacks
  const findCentroid = (matchFn) => {
    for (const n of nodeMap.values()) {
      const name = (n.tags?.name || '').toLowerCase();
      if (matchFn(name, n.tags || {})) return project(n.lat, n.lon);
    }
    for (const w of wayMap.values()) {
      const name = (w.tags?.name || '').toLowerCase();
      if (matchFn(name, w.tags || {})) {
        const pts = wayToCoords(w);
        if (pts.length) {
          const sx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
          const sz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
          return [Math.round(sx * 10) / 10, Math.round(sz * 10) / 10];
        }
      }
    }
    return null;
  };

  const landmarks = {
    geisel: [0, 0],
    sunGod: findCentroid((n) => n === 'sun god') || project(32.8785722, -117.239735),
    fallenStar: findCentroid((n) => n === 'fallen star') || project(32.881399, -117.235342),
    jacobsHall: findCentroid((n) => n === 'jacobs hall') || project(32.881616, -117.235272),
    bear: findCentroid((n) => n === 'bear') || project(32.8819722, -117.234113),
    silentTree: findCentroid((n) => n === 'silent tree') || project(32.8803795, -117.2375593),
    violetV: findCentroid((n) => n.includes('two running violet')) || project(32.878666, -117.238822),
    geiselMemorial: findCentroid((n) => n.includes('theodor seuss geisel')) || project(32.8807855, -117.2378131),
    priceCenter: findCentroid((n) => n === 'price center') || project(32.879749, -117.236701),
    priceFountain: findCentroid((n) => n === 'price center fountain') || project(32.879514, -117.237371),
    rimacArena: findCentroid((n) => n === 'rimac arena' || n === 'rimac') || project(32.8851, -117.2398),
    rimacField: findCentroid((n) => n === 'rimac field') || project(32.8866, -117.2397),
    centerHall: findCentroid((n) => n === 'center hall') || project(32.877638, -117.23717),
    trolleyStation: findCentroid((n) => n.includes('uc san diego central campus')) || project(32.8791, -117.2319),
  };

  // Assemble ordered Snake Path centerline from OSM segments
  const snakePath = snakePathSegments.length
    ? snakePathSegments.sort((a, b) => b.length - a.length)[0]
    : [
        [34, 15],
        [58, 10],
        [82, -2],
        [105, -15],
        [128, -22],
        [152, -18],
      ];

  return {
    origin: { lat: ORIGIN_LAT, lon: ORIGIN_LON },
    buildings,
    roads,
    areas,
    trees: rawTrees.slice(0, 1800),
    landmarks,
    snakePath,
  };
}

async function main() {
  const outDir = path.resolve(process.cwd(), 'public/data');
  fs.mkdirSync(outDir, { recursive: true });

  const terrainPath = path.join(outDir, 'terrain.json');
  // Keep the checked-in USGS 3DEP grid when refreshing OpenStreetMap features.
  // Terrarium is available as a fallback when bootstrapping without the grid.
  if (!fs.existsSync(terrainPath)) {
    const terrain = await buildTerrain();
    fs.writeFileSync(terrainPath, JSON.stringify(terrain));
  }

  const campus = await fetchOsmCampus();
  fs.writeFileSync(path.join(outDir, 'campus.json'), JSON.stringify(campus));

  const cSize = (fs.statSync(path.join(outDir, 'campus.json')).size / 1024).toFixed(1);
  console.log(`\nSaved public/data/campus.json (${cSize} KB)`);
  console.log(
    `Summary: ${campus.buildings.length} buildings, ${campus.roads.length} roads/paths, ${campus.areas.length} areas, ${campus.trees.length} trees`,
  );
  console.log('Landmarks:', campus.landmarks);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
