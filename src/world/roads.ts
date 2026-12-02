import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CampusArea, CampusRoad, RoadKind } from './types';
import type { TerrainSystem } from './terrain';
import type { ProceduralTextures } from './textures';

function resamplePolyline(pts: [number, number][], stepMeters: number): [number, number][] {
  const sampled: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    const dist = Math.hypot(x1 - x0, z1 - z0);
    if (dist < 0.05) continue;
    const steps = Math.max(1, Math.ceil(dist / stepMeters));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      sampled.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
    }
  }
  if (pts.length) sampled.push(pts[pts.length - 1]);
  return sampled;
}

function computeClampedMiter(
  sampled: [number, number][],
  i: number,
): [number, number] {
  const prev = sampled[Math.max(0, i - 1)];
  const cur = sampled[i];
  const next = sampled[Math.min(sampled.length - 1, i + 1)];

  let dx1 = cur[0] - prev[0];
  let dz1 = cur[1] - prev[1];
  const l1 = Math.hypot(dx1, dz1);
  if (l1 > 1e-5) {
    dx1 /= l1;
    dz1 /= l1;
  }

  let dx2 = next[0] - cur[0];
  let dz2 = next[1] - cur[1];
  const l2 = Math.hypot(dx2, dz2);
  if (l2 > 1e-5) {
    dx2 /= l2;
    dz2 /= l2;
  }

  if (l1 <= 1e-5) return [-dz2, dx2];
  if (l2 <= 1e-5) return [-dz1, dx1];

  const n1x = -dz1;
  const n1z = dx1;
  const n2x = -dz2;
  const n2z = dx2;
  let mx = n1x + n2x;
  let mz = n1z + n2z;
  const mLen = Math.hypot(mx, mz);
  if (mLen < 1e-4) return [n1x, n1z];
  mx /= mLen;
  mz /= mLen;
  const dot = mx * n1x + mz * n1z;
  const scale = Math.min(1.6, 1 / Math.max(0.35, dot));
  return [mx * scale, mz * scale];
}

function stripUv(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.hasAttribute('uv')) geo.deleteAttribute('uv');
  return geo;
}

