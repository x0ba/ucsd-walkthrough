import { joinRoom, type MessageAction, type Room } from 'trystero';
import type { AvatarConfig, EmoteType, MovementMode } from '../world/types';
import type { ChatPacket, PlayerProfile, PlayerStatePacket } from './types';

const APP_ID = 'ucsd-walkthrough-v2';
const DEFAULT_ROOM = 'ucsd-campus';
const NAME_STORAGE_KEY = 'ucsd.mp.name.v1';
const CLIENT_ID_KEY = 'ucsd.mp.clientId.v1';

const RELAY_URLS = [
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://nostr-pub.wellorder.net',
  'wss://yabu.me',
];

export interface MultiplayerCallbacks {
  onPeerProfile: (profile: PlayerProfile) => void;
  onPeerState: (state: PlayerStatePacket) => void;
  onPeerLeave: (clientId: string, name?: string) => void;
  onChat: (msg: ChatPacket) => void;
  onStatusChange: (roomId: string, peerCount: number) => void;
}

type BcMessage =
  | { type: 'hello'; payload: PlayerProfile }
  | { type: 'profile'; payload: PlayerProfile }
  | { type: 'state'; payload: PlayerStatePacket }
  | { type: 'chat'; payload: ChatPacket }
  | { type: 'leave'; payload: { id: string } };

function sanitizeRoomId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return cleaned || DEFAULT_ROOM;
}

