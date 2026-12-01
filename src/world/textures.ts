import * as THREE from 'three';
import type { BuildingStyle } from './types';

export interface FacadeTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

export interface ProceduralTextures {
  facades: Record<BuildingStyle, FacadeTextureSet>;
  geiselGlass: FacadeTextureSet;
  geiselConcrete: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  paver: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  asphalt: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  snakeMosaic: THREE.CanvasTexture;
  eucLeaf: THREE.CanvasTexture;
  pineLeaf: THREE.CanvasTexture;
  palmFrond: THREE.CanvasTexture;
  barkEuc: THREE.CanvasTexture;
  barkPine: THREE.CanvasTexture;
  barkPalm: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  rx = 1,
  ry = 1,
  srgb = true,
  clamp = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeRand(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

interface FacadePalette {
  wallBase: string;
  wallAlt: string;
  spandrel: string;
  trim: string;
  frameColor: string;
  glassTop: string;
  glassMid: string;
  glassBot: string;
  cols: number;
  rows: number;
}

// Sun-drenched La Jolla California UCSD architectural palettes
const PALETTES: Record<BuildingStyle, FacadePalette> = {
  brutalist: {
    // Muir, APM, Peterson, Mandeville, York — sun-bleached board-formed warm concrete
    wallBase: '#d6cfc2',
    wallAlt: '#ccc4b6',
    spandrel: '#bfb6a6',
    trim: '#a79e8e',
    frameColor: '#4c4943',
    glassTop: '#5e8199',
    glassMid: '#3a556a',
    glassBot: '#293e4f',
    cols: 6,
    rows: 4,
  },
  terracotta: {
    // Price Center, Center Hall, CSE, Student Services, Warren Lecture — warm stucco & ochre
    wallBase: '#dfb997',
    wallAlt: '#d4ab87',
    spandrel: '#ebe0cf',
    trim: '#c2805b',
    frameColor: '#6d5446',
    glassTop: '#6e97b3',
    glassMid: '#466a85',
    glassBot: '#314c61',
    cols: 6,
    rows: 4,
  },
  sandstone: {
    // Classic coastal La Jolla academic stucco / travertine
    wallBase: '#e4dac9',
    wallAlt: '#d9cebc',
    spandrel: '#cfc2ad',
    trim: '#bba990',
    frameColor: '#6e6254',
    glassTop: '#7098b3',
    glassMid: '#4a6f87',
    glassBot: '#335064',
    cols: 5,
    rows: 4,
  },
  modern: {
    // Sixth College NTPLLN, Franklin Antonio, Design & Innovation, Ridge Walk North towers
    // Bright coastal glass + crisp pale concrete spandrels + warm cedar louver fins
    wallBase: '#d8dce0',
    wallAlt: '#cbd1d7',
    spandrel: '#e5e7ea',
    trim: '#b07b4f',
    frameColor: '#4c5864',
    glassTop: '#96c2de',
    glassMid: '#6898b8',
    glassBot: '#4c7794',
    cols: 6,
    rows: 4,
  },
  athletic: {
    // RIMAC, Canyonview, Main Gym — crisp architectural concrete & silver steel panels
    wallBase: '#ced4da',
    wallAlt: '#c1c8d0',
    spandrel: '#aeb7c0',
    trim: '#8d99a6',
    frameColor: '#46515c',
    glassTop: '#79a4c2',
    glassMid: '#517894',
    glassBot: '#3a5970',
    cols: 4,
    rows: 3,
  },
  residential: {
    // ERC Mesa, Marshall, Seventh, Warren, Revelle dorms — bright coastal cream stucco & balconies
    wallBase: '#e6dfd3',
    wallAlt: '#dbd2c3',
    spandrel: '#cec2b0',
    trim: '#a98c6f',
    frameColor: '#62564b',
    glassTop: '#769cb5',
    glassMid: '#4f738a',
    glassBot: '#385468',
    cols: 5,
    rows: 4,
  },
  parking: {
    // Hopkins, Gilman, Pangea, Osler, Scholars — clean light-concrete spandrel decks
    wallBase: '#cfc9be',
    wallAlt: '#c5bfb4',
    spandrel: '#dcd6cb',
    trim: '#aba498',
    frameColor: '#5c5852',
    glassTop: '#3e454d',
    glassMid: '#2d333a',
    glassBot: '#21262c',
    cols: 4,
    rows: 4,
  },
  research: {
    // Jacobs Hall, Atkinson (Calit2), Bioengineering, SDSC, Natural Sciences
    wallBase: '#d8dbde',
    wallAlt: '#cccfd4',
    spandrel: '#bfc5cc',
    trim: '#8c96a1',
    frameColor: '#4a5560',
    glassTop: '#81b0cf',
    glassMid: '#5685a6',
    glassBot: '#3e6682',
    cols: 6,
    rows: 4,
  },
};

function addSubtleGrain(
  ctx: CanvasRenderingContext2D,
  size: number,
  rand: () => number,
  strength: number,
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 3;
    const h = 1 + rand() * 2;
    const light = rand() > 0.5;
    ctx.fillStyle = light
      ? `rgba(255,252,245,${(rand() * strength).toFixed(3)})`
      : `rgba(40,35,30,${(rand() * strength).toFixed(3)})`;
    ctx.fillRect(x, y, w, h);
  }
}

function makeFacadeSet(style: BuildingStyle): FacadeTextureSet {
  const p = PALETTES[style];
  const size = 1024;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);
  const [cRough, rCtx] = makeCanvas(size, size);
  const [cEmis, eCtx] = makeCanvas(size, size);

