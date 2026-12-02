import * as THREE from 'three';
import type { EmoteType, MovementMode } from '../world/types';
import type { TerrainSystem } from '../world/terrain';
import type { BuildingSystem } from '../world/buildings';
import type { TritonCharacter } from './character';

export class PlayerController {
  readonly position = new THREE.Vector3(2.4, 0, 114);
  readonly velocity = new THREE.Vector3();
  cameraYaw = 0; // 0 looks North (-Z) straight toward Geisel Library
  characterYaw = 0;
  mode: MovementMode = 'walk';
  grounded = true;
  currentSpeed = 0;
  turnRate = 0;
  activeEmote: EmoteType | null = null;

  private keys = new Set<string>();
  private touchMove = new THREE.Vector2(0, 0);
  private lastCharYaw = 0;
  private emoteTimer = 0;

  constructor(terrain: TerrainSystem) {
    this.position.y = terrain.getSurfaceHeight(this.position.x, this.position.z);
  }

  bindKey(code: string, down: boolean): void {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  clearKeys(): void {
    this.keys.clear();
  }

  setTouchMove(dx: number, dy: number): void {
    this.touchMove.set(dx, dy);
  }

  triggerEmote(emote: EmoteType): void {
    this.activeEmote = emote;
    this.emoteTimer = 2.6;
  }

  jump(): void {
    if (this.mode === 'glide') return;
    if (this.grounded) {
      this.velocity.y = 8.4;
      this.grounded = false;
    }
  }

  teleport(x: number, z: number, yaw: number, terrain: TerrainSystem, buildings?: BuildingSystem): void {
    let tx = THREE.MathUtils.clamp(x, -1520, 1080);
    let tz = THREE.MathUtils.clamp(z, -1080, 1180);
    if (buildings) {
      [tx, tz] = buildings.resolveCollision(tx, terrain.getSurfaceHeight(tx, tz), tz, 0.85);
    }
    const gy = terrain.getSurfaceHeight(tx, tz);
    this.position.set(tx, gy + (this.mode === 'glide' ? 12 : 0.1), tz);
    this.velocity.set(0, 0, 0);
    this.cameraYaw = yaw;
    this.characterYaw = yaw;
    this.grounded = this.mode !== 'glide';
    this.activeEmote = null;
  }

  update(
    dt: number,
    active: boolean,
    terrain: TerrainSystem,
    buildings: BuildingSystem,
    character: TritonCharacter,
  ): void {
    let moveFwd = 0;
    let moveRight = 0;
    let ascend = 0;
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    if (active) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

      moveRight += this.touchMove.x;
      moveFwd -= this.touchMove.y;

      if (this.mode === 'glide') {
        if (this.keys.has('Space') || this.keys.has('KeyE')) ascend += 1;
        if (this.keys.has('ShiftLeft') || this.keys.has('KeyQ')) ascend -= 1;
      } else if (this.keys.has('Space') && this.grounded) {
        this.jump();
      }
    }

    const inputLen = Math.hypot(moveFwd, moveRight);
    if (inputLen > 1) {
      moveFwd /= inputLen;
      moveRight /= inputLen;
    }

    if (inputLen > 0.08 || !this.grounded || this.mode !== 'walk') {
      this.activeEmote = null;
      this.emoteTimer = 0;
    } else if (this.emoteTimer > 0) {
      this.emoteTimer -= dt;
      if (this.emoteTimer <= 0) this.activeEmote = null;
    }

    const fwdX = -Math.sin(this.cameraYaw);
    const fwdZ = -Math.cos(this.cameraYaw);
    const rightX = Math.cos(this.cameraYaw);
    const rightZ = -Math.sin(this.cameraYaw);

    const wishX = fwdX * moveFwd + rightX * moveRight;
    const wishZ = fwdZ * moveFwd + rightZ * moveRight;

    let maxSpeed = 6.2;
    if (this.mode === 'walk' && sprint) maxSpeed = 11.2;
    else if (this.mode === 'scooter') maxSpeed = sprint ? 22.0 : 15.5;
    else if (this.mode === 'glide') maxSpeed = 36.0;

    const accel = this.mode === 'scooter' ? 8.5 : 14.0;
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, wishX * maxSpeed, 1 - Math.exp(-accel * dt));
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, wishZ * maxSpeed, 1 - Math.exp(-accel * dt));

    if (this.mode === 'glide') {
      this.velocity.y = THREE.MathUtils.lerp(this.velocity.y, ascend * 18.0, 1 - Math.exp(-8 * dt));
    } else {
      this.velocity.y -= 22.0 * dt;
    }

    const prevY = this.position.y;
    const wasGrounded = this.grounded;

    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;

    // Keep within UCSD & coastline boundary
    this.position.x = THREE.MathUtils.clamp(this.position.x, -1520, 1080);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -1080, 1180);

    // Prevent ascending through elevated building undersides / cantilevers
    if (this.position.y > prevY) {
      const ceilingY = buildings.getCeilingHeight(
        this.position.x,
        this.position.z,
        prevY,
        this.position.y,
        1.65,
        0.35,
      );
      if (ceilingY !== null && this.position.y + 1.65 > ceilingY) {
        this.position.y = ceilingY - 1.65 - 0.01;
        if (this.velocity.y > 0) this.velocity.y = 0;
      }
    }

    // Building wall sliding collision (pre-vertical at higher of prevY / current y so stepping off roofs works cleanly)
    const [rx, rz] = buildings.resolveCollision(
      this.position.x,
      Math.max(prevY, this.position.y),
      this.position.z,
      0.55,
      0.5,
    );
    this.position.x = rx;
    this.position.z = rz;

    let surfaceY = terrain.getSurfaceHeight(this.position.x, this.position.z, prevY);
    const roofY = buildings.getRoofHeight(this.position.x, this.position.z, prevY, 0.5, 0.22);
    if (roofY !== null && roofY > surfaceY) surfaceY = roofY;

    if (this.position.y <= surfaceY) {
      this.position.y = surfaceY;
      if (this.velocity.y < 0) this.velocity.y = 0;
      this.grounded = true;
    } else if (wasGrounded && this.mode !== 'glide' && this.velocity.y <= 0 && this.position.y - surfaceY <= 0.35) {
      // Hug gentle downhill slopes (e.g. hipped/vault roofs) without detaching into air
      this.position.y = surfaceY;
      this.velocity.y = 0;
      this.grounded = true;
    } else if (this.position.y > surfaceY + 0.25) {
      this.grounded = false;
    }

    // Post-vertical tight wall check so falling onto a lower parapet/wall resolves horizontally
    const [fx, fz] = buildings.resolveCollision(this.position.x, this.position.y, this.position.z, 0.55, 0.15);
    this.position.x = fx;
    this.position.z = fz;

    this.currentSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.currentSpeed > 0.35 && inputLen > 0.05) {
      const targetYaw = Math.atan2(-this.velocity.x, -this.velocity.z);
      let diff = targetYaw - this.characterYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.characterYaw += diff * Math.min(1, dt * 12);
    }

    let tr = (this.characterYaw - this.lastCharYaw) / Math.max(dt, 0.001);
    tr = THREE.MathUtils.clamp(tr, -3, 3);
    this.turnRate = tr;
    this.lastCharYaw = this.characterYaw;

    character.group.position.copy(this.position);
    character.group.rotation.y = this.characterYaw;
    character.update(dt, this.currentSpeed, this.mode, tr, this.grounded, this.activeEmote);
  }
}
