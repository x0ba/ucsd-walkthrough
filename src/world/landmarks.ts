import * as THREE from 'three';
import type { CampusData } from './types';
import type { TerrainSystem } from './terrain';
import type { ProceduralTextures } from './textures';
import type { BuildingSystem } from './buildings';

export interface TrolleyTrain {
  group: THREE.Group;
  pts: THREE.Vector3[];
  totalLen: number;
  cumLens: number[];
  headlight: THREE.MeshBasicMaterial;
}

export class LandmarksSystem {
  readonly group = new THREE.Group();
  readonly geiselGlassMat: THREE.MeshStandardMaterial;
  readonly fallenStarWindowMat: THREE.MeshStandardMaterial;
  readonly lampBulbMat: THREE.MeshStandardMaterial;
  readonly fountainJet: THREE.Mesh;
  readonly trolleys: TrolleyTrain[] = [];

  constructor(
    campus: CampusData,
    terrain: TerrainSystem,
    textures: ProceduralTextures,
    buildings: BuildingSystem,
    trolleyRoutes: [number, number][][],
  ) {
    this.geiselGlassMat = new THREE.MeshStandardMaterial({
      map: textures.geiselGlass.map,
      emissiveMap: textures.geiselGlass.emissiveMap,
      emissive: new THREE.Color('#ffd084'),
      emissiveIntensity: 0.0,
      roughness: 0.22,
      metalness: 0.45,
    });

    this.fallenStarWindowMat = new THREE.MeshStandardMaterial({
      color: '#ffe3a8',
      emissive: new THREE.Color('#ffbe5c'),
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });

    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#fff4d4',
      emissive: new THREE.Color('#ffcb77'),
      emissiveIntensity: 0.0,
      roughness: 0.2,
    });

    this.buildGeiselLibrary(terrain, buildings);
    this.buildSunGod(campus.landmarks.sunGod, terrain);
    this.buildFallenStar(campus.landmarks.fallenStar, campus.landmarks.jacobsHall, terrain);
    this.buildBear(campus.landmarks.bear, terrain);
    this.buildSnakePath(campus.snakePath, terrain, textures);
    this.buildSilentTree(campus.landmarks.silentTree, terrain);
    this.buildVioletVForms(campus.landmarks.violetV, terrain);
    this.buildGeiselMemorial(campus.landmarks.geiselMemorial, terrain);
    this.fountainJet = this.buildPriceCenterFountain(campus.landmarks.priceFountain, terrain);
    this.buildLibraryWalkProps(terrain);
    this.buildTrolleys(trolleyRoutes, terrain);
  }

  private buildGeiselLibrary(terrain: TerrainSystem, buildings: BuildingSystem): void {
    const gy = terrain.getGroundHeight(0, 0);
    const geisel = new THREE.Group();
    geisel.position.set(0, gy, 0);

    const concreteMat = new THREE.MeshLambertMaterial({ color: '#c4beb3' });
    const darkConcreteMat = new THREE.MeshLambertMaterial({ color: '#9c968b' });
    const mullionMat = new THREE.MeshLambertMaterial({ color: '#2b323a' });

    // 1. Concrete Forum Plaza base & grand entrance stairs facing Library Walk (+Z)
    const forum = new THREE.Mesh(new THREE.BoxGeometry(58, 4.2, 58), darkConcreteMat);
    forum.position.set(0, -0.4, 0);
    forum.receiveShadow = true;
    forum.castShadow = true;
    geisel.add(forum);

    // Grand south entrance stairs stepping down to Library Walk
    for (let s = 0; s < 5; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(22 + s * 1.4, 0.5, 2.2), concreteMat);
      step.position.set(0, 1.4 - s * 0.45, 29.8 + s * 1.5);
      step.receiveShadow = true;
      geisel.add(step);
    }

    // Central elevator/lobby glass & concrete tower shaft
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(11.5, 16, 11.5), darkConcreteMat);
    shaft.position.set(0, 8, 0);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    geisel.add(shaft);

    const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(14.5, 5.2, 14.5), this.geiselGlassMat);
    lobbyGlass.position.set(0, 4.3, 0);
    geisel.add(lobbyGlass);

    // Add collision box for central shaft only so player can walk onto the Forum plaza!
    buildings.addColliderPoly(
      [
        [-7.5, -7.5],
        [7.5, -7.5],
        [7.5, 7.5],
        [-7.5, 7.5],
      ],
      gy + 12,
    );

    // 2. Signature 4 pairs of flared diagonal brutalist concrete piers (cardinal directions)
    const makePier = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w = 2.1, d = 2.4) => {
      const start = new THREE.Vector3(x0, y0, z0);
      const end = new THREE.Vector3(x1, y1, z1);
      const len = start.distanceTo(end);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), concreteMat);
      mesh.position.copy(start).lerp(end, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    const pierDirs: [number, number][] = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ];
    for (const [dx, dz] of pierDirs) {
      const px = -dz;
      const pz = dx;
      for (const side of [-1, 1]) {
        const lat = side * 5.8;
        // Inner base on Forum -> flares outward at ~45° to Floor 6 soffit
        const x0 = dx * 9.0 + px * lat;
        const z0 = dz * 9.0 + pz * lat;
        const x1 = dx * 22.8 + px * lat;
        const z1 = dz * 22.8 + pz * lat;
        geisel.add(makePier(x0, 1.5, z0, x1, 18.2, z1, 1.9, 2.3));

        // Vertical upper support fin rising beside the tower tiers
        geisel.add(makePier(dx * 15.5 + px * lat, 12.0, dz * 15.5 + pz * lat, dx * 15.5 + px * lat, 28.0, dz * 15.5 + pz * lat, 1.4, 1.6));
      }
      // Horizontal transfer tie beam
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(dx === 0 ? 15.5 : 2.2, 1.5, dz === 0 ? 15.5 : 2.2),
        concreteMat,
      );
      beam.position.set(dx * 16.5, 11.2, dz * 16.5);
      beam.castShadow = true;
      geisel.add(beam);
    }

    // 3. Inverted stepped ziggurat floors (Floors 4, 5, 6 widest cantilever, 7, 8, roof crown)
    const tiers = [
      { y: 12.2, h: 3.6, size: 28, chamfer: 4.5 }, // Floor 4
      { y: 16.0, h: 3.8, size: 36, chamfer: 5.5 }, // Floor 5
      { y: 20.0, h: 4.2, size: 44, chamfer: 6.5 }, // Floor 6 (iconic widest cantilever!)
      { y: 24.4, h: 3.8, size: 35, chamfer: 5.2 }, // Floor 7
      { y: 28.4, h: 3.5, size: 26, chamfer: 4.0 }, // Floor 8
    ];

    for (const t of tiers) {
      const half = t.size * 0.5;
      const ch = t.chamfer;
      const shape = new THREE.Shape();
      shape.moveTo(-half + ch, -half);
      shape.lineTo(half - ch, -half);
      shape.lineTo(half, -half + ch);
      shape.lineTo(half, half - ch);
      shape.lineTo(half - ch, half);
      shape.lineTo(-half + ch, half);
      shape.lineTo(-half, half - ch);
      shape.lineTo(-half, -half + ch);
      shape.closePath();

      // Concrete floor slab & soffit overhang
      const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.72, bevelEnabled: false });
      slabGeo.rotateX(-Math.PI / 2);
      const slab = new THREE.Mesh(slabGeo, concreteMat);
      slab.position.y = t.y - 0.35;
      slab.castShadow = true;
      slab.receiveShadow = true;
      geisel.add(slab);

      // Recessed glowing glass story cylinder (8-sided)
      const glassGeo = new THREE.ExtrudeGeometry(shape, { depth: t.h - 0.85, bevelEnabled: false });
      glassGeo.rotateX(-Math.PI / 2);
      glassGeo.scale(0.955, 1, 0.955);
      // Adjust planar/radial UVs so glass mullions repeat cleanly around all 8 sides
      const gPos = glassGeo.attributes.position;
      const gUv = glassGeo.attributes.uv;
      for (let i = 0; i < gPos.count; i++) {
        gUv.setXY(i, (gPos.getX(i) + gPos.getZ(i)) / 14, gPos.getY(i) / (t.h - 0.85));
      }
      const glass = new THREE.Mesh(glassGeo, this.geiselGlassMat);
      glass.position.y = t.y + 0.35;
      glass.castShadow = true;
      geisel.add(glass);

      // Upper cornice rim
      const cap = new THREE.Mesh(slabGeo.clone(), concreteMat);
      cap.position.y = t.y + t.h - 0.55;
      cap.castShadow = true;
      geisel.add(cap);

      // Vertical steel mullions around the perimeter
      const mulPositions: [number, number][] = [
        [-half * 0.45, half * 0.96],
        [0, half * 0.96],
        [half * 0.45, half * 0.96],
        [-half * 0.45, -half * 0.96],
        [0, -half * 0.96],
        [half * 0.45, -half * 0.96],
        [half * 0.96, -half * 0.45],
        [half * 0.96, 0],
        [half * 0.96, half * 0.45],
        [-half * 0.96, -half * 0.45],
        [-half * 0.96, 0],
        [-half * 0.96, half * 0.45],
      ];
      for (const [mx, mz] of mulPositions) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.28, t.h - 0.5, 0.28), mullionMat);
        mul.position.set(mx, t.y + t.h * 0.5, mz);
        geisel.add(mul);
      }
    }

    // Rooftop mechanical crown
    const crown = new THREE.Mesh(new THREE.BoxGeometry(15, 2.4, 15), darkConcreteMat);
    crown.position.y = 32.8;
    crown.castShadow = true;
    geisel.add(crown);

    this.group.add(geisel);
  }

  private buildSunGod(pos: [number, number], terrain: TerrainSystem): void {
    const [x, z] = pos;
    const y = terrain.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = 0.45;

    const archMat = new THREE.MeshLambertMaterial({ color: '#c8c0b3' });
    const vineMat = new THREE.MeshLambertMaterial({ color: '#456f3d' });

    // Iconic 15-foot concrete arch
    const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 5.2, 8), archMat);
    leftLeg.position.set(-2.3, 2.6, 0);
    leftLeg.rotation.z = -0.14;
    leftLeg.castShadow = true;

    const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 5.2, 8), archMat);
    rightLeg.position.set(2.3, 2.6, 0);
    rightLeg.rotation.z = 0.14;
    rightLeg.castShadow = true;

    const topArch = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.65, 8, 16, Math.PI), archMat);
    topArch.position.set(0, 4.7, 0);
    topArch.castShadow = true;

    const vineBand = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.25, 6, 14, Math.PI * 0.8), vineMat);
    vineBand.position.set(0, 4.75, 0);
    g.add(leftLeg, rightLeg, topArch, vineBand);

    // Colorful Niki de Saint Phalle Sun God Bird
    const bird = new THREE.Group();
    bird.position.set(0, 7.2, 0);

    const yellow = new THREE.MeshLambertMaterial({ color: '#f5c41f' });
    const red = new THREE.MeshLambertMaterial({ color: '#d83a2e' });
    const blue = new THREE.MeshLambertMaterial({ color: '#1b66b3' });
    const turquoise = new THREE.MeshLambertMaterial({ color: '#1ca69e' });
    const white = new THREE.MeshLambertMaterial({ color: '#f4efe6' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 10), yellow);
    body.scale.set(1.0, 1.35, 0.85);
    body.castShadow = true;

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 8), red);
    chest.position.set(0, 0.15, 0.42);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 10), turquoise);
    head.position.set(0, 1.35, 0.15);
    head.castShadow = true;

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 6), yellow);
    beak.rotation.x = Math.PI * 0.48;
    beak.position.set(0, 1.32, 0.78);

    // Outstretched colorful wings
    for (const s of [-1, 1]) {
      const wingMain = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.95, 0.35), blue);
      wingMain.position.set(s * 1.55, 0.45, -0.05);
      wingMain.rotation.z = s * 0.26;
      wingMain.castShadow = true;

      const wingTip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.3), red);
      wingTip.position.set(s * 2.85, 0.85, -0.05);
      wingTip.rotation.z = s * 0.42;

      const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 0.38), white);
      wingStripe.position.set(s * 1.55, 0.35, -0.04);
      wingStripe.rotation.z = s * 0.26;

      bird.add(wingMain, wingTip, wingStripe);
    }

    // Sunburst crest feathers
    for (let i = -2; i <= 2; i++) {
      const ray = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.95, 5),
        i % 2 === 0 ? yellow : red,
      );
      ray.position.set(i * 0.22, 2.05 - Math.abs(i) * 0.08, 0.1);
      ray.rotation.z = -i * 0.25;
      bird.add(ray);
    }

    bird.add(body, chest, head, beak);
    g.add(bird);
    this.group.add(g);
  }

  private buildFallenStar(pos: [number, number], jacobsPos: [number, number], terrain: TerrainSystem): void {
    const [fx, fz] = pos;
    const [jx, jz] = jacobsPos;
    const jy = terrain.getGroundHeight(jx, jz);
    const roofY = jy + 27.5; // Jacobs Hall 7th-floor roof height

    const g = new THREE.Group();
    g.position.set(fx, roofY, fz);

    // Rooftop garden planter deck under Fallen Star
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(11, 0.7, 9),
      new THREE.MeshLambertMaterial({ color: '#64834b' }),
    );
    deck.position.set(2.2, 0.35, -2.5);
    g.add(deck);

    // Tilted Do Ho Suh powder-blue cottage cantilevered off the roof edge
    const cottage = new THREE.Group();
    cottage.position.set(-1.5, 2.1, 1.5);
    cottage.rotation.set(0.18, 0.55, 0.16);

    const sidingMat = new THREE.MeshLambertMaterial({ color: '#9fc5e2' });
    const roofMat = new THREE.MeshLambertMaterial({ color: '#45515e' });
    const trimMat = new THREE.MeshLambertMaterial({ color: '#f3efe6' });

    const houseBody = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.6, 4.4), sidingMat);
    houseBody.castShadow = true;
    cottage.add(houseBody);

    // Pitched roof prism
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-3.1, 0);
    roofShape.lineTo(0, 2.2);
    roofShape.lineTo(3.1, 0);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 4.8, bevelEnabled: false });
    roofGeo.translate(0, 1.8, -2.4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.castShadow = true;
    cottage.add(roof);

    // Glowing warm windows & trim
    for (const wx of [-1.4, 1.4]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.3, 4.52), this.fallenStarWindowMat);
      win.position.set(wx, 0.2, 0);
      cottage.add(win);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 4.54), trimMat);
    door.position.set(0, -0.7, 0);
    cottage.add(door);

    g.add(cottage);
    this.group.add(g);
  }

  private buildBear(pos: [number, number], terrain: TerrainSystem): void {
    const [x, z] = pos;
    const y = terrain.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = -0.6;

    const graniteA = new THREE.MeshLambertMaterial({ color: '#a5a198' });
    const graniteB = new THREE.MeshLambertMaterial({ color: '#8f8b82' });

    const boulder = (r: number, sx: number, sy: number, sz: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };

    // Tim Hawkinson's 23-foot (7m) stacked granite teddy bear
    const torso = boulder(1.75, 1.1, 1.25, 0.95, graniteA);
    torso.position.set(0, 2.6, 0);

    const head = boulder(1.25, 1.05, 0.95, 1.0, graniteB);
    head.position.set(0, 5.15, 0.15);

    const snout = boulder(0.55, 1.0, 0.8, 1.15, graniteA);
    snout.position.set(0, 4.9, 1.15);

    const earL = boulder(0.45, 1.0, 1.0, 0.7, graniteA);
    earL.position.set(-0.95, 6.1, 0);
    const earR = boulder(0.45, 1.0, 1.0, 0.7, graniteA);
    earR.position.set(0.95, 6.1, 0);

    const armL = boulder(0.8, 1.4, 0.75, 0.75, graniteB);
    armL.position.set(-1.9, 3.2, 0.45);
    armL.rotation.z = -0.3;
    const armR = boulder(0.8, 1.4, 0.75, 0.75, graniteB);
    armR.position.set(1.9, 3.2, 0.45);
    armR.rotation.z = 0.3;

    const legL = boulder(0.95, 0.85, 0.85, 1.35, graniteB);
    legL.position.set(-1.15, 0.9, 1.2);
    const legR = boulder(0.95, 0.85, 0.85, 1.35, graniteB);
    legR.position.set(1.15, 0.9, 1.2);

    g.add(torso, head, snout, earL, earR, armL, armR, legL, legR);
    this.group.add(g);
  }

  private buildSnakePath(pts: [number, number][], terrain: TerrainSystem, textures: ProceduralTextures): void {
    if (pts.length < 2) return;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const sampled: [number, number][] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[i + 1];
      const d = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.ceil(d / 2.2));
      for (let s = 0; s < n; s++) {
        const t = s / n;
        sampled.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
      }
    }
    sampled.push(pts[pts.length - 1]);

    let acc = 0;
    const hw = 1.65;
    for (let i = 0; i < sampled.length; i++) {
      const [x, z] = sampled[i];
      if (i > 0) acc += Math.hypot(x - sampled[i - 1][0], z - sampled[i - 1][1]);
      const prev = sampled[Math.max(0, i - 1)];
      const next = sampled[Math.min(sampled.length - 1, i + 1)];
      let dx = next[0] - prev[0];
      let dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const nx = -dz;
      const nz = dx;

      const lx = x + nx * hw;
      const lz = z + nz * hw;
      const rx = x - nx * hw;
      const rz = z - nz * hw;

      positions.push(lx, terrain.getGroundHeight(lx, lz) + 0.28, lz);
      positions.push(rx, terrain.getGroundHeight(rx, rz) + 0.28, rz);
      uvs.push(0, acc / 3.2, 1, acc / 3.2);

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

    const mat = new THREE.MeshLambertMaterial({
      map: textures.snakeMosaic,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
    const snakeBody = new THREE.Mesh(geo, mat);
    snakeBody.receiveShadow = true;
    this.group.add(snakeBody);

    // Sculpted stone snake head at the start/west end near Geisel
    const [hx, hz] = sampled[0];
    const [nx, nz] = sampled[Math.min(2, sampled.length - 1)];
    const head = new THREE.Mesh(
      new THREE.ConeGeometry(1.75, 3.8, 6),
      new THREE.MeshLambertMaterial({ color: '#45544c' }),
    );
    head.rotation.x = -Math.PI / 2;
    head.position.set(hx, terrain.getGroundHeight(hx, hz) + 0.55, hz);
    head.lookAt(nx, terrain.getGroundHeight(nx, nz) + 0.55, nz);
    head.rotateX(Math.PI / 2);
    this.group.add(head);
  }

  private buildSilentTree(pos: [number, number], terrain: TerrainSystem): void {
    const [x, z] = pos;
    const y = terrain.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const silverLead = new THREE.MeshStandardMaterial({
      color: '#cfd6dc',
      metalness: 0.88,
      roughness: 0.25,
    });

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 7.2, 8), silverLead);
    trunk.position.y = 3.6;
    trunk.castShadow = true;
    g.add(trunk);

    const branches = [
      { rx: 0.5, rz: 0.6, y: 6.2, len: 3.4 },
      { rx: -0.4, rz: -0.5, y: 6.8, len: 3.8 },
      { rx: 0.4, rz: -0.4, y: 7.1, len: 3.0 },
      { rx: -0.5, rz: 0.3, y: 6.5, len: 3.2 },
    ];
    for (const b of branches) {
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, b.len, 6), silverLead);
      limb.position.set(Math.sin(b.rz) * b.len * 0.45, b.y + b.len * 0.35, Math.sin(b.rx) * b.len * 0.45);
      limb.rotation.set(b.rx, 0, b.rz);
      limb.castShadow = true;
      g.add(limb);
    }

    this.group.add(g);
  }

  private buildVioletVForms(pos: [number, number], terrain: TerrainSystem): void {
    const [x, z] = pos;
    const y = terrain.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const postMat = new THREE.MeshStandardMaterial({ color: '#cdd3da', metalness: 0.75, roughness: 0.25 });
    const violetMat = new THREE.MeshStandardMaterial({
      color: '#7f5af0',
      emissive: new THREE.Color('#5a39c9'),
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
    });

    for (const offset of [
      { ox: -4, oz: -2, rot: 0.35 },
      { ox: 4, oz: 3, rot: -0.45 },
    ]) {
      const v = new THREE.Group();
      v.position.set(offset.ox, 0, offset.oz);
      v.rotation.y = offset.rot;

      for (const arm of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.2), violetMat);
        panel.position.set(arm * 2.5, 3.6, -2.5);
        panel.rotation.y = arm * 0.58;
        v.add(panel);

        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.7, 6), postMat);
        post.position.set(arm * 4.9, 2.35, -4.4);
        v.add(post);
      }
      const centerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.7, 6), postMat);
      centerPost.position.set(0, 2.35, 0);
      v.add(centerPost);
      g.add(v);
    }

    this.group.add(g);
  }

  private buildGeiselMemorial(pos: [number, number], terrain: TerrainSystem): void {
    const [x, z] = pos;
    const y = terrain.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = 0.7;

    const stoneMat = new THREE.MeshLambertMaterial({ color: '#b5afa4' });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: '#4d4136', metalness: 0.65, roughness: 0.4 });

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.7, 8), stoneMat);
    plinth.position.y = 0.35;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.9), bronzeMat);
    desk.position.set(0, 1.15, 0.25);
    const figure = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 1.3, 8), bronzeMat);
    figure.position.set(-0.2, 1.45, -0.35);
    const catHat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.65, 8), bronzeMat);
    catHat.position.set(0.45, 2.05, 0.15);

    g.add(plinth, desk, figure, catHat);
    this.group.add(g);
  }

  private buildPriceCenterFountain(pos: [number, number], terrain: TerrainSystem): THREE.Mesh {
    const [x, z] = pos;
    const y = terrain.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.6, 0.65, 16),
      new THREE.MeshLambertMaterial({ color: '#bdb2a2' }),
    );
    rim.position.y = 0.32;
    rim.receiveShadow = true;

    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 4.6, 0.68, 16),
      new THREE.MeshStandardMaterial({ color: '#2b7d9c', roughness: 0.18, metalness: 0.2 }),
    );
    pool.position.y = 0.33;

    const jet = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 2.4, 8),
      new THREE.MeshStandardMaterial({ color: '#bfe9f7', transparent: true, opacity: 0.75 }),
    );
    jet.position.y = 1.6;

    g.add(rim, pool, jet);
    this.group.add(g);
    return jet;
  }

  private buildLibraryWalkProps(terrain: TerrainSystem): void {
    // Student-org tabling canopies along Library Walk (classic UCSD campus vibe!)
    const canopyColors = ['#00629b', '#ffcd00', '#d95d39', '#3b9a8e', '#7454a3', '#e07a5f'];
    const legMat = new THREE.MeshLambertMaterial({ color: '#d7dce0' });
    const tableMat = new THREE.MeshLambertMaterial({ color: '#f2ede4' });

    const canopySpots: [number, number, number][] = [
      [-9.5, 98, 0.04],
      [9.5, 114, -0.05],
      [-9.5, 136, 0.02],
      [9.5, 154, -0.03],
      [-9.5, 198, 0.03],
      [9.5, 218, -0.04],
    ];

    canopySpots.forEach(([cx, cz, rot], i) => {
      const cy = terrain.getGroundHeight(cx, cz);
      const tent = new THREE.Group();
      tent.position.set(cx, cy + 0.15, cz);
      tent.rotation.y = rot;

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(2.3, 0.9, 4),
        new THREE.MeshLambertMaterial({ color: canopyColors[i % canopyColors.length] }),
      );
      roof.position.y = 2.65;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      tent.add(roof);

      for (const lx of [-1.45, 1.45]) {
        for (const lz of [-1.45, 1.45]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.25, 5), legMat);
          leg.position.set(lx, 1.12, lz);
          tent.add(leg);
        }
      }

      const table = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.78, 0.85), tableMat);
      table.position.y = 0.42;
      tent.add(table);

      this.group.add(tent);
    });

    // Architectural campus lamp posts along Library Walk & Geisel Plaza
    const poleMat = new THREE.MeshLambertMaterial({ color: '#2b343e' });
    const lampCoords: [number, number][] = [
      [-18, 28],
      [18, 28],
      [-12, 54],
      [12, 54],
      [-10, 82],
      [10, 82],
      [-10, 125],
      [10, 125],
      [-10, 175],
      [10, 175],
      [-10, 230],
      [10, 230],
      [34, 155],
      [-45, 120],
    ];

    for (const [lx, lz] of lampCoords) {
      const ly = terrain.getGroundHeight(lx, lz);
      const lamp = new THREE.Group();
      lamp.position.set(lx, ly, lz);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 4.6, 6), poleMat);
      pole.position.y = 2.3;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), this.lampBulbMat);
      head.position.y = 4.7;
      lamp.add(pole, head);
      this.group.add(lamp);
    }
  }

  private buildTrolleys(routes: [number, number][][], terrain: TerrainSystem): void {
    // Pick the longest trolley track way for the iconic Blue Line Trolley
    const sorted = [...routes].sort((a, b) => b.length - a.length);
    if (!sorted.length) return;

    const raw = sorted[0];
    const pts = raw.map(([x, z]) => new THREE.Vector3(x, terrain.getGroundHeight(x, z) + 1.45, z));
    const cumLens = [0];
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      totalLen += pts[i].distanceTo(pts[i - 1]);
      cumLens.push(totalLen);
    }
    if (totalLen < 50) return;

    const trolley = new THREE.Group();
    const redMat = new THREE.MeshLambertMaterial({ color: '#c8202f' });
    const whiteMat = new THREE.MeshLambertMaterial({ color: '#eef2f5' });
    const glassMat = new THREE.MeshLambertMaterial({ color: '#1b2c3b' });
    const headlight = new THREE.MeshBasicMaterial({ color: '#fff3c4' });

    // Two articulated San Diego MTS Blue Line cars
    for (const offset of [-9.5, 9.5]) {
      const car = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.1, 17.5), redMat);
      car.position.set(0, 1.7, offset);
      car.castShadow = true;

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.45, 17.52), whiteMat);
      stripe.position.set(0, 2.2, offset);

      const win = new THREE.Mesh(new THREE.BoxGeometry(2.94, 1.0, 15.2), glassMat);
      win.position.set(0, 2.0, offset);

      trolley.add(car, stripe, win);
    }

    const frontLamp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.32, 0.2), headlight);
    frontLamp.position.set(0, 1.1, 18.3);
    trolley.add(frontLamp);

    this.group.add(trolley);
    this.trolleys.push({ group: trolley, pts, totalLen, cumLens, headlight });
  }

  update(timeSec: number, nightFactor: number): void {
    // Smoothly ramp Geisel lantern, Fallen Star windows, and campus lamps at dusk/night
    this.geiselGlassMat.emissiveIntensity = 0.08 + nightFactor * 1.15;
    this.fallenStarWindowMat.emissiveIntensity = 0.15 + nightFactor * 1.1;
    this.lampBulbMat.emissiveIntensity = 0.1 + nightFactor * 1.6;

    // Gentle Price Center fountain animation
    this.fountainJet.scale.y = 0.9 + Math.sin(timeSec * 6.5) * 0.14;

    // Glide Blue Line Trolley smoothly along Pepper Canyon viaduct
    for (const tr of this.trolleys) {
      const cycle = (timeSec * 14) % (tr.totalLen * 2);
      const dist = cycle <= tr.totalLen ? cycle : tr.totalLen * 2 - cycle;

      let seg = 0;
      while (seg < tr.cumLens.length - 2 && tr.cumLens[seg + 1] < dist) seg++;
      const segLen = Math.max(0.01, tr.cumLens[seg + 1] - tr.cumLens[seg]);
      const t = (dist - tr.cumLens[seg]) / segLen;

      const p0 = tr.pts[seg];
      const p1 = tr.pts[seg + 1];
      tr.group.position.lerpVectors(p0, p1, t);
      tr.group.lookAt(p1);
    }
  }
}
