import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuildingStyle, CampusBuilding } from './types';
import type { TerrainSystem } from './terrain';
import type { ProceduralTextures } from './textures';

interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  poly: [number, number][];
  topY: number;
}

const STYLE_ROOF_COLORS: Record<BuildingStyle, string> = {
  brutalist: '#9b958b',
  sandstone: '#c9b8a1',
  terracotta: '#b88c70',
  modern: '#505e6d',
  athletic: '#8e99a3',
  residential: '#beb09d',
  parking: '#838079',
  research: '#a9aeb3',
};

function applyUcsdBuildingOverrides(raw: CampusBuilding): CampusBuilding {
  const b: CampusBuilding = { ...raw };
  const name = (b.name || '').toLowerCase();

  if (name.includes('epstein family amphitheater')) {
    b.skipHero = true;
    return b;
  }

  if (name.includes('applied physics and mathematics')) {
    b.height = 28;
    b.style = 'brutalist';
  } else if (name.includes('peterson hall')) {
    b.height = 11.5;
    b.style = 'brutalist';
  } else if (name === 'catalyst' || name === 'tapestry' || name === 'kaleidoscope') {
    b.height = 30;
    b.style = 'modern';
  } else if (
    name === 'alianza' ||
    name === 'umoja' ||
    name === 'sankofa' ||
    name === 'pulse' ||
    name === 'azad' ||
    name === 'coalition'
  ) {
    b.style = 'modern';
  } else if (name.includes('atkinson hall')) {
    b.height = 24;
    b.style = 'modern';
  } else if (name.includes('bioengineering')) {
    b.height = 21;
    b.style = 'modern';
  } else if (name === 'price center') {
    b.style = 'terracotta';
  } else if (name.includes('computer science')) {
    b.height = 19;
    b.style = 'terracotta';
  } else if (name === 'student services center') {
    b.height = 21;
    b.style = 'terracotta';
  } else if (name === 'center hall') {
    b.height = 13;
    b.style = 'terracotta';
  } else if (name.includes('warren lecture') || name.includes('student success')) {
    b.height = Math.max(b.height, 15);
    b.style = 'terracotta';
  } else if (
    name.includes('supercomputer') ||
    name.includes('clinical research') ||
    name.includes('natural science') ||
    name.includes('biomed')
  ) {
    b.style = 'research';
  }

  return b;
}

function appendBoxColored(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  color: THREE.Color,
  positions: number[],
  normals: number[],
  colors: number[],
): void {
  const box = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  box.translate(cx, cy, cz);
  const p = box.attributes.position;
  const n = box.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    positions.push(p.getX(i), p.getY(i), p.getZ(i));
    normals.push(n.getX(i), n.getY(i), n.getZ(i));
    colors.push(color.r, color.g, color.b);
  }
  box.dispose();
}

export class BuildingSystem {
  readonly group = new THREE.Group();
  readonly materials: THREE.MeshStandardMaterial[] = [];
  private colliders: ColliderBox[] = [];
  private grid = new Map<string, ColliderBox[]>();
  private buildingTopY = new Map<string, number>();
  private readonly cellSize = 40;

