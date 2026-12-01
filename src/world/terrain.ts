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

export interface TerrainShaderUniforms {
  uTime: { value: number };
  uNight: { value: number };
  uCloudStrength: { value: number };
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
  };

  private decks: WalkableDeck[] = [];
  private ramps: WalkableRamp[] = [];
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
   * Smooths the tiny DEM LiDAR roof/courtyard dip directly under Geisel's south entrance
   * so Library Walk rises cleanly into the Geisel entrance plaza with zero sunken holes.
   */
  private sanitizeCampusGrade(raw: TerrainData): TerrainData {
    const heights = [...raw.heights];
    const { cols, rows, minX, maxX, minZ, maxZ } = raw;
    const width = maxX - minX;
    const depth = maxZ - minZ;

    for (let r = 0; r < rows; r++) {
      const wz = minZ + (r / (rows - 1)) * depth;
      if (wz < -38 || wz > 88) continue;
      for (let c = 0; c < cols; c++) {
        const wx = minX + (c / (cols - 1)) * width;
        if (wx < -44 || wx > 44) continue;

        // Smooth blend toward a clean architectural plaza grade along Library Walk -> Geisel
        const dx = Math.abs(wx) / 38;
        const dz = wz < 0 ? Math.abs(wz) / 34 : Math.max(0, (wz - 62) / 26);
        const edge = Math.max(dx, dz);
        if (edge >= 1) continue;

        const w = (1 - edge) * (1 - edge) * (3 - 2 * (1 - edge));
        // Gentle real-world slope from Geisel base (~0.2m) up toward Library Walk (2.8m at z=75)
        const t = THREE.MathUtils.clamp((wz + 10) / 85, 0, 1);
        const targetH = THREE.MathUtils.lerp(0.0, 2.85, t);
        const idx = r * cols + c;
        heights[idx] = THREE.MathUtils.lerp(heights[idx], targetH, w * 0.88);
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

  /**
   * Builds a crisp 4096x4096 stylized painterly La Jolla / UCSD ground albedo directly
   * from real USGS terrain + OSM campus geometry (no blurry overhead satellite photography!).
   */
  applyCampusGroundTexture(campus: CampusData, _aerial: THREE.Texture | null = null): void {
    this.hasAerialGround = false;
    this.setGroundMap(this.buildStylizedGroundMap(campus));
  }

  private buildStylizedGroundMap(campus: CampusData): THREE.Texture {
    const size = 4096;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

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

    // Sunlit California palette (inspired by architectural illustration & stylized coastal terrain)
    const cWetSand = new THREE.Color('#d2be96');
    const cSand = new THREE.Color('#ead9b4');
    const cBluff = new THREE.Color('#d4ac7f');
    const cBluffDark = new THREE.Color('#b68c63');
    const cChaparral = new THREE.Color('#8c9e66');
    const cMesa = new THREE.Color('#97ad6e');
    const cCampus = new THREE.Color('#87a864');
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
        const isCoastalBluff = wx < -520;
        if (absElev < 2.2) {
          tmp.copy(cWetSand);
        } else if (absElev < 6.5) {
          tmp.copy(cSand);
        } else if (isCoastalBluff && slope > 0.25) {
          // Iconic striated Torrey Pines sandstone coastal cliffs facing the Pacific
          const strata = Math.sin(absElev * 0.6 + wx * 0.025) * 0.5 + 0.5;
          tmp.copy(cBluffDark).lerp(cBluff, strata);
          tmp.lerp(cSand, Math.min(0.45, (slope - 0.25) * 0.9));
        } else if (absElev < 66 && isCoastalBluff) {
          tmp.copy(cChaparral).lerp(cBluff, Math.min(0.55, slope * 1.2));
        } else if (slope > 0.24) {
          // Inland UCSD canyons (Pepper Canyon / Eucalyptus ravines) — lush sage & chaparral green
          tmp.set('#6d8252').lerp(cChaparral, Math.min(1, (slope - 0.24) * 1.6));
        } else {
          const distFromCenter = Math.hypot(wx, wz);
          const campusBlend = Math.max(0, 1 - distFromCenter / 1080);
          tmp.copy(cMesa).lerp(cCampus, campusBlend * 0.85);
        }

        // Broad sunlit painterly variation across hills and meadows
        const broad =
          Math.sin(wx * 0.018 + wz * 0.014) * 0.026 +
          Math.cos(wx * 0.047 - wz * 0.039) * 0.018;

        const off = (py * baseSize + px) * 4;
        img.data[off] = Math.round(Math.min(1, Math.max(0, tmp.r + broad)) * 255);
        img.data[off + 1] = Math.round(Math.min(1, Math.max(0, tmp.g + broad * 1.05)) * 255);
        img.data[off + 2] = Math.round(Math.min(1, Math.max(0, tmp.b + broad * 0.7)) * 255);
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

    // 2. Eucalyptus Grove & canyon woodland floor (warm dappled pine-needle earth)
    for (const a of campus.areas) {
      if (a.kind !== 'forest' || a.poly.length < 3) continue;
      tracePoly(a.poly);
      ctx.fillStyle = '#738255';
      ctx.fill();
      ctx.strokeStyle = 'rgba(115, 130, 85, 0.45)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // 3. Manicured UCSD campus lawns, athletic fields, tracks, and courts
    for (const a of campus.areas) {
      if (a.kind !== 'lawn' || a.poly.length < 3) continue;
      tracePoly(a.poly);
      const lname = (a.name || '').toLowerCase();
      if (lname.includes('track')) {
        ctx.fillStyle = '#b45c4c';
      } else if (lname.includes('tennis') || lname.includes('basketball')) {
        ctx.fillStyle = '#3a6f63';
      } else if (lname.includes('field') || lname.includes('lawn') || lname.includes('quad')) {
        ctx.fillStyle = '#78a656';
      } else {
        ctx.fillStyle = '#7ea65c';
      }
      ctx.fill();

      // Subtle crisp concrete curbing around manicured campus lawns
      ctx.strokeStyle = 'rgba(218, 208, 192, 0.48)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Mowing stripes & athletic field lines
      if (
        lname.includes('field') ||
        lname.includes('sun god lawn') ||
        lname.includes('quad') ||
        lname.includes('east lawn') ||
        lname.includes('west lawn')
      ) {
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
        ctx.fillStyle = 'rgba(248, 255, 224, 0.08)';
        for (let y = sy0; y < sy1; y += 14) {
          ctx.fillRect(sx0, y, sx1 - sx0, 7);
        }
        if (lname.includes('rimac field') || lname.includes('warren field') || lname.includes('muir field')) {
          ctx.strokeStyle = 'rgba(248, 252, 245, 0.72)';
          ctx.lineWidth = 2.0;
          const pad = 16;
          const fw = Math.max(12, sx1 - sx0 - pad * 2);
          const fh = Math.max(12, sy1 - sy0 - pad * 2);
          ctx.strokeRect(sx0 + pad, sy0 + pad, fw, fh);
          // Center line & circle
          ctx.beginPath();
          ctx.moveTo(sx0 + pad, sy0 + pad + fh * 0.5);
          ctx.lineTo(sx0 + pad + fw, sy0 + pad + fh * 0.5);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(sx0 + pad + fw * 0.5, sy0 + pad + fh * 0.5, Math.min(fw, fh) * 0.14, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 4. Warm architectural campus plazas (Revelle Plaza, Price Center Plaza, Geisel Terrace, Warren Mall)
    for (const a of campus.areas) {
      if (a.kind !== 'plaza' || a.poly.length < 3) continue;
      tracePoly(a.poly);
      ctx.fillStyle = '#ddd2c1';
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 118, 102, 0.35)';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }

    // Dedicated clean Geisel Forum & Library Walk ceremonial apron paving
    const [gx0, gy0] = toPx(-42, -38);
    const [gx1, gy1] = toPx(42, 42);
    ctx.fillStyle = '#c8beac';
    ctx.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);

    // 5. Campus reflecting pools / water features
    for (const a of campus.areas) {
      if (a.kind !== 'water' || a.poly.length < 3) continue;
      tracePoly(a.poly);
      ctx.fillStyle = '#3b8da8';
      ctx.fill();
      ctx.strokeStyle = '#c8bfb0';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // 6. Crisp campus footways & minor paths baked at 4096px (zero Z-fighting on hills!)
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
      // Subtle edge kerb + warm sunlit concrete walkway
      ctx.strokeStyle = 'rgba(110, 100, 86, 0.45)';
      ctx.lineWidth = 5.4;
      ctx.stroke();
      ctx.strokeStyle = '#cfc4b1';
      ctx.lineWidth = 3.8;
      ctx.stroke();
    }

    // 7. Subtle grounded concrete foundation pads beneath campus buildings (removes floating edge look)
    for (const b of campus.buildings) {
      if (b.poly.length < 3 || b.skipHero) continue;
      tracePoly(b.poly);
      ctx.fillStyle = 'rgba(164, 155, 142, 0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(72, 68, 60, 0.22)';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    return new THREE.CanvasTexture(canvas);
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
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uNight = uniforms.uNight;
      shader.uniforms.uCloudStrength = uniforms.uCloudStrength;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vTerrainWorldPos;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uNight;
          uniform float uCloudStrength;
          varying vec3 vTerrainWorldPos;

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
          // Multi-scale crisp world-space painterly micro-grain so ground stays sharp right under your feet
          vec2 wp = vTerrainWorldPos.xz;
          float gFine = tNoise(wp * 2.4) - 0.5;
          float gMed = tNoise(wp * 0.38 + 11.3) - 0.5;
          float gBroad = tNoise(wp * 0.045 - 4.7) - 0.5;

          // Detect grassy areas vs warm paved/sandstone areas for tailored micro-shading
          float grassiness = clamp((diffuseColor.g - diffuseColor.r * 0.88) * 5.0, 0.0, 1.0);
          float microAmp = mix(0.048, 0.095, grassiness);
          float detail = gFine * microAmp + gMed * (microAmp * 0.85) + gBroad * 0.045;
          diffuseColor.rgb *= (1.0 + detail);
          // Sunlit warm yellow-green variation across lush lawns
          diffuseColor.rgb += vec3(0.025, 0.032, -0.01) * grassiness * gMed;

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
          // Warm golden streetlamp pools along Library Walk, Geisel Forum & Price Center at dusk/night
          if (uNight > 0.15) {
            float lwBand = exp(-pow((vTerrainWorldPos.x - 1.0) / 14.0, 2.0)) *
                           smoothstep(30.0, 62.0, vTerrainWorldPos.z) *
                           (1.0 - smoothstep(285.0, 330.0, vTerrainWorldPos.z));
            float lampPulse = 0.55 + 0.45 * pow(0.5 + 0.5 * cos(vTerrainWorldPos.z * 0.21), 2.0);
            float geiselPool = exp(-dot(vTerrainWorldPos.xz, vTerrainWorldPos.xz) / 1600.0);
            float pcDist = length(vTerrainWorldPos.xz - vec2(48.0, 154.0));
            float pcPool = exp(-(pcDist * pcDist) / 950.0);
            float warmPool = clamp(lwBand * lampPulse * 0.85 + geiselPool * 0.75 + pcPool * 0.65, 0.0, 1.0);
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
        uFogNear: { value: 520 },
        uFogFar: { value: 3600 },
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
          vec2 p = vWorldPos.xz * 0.028;
          float w1 = sin(p.x * 1.4 + uTime * 1.05) * cos(p.y * 0.85 - uTime * 0.65);
          float w2 = sin(p.x * 3.1 - p.y * 2.0 + uTime * 1.45) * 0.45;
          float w3 = cos(p.x * 6.2 + p.y * 4.8 - uTime * 1.8) * 0.22;
          vec3 n = normalize(vec3((w1 + w2 + w3) * 0.085, 1.0, (w1 - w2 + w3) * 0.085));

          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.6);

          float coastFactor = smoothstep(-1680.0, -1180.0, vWorldPos.x);
          vec3 waterCol = mix(uDeepColor, uShallowColor, coastFactor * 0.86);

          // Multi-band rolling La Jolla Pacific surf & seafoam
          float zBend = sin(vWorldPos.z * 0.014) * 38.0 + cos(vWorldPos.z * 0.032) * 14.0;
          float shoreX = vWorldPos.x + zBend;
          float swellA = sin(shoreX * 0.095 - uTime * 1.45 + sin(vWorldPos.z * 0.025) * 2.0);
          float swellB = sin(shoreX * 0.16 - uTime * 1.9 + 1.4);
          float surfBand = smoothstep(-1510.0, -1330.0, shoreX) * (1.0 - smoothstep(-1285.0, -1210.0, shoreX));
          float foam = (smoothstep(0.42, 0.92, swellA) * 0.72 + smoothstep(0.62, 0.95, swellB) * 0.38) * surfBand;
          waterCol = mix(waterCol, vec3(0.95, 0.97, 0.99), clamp(foam, 0.0, 0.88));

          // Sky reflection
          waterCol = mix(waterCol, uSkyHorizon * 0.95, fresnel * 0.62);

          // Sparkling coastal sun path
          vec3 halfVec = normalize(uSunDir + viewDir);
          float specBroad = pow(max(dot(n, halfVec), 0.0), 28.0) * 0.28;
          float specSharp = pow(max(dot(n, halfVec), 0.0), 160.0) * 1.65;
          waterCol += uSunColor * (specBroad + specSharp);

          float dist = length(cameraPosition - vWorldPos);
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
