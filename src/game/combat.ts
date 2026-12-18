import type { EnemyArchetype, WeaponId, WeaponRuntimeState, WeaponSpec } from './types';

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  carbine: {
    id: 'carbine',
    key: '1',
    name: 'MK-IV CARBINE',
    role: 'Auto Rifle · Mid-Range',
    damage: 26,
    headshotMult: 2.0,
    pellets: 1,
    spreadRad: 0.011,
    fireInterval: 0.105,
    reloadTime: 1.35,
    magSize: 30,
    reserveMax: 150,
    automatic: true,
    recoilPitch: 0.016,
    recoilKick: 0.055,
    range: 90,
    hitstop: 0.02,
  },
  shotgun: {
    id: 'shotgun',
    key: '2',
    name: 'BREACHER-12',
    role: 'Pump Shotgun · Close Quarters',
    damage: 16,
    headshotMult: 1.65,
    pellets: 8,
    spreadRad: 0.055,
    fireInterval: 0.68,
    reloadTime: 1.65,
    magSize: 6,
    reserveMax: 36,
    automatic: false,
    recoilPitch: 0.055,
    recoilKick: 0.14,
    range: 42,
    hitstop: 0.045,
  },
  sidearm: {
    id: 'sidearm',
    key: '3',
    name: 'P-9 SIDEARM',
    role: 'Precision Pistol · High Mobility',
    damage: 34,
    headshotMult: 2.25,
    pellets: 1,
    spreadRad: 0.004,
    fireInterval: 0.19,
    reloadTime: 1.0,
    magSize: 12,
    reserveMax: 84,
    automatic: false,
    recoilPitch: 0.024,
    recoilKick: 0.07,
    range: 85,
    hitstop: 0.025,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['carbine', 'shotgun', 'sidearm'];

export interface EnemyArchetypeConfig {
  archetype: EnemyArchetype;
  label: string;
  maxHp: number;
  speed: number;
  preferredDist: number;
  windupSec: number;
  cooldownSec: number;
  damage: number;
  scoreValue: number;
  bodyRadius: number;
  headRadius: number;
  bodyCenterY: number;
  headCenterY: number;
}

export const ENEMY_CONFIGS: Record<EnemyArchetype, EnemyArchetypeConfig> = {
  striker: {
    archetype: 'striker',
    label: 'STRIKER',
    maxHp: 80,
    speed: 3.8,
    preferredDist: 14,
    windupSec: 0.45,
    cooldownSec: 1.45,
    damage: 11,
    scoreValue: 120,
    bodyRadius: 0.52,
    headRadius: 0.28,
    bodyCenterY: 1.05,
    headCenterY: 1.72,
  },
  rusher: {
    archetype: 'rusher',
    label: 'RUSHER',
    maxHp: 60,
    speed: 6.1,
    preferredDist: 2.6,
    windupSec: 0.36,
    cooldownSec: 0.95,
    damage: 16,
    scoreValue: 150,
    bodyRadius: 0.48,
    headRadius: 0.28,
    bodyCenterY: 1.0,
    headCenterY: 1.66,
  },
  sentinel: {
    archetype: 'sentinel',
    label: 'SENTINEL',
    maxHp: 175,
    speed: 2.3,
    preferredDist: 19,
    windupSec: 0.65,
    cooldownSec: 2.1,
    damage: 22,
    scoreValue: 260,
    bodyRadius: 0.66,
    headRadius: 0.31,
    bodyCenterY: 1.15,
    headCenterY: 1.92,
  },
};

export interface WaveDefinition {
  wave: number;
  title: string;
  strikers: number;
  rushers: number;
  sentinels: number;
  aggressionMult: number;
  speedMult: number;
}

export const MAX_WAVES = 5;

export function getWaveDefinition(wave: number): WaveDefinition {
  const clamped = Math.max(1, Math.min(MAX_WAVES, wave));
  switch (clamped) {
    case 1:
      return {
        wave: 1,
        title: 'ATRIUM BREACH',
        strikers: 3,
        rushers: 1,
        sentinels: 0,
        aggressionMult: 0.9,
        speedMult: 0.92,
      };
    case 2:
      return {
        wave: 2,
        title: 'CONCOURSE SWEEP',
        strikers: 3,
        rushers: 2,
        sentinels: 1,
        aggressionMult: 1.0,
        speedMult: 1.0,
      };
    case 3:
      return {
        wave: 3,
        title: 'MEZZANINE OVERWATCH',
        strikers: 4,
        rushers: 3,
        sentinels: 1,
        aggressionMult: 1.08,
        speedMult: 1.05,
      };
    case 4:
      return {
        wave: 4,
        title: 'FOOD COURT LOCKDOWN',
        strikers: 4,
        rushers: 4,
        sentinels: 2,
        aggressionMult: 1.15,
        speedMult: 1.1,
      };
    default:
      return {
        wave: 5,
        title: 'FINAL CLEARANCE',
        strikers: 5,
        rushers: 4,
        sentinels: 3,
        aggressionMult: 1.25,
        speedMult: 1.16,
      };
  }
}

export function createInitialWeaponStates(): Record<WeaponId, WeaponRuntimeState> {
  return {
    carbine: { mag: WEAPON_SPECS.carbine.magSize, reserve: 120 },
    shotgun: { mag: WEAPON_SPECS.shotgun.magSize, reserve: 24 },
    sidearm: { mag: WEAPON_SPECS.sidearm.magSize, reserve: 60 },
  };
}

export function applyReload(
  state: WeaponRuntimeState,
  spec: WeaponSpec,
): { next: WeaponRuntimeState; reloaded: number } {
  const needed = spec.magSize - state.mag;
  if (needed <= 0 || state.reserve <= 0) {
    return { next: { ...state }, reloaded: 0 };
  }
  const amount = Math.min(needed, state.reserve);
  return {
    next: {
      mag: state.mag + amount,
      reserve: state.reserve - amount,
    },
    reloaded: amount,
  };
}

export function computeShotDamage(spec: WeaponSpec, isHeadshot: boolean, distance: number): number {
  const falloff = distance > spec.range * 0.65
    ? Math.max(0.45, 1 - (distance - spec.range * 0.65) / (spec.range * 0.55))
    : 1.0;
  const mult = isHeadshot ? spec.headshotMult : 1.0;
  return Math.round(spec.damage * mult * falloff);
}