  const rand = makeRand(style.length * 9173 + style.charCodeAt(0) * 131 + 42);

  // Base fill
  ctx.fillStyle = p.wallBase;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#c8c8c8'; // raised wall surface
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = style === 'modern' ? '#b8b8b8' : '#dcdcdc'; // matte masonry/stucco
  rCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const rowH = size / p.rows;
  const colW = size / p.cols;

  // Story bands, spandrels, concrete formwork & subtle plaster grain
  for (let r = 0; r < p.rows; r++) {
    const y0 = r * rowH;
    ctx.fillStyle = r % 2 === 0 ? p.wallBase : p.wallAlt;
    ctx.fillRect(0, y0, size, rowH);

    // Architectural concrete spandrel & shadow reveal between stories
    ctx.fillStyle = p.spandrel;
    ctx.fillRect(0, y0, size, style === 'modern' ? 32 : 24);
    ctx.fillStyle = 'rgba(30, 36, 44, 0.14)';
    ctx.fillRect(0, y0 + (style === 'modern' ? 32 : 24), size, 8);

    bCtx.fillStyle = '#e8e8e8';
    bCtx.fillRect(0, y0, size, style === 'modern' ? 32 : 24);
    bCtx.fillStyle = '#707070';
    bCtx.fillRect(0, y0 + (style === 'modern' ? 32 : 24), size, 6);

    if (style === 'brutalist') {
      // Board-formed horizontal formwork grooves + cantilevered concrete sun-eyebrow
      for (let by = y0 + 4; by < y0 + rowH; by += 18) {
        ctx.fillStyle = 'rgba(60, 54, 46, 0.05)';
        ctx.fillRect(0, by, size, 2);
        bCtx.fillStyle = '#b4b4b4';
        bCtx.fillRect(0, by, size, 2);
      }
      ctx.fillStyle = p.trim;
      ctx.fillRect(0, y0 + 24, size, 16);
      ctx.fillStyle = 'rgba(28, 26, 24, 0.22)';
      ctx.fillRect(0, y0 + 40, size, 14);
      bCtx.fillStyle = '#ffffff';
      bCtx.fillRect(0, y0 + 24, size, 16);
    } else if (style === 'terracotta') {
      // Crisp precast sandstone stringcourse + warm terracotta panel reveals
      ctx.fillStyle = p.spandrel;
      ctx.fillRect(0, y0, size, 28);
      ctx.fillStyle = p.trim;
      ctx.fillRect(0, y0 + rowH - 12, size, 12);
    } else if (style === 'athletic') {
      // Vertical architectural metal rib seams
      for (let x = 0; x < size; x += 24) {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x, y0, 4, rowH);
        ctx.fillStyle = 'rgba(0,0,0,0.05)';
        ctx.fillRect(x + 4, y0, 2, rowH);
      }
    }
  }

  // Vertical architectural pilasters between structural bays
  for (let c = 0; c < p.cols; c++) {
    const x0 = c * colW;
    if (style === 'brutalist' || style === 'sandstone' || style === 'terracotta') {
      ctx.fillStyle = 'rgba(255, 250, 240, 0.14)';
      ctx.fillRect(x0, 0, 10, size);
      ctx.fillStyle = 'rgba(35, 32, 28, 0.08)';
      ctx.fillRect(x0 + 10, 0, 5, size);
      bCtx.fillStyle = '#e4e4e4';
      bCtx.fillRect(x0, 0, 12, size);
    } else {
      ctx.fillStyle = 'rgba(30, 38, 46, 0.08)';
      ctx.fillRect(x0, 0, 4, size);
    }
  }

  addSubtleGrain(ctx, size, rand, 0.032, 4200);
  addSubtleGrain(bCtx, size, rand, 0.05, 2400);

  // Recessed windows, glazing gradients, blinds, louvers, balconies & interior glow
  for (let r = 0; r < p.rows; r++) {
    for (let c = 0; c < p.cols; c++) {
      const y0 = r * rowH;
      const x0 = c * colW;

      if (style === 'parking') {
        const bayX = x0 + 14;
        const bayY = y0 + 46;
        const bayW = colW - 28;
        const bayH = rowH - 102;
        // Shadowed open parking deck bay
        const g = ctx.createLinearGradient(bayX, bayY, bayX, bayY + bayH);
        g.addColorStop(0, '#1f252c');
        g.addColorStop(0.65, '#343c44');
        g.addColorStop(1, '#4c5258');
        ctx.fillStyle = g;
        ctx.fillRect(bayX, bayY, bayW, bayH);
        bCtx.fillStyle = '#242424';
        bCtx.fillRect(bayX, bayY, bayW, bayH);

        // Concrete structural columns & safety railing cables
        ctx.fillStyle = p.spandrel;
        ctx.fillRect(x0, y0 + rowH - 56, colW, 56);
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.fillRect(bayX, bayY, bayW, 14);
        // Subtle ceiling fluorescent tubes at night
        if (rand() > 0.35) {
          eCtx.fillStyle = '#fff0cb';
          eCtx.fillRect(bayX + bayW * 0.18, bayY + 10, bayW * 0.64, 9);
        }
        continue;
      }

      const padX =
        style === 'modern' ? 8 : style === 'research' ? 10 : style === 'brutalist' ? 14 : 26;
      const padTop =
        style === 'modern' ? 40 : style === 'brutalist' ? 56 : style === 'research' ? 38 : 48;
      const padBot =
        style === 'modern' ? 14 : style === 'brutalist' ? 34 : style === 'residential' ? 36 : 38;

      const wx = x0 + padX;
      const wy = y0 + padTop;
      const ww = colW - padX * 2;
      const wh = rowH - padTop - padBot;

      // Deep recessed window jamb shadow + architectural sill
      ctx.fillStyle = 'rgba(26, 30, 36, 0.28)';
      ctx.fillRect(wx - 7, wy - 7, ww + 14, wh + 14);
      ctx.fillStyle = p.frameColor;
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

      // Sunlit sill highlight beneath window
      ctx.fillStyle = 'rgba(255, 252, 245, 0.45)';
      ctx.fillRect(wx - 6, wy + wh + 4, ww + 12, 7);

      // Bump: deeply recessed glazing
      bCtx.fillStyle = '#383838';
      bCtx.fillRect(wx, wy, ww, wh);
      // Roughness: glossy reflective glass panes!
      rCtx.fillStyle = style === 'modern' ? '#242424' : '#3a3a3a';
      rCtx.fillRect(wx, wy, ww, wh);

      // Natural California sky-tinted architectural glazing gradient
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, p.glassTop);
      grad.addColorStop(0.55, p.glassMid);
      grad.addColorStop(1, p.glassBot);
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Subtle interior room / venetian blind depth variation per window
      const blindDrop = rand();
      if (blindDrop > 0.45) {
        const bh = wh * (0.18 + rand() * 0.32);
        ctx.fillStyle = 'rgba(232, 224, 210, 0.22)';
        ctx.fillRect(wx + 2, wy + 2, ww - 4, bh);
      }

      // Crisp diagonal coastal sky reflection sheen
      ctx.save();
      ctx.beginPath();
      ctx.rect(wx, wy, ww, wh);
      ctx.clip();
      ctx.fillStyle =
        style === 'modern' ? 'rgba(232, 246, 255, 0.28)' : 'rgba(220, 240, 255, 0.16)';
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + ww * 0.78, wy);
      ctx.lineTo(wx + ww * 0.22, wy + wh);
      ctx.lineTo(wx, wy + wh);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Mullion dividers
      ctx.fillStyle = p.frameColor;
      ctx.fillRect(wx + ww * 0.5 - 2.5, wy, 5, wh);
      if (style === 'modern' || style === 'research') {
        ctx.fillRect(wx, wy + wh * 0.34, ww, 4);
      }

      // Signature UCSD architectural details
      if (style === 'modern' && (c + r) % 2 === 0) {
        // Warm California cedar timber sun-louver screen
        ctx.fillStyle = p.trim;
        for (let lx = 0; lx < 22; lx += 7) {
          ctx.fillRect(x0 + 4 + lx, y0 + 36, 4, rowH - 46);
          bCtx.fillStyle = '#f0f0f0';
          bCtx.fillRect(x0 + 4 + lx, y0 + 36, 4, rowH - 46);
        }
      } else if (style === 'residential') {
        // Crisp modern coastal balcony glass/metal guardrail
        ctx.fillStyle = '#ece6db';
        ctx.fillRect(wx - 4, wy + wh * 0.62, ww + 8, 6);
        ctx.fillStyle = 'rgba(240, 236, 228, 0.42)';
        for (let bx = wx + 8; bx < wx + ww - 4; bx += 14) {
          ctx.fillRect(bx, wy + wh * 0.66, 3, wh * 0.34);
        }
      } else if (style === 'research') {
        // Horizontal + vertical brushed aluminum brise-soleil
        ctx.fillStyle = p.trim;
        ctx.fillRect(wx - 4, wy - 2, ww + 8, 9);
        ctx.fillRect(x0 + 2, y0 + 34, 8, rowH - 44);
      }

      // Organic warm nighttime interior glow (soft gradient, varied occupancy)
      const roll = rand();
      if (roll > 0.48) {
        const eg = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
        if (roll > 0.88) {
          // Cool lab/studio lighting
          eg.addColorStop(0, '#dff0ff');
          eg.addColorStop(1, '#7fb0d6');
        } else if (roll > 0.68) {
          // Warm amber study room
          eg.addColorStop(0, '#ffe3a8');
          eg.addColorStop(1, '#c98a42');
        } else {
          // Soft cozy dorm lamp
          eg.addColorStop(0, '#ffd48a');
          eg.addColorStop(1, '#9c622e');
        }
        eCtx.fillStyle = eg;
        eCtx.fillRect(wx + 4, wy + 4, ww * 0.5 - 7, wh - 8);
        eCtx.fillRect(wx + ww * 0.5 + 3, wy + 4, ww * 0.5 - 7, wh - 8);
      }
    }
  }

  return {
    map: toTexture(cMap, 1, 1, true),
    bumpMap: toTexture(cBump, 1, 1, false),
    roughnessMap: toTexture(cRough, 1, 1, false),
    emissiveMap: toTexture(cEmis, 1, 1, true),
  };
}

