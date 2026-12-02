import * as THREE from 'three';
import type { BuildingStyle } from './types';

export interface FacadeTextureSet {
  map: THREE.CanvasTexture;
  maskMap: THREE.CanvasTexture;
  pbrMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

export interface ProceduralTextures {
  facades: Record<BuildingStyle, FacadeTextureSet>;
  roofTerracotta: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  roofConcrete: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  geiselGlass: FacadeTextureSet;
  geiselConcrete: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  paver: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  asphalt: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  arterialAsphalt: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  groundGrass: THREE.CanvasTexture;
  groundConcrete: THREE.CanvasTexture;
  groundEarth: THREE.CanvasTexture;
  groundSandRock: THREE.CanvasTexture;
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

interface FacadeSpec {
  cols: number;
  rows: number;
  wallBaseLum: number;
  wallAltLum: number;
  wallRoughByte: number;
  trimRoughByte: number;
  trimMetalByte: number;
  accentRoughByte: number;
  accentMetalByte: number;
  noiseAmp: number;
}

// 12 neutral-albedo architectural specs tinted per-building in the custom PBR facade shader
const FACADE_SPECS: Record<BuildingStyle, FacadeSpec> = {
  brutalist_fins: {
    cols: 4,
    rows: 4,
    wallBaseLum: 222,
    wallAltLum: 214,
    wallRoughByte: 238,
    trimRoughByte: 228,
    trimMetalByte: 8,
    accentRoughByte: 220,
    accentMetalByte: 12,
    noiseAmp: 12,
  },
  revelle_modern: {
    cols: 6,
    rows: 4,
    wallBaseLum: 228,
    wallAltLum: 222,
    wallRoughByte: 232,
    trimRoughByte: 218,
    trimMetalByte: 16,
    accentRoughByte: 132,
    accentMetalByte: 145,
    noiseAmp: 8,
  },
  plaza_stucco_glass: {
    cols: 5,
    rows: 4,
    wallBaseLum: 228,
    wallAltLum: 221,
    wallRoughByte: 230,
    trimRoughByte: 214,
    trimMetalByte: 24,
    accentRoughByte: 175,
    accentMetalByte: 36,
    noiseAmp: 9,
  },
  engineering_concrete: {
    cols: 6,
    rows: 4,
    wallBaseLum: 226,
    wallAltLum: 220,
    wallRoughByte: 232,
    trimRoughByte: 222,
    trimMetalByte: 14,
    accentRoughByte: 172,
    accentMetalByte: 22,
    noiseAmp: 9,
  },
  lab_curtainwall: {
    cols: 6,
    rows: 4,
    wallBaseLum: 230,
    wallAltLum: 224,
    wallRoughByte: 204,
    trimRoughByte: 128,
    trimMetalByte: 112,
    accentRoughByte: 102,
    accentMetalByte: 168,
    noiseAmp: 6,
  },
  lln_modern: {
    cols: 6,
    rows: 4,
    wallBaseLum: 232,
    wallAltLum: 226,
    wallRoughByte: 226,
    trimRoughByte: 118,
    trimMetalByte: 132,
    accentRoughByte: 170,
    accentMetalByte: 14,
    noiseAmp: 8,
  },
  erc_coastal_stucco: {
    cols: 4,
    rows: 4,
    wallBaseLum: 228,
    wallAltLum: 220,
    wallRoughByte: 242,
    trimRoughByte: 234,
    trimMetalByte: 6,
    accentRoughByte: 218,
    accentMetalByte: 10,
    noiseAmp: 11,
  },
  campus_residential: {
    cols: 4,
    rows: 4,
    wallBaseLum: 228,
    wallAltLum: 221,
    wallRoughByte: 238,
    trimRoughByte: 222,
    trimMetalByte: 16,
    accentRoughByte: 210,
    accentMetalByte: 14,
    noiseAmp: 10,
  },
  la_jolla_home: {
    cols: 3,
    rows: 2,
    wallBaseLum: 232,
    wallAltLum: 226,
    wallRoughByte: 242,
    trimRoughByte: 230,
    trimMetalByte: 6,
    accentRoughByte: 186,
    accentMetalByte: 12,
    noiseAmp: 10,
  },
  athletic_arena: {
    cols: 5,
    rows: 3,
    wallBaseLum: 226,
    wallAltLum: 216,
    wallRoughByte: 146,
    trimRoughByte: 232,
    trimMetalByte: 10,
    accentRoughByte: 158,
    accentMetalByte: 124,
    noiseAmp: 7,
  },
  parking_deck: {
    cols: 4,
    rows: 4,
    wallBaseLum: 224,
    wallAltLum: 216,
    wallRoughByte: 240,
    trimRoughByte: 236,
    trimMetalByte: 6,
    accentRoughByte: 228,
    accentMetalByte: 10,
    noiseAmp: 12,
  },
  hospital_tower: {
    cols: 6,
    rows: 4,
    wallBaseLum: 236,
    wallAltLum: 230,
    wallRoughByte: 162,
    trimRoughByte: 124,
    trimMetalByte: 118,
    accentRoughByte: 108,
    accentMetalByte: 156,
    noiseAmp: 4,
  },
  salk_kahn: {
    cols: 4,
    rows: 4,
    wallBaseLum: 224,
    wallAltLum: 214,
    wallRoughByte: 236,
    trimRoughByte: 224,
    trimMetalByte: 6,
    accentRoughByte: 212,
    accentMetalByte: 8,
    noiseAmp: 12,
  },
  price_stucco: {
    cols: 5,
    rows: 4,
    wallBaseLum: 230,
    wallAltLum: 222,
    wallRoughByte: 236,
    trimRoughByte: 220,
    trimMetalByte: 16,
    accentRoughByte: 205,
    accentMetalByte: 14,
    noiseAmp: 10,
  },
  glass_pavilion: {
    cols: 6,
    rows: 4,
    wallBaseLum: 234,
    wallAltLum: 228,
    wallRoughByte: 176,
    trimRoughByte: 128,
    trimMetalByte: 130,
    accentRoughByte: 184,
    accentMetalByte: 24,
    noiseAmp: 5,
  },
  brf_louver_lab: {
    cols: 6,
    rows: 4,
    wallBaseLum: 234,
    wallAltLum: 228,
    wallRoughByte: 188,
    trimRoughByte: 132,
    trimMetalByte: 124,
    accentRoughByte: 110,
    accentMetalByte: 154,
    noiseAmp: 4,
  },
  sixth_ntplln: {
    cols: 5,
    rows: 4,
    wallBaseLum: 232,
    wallAltLum: 224,
    wallRoughByte: 230,
    trimRoughByte: 214,
    trimMetalByte: 22,
    accentRoughByte: 186,
    accentMetalByte: 18,
    noiseAmp: 8,
  },
  eighth_tdlln: {
    cols: 6,
    rows: 4,
    wallBaseLum: 230,
    wallAltLum: 222,
    wallRoughByte: 230,
    trimRoughByte: 218,
    trimMetalByte: 14,
    accentRoughByte: 202,
    accentMetalByte: 18,
    noiseAmp: 8,
  },
  marshall_rwn: {
    cols: 6,
    rows: 4,
    wallBaseLum: 228,
    wallAltLum: 220,
    wallRoughByte: 232,
    trimRoughByte: 220,
    trimMetalByte: 16,
    accentRoughByte: 196,
    accentMetalByte: 24,
    noiseAmp: 9,
  },
  seventh_village: {
    cols: 5,
    rows: 4,
    wallBaseLum: 232,
    wallAltLum: 224,
    wallRoughByte: 216,
    trimRoughByte: 208,
    trimMetalByte: 28,
    accentRoughByte: 172,
    accentMetalByte: 24,
    noiseAmp: 7,
  },
  revelle_fleet_dorm: {
    cols: 6,
    rows: 4,
    wallBaseLum: 228,
    wallAltLum: 220,
    wallRoughByte: 234,
    trimRoughByte: 224,
    trimMetalByte: 10,
    accentRoughByte: 198,
    accentMetalByte: 14,
    noiseAmp: 9,
  },
  performing_arts: {
    cols: 5,
    rows: 4,
    wallBaseLum: 226,
    wallAltLum: 216,
    wallRoughByte: 224,
    trimRoughByte: 138,
    trimMetalByte: 118,
    accentRoughByte: 182,
    accentMetalByte: 28,
    noiseAmp: 10,
  },
};

function makeTileableNoise(size: number, amp: number, seed: number): Int16Array {
  const gridN = 64;
  const rand = makeRand(seed);
  const coarse = new Float32Array(gridN * gridN);
  for (let i = 0; i < coarse.length; i++) coarse[i] = rand();

  const out = new Int16Array(size * size);
  const fineRand = makeRand(seed + 7919);
  const scale = gridN / size;
  for (let y = 0; y < size; y++) {
    const gy = y * scale;
    const y0 = Math.floor(gy) & (gridN - 1);
    const y1 = (y0 + 1) & (gridN - 1);
    const fy = gy - Math.floor(gy);
    const sy = fy * fy * (3 - 2 * fy);
    for (let x = 0; x < size; x++) {
      const gx = x * scale;
      const x0 = Math.floor(gx) & (gridN - 1);
      const x1 = (x0 + 1) & (gridN - 1);
      const fx = gx - Math.floor(gx);
      const sx = fx * fx * (3 - 2 * fx);
      const v00 = coarse[y0 * gridN + x0];
      const v10 = coarse[y0 * gridN + x1];
      const v01 = coarse[y1 * gridN + x0];
      const v11 = coarse[y1 * gridN + x1];
      const v0 = v00 + (v10 - v00) * sx;
      const v1 = v01 + (v11 - v01) * sx;
      const smoothVal = v0 + (v1 - v0) * sy - 0.5;
      const micro = fineRand() - 0.5;
      out[y * size + x] = Math.round((smoothVal * 0.72 + micro * 0.28) * amp * 2);
    }
  }
  return out;
}

function applyNeutralNoise(
  ctx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  size: number,
  noise: Int16Array,
  bumpStrength = 0.6,
): void {
  const img = ctx.getImageData(0, 0, size, size);
  const bImg = bCtx.getImageData(0, 0, size, size);
  const d = img.data;
  const bd = bImg.data;
  for (let i = 0; i < noise.length; i++) {
    const n = noise[i];
    const p = i * 4;
    d[p] = Math.max(0, Math.min(255, d[p] + n));
    d[p + 1] = Math.max(0, Math.min(255, d[p + 1] + n));
    d[p + 2] = Math.max(0, Math.min(255, d[p + 2] + n));
    const bn = Math.round(n * bumpStrength);
    const bv = Math.max(0, Math.min(255, bd[p] + bn));
    bd[p] = bv;
    bd[p + 1] = bv;
    bd[p + 2] = bv;
  }
  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
}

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

function drawRealisticGlass(
  ctx: CanvasRenderingContext2D,
  mCtx: CanvasRenderingContext2D,
  pCtx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  eCtx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  ww: number,
  wh: number,
  rand: () => number,
  framePad = 4,
  glowChance = 0.52,
): void {
  // Perimeter reveal shadow on wall around window opening
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.fillRect(wx - framePad - 3, wy - framePad - 3, ww + (framePad + 3) * 2, wh + (framePad + 3) * 2);

  // Dark anodized aluminum / trim mullion frame (mask G channel = trimColor)
  mCtx.fillStyle = '#00ff00';
  mCtx.fillRect(wx - framePad, wy - framePad, ww + framePad * 2, wh + framePad * 2);
  ctx.fillStyle = '#5c6066';
  ctx.fillRect(wx - framePad, wy - framePad, ww + framePad * 2, wh + framePad * 2);
  pCtx.fillStyle = 'rgb(0, 108, 148)'; // Semi-metallic anodized mullion
  pCtx.fillRect(wx - framePad, wy - framePad, ww + framePad * 2, wh + framePad * 2);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(wx - framePad, wy - framePad, ww + framePad * 2, wh + framePad * 2);

  // Glass pane: opaque black (#000000) in RGB mask so glassW = 1 - (r+g+b) = 1.0
  mCtx.fillStyle = '#000000';
  mCtx.fillRect(wx, wy, ww, wh);
  bCtx.fillStyle = '#282828';
  bCtx.fillRect(wx, wy, ww, wh);
  // Smooth low-roughness, reflective architectural glass (G=22 roughness ~0.09, B=176 metalness ~0.69)
  pCtx.fillStyle = 'rgb(0, 22, 176)';
  pCtx.fillRect(wx, wy, ww, wh);

  // Coastal sky-reflective interior glass shading (multiplied by building's glassColor in shader!)
  const paneShift = Math.floor((rand() - 0.5) * 14);
  const topV = 152 + paneShift;
  const midV = 132 + paneShift;
  const botV = 110 + paneShift;
  const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
  grad.addColorStop(0, `rgb(${topV - 6}, ${topV + 5}, ${topV + 18})`);
  grad.addColorStop(0.55, `rgb(${midV - 4}, ${midV + 4}, ${midV + 13})`);
  grad.addColorStop(1, `rgb(${botV}, ${botV + 3}, ${botV + 9})`);
  ctx.fillStyle = grad;
  ctx.fillRect(wx, wy, ww, wh);

  // Subtle recessed overhang lintel shadow along top of glass
  const lintel = ctx.createLinearGradient(wx, wy, wx, wy + Math.min(14, wh * 0.2));
  lintel.addColorStop(0, 'rgba(0, 0, 0, 0.30)');
  lintel.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = lintel;
  ctx.fillRect(wx, wy, ww, Math.min(14, wh * 0.2));

  // Realistic partially lowered interior shades / venetian blinds on ~45% of rooms
  const blindRoll = rand();
  if (blindRoll > 0.52) {
    const bh = wh * (0.20 + rand() * 0.36);
    const bv = Math.round(148 + rand() * 24);
    ctx.fillStyle = `rgb(${bv}, ${bv - 2}, ${bv - 5})`;
    ctx.fillRect(wx + 1, wy + 2, ww - 2, bh);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let sy = wy + 6; sy < wy + bh; sy += 5) {
      ctx.fillRect(wx + 1, sy, ww - 2, 1.5);
    }
  } else if (blindRoll < 0.28) {
    // Subtle warm-neutral acoustic ceiling baffles inside dark room
    ctx.fillStyle = 'rgba(175, 168, 154, 0.32)';
    ctx.fillRect(wx + 3, wy + 4, ww - 6, Math.min(22, wh * 0.22));
  }