  constructor(
    buildings: CampusBuilding[],
    terrain: TerrainSystem,
    textures: ProceduralTextures,
  ) {
    const wallBuckets: Record<BuildingStyle, THREE.BufferGeometry[]> = {
      brutalist: [],
      sandstone: [],
      terracotta: [],
      modern: [],
      athletic: [],
      residential: [],
      parking: [],
      research: [],
    };
    const roofPositions: number[] = [];
    const roofNormals: number[] = [];
    const roofColors: number[] = [];
    const solarGeos: THREE.BufferGeometry[] = [];

    for (const rawB of buildings) {
      const b = applyUcsdBuildingOverrides(rawB);
      if (b.poly.length < 3) continue;

      let minGround = Infinity;
      let maxGround = -Infinity;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let sumX = 0;
      let sumZ = 0;

      for (const [x, z] of b.poly) {
        const g = terrain.getGroundHeight(x, z);
        if (g < minGround) minGround = g;
        if (g > maxGround) maxGround = g;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
        sumX += x;
        sumZ += z;
      }

      const baseY = minGround - 8;
      const topY = maxGround + b.height;
      const totalH = topY - baseY;

      if (b.name) {
        this.buildingTopY.set(b.name.toLowerCase(), topY);
      }

      if (!b.skipHero) {
        const box: ColliderBox = { minX, maxX, minZ, maxZ, poly: b.poly, topY };
        this.colliders.push(box);
        this.insertGrid(box);
      }

      if (b.skipHero) continue;

      const shape = new THREE.Shape();
      shape.moveTo(b.poly[0][0], -b.poly[0][1]);
      for (let i = 1; i < b.poly.length; i++) {
        shape.lineTo(b.poly[i][0], -b.poly[i][1]);
      }
      shape.closePath();

      const ext = new THREE.ExtrudeGeometry(shape, {
        depth: totalH,
        bevelEnabled: false,
        steps: 1,
      });
      ext.rotateX(-Math.PI / 2);
      ext.translate(0, baseY, 0);

      const nonIdx = ext.toNonIndexed();
      nonIdx.computeVertexNormals();
      const pos = nonIdx.attributes.position;
      const norm = nonIdx.attributes.normal;

      const wallPositions: number[] = [];
      const wallNormals: number[] = [];
      const wallUvs: number[] = [];

      const roofCol = new THREE.Color(STYLE_ROOF_COLORS[b.style]);

      for (let i = 0; i < pos.count; i += 3) {
        const ny = norm.getY(i);
        if (ny > 0.7) {
          for (let k = 0; k < 3; k++) {
            const idx = i + k;
            roofPositions.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
            roofNormals.push(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
            roofColors.push(roofCol.r, roofCol.g, roofCol.b);
          }
        } else if (ny > -0.7) {
          // Tangent-aligned UVs along face direction (-nz, nx) eliminate texture smearing on any wall angle
          const nx = norm.getX(i);
          const nz = norm.getZ(i);
          const horiz = Math.hypot(nx, nz) || 1;
          const tx = -nz / horiz;
          const tz = nx / horiz;

          for (let k = 0; k < 3; k++) {
            const idx = i + k;
            const px = pos.getX(idx);
            const py = pos.getY(idx);
            const pz = pos.getZ(idx);
            wallPositions.push(px, py, pz);
            wallNormals.push(nx, ny, nz);
            const uCoord = (px * tx + pz * tz) / 14.0;
            const vCoord = (py - maxGround) / 14.4;
            wallUvs.push(uCoord, vCoord);
          }
        }
      }

      ext.dispose();
      nonIdx.dispose();

      if (wallPositions.length) {
        const wg = new THREE.BufferGeometry();
        wg.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
        wg.setAttribute('normal', new THREE.Float32BufferAttribute(wallNormals, 3));
        wg.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));
        wallBuckets[b.style].push(wg);
      }

      // Rooftop mechanical penthouses on larger buildings for realistic UCSD skyline silhouettes
      const bw = maxX - minX;
      const bd = maxZ - minZ;
      const cx = sumX / b.poly.length;
      const cz = sumZ / b.poly.length;

      if (bw * bd > 680 && b.style !== 'parking' && pointInPoly(cx, cz, b.poly)) {
        const pw = Math.min(18, bw * 0.28);
        const pd = Math.min(18, bd * 0.28);
        const ph = b.height > 20 ? 3.2 : 2.1;
        const pentCol = roofCol.clone().multiplyScalar(0.84);
        appendBoxColored(
          cx,
          topY + ph * 0.5,
          cz,
          pw,
          ph,
          pd,
          pentCol,
          roofPositions,
          roofNormals,
          roofColors,
        );
      }

      // Iconic UCSD Solar PV Canopy arrays on top of parking structures
      if (b.style === 'parking' && bw > 22 && bd > 22) {
        const step = 13;
        for (let sx = minX + 10; sx <= maxX - 10; sx += step) {
          for (let sz = minZ + 10; sz <= maxZ - 10; sz += step) {
            if (!pointInPoly(sx, sz, b.poly)) continue;
            const panel = new THREE.BoxGeometry(9.5, 0.28, 9.5);
            panel.rotateX(0.14);
            panel.translate(sx, topY + 2.4, sz);
            solarGeos.push(panel);
          }
        }
      }
    }

    // Merge wall geometries per style (8 draw calls total for all 670+ buildings)
    for (const style of Object.keys(wallBuckets) as BuildingStyle[]) {
      const list = wallBuckets[style];
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;

      const tex = textures.facades[style];
      const mat = new THREE.MeshStandardMaterial({
        map: tex.map,
        emissiveMap: tex.emissiveMap,
        emissive: new THREE.Color('#ffd391'),
        emissiveIntensity: 0.0,
        roughness: style === 'modern' ? 0.34 : style === 'research' ? 0.55 : 0.85,
        metalness: style === 'modern' ? 0.28 : style === 'research' ? 0.14 : 0.04,
      });
      this.materials.push(mat);

      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }

