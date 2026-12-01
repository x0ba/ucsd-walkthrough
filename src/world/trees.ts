import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TerrainSystem } from './terrain';

export class TreeSystem {
  readonly group = new THREE.Group();

  constructor(trees: [number, number][], terrain: TerrainSystem, sunGodPos: [number, number]) {
    const eucPts: [number, number][] = [];
    const pinePts: [number, number][] = [];
    const palmPts: [number, number][] = [];

    let seed = 424242;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (const [x, z] of trees) {
      // Keep Geisel Forum, Library Walk promenade, Price Center Plaza, and Sun God clear
      if (Math.hypot(x, z) < 42) continue;
      if (Math.hypot(x - sunGodPos[0], z - sunGodPos[1]) < 15) continue;
      if (Math.abs(x - 2.0) < 11 && z > 30 && z < 380) continue;

      const nearLibraryWalk = Math.abs(x - 2.0) < 42 && z > 35 && z < 360;
      const nearPricePlaza = Math.hypot(x - 52, z - 150) < 34;
      const northGrove = z < -45 && x > -280 && x < 240;

      const r = rand();
      if ((nearLibraryWalk || nearPricePlaza) && r < 0.58) {
        palmPts.push([x, z]);
      } else if (northGrove || r < 0.56) {
        eucPts.push([x, z]);
      } else {
        pinePts.push([x, z]);
      }
    }

    // 1. Towering UCSD Sugar Gum Eucalyptus (18-26m tall — players walk underneath high canopy!)
    if (eucPts.length) {
      const trunkParts: THREE.BufferGeometry[] = [];
      const mainTrunk = new THREE.CylinderGeometry(0.24, 0.46, 15.0, 7);
      mainTrunk.translate(0, 7.5, 0);
      trunkParts.push(mainTrunk);

      for (const [ang, tilt, len, by] of [
        [0.4, 0.35, 5.4, 13.0],
        [2.5, 0.42, 5.0, 12.6],
        [4.6, 0.32, 5.2, 13.4],
      ]) {
        const limb = new THREE.CylinderGeometry(0.11, 0.2, len, 6);
        limb.rotateZ(tilt);
        limb.rotateY(ang);
        limb.translate(Math.cos(ang) * 1.1, by + len * 0.35, Math.sin(ang) * 1.1);
        trunkParts.push(limb);
      }

      const trunkGeo = mergeGeometries(trunkParts, false)!;
      trunkParts.forEach((g) => g.dispose());
      const trunkMat = new THREE.MeshLambertMaterial({ color: '#d4c9b8' });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, eucPts.length);
      trunkInst.castShadow = true;

      // Multi-cluster airy eucalyptus crown puffs high overhead
      const crownParts: THREE.BufferGeometry[] = [];
      for (const [cx, cy, cz, rx, ry, rz] of [
        [0, 17.8, 0, 4.4, 2.8, 4.4],
        [2.2, 16.4, 1.3, 3.2, 2.2, 3.2],
        [-2.0, 16.8, -1.6, 3.1, 2.3, 3.1],
        [-1.3, 18.6, 1.8, 2.8, 2.0, 2.8],
      ]) {
        const puff = new THREE.IcosahedronGeometry(1, 1);
        puff.scale(rx, ry, rz);
        puff.translate(cx, cy, cz);
        crownParts.push(puff);
      }
      const crownGeo = mergeGeometries(crownParts, false)!;
      crownParts.forEach((g) => g.dispose());
      const crownMat = new THREE.MeshLambertMaterial({ color: '#4c735f' });
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, eucPts.length);
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      eucPts.forEach(([x, z], i) => {
        const y = terrain.getGroundHeight(x, z);
        const s = 0.88 + rand() * 0.48;
        dummy.position.set(x, y - 0.35, z);
        dummy.rotation.set((rand() - 0.5) * 0.05, rand() * Math.PI * 2, (rand() - 0.5) * 0.05);
        dummy.scale.set(s * 0.92, s * (0.95 + rand() * 0.22), s * 0.92);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        crownInst.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.4 + (rand() - 0.5) * 0.04, 0.25, 0.36 + rand() * 0.1);
        crownInst.setColorAt(i, tint);
      });
      this.group.add(trunkInst, crownInst);
    }

    // 2. Windswept Torrey Pines & Campus Shade Trees (wide multi-lobe flat-topped crowns)
    if (pinePts.length) {
      const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 6.2, 7);
      trunkGeo.translate(0, 3.1, 0);
      const trunkMat = new THREE.MeshLambertMaterial({ color: '#6b5140' });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pinePts.length);

      const pineParts: THREE.BufferGeometry[] = [];
      for (const [cx, cy, cz, rx, ry, rz] of [
        [0, 7.6, 0, 3.6, 1.8, 3.6],
        [1.8, 6.9, -1.1, 2.5, 1.4, 2.5],
        [-1.6, 7.2, 1.2, 2.4, 1.4, 2.4],
      ]) {
        const lobe = new THREE.IcosahedronGeometry(1, 1);
        lobe.scale(rx, ry, rz);
        lobe.translate(cx, cy, cz);
        pineParts.push(lobe);
      }
      const crownGeo = mergeGeometries(pineParts, false)!;
      pineParts.forEach((g) => g.dispose());
      const crownMat = new THREE.MeshLambertMaterial({ color: '#3b6a40' });
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, pinePts.length);
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      pinePts.forEach(([x, z], i) => {
        const y = terrain.getGroundHeight(x, z);
        const s = 0.8 + rand() * 0.55;
        dummy.position.set(x, y - 0.25, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        crownInst.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.32 + (rand() - 0.5) * 0.04, 0.34, 0.31 + rand() * 0.1);
        crownInst.setColorAt(i, tint);
      });
      this.group.add(trunkInst, crownInst);
    }

    // 3. California Fan & Date Palms with 8-frond radial arching crowns
    if (palmPts.length) {
      const trunkGeo = new THREE.CylinderGeometry(0.19, 0.34, 11.4, 7);
      trunkGeo.translate(0, 5.7, 0);
      const trunkMat = new THREE.MeshLambertMaterial({ color: '#87705b' });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPts.length);

      const frondParts: THREE.BufferGeometry[] = [];
      for (let f = 0; f < 8; f++) {
        const ang = (f / 8) * Math.PI * 2;
        const frond = new THREE.BoxGeometry(0.45, 0.12, 3.2);
        frond.translate(0, 0, 1.5);
        frond.rotateX(0.32 + (f % 2) * 0.16);
        frond.rotateY(ang);
        frond.translate(0, 11.55, 0);
        frondParts.push(frond);
      }
      const crownGeo = mergeGeometries(frondParts, false)!;
      frondParts.forEach((g) => g.dispose());
      const crownMat = new THREE.MeshLambertMaterial({ color: '#4c7c41' });
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palmPts.length);
      crownInst.castShadow = true;

      const dummy = new THREE.Object3D();
      palmPts.forEach(([x, z], i) => {
        const y = terrain.getGroundHeight(x, z);
        const s = 0.88 + rand() * 0.42;
        dummy.position.set(x, y - 0.2, z);
        dummy.rotation.set((rand() - 0.5) * 0.07, rand() * Math.PI * 2, (rand() - 0.5) * 0.07);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        crownInst.setMatrixAt(i, dummy.matrix);
      });
      this.group.add(trunkInst, crownInst);
    }
  }
}