  // Night emissive glow (varies realistically per room)
  if (rand() < glowChance) {
    const roll = rand();
    const dim = 0.55 + rand() * 0.45;
    const eg = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
    if (roll > 0.78) {
      eg.addColorStop(0, `rgb(${Math.round(215 * dim)}, ${Math.round(236 * dim)}, ${Math.round(252 * dim)})`);
      eg.addColorStop(1, `rgb(${Math.round(120 * dim)}, ${Math.round(166 * dim)}, ${Math.round(205 * dim)})`);
    } else if (roll > 0.35) {
      eg.addColorStop(0, `rgb(${Math.round(250 * dim)}, ${Math.round(218 * dim)}, ${Math.round(156 * dim)})`);
      eg.addColorStop(1, `rgb(${Math.round(182 * dim)}, ${Math.round(125 * dim)}, ${Math.round(62 * dim)})`);
    } else {
      eg.addColorStop(0, `rgb(${Math.round(245 * dim)}, ${Math.round(198 * dim)}, ${Math.round(124 * dim)})`);
      eg.addColorStop(1, `rgb(${Math.round(145 * dim)}, ${Math.round(92 * dim)}, ${Math.round(44 * dim)})`);
    }
    eCtx.fillStyle = eg;
    eCtx.fillRect(wx + 2, wy + 2, Math.max(2, ww - 4), Math.max(2, wh - 4));
  }
}

function drawMullionLine(
  ctx: CanvasRenderingContext2D,
  mCtx: CanvasRenderingContext2D,
  pCtx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isAccent = false,
): void {
  ctx.fillStyle = isAccent ? '#d2d2d2' : '#585c62';
  ctx.fillRect(x, y, w, h);
  mCtx.fillStyle = isAccent ? 'rgba(0, 0, 255, 1)' : 'rgba(0, 255, 0, 1)';
  mCtx.fillRect(x, y, w, h);
  pCtx.fillStyle = isAccent ? 'rgb(0, 118, 152)' : 'rgb(0, 112, 146)';
  pCtx.fillRect(x, y, w, h);
  bCtx.fillStyle = '#9e9e9e';
  bCtx.fillRect(x, y, w, h);
}

function makeFacadeSet(style: BuildingStyle): FacadeTextureSet {
  const s = FACADE_SPECS[style];
  const size = 1024;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cMask, mCtx] = makeCanvas(size, size);
  const [cPbr, pCtx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);
  const [cEmis, eCtx] = makeCanvas(size, size);

