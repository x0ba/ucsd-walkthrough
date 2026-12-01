import * as THREE from 'three';
import type { CameraPerspective } from '../world/types';
import type { TerrainSystem } from '../world/terrain';
import type { PlayerController } from './controller';

interface FlyoverStop {
  label: string;
  camPos: THREE.Vector3;
  lookAt: THREE.Vector3;
}

export class CameraSystem {
  perspective: CameraPerspective = 'third';
  pitch = 0.2;
  distance = 6.2;

  private smoothPos = new THREE.Vector3(36, 22, 92);
  private smoothLook = new THREE.Vector3(0, 20, 0);
  private flyoverElapsed = 0;
  private lastStopIndex = -1;

  private readonly flyoverStops: FlyoverStop[] = [
    {
      label: 'Geisel Library & Library Walk',
      camPos: new THREE.Vector3(36, 22, 92),
      lookAt: new THREE.Vector3(0, 20, 0),
    },
    {
      label: 'Sun God Lawn & Muir / Sixth Skyline',
      camPos: new THREE.Vector3(-158, 24, 318),
      lookAt: new THREE.Vector3(-201, 19, 281),
    },
    {
      label: 'Fallen Star atop Jacobs Hall',
      camPos: new THREE.Vector3(168, 40, 12),
      lookAt: new THREE.Vector3(210, 26, -32),
    },
    {
      label: 'Torrey Pines Bluffs & Pacific Horizon',
      camPos: new THREE.Vector3(-480, 95, -220),
      lookAt: new THREE.Vector3(-1150, 18, -600),
    },
  ];

  snapToGame(player: PlayerController, terrain: TerrainSystem): void {
    const desired = this.computeThirdPersonPos(player, terrain);
    this.smoothPos.copy(desired);
    this.smoothLook.set(player.position.x, player.position.y + 1.5, player.position.z);
  }

  snapToCustomizer(player: PlayerController, orbitYaw: number): void {
    const center = new THREE.Vector3(player.position.x, player.position.y + 1.05, player.position.z);
    this.smoothPos.set(
      center.x - Math.sin(orbitYaw) * 3.1,
      center.y + 0.45,
      center.z - Math.cos(orbitYaw) * 3.1,
    );
    this.smoothLook.copy(center);
  }

  private computeThirdPersonPos(player: PlayerController, terrain: TerrainSystem): THREE.Vector3 {
    const fwdX = -Math.sin(player.cameraYaw);
    const fwdZ = -Math.cos(player.cameraYaw);
    const horiz = Math.cos(this.pitch) * this.distance;
    const vert = Math.sin(this.pitch) * this.distance;

    const cx = player.position.x - fwdX * horiz;
    const cz = player.position.z - fwdZ * horiz;
    const minGround = terrain.getSurfaceHeight(cx, cz) + 0.9;
    const cy = Math.max(minGround, player.position.y + 1.6 + vert);
    return new THREE.Vector3(cx, cy, cz);
  }

  updateTitleFlyover(
    dt: number,
    camera: THREE.PerspectiveCamera,
    onStopChange: (label: string) => void,
  ): void {
    this.flyoverElapsed += dt;
    const segDur = 8.5;
    const total = this.flyoverStops.length * segDur;
    const tTotal = this.flyoverElapsed % total;
    const idx = Math.floor(tTotal / segDur);
    const frac = (tTotal % segDur) / segDur;

    if (idx !== this.lastStopIndex) {
      this.lastStopIndex = idx;
      onStopChange(this.flyoverStops[idx].label);
    }

    const stop = this.flyoverStops[idx];
    const orbit = (frac - 0.5) * 0.24;
    const rel = stop.camPos.clone().sub(stop.lookAt);
    rel.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbit);

    const desiredPos = stop.lookAt.clone().add(rel);
    this.smoothPos.lerp(desiredPos, 1 - Math.exp(-3.2 * dt));
    this.smoothLook.lerp(stop.lookAt, 1 - Math.exp(-3.2 * dt));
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
    const camPos = new THREE.Vector3(
      center.x - Math.sin(orbitYaw) * 3.1,
      center.y + 0.45,
      center.z - Math.cos(orbitYaw) * 3.1,
    );
    this.smoothPos.lerp(camPos, 1 - Math.exp(-9 * dt));
    this.smoothLook.lerp(center, 1 - Math.exp(-9 * dt));
    camera.position.copy(this.smoothPos);
    camera.lookAt(this.smoothLook);
  }

  updateInGame(
    dt: number,
    camera: THREE.PerspectiveCamera,
    player: PlayerController,
    terrain: TerrainSystem,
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

    const desiredPos = this.computeThirdPersonPos(player, terrain);
    const desiredLook = new THREE.Vector3(
      player.position.x,
      player.position.y + 1.5,
      player.position.z,
    );

    const k = 1 - Math.exp(-14 * dt);
    this.smoothPos.lerp(desiredPos, k);
    this.smoothLook.lerp(desiredLook, k);
    camera.position.copy(this.smoothPos);
    camera.lookAt(this.smoothLook);
  }
}
