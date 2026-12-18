export type GameState = 'title' | 'playing' | 'paused' | 'gameover';

export type WeaponId = 'carbine' | 'shotgun' | 'sidearm';

export type EnemyArchetype = 'striker' | 'rusher' | 'sentinel';

export type BoxRole =
  | 'floor'
  | 'wall'
  | 'pillar'
  | 'cover'
  | 'accent_cover'
  | 'mezzanine'
  | 'railing'
  | 'kiosk'
  | 'skylight_frame'
  | 'glass'
  | 'sign_backing';

export interface BoxDef {
  id: string;
  x: number;
  y: number; // center Y
  z: number;
  w: number; // size X
  h: number; // size Y
  d: number; // size Z
  role: BoxRole;
  collidable: boolean;
  walkable?: boolean;
  blocksSight?: boolean;
  colorHex?: number;
}

export interface RampDef {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startY: number;
  endY: number;
  /** 'z' means height interpolates from startY at minZ to endY at maxZ; 'x' means minX to maxX */
  axis: 'x' | 'z';
}

export interface SignDef {
  id: string;
  text: string;
  subtext?: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  w: number;
  h: number;
  accentColor: string;
}

export interface PickupSpawnDef {
  id: string;
  kind: 'medkit' | 'ammo';
  x: number;
  y: number;
  z: number;
}

export interface RangeTargetDef {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export interface WeaponSpec {
  id: WeaponId;
  key: '1' | '2' | '3';
  name: string;
  role: string;
  damage: number;
  headshotMult: number;
  pellets: number;
  spreadRad: number;
  fireInterval: number; // seconds
  reloadTime: number; // seconds
  magSize: number;
  reserveMax: number;
  automatic: boolean;
  recoilPitch: number;
  recoilKick: number;
  range: number;
  hitstop: number;
}

export interface WeaponRuntimeState {
  mag: number;
  reserve: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  stamina: number;
  score: number;
  bestScore: number;
  wave: number;
  maxWaves: number;
  enemiesRemaining: number;
  kills: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  elapsedSec: number;
  activeWeapon: WeaponId;
  weapons: Record<WeaponId, WeaponRuntimeState>;
  isReloading: boolean;
  reloadProgress: number; // 0..1
  crouching: boolean;
  sprinting: boolean;
  pointerLocked: boolean;
  waveBannerText: string | null;
  hitMarkerKind: 'none' | 'body' | 'head' | 'kill';
  damageFlash: number; // 0..1
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  enemyBlips: Array<{ x: number; z: number; archetype: EnemyArchetype }>;
  zoneName: string;
}

export interface RunSummary {
  victory: boolean;
  score: number;
  bestScore: number;
  waveReached: number;
  maxWaves: number;
  kills: number;
  headshots: number;
  accuracyPct: number;
  clearTimeSec: number;
}
