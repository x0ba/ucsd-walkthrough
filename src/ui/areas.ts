import type { CampusLandmarks, CampusZone } from '../world/types';

export function yawToward(sx: number, sz: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - sx), -(tz - sz));
}

export function createCampusZones(lm: CampusLandmarks): CampusZone[] {
  const pricePlazaEntry = { x: 50, z: 151 };
  return [
    {
      id: 'geisel',
      name: 'Geisel Library',
      subtitle: 'William Pereira, 1970',
      x: 0,
      z: 0,
      radius: 52,
      spawnX: 0,
      spawnZ: 60,
      yaw: yawToward(0, 60, 0, 0),
    },
    {
      id: 'library-walk',
      name: 'Library Walk',
      subtitle: 'Campus pedestrian spine',
      x: 0,
      z: 230,
      radius: 48,
      spawnX: 0,
      spawnZ: 155,
      yaw: yawToward(0, 155, 0, 0),
    },
    {
      id: 'price-center',
      name: 'Price Center',
      subtitle: 'Student union & plaza',
      x: lm.priceCenter[0],
      z: lm.priceCenter[1],
      radius: 65,
      spawnX: pricePlazaEntry.x,
      spawnZ: pricePlazaEntry.z,
      yaw: yawToward(pricePlazaEntry.x, pricePlazaEntry.z, lm.priceCenter[0], lm.priceCenter[1]),
    },
    {
      id: 'sun-god',
      name: 'Sun God Lawn',
      subtitle: 'Muir & Revelle crossroads',
      x: lm.sunGod[0],
      z: lm.sunGod[1],
      radius: 75,
      spawnX: lm.sunGod[0] + 20,
      spawnZ: lm.sunGod[1] + 18,
      yaw: yawToward(lm.sunGod[0] + 20, lm.sunGod[1] + 18, lm.sunGod[0], lm.sunGod[1]),
    },
    {
      id: 'warren-mall',
      name: 'Warren Mall',
      subtitle: 'Jacobs Hall & Bear Courtyard',
      x: (lm.fallenStar[0] + lm.bear[0]) * 0.5,
      z: (lm.fallenStar[1] + lm.bear[1]) * 0.5,
      radius: 95,
      spawnX: lm.fallenStar[0] - 42,
      spawnZ: lm.fallenStar[1] + 38,
      yaw: yawToward(lm.fallenStar[0] - 42, lm.fallenStar[1] + 38, lm.fallenStar[0], lm.fallenStar[1]),
    },
    {
      id: 'sixth-college',
      name: 'Sixth College',
      subtitle: 'North Torrey Pines Living & Learning',
      x: -365,
      z: 205,
      radius: 105,
      spawnX: -345,
      spawnZ: 215,
      yaw: yawToward(-345, 215, -395, 200),
    },
    {
      id: 'muir-college',
      name: 'John Muir College',
      subtitle: 'Brutalist concrete & coastal breeze',
      x: -355,
      z: 35,
      radius: 105,
      spawnX: -330,
      spawnZ: 45,
      yaw: yawToward(-330, 45, -380, 20),
    },
    {
      id: 'marshall-college',
      name: 'Thurgood Marshall College',
      subtitle: 'Ridge Walk & OceanView Terrace',
      x: -345,
      z: -210,
      radius: 110,
      spawnX: -325,
      spawnZ: -195,
      yaw: yawToward(-325, -195, -370, -220),
    },
    {
      id: 'revelle-college',
      name: 'Revelle Plaza',
      subtitle: 'Founding college, 1964',
      x: -290,
      z: 580,
      radius: 130,
      spawnX: -275,
      spawnZ: 565,
      yaw: yawToward(-275, 565, -310, 600),
    },
    {
      id: 'erc',
      name: 'Eleanor Roosevelt College',
      subtitle: 'Mesa housing & ocean overlooks',
      x: -390,
      z: -495,
      radius: 130,
      spawnX: -365,
      spawnZ: -475,
      yaw: yawToward(-365, -475, -420, -510),
    },
    {
      id: 'seventh-college',
      name: 'Seventh College',
      subtitle: 'North Campus towers & bluffs',
      x: -375,
      z: -740,
      radius: 130,
      spawnX: -350,
      spawnZ: -715,
      yaw: yawToward(-350, -715, -405, -750),
    },
    {
      id: 'rimac',
      name: 'RIMAC Arena & Field',
      subtitle: 'Triton athletics & north ridge',
      x: lm.rimacArena[0],
      z: lm.rimacArena[1],
      radius: 120,
      spawnX: lm.rimacArena[0] + 45,
      spawnZ: lm.rimacArena[1] + 55,
      yaw: yawToward(lm.rimacArena[0] + 45, lm.rimacArena[1] + 55, lm.rimacArena[0], lm.rimacArena[1]),
    },
    {
      id: 'eucalyptus-grove',
      name: 'Eucalyptus Grove',
      subtitle: 'Shaded trails north of Geisel',
      x: -75,
      z: -145,
      radius: 90,
      spawnX: -65,
      spawnZ: -130,
      yaw: yawToward(-65, -130, 0, 0),
    },
    {
      id: 'trolley',
      name: 'Central Campus Trolley',
      subtitle: 'UC San Diego Blue Line',
      x: lm.trolleyStation[0] - 85,
      z: lm.trolleyStation[1],
      radius: 90,
      spawnX: lm.trolleyStation[0] - 28,
      spawnZ: lm.trolleyStation[1] + 18,
      yaw: yawToward(lm.trolleyStation[0] - 28, lm.trolleyStation[1] + 18, lm.trolleyStation[0], lm.trolleyStation[1]),
    },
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
