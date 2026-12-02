import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuildingStyle, CampusBuilding } from './types';
import type { TerrainSystem } from './terrain';
import type { FacadeTextureSet, ProceduralTextures } from './textures';

type RoofShape =
  | {
      kind: 'hipped';
      cx: number;
      cz: number;
      eavePoly: [number, number][];
      eaveY: number;
      apexY: number;
    }
  | {
      kind: 'vault';
      cx: number;
      cz: number;
      cosA: number;
      sinA: number;
      halfMajor: number;
      minorSpan: number;
      baseY: number;
      scaleY: number;
    };

interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  poly: [number, number][];
  holes?: [number, number][][];
  minY: number;
  topY: number;
  maxTopY: number;
  elevated?: boolean;
  roofShape?: RoofShape;
}

const STYLE_DEFAULT_APPEARANCE: Record<
  BuildingStyle,
  { wall: string; trim: string; accent: string; glass: string; roof: string }
> = {
  brutalist_fins: {
    wall: '#c4beb5',
    trim: '#aba59c',
    accent: '#8f877b',
    glass: '#2c3d4b',
    roof: '#b3ada3',
  },
  revelle_modern: {
    wall: '#d5d2c9',
    trim: '#b9b6ae',
    accent: '#488d99',
    glass: '#2f4659',
    roof: '#cbc7bd',
  },
  plaza_stucco_glass: {
    wall: '#d2cab6',
    trim: '#beb5a1',
    accent: '#9c8672',
    glass: '#30475c',
    roof: '#c9c1af',
  },
  engineering_concrete: {
    wall: '#d1c8b6',
    trim: '#bbb19e',
    accent: '#a27b64',
    glass: '#2f4558',
    roof: '#c4bca9',
  },
  lab_curtainwall: {
    wall: '#d2cfc7',
    trim: '#b6b4ad',
    accent: '#9ca4ab',
    glass: '#344f68',
    roof: '#c4c7c9',
  },
  lln_modern: {
    wall: '#dad5cb',
    trim: '#52565c',
    accent: '#a87a4e',
    glass: '#30475a',
    roof: '#cfd2d6',
  },
  erc_coastal_stucco: {
    wall: '#d3c4ae',
    trim: '#e3dacb',
    accent: '#b0866a',
    glass: '#33485a',
    roof: '#b66145',
  },
  campus_residential: {
    wall: '#ccc6bc',
    trim: '#b2aba0',
    accent: '#8d8579',
    glass: '#314557',
    roof: '#c9c1b4',
  },
  la_jolla_home: {
    wall: '#e6dfd3',
    trim: '#d4cab9',
    accent: '#8c745c',
    glass: '#34495c',
    roof: '#b56348',
  },
  athletic_arena: {
    wall: '#c7cbd0',
    trim: '#ccc7bd',
    accent: '#8f969e',
    glass: '#32485c',
    roof: '#c2c7cc',
  },
  parking_deck: {
    wall: '#c7c2b8',
    trim: '#b4afa5',
    accent: '#999389',
    glass: '#1c232b',
    roof: '#b9b4aa',
  },
  hospital_tower: {
    wall: '#eceff2',
    trim: '#d2d8de',
    accent: '#99a5b2',
    glass: '#3b6482',
    roof: '#cfd3d7',
  },
  salk_kahn: {
    wall: '#d8d0c2',
    trim: '#c4baa8',
    accent: '#9c7146',
    glass: '#2b3944',
    roof: '#cbc2b2',
  },
  price_stucco: {
    wall: '#d8c29e',
    trim: '#e4d6be',
    accent: '#b86649',
    glass: '#35546e',
    roof: '#cbbba0',
  },
  glass_pavilion: {
    wall: '#e4e6e8',
    trim: '#cfd4d8',
    accent: '#b6834e',
    glass: '#3c617d',
    roof: '#d4d8dc',
  },
  brf_louver_lab: {
    wall: '#e6eaed',
    trim: '#d0d6dc',
    accent: '#f0f2f4',
    glass: '#365d78',
    roof: '#cfd5da',
  },
  sixth_ntplln: {
    wall: '#e6dfd3',
    trim: '#cfc6b8',
    accent: '#b4744e',
    glass: '#375870',
    roof: '#d2cbc0',
  },
  eighth_tdlln: {
    wall: '#e5ddd0',
    trim: '#d0c6b6',
    accent: '#92989e',
    glass: '#35536b',
    roof: '#d0c8b8',
  },
  marshall_rwn: {
    wall: '#d8aa8d',
    trim: '#e6ded2',
    accent: '#b56e4c',
    glass: '#334d63',
    roof: '#cfc6b8',
  },
  seventh_village: {
    wall: '#e5e3dc',
    trim: '#d0cec6',
    accent: '#8c6448',
    glass: '#35566e',
    roof: '#d2d0c8',
  },
  revelle_fleet_dorm: {
    wall: '#ddd7ca',
    trim: '#c4bdb0',
    accent: '#8a7a68',
    glass: '#334b61',
    roof: '#cbc4b6',
  },
  performing_arts: {
    wall: '#d2ccc2',
    trim: '#525860',
    accent: '#9c7450',
    glass: '#334c63',
    roof: '#c2beb5',
  },
};

function appendSalkKahnTowers(
  poly: [number, number][],
  baseH: number,
  topY: number,
  wallColor: THREE.Color,
  teakColor: THREE.Color,
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
): void {
  // Identify which wing (North or South) by centroid Z relative to River of Life at z = -660.7
  let cz = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [px, pz] of poly) {
    cz += pz;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  cz /= poly.length;
  const isNorthWing = cz < -660.7;
  const plazaEdgeZ = isNorthWing ? maxZ : minZ;
  const dirToPlaza = isNorthWing ? 1 : -1;
  const totalH = topY - baseH;
  if (totalH < 8 || maxX - minX < 35) return;

  const concreteCol = wallColor.clone().multiplyScalar(0.98);
  const darkConcreteCol = wallColor.clone().multiplyScalar(0.84);
  const woodCol = teakColor.clone();

  // 5 iconic Louis Kahn study towers per wing along the travertine plaza edge
  const count = 5;
  const span = (maxX - minX) * 0.84;
  const startX = minX + (maxX - minX) * 0.08;

  for (let i = 0; i < count; i++) {
    const tx = startX + (i + 0.5) * (span / count);
    const tz = plazaEdgeZ + dirToPlaza * 2.4;

    // Ground-floor open structural concrete pier
    const pierH = 4.2;
    appendBoxColored(tx, baseH + pierH * 0.5, tz, 4.4, pierH, 4.2, darkConcreteCol, positions, normals, uvs, colors);

    // Upper stacked study boxes (3 stories) with crisp concrete outer frame & recessed teak wood shutter core
    const towerH = totalH - pierH;
    const levels = 3;
    const lvlH = towerH / levels;
    for (let lv = 0; lv < levels; lv++) {
      const ly = baseH + pierH + (lv + 0.5) * lvlH;
      // Concrete floor/ceiling slabs & vertical concrete frame wall on East (+X) and outer sides
      appendBoxColored(tx, ly - lvlH * 0.44, tz, 5.2, 0.48, 4.8, concreteCol, positions, normals, uvs, colors);
      appendBoxColored(tx, ly + lvlH * 0.44, tz, 5.2, 0.48, 4.8, concreteCol, positions, normals, uvs, colors);
      appendBoxColored(tx + 1.5, ly, tz, 2.0, lvlH - 0.5, 4.6, concreteCol, positions, normals, uvs, colors);
      appendBoxColored(tx, ly, tz - dirToPlaza * 1.9, 5.0, lvlH - 0.5, 0.9, concreteCol, positions, normals, uvs, colors);
      // Recessed warm honey-teak shutter panel facing West (-X) and Plaza
      appendBoxColored(tx - 0.65, ly, tz + dirToPlaza * 0.25, 3.3, lvlH - 1.0, 3.8, woodCol, positions, normals, uvs, colors);
    }
    // Crisp top coping slab
    appendBoxColored(tx, topY + 0.2, tz, 5.4, 0.45, 5.0, concreteCol, positions, normals, uvs, colors);
  }
}

