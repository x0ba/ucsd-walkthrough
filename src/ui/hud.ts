import type {
  AvatarConfig,
  CampusZone,
  EmoteType,
  HatStyle,
  MovementMode,
  StuartPiece,
  TimePreset,
} from '../world/types';
import type { RemotePlayerSnapshot } from '../multiplayer/types';
import { DEFAULT_AVATAR } from '../player/character';
import type { StuartHuntSystem } from './stuartHunt';
import type { MinimapRenderer } from './minimap';
import { yawToward } from './areas';

export interface HudCallbacks {
  onPlay: () => void;
  onOpenCustomizer: () => void;
  onCloseCustomizer: () => void;
  onAvatarChange: (cfg: AvatarConfig) => void;
  onModeChange: (mode: MovementMode) => void;
  onTogglePerspective: () => void;
  onTimePresetChange: (preset: TimePreset) => void;
  onTeleport: (x: number, z: number, yaw: number) => void;
  onToggleSound: () => boolean;
  onJump: () => void;
  onTouchMove: (dx: number, dy: number) => void;
  onNameChange: (name: string) => void;
  onRoomChange: (roomId: string) => void;
  onCopyInvite: () => string;
  onSendChat: (text: string) => void;
  onEmote: (emote: EmoteType) => void;
}

export class HudManager {
  private root: HTMLElement;
  private cb: HudCallbacks;
  private zones: CampusZone[];
  private stuart: StuartHuntSystem;
  private minimap: MinimapRenderer;

  private avatar: AvatarConfig = { ...DEFAULT_AVATAR };
  private titleEl!: HTMLElement;
  private hudEl!: HTMLElement;
  private customizerEl!: HTMLElement;
  private mapModalEl!: HTMLElement;
  private flyoverLabelEl!: HTMLElement;

  private areaBannerEl!: HTMLElement;
  private areaTitleEl!: HTMLElement;
  private areaSubEl!: HTMLElement;
  private areaTimer = 0;

  private toastEl!: HTMLElement;
  private toastTitleEl!: HTMLElement;
  private toastBodyEl!: HTMLElement;
  private toastTimer = 0;

  private stuartBtn!: HTMLButtonElement;
  private stuartPopover!: HTMLElement;
  private mpBtn!: HTMLButtonElement;
  private mpPopover!: HTMLElement;
  private timePopover!: HTMLElement;
  private helpPopover!: HTMLElement;
  private soundBtn!: HTMLButtonElement;
  private viewBtn!: HTMLButtonElement;

  private titleNameInput!: HTMLInputElement;
  private titleRoomBadge!: HTMLElement;
  private mpNameInput!: HTMLInputElement;
  private mpRoomInput!: HTMLInputElement;
  private mpRoomLabel!: HTMLElement;
  private mpPlayerList!: HTMLElement;
  private chatLogEl!: HTMLElement;
  private chatInputEl!: HTMLInputElement;

  private cornerCanvas!: HTMLCanvasElement;
  private fullMapCanvas!: HTMLCanvasElement;
  private modeButtons = new Map<MovementMode, HTMLButtonElement>();
  private timeButtons = new Map<TimePreset, HTMLButtonElement>();

  isMapOpen = false;
  isCustomizing = false;
  private photoHidden = false;
  private latestRemotePlayers: RemotePlayerSnapshot[] = [];

  constructor(
    zones: CampusZone[],
    stuart: StuartHuntSystem,
    minimap: MinimapRenderer,
    cb: HudCallbacks,
  ) {
    this.root = document.getElementById('ui-root')!;
    this.zones = zones;
    this.stuart = stuart;
    this.minimap = minimap;
    this.cb = cb;

    this.loadAvatar();
    this.buildDom();
  }

  private loadAvatar(): void {
    try {
      const raw = localStorage.getItem('ucsd.avatar.v1');
      if (raw) Object.assign(this.avatar, JSON.parse(raw));
    } catch {
      // ignore
    }
    this.cb.onAvatarChange({ ...this.avatar });
  }

  private saveAvatar(): void {
    try {
      localStorage.setItem('ucsd.avatar.v1', JSON.stringify(this.avatar));
    } catch {
      // ignore
    }
  }

