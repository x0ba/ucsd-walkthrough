import * as THREE from 'three';
import './styles/main.css';
import type {
  CampusData,
  EmoteType,
  MovementMode,
  SourcesManifest,
  TerrainData,
  TimePreset,
} from './world/types';
import { TerrainSystem } from './world/terrain';
import { createProceduralTextures } from './world/textures';
import { BuildingSystem } from './world/buildings';
import { RoadsAndAreasSystem } from './world/roads';
import { TreeSystem } from './world/trees';
import { LandmarksSystem } from './world/landmarks';
import { AtmosphereSystem } from './world/atmosphere';
import { LivingCampusSystem } from './world/livingCampus';
import { TritonCharacter } from './player/character';
import { PlayerController } from './player/controller';
import { CameraSystem } from './player/camera';
import { AreaTracker, createCampusZones } from './ui/areas';
import { StuartHuntSystem } from './ui/stuartHunt';
import { MinimapRenderer } from './ui/minimap';
import { CampusSoundscape } from './audio/soundscape';
import { HudManager } from './ui/hud';
import { MultiplayerClient } from './multiplayer/network';
import { RemotePlayerManager } from './multiplayer/remotePlayers';

async function loadJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return (await res.json()) as T;
}

async function loadTerrainWithBin(): Promise<TerrainData> {
  const meta = await loadJson<TerrainData>('./data/terrain.json');
  if (meta.format === 'int16-bin') {
    const res = await fetch('./data/terrain.bin');
    if (!res.ok) throw new Error(`Failed to load ./data/terrain.bin: ${res.status}`);
    const buf = await res.arrayBuffer();
    const q = new Int16Array(buf);
    const scale = meta.scale ?? 0.02;
    const heights = new Array<number>(q.length);
    for (let i = 0; i < q.length; i++) {
      heights[i] = q[i] * scale;
    }
    return { ...meta, heights };
  }
  return meta;
}

function isTypingInInput(): boolean {
  const el = document.activeElement;
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  );
}

