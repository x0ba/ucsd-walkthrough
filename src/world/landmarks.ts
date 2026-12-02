import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CampusData } from './types';
import type { TerrainSystem } from './terrain';
import type { ProceduralTextures } from './textures';
import type { BuildingSystem } from './buildings';
import { findOpenSpot } from '../ui/areas';

export interface TrolleyTrain {
  group: THREE.Group;
  pts: THREE.Vector3[];
  totalLen: number;
  cumLens: number[];
  headlight: THREE.MeshBasicMaterial;
}

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  srgb = true,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function makeBaldessariPortalTexture(): THREE.CanvasTexture {
  return makeCanvasTex(1024, 384, (ctx, w, h) => {
    const panels: [string, string][] = [
      ['#1868a8', 'READ'],
      ['#c93b36', 'WRITE'],
      ['#dfa820', 'THINK'],
      ['#1e8058', 'DREAM'],
    ];
    const pw = w / 4;
    ctx.fillStyle = '#24201c';
    ctx.fillRect(0, 0, w, h);

    panels.forEach(([col, word], i) => {
      const x = i * pw;
      const grad = ctx.createLinearGradient(x, 0, x, h);
      grad.addColorStop(0, col);
      grad.addColorStop(1, '#1c2834');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 8, 10, pw - 16, h - 20);

      // Subtle architectural glass sky reflection & transom sheen
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(x + 12, 14);
      ctx.lineTo(x + pw * 0.72, 14);
      ctx.lineTo(x + 12, h * 0.56);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 252, 246, 0.96)';
      ctx.font = '600 42px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(word, x + pw * 0.5, h * 0.44);

      // Brushed bronze door horizontal push bar & lower glass kickplate
      ctx.fillStyle = 'rgba(28, 24, 20, 0.76)';
      ctx.fillRect(x + 8, h * 0.65, pw - 16, 10);
      ctx.fillStyle = 'rgba(16, 20, 26, 0.25)';
      ctx.fillRect(x + 8, h * 0.68, pw - 16, h * 0.28);
    });
  });
}

function makeSunGodMosaicTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f5c41f';
    ctx.fillRect(0, 0, w, h);
    const palette = ['#dc3a2c', '#1b6bbd', '#18aba3', '#faf6ee', '#f5c41f', '#eb7a24'];
    const cols = 12;
    const rows = 12;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = palette[(r * 3 + c * 5) % palette.length];
        ctx.fillRect(c * cw + 3, r * rh + 3, cw - 6, rh - 6);
      }
    }
    // Bold black mosaic grout outlines
    ctx.strokeStyle = '#1b1d21';
    ctx.lineWidth = 4;
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * rh);
      ctx.lineTo(w, r * rh);
      ctx.stroke();
    }
  });
}

function makeVicesVirtuesTexture(): THREE.CanvasTexture {
  return makeCanvasTex(2048, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0e131b';
    ctx.fillRect(0, 0, w, h);
    const pairs: [string, string, string, string][] = [
      ['FAITH', '#33e6ff', 'LUST', '#ff3b7f'],
      ['HOPE', '#5eff8a', 'ENVY', '#a855ff'],
      ['CHARITY', '#ffd23f', 'SLOTH', '#ff6a33'],
      ['PRUDENCE', '#48b8ff', 'PRIDE', '#ff4791'],
      ['JUSTICE', '#fff066', 'AVARICE', '#ff5938'],
      ['TEMPERANCE', '#4dffb8', 'GLUTTONY', '#ff4dd2'],
      ['FORTITUDE', '#66d9ff', 'ANGER', '#ff3344'],
    ];
    const step = w / pairs.length;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    pairs.forEach(([virtue, vCol, vice, xCol], i) => {
      const cx = step * (i + 0.5);
      ctx.font = '700 34px Inter, system-ui, sans-serif';
      ctx.shadowColor = vCol;
      ctx.shadowBlur = 14;
      ctx.fillStyle = vCol;
      ctx.fillText(virtue, cx, h * 0.33);

      ctx.shadowColor = xCol;
      ctx.fillStyle = xCol;
      ctx.fillText(vice, cx, h * 0.72);
    });
  });
}

function makeMonumentSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  return makeCanvasTex(512, 224, (ctx, w, h) => {
    ctx.fillStyle = '#142642';
    ctx.fillRect(0, 0, w, h);
    // Gold Triton accent bar
    ctx.fillStyle = '#ffcd00';
    ctx.fillRect(24, 34, 10, h - 68);
    // Crisp white UCSD header
    ctx.fillStyle = '#89b4d8';
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('UC SAN DIEGO', 52, 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 40px Inter, system-ui, sans-serif';
    ctx.fillText(title, 52, 118);
    ctx.fillStyle = '#d3e0ee';
    ctx.font = '400 24px Inter, system-ui, sans-serif';
    ctx.fillText(subtitle, 52, 166);
  });
}

function makePoolWaterTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#1fa6c9');
    grad.addColorStop(0.5, '#25b8d9');
    grad.addColorStop(1, '#1893b5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // 8 crisp painted Olympic swim lane black/yellow lines
    const lanes = 8;
    const lw = w / lanes;
    for (let i = 0; i < lanes; i++) {
      ctx.fillStyle = 'rgba(14, 38, 62, 0.72)';
      ctx.fillRect(i * lw + lw * 0.47, 28, lw * 0.06, h - 56);
      ctx.fillRect(i * lw + lw * 0.34, 28, lw * 0.32, 8);
      ctx.fillRect(i * lw + lw * 0.34, h - 36, lw * 0.32, 8);
      if (i > 0) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 210, 48, 0.85)' : 'rgba(245, 248, 255, 0.85)';
        ctx.fillRect(i * lw - 2, 0, 4, h);
      }
    }
  });
}

export class LandmarksSystem {
  readonly group = new THREE.Group();
  readonly geiselGlassMat: THREE.MeshStandardMaterial;
  readonly fallenStarWindowMat: THREE.MeshStandardMaterial;
  readonly lampBulbMat: THREE.MeshStandardMaterial;
  readonly fountainWaterMat: THREE.MeshStandardMaterial;
  readonly vicesNeonMat: THREE.MeshStandardMaterial;
  readonly morseBeaconMat: THREE.MeshStandardMaterial;
  readonly trolleys: TrolleyTrain[] = [];

