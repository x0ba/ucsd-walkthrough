import * as THREE from 'three';
import type { CampusData, TerrainData } from './types';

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

export class TerrainSystem {
  readonly data: TerrainData;
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshLambertMaterial;
  readonly oceanMesh: THREE.Mesh;
  readonly oceanMaterial: THREE.ShaderMaterial;

  private decks: WalkableDeck[] = [];
  private ramps: WalkableRamp[] = [];

  constructor(data: TerrainData) {
    this.data = data;
    const { mesh, material } = this.buildTerrainMesh();
    this.mesh = mesh;
    this.material = material;
    const ocean = this.buildOceanMesh();
    this.oceanMesh = ocean.mesh;
    this.oceanMaterial = ocean.material;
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

  getGroundHeight(x: number, z: number): number {
    const { cols, rows, minX, maxX, minZ, maxZ, heights } = this.data;
    const fx = ((x - minX) / (maxX - minX)) * (cols - 1);
    const fz = ((z - minZ) / (maxZ - minZ)) * (rows - 1);
    const cx = Math.max(0, Math.min(cols - 1.0001, fx));
    const cz = Math.max(0, Math.min(rows - 1.0001, fz));
    const x0 = Math.floor(cx);
    const z0 = Math.floor(cz);
    const x1 = Math.min(cols - 1, x0 + 1);
    const z1 = Math.min(rows - 1, z0 + 1);
    const wx = cx - x0;
    const wz = cz - z0;
    const h00 = heights[z0 * cols + x0];
    const h10 = heights[z0 * cols + x1];
    const h01 = heights[z1 * cols + x0];
    const h11 = heights[z1 * cols + x1];
    const h0 = h00 * (1 - wx) + h10 * wx;
    const h1 = h01 * (1 - wx) + h11 * wx;
    return h0 * (1 - wz) + h1 * wz;
  }

  getSurfaceHeight(x: number, z: number): number {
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
    return best;
  }

  applyCampusGroundTexture(campus: CampusData): void {
    const size = 2048;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const { cols, rows, minX, maxX, minZ, maxZ, heights, originElev } = this.data;
    const width = maxX - minX;
    const depth = maxZ - minZ;

    // 1. Base elevation & slope-aware La Jolla landscape rasterized at 512 then upscaled smoothly
    const baseSize = 512;
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = baseSize;
    baseCanvas.height = baseSize;
    const bCtx = baseCanvas.getContext('2d')!;
    const img = bCtx.createImageData(baseSize, baseSize);

    const cSand = new THREE.Color('#d8c49e');
    const cBluff = new THREE.Color('#b6926a');
    const cChaparral = new THREE.Color('#6f7e53');
    const cMesa = new THREE.Color('#8c9b69');
    const cCampus = new THREE.Color('#7b8f60');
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
        if (absElev < 5.5) {
          tmp.copy(cSand);
        } else if (slope > 0.28) {
          // Striated Torrey Pines sandstone coastal bluffs
          const strata = Math.sin(absElev * 0.55 + wx * 0.04) * 0.06;
          tmp.copy(cBluff).lerp(cSand, Math.min(1, (slope - 0.28) * 1.4));
          tmp.offsetHSL(0, 0, strata);
        } else if (absElev < 62) {
          tmp.copy(cChaparral).lerp(cBluff, Math.min(1, slope * 1.5));
        } else {
          const distFromCenter = Math.hypot(wx, wz);
          const campusBlend = Math.max(0, 1 - distFromCenter / 980);
          tmp.copy(cMesa).lerp(cCampus, campusBlend * 0.78);
        }

        // Multi-frequency organic soil & vegetation grain
        const grain =
          Math.sin(wx * 0.075) * Math.cos(wz * 0.075) * 0.03 +
          Math.sin(wx * 0.23 + wz * 0.19) * 0.018;

        const off = (py * baseSize + px) * 4;
        img.data[off] = Math.round(Math.min(1, Math.max(0, tmp.r + grain)) * 255);
        img.data[off + 1] = Math.round(Math.min(1, Math.max(0, tmp.g + grain)) * 255);
        img.data[off + 2] = Math.round(Math.min(1, Math.max(0, tmp.b + grain)) * 255);
        img.data[off + 3] = 255;
      }
    }
    bCtx.putImageData(img, 0, 0);
    ctx.drawImage(baseCanvas, 0, 0, size, size);

