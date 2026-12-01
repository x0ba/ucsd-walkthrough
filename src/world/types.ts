export type BuildingStyle =
  | 'brutalist'
  | 'sandstone'
  | 'terracotta'
  | 'modern'
  | 'athletic'
  | 'residential'
  | 'parking'
  | 'research';

export type EmoteType = 'wave' | 'cheer' | 'dance';

export interface CampusBuilding {
  name?: string;
  style: BuildingStyle;
  height: number;
  skipHero?: boolean;
  poly: [number, number][];
}

export type RoadKind = 'pedestrian' | 'footway' | 'cycleway' | 'road' | 'trolley';

export interface CampusRoad {
  kind: RoadKind;
  name?: string;
  pts: [number, number][];
}

export type AreaKind = 'lawn' | 'forest' | 'plaza' | 'water';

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
  trolleyStation: [number, number];
}

export interface CampusData {
  origin: { lat: number; lon: number };
  buildings: CampusBuilding[];
  roads: CampusRoad[];
  areas: CampusArea[];
  trees: [number, number][];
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
  heights: number[];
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