  const rand = makeRand(style.length * 9173 + style.charCodeAt(0) * 131 + 42);
  const wallBaseHex = `rgb(${s.wallBaseLum}, ${s.wallBaseLum}, ${s.wallBaseLum})`;
  const wallAltHex = `rgb(${s.wallAltLum}, ${s.wallAltLum}, ${s.wallAltLum})`;

  // Default semantic mask: pure wall (R=255, G=0, B=0, A=255)
  ctx.fillStyle = wallBaseHex;
  ctx.fillRect(0, 0, size, size);
  mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
  mCtx.fillRect(0, 0, size, size);
  pCtx.fillStyle = `rgb(0, ${s.wallRoughByte}, 6)`;
  pCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Apply organic tileable concrete / stucco / panel micro-variation BEFORE crisp details
  const noise = makeTileableNoise(size, s.noiseAmp, style.charCodeAt(0) * 997 + style.length * 41);
  applyNeutralNoise(ctx, bCtx, size, noise, style === 'brutalist_fins' || style === 'erc_coastal_stucco' ? 0.85 : 0.45);

  const rowH = size / s.rows;
  const colW = size / s.cols;

  // Special full-height layout: athletic_arena (RIMAC / Main Gym: split-face banded masonry + glazed entry bays + upper white story)
  if (style === 'athletic_arena') {
    for (let y = size * 0.42; y < size; y += 26) {
      const darkCourse = Math.floor(y / 26) % 2 === 0;
      ctx.fillStyle = darkCourse ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, y, size, 12);
      bCtx.fillStyle = darkCourse ? '#9a9a9a' : '#d6d6d6';
      bCtx.fillRect(0, y, size, 12);
    }
    // Lower architectural precast/masonry podium band (mask G = trimColor)
    ctx.fillStyle = '#dadada';
    ctx.fillRect(0, 0, size, size * 0.28);
    mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
    mCtx.fillRect(0, 0, size, size * 0.28);
    pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, ${s.trimMetalByte})`;
    pCtx.fillRect(0, 0, size, size * 0.28);
    // Horizontal turquoise-teal canopy/band seam (mask B = accentColor)
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(0, size * 0.28, size, 22);
    mCtx.fillStyle = 'rgba(0, 0, 255, 1)';
    mCtx.fillRect(0, size * 0.28, size, 22);
    pCtx.fillStyle = `rgb(0, ${s.accentRoughByte}, ${s.accentMetalByte})`;
    pCtx.fillRect(0, size * 0.28, size, 22);

    const wy = 98;
    const wh = 128;
    for (let c = 0; c < s.cols; c++) {
      const wx = c * colW + 22;
      const ww = colW - 44;
      drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 4, 0.28);
      drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
      if (c % 2 === 1) {
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx + 10, size * 0.48, ww - 20, size * 0.34, rand, 4, 0.24);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, size * 0.48, 4, size * 0.34, false);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + 10, size * 0.65, ww - 20, 4, false);
      }
      drawMullionLine(ctx, mCtx, pCtx, bCtx, c * colW, 0, 10, size, false);
    }
    return {
      map: toTexture(cMap, 1, 1, true),
      maskMap: toTexture(cMask, 1, 1, false),
      pbrMap: toTexture(cPbr, 1, 1, false),
      bumpMap: toTexture(cBump, 1, 1, false),
      emissiveMap: toTexture(cEmis, 1, 1, true),
    };
  }

  // Horizontal story bands & architectural joints
  for (let r = 0; r < s.rows; r++) {
    const y0 = r * rowH;
    if (r % 2 === 1) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.025)';
      ctx.fillRect(0, y0, size, rowH);
    }

    if (style === 'brutalist_fins') {
      // Muir College Mosher/Naegle vertical fluted/board-formed concrete + heavy horizontal slab brows
      for (let bx = 0; bx < size; bx += 12) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
        ctx.fillRect(bx, y0, 2, rowH);
        bCtx.fillStyle = '#a8a8a8';
        bCtx.fillRect(bx, y0, 2, rowH);
      }
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(0, y0, size, 32);
      mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
      mCtx.fillRect(0, y0, size, 32);
      pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, ${s.trimMetalByte})`;
      pCtx.fillRect(0, y0, size, 32);
      bCtx.fillStyle = '#f4f4f4';
      bCtx.fillRect(0, y0, size, 32);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.fillRect(0, y0 + 32, size, 10);
    } else if (style === 'salk_kahn') {
      // Louis Kahn pozzolanic concrete horizontal formwork joints & tie-rod dimples
      for (let by = y0; by < y0 + rowH; by += 64) {
        ctx.fillStyle = 'rgba(65, 55, 42, 0.14)';
        ctx.fillRect(0, by, size, 3);
        bCtx.fillStyle = '#707070';
        bCtx.fillRect(0, by, size, 3);
      }
      ctx.fillStyle = '#d8d4cb';
      ctx.fillRect(0, y0, size, 34);
      mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
      mCtx.fillRect(0, y0, size, 34);
      pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, ${s.trimMetalByte})`;
      pCtx.fillRect(0, y0, size, 34);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.20)';
      ctx.fillRect(0, y0 + 34, size, 10);
    } else if (style === 'revelle_modern') {
      // Urey / Bonner / Mayer: crisp horizontal precast concrete spandrel + subtle accent tile band
      ctx.fillStyle = '#e4e2dd';
      ctx.fillRect(0, y0, size, 52);
      mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
      mCtx.fillRect(0, y0, size, 52);
      pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, ${s.trimMetalByte})`;
      pCtx.fillRect(0, y0, size, 52);
      // Slim ceramic tile accent strip (Urey/Bonner cerulean vs neutral limestone on Mayer/Pacific)
      ctx.fillStyle = '#dadada';
      ctx.fillRect(0, y0 + 52, size, 16);
      mCtx.fillStyle = 'rgba(0, 0, 255, 1)';
      mCtx.fillRect(0, y0 + 52, size, 16);
      pCtx.fillStyle = 'rgb(0, 118, 28)';
      pCtx.fillRect(0, y0 + 52, size, 16);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      for (let tx = 0; tx < size; tx += 16) {
        ctx.fillRect(tx, y0 + 52, 1.5, 16);
      }
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(0, y0 + 68, size, 6);
    } else if (style === 'revelle_fleet_dorm') {
      // Revelle Argo/Blake/Beagle/Discovery: crisp white horizontal deck slab + exterior walkway fascia
      ctx.fillStyle = '#e6e3dc';
      ctx.fillRect(0, y0, size, 42);
      mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
      mCtx.fillRect(0, y0, size, 42);
      pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, ${s.trimMetalByte})`;
      pCtx.fillRect(0, y0, size, 42);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fillRect(0, y0 + 42, size, 12);
    } else if (style === 'price_stucco') {
      // Price Center warm sandstone stucco + subtle rose/terracotta trim reveal
      ctx.fillStyle = '#e4dcd0';
      ctx.fillRect(0, y0, size, 32);
      mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
      mCtx.fillRect(0, y0, size, 32);
      pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, ${s.trimMetalByte})`;
      pCtx.fillRect(0, y0, size, 32);
      if (r === 1) {
        ctx.fillStyle = '#dcdcdc';
        ctx.fillRect(0, y0 + 32, size, 18);
        mCtx.fillStyle = 'rgba(0, 0, 255, 1)';
        mCtx.fillRect(0, y0 + 32, size, 18);
      }
    } else if (style === 'plaza_stucco_glass') {
      ctx.fillStyle = '#dcdcdc';
      ctx.fillRect(0, y0, size, 38);
      mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
      mCtx.fillRect(0, y0, size, 38);
      pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, ${s.trimMetalByte})`;
      pCtx.fillRect(0, y0, size, 38);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(0, y0 + 38, size, 6);
    } else if (style === 'engineering_concrete') {
      // Jacobs Hall / CSE / Powell-Focht / SME: crisp continuous precast spandrels + shadow reveal
      for (let by = y0; by < y0 + rowH; by += 64) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        ctx.fillRect(0, by, size, 2);
      }
      ctx.fillStyle = '#e2e0da';
      ctx.fillRect(0, y0, size, 58);
      mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
      mCtx.fillRect(0, y0, size, 58);
      pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, ${s.trimMetalByte})`;
      pCtx.fillRect(0, y0, size, 58);
      bCtx.fillStyle = '#f2f2f2';
      bCtx.fillRect(0, y0, size, 58);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fillRect(0, y0 + 58, size, 10);
    } else if (style === 'lab_curtainwall' || style === 'glass_pavilion' || style === 'brf_louver_lab') {
      for (let by = y0; by < y0 + rowH; by += 64) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        ctx.fillRect(0, by, size, 2);
      }
      ctx.fillStyle = '#e4e6e8';
      ctx.fillRect(0, y0, size, style === 'glass_pavilion' ? 28 : 36);
      mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
      mCtx.fillRect(0, y0, size, style === 'glass_pavilion' ? 28 : 36);
      pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, ${s.trimMetalByte})`;
      pCtx.fillRect(0, y0, size, style === 'glass_pavilion' ? 28 : 36);
    } else if (style === 'hospital_tower') {
      // Jacobs Medical Center: prominent crisp bright white/silver undulating horizontal spandrel ribbons
      ctx.fillStyle = '#eceef0';
      ctx.fillRect(0, y0, size, 88);
      mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
      mCtx.fillRect(0, y0, size, 88);
      pCtx.fillStyle = `rgb(0, ${s.wallRoughByte}, 40)`;
      pCtx.fillRect(0, y0, size, 88);
      // Slim metallic coping edge
      ctx.fillStyle = '#d4d8dc';
      ctx.fillRect(0, y0 + 84, size, 8);
      mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
      mCtx.fillRect(0, y0 + 84, size, 8);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.fillRect(0, y0 + 92, size, 6);
    } else if (style === 'lln_modern' || style === 'sixth_ntplln' || style === 'eighth_tdlln' || style === 'marshall_rwn' || style === 'seventh_village') {
      // Bright crisp concrete/plaster floor fascia band
      ctx.fillStyle = '#e2e0da';
      ctx.fillRect(0, y0, size, 32);
      mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
      mCtx.fillRect(0, y0, size, 32);
      pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, ${s.trimMetalByte})`;
      pCtx.fillRect(0, y0, size, 32);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(0, y0 + 32, size, 6);
    } else if (style === 'erc_coastal_stucco') {
      // Horizontal recessed reveal bands visible on ERC stucco elevations
      ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
      ctx.fillRect(0, y0, size, 5);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.04)';
      ctx.fillRect(0, y0 + rowH * 0.5, size, 3);
    } else if (style === 'campus_residential' || style === 'performing_arts') {
      ctx.fillStyle = '#dcdad4';
      ctx.fillRect(0, y0, size, 28);
      mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
      mCtx.fillRect(0, y0, size, 28);
      pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, ${s.trimMetalByte})`;
      pCtx.fillRect(0, y0, size, 28);
    }
  }

  // 2) Archetype-specific window bays, concrete columns, wood screens & louvers
  for (let r = 0; r < s.rows; r++) {
    for (let c = 0; c < s.cols; c++) {
      const y0 = r * rowH;
      const x0 = c * colW;

      if (style === 'parking_deck') {
        const bayX = x0 + 18;
        const bayY = y0 + 54;
        const bayW = colW - 36;
        const bayH = rowH - 112;
        const g = ctx.createLinearGradient(bayX, bayY, bayX, bayY + bayH);
        g.addColorStop(0, '#5a6066');
        g.addColorStop(0.65, '#8a9096');
        g.addColorStop(1, '#b6babf');
        ctx.fillStyle = g;
        ctx.fillRect(bayX, bayY, bayW, bayH);
        mCtx.fillStyle = '#000000';
        mCtx.fillRect(bayX, bayY, bayW, bayH);
        pCtx.fillStyle = 'rgb(0, 210, 8)';
        pCtx.fillRect(bayX, bayY, bayW, bayH);
        bCtx.fillStyle = '#1c1c1c';
        bCtx.fillRect(bayX, bayY, bayW, bayH);
        ctx.fillStyle = '#dadada';
        ctx.fillRect(x0, y0 + rowH - 58, colW, 58);
        mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
        mCtx.fillRect(x0, y0 + rowH - 58, colW, 58);
        pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, 6)`;
        pCtx.fillRect(x0, y0 + rowH - 58, colW, 58);
        if (rand() > 0.4) {
          eCtx.fillStyle = '#ffefca';
          eCtx.fillRect(bayX + bayW * 0.22, bayY + 10, bayW * 0.56, 8);
        }
        continue;
      }

      if (style === 'salk_kahn') {
        // Louis Kahn Salk Institute: wide concrete structural pier + recessed weathered teak wood slatted bay
        ctx.fillStyle = wallBaseHex;
        ctx.fillRect(x0, y0 + 34, 94, rowH - 34);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 34, 94, rowH - 34);

        // Form-tie dimples in concrete pier
        ctx.fillStyle = 'rgba(60, 50, 38, 0.22)';
        ctx.beginPath();
        ctx.arc(x0 + 47, y0 + 96, 3.5, 0, Math.PI * 2);
        ctx.arc(x0 + 47, y0 + 178, 3.5, 0, Math.PI * 2);
        ctx.fill();

        const tx = x0 + 98;
        const ty = y0 + 46;
        const tw = colW - 114;
        const th = rowH - 64;
        // Deep shadow reveal around teak shutter box
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.fillRect(tx - 6, ty - 4, tw + 12, th + 8);
        // Upper window transom (small glass strip) + lower teak wood panel (mask B = accentColor)
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, tx + 6, ty + 6, tw - 12, th * 0.36, rand, 3, 0.16);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, tx + tw * 0.5 - 2, ty + 6, 4, th * 0.36, false);

        const woodY = ty + th * 0.40;
        const woodH = th * 0.60;
        ctx.fillStyle = '#d4d0c8';
        ctx.fillRect(tx, woodY, tw, woodH);
        mCtx.fillStyle = 'rgba(0, 0, 255, 1)';
        mCtx.fillRect(tx, woodY, tw, woodH);
        pCtx.fillStyle = `rgb(0, ${s.accentRoughByte}, ${s.accentMetalByte})`;
        pCtx.fillRect(tx, woodY, tw, woodH);
        // Vertical & horizontal weathered teak tongue-and-groove slats
        ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
        for (let sx = tx + 10; sx < tx + tw; sx += 12) {
          ctx.fillRect(sx, woodY, 2, woodH);
          bCtx.fillStyle = '#707070';
          bCtx.fillRect(sx, woodY, 2, woodH);
        }
        ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
        ctx.fillRect(tx, woodY + woodH * 0.48, tw, 4);
      } else if (style === 'brutalist_fins') {
        // Real Muir College (Tioga / APM / HSS): ~76% solid vertical board-formed concrete walls & narrow recessed vertical window slots
        ctx.fillStyle = wallBaseHex;
        ctx.fillRect(x0, y0 + 32, 168, rowH - 32);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 32, 168, rowH - 32);
        bCtx.fillStyle = '#f2f2f2';
        bCtx.fillRect(x0, y0 + 32, 168, rowH - 32);

        const wx = x0 + 172;
        const wy = y0 + 42;
        const ww = colW - 186;
        const wh = rowH - 56;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.18);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx, wy + wh * 0.45, ww, 4, false);
      } else if (style === 'revelle_modern') {
        // Urey Hall / Bonner Hall / Mayer / Pacific: wide horizontal concrete frame + slim dark ribbon glazing
        const wx = x0 + 12;
        const wy = y0 + 76;
        const ww = colW - 24;
        const wh = rowH - 124;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.2);
        // Solid concrete pilaster between window bays (mask R = wallColor)
        ctx.fillStyle = wallBaseHex;
        ctx.fillRect(x0, y0 + 68, 12, rowH - 68);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 68, 12, rowH - 68);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
      } else if (style === 'revelle_fleet_dorm') {
        // Revelle Argo/Blake/Beagle/Discovery: alternating white vertical concrete piers + slim vertical windows
        ctx.fillStyle = wallBaseHex;
        ctx.fillRect(x0, y0 + 42, 76, rowH - 42);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 42, 76, rowH - 42);
        const wx = x0 + 80;
        const wy = y0 + 54;
        const ww = colW - 94;
        const wh = rowH - 76;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.24);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx, wy + wh * 0.46, ww, 4, false);
      } else if (style === 'price_stucco') {
        // Price Center: warm ~72% sandstone stucco + framed recessed glazing + terracotta sill accents
        ctx.fillStyle = wallBaseHex;
        ctx.fillRect(x0, y0 + 32, 68, rowH - 32);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 32, 68, rowH - 32);
        const wx = x0 + 72;
        const wy = y0 + 54;
        const ww = colW - 88;
        const wh = rowH - 92;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 4, 0.24);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
        if ((c + r) % 2 === 0) {
          drawMullionLine(ctx, mCtx, pCtx, bCtx, wx - 4, wy + wh + 5, ww + 8, 12, true);
        }
      } else if (style === 'plaza_stucco_glass') {
        ctx.fillStyle = '#e0e0e0';
        ctx.fillRect(x0, y0 + 38, 48, rowH - 38);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 38, 48, rowH - 38);

        const wx = x0 + 52;
        const wy = y0 + 52;
        const ww = colW - 72;
        const wh = rowH - 86;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 4, 0.24);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
      } else if (style === 'engineering_concrete') {
        // Jacobs Hall / CSE / Powell-Focht / SME: crisp continuous precast piers + clean ribbon glazing + fine louvers
        ctx.fillStyle = wallAltHex;
        ctx.fillRect(x0, y0 + 58, 36, rowH - 58);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 58, 36, rowH - 58);

        const wx = x0 + 38;
        const wy = y0 + 68;
        const ww = colW - 48;
        const wh = rowH - 96;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.22);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
        // Subtle slim sun-louver horizontal bar near top of glazing (mask B = accentColor)
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx, wy + 18, ww, 5, true);
        if (c % 2 === 0) {
          drawMullionLine(ctx, mCtx, pCtx, bCtx, x0 + 36, wy, 6, wh, true);
        }
      } else if (style === 'lab_curtainwall' || style === 'hospital_tower') {
        const topPad = style === 'hospital_tower' ? 96 : 42;
        const wx = x0 + 8;
        const wy = y0 + topPad;
        const ww = colW - 16;
        const wh = rowH - topPad - 12;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.24);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
        if (style === 'lab_curtainwall') {
          drawMullionLine(ctx, mCtx, pCtx, bCtx, wx - 2, wy + 24, ww + 4, 6, true);
          drawMullionLine(ctx, mCtx, pCtx, bCtx, x0 + 2, y0 + 34, 8, rowH - 44, true);
        } else {
          drawMullionLine(ctx, mCtx, pCtx, bCtx, x0, wy, 6, wh, false);
        }
      } else if (style === 'glass_pavilion') {
        // DIB, Franklin Antonio, Tata Hall, Rady: tall transparent architectural curtainwall + warm cedar/metal accent fins
        const hasPanel = (c + r) % 4 === 1;
        if (hasPanel) {
          ctx.fillStyle = '#dcdcdc';
          ctx.fillRect(x0 + 4, y0 + 28, 56, rowH - 34);
          mCtx.fillStyle = 'rgba(0, 0, 255, 1)';
          mCtx.fillRect(x0 + 4, y0 + 28, 56, rowH - 34);
          pCtx.fillStyle = `rgb(0, ${s.accentRoughByte}, ${s.accentMetalByte})`;
          pCtx.fillRect(x0 + 4, y0 + 28, 56, rowH - 34);
        }
        const wx = x0 + (hasPanel ? 64 : 8);
        const wy = y0 + 32;
        const ww = colW - (hasPanel ? 72 : 16);
        const wh = rowH - 42;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.30);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx, wy + wh * 0.26, ww, 4, true);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, x0, y0 + 28, 6, rowH - 32, false);
      } else if (style === 'brf_louver_lab') {
        // BRF II: continuous bright perforated horizontal white sun-louver blades across reflective coastal curtainwall
        const wx = x0 + 6;
        const wy = y0 + 38;
        const ww = colW - 12;
        const wh = rowH - 48;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.24);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
        for (let ly = wy + 18; ly < wy + wh - 12; ly += 28) {
          drawMullionLine(ctx, mCtx, pCtx, bCtx, wx - 4, ly, ww + 8, 7, true);
        }
      } else if (style === 'sixth_ntplln') {
        // Sixth College (NTPLLN): bright coastal white/sand stucco piers + warm cedar/terracotta panels + recessed windows
        const hasCedar = (c + r) % 2 === 0;
        ctx.fillStyle = wallBaseHex;
        ctx.fillRect(x0, y0 + 32, 62, rowH - 32);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 32, 62, rowH - 32);
        if (hasCedar) {
          ctx.fillStyle = '#d8d8d8';
          ctx.fillRect(x0 + 62, y0 + 36, 34, rowH - 42);
          mCtx.fillStyle = 'rgba(0, 0, 255, 1)';
          mCtx.fillRect(x0 + 62, y0 + 36, 34, rowH - 42);
          pCtx.fillStyle = `rgb(0, ${s.accentRoughByte}, ${s.accentMetalByte})`;
          pCtx.fillRect(x0 + 62, y0 + 36, 34, rowH - 42);
        }
        const wx = x0 + (hasCedar ? 100 : 66);
        const wy = y0 + 48;
        const ww = colW - (hasCedar ? 114 : 82);
        const wh = rowH - 76;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.28);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
      } else if (style === 'eighth_tdlln') {
        // Eighth College (Sankofa/Pulse/Azad): alternating vertical crisp precast ribs + recessed vertical windows
        ctx.fillStyle = wallBaseHex;
        ctx.fillRect(x0, y0 + 32, 74, rowH - 32);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 32, 74, rowH - 32);
        if (c % 2 === 1) {
          ctx.fillStyle = '#cfcfcf';
          ctx.fillRect(x0 + 16, y0 + 34, 42, rowH - 38);
          mCtx.fillStyle = 'rgba(0, 0, 255, 1)';
          mCtx.fillRect(x0 + 16, y0 + 34, 42, rowH - 38);
        }
        const wx = x0 + 78;
        const wy = y0 + 44;
        const ww = colW - 92;
        const wh = rowH - 68;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.26);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx, wy + wh * 0.45, ww, 4, false);
      } else if (style === 'marshall_rwn') {
        // Marshall RWNLLN (Umoja/Alianza/Malk): prominent terracotta/sage fluted vertical piers + recessed dark glass slots
        ctx.fillStyle = wallBaseHex;
        ctx.fillRect(x0, y0 + 32, 84, rowH - 32);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 32, 84, rowH - 32);
        // Vertical fluted shadow grooves
        ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
        for (let fx = x0 + 14; fx < x0 + 78; fx += 16) {
          ctx.fillRect(fx, y0 + 32, 3, rowH - 32);
        }
        const wx = x0 + 88;
        const wy = y0 + 42;
        const ww = colW - 98;
        const wh = rowH - 62;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.26);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx, wy + wh * 0.5, ww, 5, true);
      } else if (style === 'seventh_village') {
        // Seventh College Village: bright white/cream frame + cedar/glass balcony screen bays
        ctx.fillStyle = wallBaseHex;
        ctx.fillRect(x0, y0 + 32, 46, rowH - 32);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 32, 46, rowH - 32);

        const wx = x0 + 50;
        const wy = y0 + 44;
        const ww = colW - 62;
        const wh = rowH - 64;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.26);
        // Cedar-brown / teal lower balcony panel infill (mask B = accentColor)
        ctx.fillStyle = '#dcdcdc';
        ctx.fillRect(wx - 2, wy + wh * 0.58, ww + 4, wh * 0.42);
        mCtx.fillStyle = 'rgba(0, 0, 255, 1)';
        mCtx.fillRect(wx - 2, wy + wh * 0.58, ww + 4, wh * 0.42);
        pCtx.fillStyle = `rgb(0, ${s.accentRoughByte}, ${s.accentMetalByte})`;
        pCtx.fillRect(wx - 2, wy + wh * 0.58, ww + 4, wh * 0.42);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh * 0.58, false);
      } else if (style === 'performing_arts') {
        // Prebys Music Center / Mandeville / La Jolla Playhouse: board-formed concrete bays + dark zinc cladding + tall lobby glass
        if ((c + r) % 3 === 0) {
          ctx.fillStyle = '#cccccc';
          ctx.fillRect(x0 + 6, y0 + 32, colW - 12, rowH - 38);
          mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
          mCtx.fillRect(x0 + 6, y0 + 32, colW - 12, rowH - 38);
          for (let sx = x0 + 18; sx < x0 + colW - 10; sx += 24) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
            ctx.fillRect(sx, y0 + 32, 3, rowH - 38);
          }
        } else {
          ctx.fillStyle = wallBaseHex;
          ctx.fillRect(x0, y0 + 28, 44, rowH - 28);
          mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
          mCtx.fillRect(x0, y0 + 28, 44, rowH - 28);
          const wx = x0 + 48;
          const wy = y0 + 40;
          const ww = colW - 64;
          const wh = rowH - 58;
          drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.26);
          drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
        }
      } else if (style === 'lln_modern') {
        const hasCedarPanel = (c + r * 2) % 3 === 1;
        if (hasCedarPanel) {
          ctx.fillStyle = '#dcdcdc';
          ctx.fillRect(x0 + 6, y0 + 32, 48, rowH - 38);
          mCtx.fillStyle = 'rgba(0, 0, 255, 1)';
          mCtx.fillRect(x0 + 6, y0 + 32, 48, rowH - 38);
          pCtx.fillStyle = `rgb(0, ${s.accentRoughByte}, ${s.accentMetalByte})`;
          pCtx.fillRect(x0 + 6, y0 + 32, 48, rowH - 38);
        }
        const wx = x0 + (hasCedarPanel ? 58 : 24);
        const wy = y0 + 42;
        const ww = colW - (hasCedarPanel ? 70 : 42);
        const wh = rowH - 64;
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 4, 0.28);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx, wy + wh * 0.34, ww, 4, false);
      } else if (style === 'erc_coastal_stucco') {
        // High wall-to-window ratio (~78%) sandy-cream Mediterranean stucco + compact deeply recessed windows
        const wx = x0 + 78;
        const wy = y0 + 66;
        const ww = colW - 156;
        const wh = rowH - 118;
        ctx.fillStyle = '#ececec';
        ctx.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
        mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
        mCtx.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
        pCtx.fillStyle = `rgb(0, ${s.trimRoughByte}, 6)`;
        pCtx.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);

        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.24);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
        drawMullionLine(ctx, mCtx, pCtx, bCtx, wx, wy + wh * 0.46, ww, 4, false);
      } else if (style === 'campus_residential') {
        // Warm California coastal stucco residential halls (~65% wall) + shaded balcony alcoves & slim balustrades
        ctx.fillStyle = wallBaseHex;
        ctx.fillRect(x0, y0 + 28, 56, rowH - 28);
        mCtx.fillStyle = 'rgba(255, 0, 0, 1)';
        mCtx.fillRect(x0, y0 + 28, 56, rowH - 28);
        const bx = x0 + 60;
        const by = y0 + 44;
        const bw = colW - 78;
        const bh = rowH - 64;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.fillRect(bx - 5, by - 4, bw + 10, bh + 6);
        drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, bx + 6, by + 6, bw - 12, bh - 12, rand, 3, 0.26);

        ctx.fillStyle = '#dcdcdc';
        ctx.fillRect(bx - 4, by + bh * 0.62, bw + 8, 8);
        mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
        mCtx.fillRect(bx - 4, by + bh * 0.62, bw + 8, 8);
        for (let px = bx + 6; px < bx + bw - 4; px += 14) {
          drawMullionLine(ctx, mCtx, pCtx, bCtx, px, by + bh * 0.64, 3, bh * 0.34, false);
        }
        if ((c + r) % 3 === 0) {
          ctx.fillStyle = '#d4d4d4';
          ctx.fillRect(x0 + 12, y0 + 32, 20, rowH - 40);
          mCtx.fillStyle = 'rgba(0, 0, 255, 1)';
          mCtx.fillRect(x0 + 12, y0 + 32, 20, rowH - 40);
        }
      } else if (style === 'la_jolla_home') {
        if (r === 1 && c === 1) {
          ctx.fillStyle = '#c8c8c8';
          ctx.fillRect(x0 + 102, y0 + 145, 108, rowH - 150);
          mCtx.fillStyle = 'rgba(0, 0, 255, 1)';
          mCtx.fillRect(x0 + 102, y0 + 145, 108, rowH - 150);
          pCtx.fillStyle = `rgb(0, ${s.accentRoughByte}, 8)`;
          pCtx.fillRect(x0 + 102, y0 + 145, 108, rowH - 150);
          ctx.fillStyle = '#e6e6e6';
          ctx.fillRect(x0 + 96, y0 + 139, 120, 8);
          mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
          mCtx.fillRect(x0 + 96, y0 + 139, 120, 8);
        } else {
          const wx = x0 + 98;
          const wy = y0 + 142;
          const ww = colW - 196;
          const wh = rowH - 265;
          ctx.fillStyle = '#ececec';
          ctx.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
          mCtx.fillStyle = 'rgba(0, 255, 0, 1)';
          mCtx.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
          drawRealisticGlass(ctx, mCtx, pCtx, bCtx, eCtx, wx, wy, ww, wh, rand, 3, 0.22);
          drawMullionLine(ctx, mCtx, pCtx, bCtx, wx + ww * 0.5 - 2, wy, 4, wh, false);
          drawMullionLine(ctx, mCtx, pCtx, bCtx, wx, wy + wh * 0.5 - 2, ww, 4, false);
        }
      }
    }
  }

  return {
    map: toTexture(cMap, 1, 1, true),
    maskMap: toTexture(cMask, 1, 1, false),
    pbrMap: toTexture(cPbr, 1, 1, false),
    bumpMap: toTexture(cBump, 1, 1, false),
    emissiveMap: toTexture(cEmis, 1, 1, true),
  };
}

