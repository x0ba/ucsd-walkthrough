import * as THREE from 'three';
import type { CampusData, TerrainData } from './types';
import type { ProceduralTextures } from './textures';

interface WalkableDeck {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

interface WalkableRamp {
  minX: number;
  maxX: number;
  zStart: number;
  yStart: number;
  zEnd: number;
  yEnd: number;
}

interface WalkableBridgeSeg {
  ax: number;
  az: number;
  ay: number;
  bx: number;
  bz: number;
  by: number;
  halfWidth: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface TerrainShaderUniforms {
  uTime: { value: number };
  uNight: { value: number };
  uCloudStrength: { value: number };
  uSplatMap: { value: THREE.Texture | null };
  uTexGrass: { value: THREE.Texture | null };
  uTexConcrete: { value: THREE.Texture | null };
  uTexEarth: { value: THREE.Texture | null };
  uTexSand: { value: THREE.Texture | null };
}

export class TerrainSystem {
  readonly data: TerrainData;
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshStandardMaterial;
  readonly oceanMesh: THREE.Mesh;
  readonly oceanMaterial: THREE.ShaderMaterial;
  readonly shaderUniforms: TerrainShaderUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0 },
    uCloudStrength: { value: 0.16 },
    uSplatMap: { value: null },
    uTexGrass: { value: null },
    uTexConcrete: { value: null },
    uTexEarth: { value: null },
    uTexSand: { value: null },
  };

  private decks: WalkableDeck[] = [];
  private ramps: WalkableRamp[] = [];
  private bridgeSegs: WalkableBridgeSeg[] = [];
  hasAerialGround = false;

  constructor(data: TerrainData) {
    this.data = this.sanitizeCampusGrade(data);
    const { mesh, material } = this.buildTerrainMesh();
    this.mesh = mesh;
    this.material = material;
    const ocean = this.buildOceanMesh();
    this.oceanMesh = ocean.mesh;
    this.oceanMaterial = ocean.material;
  }

  /**
   * Grades the immediate Geisel Library podium footprint smoothly with an elliptical falloff
   * so Library Walk rises flush to the Floor 2 portal while preserving the gentle grassy side slopes.
   */
  private sanitizeCampusGrade(raw: TerrainData): TerrainData {
    const heights = [...raw.heights];
    const { cols, rows, minX, maxX, minZ, maxZ } = raw;
    const width = maxX - minX;
    const depth = maxZ - minZ;

    const sampleRaw = (x: number, z: number): number => {
      const fx = Math.max(0, Math.min(cols - 1.001, ((x - minX) / width) * (cols - 1)));
      const fz = Math.max(0, Math.min(rows - 1.001, ((z - minZ) / depth) * (rows - 1)));
      const c0 = Math.floor(fx);
      const r0 = Math.floor(fz);
      return heights[r0 * cols + c0];
    };
    const hSouth = sampleRaw(0, 56);
    const hCenter = Math.min(sampleRaw(0, 16), hSouth + 0.25);
    const hLwEnd = sampleRaw(0, 84);

    for (let r = 0; r < rows; r++) {
      const wz = minZ + (r / (rows - 1)) * depth;
      if (wz < -42 || wz > 86) continue;
      for (let c = 0; c < cols; c++) {
        const wx = minX + (c / (cols - 1)) * width;
        if (wx < -48 || wx > 48) continue;

        const idx = r * cols + c;

        // Smooth Geisel Forum & Library Walk south approach corridor (eliminates 3DEP DEM trench/berms at z=40..72)
        if (wz >= 24 && wz <= 86 && Math.abs(wx) <= 24) {
          const latFrac = THREE.MathUtils.clamp((Math.abs(wx) - 10) / 14, 0, 1);
          const latW = 1 - latFrac * latFrac * (3 - 2 * latFrac);
          const zFade = wz > 72 ? 1 - THREE.MathUtils.smoothstep(wz, 72, 86) : 1;
          const tLw = THREE.MathUtils.clamp((wz - 24) / 60, 0, 1);
          const corridorH = THREE.MathUtils.lerp(hCenter - 0.15, hLwEnd, tLw);
          heights[idx] = THREE.MathUtils.lerp(heights[idx], corridorH, latW * zFade * 0.96);
        }

        if (wz > 60) continue;
        const rx = wx / 48;
        const rz = (wz - 6) / 46;
        const dist = Math.hypot(rx, rz);
        if (dist >= 1) continue;

        const edge = 1 - dist;
        const w = edge * edge * (3 - 2 * edge);
        const t = THREE.MathUtils.clamp((wz - 14) / 38, 0, 1);
        const targetH = THREE.MathUtils.lerp(hCenter - 0.2, hSouth, t);
        heights[idx] = THREE.MathUtils.lerp(heights[idx], targetH, w * 0.85);
      }
    }

    return { ...raw, heights };
  }

  addWalkableDeck(minX: number, maxX: number, minZ: number, maxZ: number, y: number): void {
    this.decks.push({ minX, maxX, minZ, maxZ, y });
  }