function appendBrutalistFins(
  poly: [number, number][],
  baseH: number,
  topY: number,
  finColor: THREE.Color,
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
): void {
  const finH = topY - baseH - 0.5;
  if (finH < 5.0) return;
  const cy = baseH + finH * 0.5;
  const finCol = finColor.clone().multiplyScalar(0.96);

  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i];
    const [x1, z1] = poly[(i + 1) % poly.length];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 6.5) continue;

    const angle = Math.atan2(dx, dz);
    const count = Math.min(18, Math.floor(len / 4.2));
    for (let k = 1; k < count; k++) {
      const t = k / count;
      const fx = x0 + dx * t;
      const fz = z0 + dz * t;
      const fin = new THREE.BoxGeometry(0.95, finH, 0.36).toNonIndexed();
      fin.rotateY(angle);
      fin.translate(fx, cy, fz);

      const p = fin.attributes.position;
      const n = fin.attributes.normal;
      for (let v = 0; v < p.count; v++) {
        const px = p.getX(v);
        const py = p.getY(v);
        const pz = p.getZ(v);
        positions.push(px, py, pz);
        normals.push(n.getX(v), n.getY(v), n.getZ(v));
        uvs.push(px / 14, (py + pz) / 14);
        colors.push(finCol.r, finCol.g, finCol.b);
      }
      fin.dispose();
    }
  }
}

function createFacadeMaterial(
  style: BuildingStyle,
  tex: FacadeTextureSet,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: style === 'brutalist_fins' ? 0.14 : style === 'erc_coastal_stucco' ? 0.1 : 0.075,
    roughnessMap: tex.pbrMap,
    metalnessMap: tex.pbrMap,
    emissiveMap: tex.emissiveMap,
    emissive: new THREE.Color('#ffd699'),
    emissiveIntensity: 0.0,
    roughness: 1.0,
    metalness: 1.0,
  });

  mat.customProgramCacheKey = () => 'ucsd_facade_pbr_v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMaskMap = { value: tex.maskMap };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aWallColor;
attribute vec3 aTrimColor;
attribute vec3 aAccentColor;
attribute vec3 aGlassColor;
attribute vec4 aFacadeMeta;
varying vec3 vWallColor;
varying vec3 vTrimColor;
varying vec3 vAccentColor;
varying vec3 vGlassColor;
varying vec4 vFacadeMeta;
varying vec2 vFacUv;
varying vec3 vFacWorldPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vWallColor = aWallColor;
vTrimColor = aTrimColor;
vAccentColor = aAccentColor;
vGlassColor = aGlassColor;
vFacadeMeta = aFacadeMeta;
vFacUv = uv;
vFacWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uMaskMap;
varying vec3 vWallColor;
varying vec3 vTrimColor;
varying vec3 vAccentColor;
varying vec3 vGlassColor;
varying vec4 vFacadeMeta;
varying vec2 vFacUv;
varying vec3 vFacWorldPos;

float ucsdHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float ucsdNoise21(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(ucsdHash21(i), ucsdHash21(i + vec2(1.0, 0.0)), u.x),
    mix(ucsdHash21(i + vec2(0.0, 1.0)), ucsdHash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}`,
      )
      .replace(
        '#include <map_fragment>',
        `float ucsdGfGlass = 0.0;
float ucsdInLobby = 0.0;
float ucsdAnyGlass = 0.0;
{
  vec4 rawTex = texture2D(map, vFacUv);
  vec3 mRgb = texture2D(uMaskMap, vFacUv).rgb;
  float opaqueSum = mRgb.r + mRgb.g + mRgb.b;
  float glassW = clamp(1.0 - opaqueSum, 0.0, 1.0);
  ucsdAnyGlass = glassW;
  vec3 opW = opaqueSum > 0.001 ? mRgb * (1.0 - glassW) / opaqueSum : vec3(0.0);

  vec3 semTint = vWallColor * opW.r + vTrimColor * opW.g + vAccentColor * opW.b + (vGlassColor * 1.04 + vec3(0.012, 0.020, 0.030)) * glassW;

  // Normalize neutral-luminance concrete/stucco texture brightness while keeping glass deep and reflective
  float texLift = mix(1.16, 1.42, glassW);
  float n1 = ucsdNoise21(vFacWorldPos.xz * 0.09 + vec2(vFacWorldPos.y * 0.14, vFacadeMeta.w * 19.0));
  float n2 = ucsdNoise21(vFacWorldPos.xy * 0.28 + vFacWorldPos.zy * 0.28);
  float macroVar = mix(0.955 + (n1 * 0.65 + n2 * 0.35) * 0.09, 1.0, glassW);

  // Subtle architectural ambient occlusion near ground & under roof parapet
  float groundAo = mix(0.76, 1.0, smoothstep(0.0, 2.6, vFacadeMeta.x));
  float roofAo = mix(0.89, 1.0, smoothstep(0.0, 1.4, vFacadeMeta.y));

  vec3 facadeCol = rawTex.rgb * texLift * semTint * macroVar * groundAo * roofAo;

  // Distinct Ground-Floor Plinth / Colonnade / Storefront Lobby band on campus buildings
  if (vFacadeMeta.z > 0.5 && vFacadeMeta.x < 3.9) {
    ucsdInLobby = 1.0;
    float h = vFacadeMeta.x;
    float bayU = fract(vFacUv.x * 3.0);
    float subMullion = abs(fract(vFacUv.x * 6.0) - 0.5);
    if (h < 0.44) {
      // Grounded stone/concrete base plinth
      facadeCol = vTrimColor * 0.85 * macroVar * groundAo;
      ucsdAnyGlass = 0.0;
    } else if (h > 3.45) {
      // Crisp concrete lintel/transom beam above ground floor
      facadeCol = vTrimColor * 0.94 * macroVar;
      ucsdAnyGlass = 0.0;
    } else if (bayU < 0.13 || bayU > 0.87) {
      // Structural concrete colonnade piers every ~5m
      facadeCol = mix(vWallColor, vTrimColor, 0.45) * macroVar * mix(0.84, 1.0, smoothstep(0.44, 1.8, h));
      ucsdAnyGlass = 0.0;
    } else if (subMullion < 0.03) {
      // Slim dark anodized lobby mullion
      facadeCol = vTrimColor * 0.42;
      ucsdAnyGlass = 0.0;
    } else {
      // Recessed dark storefront/lobby glass bay
      float lobbyDepth = mix(0.65, 1.05, smoothstep(0.44, 3.45, h));
      facadeCol = (vGlassColor * 1.28 + vec3(0.016, 0.026, 0.038)) * lobbyDepth;
      ucsdGfGlass = 1.0;
      ucsdAnyGlass = 1.0;
    }
  }

  diffuseColor.rgb *= facadeCol;
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
if (ucsdInLobby > 0.5) {
  roughnessFactor = mix(0.90, 0.10, ucsdGfGlass);
}`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
if (ucsdInLobby > 0.5) {
  metalnessFactor = mix(0.03, 0.66, ucsdGfGlass);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (ucsdAnyGlass > 0.05) {
  float glassFresnel = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.1);
  totalEmissiveRadiance += vec3(0.15, 0.22, 0.28) * (0.02 + 0.14 * glassFresnel) * ucsdAnyGlass;
}`,
      );
  };

  return mat;
}