    // Single draw call for all rooftops + mechanical penthouses
    if (roofPositions.length) {
      const roofGeo = new THREE.BufferGeometry();
      roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofPositions, 3));
      roofGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roofNormals, 3));
      roofGeo.setAttribute('color', new THREE.Float32BufferAttribute(roofColors, 3));
      const roofMat = new THREE.MeshLambertMaterial({ vertexColors: true });
      const roofMesh = new THREE.Mesh(roofGeo, roofMat);
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      this.group.add(roofMesh);
    }

    // Single draw call for parking structure solar PV canopies
    if (solarGeos.length) {
      const mergedSolar = mergeGeometries(solarGeos, false);
      for (const g of solarGeos) g.dispose();
      if (mergedSolar) {
        const solarMat = new THREE.MeshStandardMaterial({
          color: '#1b3554',
          roughness: 0.24,
          metalness: 0.52,
        });
        const solarMesh = new THREE.Mesh(mergedSolar, solarMat);
        solarMesh.castShadow = true;
        solarMesh.receiveShadow = true;
        this.group.add(solarMesh);
      }
    }
  }

  getBuildingTopY(namePart: string): number | null {
    const key = namePart.toLowerCase();
    for (const [name, topY] of this.buildingTopY) {
      if (name.includes(key)) return topY;
    }
    return null;
  }

  addColliderPoly(poly: [number, number][], topY = 40): void {
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const [x, z] of poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const box: ColliderBox = { minX, maxX, minZ, maxZ, poly, topY };
    this.colliders.push(box);
    this.insertGrid(box);
  }

  private insertGrid(box: ColliderBox): void {
    const cx0 = Math.floor(box.minX / this.cellSize);
    const cx1 = Math.floor(box.maxX / this.cellSize);
    const cz0 = Math.floor(box.minZ / this.cellSize);
    const cz1 = Math.floor(box.maxZ / this.cellSize);
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const key = `${cx},${cz}`;
        let arr = this.grid.get(key);
        if (!arr) {
          arr = [];
          this.grid.set(key, arr);
        }
        arr.push(box);
      }
    }
  }

  resolveCollision(x: number, y: number, z: number, radius: number): [number, number] {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const seen = new Set<ColliderBox>();
    let px = x;
    let pz = z;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = this.grid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (const box of list) {
          if (seen.has(box)) continue;
          seen.add(box);
          if (y > box.topY - 0.5) continue;
          if (
            px < box.minX - radius ||
            px > box.maxX + radius ||
            pz < box.minZ - radius ||
            pz > box.maxZ + radius
          ) {
            continue;
          }

          const inside = pointInPoly(px, pz, box.poly);
          let bestDistSq = Infinity;
          let bestNx = 0;
          let bestNz = 0;
          let closestX = px;
          let closestZ = pz;

          for (let i = 0; i < box.poly.length; i++) {
            const [ax, az] = box.poly[i];
            const [bx, bz] = box.poly[(i + 1) % box.poly.length];
            const ex = bx - ax;
            const ez = bz - az;
            const lenSq = ex * ex + ez * ez;
            const t =
              lenSq > 1e-6
                ? Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / lenSq))
                : 0;
            const qx = ax + t * ex;
            const qz = az + t * ez;
            const ddx = px - qx;
            const ddz = pz - qz;
            const distSq = ddx * ddx + ddz * ddz;
            if (distSq < bestDistSq) {
              bestDistSq = distSq;
              closestX = qx;
              closestZ = qz;
              const len = Math.sqrt(lenSq) || 1;
              bestNx = ez / len;
              bestNz = -ex / len;
            }
          }

          if (inside) {
            const dist = Math.sqrt(bestDistSq);
            const push = dist + radius + 0.02;
            const dirX = dist > 1e-4 ? (closestX - px) / dist : bestNx;
            const dirZ = dist > 1e-4 ? (closestZ - pz) / dist : bestNz;
            px += dirX * push;
            pz += dirZ * push;
          } else if (bestDistSq < radius * radius && bestDistSq > 1e-8) {
            const dist = Math.sqrt(bestDistSq);
            const push = radius - dist;
            px += ((px - closestX) / dist) * push;
            pz += ((pz - closestZ) / dist) * push;
          }
        }
      }
    }

    return [px, pz];
  }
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