    const toPx = (wx: number, wz: number): [number, number] => [
      ((wx - minX) / width) * size,
      ((wz - minZ) / depth) * size,
    ];

    const tracePoly = (poly: [number, number][]) => {
      ctx.beginPath();
      for (let i = 0; i < poly.length; i++) {
        const [cx, cy] = toPx(poly[i][0], poly[i][1]);
        if (i === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      }
      ctx.closePath();
    };

    // 2. Layered campus areas (rendered directly into terrain albedo — zero hill clipping!)
    for (const a of campus.areas) {
      if (a.kind !== 'forest' || a.poly.length < 3) continue;
      tracePoly(a.poly);
      ctx.fillStyle = '#53603e';
      ctx.fill();
    }

    for (const a of campus.areas) {
      if (a.kind !== 'lawn' || a.poly.length < 3) continue;
      tracePoly(a.poly);
      const lname = (a.name || '').toLowerCase();
      if (lname.includes('track')) {
        ctx.fillStyle = '#9c4c3f';
      } else if (lname.includes('tennis') || lname.includes('basketball')) {
        ctx.fillStyle = '#386352';
      } else if (lname.includes('field') || lname.includes('lawn') || lname.includes('quad')) {
        ctx.fillStyle = '#5b8a47';
      } else {
        ctx.fillStyle = '#628a4f';
      }
      ctx.fill();

      // Subtle manicured turf mowing bands on major lawns & fields
      if (lname.includes('field') || lname.includes('sun god lawn')) {
        ctx.save();
        ctx.clip();
        let lx0 = Infinity,
          lx1 = -Infinity,
          lz0 = Infinity,
          lz1 = -Infinity;
        for (const [px, pz] of a.poly) {
          if (px < lx0) lx0 = px;
          if (px > lx1) lx1 = px;
          if (pz < lz0) lz0 = pz;
          if (pz > lz1) lz1 = pz;
        }
        const [sx0, sy0] = toPx(lx0, lz0);
        const [sx1, sy1] = toPx(lx1, lz1);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
        for (let y = sy0; y < sy1; y += 8) {
          ctx.fillRect(sx0, y, sx1 - sx0, 4);
        }
        if (lname.includes('rimac field') || lname.includes('warren field')) {
          ctx.strokeStyle = 'rgba(245, 248, 240, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(sx0 + 12, sy0 + 12, Math.max(10, sx1 - sx0 - 24), Math.max(10, sy1 - sy0 - 24));
        }
        ctx.restore();
      }
    }

    for (const a of campus.areas) {
      if (a.kind !== 'plaza' || a.poly.length < 3) continue;
      tracePoly(a.poly);
      ctx.fillStyle = '#c8b8a2';
      ctx.fill();
      ctx.strokeStyle = 'rgba(92, 82, 70, 0.25)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }

    for (const a of campus.areas) {
      if (a.kind !== 'water' || a.poly.length < 3) continue;
      tracePoly(a.poly);
      ctx.fillStyle = '#267899';
      ctx.fill();
    }

    // 3. Softly bake minor footways directly into terrain so campus hillsides stay clean
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const r of campus.roads) {
      if (r.kind !== 'footway' || r.pts.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < r.pts.length; i++) {
        const [cx, cy] = toPx(r.pts[i][0], r.pts[i][1]);
        if (i === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      }
      ctx.strokeStyle = '#cabca7';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;

    this.material.map = tex;
    this.material.vertexColors = false;
    this.material.color.set('#ffffff');
    this.material.needsUpdate = true;
  }

  private buildTerrainMesh(): { mesh: THREE.Mesh; material: THREE.MeshLambertMaterial } {
    const { cols, rows, minX, maxX, minZ, maxZ, heights, originElev } = this.data;
    const width = maxX - minX;
    const depth = maxZ - minZ;

    const geo = new THREE.PlaneGeometry(width, depth, cols - 1, rows - 1);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);

    const cSand = new THREE.Color('#d2c09e');
    const cBluff = new THREE.Color('#b69771');
    const cChaparral = new THREE.Color('#77875d');
    const cMesa = new THREE.Color('#95a373');
    const cCampus = new THREE.Color('#809665');
    const tmp = new THREE.Color();

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const vx = minX + (c / (cols - 1)) * width;
        const vz = minZ + (r / (rows - 1)) * depth;
        const h = heights[idx];

        pos.setXYZ(idx, vx, h, vz);
        uv.setXY(idx, (vx - minX) / width, 1 - (vz - minZ) / depth);

        const hL = heights[r * cols + Math.max(0, c - 1)];
        const hR = heights[r * cols + Math.min(cols - 1, c + 1)];
        const hU = heights[Math.max(0, r - 1) * cols + c];
        const hD = heights[Math.min(rows - 1, r + 1) * cols + c];
        const stepX = width / (cols - 1);
        const stepZ = depth / (rows - 1);
        const slope = Math.hypot((hR - hL) / (2 * stepX), (hD - hU) / (2 * stepZ));

        const absElev = h + originElev;
        if (absElev < 5) {
          tmp.copy(cSand);
        } else if (slope > 0.32) {
          tmp.copy(cBluff).lerp(cSand, Math.min(1, (slope - 0.32) * 1.4));
        } else if (absElev < 60) {
          tmp.copy(cChaparral).lerp(cBluff, Math.min(1, slope * 1.6));
        } else {
          const distFromCenter = Math.hypot(vx, vz);
          const campusBlend = Math.max(0, 1 - distFromCenter / 950);
          tmp.copy(cMesa).lerp(cCampus, campusBlend * 0.75);
        }

        const n = Math.sin(vx * 0.045) * Math.cos(vz * 0.045) * 0.035;
        colors[idx * 3] = Math.min(1, Math.max(0, tmp.r + n));
        colors[idx * 3 + 1] = Math.min(1, Math.max(0, tmp.g + n));
        colors[idx * 3 + 2] = Math.min(1, Math.max(0, tmp.b + n));
      }
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const material = new THREE.MeshLambertMaterial({
      vertexColors: true,
    });

    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return { mesh, material };
  }

