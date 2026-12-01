import * as THREE from 'three';
import type { BuildingStyle } from './types';

export interface ProceduralTextures {
  facades: Record<BuildingStyle, { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }>;
  geiselGlass: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture };
  paver: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  snakeMosaic: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function toTexture(canvas: HTMLCanvasElement, rx = 1, ry = 1, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

interface FacadePalette {
  wallBase: string;
  wallAlt: string;
  trim: string;
  frameColor: string;
  glassTop: string;
  glassBot: string;
  cols: number;
  rows: number;
}

const PALETTES: Record<BuildingStyle, FacadePalette> = {
  brutalist: {
    wallBase: '#aba59a',
    wallAlt: '#9e978b',
    trim: '#7d776d',
    frameColor: '#48453f',
    glassTop: '#2b3b47',
    glassBot: '#1d2933',
    cols: 6,
    rows: 4,
  },
  terracotta: {
    wallBase: '#cf9e7b',
    wallAlt: '#c18e6b',
    trim: '#e2d2bc',
    frameColor: '#694e3f',
    glassTop: '#334d5f',
    glassBot: '#213442',
    cols: 6,
    rows: 4,
  },
  sandstone: {
    wallBase: '#d8c8b0',
    wallAlt: '#ccb99e',
    trim: '#b8a388',
    frameColor: '#6d5e4e',
    glassTop: '#385769',
    glassBot: '#263f4e',
    cols: 5,
    rows: 4,
  },
  modern: {
    wallBase: '#4c5b6a',
    wallAlt: '#3e4c5b',
    trim: '#8e6242', // Warm cedar wood louver accent (Sixth / NTPLLN / Franklin Antonio)
    frameColor: '#25313c',
    glassTop: '#76a4c6',
    glassBot: '#466f8f',
    cols: 6,
    rows: 5,
  },
  athletic: {
    wallBase: '#a8b2bc',
    wallAlt: '#95a1ad',
    trim: '#697582',
    frameColor: '#37424d',
    glassTop: '#567a94',
    glassBot: '#395569',
    cols: 4,
    rows: 3,
  },
  residential: {
    wallBase: '#d4c3b0',
    wallAlt: '#c7b49e',
    trim: '#9a846c',
    frameColor: '#5d5044',
    glassTop: '#415a6b',
    glassBot: '#2d414f',
    cols: 5,
    rows: 4,
  },
  parking: {
    wallBase: '#97948d',
    wallAlt: '#8a8780',
    trim: '#b0ada6',
    frameColor: '#52504c',
    glassTop: '#23282e',
    glassBot: '#181c21',
    cols: 4,
    rows: 4,
  },
  research: {
    wallBase: '#c6c9cb',
    wallAlt: '#b6babd',
    trim: '#7d868f',
    frameColor: '#3e4750',
    glassTop: '#456880',
    glassBot: '#2d495c',
    cols: 6,
    rows: 4,
  },
};

function makeFacadePair(style: BuildingStyle): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const p = PALETTES[style];
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cEmis, eCtx] = makeCanvas(size, size);

  ctx.fillStyle = p.wallBase;
  ctx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const rowH = size / p.rows;
  const colW = size / p.cols;

  let seed = style.length * 9173 + style.charCodeAt(0) * 131 + 31;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Concrete/stucco floor courses & subtle vertical formwork/panel joints
  for (let r = 0; r < p.rows; r++) {
    const y0 = r * rowH;
    ctx.fillStyle = r % 2 === 0 ? p.wallBase : p.wallAlt;
    ctx.fillRect(0, y0, size, rowH);

    // Subtle concrete slab seam
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y0, size, 4);

    if (style === 'brutalist') {
      // Board-formed concrete striations + deep sun-brow overhang shadow
      ctx.fillStyle = p.trim;
      ctx.fillRect(0, y0 + 6, size, 12);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, y0 + 18, size, 7);
    } else if (style === 'terracotta') {
      // Precast cream belt band between terracotta stories
      ctx.fillStyle = p.trim;
      ctx.fillRect(0, y0 + 2, size, 10);
    } else if (style === 'athletic') {
      // Vertical ribbed metal siding lines
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let x = 0; x < size; x += 12) {
        ctx.fillRect(x, y0, 3, rowH);
      }
    }
  }

  for (let c = 0; c < p.cols; c++) {
    ctx.fillStyle = 'rgba(0,0,0,0.07)';
    ctx.fillRect(c * colW, 0, 2, size);
  }

  for (let r = 0; r < p.rows; r++) {
    for (let c = 0; c < p.cols; c++) {
      const y0 = r * rowH;
      const x0 = c * colW;

      if (style === 'parking') {
        const bayX = x0 + 4;
        const bayY = y0 + 28;
        const bayW = colW - 8;
        const bayH = rowH - 42;
        ctx.fillStyle = '#20262d';
        ctx.fillRect(bayX, bayY, bayW, bayH);
        // Safety cable / concrete guardrail beam
        ctx.fillStyle = p.trim;
        ctx.fillRect(x0, y0 + rowH - 18, colW, 18);
        if (rand() > 0.55) {
          eCtx.fillStyle = '#ffebb8';
          eCtx.fillRect(x0 + colW * 0.22, bayY + 5, colW * 0.56, 6);
        }
        continue;
      }

      const padX = style === 'modern' ? 4 : style === 'brutalist' ? 4 : style === 'research' ? 5 : 12;
      const padTop = style === 'modern' ? 8 : style === 'brutalist' ? 25 : 22;
      const padBot = style === 'modern' ? 8 : style === 'brutalist' ? 18 : 20;

      const wx = x0 + padX;
      const wy = y0 + padTop;
      const ww = colW - padX * 2;
      const wh = rowH - padTop - padBot;

      // Window frame / recessed reveal
      ctx.fillStyle = p.frameColor;
      ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      // Gradient glass pane
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, p.glassTop);
      grad.addColorStop(1, p.glassBot);
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Crisp sky reflection highlight in upper pane
      ctx.fillStyle = style === 'modern' ? 'rgba(218, 238, 255, 0.25)' : 'rgba(210, 232, 255, 0.14)';
      ctx.fillRect(wx, wy, ww, wh * 0.38);

      // Mullion divider
      ctx.fillStyle = p.frameColor;
      ctx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);

      // Style-specific architectural facade details
      if (style === 'modern' && (c + r) % 3 === 0) {
        // Warm cedar wood vertical louver fin beside modern glass curtain bays
        ctx.fillStyle = p.trim;
        ctx.fillRect(x0 + 2, y0 + 2, 7, rowH - 4);
      } else if (style === 'residential') {
        // Balcony railing bar across lower third
        ctx.fillStyle = '#e5ded2';
        ctx.fillRect(wx - 2, wy + wh * 0.65, ww + 4, 4);
      } else if (style === 'research') {
        // Vertical aluminum brise-soleil fins
        ctx.fillStyle = p.trim;
        ctx.fillRect(x0 + 1, y0 + 8, 5, rowH - 12);
      }

      // Nighttime interior illumination
      const roll = rand();
      if (roll > 0.42) {
        eCtx.fillStyle = roll > 0.84 ? '#cbe6ff' : roll > 0.62 ? '#ffd58e' : '#ffbd69';
        eCtx.fillRect(wx + 2, wy + 2, Math.max(2, ww - 4), Math.max(2, wh - 4));
      }
    }
  }

  return {
    map: toTexture(cMap, 1, 1, true),
    emissiveMap: toTexture(cEmis, 1, 1, true),
  };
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
  const facades = {} as Record<
    BuildingStyle,
    { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }
  >;
  for (const s of styles) {
    facades[s] = makeFacadePair(s);
  }

  // Geisel Library signature dark-bronze mullion glass + warm glowing lantern study floors
  const [gMap, gCtx] = makeCanvas(512, 512);
  const [gEmis, geCtx] = makeCanvas(512, 512);
  gCtx.fillStyle = '#203240';
  gCtx.fillRect(0, 0, 512, 512);
  geCtx.fillStyle = '#000000';
  geCtx.fillRect(0, 0, 512, 512);

  for (let r = 0; r < 4; r++) {
    const y = r * 128;
    // Deep precast concrete floor spandrel
    gCtx.fillStyle = '#aea89e';
    gCtx.fillRect(0, y, 512, 22);
    gCtx.fillStyle = 'rgba(0,0,0,0.25)';
    gCtx.fillRect(0, y + 22, 512, 6);

    for (let c = 0; c < 12; c++) {
      const x = c * (512 / 12);
      const cellW = 512 / 12;
      gCtx.fillStyle = '#18222c';
      gCtx.fillRect(x, y + 28, 4, 100);
      const glassGrad = gCtx.createLinearGradient(x, y + 28, x, y + 128);
      glassGrad.addColorStop(0, '#3e627e');
      glassGrad.addColorStop(1, '#243c4e');
      gCtx.fillStyle = glassGrad;
      gCtx.fillRect(x + 4, y + 28, cellW - 4, 100);

      gCtx.fillStyle = 'rgba(215, 238, 255, 0.2)';
      gCtx.fillRect(x + 4, y + 28, cellW - 4, 34);

      const lit = (r * 7 + c * 3) % 5 !== 0;
      if (lit) {
        geCtx.fillStyle = (r + c) % 3 === 0 ? '#ffe3aa' : '#ffc973';
        geCtx.fillRect(x + 5, y + 32, cellW - 7, 92);
      }
    }
  }

  // Library Walk architectural warm concrete pavers + subtle terracotta accent strip
  const [pCanvas, pCtx] = makeCanvas(256, 256);
  pCtx.fillStyle = '#cbbba5';
  pCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const offset = (row % 2) * 16;
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + offset;
      pCtx.fillStyle = (row + col) % 2 === 0 ? '#c4b39c' : '#d2c3ad';
      pCtx.fillRect(x + 1, y + 1, 30, 30);
    }
  }
  pCtx.fillStyle = '#a7745c';
  pCtx.fillRect(0, 0, 14, 256);
  pCtx.fillRect(242, 0, 14, 256);

  // Road asphalt texture with faint center striping
  const [aCanvas, aCtx] = makeCanvas(256, 256);
  aCtx.fillStyle = '#3c4249';
  aCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    aCtx.fillRect(x, y, 2, 2);
  }
  aCtx.fillStyle = 'rgba(235, 200, 110, 0.35)';
  for (let y = 12; y < 256; y += 64) {
    aCtx.fillRect(126, y, 4, 28);
  }

  // Alexis Smith Snake Path hexagonal scale mosaic texture
  const [sCanvas, sCtx] = makeCanvas(128, 128);
  sCtx.fillStyle = '#4f5e56';
  sCtx.fillRect(0, 0, 128, 128);
  const colors = ['#596d62', '#6f7f73', '#425048', '#8c9487', '#38463f'];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cx = col * 16 + (row % 2) * 8;
      const cy = row * 16 + 8;
      sCtx.fillStyle = colors[(row * 3 + col * 5) % colors.length];
      sCtx.beginPath();
      sCtx.arc(cx, cy, 6.5, 0, Math.PI * 2);
      sCtx.fill();
    }
  }

  return {
    facades,
    geiselGlass: {
      map: toTexture(gMap, 1, 1, true),
      emissiveMap: toTexture(gEmis, 1, 1, true),
    },
    paver: toTexture(pCanvas, 1, 1, true),
    asphalt: toTexture(aCanvas, 1, 1, true),
    snakeMosaic: toTexture(sCanvas, 1, 1, true),
  };
}