function makeGeiselGlassSet(): FacadeTextureSet {
  const size = 1024;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);
  const [cRough, rCtx] = makeCanvas(size, size);
  const [cEmis, eCtx] = makeCanvas(size, size);
  const rand = makeRand(197009);

  ctx.fillStyle = '#2d4557';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#262626';
  rCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const bays = 14;
  const bayW = size / bays;
  // Single clean story band (mapped 0..1 per floor!)
  // Top concrete spandrel recess shadow
  ctx.fillStyle = '#1e2830';
  ctx.fillRect(0, 0, size, 48);

  for (let c = 0; c < bays; c++) {
    const x = c * bayW;
    // Deep anodized bronze vertical mullion
    ctx.fillStyle = '#2a2724';
    ctx.fillRect(x, 0, 8, size);
    bCtx.fillStyle = '#e0e0e0';
    bCtx.fillRect(x, 0, 8, size);
    rCtx.fillStyle = '#b0b0b0';
    rCtx.fillRect(x, 0, 8, size);

    // Coastal reflective architectural glass pane
    const grad = ctx.createLinearGradient(x, 48, x, size);
    grad.addColorStop(0, '#729bb8');
    grad.addColorStop(0.42, '#4b7391');
    grad.addColorStop(0.85, '#335269');
    grad.addColorStop(1, '#263e50');
    ctx.fillStyle = grad;
    ctx.fillRect(x + 8, 48, bayW - 8, size - 48);

    // Subtle interior library ceiling acoustic grid & warm reading tables visible through glass
    ctx.fillStyle = 'rgba(235, 224, 200, 0.14)';
    ctx.fillRect(x + 8, 56, bayW - 8, 96);

    // Crisp coastal sky diagonal specular glint
    ctx.fillStyle = 'rgba(225, 245, 255, 0.2)';
    ctx.fillRect(x + 8, 48, bayW - 8, 220);

    // Horizontal transom bar
    ctx.fillStyle = '#2e2b27';
    ctx.fillRect(x, 340, bayW, 12);
    bCtx.fillStyle = '#d0d0d0';
    bCtx.fillRect(x, 340, bayW, 12);

    // Iconic Geisel night lantern warm study floor glow
    if (rand() > 0.14) {
      const eg = eCtx.createLinearGradient(x, 48, x, size);
      eg.addColorStop(0, '#fff2cf');
      eg.addColorStop(0.35, '#ffd88e');
      eg.addColorStop(1, '#b87a38');
      eCtx.fillStyle = eg;
      eCtx.fillRect(x + 10, 56, bayW - 12, 280);
      eCtx.fillRect(x + 10, 356, bayW - 12, size - 376);
    }
  }

  return {
    map: toTexture(cMap, 1, 1, true),
    bumpMap: toTexture(cBump, 1, 1, false),
    roughnessMap: toTexture(cRough, 1, 1, false),
    emissiveMap: toTexture(cEmis, 1, 1, true),
  };
}

