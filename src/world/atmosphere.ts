import * as THREE from 'three';
import type { TimePreset } from './types';
import type { TerrainSystem } from './terrain';
import type { BuildingSystem } from './buildings';
import type { LandmarksSystem } from './landmarks';

interface AtmosphereState {
  zenith: THREE.Color;
  midSky: THREE.Color;
  horizon: THREE.Color;
  fog: THREE.Color;
  fogDensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  sunAzimuth: number;
  sunElevation: number;
  nightFactor: number;
  oceanDeep: THREE.Color;
  oceanShallow: THREE.Color;
}

const PRESETS: Record<Exclude<TimePreset, 'live'>, AtmosphereState> = {
  golden: {
    zenith: new THREE.Color('#274378'),
    midSky: new THREE.Color('#8f6988'),
    horizon: new THREE.Color('#f4a678'),
    fog: new THREE.Color('#dba082'),
    fogDensity: 0.00048,
    sunColor: new THREE.Color('#ffbe7d'),
    sunIntensity: 2.35,
    hemiSky: new THREE.Color('#ffd3b0'),
    hemiGround: new THREE.Color('#5a534f'),
    hemiIntensity: 0.92,
    sunAzimuth: -1.88,
    sunElevation: 0.24,
    nightFactor: 0.38,
    oceanDeep: new THREE.Color('#13365b'),
    oceanShallow: new THREE.Color('#2d6b80'),
  },
  noon: {
    zenith: new THREE.Color('#1c5fb8'),
    midSky: new THREE.Color('#68a7e5'),
    horizon: new THREE.Color('#c9e4f8'),
    fog: new THREE.Color('#b8daf2'),
    fogDensity: 0.00034,
    sunColor: new THREE.Color('#fff5e0'),
    sunIntensity: 2.55,
    hemiSky: new THREE.Color('#bfe3ff'),
    hemiGround: new THREE.Color('#787266'),
    hemiIntensity: 1.05,
    sunAzimuth: -0.55,
    sunElevation: 1.06,
    nightFactor: 0.0,
    oceanDeep: new THREE.Color('#0a4275'),
    oceanShallow: new THREE.Color('#1c84a8'),
  },
  gloom: {
    zenith: new THREE.Color('#6f8293'),
    midSky: new THREE.Color('#9eabb6'),
    horizon: new THREE.Color('#c8ced4'),
    fog: new THREE.Color('#c0c7ce'),
    fogDensity: 0.00125,
    sunColor: new THREE.Color('#dfe6ec'),
    sunIntensity: 1.3,
    hemiSky: new THREE.Color('#cfd8e0'),
    hemiGround: new THREE.Color('#696b6d'),
    hemiIntensity: 1.15,
    sunAzimuth: -0.9,
    sunElevation: 0.72,
    nightFactor: 0.12,
    oceanDeep: new THREE.Color('#354b5c'),
    oceanShallow: new THREE.Color('#567382'),
  },
  night: {
    zenith: new THREE.Color('#060b1c'),
    midSky: new THREE.Color('#0e1c3a'),
    horizon: new THREE.Color('#1f3254'),
    fog: new THREE.Color('#162440'),
    fogDensity: 0.00058,
    sunColor: new THREE.Color('#90b6f0'),
    sunIntensity: 0.75,
    hemiSky: new THREE.Color('#2f4a7a'),
    hemiGround: new THREE.Color('#1b202b'),
    hemiIntensity: 0.58,
    sunAzimuth: 1.2,
    sunElevation: 0.65,
    nightFactor: 1.0,
    oceanDeep: new THREE.Color('#061830'),
    oceanShallow: new THREE.Color('#102e4b'),
  },
};

export class AtmosphereSystem {
  readonly skyMesh: THREE.Mesh;
  readonly skyMaterial: THREE.ShaderMaterial;
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly fog: THREE.FogExp2;

  preset: TimePreset = 'golden';
  nightFactor = 0.38;
  private sunDir = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.fog = new THREE.FogExp2('#dba082', 0.00048);
    scene.fog = this.fog;