function makeTerracottaRoofSet(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);
  const rand = makeRand(4049);

  // Neutral-warm tile luminance so per-building ortho roofColor vertex tint creates authentic terracotta/shingle roofs!
  ctx.fillStyle = '#d4cbc2';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const cols = 16;
  const rows = 12;
  const cw = size / cols;
  const rh = size / rows;

  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const shade = 198 + Math.floor((rand() - 0.5) * 30);
      const g = ctx.createLinearGradient(x, y, x + cw, y);
      g.addColorStop(0, `rgb(${shade - 26}, ${shade - 30}, ${shade - 32})`);
      g.addColorStop(0.5, `rgb(${shade + 12}, ${shade + 8}, ${shade + 4})`);
      g.addColorStop(1, `rgb(${shade - 32}, ${shade - 36}, ${shade - 38})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, rh - 3);

      ctx.fillStyle = 'rgba(30, 22, 18, 0.25)';
      ctx.fillRect(x, y + rh - 3, cw, 3);

      const bg = bCtx.createLinearGradient(x, y, x + cw, y);
      bg.addColorStop(0, '#555555');
      bg.addColorStop(0.5, '#eaeaea');
      bg.addColorStop(1, '#555555');
      bCtx.fillStyle = bg;
      bCtx.fillRect(x, y, cw, rh - 3);
    }
  }

  return {
    map: toTexture(cMap, 1, 1, true),
    bumpMap: toTexture(cBump, 1, 1, false),
  };
}

function makeGeiselGlassSet(): FacadeTextureSet {
  const size = 1024;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cMask, mCtx] = makeCanvas(size, size);
  const [cPbr, pCtx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);
  const [cEmis, eCtx] = makeCanvas(size, size);
  const rand = makeRand(197009);

  // Real Geisel Library glass: deep smoky charcoal-bronze glazing with crisp dark bronze mullions
  ctx.fillStyle = '#1f2830';
  ctx.fillRect(0, 0, size, size);
  mCtx.fillStyle = 'rgba(0, 0, 0, 1)';
  mCtx.fillRect(0, 0, size, size);
  // Low roughness (G=28 ~0.11), reflective (B=170 ~0.67) glass so PMREM reflects real La Jolla sky
  pCtx.fillStyle = 'rgb(0, 28, 170)';
  pCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const bays = 14;
  const bayW = size / bays;
  // Deep concrete overhang shadow header along top edge
  ctx.fillStyle = '#181e24';
  ctx.fillRect(0, 0, size, 48);
  pCtx.fillStyle = 'rgb(0, 165, 20)';
  pCtx.fillRect(0, 0, size, 48);

  for (let c = 0; c < bays; c++) {
    const x = c * bayW;
    // Deep anodized bronze vertical mullion
    ctx.fillStyle = '#25211e';
    ctx.fillRect(x, 0, 8, size);
    bCtx.fillStyle = '#e0e0e0';
    bCtx.fillRect(x, 0, 8, size);
    pCtx.fillStyle = 'rgb(0, 118, 145)';
    pCtx.fillRect(x, 0, 8, size);

    // Smoky charcoal-slate reflective architectural glass pane (authentic Geisel Library glazing)
    const shift = Math.floor((rand() - 0.5) * 8);
    const grad = ctx.createLinearGradient(x, 48, x, size);
    grad.addColorStop(0, `rgb(${40 + shift}, ${48 + shift}, ${56 + shift})`);
    grad.addColorStop(0.45, `rgb(${34 + shift}, ${42 + shift}, ${49 + shift})`);
    grad.addColorStop(1, `rgb(${26 + shift}, ${33 + shift}, ${40 + shift})`);
    ctx.fillStyle = grad;
    ctx.fillRect(x + 8, 48, bayW - 8, size - 48);

    // Subtle interior library acoustic baffles & concrete columns dimly visible behind glass
    ctx.fillStyle = 'rgba(195, 184, 162, 0.14)';
    ctx.fillRect(x + 8, 56, bayW - 8, 86);
    if (rand() > 0.52) {
      ctx.fillStyle = 'rgba(175, 168, 154, 0.10)';
      ctx.fillRect(x + 12, 360, bayW - 16, 120);
    }

    // Horizontal dark bronze transom bar
    ctx.fillStyle = '#26221f';
    ctx.fillRect(x, 340, bayW, 11);
    bCtx.fillStyle = '#d0d0d0';
    bCtx.fillRect(x, 340, bayW, 11);
    pCtx.fillStyle = 'rgb(0, 118, 145)';
    pCtx.fillRect(x, 340, bayW, 11);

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
    maskMap: toTexture(cMask, 1, 1, false),
    pbrMap: toTexture(cPbr, 1, 1, false),
    bumpMap: toTexture(cBump, 1, 1, false),
    emissiveMap: toTexture(cEmis, 1, 1, true),
  };
}

function makeArchitecturalConcrete(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);
  const rand = makeRand(1970);

  ctx.fillStyle = '#d1cbc0';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const noise = makeTileableNoise(size, 9, 19703);
  applyNeutralNoise(ctx, bCtx, size, noise, 0.75);

  // Subtle architectural precast panel grid & tie-rod cone holes (signature William Pereira brutalism)
  for (let y = 0; y < size; y += 64) {
    ctx.fillStyle = 'rgba(65, 58, 48, 0.08)';
    ctx.fillRect(0, y, size, 2);
    bCtx.fillStyle = '#555555';
    bCtx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 128) {
    ctx.fillStyle = 'rgba(65, 58, 48, 0.06)';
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

  addSubtleGrain(ctx, size, rand, 0.032, 2600);
  addSubtleGrain(bCtx, size, rand, 0.065, 2400);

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

function makeAsphaltSet(arterial = false): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);
  const rand = makeRand(arterial ? 9973 : 9941);

  // Sun-weathered California coastal slate asphalt
  ctx.fillStyle = arterial ? '#4e555d' : '#585f67';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle tire wear tracks
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  if (arterial) {
    for (const tx of [62, 160, 296, 396]) ctx.fillRect(tx, 0, 52, size);
  } else {
    ctx.fillRect(88, 0, 68, size);
    ctx.fillRect(356, 0, 68, size);
  }

  addSubtleGrain(ctx, size, rand, 0.055, 6500);
  addSubtleGrain(bCtx, size, rand, 0.12, 5000);

  // Clean concrete curb edge strips + white fog lines
  ctx.fillStyle = '#bfb8ac';
  ctx.fillRect(0, 0, 12, size);
  ctx.fillRect(size - 12, 0, 12, size);
  ctx.fillStyle = 'rgba(244, 240, 232, 0.78)';
  ctx.fillRect(19, 0, 6, size);
  ctx.fillRect(size - 25, 0, 6, size);

  if (arterial) {
    // Double California yellow centerline + white dashed lane dividers
    ctx.fillStyle = 'rgba(235, 186, 72, 0.9)';
    ctx.fillRect(size / 2 - 8, 0, 5, size);
    ctx.fillRect(size / 2 + 3, 0, 5, size);
    ctx.fillStyle = 'rgba(242, 242, 238, 0.75)';
    for (let y = 16; y < size; y += 128) {
      ctx.fillRect(size * 0.26, y, 5, 54);
      ctx.fillRect(size * 0.74 - 5, y, 5, 54);
    }
  } else {
    // Warm California golden-yellow dashed centerline
    ctx.fillStyle = 'rgba(232, 186, 84, 0.82)';
    for (let y = 18; y < size; y += 128) {
      ctx.fillRect(size / 2 - 4, y, 8, 64);
    }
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
    // Realistic warm mottled Sugar Gum eucalyptus peeling bark (tan, taupe, sage-gray, russet)
    ctx.fillStyle = '#a89d8b';
    ctx.fillRect(0, 0, size, size);
    const strips = ['#8c7f6d', '#c2b6a1', '#756a5b', '#b8aa93'];
    for (let i = 0; i < 64; i++) {
      ctx.fillStyle = strips[i % strips.length];
      ctx.fillRect(rand() * size, rand() * size, 6 + rand() * 18, 36 + rand() * 110);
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

function makeConcreteRoofSet(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);
  const rand = makeRand(9127);

  // Neutral-light gravel ballast & precast roof membrane so building roofColor vertex tint shines cleanly
  ctx.fillStyle = '#cfccc6';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const noise = makeTileableNoise(size, 11, 9133);
  applyNeutralNoise(ctx, bCtx, size, noise, 0.85);

  // Subtle architectural concrete parapet / roofing membrane seams
  ctx.strokeStyle = 'rgba(60, 56, 50, 0.16)';
  ctx.lineWidth = 2;
  bCtx.strokeStyle = '#585858';
  bCtx.lineWidth = 2;
  for (let p = 0; p < size; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(p, 0);
    bCtx.lineTo(p, size);
    bCtx.moveTo(0, p);
    bCtx.lineTo(size, p);
    bCtx.stroke();
  }

  // Fine ballast aggregate pebble dabs
  addSubtleGrain(ctx, size, rand, 0.05, 3600);
  addSubtleGrain(bCtx, size, rand, 0.12, 3200);

  return {
    map: toTexture(cMap, 1, 1, true),
    bumpMap: toTexture(cBump, 1, 1, false),
  };
}

function drawWrapped(
  size: number,
  x: number,
  y: number,
  pad: number,
  fn: (ox: number, oy: number) => void,
): void {
  const xs = [0];
  const ys = [0];
  if (x < pad) xs.push(size);
  else if (x > size - pad) xs.push(-size);
  if (y < pad) ys.push(size);
  else if (y > size - pad) ys.push(-size);
  for (const ox of xs) {
    for (const oy of ys) {
      fn(x + ox, y + oy);
    }
  }
}

function makeGroundGrassTexture(): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  const rand = makeRand(31415);

  // Neutral-bright ~0.84 base so multiplying onto macro lawn colors adds crisp blade texture without darkening
  ctx.fillStyle = '#d4dcc9';
  ctx.fillRect(0, 0, size, size);

  const noise = makeTileableNoise(size, 14, 31421);
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < noise.length; i++) {
    const n = noise[i];
    const p = i * 4;
    img.data[p] = Math.max(0, Math.min(255, img.data[p] + n));
    img.data[p + 1] = Math.max(0, Math.min(255, img.data[p + 1] + Math.round(n * 1.1)));
    img.data[p + 2] = Math.max(0, Math.min(255, img.data[p + 2] + Math.round(n * 0.85)));
  }
  ctx.putImageData(img, 0, 0);

  // Painterly game-like grass blade tufts & sunlit clover dabs
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 5 + rand() * 9;
    const tilt = (rand() - 0.5) * 0.65;
    const bright = rand() > 0.45;
    ctx.strokeStyle = bright
      ? `rgba(246, 255, 224, ${(0.12 + rand() * 0.16).toFixed(3)})`
      : `rgba(88, 118, 62, ${(0.14 + rand() * 0.18).toFixed(3)})`;
    ctx.lineWidth = 1.2 + rand() * 1.1;
    drawWrapped(size, x, y, 16, (wx, wy) => {
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + Math.sin(tilt) * len, wy - Math.cos(tilt) * len);
      ctx.stroke();
    });
  }

  return toTexture(canvas, 1, 1, true);
}

function makeGroundConcreteTexture(): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  const rand = makeRand(27182);

  ctx.fillStyle = '#cbc4b8';
  ctx.fillRect(0, 0, size, size);

  const noise = makeTileableNoise(size, 9, 27191);
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < noise.length; i++) {
    const n = noise[i];
    const p = i * 4;
    img.data[p] = Math.max(0, Math.min(255, img.data[p] + n));
    img.data[p + 1] = Math.max(0, Math.min(255, img.data[p + 1] + n));
    img.data[p + 2] = Math.max(0, Math.min(255, img.data[p + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  // Clean architectural campus concrete slab grid (4x4 slabs per tile)
  const step = size / 4;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const delta = Math.round((rand() - 0.5) * 10);
      if (delta !== 0) {
        ctx.fillStyle = delta > 0 ? `rgba(255,252,244,${(delta * 0.008).toFixed(3)})` : `rgba(45,40,32,${(-delta * 0.008).toFixed(3)})`;
        ctx.fillRect(col * step + 2, row * step + 2, step - 4, step - 4);
      }
    }
  }
  ctx.strokeStyle = 'rgba(72, 65, 56, 0.24)';
  ctx.lineWidth = 2;
  for (let p = 0; p < size; p += step) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  addSubtleGrain(ctx, size, rand, 0.038, 3000);

  return toTexture(canvas, 1, 1, true);
}

function makeGroundEarthTexture(): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  const rand = makeRand(16180);

  ctx.fillStyle = '#d3cabd';
  ctx.fillRect(0, 0, size, size);

  const noise = makeTileableNoise(size, 18, 16187);
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < noise.length; i++) {
    const n = noise[i];
    const p = i * 4;
    img.data[p] = Math.max(0, Math.min(255, img.data[p] + n));
    img.data[p + 1] = Math.max(0, Math.min(255, img.data[p + 1] + Math.round(n * 0.95)));
    img.data[p + 2] = Math.max(0, Math.min(255, img.data[p + 2] + Math.round(n * 0.82)));
  }
  ctx.putImageData(img, 0, 0);

  // Dappled eucalyptus leaf litter, pine needles & warm chaparral pebbles
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 4 + rand() * 10;
    ctx.strokeStyle =
      rand() > 0.45
        ? `rgba(116, 92, 64, ${(0.16 + rand() * 0.18).toFixed(3)})`
        : `rgba(235, 220, 185, ${(0.14 + rand() * 0.14).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    drawWrapped(size, x, y, 16, (wx, wy) => {
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + Math.cos(ang) * len, wy + Math.sin(ang) * len);
      ctx.stroke();
    });
  }
  addSubtleGrain(ctx, size, rand, 0.05, 2400);

  return toTexture(canvas, 1, 1, true);
}