function appendBoxColored(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  color: THREE.Color,
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
): void {
  const box = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  box.translate(cx, cy, cz);
  const p = box.attributes.position;
  const n = box.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i);
    const pz = p.getZ(i);
    positions.push(px, p.getY(i), pz);
    normals.push(n.getX(i), n.getY(i), n.getZ(i));
    uvs.push(px / 14, pz / 14);
    colors.push(color.r, color.g, color.b);
  }
  box.dispose();
}

function appendParapetCoping(
  poly: [number, number][],
  topY: number,
  lipHeight: number,
  lipOutset: number,
  color: THREE.Color,
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
): void {
  // Perimeter roof cornice band around building silhouette so rooftops look architectural, not paper-thin
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i];
    const [x1, z1] = poly[(i + 1) % poly.length];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 1.2) continue;

    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const angle = Math.atan2(dx, dz);

    const beam = new THREE.BoxGeometry(lipOutset, lipHeight, len + lipOutset * 0.5).toNonIndexed();
    beam.rotateY(angle);
    beam.translate(mx, topY + lipHeight * 0.35, mz);

    const p = beam.attributes.position;
    const n = beam.attributes.normal;
    for (let k = 0; k < p.count; k++) {
      const px = p.getX(k);
      const pz = p.getZ(k);
      positions.push(px, p.getY(k), pz);
      normals.push(n.getX(k), n.getY(k), n.getZ(k));
      uvs.push(px / 14, pz / 14);
      colors.push(color.r, color.g, color.b);
    }
    beam.dispose();
  }
}

function minEdgeDist(x: number, z: number, poly: [number, number][]): number {
  let minSq = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[(i + 1) % poly.length];
    const ex = bx - ax;
    const ez = bz - az;
    const lsq = ex * ex + ez * ez;
    const t = lsq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / lsq)) : 0;
    const dx = x - (ax + t * ex);
    const dz = z - (az + t * ez);
    const dSq = dx * dx + dz * dz;
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

function appendHippedRoof(
  poly: [number, number][],
  cx: number,
  cz: number,
  topY: number,
  rise: number,
  color: THREE.Color,
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
): [number, number][] | null {
  if (poly.length < 3 || poly.length > 18) return null;
  if (!pointInPoly(cx, cz, poly) || minEdgeDist(cx, cz, poly) < 1.6) return null;

  // Ensure polygon vertices wind consistently and expand eave slightly outward
  const overhang = 0.45;
  const eavePts: [number, number][] = poly.map(([x, z]) => {
    const dx = x - cx;
    const dz = z - cz;
    const len = Math.hypot(dx, dz) || 1;
    return [x + (dx / len) * overhang, z + (dz / len) * overhang];
  });

  // Compute signed area in XZ to orient triangles upward (+Y)
  let area2 = 0;
  for (let i = 0; i < eavePts.length; i++) {
    const [x1, z1] = eavePts[i];
    const [x2, z2] = eavePts[(i + 1) % eavePts.length];
    area2 += x1 * z2 - x2 * z1;
  }
  const cw = area2 > 0;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const nVec = new THREE.Vector3();

  for (let i = 0; i < eavePts.length; i++) {
    const [x0, z0] = eavePts[i];
    const [x1, z1] = eavePts[(i + 1) % eavePts.length];
    const p0: [number, number] = cw ? [x1, z1] : [x0, z0];
    const p1: [number, number] = cw ? [x0, z0] : [x1, z1];

    vA.set(p0[0], topY - 0.08, p0[1]);
    vB.set(p1[0], topY - 0.08, p1[1]);
    vC.set(cx, topY + rise, cz);

    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    nVec.crossVectors(e1, e2).normalize();
    if (nVec.y < 0) nVec.negate();

    const edgeLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const slopeLen = Math.hypot(minEdgeDist(cx, cz, eavePts), rise);

    // Slope triangle
    positions.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
    for (let k = 0; k < 3; k++) {
      normals.push(nVec.x, nVec.y, nVec.z);
      colors.push(color.r, color.g, color.b);
    }
    uvs.push(0, 0, edgeLen / 4.2, 0, (edgeLen / 4.2) * 0.5, slopeLen / 3.4);
  }
  return eavePts;
}

function appendBandLedges(
  poly: [number, number][],
  y: number,
  height: number,
  outset: number,
  color: THREE.Color,
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
): void {
  appendParapetCoping(poly, y, height, outset, color, positions, normals, uvs, colors);
}

export class BuildingSystem {
  readonly group = new THREE.Group();
  readonly materials: THREE.MeshStandardMaterial[] = [];
  private colliders: ColliderBox[] = [];
  private grid = new Map<string, ColliderBox[]>();
  private buildingTopY = new Map<string, number>();
  private readonly cellSize = 40;

