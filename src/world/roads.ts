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
  stepMeters = 3.0,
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
    const cy = terrain.getGroundHeight(x, z) + yOffset + 0.03;
    const ry = terrain.getGroundHeight(rx, rz) + yOffset;

    positions.push(lx, ly, lz, x, cy, z, rx, ry, rz);
    uvs.push(0, accLen / uvLengthScale, 0.5, accLen / uvLengthScale, 1, accLen / uvLengthScale);

    if (i < sampled.length - 1) {
      const b = i * 3;
      // Upward (+Y) counter-clockwise winding so front faces are never culled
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

function buildViaductDeck(
  pts: [number, number][],
  halfWidth: number,
  deckOffset: number,
  terrain: TerrainSystem,
): { deck: THREE.BufferGeometry; piers: THREE.BufferGeometry[]; rails: THREE.BufferGeometry[] } | null {
  if (pts.length < 2) return null;
  const sampled = resamplePolyline(pts, 4.5);
  if (sampled.length < 2) return null;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const piers: THREE.BufferGeometry[] = [];
  const rails: THREE.BufferGeometry[] = [];
  let accLen = 0;
  let nextPierDist = 12;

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
      indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }

    if (accLen >= nextPierDist) {
      nextPierDist += 24;
      const gY = terrain.getGroundHeight(x, z);
      const pierH = Math.max(2.6, cy - gY + 3.0);
      const pierGeo = new THREE.CylinderGeometry(0.68, 0.92, pierH, 10);
      pierGeo.translate(x, gY + pierH * 0.5 - 2.5, z);
      piers.push(pierGeo);

      // Overhead Blue Line catenary mast pole
      const mast = new THREE.CylinderGeometry(0.11, 0.14, 5.4, 6);
      mast.translate(x + nx * (halfWidth - 0.25), cy + 2.7, z + nz * (halfWidth - 0.25));
      rails.push(mast);
    }
  }

  const deck = new THREE.BufferGeometry();
  deck.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  deck.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  deck.setIndex(indices);
  deck.computeVertexNormals();
  return { deck, piers, rails };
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
  readonly trolleyRoutes: [number, number][][] = [];
  readonly grassTimeUniform = { value: 0 };

  constructor(
    roads: CampusRoad[],
    areas: CampusArea[],
    terrain: TerrainSystem,
    textures: ProceduralTextures,
  ) {
    const roadBuckets: Record<RoadKind, THREE.BufferGeometry[]> = {
      road: [],
      pedestrian: [],
      footway: [],
      cycleway: [],
      trolley: [],
    };
    const pierGeos: THREE.BufferGeometry[] = [];
    const mastGeos: THREE.BufferGeometry[] = [];

    const roadSpecs: Record<RoadKind, { hw: number; yOff: number; uvLen: number }> = {
      road: { hw: 4.1, yOff: 0.22, uvLen: 10.0 },
      pedestrian: { hw: 4.8, yOff: 0.28, uvLen: 6.5 },
      footway: { hw: 1.5, yOff: 0.2, uvLen: 6.0 },
      cycleway: { hw: 1.85, yOff: 0.24, uvLen: 8.0 },
      trolley: { hw: 3.1, yOff: 2.2, uvLen: 8.0 },
    };

    // Hero continuous Library Walk promenade connecting Geisel south approach to Price Center & Center Hall
    const mainLibraryWalk = buildDrapedRibbon(
      [
        [0.0, 54],
        [0.6, 86],
        [1.4, 130],
        [2.2, 185],
        [3.5, 250],
        [4.5, 340],
      ],
      7.4,
      0.3,
      terrain,
      2.2,
      7.0,
    );
    if (mainLibraryWalk) roadBuckets.pedestrian.push(mainLibraryWalk);

    for (const r of roads) {
      if (r.kind === 'footway') continue; // Crisp at 4096px in stylized ground albedo

      if (r.kind === 'trolley') {
        if (r.pts.length >= 4) this.trolleyRoutes.push(r.pts);
        const built = buildViaductDeck(r.pts, roadSpecs.trolley.hw, roadSpecs.trolley.yOff, terrain);
        if (built) {
          roadBuckets.trolley.push(built.deck);
          pierGeos.push(...built.piers);
          mastGeos.push(...built.rails);
        }
        continue;
      }

      const spec = roadSpecs[r.kind];
      const lname = (r.name || '').toLowerCase();
      const isLibraryWalk = lname.includes('library walk');
      const isRidgeWalk = lname.includes('ridge walk');
      const hw = isLibraryWalk ? 7.6 : isRidgeWalk ? 5.2 : spec.hw;
      const geo = buildDrapedRibbon(r.pts, hw, spec.yOff, terrain, 3.0, spec.uvLen);
      if (geo) roadBuckets[r.kind].push(geo);
    }

    const roadMats: Record<RoadKind, THREE.Material> = {
      road: new THREE.MeshStandardMaterial({
        map: textures.asphalt.map,
        bumpMap: textures.asphalt.bumpMap,
        bumpScale: 0.08,
        roughness: 0.88,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      pedestrian: new THREE.MeshStandardMaterial({
        map: textures.paver.map,
        bumpMap: textures.paver.bumpMap,
        bumpScale: 0.06,
        roughness: 0.86,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
      footway: new THREE.MeshStandardMaterial({
        color: '#dfd5c5',
        roughness: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      cycleway: new THREE.MeshStandardMaterial({
        color: '#5a8f7b',
        roughness: 0.84,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      trolley: new THREE.MeshStandardMaterial({
        color: '#c2bdb3',
        roughness: 0.85,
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
      if (kind === 'trolley') mesh.castShadow = true;
      this.group.add(mesh);
    }

    if (pierGeos.length) {
      const mergedPiers = mergeGeometries(pierGeos, false);
      for (const g of pierGeos) g.dispose();
      if (mergedPiers) {
        const pierMesh = new THREE.Mesh(
          mergedPiers,
          new THREE.MeshStandardMaterial({ color: '#c4bdb0', roughness: 0.9 }),
        );
        pierMesh.castShadow = true;
        pierMesh.receiveShadow = true;
        this.group.add(pierMesh);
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

    this.buildSwayingGrassTufts(areas, terrain);
  }

  /**
   * Scatters thousands of sunlit stylized grass tufts across UCSD's signature lawns
   * (Sun God Lawn, Sixth/Muir/Revelle lawns, Matthews Quad, Warren lawns) with gentle sea-breeze sway.
   */
  private buildSwayingGrassTufts(areas: CampusArea[], terrain: TerrainSystem): void {
    const spots: [number, number, number][] = [];
    let seed = 20260412;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const maxTufts = 3200;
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
      if (Math.hypot(cx, cz) > 780) continue; // Focus lush tufts across walkable core campus

      const boxArea = (maxX - minX) * (maxZ - minZ);
      const target = Math.min(180, Math.max(12, Math.floor(boxArea / 75)));
      let placed = 0;
      for (let tries = 0; tries < target * 3 && placed < target && spots.length < maxTufts; tries++) {
        const tx = minX + rand() * (maxX - minX);
        const tz = minZ + rand() * (maxZ - minZ);
        if (!pointInPoly(tx, tz, a.poly)) continue;
        // Keep Library Walk clear
        if (Math.abs(tx - 1.5) < 9.5 && tz > 40 && tz < 350) continue;
        const ty = terrain.getGroundHeight(tx, tz);
        spots.push([tx, ty, tz]);
        placed++;
      }
    }

    if (!spots.length) return;

    // Crossed 3-blade stylized grass tuft geometry with vertical gradient baked in UV.y
    const blades: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI + 0.25;
      const b = new THREE.PlaneGeometry(0.55, 0.34, 1, 2);
      // Taper top vertices inward to form natural grass blade points
      const pos = b.attributes.position;
      for (let v = 0; v < pos.count; v++) {
        const y = pos.getY(v);
        const hNorm = (y + 0.17) / 0.34; // 0 at root -> 1 at tip
        pos.setX(v, pos.getX(v) * (1.0 - hNorm * 0.72));
        pos.setY(v, hNorm * 0.34);
        pos.setZ(v, hNorm * hNorm * 0.08);
      }
      b.rotateY(ang);
      b.computeVertexNormals();
      blades.push(b);
    }
    const tuftGeo = mergeGeometries(blades, false)!;
    blades.forEach((g) => g.dispose());

    const mat = new THREE.MeshStandardMaterial({
      color: '#5f8f41',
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
          vBladeH = clamp(position.y / 0.34, 0.0, 1.0);
          vec4 instPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sway = sin(uTime * 1.85 + instPos.x * 0.18 + instPos.z * 0.14) * 0.08;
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
          // Rich painterly root-to-sunlit-tip gradient blending seamlessly into lawn turf
          vec3 rootCol = vec3(0.58, 0.72, 0.48);
          vec3 tipCol = vec3(1.06, 1.18, 0.74);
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