  private buildOceanMesh(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
    const seaY = -this.data.originElev + 0.6;
    const geo = new THREE.PlaneGeometry(7000, 7000, 64, 64);
    geo.rotateX(-Math.PI / 2);

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(-0.7, 0.3, 0.5).normalize() },
        uSunColor: { value: new THREE.Color('#ffd39b') },
        uDeepColor: { value: new THREE.Color('#0c385e') },
        uShallowColor: { value: new THREE.Color('#1d6f8b') },
        uFogColor: { value: new THREE.Color('#c99d84') },
        uFogNear: { value: 350 },
        uFogFar: { value: 2600 },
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
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying vec3 vWorldPos;

        void main() {
          vec2 p = vWorldPos.xz * 0.032;
          float w1 = sin(p.x * 1.4 + uTime * 1.1) * cos(p.y * 0.9 - uTime * 0.7);
          float w2 = sin(p.x * 2.9 - p.y * 1.8 + uTime * 1.5) * 0.5;
          vec3 n = normalize(vec3((w1 + w2) * 0.09, 1.0, (w1 - w2) * 0.09));

          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.4);

          float coastFactor = smoothstep(-1620.0, -1180.0, vWorldPos.x);
          vec3 waterCol = mix(uDeepColor, uShallowColor, coastFactor * 0.82);

          // Animated La Jolla coastal surf & whitewater foam bands
          float shoreWave = sin(vWorldPos.x * 0.085 - uTime * 1.35 + sin(vWorldPos.z * 0.025) * 2.4);
          float surfMask = smoothstep(-1460.0, -1300.0, vWorldPos.x) * (1.0 - smoothstep(-1290.0, -1220.0, vWorldPos.x));
          float foam = smoothstep(0.45, 0.92, shoreWave) * surfMask * 0.72;
          waterCol = mix(waterCol, vec3(0.93, 0.96, 0.98), foam);

          waterCol = mix(waterCol, uFogColor * 0.9, fresnel * 0.52);

          vec3 halfVec = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(n, halfVec), 0.0), 96.0);
          waterCol += uSunColor * spec * 1.35;

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = smoothstep(uFogNear, uFogFar, dist);
          vec3 finalCol = mix(waterCol, uFogColor, fogFactor);
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(-2800, seaY, 0);
    return { mesh, material };
  }
}
