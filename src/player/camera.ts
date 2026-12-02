import * as THREE from 'three';
import type { CameraPerspective } from '../world/types';
import type { TerrainSystem } from '../world/terrain';
import type { BuildingSystem } from '../world/buildings';
import type { PlayerController } from './controller';

interface FlyoverStop {
  label: string;
  subtitle: string;
  camPos: THREE.Vector3;
  lookAt: THREE.Vector3;
}

export class CameraSystem {
  perspective: CameraPerspective = 'third';
  pitch = 0.04;
  distance = 6.0;

  private smoothPos = new THREE.Vector3(24, 26, 98);
  private smoothLook = new THREE.Vector3(0, 18, 0);
  private flyoverElapsed = 0;
  private lastStopIndex = -1;

  private readonly flyoverStops: FlyoverStop[] = [
    {
      label: 'Geisel Library',
      subtitle: 'William Pereira, 1970',
      camPos: new THREE.Vector3(24, 26, 98),
      lookAt: new THREE.Vector3(0, 18, 0),
    },
    {
      label: 'Sun God Lawn',
      subtitle: 'Niki de Saint Phalle, 1983',
      camPos: new THREE.Vector3(-162, 24, 316),
      lookAt: new THREE.Vector3(-201, 17, 281),
    },
    {
      label: 'Fallen Star',
      subtitle: 'Do Ho Suh atop Jacobs Hall',
      camPos: new THREE.Vector3(168, 34, 14),
      lookAt: new THREE.Vector3(209, 24, -31),
    },
    {
      label: 'Price Center Plaza',
      subtitle: 'Library Walk & Student Union',
      camPos: new THREE.Vector3(-12, 24, 212),
      lookAt: new THREE.Vector3(48, 10, 154),
    },
    {
      label: 'Central Campus Trolley',
      subtitle: 'Blue Line Viaduct & Epstein Amphitheater',
      camPos: new THREE.Vector3(448, 34, 275),
      lookAt: new THREE.Vector3(518, 14, 248),
    },
    {
      label: 'Torrey Pines Bluffs',
      subtitle: 'La Jolla Pacific Horizon',
      camPos: new THREE.Vector3(-560, 92, -320),
      lookAt: new THREE.Vector3(-1240, 16, -680),
    },
  ];

  snapToGame(player: PlayerController, terrain: TerrainSystem, buildings?: BuildingSystem): void {
    const desired = this.computeThirdPersonPos(player, terrain, buildings);
    this.smoothPos.copy(desired);
    this.smoothLook.set(player.position.x, player.position.y + 1.48, player.position.z);
  }

  snapToCustomizer(player: PlayerController, orbitYaw: number): void {
    const center = new THREE.Vector3(player.position.x, player.position.y + 1.05, player.position.z);
    const rightOffset = 0.48;
    this.smoothPos.set(
      center.x + Math.sin(orbitYaw) * 2.9 + Math.cos(orbitYaw) * rightOffset,
      center.y + 0.28,
      center.z + Math.cos(orbitYaw) * 2.9 - Math.sin(orbitYaw) * rightOffset,
    );
    this.smoothLook.set(
      center.x + Math.cos(orbitYaw) * rightOffset,
      center.y + 0.06,
      center.z - Math.sin(orbitYaw) * rightOffset,
    );
  }

  private computeThirdPersonPos(
    player: PlayerController,
    terrain: TerrainSystem,
    buildings?: BuildingSystem,
  ): THREE.Vector3 {
    const fwdX = -Math.sin(player.cameraYaw);
    const fwdZ = -Math.cos(player.cameraYaw);
    const horiz = Math.cos(this.pitch) * this.distance;
    const vert = Math.sin(this.pitch) * this.distance;

    const cx = player.position.x - fwdX * horiz;
    const cz = player.position.z - fwdZ * horiz;
    let minGround = terrain.getSurfaceHeight(cx, cz, player.position.y) + 0.9;
    if (buildings) {
      const camRoof = buildings.getRoofHeight(cx, cz, player.position.y + 1.8, 0.5, 0.25);
      if (camRoof !== null) minGround = Math.max(minGround, camRoof + 0.65);
    }
    const cy = Math.max(minGround, player.position.y + 1.62 + vert);
    return new THREE.Vector3(cx, cy, cz);
  }