function makeGroundSandRockTexture(): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  const rand = makeRand(46692);

  ctx.fillStyle = '#ddd4c4';
  ctx.fillRect(0, 0, size, size);

  const noise = makeTileableNoise(size, 15, 46703);
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < noise.length; i++) {
    const n = noise[i];
    const p = i * 4;
    img.data[p] = Math.max(0, Math.min(255, img.data[p] + n));
    img.data[p + 1] = Math.max(0, Math.min(255, img.data[p + 1] + Math.round(n * 0.94)));
    img.data[p + 2] = Math.max(0, Math.min(255, img.data[p + 2] + Math.round(n * 0.82)));
  }
  ctx.putImageData(img, 0, 0);

  // Subtle wind-swept coastal sand ripples & sandstone strata bands
  for (let y = 0; y < size; y += 16) {
    ctx.strokeStyle = y % 32 === 0 ? 'rgba(255, 248, 232, 0.16)' : 'rgba(138, 106, 72, 0.12)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const wy = y + Math.sin((x / size) * Math.PI * 4 + y * 0.08) * 3.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  addSubtleGrain(ctx, size, rand, 0.045, 2800);

  return toTexture(canvas, 1, 1, true);
}

export function createProceduralTextures(): ProceduralTextures {
  const styles: BuildingStyle[] = [
    'brutalist_fins',
    'revelle_modern',
    'plaza_stucco_glass',
    'engineering_concrete',
    'lab_curtainwall',
    'lln_modern',
    'erc_coastal_stucco',
    'campus_residential',
    'la_jolla_home',
    'athletic_arena',
    'parking_deck',
    'hospital_tower',
    'salk_kahn',
    'price_stucco',
    'glass_pavilion',
    'brf_louver_lab',
    'sixth_ntplln',
    'eighth_tdlln',
    'marshall_rwn',
    'seventh_village',
    'revelle_fleet_dorm',
    'performing_arts',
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
    roofTerracotta: makeTerracottaRoofSet(),
    roofConcrete: makeConcreteRoofSet(),
    geiselGlass: makeGeiselGlassSet(),
    geiselConcrete: makeArchitecturalConcrete(),
    paver: makePaverSet(),
    asphalt: makeAsphaltSet(false),
    arterialAsphalt: makeAsphaltSet(true),
    groundGrass: makeGroundGrassTexture(),
    groundConcrete: makeGroundConcreteTexture(),
    groundEarth: makeGroundEarthTexture(),
    groundSandRock: makeGroundSandRockTexture(),
    snakeMosaic: toTexture(sCanvas, 1, 1, true),
    eucLeaf: makeLeafClusterTexture('euc'),
    pineLeaf: makeLeafClusterTexture('pine'),
    palmFrond: makePalmFrondTexture(),
    barkEuc: makeBarkTexture('euc'),
    barkPine: makeBarkTexture('pine'),
    barkPalm: makeBarkTexture('palm'),
  };
}