function buildDrapedRibbon(
  pts: [number, number][],
  halfWidth: number,
  yOffset: number,
  terrain: TerrainSystem,
  stepMeters = 2.0,
  uvLengthScale = 8.0,
): THREE.BufferGeometry | null {
  if (pts.length < 2) return null;
  const sampled = resamplePolyline(pts, stepMeters);
  if (sampled.length < 2) return null;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let accLen = 0;

  for (let i = 0; i < sampled.length; i++) {
    const [x, z] = sampled[i];
    if (i > 0) accLen += Math.hypot(x - sampled[i - 1][0], z - sampled[i - 1][1]);
    const [mx, mz] = computeClampedMiter(sampled, i);

    const lx = x + mx * halfWidth;
    const lz = z + mz * halfWidth;
    const rx = x - mx * halfWidth;
    const rz = z - mz * halfWidth;

    const cy = terrain.getGroundHeight(x, z) + yOffset + 0.02;
    const ly = terrain.getGroundHeight(lx, lz) + yOffset;
    const ry = terrain.getGroundHeight(rx, rz) + yOffset;

    positions.push(lx, ly, lz, x, cy, z, rx, ry, rz);

    const v = accLen / uvLengthScale;
    uvs.push(0, v, 0.5, v, 1, v);

    if (i < sampled.length - 1) {
      const b = i * 3;
      indices.push(
        b, b + 3, b + 1, b + 1, b + 3, b + 4,
        b + 1, b + 4, b + 2, b + 2, b + 4, b + 5,
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildStaircase(
  pts: [number, number][],
  halfWidth: number,
  terrain: TerrainSystem,
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  if (pts.length < 2) return parts;

  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, az] = pts[s];
    const [bx, bz] = pts[s + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.8) continue;

    const ay = terrain.getGroundHeight(ax, az);
    const by = terrain.getGroundHeight(bx, bz);
    const rise = Math.abs(by - ay);
    const numSteps = Math.max(2, Math.min(48, Math.round(Math.max(rise / 0.18, len / 0.55))));
    const stepRun = len / numSteps;
    const yaw = Math.atan2(bx - ax, bz - az);

    for (let k = 0; k < numSteps; k++) {
      const t = (k + 0.5) / numSteps;
      const sx = ax + (bx - ax) * t;
      const sz = az + (bz - az) * t;
      const surfaceY = Math.max(THREE.MathUtils.lerp(ay, by, t), terrain.getGroundHeight(sx, sz));
      const topY = surfaceY + 0.08;
      const treadH = Math.max(0.85, rise / numSteps + 0.65);

      const tread = new THREE.BoxGeometry(halfWidth * 2, treadH, stepRun + 0.08);
      tread.rotateY(yaw);
      tread.translate(sx, topY - treadH * 0.5, sz);
      parts.push(stripUv(tread));
    }

    // Grounded side cheek curbs
    const slope = Math.atan2(by - ay, len);
    const diagLen = Math.hypot(len, by - ay);
    const nx = -(bz - az) / len;
    const nz = (bx - ax) / len;
    for (const side of [-1, 1]) {
      const curb = new THREE.BoxGeometry(0.26, 0.85, diagLen + 0.25);
      curb.rotateX(-slope);
      curb.rotateY(yaw);
      curb.translate(
        (ax + bx) * 0.5 + nx * side * (halfWidth + 0.11),
        (ay + by) * 0.5 - 0.10,
        (az + bz) * 0.5 + nz * side * (halfWidth + 0.11),
      );
      parts.push(stripUv(curb));
    }
  }
  return parts;
}

function buildBridgeDeck(
  pts: [number, number][],
  halfWidth: number,
  terrain: TerrainSystem,
  isRoad: boolean,
): {
  deckTop: THREE.BufferGeometry;
  structure: THREE.BufferGeometry[];
  walkPts: [number, number, number][];
} | null {
  if (pts.length < 2) return null;
  const sampled = resamplePolyline(pts, 3.0);
  if (sampled.length < 2) return null;

  let totalLen = 0;
  const cumLen = [0];
  for (let i = 1; i < sampled.length; i++) {
    totalLen += Math.hypot(sampled[i][0] - sampled[i - 1][0], sampled[i][1] - sampled[i - 1][1]);
    cumLen.push(totalLen);
  }
  if (totalLen < 6) return null;

  const startY = terrain.getGroundHeight(sampled[0][0], sampled[0][1]) + 0.12;
  const endY = terrain.getGroundHeight(sampled[sampled.length - 1][0], sampled[sampled.length - 1][1]) + 0.12;

  let minGroundUnder = Infinity;
  for (let i = 0; i < sampled.length; i++) {
    const gy = terrain.getGroundHeight(sampled[i][0], sampled[i][1]);
    if (gy < minGroundUnder) minGroundUnder = gy;
  }
  const hasCanyonSpan =
    totalLen > 14 && (isRoad || minGroundUnder < Math.min(startY, endY) - 1.5);

  if (!hasCanyonSpan) {
    const flatGeo = buildDrapedRibbon(pts, halfWidth, 0.08, terrain, 2.0, 7.0);
    if (!flatGeo) return null;
    const walkPts: [number, number, number][] = sampled.map(([x, z]) => [
      x,
      terrain.getGroundHeight(x, z) + 0.08,
      z,
    ]);
    return { deckTop: flatGeo, structure: [], walkPts };
  }

  const topPos: number[] = [];
  const topUvs: number[] = [];
  const topIdx: number[] = [];
  const structure: THREE.BufferGeometry[] = [];
  const walkPts: [number, number, number][] = [];

  const girderPos: number[] = [];
  const girderIdx: number[] = [];
  let nextPier = 14;

  for (let i = 0; i < sampled.length; i++) {
    const [x, z] = sampled[i];
    const frac = cumLen[i] / totalLen;
    const groundY = terrain.getGroundHeight(x, z);
    const linearY = THREE.MathUtils.lerp(startY, endY, frac);
    // Gentle parabolic arch lift over canyons/roads beneath, flush at abutments
    const archLift = Math.sin(frac * Math.PI) * Math.min(3.8, totalLen * 0.045);
    const deckY = Math.max(linearY + archLift, groundY + (frac > 0.12 && frac < 0.88 ? 0.35 : 0.08));

    walkPts.push([x, deckY, z]);

    const [mx, mz] = computeClampedMiter(sampled, i);
    const lx = x + mx * halfWidth;
    const lz = z + mz * halfWidth;
    const rx = x - mx * halfWidth;
    const rz = z - mz * halfWidth;

    topPos.push(lx, deckY, lz, rx, deckY, rz);
    topUvs.push(0, cumLen[i] / 8, 1, cumLen[i] / 8);

    // Concrete underside & curb parapets
    const soffitY = deckY - (isRoad ? 0.75 : 0.48);
    const railY = deckY + (isRoad ? 0.85 : 0.95);
    girderPos.push(
      lx, soffitY, lz,
      rx, soffitY, rz,
      lx, railY, lz,
      rx, railY, rz,
    );

    if (i < sampled.length - 1) {
      const b = i * 2;
      topIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);

      const g = i * 4;
      // Underside soffit + left outer wall + right outer wall
      girderIdx.push(
        g, g + 1, g + 4, g + 1, g + 5, g + 4,
        g, g + 4, g + 2, g + 2, g + 4, g + 6,
        g + 1, g + 3, g + 5, g + 3, g + 7, g + 5,
      );
    }

    if (totalLen > 18 && cumLen[i] >= nextPier && cumLen[i] <= totalLen - 10) {
      nextPier += 24;
      const clearance = deckY - groundY;
      if (clearance > 1.8) {
        const pH = clearance + 2.5;
        const pier = new THREE.CylinderGeometry(0.45, 0.58, pH, 8);
        pier.translate(x, groundY + pH * 0.5 - 2.0, z);
        structure.push(stripUv(pier));
      }
    }
  }

  const deckTop = new THREE.BufferGeometry();
  deckTop.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
  deckTop.setAttribute('uv', new THREE.Float32BufferAttribute(topUvs, 2));
  deckTop.setIndex(topIdx);
  deckTop.computeVertexNormals();

  const girderGeo = new THREE.BufferGeometry();
  girderGeo.setAttribute('position', new THREE.Float32BufferAttribute(girderPos, 3));
  girderGeo.setIndex(girderIdx);
  girderGeo.computeVertexNormals();
  structure.push(girderGeo);

  return { deckTop, structure, walkPts };
}

function buildUnifiedViaduct(
  tracks: [number, number][][],
  terrain: TerrainSystem,
): {
  deck: THREE.BufferGeometry;
  girders: THREE.BufferGeometry;
  piers: THREE.BufferGeometry[];
  masts: THREE.BufferGeometry[];
  rails: THREE.BufferGeometry[];
  routes3D: THREE.Vector3[][];
} | null {
  if (!tracks.length) return null;
  const sortedTracks = [...tracks].sort((a, b) => b.length - a.length);
  const primary = resamplePolyline(sortedTracks[0], 4.5);
  if (primary.length < 2) return null;

  // Compute unified centerline between parallel NB/SB Blue Line tracks when both are present
  const otherSampled = sortedTracks.length > 1 ? resamplePolyline(sortedTracks[1], 4.5) : [];
  const centerline: [number, number][] = primary.map(([px, pz]) => {
    if (!otherSampled.length) return [px, pz];
    let bestD = 14.0;
    let bx = px;
    let bz = pz;
    for (const [ox, oz] of otherSampled) {
      const d = Math.hypot(ox - px, oz - pz);
      if (d < bestD) {
        bestD = d;
        bx = ox;
        bz = oz;
      }
    }
    return [(px + bx) * 0.5, (pz + bz) * 0.5];
  });

  const halfWidth = 4.9;
  const trackHalfSep = 2.05;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const girderPos: number[] = [];
  const girderIdx: number[] = [];
  const piers: THREE.BufferGeometry[] = [];
  const masts: THREE.BufferGeometry[] = [];
  const rails: THREE.BufferGeometry[] = [];
  const routeNB: THREE.Vector3[] = [];
  const routeSB: THREE.Vector3[] = [];

  // Smooth ground profile so the twin-track viaduct sweeps smoothly ~9.5m over Pepper Canyon / Voigt / Gilman
  const rawDeckHeights = centerline.map(([x, z]) => {
    const gY = terrain.getGroundHeight(x, z);
    const elevatedWeight =
      THREE.MathUtils.smoothstep(z, -580, -320) * (1 - THREE.MathUtils.smoothstep(z, 680, 960));
    return gY + THREE.MathUtils.lerp(2.2, 9.6, elevatedWeight);
  });

  const smoothPass = (arr: number[], radius: number): number[] =>
    arr.map((_, i) => {
      let sum = 0;
      let wSum = 0;
      for (let k = -radius; k <= radius; k++) {
        const idx = Math.max(0, Math.min(arr.length - 1, i + k));
        const w = radius + 1 - Math.abs(k);
        sum += arr[idx] * w;
        wSum += w;
      }
      return sum / wSum;
    });

  let smoothHeights = smoothPass(smoothPass(rawDeckHeights, 6), 6);
  // Guarantee minimum viaduct clearance over ground underneath
  smoothHeights = smoothHeights.map((h, i) => {
    const [x, z] = centerline[i];
    const gY = terrain.getGroundHeight(x, z);
    const inCorridor = z > -420 && z < 760;
    return Math.max(h, gY + (inCorridor ? 4.8 : 1.6));
  });

  let accLen = 0;
  let nextPierDist = 16;

  for (let i = 0; i < centerline.length; i++) {
    const [x, z] = centerline[i];
    if (i > 0) accLen += Math.hypot(x - centerline[i - 1][0], z - centerline[i - 1][1]);
    const [mx, mz] = computeClampedMiter(centerline, i);
    const lenM = Math.hypot(mx, mz) || 1;
    const nx = mx / lenM;
    const nz = mz / lenM;

    const cy = smoothHeights[i];
    routeNB.push(new THREE.Vector3(x + nx * trackHalfSep, cy + 0.16, z + nz * trackHalfSep));
    routeSB.push(new THREE.Vector3(x - nx * trackHalfSep, cy + 0.16, z - nz * trackHalfSep));

    const lx = x + mx * halfWidth;
    const lz = z + mz * halfWidth;
    const rx = x - mx * halfWidth;
    const rz = z - mz * halfWidth;

    positions.push(lx, cy, lz, rx, cy, rz);
    uvs.push(0, accLen / 6, 1, accLen / 6);

    // Unified concrete box-girder soffit + outer concrete safety parapets
    const soffitY = cy - 1.75;
    const railY = cy + 0.9;
    girderPos.push(
      lx, soffitY, lz,
      rx, soffitY, rz,
      lx, railY, lz,
      rx, railY, rz,
    );

    if (i < centerline.length - 1) {
      const b = i * 2;
      indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      const g = i * 4;
      girderIdx.push(
        g, g + 1, g + 4, g + 1, g + 5, g + 4,
        g, g + 4, g + 2, g + 2, g + 4, g + 6,
        g + 1, g + 3, g + 5, g + 3, g + 7, g + 5,
      );

      // Four steel rails (2 tracks side-by-side at -trackHalfSep and +trackHalfSep)
      const [nxPt, nzPt] = centerline[i + 1];
      const segLen = Math.hypot(nxPt - x, nzPt - z);
      const segYaw = Math.atan2(nxPt - x, nzPt - z);
      const nyPt = smoothHeights[i + 1];
      const segPitch = Math.atan2(nyPt - cy, segLen);
      for (const trackOff of [-trackHalfSep, trackHalfSep]) {
        for (const rOff of [-0.72, 0.72]) {
          const lat = trackOff + rOff;
          const rail = new THREE.BoxGeometry(0.11, 0.14, segLen + 0.15);
          rail.rotateX(-segPitch);
          rail.rotateY(segYaw);
          rail.translate(
            (x + nxPt) * 0.5 + nx * lat,
            (cy + nyPt) * 0.5 + 0.08,
            (z + nzPt) * 0.5 + nz * lat,
          );
          rails.push(stripUv(rail));
        }
      }
    }

    if (accLen >= nextPierDist) {
      nextPierDist += 28;
      const gY = terrain.getGroundHeight(x, z);
      const pierH = Math.max(2.6, cy - 1.6 - gY + 3.0);
      const pierGeo = new THREE.CylinderGeometry(0.92, 1.18, pierH, 10);
      pierGeo.translate(x, gY + pierH * 0.5 - 2.6, z);
      piers.push(stripUv(pierGeo));

      // Hammerhead concrete pier cap supporting the wide twin-track deck
      const nextPt = centerline[Math.min(centerline.length - 1, i + 1)];
      const prevPt = centerline[Math.max(0, i - 1)];
      const segYaw = Math.atan2(nextPt[0] - prevPt[0], nextPt[1] - prevPt[1]);
      const cap = new THREE.BoxGeometry(halfWidth * 1.85, 0.95, 1.8);
      cap.rotateY(segYaw);
      cap.translate(x, cy - 1.9, z);
      piers.push(stripUv(cap));

      // Center catenary portal pole + cross-arm spanning both tracks
      const mast = new THREE.CylinderGeometry(0.11, 0.15, 5.8, 6);
      mast.translate(x, cy + 2.9, z);
      masts.push(stripUv(mast));

      const crossArm = new THREE.BoxGeometry(trackHalfSep * 2.2, 0.14, 0.16);
      crossArm.rotateY(segYaw);
      crossArm.translate(x, cy + 5.45, z);
      masts.push(stripUv(crossArm));
    }
  }

  const deck = new THREE.BufferGeometry();
  deck.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  deck.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  deck.setIndex(indices);
  deck.computeVertexNormals();

  const girders = new THREE.BufferGeometry();
  girders.setAttribute('position', new THREE.Float32BufferAttribute(girderPos, 3));
  girders.setIndex(girderIdx);
  girders.computeVertexNormals();

  routeSB.reverse();
  return { deck, girders, piers, masts, rails, routes3D: [routeNB, routeSB] };
}

function pointInPoly(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export class RoadsAndAreasSystem {
  readonly group = new THREE.Group();
  readonly trolleyRoutes: THREE.Vector3[][] = [];
  readonly grassTimeUniform = { value: 0 };

  constructor(
    roads: CampusRoad[],
    areas: CampusArea[],
    terrain: TerrainSystem,
    textures: ProceduralTextures,
  ) {
    const roadBuckets: Record<RoadKind, THREE.BufferGeometry[]> = {
      arterial: [],
      campus_road: [],
      service: [],
      pedestrian: [],
      footway: [],
      steps: [],
      cycleway: [],
      trolley: [],
    };
    const plazaWalkGeos: THREE.BufferGeometry[] = [];
    const concreteStructGeos: THREE.BufferGeometry[] = [];
    const mastGeos: THREE.BufferGeometry[] = [];
    const railGeos: THREE.BufferGeometry[] = [];

    const roadSpecs: Record<RoadKind, { hw: number; yOff: number; uvLen: number }> = {
      arterial: { hw: 6.5, yOff: 0.05, uvLen: 14.0 },
      campus_road: { hw: 4.1, yOff: 0.055, uvLen: 10.0 },
      service: { hw: 2.0, yOff: 0.045, uvLen: 8.0 },
      pedestrian: { hw: 3.6, yOff: 0.105, uvLen: 7.0 },
      footway: { hw: 1.25, yOff: 0.06, uvLen: 6.0 },
      steps: { hw: 1.6, yOff: 0.06, uvLen: 4.0 },
      cycleway: { hw: 1.45, yOff: 0.07, uvLen: 8.0 },
      trolley: { hw: 2.9, yOff: 9.2, uvLen: 8.0 },
    };

    // Connect real OSM Library Walk northern terminus (~[1.7, 96.2]) seamlessly up to Geisel south ramp ([0.6, 51])
    const northLwConnector = buildDrapedRibbon(
      [
        [1.2, 50],
        [1.5, 74],
        [1.7, 97],
      ],
      6.1,
      0.105,
      terrain,
      2.0,
      7.0,
    );
    if (northLwConnector) roadBuckets.pedestrian.push(northLwConnector);

    const trolleyTracks: [number, number][][] = [];

    for (const r of roads) {
      if (r.pts.length < 2) continue;
      const spec = roadSpecs[r.kind];
      const hw = r.kind === 'cycleway' ? 1.15 : r.width ? r.width * 0.5 : spec.hw;
      const lname = (r.name || '').toLowerCase();

      if (r.kind === 'trolley') {
        trolleyTracks.push(r.pts);
        continue;
      }

      const midPt = r.pts[Math.floor(r.pts.length / 2)];
      const [mx, mz] = midPt;

      // Skip OSM steps/bridges inside Geisel Library's sculpted hero podium & approach
      if ((r.bridge || r.kind === 'steps') && Math.abs(mx) < 36 && mz > -34 && mz < 56) {
        continue;
      }
      // Skip OSM steps/footways/cycleways inside Epstein Family Amphitheater's sculpted bowl
      if (
        (r.kind === 'steps' || r.kind === 'footway' || r.kind === 'cycleway') &&
        Math.hypot(mx - 411, mz - 208) < 42
      ) {
        continue;
      }
      // Skip bare OSM footways/cycleways overlapping Alexis Smith's Snake Path mosaic
      if (
        lname.includes('snake path') ||
        ((r.kind === 'footway' || r.kind === 'cycleway') &&
          mx > 50 &&
          mx < 128 &&
          mz > -25 &&
          mz < 13 &&
          !r.bridge)
      ) {
        continue;
      }
      // Keep Torrey Pines Gliderport compacted sandstone bluff free of dark paved service loops
      if (r.kind === 'service' && mx < -980 && mz < -780) {
        continue;
      }

      if (r.kind === 'steps') {
        const stairParts = buildStaircase(r.pts, hw, terrain);
        roadBuckets.steps.push(...stairParts);
        continue;
      }

      if (r.bridge) {
        const isRoad = r.kind === 'arterial' || r.kind === 'campus_road' || r.kind === 'service';
        const br = buildBridgeDeck(r.pts, hw, terrain, isRoad);
        if (br) {
          if (r.kind === 'pedestrian' && !lname.includes('library walk')) {
            plazaWalkGeos.push(br.deckTop);
          } else {
            roadBuckets[r.kind].push(br.deckTop);
          }
          concreteStructGeos.push(...br.structure);
          terrain.addWalkableBridgePath(br.walkPts, hw + 0.5);
        }
        continue;
      }

      const distFromGeisel = Math.hypot(mx, mz);
      if (r.kind === 'footway' && distFromGeisel > 850) continue;
      if (r.kind === 'service' && distFromGeisel > 1050) continue;

      const isMajorSpine =
        lname.includes('library walk') ||
        lname.includes('ridge walk') ||
        lname.includes('warren mall');
      const effHw =
        r.kind === 'footway'
          ? Math.min(1.25, hw)
          : r.kind === 'pedestrian' && !isMajorSpine
            ? Math.min(2.2, hw)
            : hw;
      const yOff =
        r.kind === 'pedestrian' && !lname.includes('library walk') ? 0.068 : spec.yOff;
      const geo = buildDrapedRibbon(r.pts, effHw, yOff, terrain, 2.0, spec.uvLen);
      if (!geo) continue;

      if (r.kind === 'pedestrian' && !lname.includes('library walk')) {
        plazaWalkGeos.push(geo);
      } else {
        roadBuckets[r.kind].push(geo);
      }
    }

    if (trolleyTracks.length) {
      const built = buildUnifiedViaduct(trolleyTracks, terrain);
      if (built) {
        for (const route of built.routes3D) {
          if (route.length >= 4) this.trolleyRoutes.push(route);
        }
        roadBuckets.trolley.push(built.deck);
        concreteStructGeos.push(built.girders, ...built.piers);
        mastGeos.push(...built.masts);
        railGeos.push(...built.rails);
      }
    }

    const roadMats: Record<RoadKind, THREE.Material> = {
      arterial: new THREE.MeshStandardMaterial({
        map: textures.arterialAsphalt.map,
        bumpMap: textures.arterialAsphalt.bumpMap,
        bumpScale: 0.06,
        roughness: 0.88,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      campus_road: new THREE.MeshStandardMaterial({
        map: textures.asphalt.map,
        bumpMap: textures.asphalt.bumpMap,
        bumpScale: 0.06,
        roughness: 0.88,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      service: new THREE.MeshStandardMaterial({
        color: '#6e7379',
        map: textures.groundConcrete,
        roughness: 0.92,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      pedestrian: new THREE.MeshStandardMaterial({
        map: textures.paver.map,
        bumpMap: textures.paver.bumpMap,
        bumpScale: 0.05,
        roughness: 0.86,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
      }),
      footway: new THREE.MeshStandardMaterial({
        color: '#dcd2c2',
        map: textures.groundConcrete,
        roughness: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      steps: new THREE.MeshStandardMaterial({
        color: '#c8bfb0',
        roughness: 0.9,
      }),
      cycleway: new THREE.MeshStandardMaterial({
        color: '#5c7c71',
        roughness: 0.88,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      trolley: new THREE.MeshStandardMaterial({
        color: '#9e9b95',
        map: textures.groundConcrete,
        roughness: 0.88,
      }),
    };

    for (const kind of Object.keys(roadBuckets) as RoadKind[]) {
      const list = roadBuckets[kind];
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, roadMats[kind]);
      mesh.receiveShadow = true;
      if (kind === 'trolley' || kind === 'steps') mesh.castShadow = true;
      this.group.add(mesh);
    }

    if (plazaWalkGeos.length) {
      const mergedPlaza = mergeGeometries(plazaWalkGeos, false);
      for (const g of plazaWalkGeos) g.dispose();
      if (mergedPlaza) {
        const mesh = new THREE.Mesh(
          mergedPlaza,
          new THREE.MeshStandardMaterial({
            color: '#c8bfb0',
            map: textures.groundConcrete,
            roughness: 0.88,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3,
          }),
        );
        mesh.receiveShadow = true;
        this.group.add(mesh);
      }
    }

    if (concreteStructGeos.length) {
      const mergedStruct = mergeGeometries(concreteStructGeos, false);
      for (const g of concreteStructGeos) g.dispose();
      if (mergedStruct) {
        const mesh = new THREE.Mesh(
          mergedStruct,
          new THREE.MeshStandardMaterial({ color: '#c4bdb0', roughness: 0.9 }),
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.group.add(mesh);
      }
    }

    if (railGeos.length) {
      const mergedRails = mergeGeometries(railGeos, false);
      for (const g of railGeos) g.dispose();
      if (mergedRails) {
        const railMesh = new THREE.Mesh(
          mergedRails,
          new THREE.MeshStandardMaterial({ color: '#586069', roughness: 0.35, metalness: 0.78 }),
        );
        this.group.add(railMesh);
      }
    }

    if (mastGeos.length) {
      const mergedMasts = mergeGeometries(mastGeos, false);
      for (const g of mastGeos) g.dispose();
      if (mergedMasts) {
        const mastMesh = new THREE.Mesh(
          mergedMasts,
          new THREE.MeshStandardMaterial({ color: '#424c57', roughness: 0.45, metalness: 0.6 }),
        );
        mastMesh.castShadow = true;
        this.group.add(mastMesh);
      }
    }

    this.buildSwayingGrassTufts(areas, roads, terrain);
  }

  /**
   * Scatters delicate sunlit grass blades across UCSD lawns (excluding courts, tracks, parking, and paths).
   */
  private buildSwayingGrassTufts(areas: CampusArea[], roads: CampusRoad[], terrain: TerrainSystem): void {
    const spots: [number, number, number][] = [];
    let seed = 20260412;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const excludedPolys = areas
      .filter((a) => a.poly.length >= 3 && (a.kind === 'plaza' || a.kind === 'parking' || a.kind === 'court' || a.kind === 'track'))
      .map((a) => a.poly);

    const nearRoadOrPlaza = (x: number, z: number): boolean => {
      for (const poly of excludedPolys) {
        if (pointInPoly(x, z, poly)) return true;
      }
      for (const r of roads) {
        if (r.kind === 'trolley' || r.pts.length < 2) continue;
        const pad = r.kind === 'arterial' ? 7.5 : r.kind === 'pedestrian' ? 5.5 : 3.2;
        for (let i = 0; i < r.pts.length - 1; i++) {
          const [ax, az] = r.pts[i];
          const [bx, bz] = r.pts[i + 1];
          const dx = bx - ax;
          const dz = bz - az;
          const lsq = dx * dx + dz * dz;
          const t = lsq > 1e-4 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lsq)) : 0;
          if (Math.hypot(x - (ax + t * dx), z - (az + t * dz)) < pad) return true;
        }
      }
      return false;
    };

    const maxTufts = 3600;
    for (const a of areas) {
      if (spots.length >= maxTufts) break;
      if (a.kind !== 'lawn' || a.poly.length < 3) continue;
      const lname = (a.name || '').toLowerCase();
      if (lname.includes('track') || lname.includes('tennis') || lname.includes('basketball')) continue;

      let minX = Infinity,
        maxX = -Infinity,
        minZ = Infinity,
        maxZ = -Infinity;
      for (const [x, z] of a.poly) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      if (Math.hypot(cx, cz) > 850) continue;

      const boxArea = (maxX - minX) * (maxZ - minZ);
      const target = Math.min(140, Math.max(8, Math.floor(boxArea / 95)));
      let placed = 0;
      for (let tries = 0; tries < target * 3 && placed < target && spots.length < maxTufts; tries++) {
        const tx = minX + rand() * (maxX - minX);
        const tz = minZ + rand() * (maxZ - minZ);
        if (!pointInPoly(tx, tz, a.poly)) continue;
        if (nearRoadOrPlaza(tx, tz)) continue;
        const ty = terrain.getGroundHeight(tx, tz);
        spots.push([tx, ty, tz]);
        placed++;
      }
    }

    if (!spots.length) return;

    const blades: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI + 0.25;
      const b = new THREE.PlaneGeometry(0.28, 0.18, 1, 2);
      const pos = b.attributes.position;
      for (let v = 0; v < pos.count; v++) {
        const y = pos.getY(v);
        const hNorm = (y + 0.09) / 0.18;
        pos.setX(v, pos.getX(v) * (1.0 - hNorm * 0.82));
        pos.setY(v, hNorm * 0.18);
        pos.setZ(v, hNorm * hNorm * 0.05);
      }
      b.rotateY(ang);
      b.computeVertexNormals();
      blades.push(b);
    }
    const tuftGeo = mergeGeometries(blades, false)!;
    blades.forEach((g) => g.dispose());

    const mat = new THREE.MeshStandardMaterial({
      color: '#79a554',
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.1,
      side: THREE.DoubleSide,
    });

    const uTime = this.grassTimeUniform;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          varying float vBladeH;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vBladeH = clamp(position.y / 0.18, 0.0, 1.0);
          vec4 instPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sway = sin(uTime * 1.85 + instPos.x * 0.18 + instPos.z * 0.14) * 0.05;
          transformed.x += sway * vBladeH * vBladeH;
          transformed.z += sway * 0.45 * vBladeH * vBladeH;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying float vBladeH;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 rootCol = vec3(0.66, 0.78, 0.54);
          vec3 tipCol = vec3(1.00, 1.10, 0.72);
          diffuseColor.rgb *= mix(rootCol, tipCol, smoothstep(0.05, 0.95, vBladeH));`,
        );
    };

    const inst = new THREE.InstancedMesh(tuftGeo, mat, spots.length);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    spots.forEach(([x, y, z], i) => {
      const s = 0.65 + rand() * 0.5;
      dummy.position.set(x, y - 0.03, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(s, s * (0.75 + rand() * 0.4), s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.26 + (rand() - 0.5) * 0.04, 0.22, 0.76 + rand() * 0.16);
      inst.setColorAt(i, tint);
    });
    inst.receiveShadow = true;
    this.group.add(inst);
  }

  update(timeSec: number): void {
    this.grassTimeUniform.value = timeSec;
  }
}