  addWalkableRamp(
    minX: number,
    maxX: number,
    zStart: number,
    yStart: number,
    zEnd: number,
    yEnd: number,
  ): void {
    this.ramps.push({ minX, maxX, zStart, yStart, zEnd, yEnd });
  }

  addWalkableBridgePath(pts: [number, number, number][], halfWidth: number): void {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay, az] = pts[i];
      const [bx, by, bz] = pts[i + 1];
      this.bridgeSegs.push({
        ax,
        ay,
        az,
        bx,
        by,
        bz,
        halfWidth,
        minX: Math.min(ax, bx) - halfWidth,
        maxX: Math.max(ax, bx) + halfWidth,
        minZ: Math.min(az, bz) - halfWidth,
        maxZ: Math.max(az, bz) + halfWidth,
      });
    }
  }

  getGroundHeight(x: number, z: number): number {
    const { cols, rows, minX, maxX, minZ, maxZ, heights } = this.data;
    const fx = ((x - minX) / (maxX - minX)) * (cols - 1);
    const fz = ((z - minZ) / (maxZ - minZ)) * (rows - 1);
    const cx = Math.max(0, Math.min(cols - 1, fx));
    const cz = Math.max(0, Math.min(rows - 1, fz));
    const x0 = Math.min(cols - 2, Math.floor(cx));
    const z0 = Math.min(rows - 2, Math.floor(cz));
    const x1 = x0 + 1;
    const z1 = z0 + 1;
    const wx = cx - x0;
    const wz = cz - z0;
    const h00 = heights[z0 * cols + x0];
    const h10 = heights[z0 * cols + x1];
    const h01 = heights[z1 * cols + x0];
    const h11 = heights[z1 * cols + x1];
    return wx + wz <= 1
      ? h00 + (h10 - h00) * wx + (h01 - h00) * wz
      : h11 + (h01 - h11) * (1 - wx) + (h10 - h11) * (1 - wz);
  }

  getSurfaceHeight(x: number, z: number, currentY?: number): number {
    let best = this.getGroundHeight(x, z);
    for (const d of this.decks) {
      if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ && d.y > best) {
        best = d.y;
      }
    }
    for (const r of this.ramps) {
      if (x < r.minX || x > r.maxX) continue;
      const zMin = Math.min(r.zStart, r.zEnd);
      const zMax = Math.max(r.zStart, r.zEnd);
      if (z < zMin || z > zMax) continue;
      const span = r.zEnd - r.zStart;
      const t = Math.abs(span) > 1e-4 ? Math.max(0, Math.min(1, (z - r.zStart) / span)) : 0;
      const ry = r.yStart + (r.yEnd - r.yStart) * t;
      if (ry > best) best = ry;
    }
    for (const seg of this.bridgeSegs) {
      if (x < seg.minX || x > seg.maxX || z < seg.minZ || z > seg.maxZ) continue;
      const dx = seg.bx - seg.ax;
      const dz = seg.bz - seg.az;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((x - seg.ax) * dx + (z - seg.az) * dz) / lenSq));
      const px = seg.ax + t * dx;
      const pz = seg.az + t * dz;
      const d = Math.hypot(x - px, z - pz);
      if (d <= seg.halfWidth) {
        const by = seg.ay + (seg.by - seg.ay) * t;
        // Only snap up onto an elevated bridge if player is already near/above deck height (or currentY omitted)
        if (currentY === undefined || currentY >= by - 1.6) {
          if (by > best) best = by;
        }
      }
    }
    return best;
  }

  /**
   * Generates a 100% handcrafted procedural video-game campus ground map (4096x4096 macro albedo)
   * paired with a 2048x2048 RGB surface splat mask for crisp close-up grass/concrete/earth/sandstone detail.
   */
  applyCampusGroundTexture(campus: CampusData, textures: ProceduralTextures): void {
    this.hasAerialGround = false;
    this.shaderUniforms.uTexGrass.value = textures.groundGrass;
    this.shaderUniforms.uTexConcrete.value = textures.groundConcrete;
    this.shaderUniforms.uTexEarth.value = textures.groundEarth;
    this.shaderUniforms.uTexSand.value = textures.groundSandRock;

    const { albedoTex, splatTex } = this.buildStylizedGroundMap(campus);
    this.shaderUniforms.uSplatMap.value = splatTex;
    this.setGroundMap(albedoTex);
  }

  private buildStylizedGroundMap(campus: CampusData): {
    albedoTex: THREE.CanvasTexture;
    splatTex: THREE.CanvasTexture;
  } {
    const size = 4096;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const splatSize = 2048;
    const splatCanvas = document.createElement('canvas');
    splatCanvas.width = splatSize;
    splatCanvas.height = splatSize;
    const sCtx = splatCanvas.getContext('2d')!;

    const { cols, rows, minX, maxX, minZ, maxZ, heights, originElev } = this.data;
    const width = maxX - minX;
    const depth = maxZ - minZ;

    // 1. Base sunlit La Jolla coastal topography (512px smooth elevation/slope map upscaled)
    const baseSize = 512;
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = baseSize;
    baseCanvas.height = baseSize;
    const bCtx = baseCanvas.getContext('2d')!;
    const img = bCtx.createImageData(baseSize, baseSize);

    const splatBase = document.createElement('canvas');
    splatBase.width = baseSize;
    splatBase.height = baseSize;
    const sbCtx = splatBase.getContext('2d')!;
    const sImg = sbCtx.createImageData(baseSize, baseSize);

    // Sunlit California video-game palette
    const cWetSand = new THREE.Color('#cfb990');
    const cSand = new THREE.Color('#ecdab4');
    const cBluff = new THREE.Color('#d6ac7d');
    const cBluffDark = new THREE.Color('#ae8158');
    const cChaparral = new THREE.Color('#8e9664');
    const cCoastalDry = new THREE.Color('#b09e72');
    const cMesa = new THREE.Color('#8ea866');
    const cCampus = new THREE.Color('#82a35d');
    const tmp = new THREE.Color();

    const stepX = width / (cols - 1);
    const stepZ = depth / (rows - 1);

    for (let py = 0; py < baseSize; py++) {
      const wz = minZ + (py / (baseSize - 1)) * depth;
      const fz = ((wz - minZ) / depth) * (rows - 1);
      const r0 = Math.max(0, Math.min(rows - 1, Math.round(fz)));

      for (let px = 0; px < baseSize; px++) {
        const wx = minX + (px / (baseSize - 1)) * width;
        const fc = ((wx - minX) / width) * (cols - 1);
        const c0 = Math.max(0, Math.min(cols - 1, Math.round(fc)));

        const h = this.getGroundHeight(wx, wz);
        const hL = heights[r0 * cols + Math.max(0, c0 - 1)];
        const hR = heights[r0 * cols + Math.min(cols - 1, c0 + 1)];
        const hU = heights[Math.max(0, r0 - 1) * cols + c0];
        const hD = heights[Math.min(rows - 1, r0 + 1) * cols + c0];
        const slope = Math.hypot((hR - hL) / (2 * stepX), (hD - hU) / (2 * stepZ));

        const absElev = h + originElev;
        const isCoastalBluff = wx < -580;
        let wGrass = 0;
        let wConcrete = 0;
        let wSand = 0;

        if (absElev < 2.2) {
          tmp.copy(cWetSand);
          wSand = 1.0;
        } else if (absElev < 7.2) {
          tmp.copy(cSand);
          wSand = 1.0;
        } else if (isCoastalBluff && slope > 0.18) {
          // Iconic striated Torrey Pines sandstone coastal cliffs facing the Pacific
          const strata = Math.sin(absElev * 0.65 + wx * 0.025) * 0.5 + 0.5;
          tmp.copy(cBluffDark).lerp(cBluff, strata);
          tmp.lerp(cSand, Math.min(0.42, (slope - 0.18) * 0.85));
          wSand = 0.88;
        } else if (wx < -680 && absElev < 105) {
          // Authentic dusty coastal sage & golden dry Torrey Pines bluff chaparral
          const sageMix = Math.max(0, Math.min(1, (-680 - wx) / 480));
          tmp.copy(cChaparral).lerp(cCoastalDry, sageMix * 0.65);
          tmp.lerp(cBluff, Math.min(0.45, slope * 1.1));
          wSand = Math.min(0.8, 0.25 + sageMix * 0.45 + slope * 0.8);
          wGrass = 0.15;
        } else if (slope > (Math.hypot(wx, wz) < 950 ? 0.40 : 0.24)) {
          // Inland UCSD canyons (Pepper Canyon / Eucalyptus ravines) -> woodland earth (R=G=B=0 -> earth=1)
          tmp.set('#6a7e4f').lerp(cChaparral, Math.min(1, (slope - 0.24) * 1.4));
          wGrass = 0.26;
        } else {
          const distFromCenter = Math.hypot(wx, wz);
          const campusBlend = Math.max(0, 1 - distFromCenter / 1080);
          tmp.copy(cMesa).lerp(cCampus, campusBlend * 0.85);
          wGrass = 0.78;
        }

        const broad =
          Math.sin(wx * 0.018 + wz * 0.014) * 0.024 +
          Math.cos(wx * 0.047 - wz * 0.039) * 0.016;

        const off = (py * baseSize + px) * 4;
        img.data[off] = Math.round(Math.min(1, Math.max(0, tmp.r + broad)) * 255);
        img.data[off + 1] = Math.round(Math.min(1, Math.max(0, tmp.g + broad * 1.05)) * 255);
        img.data[off + 2] = Math.round(Math.min(1, Math.max(0, tmp.b + broad * 0.7)) * 255);
        img.data[off + 3] = 255;

        // Splat weights in RGB (A always 255 to avoid premultiplied alpha loss!)
        const sumW = Math.max(1, wGrass + wConcrete + wSand);
        sImg.data[off] = Math.round((wGrass / sumW) * 255);
        sImg.data[off + 1] = Math.round((wConcrete / sumW) * 255);
        sImg.data[off + 2] = Math.round((wSand / sumW) * 255);
        sImg.data[off + 3] = 255;
      }
    }
    bCtx.putImageData(img, 0, 0);
    ctx.drawImage(baseCanvas, 0, 0, size, size);
    sbCtx.putImageData(sImg, 0, 0);
    sCtx.drawImage(splatBase, 0, 0, splatSize, splatSize);

    const toPx = (wx: number, wz: number, dim = size): [number, number] => [
      ((wx - minX) / width) * dim,
      ((wz - minZ) / depth) * dim,
    ];

    const tracePolyOn = (
      targetCtx: CanvasRenderingContext2D,
      poly: [number, number][],
      dim: number,
    ) => {
      targetCtx.beginPath();
      for (let i = 0; i < poly.length; i++) {
        const [cx, cy] = toPx(poly[i][0], poly[i][1], dim);
        if (i === 0) targetCtx.moveTo(cx, cy);
        else targetCtx.lineTo(cx, cy);
      }
      targetCtx.closePath();
    };

    const fillSplatPoly = (poly: [number, number][], rgb: string) => {
      tracePolyOn(sCtx, poly, splatSize);
      sCtx.fillStyle = rgb;
      sCtx.fill();
    };

    const bboxPx = (poly: [number, number][], dim = size) => {
      let lx0 = Infinity,
        lx1 = -Infinity,
        lz0 = Infinity,
        lz1 = -Infinity;
      for (const [px, pz] of poly) {
        if (px < lx0) lx0 = px;
        if (px > lx1) lx1 = px;
        if (pz < lz0) lz0 = pz;
        if (pz > lz1) lz1 = pz;
      }
      const [sx0, sy0] = toPx(lx0, lz0, dim);
      const [sx1, sy1] = toPx(lx1, lz1, dim);
      return { sx0, sy0, sx1, sy1, fw: sx1 - sx0, fh: sy1 - sy0 };
    };

    // 2. Eucalyptus Grove & canyon woodland floor (splat RGB = 0,0,0 -> earth/leaf litter)
    for (const a of campus.areas) {
      if (a.kind !== 'forest' || a.poly.length < 3) continue;
      tracePolyOn(ctx, a.poly, size);
      ctx.fillStyle = '#6c7c4e';
      ctx.fill();
      ctx.strokeStyle = 'rgba(108, 124, 78, 0.45)';
      ctx.lineWidth = 4;
      ctx.stroke();
      fillSplatPoly(a.poly, 'rgb(0, 0, 0)');
    }

    // 3. Manicured UCSD campus lawns, athletic fields, tracks & courts
    for (const a of campus.areas) {
      if ((a.kind !== 'lawn' && a.kind !== 'track' && a.kind !== 'court') || a.poly.length < 3) {
        continue;
      }
      const lname = (a.name || '').toLowerCase();
      const isTrack = a.kind === 'track' || lname.includes('track');
      const isCourt = a.kind === 'court' || lname.includes('tennis') || lname.includes('basketball');

      tracePolyOn(ctx, a.poly, size);
      if (isTrack) {
        ctx.fillStyle = '#c47a70';
      } else if (isCourt) {
        ctx.fillStyle = '#2f6c78';
      } else if (lname.includes('field') || lname.includes('lawn') || lname.includes('quad')) {
        ctx.fillStyle = '#75a352';
      } else {
        ctx.fillStyle = '#7ca658';
      }
      ctx.fill();

      ctx.strokeStyle = isTrack || isCourt ? 'rgba(218, 208, 192, 0.55)' : 'rgba(96, 132, 66, 0.32)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      fillSplatPoly(a.poly, isTrack || isCourt ? 'rgb(0, 255, 0)' : 'rgb(255, 0, 0)');

      // Track oval lane markings (authentic Triton Track clay-terracotta oval + 6 lanes + rectangular green infield)
      if (isTrack) {
        ctx.save();
        ctx.clip();
        const { sx0, sy0, fw, fh } = bboxPx(a.poly);
        const cx = sx0 + fw * 0.5;
        const cy = sy0 + fh * 0.5;
        ctx.strokeStyle = 'rgba(252, 248, 242, 0.82)';
        ctx.lineWidth = 1.4;
        for (let lane = 0; lane < 6; lane++) {
          const rx = Math.max(8, fw * (0.46 - lane * 0.025));
          const ry = Math.max(12, fh * (0.47 - lane * 0.018));
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Rectangular green infield inside the oval matching z18 ortho
        ctx.fillStyle = '#5e8e44';
        const infW = Math.max(8, fw * 0.54);
        const infH = Math.max(14, fh * 0.58);
        ctx.fillRect(cx - infW * 0.5, cy - infH * 0.5, infW, infH);
        ctx.restore();
        continue;
      }

      // Crisp athletic court boundary & service lines
      if (isCourt) {
        ctx.save();
        ctx.clip();
        const { sx0, sy0, fw, fh } = bboxPx(a.poly);
        ctx.strokeStyle = 'rgba(248, 252, 255, 0.82)';
        ctx.lineWidth = 2.0;
        const pad = Math.min(fw, fh) * 0.12;
        ctx.strokeRect(sx0 + pad, sy0 + pad, Math.max(6, fw - pad * 2), Math.max(6, fh - pad * 2));
        ctx.beginPath();
        ctx.moveTo(sx0 + pad, sy0 + fh * 0.5);
        ctx.lineTo(sx0 + fw - pad, sy0 + fh * 0.5);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      // Mowing stripes & athletic field lines
      if (
        lname.includes('field') ||
        lname.includes('sun god lawn') ||
        lname.includes('quad') ||
        lname.includes('east lawn') ||
        lname.includes('west lawn') ||
        lname.includes('softball')
      ) {
        ctx.save();
        ctx.clip();
        const { sx0, sy0, sy1, fw, fh } = bboxPx(a.poly);
        ctx.fillStyle = 'rgba(248, 255, 224, 0.08)';
        for (let y = sy0; y < sy1; y += 14) {
          ctx.fillRect(sx0, y, fw, 7);
        }
        if (lname.includes('softball')) {
          ctx.fillStyle = '#c49b6c';
          ctx.beginPath();
          ctx.arc(sx0 + fw * 0.38, sy0 + fh * 0.62, Math.min(fw, fh) * 0.24, -Math.PI * 0.5, 0);
          ctx.lineTo(sx0 + fw * 0.38, sy0 + fh * 0.62);
          ctx.closePath();
          ctx.fill();
        } else if (
          lname.includes('rimac field') ||
          lname.includes('warren field') ||
          lname.includes('muir field') ||
          lname.includes('marshall field')
        ) {
          ctx.strokeStyle = 'rgba(248, 252, 245, 0.78)';
          ctx.lineWidth = 2.2;
          const pad = 16;
          const pfw = Math.max(12, fw - pad * 2);
          const pfh = Math.max(12, fh - pad * 2);
          ctx.strokeRect(sx0 + pad, sy0 + pad, pfw, pfh);
          ctx.beginPath();
          ctx.moveTo(sx0 + pad, sy0 + pad + pfh * 0.5);
          ctx.lineTo(sx0 + pad + pfw, sy0 + pad + pfh * 0.5);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(
            sx0 + pad + pfw * 0.5,
            sy0 + pad + pfh * 0.5,
            Math.min(pfw, pfh) * 0.14,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 4. Surface parking lots + Torrey Pines Gliderport compacted coastal sandstone dirt bluff
    for (const a of campus.areas) {
      if (a.kind !== 'parking' || a.poly.length < 3) continue;
      let sumX = 0;
      let sumZ = 0;
      for (const [px, pz] of a.poly) {
        sumX += px;
        sumZ += pz;
      }
      const acx = sumX / a.poly.length;
      const acz = sumZ / a.poly.length;
      const isGliderportDirt = acx < -900 && acz < -700;

      tracePolyOn(ctx, a.poly, size);
      if (isGliderportDirt) {
        ctx.fillStyle = '#c8ad80';
        ctx.fill();
        ctx.strokeStyle = 'rgba(182, 152, 108, 0.55)';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        fillSplatPoly(a.poly, 'rgb(0, 0, 255)');
        continue;
      }

      ctx.fillStyle = '#5a616b';
      ctx.fill();
      ctx.strokeStyle = 'rgba(216, 210, 198, 0.55)';
      ctx.lineWidth = 2.0;
      ctx.stroke();
      fillSplatPoly(a.poly, 'rgb(0, 255, 0)');

      ctx.save();
      ctx.clip();
      const { sx0, sy0, sx1, sy1 } = bboxPx(a.poly);
      ctx.strokeStyle = 'rgba(240, 242, 246, 0.38)';
      ctx.lineWidth = 1.2;
      for (let py = sy0 + 8; py < sy1; py += 16) {
        for (let px = sx0 + 6; px < sx1; px += 9) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px, py + 7);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 5. Warm architectural campus plazas (skipping Geisel flanking grassy slopes)
    for (const a of campus.areas) {
      if (a.kind !== 'plaza' || a.poly.length < 3) continue;
      const aname = (a.name || '').toLowerCase();
      if (aname.includes('epstein')) continue;

      ctx.save();
      tracePolyOn(ctx, a.poly, size);
      ctx.fillStyle = '#c6bba8';
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 118, 102, 0.35)';
      ctx.lineWidth = 2.0;
      ctx.stroke();
      fillSplatPoly(a.poly, 'rgb(0, 255, 0)');
      ctx.restore();
    }

    // Dedicated clean Geisel Forum & Library Walk ceremonial apron paving (strictly podium [-34..34] x [-34..36])
    const [gx0, gy0] = toPx(-34, -34, size);
    const [gx1, gy1] = toPx(34, 36, size);
    ctx.fillStyle = '#c4b9a6';
    ctx.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
    const [sgx0, sgy0] = toPx(-34, -34, splatSize);
    const [sgx1, sgy1] = toPx(34, 36, splatSize);
    sCtx.fillStyle = 'rgb(0, 255, 0)';
    sCtx.fillRect(sgx0, sgy0, sgx1 - sgx0, sgy1 - sgy0);

    // Preserve lush green landscaped slopes flanking Geisel's south promenade
    for (const [lx0, lx1] of [[-46, -11], [11, 46]]) {
      const [px0, py0] = toPx(lx0, 34, size);
      const [px1, py1] = toPx(lx1, 74, size);
      ctx.fillStyle = '#7ba657';
      ctx.fillRect(px0, py0, px1 - px0, py1 - py0);
      const [spx0, spy0] = toPx(lx0, 34, splatSize);
      const [spx1, spy1] = toPx(lx1, 74, splatSize);
      sCtx.fillStyle = 'rgb(255, 0, 0)';
      sCtx.fillRect(spx0, spy0, spx1 - spx0, spy1 - spy0);
    }

    // 6. Campus reflecting pools / water features
    for (const a of campus.areas) {
      if (a.kind !== 'water' || a.poly.length < 3) continue;
      tracePolyOn(ctx, a.poly, size);
      ctx.fillStyle = '#368aa6';
      ctx.fill();
      ctx.strokeStyle = '#c8bfb0';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      fillSplatPoly(a.poly, 'rgb(0, 255, 0)');
    }

    // 7. Crisp campus footways, service lanes & cycleways baked at 4096px + concrete splat
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    sCtx.lineCap = 'round';
    sCtx.lineJoin = 'round';
    for (const r of campus.roads) {
      if ((r.kind !== 'footway' && r.kind !== 'service' && r.kind !== 'cycleway') || r.pts.length < 2) {
        continue;
      }
      if (r.kind === 'service') {
        const midPt = r.pts[Math.floor(r.pts.length / 2)];
        if (midPt[0] < -980 && midPt[1] < -780) continue;
      }
      ctx.beginPath();
      for (let i = 0; i < r.pts.length; i++) {
        const [cx, cy] = toPx(r.pts[i][0], r.pts[i][1], size);
        if (i === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      }
      if (r.kind === 'service') {
        ctx.strokeStyle = '#6f747b';
        ctx.lineWidth = 6.2;
        ctx.stroke();
      } else if (r.kind === 'cycleway') {
        ctx.strokeStyle = '#5a7b70';
        ctx.lineWidth = 4.6;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(110, 100, 86, 0.45)';
        ctx.lineWidth = 5.4;
        ctx.stroke();
        ctx.strokeStyle = '#d1c6b3';
        ctx.lineWidth = 3.8;
        ctx.stroke();
      }

      sCtx.beginPath();
      for (let i = 0; i < r.pts.length; i++) {
        const [cx, cy] = toPx(r.pts[i][0], r.pts[i][1], splatSize);
        if (i === 0) sCtx.moveTo(cx, cy);
        else sCtx.lineTo(cx, cy);
      }
      sCtx.strokeStyle = 'rgb(0, 255, 0)';
      sCtx.lineWidth = r.kind === 'service' ? 3.4 : 2.6;
      sCtx.stroke();
    }

    // 8. Grounded concrete foundation pads beneath campus buildings (removes floating edge look)
    for (const b of campus.buildings) {
      if (b.poly.length < 3 || b.skipHero) continue;
      tracePolyOn(ctx, b.poly, size);
      ctx.fillStyle = 'rgba(164, 155, 142, 0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(72, 68, 60, 0.22)';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      fillSplatPoly(b.poly, 'rgb(0, 255, 0)');
    }

    const splatTex = new THREE.CanvasTexture(splatCanvas);
    splatTex.colorSpace = THREE.NoColorSpace;
    splatTex.wrapS = THREE.ClampToEdgeWrapping;
    splatTex.wrapT = THREE.ClampToEdgeWrapping;
    splatTex.minFilter = THREE.LinearFilter;
    splatTex.magFilter = THREE.LinearFilter;
    splatTex.needsUpdate = true;

    return {
      albedoTex: new THREE.CanvasTexture(canvas),
      splatTex,
    };
  }

  private setGroundMap(texture: THREE.Texture): void {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 16;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    this.material.map = texture;
    this.material.vertexColors = false;
    this.material.color.set('#ffffff');
    this.material.needsUpdate = true;
  }

  private buildTerrainMesh(): { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial } {
    const { cols, rows, minX, maxX, minZ, maxZ, heights } = this.data;
    const width = maxX - minX;
    const depth = maxZ - minZ;

    const geo = new THREE.PlaneGeometry(width, depth, cols - 1, rows - 1);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const vx = minX + (c / (cols - 1)) * width;
        const vz = minZ + (r / (rows - 1)) * depth;
        const h = heights[idx];
        pos.setXYZ(idx, vx, h, vz);
        uv.setXY(idx, (vx - minX) / width, 1 - (vz - minZ) / depth);
      }
    }

    geo.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.94,
      metalness: 0.0,
    });

    const uniforms = this.shaderUniforms;
    material.customProgramCacheKey = () => 'ucsd_terrain_splat_v1';
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uNight = uniforms.uNight;
      shader.uniforms.uCloudStrength = uniforms.uCloudStrength;
      shader.uniforms.uSplatMap = uniforms.uSplatMap;
      shader.uniforms.uTexGrass = uniforms.uTexGrass;
      shader.uniforms.uTexConcrete = uniforms.uTexConcrete;
      shader.uniforms.uTexEarth = uniforms.uTexEarth;
      shader.uniforms.uTexSand = uniforms.uTexSand;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vTerrainWorldPos;
          varying vec2 vTerrainMapUv;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vTerrainMapUv = uv;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uNight;
          uniform float uCloudStrength;
          uniform sampler2D uSplatMap;
          uniform sampler2D uTexGrass;
          uniform sampler2D uTexConcrete;
          uniform sampler2D uTexEarth;
          uniform sampler2D uTexSand;
          varying vec3 vTerrainWorldPos;
          varying vec2 vTerrainMapUv;

          float tHash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float tNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x),
              mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 wp = vTerrainWorldPos.xz;
          vec3 splatRgb = texture2D(uSplatMap, vTerrainMapUv).rgb;
          float wGrass = splatRgb.r;
          float wConcrete = splatRgb.g;
          float wSand = splatRgb.b;
          float wEarth = clamp(1.0 - (wGrass + wConcrete + wSand), 0.0, 1.0);
          float wTotal = max(0.001, wGrass + wConcrete + wSand + wEarth);

          vec3 dGrass = texture2D(uTexGrass, wp / 5.5).rgb;
          vec3 dConcrete = texture2D(uTexConcrete, wp / 6.5).rgb;
          vec3 dEarth = texture2D(uTexEarth, wp / 6.0).rgb;
          vec3 dSand = texture2D(uTexSand, wp / 9.0).rgb;
          vec3 blendedDetail = (dGrass * wGrass + dConcrete * wConcrete + dEarth * wEarth + dSand * wSand) / wTotal;

          // Modulate calibrated macro albedo with crisp handcrafted video-game surface detail
          vec3 detailMul = mix(vec3(1.0), blendedDetail / 0.88, 0.88);
          float gFine = tNoise(wp * 1.45) - 0.5;
          float gBroad = tNoise(wp * 0.055 - 4.7) - 0.5;
          diffuseColor.rgb *= detailMul * (1.0 + gFine * 0.045 + gBroad * 0.04);

          // Sunlit warm yellow-green micro-variation across lush lawns
          diffuseColor.rgb += vec3(0.018, 0.024, -0.006) * wGrass * gBroad;

          // Soft drifting La Jolla coastal cloud shadows across the mesa
          vec2 cloudUv = wp * 0.0042 + vec2(uTime * 0.0085, uTime * 0.0032);
          float c1 = tNoise(cloudUv);
          float c2 = tNoise(cloudUv * 2.1 + 3.7);
          float cloudMask = smoothstep(0.46, 0.78, c1 * 0.65 + c2 * 0.35);
          diffuseColor.rgb *= mix(1.0, 1.0 - uCloudStrength, cloudMask);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // Warm golden streetlamp pools along Library Walk, Geisel, Price Center & college plazas at dusk/night
          if (uNight > 0.15) {
            float lwBand = exp(-pow((vTerrainWorldPos.x - 1.0) / 14.0, 2.0)) *
                           smoothstep(30.0, 62.0, vTerrainWorldPos.z) *
                           (1.0 - smoothstep(285.0, 330.0, vTerrainWorldPos.z));
            float lampPulse = 0.55 + 0.45 * pow(0.5 + 0.5 * cos(vTerrainWorldPos.z * 0.21), 2.0);
            float geiselPool = exp(-dot(vTerrainWorldPos.xz, vTerrainWorldPos.xz) / 1600.0);
            vec2 dPc = vTerrainWorldPos.xz - vec2(48.0, 154.0);
            float pcPool = exp(-dot(dPc, dPc) / 950.0);
            vec2 dSg = vTerrainWorldPos.xz - vec2(-201.0, 281.0);
            float sgPool = exp(-dot(dSg, dSg) / 700.0);
            vec2 dRev = vTerrainWorldPos.xz - vec2(-322.0, 731.0);
            float revPool = exp(-dot(dRev, dRev) / 900.0);
            vec2 dWar = vTerrainWorldPos.xz - vec2(240.0, -60.0);
            float warPool = exp(-dot(dWar, dWar) / 1200.0);
            vec2 dSix = vTerrainWorldPos.xz - vec2(-400.0, 70.0);
            float sixPool = exp(-dot(dSix, dSix) / 900.0);
            vec2 dTr = vTerrainWorldPos.xz - vec2(533.0, 265.0);
            float trPool = exp(-dot(dTr, dTr) / 900.0);
            float warmPool = clamp(
              lwBand * lampPulse * 0.85 + geiselPool * 0.75 + pcPool * 0.65 +
              sgPool * 0.45 + revPool * 0.55 + warPool * 0.5 + sixPool * 0.5 + trPool * 0.55,
              0.0, 1.0
            );
            totalEmissiveRadiance += vec3(0.95, 0.66, 0.34) * warmPool * (uNight - 0.15) * 0.46;
          }`,
        );
    };

    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return { mesh, material };
  }

  private buildOceanMesh(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
    const seaY = -this.data.originElev + 0.6;
    const geo = new THREE.PlaneGeometry(8500, 8500, 64, 64);
    geo.rotateX(-Math.PI / 2);

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(-0.7, 0.3, 0.5).normalize() },
        uSunColor: { value: new THREE.Color('#ffd39b') },
        uDeepColor: { value: new THREE.Color('#104775') },
        uShallowColor: { value: new THREE.Color('#278ea3') },
        uSkyHorizon: { value: new THREE.Color('#c8e4f8') },
        uFogColor: { value: new THREE.Color('#b8daf2') },
        uFogNear: { value: 950 },
        uFogFar: { value: 4800 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSkyHorizon;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying vec3 vWorldPos;

        void main() {
          vec2 p = vWorldPos.xz;
          float dist = length(cameraPosition - vWorldPos);
          float rippleFade = 1.0 / (1.0 + dist * 0.0022);

          // 4 non-orthogonal rotated ocean swells (zero axis-aligned grid moire at altitude)
          float p1 = dot(p, vec2(0.956, 0.292)) * 0.042 + uTime * 1.1;
          float p2 = dot(p, vec2(0.602, -0.799)) * 0.071 - uTime * 1.35;
          float p3 = dot(p, vec2(-0.857, 0.515)) * 0.118 + uTime * 1.65;
          float p4 = dot(p, vec2(0.276, 0.961)) * 0.185 - uTime * 1.95;

          float d1 = cos(p1) * 0.42;
          float d2 = cos(p2) * 0.30;
          float d3 = cos(p3) * 0.18 * rippleFade;
          float d4 = cos(p4) * 0.10 * rippleFade;

          float nx = (d1 * 0.956 + d2 * 0.602 - d3 * 0.857 + d4 * 0.276) * 0.095;
          float nz = (d1 * 0.292 - d2 * 0.799 + d3 * 0.515 + d4 * 0.961) * 0.095;
          vec3 n = normalize(vec3(nx, 1.0, nz));

          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.6);

          float coastFactor = smoothstep(-1680.0, -1180.0, vWorldPos.x);
          vec3 waterCol = mix(uDeepColor, uShallowColor, coastFactor * 0.86);

          // Multi-band rolling La Jolla Pacific surf & seafoam hugging actual DEM Black's Beach curve
          float realShoreX = -1405.0 + 108.0 * cos((vWorldPos.z - 340.0) * 0.0021);
          float shoreDist = vWorldPos.x - realShoreX;
          float swellA = sin(shoreDist * 0.11 - uTime * 1.45 + sin(vWorldPos.z * 0.018) * 1.4);
          float swellB = sin(shoreDist * 0.19 - uTime * 1.9 + 1.4);
          float surfBand = smoothstep(-160.0, -45.0, shoreDist) * (1.0 - smoothstep(10.0, 55.0, shoreDist));
          float foam = (smoothstep(0.45, 0.92, swellA) * 0.72 + smoothstep(0.64, 0.96, swellB) * 0.36) * surfBand;
          waterCol = mix(waterCol, vec3(0.95, 0.97, 0.99), clamp(foam, 0.0, 0.88));

          // Sky reflection (attenuated so coastal deep blue remains rich to the horizon)
          waterCol = mix(waterCol, uSkyHorizon * 0.92, fresnel * 0.40);

          // Sparkling coastal sun path
          vec3 halfVec = normalize(uSunDir + viewDir);
          float specBroad = pow(max(dot(n, halfVec), 0.0), 28.0) * 0.28;
          float specSharp = pow(max(dot(n, halfVec), 0.0), 160.0) * 1.65;
          waterCol += uSunColor * (specBroad + specSharp);

          float fogFactor = smoothstep(uFogNear, uFogFar, dist);
          vec3 finalCol = mix(waterCol, uFogColor, fogFactor);
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(-3200, seaY, 0);
    return { mesh, material };
  }
}
