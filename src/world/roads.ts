import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CampusArea, CampusRoad, RoadKind } from './types';
import type { TerrainSystem } from './terrain';
import type { ProceduralTextures } from './textures';

function buildDrapedRibbon(
  pts: [number, number][],
  halfWidth: number,
  yOffset: number,
  terrain: TerrainSystem,
  stepMeters = 4,
): THREE.BufferGeometry | null {
  if (pts.length < 2) return null;

  // Resample polyline so ribbons follow hillsides smoothly without sinking into terrain
  const sampled: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(dist / stepMeters));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      sampled.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
    }
  }
  sampled.push(pts[pts.length - 1]);

  if (sampled.length < 2) return null;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let accLen = 0;

  for (let i = 0; i < sampled.length; i++) {
    const [x, z] = sampled[i];
    if (i > 0) {
      accLen += Math.hypot(x - sampled[i - 1][0], z - sampled[i - 1][1]);
    }
    const prev = sampled[Math.max(0, i - 1)];
    const next = sampled[Math.min(sampled.length - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const nx = -dz;
    const nz = dx;

    const lx = x + nx * halfWidth;
    const lz = z + nz * halfWidth;
    const rx = x - nx * halfWidth;
    const rz = z - nz * halfWidth;

    const ly = terrain.getGroundHeight(lx, lz) + yOffset;
    const ry = terrain.getGroundHeight(rx, rz) + yOffset;

    positions.push(lx, ly, lz, rx, ry, rz);
    uvs.push(0, accLen / 6, 1, accLen / 6);

    if (i < sampled.length - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildDrapedPolygon(
  poly: [number, number][],
  yOffset: number,
  terrain: TerrainSystem,
): THREE.BufferGeometry | null {
  if (poly.length < 3) return null;
  const shape = new THREE.Shape();
  shape.moveTo(poly[0][0], -poly[0][1]);
  for (let i = 1; i < poly.length; i++) {
    shape.lineTo(poly[i][0], -poly[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, terrain.getGroundHeight(x, z) + yOffset);
  }
  geo.computeVertexNormals();
  return geo;
}

export class RoadsAndAreasSystem {
  readonly group = new THREE.Group();
  readonly trolleyRoutes: [number, number][][] = [];

  constructor(
    roads: CampusRoad[],
    areas: CampusArea[],
    terrain: TerrainSystem,
    textures: ProceduralTextures,
  ) {
    // 1. Campus lawns, forests, plazas, water
    const areaBuckets: Record<'lawn' | 'forest' | 'plaza' | 'water', THREE.BufferGeometry[]> = {
      lawn: [],
      forest: [],
      plaza: [],
      water: [],
    };

    for (const a of areas) {
      const yOff = a.kind === 'plaza' ? 0.14 : a.kind === 'water' ? 0.16 : 0.08;
      const geo = buildDrapedPolygon(a.poly, yOff, terrain);
      if (geo) areaBuckets[a.kind].push(geo);
    }

    const areaStyles: Record<'lawn' | 'forest' | 'plaza' | 'water', { color: string; polyOffset: number }> = {
      lawn: { color: '#648f4f', polyOffset: -1 },
      forest: { color: '#5f6b47', polyOffset: -1 },
      plaza: { color: '#cab9a2', polyOffset: -2 },
      water: { color: '#2b7c9c', polyOffset: -3 },
    };

    for (const kind of Object.keys(areaBuckets) as ('lawn' | 'forest' | 'plaza' | 'water')[]) {
      const list = areaBuckets[kind];
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      const cfg = areaStyles[kind];
      const mat = new THREE.MeshLambertMaterial({
        color: cfg.color,
        polygonOffset: true,
        polygonOffsetFactor: cfg.polyOffset,
        polygonOffsetUnits: cfg.polyOffset,
      });
      const mesh = new THREE.Mesh(merged, mat);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }

    // 2. Roads, Library Walk, footways, cycleways, trolley viaduct
    const roadBuckets: Record<RoadKind, THREE.BufferGeometry[]> = {
      road: [],
      pedestrian: [],
      footway: [],
      cycleway: [],
      trolley: [],
    };

    const roadSpecs: Record<RoadKind, { hw: number; yOff: number }> = {
      road: { hw: 3.6, yOff: 0.18 },
      pedestrian: { hw: 4.5, yOff: 0.24 },
      footway: { hw: 1.6, yOff: 0.2 },
      cycleway: { hw: 1.7, yOff: 0.21 },
      trolley: { hw: 2.8, yOff: 1.2 },
    };

    for (const r of roads) {
      if (r.kind === 'trolley' && r.pts.length >= 4) {
        this.trolleyRoutes.push(r.pts);
      }
      const spec = roadSpecs[r.kind];
      // Make Library Walk notably wide and inviting
      const isLibraryWalk = (r.name || '').toLowerCase().includes('library walk');
      const hw = isLibraryWalk ? 7.2 : spec.hw;
      const geo = buildDrapedRibbon(r.pts, hw, spec.yOff, terrain, 4.5);
      if (geo) roadBuckets[r.kind].push(geo);
    }

    const roadMats: Record<RoadKind, THREE.Material> = {
      road: new THREE.MeshLambertMaterial({
        map: textures.asphalt,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      pedestrian: new THREE.MeshLambertMaterial({
        map: textures.paver,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
      footway: new THREE.MeshLambertMaterial({
        color: '#cec0ad',
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      cycleway: new THREE.MeshLambertMaterial({
        color: '#768d80',
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      trolley: new THREE.MeshLambertMaterial({
        color: '#8f9396',
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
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
      this.group.add(mesh);
    }
  }
}
