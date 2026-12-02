export type BuildingStyle =
  | 'brutalist_fins'
  | 'revelle_modern'
  | 'plaza_stucco_glass'
  | 'engineering_concrete'
  | 'lab_curtainwall'
  | 'lln_modern'
  | 'erc_coastal_stucco'
  | 'campus_residential'
  | 'la_jolla_home'
  | 'athletic_arena'
  | 'parking_deck'
  | 'hospital_tower'
  | 'salk_kahn'
  | 'price_stucco'
  | 'glass_pavilion'
  | 'brf_louver_lab'
  | 'sixth_ntplln'
  | 'eighth_tdlln'
  | 'marshall_rwn'
  | 'seventh_village'
  | 'revelle_fleet_dorm'
  | 'performing_arts';

export type EmoteType = 'wave' | 'cheer' | 'dance';

export interface CampusBuilding {
  name?: string;
  style: BuildingStyle;
  height: number;
  minHeight?: number;
  skipHero?: boolean;
  roofColor?: string;
  roof?: 'flat' | 'hipped' | 'vault';
  roofRise?: number;
  upperTier?: { poly: [number, number][]; height: number };
  wallColor?: string;
  trimColor?: string;
  accentColor?: string;
  glassColor?: string;
  groundLobby?: boolean;
  poly: [number, number][];
  holes?: [number, number][][];
}

export type RoadKind =
  | 'arterial'
  | 'campus_road'
  | 'service'
  | 'pedestrian'
  | 'footway'
  | 'steps'
  | 'cycleway'
  | 'trolley';

export interface CampusRoad {
  kind: RoadKind;
  name?: string;
  width?: number;
  bridge?: boolean;
  layer?: number;
  stepCount?: number;
  pts: [number, number][];
}

export type AreaKind = 'lawn' | 'forest' | 'plaza' | 'water' | 'parking' | 'court' | 'track';

export interface CampusArea {
  kind: AreaKind;
  name?: string;
  poly: [number, number][];
}

export interface CampusLandmarks {
  geisel: [number, number];
  sunGod: [number, number];
  fallenStar: [number, number];
  jacobsHall: [number, number];
  bear: [number, number];
  silentTree: [number, number];
  violetV: [number, number];
  geiselMemorial: [number, number];
  priceCenter: [number, number];
  priceFountain: [number, number];
  rimacArena: [number, number];
  rimacField: [number, number];
  centerHall: [number, number];
  epstein: [number, number];
  trolleyStation: [number, number];
  trolleyHeading: number;
  revelleFountain?: [number, number];
  kingTriton?: [number, number];
  laJollaProject?: [number, number];
  vicesVirtues?: [number, number];
  whatHathGodWrought?: [number, number];
  redShoe?: [number, number];
  greenTable?: [number, number];
  singingTree?: [number, number];
  talkingTree?: [number, number];
  standing?: [number, number];
  unda?: [number, number];
  kahnop?: [number, number];
  sojournerTruth?: [number, number];
  revelleAnchor?: [number, number];
  salkPlaza?: [number, number];
  tritonTrack?: [number, number];
  colleges: Record<string, [number, number]>;
  libraryWalkPts: [number, number][];
}

/** [x, z, heightMeters, crownRadiusMeters, speciesCode(0=euc,1=pine/oak,2=palm,3=ornamental)] */
export type CampusTree = [number, number, number, number, number];

export interface CampusData {
  origin: { lat: number; lon: number };
  buildings: CampusBuilding[];
  roads: CampusRoad[];
  areas: CampusArea[];
  trees: CampusTree[];
  landmarks: CampusLandmarks;
  snakePath: [number, number][];
}

export interface TerrainData {
  cols: number;
  rows: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  originElev: number;
  scale?: number;
  format?: 'int16-bin';
  heights: number[];
}

export interface SourcesManifest {
  lidarReturns: number;
  lidarNodes: number;
  lidarDataset: string;
  groundImageTiles?: number;
  groundImageSource: string;
  osmElements: number;
  buildingsCount: number;
  lidarHeightBuildingsCount: number;
  routesCount: number;
  areasCount: number;
  treesCount: number;
  referenceImagesCount?: number;
  referenceSourceUrls?: number;
  referenceImageSource?: string;
}

export type TimePreset = 'golden' | 'noon' | 'gloom' | 'night' | 'live';
export type MovementMode = 'walk' | 'scooter' | 'glide';
export type CameraPerspective = 'third' | 'first';
export type HatStyle = 'none' | 'cap' | 'sunhat' | 'beanie' | 'headphones';

export interface AvatarConfig {
  hoodieColor: string;
  accentColor: string;
  skinTone: string;
  hairColor: string;
  hat: HatStyle;
}

export interface CampusZone {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  spawnX: number;
  spawnZ: number;
  yaw: number;
}

export interface StuartPiece {
  id: string;
  name: string;
  artist: string;
  year: string;
  note: string;
  x: number;
  z: number;
  discoverRadius: number;
  spawnX: number;
  spawnZ: number;
  yaw: number;
}
