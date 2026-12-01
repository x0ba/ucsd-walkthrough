import * as THREE from 'three';
import './styles/main.css';
import type {
  CampusData,
  EmoteType,
  MovementMode,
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

  setProgress(0.18, 'Loading La Jolla terrain and campus map');
  const [terrainData, campusData] = await Promise.all([
    loadJson<TerrainData>('./data/terrain.json'),
    loadJson<CampusData>('./data/campus.json'),
  ]);

  setProgress(0.45, 'Constructing 1:1 UCSD terrain & campus geometry');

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
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    54,
    window.innerWidth / window.innerHeight,
    0.25,
    6500,
  );

  const terrain = new TerrainSystem(terrainData);
  terrain.applyCampusGroundTexture(campusData);
  scene.add(terrain.mesh, terrain.oceanMesh);

  const textures = createProceduralTextures();
  const buildings = new BuildingSystem(campusData.buildings, terrain, textures);
  scene.add(buildings.group);

  const roadsAndAreas = new RoadsAndAreasSystem(
    campusData.roads,
    campusData.areas,
    terrain,
    textures,
  );
  scene.add(roadsAndAreas.group);

  const trees = new TreeSystem(campusData.trees, terrain, campusData.landmarks.sunGod);
  scene.add(trees.group);

  setProgress(0.75, 'Sculpting Geisel Library & Stuart Collection');

  const landmarks = new LandmarksSystem(
    campusData,
    terrain,
    textures,
    buildings,
    roadsAndAreas.trolleyRoutes,
  );
  scene.add(landmarks.group);

  const living = new LivingCampusSystem(terrain);
  scene.add(living.group);

  const atmosphere = new AtmosphereSystem(scene);
  atmosphere.applyPreset('golden', terrain, buildings, landmarks);

  const character = new TritonCharacter();
  scene.add(character.group);

  const remotePlayers = new RemotePlayerManager();
  scene.add(remotePlayers.group);

  const player = new PlayerController(terrain);
  const cameraSys = new CameraSystem();
  const zones = createCampusZones(campusData.landmarks);
  const areaTracker = new AreaTracker(zones);
  const stuart = new StuartHuntSystem(campusData.landmarks, terrain);
  scene.add(stuart.group);

  const minimap = new MinimapRenderer(campusData);
  const sound = new CampusSoundscape();

  let appState: 'title' | 'customizer' | 'playing' = 'title';
  let customizerYaw = 0.25;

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
      cameraSys.snapToGame(player, terrain);
    },
    onOpenCustomizer: () => {
      appState = 'customizer';
      player.teleport(2, 48, 0, terrain);
      character.group.visible = true;
      cameraSys.snapToCustomizer(player, customizerYaw);
    },
    onCloseCustomizer: () => {
      appState = 'playing';
      cameraSys.snapToGame(player, terrain);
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
      player.teleport(x, z, yaw, terrain);
      cameraSys.snapToGame(player, terrain);
      const entered = areaTracker.update(x, z);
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
  });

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

  // Keyboard bindings (guarded when typing in name/room/chat inputs)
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
  });

  // Render first frame before lifting curtain
  cameraSys.updateTitleFlyover(0.016, camera, (label) => hud.setFlyoverLabel(label));
  atmosphere.update(player.position, 0, terrain, landmarks);
  renderer.render(scene, camera);

  setProgress(1, 'Ready');
  requestAnimationFrame(() => {
    bootCurtain.classList.add('done');
    setTimeout(() => bootCurtain.remove(), 900);
  });

  // Expose lightweight debug hook for verification
  (window as unknown as Record<string, unknown>).__ucsd = {
    player,
    mpClient,
    remotePlayers,
    setPreset,
    enterGame: () => {
      appState = 'playing';
      hud.enterGame();
      cameraSys.snapToGame(player, terrain);
    },
  };

  let lastTime = performance.now();
  let elapsed = 0;

  const animate = (now: number) => {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;

    if (appState === 'title') {
      character.group.position.copy(player.position);
      cameraSys.updateTitleFlyover(dt, camera, (label) => hud.setFlyoverLabel(label));
    } else if (appState === 'customizer') {
      player.update(dt, false, terrain, buildings, character);
      cameraSys.updateCustomizer(dt, camera, player, customizerYaw);
    } else {
      const canMove = !hud.isMapOpen && !isTypingInInput();
      player.update(dt, canMove, terrain, buildings, character);
      cameraSys.updateInGame(dt, camera, player, terrain);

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

    remotePlayers.update(dt, camera.position);
    living.update(dt, elapsed, player.position, terrain);
    atmosphere.update(player.position, elapsed, terrain, landmarks);
    renderer.render(scene, camera);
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
