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
      roughness: 0.2,
      metalness: 0.48,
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
    this.buildFallenStar(campus.landmarks.fallenStar, campus.landmarks.jacobsHall, terrain, buildings);
    this.buildBear(campus.landmarks.bear, terrain);
    this.buildSnakePath(campus.snakePath, terrain, textures);
    this.buildSilentTree(campus.landmarks.silentTree, terrain);
    this.buildVioletVForms(campus.landmarks.violetV, terrain);
    this.buildGeiselMemorial(campus.landmarks.geiselMemorial, terrain);
    this.fountainJet = this.buildPriceCenterFountain(
      campus.landmarks.priceFountain,
      campus.landmarks.priceCenter,
      terrain,
    );
    this.buildLibraryWalkProps(terrain);
    this.buildEpsteinAmphitheater(terrain);
    this.buildTrolleys(trolleyRoutes, campus.landmarks.trolleyStation, terrain);
    this.buildCoastalLandmarks(terrain);
  }

  private buildGeiselLibrary(terrain: TerrainSystem, buildings: BuildingSystem): void {
    // Sit Geisel's Forum Plaza flush with Library Walk (~3.85m above terrain origin)
    const forumY = Math.max(terrain.getGroundHeight(0, 60), 3.85);
    const geisel = new THREE.Group();
    geisel.position.set(0, forumY, 0);

    const concreteMat = new THREE.MeshLambertMaterial({ color: '#c8c1b6' });
    const darkConcreteMat = new THREE.MeshLambertMaterial({ color: '#979084' });
    const soffitMat = new THREE.MeshLambertMaterial({ color: '#58544d' });
    const mullionMat = new THREE.MeshLambertMaterial({ color: '#242b33' });

    // 1. Sub-plaza Floors 1 & 2 brutalist concrete podium descending into the north canyon
    const podium = new THREE.Mesh(new THREE.BoxGeometry(84, 10.4, 64), darkConcreteMat);
    podium.position.set(0, -5.2, 0);
    podium.receiveShadow = true;
    podium.castShadow = true;
    geisel.add(podium);

    // Forum Plaza surface slab (60m x 60m)
    const forumDeck = new THREE.Mesh(new THREE.BoxGeometry(60, 0.7, 60), concreteMat);
    forumDeck.position.set(0, -0.35, 0);
    forumDeck.receiveShadow = true;
    geisel.add(forumDeck);

    // Raised concrete pyramidal skylights flanking the Forum (iconic Pereira skylight pods)
    const skylightGeo = new THREE.CylinderGeometry(2.6, 5.2, 2.2, 4);
    for (const [sx, sz] of [
      [-23, 18],
      [23, 18],
      [-23, -18],
      [23, -18],
    ]) {
      const pod = new THREE.Mesh(skylightGeo, darkConcreteMat);
      pod.position.set(sx, 1.0, sz);
      pod.rotation.y = Math.PI / 4;
      pod.castShadow = true;
      pod.receiveShadow = true;
      geisel.add(pod);
    }

    // Register walkable Forum deck + grand south entrance stairs ramp toward Library Walk (+Z)
    terrain.addWalkableDeck(-30, 30, -30, 30, forumY);
    const walkStartY = terrain.getGroundHeight(0, 44);
    terrain.addWalkableRamp(-15, 15, 30, forumY, 44, walkStartY);

    const stairCount = 10;
    for (let s = 0; s < stairCount; s++) {
      const t = s / (stairCount - 1);
      const sy = THREE.MathUtils.lerp(forumY - 0.15, walkStartY + 0.05, t) - forumY;
      const sz = 30.6 + t * 13.0;
      const step = new THREE.Mesh(new THREE.BoxGeometry(30 + s * 0.4, 0.5, 1.7), concreteMat);
      step.position.set(0, sy, sz);
      step.receiveShadow = true;
      geisel.add(step);
    }

    // 2. Central structural core & Gunnar Birkerts 1993 South Glass Entrance Pavilion
    const core = new THREE.Mesh(new THREE.BoxGeometry(16, 14, 16), darkConcreteMat);
    core.position.set(0, 7, 0);
    core.castShadow = true;
    core.receiveShadow = true;
    geisel.add(core);

    const entrancePavilion = new THREE.Mesh(new THREE.BoxGeometry(19, 6.2, 13), this.geiselGlassMat);
    entrancePavilion.position.set(0, 3.1, 14.5);
    entrancePavilion.castShadow = true;
    geisel.add(entrancePavilion);

    const portalCanopy = new THREE.Mesh(new THREE.BoxGeometry(21, 0.9, 5.2), concreteMat);
    portalCanopy.position.set(0, 5.9, 21.5);
    portalCanopy.castShadow = true;
    geisel.add(portalCanopy);

    // Collide only with the core & entrance interior so players walk onto Forum and under the piers
    buildings.addColliderPoly(
      [
        [-9.2, -9.2],
        [9.2, -9.2],
        [9.2, 20.5],
        [-9.2, 20.5],
      ],
      forumY + 14,
    );

    // 3. Signature 4 pairs of flared 45-degree brutalist concrete bents (8 monumental piers)
    const makePier = (
      x0: number,
      y0: number,
      z0: number,
      x1: number,
      y1: number,
      z1: number,
      w: number,
      d: number,
    ) => {
      const start = new THREE.Vector3(x0, y0, z0);
      const end = new THREE.Vector3(x1, y1, z1);
      const len = start.distanceTo(end);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), concreteMat);
      mesh.position.copy(start).lerp(end, 0.5);
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        end.clone().sub(start).normalize(),
      );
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
        const lat = side * 8.4;
        // Inner base on Forum -> flares outward at ~45° to Floor 6 outer perimeter (30.5m)
        const x0 = dx * 11.0 + px * lat;
        const z0 = dz * 11.0 + pz * lat;
        const x1 = dx * 30.5 + px * lat;
        const z1 = dz * 30.5 + pz * lat;
        geisel.add(makePier(x0, 0.2, z0, x1, 17.6, z1, 2.3, 3.0));

        // Vertical outer post-tensioned structural fin rising beside Floors 5–8
        const fx = dx * 29.8 + px * lat;
        const fz = dz * 29.8 + pz * lat;
        geisel.add(makePier(fx, 13.0, fz, dx * 22.0 + px * lat, 30.2, dz * 22.0 + pz * lat, 1.5, 1.9));
      }

      // Horizontal concrete transfer tie beam connecting each pair of bents
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(dx === 0 ? 22 : 2.6, 1.8, dz === 0 ? 22 : 2.6),
        concreteMat,
      );
      beam.position.set(dx * 21.5, 10.6, dz * 21.5);
      beam.castShadow = true;
      geisel.add(beam);
    }

    // 4. True 1:1 64m (210 ft) inverted ziggurat glass & concrete tower (Floors 4–8 + crown)
    const tiers = [
      { y: 9.0, h: 3.9, size: 38, chamfer: 6.5 }, // Floor 4
      { y: 13.1, h: 4.1, size: 51, chamfer: 8.5 }, // Floor 5
      { y: 17.4, h: 4.5, size: 64, chamfer: 10.5 }, // Floor 6 (iconic 64m widest cantilever!)
      { y: 22.1, h: 4.1, size: 51, chamfer: 8.5 }, // Floor 7
      { y: 26.4, h: 3.8, size: 38, chamfer: 6.5 }, // Floor 8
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

      // Deep dark soffit shadow recess under each cantilevered floor
      const soffitGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.45, bevelEnabled: false });
      soffitGeo.rotateX(-Math.PI / 2);
      const soffit = new THREE.Mesh(soffitGeo, soffitMat);
      soffit.position.y = t.y - 0.5;
      geisel.add(soffit);

      // Architectural concrete floor slab & overhang fascia
      const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.78, bevelEnabled: false });
      slabGeo.rotateX(-Math.PI / 2);
      const slab = new THREE.Mesh(slabGeo, concreteMat);
      slab.position.y = t.y - 0.15;
      slab.castShadow = true;
      slab.receiveShadow = true;
      geisel.add(slab);

      // Recessed octagonal curtain-wall glass story
      const glassGeo = new THREE.ExtrudeGeometry(shape, { depth: t.h - 0.85, bevelEnabled: false });
      glassGeo.rotateX(-Math.PI / 2);
      glassGeo.scale(0.955, 1, 0.955);
      const gPos = glassGeo.attributes.position;
      const gUv = glassGeo.attributes.uv;
      for (let i = 0; i < gPos.count; i++) {
        gUv.setXY(i, (gPos.getX(i) + gPos.getZ(i)) / 14, gPos.getY(i) / (t.h - 0.85));
      }
      const glass = new THREE.Mesh(glassGeo, this.geiselGlassMat);
      glass.position.y = t.y + 0.55;
      glass.castShadow = true;
      geisel.add(glass);

      // Upper concrete cornice cap
      const cap = new THREE.Mesh(slabGeo.clone(), concreteMat);
      cap.position.y = t.y + t.h - 0.5;
      cap.castShadow = true;
      geisel.add(cap);

      // Vertical steel mullions around all 4 main faces
      const mulSpan = [-0.52, -0.26, 0, 0.26, 0.52];
      for (const frac of mulSpan) {
        for (const s of [-1, 1]) {
          const mulZ = new THREE.Mesh(new THREE.BoxGeometry(0.28, t.h - 0.4, 0.34), mullionMat);
          mulZ.position.set(half * frac, t.y + t.h * 0.52, s * half * 0.96);
          geisel.add(mulZ);

          const mulX = new THREE.Mesh(new THREE.BoxGeometry(0.34, t.h - 0.4, 0.28), mullionMat);
          mulX.position.set(s * half * 0.96, t.y + t.h * 0.52, half * frac);
          geisel.add(mulX);
        }
      }
    }

    // Rooftop mechanical crown
    const crown = new THREE.Mesh(new THREE.BoxGeometry(20, 2.8, 20), darkConcreteMat);
    crown.position.y = 31.4;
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
    const vineMat = new THREE.MeshLambertMaterial({ color: '#426e3a' });

    // Circular lawn plinth curb
    const baseCurb = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.7, 0.4, 18),
      new THREE.MeshLambertMaterial({ color: '#b5aa98' }),
    );
    baseCurb.position.y = 0.2;
    baseCurb.receiveShadow = true;
    g.add(baseCurb);

    // Iconic 15-foot concrete arch
    const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.0, 5.4, 10), archMat);
    leftLeg.position.set(-2.3, 2.7, 0);
    leftLeg.rotation.z = -0.14;
    leftLeg.castShadow = true;

    const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.0, 5.4, 10), archMat);
    rightLeg.position.set(2.3, 2.7, 0);
    rightLeg.rotation.z = 0.14;
    rightLeg.castShadow = true;

    const topArch = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.68, 8, 18, Math.PI), archMat);
    topArch.position.set(0, 4.9, 0);
    topArch.castShadow = true;

    const vineBand = new THREE.Mesh(new THREE.TorusGeometry(2.06, 0.24, 6, 16, Math.PI * 0.85), vineMat);
    vineBand.position.set(0, 4.95, 0);
    g.add(leftLeg, rightLeg, topArch, vineBand);

    // Niki de Saint Phalle's 29-foot (8.8m) colorful Sun God Bird
    const bird = new THREE.Group();
    bird.position.set(0, 7.6, 0);

    const yellow = new THREE.MeshLambertMaterial({ color: '#f5c41f' });
    const red = new THREE.MeshLambertMaterial({ color: '#d83a2e' });
    const blue = new THREE.MeshLambertMaterial({ color: '#1b66b3' });
    const turquoise = new THREE.MeshLambertMaterial({ color: '#1ca69e' });
    const white = new THREE.MeshLambertMaterial({ color: '#f4efe6' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 12), yellow);
    body.scale.set(1.0, 1.38, 0.88);
    body.castShadow = true;

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.76, 10, 10), red);
    chest.position.set(0, 0.15, 0.45);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 12), turquoise);
    head.position.set(0, 1.45, 0.15);
    head.castShadow = true;

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.96, 8), yellow);
    beak.rotation.x = Math.PI * 0.48;
    beak.position.set(0, 1.42, 0.84);

    // Sculpted layered feathered wings
    for (const s of [-1, 1]) {
      const wingMain = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 0.36), blue);
      wingMain.position.set(s * 1.65, 0.45, -0.05);
      wingMain.rotation.z = s * 0.26;
      wingMain.castShadow = true;

      const wingTip = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.72, 0.32), red);
      wingTip.position.set(s * 3.05, 0.9, -0.05);
      wingTip.rotation.z = s * 0.44;
      wingTip.castShadow = true;

      const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.36, 0.4), white);
      wingStripe.position.set(s * 1.65, 0.36, -0.04);
      wingStripe.rotation.z = s * 0.26;

      bird.add(wingMain, wingTip, wingStripe);
    }

    for (let i = -3; i <= 3; i++) {
      const ray = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 1.0, 5),
        i % 2 === 0 ? yellow : red,
      );
      ray.position.set(i * 0.2, 2.15 - Math.abs(i) * 0.08, 0.1);
      ray.rotation.z = -i * 0.22;
      bird.add(ray);
    }

    bird.add(body, chest, head, beak);
    g.add(bird);
    this.group.add(g);
  }

  private buildFallenStar(
    pos: [number, number],
    jacobsPos: [number, number],
    terrain: TerrainSystem,
    buildings: BuildingSystem,
  ): void {
    const [fx, fz] = pos;
    const [jx, jz] = jacobsPos;
    // Query exact built roof elevation of Jacobs Hall so Fallen Star sits cleanly atop the 7th floor!
    const roofY = buildings.getBuildingTopY('jacobs hall') ?? terrain.getGroundHeight(jx, jz) + 27.5;

    const g = new THREE.Group();
    g.position.set(fx, roofY, fz);

    // Rooftop garden planter deck + pergola frame
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(12, 0.65, 9.5),
      new THREE.MeshLambertMaterial({ color: '#5f7e46' }),
    );
    deck.position.set(2.2, 0.32, -2.5);
    g.add(deck);

    // Tilted Do Ho Suh powder-blue cottage cantilevered off the SW corner of Jacobs Hall
    const cottage = new THREE.Group();
    cottage.position.set(-1.5, 2.25, 1.6);
    cottage.rotation.set(0.18, 0.55, 0.16);

    const sidingMat = new THREE.MeshLambertMaterial({ color: '#9fc5e2' });
    const roofMat = new THREE.MeshLambertMaterial({ color: '#45515e' });
    const trimMat = new THREE.MeshLambertMaterial({ color: '#f3efe6' });
    const brickMat = new THREE.MeshLambertMaterial({ color: '#9e4f3f' });

    const houseBody = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.7, 4.5), sidingMat);
    houseBody.castShadow = true;
    cottage.add(houseBody);

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-3.2, 0);
    roofShape.lineTo(0, 2.3);
    roofShape.lineTo(3.2, 0);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 4.9, bevelEnabled: false });
    roofGeo.translate(0, 1.85, -2.45);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.castShadow = true;
    cottage.add(roof);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.8, 0.65), brickMat);
    chimney.position.set(1.4, 3.2, -1.0);
    cottage.add(chimney);

    for (const wx of [-1.45, 1.45]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.3, 4.62), this.fallenStarWindowMat);
      win.position.set(wx, 0.2, 0);
      cottage.add(win);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.1, 4.64), trimMat);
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

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 7.6, 8), silverLead);
    trunk.position.y = 3.8;
    trunk.castShadow = true;
    g.add(trunk);

    const branches = [
      { rx: 0.5, rz: 0.6, y: 6.5, len: 3.4 },
      { rx: -0.4, rz: -0.5, y: 7.1, len: 3.8 },
      { rx: 0.4, rz: -0.4, y: 7.4, len: 3.0 },
      { rx: -0.5, rz: 0.3, y: 6.8, len: 3.2 },
    ];
    for (const b of branches) {
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, b.len, 6), silverLead);
      limb.position.set(
        Math.sin(b.rz) * b.len * 0.45,
        b.y + b.len * 0.35,
        Math.sin(b.rx) * b.len * 0.45,
      );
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

  private buildPriceCenterFountain(
    pos: [number, number],
    _priceCenterPos: [number, number],
    terrain: TerrainSystem,
  ): THREE.Mesh {
    const [x, z] = pos;
    const y = terrain.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const rimMat = new THREE.MeshLambertMaterial({ color: '#c4b7a3' });
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#267d9e',
      roughness: 0.16,
      metalness: 0.22,
    });

    // Stepped terraced Price Center concrete & water fountain
    const lowerBasin = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.65, 8.6), rimMat);
    lowerBasin.position.y = 0.32;
    lowerBasin.receiveShadow = true;

    const lowerWater = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.68, 7.6), waterMat);
    lowerWater.position.y = 0.34;

    const upperTier = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.15, 4.4), rimMat);
    upperTier.position.set(1.2, 0.85, 0);
    upperTier.castShadow = true;

    const upperWater = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.2, 3.6), waterMat);
    upperWater.position.set(1.2, 0.87, 0);

    const jet = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 2.5, 8),
      new THREE.MeshStandardMaterial({ color: '#c3ecfa', transparent: true, opacity: 0.78 }),
    );
    jet.position.set(1.2, 2.2, 0);

    g.add(lowerBasin, lowerWater, upperTier, upperWater, jet);
    this.group.add(g);

    // Bronze King Triton Statue in Price Center Plaza (~[57, 149])
    const kx = 54;
    const kz = 148;
    const ky = terrain.getGroundHeight(kx, kz);
    const king = new THREE.Group();
    king.position.set(kx, ky, kz);
    king.rotation.y = -0.7;
    const plinthMat = new THREE.MeshLambertMaterial({ color: '#b8ae9e' });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#3f5249',
      metalness: 0.68,
      roughness: 0.38,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 1.3, 8), plinthMat);
    plinth.position.y = 0.65;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.7, 8), bronzeMat);
    torso.position.y = 2.15;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), bronzeMat);
    head.position.y = 3.2;
    const tridentStaff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.1, 6), bronzeMat);
    tridentStaff.position.set(0.42, 2.55, 0.1);
    king.add(plinth, torso, head, tridentStaff);
    this.group.add(king);

    // Outdoor Price Center courtyard café umbrella tables
    const umbrellaColors = ['#00629b', '#ffcd00', '#c8553d', '#2b7a78'];
    const tableMat = new THREE.MeshLambertMaterial({ color: '#ece6da' });
    const poleMat = new THREE.MeshLambertMaterial({ color: '#384048' });
    [
      [42, 152],
      [48, 160],
      [62, 158],
      [66, 144],
    ].forEach(([tx, tz], i) => {
      const ty = terrain.getGroundHeight(tx, tz);
      const tGrp = new THREE.Group();
      tGrp.position.set(tx, ty, tz);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 10), tableMat);
      top.position.y = 0.78;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), poleMat);
      pole.position.y = 1.2;
      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(1.55, 0.65, 8),
        new THREE.MeshLambertMaterial({ color: umbrellaColors[i % umbrellaColors.length] }),
      );
      shade.position.y = 2.45;
      shade.castShadow = true;
      tGrp.add(top, pole, shade);
      this.group.add(tGrp);
    });

    return jet;
  }

  private buildLibraryWalkProps(terrain: TerrainSystem): void {
    // Student-org tabling canopies cleanly flanking Library Walk centerline (x ~ 1.8)
    const canopyColors = ['#00629b', '#ffcd00', '#d95d39', '#3b9a8e', '#7454a3', '#e07a5f'];
    const legMat = new THREE.MeshLambertMaterial({ color: '#d7dce0' });
    const tableMat = new THREE.MeshLambertMaterial({ color: '#f2ede4' });

    const canopySpots: [number, number, number][] = [
      [-6.5, 102, 0.03],
      [-6.5, 124, -0.02],
      [-6.5, 148, 0.04],
      [-6.5, 226, 0.02],
      [10.2, 232, -0.04],
      [-6.5, 256, 0.03],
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

    // Architectural lamp posts with UCSD Blue & Gold vertical street banners along Library Walk
    const poleMat = new THREE.MeshLambertMaterial({ color: '#2b343e' });
    const blueBannerMat = new THREE.MeshLambertMaterial({ color: '#00629b', side: THREE.DoubleSide });
    const goldBannerMat = new THREE.MeshLambertMaterial({ color: '#ffcd00', side: THREE.DoubleSide });
    const benchConcrete = new THREE.MeshLambertMaterial({ color: '#c4b8a6' });

    const lampCoords: [number, number, boolean][] = [
      [-16, 36, true],
      [16, 36, true],
      [-8, 66, true],
      [10, 66, true],
      [-7.5, 108, true],
      [9.5, 108, true],
      [-7.5, 168, true],
      [8.5, 168, false],
      [-7.5, 232, true],
      [10.5, 232, true],
      [-7.5, 298, true],
      [10.5, 298, true],
      [34, 155, false],
      [-45, 120, false],
    ];

    lampCoords.forEach(([lx, lz, hasBanner], idx) => {
      const ly = terrain.getSurfaceHeight(lx, lz);
      const lamp = new THREE.Group();
      lamp.position.set(lx, ly, lz);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 5.2, 6), poleMat);
      pole.position.y = 2.6;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), this.lampBulbMat);
      head.position.y = 5.3;
      lamp.add(pole, head);

      if (hasBanner) {
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(0.65, 1.75),
          idx % 2 === 0 ? blueBannerMat : goldBannerMat,
        );
        banner.position.set(lx < 0 ? 0.45 : -0.45, 3.65, 0);
        lamp.add(banner);
      }
      this.group.add(lamp);
    });

    // Concrete Library Walk benches
    for (const bz of [76, 134, 210, 275]) {
      const bx = -7.2;
      const by = terrain.getGroundHeight(bx, bz);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.52, 3.6), benchConcrete);
      bench.position.set(bx, by + 0.26, bz);
      bench.castShadow = true;
      bench.receiveShadow = true;
      this.group.add(bench);
    }
  }

  private buildEpsteinAmphitheater(terrain: TerrainSystem): void {
    // Open-air Epstein Family Amphitheater at (424.8, 207.7) replacing OSM's flat 18m box!
    const ax = 424.8;
    const az = 207.7;
    const ay = terrain.getGroundHeight(ax, az);

    const g = new THREE.Group();
    g.position.set(ax, ay, az);
    g.rotation.y = -0.35;

    const concreteMat = new THREE.MeshLambertMaterial({ color: '#c4b8a6' });
    const stageDeckMat = new THREE.MeshLambertMaterial({ color: '#6b5340' });
    const timberMat = new THREE.MeshLambertMaterial({ color: '#9c6e46' });
    const steelMat = new THREE.MeshLambertMaterial({ color: '#2b333d' });
    const lawnMat = new THREE.MeshLambertMaterial({ color: '#5c8a4b' });

    // Raised performance stage & curved timber acoustic shell canopy
    const stage = new THREE.Mesh(new THREE.BoxGeometry(28, 1.8, 16), stageDeckMat);
    stage.position.set(0, 0.9, -18);
    stage.receiveShadow = true;
    stage.castShadow = true;
    g.add(stage);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(26, 7.5, 1.4), concreteMat);
    backWall.position.set(0, 4.4, -25.5);
    backWall.castShadow = true;
    g.add(backWall);

    // Sweeping angled wood canopy shell
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(30, 0.9, 18), timberMat);
    canopy.position.set(0, 9.8, -17.5);
    canopy.rotation.x = -0.14;
    canopy.castShadow = true;
    g.add(canopy);

    for (const sx of [-12, 12]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 9.6, 8), steelMat);
      col.position.set(sx, 4.8, -22);
      col.castShadow = true;
      g.add(col);
    }

    // Tiered semicircular seating lawn arcs
    for (let tier = 0; tier < 5; tier++) {
      const r = 18 + tier * 6.5;
      const h = 0.7 + tier * 0.75;
      const arc = new THREE.Mesh(
        new THREE.CylinderGeometry(r + 5.5, r + 6.0, h, 24, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
        tier % 2 === 0 ? lawnMat : concreteMat,
      );
      arc.position.set(0, h * 0.5, -14);
      arc.receiveShadow = true;
      g.add(arc);
    }

    this.group.add(g);
  }

  private buildTrolleys(
    routes: [number, number][][],
    stationPos: [number, number],
    terrain: TerrainSystem,
  ): void {
    // Central Campus Blue Line Station platform & sleek canopy
    const [stX, stZ] = stationPos;
    const stY = terrain.getGroundHeight(stX, stZ);
    const station = new THREE.Group();
    station.position.set(stX, stY, stZ);
    const platMat = new THREE.MeshLambertMaterial({ color: '#b5b8bc' });
    const canopyMat = new THREE.MeshLambertMaterial({ color: '#00629b' });
    const steelMat = new THREE.MeshLambertMaterial({ color: '#2b343e' });

    const plat = new THREE.Mesh(new THREE.BoxGeometry(10, 1.5, 48), platMat);
    plat.position.y = 0.75;
    plat.receiveShadow = true;
    station.add(plat);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.35, 40), canopyMat);
    roof.position.y = 5.2;
    roof.castShadow = true;
    station.add(roof);

    for (const pz of [-16, 0, 16]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 4.6, 8), steelMat);
      pillar.position.set(0, 2.8, pz);
      station.add(pillar);
    }
    this.group.add(station);

    const sorted = [...routes].sort((a, b) => b.length - a.length);
    if (!sorted.length) return;

    const raw = sorted[0];
    const pts = raw.map(([x, z]) => new THREE.Vector3(x, terrain.getGroundHeight(x, z) + 1.8, z));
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

  private buildCoastalLandmarks(terrain: TerrainSystem): void {
    // Ellen Browning Scripps Memorial Pier off the SW La Jolla shoreline
    const seaY = -terrain.data.originElev + 0.6;
    const pier = new THREE.Group();
    const pierZ = 1180;
    const startX = -1410;
    const endX = -1730;
    const len = Math.abs(endX - startX);
    const midX = (startX + endX) * 0.5;

    const concreteMat = new THREE.MeshLambertMaterial({ color: '#cfc7b9' });
    const pilingMat = new THREE.MeshLambertMaterial({ color: '#8e887d' });
    const shedMat = new THREE.MeshLambertMaterial({ color: '#e6dfd3' });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.8, 7.2), concreteMat);
    deck.position.set(midX, seaY + 5.2, pierZ);
    deck.receiveShadow = true;
    deck.castShadow = true;
    pier.add(deck);

    for (let px = startX; px >= endX; px -= 18) {
      for (const pzOff of [-2.8, 2.8]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 7.5, 6), pilingMat);
        piling.position.set(px, seaY + 2.0, pierZ + pzOff);
        pier.add(piling);
      }
    }

    const endLab = new THREE.Mesh(new THREE.BoxGeometry(14, 4.2, 8.5), shedMat);
    endLab.position.set(endX + 10, seaY + 7.6, pierZ);
    endLab.castShadow = true;
    pier.add(endLab);

    this.group.add(pier);
  }

  update(timeSec: number, nightFactor: number): void {
    this.geiselGlassMat.emissiveIntensity = 0.08 + nightFactor * 1.15;
    this.fallenStarWindowMat.emissiveIntensity = 0.15 + nightFactor * 1.1;
    this.lampBulbMat.emissiveIntensity = 0.1 + nightFactor * 1.6;

    this.fountainJet.scale.y = 0.9 + Math.sin(timeSec * 6.5) * 0.14;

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
