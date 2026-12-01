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
    const steps = Math.max(1, Math.ceil(dist / stepMeters));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      sampled.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
    }
  }
  sampled.push(pts[pts.length - 1]);
  return sampled;
}

function buildDrapedRibbon(
  pts: [number, number][],
  halfWidth: number,
  yOffset: number,
  terrain: TerrainSystem,
  stepMeters = 3.5,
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

function buildViaductDeck(
  pts: [number, number][],
  halfWidth: number,
  deckOffset: number,
  terrain: TerrainSystem,
): { deck: THREE.BufferGeometry; piers: THREE.BufferGeometry[] } | null {
  if (pts.length < 2) return null;
  const sampled = resamplePolyline(pts, 4.5);
  if (sampled.length < 2) return null;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const piers: THREE.BufferGeometry[] = [];
  let accLen = 0;
  let nextPierDist = 10;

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

    const cy = terrain.getGroundHeight(x, z) + deckOffset;
    positions.push(lx, cy, lz, rx, cy, rz);
    uvs.push(0, accLen / 6, 1, accLen / 6);

    if (i < sampled.length - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }

    if (accLen >= nextPierDist) {
      nextPierDist += 24;
      const gY = terrain.getGroundHeight(x, z);
      const pierH = Math.max(2.5, cy - gY + 3.0);
      const pierGeo = new THREE.CylinderGeometry(0.65, 0.85, pierH, 8);
      pierGeo.translate(x, gY + pierH * 0.5 - 2.5, z);
      piers.push(pierGeo);
    }
  }

  const deck = new THREE.BufferGeometry();
  deck.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  deck.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  deck.setIndex(indices);
  deck.computeVertexNormals();
  return { deck, piers };
}

export class RoadsAndAreasSystem {
  readonly group = new THREE.Group();
  readonly trolleyRoutes: [number, number][][] = [];

  constructor(
    roads: CampusRoad[],
    _areas: CampusArea[],
    terrain: TerrainSystem,
    textures: ProceduralTextures,
  ) {
    // Roads, Library Walk, cycleways, trolley viaduct (areas & minor footways live cleanly on terrain texture!)
    const roadBuckets: Record<RoadKind, THREE.BufferGeometry[]> = {
      road: [],
      pedestrian: [],
      footway: [],
      cycleway: [],
      trolley: [],
    };
    const pierGeos: THREE.BufferGeometry[] = [];

    const roadSpecs: Record<RoadKind, { hw: number; yOff: number }> = {
      road: { hw: 3.8, yOff: 0.16 },
      pedestrian: { hw: 4.8, yOff: 0.22 },
      footway: { hw: 1.5, yOff: 0.18 },
      cycleway: { hw: 1.75, yOff: 0.19 },
      trolley: { hw: 2.9, yOff: 1.6 },
    };

    // Explicit continuous Library Walk bridge from Geisel Forum South stairs (z=32) to OSM end (z=98)
    const libraryWalkBridge = buildDrapedRibbon(
      [
        [0.4, 34],
        [1.1, 64],
        [1.7, 98],
      ],
      8.2,
      0.24,
      terrain,
      3.0,
    );
    if (libraryWalkBridge) roadBuckets.pedestrian.push(libraryWalkBridge);

    for (const r of roads) {
      if (r.kind === 'footway') continue; // Softly baked into high-res terrain ground texture

      if (r.kind === 'trolley') {
        if (r.pts.length >= 4) this.trolleyRoutes.push(r.pts);
        const built = buildViaductDeck(r.pts, roadSpecs.trolley.hw, roadSpecs.trolley.yOff, terrain);
        if (built) {
          roadBuckets.trolley.push(built.deck);
          pierGeos.push(...built.piers);
        }
        continue;
      }

      const spec = roadSpecs[r.kind];
      const lname = (r.name || '').toLowerCase();
      const isLibraryWalk = lname.includes('library walk');
      const isRidgeWalk = lname.includes('ridge walk');
      const hw = isLibraryWalk ? 8.2 : isRidgeWalk ? 5.6 : spec.hw;
      const geo = buildDrapedRibbon(r.pts, hw, spec.yOff, terrain, 3.5);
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
        color: '#cabca7',
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      cycleway: new THREE.MeshLambertMaterial({
        color: '#6b8577',
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      trolley: new THREE.MeshLambertMaterial({
        color: '#93979b',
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

    if (pierGeos.length) {
      const mergedPiers = mergeGeometries(pierGeos, false);
      for (const g of pierGeos) g.dispose();
      if (mergedPiers) {
        const pierMesh = new THREE.Mesh(
          mergedPiers,
          new THREE.MeshLambertMaterial({ color: '#9c968b' }),
        );
        pierMesh.castShadow = true;
        pierMesh.receiveShadow = true;
        this.group.add(pierMesh);
      }
    }
  }
}
