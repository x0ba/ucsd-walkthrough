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
  brutalist: '#9b968e',
  sandstone: '#c7b59d',
  modern: '#5c6977',
  athletic: '#8e99a3',
  residential: '#beae9b',
  parking: '#85827c',
};

export class BuildingSystem {
  readonly group = new THREE.Group();
  readonly materials: THREE.MeshStandardMaterial[] = [];
  private colliders: ColliderBox[] = [];
  private grid = new Map<string, ColliderBox[]>();
  private readonly cellSize = 40;

  constructor(
    buildings: CampusBuilding[],
    terrain: TerrainSystem,
    textures: ProceduralTextures,
  ) {
    const wallBuckets: Record<BuildingStyle, THREE.BufferGeometry[]> = {
      brutalist: [],
      sandstone: [],
      modern: [],
      athletic: [],
      residential: [],
      parking: [],
    };
    const roofGeos: THREE.BufferGeometry[] = [];

    for (const b of buildings) {
      if (b.poly.length < 3) continue;

      let minGround = Infinity;
      let maxGround = -Infinity;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;

      for (const [x, z] of b.poly) {
        const g = terrain.getGroundHeight(x, z);
        if (g < minGround) minGround = g;
        if (g > maxGround) maxGround = g;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }

      const baseY = minGround - 8;
      const topY = maxGround + b.height;
      const totalH = topY - baseY;

      // Register collision polygon for all non-skipped buildings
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

      // Normalize UVs in world meters (~11m per tile) and send roof faces to flat roof geometry
      const nonIdx = ext.toNonIndexed();
      nonIdx.computeVertexNormals();
      const pos = nonIdx.attributes.position;
      const norm = nonIdx.attributes.normal;
      const uv = nonIdx.attributes.uv;

      const wallPositions: number[] = [];
      const wallNormals: number[] = [];
      const wallUvs: number[] = [];

      const roofPositions: number[] = [];
      const roofNormals: number[] = [];
      const roofColors: number[] = [];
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
          for (let k = 0; k < 3; k++) {
            const idx = i + k;
            const px = pos.getX(idx);
            const py = pos.getY(idx);
            const pz = pos.getZ(idx);
            wallPositions.push(px, py, pz);
            wallNormals.push(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
            const uCoord = (px + pz) / 14;
            const vCoord = (py - baseY) / 13.5;
            wallUvs.push(uCoord, vCoord);
          }
        }
      }

      ext.dispose();
      nonIdx.dispose();
      void uv;

      if (wallPositions.length) {
        const wg = new THREE.BufferGeometry();
        wg.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
        wg.setAttribute('normal', new THREE.Float32BufferAttribute(wallNormals, 3));
        wg.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));
        wallBuckets[b.style].push(wg);
      }

      if (roofPositions.length) {
        const rg = new THREE.BufferGeometry();
        rg.setAttribute('position', new THREE.Float32BufferAttribute(roofPositions, 3));
        rg.setAttribute('normal', new THREE.Float32BufferAttribute(roofNormals, 3));
        rg.setAttribute('color', new THREE.Float32BufferAttribute(roofColors, 3));
        roofGeos.push(rg);
      }
    }

    // Merge wall geometries per style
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
        roughness: style === 'modern' ? 0.38 : 0.85,
        metalness: style === 'modern' ? 0.25 : 0.05,
      });
      this.materials.push(mat);

      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }

    // Single draw call for all rooftops
    if (roofGeos.length) {
      const mergedRoofs = mergeGeometries(roofGeos, false);
      for (const g of roofGeos) g.dispose();
      if (mergedRoofs) {
        const roofMat = new THREE.MeshLambertMaterial({ vertexColors: true });
        const roofMesh = new THREE.Mesh(mergedRoofs, roofMat);
        roofMesh.castShadow = true;
        roofMesh.receiveShadow = true;
        this.group.add(roofMesh);
      }
    }
  }

  addColliderPoly(poly: [number, number][], topY = 40): void {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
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
          if (px < box.minX - radius || px > box.maxX + radius || pz < box.minZ - radius || pz > box.maxZ + radius) {
            continue;
          }

          // Push out of nearest polygon edge if inside or within radius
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
            const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / lenSq)) : 0;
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
              // Outward candidate normal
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