  getAvatarConfig(): AvatarConfig {
    return { ...this.avatar };
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <section class="title-screen" id="title-screen">
        <div class="title-center">
          <h1>UC San Diego Simulator</h1>
          <p class="title-subtitle">Walk, scoot, and glide across a 1:1 La Jolla campus with friends.</p>
          <div class="title-mp-row">
            <label class="title-field">
              <span>Name</span>
              <input type="text" id="input-player-name" maxlength="20" placeholder="Triton" />
            </label>
            <span class="room-badge" id="title-room-badge">Room: Public Campus</span>
          </div>
          <div class="title-actions">
            <button class="btn btn-primary" id="btn-play">Explore campus</button>
            <button class="btn" id="btn-customize-title">Customize Triton</button>
          </div>
        </div>
        <div class="title-footer">
          <span id="flyover-label">Geisel Library & Library Walk</span>
          <span>© OpenStreetMap contributors</span>
        </div>
      </section>

      <div class="hud hidden" id="in-game-hud">
        <button class="pill-btn photo-restore" id="btn-restore-hud">Show HUD (H)</button>

        <div class="hud-top-left">
          <div class="hud-left-row">
            <button class="pill-btn" id="btn-stuart">Stuart Collection 0 / 7</button>
            <button class="pill-btn mp-pill" id="btn-mp">
              <span class="mp-dot"></span>
              <span id="mp-btn-label">Online (1)</span>
            </button>
          </div>
          <div class="popover" id="popover-stuart">
            <h3>Stuart Collection Hunt</h3>
            <div id="stuart-list"></div>
          </div>
          <div class="popover" id="popover-mp">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
              <h3 style="margin:0">Campus Multiplayer</h3>
              <button class="pill-btn" id="btn-copy-invite" style="padding:5px 10px">Copy invite</button>
            </div>
            <div class="mp-section">
              <span class="cust-label">Your Name</span>
              <div class="mp-row-inline">
                <input type="text" class="mp-input" id="input-mp-name" maxlength="20" placeholder="Your name" />
              </div>
            </div>
            <div class="mp-section">
              <span class="cust-label">Room: <strong id="mp-room-label">ucsd-campus</strong></span>
              <div class="mp-row-inline">
                <input type="text" class="mp-input" id="input-room-code" maxlength="32" placeholder="room-code" />
                <button class="pill-btn" id="btn-join-room">Join</button>
                <button class="pill-btn" id="btn-public-room">Public</button>
              </div>
            </div>
            <div class="mp-section">
              <span class="cust-label">Online Tritons</span>
              <div id="mp-player-list"></div>
            </div>
          </div>
        </div>

        <div class="area-banner" id="area-banner">
          <h2 id="area-title">Geisel Library</h2>
          <p id="area-sub">William Pereira, 1970</p>
        </div>

        <div class="hud-top-right">
          <div class="segmented" role="group" aria-label="Movement mode">
            <button type="button" data-mode="walk" class="active">Walk</button>
            <button type="button" data-mode="scooter">Scooter</button>
            <button type="button" data-mode="glide">Glide</button>
          </div>
          <button class="pill-btn" id="btn-view">3rd person</button>
          <button class="pill-btn" id="btn-time">Golden hour</button>
          <button class="pill-btn" id="btn-cust-hud">Triton</button>
          <button class="pill-btn" id="btn-sound">Sound off</button>
          <button class="pill-btn" id="btn-help">Controls</button>
        </div>

        <div class="popover popover-right" id="popover-time">
          <h3>La Jolla sky</h3>
          <button class="list-item" data-time="golden"><span>Golden hour</span><span class="list-sub">Pacific sunset</span></button>
          <button class="list-item" data-time="noon"><span>La Jolla noon</span><span class="list-sub">Clear coastal sun</span></button>
          <button class="list-item" data-time="gloom"><span>June gloom</span><span class="list-sub">Marine layer mist</span></button>
          <button class="list-item" data-time="night"><span>Triton night</span><span class="list-sub">Geisel beacon</span></button>
          <button class="list-item" data-time="live"><span>Live La Jolla time</span><span class="list-sub">Follows local clock</span></button>
        </div>

        <div class="popover popover-right" id="popover-help">
          <h3>Campus controls</h3>
          <p style="margin:0 0 8px;font-size:var(--text-sm);color:var(--ink-muted)">
            Click the canvas to look freely, or drag to orbit. Press Esc to release cursor.
          </p>
          <div class="list-item"><span>Move</span><span class="list-sub">WASD / Arrows</span></div>
          <div class="list-item"><span>Sprint / Boost</span><span class="list-sub">Shift</span></div>
          <div class="list-item"><span>Jump / Ascend</span><span class="list-sub">Space / E</span></div>
          <div class="list-item"><span>Electric scooter</span><span class="list-sub">B</span></div>
          <div class="list-item"><span>Glide over campus</span><span class="list-sub">F</span></div>
          <div class="list-item"><span>Emotes</span><span class="list-sub">1 Wave · 2 Cheer · 3 Dance</span></div>
          <div class="list-item"><span>Campus chat</span><span class="list-sub">Enter</span></div>
          <div class="list-item"><span>Switch camera</span><span class="list-sub">V</span></div>
          <div class="list-item"><span>Campus map</span><span class="list-sub">M</span></div>
          <div class="list-item"><span>Hide HUD</span><span class="list-sub">H</span></div>
        </div>

        <div class="toast" id="discovery-toast">
          <h3 id="toast-title"></h3>
          <p id="toast-body"></p>
        </div>

        <div class="chat-dock" id="chat-dock">
          <div class="chat-log" id="chat-log"></div>
          <div class="emote-bar">
            <button type="button" class="emote-btn" data-emote="wave">Wave [1]</button>
            <button type="button" class="emote-btn" data-emote="cheer">Cheer [2]</button>
            <button type="button" class="emote-btn" data-emote="dance">Dance [3]</button>
          </div>
          <form class="chat-form" id="chat-form">
            <input type="text" id="chat-input" maxlength="140" placeholder="Press Enter to chat..." autocomplete="off" />
          </form>
        </div>

        <div class="minimap-wrap" id="minimap-btn" title="Open campus map (M)">
          <canvas id="corner-minimap" width="164" height="164"></canvas>
          <div class="minimap-label">
            <span>Campus map (M)</span>
            <span>Fast travel</span>
          </div>
        </div>

        <div class="controls-hint">
          WASD Move · Shift Sprint · B Scooter · F Glide · V View · M Map · 1-3 Emote · Enter Chat
        </div>

        <div class="touch-controls">
          <div class="joystick-base" id="joystick-base">
            <div class="joystick-knob" id="joystick-knob"></div>
          </div>
          <div class="touch-actions">
            <button class="pill-btn" id="touch-jump">Jump</button>
            <button class="pill-btn" id="touch-map">Map</button>
          </div>
        </div>
      </div>

      <aside class="customizer" id="customizer-panel" aria-label="Customize Triton">
        <div>
          <h2>Customize Triton</h2>
          <p style="margin:4px 0 0;font-size:var(--text-sm);color:var(--ink-muted)">Drag the campus view to spin your character.</p>

          <div class="cust-group">
            <span class="cust-label">Hoodie color</span>
            <div class="swatches" id="swatch-hoodie"></div>
          </div>

          <div class="cust-group">
            <span class="cust-label">Triton accent</span>
            <div class="swatches" id="swatch-accent"></div>
          </div>

          <div class="cust-group">
            <span class="cust-label">Skin tone</span>
            <div class="swatches" id="swatch-skin"></div>
          </div>

          <div class="cust-group">
            <span class="cust-label">Hair color</span>
            <div class="swatches" id="swatch-hair"></div>
          </div>

          <div class="cust-group">
            <span class="cust-label">Headwear</span>
            <div class="segmented" id="hat-segmented" style="display:flex;flex-wrap:wrap;gap:4px">
              <button type="button" data-hat="cap">Cap</button>
              <button type="button" data-hat="sunhat">Sun hat</button>
              <button type="button" data-hat="beanie">Beanie</button>
              <button type="button" data-hat="headphones">Audio</button>
              <button type="button" data-hat="none">None</button>
            </div>
          </div>
        </div>

        <div style="display:flex;gap:10px">
          <button class="btn btn-primary" id="btn-cust-done" style="flex:1">Start exploring</button>
        </div>
      </aside>

      <div class="map-modal" id="map-modal" role="dialog" aria-label="UC San Diego Campus Map">
        <div class="map-card">
          <div class="map-sidebar">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <h2>Fast travel</h2>
              <button class="pill-btn" id="btn-close-map">Close</button>
            </div>
            <p>Select a college or landmark, or click anywhere on the map to teleport there.</p>
            <div id="zone-list"></div>
          </div>
          <div class="map-stage">
            <canvas id="full-map-canvas" width="640" height="780"></canvas>
          </div>
        </div>
      </div>
    `;

    this.titleEl = document.getElementById('title-screen')!;
    this.hudEl = document.getElementById('in-game-hud')!;
    this.customizerEl = document.getElementById('customizer-panel')!;
    this.mapModalEl = document.getElementById('map-modal')!;
    this.flyoverLabelEl = document.getElementById('flyover-label')!;

    this.areaBannerEl = document.getElementById('area-banner')!;
    this.areaTitleEl = document.getElementById('area-title')!;
    this.areaSubEl = document.getElementById('area-sub')!;

    this.toastEl = document.getElementById('discovery-toast')!;
    this.toastTitleEl = document.getElementById('toast-title')!;
    this.toastBodyEl = document.getElementById('toast-body')!;

    this.stuartBtn = document.getElementById('btn-stuart') as HTMLButtonElement;
    this.stuartPopover = document.getElementById('popover-stuart')!;
    this.mpBtn = document.getElementById('btn-mp') as HTMLButtonElement;
    this.mpPopover = document.getElementById('popover-mp')!;
    this.timePopover = document.getElementById('popover-time')!;
    this.helpPopover = document.getElementById('popover-help')!;
    this.soundBtn = document.getElementById('btn-sound') as HTMLButtonElement;
    this.viewBtn = document.getElementById('btn-view') as HTMLButtonElement;

    this.titleNameInput = document.getElementById('input-player-name') as HTMLInputElement;
    this.titleRoomBadge = document.getElementById('title-room-badge')!;
    this.mpNameInput = document.getElementById('input-mp-name') as HTMLInputElement;
    this.mpRoomInput = document.getElementById('input-room-code') as HTMLInputElement;
    this.mpRoomLabel = document.getElementById('mp-room-label')!;
    this.mpPlayerList = document.getElementById('mp-player-list')!;
    this.chatLogEl = document.getElementById('chat-log')!;
    this.chatInputEl = document.getElementById('chat-input') as HTMLInputElement;

    this.cornerCanvas = document.getElementById('corner-minimap') as HTMLCanvasElement;
    this.fullMapCanvas = document.getElementById('full-map-canvas') as HTMLCanvasElement;

    this.wireEvents();
    this.renderSwatches();
    this.refreshStuartList();
    this.renderZoneList();
  }

  private wireEvents(): void {
    document.getElementById('btn-play')!.addEventListener('click', () => this.cb.onPlay());
    document.getElementById('btn-customize-title')!.addEventListener('click', () => this.openCustomizer());
    document.getElementById('btn-cust-hud')!.addEventListener('click', () => this.openCustomizer());
    document.getElementById('btn-cust-done')!.addEventListener('click', () => {
      this.closeCustomizer();
      this.cb.onCloseCustomizer();
    });

    const commitName = (val: string) => {
      const cleaned = val.trim().slice(0, 20);
      if (!cleaned) return;
      this.titleNameInput.value = cleaned;
      this.mpNameInput.value = cleaned;
      this.cb.onNameChange(cleaned);
    };
    this.titleNameInput.addEventListener('change', () => commitName(this.titleNameInput.value));
    this.mpNameInput.addEventListener('change', () => commitName(this.mpNameInput.value));

    const copyBtn = document.getElementById('btn-copy-invite')!;
    copyBtn.addEventListener('click', () => {
      const url = this.cb.onCopyInvite();
      void navigator.clipboard?.writeText(url).catch(() => undefined);
      copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyBtn.textContent = 'Copy invite';
      }, 1600);
    });

    document.getElementById('btn-join-room')!.addEventListener('click', () => {
      const code = this.mpRoomInput.value.trim();
      if (code) {
        this.cb.onRoomChange(code);
        this.mpRoomInput.value = '';
      }
    });
    this.mpRoomInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const code = this.mpRoomInput.value.trim();
        if (code) {
          this.cb.onRoomChange(code);
          this.mpRoomInput.value = '';
        }
      }
    });
    document.getElementById('btn-public-room')!.addEventListener('click', () => {
      this.cb.onRoomChange('ucsd-campus');
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      const m = btn.dataset.mode as MovementMode;
      this.modeButtons.set(m, btn);
      btn.addEventListener('click', () => {
        this.setActiveMode(m);
        this.cb.onModeChange(m);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-emote]').forEach((btn) => {
      const emote = btn.dataset.emote as EmoteType;
      btn.addEventListener('click', () => this.cb.onEmote(emote));
    });

    this.chatInputEl.addEventListener('focus', () => {
      if (document.pointerLockElement) document.exitPointerLock();
    });
    this.chatInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.chatInputEl.blur();
      }
    });
    document.getElementById('chat-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.chatInputEl.value.trim();
      if (text) {
        this.cb.onSendChat(text);
        this.chatInputEl.value = '';
      }
      this.chatInputEl.blur();
    });

    this.viewBtn.addEventListener('click', () => this.cb.onTogglePerspective());

    const timeBtn = document.getElementById('btn-time')!;
    timeBtn.addEventListener('click', () => {
      this.helpPopover.classList.remove('open');
      this.stuartPopover.classList.remove('open');
      this.mpPopover.classList.remove('open');
      this.timePopover.classList.toggle('open');
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-time]').forEach((btn) => {
      const preset = btn.dataset.time as TimePreset;
      this.timeButtons.set(preset, btn);
      btn.addEventListener('click', () => {
        this.cb.onTimePresetChange(preset);
        timeBtn.textContent = btn.querySelector('span')!.textContent || 'Sky';
        this.timePopover.classList.remove('open');
      });
    });

    this.stuartBtn.addEventListener('click', () => {
      this.timePopover.classList.remove('open');
      this.helpPopover.classList.remove('open');
      this.mpPopover.classList.remove('open');
      this.stuartPopover.classList.toggle('open');
    });

    this.mpBtn.addEventListener('click', () => {
      this.timePopover.classList.remove('open');
      this.helpPopover.classList.remove('open');
      this.stuartPopover.classList.remove('open');
      this.mpPopover.classList.toggle('open');
    });

    document.getElementById('btn-help')!.addEventListener('click', () => {
      this.timePopover.classList.remove('open');
      this.stuartPopover.classList.remove('open');
      this.mpPopover.classList.remove('open');
      this.helpPopover.classList.toggle('open');
    });

    this.soundBtn.addEventListener('click', () => {
      const on = this.cb.onToggleSound();
      this.soundBtn.textContent = on ? 'Sound on' : 'Sound off';
      this.soundBtn.classList.toggle('active', on);
    });

    document.getElementById('btn-restore-hud')!.addEventListener('click', () => this.togglePhotoMode());
    document.getElementById('minimap-btn')!.addEventListener('click', () => this.toggleMap(true));
    document.getElementById('touch-map')!.addEventListener('click', () => this.toggleMap(true));
    document.getElementById('btn-close-map')!.addEventListener('click', () => this.toggleMap(false));
    document.getElementById('touch-jump')!.addEventListener('click', () => this.cb.onJump());

    this.mapModalEl.addEventListener('click', (e) => {
      if (e.target === this.mapModalEl) this.toggleMap(false);
    });

    this.fullMapCanvas.addEventListener('click', (e) => {
      const rect = this.fullMapCanvas.getBoundingClientRect();
      const u = (e.clientX - rect.left) / rect.width;
      const v = (e.clientY - rect.top) / rect.height;
      const [wx, wz] = this.minimap.pxToWorld(u, v);
      this.cb.onTeleport(wx, wz, 0);
      this.toggleMap(false);
    });

    // Touch joystick
    const base = document.getElementById('joystick-base')!;
    const knob = document.getElementById('joystick-knob')!;
    let activeTouchId: number | null = null;
    const updateStick = (clientX: number, clientY: number) => {
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = rect.width * 0.36;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.cb.onTouchMove(dx / maxR, dy / maxR);
    };

    base.addEventListener('pointerdown', (e) => {
      activeTouchId = e.pointerId;
      base.setPointerCapture(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    base.addEventListener('pointermove', (e) => {
      if (e.pointerId === activeTouchId) updateStick(e.clientX, e.clientY);
    });
    const resetStick = (e: PointerEvent) => {
      if (e.pointerId !== activeTouchId) return;
      activeTouchId = null;
      knob.style.transform = '';
      this.cb.onTouchMove(0, 0);
    };
    base.addEventListener('pointerup', resetStick);
    base.addEventListener('pointercancel', resetStick);
  }

  setMultiplayerIdentity(displayName: string, roomId: string): void {
    this.titleNameInput.value = displayName;
    this.mpNameInput.value = displayName;
    this.updateMultiplayerStatus(roomId, this.latestRemotePlayers);
  }

  updateMultiplayerStatus(roomId: string, remotePlayers: RemotePlayerSnapshot[]): void {
    this.latestRemotePlayers = remotePlayers;
    const total = remotePlayers.length + 1;
    document.getElementById('mp-btn-label')!.textContent = `Online (${total})`;
    this.mpRoomLabel.textContent = roomId === 'ucsd-campus' ? 'Public Campus' : roomId;
    this.titleRoomBadge.textContent =
      roomId === 'ucsd-campus' ? 'Room: Public Campus' : `Room: ${roomId}`;

    this.mpPlayerList.innerHTML = '';
    if (!remotePlayers.length) {
      const empty = document.createElement('p');
      empty.className = 'list-sub';
      empty.style.margin = '4px 0 0';
      empty.textContent = 'No other Tritons in this room yet. Share the invite link or open another tab!';
      this.mpPlayerList.appendChild(empty);
      return;
    }

    for (const p of remotePlayers) {
      const row = document.createElement('div');
      row.className = 'list-item';
      row.style.cursor = 'default';

      const info = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = p.name;
      const sub = document.createElement('span');
      sub.className = 'list-sub';
      sub.textContent = `at ${p.zone || 'UC San Diego'}`;
      info.append(strong, sub);

      const meetBtn = document.createElement('button');
      meetBtn.type = 'button';
      meetBtn.className = 'pill-btn';
      meetBtn.style.padding = '5px 10px';
      meetBtn.textContent = 'Meet';
      meetBtn.addEventListener('click', () => {
        const destX = p.x + 2.6;
        const destZ = p.z + 2.6;
        this.cb.onTeleport(destX, destZ, yawToward(destX, destZ, p.x, p.z));
        this.mpPopover.classList.remove('open');
      });

      row.append(info, meetBtn);
      this.mpPlayerList.appendChild(row);
    }
  }

  appendChat(sender: string | null, text: string): void {
    const line = document.createElement('div');
    line.className = sender ? 'chat-msg' : 'chat-msg system';
    if (sender) {
      const nameSpan = document.createElement('strong');
      nameSpan.textContent = `${sender}: `;
      const bodySpan = document.createElement('span');
      bodySpan.textContent = text;
      line.append(nameSpan, bodySpan);
    } else {
      line.textContent = text;
    }
    this.chatLogEl.appendChild(line);
    while (this.chatLogEl.children.length > 6) {
      this.chatLogEl.removeChild(this.chatLogEl.firstChild!);
    }
  }

  focusChat(): void {
    this.chatInputEl.focus();
  }

  private renderSwatches(): void {
    const setupGroup = (
      id: string,
      colors: string[],
      current: string,
      onPick: (c: string) => void,
    ) => {
      const host = document.getElementById(id)!;
      host.innerHTML = '';
      for (const hex of colors) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `swatch${hex.toLowerCase() === current.toLowerCase() ? ' active' : ''}`;
        b.style.backgroundColor = hex;
        b.ariaLabel = hex;
        b.addEventListener('click', () => {
          host.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
          b.classList.add('active');
          onPick(hex);
          this.saveAvatar();
          this.cb.onAvatarChange({ ...this.avatar });
        });
        host.appendChild(b);
      }
    };

    setupGroup(
      'swatch-hoodie',
      ['#00629b', '#182b49', '#2b5856', '#7d3c47', '#3f3b52', '#d6dde5', '#21252b'],
      this.avatar.hoodieColor,
      (c) => (this.avatar.hoodieColor = c),
    );
    setupGroup(
      'swatch-accent',
      ['#ffcd00', '#00c6d7', '#ff6b4a', '#ffffff', '#79d2a6'],
      this.avatar.accentColor,
      (c) => (this.avatar.accentColor = c),
    );
    setupGroup(
      'swatch-skin',
      ['#f3cbb0', '#d9a482', '#b97e58', '#8d593c', '#5e3824'],
      this.avatar.skinTone,
      (c) => (this.avatar.skinTone = c),
    );
    setupGroup(
      'swatch-hair',
      ['#2c221e', '#5b3b24', '#b7894a', '#16161a', '#a1432d', '#496e8c'],
      this.avatar.hairColor,
      (c) => (this.avatar.hairColor = c),
    );

    const hatGroup = document.getElementById('hat-segmented')!;
    hatGroup.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      const h = btn.dataset.hat as HatStyle;
      btn.classList.toggle('active', h === this.avatar.hat);
      btn.addEventListener('click', () => {
        hatGroup.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.avatar.hat = h;
        this.saveAvatar();
        this.cb.onAvatarChange({ ...this.avatar });
      });
    });
  }

  private renderZoneList(): void {
    const list = document.getElementById('zone-list')!;
    list.innerHTML = '';
    for (const z of this.zones) {
      const btn = document.createElement('button');
      btn.className = 'list-item';
      btn.innerHTML = `<div><strong>${z.name}</strong><span class="list-sub">${z.subtitle}</span></div><span>Go</span>`;
      btn.addEventListener('click', () => {
        this.cb.onTeleport(z.spawnX, z.spawnZ, z.yaw);
        this.toggleMap(false);
      });
      list.appendChild(btn);
    }
  }

  refreshStuartList(): void {
    const total = this.stuart.pieces.length;
    const count = this.stuart.found.size;
    this.stuartBtn.textContent = `Stuart Collection ${count} / ${total}`;

    const list = document.getElementById('stuart-list')!;
    list.innerHTML = '';
    for (const p of this.stuart.pieces) {
      const done = this.stuart.found.has(p.id);
      const btn = document.createElement('button');
      btn.className = `list-item${done ? ' done' : ''}`;
      btn.innerHTML = `
        <div>
          <strong>${p.name}</strong>
          <span class="list-sub">${p.artist}, ${p.year}</span>
        </div>
        <span>${done ? 'Found' : 'Visit'}</span>
      `;
      btn.addEventListener('click', () => {
        this.cb.onTeleport(p.spawnX, p.spawnZ, p.yaw);
        this.stuartPopover.classList.remove('open');
      });
      list.appendChild(btn);
    }
  }

  setFlyoverLabel(label: string): void {
    this.flyoverLabelEl.textContent = label;
  }

  enterGame(): void {
    this.titleEl.classList.add('hidden');
    this.hudEl.classList.remove('hidden');
  }

  openCustomizer(): void {
    this.isCustomizing = true;
    this.titleEl.classList.add('hidden');
    this.hudEl.classList.add('hidden');
    this.customizerEl.classList.add('open');
    this.cb.onOpenCustomizer();
  }

  closeCustomizer(): void {
    this.isCustomizing = false;
    this.customizerEl.classList.remove('open');
    this.hudEl.classList.remove('hidden');
  }

  setActiveMode(mode: MovementMode): void {
    this.modeButtons.forEach((btn, key) => btn.classList.toggle('active', key === mode));
  }

  setPerspectiveLabel(isFirst: boolean): void {
    this.viewBtn.textContent = isFirst ? '1st person' : '3rd person';
  }

  setTimeLabel(label: string): void {
    document.getElementById('btn-time')!.textContent = label;
  }

  toggleMap(force?: boolean): void {
    this.isMapOpen = force !== undefined ? force : !this.isMapOpen;
    this.mapModalEl.classList.toggle('open', this.isMapOpen);
    if (this.isMapOpen && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  togglePhotoMode(): void {
    this.photoHidden = !this.photoHidden;
    this.hudEl.classList.toggle('photo-hidden', this.photoHidden);
  }

  showAreaBanner(zone: CampusZone): void {
    this.areaTitleEl.textContent = zone.name;
    this.areaSubEl.textContent = zone.subtitle;
    this.areaBannerEl.classList.add('visible');
    this.areaTimer = 3.2;
  }

  showDiscovery(piece: StuartPiece): void {
    this.toastTitleEl.textContent = `Discovered: ${piece.name}`;
    this.toastBodyEl.textContent = `${piece.artist} (${piece.year}). ${piece.note}`;
    this.toastEl.classList.add('visible');
    this.toastTimer = 5.2;
    this.refreshStuartList();
  }

  update(
    dt: number,
    px: number,
    pz: number,
    yaw: number,
    remotePlayers: RemotePlayerSnapshot[] = [],
  ): void {
    this.latestRemotePlayers = remotePlayers;
    if (this.areaTimer > 0) {
      this.areaTimer -= dt;
      if (this.areaTimer <= 0) this.areaBannerEl.classList.remove('visible');
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('visible');
    }

    this.minimap.drawCorner(this.cornerCanvas, px, pz, yaw, this.stuart, remotePlayers);
    if (this.isMapOpen) {
      this.minimap.drawFullMap(
        this.fullMapCanvas,
        px,
        pz,
        yaw,
        this.zones,
        this.stuart,
        remotePlayers,
      );
    }
  }
}