function makeArchitecturalConcrete(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);
  const rand = makeRand(1970);

  ctx.fillStyle = '#d6cfc2';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle architectural precast panel grid & tie-rod cone holes (signature William Pereira brutalism)
  for (let y = 0; y < size; y += 64) {
    ctx.fillStyle = 'rgba(70, 62, 52, 0.08)';
    ctx.fillRect(0, y, size, 2);
    bCtx.fillStyle = '#555555';
    bCtx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 128) {
    ctx.fillStyle = 'rgba(70, 62, 52, 0.06)';
    ctx.fillRect(x, 0, 2, size);
    bCtx.fillStyle = '#5e5e5e';
    bCtx.fillRect(x, 0, 2, size);
  }

  // Form-tie dimples
  for (let y = 32; y < size; y += 64) {
    for (let x = 32; x < size; x += 64) {
      ctx.fillStyle = 'rgba(65, 58, 48, 0.14)';
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = '#404040';
      bCtx.beginPath();
      bCtx.arc(x, y, 2.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  addSubtleGrain(ctx, size, rand, 0.04, 3000);
  addSubtleGrain(bCtx, size, rand, 0.08, 3000);

  return {
    map: toTexture(cMap, 1, 1, true),
    bumpMap: toTexture(cBump, 1, 1, false),
  };
}

function makePaverSet(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);
  const rand = makeRand(8821);

  // Crisp architectural mortar joints between warm travertine stone pavers
  ctx.fillStyle = '#998c78';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, size, size);

  const tile = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * tile;
    const off = (row % 2) * (tile / 2);
    for (let col = -1; col < 9; col++) {
      const x = col * tile + off;
      const shade = 196 + Math.floor((rand() - 0.5) * 18);
      ctx.fillStyle = `rgb(${shade}, ${shade - 10}, ${shade - 22})`;
      ctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
      bCtx.fillStyle = '#d4d4d4';
      bCtx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
    }
  }

  // Library Walk iconic terracotta & slate masonry border bands along both edges
  ctx.fillStyle = '#a06047';
  ctx.fillRect(0, 0, 34, size);
  ctx.fillRect(size - 34, 0, 34, size);
  ctx.fillStyle = '#5b5650';
  ctx.fillRect(34, 0, 10, size);
  ctx.fillRect(size - 44, 0, 10, size);

  addSubtleGrain(ctx, size, rand, 0.045, 3200);

  return {
    map: toTexture(cMap, 1, 1, true),
    bumpMap: toTexture(cBump, 1, 1, false),
  };
}

