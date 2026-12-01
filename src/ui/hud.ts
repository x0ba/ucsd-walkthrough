import type { AvatarConfig, CampusZone, HatStyle, MovementMode, StuartPiece, TimePreset } from '../world/types';
import { DEFAULT_AVATAR } from '../player/character';
import type { StuartHuntSystem } from './stuartHunt';
import type { MinimapRenderer } from './minimap';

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
  private timePopover!: HTMLElement;
  private helpPopover!: HTMLElement;
  private soundBtn!: HTMLButtonElement;
  private viewBtn!: HTMLButtonElement;

  private cornerCanvas!: HTMLCanvasElement;
  private fullMapCanvas!: HTMLCanvasElement;
  private modeButtons = new Map<MovementMode, HTMLButtonElement>();
  private timeButtons = new Map<TimePreset, HTMLButtonElement>();

  isMapOpen = false;
  isCustomizing = false;
  private photoHidden = false;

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

  private buildDom(): void {
    this.root.innerHTML = `
      <section class="title-screen" id="title-screen">
        <div class="title-center">
          <h1>UC San Diego Simulator</h1>
          <p class="title-subtitle">Walk, scoot, and glide across a 1:1 La Jolla campus.</p>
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
          <button class="pill-btn" id="btn-stuart">Stuart Collection 0 / 7</button>
          <div class="popover" id="popover-stuart">
            <h3>Stuart Collection Hunt</h3>
            <div id="stuart-list"></div>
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
          <div class="list-item"><span>Switch camera</span><span class="list-sub">V</span></div>
          <div class="list-item"><span>Campus map</span><span class="list-sub">M</span></div>
          <div class="list-item"><span>Hide HUD</span><span class="list-sub">H</span></div>
        </div>

        <div class="toast" id="discovery-toast">
          <h3 id="toast-title"></h3>
          <p id="toast-body"></p>
        </div>

        <div class="minimap-wrap" id="minimap-btn" title="Open campus map (M)">
          <canvas id="corner-minimap" width="164" height="164"></canvas>
          <div class="minimap-label">
            <span>Campus map (M)</span>
            <span>Fast travel</span>
          </div>
        </div>

        <div class="controls-hint">
          WASD Move · Shift Sprint · B Scooter · F Glide · V View · M Map · H Photo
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
    this.timePopover = document.getElementById('popover-time')!;
    this.helpPopover = document.getElementById('popover-help')!;
    this.soundBtn = document.getElementById('btn-sound') as HTMLButtonElement;
    this.viewBtn = document.getElementById('btn-view') as HTMLButtonElement;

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

    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      const m = btn.dataset.mode as MovementMode;
      this.modeButtons.set(m, btn);
      btn.addEventListener('click', () => {
        this.setActiveMode(m);
        this.cb.onModeChange(m);
      });
    });

    this.viewBtn.addEventListener('click', () => this.cb.onTogglePerspective());

    const timeBtn = document.getElementById('btn-time')!;
    timeBtn.addEventListener('click', () => {
      this.helpPopover.classList.remove('open');
      this.stuartPopover.classList.remove('open');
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
      this.stuartPopover.classList.toggle('open');
    });

    document.getElementById('btn-help')!.addEventListener('click', () => {
      this.timePopover.classList.remove('open');
      this.stuartPopover.classList.remove('open');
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

  private renderSwatches(): void {
    const setupGroup = (id: string, colors: string[], current: string, onPick: (c: string) => void) => {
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

  update(dt: number, px: number, pz: number, yaw: number): void {
    if (this.areaTimer > 0) {
      this.areaTimer -= dt;
      if (this.areaTimer <= 0) this.areaBannerEl.classList.remove('visible');
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('visible');
    }

    this.minimap.drawCorner(this.cornerCanvas, px, pz, yaw, this.stuart);
    if (this.isMapOpen) {
      this.minimap.drawFullMap(this.fullMapCanvas, px, pz, yaw, this.zones, this.stuart);
    }
  }
}
