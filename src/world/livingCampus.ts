import * as THREE from 'three';
import type { CampusRoad } from './types';
import type { TerrainSystem } from './terrain';

interface Walker {
  group: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  pts: [number, number][];
  cumLens: number[];
  totalLen: number;
  dist: number;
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

interface ShuttleBus {
  group: THREE.Group;
  pts: [number, number][];
  cumLens: number[];
  totalLen: number;
  dist: number;
  dir: number;
  speed: number;
}

export class LivingCampusSystem {
  readonly group = new THREE.Group();
  private walkers: Walker[] = [];
  private raccoons: Raccoon[] = [];
  private gulls: Gull[] = [];
  private gliders: Glider[] = [];
  private shuttles: ShuttleBus[] = [];

  constructor(terrain: TerrainSystem, roads: CampusRoad[] = []) {
    this.buildWalkers(terrain, roads);
    this.buildRaccoons(terrain);
    this.buildGulls();
    this.buildTorreyGliders();
    this.buildTritonShuttles(terrain, roads);
  }

  private buildWalkers(terrain: TerrainSystem, roads: CampusRoad[]): void {
    // Select real OSM pedestrian spines & core campus footways >= 35m long
    const candidateRoutes: [number, number][][] = [];
    for (const r of roads) {
      if ((r.kind === 'pedestrian' || r.kind === 'footway') && r.pts.length >= 2 && !r.bridge) {
        let len = 0;
        let maxDist = 0;
        for (let i = 0; i < r.pts.length; i++) {
          maxDist = Math.max(maxDist, Math.hypot(r.pts[i][0], r.pts[i][1]));
          if (i > 0) len += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
        }
        if (len >= 35 && maxDist < 720) {
          candidateRoutes.push(r.pts);
        }
      }
    }
    candidateRoutes.sort((a, b) => {
      const la = Math.hypot(a[0][0], a[0][1]);
      const lb = Math.hypot(b[0][0], b[0][1]);
      return la - lb;
    });

    const routes: [number, number][][] =
      candidateRoutes.length >= 6
        ? candidateRoutes.slice(0, 22)
        : [
            [[1.8, 52], [1.7, 96], [5.1, 438]],
            [[3, 229], [120, 210], [236, 188]],
            [[4, 327], [110, 311]],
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

    for (let i = 0; i < 28; i++) {
      const pts = routes[i % routes.length];
      const cumLens = [0];
      let totalLen = 0;
      for (let k = 1; k < pts.length; k++) {
        totalLen += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
        cumLens.push(totalLen);
      }
      if (totalLen < 5) continue;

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

      const dist = ((i * 0.37) % 1) * totalLen;
      const [sx, sz] = this.sampleRoute(pts, cumLens, dist);
      g.position.set(sx, terrain.getSurfaceHeight(sx, sz), sz);

      this.walkers.push({
        group: g,
        legL,
        legR,
        armL,
        armR,
        pts,
        cumLens,
        totalLen,
        dist,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 1.45 + (i % 5) * 0.14,
        phase: i * 1.1,
      });
    }
  }

  private sampleRoute(
    pts: [number, number][],
    cumLens: number[],
    dist: number,
  ): [number, number, number, number] {
    let seg = 0;
    while (seg < cumLens.length - 2 && cumLens[seg + 1] < dist) seg++;
    const segLen = Math.max(0.01, cumLens[seg + 1] - cumLens[seg]);
    const t = (dist - cumLens[seg]) / segLen;
    const [ax, az] = pts[seg];
    const [bx, bz] = pts[seg + 1];
    return [ax + (bx - ax) * t, az + (bz - az) * t, (bx - ax) / segLen, (bz - az) / segLen];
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

  private buildTritonShuttles(terrain: TerrainSystem, roads: CampusRoad[]): void {
    const candidates: { pts: [number, number][]; len: number; priority: number }[] = [];
    for (const r of roads) {
      if ((r.kind !== 'campus_road' && r.kind !== 'arterial') || r.bridge || r.pts.length < 2) continue;
      let len = 0;
      let maxDist = 0;
      for (let i = 0; i < r.pts.length; i++) {
        maxDist = Math.max(maxDist, Math.hypot(r.pts[i][0], r.pts[i][1]));
        if (i > 0) len += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
      }
      if (len < 160 || maxDist > 1050) continue;
      const nm = (r.name || '').toLowerCase();
      const priority =
        nm.includes('voigt') || nm.includes('scholars') || nm.includes('gilman') || nm.includes('torrey')
          ? 2
          : 1;
      candidates.push({ pts: r.pts, len, priority });
    }
    candidates.sort((a, b) => b.priority * 1000 + b.len - (a.priority * 1000 + a.len));
    const chosen = candidates.slice(0, 4);
    if (!chosen.length) return;

    const blueMat = new THREE.MeshStandardMaterial({ color: '#005b94', roughness: 0.35, metalness: 0.25 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#ffcd00', roughness: 0.38 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3f6f9', roughness: 0.42 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2c3b', roughness: 0.14, metalness: 0.5 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1b2026', roughness: 0.85 });
    const lampMat = new THREE.MeshBasicMaterial({ color: '#fff5cf' });

    chosen.forEach((route, i) => {
      const cumLens = [0];
      let totalLen = 0;
      for (let k = 1; k < route.pts.length; k++) {
        totalLen += Math.hypot(route.pts[k][0] - route.pts[k - 1][0], route.pts[k][1] - route.pts[k - 1][1]);
        cumLens.push(totalLen);
      }

      const bus = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.35, 9.6), blueMat);
      body.position.y = 1.65;
      body.castShadow = true;

      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.22, 9.4), whiteMat);
      roof.position.y = 2.9;

      const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 2.6), whiteMat);
      acPod.position.set(0, 3.12, -1.2);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.34, 9.62), goldMat);
      stripe.position.y = 1.32;

