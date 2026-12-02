import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CampusTree } from './types';
import type { TerrainSystem } from './terrain';
import type { ProceduralTextures } from './textures';

/**
 * Builds a painterly foliage cloud composed of angled alpha-tested leaf-cluster cards
 * whose vertex normals point radially outward from each bough center (producing soft,
 * volumetric sunlit canopies with deep interior AO — zero flat cross-plane artifacts).
 */
function buildLeafCloudGeometry(
  boughs: [number, number, number, number, number][], // [cx, cy, cz, radius, cardCount]
  cardScale: number,
  seedInit: number,
): THREE.BufferGeometry {
  let seed = seedInit >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const parts: THREE.BufferGeometry[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, cy, , r] of boughs) {
    if (cy - r < minY) minY = cy - r;
    if (cy + r > maxY) maxY = cy + r;
  }
  const spanY = Math.max(1, maxY - minY);

  const centerVec = new THREE.Vector3();
  const vertVec = new THREE.Vector3();
  const normVec = new THREE.Vector3();

  for (const [cx, cy, cz, radius, count] of boughs) {
    centerVec.set(cx, cy - radius * 0.2, cz);

    for (let i = 0; i < count; i++) {
      // Golden-angle Fibonacci distribution over bough shell for even fluffy coverage
      const u = (i + 0.5) / count;
      const phi = Math.acos(1 - 1.65 * u); // cluster denser on upper/side crown
      const theta = i * 2.399963 + rand() * 0.45;
      const r = radius * (0.48 + 0.52 * Math.sqrt(rand()));

      const px = cx + Math.sin(phi) * Math.cos(theta) * r;
      const py = cy + Math.cos(phi) * r * 0.72;
      const pz = cz + Math.sin(phi) * Math.sin(theta) * r;

      const s = cardScale * (0.78 + rand() * 0.48);
      const plane = new THREE.PlaneGeometry(s, s).toNonIndexed();
      plane.rotateX((rand() - 0.5) * 1.45);
      plane.rotateY(rand() * Math.PI * 2);
      plane.rotateZ((rand() - 0.5) * 1.15);
      plane.translate(px, py, pz);

      const pos = plane.attributes.position;
      const norm = plane.attributes.normal;
      const colors = new Float32Array(pos.count * 3);

      for (let v = 0; v < pos.count; v++) {
        vertVec.set(pos.getX(v), pos.getY(v), pos.getZ(v));
        // Outward volumetric crown normal biased gently upward toward coastal sun/sky
        normVec.copy(vertVec).sub(centerVec);
        normVec.y += radius * 0.45;
        if (normVec.lengthSq() < 1e-4) normVec.set(0, 1, 0);
        else normVec.normalize();
        norm.setXYZ(v, normVec.x, normVec.y, normVec.z);

        // Soft vertical & core ambient occlusion baked cleanly into vertex color
        const hNorm = THREE.MathUtils.clamp((vertVec.y - minY) / spanY, 0, 1);
        const radial = THREE.MathUtils.clamp(vertVec.distanceTo(centerVec) / (radius * 1.15), 0, 1);
        const shade = 0.56 + 0.34 * hNorm + 0.14 * radial;
        // Subtle sunlit warm-gold upper tip tint vs cool shaded belly
        colors[v * 3] = shade * (0.94 + 0.11 * hNorm);
        colors[v * 3 + 1] = shade * (0.97 + 0.06 * hNorm);
        colors[v * 3 + 2] = shade * (1.02 - 0.08 * hNorm);
      }
      plane.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      parts.push(plane);
    }
  }

  const merged = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  return merged;
}

/**
 * Builds a gracefully curved multi-segment palm frond that arches up from the crown
 * and droops naturally toward its tip.
 */
