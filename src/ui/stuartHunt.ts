import * as THREE from 'three';
import type { CampusLandmarks, StuartPiece } from '../world/types';
import type { TerrainSystem } from '../world/terrain';
import type { BuildingSystem } from '../world/buildings';
import { findOpenSpot, yawToward } from './areas';

const STORAGE_KEY = 'ucsd.stuart.found.v1';

export class StuartHuntSystem {
  readonly group = new THREE.Group();
  readonly pieces: StuartPiece[];
  readonly found = new Set<string>();

  private rings = new Map<string, THREE.Mesh>();
  private bursts: { mesh: THREE.Mesh; age: number }[] = [];

  constructor(
    lm: CampusLandmarks,
    terrain: TerrainSystem,
    snakePath?: [number, number][],
    buildings?: BuildingSystem,
  ) {
    const snakePt =
      snakePath && snakePath.length >= 2
        ? snakePath[Math.floor(snakePath.length * 0.45)]
        : ([64, 8] as [number, number]);
    const snakeNext =
      snakePath && snakePath.length >= 2
        ? snakePath[Math.min(snakePath.length - 1, Math.floor(snakePath.length * 0.45) + 1)]
        : ([74, 4] as [number, number]);

    const mkPiece = (
      id: string,
      name: string,
      artist: string,
      year: string,
      note: string,
      x: number,
      z: number,
      discoverRadius: number,
      rawSpawnX: number,
      rawSpawnZ: number,
      lookX = x,
      lookZ = z,
    ): StuartPiece => {
      const [spawnX, spawnZ] = findOpenSpot(rawSpawnX, rawSpawnZ, buildings);
      return {
        id,
        name,
        artist,
        year,
        note,
        x,
        z,
        discoverRadius,
        spawnX,
        spawnZ,
        yaw: yawToward(spawnX, spawnZ, lookX, lookZ),
      };
    };

    this.pieces = [
      mkPiece(
        'sun-god',
        'Sun God',
        'Niki de Saint Phalle',
        '1983',
        'First piece commissioned for the Stuart Collection; beloved campus mascot.',
        lm.sunGod[0],
        lm.sunGod[1],
        20,
        lm.sunGod[0] + 18,
        lm.sunGod[1] + 18,
      ),
      mkPiece(
        'fallen-star',
        'Fallen Star',
        'Do Ho Suh',
        '2012',
        'A tilted powder-blue home cantilevered off the 7th floor of Jacobs Hall.',
        lm.fallenStar[0],
        lm.fallenStar[1],
        42,
        lm.fallenStar[0] - 34,
        lm.fallenStar[1] + 32,
      ),
      mkPiece(
        'bear',
        'Bear',
        'Tim Hawkinson',
        '2005',
        'Eight granite boulders stacked 23 feet tall in Warren Engineering Courtyard.',
        lm.bear[0],
        lm.bear[1],
        22,
        lm.bear[0] - 20,
        lm.bear[1] + 18,
      ),
      mkPiece(
        'snake-path',
        'Snake Path',
        'Alexis Smith',
        '1992',
        'A 560-foot hexagonal slate mosaic serpent winding from Geisel toward Warren.',
        snakePt[0],
        snakePt[1],
        22,
        snakePt[0] - 12,
        snakePt[1] + 12,
        snakeNext[0],
        snakeNext[1],
      ),
      mkPiece(
        'silent-tree',
        'Silent Tree',
        'Terry Allen',
        '1986',
        'A silver-lead encased eucalyptus standing quietly beside Library Walk.',
        lm.silentTree[0],
        lm.silentTree[1],
        15,
        lm.silentTree[0] - 10,
        lm.silentTree[1] + 12,
      ),
      mkPiece(
        'violet-v',
        'Two Running Violet V Forms',
        'Robert Irwin',
        '1983',
        'Translucent violet mesh planes floating inside the Eucalyptus Grove.',
        lm.violetV[0],
        lm.violetV[1],
        22,
        lm.violetV[0] - 18,
        lm.violetV[1] + 18,
      ),
      mkPiece(
        'geisel-memorial',
        'Theodor Seuss Geisel Memorial',
        'Lark Grey Dimond-Cates',
        '2004',
        'Bronze monument honoring Dr. Seuss and The Cat in the Hat outside Geisel.',
        lm.geiselMemorial[0],
        lm.geiselMemorial[1],
        14,
        lm.geiselMemorial[0] - 9,
        lm.geiselMemorial[1] + 10,
      ),
      mkPiece(
        'vices-virtues',
        'Vices and Virtues',
        'Bruce Nauman',
        '1988',
        'Neon frieze alternating the seven virtues and vices atop Powell Structural Lab.',
        247,
        49,
        34,
        204,
        46,
      ),
      mkPiece(
        'la-jolla-project',
        'La Jolla Project',
        'Richard Fleischner',
        '1984',
        'Pink and gray granite architectural portals and columns on the Revelle-Muir lawn.',
        -356,
        565,
        22,
        -338,
        552,
      ),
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

    const ringGeo = new THREE.TorusGeometry(1.75, 0.055, 8, 28);
    ringGeo.rotateX(Math.PI / 2);

    for (const p of this.pieces) {
      if (this.found.has(p.id)) continue;
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffcd00',
        transparent: true,
        opacity: 0.52,
      });
      const ring = new THREE.Mesh(ringGeo, mat);
      const y = terrain.getGroundHeight(p.x, p.z) + 0.18;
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
              new THREE.TorusGeometry(1.75, 0.08, 8, 28),
              new THREE.MeshBasicMaterial({ color: '#ffe57f', transparent: true, opacity: 0.88 }),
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
      const t = b.age / 0.9;
      if (t >= 1) {
        this.group.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
      } else {
        const s = 1 + t * 1.1;
        b.mesh.scale.set(s, s, s);
        b.mesh.position.y += dt * 1.2;
        (b.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
      }
    }
  }
}