function makeAsphaltSet(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);
  const rand = makeRand(9941);

  // Sun-weathered California coastal slate asphalt (not pitch black!)
  ctx.fillStyle = '#545b63';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle tire wear tracks
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fillRect(88, 0, 68, size);
  ctx.fillRect(356, 0, 68, size);

  addSubtleGrain(ctx, size, rand, 0.055, 6500);
  addSubtleGrain(bCtx, size, rand, 0.12, 5000);

  // Clean concrete curb edge strips + white fog lines
  ctx.fillStyle = '#b9b2a6';
  ctx.fillRect(0, 0, 14, size);
  ctx.fillRect(size - 14, 0, 14, size);
  ctx.fillStyle = 'rgba(244, 240, 232, 0.72)';
  ctx.fillRect(22, 0, 7, size);
  ctx.fillRect(size - 29, 0, 7, size);

  // Warm California golden-yellow dashed centerline
  ctx.fillStyle = 'rgba(232, 186, 84, 0.82)';
  for (let y = 18; y < size; y += 128) {
    ctx.fillRect(size / 2 - 4, y, 8, 64);
  }

  return {
    map: toTexture(cMap, 1, 1, true),
    bumpMap: toTexture(cBump, 1, 1, false),
  };
}

// Painted foliage alpha card textures (inspired by painterly stylized foliage dabs!)
function makeLeafClusterTexture(kind: 'euc' | 'pine'): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const rand = makeRand(kind === 'euc' ? 7711 : 3399);

  ctx.clearRect(0, 0, size, size);

  const count = kind === 'euc' ? 68 : 78;
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.58) * (size * 0.34);
    const cx = size * 0.5 + Math.cos(angle) * dist;
    const cy = size * 0.5 + Math.sin(angle) * dist;

    // Brighter outer tips, deeper interior ambient occlusion (baked into RGB luminance)
    const radial = 1 - dist / (size * 0.42);
    const lum = Math.round(145 + (1 - radial) * 95 + (rand() - 0.5) * 35);
    const v = Math.max(95, Math.min(255, lum));

    ctx.save();
    ctx.translate(cx, cy);
    if (kind === 'euc') {
      // Long slender drooping eucalyptus lance-shaped leaves
      ctx.rotate(angle * 0.4 + (rand() - 0.5) * 1.4 + Math.PI * 0.5);
      const rx = 6 + rand() * 7;
      const ry = 18 + rand() * 16;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Feathered Torrey pine needle fan bursts
      ctx.rotate(rand() * Math.PI * 2);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      for (let n = 0; n < 5; n++) {
        ctx.save();
        ctx.rotate((n - 2) * 0.34);
        ctx.beginPath();
        ctx.ellipse(0, -10, 3.2 + rand() * 2, 14 + rand() * 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  return toTexture(canvas, 1, 1, false, true);
}

function makePalmFrondTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  // Central rachis stem
  ctx.strokeStyle = 'rgb(205, 215, 165)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(w / 2, h - 8);
  ctx.lineTo(w / 2, 18);
  ctx.stroke();

  // Crisp arching pinnate leaflets on both sides
  const pairs = 26;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1); // 0 at base -> 1 at tip
    const y = h - 36 - t * (h - 62);
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const len = (24 + envelope * 102) * (0.92 + ((i * 37) % 10) * 0.016);
    const lum = Math.round(165 + t * 70 + (i % 2) * 16);
    ctx.fillStyle = `rgb(${lum},${lum},${lum})`;

    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(w / 2, y);
      ctx.rotate(side * (0.45 + (1 - t) * 0.55));
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.quadraticCurveTo(side * len * 0.55, -10, side * len, 4);
      ctx.quadraticCurveTo(side * len * 0.5, 4, 0, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  return toTexture(canvas, 1, 1, false, true);
}

function makeBarkTexture(kind: 'euc' | 'pine' | 'palm'): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const rand = makeRand(kind === 'euc' ? 511 : kind === 'pine' ? 611 : 711);

  if (kind === 'euc') {
    // Pale cream/silver-tan Sugar Gum eucalyptus peeling bark strips
    ctx.fillStyle = '#ddd4c4';
    ctx.fillRect(0, 0, size, size);
    const strips = ['#c5bba8', '#b0a592', '#e8e1d5', '#9c9282'];
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = strips[i % strips.length];
      ctx.fillRect(rand() * size, rand() * size, 8 + rand() * 20, 40 + rand() * 120);
    }
  } else if (kind === 'pine') {
    // Warm reddish-brown deeply furrowed Torrey Pine bark
    ctx.fillStyle = '#6c4d3b';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#553a2b' : '#85624d';
      ctx.fillRect(rand() * size, rand() * size, 5 + rand() * 12, 30 + rand() * 90);
    }
  } else {
    // Ringed scarred California palm trunk
    ctx.fillStyle = '#917a65';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 14) {
      ctx.fillStyle = 'rgba(48, 36, 26, 0.35)';
      ctx.fillRect(0, y, size, 4);
      ctx.fillStyle = 'rgba(235, 220, 198, 0.16)';
      ctx.fillRect(0, y + 4, size, 3);
    }
  }

  return toTexture(canvas, 1, 2, true);
}