  constructor(
    buildings: CampusBuilding[],
    terrain: TerrainSystem,
    textures: ProceduralTextures,
  ) {
    const wallBuckets: Record<BuildingStyle, THREE.BufferGeometry[]> = {
      brutalist_fins: [],
      revelle_modern: [],
      plaza_stucco_glass: [],
      engineering_concrete: [],
      lab_curtainwall: [],
      lln_modern: [],
      erc_coastal_stucco: [],
      campus_residential: [],
      la_jolla_home: [],
      athletic_arena: [],
      parking_deck: [],
      hospital_tower: [],
      salk_kahn: [],
      price_stucco: [],
      glass_pavilion: [],
      brf_louver_lab: [],
      sixth_ntplln: [],
      eighth_tdlln: [],
      marshall_rwn: [],
      seventh_village: [],
      revelle_fleet_dorm: [],
      performing_arts: [],
    };
    const roofPositions: number[] = [];
    const roofNormals: number[] = [];
    const roofUvs: number[] = [];
    const roofColors: number[] = [];
    const pitchedPos: number[] = [];
    const pitchedNorm: number[] = [];
    const pitchedUv: number[] = [];
    const pitchedCol: number[] = [];
    const solarGeos: THREE.BufferGeometry[] = [];
    const solarFrameGeos: THREE.BufferGeometry[] = [];
    const rimacVaultGeos: THREE.BufferGeometry[] = [];

    const extrudeVolume = (
      poly: [number, number][],
      holes: [number, number][][] | undefined,
      baseY: number,
      topY: number,
      maxGround: number,
      style: BuildingStyle,
      uScale: number,
      vScale: number,
      uOffset: number,
      wallCol: THREE.Color,
      trimCol: THREE.Color,
      accentCol: THREE.Color,
      glassCol: THREE.Color,
      groundLobby: boolean,
      seedHash: number,
      roofCol: THREE.Color,
      emitRoof: boolean,
    ) => {
      const shape = new THREE.Shape();
      shape.moveTo(poly[0][0], -poly[0][1]);
      for (let i = 1; i < poly.length; i++) {
        shape.lineTo(poly[i][0], -poly[i][1]);
      }
      shape.closePath();

      if (holes && holes.length) {
        for (const hole of holes) {
          if (hole.length < 3) continue;
          const hPath = new THREE.Path();
          hPath.moveTo(hole[0][0], -hole[0][1]);
          for (let i = 1; i < hole.length; i++) {
            hPath.lineTo(hole[i][0], -hole[i][1]);
          }
          hPath.closePath();
          shape.holes.push(hPath);
        }
      }

      const ext = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(1.2, topY - baseY),
        bevelEnabled: false,
        steps: 1,
      });
      ext.rotateX(-Math.PI / 2);
      ext.translate(0, baseY, 0);
      ext.computeVertexNormals();

      const pos = ext.attributes.position;
      const norm = ext.attributes.normal;
      const wallPositions: number[] = [];
      const wallNormals: number[] = [];
      const wallUvs: number[] = [];
      const wallColAttr: number[] = [];
      const trimColAttr: number[] = [];
      const accColAttr: number[] = [];
      const glassColAttr: number[] = [];
      const metaAttr: number[] = [];
      const lobbyFlag = groundLobby ? 1.0 : 0.0;