function buildArchedPalmCrown(): THREE.BufferGeometry {
  const fronds: THREE.BufferGeometry[] = [];
  const totalFronds = 13;

  for (let f = 0; f < totalFronds; f++) {
    const isUpper = f < 5;
    const ang = (f / totalFronds) * Math.PI * 2 + (isUpper ? 0.25 : 0);
    const len = isUpper ? 3.2 : 4.15;
    const width = isUpper ? 1.25 : 1.55;
    const segs = 6;

    const geo = new THREE.PlaneGeometry(width, len, 2, segs).toNonIndexed();
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const t = (ly + len * 0.5) / len; // 0 at trunk base -> 1 at tip

      // Arching curve: rises smoothly then droops organically at tip
      const zOut = t * len;
      const archY = isUpper
        ? Math.sin(t * Math.PI * 0.78) * 1.45 - t * t * 0.55
        : Math.sin(t * Math.PI * 0.72) * 0.95 - t * t * 1.45;
      // Subtle V-fold along central rachis
      const vFold = -Math.abs(lx) * 0.16;

      pos.setXYZ(i, lx, archY + vFold, zOut);
      uv.setXY(i, (lx / width) + 0.5, t);

      const shade = 0.68 + 0.34 * t;
      colors[i * 3] = shade * (0.95 + 0.08 * t);
      colors[i * 3 + 1] = shade * 1.02;
      colors[i * 3 + 2] = shade * 0.9;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.rotateY(ang);
    geo.translate(0, 11.45 + (isUpper ? 0.25 : 0), 0);
    fronds.push(geo);
  }

  const merged = mergeGeometries(fronds, false)!;
  fronds.forEach((g) => g.dispose());
  return merged;
}