  updateTitleFlyover(
    dt: number,
    camera: THREE.PerspectiveCamera,
    onStopChange: (label: string, subtitle?: string) => void,
  ): void {
    this.flyoverElapsed = Math.max(0, this.flyoverElapsed + Math.max(0, dt));
    const segDur = 10.0;
    const total = this.flyoverStops.length * segDur;
    const tTotal = ((this.flyoverElapsed % total) + total) % total;
    const idx = Math.max(0, Math.min(this.flyoverStops.length - 1, Math.floor(tTotal / segDur)));
    const frac = (tTotal % segDur) / segDur;

    if (idx !== this.lastStopIndex) {
      this.lastStopIndex = idx;
      onStopChange(this.flyoverStops[idx].label, this.flyoverStops[idx].subtitle);
    }

    const stop = this.flyoverStops[idx];
    const orbit = (frac - 0.5) * 0.28;
    const rel = stop.camPos.clone().sub(stop.lookAt);
    rel.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbit);

    const desiredPos = stop.lookAt.clone().add(rel);
    this.smoothPos.lerp(desiredPos, 1 - Math.exp(-2.4 * dt));
    this.smoothLook.lerp(stop.lookAt, 1 - Math.exp(-2.4 * dt));
    camera.position.copy(this.smoothPos);
    camera.lookAt(this.smoothLook);
  }

  updateCustomizer(
    dt: number,
    camera: THREE.PerspectiveCamera,
    player: PlayerController,
    orbitYaw: number,
  ): void {
    const center = new THREE.Vector3(player.position.x, player.position.y + 1.05, player.position.z);
    const rightOffset = 0.48;
    const camPos = new THREE.Vector3(
      center.x + Math.sin(orbitYaw) * 2.9 + Math.cos(orbitYaw) * rightOffset,
      center.y + 0.28,
      center.z + Math.cos(orbitYaw) * 2.9 - Math.sin(orbitYaw) * rightOffset,
    );
    const lookTarget = new THREE.Vector3(
      center.x + Math.cos(orbitYaw) * rightOffset,
      center.y + 0.06,
      center.z - Math.sin(orbitYaw) * rightOffset,
    );
    this.smoothPos.lerp(camPos, 1 - Math.exp(-9 * dt));
    this.smoothLook.lerp(lookTarget, 1 - Math.exp(-9 * dt));
    camera.position.copy(this.smoothPos);
    camera.lookAt(this.smoothLook);
  }

  updateInGame(
    dt: number,
    camera: THREE.PerspectiveCamera,
    player: PlayerController,
    terrain: TerrainSystem,
    buildings?: BuildingSystem,
  ): void {
    if (this.perspective === 'first') {
      const eyeY = player.position.y + (player.mode === 'scooter' ? 1.72 : 1.56);
      camera.position.set(player.position.x, eyeY, player.position.z);
      const fwdX = -Math.sin(player.cameraYaw) * Math.cos(this.pitch);
      const fwdY = -Math.sin(this.pitch);
      const fwdZ = -Math.cos(player.cameraYaw) * Math.cos(this.pitch);
      camera.lookAt(
        player.position.x + fwdX * 10,
        eyeY + fwdY * 10,
        player.position.z + fwdZ * 10,
      );
      return;
    }

    const desiredPos = this.computeThirdPersonPos(player, terrain, buildings);
    const desiredLook = new THREE.Vector3(
      player.position.x,
      player.position.y + 1.48,
      player.position.z,
    );

    const k = 1 - Math.exp(-14 * dt);
    this.smoothPos.lerp(desiredPos, k);
    this.smoothLook.lerp(desiredLook, k);
    camera.position.copy(this.smoothPos);
    camera.lookAt(this.smoothLook);
  }
}
