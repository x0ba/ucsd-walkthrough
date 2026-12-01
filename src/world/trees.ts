import * as THREE from 'three';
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
      // Keep immediate Geisel Plaza core and Sun God statue clear
      if (Math.hypot(x, z) < 34) continue;
      if (Math.hypot(x - sunGodPos[0], z - sunGodPos[1]) < 12) continue;

      const nearLibraryWalk = Math.abs(x) < 42 && z > 30 && z < 320;
      const northGrove = z < -45 && x > -260 && x < 240;

      const r = rand();
      if (nearLibraryWalk && r < 0.48) {
        palmPts.push([x, z]);
      } else if (northGrove || r < 0.56) {
        eucPts.push([x, z]);
      } else {
        pinePts.push([x, z]);
      }
    }

    // 1. Tall UCSD Eucalyptus Trees (slender cream trunks + airy sage-blue foliage)
    if (eucPts.length) {
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 9.5, 6);
      trunkGeo.translate(0, 4.75, 0);
      const trunkMat = new THREE.MeshLambertMaterial({ color: '#cfc5b4' });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, eucPts.length);
      trunkInst.castShadow = true;

      const crownGeo = new THREE.DodecahedronGeometry(3.4, 1);
      crownGeo.scale(1.0, 1.35, 1.0);
      crownGeo.translate(0, 10.6, 0);
      const crownMat = new THREE.MeshLambertMaterial({ color: '#4c735f' });
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, eucPts.length);
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      eucPts.forEach(([x, z], i) => {
        const y = terrain.getGroundHeight(x, z);
        const s = 0.8 + rand() * 0.65;
        dummy.position.set(x, y - 0.3, z);
        dummy.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
        dummy.scale.set(s * 0.9, s * (0.95 + rand() * 0.25), s * 0.9);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        crownInst.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.41 + (rand() - 0.5) * 0.05, 0.26, 0.36 + rand() * 0.1);
        crownInst.setColorAt(i, tint);
      });
      this.group.add(trunkInst, crownInst);
    }

    // 2. Torrey Pines & Campus Shade Trees
    if (pinePts.length) {
      const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 5.2, 6);
      trunkGeo.translate(0, 2.6, 0);
      const trunkMat = new THREE.MeshLambertMaterial({ color: '#6b5344' });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pinePts.length);

      const crownGeo = new THREE.IcosahedronGeometry(3.1, 1);
      crownGeo.scale(1.18, 0.85, 1.18);
      crownGeo.translate(0, 6.4, 0);
      const crownMat = new THREE.MeshLambertMaterial({ color: '#3e6e43' });
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, pinePts.length);
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      pinePts.forEach(([x, z], i) => {
        const y = terrain.getGroundHeight(x, z);
        const s = 0.75 + rand() * 0.6;
        dummy.position.set(x, y - 0.25, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        crownInst.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.32 + (rand() - 0.5) * 0.04, 0.34, 0.32 + rand() * 0.1);
        crownInst.setColorAt(i, tint);
      });
      this.group.add(trunkInst, crownInst);
    }

    // 3. California Fan Palms along Library Walk & plazas
    if (palmPts.length) {
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.32, 10.5, 6);
      trunkGeo.translate(0, 5.25, 0);
      const trunkMat = new THREE.MeshLambertMaterial({ color: '#87725d' });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPts.length);

      const crownGeo = new THREE.ConeGeometry(2.8, 2.4, 7);
      crownGeo.rotateX(Math.PI);
      crownGeo.translate(0, 10.6, 0);
      const crownMat = new THREE.MeshLambertMaterial({ color: '#4d7c42' });
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palmPts.length);
      crownInst.castShadow = true;

      const dummy = new THREE.Object3D();
      palmPts.forEach(([x, z], i) => {
        const y = terrain.getGroundHeight(x, z);
        const s = 0.85 + rand() * 0.45;
        dummy.position.set(x, y - 0.2, z);
        dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        crownInst.setMatrixAt(i, dummy.matrix);
      });
      this.group.add(trunkInst, crownInst);
    }
  }
}
