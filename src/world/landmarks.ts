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
      grad.addColorStop(1, '#18242e');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 8, 10, pw - 16, h - 20);

      // Subtle glass sheen diagonal
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath();
      ctx.moveTo(x + 12, 14);
      ctx.lineTo(x + pw * 0.65, 14);
      ctx.lineTo(x + 12, h * 0.6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 252, 246, 0.94)';
      ctx.font = '600 44px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(word, x + pw * 0.5, h * 0.48);

      // Door horizontal push bar / transom
      ctx.fillStyle = 'rgba(22, 20, 18, 0.68)';
      ctx.fillRect(x + 8, h * 0.68, pw - 16, 10);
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

    this.buildGeiselLibrary(campus.landmarks.geisel, terrain, buildings, textures);
    this.buildSunGod(campus.landmarks.sunGod, terrain);
    this.buildFallenStar(campus.landmarks.fallenStar, campus.landmarks.jacobsHall, terrain, buildings);
    this.buildBear(campus.landmarks.bear, terrain);
    this.buildSnakePath(campus.snakePath, terrain, textures);
    this.buildSilentTree(campus.landmarks.silentTree, terrain);
    this.buildVioletVForms(campus.landmarks.violetV, terrain);
    this.buildGeiselMemorial(campus.landmarks.geiselMemorial, terrain);
    this.buildVicesAndVirtues(terrain, buildings);
    this.buildLaJollaProject(terrain, buildings);
    this.buildRevelleFountain(terrain, buildings);
    this.buildCanyonviewPools(terrain, buildings);
    this.buildPriceCenterFountain(campus.landmarks, terrain, buildings);
    this.buildLibraryWalkProps(campus.landmarks.libraryWalkPts, terrain, buildings);
    this.buildEpsteinAmphitheater(campus.landmarks.epstein, terrain);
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

    // Bold cantilevered precast entrance canopy
    const portalCanopy = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.55, 5.2), concreteMat);
    portalCanopy.position.set(0, entryY - forumY + 4.65, 20.6);
    portalCanopy.castShadow = true;
    portalCanopy.receiveShadow = true;
    geisel.add(portalCanopy);

    // John Baldessari's iconic READ / WRITE / THINK / DREAM colored glass entrance portal
    const portalFrame = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.1, 0.28), bronzeMat);
    portalFrame.position.set(0, entryY - forumY + 2.05, 21.3);
    geisel.add(portalFrame);

    const baldessariTex = makeBaldessariPortalTexture();
    const baldessariMat = new THREE.MeshStandardMaterial({
      map: baldessariTex,
      emissiveMap: baldessariTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.24,
      roughness: 0.16,
      metalness: 0.22,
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

    // Collide only with the core & entrance interior so players walk onto Forum and under the piers
    buildings.addColliderPoly(
      [
        [gx - 8.3, gz - 8.3],
        [gx + 8.3, gz - 8.3],
        [gx + 8.3, gz + 10],
        [gx + 6.1, gz + 10],
        [gx + 6.1, gz + 21.5],
        [gx - 6.1, gz + 21.5],
        [gx - 6.1, gz + 10],
        [gx - 8.3, gz + 10],
      ],
      forumY + 14,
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

    // Spiraling ivy vine clusters & California poppies along the concrete arch and plinth bed
    for (let i = 0; i < 20; i++) {
      const t = 0.06 + (i / 19) * 0.88;
      const pt = archCurve.getPoint(t);
      const ang = i * 1.15;
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), vineMat);
      leaf.position.set(pt.x + Math.cos(ang) * 0.65, pt.y + Math.sin(ang) * 0.25, Math.sin(ang) * 0.65);
      leaf.scale.set(1.25, 0.8, 1.25);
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

    // Lush rooftop garden deck + wooden pergola + planters
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(13.5, 0.65, 10.5),
      new THREE.MeshStandardMaterial({ color: '#6b944e', roughness: 0.92 }),
    );
    deck.position.set(2.4, 0.32, -2.5);
    deck.receiveShadow = true;
    g.add(deck);

    // Garden shrubs along roof terrace + wooden pergola & white garden rail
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

    const cedarMat = new THREE.MeshStandardMaterial({ color: '#9c6e46', roughness: 0.82 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.72 });
    for (const px of [1.5, 6.5]) {
      for (const pz of [-5.8, -1.2]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.16), cedarMat);
        post.position.set(px, 1.95, pz);
        g.add(post);
      }
    }
    for (let bx = 1.5; bx <= 6.5; bx += 0.82) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 5.4), cedarMat);
      rafter.position.set(bx, 3.32, -3.5);
      g.add(rafter);
    }
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.09, 0.09), railMat);
    frontRail.position.set(2.4, 1.45, 2.7);
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 10.5), railMat);
    sideRail.position.set(-4.3, 1.45, -2.5);
    g.add(frontRail, sideRail);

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

      positions.push(lx, terrain.getGroundHeight(lx, lz) + 0.085, lz);
      positions.push(rx, terrain.getGroundHeight(rx, rz) + 0.085, rz);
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

  private buildPriceCenterFountain(
    lm: CampusData['landmarks'],
    terrain: TerrainSystem,
    buildings: BuildingSystem,
  ): void {
    const concrete = new THREE.MeshStandardMaterial({ color: '#d8cebe', roughness: 0.86 });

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
    for (const [rx, rz, width, depth] of pools) {
      const x = rx + baseDx;
      const z = rz + baseDz;
      if (buildings.isInsideAnyBuilding(x, z, 1.5)) continue;
      const grade = terrain.getGroundHeight(x, z);
      const basin = new THREE.Mesh(new THREE.BoxGeometry(width, 1.45, depth), concrete);
      basin.position.set(x, grade - 0.36, z);
      basin.receiveShadow = true;
      basin.castShadow = true;
      const surface = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.5, depth - 0.5), this.fountainWaterMat);
      surface.rotateX(-Math.PI / 2);
      surface.position.set(x, grade + 0.38, z);
      surface.receiveShadow = true;
      this.group.add(basin, surface);
    }

    // Bronze King Triton Statue in Price Center Plaza (verified clear of buildings)
    const kx = fx + 28;
    const kz = fz - 25;
    if (!buildings.isInsideAnyBuilding(kx, kz, 2.0)) {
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
    }

    // Warm sandstone terrace deck bridging Library Walk into Price Center Plaza
    const plazaY = terrain.getGroundHeight(fx + 22, fz - 22) + 0.14;
    const plazaDeck = new THREE.Mesh(
      new THREE.BoxGeometry(34, 1.4, 34),
      new THREE.MeshStandardMaterial({ color: '#d8cdbc', roughness: 0.9 }),
    );
    plazaDeck.position.set(fx + 22, plazaY - 0.7, fz - 22);
    plazaDeck.receiveShadow = true;
    this.group.add(plazaDeck);
    terrain.addWalkableDeck(fx + 5, fx + 39, fz - 39, fz - 5, plazaY);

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

    // Outdoor Price Center courtyard café umbrella tables
    const umbrellaColors = ['#00629b', '#e8b620', '#c85a3e', '#2f827c'];
    const tableMat = new THREE.MeshStandardMaterial({ color: '#f2ece2', roughness: 0.65 });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#384048', roughness: 0.5, metalness: 0.5 });
    [
      [fx + 18, fz - 22],
      [fx + 24, fz - 14],
      [fx + 35, fz - 16],
      [fx + 38, fz - 28],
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
        new THREE.ConeGeometry(1.65, 0.62, 8),
        new THREE.MeshStandardMaterial({ color: umbrellaColors[i % umbrellaColors.length], roughness: 0.82 }),
      );
      shade.position.y = 2.48;
      shade.castShadow = true;
      tGrp.add(top, pole, shade);
      this.group.add(tGrp);
    });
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
    g.rotation.y = -0.35;

    const concreteMat = new THREE.MeshStandardMaterial({ color: '#dcd3c4', roughness: 0.88 });
    const stageDeckMat = new THREE.MeshStandardMaterial({ color: '#6e523e', roughness: 0.84 });
    const timberMat = new THREE.MeshStandardMaterial({ color: '#b88252', roughness: 0.72 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#2b333d', roughness: 0.42, metalness: 0.6 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: '#72a04f', roughness: 0.92 });
    const stageGlowMat = new THREE.MeshStandardMaterial({
      color: '#fff4d4',
      emissive: new THREE.Color('#ffd37e'),
      emissiveIntensity: 0.45,
    });

    // Raised performance stage + acoustic timber back wall
    const stage = new THREE.Mesh(new THREE.BoxGeometry(30, 1.8, 17), stageDeckMat);
    stage.position.set(0, 0.9, -18);
    stage.receiveShadow = true;
    stage.castShadow = true;
    g.add(stage);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(27, 10.6, 1.6), concreteMat);
    backWall.position.set(0, 5.3, -26.2);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    g.add(backWall);

    // Sculpted curving winged acoustic canopy shell (Epstein's iconic soaring butterfly roof)
    const shellShape = new THREE.Shape();
    shellShape.moveTo(-17, 0);
    shellShape.quadraticCurveTo(0, 3.4, 17, 0);
    shellShape.lineTo(15.8, -0.82);
    shellShape.quadraticCurveTo(0, 2.35, -15.8, -0.82);
    shellShape.closePath();
    const shellGeo = new THREE.ExtrudeGeometry(shellShape, {
      depth: 19,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    });
    shellGeo.translate(0, 0, -9.5);
    const canopy = new THREE.Mesh(shellGeo, timberMat);
    canopy.position.set(0, 9.6, -17.5);
    canopy.rotation.x = -0.14;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    g.add(canopy);

    const roofCap = new THREE.Mesh(shellGeo.clone(), steelMat);
    roofCap.scale.set(1.01, 0.32, 1.01);
    roofCap.position.set(0, 9.85, -17.5);
    roofCap.rotation.x = -0.14;
    g.add(roofCap);

    // Steel structural spine & V-columns supporting the winged roof
    for (const sx of [-12.5, 12.5]) {
      for (const tilt of [-0.16, 0.16]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 10.6, 10), steelMat);
        col.position.set(sx + tilt * 3.5, 5.1, -22.2);
        col.rotation.z = -tilt;
        col.castShadow = true;
        g.add(col);
      }
    }

    // Subtle warm proscenium lighting bar beneath canopy
    const rigBar = new THREE.Mesh(new THREE.BoxGeometry(20, 0.22, 0.25), stageGlowMat);
    rigBar.position.set(0, 9.8, -11.5);
    g.add(rigBar);

    // Terraced semi-circular concrete & grassy lawn amphitheater seating tiers
    for (let tier = 0; tier < 6; tier++) {
      const r = 17 + tier * 6.2;
      const h = 0.65 + tier * 0.72;
      const arc = new THREE.Mesh(
        new THREE.CylinderGeometry(r + 5.2, r + 5.8, h, 30, 1, false, -Math.PI * 0.44, Math.PI * 0.88),
        tier % 2 === 0 ? lawnMat : concreteMat,
      );
      arc.position.set(0, h * 0.5, -14);
      arc.receiveShadow = true;
      g.add(arc);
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
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#00629b', roughness: 0.42, metalness: 0.25 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#333d47', roughness: 0.45, metalness: 0.55 });

    // Twin outer side platforms flanking the 9.8m unified viaduct so trolleys glide unobstructed between them!
    for (const side of [-1, 1]) {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.95, 52), platMat);
      plat.position.set(side * 6.3, 0.45, 0);
      plat.receiveShadow = true;
      plat.castShadow = true;
      station.add(plat);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 44), canopyMat);
      roof.position.set(side * 6.3, 4.95, 0);
      roof.castShadow = true;
      station.add(roof);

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

    const redMat = new THREE.MeshStandardMaterial({ color: '#cf2433', roughness: 0.38, metalness: 0.22 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3f5f7', roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#243a4d', roughness: 0.15, metalness: 0.48 });

    // Spawn 2-car red MTS San Diego Trolley trains on both NB & SB tracks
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

      for (const offset of [-9.5, 9.5]) {
        const car = new THREE.Mesh(new THREE.BoxGeometry(2.85, 3.15, 17.5), redMat);
        car.position.set(0, 1.72, offset);
        car.castShadow = true;

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.91, 0.45, 17.52), whiteMat);
        stripe.position.set(0, 2.22, offset);

        const win = new THREE.Mesh(new THREE.BoxGeometry(2.89, 1.05, 15.2), glassMat);
        win.position.set(0, 2.02, offset);

        trolley.add(car, stripe, win);
      }

      const frontLamp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.32, 0.2), headlight);
      frontLamp.position.set(0, 1.15, 18.3);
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
    const friezeW = 21.0;
    const friezeD = 38.6;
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
   * architectural blocks arranged on the lawn between Revelle and Muir.
   */
  private buildLaJollaProject(terrain: TerrainSystem, buildings: BuildingSystem): void {
    const [lx, lz] = findOpenSpot(-356, 565, buildings);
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
   * Iconic circular tiered Revelle Plaza Fountain at [-322.0, 730.9].
   */
  private buildRevelleFountain(terrain: TerrainSystem, buildings: BuildingSystem): void {
    const fx = -322.0;
    const fz = 730.9;
    if (buildings.isInsideAnyBuilding(fx, fz, 4.0)) return;
    const fy = terrain.getGroundHeight(fx, fz);

    const g = new THREE.Group();
    g.position.set(fx, fy, fz);
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#dcd2c2', roughness: 0.86 });
    const darkStone = new THREE.MeshStandardMaterial({ color: '#a89e8e', roughness: 0.9 });

    const outerRim = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 8.0, 0.75, 28), concreteMat);
    outerRim.position.y = 0.37;
    outerRim.castShadow = true;
    outerRim.receiveShadow = true;
    g.add(outerRim);

    const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 0.14, 28), this.fountainWaterMat);
    waterDisc.position.y = 0.74;
    waterDisc.receiveShadow = true;
    g.add(waterDisc);

    const ped1 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 1.1, 20), darkStone);
    ped1.position.y = 0.95;
    ped1.castShadow = true;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 1.6, 0.65, 20), concreteMat);
    bowl.position.y = 1.65;
    bowl.castShadow = true;
    const plume = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.75, 1.6, 12),
      new THREE.MeshStandardMaterial({ color: '#bce9f5', transparent: true, opacity: 0.72, roughness: 0.2 }),
    );
    plume.position.y = 2.65;
    g.add(ped1, bowl, plume);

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

    // Torrey Pines Gliderport cliffside observation deck & windsock at [-1145, -980]
    const gx = -1145;
    const gz = -980;
    const gy = terrain.getGroundHeight(gx, gz);
    const gp = new THREE.Group();
    gp.position.set(gx, gy, gz);

    const timberMat = new THREE.MeshStandardMaterial({ color: '#9c734e', roughness: 0.84 });
    const deckPlat = new THREE.Mesh(new THREE.BoxGeometry(10, 0.45, 7), timberMat);
    deckPlat.position.y = 0.22;
    deckPlat.receiveShadow = true;
    gp.add(deckPlat);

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