      for (let i = 0; i < pos.count; i += 3) {
        const ny = norm.getY(i);
        if (ny > 0.7) {
          if (emitRoof) {
            for (let k = 0; k < 3; k++) {
              const idx = i + k;
              const px = pos.getX(idx);
              const pz = pos.getZ(idx);
              roofPositions.push(px, pos.getY(idx), pz);
              roofNormals.push(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
              roofUvs.push(px / 14, pz / 14);
              roofColors.push(roofCol.r, roofCol.g, roofCol.b);
            }
          }
        } else if (ny > -0.7) {
          const nx = norm.getX(i);
          const nz = norm.getZ(i);
          const horiz = Math.hypot(nx, nz) || 1;
          const tx = -nz / horiz;
          const tz = nx / horiz;

          for (let k = 0; k < 3; k++) {
            const idx = i + k;
            const px = pos.getX(idx);
            const py = pos.getY(idx);
            const pz = pos.getZ(idx);
            wallPositions.push(px, py, pz);
            wallNormals.push(nx, ny, nz);

            const uCoord = (px * tx + pz * tz) / uScale + uOffset;
            const vCoord = (py - maxGround) / vScale;
            wallUvs.push(uCoord, vCoord);

            wallColAttr.push(wallCol.r, wallCol.g, wallCol.b);
            trimColAttr.push(trimCol.r, trimCol.g, trimCol.b);
            accColAttr.push(accentCol.r, accentCol.g, accentCol.b);
            glassColAttr.push(glassCol.r, glassCol.g, glassCol.b);

            const localGround = terrain.getGroundHeight(px, pz);
            const hAboveGround = Math.max(0, py - localGround);
            const distBelowRoof = Math.max(0, topY - py);
            metaAttr.push(hAboveGround, distBelowRoof, lobbyFlag, seedHash);
          }
        }
      }
      ext.dispose();

      if (emitRoof) {
        const roofCap = new THREE.ShapeGeometry(shape).toNonIndexed();
        roofCap.rotateX(-Math.PI / 2);
        roofCap.translate(0, topY, 0);
        const rPos = roofCap.attributes.position;
        for (let i = 0; i < rPos.count; i++) {
          const px = rPos.getX(i);
          const pz = rPos.getZ(i);
          roofPositions.push(px, rPos.getY(i), pz);
          roofNormals.push(0, 1, 0);
          roofUvs.push(px / 14, pz / 14);
          roofColors.push(roofCol.r, roofCol.g, roofCol.b);
        }
        roofCap.dispose();
      }

      if (wallPositions.length) {
        const wg = new THREE.BufferGeometry();
        wg.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
        wg.setAttribute('normal', new THREE.Float32BufferAttribute(wallNormals, 3));
        wg.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));
        wg.setAttribute('aWallColor', new THREE.Float32BufferAttribute(wallColAttr, 3));
        wg.setAttribute('aTrimColor', new THREE.Float32BufferAttribute(trimColAttr, 3));
        wg.setAttribute('aAccentColor', new THREE.Float32BufferAttribute(accColAttr, 3));
        wg.setAttribute('aGlassColor', new THREE.Float32BufferAttribute(glassColAttr, 3));
        wg.setAttribute('aFacadeMeta', new THREE.Float32BufferAttribute(metaAttr, 4));
        wallBuckets[style].push(wg);
      }
    };

    let bIdx = 0;
    for (const b of buildings) {
      bIdx++;
      if (b.poly.length < 3) continue;
      const bName = (b.name || '').toLowerCase();
      const skipHero = Boolean(b.skipHero) || bName.includes('epstein family amphitheater');

      let minGround = Infinity;
      let maxGround = -Infinity;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let sumX = 0;
      let sumZ = 0;

      for (const [x, z] of b.poly) {
        const g = terrain.getGroundHeight(x, z);
        if (g < minGround) minGround = g;
        if (g > maxGround) maxGround = g;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
        sumX += x;
        sumZ += z;
      }

      const hasElevatedBase = (b.minHeight ?? 0) > 0.5;
      const baseY = hasElevatedBase ? maxGround + (b.minHeight ?? 0) : minGround - 8;
      const topY = maxGround + Math.max(b.height, (b.minHeight ?? 0) + 2.5);

      if (b.name) {
        const prevTop = this.buildingTopY.get(bName) ?? -Infinity;
        if (topY > prevTop) this.buildingTopY.set(bName, topY);
      }

      if (skipHero) continue;

      const hash = ((bIdx * 2654435761) >>> 0) / 4294967296;
      const def = STYLE_DEFAULT_APPEARANCE[b.style] ?? STYLE_DEFAULT_APPEARANCE.plaza_stucco_glass;
      const wallCol = new THREE.Color(b.wallColor ?? def.wall);
      const trimCol = new THREE.Color(b.trimColor ?? def.trim);
      const accentCol = new THREE.Color(b.accentColor ?? def.accent);
      const glassCol = new THREE.Color(b.glassColor ?? def.glass);

      const styleRoof = new THREE.Color(def.roof);
      const roofCol = b.roofColor
        ? new THREE.Color(b.roofColor).lerp(styleRoof, 0.25)
        : wallCol.clone().lerp(styleRoof, 0.5);
      const copingCol = trimCol.clone().lerp(wallCol, 0.35);

      const uScale =
        b.style === 'la_jolla_home'
          ? 10.5
          : b.style === 'salk_kahn'
            ? 20.0
            : b.style === 'lln_modern' ||
                b.style === 'lab_curtainwall' ||
                b.style === 'hospital_tower' ||
                b.style === 'glass_pavilion' ||
                b.style === 'brf_louver_lab' ||
                b.style === 'eighth_tdlln' ||
                b.style === 'marshall_rwn'
              ? 18.0
              : b.style === 'athletic_arena'
                ? 18.5
                : 15.8;
      const vScale =
        b.style === 'la_jolla_home'
          ? 7.4
          : b.style === 'athletic_arena'
            ? 15.6
            : b.style === 'salk_kahn'
              ? 16.0
              : 14.8;
      const uOffset = hash * 1.43;

      const bw = maxX - minX;
      const bd = maxZ - minZ;
      const cx = sumX / b.poly.length;
      const cz = sumZ / b.poly.length;
      const hasGroundLobby = Boolean(b.groundLobby) && !hasElevatedBase && b.height >= 7.0;

      // Attempt 3D pitched/hipped roof on homes & ERC coastal stucco buildings
      let hippedEavePts: [number, number][] | null = null;
      const roofRise = b.roofRise ?? 2.1;
      if (b.roof === 'hipped' && (!b.holes || b.holes.length === 0)) {
        const pitchCol = b.style === 'erc_coastal_stucco'
          ? new THREE.Color('#b66247').lerp(roofCol, 0.34)
          : roofCol.clone().lerp(new THREE.Color(hash > 0.45 ? '#ac5c44' : '#73685e'), 0.46);
        hippedEavePts = appendHippedRoof(
          b.poly,
          cx,
          cz,
          topY,
          roofRise,
          pitchCol,
          pitchedPos,
          pitchedNorm,
          pitchedUv,
          pitchedCol,
        );
      }
      const builtHipped = hippedEavePts !== null;

      extrudeVolume(
        b.poly,
        b.holes,
        baseY,
        topY,
        maxGround,
        b.style,
        uScale,
        vScale,
        uOffset,
        wallCol,
        trimCol,
        accentCol,
        glassCol,
        hasGroundLobby,
        hash,
        roofCol,
        !builtHipped,
      );

      // Real LiDAR-detected stepped upper building tier
      if (b.upperTier && b.upperTier.poly.length >= 3 && b.upperTier.height > b.height + 2.4) {
        const upTopY = maxGround + b.upperTier.height;
        extrudeVolume(
          b.upperTier.poly,
          undefined,
          topY - 0.6,
          upTopY,
          maxGround,
          b.style,
          uScale,
          vScale,
          uOffset + 0.25,
          wallCol.clone().multiplyScalar(0.98),
          trimCol.clone().multiplyScalar(0.98),
          accentCol,
          glassCol,
          false,
          hash,
          roofCol.clone().multiplyScalar(0.95),
          true,
        );
        appendParapetCoping(b.upperTier.poly, upTopY, 0.65, 0.55, copingCol, roofPositions, roofNormals, roofUvs, roofColors);
        this.addColliderPoly(b.upperTier.poly, upTopY, topY - 0.6, true);
      }

      // Crisp parapet cornice rim on flat-roofed buildings
      if (!builtHipped && bw * bd > 110 && b.poly.length <= 28) {
        appendParapetCoping(
          b.poly,
          topY,
          b.height > 18 ? 0.85 : 0.55,
          0.65,
          copingCol,
          roofPositions,
          roofNormals,
          roofUvs,
          roofColors,
        );
      }

      // 3D architectural sun-brows, floor belt courses, Salk Kahn study towers & protruding brutalist fins
      if (b.style === 'salk_kahn' && b.height >= 12.0) {
        appendSalkKahnTowers(
          b.poly,
          maxGround,
          topY,
          wallCol,
          accentCol,
          roofPositions,
          roofNormals,
          roofUvs,
          roofColors,
        );
      } else if (b.poly.length <= 24 && bw * bd > 320 && b.style !== 'la_jolla_home' && b.style !== 'parking_deck') {
        if (b.style === 'brf_louver_lab') {
          for (let ly = maxGround + 3.6; ly < topY - 1.6; ly += 3.6) {
            appendBandLedges(b.poly, ly, 0.36, 1.05, accentCol, roofPositions, roofNormals, roofUvs, roofColors);
          }
        } else if (b.style === 'glass_pavilion' || b.style === 'performing_arts') {
          appendParapetCoping(b.poly, topY, 0.55, 1.35, b.style === 'glass_pavilion' ? accentCol : copingCol, roofPositions, roofNormals, roofUvs, roofColors);
          if (b.height >= 11.0) {
            appendBandLedges(b.poly, maxGround + 4.1, 0.42, 0.88, copingCol, roofPositions, roofNormals, roofUvs, roofColors);
          }
        } else if (
          b.height >= 12.0 &&
          (b.style === 'plaza_stucco_glass' ||
            b.style === 'lln_modern' ||
            b.style === 'lab_curtainwall' ||
            b.style === 'engineering_concrete' ||
            b.style === 'hospital_tower' ||
            b.style === 'sixth_ntplln' ||
            b.style === 'seventh_village')
        ) {
          appendBandLedges(b.poly, maxGround + 3.85, 0.45, 0.72, copingCol, roofPositions, roofNormals, roofUvs, roofColors);
          if (b.style === 'engineering_concrete' || b.style === 'hospital_tower') {
            for (let ly = maxGround + 7.6; ly < topY - 2.0; ly += 3.8) {
              appendBandLedges(b.poly, ly, 0.36, b.style === 'hospital_tower' ? 0.78 : 0.55, copingCol, roofPositions, roofNormals, roofUvs, roofColors);
            }
          }
        } else if (
          (b.style === 'brutalist_fins' ||
            b.style === 'revelle_fleet_dorm' ||
            b.style === 'marshall_rwn' ||
            b.style === 'eighth_tdlln') &&
          b.height >= 11.5
        ) {
          for (let ly = maxGround + 7.4; ly < topY - 2.0; ly += 7.4) {
            appendBandLedges(b.poly, ly, 0.48, 0.76, copingCol.clone().multiplyScalar(0.95), roofPositions, roofNormals, roofUvs, roofColors);
          }
          if (b.height >= 14.0) {
            appendBrutalistFins(b.poly, maxGround + 3.8, topY, wallCol, roofPositions, roofNormals, roofUvs, roofColors);
          }
        }
      }

      // RIMAC Arena signature curved silver barrel-vault steel roof oriented along true polygon principal axis
      let roofShape: RoofShape | undefined;
      let boxMinX = minX;
      let boxMaxX = maxX;
      let boxMinZ = minZ;
      let boxMaxZ = maxZ;
      let maxTopY = topY;

      if (hippedEavePts) {
        roofShape = {
          kind: 'hipped',
          cx,
          cz,
          eavePoly: hippedEavePts,
          eaveY: topY - 0.08,
          apexY: topY + roofRise,
        };
        for (const [ex, ez] of hippedEavePts) {
          if (ex < boxMinX) boxMinX = ex;
          if (ex > boxMaxX) boxMaxX = ex;
          if (ez < boxMinZ) boxMinZ = ez;
          if (ez > boxMaxZ) boxMaxZ = ez;
        }
        maxTopY = Math.max(topY, topY + roofRise);
      }

      if (b.roof === 'vault' || bName.includes('rimac arena')) {
        let bestLenSq = 0;
        let vaultYaw = 0;
        for (let vi = 0; vi < b.poly.length; vi++) {
          const [ax, az] = b.poly[vi];
          const [bx, bz] = b.poly[(vi + 1) % b.poly.length];
          const dx = bx - ax;
          const dz = bz - az;
          const lsq = dx * dx + dz * dz;
          if (lsq > bestLenSq) {
            bestLenSq = lsq;
            vaultYaw = Math.atan2(dx, dz);
          }
        }
        const cosA = Math.cos(vaultYaw);
        const sinA = Math.sin(vaultYaw);
        let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
        for (const [px, pz] of b.poly) {
          const rx = px - cx;
          const rz = pz - cz;
          const u = rx * sinA + rz * cosA;
          const v = rx * cosA - rz * sinA;
          if (u < minU) minU = u;
          if (u > maxU) maxU = u;
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
        const majorSpan = Math.max(20, (maxU - minU) * 0.78);
        const minorSpan = Math.max(16, (maxV - minV) * 0.44);
        const vault = new THREE.CylinderGeometry(minorSpan, minorSpan, majorSpan, 20, 1, false, 0, Math.PI);
        vault.rotateZ(Math.PI / 2);
        vault.rotateY(vaultYaw);
        vault.scale(1, 0.22, 1);
        vault.translate(cx, topY - 0.35, cz);
        rimacVaultGeos.push(vault);

        const halfMajor = majorSpan * 0.5;
        roofShape = {
          kind: 'vault',
          cx,
          cz,
          cosA,
          sinA,
          halfMajor,
          minorSpan,
          baseY: topY - 0.35,
          scaleY: 0.22,
        };
        const extX = Math.abs(cosA) * halfMajor + Math.abs(sinA) * minorSpan;
        const extZ = Math.abs(sinA) * halfMajor + Math.abs(cosA) * minorSpan;
        boxMinX = Math.min(boxMinX, cx - extX);
        boxMaxX = Math.max(boxMaxX, cx + extX);
        boxMinZ = Math.min(boxMinZ, cz - extZ);
        boxMaxZ = Math.max(boxMaxZ, cz + extZ);
        maxTopY = Math.max(maxTopY, topY - 0.35 + 0.22 * minorSpan);
      }

      const box: ColliderBox = {
        minX: boxMinX,
        maxX: boxMaxX,
        minZ: boxMinZ,
        maxZ: boxMaxZ,
        poly: b.poly,
        holes: b.holes,
        minY: hasElevatedBase ? baseY : -1000,
        topY,
        maxTopY,
        elevated: hasElevatedBase,
        roofShape,
      };
      this.colliders.push(box);
      this.insertGrid(box);

      // Rooftop mechanical penthouses & HVAC details on large non-pitched campus halls
      if (!builtHipped && !b.upperTier && bw * bd > 580 && b.style !== 'parking_deck' && b.roof !== 'vault' && pointInPolyWithHoles(cx, cz, b.poly, b.holes)) {
        const pw = Math.min(18, bw * 0.28);
        const pd = Math.min(18, bd * 0.28);
        const ph = b.height > 20 ? 3.2 : 2.1;
        const pentCol = roofCol.clone().multiplyScalar(0.88);
        appendBoxColored(
          cx,
          topY + ph * 0.5,
          cz,
          pw,
          ph,
          pd,
          pentCol,
          roofPositions,
          roofNormals,
          roofUvs,
          roofColors,
        );
        this.addColliderBox(
          cx - pw * 0.5,
          cx + pw * 0.5,
          cz - pd * 0.5,
          cz + pd * 0.5,
          topY + ph,
          topY,
          true,
        );
        if (bw > 24 && bd > 24) {
          const hvacCx = cx + pw * 0.45;
          const hvacCz = cz - pd * 0.35;
          appendBoxColored(
            hvacCx,
            topY + 0.75,
            hvacCz,
            3.6,
            1.5,
            2.6,
            copingCol.clone().multiplyScalar(0.82),
            roofPositions,
            roofNormals,
            roofUvs,
            roofColors,
          );
          this.addColliderBox(
            hvacCx - 1.8,
            hvacCx + 1.8,
            hvacCz - 1.3,
            hvacCz + 1.3,
            topY + 1.5,
            topY,
            true,
          );
        }
      }

      // Iconic UCSD Solar PV Canopy arrays on top of parking structures
      if (b.style === 'parking_deck' && bw > 22 && bd > 22) {
        const step = 13;
        for (let sx = minX + 10; sx <= maxX - 10; sx += step) {
          for (let sz = minZ + 10; sz <= maxZ - 10; sz += step) {
            if (!pointInPolyWithHoles(sx, sz, b.poly, b.holes)) continue;
            const panel = new THREE.BoxGeometry(9.8, 0.22, 9.8);
            panel.rotateX(0.14);
            panel.translate(sx, topY + 2.8, sz);
            solarGeos.push(panel);

            const post = new THREE.CylinderGeometry(0.18, 0.22, 2.8, 6);
            post.translate(sx, topY + 1.4, sz);
            solarFrameGeos.push(post);
          }
        }
      }
    }

    // Merge wall geometries per archetype (12 PBR draw calls across the entire campus)
    for (const style of Object.keys(wallBuckets) as BuildingStyle[]) {
      const list = wallBuckets[style];
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;

      const mat = createFacadeMaterial(style, textures.facades[style]);
      this.materials.push(mat);

      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }

    // Terracotta & coastal pitched/hipped roofs (1 draw call)
    if (pitchedPos.length) {
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.Float32BufferAttribute(pitchedPos, 3));
      pGeo.setAttribute('normal', new THREE.Float32BufferAttribute(pitchedNorm, 3));
      pGeo.setAttribute('uv', new THREE.Float32BufferAttribute(pitchedUv, 2));
      pGeo.setAttribute('color', new THREE.Float32BufferAttribute(pitchedCol, 3));
      const pMat = new THREE.MeshStandardMaterial({
        map: textures.roofTerracotta.map,
        bumpMap: textures.roofTerracotta.bumpMap,
        bumpScale: 0.14,
        vertexColors: true,
        roughness: 0.86,
        metalness: 0.02,
      });
      const pMesh = new THREE.Mesh(pGeo, pMat);
      pMesh.castShadow = true;
      pMesh.receiveShadow = true;
      this.group.add(pMesh);
    }

    // RIMAC Arena curved metallic barrel vault roof
    if (rimacVaultGeos.length) {
      const mergedVault = mergeGeometries(rimacVaultGeos, false);
      for (const g of rimacVaultGeos) g.dispose();
      if (mergedVault) {
        const vaultMesh = new THREE.Mesh(
          mergedVault,
          new THREE.MeshStandardMaterial({
            color: '#c6cbd0',
            roughness: 0.34,
            metalness: 0.48,
          }),
        );
        vaultMesh.castShadow = true;
        vaultMesh.receiveShadow = true;
        this.group.add(vaultMesh);
      }
    }

    // Single draw call for all textured rooftops, parapet copings, and mechanical penthouses
    if (roofPositions.length) {
      const roofGeo = new THREE.BufferGeometry();
      roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofPositions, 3));
      roofGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roofNormals, 3));
      roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roofUvs, 2));
      roofGeo.setAttribute('color', new THREE.Float32BufferAttribute(roofColors, 3));
      const roofMat = new THREE.MeshStandardMaterial({
        map: textures.roofConcrete.map,
        bumpMap: textures.roofConcrete.bumpMap,
        bumpScale: 0.08,
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.02,
      });
      const roofMesh = new THREE.Mesh(roofGeo, roofMat);
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      this.group.add(roofMesh);
    }

    // Single draw call for parking structure solar PV canopies + steel supports
    if (solarGeos.length) {
      const mergedSolar = mergeGeometries(solarGeos, false);
      for (const g of solarGeos) g.dispose();
      if (mergedSolar) {
        const solarMat = new THREE.MeshStandardMaterial({
          color: '#1f3f66',
          roughness: 0.2,
          metalness: 0.58,
        });
        const solarMesh = new THREE.Mesh(mergedSolar, solarMat);
        solarMesh.castShadow = true;
        solarMesh.receiveShadow = true;
        this.group.add(solarMesh);
      }
    }
    if (solarFrameGeos.length) {
      const mergedFrames = mergeGeometries(solarFrameGeos, false);
      for (const g of solarFrameGeos) g.dispose();
      if (mergedFrames) {
        const frameMat = new THREE.MeshStandardMaterial({
          color: '#8f969e',
          roughness: 0.5,
          metalness: 0.45,
        });
        const frameMesh = new THREE.Mesh(mergedFrames, frameMat);
        frameMesh.castShadow = true;
        this.group.add(frameMesh);
      }
    }
  }

  getBuildingTopY(namePart: string): number | null {
    const key = namePart.toLowerCase();
    for (const [name, topY] of this.buildingTopY) {
      if (name.includes(key)) return topY;
    }
    return null;
  }

  addColliderPoly(
    poly: [number, number][],
    topY = 40,
    minY = -1000,
    elevated = minY > -500,
  ): void {
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const [x, z] of poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const box: ColliderBox = {
      minX,
      maxX,
      minZ,
      maxZ,
      poly,
      minY,
      topY,
      maxTopY: topY,
      elevated,
    };
    this.colliders.push(box);
    this.insertGrid(box);
  }

  addColliderBox(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    topY: number,
    minY = -1000,
    elevated = minY > -500,
  ): void {
    const poly: [number, number][] = [
      [minX, minZ],
      [maxX, minZ],
      [maxX, maxZ],
      [minX, maxZ],
    ];
    const box: ColliderBox = {
      minX,
      maxX,
      minZ,
      maxZ,
      poly,
      minY,
      topY,
      maxTopY: topY,
      elevated,
    };
    this.colliders.push(box);
    this.insertGrid(box);
  }

  isInsideAnyBuilding(x: number, z: number, pad = 1.0): boolean {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = this.grid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (const box of list) {
          if (box.elevated) continue;
          if (x < box.minX - pad || x > box.maxX + pad || z < box.minZ - pad || z > box.maxZ + pad) {
            continue;
          }
          if (pointInPolyWithHoles(x, z, box.poly, box.holes)) return true;
        }
      }
    }
    return false;
  }

  getRoofHeight(x: number, z: number, fromY: number, stepUp = 0.5, footMargin = 0.22): number | null {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const seen = new Set<ColliderBox>();
    let best: number | null = null;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = this.grid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (const box of list) {
          if (seen.has(box)) continue;
          seen.add(box);
          if (fromY < box.topY - stepUp) continue;
          if (
            x < box.minX - footMargin ||
            x > box.maxX + footMargin ||
            z < box.minZ - footMargin ||
            z > box.maxZ + footMargin
          ) {
            continue;
          }
          const h = getBoxRoofHeight(box, x, z, footMargin);
          if (h !== null && (best === null || h > best)) {
            best = h;
          }
        }
      }
    }
    return best;
  }

  getCeilingHeight(
    x: number,
    z: number,
    prevY: number,
    nextY: number,
    playerHeight = 1.65,
    radius = 0.35,
  ): number | null {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const seen = new Set<ColliderBox>();
    let best: number | null = null;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = this.grid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (const box of list) {
          if (seen.has(box)) continue;
          seen.add(box);
          if (box.minY <= -500) continue;
          if (
            x < box.minX - radius ||
            x > box.maxX + radius ||
            z < box.minZ - radius ||
            z > box.maxZ + radius
          ) {
            continue;
          }
          if (prevY + playerHeight > box.minY + 0.25 || nextY + playerHeight <= box.minY) {
            continue;
          }
          const overlaps =
            pointInPolyWithHoles(x, z, box.poly, box.holes) ||
            (!pointInPoly(x, z, box.poly) && minEdgeDist(x, z, box.poly) <= radius);
          if (overlaps && (best === null || box.minY < best)) {
            best = box.minY;
          }
        }
      }
    }
    return best;
  }

  private insertGrid(box: ColliderBox): void {
    const cx0 = Math.floor(box.minX / this.cellSize);
    const cx1 = Math.floor(box.maxX / this.cellSize);
    const cz0 = Math.floor(box.minZ / this.cellSize);
    const cz1 = Math.floor(box.maxZ / this.cellSize);
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const key = `${cx},${cz}`;
        let arr = this.grid.get(key);
        if (!arr) {
          arr = [];
          this.grid.set(key, arr);
        }
        arr.push(box);
      }
    }
  }

  resolveCollision(x: number, y: number, z: number, radius: number, topMargin = 0.5): [number, number] {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const seen = new Set<ColliderBox>();
    let px = x;
    let pz = z;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = this.grid.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (const box of list) {
          if (seen.has(box)) continue;
          seen.add(box);
          if (y >= box.topY - topMargin || y + 1.65 < box.minY) continue;
          if (
            px < box.minX - radius ||
            px > box.maxX + radius ||
            pz < box.minZ - radius ||
            pz > box.maxZ + radius
          ) {
            continue;
          }

          const inside = pointInPolyWithHoles(px, pz, box.poly, box.holes);
          let bestDistSq = Infinity;
          let bestNx = 0;
          let bestNz = 0;
          let closestX = px;
          let closestZ = pz;

          const checkRing = (ring: [number, number][]) => {
            for (let i = 0; i < ring.length; i++) {
              const [ax, az] = ring[i];
              const [bx, bz] = ring[(i + 1) % ring.length];
              const ex = bx - ax;
              const ez = bz - az;
              const lenSq = ex * ex + ez * ez;
              const t =
                lenSq > 1e-6
                  ? Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / lenSq))
                  : 0;
              const qx = ax + t * ex;
              const qz = az + t * ez;
              const ddx = px - qx;
              const ddz = pz - qz;
              const distSq = ddx * ddx + ddz * ddz;
              if (distSq < bestDistSq) {
                bestDistSq = distSq;
                closestX = qx;
                closestZ = qz;
                const len = Math.sqrt(lenSq) || 1;
                bestNx = ez / len;
                bestNz = -ex / len;
              }
            }
          };

          checkRing(box.poly);
          if (box.holes) {
            for (const hole of box.holes) checkRing(hole);
          }

          if (inside) {
            const dist = Math.sqrt(bestDistSq);
            const push = dist + radius + 0.02;
            const dirX = dist > 1e-4 ? (closestX - px) / dist : bestNx;
            const dirZ = dist > 1e-4 ? (closestZ - pz) / dist : bestNz;
            px += dirX * push;
            pz += dirZ * push;
          } else if (bestDistSq < radius * radius && bestDistSq > 1e-8) {
            const dist = Math.sqrt(bestDistSq);
            const push = radius - dist;
            px += ((px - closestX) / dist) * push;
            pz += ((pz - closestZ) / dist) * push;
          }
        }
      }
    }

    return [px, pz];
  }
}