function makeFoliageMaterial(
  map: THREE.CanvasTexture,
  baseColor: string,
  timeUniform: { value: number },
  swayAmp: number,
  swayStartY: number,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: baseColor,
    map,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.0,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 instW = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float swayMask = clamp((position.y - ${swayStartY.toFixed(1)}) / 8.0, 0.0, 1.0);
        float breeze = sin(uTime * 1.35 + instW.x * 0.07 + instW.z * 0.05 + position.y * 0.35);
        float gust = cos(uTime * 2.2 + instW.z * 0.09 + position.x * 0.45) * 0.4;
        transformed.x += (breeze + gust) * ${swayAmp.toFixed(3)} * swayMask;
        transformed.z += (breeze * 0.6 - gust * 0.5) * ${swayAmp.toFixed(3)} * swayMask;`,
      );
  };

  return mat;
}

export class TreeSystem {
  readonly group = new THREE.Group();
  readonly windTimeUniform = { value: 0 };

  constructor(
    trees: CampusTree[],
    terrain: TerrainSystem,
    sunGodPos: [number, number],
    textures: ProceduralTextures,
  ) {
    const eucPts: CampusTree[] = [];
    const pinePts: CampusTree[] = [];
    const palmPts: CampusTree[] = [];
    const ornPts: CampusTree[] = [];

    let seed = 424242;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (const tr of trees) {
      const [x, z, _h, _r, species] = tr;
      if (Math.hypot(x - sunGodPos[0], z - sunGodPos[1]) < 14) continue;
      if (x >= -878 && x <= -744 && z >= -676 && z <= -645) continue;
      if (species === 2) palmPts.push(tr);
      else if (species === 3) ornPts.push(tr);
      else if (species === 0) eucPts.push(tr);
      else pinePts.push(tr);
    }

    // 1. Towering UCSD Sugar Gum Eucalyptus (canonical height ~21m)
    if (eucPts.length) {
      const trunkParts: THREE.BufferGeometry[] = [];
      const lowerTrunk = new THREE.CylinderGeometry(0.32, 0.52, 8.0, 8);
      lowerTrunk.translate(0, 4.0, 0);
      trunkParts.push(lowerTrunk);

      const upperTrunk = new THREE.CylinderGeometry(0.22, 0.32, 7.6, 8);
      upperTrunk.translate(0, 3.8, 0);
      upperTrunk.rotateZ(0.05);
      upperTrunk.translate(0, 7.6, 0);
      trunkParts.push(upperTrunk);

      for (const [ang, tilt, len, by] of [
        [0.45, 0.44, 6.0, 12.6],
        [2.1, 0.48, 5.6, 12.2],
        [3.9, 0.42, 5.8, 13.0],
        [5.4, 0.38, 5.2, 13.4],
      ]) {
        const limb = new THREE.CylinderGeometry(0.09, 0.19, len, 6);
        limb.translate(0, len * 0.5 - 0.18, 0);
        limb.rotateZ(tilt);
        limb.rotateY(ang);
        limb.translate(-Math.sin(0.05) * (by - 7.6), by, 0);
        trunkParts.push(limb);
      }

      const trunkGeo = mergeGeometries(trunkParts, false)!;
      trunkParts.forEach((g) => g.dispose());
      const trunkMat = new THREE.MeshStandardMaterial({
        map: textures.barkEuc,
        roughness: 0.92,
        metalness: 0.0,
      });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, eucPts.length);
      trunkInst.castShadow = true;
      trunkInst.receiveShadow = true;

      const crownGeo = buildLeafCloudGeometry(
        [
          [0, 18.4, 0, 4.6, 15],
          [2.6, 16.5, 1.4, 3.4, 10],
          [-2.3, 17.0, -1.7, 3.4, 10],
          [-1.2, 18.8, 2.3, 3.0, 8],
        ],
        4.1,
        101,
      );
      const crownMat = makeFoliageMaterial(textures.eucLeaf, '#5f8c6c', this.windTimeUniform, 0.24, 12);
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, eucPts.length);
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      eucPts.forEach(([x, z, h, r], i) => {
        const y = terrain.getGroundHeight(x, z);
        const sy = THREE.MathUtils.clamp(h / 21.0, 0.42, 1.85);
        const sxz = THREE.MathUtils.clamp(r / 4.8, 0.55, 1.65);
        dummy.position.set(x, y - 0.35, z);
        dummy.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
        dummy.scale.set(sxz, sy, sxz);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        crownInst.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.36 + (rand() - 0.5) * 0.05, 0.24, 0.88 + rand() * 0.2);
        crownInst.setColorAt(i, tint);
      });
      this.group.add(trunkInst, crownInst);
    }

    // 2. Sculptural Windswept Torrey Pines & Coastal Oaks (canonical height ~11m)
    if (pinePts.length) {
      const trunkParts: THREE.BufferGeometry[] = [];
      const main = new THREE.CylinderGeometry(0.24, 0.44, 6.8, 8);
      main.rotateZ(0.06);
      main.translate(0.15, 3.3, 0);
      trunkParts.push(main);

      for (const [ang, tilt, len, by] of [
        [0.8, 0.58, 3.6, 5.4],
        [2.9, 0.52, 3.4, 5.2],
        [4.9, 0.56, 3.5, 5.6],
      ]) {
        const limb = new THREE.CylinderGeometry(0.09, 0.17, len, 6);
        limb.translate(0, len * 0.5 - 0.15, 0);
        limb.rotateZ(tilt);
        limb.rotateY(ang);
        limb.translate(0.06, by, 0);
        trunkParts.push(limb);
      }

      const trunkGeo = mergeGeometries(trunkParts, false)!;
      trunkParts.forEach((g) => g.dispose());
      const trunkMat = new THREE.MeshStandardMaterial({
        map: textures.barkPine,
        roughness: 0.94,
        metalness: 0.0,
      });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pinePts.length);
      trunkInst.castShadow = true;
      trunkInst.receiveShadow = true;

      const crownGeo = buildLeafCloudGeometry(
        [
          [0.3, 8.1, 0, 3.8, 12],
          [2.3, 7.2, -1.2, 2.7, 7],
          [-2.0, 7.5, 1.5, 2.6, 7],
        ],
        3.4,
        202,
      );
      const crownMat = makeFoliageMaterial(textures.pineLeaf, '#4a7d44', this.windTimeUniform, 0.16, 5);
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, pinePts.length);
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      pinePts.forEach(([x, z, h, r], i) => {
        const y = terrain.getGroundHeight(x, z);
        const sy = THREE.MathUtils.clamp(h / 11.0, 0.45, 1.9);
        const sxz = THREE.MathUtils.clamp(r / 3.9, 0.55, 1.6);
        dummy.position.set(x, y - 0.25, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(sxz, sy, sxz);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        crownInst.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.28 + (rand() - 0.5) * 0.06, 0.28, 0.86 + rand() * 0.22);
        crownInst.setColorAt(i, tint);
      });
      this.group.add(trunkInst, crownInst);
    }

    // 3. Authentic California Fan & Canary Island Date Palms (canonical height ~12.5m)
    if (palmPts.length) {
      const segs: THREE.BufferGeometry[] = [];
      let curX = 0;
      let curY = 0;
      const rSteps = [0.38, 0.31, 0.26, 0.22, 0.2];
      const tilts = [0.06, 0.04, -0.02, -0.05];
      for (let s = 0; s < 4; s++) {
        const h = 2.9;
        const cyl = new THREE.CylinderGeometry(rSteps[s + 1], rSteps[s], h + 0.15, 8);
        cyl.rotateZ(tilts[s]);
        cyl.translate(curX - Math.sin(tilts[s]) * h * 0.5, curY + h * 0.5, 0);
        segs.push(cyl);
        curX -= Math.sin(tilts[s]) * h;
        curY += Math.cos(tilts[s]) * h;
      }
      const bulb = new THREE.SphereGeometry(0.36, 8, 6);
      bulb.scale(1, 1.35, 1);
      bulb.translate(curX, curY - 0.15, 0);
      segs.push(bulb);

      const trunkGeo = mergeGeometries(segs, false)!;
      segs.forEach((g) => g.dispose());
      const trunkMat = new THREE.MeshStandardMaterial({
        map: textures.barkPalm,
        roughness: 0.94,
        metalness: 0.0,
      });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPts.length);
      trunkInst.castShadow = true;
      trunkInst.receiveShadow = true;

      const crownGeo = buildArchedPalmCrown();
      crownGeo.translate(curX, curY - 11.45, 0);
      const crownMat = makeFoliageMaterial(textures.palmFrond, '#6e9c4e', this.windTimeUniform, 0.28, 10);
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palmPts.length);
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      palmPts.forEach(([x, z, h], i) => {
        const y = terrain.getGroundHeight(x, z);
        const sy = THREE.MathUtils.clamp(h / 12.5, 0.65, 1.55);
        const sxz = 0.85 + (sy - 0.85) * 0.4;
        dummy.position.set(x, y - 0.2, z);
        dummy.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
        dummy.scale.set(sxz, sy, sxz);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        crownInst.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.25 + (rand() - 0.5) * 0.04, 0.25, 0.9 + rand() * 0.16);
        crownInst.setColorAt(i, tint);
      });
      this.group.add(trunkInst, crownInst);
    }

    // 4. UCSD Courtyard Ornamental & Jacaranda Trees (canonical height ~8.5m)
    if (ornPts.length) {
      const trunkParts: THREE.BufferGeometry[] = [];
      const trunk = new THREE.CylinderGeometry(0.18, 0.3, 4.4, 7);
      trunk.translate(0, 2.2, 0);
      trunkParts.push(trunk);
      for (const [ang, tilt, len, by] of [
        [0.6, 0.52, 2.8, 3.8],
        [2.7, 0.48, 2.6, 3.6],
        [4.8, 0.54, 2.7, 3.9],
      ]) {
        const limb = new THREE.CylinderGeometry(0.07, 0.13, len, 6);
        limb.translate(0, len * 0.5 - 0.12, 0);
        limb.rotateZ(tilt);
        limb.rotateY(ang);
        limb.translate(0, by, 0);
        trunkParts.push(limb);
      }
      const trunkGeo = mergeGeometries(trunkParts, false)!;
      trunkParts.forEach((g) => g.dispose());
      const trunkMat = new THREE.MeshStandardMaterial({
        map: textures.barkPine,
        color: '#a89f92',
        roughness: 0.92,
      });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, ornPts.length);
      trunkInst.castShadow = true;
      trunkInst.receiveShadow = true;

      const crownGeo = buildLeafCloudGeometry(
        [
          [0, 6.2, 0, 3.2, 10],
          [1.8, 5.6, 1.1, 2.3, 6],
          [-1.6, 5.7, -1.2, 2.2, 6],
        ],
        2.7,
        303,
      );
      const crownMat = makeFoliageMaterial(textures.eucLeaf, '#849e6b', this.windTimeUniform, 0.18, 3.5);
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, ornPts.length);
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      ornPts.forEach(([x, z, h, r], i) => {
        const y = terrain.getGroundHeight(x, z);
        const sy = THREE.MathUtils.clamp(h / 8.5, 0.5, 1.6);
        const sxz = THREE.MathUtils.clamp(r / 3.2, 0.6, 1.5);
        dummy.position.set(x, y - 0.2, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(sxz, sy, sxz);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        crownInst.setMatrixAt(i, dummy.matrix);
        // Mix lush sunlit courtyard green with subtle UCSD springtime Jacaranda lavender blooms
        if (rand() < 0.28) {
          tint.setHSL(0.74 + (rand() - 0.5) * 0.04, 0.42, 0.72 + rand() * 0.14);
        } else {
          tint.setHSL(0.26 + (rand() - 0.5) * 0.05, 0.26, 0.88 + rand() * 0.18);
        }
        crownInst.setColorAt(i, tint);
      });
      this.group.add(trunkInst, crownInst);
    }
  }

  update(timeSec: number): void {
    this.windTimeUniform.value = timeSec;
  }
}
