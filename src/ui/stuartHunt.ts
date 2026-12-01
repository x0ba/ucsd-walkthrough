import * as THREE from 'three';
import type { CampusLandmarks, StuartPiece } from '../world/types';
import type { TerrainSystem } from '../world/terrain';
import { yawToward } from './areas';

const STORAGE_KEY = 'ucsd.stuart.found.v1';

export class StuartHuntSystem {
  readonly group = new THREE.Group();
  readonly pieces: StuartPiece[];
  readonly found = new Set<string>();

  private rings = new Map<string, THREE.Mesh>();
  private bursts: { mesh: THREE.Mesh; age: number }[] = [];

  constructor(lm: CampusLandmarks, terrain: TerrainSystem) {
    this.pieces = [
      {
        id: 'sun-god',
        name: 'Sun God',
        artist: 'Niki de Saint Phalle',
        year: '1983',
        note: 'First piece commissioned for the Stuart Collection; beloved campus mascot.',
        x: lm.sunGod[0],
        z: lm.sunGod[1],
        discoverRadius: 20,
        spawnX: lm.sunGod[0] + 18,
        spawnZ: lm.sunGod[1] + 18,
        yaw: yawToward(lm.sunGod[0] + 18, lm.sunGod[1] + 18, lm.sunGod[0], lm.sunGod[1]),
      },
      {
        id: 'fallen-star',
        name: 'Fallen Star',
        artist: 'Do Ho Suh',
        year: '2012',
        note: 'A tilted powder-blue home cantilevered off the 7th floor of Jacobs Hall.',
        x: lm.fallenStar[0],
        z: lm.fallenStar[1],
        discoverRadius: 42,
        spawnX: lm.fallenStar[0] - 34,
        spawnZ: lm.fallenStar[1] + 32,
        yaw: yawToward(lm.fallenStar[0] - 34, lm.fallenStar[1] + 32, lm.fallenStar[0], lm.fallenStar[1]),
      },
      {
        id: 'bear',
        name: 'Bear',
        artist: 'Tim Hawkinson',
        year: '2005',
        note: 'Eight granite boulders stacked 23 feet tall in Warren Engineering Courtyard.',
        x: lm.bear[0],
        z: lm.bear[1],
        discoverRadius: 22,
        spawnX: lm.bear[0] - 20,
        spawnZ: lm.bear[1] + 18,
        yaw: yawToward(lm.bear[0] - 20, lm.bear[1] + 18, lm.bear[0], lm.bear[1]),
      },
      {
        id: 'snake-path',
        name: 'Snake Path',
        artist: 'Alexis Smith',
        year: '1992',
        note: 'A 560-foot hexagonal slate mosaic serpent winding from Geisel toward Warren.',
        x: 56,
        z: 10,
        discoverRadius: 22,
        spawnX: 40,
        spawnZ: 18,
        yaw: yawToward(40, 18, 65, 6),
      },
      {
        id: 'silent-tree',
        name: 'Silent Tree',
        artist: 'Terry Allen',
        year: '1986',
        note: 'A silver-lead encased eucalyptus standing quietly beside Library Walk.',
        x: lm.silentTree[0],
        z: lm.silentTree[1],
        discoverRadius: 15,
        spawnX: lm.silentTree[0] - 10,
        spawnZ: lm.silentTree[1] + 12,
        yaw: yawToward(lm.silentTree[0] - 10, lm.silentTree[1] + 12, lm.silentTree[0], lm.silentTree[1]),
      },
      {
        id: 'violet-v',
        name: 'Two Running Violet V Forms',
        artist: 'Robert Irwin',
        year: '1983',
        note: 'Translucent violet mesh planes floating inside the Eucalyptus Grove.',
        x: lm.violetV[0],
        z: lm.violetV[1],
        discoverRadius: 22,
        spawnX: lm.violetV[0] - 18,
        spawnZ: lm.violetV[1] + 18,
        yaw: yawToward(lm.violetV[0] - 18, lm.violetV[1] + 18, lm.violetV[0], lm.violetV[1]),
      },
      {
        id: 'geisel-memorial',
        name: 'Theodor Seuss Geisel Memorial',
        artist: 'Lark Grey Dimond-Cates',
        year: '2004',
        note: 'Bronze monument honoring Dr. Seuss and The Cat in the Hat outside Geisel.',
        x: lm.geiselMemorial[0],
        z: lm.geiselMemorial[1],
        discoverRadius: 14,
        spawnX: lm.geiselMemorial[0] - 9,
        spawnZ: lm.geiselMemorial[1] + 10,
        yaw: yawToward(lm.geiselMemorial[0] - 9, lm.geiselMemorial[1] + 10, lm.geiselMemorial[0], lm.geiselMemorial[1]),
      },
    ];

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const arr = JSON.parse(saved);
        if (Array.isArray(arr)) {
          for (const id of arr) this.found.add(String(id));
        }
      }
    } catch {
      // ignore storage errors
    }

    const ringGeo = new THREE.TorusGeometry(3.4, 0.14, 8, 32);
    ringGeo.rotateX(Math.PI / 2);

    for (const p of this.pieces) {
      if (this.found.has(p.id)) continue;
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffcd00',
        transparent: true,
        opacity: 0.72,
      });
      const ring = new THREE.Mesh(ringGeo, mat);
      const y = terrain.getGroundHeight(p.x, p.z) + 0.55;
      ring.position.set(p.x, y, p.z);
      this.group.add(ring);
      this.rings.set(p.id, ring);
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...this.found]));
    } catch {
      // ignore storage errors
    }
  }

  update(dt: number, timeSec: number, playerPos: THREE.Vector3, onDiscover: (piece: StuartPiece) => void): void {
    for (const p of this.pieces) {
      const ring = this.rings.get(p.id);
      if (ring) {
        ring.rotation.y = timeSec * 0.9;
        const pulse = 1 + Math.sin(timeSec * 3.2) * 0.08;
        ring.scale.set(pulse, 1, pulse);
      }

      if (!this.found.has(p.id)) {
        const d = Math.hypot(playerPos.x - p.x, playerPos.z - p.z);
        if (d <= p.discoverRadius) {
          this.found.add(p.id);
          this.save();
          if (ring) {
            this.group.remove(ring);
            this.rings.delete(p.id);
            const burst = new THREE.Mesh(
              new THREE.TorusGeometry(3.4, 0.25, 8, 32),
              new THREE.MeshBasicMaterial({ color: '#ffe57f', transparent: true, opacity: 0.95 }),
            );
            burst.rotation.x = Math.PI / 2;
            burst.position.copy(ring.position);
            this.group.add(burst);
            this.bursts.push({ mesh: burst, age: 0 });
          }
          onDiscover(p);
        }
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      const t = b.age / 1.1;
      if (t >= 1) {
        this.group.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
      } else {
        const s = 1 + t * 3.2;
        b.mesh.scale.set(s, s, s);
        b.mesh.position.y += dt * 4.2;
        (b.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
      }
    }
  }
}