function getBoxRoofHeight(box: ColliderBox, x: number, z: number, footMargin = 0): number | null {
  const shape = box.roofShape;
  if (shape?.kind === 'hipped') {
    const { cx, cz, eavePoly, eaveY, apexY } = shape;
    let best: number | null = null;
    for (let i = 0; i < eavePoly.length; i++) {
      const [ax, az] = eavePoly[i];
      const [bx, bz] = eavePoly[(i + 1) % eavePoly.length];
      const v0x = bx - ax;
      const v0z = bz - az;
      const v1x = cx - ax;
      const v1z = cz - az;
      const denom = v0x * v1z - v1x * v0z;
      if (Math.abs(denom) <= 1e-8) continue;
      const v2x = x - ax;
      const v2z = z - az;
      const v = (v2x * v1z - v1x * v2z) / denom;
      const w = (v0x * v2z - v2x * v0z) / denom;
      const u = 1 - v - w;
      if (u >= -1e-4 && v >= -1e-4 && w >= -1e-4) {
        const clampedW = Math.max(0, Math.min(1, w));
        const h = eaveY + clampedW * (apexY - eaveY);
        if (best === null || h > best) best = h;
      }
    }
    if (best !== null) return best;
    if (footMargin > 0 && minEdgeDist(x, z, eavePoly) <= footMargin) {
      return eaveY;
    }
    if (pointInPolyWithHoles(x, z, box.poly, box.holes)) {
      return box.topY;
    }
    return null;
  }

  if (shape?.kind === 'vault') {
    const { cx, cz, cosA, sinA, halfMajor, minorSpan, baseY, scaleY } = shape;
    const rx = x - cx;
    const rz = z - cz;
    const localX = rx * cosA - rz * sinA;
    const localZ = rx * sinA + rz * cosA;
    let vaultY: number | null = null;
    if (Math.abs(localX) <= halfMajor + footMargin && Math.abs(localZ) <= minorSpan) {
      vaultY = baseY + scaleY * Math.sqrt(Math.max(0, minorSpan * minorSpan - localZ * localZ));
    }

    const onFlat =
      pointInPolyWithHoles(x, z, box.poly, box.holes) ||
      (footMargin > 0 &&
        !pointInPoly(x, z, box.poly) &&
        minEdgeDist(x, z, box.poly) <= footMargin &&
        !(box.holes && box.holes.some((h) => pointInPoly(x, z, h))));

    if (onFlat) {
      return vaultY !== null ? Math.max(box.topY, vaultY) : box.topY;
    }
    return vaultY;
  }

  if (pointInPolyWithHoles(x, z, box.poly, box.holes)) {
    return box.topY;
  }
  if (footMargin > 0) {
    if (!pointInPoly(x, z, box.poly) && minEdgeDist(x, z, box.poly) <= footMargin) {
      return box.topY;
    }
    if (box.holes) {
      for (const h of box.holes) {
        if (pointInPoly(x, z, h) && minEdgeDist(x, z, h) <= footMargin) {
          return box.topY;
        }
      }
    }
  }
  return null;
}

function pointInPoly(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolyWithHoles(
  x: number,
  z: number,
  poly: [number, number][],
  holes?: [number, number][][],
): boolean {
  if (!pointInPoly(x, z, poly)) return false;
  if (holes) {
    for (const h of holes) {
      if (pointInPoly(x, z, h)) return false;
    }
  }
  return true;
}