async function boot(): Promise<void> {
  const bootFill = document.getElementById('boot-fill')!;
  const bootStatus = document.getElementById('boot-status')!;
  const bootCurtain = document.getElementById('boot-curtain')!;

  const setProgress = (f: number, msg: string) => {
    bootFill.style.transform = `scaleX(${f})`;
    bootStatus.textContent = msg;
  };

  setProgress(0.18, 'Loading USGS LiDAR terrain & campus map');
  const [terrainData, campusData, sources] = await Promise.all([
    loadTerrainWithBin(),
    loadJson<CampusData>('./data/campus.json'),
    loadJson<SourcesManifest>('./data/sources.json').catch(() => undefined),
  ]);

  setProgress(0.45, 'Painting UC San Diego campus textures & coastline');

  const canvas = document.getElementById('campus-canvas') as HTMLCanvasElement;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    52,
    window.innerWidth / window.innerHeight,
    0.25,
    6800,
  );

  const textures = createProceduralTextures();
  const terrain = new TerrainSystem(terrainData);
  terrain.applyCampusGroundTexture(campusData, textures);
  scene.add(terrain.mesh, terrain.oceanMesh);

  const buildings = new BuildingSystem(campusData.buildings, terrain, textures);
  scene.add(buildings.group);

  const roadsAndAreas = new RoadsAndAreasSystem(
    campusData.roads,
    campusData.areas,
    terrain,
    textures,
  );
  scene.add(roadsAndAreas.group);

  const trees = new TreeSystem(campusData.trees, terrain, campusData.landmarks.sunGod, textures);
  scene.add(trees.group);

  setProgress(0.78, 'Sculpting Geisel Library & Stuart Collection');

  const landmarks = new LandmarksSystem(
    campusData,
    terrain,
    textures,
    buildings,
    roadsAndAreas.trolleyRoutes,
  );
  scene.add(landmarks.group);

  const living = new LivingCampusSystem(terrain, campusData.roads);
  scene.add(living.group);

  const atmosphere = new AtmosphereSystem(scene, renderer, camera);
  atmosphere.applyPreset('noon', terrain, buildings, landmarks);

  const character = new TritonCharacter();
  scene.add(character.group);

  const remotePlayers = new RemotePlayerManager();
  scene.add(remotePlayers.group);

  const player = new PlayerController(terrain);
  const cameraSys = new CameraSystem();
  const zones = createCampusZones(campusData.landmarks, buildings);
  const areaTracker = new AreaTracker(zones);
  const stuart = new StuartHuntSystem(campusData.landmarks, terrain, campusData.snakePath, buildings);
  scene.add(stuart.group);

  const minimap = new MinimapRenderer(campusData);
  const sound = new CampusSoundscape();

  let appState: 'title' | 'customizer' | 'playing' = 'title';
  let customizerYaw = 0.18;

  const TIME_LABELS: Record<TimePreset, string> = {
    golden: 'Golden hour',
    noon: 'La Jolla noon',
    gloom: 'June gloom',
    night: 'Triton night',
    live: 'Live La Jolla time',
  };
  const TIME_ORDER: TimePreset[] = ['golden', 'noon', 'gloom', 'night', 'live'];

  const setPreset = (preset: TimePreset) => {
    atmosphere.applyPreset(preset, terrain, buildings, landmarks);
    hud.setTimeLabel(TIME_LABELS[preset]);
  };

  const toggleMode = (target: MovementMode) => {
    player.mode = player.mode === target ? 'walk' : target;
    hud.setActiveMode(player.mode);
  };

  const togglePerspective = () => {
    cameraSys.perspective = cameraSys.perspective === 'third' ? 'first' : 'third';
    character.group.visible = cameraSys.perspective === 'third';
    hud.setPerspectiveLabel(cameraSys.perspective === 'first');
  };

  const triggerEmote = (emote: EmoteType) => {
    if (player.mode !== 'walk') {
      player.mode = 'walk';
      hud.setActiveMode('walk');
    }
    player.triggerEmote(emote);
  };

  let mpClient: MultiplayerClient | null = null;

  const hud = new HudManager(zones, stuart, minimap, {
    onPlay: () => {
      appState = 'playing';
      hud.enterGame();
      cameraSys.snapToGame(player, terrain, buildings);
    },
    onOpenCustomizer: () => {
      appState = 'customizer';
      customizerYaw = 0.18;
      // Stand on Library Walk facing south so the character faces camera with Geisel Library rising behind them
      player.teleport(1.8, 68, Math.PI, terrain, buildings);
      character.group.visible = true;
      cameraSys.snapToCustomizer(player, customizerYaw);
    },
    onCloseCustomizer: () => {
      appState = 'playing';
      player.teleport(2.4, 114, 0, terrain, buildings);
      cameraSys.snapToGame(player, terrain, buildings);
      const entered = areaTracker.update(2.4, 114);
      if (entered) hud.showAreaBanner(entered);
    },
    onAvatarChange: (cfg) => {
      character.applyConfig(cfg);
      mpClient?.setAvatar(cfg);
    },
    onModeChange: (m) => {
      player.mode = m;
    },
    onTogglePerspective: togglePerspective,
    onTimePresetChange: setPreset,
    onTeleport: (x, z, yaw) => {
      player.teleport(x, z, yaw, terrain, buildings);
      cameraSys.snapToGame(player, terrain, buildings);
      const entered = areaTracker.update(player.position.x, player.position.z);
      if (entered) {
        hud.showAreaBanner(entered);
        mpClient?.setZone(entered.name);
      }
    },
    onToggleSound: () => sound.toggle(),
    onJump: () => player.jump(),
    onTouchMove: (dx, dy) => player.setTouchMove(dx, dy),
    onNameChange: (name) => mpClient?.setDisplayName(name),
    onRoomChange: (roomId) => {
      if (!mpClient) return;
      mpClient.switchRoom(roomId);
      hud.appendChat(null, `Joined room "${mpClient.roomId}"`);
      hud.updateMultiplayerStatus(mpClient.roomId, remotePlayers.getSnapshots());
    },
    onCopyInvite: () => mpClient?.getShareUrl() || window.location.href,
    onSendChat: (text) => {
      if (!mpClient) return;
      const pkt = mpClient.sendChat(text);
      if (pkt) hud.appendChat(pkt.name, pkt.text);
    },
    onEmote: triggerEmote,
  }, sources);

  mpClient = new MultiplayerClient(hud.getAvatarConfig(), {
    onPeerProfile: (prof) => {
      const isNew = remotePlayers.upsertProfile(prof);
      if (isNew) {
        hud.appendChat(null, `${prof.name} arrived on campus`);
      }
      if (mpClient) {
        hud.updateMultiplayerStatus(mpClient.roomId, remotePlayers.getSnapshots());
      }
    },
    onPeerState: (st) => {
      remotePlayers.applyState(st);
    },
    onPeerLeave: (clientId, name) => {
      remotePlayers.removePeer(clientId);
      if (name) hud.appendChat(null, `${name} left campus`);
      if (mpClient) {
        hud.updateMultiplayerStatus(mpClient.roomId, remotePlayers.getSnapshots());
      }
    },
    onChat: (msg) => {
      remotePlayers.showChatBubble(msg.id, msg.text);
      hud.appendChat(msg.name, msg.text);
    },
    onStatusChange: (roomId) => {
      hud.updateMultiplayerStatus(roomId, remotePlayers.getSnapshots());
    },
  });

  hud.setMultiplayerIdentity(mpClient.displayName, mpClient.roomId);
  hud.appendChat(null, `Connected to ${mpClient.roomId === 'ucsd-campus' ? 'Public Campus' : mpClient.roomId}`);

  // Pointer & mouse look / drag orbit
  let dragging = false;
  let dragMoved = false;
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (appState === 'title') return;
    dragging = true;
    dragMoved = false;
    lastX = e.clientX;
    lastY = e.clientY;
  });

  window.addEventListener('pointermove', (e) => {
    if (document.pointerLockElement === canvas && appState === 'playing' && !hud.isMapOpen) {
      player.cameraYaw -= e.movementX * 0.0024;
      cameraSys.pitch = THREE.MathUtils.clamp(cameraSys.pitch + e.movementY * 0.0022, -0.45, 1.05);
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
    lastX = e.clientX;
    lastY = e.clientY;

    if (appState === 'customizer') {
      customizerYaw -= dx * 0.008;
    } else if (appState === 'playing') {
      player.cameraYaw -= dx * 0.0045;
      cameraSys.pitch = THREE.MathUtils.clamp(cameraSys.pitch + dy * 0.0038, -0.45, 1.05);
    }
  });

  window.addEventListener('pointerup', () => {
    if (
      dragging &&
      !dragMoved &&
      appState === 'playing' &&
      !hud.isMapOpen &&
      !isTypingInInput() &&
      window.innerWidth > 820
    ) {
      if (document.pointerLockElement !== canvas) {
        canvas.requestPointerLock?.();
      }
    }
    dragging = false;
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (appState !== 'playing' || cameraSys.perspective !== 'third') return;
      cameraSys.distance = THREE.MathUtils.clamp(cameraSys.distance + e.deltaY * 0.008, 3.2, 22);
    },
    { passive: true },
  );

  // Keyboard bindings
  window.addEventListener('keydown', (e) => {
    if (isTypingInInput()) {
      player.clearKeys();
      return;
    }
    if (appState !== 'playing') return;

    player.bindKey(e.code, true);
    if (e.repeat) return;

    if (e.code === 'Enter') {
      e.preventDefault();
      hud.focusChat();
      return;
    }

    if (e.code === 'Digit1') triggerEmote('wave');
    else if (e.code === 'Digit2') triggerEmote('cheer');
    else if (e.code === 'Digit3') triggerEmote('dance');
    else if (e.code === 'KeyB') toggleMode('scooter');
    else if (e.code === 'KeyF') toggleMode('glide');
    else if (e.code === 'KeyV') togglePerspective();
    else if (e.code === 'KeyM') hud.toggleMap();
    else if (e.code === 'KeyH') hud.togglePhotoMode();
    else if (e.code === 'KeyC') hud.openCustomizer();
    else if (e.code === 'KeyT') {
      const idx = (TIME_ORDER.indexOf(atmosphere.preset) + 1) % TIME_ORDER.length;
      setPreset(TIME_ORDER[idx]);
    } else if (e.code === 'Escape' && hud.isMapOpen) {
      hud.toggleMap(false);
    }
  });

  window.addEventListener('keyup', (e) => player.bindKey(e.code, false));
  window.addEventListener('blur', () => player.clearKeys());

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    atmosphere.resize(window.innerWidth, window.innerHeight);
  });

  // Render first frame before lifting curtain
  cameraSys.updateTitleFlyover(0.016, camera, (label, sub) => hud.setFlyoverLabel(label, sub));
  atmosphere.update(player.position, 0, terrain, landmarks);
  atmosphere.render(scene, camera);

  setProgress(1, 'Ready');
  requestAnimationFrame(() => {
    bootCurtain.classList.add('done');
    setTimeout(() => bootCurtain.remove(), 900);
  });

  // Expose debug hook for testing & verification
  (window as unknown as Record<string, unknown>).__ucsd = {
    player,
    terrain,
    buildings,
    camera,
    cameraSys,
    zones,
    stuart,
    mpClient,
    remotePlayers,
    setPreset,
    teleport: (x: number, z: number, yaw = 0) => {
      player.teleport(x, z, yaw, terrain, buildings);
      cameraSys.snapToGame(player, terrain, buildings);
    },
    enterGame: () => {
      appState = 'playing';
      hud.enterGame();
      cameraSys.snapToGame(player, terrain, buildings);
    },
  };

  let lastTime = performance.now();
  let elapsed = 0;

  const animate = (now: number) => {
    requestAnimationFrame(animate);
    const dt = Math.max(0.001, Math.min(0.05, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    if (appState === 'title') {
      character.group.position.copy(player.position);
      cameraSys.updateTitleFlyover(dt, camera, (label, sub) => hud.setFlyoverLabel(label, sub));
    } else if (appState === 'customizer') {
      player.update(dt, false, terrain, buildings, character);
      cameraSys.updateCustomizer(dt, camera, player, customizerYaw);
    } else {
      const canMove = !hud.isMapOpen && !isTypingInInput();
      character.group.visible = cameraSys.perspective === 'third';
      player.update(dt, canMove, terrain, buildings, character);
      cameraSys.updateInGame(dt, camera, player, terrain, buildings);

      const zone = areaTracker.update(player.position.x, player.position.z);
      if (zone) {
        hud.showAreaBanner(zone);
        mpClient?.setZone(zone.name);
      }

      stuart.update(dt, elapsed, player.position, (piece) => {
        sound.playDiscoverChime();
        hud.showDiscovery(piece);
      });

      sound.update(dt, player.currentSpeed, player.mode, player.grounded);
      mpClient?.publishState(
        player.position.x,
        player.position.y,
        player.position.z,
        player.characterYaw,
        player.currentSpeed,
        player.mode,
        player.grounded,
        player.turnRate,
        player.activeEmote,
      );
      hud.update(
        dt,
        player.position.x,
        player.position.z,
        player.cameraYaw,
        remotePlayers.getSnapshots(),
      );
    }

    trees.update(elapsed);
    roadsAndAreas.update(elapsed);
    remotePlayers.update(dt, camera.position);
    living.update(dt, elapsed, player.position, terrain);
    atmosphere.update(player.position, elapsed, terrain, landmarks);
    atmosphere.render(scene, camera);
  };

  requestAnimationFrame(animate);
}

boot().catch((err) => {
  const status = document.getElementById('boot-status');
  if (status) {
    status.textContent = `Could not launch UC San Diego Simulator: ${String(err)}`;
  }
  console.error(err);
});