function getOrCreateClientId(): string {
  try {
    const existing = sessionStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;
    const id = `triton-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(CLIENT_ID_KEY, id);
    return id;
  } catch {
    return `triton-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function loadSavedName(): string {
  try {
    const saved = localStorage.getItem(NAME_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim().slice(0, 20);
  } catch {
    // ignore
  }
  const num = 100 + Math.floor(Math.random() * 900);
  return `Triton ${num}`;
}

export class MultiplayerClient {
  readonly clientId: string;
  displayName: string;
  roomId: string;

  private avatar: AvatarConfig;
  private zone = 'Geisel Library';
  private cb: MultiplayerCallbacks;

  private room: Room | null = null;
  private bc: BroadcastChannel | null = null;

  private sendProfileAct: MessageAction<PlayerProfile> | null = null;
  private sendStateAct: MessageAction<PlayerStatePacket> | null = null;
  private sendChatAct: MessageAction<ChatPacket> | null = null;
  private sendLeaveAct: MessageAction<{ id: string }> | null = null;

  private rtcPeerToClient = new Map<string, string>();
  private peerLastSeen = new Map<string, { name: string; ts: number; viaBc: boolean }>();
  private latestState: PlayerStatePacket;

  private lastSendAt = 0;
  private reaperTimer: number;

  constructor(initialAvatar: AvatarConfig, cb: MultiplayerCallbacks) {
    this.clientId = getOrCreateClientId();
    this.displayName = loadSavedName();
    this.avatar = { ...initialAvatar };
    this.cb = cb;

    const urlRoom = new URLSearchParams(window.location.search).get('room');
    this.roomId = sanitizeRoomId(urlRoom || DEFAULT_ROOM);

    this.latestState = {
      id: this.clientId,
      x: 2,
      y: 3.8,
      z: 58,
      yaw: 0,
      speed: 0,
      mode: 'walk',
      grounded: true,
      turnRate: 0,
      emote: null,
      t: Date.now(),
    };

    this.reaperTimer = window.setInterval(() => this.reapStalePeers(), 3000);
    window.addEventListener('beforeunload', () => this.disconnect());

    this.connectRoom(this.roomId);
  }

  getShareUrl(): string {
    const url = new URL(window.location.href);
    if (this.roomId === DEFAULT_ROOM) {
      url.searchParams.delete('room');
    } else {
      url.searchParams.set('room', this.roomId);
    }
    return url.toString();
  }

  setDisplayName(name: string): void {
    const trimmed = name.trim().slice(0, 20);
    if (!trimmed) return;
    this.displayName = trimmed;
    try {
      localStorage.setItem(NAME_STORAGE_KEY, trimmed);
    } catch {
      // ignore
    }
    this.broadcastProfile();
  }

  setAvatar(cfg: AvatarConfig): void {
    this.avatar = { ...cfg };
    this.broadcastProfile();
  }

  setZone(zoneName: string): void {
    if (this.zone === zoneName) return;
    this.zone = zoneName;
    this.broadcastProfile();
  }

  switchRoom(rawRoomId: string): void {
    const nextRoom = sanitizeRoomId(rawRoomId);
    if (nextRoom === this.roomId && (this.room || this.bc)) return;

    this.disconnect();
    this.roomId = nextRoom;

    const nextUrl = this.getShareUrl();
    window.history.replaceState(null, '', nextUrl);

    this.connectRoom(nextRoom);
  }

  sendChat(rawText: string): ChatPacket | null {
    const text = rawText.trim().slice(0, 140);
    if (!text) return null;
    const pkt: ChatPacket = {
      id: this.clientId,
      name: this.displayName,
      text,
      t: Date.now(),
    };
    void this.sendChatAct?.send(pkt).catch(() => undefined);
    this.bcPost({ type: 'chat', payload: pkt });
    return pkt;
  }

  publishState(
    x: number,
    y: number,
    z: number,
    yaw: number,
    speed: number,
    mode: MovementMode,
    grounded: boolean,
    turnRate: number,
    emote: EmoteType | null,
  ): void {
    const now = performance.now();
    const active = speed > 0.25 || !grounded || emote !== null;
    const interval = active ? 66 : 500; // 15 Hz moving, 2 Hz idle heartbeat

    if (now - this.lastSendAt < interval) return;
    this.lastSendAt = now;

    this.latestState = {
      id: this.clientId,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      z: Math.round(z * 100) / 100,
      yaw: Math.round(yaw * 1000) / 1000,
      speed: Math.round(speed * 100) / 100,
      mode,
      grounded,
      turnRate: Math.round(turnRate * 100) / 100,
      emote,
      t: Date.now(),
    };

    void this.sendStateAct?.send(this.latestState).catch(() => undefined);
    this.bcPost({ type: 'state', payload: this.latestState });
  }

  disconnect(): void {
    const leavePkt = { id: this.clientId };
    try {
      void this.sendLeaveAct?.send(leavePkt).catch(() => undefined);
    } catch {
      // ignore
    }
    this.bcPost({ type: 'leave', payload: leavePkt });

    if (this.room) {
      void this.room.leave().catch(() => undefined);
      this.room = null;
    }
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }

    for (const [id, info] of this.peerLastSeen) {
      this.cb.onPeerLeave(id, info.name);
    }
    this.peerLastSeen.clear();
    this.rtcPeerToClient.clear();
    this.sendProfileAct = null;
    this.sendStateAct = null;
    this.sendChatAct = null;
    this.sendLeaveAct = null;
    this.emitStatus();
  }

  dispose(): void {
    window.clearInterval(this.reaperTimer);
    this.disconnect();
  }

  private getOwnProfile(): PlayerProfile {
    return {
      id: this.clientId,
      name: this.displayName,
      avatar: { ...this.avatar },
      zone: this.zone,
    };
  }

  private broadcastProfile(): void {
    const prof = this.getOwnProfile();
    void this.sendProfileAct?.send(prof).catch(() => undefined);
    this.bcPost({ type: 'profile', payload: prof });
  }

  private bcPost(msg: BcMessage): void {
    try {
      this.bc?.postMessage(msg);
    } catch {
      // ignore closed channel
    }
  }

  private connectRoom(roomId: string): void {
    // 1. Same-origin BroadcastChannel bridge (instant tab-to-tab sync)
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(`ucsd-mp:${roomId}`);
      this.bc = bc;
      bc.onmessage = (ev: MessageEvent<BcMessage>) => {
        const msg = ev.data;
        if (!msg || !msg.payload) return;
        if (msg.payload.id === this.clientId) return;

        if (msg.type === 'hello') {
          this.handlePeerProfile(msg.payload, true);
          bc.postMessage({ type: 'profile', payload: this.getOwnProfile() } satisfies BcMessage);
          bc.postMessage({ type: 'state', payload: this.latestState } satisfies BcMessage);
        } else if (msg.type === 'profile') {
          this.handlePeerProfile(msg.payload, true);
        } else if (msg.type === 'state') {
          this.handlePeerState(msg.payload, true);
        } else if (msg.type === 'chat') {
          this.cb.onChat(msg.payload);
        } else if (msg.type === 'leave') {
          this.removePeer(msg.payload.id);
        }
      };

      bc.postMessage({ type: 'hello', payload: this.getOwnProfile() } satisfies BcMessage);
      bc.postMessage({ type: 'state', payload: this.latestState } satisfies BcMessage);
    }

    // 2. Serverless WebRTC P2P via trystero (works across devices & Vercel static hosting)
    try {
      const room = joinRoom(
        {
          appId: APP_ID,
          relayConfig: {
            urls: RELAY_URLS,
            warnOnRelayFailure: false,
          },
        },
        roomId,
      );
      this.room = room;

      const profileAct = room.makeAction<PlayerProfile>('profile');
      const stateAct = room.makeAction<PlayerStatePacket>('state');
      const chatAct = room.makeAction<ChatPacket>('chat');
      const leaveAct = room.makeAction<{ id: string }>('leave');

      this.sendProfileAct = profileAct;
      this.sendStateAct = stateAct;
      this.sendChatAct = chatAct;
      this.sendLeaveAct = leaveAct;

      profileAct.onMessage((prof, ctx) => {
        if (!prof || prof.id === this.clientId) return;
        this.rtcPeerToClient.set(ctx.peerId, prof.id);
        this.handlePeerProfile(prof, false);
      });

      stateAct.onMessage((st, ctx) => {
        if (!st || st.id === this.clientId) return;
        this.rtcPeerToClient.set(ctx.peerId, st.id);
        this.handlePeerState(st, false);
      });

      chatAct.onMessage((pkt) => {
        if (!pkt || pkt.id === this.clientId) return;
        this.cb.onChat(pkt);
      });

      leaveAct.onMessage((pkt) => {
        if (!pkt || pkt.id === this.clientId) return;
        this.removePeer(pkt.id);
      });

      room.onPeerJoin(({ peerId }) => {
        void profileAct.send(this.getOwnProfile(), { target: peerId }).catch(() => undefined);
        void stateAct.send(this.latestState, { target: peerId }).catch(() => undefined);
      });

      room.onPeerLeave(({ peerId }) => {
        const cid = this.rtcPeerToClient.get(peerId);
        this.rtcPeerToClient.delete(peerId);
        if (cid) {
          const entry = this.peerLastSeen.get(cid);
          if (entry && !entry.viaBc) {
            this.removePeer(cid);
          }
        }
      });

      room.onError(() => {
        // Silently degrade to BroadcastChannel if relays/WebRTC fail offline
      });
    } catch {
      // BroadcastChannel still remains active
    }

    this.emitStatus();
  }

  private handlePeerProfile(prof: PlayerProfile, viaBc: boolean): void {
    const prev = this.peerLastSeen.get(prof.id);
    this.peerLastSeen.set(prof.id, {
      name: prof.name,
      ts: Date.now(),
      viaBc: viaBc || Boolean(prev?.viaBc),
    });
    this.cb.onPeerProfile(prof);
    if (!prev) this.emitStatus();
  }

  private handlePeerState(st: PlayerStatePacket, viaBc: boolean): void {
    const prev = this.peerLastSeen.get(st.id);
    this.peerLastSeen.set(st.id, {
      name: prev?.name || 'Triton',
      ts: Date.now(),
      viaBc: viaBc || Boolean(prev?.viaBc),
    });
    this.cb.onPeerState(st);
    if (!prev) this.emitStatus();
  }

  private removePeer(clientId: string): void {
    const prev = this.peerLastSeen.get(clientId);
    if (!prev) return;
    this.peerLastSeen.delete(clientId);
    this.cb.onPeerLeave(clientId, prev.name);
    this.emitStatus();
  }

  private reapStalePeers(): void {
    const now = Date.now();
    for (const [id, info] of this.peerLastSeen) {
      if (now - info.ts > 12000) {
        this.removePeer(id);
      }
    }
  }

  private emitStatus(): void {
    this.cb.onStatusChange(this.roomId, this.peerLastSeen.size);
  }
}
