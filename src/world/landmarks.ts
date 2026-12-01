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
  readonly fountainWaterMat: THREE.MeshStandardMaterial;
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
      bumpMap: textures.geiselGlass.bumpMap,
      bumpScale: 0.08,
      roughnessMap: textures.geiselGlass.roughnessMap,
      emissiveMap: textures.geiselGlass.emissiveMap,
      emissive: new THREE.Color('#ffd38a'),
      emissiveIntensity: 0.06,
      roughness: 0.28,
      metalness: 0.36,
    });

    this.fallenStarWindowMat = new THREE.MeshStandardMaterial({
      color: '#ffebc2',
      emissive: new THREE.Color('#ffbe5c'),
      emissiveIntensity: 0.28,
      roughness: 0.25,
    });

    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#fff8e3',
      emissive: new THREE.Color('#ffd07f'),
      emissiveIntensity: 0.15,
      roughness: 0.18,
    });

    this.fountainWaterMat = new THREE.MeshStandardMaterial({
      color: '#2e8da3',
      roughness: 0.14,
      metalness: 0.22,
    });

    this.buildGeiselLibrary(terrain, buildings, textures);
    this.buildSunGod(campus.landmarks.sunGod, terrain);
    this.buildFallenStar(campus.landmarks.fallenStar, campus.landmarks.jacobsHall, terrain, buildings);
    this.buildBear(campus.landmarks.bear, terrain);
    this.buildSnakePath(campus.snakePath, terrain, textures);
    this.buildSilentTree(campus.landmarks.silentTree, terrain);
    this.buildVioletVForms(campus.landmarks.violetV, terrain);
    this.buildGeiselMemorial(campus.landmarks.geiselMemorial, terrain);
    this.buildPriceCenterFountain(terrain);
    this.buildLibraryWalkProps(terrain);
    this.buildEpsteinAmphitheater(terrain);
    this.buildTrolleys(trolleyRoutes, campus.landmarks.trolleyStation, terrain);
    this.buildCoastalLandmarks(terrain);
  }

  private buildGeiselLibrary(
    terrain: TerrainSystem,
    buildings: BuildingSystem,
    textures: ProceduralTextures,
  ): void {
    const approachEndZ = 56;
    const approachEndY = terrain.getGroundHeight(0, approachEndZ);
    const entryY = approachEndY + 0.55;
    const forumY = entryY + 2.2;
    const geisel = new THREE.Group();
    geisel.position.set(0, forumY, 0);

    const concreteTex = textures.geiselConcrete.map.clone();
    concreteTex.repeat.set(3, 3);
    concreteTex.needsUpdate = true;
    const concreteBump = textures.geiselConcrete.bumpMap.clone();
    concreteBump.repeat.set(3, 3);
    concreteBump.needsUpdate = true;

    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#e2dcd0',
      map: concreteTex,
      bumpMap: concreteBump,
      bumpScale: 0.08,
      roughness: 0.88,
      metalness: 0.02,
    });
    const darkConcreteMat = new THREE.MeshStandardMaterial({
      color: '#c2bab0',
      map: concreteTex,
      bumpMap: concreteBump,
      bumpScale: 0.1,
      roughness: 0.9,
      metalness: 0.02,
    });
    const soffitMat = new THREE.MeshStandardMaterial({
      color: '#6b675f',
      roughness: 0.95,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#342e29',
      roughness: 0.42,
      metalness: 0.55,
    });
    const skylightGlassMat = new THREE.MeshStandardMaterial({
      color: '#5c8aa8',
      roughness: 0.15,
      metalness: 0.42,
    });

    // 1. Sub-plaza Floors 1 & 2 brutalist concrete podium grounded seamlessly into the hillside
    const podium = new THREE.Mesh(new THREE.BoxGeometry(78, 12.0, 68), darkConcreteMat);
    podium.position.set(0, entryY - forumY - 6.0, -2);
    podium.receiveShadow = true;
    podium.castShadow = true;
    geisel.add(podium);

    // 2. Clean walkable Forum terrace decks & recessed entrance court
    for (const [minX, maxX, minZ, maxZ, y] of [
      [-32, 32, -32, 14, forumY],
      [-32, -6.5, 14, 30, forumY],
      [6.5, 32, 14, 30, forumY],
      [-6.5, 6.5, 14, 30, entryY],
    ]) {
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(maxX - minX, 0.8, maxZ - minZ),
        concreteMat,
      );
      deck.position.set((minX + maxX) / 2, y - forumY - 0.4, (minZ + maxZ) / 2);
      deck.receiveShadow = true;
      deck.castShadow = true;
      geisel.add(deck);
      terrain.addWalkableDeck(minX, maxX, minZ, maxZ, y);
    }

    // Perimeter low architectural concrete parapet benches framing the Forum
    const railH = 0.72;
    for (const [rx, rz, rw, rd] of [
      [0, -31.6, 64, 0.7],
      [-31.6, -1, 0.7, 62],
      [31.6, -1, 0.7, 62],
      [-19.5, 29.6, 25, 0.7],
      [19.5, 29.6, 25, 0.7],
    ]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(rw, railH, rd), concreteMat);
      wall.position.set(rx, railH * 0.5, rz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      geisel.add(wall);
    }

    // 3. Iconic William Pereira pyramidal concrete skylight pods with glazed apexes
    const skylightBaseGeo = new THREE.CylinderGeometry(2.4, 5.1, 1.9, 4);
    const skylightCapGeo = new THREE.CylinderGeometry(0.15, 2.35, 0.85, 4);
    for (const [sx, sz] of [
      [-23, 19],
      [23, 19],
      [-23, -19],
      [23, -19],
    ]) {
      const pod = new THREE.Mesh(skylightBaseGeo, darkConcreteMat);
      pod.position.set(sx, 0.95, sz);
      pod.rotation.y = Math.PI / 4;
      pod.castShadow = true;
      pod.receiveShadow = true;
      geisel.add(pod);

      const cap = new THREE.Mesh(skylightCapGeo, skylightGlassMat);
      cap.position.set(sx, 2.3, sz);
      cap.rotation.y = Math.PI / 4;
      geisel.add(cap);
    }

    // 4. Smooth grand south approach connecting Library Walk flush to Floor 2 entrance
    const approachStartZ = 30;
    const approachWidth = 13.0;
    terrain.addWalkableRamp(-6.5, 6.5, approachStartZ, entryY, approachEndZ, approachEndY);

    const run = approachEndZ - approachStartZ;
    const rise = entryY - approachEndY;
    const approachLength = Math.hypot(run, rise);
    const approachGrade = Math.atan2(rise, run);
    const approach = new THREE.Group();
    approach.position.set(0, entryY - forumY - rise / 2, (approachStartZ + approachEndZ) / 2);
    approach.rotation.x = approachGrade;

    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(approachWidth, 1.2, approachLength + 1.0),
      concreteMat,
    );
    slab.position.y = -0.6;
    slab.receiveShadow = true;
    slab.castShadow = true;
    approach.add(slab);

    // Sleek flanking concrete planter cheek-walls along the south promenade approach
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#568044', roughness: 0.92 });
    for (const side of [-1, 1]) {
      const stairOpening = 7.5;
      const wallLen = approachLength - stairOpening;
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, wallLen), darkConcreteMat);
      cheek.position.set(side * (approachWidth / 2 + 0.45), 0.08, stairOpening / 2);
      cheek.castShadow = true;
      cheek.receiveShadow = true;
      approach.add(cheek);

      // Multi-lobe coastal shrubs nestled cleanly inside each planter wall
      for (let k = 0; k < 3; k++) {
        const bz = stairOpening / 2 - wallLen * 0.3 + k * (wallLen * 0.3);
        const bx = side * (approachWidth / 2 + 0.45);
        for (const [ox, oz, rad] of [
          [0, 0, 0.56],
          [0.24, 0.38, 0.42],
          [-0.2, -0.35, 0.4],
        ]) {
          const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), shrubMat);
          bush.scale.set(1.15, 0.72, 1.25);
          bush.position.set(bx + ox, 0.74, bz + oz);
          bush.castShadow = true;
          approach.add(bush);
        }
      }
    }
    geisel.add(approach);

    // Grand flanking stairs connecting south approach up onto the 3rd-floor Forum terrace
    for (const side of [-1, 1]) {
      const cx = side * 8.6;
      const stepEndY = entryY - (rise * 7.5) / run;
      terrain.addWalkableRamp(cx - 2.2, cx + 2.2, 30, forumY, 37.5, stepEndY);
      const steps = 14;
      for (let step = 0; step < steps; step++) {
        const stepY = THREE.MathUtils.lerp(forumY, stepEndY, (step + 0.5) / steps);
        const tread = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.36, 7.5 / steps + 0.04), concreteMat);
        tread.position.set(cx, stepY - forumY - 0.18, 30 + (7.5 * (step + 0.5)) / steps);
        tread.receiveShadow = true;
        tread.castShadow = true;
        geisel.add(tread);
      }
    }

    // 5. Central concrete elevator/stair structural core & Floor 2 John Baldessari Entrance
    const core = new THREE.Mesh(new THREE.BoxGeometry(16.5, 13.8, 16.5), darkConcreteMat);
    core.position.set(0, 6.8, 0);
    core.castShadow = true;
    core.receiveShadow = true;
    geisel.add(core);

    const entrancePavilion = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 4.6, 12.0),
      this.geiselGlassMat,
    );
    entrancePavilion.position.set(0, entryY - forumY + 2.3, 15.2);
    entrancePavilion.castShadow = true;
    geisel.add(entrancePavilion);

    // Bold cantilevered precast entrance canopy
    const portalCanopy = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.55, 5.2), concreteMat);
    portalCanopy.position.set(0, entryY - forumY + 4.65, 20.6);
    portalCanopy.castShadow = true;
    portalCanopy.receiveShadow = true;
    geisel.add(portalCanopy);

    // John Baldessari's iconic READ / WRITE / THINK / DREAM colored glass entrance portal
    const baldessariColors = ['#1868a8', '#c93b36', '#e6b830', '#23825c'];
    const portalFrame = new THREE.Mesh(new THREE.BoxGeometry(10.6, 4.1, 0.28), bronzeMat);
    portalFrame.position.set(0, entryY - forumY + 2.05, 21.3);
    geisel.add(portalFrame);

    baldessariColors.forEach((color, idx) => {
      const panelMat = new THREE.MeshStandardMaterial({
        color,
        emissive: new THREE.Color(color),
        emissiveIntensity: 0.14,
        roughness: 0.18,
        metalness: 0.25,
      });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.35, 3.7, 0.34), panelMat);
      panel.position.set((idx - 1.5) * 2.52, entryY - forumY + 1.95, 21.32);
      geisel.add(panel);
    });

    // Collide only with the core & entrance interior so players walk onto Forum and under the piers
    buildings.addColliderPoly(
      [
        [-8.3, -8.3],
        [8.3, -8.3],
        [8.3, 10],
        [6.1, 10],
        [6.1, 21.5],
        [-6.1, 21.5],
        [-6.1, 10],
        [-8.3, 10],
      ],
      forumY + 14,
    );

    // 6. Signature 8 Monumental Flared 45-Degree Brutalist Bents (sculpted tapered piers + outer ribs)
    const makeFlaredBent = (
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
      const dir = end.clone().sub(start);
      const len = dir.length();
      const quat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        dir.clone().normalize(),
      );

      const bentGrp = new THREE.Group();
      bentGrp.position.copy(start).lerp(end, 0.5);
      bentGrp.quaternion.copy(quat);

      // Main monumental inclined shaft
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), concreteMat);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      bentGrp.add(shaft);

      // Architectural recessed concrete flute rib along outer spine
      const rib = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, len * 0.96, d * 1.18), darkConcreteMat);
      rib.castShadow = true;
      bentGrp.add(rib);

      return bentGrp;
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
        const lat = side * 8.6;
        const x0 = dx * 10.6 + px * lat;
        const z0 = dz * 10.6 + pz * lat;
        const x1 = dx * 31.2 + px * lat;
        const z1 = dz * 31.2 + pz * lat;
        geisel.add(makeFlaredBent(x0, -0.2, z0, x1, 17.5, z1, 2.35, 3.25));

        // Base concrete plinth shoe anchoring each bent into the Forum
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.3, 4.0), darkConcreteMat);
        plinth.position.set(x0, 0.55, z0);
        plinth.rotation.y = Math.atan2(dx, dz);
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        geisel.add(plinth);
      }

      // Massive horizontal precast concrete tie-beam spanning between each pair of bents
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(dx === 0 ? 22.8 : 2.8, 2.0, dz === 0 ? 22.8 : 2.8),
        concreteMat,
      );
      beam.position.set(dx * 21.8, 10.6, dz * 21.8);
      beam.castShadow = true;
      beam.receiveShadow = true;
      geisel.add(beam);
    }

    // 7. Stepped Cruciform/Notched Cantilevered Tower (Floors 4 through 8)
    const tiers = [
      { y: 9.0, h: 4.0, size: 38, chamfer: 6.5 }, // Floor 4
      { y: 13.2, h: 4.2, size: 51, chamfer: 8.5 }, // Floor 5
      { y: 17.6, h: 4.6, size: 64, chamfer: 10.5 }, // Floor 6 (signature widest 64m cantilever!)
      { y: 22.4, h: 4.2, size: 51, chamfer: 8.5 }, // Floor 7
      { y: 26.8, h: 3.9, size: 38, chamfer: 6.5 }, // Floor 8
    ];

    for (const t of tiers) {
      const half = t.size * 0.5;
      const ch = t.chamfer;
      const shape = new THREE.Shape();
      const outline = [
        [-half + ch, -half],
        [half - ch, -half],
        [half - ch, -half + ch],
        [half, -half + ch],
        [half, half - ch],
        [half - ch, half - ch],
        [half - ch, half],
        [-half + ch, half],
        [-half + ch, half - ch],
        [-half, half - ch],
        [-half, -half + ch],
        [-half + ch, -half + ch],
      ];
      shape.moveTo(outline[0][0], outline[0][1]);
      for (const [x, z] of outline.slice(1)) shape.lineTo(x, z);
      shape.closePath();

      // Deep dark soffit recess casting dramatic Brutalist shadow beneath each cantilever
      const soffitGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.48, bevelEnabled: false });
      soffitGeo.rotateX(-Math.PI / 2);
      const soffit = new THREE.Mesh(soffitGeo, soffitMat);
      soffit.position.y = t.y - 0.52;
      geisel.add(soffit);

      // Sunlit precast concrete floor slab & overhanging fascia beam
      const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.85, bevelEnabled: false });
      slabGeo.rotateX(-Math.PI / 2);
      const slab = new THREE.Mesh(slabGeo, concreteMat);
      slab.position.y = t.y - 0.14;
      slab.castShadow = true;
      slab.receiveShadow = true;
      geisel.add(slab);

      // Recessed floor-to-ceiling bronze-mullioned coastal glass curtain wall (1 clean story per tier!)
      const glassH = t.h - 0.9;
      const glassGeo = new THREE.ExtrudeGeometry(shape, { depth: glassH, bevelEnabled: false });
      glassGeo.rotateX(-Math.PI / 2);
      glassGeo.scale(0.952, 1, 0.952);
      const gPos = glassGeo.attributes.position;
      const gUv = glassGeo.attributes.uv;
      const gNorm = glassGeo.attributes.normal;
      for (let i = 0; i < gPos.count; i++) {
        const alongWall = gPos.getX(i) * -gNorm.getZ(i) + gPos.getZ(i) * gNorm.getX(i);
        // Map full [0..1] V cleanly across the single story so glass mullions are crisp & properly scaled
        gUv.setXY(i, alongWall / 22.0, THREE.MathUtils.clamp(gPos.getY(i) / glassH, 0.01, 0.99));
      }
      const glass = new THREE.Mesh(glassGeo, this.geiselGlassMat);
      glass.position.y = t.y + 0.58;
      glass.castShadow = true;
      geisel.add(glass);

      // Upper concrete cornice cap
      const cap = new THREE.Mesh(slabGeo.clone(), concreteMat);
      cap.position.y = t.y + t.h - 0.55;
      cap.castShadow = true;
      cap.receiveShadow = true;
      geisel.add(cap);
    }

    // Rooftop mechanical crown & recessed penthouse parapet
    const crown = new THREE.Mesh(new THREE.BoxGeometry(21, 3.0, 21), darkConcreteMat);
    crown.position.y = 32.0;
    crown.castShadow = true;
    crown.receiveShadow = true;
    geisel.add(crown);

    const crownTrim = new THREE.Mesh(new THREE.BoxGeometry(22.2, 0.45, 22.2), concreteMat);
    crownTrim.position.y = 33.5;
    crownTrim.castShadow = true;
    geisel.add(crownTrim);

    this.group.add(geisel);
  }

  private buildSunGod(pos: [number, number], terrain: TerrainSystem): void {
    const [x, z] = pos;
    const y = terrain.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = 0.45;

    const archMat = new THREE.MeshStandardMaterial({ color: '#cfc6b6', roughness: 0.9 });
    const vineMat = new THREE.MeshStandardMaterial({ color: '#457338', roughness: 0.9 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#c4baa8', roughness: 0.92 });

    // Circular landscaped plinth curb & flowerbed
    const baseCurb = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.0, 0.45, 24), stoneMat);
    baseCurb.position.y = 0.22;
    baseCurb.receiveShadow = true;
    g.add(baseCurb);

    const flowerBed = new THREE.Mesh(
      new THREE.CylinderGeometry(4.1, 4.1, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: '#5c8a47', roughness: 0.92 }),
    );
    flowerBed.position.y = 0.46;
    flowerBed.receiveShadow = true;
    g.add(flowerBed);

    // Sculpted sweeping 15-foot concrete vine arch
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.6, 0.2, 0),
      new THREE.Vector3(-2.3, 3.4, 0),
      new THREE.Vector3(-1.2, 5.7, 0),
      new THREE.Vector3(0, 6.4, 0),
      new THREE.Vector3(1.2, 5.7, 0),
      new THREE.Vector3(2.3, 3.4, 0),
      new THREE.Vector3(2.6, 0.2, 0),
    ]);
    const archMesh = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 28, 0.72, 12, false), archMat);
    archMesh.castShadow = true;
    archMesh.receiveShadow = true;
    g.add(archMesh);

    // Spiraling ivy vine clusters along the concrete arch
    for (let i = 0; i < 16; i++) {
      const t = 0.08 + (i / 15) * 0.84;
      const pt = archCurve.getPoint(t);
      const ang = i * 1.1;
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), vineMat);
      leaf.position.set(pt.x + Math.cos(ang) * 0.62, pt.y + Math.sin(ang) * 0.25, Math.sin(ang) * 0.62);
      leaf.scale.set(1.2, 0.8, 1.2);
      leaf.castShadow = true;
      g.add(leaf);
    }

    // Niki de Saint Phalle's iconic vibrant 29-foot Sun God Bird
    const bird = new THREE.Group();
    bird.position.set(0, 8.2, 0);

    const yellow = new THREE.MeshStandardMaterial({ color: '#f7c825', roughness: 0.35 });
    const red = new THREE.MeshStandardMaterial({ color: '#dc3a2c', roughness: 0.35 });
    const blue = new THREE.MeshStandardMaterial({ color: '#1b6bbd', roughness: 0.35 });
    const turquoise = new THREE.MeshStandardMaterial({ color: '#18aba3', roughness: 0.35 });
    const white = new THREE.MeshStandardMaterial({ color: '#faf6ee', roughness: 0.38 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(1.12, 16, 16), yellow);
    body.scale.set(1.02, 1.42, 0.9);
    body.castShadow = true;

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.84, 14, 14), red);
    chest.position.set(0, 0.14, 0.46);

    const bellyDot = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), turquoise);
    bellyDot.position.set(0, -0.45, 0.68);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.64, 14, 14), turquoise);
    head.position.set(0, 1.56, 0.15);
    head.castShadow = true;

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.05, 10), yellow);
    beak.rotation.x = Math.PI * 0.48;
    beak.position.set(0, 1.52, 0.9);
    beak.castShadow = true;

    // Expressive sculpted eyes
    for (const ex of [-0.26, 0.26]) {
      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), white);
      eyeWhite.position.set(ex, 1.66, 0.64);
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#11161e' }),
      );
      pupil.position.set(ex, 1.66, 0.75);
      bird.add(eyeWhite, pupil);
    }

    // Layered sculpted feathered mosaic wings
    for (const s of [-1, 1]) {
      const wingMain = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.08, 0.38), blue);
      wingMain.position.set(s * 1.72, 0.48, -0.05);
      wingMain.rotation.z = s * 0.28;
      wingMain.castShadow = true;

      const wingMid = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.44), white);
      wingMid.position.set(s * 1.72, 0.42, -0.04);
      wingMid.rotation.z = s * 0.28;

      const wingTip = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.82, 0.34), red);
      wingTip.position.set(s * 3.15, 0.96, -0.05);
      wingTip.rotation.z = s * 0.48;
      wingTip.castShadow = true;

      const featherTip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.36), yellow);
      featherTip.position.set(s * 3.9, 1.32, -0.05);
      featherTip.rotation.z = s * 0.62;
      featherTip.castShadow = true;

      bird.add(wingMain, wingMid, wingTip, featherTip);
    }

    // Radiant golden-and-crimson sun crest crown
    for (let i = -4; i <= 4; i++) {
      const ray = new THREE.Mesh(
        new THREE.ConeGeometry(0.15, 1.15 - Math.abs(i) * 0.08, 6),
        i % 2 === 0 ? yellow : red,
      );
      ray.position.set(i * 0.19, 2.3 - Math.abs(i) * 0.08, 0.1);
      ray.rotation.z = -i * 0.22;
      bird.add(ray);
    }

    bird.add(body, chest, bellyDot, head, beak);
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
    const roofY = buildings.getBuildingTopY('jacobs hall') ?? terrain.getGroundHeight(jx, jz) + 27.5;

    const g = new THREE.Group();
    g.position.set(fx, roofY, fz);

    // Lush rooftop garden deck + wooden pergola + planters
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(13.5, 0.65, 10.5),
      new THREE.MeshStandardMaterial({ color: '#6b944e', roughness: 0.92 }),
    );
    deck.position.set(2.4, 0.32, -2.5);
    deck.receiveShadow = true;
    g.add(deck);

    // Garden shrubs along roof terrace
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#4d7c41', roughness: 0.9 });
    for (const [sx, sz] of [
      [5.5, -4.5],
      [7.2, -1.2],
      [3.8, -6.2],
      [0.5, -5.8],
    ]) {
      const sh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), shrubMat);
      sh.scale.set(1.2, 0.85, 1.1);
      sh.position.set(sx, 1.15, sz);
      sh.castShadow = true;
      g.add(sh);
    }

    // Tilted Do Ho Suh powder-blue clapboard cottage cantilevered off Jacobs Hall's 7th floor
    const cottage = new THREE.Group();
    cottage.position.set(-1.6, 2.35, 1.7);
    cottage.rotation.set(0.18, 0.55, 0.16);

    const sidingMat = new THREE.MeshStandardMaterial({ color: '#9ec5e3', roughness: 0.78 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#475461', roughness: 0.82 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#faf6ee', roughness: 0.7 });
    const brickMat = new THREE.MeshStandardMaterial({ color: '#a85240', roughness: 0.88 });

    const houseBody = new THREE.Mesh(new THREE.BoxGeometry(6.0, 3.8, 4.6), sidingMat);
    houseBody.castShadow = true;
    houseBody.receiveShadow = true;
    cottage.add(houseBody);

    // Crisp white corner trim boards
    for (const cx of [-2.98, 2.98]) {
      for (const cz of [-2.28, 2.28]) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.85, 0.18), trimMat);
        board.position.set(cx, 0, cz);
        cottage.add(board);
      }
    }

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-3.45, 0);
    roofShape.lineTo(0, 2.45);
    roofShape.lineTo(3.45, 0);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 5.2, bevelEnabled: false });
    roofGeo.translate(0, 1.88, -2.6);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.castShadow = true;
    cottage.add(roof);

    // Brick chimney with cap
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.0, 0.72), brickMat);
    chimney.position.set(1.5, 3.3, -1.1);
    chimney.castShadow = true;
    cottage.add(chimney);

    // Framed glowing windows on both sides
    for (const wx of [-1.55, 1.55]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.5, 4.7), trimMat);
      frame.position.set(wx, 0.25, 0);
      cottage.add(frame);
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.3, 4.74), this.fallenStarWindowMat);
      win.position.set(wx, 0.25, 0);
      cottage.add(win);
    }

    // Front door & small porch step
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 4.74), trimMat);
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

    const graniteA = new THREE.MeshStandardMaterial({ color: '#b5afa4', roughness: 0.92 });
    const graniteB = new THREE.MeshStandardMaterial({ color: '#9c968b', roughness: 0.94 });

    // Paved courtyard plinth pad
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.5, 0.22, 18),
      new THREE.MeshStandardMaterial({ color: '#d5cbb9', roughness: 0.9 }),
    );
    pad.position.y = 0.11;
    pad.receiveShadow = true;
    g.add(pad);

    const boulder = (r: number, sx: number, sy: number, sz: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };

    const torso = boulder(1.78, 1.12, 1.28, 0.96, graniteA);
    torso.position.set(0, 2.65, 0);

    const head = boulder(1.26, 1.05, 0.96, 1.0, graniteB);
    head.position.set(0, 5.2, 0.16);

    const snout = boulder(0.56, 1.0, 0.82, 1.15, graniteA);
    snout.position.set(0, 4.95, 1.16);

    const earL = boulder(0.46, 1.0, 1.0, 0.7, graniteA);
    earL.position.set(-0.96, 6.15, 0);
    const earR = boulder(0.46, 1.0, 1.0, 0.7, graniteA);
    earR.position.set(0.96, 6.15, 0);

    const armL = boulder(0.82, 1.42, 0.75, 0.75, graniteB);
    armL.position.set(-1.92, 3.25, 0.45);
    armL.rotation.z = -0.3;
    const armR = boulder(0.82, 1.42, 0.75, 0.75, graniteB);
    armR.position.set(1.92, 3.25, 0.45);
    armR.rotation.z = 0.3;

    const legL = boulder(0.96, 0.86, 0.86, 1.38, graniteB);
    legL.position.set(-1.16, 0.95, 1.22);
    const legR = boulder(0.96, 0.86, 0.86, 1.38, graniteB);
    legR.position.set(1.16, 0.95, 1.22);

    g.add(torso, head, snout, earL, earR, armL, armR, legL, legR);
    this.group.add(g);
  }

  private buildSnakePath(
    pts: [number, number][],
    terrain: TerrainSystem,
    textures: ProceduralTextures,
  ): void {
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

    const mat = new THREE.MeshStandardMaterial({
      map: textures.snakeMosaic,
      roughness: 0.78,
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
      new THREE.ConeGeometry(1.85, 4.1, 6),
      new THREE.MeshStandardMaterial({ color: '#45574e', roughness: 0.72 }),
    );
    head.rotation.x = -Math.PI / 2;
    head.position.set(hx, terrain.getGroundHeight(hx, hz) + 0.55, hz);
    head.lookAt(nx, terrain.getGroundHeight(nx, nz) + 0.55, nz);
    head.rotateX(Math.PI / 2);
    head.castShadow = true;
    this.group.add(head);
  }

  /**
   * Sculpted organic Terry Allen 'Silent Tree' (1986): a gnarled silver-lead encased
   * eucalyptus with gracefully curving primary boughs and tapering upper twigs.
   */
  private buildSilentTree(pos: [number, number], terrain: TerrainSystem): void {
    const [x, z] = pos;
    const y = terrain.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const silverLead = new THREE.MeshStandardMaterial({
      color: '#cfd6dc',
      metalness: 0.78,
      roughness: 0.34,
    });

    const addCurvedBranch = (pts: [number, number, number][], rStart: number, rEnd: number) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([px, py, pz]) => new THREE.Vector3(px, py, pz)));
      const segs = 14;
      const radial = 7;
      const geo = new THREE.TubeGeometry(curve, segs, rStart, radial, false);
      // Taper radius smoothly from rStart to rEnd along the branch
      const posAttr = geo.attributes.position;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const center = curve.getPointAt(t);
        const scale = THREE.MathUtils.lerp(1.0, rEnd / rStart, t);
        for (let j = 0; j <= radial; j++) {
          const idx = i * (radial + 1) + j;
          if (idx >= posAttr.count) continue;
          const vx = posAttr.getX(idx) - center.x;
          const vy = posAttr.getY(idx) - center.y;
          const vz = posAttr.getZ(idx) - center.z;
          posAttr.setXYZ(idx, center.x + vx * scale, center.y + vy * scale, center.z + vz * scale);
        }
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, silverLead);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    };

    // Main gently sinuous eucalyptus trunk
    addCurvedBranch(
      [
        [0, -0.2, 0],
        [0.08, 1.8, -0.05],
        [-0.06, 4.1, 0.08],
        [0.12, 6.2, -0.04],
      ],
      0.42,
      0.18,
    );

    // Spreading organic forked boughs + finer upper twigs
    const boughs: [number, number, number][][] = [
      [
        [0.05, 4.8, 0.02],
        [1.1, 6.4, 0.75],
        [2.25, 8.2, 1.2],
        [2.85, 9.6, 1.55],
      ],
      [
        [-0.04, 5.2, 0.05],
        [-1.15, 6.9, 0.65],
        [-2.1, 8.7, 0.95],
        [-2.55, 10.1, 0.7],
      ],
      [
        [0.08, 5.5, -0.04],
        [0.8, 7.1, -1.25],
        [1.4, 8.8, -2.0],
        [1.85, 9.9, -2.3],
      ],
      [
        [0.06, 5.8, -0.02],
        [-0.75, 7.4, -1.1],
        [-1.6, 9.1, -1.75],
        [-1.9, 10.3, -2.1],
      ],
      [
        [0.12, 6.1, -0.04],
        [0.25, 8.1, 0.15],
        [0.55, 10.0, -0.2],
      ],
    ];
    for (const b of boughs) {
      addCurvedBranch(b, 0.17, 0.035);
    }

    // Secondary delicate twigs branching off primary boughs
    addCurvedBranch(
      [
        [1.1, 6.4, 0.75],
        [1.85, 7.4, -0.1],
        [2.4, 8.3, -0.55],
      ],
      0.08,
      0.025,
    );
    addCurvedBranch(
      [
        [-1.15, 6.9, 0.65],
        [-0.55, 8.2, 1.65],
        [-0.15, 9.2, 2.2],
      ],
      0.08,
      0.025,
    );

    this.group.add(g);
  }

  private buildVioletVForms(pos: [number, number], terrain: TerrainSystem): void {
    const [x, z] = pos;
    const y = terrain.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const postMat = new THREE.MeshStandardMaterial({ color: '#d5dce3', metalness: 0.75, roughness: 0.25 });
    const violetMat = new THREE.MeshStandardMaterial({
      color: '#7c5cf2',
      emissive: new THREE.Color('#5a39c9'),
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      roughness: 0.4,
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

        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.7, 8), postMat);
        post.position.set(arm * 4.9, 2.35, -4.4);
        post.castShadow = true;
        v.add(post);
      }
      const centerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.7, 8), postMat);
      centerPost.position.set(0, 2.35, 0);
      centerPost.castShadow = true;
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

    const stoneMat = new THREE.MeshStandardMaterial({ color: '#cfc7b9', roughness: 0.88 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: '#4f4338', metalness: 0.62, roughness: 0.38 });

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.95, 0.65, 16), stoneMat);
    plinth.position.y = 0.32;
    plinth.receiveShadow = true;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.9), bronzeMat);
    desk.position.set(0, 1.1, 0.25);
    desk.castShadow = true;
    const figure = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.65, 6, 10), bronzeMat);
    figure.position.set(-0.22, 1.45, -0.32);
    figure.castShadow = true;
    const catBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.85, 6, 10), bronzeMat);
    catBody.position.set(0.55, 1.42, 0.15);
    catBody.castShadow = true;
    const catHat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.62, 10), bronzeMat);
    catHat.position.set(0.55, 2.28, 0.15);
    catHat.castShadow = true;

    g.add(plinth, desk, figure, catBody, catHat);
    this.group.add(g);
  }

  private buildPriceCenterFountain(terrain: TerrainSystem): void {
    const concrete = new THREE.MeshStandardMaterial({ color: '#d8cebe', roughness: 0.86 });

    const pools = [
      [9.4, 184, 4.6, 6.4],
      [14.6, 180.2, 4.9, 2.9],
      [19.5, 177, 4.8, 2.9],
      [24, 173.9, 4.4, 2.9],
      [28.3, 170.8, 4.2, 2.9],
      [32.8, 167.7, 4.6, 3],
      [37.2, 163.5, 3.8, 2.9],
      [41, 159.1, 3.6, 3.6],
    ];
    for (const [x, z, width, depth] of pools) {
      const grade = terrain.getGroundHeight(x, z);
      const basin = new THREE.Mesh(new THREE.BoxGeometry(width, 0.85, depth), concrete);
      basin.position.set(x, grade - 0.12, z);
      basin.receiveShadow = true;
      basin.castShadow = true;
      const surface = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.5, depth - 0.5), this.fountainWaterMat);
      surface.rotateX(-Math.PI / 2);
      surface.position.set(x, grade + 0.32, z);
      surface.receiveShadow = true;
      this.group.add(basin, surface);
    }

    // Bronze King Triton Statue in Price Center Plaza
    const kx = 54;
    const kz = 148;
    const ky = terrain.getGroundHeight(kx, kz);
    const king = new THREE.Group();
    king.position.set(kx, ky, kz);
    king.rotation.y = -0.7;

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#cfc5b4', roughness: 0.88 });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#3f574d',
      metalness: 0.65,
      roughness: 0.36,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.4, 1.3, 14), plinthMat);
    plinth.position.y = 0.65;
    plinth.castShadow = true;
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.25, 6, 10), bronzeMat);
    torso.position.y = 2.15;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bronzeMat);
    head.position.y = 3.2;
    const tridentStaff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 8), bronzeMat);
    tridentStaff.position.set(0.46, 2.55, 0.1);
    const tridentBar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.06), bronzeMat);
    tridentBar.position.set(0.46, 4.05, 0.1);
    for (const tx of [-0.24, 0, 0.24]) {
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.42, 6), bronzeMat);
      prong.position.set(0.46 + tx, 4.28, 0.1);
      king.add(prong);
    }
    king.add(plinth, torso, head, tridentStaff, tridentBar);
    this.group.add(king);

    // Outdoor Price Center courtyard café umbrella tables
    const umbrellaColors = ['#00629b', '#e8b620', '#c85a3e', '#2f827c'];
    const tableMat = new THREE.MeshStandardMaterial({ color: '#f2ece2', roughness: 0.65 });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#384048', roughness: 0.5, metalness: 0.5 });
    [
      [42, 152],
      [48, 160],
      [62, 158],
      [66, 144],
    ].forEach(([tx, tz], i) => {
      const ty = terrain.getGroundHeight(tx, tz);
      const tGrp = new THREE.Group();
      tGrp.position.set(tx, ty, tz);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.07, 14), tableMat);
      top.position.y = 0.78;
      top.castShadow = true;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.45, 8), poleMat);
      pole.position.y = 1.22;
      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(1.65, 0.62, 8),
        new THREE.MeshStandardMaterial({ color: umbrellaColors[i % umbrellaColors.length], roughness: 0.82 }),
      );
      shade.position.y = 2.48;
      shade.castShadow = true;
      tGrp.add(top, pole, shade);
      this.group.add(tGrp);
    });
  }

  private buildLibraryWalkProps(terrain: TerrainSystem): void {
    // Student-org tabling canopies neatly flanking Library Walk promenade
    const canopyColors = ['#00629b', '#e6b822', '#cf5c3a', '#358f84', '#6d529e', '#d97654'];
    const legMat = new THREE.MeshStandardMaterial({ color: '#dde2e6', roughness: 0.45, metalness: 0.55 });
    const tableMat = new THREE.MeshStandardMaterial({ color: '#f5f0e6', roughness: 0.82 });

    const canopySpots: [number, number, number][] = [
      [-6.8, 102, 0.03],
      [-6.8, 124, -0.02],
      [-6.8, 148, 0.04],
      [-6.8, 226, 0.02],
      [10.2, 232, -0.04],
      [-6.8, 256, 0.03],
    ];

    canopySpots.forEach(([cx, cz, rot], i) => {
      const cy = terrain.getGroundHeight(cx, cz);
      const tent = new THREE.Group();
      tent.position.set(cx, cy + 0.16, cz);
      tent.rotation.y = rot;

      const fabricMat = new THREE.MeshStandardMaterial({
        color: canopyColors[i % canopyColors.length],
        roughness: 0.84,
      });

      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.35, 0.85, 4), fabricMat);
      roof.position.y = 2.75;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      tent.add(roof);

      // Crisp canopy valance skirt
      const valance = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.24, 3.26), fabricMat);
      valance.position.y = 2.26;
      valance.castShadow = true;
      tent.add(valance);

      for (const lx of [-1.5, 1.5]) {
        for (const lz of [-1.5, 1.5]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.28, 6), legMat);
          leg.position.set(lx, 1.14, lz);
          tent.add(leg);
        }
      }

      const table = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.78, 0.82), tableMat);
      table.position.y = 0.42;
      table.castShadow = true;
      tent.add(table);

      this.group.add(tent);
    });

    // Sleek modern UCSD architectural lamp posts with refined lantern heads & crisp Blue/Gold banners
    const poleMat = new THREE.MeshStandardMaterial({ color: '#313a44', roughness: 0.45, metalness: 0.55 });
    const blueBannerMat = new THREE.MeshStandardMaterial({
      color: '#005e95',
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    const goldBannerMat = new THREE.MeshStandardMaterial({
      color: '#ebb920',
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    const benchConcrete = new THREE.MeshStandardMaterial({ color: '#dad0c0', roughness: 0.88 });
    const benchWood = new THREE.MeshStandardMaterial({ color: '#9c714a', roughness: 0.82 });

    const lampCoords: [number, number, boolean][] = [
      [-15, 34, true],
      [15, 34, true],
      [-8.5, 66, true],
      [9.5, 66, true],
      [-8.2, 108, true],
      [9.5, 108, true],
      [-8.2, 168, true],
      [8.5, 168, false],
      [-8.2, 232, true],
      [10.5, 232, true],
      [-8.2, 298, true],
      [10.5, 298, true],
      [34, 155, false],
      [-45, 120, false],
    ];

    lampCoords.forEach(([lx, lz, hasBanner], idx) => {
      const ly = terrain.getSurfaceHeight(lx, lz);
      const lamp = new THREE.Group();
      lamp.position.set(lx, ly, lz);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.55, 8), poleMat);
      base.position.y = 0.27;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 5.2, 8), poleMat);
      pole.position.y = 2.6;
      pole.castShadow = true;

      // Architectural disc luminaire cap + subtle glowing glass diffuser (not giant cartoon ball!)
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 12), poleMat);
      cap.position.y = 5.34;
      const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.22, 10), this.lampBulbMat);
      diffuser.position.y = 5.2;
      lamp.add(base, pole, cap, diffuser);

      if (hasBanner) {
        const dir = lx < 0 ? 1 : -1;
        // Horizontal banner brackets
        for (const by of [4.45, 2.85]) {
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6), poleMat);
          arm.rotation.z = Math.PI / 2;
          arm.position.set(dir * 0.4, by, 0);
          lamp.add(arm);
        }
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(0.58, 1.56),
          idx % 2 === 0 ? blueBannerMat : goldBannerMat,
        );
        banner.position.set(dir * 0.42, 3.65, 0);
        lamp.add(banner);
      }
      this.group.add(lamp);
    });

    // Concrete + cedar-slat Library Walk benches
    for (const bz of [76, 134, 210, 275]) {
      const bx = -7.6;
      const by = terrain.getGroundHeight(bx, bz);
      const bench = new THREE.Group();
      bench.position.set(bx, by + 0.14, bz);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 3.4), benchConcrete);
      base.position.y = 0.21;
      base.castShadow = true;
      base.receiveShadow = true;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 3.5), benchWood);
      seat.position.y = 0.46;
      seat.castShadow = true;
      bench.add(base, seat);
      this.group.add(bench);
    }
  }

  private buildEpsteinAmphitheater(terrain: TerrainSystem): void {
    const ax = 424.8;
    const az = 207.7;
    const ay = terrain.getGroundHeight(ax, az);

    const g = new THREE.Group();
    g.position.set(ax, ay, az);
    g.rotation.y = -0.35;

    const concreteMat = new THREE.MeshStandardMaterial({ color: '#d8cebe', roughness: 0.88 });
    const stageDeckMat = new THREE.MeshStandardMaterial({ color: '#785d48', roughness: 0.85 });
    const timberMat = new THREE.MeshStandardMaterial({ color: '#b47f52', roughness: 0.78 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#323b45', roughness: 0.45, metalness: 0.55 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: '#76a154', roughness: 0.92 });

    const stage = new THREE.Mesh(new THREE.BoxGeometry(28, 1.8, 16), stageDeckMat);
    stage.position.set(0, 0.9, -18);
    stage.receiveShadow = true;
    stage.castShadow = true;
    g.add(stage);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(26, 7.5, 1.4), concreteMat);
    backWall.position.set(0, 4.4, -25.5);
    backWall.castShadow = true;
    g.add(backWall);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(30, 0.9, 18), timberMat);
    canopy.position.set(0, 9.8, -17.5);
    canopy.rotation.x = -0.14;
    canopy.castShadow = true;
    g.add(canopy);

    for (const sx of [-12, 12]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 9.6, 10), steelMat);
      col.position.set(sx, 4.8, -22);
      col.castShadow = true;
      g.add(col);
    }

    for (let tier = 0; tier < 5; tier++) {
      const r = 18 + tier * 6.5;
      const h = 0.7 + tier * 0.75;
      const arc = new THREE.Mesh(
        new THREE.CylinderGeometry(r + 5.5, r + 6.0, h, 28, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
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
    const [stX, stZ] = stationPos;
    const stY = terrain.getGroundHeight(stX, stZ);
    const station = new THREE.Group();
    station.position.set(stX, stY, stZ);
    const platMat = new THREE.MeshStandardMaterial({ color: '#d4cdc2', roughness: 0.88 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#00629b', roughness: 0.42, metalness: 0.25 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#333d47', roughness: 0.45, metalness: 0.55 });

    const plat = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.5, 48), platMat);
    plat.position.y = 0.75;
    plat.receiveShadow = true;
    station.add(plat);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.35, 42), canopyMat);
    roof.position.y = 5.4;
    roof.castShadow = true;
    station.add(roof);

    for (const pz of [-16, 0, 16]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 4.8, 8), steelMat);
      pillar.position.set(0, 2.9, pz);
      pillar.castShadow = true;
      station.add(pillar);
    }
    this.group.add(station);

    const sorted = [...routes].sort((a, b) => b.length - a.length);
    if (!sorted.length) return;

    const raw = sorted[0];
    const pts = raw.map(([x, z]) => new THREE.Vector3(x, terrain.getGroundHeight(x, z) + 2.4, z));
    const cumLens = [0];
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      totalLen += pts[i].distanceTo(pts[i - 1]);
      cumLens.push(totalLen);
    }
    if (totalLen < 50) return;

    const trolley = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: '#cf2433', roughness: 0.38, metalness: 0.22 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3f5f7', roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#243a4d', roughness: 0.15, metalness: 0.48 });
    const headlight = new THREE.MeshBasicMaterial({ color: '#fff6d4' });

    for (const offset of [-9.5, 9.5]) {
      const car = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.15, 17.5), redMat);
      car.position.set(0, 1.75, offset);
      car.castShadow = true;

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.45, 17.52), whiteMat);
      stripe.position.set(0, 2.25, offset);

      const win = new THREE.Mesh(new THREE.BoxGeometry(2.94, 1.05, 15.2), glassMat);
      win.position.set(0, 2.05, offset);

      trolley.add(car, stripe, win);
    }

    const frontLamp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.32, 0.2), headlight);
    frontLamp.position.set(0, 1.15, 18.3);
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

    const concreteMat = new THREE.MeshStandardMaterial({ color: '#ded6c8', roughness: 0.88 });
    const pilingMat = new THREE.MeshStandardMaterial({ color: '#9c958a', roughness: 0.92 });
    const shedMat = new THREE.MeshStandardMaterial({ color: '#ede7dc', roughness: 0.82 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.8, 7.2), concreteMat);
    deck.position.set(midX, seaY + 5.2, pierZ);
    deck.receiveShadow = true;
    deck.castShadow = true;
    pier.add(deck);

    for (let px = startX; px >= endX; px -= 18) {
      for (const pzOff of [-2.8, 2.8]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 7.5, 8), pilingMat);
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
    this.geiselGlassMat.emissiveIntensity = 0.08 + nightFactor * 1.35;
    this.fallenStarWindowMat.emissiveIntensity = 0.18 + nightFactor * 1.25;
    this.lampBulbMat.emissiveIntensity = 0.15 + nightFactor * 2.1;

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
