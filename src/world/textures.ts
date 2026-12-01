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

function makeFacadePair(
  wallBase: string,
  wallAlt: string,
  frameColor: string,
  glassColor: string,
  windowCols: number,
  windowRows: number,
  style: BuildingStyle,
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const size = 256;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cEmis, eCtx] = makeCanvas(size, size);

  ctx.fillStyle = wallBase;
  ctx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Subtle architectural concrete/stucco horizontal courses
  const rowH = size / windowRows;
  const colW = size / windowCols;
  for (let r = 0; r < windowRows; r++) {
    ctx.fillStyle = r % 2 === 0 ? wallBase : wallAlt;
    ctx.fillRect(0, r * rowH, size, rowH);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, r * rowH, size, 3);
  }

  let seed = style.length * 9173 + 31;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let r = 0; r < windowRows; r++) {
    for (let c = 0; c < windowCols; c++) {
      const padX = style === 'modern' ? 3 : style === 'brutalist' ? 2 : 7;
      const padY = style === 'modern' ? 5 : style === 'brutalist' ? 11 : 10;
      const wx = c * colW + padX;
      const wy = r * rowH + padY;
      const ww = colW - padX * 2;
      const wh = rowH - padY * 2;

      if (style === 'parking') {
        ctx.fillStyle = '#2a3038';
        ctx.fillRect(c * colW + 2, r * rowH + 14, colW - 4, rowH - 22);
        if (rand() > 0.65) {
          eCtx.fillStyle = '#ffe5ad';
          eCtx.fillRect(c * colW + colW * 0.25, r * rowH + 16, colW * 0.5, 4);
        }
        continue;
      }

      ctx.fillStyle = frameColor;
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      ctx.fillStyle = glassColor;
      ctx.fillRect(wx, wy, ww, wh);

      // Subtle sky reflection gradient inside glass
      ctx.fillStyle = 'rgba(210, 232, 255, 0.14)';
      ctx.fillRect(wx, wy, ww, wh * 0.42);

      // Night window illumination (some rooms warm, some cool study lights, some dark)
      const roll = rand();
      if (roll > 0.44) {
        eCtx.fillStyle = roll > 0.85 ? '#c7e3ff' : roll > 0.62 ? '#ffd28a' : '#ffba66';
        eCtx.fillRect(wx + 1, wy + 1, Math.max(1, ww - 2), Math.max(1, wh - 2));
      }
    }
  }

  return {
    map: toTexture(cMap, 1, 1, true),
    emissiveMap: toTexture(cEmis, 1, 1, true),
  };
}

export function createProceduralTextures(): ProceduralTextures {
  const facades: Record<BuildingStyle, { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }> = {
    brutalist: makeFacadePair('#b5afa6', '#a8a298', '#68645e', '#324250', 6, 4, 'brutalist'),
    sandstone: makeFacadePair('#d6c6af', '#cbb9a0', '#8d7a64', '#394f5f', 5, 4, 'sandstone'),
    modern: makeFacadePair('#6d7a88', '#5e6b79', '#313d49', '#6e97b8', 6, 5, 'modern'),
    athletic: makeFacadePair('#a8b1ba', '#98a2ac', '#46515c', '#4f6d85', 4, 3, 'athletic'),
    residential: makeFacadePair('#d2c5b5', '#c8b8a6', '#7b6c5c', '#405361', 5, 4, 'residential'),
    parking: makeFacadePair('#999690', '#8b8882', '#55534e', '#262b31', 4, 4, 'parking'),
  };

  // Geisel Library signature angled mullion glass + warm glowing lantern interiors
  const [gMap, gCtx] = makeCanvas(256, 256);
  const [gEmis, geCtx] = makeCanvas(256, 256);
  gCtx.fillStyle = '#253949';
  gCtx.fillRect(0, 0, 256, 256);
  geCtx.fillStyle = '#000000';
  geCtx.fillRect(0, 0, 256, 256);

  for (let r = 0; r < 4; r++) {
    const y = r * 64;
    // Concrete floor slab band
    gCtx.fillStyle = '#aba69e';
    gCtx.fillRect(0, y, 256, 12);
    for (let c = 0; c < 8; c++) {
      const x = c * 32;
      gCtx.fillStyle = '#18242e';
      gCtx.fillRect(x, y + 12, 3, 52);
      gCtx.fillStyle = '#33536b';
      gCtx.fillRect(x + 3, y + 12, 29, 52);
      gCtx.fillStyle = 'rgba(200, 232, 255, 0.18)';
      gCtx.fillRect(x + 3, y + 12, 29, 20);
      // Warm golden-cream study floors inside Geisel
      const lit = (r * 7 + c * 3) % 5 !== 0;
      if (lit) {
        geCtx.fillStyle = (r + c) % 3 === 0 ? '#ffe0a3' : '#ffc973';
        geCtx.fillRect(x + 4, y + 14, 27, 48);
      }
    }
  }

  // Library Walk warm stone paver texture
  const [pCanvas, pCtx] = makeCanvas(128, 128);
  pCtx.fillStyle = '#cbbba5';
  pCtx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    const offset = (row % 2) * 16;
    for (let col = -1; col < 5; col++) {
      const x = col * 32 + offset;
      pCtx.fillStyle = (row + col) % 2 === 0 ? '#c4b29a' : '#d2c2ac';
      pCtx.fillRect(x + 1, y + 1, 30, 30);
    }
  }

  // Road asphalt texture
  const [aCanvas, aCtx] = makeCanvas(128, 128);
  aCtx.fillStyle = '#40454c';
  aCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 600; i++) {
    const x = (i * 73) % 128;
    const y = (i * 137) % 128;
    aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    aCtx.fillRect(x, y, 2, 2);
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
