import * as THREE from 'three';
import { DEFAULT_AVATAR, TritonCharacter } from '../player/character';
import type { AvatarConfig, EmoteType, MovementMode } from '../world/types';
import type { PlayerProfile, PlayerStatePacket, RemotePlayerSnapshot } from './types';

interface RemotePeerVisual {
  id: string;
  name: string;
  zone: string;
  avatar: AvatarConfig;
  character: TritonCharacter;
  pos: THREE.Vector3;
  targetPos: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  speed: number;
  mode: MovementMode;
  grounded: boolean;
  turnRate: number;
  emote: EmoteType | null;
  nameSprite: THREE.Sprite;
  bubbleSprite: THREE.Sprite | null;
  bubbleTimer: number;
}

function makePillSprite(text: string, isBubble: boolean): {
  sprite: THREE.Sprite;
  aspect: number;
} {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = isBubble ? '500 22px Inter, sans-serif' : '600 24px Inter, sans-serif';
  ctx.font = font;
  const display = text.slice(0, isBubble ? 42 : 20);
  const textW = Math.ceil(ctx.measureText(display).width);

  canvas.width = Math.max(128, Math.min(540, textW + 44));
  canvas.height = isBubble ? 58 : 52;

  const w = canvas.width;
  const h = canvas.height;
  const r = h * 0.45;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = isBubble ? 'rgba(255, 255, 255, 0.94)' : 'rgba(9, 19, 34, 0.82)';
  ctx.beginPath();
  ctx.roundRect(2, 2, w - 4, h - 4, r);
  ctx.fill();

  ctx.strokeStyle = isBubble ? 'rgba(0, 98, 155, 0.45)' : 'rgba(255, 205, 0, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isBubble ? '#0b172a' : '#f4f6f9';
  ctx.fillText(display, w * 0.5, h * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  return { sprite, aspect: w / h };
}

function disposeSprite(sprite: THREE.Sprite): void {
  const mat = sprite.material as THREE.SpriteMaterial;
  mat.map?.dispose();
  mat.dispose();
}

export class RemotePlayerManager {
  readonly group = new THREE.Group();
  private peers = new Map<string, RemotePeerVisual>();

  upsertProfile(profile: PlayerProfile): boolean {
    const existing = this.peers.get(profile.id);
    if (existing) {
      const nameChanged = existing.name !== profile.name;
      existing.name = profile.name;
      existing.zone = profile.zone || existing.zone;
      existing.avatar = { ...profile.avatar };
      existing.character.applyConfig(profile.avatar);

      if (nameChanged) {
        existing.character.group.remove(existing.nameSprite);
        disposeSprite(existing.nameSprite);
        const next = makePillSprite(profile.name, false);
        next.sprite.position.set(0, 2.05, 0);
        next.sprite.scale.set(next.aspect * 0.44, 0.44, 1);
        existing.character.group.add(next.sprite);
        existing.nameSprite = next.sprite;
      }
      return false;
    }

    const character = new TritonCharacter(profile.avatar);
    const { sprite, aspect } = makePillSprite(profile.name, false);
    sprite.position.set(0, 2.05, 0);
    sprite.scale.set(aspect * 0.44, 0.44, 1);
    character.group.add(sprite);

    this.group.add(character.group);
    this.peers.set(profile.id, {
      id: profile.id,
      name: profile.name,
      zone: profile.zone || 'UC San Diego',
      avatar: { ...profile.avatar },
      character,
      pos: new THREE.Vector3(2, 3.8, 58),
      targetPos: new THREE.Vector3(2, 3.8, 58),
      yaw: 0,
      targetYaw: 0,
      speed: 0,
      mode: 'walk',
      grounded: true,
      turnRate: 0,
      emote: null,
      nameSprite: sprite,
      bubbleSprite: null,
      bubbleTimer: 0,
    });
    return true;
  }

  applyState(st: PlayerStatePacket): void {
    let peer = this.peers.get(st.id);
    if (!peer) {
      this.upsertProfile({
        id: st.id,
        name: 'Triton',
        avatar: { ...DEFAULT_AVATAR },
        zone: 'UC San Diego',
      });
      peer = this.peers.get(st.id)!;
      peer.pos.set(st.x, st.y, st.z);
      peer.yaw = st.yaw;
    }

    peer.targetPos.set(st.x, st.y, st.z);
    peer.targetYaw = st.yaw;
    peer.speed = st.speed;
    peer.mode = st.mode;
    peer.grounded = st.grounded;
    peer.turnRate = st.turnRate;
    peer.emote = st.emote;
  }

  showChatBubble(clientId: string, text: string): void {
    const peer = this.peers.get(clientId);
    if (!peer) return;

    if (peer.bubbleSprite) {
      peer.character.group.remove(peer.bubbleSprite);
      disposeSprite(peer.bubbleSprite);
      peer.bubbleSprite = null;
    }

    const { sprite, aspect } = makePillSprite(text, true);
    sprite.position.set(0, 2.55, 0);
    sprite.scale.set(aspect * 0.48, 0.48, 1);
    peer.character.group.add(sprite);
    peer.bubbleSprite = sprite;
    peer.bubbleTimer = 5.5;
  }

  removePeer(clientId: string): void {
    const peer = this.peers.get(clientId);
    if (!peer) return;

    disposeSprite(peer.nameSprite);
    if (peer.bubbleSprite) disposeSprite(peer.bubbleSprite);
    this.group.remove(peer.character.group);
    this.peers.delete(clientId);
  }

  getSnapshots(): RemotePlayerSnapshot[] {
    const out: RemotePlayerSnapshot[] = [];
    for (const p of this.peers.values()) {
      out.push({
        id: p.id,
        name: p.name,
        x: p.pos.x,
        y: p.pos.y,
        z: p.pos.z,
        yaw: p.yaw,
        zone: p.zone,
        avatar: p.avatar,
      });
    }
    return out;
  }

  getPeerCount(): number {
    return this.peers.size;
  }

  update(dt: number, cameraPos: THREE.Vector3): void {
    const alpha = 1 - Math.exp(-12 * dt);

    for (const p of this.peers.values()) {
      if (p.pos.distanceToSquared(p.targetPos) > 900) {
        p.pos.copy(p.targetPos);
        p.yaw = p.targetYaw;
      } else {
        p.pos.lerp(p.targetPos, alpha);
        let diff = p.targetYaw - p.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.yaw += diff * alpha;
      }

      p.character.group.position.copy(p.pos);
      p.character.group.rotation.y = p.yaw;
      p.character.update(dt, p.speed, p.mode, p.turnRate, p.grounded, p.emote);

      const dist = cameraPos.distanceTo(p.pos);
      const visible = dist < 130;
      p.nameSprite.visible = visible;

      if (p.bubbleSprite) {
        p.bubbleTimer -= dt;
        if (p.bubbleTimer <= 0) {
          p.character.group.remove(p.bubbleSprite);
          disposeSprite(p.bubbleSprite);
          p.bubbleSprite = null;
        } else {
          p.bubbleSprite.visible = visible;
          const mat = p.bubbleSprite.material as THREE.SpriteMaterial;
          mat.opacity = Math.min(1, p.bubbleTimer / 0.8);
        }
      }
    }
  }
}
