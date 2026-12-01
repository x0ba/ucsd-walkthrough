import * as THREE from 'three';
import type { TerrainSystem } from './terrain';

interface Walker {
  group: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  a: THREE.Vector2;
  b: THREE.Vector2;
  t: number;
  dir: number;
  speed: number;
  phase: number;
}

interface Raccoon {
  group: THREE.Group;
  home: THREE.Vector2;
  pos: THREE.Vector2;
  angle: number;
  wanderTimer: number;
}

interface Gull {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  cx: number;
  cz: number;
  cy: number;
  radius: number;
  speed: number;
  phase: number;
}

interface Glider {
  group: THREE.Group;
  cx: number;
  cz: number;
  cy: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
}

export class LivingCampusSystem {
  readonly group = new THREE.Group();
  private walkers: Walker[] = [];
  private raccoons: Raccoon[] = [];
  private gulls: Gull[] = [];
  private gliders: Glider[] = [];

  constructor(terrain: TerrainSystem) {
    this.buildWalkers(terrain);
    this.buildRaccoons(terrain);
    this.buildGulls();
    this.buildTorreyGliders();
  }

  private buildWalkers(terrain: TerrainSystem): void {
    const routes: [number, number, number, number][] = [
      [-3, 56, -3, 185],
      [4.5, 58, 4.5, 215],
      [-2, 185, 22, 165],
      [18, 160, 58, 145],
      [-24, 20, 24, 20],
      [-28, 35, -80, 120],
      [-90, 160, -170, 265],
      [-175, 255, -210, 300],
      [35, 18, 145, -18],
      [-150, -60, -155, -240],
      [-145, -260, -160, -420],
      [10, 240, 12, 360],
    ];

    const shirtColors = ['#00629b', '#1e3557', '#e5b822', '#3c857d', '#c25440', '#546175', '#765ab3', '#dfe4ea'];
    const skinColors = ['#f0c7ab', '#d7a482', '#b67d57', '#8b583a', '#613c28'];
    const hairColors = ['#261d19', '#4a3120', '#9e7442', '#17171c'];
    const legGeo = new THREE.CapsuleGeometry(0.07, 0.42, 5, 8);
    const armGeo = new THREE.CapsuleGeometry(0.056, 0.32, 5, 8);
    const torsoGeo = new THREE.CapsuleGeometry(0.19, 0.32, 6, 10);
    const headGeo = new THREE.SphereGeometry(0.175, 10, 10);
    const hairGeo = new THREE.SphereGeometry(0.185, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const packGeo = new THREE.CapsuleGeometry(0.13, 0.18, 5, 8);

    for (let i = 0; i < 24; i++) {
      const r = routes[i % routes.length];
      const g = new THREE.Group();
      const shirt = new THREE.MeshStandardMaterial({ color: shirtColors[i % shirtColors.length], roughness: 0.8 });
      const pants = new THREE.MeshStandardMaterial({ color: i % 3 === 0 ? '#2b384d' : '#3a4048', roughness: 0.88 });
      const skin = new THREE.MeshStandardMaterial({ color: skinColors[i % skinColors.length], roughness: 0.75 });
      const hair = new THREE.MeshStandardMaterial({ color: hairColors[i % hairColors.length], roughness: 0.8 });
      const packMat = new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#1b2d4a' : '#3d4552', roughness: 0.82 });

      const torso = new THREE.Mesh(torsoGeo, shirt);
      torso.scale.set(1.05, 1, 0.72);
      torso.position.y = 1.02;
      torso.castShadow = true;

      const pack = new THREE.Mesh(packGeo, packMat);
      pack.scale.set(1.1, 1, 0.6);
      pack.position.set(0, 1.04, -0.16);

      const head = new THREE.Mesh(headGeo, skin);
      head.position.y = 1.48;
      head.castShadow = true;

      const hairCap = new THREE.Mesh(hairGeo, hair);
      hairCap.position.set(0, 1.505, -0.02);
      hairCap.rotation.x = 0.2;

      const legL = new THREE.Group();
      legL.position.set(-0.1, 0.76, 0);
      const legLMesh = new THREE.Mesh(legGeo, pants);
      legLMesh.position.y = -0.34;
      legLMesh.castShadow = true;
      legL.add(legLMesh);

      const legR = new THREE.Group();
      legR.position.set(0.1, 0.76, 0);
      const legRMesh = new THREE.Mesh(legGeo, pants);
      legRMesh.position.y = -0.34;
      legRMesh.castShadow = true;
      legR.add(legRMesh);

      const armL = new THREE.Group();
      armL.position.set(-0.24, 1.2, 0);
      const armLMesh = new THREE.Mesh(armGeo, shirt);
      armLMesh.position.y = -0.22;
      armL.add(armLMesh);

      const armR = new THREE.Group();
      armR.position.set(0.24, 1.2, 0);
      const armRMesh = new THREE.Mesh(armGeo, shirt);
      armRMesh.position.y = -0.22;
      armR.add(armRMesh);

      g.add(torso, pack, head, hairCap, legL, legR, armL, armR);
      this.group.add(g);

      const t = (i * 0.37) % 1;
      const x = r[0] + (r[2] - r[0]) * t;
      const z = r[1] + (r[3] - r[1]) * t;
      g.position.set(x, terrain.getSurfaceHeight(x, z), z);

      this.walkers.push({
        group: g,
        legL,
        legR,
        armL,
        armR,
        a: new THREE.Vector2(r[0], r[1]),
        b: new THREE.Vector2(r[2], r[3]),
        t,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 1.45 + (i % 5) * 0.14,
        phase: i * 1.1,
      });
    }
  }

  private buildRaccoons(terrain: TerrainSystem): void {
    const spots: [number, number][] = [
      [-16, 48],
      [24, 34],
      [-180, 260],
      [-235, 110],
      [-140, -180],
      [185, -40],
      [42, 165],
      [-85, 340],
    ];

    const furMat = new THREE.MeshStandardMaterial({ color: '#757a82', roughness: 0.9 });
    const maskMat = new THREE.MeshStandardMaterial({ color: '#202329', roughness: 0.85 });
    const paleMat = new THREE.MeshStandardMaterial({ color: '#cfd3d9', roughness: 0.88 });

    spots.forEach(([sx, sz], i) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.24, 6, 10), furMat);
      body.rotation.x = Math.PI / 2;
      body.position.y = 0.2;
      body.castShadow = true;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), paleMat);
      head.position.set(0, 0.26, 0.26);

      const mask = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.08), maskMat);
      mask.position.set(0, 0.27, 0.34);

      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.28, 5, 8), maskMat);
      tail.rotation.x = -0.95;
      tail.position.set(0, 0.25, -0.32);

      g.add(body, head, mask, tail);
      g.position.set(sx, terrain.getSurfaceHeight(sx, sz), sz);
      this.group.add(g);

      this.raccoons.push({
        group: g,
        home: new THREE.Vector2(sx, sz),
        pos: new THREE.Vector2(sx, sz),
        angle: i * 0.8,
        wanderTimer: i * 0.5,
      });
    });
  }

  private buildGulls(): void {
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f9fafc', roughness: 0.7 });
    const wingGeo = new THREE.BoxGeometry(0.95, 0.04, 0.28);
    const bodyGeo = new THREE.CapsuleGeometry(0.09, 0.36, 4, 8);
    bodyGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, whiteMat);
      const wingL = new THREE.Mesh(wingGeo, whiteMat);
      wingL.position.set(-0.52, 0.02, 0);
      const wingR = new THREE.Mesh(wingGeo, whiteMat);
      wingR.position.set(0.52, 0.02, 0);
      g.add(body, wingL, wingR);
      this.group.add(g);

      this.gulls.push({
        group: g,
        wingL,
        wingR,
        cx: -260 + (i % 4) * 140,
        cz: -120 + Math.floor(i / 4) * 160,
        cy: 34 + (i % 5) * 8,
        radius: 65 + (i % 3) * 35,
        speed: 0.22 + (i % 4) * 0.04,
        phase: i * 0.9,
      });
    }
  }

  private buildTorreyGliders(): void {
    const colors = ['#ffcd00', '#00629b', '#e6513a', '#2aa89c', '#f3722c'];
    const harnessMat = new THREE.MeshStandardMaterial({ color: '#1e2630', roughness: 0.8 });

    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const canopy = new THREE.Mesh(
        new THREE.CylinderGeometry(3.8, 3.8, 1.8, 12, 1, true, -Math.PI * 0.35, Math.PI * 0.7),
        new THREE.MeshStandardMaterial({ color: colors[i], side: THREE.DoubleSide, roughness: 0.6 }),
      );
      canopy.rotation.z = Math.PI / 2;
      canopy.position.y = 3.2;

      const pilot = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.45, 5, 8), harnessMat);
      pilot.position.y = 0.2;

      g.add(canopy, pilot);
      this.group.add(g);

      this.gliders.push({
        group: g,
        cx: -1220 - i * 28,
        cz: -820 + i * 95,
        cy: 52 + (i % 3) * 12,
        rx: 55 + (i % 2) * 25,
        rz: 120 + i * 22,
        speed: 0.14 + i * 0.015,
        phase: i * 1.4,
      });
    }
  }

  update(dt: number, timeSec: number, playerPos: THREE.Vector3, terrain: TerrainSystem): void {
    for (const w of this.walkers) {
      const dist = w.a.distanceTo(w.b) || 1;
      w.t += (w.dir * w.speed * dt) / dist;
      if (w.t >= 1) {
        w.t = 1;
        w.dir = -1;
      } else if (w.t <= 0) {
        w.t = 0;
        w.dir = 1;
      }
      const x = w.a.x + (w.b.x - w.a.x) * w.t;
      const z = w.a.y + (w.b.y - w.a.y) * w.t;
      w.group.position.set(x, terrain.getSurfaceHeight(x, z), z);

      const tx = w.dir > 0 ? w.b.x : w.a.x;
      const tz = w.dir > 0 ? w.b.y : w.a.y;
      w.group.rotation.y = Math.atan2(tx - x, tz - z);

      const swing = Math.sin(timeSec * 6.5 + w.phase) * 0.45;
      w.legL.rotation.x = swing;
      w.legR.rotation.x = -swing;
      w.armL.rotation.x = -swing * 0.7;
      w.armR.rotation.x = swing * 0.7;
    }

    for (const r of this.raccoons) {
      const dx = r.pos.x - playerPos.x;
      const dz = r.pos.y - playerPos.z;
      const d = Math.hypot(dx, dz);
      let moveSpeed = 0.8;

      if (d < 6.5 && d > 0.05) {
        r.angle = Math.atan2(dx, dz);
        moveSpeed = 3.8;
      } else {
        r.wanderTimer -= dt;
        if (r.wanderTimer <= 0) {
          r.wanderTimer = 2.0 + Math.random() * 2.5;
          const toHomeX = r.home.x - r.pos.x;
          const toHomeZ = r.home.y - r.pos.y;
          if (Math.hypot(toHomeX, toHomeZ) > 9) {
            r.angle = Math.atan2(toHomeX, toHomeZ);
          } else {
            r.angle += (Math.random() - 0.5) * 2.0;
          }
        }
      }

      r.pos.x += Math.sin(r.angle) * moveSpeed * dt;
      r.pos.y += Math.cos(r.angle) * moveSpeed * dt;
      r.group.position.set(r.pos.x, terrain.getSurfaceHeight(r.pos.x, r.pos.y), r.pos.y);
      r.group.rotation.y = r.angle;
    }

    for (const g of this.gulls) {
      const a = timeSec * g.speed + g.phase;
      const nx = g.cx + Math.cos(a) * g.radius;
      const nz = g.cz + Math.sin(a) * g.radius;
      const ny = g.cy + Math.sin(timeSec * 0.9 + g.phase) * 2.2;
      g.group.position.set(nx, ny, nz);
      g.group.rotation.y = -a;
      const flap = Math.sin(timeSec * 5.2 + g.phase) * 0.35;
      g.wingL.rotation.z = flap;
      g.wingR.rotation.z = -flap;
    }

    for (const gl of this.gliders) {
      const a = timeSec * gl.speed + gl.phase;
      const nx = gl.cx + Math.sin(a) * gl.rx;
      const nz = gl.cz + Math.cos(a) * gl.rz;
      const ny = gl.cy + Math.sin(timeSec * 0.5 + gl.phase) * 3.5;
      const vx = Math.cos(a) * gl.rx;
      const vz = -Math.sin(a) * gl.rz;
      gl.group.position.set(nx, ny, nz);
      gl.group.rotation.y = Math.atan2(vx, vz);
    }
  }
}