export function createProceduralTextures(): ProceduralTextures {
  const styles: BuildingStyle[] = [
    'brutalist',
    'sandstone',
    'terracotta',
    'modern',
    'athletic',
    'residential',
    'parking',
    'research',
  ];
  const facades = {} as Record<BuildingStyle, FacadeTextureSet>;
  for (const s of styles) {
    facades[s] = makeFacadeSet(s);
  }

  // Alexis Smith Snake Path hexagonal slate scale mosaic
  const [sCanvas, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#485950';
  sCtx.fillRect(0, 0, 256, 256);
  const hexColors = ['#586e62', '#708478', '#3e4e46', '#8d9689', '#4c6157', '#63766c'];
  const hexR = 13;
  const dx = hexR * 1.75;
  const dy = hexR * 1.52;
  for (let row = -1; row < 14; row++) {
    for (let col = -1; col < 14; col++) {
      const cx = col * dx + (row % 2) * (dx * 0.5);
      const cy = row * dy;
      sCtx.fillStyle = hexColors[Math.abs(row * 5 + col * 3) % hexColors.length];
      sCtx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const hx = cx + Math.cos(a) * (hexR - 1.2);
        const hy = cy + Math.sin(a) * (hexR - 1.2);
        if (k === 0) sCtx.moveTo(hx, hy);
        else sCtx.lineTo(hx, hy);
      }
      sCtx.closePath();
      sCtx.fill();
    }
  }

  return {
    facades,
    geiselGlass: makeGeiselGlassSet(),
    geiselConcrete: makeArchitecturalConcrete(),
    paver: makePaverSet(),
    asphalt: makeAsphaltSet(),
    snakeMosaic: toTexture(sCanvas, 1, 1, true),
    eucLeaf: makeLeafClusterTexture('euc'),
    pineLeaf: makeLeafClusterTexture('pine'),
    palmFrond: makePalmFrondTexture(),
    barkEuc: makeBarkTexture('euc'),
    barkPine: makeBarkTexture('pine'),
    barkPalm: makeBarkTexture('palm'),
  };
}
