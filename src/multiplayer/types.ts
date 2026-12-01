import type { AvatarConfig, EmoteType, MovementMode } from '../world/types';

export interface PlayerProfile {
  id: string;
  name: string;
  avatar: AvatarConfig;
  zone: string;
}

export interface PlayerStatePacket {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  mode: MovementMode;
  grounded: boolean;
  turnRate: number;
  emote: EmoteType | null;
  t: number;
}

export interface ChatPacket {
  id: string;
  name: string;
  text: string;
  t: number;
}

export interface RemotePlayerSnapshot {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  zone: string;
  avatar: AvatarConfig;
}