    this.hemiLight = new THREE.HemisphereLight('#ffd3b0', '#5a534f', 0.92);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffbe7d', 2.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 480;
    const r = 145;
    this.sunLight.shadow.camera.left = -r;
    this.sunLight.shadow.camera.right = r;
    this.sunLight.shadow.camera.top = r;
    this.sunLight.shadow.camera.bottom = -r;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: PRESETS.golden.zenith.clone() },
        uMidSky: { value: PRESETS.golden.midSky.clone() },
        uHorizon: { value: PRESETS.golden.horizon.clone() },
        uSunDir: { value: new THREE.Vector3(-1, 0.2, 0).normalize() },
        uSunColor: { value: PRESETS.golden.sunColor.clone() },
        uNight: { value: 0.38 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNight;
        varying vec3 vDir;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 sky = mix(uHorizon, uMidSky, smoothstep(0.0, 0.28, h));
          sky = mix(sky, uZenith, smoothstep(0.22, 0.85, h));

          float sunCos = max(dot(d, normalize(uSunDir)), 0.0);
          float glow = pow(sunCos, 10.0) * 0.42;
          float disc = smoothstep(0.99935, 0.99982, sunCos);
          sky += uSunColor * (glow + disc * 1.9);

          if (uNight > 0.2 && d.y > 0.05) {
            vec3 grid = floor(d * 290.0);
            float star = step(0.9945, hash(grid));
            sky += vec3(0.88, 0.93, 1.0) * star * (uNight - 0.2) * 1.15 * smoothstep(0.05, 0.35, d.y);
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(4200, 32, 20), this.skyMaterial);
    scene.add(this.skyMesh);
  }

  private getLiveLaJollaPreset(): AtmosphereState {
    // Map current America/Los_Angeles hour smoothly to La Jolla lighting
    const nowStr = new Date().toLocaleTimeString('en-US', {
      timeZone: 'America/Los_Angeles',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
    });
    const [hh, mm] = nowStr.split(':').map(Number);
    const hour = (hh || 0) + (mm || 0) / 60;
    if (hour >= 16.5 && hour < 19.5) return PRESETS.golden;
    if (hour >= 6.5 && hour < 9.5) return PRESETS.gloom;
    if (hour >= 9.5 && hour < 16.5) return PRESETS.noon;
    return PRESETS.night;
  }

  applyPreset(
    preset: TimePreset,
    terrain: TerrainSystem,
    buildings: BuildingSystem,
    landmarks: LandmarksSystem,
  ): void {
    this.preset = preset;
    const s = preset === 'live' ? this.getLiveLaJollaPreset() : PRESETS[preset];

    this.nightFactor = s.nightFactor;
    this.fog.color.copy(s.fog);
    this.fog.density = s.fogDensity;

    this.hemiLight.color.copy(s.hemiSky);
    this.hemiLight.groundColor.copy(s.hemiGround);
    this.hemiLight.intensity = s.hemiIntensity;

    this.sunLight.color.copy(s.sunColor);
    this.sunLight.intensity = s.sunIntensity;

    this.sunDir.set(
      Math.cos(s.sunElevation) * Math.cos(s.sunAzimuth),
      Math.sin(s.sunElevation),
      Math.cos(s.sunElevation) * Math.sin(s.sunAzimuth),
    ).normalize();

    this.skyMaterial.uniforms.uZenith.value.copy(s.zenith);
    this.skyMaterial.uniforms.uMidSky.value.copy(s.midSky);
    this.skyMaterial.uniforms.uHorizon.value.copy(s.horizon);
    this.skyMaterial.uniforms.uSunDir.value.copy(this.sunDir);
    this.skyMaterial.uniforms.uSunColor.value.copy(s.sunColor);
    this.skyMaterial.uniforms.uNight.value = s.nightFactor;

    terrain.oceanMaterial.uniforms.uSunDir.value.copy(this.sunDir);
    terrain.oceanMaterial.uniforms.uSunColor.value.copy(s.sunColor);
    terrain.oceanMaterial.uniforms.uDeepColor.value.copy(s.oceanDeep);
    terrain.oceanMaterial.uniforms.uShallowColor.value.copy(s.oceanShallow);
    terrain.oceanMaterial.uniforms.uFogColor.value.copy(s.fog);

    const glowLevel = Math.pow(Math.max(0, (s.nightFactor - 0.32) / 0.68), 1.3);
    const bldgGlow = glowLevel * 0.95;
    for (const mat of buildings.materials) {
      mat.emissiveIntensity = bldgGlow;
    }
    landmarks.update(0, glowLevel);
  }

  update(playerPos: THREE.Vector3, timeSec: number, terrain: TerrainSystem, landmarks: LandmarksSystem): void {
    this.skyMesh.position.copy(playerPos);

    // Texel-snap shadow camera around the player to avoid shadow shimmer
    const snap = 2.0;
    const tx = Math.round(playerPos.x / snap) * snap;
    const tz = Math.round(playerPos.z / snap) * snap;
    this.sunLight.target.position.set(tx, playerPos.y, tz);
    this.sunLight.position.set(
      tx + this.sunDir.x * 220,
      playerPos.y + this.sunDir.y * 220,
      tz + this.sunDir.z * 220,
    );

    terrain.oceanMaterial.uniforms.uTime.value = timeSec;
    const glowLevel = Math.pow(Math.max(0, (this.nightFactor - 0.32) / 0.68), 1.3);
    landmarks.update(timeSec, glowLevel);
  }
}