      const windows = new THREE.Mesh(new THREE.BoxGeometry(2.49, 0.88, 7.8), glassMat);
      windows.position.set(0, 2.15, 0.2);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.05, 0.14), glassMat);
      windshield.position.set(0, 2.05, 4.8);

      const headLamps = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.12), lampMat);
      headLamps.position.set(0, 0.95, 4.82);

      bus.add(body, roof, acPod, stripe, windows, windshield, headLamps);
      for (const wz of [-2.8, 2.8]) {
        for (const wx of [-1.18, 1.18]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.3, 10), darkMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(wx, 0.46, wz);
          bus.add(wheel);
        }
      }

      this.group.add(bus);
      const dist = ((i * 0.33 + 0.15) % 1) * totalLen;
      const [sx, sz] = this.sampleRoute(route.pts, cumLens, dist);
      bus.position.set(sx, terrain.getGroundHeight(sx, sz), sz);
      this.shuttles.push({
        group: bus,
        pts: route.pts,
        cumLens,
        totalLen,
        dist,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 8.5 + i * 0.7,
      });
    });
  }

  update(dt: number, timeSec: number, playerPos: THREE.Vector3, terrain: TerrainSystem): void {
    for (const w of this.walkers) {
      w.dist += w.dir * w.speed * dt;
      if (w.dist >= w.totalLen) {
        w.dist = w.totalLen;
        w.dir = -1;
      } else if (w.dist <= 0) {
        w.dist = 0;
        w.dir = 1;
      }
      const [x, z, dx, dz] = this.sampleRoute(w.pts, w.cumLens, w.dist);
      w.group.position.set(x, terrain.getSurfaceHeight(x, z), z);
      w.group.rotation.y = Math.atan2(dx * w.dir, dz * w.dir);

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

    for (const s of this.shuttles) {
      s.dist += s.dir * s.speed * dt;
      if (s.dist >= s.totalLen) {
        s.dist = s.totalLen;
        s.dir = -1;
      } else if (s.dist <= 0) {
        s.dist = 0;
        s.dir = 1;
      }
      const [x, z, dx, dz] = this.sampleRoute(s.pts, s.cumLens, s.dist);
      s.group.position.set(x, terrain.getGroundHeight(x, z), z);
      s.group.rotation.y = Math.atan2(dx * s.dir, dz * s.dir);
    }
  }
}
