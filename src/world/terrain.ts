import * as THREE from 'three';
import type { TerrainData } from './types';

export class TerrainSystem {
  readonly data: TerrainData;
  readonly mesh: THREE.Mesh;
  readonly oceanMesh: THREE.Mesh;
  readonly oceanMaterial: THREE.ShaderMaterial;

  constructor(data: TerrainData) {
    this.data = data;
    this.mesh = this.buildTerrainMesh();
    const { mesh, material } = this.buildOceanMesh();
    this.oceanMesh = mesh;
    this.oceanMaterial = material;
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

  private buildTerrainMesh(): THREE.Mesh {
    const { cols, rows, minX, maxX, minZ, maxZ, heights, originElev } = this.data;
    const width = maxX - minX;
    const depth = maxZ - minZ;

    const geo = new THREE.PlaneGeometry(width, depth, cols - 1, rows - 1);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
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

        // Subtle organic variation
        const n = Math.sin(vx * 0.045) * Math.cos(vz * 0.045) * 0.035;
        colors[idx * 3] = Math.min(1, Math.max(0, tmp.r + n));
        colors[idx * 3 + 1] = Math.min(1, Math.max(0, tmp.g + n));
        colors[idx * 3 + 2] = Math.min(1, Math.max(0, tmp.b + n));
      }
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshLambertMaterial({
      vertexColors: true,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildOceanMesh(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
    // Sea level sits at y = -originElev + 0.6m so the coastal shoreline meets Torrey Pines / Scripps cliffs cleanly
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

          float coastFactor = smoothstep(-1550.0, -900.0, vWorldPos.x);
          vec3 waterCol = mix(uDeepColor, uShallowColor, coastFactor * 0.75);
          waterCol = mix(waterCol, uFogColor * 0.9, fresnel * 0.55);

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
