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
  brutalist: '#bdb6a9',
  sandstone: '#d7cab7',
  terracotta: '#c79779',
  modern: '#c5ccd4',
  athletic: '#b6c0c9',
  residential: '#d6cab9',
  parking: '#b9b4aa',
  research: '#c4cbd1',
};

const STYLE_COPING_COLORS: Record<BuildingStyle, string> = {
  brutalist: '#ddd6c9',
  sandstone: '#eae1d2',
  terracotta: '#eadcc8',
  modern: '#e4e8ec',
  athletic: '#d9dfe5',
  residential: '#ebe3d6',
  parking: '#d6d1c7',
  research: '#dde2e7',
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
    b.height = 12;
    b.style = 'brutalist';
  } else if (name.includes('solis hall') || name.includes('mandeville') || name.includes('galbraith')) {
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
    name === 'coalition' ||
    name.includes('ridge walk north') ||
    name.includes('pepper canyon')
  ) {
    b.style = 'modern';
  } else if (name.includes('atkinson hall') || name.includes('franklin antonio')) {
    b.height = Math.max(b.height, 24);
    b.style = 'modern';
  } else if (name.includes('bioengineering') || name.includes('tata hall')) {
    b.height = Math.max(b.height, 21);
    b.style = 'research';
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
    name.includes('biomed') ||
    name.includes('jacobs hall')
  ) {
    b.style = 'research';
  } else if (name.includes('faculty club') || name.includes('chancellor')) {
    b.style = 'sandstone';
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

function appendParapetCoping(
  poly: [number, number][],
  topY: number,
  lipHeight: number,
  lipOutset: number,
  color: THREE.Color,
  positions: number[],
  normals: number[],
  colors: number[],
): void {
  // Perimeter roof cornice band around building silhouette so rooftops look architectural, not paper-thin
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i];
    const [x1, z1] = poly[(i + 1) % poly.length];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 1.2) continue;

    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const angle = Math.atan2(dx, dz);

    const beam = new THREE.BoxGeometry(lipOutset, lipHeight, len + lipOutset * 0.5).toNonIndexed();
    beam.rotateY(angle);
    beam.translate(mx, topY + lipHeight * 0.35, mz);

    const p = beam.attributes.position;
    const n = beam.attributes.normal;
    for (let k = 0; k < p.count; k++) {
      positions.push(p.getX(k), p.getY(k), p.getZ(k));
      normals.push(n.getX(k), n.getY(k), n.getZ(k));
      colors.push(color.r, color.g, color.b);
    }
    beam.dispose();
  }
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
    const solarFrameGeos: THREE.BufferGeometry[] = [];

    let bIdx = 0;
    for (const rawB of buildings) {
      bIdx++;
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
      ext.computeVertexNormals();

      const pos = ext.attributes.position;
      const norm = ext.attributes.normal;

      const wallPositions: number[] = [];
      const wallNormals: number[] = [];
      const wallUvs: number[] = [];
      const wallColors: number[] = [];

      // Deterministic gentle per-building tonal warmth so campus looks rich & organic, never cloned
      const hash = ((bIdx * 2654435761) >>> 0) / 4294967296;
      const toneShift = 0.93 + hash * 0.13;
      const warmShift = (hash - 0.5) * 0.04;
      const baseTintR = Math.min(1.06, toneShift + warmShift);
      const baseTintG = Math.min(1.05, toneShift);
      const baseTintB = Math.min(1.05, toneShift - warmShift * 0.8);

      const roofCol = new THREE.Color(STYLE_ROOF_COLORS[b.style]).multiplyScalar(0.94 + hash * 0.1);
      const copingCol = new THREE.Color(STYLE_COPING_COLORS[b.style]).multiplyScalar(0.96 + hash * 0.07);

      const uScale = b.style === 'modern' || b.style === 'research' ? 18.0 : 16.0;
      const vScale = b.style === 'athletic' ? 13.5 : 15.2;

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

            const uCoord = (px * tx + pz * tz) / uScale;
            const vCoord = (py - maxGround) / vScale;
            wallUvs.push(uCoord, vCoord);

            // Grounded vertical contact AO: slightly shaded at the base, crisp sunlit crown at top
            const relH = THREE.MathUtils.clamp((py - minGround) / Math.max(4, b.height), 0, 1);
            const ao = 0.79 + 0.21 * Math.pow(relH, 0.55);
            wallColors.push(baseTintR * ao, baseTintG * ao, baseTintB * ao);
          }
        }
      }

      ext.dispose();

      if (wallPositions.length) {
        const wg = new THREE.BufferGeometry();
        wg.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
        wg.setAttribute('normal', new THREE.Float32BufferAttribute(wallNormals, 3));
        wg.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));
        wg.setAttribute('color', new THREE.Float32BufferAttribute(wallColors, 3));
        wallBuckets[b.style].push(wg);
      }

      // Crisp architectural rooftop parapet cornice rim on every notable building
      const bw = maxX - minX;
      const bd = maxZ - minZ;
      const cx = sumX / b.poly.length;
      const cz = sumZ / b.poly.length;

      if (bw * bd > 110 && b.poly.length <= 28) {
        appendParapetCoping(
          b.poly,
          topY,
          b.height > 18 ? 0.85 : 0.55,
          0.65,
          copingCol,
          roofPositions,
          roofNormals,
          roofColors,
        );
      }

      // Rooftop mechanical penthouses & HVAC details on larger campus halls
      if (bw * bd > 580 && b.style !== 'parking' && pointInPoly(cx, cz, b.poly)) {
        const pw = Math.min(18, bw * 0.28);
        const pd = Math.min(18, bd * 0.28);
        const ph = b.height > 20 ? 3.2 : 2.1;
        const pentCol = roofCol.clone().multiplyScalar(0.88);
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
        // Secondary smaller HVAC unit beside penthouse
        if (bw > 24 && bd > 24) {
          appendBoxColored(
            cx + pw * 0.45,
            topY + 0.75,
            cz - pd * 0.35,
            3.6,
            1.5,
            2.6,
            copingCol.clone().multiplyScalar(0.82),
            roofPositions,
            roofNormals,
            roofColors,
          );
        }
      }

      // Iconic UCSD Solar PV Canopy arrays on top of parking structures
      if (b.style === 'parking' && bw > 22 && bd > 22) {
        const step = 13;
        for (let sx = minX + 10; sx <= maxX - 10; sx += step) {
          for (let sz = minZ + 10; sz <= maxZ - 10; sz += step) {
            if (!pointInPoly(sx, sz, b.poly)) continue;
            const panel = new THREE.BoxGeometry(9.8, 0.22, 9.8);
            panel.rotateX(0.14);
            panel.translate(sx, topY + 2.8, sz);
            solarGeos.push(panel);

            const post = new THREE.CylinderGeometry(0.18, 0.22, 2.8, 6);
            post.translate(sx, topY + 1.4, sz);
            solarFrameGeos.push(post);
          }
        }
      }
    }

    // Merge wall geometries per style (8 draw calls total for all 670+ buildings!)
    for (const style of Object.keys(wallBuckets) as BuildingStyle[]) {
      const list = wallBuckets[style];
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;

      const tex = textures.facades[style];
      const mat = new THREE.MeshStandardMaterial({
        map: tex.map,
        bumpMap: tex.bumpMap,
        bumpScale: style === 'brutalist' ? 0.14 : 0.08,
        roughnessMap: tex.roughnessMap,
        emissiveMap: tex.emissiveMap,
        emissive: new THREE.Color('#ffd699'),
        emissiveIntensity: 0.0,
        vertexColors: true,
        roughness: style === 'modern' ? 0.52 : style === 'research' ? 0.62 : 0.88,
        metalness: style === 'modern' ? 0.22 : style === 'research' ? 0.14 : 0.04,
      });
      this.materials.push(mat);

      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }

    // Single draw call for all rooftops, parapet copings, and mechanical penthouses
    if (roofPositions.length) {
      const roofGeo = new THREE.BufferGeometry();
      roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofPositions, 3));
      roofGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roofNormals, 3));
      roofGeo.setAttribute('color', new THREE.Float32BufferAttribute(roofColors, 3));
      const roofMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.02,
      });
      const roofMesh = new THREE.Mesh(roofGeo, roofMat);
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      this.group.add(roofMesh);
    }

    // Single draw call for parking structure solar PV canopies + steel supports
    if (solarGeos.length) {
      const mergedSolar = mergeGeometries(solarGeos, false);
      for (const g of solarGeos) g.dispose();
      if (mergedSolar) {
        const solarMat = new THREE.MeshStandardMaterial({
          color: '#1f3f66',
          roughness: 0.2,
          metalness: 0.58,
        });
        const solarMesh = new THREE.Mesh(mergedSolar, solarMat);
        solarMesh.castShadow = true;
        solarMesh.receiveShadow = true;
        this.group.add(solarMesh);
      }
    }
    if (solarFrameGeos.length) {
      const mergedFrames = mergeGeometries(solarFrameGeos, false);
      for (const g of solarFrameGeos) g.dispose();
      if (mergedFrames) {
        const frameMat = new THREE.MeshStandardMaterial({
          color: '#8f969e',
          roughness: 0.5,
          metalness: 0.45,
        });
        const frameMesh = new THREE.Mesh(mergedFrames, frameMat);
        frameMesh.castShadow = true;
        this.group.add(frameMesh);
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
