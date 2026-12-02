import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { TimePreset } from './types';
import type { TerrainSystem } from './terrain';
import type { BuildingSystem } from './buildings';
import type { LandmarksSystem } from './landmarks';

interface AtmosphereState {
  zenith: THREE.Color;
  midSky: THREE.Color;
  horizon: THREE.Color;
  cloudTint: THREE.Color;
  cloudShadow: number;
  cloudCoverage: number;
  fog: THREE.Color;
  fogDensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  fillColor: THREE.Color;
  fillIntensity: number;
  sunAzimuth: number;
  sunElevation: number;
  nightFactor: number;
  oceanDeep: THREE.Color;
  oceanShallow: THREE.Color;
  bloomStrength: number;
  bloomThreshold: number;
  exposure: number;
}

const PRESETS: Record<Exclude<TimePreset, 'live'>, AtmosphereState> = {
  noon: {
    zenith: new THREE.Color('#2874c9'),
    midSky: new THREE.Color('#75b6ee'),
    horizon: new THREE.Color('#d8eefc'),
    cloudTint: new THREE.Color('#fffdf9'),
    cloudShadow: 0.14,
    cloudCoverage: 0.44,
    fog: new THREE.Color('#cde6f7'),
    fogDensity: 0.00028,
    sunColor: new THREE.Color('#fff6e3'),
    sunIntensity: 2.55,
    hemiSky: new THREE.Color('#c6e3ff'),
    hemiGround: new THREE.Color('#9c917b'),
    hemiIntensity: 1.06,
    fillColor: new THREE.Color('#9ec6eb'),
    fillIntensity: 0.36,
    sunAzimuth: 1.15,
    sunElevation: 0.94,
    nightFactor: 0.0,
    oceanDeep: new THREE.Color('#0d4a7d'),
    oceanShallow: new THREE.Color('#2292ad'),
    bloomStrength: 0.16,
    bloomThreshold: 0.96,
    exposure: 1.02,
  },
  golden: {
    zenith: new THREE.Color('#244782'),
    midSky: new THREE.Color('#9e7494'),
    horizon: new THREE.Color('#f7b585'),
    cloudTint: new THREE.Color('#ffd9b3'),
    cloudShadow: 0.12,
    cloudCoverage: 0.52,
    fog: new THREE.Color('#e3b090'),
    fogDensity: 0.00038,
    sunColor: new THREE.Color('#ffc98a'),
    sunIntensity: 2.75,
    hemiSky: new THREE.Color('#ffd9ba'),
    hemiGround: new THREE.Color('#7c6b63'),
    hemiIntensity: 1.12,
    fillColor: new THREE.Color('#8ba3d4'),
    fillIntensity: 0.45,
    sunAzimuth: -2.05,
    sunElevation: 0.28,
    nightFactor: 0.34,
    oceanDeep: new THREE.Color('#143c63'),
    oceanShallow: new THREE.Color('#30768a'),
    bloomStrength: 0.34,
    bloomThreshold: 0.84,
    exposure: 1.08,
  },
  gloom: {
    zenith: new THREE.Color('#7e94a8'),
    midSky: new THREE.Color('#b0beca'),
    horizon: new THREE.Color('#dce3e8'),
    cloudTint: new THREE.Color('#eef2f5'),
    cloudShadow: 0.08,
    cloudCoverage: 0.78,
    fog: new THREE.Color('#d2dce3'),
    fogDensity: 0.00095,
    sunColor: new THREE.Color('#edf3f7'),
    sunIntensity: 1.55,
    hemiSky: new THREE.Color('#dce6ee'),
    hemiGround: new THREE.Color('#8e918e'),
    hemiIntensity: 1.38,
    fillColor: new THREE.Color('#c2cfd9'),
    fillIntensity: 0.35,
    sunAzimuth: -0.9,
    sunElevation: 0.74,
    nightFactor: 0.08,
    oceanDeep: new THREE.Color('#3b5669'),
    oceanShallow: new THREE.Color('#618291'),
    bloomStrength: 0.14,
    bloomThreshold: 0.98,
    exposure: 1.04,
  },
  night: {
    zenith: new THREE.Color('#060c20'),
    midSky: new THREE.Color('#101d3c'),
    horizon: new THREE.Color('#203257'),
    cloudTint: new THREE.Color('#283b5c'),
    cloudShadow: 0.04,
    cloudCoverage: 0.28,
    fog: new THREE.Color('#12203b'),
    fogDensity: 0.0005,
    sunColor: new THREE.Color('#7ca8e8'),
    sunIntensity: 0.42,
    hemiSky: new THREE.Color('#284375'),
    hemiGround: new THREE.Color('#121622'),
    hemiIntensity: 0.34,
    fillColor: new THREE.Color('#304c80'),
    fillIntensity: 0.14,
    sunAzimuth: 1.2,
    sunElevation: 0.65,
    nightFactor: 1.0,
    oceanDeep: new THREE.Color('#05142b'),
    oceanShallow: new THREE.Color('#0e2b48'),
    bloomStrength: 0.54,
    bloomThreshold: 0.68,
    exposure: 0.96,
  },
};

