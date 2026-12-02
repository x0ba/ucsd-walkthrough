import type { CampusLandmarks, CampusZone } from '../world/types';
import type { BuildingSystem } from '../world/buildings';

export function yawToward(sx: number, sz: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - sx), -(tz - sz));
}

export function findOpenSpot(
  x: number,
  z: number,
  buildings?: BuildingSystem,
): [number, number] {
  if (!buildings || !buildings.isInsideAnyBuilding(x, z, 1.5)) return [x, z];
  for (let r = 4; r <= 36; r += 4) {
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      const cx = x + Math.cos(ang) * r;
      const cz = z + Math.sin(ang) * r;
      if (!buildings.isInsideAnyBuilding(cx, cz, 1.5)) return [cx, cz];
    }
  }
  return [x, z];
}

export function createCampusZones(
  lm: CampusLandmarks,
  buildings?: BuildingSystem,
): CampusZone[] {
  const mkZone = (
    id: string,
    name: string,
    subtitle: string,
    x: number,
    z: number,
    radius: number,
    rawSpawnX: number,
    rawSpawnZ: number,
    lookX: number,
    lookZ: number,
  ): CampusZone => {
    const [spawnX, spawnZ] = findOpenSpot(rawSpawnX, rawSpawnZ, buildings);
    return {
      id,
      name,
      subtitle,
      x,
      z,
      radius,
      spawnX,
      spawnZ,
      yaw: yawToward(spawnX, spawnZ, lookX, lookZ),
    };
  };

  const c = lm.colleges || {};
  const revelle = c.revelle || [-324, 721];
  const muir = c.muir || [-341, 363];
  const marshall = c.marshall || [-290, -42];
  const warren = c.warren || [403, -142];
  const erc = c.erc || [-368, -405];
  const sixth = c.sixth || [-399, 46];
  const seventh = c.seventh || [-434, -792];
  const eighth = c.eighth || [-296, 1083];
  const gliderport = c.gliderport || [-1139, -983];

  const [gx, gz] = lm.geisel || [0, 0];
  const lwMid = lm.libraryWalkPts?.length
    ? lm.libraryWalkPts[Math.min(1, lm.libraryWalkPts.length - 1)]
    : [3, 220];

  return [
    mkZone('geisel', 'Geisel Library', 'William Pereira, 1970', gx, gz, 52, gx + 2, gz + 60, gx, gz),
    mkZone('library-walk', 'Library Walk', 'Campus pedestrian spine', lwMid[0], lwMid[1], 55, 2.4, 140, gx, gz),
    mkZone(
      'price-center',
      'Price Center',
      'Student union & plaza',
      lm.priceCenter[0],
      lm.priceCenter[1],
      68,
      lm.priceFountain[0] + 18,
      lm.priceFountain[1] - 18,
      lm.priceCenter[0],
      lm.priceCenter[1],
    ),
    mkZone(
      'sun-god',
      'Sun God Lawn',
      'Muir & Revelle crossroads',
      lm.sunGod[0],
      lm.sunGod[1],
      75,
      lm.sunGod[0] + 20,
      lm.sunGod[1] + 18,
      lm.sunGod[0],
      lm.sunGod[1],
    ),
    mkZone(
      'warren-mall',
      'Warren Mall',
      'Jacobs Hall & Bear Courtyard',
      (lm.fallenStar[0] + lm.bear[0]) * 0.5,
      (lm.fallenStar[1] + lm.bear[1]) * 0.5,
      95,
      lm.fallenStar[0] - 42,
      lm.fallenStar[1] + 38,
      lm.fallenStar[0],
      lm.fallenStar[1],
    ),
    mkZone(
      'sixth-college',
      'Sixth College',
      'North Torrey Pines Living & Learning',
      sixth[0],
      sixth[1],
      115,
      sixth[0] + 38,
      sixth[1] + 24,
      sixth[0],
      sixth[1],
    ),
    mkZone(
      'muir-college',
      'John Muir College',
      'Brutalist concrete & coastal breeze',
      muir[0],
      muir[1],
      115,
      muir[0] + 42,
      muir[1] + 18,
      muir[0],
      muir[1],
    ),
    mkZone(
      'marshall-college',
      'Thurgood Marshall College',
      'Ridge Walk & OceanView Terrace',
      marshall[0],
      marshall[1],
      115,
      marshall[0] + 28,
      marshall[1] + 24,
      marshall[0],
      marshall[1],
    ),
    mkZone(
      'revelle-college',
      'Revelle Plaza',
      'Founding college, 1964',
      revelle[0],
      revelle[1],
      125,
      (lm.revelleFountain?.[0] ?? -299.1) + 18,
      (lm.revelleFountain?.[1] ?? 716.4) + 18,
      lm.revelleFountain?.[0] ?? -299.1,
      lm.revelleFountain?.[1] ?? 716.4,
    ),
    mkZone(
      'eighth-college',
      'Eighth College',
      'Theatre District & South Ridge',
      eighth[0],
      eighth[1],
      125,
      eighth[0] - 25,
      eighth[1] - 35,
      eighth[0],
      eighth[1],
    ),
    mkZone(
      'warren-college',
      'Earl Warren College',
      'Engineering & Canyon Vista',
      warren[0],
      warren[1],
      120,
      warren[0] - 32,
      warren[1] + 28,
      warren[0],
      warren[1],
    ),
    mkZone(
      'erc',
      'Eleanor Roosevelt College',
      'Mesa housing & ocean overlooks',
      erc[0],
      erc[1],
      130,
      erc[0] + 36,
      erc[1] + 28,
      erc[0],
      erc[1],
    ),
    mkZone(
      'seventh-college',
      'Seventh College',
      'North Campus towers & bluffs',
      seventh[0],
      seventh[1],
      130,
      seventh[0] + 38,
      seventh[1] + 30,
      seventh[0],
      seventh[1],
    ),
    mkZone(
      'rimac',
      'RIMAC Arena & Field',
      'Triton athletics & north ridge',
      lm.rimacArena[0],
      lm.rimacArena[1],
      120,
      lm.rimacArena[0] + 45,
      lm.rimacArena[1] + 55,
      lm.rimacArena[0],
      lm.rimacArena[1],
    ),
    mkZone(
      'eucalyptus-grove',
      'Eucalyptus Grove',
      'Shaded trails north of Geisel',
      -75,
      -145,
      90,
      -65,
      -130,
      0,
      0,
    ),
    mkZone(
      'trolley',
      'Central Campus Trolley & Epstein',
      'Blue Line & Epstein Amphitheater',
      (lm.trolleyStation[0] + lm.epstein[0]) * 0.5,
      (lm.trolleyStation[1] + lm.epstein[1]) * 0.5,
      110,
      lm.epstein[0] + 32,
      lm.epstein[1] + 36,
      lm.trolleyStation[0],
      lm.trolleyStation[1],
    ),
    mkZone(
      'salk-institute',
      'Salk Institute',
      'Louis Kahn travertine plaza & River of Life',
      lm.salkPlaza?.[0] ?? -809.5,
      lm.salkPlaza?.[1] ?? -660.7,
      115,
      -762,
      -660.7,
      -874,
      -660.7,
    ),
    mkZone(
      'triton-track',
      'Triton Track & Field',
      'Grandstands & Olympic track oval',
      lm.tritonTrack?.[0] ?? -187.8,
      lm.tritonTrack?.[1] ?? -966.3,
      125,
      -132,
      -966.3,
      lm.tritonTrack?.[0] ?? -187.8,
      lm.tritonTrack?.[1] ?? -966.3,
    ),
    mkZone(
      'gliderport',
      'Torrey Pines Gliderport',
      'Coastal bluffs & Pacific horizon',
      gliderport[0],
      gliderport[1],
      160,
      gliderport[0] + 40,
      gliderport[1] + 40,
      gliderport[0] - 250,
      gliderport[1],
    ),
  ];
}

export class AreaTracker {
  private zones: CampusZone[];
  private currentZoneId = '';

  constructor(zones: CampusZone[]) {
    this.zones = zones;
  }

  update(x: number, z: number): CampusZone | null {
    let best: CampusZone | null = null;
    let bestScore = Infinity;

    for (const zItem of this.zones) {
      const d = Math.hypot(x - zItem.x, z - zItem.z);
      if (d <= zItem.radius) {
        const norm = d / zItem.radius;
        if (norm < bestScore) {
          bestScore = norm;
          best = zItem;
        }
      }
    }

    if (best && best.id !== this.currentZoneId) {
      this.currentZoneId = best.id;
      return best;
    }
    if (!best) {
      this.currentZoneId = '';
    }
    return null;
  }
}