  constructor(
    campus: CampusData,
    terrain: TerrainSystem,
    textures: ProceduralTextures,
    buildings: BuildingSystem,
    trolleyRoutes: THREE.Vector3[][],
  ) {
    this.geiselGlassMat = new THREE.MeshStandardMaterial({
      map: textures.geiselGlass.map,
      bumpMap: textures.geiselGlass.bumpMap,
      bumpScale: 0.08,
      roughnessMap: textures.geiselGlass.pbrMap,
      metalnessMap: textures.geiselGlass.pbrMap,
      emissiveMap: textures.geiselGlass.emissiveMap,
      emissive: new THREE.Color('#ffd38a'),
      emissiveIntensity: 0.06,
      roughness: 1.0,
      metalness: 1.0,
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

    const vicesTex = makeVicesVirtuesTexture();
    this.vicesNeonMat = new THREE.MeshStandardMaterial({
      map: vicesTex,
      emissiveMap: vicesTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.72,
      roughness: 0.3,
      metalness: 0.2,
    });

    this.morseBeaconMat = new THREE.MeshStandardMaterial({
      color: '#fff6e0',
      emissive: new THREE.Color('#ff3d2e'),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });

    this.buildGeiselLibrary(campus.landmarks.geisel, terrain, buildings, textures);
    this.buildSunGod(campus.landmarks.sunGod, terrain);
    this.buildFallenStar(campus.landmarks.fallenStar, campus.landmarks.jacobsHall, terrain, buildings);
    this.buildBear(campus.landmarks.bear, terrain);
    this.buildSnakePath(campus.snakePath, terrain, textures, buildings);
    this.buildLeadEucalyptus(campus.landmarks.silentTree, terrain, 1986);
    this.buildLeadEucalyptus(campus.landmarks.singingTree ?? [-113.5, 136.3], terrain, 1987);
    this.buildLeadEucalyptus(campus.landmarks.talkingTree ?? [-41.3, 143.3], terrain, 1988);
    this.buildVioletVForms(campus.landmarks.violetV, terrain);
    this.buildGeiselMemorial(campus.landmarks.geiselMemorial, terrain);
    this.buildVicesAndVirtues(terrain, buildings);
    this.buildLaJollaProject(campus.landmarks.laJollaProject ?? [-246.6, 925.4], terrain, buildings);
    this.buildWhatHathGodWrought(campus.landmarks.whatHathGodWrought ?? [-294.9, 610.7], terrain, buildings);
    this.buildRedShoe(campus.landmarks.redShoe ?? [-469.9, 1122.9], terrain, buildings);
    this.buildGreenTable(campus.landmarks.greenTable ?? [-420.8, 283.0], terrain, buildings);
    this.buildStanding(campus.landmarks.standing ?? [174.3, 632.0], terrain, buildings);
    this.buildUnda(campus.landmarks.unda ?? [-348.0, -585.0], terrain, buildings);
    this.buildKahnop(campus.landmarks.kahnop ?? [438.2, 258.2], terrain, buildings);
    this.buildRevelleExtras(campus.landmarks, terrain, buildings);
    this.buildRevelleFountain(campus.landmarks.revelleFountain ?? [-299.1, 716.4], terrain, buildings);
    this.buildCanyonviewPools(terrain, buildings);
    this.buildPriceCenterFountain(campus.landmarks, terrain, buildings);
    this.buildLibraryWalkProps(campus.landmarks.libraryWalkPts, terrain, buildings);
    this.buildEpsteinAmphitheater(campus.landmarks.epstein, terrain);
    this.buildSalkInstitutePlaza(campus.landmarks.salkPlaza ?? [-809.5, -660.7], terrain);
    this.buildTritonTrackStadium(campus.landmarks.tritonTrack ?? [-187.8, -966.3], terrain);
    this.buildTrolleys(trolleyRoutes, campus.landmarks.trolleyStation, campus.landmarks.trolleyHeading, terrain);
    this.buildCampusProps(campus, terrain, buildings);
    this.buildCoastalLandmarks(terrain);
  }

  private buildGeiselLibrary(
    geiselPos: [number, number],
    terrain: TerrainSystem,
    buildings: BuildingSystem,
    textures: ProceduralTextures,
  ): void {
    const [gx, gz] = geiselPos;
    const approachEndZ = gz + 54;
    const approachEndY = terrain.getGroundHeight(gx, approachEndZ);
    const entryY = approachEndY + 0.55;
    const forumY = entryY + 2.25;
    const geisel = new THREE.Group();
    geisel.position.set(gx, forumY, gz);

    const concreteTex = textures.geiselConcrete.map.clone();
    concreteTex.repeat.set(3, 3);
    concreteTex.needsUpdate = true;
    const concreteBump = textures.geiselConcrete.bumpMap.clone();
    concreteBump.repeat.set(3, 3);
    concreteBump.needsUpdate = true;

    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#dad4c8',
      map: concreteTex,
      bumpMap: concreteBump,
      bumpScale: 0.09,
      roughness: 0.89,
      metalness: 0.02,
    });
    const darkConcreteMat = new THREE.MeshStandardMaterial({
      color: '#bdb5a8',
      map: concreteTex,
      bumpMap: concreteBump,
      bumpScale: 0.11,
      roughness: 0.91,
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

    // 1. Sub-plaza Floors 1 & 2 brutalist concrete podium grounded cleanly beneath the 64x60 Forum terrace
    const podium = new THREE.Mesh(new THREE.BoxGeometry(66, 12.0, 64), darkConcreteMat);
    podium.position.set(0, entryY - forumY - 6.0, -1);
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
      terrain.addWalkableDeck(gx + minX, gx + maxX, gz + minZ, gz + maxZ, y);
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
    terrain.addWalkableRamp(gx - 6.5, gx + 6.5, gz + approachStartZ, entryY, approachEndZ, approachEndY);

    const run = approachEndZ - (gz + approachStartZ);
    const rise = entryY - approachEndY;
    const approachLength = Math.hypot(run, rise);
    const approachGrade = Math.atan2(rise, run);
    const approach = new THREE.Group();
    approach.position.set(0, entryY - forumY - rise / 2, (approachStartZ + (approachEndZ - gz)) / 2);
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
      terrain.addWalkableRamp(gx + cx - 2.2, gx + cx + 2.2, gz + 30, forumY, gz + 37.5, stepEndY);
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

    // Bold cantilevered precast entrance canopy + "Geisel Library" architectural lintel frieze
    const portalCanopy = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.95, 5.2), concreteMat);
    portalCanopy.position.set(0, entryY - forumY + 4.55, 20.6);
    portalCanopy.castShadow = true;
    portalCanopy.receiveShadow = true;
    geisel.add(portalCanopy);

    const lintelTex = makeCanvasTex(512, 96, (ctx, w, h) => {
      ctx.fillStyle = '#dad4c8';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(70,62,52,0.14)';
      ctx.fillRect(0, 0, w, 4);
      ctx.fillRect(0, h - 4, w, 4);
      ctx.fillStyle = '#3b322b';
      ctx.font = '700 44px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Geisel Library', w * 0.5, h * 0.52);
    });
    const lintelPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(8.2, 0.92),
      new THREE.MeshStandardMaterial({ map: lintelTex, roughness: 0.8 }),
    );
    lintelPlaque.position.set(0, entryY - forumY + 4.55, 23.22);
    geisel.add(lintelPlaque);

    // John Baldessari's iconic READ / WRITE / THINK / DREAM translucent colored glass entrance portal
    const portalFrame = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.1, 0.28), bronzeMat);
    portalFrame.position.set(0, entryY - forumY + 2.05, 21.3);
    geisel.add(portalFrame);

    const baldessariTex = makeBaldessariPortalTexture();
    const baldessariMat = new THREE.MeshStandardMaterial({
      map: baldessariTex,
      emissiveMap: baldessariTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.86,
      roughness: 0.14,
      metalness: 0.28,
    });
    const portalGlass = new THREE.Mesh(new THREE.BoxGeometry(10.35, 3.72, 0.34), baldessariMat);
    portalGlass.position.set(0, entryY - forumY + 1.98, 21.33);
    geisel.add(portalGlass);

    // Forum monument sign plaque flanking the south approach
    const geiselSignTex = makeMonumentSignTexture('Geisel Library', 'William Pereira · 1970');
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.15, 0.22),
      [
        bronzeMat,
        bronzeMat,
        bronzeMat,
        bronzeMat,
        new THREE.MeshStandardMaterial({ map: geiselSignTex, roughness: 0.45 }),
        bronzeMat,
      ],
    );
    signBoard.position.set(-10.8, 0.65, 29.2);
    signBoard.rotation.y = 0.25;
    signBoard.castShadow = true;
    geisel.add(signBoard);

    // Collide with the grounded core & entrance pavilion; canopy and upper cantilevered tiers are elevated colliders
    buildings.addColliderBox(gx - 8.3, gx + 8.3, gz - 8.3, gz + 8.3, forumY + 13.7, -1000, false);
    buildings.addColliderBox(gx - 6.1, gx + 6.1, gz + 8.3, gz + 21.5, entryY + 4.6, -1000, false);
    buildings.addColliderBox(
      gx - 6.7,
      gx + 6.7,
      gz + 18.0,
      gz + 23.2,
      entryY + 5.025,
      entryY + 4.075,
      true,
    );

    // 6. Signature 16 Monumental Flared 45-Degree Brutalist Piers (4 sides × 4 piers) + tie beams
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

      const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), concreteMat);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      bentGrp.add(shaft);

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
      // Authentic 4 piers per face (inner pair flanking approach + outer buttress pair)
      for (const lat of [-12.2, -5.2, 5.2, 12.2]) {
        const isOuter = Math.abs(lat) > 9;
        const x0 = dx * (isOuter ? 11.4 : 10.2) + px * lat;
        const z0 = dz * (isOuter ? 11.4 : 10.2) + pz * lat;
        const x1 = dx * 31.0 + px * lat;
        const z1 = dz * 31.0 + pz * lat;
        geisel.add(makeFlaredBent(x0, -0.2, z0, x1, 17.5, z1, isOuter ? 1.85 : 1.55, 2.75));

        const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 3.3), darkConcreteMat);
        plinth.position.set(x0, 0.55, z0);
        plinth.rotation.y = Math.atan2(dx, dz);
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        geisel.add(plinth);
      }

      // Massive horizontal precast concrete tie-beam spanning across the 4 bents
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(dx === 0 ? 27.6 : 2.6, 1.9, dz === 0 ? 27.6 : 2.6),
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

      // Solid ShapeGeometry top terrace & underside soffit caps (Three.js r175 ExtrudeGeometry bevelEnabled:false omits caps)
      const topCapGeo = new THREE.ShapeGeometry(shape);
      topCapGeo.rotateX(-Math.PI / 2);
      const topCap = new THREE.Mesh(topCapGeo, concreteMat);
      topCap.position.y = t.y + t.h + 0.30;
      topCap.castShadow = true;
      topCap.receiveShadow = true;
      geisel.add(topCap);

      const botCapGeo = new THREE.ShapeGeometry(shape);
      botCapGeo.rotateX(Math.PI / 2);
      const botCap = new THREE.Mesh(botCapGeo, soffitMat);
      botCap.position.y = t.y - 0.52;
      geisel.add(botCap);

      const worldOutline = outline.map(
        ([ox, oz]) => [gx + ox, gz + oz] as [number, number],
      );
      buildings.addColliderPoly(
        worldOutline,
        forumY + t.y + t.h + 0.30,
        forumY + t.y - 0.52,
        true,
      );
    }

    // Architectural concrete waffle-slab coffer ribs beneath Floor 6's 64m cantilever overhang
    for (const offset of [-24, -18, -12, 12, 18, 24]) {
      const ribX = new THREE.Mesh(new THREE.BoxGeometry(44, 0.55, 0.65), darkConcreteMat);
      ribX.position.set(0, 16.92, offset);
      geisel.add(ribX);
      const ribZ = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 44), darkConcreteMat);
      ribZ.position.set(offset, 16.92, 0);
      geisel.add(ribZ);
    }

    // Signature H-shaped rooftop mechanical penthouse matching aerial z18 ortho
    for (const [px, pz, pw, pd] of [
      [-6.5, 0, 5.8, 19.5],
      [6.5, 0, 5.8, 19.5],
      [0, 0, 14.0, 6.5],
    ]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(pw, 3.2, pd), darkConcreteMat);
      wing.position.set(px, 32.1, pz);
      wing.castShadow = true;
      wing.receiveShadow = true;
      geisel.add(wing);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.8, 0.4, pd + 0.8), concreteMat);
      trim.position.set(px, 33.7, pz);
      trim.castShadow = true;
      geisel.add(trim);

      buildings.addColliderBox(
        gx + px - pw * 0.5,
        gx + px + pw * 0.5,
        gz + pz - pd * 0.5,
        gz + pz + pd * 0.5,
        forumY + 33.9,
        forumY + 30.5,
        true,
      );
    }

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

    // Continuous helical relief vines wrapping cleanly around the concrete arch + nestled leaf clusters
    for (const phase of [0, Math.PI]) {
      const vinePts: THREE.Vector3[] = [];
      for (let s = 0; s <= 32; s++) {
        const t = 0.04 + (s / 32) * 0.92;
        const p = archCurve.getPoint(t);
        const tangent = archCurve.getTangent(t).normalize();
        const normal = new THREE.Vector3(-tangent.y, tangent.x, 0).normalize();
        const binormal = new THREE.Vector3(0, 0, 1);
        const ang = t * Math.PI * 5.2 + phase;
        vinePts.push(
          p.clone()
            .addScaledVector(normal, Math.cos(ang) * 0.72)
            .addScaledVector(binormal, Math.sin(ang) * 0.72),
        );
      }
      const vineMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vinePts), 36, 0.11, 6, false),
        vineMat,
      );
      vineMesh.castShadow = true;
      g.add(vineMesh);
    }
    for (let i = 0; i < 16; i++) {
      const t = 0.07 + (i / 15) * 0.86;
      const pt = archCurve.getPoint(t);
      const ang = t * Math.PI * 5.2 + (i % 2) * Math.PI;
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), vineMat);
      leaf.position.set(pt.x + Math.cos(ang) * 0.56, pt.y + Math.sin(ang * 0.5) * 0.14, Math.sin(ang) * 0.56);
      leaf.scale.set(1.25, 0.75, 1.25);
      leaf.castShadow = true;
      g.add(leaf);
    }
    const poppyMat = new THREE.MeshStandardMaterial({ color: '#f47b20', roughness: 0.65 });
    const magentaMat = new THREE.MeshStandardMaterial({ color: '#d93870', roughness: 0.65 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rad = 2.6 + (i % 3) * 0.55;
      const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), i % 2 === 0 ? poppyMat : magentaMat);
      fl.position.set(Math.cos(a) * rad, 0.62, Math.sin(a) * rad);
      g.add(fl);
    }

    // Niki de Saint Phalle's iconic vibrant 29-foot Sun God Bird with folk-art mosaic texture
    const bird = new THREE.Group();
    bird.position.set(0, 8.2, 0);

    const mosaicTex = makeSunGodMosaicTexture();
    const mosaicMat = new THREE.MeshStandardMaterial({ map: mosaicTex, roughness: 0.34 });
    const yellow = new THREE.MeshStandardMaterial({ color: '#f7c825', roughness: 0.35 });
    const red = new THREE.MeshStandardMaterial({ color: '#dc3a2c', roughness: 0.35 });
    const blue = new THREE.MeshStandardMaterial({ color: '#1b6bbd', roughness: 0.35 });
    const turquoise = new THREE.MeshStandardMaterial({ color: '#18aba3', roughness: 0.35 });
    const white = new THREE.MeshStandardMaterial({ color: '#faf6ee', roughness: 0.38 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(1.12, 18, 18), mosaicMat);
    body.scale.set(1.02, 1.42, 0.9);
    body.castShadow = true;

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.84, 14, 14), red);
    chest.scale.set(1.0, 1.0, 0.68);
    chest.position.set(0, 0.14, 0.44);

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

    // Sculpted curved tapered feathered wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -0.55);
    wingShape.quadraticCurveTo(1.8, -0.45, 3.7, 0.55);
    wingShape.quadraticCurveTo(3.9, 1.15, 3.4, 1.45);
    wingShape.quadraticCurveTo(1.8, 0.85, 0, 0.65);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    wingGeo.translate(0, 0, -0.17);

    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, blue);
      wing.scale.set(s, 1, 1);
      wing.position.set(s * 0.75, 0.28, -0.05);
      wing.castShadow = true;
      bird.add(wing);

      const featherBand = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), yellow);
      featherBand.scale.set(2.4, 0.68, 0.52);
      featherBand.position.set(s * 2.1, 0.62, 0.04);
      featherBand.rotation.z = s * 0.28;
      bird.add(featherBand);

      const featherAccent = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), red);
      featherAccent.scale.set(1.9, 0.6, 0.56);
      featherAccent.position.set(s * 3.1, 0.98, 0.04);
      featherAccent.rotation.z = s * 0.36;
      bird.add(featherAccent);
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

    // Lush rooftop garden deck grounded cleanly on Jacobs Hall's 7th floor roof
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(13.5, 0.8, 9.5),
      new THREE.MeshStandardMaterial({ color: '#6b944e', roughness: 0.92 }),
    );
    deck.position.set(1.5, -0.05, -6.0);
    deck.receiveShadow = true;
    g.add(deck);
    buildings.addColliderBox(
      fx + 1.5 - 6.75,
      fx + 1.5 + 6.75,
      fz - 6.0 - 4.75,
      fz - 6.0 + 4.75,
      roofY + 0.35,
      roofY - 0.45,
      true,
    );

    // Architectural concrete corbel cradle anchoring Fallen Star seamlessly to Jacobs Hall's parapet
    const corbel = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 1.4, 7.6),
      new THREE.MeshStandardMaterial({ color: '#c4baa8', roughness: 0.9 }),
    );
    corbel.position.set(-1.4, -0.5, -2.2);
    corbel.castShadow = true;
    corbel.receiveShadow = true;
    g.add(corbel);

    // Garden shrubs along roof terrace + wooden pergola & white garden rail
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#4d7c41', roughness: 0.9 });
    for (const [sx, sz] of [
      [4.5, -7.2],
      [6.2, -4.6],
      [2.8, -8.8],
      [-0.5, -8.2],
    ]) {
      const sh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), shrubMat);
      sh.scale.set(1.2, 0.85, 1.1);
      sh.position.set(sx, 0.85, sz);
      sh.castShadow = true;
      g.add(sh);
    }

    const cedarMat = new THREE.MeshStandardMaterial({ color: '#9c6e46', roughness: 0.82 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.72 });
    for (const px of [0.5, 5.5]) {
      for (const pz of [-8.8, -4.2]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.16), cedarMat);
        post.position.set(px, 1.65, pz);
        g.add(post);
      }
    }
    for (let bx = 0.5; bx <= 5.5; bx += 0.82) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 5.2), cedarMat);
      rafter.position.set(bx, 3.02, -6.5);
      g.add(rafter);
    }
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.09, 0.09), railMat);
    frontRail.position.set(1.5, 1.15, -1.25);
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 9.5), railMat);
    sideRail.position.set(-5.2, 1.15, -6.0);
    g.add(frontRail, sideRail);

    // Tilted Do Ho Suh powder-blue clapboard cottage cantilevered off Jacobs Hall's 7th floor parapet
    const cottage = new THREE.Group();
    cottage.position.set(-2.0, 1.85, 0.2);
    cottage.rotation.set(0.16, -0.42, -0.14);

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
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: 5.2,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    });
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
    buildings: BuildingSystem,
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
      const n = Math.max(1, Math.ceil(d / 2.0));
      for (let s = 0; s < n; s++) {
        const t = s / n;
        sampled.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
      }
    }
    sampled.push(pts[pts.length - 1]);

    let acc = 0;
    const hw = 1.75;
    for (let i = 0; i < sampled.length; i++) {
      const [x, z] = sampled[i];
      if (i > 0) acc += Math.hypot(x - sampled[i - 1][0], z - sampled[i - 1][1]);
      const prev = sampled[Math.max(0, i - 1)];
      const next = sampled[Math.min(sampled.length - 1, i + 1)];
      let dx1 = x - prev[0];
      let dz1 = z - prev[1];
      const l1 = Math.hypot(dx1, dz1);
      if (l1 > 1e-5) {
        dx1 /= l1;
        dz1 /= l1;
      }
      let dx2 = next[0] - x;
      let dz2 = next[1] - z;
      const l2 = Math.hypot(dx2, dz2);
      if (l2 > 1e-5) {
        dx2 /= l2;
        dz2 /= l2;
      }
      const n1x = l1 > 1e-5 ? -dz1 : -dz2;
      const n1z = l1 > 1e-5 ? dx1 : dx2;
      const n2x = l2 > 1e-5 ? -dz2 : -dz1;
      const n2z = l2 > 1e-5 ? dx2 : dx1;
      let mx = n1x + n2x;
      let mz = n1z + n2z;
      const mLen = Math.hypot(mx, mz) || 1;
      mx /= mLen;
      mz /= mLen;
      const mScale = Math.min(1.5, 1 / Math.max(0.38, mx * n1x + mz * n1z));
      const nx = mx * mScale;
      const nz = mz * mScale;

      const lx = x + nx * hw;
      const lz = z + nz * hw;
      const rx = x - nx * hw;
      const rz = z - nz * hw;

      positions.push(lx, terrain.getGroundHeight(lx, lz) + 0.12, lz);
      positions.push(rx, terrain.getGroundHeight(rx, rz) + 0.12, rz);
      uvs.push(0, acc / 3.2, 1, acc / 3.2);

      if (i < sampled.length - 1) {
        const b = i * 2;
        // Front-face (+Y) upward winding
        indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: textures.snakeMosaic,
      roughness: 0.72,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });
    const snakeBody = new THREE.Mesh(geo, mat);
    snakeBody.receiveShadow = true;
    this.group.add(snakeBody);

    // Sculpted low diamond-shaped slate serpent head pointing toward Geisel Terrace
    const [hx, hz] = sampled[0];
    const [nx, nz] = sampled[Math.min(2, sampled.length - 1)];
    const headYaw = Math.atan2(hx - nx, hz - nz);
    const headShape = new THREE.Shape();
    headShape.moveTo(0, 3.6);
    headShape.quadraticCurveTo(2.1, 1.4, 1.8, -1.2);
    headShape.lineTo(0, -1.8);
    headShape.lineTo(-1.8, -1.2);
    headShape.quadraticCurveTo(-2.1, 1.4, 0, 3.6);
    headShape.closePath();
    const headGeo = new THREE.ExtrudeGeometry(headShape, { depth: 0.38, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.08, bevelSegments: 2 });
    headGeo.rotateX(Math.PI / 2);
    const headGrp = new THREE.Group();
    headGrp.position.set(hx, terrain.getGroundHeight(hx, hz) + 0.36, hz);
    headGrp.rotation.y = headYaw;
    const headMesh = new THREE.Mesh(headGeo, new THREE.MeshStandardMaterial({ color: '#45574e', roughness: 0.72 }));
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headGrp.add(headMesh);
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#1c2220', roughness: 0.35 });
    for (const ex of [-0.75, 0.75]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), eyeMat);
      eye.scale.set(0.8, 0.45, 1.35);
      eye.position.set(ex, 0.06, 1.15);
      headGrp.add(eye);
    }
    this.group.add(headGrp);

    // Alexis Smith's Garden of Eden alcove (~55% along the path): stone pad, fruit trees & Paradise Lost granite book
    const midIdx = Math.floor(sampled.length * 0.55);
    const [mx, mz] = sampled[midIdx];
    const [gx, gz] = findOpenSpot(mx - 4.5, mz - 7.5, buildings);
    const gy = terrain.getGroundHeight(gx, gz);
    const garden = new THREE.Group();
    garden.position.set(gx, gy, gz);

    const stonePad = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.9, 0.22, 18),
      new THREE.MeshStandardMaterial({ color: '#cfc5b4', roughness: 0.88 }),
    );
    stonePad.position.y = 0.08;
    stonePad.receiveShadow = true;
    garden.add(stonePad);

    // Sculpted open granite Paradise Lost book on stone lectern
    const graniteMat = new THREE.MeshStandardMaterial({ color: '#787b7d', roughness: 0.82 });
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 0.8), graniteMat);
    ped.position.set(0, 0.55, 0);
    ped.castShadow = true;
    const pageL = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 1.25), graniteMat);
    pageL.position.set(-0.46, 1.14, 0);
    pageL.rotation.z = 0.18;
    pageL.castShadow = true;
    const pageR = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 1.25), graniteMat);
    pageR.position.set(0.46, 1.14, 0);
    pageR.rotation.z = -0.18;
    pageR.castShadow = true;
    garden.add(ped, pageL, pageR);

    // 3 sculpted pomegranate/olive trees framing the Garden of Eden
    const woodMat = new THREE.MeshStandardMaterial({ color: '#6b5340', roughness: 0.92 });
    const oliveMat = new THREE.MeshStandardMaterial({ color: '#5c8a4c', roughness: 0.86 });
    const fruitMat = new THREE.MeshStandardMaterial({ color: '#c43e35', roughness: 0.55 });
    for (const [tx, tz] of [[-3.4, -2.6], [3.5, -2.2], [0.4, -4.1]]) {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 2.3, 7), woodMat);
      tr.position.set(tx, 1.15, tz);
      tr.castShadow = true;
      const cr = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 1), oliveMat);
      cr.scale.set(1.2, 0.85, 1.2);
      cr.position.set(tx, 2.75, tz);
      cr.castShadow = true;
      garden.add(tr, cr);
      for (const [fx, fy, fz] of [[-0.5, 2.5, 0.7], [0.6, 2.9, -0.4], [0.1, 2.3, -0.6]]) {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), fruitMat);
        fruit.position.set(tx + fx, fy, tz + fz);
        garden.add(fruit);
      }
    }

    this.group.add(garden);
  }

  /**
   * Sculpted Terry Allen lead-encased eucalyptus trees (Silent Tree, Singing Tree, Talking Tree).
   */
  private buildLeadEucalyptus(pos: [number, number], terrain: TerrainSystem, seed: number): void {
    const [x, z] = pos;
    const y = terrain.getGroundHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ((seed * 1.7) % (Math.PI * 2));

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

  private buildPriceCenterFountain(
    lm: CampusData['landmarks'],
    terrain: TerrainSystem,
    buildings: BuildingSystem,
  ): void {
    const concrete = new THREE.MeshStandardMaterial({ color: '#cec4b4', roughness: 0.86 });
    const basalt = new THREE.MeshStandardMaterial({ color: '#585c62', roughness: 0.78 });
    const foamMat = new THREE.MeshStandardMaterial({ color: '#d8f1f8', roughness: 0.25, transparent: true, opacity: 0.82 });

    // Cascading pools anchored around real Price Center Fountain centroid
    const [fx, fz] = lm.priceFountain;
    const baseDx = fx - 20.1;
    const baseDz = fz - 177.1;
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
    for (let i = 0; i < pools.length; i++) {
      const [rx, rz, width, depth] = pools[i];
      const x = rx + baseDx;
      const z = rz + baseDz;
      if (buildings.isInsideAnyBuilding(x, z, 1.5)) continue;
      const grade = terrain.getGroundHeight(x, z);
      const basin = new THREE.Mesh(new THREE.BoxGeometry(width, 1.45, depth), concrete);
      basin.position.set(x, grade - 0.36, z);
      basin.receiveShadow = true;
      basin.castShadow = true;
      const coping = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.14, depth + 0.16), basalt);
      coping.position.set(x, grade + 0.36, z);
      coping.receiveShadow = true;
      const surface = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.55, depth - 0.55), this.fountainWaterMat);
      surface.rotateX(-Math.PI / 2);
      surface.position.set(x, grade + 0.44, z);
      surface.receiveShadow = true;
      this.group.add(basin, coping, surface);

      if (i > 0) {
        const weir = new THREE.Mesh(new THREE.BoxGeometry(width * 0.55, 0.24, 0.25), foamMat);
        weir.position.set(x - width * 0.3, grade + 0.28, z + depth * 0.3);
        this.group.add(weir);
      }
    }

    // Bronze King Triton Statue at exact OSM Price Center East / Town Square coordinate [134.9, 199.7]
    const [rawKx, rawKz] = lm.kingTriton ?? [134.9, 199.7];
    const [kx, kz] = findOpenSpot(rawKx, rawKz, buildings);
    const ky = terrain.getGroundHeight(kx, kz);
    const king = new THREE.Group();
    king.position.set(kx, ky, kz);
    king.rotation.y = -0.85;

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#cfc5b4', roughness: 0.88 });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#3f574d',
      metalness: 0.65,
      roughness: 0.36,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.5, 1.35, 16), plinthMat);
    plinth.position.y = 0.67;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.25, 6, 10), bronzeMat);
    torso.position.y = 2.2;
    torso.castShadow = true;
    const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.52, 0.9, 8), bronzeMat);
    mantle.position.set(0, 2.15, -0.14);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bronzeMat);
    head.position.y = 3.25;
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.72, 4, 8), bronzeMat);
    arm.position.set(0.34, 2.85, 0.14);
    arm.rotation.z = -0.55;
    const tridentStaff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.4, 8), bronzeMat);
    tridentStaff.position.set(0.56, 2.75, 0.16);
    const tridentBar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.06), bronzeMat);
    tridentBar.position.set(0.56, 4.35, 0.16);
    for (const tx of [-0.25, 0, 0.25]) {
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.44, 6), bronzeMat);
      prong.position.set(0.56 + tx, 4.6, 0.16);
      king.add(prong);
    }
    king.add(plinth, torso, mantle, head, arm, tridentStaff, tridentBar);
    this.group.add(king);

    // Sculptural white tensile fabric shade sails in Price Center Plaza
    const sailMat = new THREE.MeshStandardMaterial({ color: '#f6f3ec', roughness: 0.78, side: THREE.DoubleSide });
    const mastMat = new THREE.MeshStandardMaterial({ color: '#4c5560', roughness: 0.45, metalness: 0.6 });
    for (const [sx, sz, rot] of [
      [fx + 14, fz - 28, 0.3],
      [fx + 30, fz - 14, -0.4],
    ]) {
      if (buildings.isInsideAnyBuilding(sx, sz, 3.0)) continue;
      const sy = terrain.getSurfaceHeight(sx, sz);
      const canopy = new THREE.Group();
      canopy.position.set(sx, sy, sz);
      canopy.rotation.y = rot;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 5.2, 8), mastMat);
      mast.position.y = 2.6;
      mast.castShadow = true;
      const sail = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.35, 4, 1, true), sailMat);
      sail.position.y = 4.95;
      sail.rotation.y = Math.PI / 4;
      sail.castShadow = true;
      canopy.add(mast, sail);
      this.group.add(canopy);
    }

    // Outdoor Price Center courtyard café umbrella tables (signature UCSD royal-blue plaza umbrellas)
    const umbrellaColors = ['#1d5b96', '#21629e', '#1a4f85', '#2b6da8'];
    const tableMat = new THREE.MeshStandardMaterial({ color: '#f2ece2', roughness: 0.65 });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#384048', roughness: 0.5, metalness: 0.5 });
    [
      [fx + 18, fz - 22],
      [fx + 24, fz - 14],
      [fx + 35, fz - 16],
      [fx + 38, fz - 28],
      [fx + 28, fz - 32],
    ].forEach(([tx, tz], i) => {
      if (buildings.isInsideAnyBuilding(tx, tz, 2.0)) return;
      const ty = terrain.getGroundHeight(tx, tz);
      const tGrp = new THREE.Group();
      tGrp.position.set(tx, ty, tz);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.07, 14), tableMat);
      top.position.y = 0.78;
      top.castShadow = true;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.45, 8), poleMat);
      pole.position.y = 1.22;
      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(1.78, 0.64, 8),
        new THREE.MeshStandardMaterial({ color: umbrellaColors[i % umbrellaColors.length], roughness: 0.82 }),
      );
      shade.position.y = 2.48;
      shade.castShadow = true;
      tGrp.add(top, pole, shade);
      this.group.add(tGrp);
    });

    // Price Center West pergola trellis & navy/gold storefront awnings flanking the plaza
    const pergolaMat = new THREE.MeshStandardMaterial({ color: '#ece7dd', roughness: 0.82 });
    const navyAwningMat = new THREE.MeshStandardMaterial({ color: '#1a4b84', roughness: 0.78 });
    const goldAwningMat = new THREE.MeshStandardMaterial({ color: '#e5b822', roughness: 0.78 });
    const pxBase = fx + 15;
    const pzBase = fz - 36;
    if (!buildings.isInsideAnyBuilding(pxBase, pzBase, 2.5)) {
      const py = terrain.getGroundHeight(pxBase, pzBase);
      const pergola = new THREE.Group();
      pergola.position.set(pxBase, py, pzBase);
      pergola.rotation.y = -0.18;
      for (let k = -3; k <= 3; k++) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 4.6, 8), pergolaMat);
        col.position.set(k * 4.5, 2.3, 0);
        col.castShadow = true;
        pergola.add(col);
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 4.2), pergolaMat);
        rafter.position.set(k * 4.5, 4.75, 1.4);
        rafter.castShadow = true;
        pergola.add(rafter);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(29.5, 0.42, 0.44), pergolaMat);
      beam.position.set(0, 4.65, 0);
      beam.castShadow = true;
      pergola.add(beam);
      for (let k = -2; k <= 2; k++) {
        const awn = new THREE.Mesh(
          new THREE.BoxGeometry(4.0, 0.55, 1.6),
          k === 2 ? goldAwningMat : navyAwningMat,
        );
        awn.position.set(k * 4.6, 3.3, 0.7);
        awn.rotation.x = 0.38;
        awn.castShadow = true;
        pergola.add(awn);
      }
      this.group.add(pergola);
    }
  }

  private buildLibraryWalkProps(
    lwPts: [number, number][],
    terrain: TerrainSystem,
    buildings: BuildingSystem,
  ): void {
    const sampleAlongLW = (distFromStart: number): { x: number; z: number; tx: number; tz: number; nx: number; nz: number } => {
      let acc = 0;
      for (let i = 0; i < lwPts.length - 1; i++) {
        const [ax, az] = lwPts[i];
        const [bx, bz] = lwPts[i + 1];
        const seg = Math.hypot(bx - ax, bz - az);
        if (seg < 1e-4) continue;
        if (acc + seg >= distFromStart || i === lwPts.length - 2) {
          const t = Math.max(0, Math.min(1, (distFromStart - acc) / seg));
          const x = ax + (bx - ax) * t;
          const z = az + (bz - az) * t;
          const tx = (bx - ax) / seg;
          const tz = (bz - az) / seg;
          return { x, z, tx, tz, nx: -tz, nz: tx };
        }
        acc += seg;
      }
      return { x: 2, z: 120, tx: 0, tz: 1, nx: -1, nz: 0 };
    };

    // Student-org tabling canopies neatly flanking real Library Walk centerline
    const canopyColors = ['#00629b', '#e6b822', '#cf5c3a', '#358f84', '#6d529e', '#d97654'];
    const legMat = new THREE.MeshStandardMaterial({ color: '#dde2e6', roughness: 0.45, metalness: 0.55 });
    const tableMat = new THREE.MeshStandardMaterial({ color: '#f5f0e6', roughness: 0.82 });

    const canopyOffsets: [number, number][] = [
      [52, -7.8],
      [74, -7.8],
      [98, -7.8],
      [176, -7.8],
      [182, 7.8],
      [208, -7.8],
    ];

    canopyOffsets.forEach(([dist, sideOff], i) => {
      const s = sampleAlongLW(dist);
      const cx = s.x + s.nx * sideOff;
      const cz = s.z + s.nz * sideOff;
      if (buildings.isInsideAnyBuilding(cx, cz, 2.5)) return;
      const cy = terrain.getGroundHeight(cx, cz);
      const tent = new THREE.Group();
      tent.position.set(cx, cy + 0.08, cz);
      tent.rotation.y = Math.atan2(s.tx, s.tz);

      const fabricMat = new THREE.MeshStandardMaterial({
        color: canopyColors[i % canopyColors.length],
        roughness: 0.84,
      });

      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.35, 0.85, 4), fabricMat);
      roof.position.y = 2.75;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      tent.add(roof);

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

    // Sleek modern UCSD architectural lamp posts with Blue/Gold banners along Library Walk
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

    const lampPlacements: [number, number, boolean][] = [
      [-15, 34, true],
      [15, 34, true],
    ];
    for (let d = 16; d <= 340; d += 56) {
      const s = sampleAlongLW(d);
      lampPlacements.push([s.x - s.nx * 7.4, s.z - s.nz * 7.4, true]);
      lampPlacements.push([s.x + s.nx * 7.4, s.z + s.nz * 7.4, true]);
    }

    lampPlacements.forEach(([lx, lz, hasBanner], idx) => {
      if (buildings.isInsideAnyBuilding(lx, lz, 1.5)) return;
      const ly = terrain.getSurfaceHeight(lx, lz);
      const lamp = new THREE.Group();
      lamp.position.set(lx, ly, lz);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.55, 8), poleMat);
      base.position.y = 0.27;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 5.2, 8), poleMat);
      pole.position.y = 2.6;
      pole.castShadow = true;

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 12), poleMat);
      cap.position.y = 5.34;
      const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.22, 10), this.lampBulbMat);
      diffuser.position.y = 5.2;
      lamp.add(base, pole, cap, diffuser);

      if (hasBanner) {
        const dir = idx % 2 === 0 ? 1 : -1;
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

    // Concrete + cedar-slat Library Walk benches along centerline
    for (const d of [32, 90, 158, 224, 290]) {
      const s = sampleAlongLW(d);
      const bx = s.x - s.nx * 7.2;
      const bz = s.z - s.nz * 7.2;
      if (buildings.isInsideAnyBuilding(bx, bz, 1.8)) continue;
      const by = terrain.getGroundHeight(bx, bz);
      const bench = new THREE.Group();
      bench.position.set(bx, by + 0.07, bz);
      bench.rotation.y = Math.atan2(s.tx, s.tz);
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

  private buildEpsteinAmphitheater(epsteinPos: [number, number], terrain: TerrainSystem): void {
    const [ax, az] = epsteinPos;
    const ay = terrain.getGroundHeight(ax, az);

    const g = new THREE.Group();
    g.position.set(ax, ay, az);
    // Stage sits on SW (-Z local) opening NE (+Z local) toward Central Campus Trolley Station & lawn
    g.rotation.y = Math.PI * 0.75;

    const concreteMat = new THREE.MeshStandardMaterial({ color: '#cfc6b6', roughness: 0.88 });
    const darkConcreteMat = new THREE.MeshStandardMaterial({ color: '#b4ab9c', roughness: 0.9 });
    const stageDeckMat = new THREE.MeshStandardMaterial({ color: '#6b503c', roughness: 0.84 });
    const shellWhiteMat = new THREE.MeshStandardMaterial({ color: '#e8e5de', roughness: 0.48, metalness: 0.18 });
    const timberMat = new THREE.MeshStandardMaterial({ color: '#b68050', roughness: 0.72 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#2b333d', roughness: 0.42, metalness: 0.62 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: '#6e9b4d', roughness: 0.92 });
    const stageGlowMat = new THREE.MeshStandardMaterial({
      color: '#fff4d4',
      emissive: new THREE.Color('#ffd37e'),
      emissiveIntensity: 0.45,
    });

    // Sunken recessed performance stage deck + stagehouse acoustic back wall
    const stage = new THREE.Mesh(new THREE.BoxGeometry(28, 1.2, 16), stageDeckMat);
    stage.position.set(0, 0.35, -18);
    stage.receiveShadow = true;
    stage.castShadow = true;
    g.add(stage);

    const apron = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 15.0, 0.4, 24, 1, false, -Math.PI * 0.5, Math.PI), darkConcreteMat);
    apron.position.set(0, -0.1, -10);
    apron.receiveShadow = true;
    g.add(apron);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(26, 9.8, 1.5), concreteMat);
    backWall.position.set(0, 4.9, -25.8);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    g.add(backWall);

    // Sculpted curving silver-white ribbed acoustic shell canopy soaring over the SW stage
    const shellShape = new THREE.Shape();
    shellShape.moveTo(-17.5, 0);
    shellShape.quadraticCurveTo(0, 3.8, 17.5, 0);
    shellShape.lineTo(16.2, -0.85);
    shellShape.quadraticCurveTo(0, 2.7, -16.2, -0.85);
    shellShape.closePath();
    const shellGeo = new THREE.ExtrudeGeometry(shellShape, {
      depth: 18,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    shellGeo.translate(0, 0, -9);

    const canopyUnder = new THREE.Mesh(shellGeo, timberMat);
    canopyUnder.position.set(0, 9.2, -17.5);
    canopyUnder.rotation.x = -0.14;
    canopyUnder.castShadow = true;
    g.add(canopyUnder);

    const canopyShell = new THREE.Mesh(shellGeo.clone(), shellWhiteMat);
    canopyShell.scale.set(1.015, 0.42, 1.02);
    canopyShell.position.set(0, 9.75, -17.5);
    canopyShell.rotation.x = -0.14;
    canopyShell.castShadow = true;
    canopyShell.receiveShadow = true;
    g.add(canopyShell);

    // Ribbed structural steel ribs across top of acoustic shell
    for (let rz = -24; rz <= -10; rz += 2.8) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(31, 0.25, 0.35), darkConcreteMat);
      rib.position.set(0, 11.4 + (rz + 17) * 0.12, rz);
      g.add(rib);
    }

    // V-columns & proscenium lighting bar
    for (const sx of [-12.5, 12.5]) {
      for (const tilt of [-0.16, 0.16]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 10.6, 10), steelMat);
        col.position.set(sx + tilt * 3.5, 5.1, -22.2);
        col.rotation.z = -tilt;
        col.castShadow = true;
        g.add(col);
      }
    }
    const rigBar = new THREE.Mesh(new THREE.BoxGeometry(20, 0.22, 0.25), stageGlowMat);
    rigBar.position.set(0, 9.5, -11.5);
    g.add(rigBar);

    // 6 hollow annular-sector terraced seating arcs opening NE (+Z local -> around -PI/2 in Shape XZ)
    const centerZ = -10;
    const halfSpan = Math.PI * 0.38;
    const a0 = -Math.PI / 2 - halfSpan;
    const a1 = -Math.PI / 2 + halfSpan;
    for (let tier = 0; tier < 6; tier++) {
      const rIn = 14.5 + tier * 5.2;
      const rOut = rIn + 4.9;
      const tierH = 0.75 + tier * 0.62;
      const arcShape = new THREE.Shape();
      arcShape.absarc(0, 0, rOut, a0, a1, false);
      arcShape.absarc(0, 0, rIn, a1, a0, true);
      arcShape.closePath();

      const arcGeo = new THREE.ExtrudeGeometry(arcShape, { depth: tierH, bevelEnabled: false, curveSegments: 24 });
      arcGeo.rotateX(-Math.PI / 2);
      const capGeo = new THREE.ShapeGeometry(arcShape, 24);
      capGeo.rotateX(-Math.PI / 2);

      const mat = tier % 2 === 0 ? concreteMat : lawnMat;
      const tierMesh = new THREE.Mesh(arcGeo, mat);
      tierMesh.position.set(0, -0.4, centerZ);
      tierMesh.castShadow = true;
      tierMesh.receiveShadow = true;
      const capMesh = new THREE.Mesh(capGeo, mat);
      capMesh.position.set(0, -0.4 + tierH, centerZ);
      capMesh.receiveShadow = true;
      g.add(tierMesh, capMesh);
    }

    // 3 radial concrete stair aisles dividing the seating bowl
    for (const ang of [-0.46, 0, 0.46]) {
      const aisleLen = 32;
      const aisle = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, aisleLen), darkConcreteMat);
      aisle.position.set(Math.sin(ang) * 30, 1.55, centerZ + Math.cos(ang) * 30);
      aisle.rotation.y = ang;
      aisle.rotation.x = -0.11;
      aisle.receiveShadow = true;
      g.add(aisle);
    }

    this.group.add(g);
  }

  private buildTrolleys(
    routes: THREE.Vector3[][],
    stationPos: [number, number],
    stationHeading: number,
    terrain: TerrainSystem,
  ): void {
    const [stX, stZ] = stationPos;
    const groundY = terrain.getGroundHeight(stX, stZ);
    // Find exact unified viaduct deck elevation at stationPos from nearest 3D track vertex
    let deckY = groundY + 9.4;
    let bestD = Infinity;
    for (const r of routes) {
      for (const p of r) {
        const d = Math.hypot(p.x - stX, p.z - stZ);
        if (d < bestD) {
          bestD = d;
          deckY = p.y - 0.16;
        }
      }
    }

    const station = new THREE.Group();
    station.position.set(stX, deckY, stZ);
    station.rotation.y = stationHeading;
    const platMat = new THREE.MeshStandardMaterial({ color: '#d4cdc2', roughness: 0.88 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#d0d5da', roughness: 0.36, metalness: 0.45 });
    const tactileMat = new THREE.MeshStandardMaterial({ color: '#e6b832', roughness: 0.72 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#3a332f', roughness: 0.45, metalness: 0.58 });

    // Twin outer side platforms flanking the 9.8m unified viaduct so trolleys glide unobstructed between them!
    const signTex = makeMonumentSignTexture('UC San Diego', 'Central Campus Station · Blue Line');
    const signFaceMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 });
    for (const side of [-1, 1]) {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.95, 54), platMat);
      plat.position.set(side * 6.3, 0.45, 0);
      plat.receiveShadow = true;
      plat.castShadow = true;
      station.add(plat);

      // Yellow ADA tactile warning edge along track side of platform
      const tactile = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 54), tactileMat);
      tactile.position.set(side * 4.95, 0.94, 0);
      station.add(tactile);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 46), canopyMat);
      roof.position.set(side * 6.3, 4.95, 0);
      roof.castShadow = true;
      station.add(roof);

      // Architectural structural dark steel roof ribs + MTS header sign
      for (let pz = -20; pz <= 20; pz += 10) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.34, 0.28), steelMat);
        rib.position.set(side * 6.3, 5.08, pz);
        station.add(rib);
      }
      const header = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 3.6), signFaceMat);
      header.position.set(side * 4.5, 4.35, 0);
      station.add(header);

      for (const pz of [-16, 0, 16]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.5, 8), steelMat);
        pillar.position.set(side * 6.8, 2.75, pz);
        pillar.castShadow = true;
        station.add(pillar);
      }
    }

    // Overhead concourse bridge & west elevator/stair tower descending toward Epstein & DIB
    const concourse = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.55, 6.2), platMat);
    concourse.position.set(0, 4.6, 0);
    concourse.castShadow = true;
    station.add(concourse);

    const towerH = Math.max(4, deckY - groundY + 2.4);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(4.8, towerH, 7.6), platMat);
    tower.position.set(-8.8, -towerH * 0.5 + 1.8, 0);
    tower.castShadow = true;
    tower.receiveShadow = true;
    station.add(tower);

    this.group.add(station);

    const sorted = [...routes].sort((a, b) => b.length - a.length);
    if (!sorted.length) return;

    // Continuous overhead catenary contact wire along both NB & SB tracks
    const wireMat = new THREE.MeshBasicMaterial({ color: '#2b323b' });
    for (const trackPts of sorted.slice(0, 2)) {
      const catPts = trackPts.filter((_, i) => i % 2 === 0 || i === trackPts.length - 1).map((p) => new THREE.Vector3(p.x, p.y + 5.15, p.z));
      if (catPts.length >= 2) {
        const wireGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(catPts), Math.min(180, catPts.length * 2), 0.035, 4, false);
        this.group.add(new THREE.Mesh(wireGeo, wireMat));
      }
    }

    const redMat = new THREE.MeshStandardMaterial({ color: '#c8202f', roughness: 0.36, metalness: 0.22 });
    const crownMat = new THREE.MeshStandardMaterial({ color: '#262b32', roughness: 0.45, metalness: 0.35 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#e6e9ec', roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2836', roughness: 0.14, metalness: 0.5 });
    const darkBellowsMat = new THREE.MeshStandardMaterial({ color: '#242930', roughness: 0.8 });

    // Spawn 3-car articulated red MTS Siemens S700 San Diego Trolley consists on both NB & SB tracks
    for (const pts of sorted.slice(0, 2)) {
      const cumLens = [0];
      let totalLen = 0;
      for (let i = 1; i < pts.length; i++) {
        totalLen += pts[i].distanceTo(pts[i - 1]);
        cumLens.push(totalLen);
      }
      if (totalLen < 60) continue;

      const trolley = new THREE.Group();
      const headlight = new THREE.MeshBasicMaterial({ color: '#fff6d4' });

      for (const offset of [-19.0, 0, 19.0]) {
        const car = new THREE.Mesh(new THREE.BoxGeometry(2.85, 3.1, 17.6), redMat);
        car.position.set(0, 1.7, offset);
        car.castShadow = true;

        const crown = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.44, 17.62), crownMat);
        crown.position.set(0, 3.16, offset);

        const win = new THREE.Mesh(new THREE.BoxGeometry(2.89, 1.08, 15.2), glassMat);
        win.position.set(0, 2.08, offset);

        const roofPod = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.3, 12.5), whiteMat);
        roofPod.position.set(0, 3.52, offset);

        trolley.add(car, crown, win, roofPod);
      }

      // Articulated dark accordion bellows between the 3 cars + roof pantograph
      for (const gapZ of [-9.5, 9.5]) {
        const bellows = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.85, 1.6), darkBellowsMat);
        bellows.position.set(0, 1.72, gapZ);
        trolley.add(bellows);
      }
      const panto = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.35, 0.14), steelMat);
      panto.position.set(0, 4.15, 0);
      trolley.add(panto);

      // Sloped aerodynamic cab noses on both lead & tail cars
      for (const endDir of [-1, 1]) {
        const nose = new THREE.Mesh(new THREE.BoxGeometry(2.78, 2.8, 1.6), redMat);
        nose.position.set(0, 1.56, endDir * 28.2);
        nose.rotation.x = endDir * 0.18;
        const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.2, 0.25), glassMat);
        cabGlass.position.set(0, 2.15, endDir * 28.95);
        cabGlass.rotation.x = endDir * 0.18;
        trolley.add(nose, cabGlass);
      }

      const frontLamp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.32, 0.2), headlight);
      frontLamp.position.set(0, 1.05, 29.0);
      trolley.add(frontLamp);

      this.group.add(trolley);
      this.trolleys.push({ group: trolley, pts, totalLen, cumLens, headlight });
    }
  }

  /**
   * Bruce Nauman's 'Vices and Virtues' (1988) glowing neon frieze wrapping the top of
   * Charles Lee Powell Structural Systems Laboratory ([236.9..257.3], [29.9..68.0]).
   */
  private buildVicesAndVirtues(terrain: TerrainSystem, buildings: BuildingSystem): void {
    const cx = 247.1;
    const cz = 49.0;
    const topY =
      buildings.getBuildingTopY('charles lee powell') ??
      terrain.getGroundHeight(cx, cz) + 19.3;

    const frameMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.45, metalness: 0.55 });
    const friezeW = 20.6;
    const friezeD = 38.2;
    const friezeH = 2.05;

    const g = new THREE.Group();
    g.position.set(cx, topY + friezeH * 0.5 + 0.15, cz);

    const backing = new THREE.Mesh(new THREE.BoxGeometry(friezeW, friezeH, friezeD), frameMat);
    g.add(backing);

    // Wrap neon sign bands on all 4 sides
    const faces: [number, number, number, number][] = [
      [0, friezeD * 0.5 + 0.04, 0, friezeW - 0.6],
      [0, -friezeD * 0.5 - 0.04, Math.PI, friezeW - 0.6],
      [friezeW * 0.5 + 0.04, 0, Math.PI / 2, friezeD - 0.6],
      [-friezeW * 0.5 - 0.04, 0, -Math.PI / 2, friezeD - 0.6],
    ];
    for (const [fx, fz, rot, len] of faces) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, friezeH - 0.2), this.vicesNeonMat);
      panel.position.set(fx, 0, fz);
      panel.rotation.y = rot;
      g.add(panel);
    }

    this.group.add(g);
  }

  /**
   * Richard Fleischner's 'La Jolla Project' (1984): pink and gray granite post-and-lintel
   * architectural blocks arranged on the Revelle-Eighth lawn at [-246.6, 925.4].
   */
  private buildLaJollaProject(pos: [number, number], terrain: TerrainSystem, buildings: BuildingSystem): void {
    const [lx, lz] = findOpenSpot(pos[0], pos[1], buildings);
    const ly = terrain.getGroundHeight(lx, lz);
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.rotation.y = 0.28;

    const pinkGranite = new THREE.MeshStandardMaterial({ color: '#c9a99d', roughness: 0.86 });
    const grayGranite = new THREE.MeshStandardMaterial({ color: '#9a9690', roughness: 0.88 });

    const addStone = (x: number, y: number, z: number, w: number, h: number, d: number, pink = true) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pink ? pinkGranite : grayGranite);
      m.position.set(x, y + h * 0.5, z);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    };

    // Main post-and-lintel Stonehenge portal
    addStone(-2.4, 0, 0, 0.95, 4.2, 0.95, true);
    addStone(2.4, 0, 0, 0.95, 4.2, 0.95, true);
    addStone(0, 4.2, 0, 6.4, 0.95, 1.25, false);

    // Side window frame portal
    addStone(-6.8, 0, -3.5, 0.85, 3.6, 0.85, false);
    addStone(-4.2, 0, -3.5, 0.85, 3.6, 0.85, false);
    addStone(-5.5, 3.6, -3.5, 3.9, 0.78, 1.05, true);
    addStone(-5.5, 0, -3.5, 3.2, 0.7, 0.95, false);

    // Freestanding granite monoliths, columns & bench stones
    addStone(6.2, 0, 2.8, 1.0, 3.8, 1.0, false);
    addStone(4.4, 0, -4.6, 0.9, 3.2, 0.9, true);
    addStone(-1.2, 0, 5.2, 2.8, 0.68, 1.1, false);
    addStone(2.6, 0, 4.8, 1.8, 1.1, 1.1, true);
    addStone(-5.8, 0, 3.4, 1.2, 2.4, 1.2, true);

    this.group.add(g);
  }

  /**
   * Mark Bradford's 'What Hath God Wrought' (2018): 60m red-and-white steel lattice broadcast
   * tower at [-294.9, 610.7] with an animated Morse-code apex beacon.
   */
  private buildWhatHathGodWrought(pos: [number, number], terrain: TerrainSystem, buildings: BuildingSystem): void {
    const [tx, tz] = findOpenSpot(pos[0], pos[1], buildings);
    const ty = terrain.getGroundHeight(tx, tz);
    const g = new THREE.Group();
    g.position.set(tx, ty, tz);

    const concreteMat = new THREE.MeshStandardMaterial({ color: '#cfc5b4', roughness: 0.9 });
    const redSteel = new THREE.MeshStandardMaterial({ color: '#c43229', roughness: 0.42, metalness: 0.45 });
    const whiteSteel = new THREE.MeshStandardMaterial({ color: '#eceef0', roughness: 0.45, metalness: 0.35 });

    const pad = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.5, 5.6), concreteMat);
    pad.position.y = 0.25;
    pad.receiveShadow = true;
    g.add(pad);

    const totalH = 56;
    const segs = 7;
    const segH = totalH / segs;
    const partsRed: THREE.BufferGeometry[] = [];
    const partsWhite: THREE.BufferGeometry[] = [];

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const r0 = THREE.MathUtils.lerp(2.3, 0.32, t0);
      const r1 = THREE.MathUtils.lerp(2.3, 0.32, t1);
      const y0 = s * segH + 0.4;
      const y1 = (s + 1) * segH + 0.4;
      const bucket = s % 2 === 0 ? partsRed : partsWhite;

      const addStrut = (pA: THREE.Vector3, pB: THREE.Vector3, rTop: number, rBot: number) => {
        const len = pA.distanceTo(pB);
        if (len < 0.05) return;
        const cyl = new THREE.CylinderGeometry(rTop, rBot, len, 5).toNonIndexed();
        const q = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          pB.clone().sub(pA).normalize(),
        );
        cyl.applyQuaternion(q);
        cyl.translate((pA.x + pB.x) * 0.5, (pA.y + pB.y) * 0.5, (pA.z + pB.z) * 0.5);
        bucket.push(cyl);
      };

      const corners0: [number, number][] = [[-r0, -r0], [r0, -r0], [r0, r0], [-r0, r0]];
      const corners1: [number, number][] = [[-r1, -r1], [r1, -r1], [r1, r1], [-r1, r1]];
      for (let c = 0; c < 4; c++) {
        const [x0, z0] = corners0[c];
        const [x1, z1] = corners1[c];
        const [nx1, nz1] = corners1[(c + 1) % 4];
        addStrut(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1), 0.08, 0.11);
        addStrut(new THREE.Vector3(x1, y1, z1), new THREE.Vector3(nx1, y1, nz1), 0.05, 0.05);
        addStrut(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(nx1, y1, nz1), 0.04, 0.04);
      }
    }

    for (const [arr, mat] of [[partsRed, redSteel], [partsWhite, whiteSteel]] as [THREE.BufferGeometry[], THREE.Material][]) {
      arr.forEach((b) => { if (b.hasAttribute('uv')) b.deleteAttribute('uv'); });
      const merged = mergeGeometries(arr, false);
      arr.forEach((b) => b.dispose());
      if (merged) {
        const m = new THREE.Mesh(merged, mat);
        m.castShadow = true;
        g.add(m);
      }
    }

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 4.5, 6), whiteSteel);
    mast.position.y = totalH + 2.4;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 10), this.morseBeaconMat);
    beacon.position.y = totalH + 4.8;
    g.add(mast, beacon);
    this.group.add(g);
  }

  /**
   * Elizabeth Murray's 'Red Shoe' (1996) at [-469.9, 1122.9] in Eighth College / Theatre District.
   */
  private buildRedShoe(pos: [number, number], terrain: TerrainSystem, buildings: BuildingSystem): void {
    const [sx, sz] = findOpenSpot(pos[0], pos[1], buildings);
    const sy = terrain.getGroundHeight(sx, sz);
    const g = new THREE.Group();
    g.position.set(sx, sy, sz);
    g.rotation.y = 0.7;

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.5, 0.35, 16),
      new THREE.MeshStandardMaterial({ color: '#cfc5b4', roughness: 0.88 }),
    );
    pad.position.y = 0.17;
    pad.receiveShadow = true;
    const redMat = new THREE.MeshStandardMaterial({ color: '#d63228', roughness: 0.42 });
    const blueMat = new THREE.MeshStandardMaterial({ color: '#1b66a8', roughness: 0.45 });
    const creamMat = new THREE.MeshStandardMaterial({ color: '#f2eadc', roughness: 0.5 });

    const sole = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 4.8), creamMat);
    sole.position.set(0, 0.56, 0);
    sole.castShadow = true;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.45, 3.6), redMat);
    upper.position.set(0, 1.4, -0.35);
    upper.castShadow = true;
    const toe = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 10), redMat);
    toe.scale.set(0.95, 0.65, 1.3);
    toe.position.set(0, 1.18, 1.55);
    toe.castShadow = true;
    const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.45, 1.35, 10), blueMat);
    heel.position.set(0, 1.0, -1.9);
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 0.32), blueMat);
    tongue.position.set(0, 2.3, 0.45);
    tongue.rotation.x = -0.35;
    g.add(pad, sole, upper, toe, heel, tongue);
    this.group.add(g);
  }

  /**
   * Jenny Holzer's 'Green Table' (1992) at [-420.8, 283.0] in Muir Quad.
   */
  private buildGreenTable(pos: [number, number], terrain: TerrainSystem, buildings: BuildingSystem): void {
    const [gx, gz] = findOpenSpot(pos[0], pos[1], buildings);
    const gy = terrain.getGroundHeight(gx, gz);
    const g = new THREE.Group();
    g.position.set(gx, gy, gz);
    g.rotation.y = 0.25;

    const greenGranite = new THREE.MeshStandardMaterial({ color: '#2b5944', roughness: 0.38, metalness: 0.12 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 2.2), greenGranite);
    top.position.y = 1.15;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);
    for (const lx of [-2.1, 2.1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, 1.75), greenGranite);
      leg.position.set(lx, 0.52, 0);
      leg.castShadow = true;
      g.add(leg);
    }
    for (const bz of [-1.85, 1.85]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.2, 0.65), greenGranite);
      bench.position.set(0, 0.56, bz);
      bench.castShadow = true;
      g.add(bench);
      for (const lx of [-1.9, 1.9]) {
        const bLeg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.52), greenGranite);
        bLeg.position.set(lx, 0.24, bz);
        g.add(bLeg);
      }
    }
    this.group.add(g);
  }

  /**
   * Kiki Smith's 'Standing' (1998) at [174.3, 632.0] in the Medical School courtyard.
   */
  private buildStanding(pos: [number, number], terrain: TerrainSystem, buildings: BuildingSystem): void {
    const [sx, sz] = findOpenSpot(pos[0], pos[1], buildings);
    const sy = terrain.getGroundHeight(sx, sz);
    const g = new THREE.Group();
    g.position.set(sx, sy, sz);

    const stoneMat = new THREE.MeshStandardMaterial({ color: '#c8bfb0', roughness: 0.88 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: '#453c34', metalness: 0.62, roughness: 0.36 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.45, 20), stoneMat);
    basin.position.y = 0.22;
    basin.receiveShadow = true;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 0.1, 20), this.fountainWaterMat);
    pool.position.y = 0.42;
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.62, 5.2, 12), stoneMat);
    column.position.y = 2.8;
    column.castShadow = true;
    const figBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.15, 6, 10), bronzeMat);
    figBody.position.y = 6.2;
    figBody.castShadow = true;
    const figHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), bronzeMat);
    figHead.position.y = 7.05;
    g.add(basin, pool, column, figBody, figHead);
    this.group.add(g);
  }

  /**
   * Ian Hamilton Finlay's 'UNDA' (1987) at [-348.0, -585.0] overlooking the Pacific at ERC/Rady.
   */
  private buildUnda(pos: [number, number], terrain: TerrainSystem, buildings: BuildingSystem): void {
    const [ux, uz] = findOpenSpot(pos[0], pos[1], buildings);
    const uy = terrain.getGroundHeight(ux, uz);
    const g = new THREE.Group();
    g.position.set(ux, uy, uz);
    const granite = new THREE.MeshStandardMaterial({ color: '#c2beb5', roughness: 0.86 });
    for (let i = -2; i <= 2; i++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.45, 2.1), granite);
      slab.position.set(i * 0.45, 0.72, i * 3.1);
      slab.rotation.y = -0.35 + i * 0.08;
      slab.castShadow = true;
      slab.receiveShadow = true;
      g.add(slab);
    }
    this.group.add(g);
  }

  /**
   * Ann Hamilton's 'KAHNOP • TO TELL A STORY' (2023) at [438.2, 258.2] linking Epstein & Trolley.
   */
  private buildKahnop(pos: [number, number], terrain: TerrainSystem, buildings: BuildingSystem): void {
    const [kx, kz] = findOpenSpot(pos[0], pos[1], buildings);
    const ky = terrain.getGroundHeight(kx, kz);
    const g = new THREE.Group();
    g.position.set(kx, ky, kz);
    const granite = new THREE.MeshStandardMaterial({ color: '#b7b2a8', roughness: 0.78 });
    const bronze = new THREE.MeshStandardMaterial({ color: '#786246', metalness: 0.58, roughness: 0.42 });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.52, 8, 20, Math.PI * 1.15), granite);
    arc.rotation.x = Math.PI / 2;
    arc.position.y = 0.48;
    arc.castShadow = true;
    arc.receiveShadow = true;
    const runner = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 12.0), bronze);
    runner.position.set(0, 0.06, 0);
    runner.rotation.y = 0.7;
    g.add(arc, runner);
    this.group.add(g);
  }

  /**
   * Sojourner Truth Statue (Marshall) & Revelle Ship Anchor monuments.
   */
  private buildRevelleExtras(lm: CampusData['landmarks'], terrain: TerrainSystem, buildings: BuildingSystem): void {
    const [tx, tz] = findOpenSpot(...(lm.sojournerTruth ?? [-284.8, -34.9]), buildings);
    const ty = terrain.getGroundHeight(tx, tz);
    const bronze = new THREE.MeshStandardMaterial({ color: '#453b32', metalness: 0.62, roughness: 0.36 });
    const stone = new THREE.MeshStandardMaterial({ color: '#cfc5b4', roughness: 0.88 });
    const truth = new THREE.Group();
    truth.position.set(tx, ty, tz);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.9, 12), stone);
    ped.position.y = 0.45;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.15, 6, 10), bronze);
    body.position.y = 1.65;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), bronze);
    head.position.y = 2.45;
    truth.add(ped, body, head);
    this.group.add(truth);

    const [ax, az] = findOpenSpot(...(lm.revelleAnchor ?? [-421.9, 753.8]), buildings);
    const ay = terrain.getGroundHeight(ax, az);
    const anchor = new THREE.Group();
    anchor.position.set(ax, ay, az);
    const iron = new THREE.MeshStandardMaterial({ color: '#2b3138', metalness: 0.55, roughness: 0.55 });
    const aBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.45, 12), stone);
    aBase.position.y = 0.22;
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.6, 8), iron);
    shank.position.y = 1.65;
    shank.castShadow = true;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 0.18), iron);
    stock.position.y = 2.55;
    const fluke = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.14, 6, 12, Math.PI), iron);
    fluke.rotation.z = Math.PI;
    fluke.position.y = 1.3;
    anchor.add(aBase, shank, stock, fluke);
    this.group.add(anchor);
  }

  /**
   * Iconic circular tiered Revelle Plaza Fountain inside square travertine curb at [-299.1, 716.4].
   */
  private buildRevelleFountain(pos: [number, number], terrain: TerrainSystem, buildings: BuildingSystem): void {
    const [fx, fz] = findOpenSpot(pos[0], pos[1], buildings);
    const fy = terrain.getGroundHeight(fx, fz);

    const g = new THREE.Group();
    g.position.set(fx, fy, fz);
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#d8cfbe', roughness: 0.84 });
    const darkStone = new THREE.MeshStandardMaterial({ color: '#a89e8e', roughness: 0.88 });
    const waterfallMat = new THREE.MeshStandardMaterial({
      color: '#bfe8f2',
      transparent: true,
      opacity: 0.68,
      roughness: 0.18,
    });

    // Square travertine courtyard plinth border matching z18 ortho
    const sqBase = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.36, 17.2), concreteMat);
    sqBase.position.y = 0.18;
    sqBase.receiveShadow = true;
    g.add(sqBase);

    const outerStep = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 8.0, 0.34, 32), darkStone);
    outerStep.position.y = 0.34;
    outerStep.receiveShadow = true;
    g.add(outerStep);

    const outerRim = new THREE.Mesh(new THREE.CylinderGeometry(6.9, 7.2, 0.68, 32), concreteMat);
    outerRim.position.y = 0.62;
    outerRim.castShadow = true;
    outerRim.receiveShadow = true;
    g.add(outerRim);

    const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(6.35, 6.35, 0.14, 32), this.fountainWaterMat);
    waterDisc.position.y = 0.94;
    waterDisc.receiveShadow = true;
    g.add(waterDisc);

    const ped1 = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.25, 1.35, 24), darkStone);
    ped1.position.y = 1.28;
    ped1.castShadow = true;
    const bowlLower = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 1.9, 0.55, 28), concreteMat);
    bowlLower.position.y = 2.02;
    bowlLower.castShadow = true;
    bowlLower.receiveShadow = true;
    const bowlLip = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.16, 8, 28), concreteMat);
    bowlLip.rotation.x = Math.PI / 2;
    bowlLip.position.y = 2.28;
    const bowlWater = new THREE.Mesh(new THREE.CylinderGeometry(3.65, 3.65, 0.1, 28), this.fountainWaterMat);
    bowlWater.position.y = 2.3;
    const sheet = new THREE.Mesh(new THREE.CylinderGeometry(3.62, 3.72, 1.28, 24, 1, true), waterfallMat);
    sheet.position.y = 1.62;
    const plume = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.68, 1.55, 14), waterfallMat);
    plume.position.y = 3.05;
    g.add(ped1, bowlLower, bowlLip, bowlWater, sheet, plume);

    this.group.add(g);
  }

  /**
   * Salk Institute for Biological Studies: Louis Kahn's iconic travertine plaza & narrow
   * "River of Life" reflecting channel aimed west at the Pacific Ocean ([-809.5, -660.7]).
   */
  private buildSalkInstitutePlaza(pos: [number, number], terrain: TerrainSystem): void {
    const [sx, sz] = pos;
    const minX = -874;
    const maxX = -748;
    const minZ = -674.5;
    const maxZ = -646.9;
    const deckY = Math.max(
      terrain.getGroundHeight(maxX, sz),
      terrain.getGroundHeight(sx, sz),
    ) + 0.35;

    const travertineTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#ddd3be';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(110, 98, 80, 0.28)';
      ctx.lineWidth = 2;
      for (let p = 0; p < w; p += 64) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, h);
        ctx.moveTo(0, p);
        ctx.lineTo(w, p);
        ctx.stroke();
      }
    });
    travertineTex.wrapS = THREE.RepeatWrapping;
    travertineTex.wrapT = THREE.RepeatWrapping;
    travertineTex.repeat.set(24, 6);
    const travertineMat = new THREE.MeshStandardMaterial({
      map: travertineTex,
      roughness: 0.82,
    });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#c8bea9', roughness: 0.86 });
    const riverWaterMat = new THREE.MeshStandardMaterial({
      color: '#345e72',
      roughness: 0.1,
      metalness: 0.42,
    });

    const g = new THREE.Group();
    const deckW = maxX - minX;
    const deckD = maxZ - minZ;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 4.5, deckD), travertineMat);
    deck.position.set((minX + maxX) * 0.5, deckY - 2.25, sz);
    deck.receiveShadow = true;
    deck.castShadow = true;
    g.add(deck);
    terrain.addWalkableDeck(minX, maxX, minZ, maxZ, deckY);

    // Razor-thin recessed "River of Life" travertine water slot (~0.48m water width)
    const channelLen = deckW - 14;
    const channelRim = new THREE.Mesh(new THREE.BoxGeometry(channelLen, 0.14, 0.96), concreteMat);
    channelRim.position.set(sx + 2, deckY + 0.03, sz);
    const channelWater = new THREE.Mesh(new THREE.PlaneGeometry(channelLen - 0.4, 0.48), riverWaterMat);
    channelWater.rotation.x = -Math.PI / 2;
    channelWater.position.set(sx + 2, deckY + 0.11, sz);
    g.add(channelRim, channelWater);

    // Flanking low travertine plinth benches along the North & South study towers
    for (const side of [-1, 1]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(deckW - 18, 0.5, 1.4), concreteMat);
      bench.position.set(sx + 1, deckY + 0.25, sz + side * (deckD * 0.5 - 1.3));
      bench.castShadow = true;
      bench.receiveShadow = true;
      g.add(bench);
    }

    // West stepped travertine fountain square head + cantilevered ocean-overlook parapet
    const fountainBox = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.36, 4.4), concreteMat);
    fountainBox.position.set(minX + 10, deckY + 0.18, sz);
    fountainBox.castShadow = true;
    const fountainPool = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), riverWaterMat);
    fountainPool.rotation.x = -Math.PI / 2;
    fountainPool.position.set(minX + 10, deckY + 0.38, sz);
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, deckD), concreteMat);
    parapet.position.set(minX + 0.35, deckY + 0.45, sz);
    parapet.castShadow = true;
    g.add(fountainBox, fountainPool, parapet);

    this.group.add(g);
  }

  /**
   * Triton Track & Field Stadium grandstands, press box, and 4 stadium light towers at [-187.8, -966.3].
   */
  private buildTritonTrackStadium(pos: [number, number], terrain: TerrainSystem): void {
    const [tx, tz] = pos;
    const ty = terrain.getGroundHeight(tx, tz);
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#cfc7b9', roughness: 0.88 });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#9ba3ac', roughness: 0.42, metalness: 0.55 });
    const navyMat = new THREE.MeshStandardMaterial({ color: '#142642', roughness: 0.6 });
    const lampGlow = new THREE.MeshBasicMaterial({ color: '#fff8e2' });

    const g = new THREE.Group();
    g.position.set(tx, ty, tz);

    // West concrete grandstand bleachers + elevated press box (matching z18 ortho)
    for (let row = 0; row < 6; row++) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 68), concreteMat);
      tier.position.set(-46 - row * 1.35, 0.4 + row * 0.55, 0);
      tier.castShadow = true;
      tier.receiveShadow = true;
      g.add(tier);
    }
    const pressBox = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 16), navyMat);
    pressBox.position.set(-54.5, 5.2, 0);
    pressBox.castShadow = true;
    g.add(pressBox);

    // 4 tall stadium floodlight towers
    for (const [lx, lz] of [[-52, -58], [-52, 58], [52, -58], [52, 58]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.46, 26, 8), metalMat);
      pole.position.set(lx, 13, lz);
      pole.castShadow = true;
      const bank = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.8, 5.2), metalMat);
      bank.position.set(lx, 26, lz);
      const bulbs = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.4, 4.6), lampGlow);
      bulbs.position.set(lx, 26, lz);
      g.add(pole, bank, bulbs);
    }

    this.group.add(g);
  }

  /**
   * Canyonview Aquatic Center outdoor 50m Olympic lap pool & diving tower at [497.5, 55.0].
   */
  private buildCanyonviewPools(terrain: TerrainSystem, buildings: BuildingSystem): void {
    const px = 497.5;
    const pz = 55.0;
    if (buildings.isInsideAnyBuilding(px, pz, 8.0)) return;
    const py = terrain.getGroundHeight(px, pz);

    const g = new THREE.Group();
    g.position.set(px, py + 0.08, pz);

    const deckMat = new THREE.MeshStandardMaterial({ color: '#ddd4c4', roughness: 0.88 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#cfc6b8', roughness: 0.86 });
    const poolTex = makePoolWaterTexture();
    const lapPoolMat = new THREE.MeshStandardMaterial({
      map: poolTex,
      roughness: 0.16,
      metalness: 0.18,
    });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(36, 0.4, 52), deckMat);
    deck.position.y = -0.1;
    deck.receiveShadow = true;
    g.add(deck);

    // 50m Olympic lap pool
    const lapPool = new THREE.Mesh(new THREE.PlaneGeometry(24, 30), lapPoolMat);
    lapPool.rotation.x = -Math.PI / 2;
    lapPool.position.set(0, 0.14, 7.5);
    lapPool.receiveShadow = true;
    g.add(lapPool);

    // Starting blocks along south edge
    for (let bx = -10.5; bx <= 10.5; bx += 3.0) {
      const blk = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.65), concreteMat);
      blk.position.set(bx, 0.36, 23.1);
      g.add(blk);
    }

    // Diving well + 10m/5m/3m concrete diving tower on north end
    const diveWell = new THREE.Mesh(new THREE.PlaneGeometry(22, 13), this.fountainWaterMat);
    diveWell.rotation.x = -Math.PI / 2;
    diveWell.position.set(0, 0.14, -16.5);
    g.add(diveWell);

    const towerCol = new THREE.Mesh(new THREE.BoxGeometry(1.8, 8.8, 2.4), concreteMat);
    towerCol.position.set(0, 4.4, -24.2);
    towerCol.castShadow = true;
    const plat10 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 5.2), concreteMat);
    plat10.position.set(0, 8.6, -22.4);
    plat10.castShadow = true;
    const plat5 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 4.4), concreteMat);
    plat5.position.set(-2.2, 5.2, -22.6);
    plat5.castShadow = true;
    g.add(towerCol, plat10, plat5);

    this.group.add(g);
  }

  /**
   * UC San Diego monument signs, Spin e-scooters, wave bike racks, and athletic field props.
   */
  private buildCampusProps(
    campus: CampusData,
    terrain: TerrainSystem,
    buildings: BuildingSystem,
  ): void {
    const signBaseMat = new THREE.MeshStandardMaterial({ color: '#c8bfb0', roughness: 0.88 });
    const signBackMat = new THREE.MeshStandardMaterial({ color: '#142642', roughness: 0.45 });
    const c = campus.landmarks.colleges || {};

    // 1. 8 UC San Diego Navy-and-Gold Campus Monument Signs
    const signs: [string, string, number, number, number][] = [
      ['Library Walk', 'Geisel · Price Center', -8.5, 92, 0],
      ['Price Center', 'Student Union & Plaza', 14, 162, -Math.PI / 2],
      ['Sun God Lawn', 'Stuart Collection · 1983', -174, 290, 0.6],
      ['Warren College', 'Jacobs Engineering Mall', 180, -14, -1.2],
      ['Revelle College', 'Founding College · 1964', (c.revelle?.[0] ?? -324) + 18, (c.revelle?.[1] ?? 721) - 18, 0.6],
      ['John Muir College', 'Middle of Muir · MOM', (c.muir?.[0] ?? -341) + 32, (c.muir?.[1] ?? 363) + 12, 1.1],
      ['Sixth College', 'North Torrey Pines LLN', (c.sixth?.[0] ?? -399) + 36, (c.sixth?.[1] ?? 46) + 20, 1.1],
      ['Central Campus', 'UC San Diego Blue Line', 494, 246, -1.1],
    ];

    for (const [title, sub, rawX, rawZ, rotY] of signs) {
      const [sx, sz] = findOpenSpot(rawX, rawZ, buildings);
      const sy = terrain.getSurfaceHeight(sx, sz);
      const sg = new THREE.Group();
      sg.position.set(sx, sy, sz);
      sg.rotation.y = rotY;

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.42, 0.62), signBaseMat);
      plinth.position.y = 0.21;
      plinth.castShadow = true;

      const faceTex = makeMonumentSignTexture(title, sub);
      const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.42 });
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.85, 1.32, 0.34),
        [signBackMat, signBackMat, signBackMat, signBackMat, faceMat, faceMat],
      );
      body.position.y = 1.08;
      body.castShadow = true;
      sg.add(plinth, body);
      this.group.add(sg);
    }

    // 2. Clusters of orange Spin e-scooters & brushed-steel wave bike racks (merged for draw-call speed)
    const scooterGeos: THREE.BufferGeometry[] = [];
    const scooterDarkGeos: THREE.BufferGeometry[] = [];
    const rackGeos: THREE.BufferGeometry[] = [];

    const addScooter = (x: number, z: number, yaw: number) => {
      if (buildings.isInsideAnyBuilding(x, z, 1.0)) return;
      const y = terrain.getSurfaceHeight(x, z);
      const m = new THREE.Matrix4()
        .makeRotationY(yaw)
        .setPosition(x, y, z);

      const deck = new THREE.BoxGeometry(0.18, 0.06, 0.85);
      deck.translate(0, 0.14, 0);
      deck.applyMatrix4(m);
      scooterDarkGeos.push(deck);

      const stem = new THREE.CylinderGeometry(0.028, 0.032, 0.98, 6);
      stem.rotateX(-0.14);
      stem.translate(0, 0.62, 0.32);
      stem.applyMatrix4(m);
      scooterGeos.push(stem);

      const bar = new THREE.BoxGeometry(0.42, 0.04, 0.05);
      bar.translate(0, 1.1, 0.26);
      bar.applyMatrix4(m);
      scooterDarkGeos.push(bar);

      for (const wz of [-0.36, 0.36]) {
        const w = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 8);
        w.rotateZ(Math.PI / 2);
        w.translate(0, 0.11, wz);
        w.applyMatrix4(m);
        scooterDarkGeos.push(w);
      }
    };

    const scooterSpots: [number, number, number][] = [
      [-9.8, 56, 0.3], [-9.2, 56.6, 0.4], [-8.6, 55.8, 0.25],
      [10.8, 56, -0.35], [11.4, 56.5, -0.25],
      [-5.6, 118, 1.4], [-5.8, 119.1, 1.5],
      [7.4, 195, -1.5], [7.6, 196.1, -1.4],
      [31, 168, 0.8], [32.1, 167.4, 0.9],
      [194, -22, 0.2], [195.1, -22.5, 0.3],
    ];
    for (const [sx, sz, syaw] of scooterSpots) addScooter(sx, sz, syaw);

    const addBikeRack = (x: number, z: number, yaw: number) => {
      if (buildings.isInsideAnyBuilding(x, z, 1.4)) return;
      const y = terrain.getSurfaceHeight(x, z);
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
      for (let i = -2; i <= 2; i++) {
        const hoop = new THREE.TorusGeometry(0.42, 0.035, 6, 12, Math.PI);
        hoop.rotateY(Math.PI / 2);
        hoop.translate(i * 0.65, 0.42, 0);
        hoop.applyMatrix4(m);
        rackGeos.push(hoop);
      }
      const rail = new THREE.BoxGeometry(3.2, 0.05, 0.14);
      rail.translate(0, 0.025, 0);
      rail.applyMatrix4(m);
      rackGeos.push(rail);
    };

    for (const [rx, rz, ryaw] of [
      [-12.5, 48, 0],
      [12.5, 48, 0],
      [26, 152, Math.PI / 2],
      [10, 360, 0],
      [-178, 286, 0.6],
    ] as [number, number, number][]) {
      addBikeRack(rx, rz, ryaw);
    }

    // 3. Soccer goals & aluminum bleachers on RIMAC Field + Warren Field, and Muir Tennis nets
    const goalGeos: THREE.BufferGeometry[] = [];
    const addSoccerGoal = (x: number, z: number, yaw: number) => {
      const y = terrain.getGroundHeight(x, z);
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
      const w = 7.3;
      const h = 2.45;
      const bar = new THREE.BoxGeometry(w, 0.14, 0.14);
      bar.translate(0, h, 0);
      bar.applyMatrix4(m);
      goalGeos.push(bar);
      for (const px of [-w * 0.5, w * 0.5]) {
        const post = new THREE.BoxGeometry(0.14, h, 0.14);
        post.translate(px, h * 0.5, 0);
        post.applyMatrix4(m);
        goalGeos.push(post);
      }
    };
    addSoccerGoal(-193, -782, 0);
    addSoccerGoal(-193, -554, Math.PI);
    addSoccerGoal(666, 46, 0);
    addSoccerGoal(666, 182, Math.PI);

    // Muir Tennis Court nets (4 courts spanning X around z = 362)
    for (const tx of [-534, -508, -482, -456]) {
      const ty = terrain.getGroundHeight(tx, 362);
      const m = new THREE.Matrix4().setPosition(tx, ty, 362);
      const net = new THREE.BoxGeometry(11.2, 0.92, 0.08);
      net.translate(0, 0.52, 0);
      net.applyMatrix4(m);
      goalGeos.push(net);
      for (const px of [-5.7, 5.7]) {
        const p = new THREE.CylinderGeometry(0.06, 0.06, 1.05, 6);
        p.translate(px, 0.52, 0);
        p.applyMatrix4(m);
        rackGeos.push(p);
      }
    }

    // RIMAC Field aluminum bleachers along west sideline
    for (let row = 0; row < 4; row++) {
      const bx = -268 - row * 1.1;
      const by = terrain.getGroundHeight(bx, -665) + 0.45 + row * 0.55;
      const bench = new THREE.BoxGeometry(0.75, 0.16, 48);
      bench.translate(bx, by, -665);
      rackGeos.push(bench);
    }

    const stripToPosNorm = (geos: THREE.BufferGeometry[], mat: THREE.Material, cast = true) => {
      if (!geos.length) return;
      const clean = geos.map((g) => (g.index ? g.toNonIndexed() : g));
      clean.forEach((g) => {
        if (g.hasAttribute('uv')) g.deleteAttribute('uv');
      });
      const merged = mergeGeometries(clean, false);
      geos.forEach((g) => g.dispose());
      clean.forEach((g) => g.dispose());
      if (!merged) return;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };

    stripToPosNorm(scooterGeos, new THREE.MeshStandardMaterial({ color: '#ff5a1f', roughness: 0.42 }));
    stripToPosNorm(scooterDarkGeos, new THREE.MeshStandardMaterial({ color: '#1f242c', roughness: 0.6 }));
    stripToPosNorm(rackGeos, new THREE.MeshStandardMaterial({ color: '#b8c0c8', roughness: 0.35, metalness: 0.72 }));
    stripToPosNorm(goalGeos, new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.45 }));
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

    // Torrey Pines Gliderport cliffside observation deck, Cliffhanger Café shack, windsock & sailplanes
    const gx = -1145;
    const gz = -980;
    const gy = terrain.getGroundHeight(gx, gz);
    const gp = new THREE.Group();
    gp.position.set(gx, gy, gz);

    const timberMat = new THREE.MeshStandardMaterial({ color: '#9c734e', roughness: 0.84 });
    const whiteGlassMat = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.22, metalness: 0.15 });
    const deckPlat = new THREE.Mesh(new THREE.BoxGeometry(11, 0.45, 7.5), timberMat);
    deckPlat.position.y = 0.22;
    deckPlat.receiveShadow = true;
    gp.add(deckPlat);

    const shack = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.9, 3.6), timberMat);
    shack.position.set(2.4, 1.6, -1.2);
    shack.castShadow = true;
    const shackRoof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 4.4), concreteMat);
    shackRoof.position.set(2.4, 3.15, -1.2);
    shackRoof.rotation.x = 0.1;
    gp.add(shack, shackRoof);

    // Rustic wooden cliffside posts along bluff edge
    for (let pz = -14; pz <= 14; pz += 4) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.05, 6), timberMat);
      post.position.set(-7.5, 0.5, pz);
      gp.add(post);
    }

    // 2 parked white high-aspect-ratio fiberglass sailplanes on the launch bluff
    for (const [sx, sz, srot] of [[-12, -16, 1.2], [-16, 12, 1.45]]) {
      const plane = new THREE.Group();
      plane.position.set(sx, 0.45, sz);
      plane.rotation.y = srot;
      const fuse = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 4.4, 6, 10), whiteGlassMat);
      fuse.rotation.x = Math.PI / 2;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.08, 0.72), whiteGlassMat);
      wing.position.set(0, 0.18, 0.2);
      wing.castShadow = true;
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.55), whiteGlassMat);
      tail.position.set(0, 0.52, -2.2);
      const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 0.42), whiteGlassMat);
      hStab.position.set(0, 0.95, -2.25);
      plane.add(fuse, wing, tail, hStab);
      gp.add(plane);
    }

    // 2 colorful laid-out paraglider wings on the bluff launch apron
    for (const [px, pz, col, prot] of [[-6, 16, '#e6513a', 0.4], [-22, -4, '#00629b', -0.2]] as [number, number, string, number][]) {
      const wingMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.72, side: THREE.DoubleSide });
      const chute = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 1.6, 10, 1, true, -0.8, 1.6), wingMat);
      chute.rotation.z = Math.PI / 2;
      chute.rotation.y = prot;
      chute.scale.set(1, 0.22, 1);
      chute.position.set(px, 0.25, pz);
      gp.add(chute);
    }

    const poleMat = new THREE.MeshStandardMaterial({ color: '#d8dee4', roughness: 0.4, metalness: 0.5 });
    const sockMat = new THREE.MeshStandardMaterial({ color: '#ff6a26', roughness: 0.72, side: THREE.DoubleSide });
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.2, 8), poleMat);
    mast.position.set(-4.2, 3.1, -2.5);
    mast.castShadow = true;
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 1.9, 10, 1, true), sockMat);
    sock.rotation.z = Math.PI * 0.42;
    sock.position.set(-3.2, 5.8, -2.5);
    gp.add(mast, sock);

    this.group.add(gp);
  }

  update(timeSec: number, nightFactor: number): void {
    this.geiselGlassMat.emissiveIntensity = 0.08 + nightFactor * 1.35;
    this.fallenStarWindowMat.emissiveIntensity = 0.18 + nightFactor * 1.25;
    this.lampBulbMat.emissiveIntensity = 0.15 + nightFactor * 2.1;
    this.vicesNeonMat.emissiveIntensity = 0.55 + nightFactor * 1.15 + Math.sin(timeSec * 2.1) * 0.14;

    // Animated Morse-code pulse ("WHAT HATH GOD WROUGHT") atop Mark Bradford's tower
    const morsePattern = [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0];
    const mStep = Math.floor(timeSec * 4.5) % morsePattern.length;
    this.morseBeaconMat.emissiveIntensity = (0.35 + nightFactor * 1.8) * (morsePattern[mStep] ? 1.5 : 0.2);

    for (let idx = 0; idx < this.trolleys.length; idx++) {
      const tr = this.trolleys[idx];
      const offset = idx * tr.totalLen * 0.45;
      const cycle = (timeSec * 15 + offset) % (tr.totalLen * 2);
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