export class AtmosphereSystem {
  readonly skyMesh: THREE.Mesh;
  readonly skyMaterial: THREE.ShaderMaterial;
  readonly sunLight: THREE.DirectionalLight;
  readonly fillLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly fog: THREE.FogExp2;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private scene: THREE.Scene;

  preset: TimePreset = 'noon';
  nightFactor = 0.0;
  private sunDir = new THREE.Vector3();

  constructor(scene: THREE.Scene, renderer?: THREE.WebGLRenderer, camera?: THREE.Camera) {
    this.scene = scene;
    this.renderer = renderer ?? null;
    this.fog = new THREE.FogExp2('#cde6f7', 0.00028);
    scene.fog = this.fog;

    this.hemiLight = new THREE.HemisphereLight('#cce7ff', '#a69b86', 1.25);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff7e6', 2.85);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 520;
    const r = 165;
    this.sunLight.shadow.camera.left = -r;
    this.sunLight.shadow.camera.right = r;
    this.sunLight.shadow.camera.top = r;
    this.sunLight.shadow.camera.bottom = -r;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.04;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Cool sky bounce fill from opposite azimuth so shaded architecture stays luminous & crisp
    this.fillLight = new THREE.DirectionalLight('#a4cbef', 0.42);
    scene.add(this.fillLight);

    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uZenith: { value: PRESETS.noon.zenith.clone() },
        uMidSky: { value: PRESETS.noon.midSky.clone() },
        uHorizon: { value: PRESETS.noon.horizon.clone() },
        uCloudTint: { value: PRESETS.noon.cloudTint.clone() },
        uCloudCoverage: { value: PRESETS.noon.cloudCoverage },
        uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4).normalize() },
        uSunColor: { value: PRESETS.noon.sunColor.clone() },
        uNight: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uCloudTint;
        uniform float uCloudCoverage;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNight;
        varying vec3 vDir;

        float hash2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
            mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * noise2(p);
            p = rot * p * 2.04 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);

          // Multi-stop atmospheric sky gradient
          vec3 sky = mix(uHorizon, uMidSky, smoothstep(0.0, 0.26, h));
          sky = mix(sky, uZenith, smoothstep(0.20, 0.86, h));

          // Mie atmospheric sun halo & crisp solar disc
          vec3 sunD = normalize(uSunDir);
          float sunCos = max(dot(d, sunD), 0.0);
          float broadGlow = pow(sunCos, 5.0) * (0.28 + (1.0 - uNight) * 0.14);
          float tightGlow = pow(sunCos, 42.0) * 0.45;
          float disc = smoothstep(0.99945, 0.99985, sunCos) * (1.0 - uNight * 0.65);
          sky += uSunColor * (broadGlow + tightGlow + disc * 2.1);

          // Soft painterly drifting La Jolla coastal cumulus clouds
          if (d.y > 0.02) {
            vec2 skyUv = d.xz / (d.y + 0.18) * 1.45;
            vec2 drift = vec2(uTime * 0.009, uTime * 0.004);
            float n = fbm(skyUv + drift);
            float nDetail = fbm(skyUv * 2.4 - drift * 1.6);
            float cloudShape = n * 0.72 + nDetail * 0.28;
            float thresh = mix(0.68, 0.36, uCloudCoverage);
            float cloud = smoothstep(thresh, thresh + 0.24, cloudShape);
            // Fade clouds softly toward horizon for atmospheric perspective
            cloud *= smoothstep(0.02, 0.22, d.y) * (1.0 - smoothstep(0.75, 0.99, d.y) * 0.35);

            // Sunlit silver/warm rim lighting on cloud edges
            float sunRim = pow(sunCos, 4.0) * 0.38;
            vec3 cloudCol = mix(uCloudTint * 0.86, uCloudTint * 1.06 + uSunColor * sunRim, smoothstep(thresh, thresh + 0.32, n));
            sky = mix(sky, cloudCol, cloud * 0.78);
          }

          // Fine pinpoint twinkling stars — ONLY visible at true night!
          if (uNight > 0.65 && d.y > 0.06) {
            float nightAlpha = smoothstep(0.65, 0.95, uNight);
            // Project onto celestial sphere cells for crisp sub-pixel stars (never square blocks!)
            vec2 starUv = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * vec2(85.0, 85.0);
            vec2 cell = floor(starUv);
            vec2 f = fract(starUv) - 0.5;
            float rnd = hash2(cell);
            if (rnd > 0.945) {
              vec2 jitter = vec2(hash2(cell + 13.7), hash2(cell + 29.1)) - 0.5;
              float dist = length(f - jitter * 0.55);
              float starRadius = mix(0.06, 0.13, fract(rnd * 91.7));
              float pt = smoothstep(starRadius, 0.0, dist);
              float twinkle = 0.72 + 0.28 * sin(uTime * 2.4 + rnd * 120.0);
              vec3 starCol = mix(vec3(0.86, 0.92, 1.0), vec3(1.0, 0.94, 0.84), fract(rnd * 37.3));
              sky += starCol * pt * twinkle * nightAlpha * smoothstep(0.06, 0.32, d.y) * 1.15;
            }
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(4800, 36, 24), this.skyMaterial);
    scene.add(this.skyMesh);

    // Procedural coastal sky reflection environment for realistic architectural glass
    if (renderer) {
      this.pmrem = new THREE.PMREMGenerator(renderer);
      const initSun = new THREE.Vector3(
        Math.cos(PRESETS.noon.sunElevation) * Math.cos(PRESETS.noon.sunAzimuth),
        Math.sin(PRESETS.noon.sunElevation),
        Math.cos(PRESETS.noon.sunElevation) * Math.sin(PRESETS.noon.sunAzimuth),
      ).normalize();
      this.updateSkyEnvironment(PRESETS.noon, initSun);
    }

    // Selective gentle bloom post-processing for luminous sun/lantern glow
    if (renderer && camera) {
      const composer = new EffectComposer(renderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      composer.setSize(window.innerWidth, window.innerHeight);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.18,
        0.55,
        0.96,
      );
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    }
  }

  private updateSkyEnvironment(s: AtmosphereState, sunDir: THREE.Vector3): void {
    if (!this.pmrem) return;
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 20, 14);
    const groundCol = s.hemiGround.clone().multiplyScalar(THREE.MathUtils.lerp(0.95, 0.25, s.nightFactor));
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uZenith: { value: s.zenith },
        uMidSky: { value: s.midSky },
        uHorizon: { value: s.horizon },
        uGround: { value: groundCol },
        uCloudTint: { value: s.cloudTint },
        uSunColor: { value: s.sunColor },
        uSunDir: { value: sunDir },
        uNight: { value: s.nightFactor },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform vec3 uCloudTint;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uNight;
        varying vec3 vP;
        void main() {
          vec3 d = normalize(vP);
          vec3 col;
          if (d.y < 0.0) {
            col = mix(uHorizon * 0.92, uGround, smoothstep(0.0, 0.42, -d.y));
          } else {
            col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.26, d.y));
            col = mix(col, uZenith, smoothstep(0.20, 0.86, d.y));
            float cloudBand = 0.5 + 0.5 * sin(d.x * 5.2 + d.z * 3.8);
            col = mix(col, uCloudTint, cloudBand * smoothstep(0.04, 0.28, d.y) * (1.0 - smoothstep(0.55, 0.92, d.y)) * 0.26);
          }
          float sunCos = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunColor * (pow(sunCos, 6.0) * 0.35 + pow(sunCos, 48.0) * 1.15) * (1.0 - uNight * 0.65);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(envGeo, envMat));
    const rt = this.pmrem.fromScene(envScene, 0.04);
    this.scene.environment = rt.texture;
    if (this.envRT) {
      this.envRT.dispose();
    }
    this.envRT = rt;
    envGeo.dispose();
    envMat.dispose();
  }

  resize(width: number, height: number): void {
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(width, height);
    }
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.composer) {
      this.composer.render();
    } else if (this.renderer) {
      this.renderer.render(scene, camera);
    }
  }

  private getLiveLaJollaPreset(): AtmosphereState {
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

    this.fillLight.color.copy(s.fillColor);
    this.fillLight.intensity = s.fillIntensity;

    this.sunDir
      .set(
        Math.cos(s.sunElevation) * Math.cos(s.sunAzimuth),
        Math.sin(s.sunElevation),
        Math.cos(s.sunElevation) * Math.sin(s.sunAzimuth),
      )
      .normalize();

    this.fillLight.position.set(-this.sunDir.x * 120, 80, -this.sunDir.z * 120);

    this.skyMaterial.uniforms.uZenith.value.copy(s.zenith);
    this.skyMaterial.uniforms.uMidSky.value.copy(s.midSky);
    this.skyMaterial.uniforms.uHorizon.value.copy(s.horizon);
    this.skyMaterial.uniforms.uCloudTint.value.copy(s.cloudTint);
    this.skyMaterial.uniforms.uCloudCoverage.value = s.cloudCoverage;
    this.skyMaterial.uniforms.uSunDir.value.copy(this.sunDir);
    this.skyMaterial.uniforms.uSunColor.value.copy(s.sunColor);
    this.skyMaterial.uniforms.uNight.value = s.nightFactor;

    terrain.shaderUniforms.uNight.value = s.nightFactor;
    terrain.shaderUniforms.uCloudStrength.value = s.cloudShadow;

    terrain.oceanMaterial.uniforms.uSunDir.value.copy(this.sunDir);
    terrain.oceanMaterial.uniforms.uSunColor.value.copy(s.sunColor);
    terrain.oceanMaterial.uniforms.uDeepColor.value.copy(s.oceanDeep);
    terrain.oceanMaterial.uniforms.uShallowColor.value.copy(s.oceanShallow);
    terrain.oceanMaterial.uniforms.uSkyHorizon.value.copy(s.horizon);
    terrain.oceanMaterial.uniforms.uFogColor.value.copy(s.fog);

    if (this.bloomPass) {
      this.bloomPass.strength = s.bloomStrength;
      this.bloomPass.threshold = s.bloomThreshold;
    }
    if (this.renderer) {
      this.renderer.toneMappingExposure = s.exposure;
    }
    this.updateSkyEnvironment(s, this.sunDir);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.88, 0.14, s.nightFactor);

    const glowLevel = Math.pow(Math.max(0, (s.nightFactor - 0.28) / 0.72), 1.25);
    const bldgGlow = glowLevel * 1.15;
    for (const mat of buildings.materials) {
      mat.emissiveIntensity = bldgGlow;
    }
    landmarks.update(0, glowLevel);
  }

  update(
    playerPos: THREE.Vector3,
    timeSec: number,
    terrain: TerrainSystem,
    landmarks: LandmarksSystem,
  ): void {
    this.skyMesh.position.copy(playerPos);
    this.skyMaterial.uniforms.uTime.value = timeSec;
    terrain.shaderUniforms.uTime.value = timeSec;

    // Texel-snap shadow camera around the player to avoid shadow shimmer
    const snap = 2.0;
    const tx = Math.round(playerPos.x / snap) * snap;
    const tz = Math.round(playerPos.z / snap) * snap;
    this.sunLight.target.position.set(tx, playerPos.y, tz);
    this.sunLight.position.set(
      tx + this.sunDir.x * 240,
      playerPos.y + this.sunDir.y * 240,
      tz + this.sunDir.z * 240,
    );

    terrain.oceanMaterial.uniforms.uTime.value = timeSec;
    const glowLevel = Math.pow(Math.max(0, (this.nightFactor - 0.28) / 0.72), 1.25);
    landmarks.update(timeSec, glowLevel);
  }
}
