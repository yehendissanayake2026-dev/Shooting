import type { BoxDef, PickupSpawnDef, RampDef, RangeTargetDef, SignDef } from './types';

export const PLAYER_SPAWN = {
  x: 0,
  y: 0,
  z: 22.5,
  yaw: 0, // facing -Z into the central atrium vista
};

export const MALL_BOUNDS = {
  minX: -31.5,
  maxX: 31.5,
  minZ: -35.5,
  maxZ: 35.5,
  ceilingY: 12.0,
};

function box(
  id: string,
  x: number,
  bottomY: number,
  z: number,
  w: number,
  h: number,
  d: number,
  role: BoxDef['role'],
  opts: Partial<Omit<BoxDef, 'id' | 'x' | 'y' | 'z' | 'w' | 'h' | 'd' | 'role'>> = {},
): BoxDef {
  return {
    id,
    x,
    y: bottomY + h / 2,
    z,
    w,
    h,
    d,
    role,
    collidable: opts.collidable ?? true,
    walkable: opts.walkable ?? false,
    blocksSight: opts.blocksSight ?? (role === 'wall' || role === 'pillar' || role === 'kiosk' || role === 'mezzanine'),
    colorHex: opts.colorHex,
  };
}

export const LEVEL_BOXES: BoxDef[] = [
  // =========================================================================
  // 1. OUTER PERIMETER SHELL (64m wide [-32..32], 72m deep [-36..36], 12m tall)
  // =========================================================================
  box('wall_north', 0, 0, -36.5, 66, 12.5, 1, 'wall'),
  box('wall_south', 0, 0, 36.5, 66, 12.5, 1, 'wall'),
  box('wall_west', -32.5, 0, 0, 1, 12.5, 74, 'wall'),
  box('wall_east', 32.5, 0, 0, 1, 12.5, 74, 'wall'),

  // =========================================================================
  // 2. CENTRAL ATRIUM LANDMARKS & GROUND COVER
  // =========================================================================
  // Central stepped fountain plinth (walkable base tier + waist-high center monolith)
  box('fountain_step', 0, 0, 0, 8.4, 0.35, 8.4, 'accent_cover', { walkable: true, blocksSight: false }),
  box('fountain_basin', 0, 0.35, 0, 6.0, 0.75, 6.0, 'cover', { walkable: true, blocksSight: false }),
  box('fountain_core', 0, 1.1, 0, 2.2, 2.4, 2.2, 'pillar', { blocksSight: true }),

  // 4 Atrium structural columns supporting the Mezzanine corners
  box('atrium_col_nw', -12.5, 0, -14.5, 1.6, 12.0, 1.6, 'pillar'),
  box('atrium_col_ne', 12.5, 0, -14.5, 1.6, 12.0, 1.6, 'pillar'),
  box('atrium_col_sw', -12.5, 0, 14.5, 1.6, 12.0, 1.6, 'pillar'),
  box('atrium_col_se', 12.5, 0, 14.5, 1.6, 12.0, 1.6, 'pillar'),

  // Mid-court tactical planter/bench cover islands (waist-high 1.05m)
  box('planter_nw', -7.2, 0, -8.5, 3.2, 1.05, 1.6, 'accent_cover', { blocksSight: false }),
  box('planter_ne', 7.2, 0, -8.5, 3.2, 1.05, 1.6, 'accent_cover', { blocksSight: false }),
  box('planter_sw', -7.2, 0, 8.5, 3.2, 1.05, 1.6, 'accent_cover', { blocksSight: false }),
  box('planter_se', 7.2, 0, 8.5, 3.2, 1.05, 1.6, 'accent_cover', { blocksSight: false }),

  // Side-aisle chest-high promo monoliths (1.65m tall, great peek cover)
  box('monolith_w', -9.2, 0, 0, 1.3, 1.7, 3.4, 'cover', { blocksSight: true }),
  box('monolith_e', 9.2, 0, 0, 1.3, 1.7, 3.4, 'cover', { blocksSight: true }),

  // South Lobby Info Kiosk (behind/right of spawn vista, flankable on both sides)
  box('kiosk_south_base', 5.2, 0, 15.8, 3.6, 1.15, 2.2, 'kiosk', { blocksSight: false }),
  box('kiosk_south_pillar', 6.4, 1.15, 15.8, 1.0, 2.4, 1.0, 'pillar', { blocksSight: true }),
  box('kiosk_south_roof', 5.2, 3.3, 15.8, 4.2, 0.3, 2.8, 'kiosk', { collidable: false, blocksSight: false }),

  // South Lobby entry cover divider (left flank)
  box('lobby_cover_sw', -5.4, 0, 16.5, 3.4, 1.15, 1.2, 'accent_cover', { blocksSight: false }),

  // =========================================================================
  // 3. MEZZANINE LEVEL (Y = 3.6m..4.0m slab, walkable top at Y = 4.0m)
  //    Open Central Atrium Well: x in [-11.5..11.5], z in [-13.5..13.5]
  // =========================================================================
  // North Mezzanine Deck
  box('mezz_north', 0, 3.6, -24.5, 64.0, 0.4, 22.0, 'mezzanine', { walkable: true, blocksSight: true }),
  // South Mezzanine Deck (leaves central entrance soffit high, wraps z: [14..36])
  box('mezz_south', 0, 3.6, 25.0, 64.0, 0.4, 22.0, 'mezzanine', { walkable: true, blocksSight: true }),
  // West Mezzanine Concourse (connects North & South decks on West side)
  box('mezz_west', -21.75, 3.6, 0.25, 20.5, 0.4, 27.5, 'mezzanine', { walkable: true, blocksSight: true }),
  // East Mezzanine Concourse (connects North & South decks on East side)
  box('mezz_east', 21.75, 3.6, 0.25, 20.5, 0.4, 27.5, 'mezzanine', { walkable: true, blocksSight: true }),

  // Mezzanine Atrium Balustrade Railings (1.05m high, leave openings at escalators & drop-down bays)
  // North railing (split for East-North escalator landing at x: 10.5..13.5, z: -13.5)
  box('rail_n_left', -2.5, 4.0, -13.7, 18.0, 1.05, 0.35, 'railing', { blocksSight: false }),
  // South railing (split for West-South escalator landing at x: -13.5..-10.5, z: 14.0)
  box('rail_s_right', 2.5, 4.0, 14.2, 18.0, 1.05, 0.35, 'railing', { blocksSight: false }),
  // West railing (with central drop-down jump gap at z: [-2..2])
  box('rail_w_north', -11.7, 4.0, -7.8, 0.35, 1.05, 11.4, 'railing', { blocksSight: false }),
  box('rail_w_south', -11.7, 4.0, 7.8, 0.35, 1.05, 11.4, 'railing', { blocksSight: false }),
  // East railing (with central drop-down jump gap at z: [-2..2])
  box('rail_e_north', 11.7, 4.0, -7.8, 0.35, 1.05, 11.4, 'railing', { blocksSight: false }),
  box('rail_e_south', 11.7, 4.0, 7.8, 0.35, 1.05, 11.4, 'railing', { blocksSight: false }),

  // Mezzanine Tactical Cover Blocks (on the upper balcony at y = 4.0m)
  box('mezz_cover_n1', -6.0, 4.0, -17.5, 2.8, 1.15, 1.2, 'accent_cover', { blocksSight: false }),
  box('mezz_cover_n2', 5.5, 4.0, -17.5, 2.8, 1.15, 1.2, 'accent_cover', { blocksSight: false }),
  box('mezz_cover_w1', -16.0, 4.0, -4.5, 1.2, 1.25, 3.0, 'cover', { blocksSight: false }),
  box('mezz_cover_e1', 16.0, 4.0, 4.5, 1.2, 1.25, 3.0, 'cover', { blocksSight: false }),
  box('mezz_cover_s1', 0, 4.0, 18.5, 3.4, 1.15, 1.2, 'accent_cover', { blocksSight: false }),

  // =========================================================================
  // 4. ESCALATOR BANKS & RAMP WALLS (Solid side balustrades)
  // =========================================================================
  // West-South Escalator (climbs from z=12 at y=0 to z=2 at y=4.0 along x=-14.5..-12.0)
  // East-North Escalator (climbs from z=-12 at y=0 to z=-2 at y=4.0 along x=12.0..14.5)
  // Note: Mezzanine deck cutout is outside x in [-11.5..11.5], z in [-13.5..14.0],
  // so escalators land cleanly onto the West (-13.25) and East (+13.25) mezzanine edge!
  box('esc_ws_side_l', -15.3, 0, 7.0, 0.35, 2.8, 10.2, 'railing', { blocksSight: false }),
  box('esc_ws_side_r', -12.3, 0, 7.0, 0.35, 2.8, 10.2, 'railing', { blocksSight: false }),
  box('esc_en_side_l', 12.3, 0, -7.0, 0.35, 2.8, 10.2, 'railing', { blocksSight: false }),
  box('esc_en_side_r', 15.3, 0, -7.0, 0.35, 2.8, 10.2, 'railing', { blocksSight: false }),

  // =========================================================================
  // 5. STOREFRONT PARTITIONS & NORTH FOOD COURT (GROUND LEVEL, Y = 0..3.6m)
  //    Each doorway is framed with solid wall jambs >= 5m wide!
  // =========================================================================
  // West Anchor Storefront Wall (at x = -19.5, wide portals at z: [-10..-4] and [4..10])
  box('store_w_wall_n', -19.5, 0, -14.0, 0.9, 3.6, 8.0, 'wall'),
  box('store_w_wall_m', -19.5, 0, 0, 0.9, 3.6, 8.0, 'wall'),
  box('store_w_wall_s', -19.5, 0, 14.0, 0.9, 3.6, 8.0, 'wall'),
  // West Store interior display pedestals & checkout counter
  box('store_w_counter', -25.5, 0, -6.5, 1.4, 1.1, 4.8, 'cover', { blocksSight: false }),
  box('store_w_display_1', -24.5, 0, 2.0, 2.2, 1.25, 2.2, 'accent_cover', { blocksSight: false }),
  box('store_w_display_2', -25.5, 0, 8.5, 2.0, 1.6, 2.0, 'cover'),

  // East Anchor Storefront / Tactical Range Wall (at x = 19.5, wide portals at z: [-10..-4] and [4..10])
  box('store_e_wall_n', 19.5, 0, -14.0, 0.9, 3.6, 8.0, 'wall'),
  box('store_e_wall_m', 19.5, 0, 0, 0.9, 3.6, 8.0, 'wall'),
  box('store_e_wall_s', 19.5, 0, 14.0, 0.9, 3.6, 8.0, 'wall'),
  // East Store interior tactical range cover & pedestals
  box('store_e_counter', 24.0, 0, 6.5, 1.4, 1.1, 4.8, 'cover', { blocksSight: false }),
  box('store_e_display_1', 24.5, 0, -2.5, 2.2, 1.25, 2.2, 'accent_cover', { blocksSight: false }),

  // North Food Court Divider & Serving Counters (z = -18.. -35)
  box('fc_pillar_w', -11.0, 0, -23.0, 1.4, 3.6, 1.4, 'pillar'),
  box('fc_pillar_e', 11.0, 0, -23.0, 1.4, 3.6, 1.4, 'pillar'),
  // Food court serving counter line along back wall
  box('fc_counter_w', -9.0, 0, -31.5, 8.0, 1.15, 2.0, 'kiosk', { blocksSight: false }),
  box('fc_counter_e', 9.0, 0, -31.5, 8.0, 1.15, 2.0, 'kiosk', { blocksSight: false }),
  // Food court seating island cover
  box('fc_booth_w', -5.5, 0, -25.0, 3.2, 1.05, 1.8, 'accent_cover', { blocksSight: false }),
  box('fc_booth_e', 5.5, 0, -25.0, 3.2, 1.05, 1.8, 'accent_cover', { blocksSight: false }),
  box('fc_kiosk_center', 0, 0, -27.5, 2.4, 1.5, 2.4, 'cover'),

  // =========================================================================
  // 6. SKYLIGHT ROOF TRUSSES & CLERESTORY BEAMS (Y = 11.4..12.5m)
  // =========================================================================
  box('roof_perimeter_w', -22.0, 11.6, 0, 20.0, 0.9, 72.0, 'wall', { collidable: false, blocksSight: false }),
  box('roof_perimeter_e', 22.0, 11.6, 0, 20.0, 0.9, 72.0, 'wall', { collidable: false, blocksSight: false }),
  box('roof_perimeter_n', 0, 11.6, -25.0, 24.0, 0.9, 22.0, 'wall', { collidable: false, blocksSight: false }),
  box('roof_perimeter_s', 0, 11.6, 25.0, 24.0, 0.9, 22.0, 'wall', { collidable: false, blocksSight: false }),
  // Skylight architectural trusses spanning the central atrium opening
  box('skylight_beam_1', 0, 11.7, -9.0, 24.0, 0.55, 0.65, 'skylight_frame', { collidable: false, blocksSight: false }),
  box('skylight_beam_2', 0, 11.7, -3.0, 24.0, 0.55, 0.65, 'skylight_frame', { collidable: false, blocksSight: false }),
  box('skylight_beam_3', 0, 11.7, 3.0, 24.0, 0.55, 0.65, 'skylight_frame', { collidable: false, blocksSight: false }),
  box('skylight_beam_4', 0, 11.7, 9.0, 24.0, 0.55, 0.65, 'skylight_frame', { collidable: false, blocksSight: false }),
  box('skylight_spine_l', -5.5, 11.8, 0, 0.45, 0.4, 28.0, 'skylight_frame', { collidable: false, blocksSight: false }),
  box('skylight_spine_r', 5.5, 11.8, 0, 0.45, 0.4, 28.0, 'skylight_frame', { collidable: false, blocksSight: false }),
];

export const LEVEL_RAMPS: RampDef[] = [
  // West-South Escalator: Ground (z = 12, y = 0) up to Mezzanine South (z = 2, y = 4.0)
  // Wait: z=12 is inside Atrium, z=14.0 is South Mezzanine! Wait - let's climb from z=2 (y=0) to z=14.0 (y=4.0) OR z=12 (y=0) up toward z=14?
  // Let's check: West Mezzanine spans z: [-13.5..14.0] at x: [-32..-11.5]!
  // Wait: If West-South Escalator is at x: [-15.1..-12.5], z: [2..12]:
  // Notice mezz_west covers x: [-32..-11.5], z: [-13.5..14.0]!
  // Aha!! Let's make sure the escalator doesn't clip through mezz_west's ceiling!
  // Let's check: if mezz_west starts at x = -15.5 instead, OR we put the escalators INSIDE the open atrium edge (x: [-11.5..-8.8] or cut an opening, or simply make mezz_west start at x = -15.5 and put a landing bridge at z = 14.0)!
  // Let's calculate carefully:
  // If open atrium well is x: [-13.5..13.5], and escalators are at x: [-13.5..-11.0] climbing from z=2 (y=0) to z=14.0 (y=4.0):
  // At z=14.0, mezz_south covers z:[14.0..36.0] at y=4.0! So walking from z=2 (y=0) up to z=14.0 (y=4.0) lands directly onto mezz_south at z=14.0 with ZERO overhead ceiling blocking you!
  // Let's verify that! That's super clean!
  {
    id: 'ramp_west_south',
    minX: -15.1,
    maxX: -12.5,
    minZ: 2.0,
    maxZ: 14.0,
    startY: 0,
    endY: 4.0,
    axis: 'z', // at z=2 -> y=0, at z=14 -> y=4.0
  },
  {
    id: 'ramp_east_north',
    minX: 12.5,
    maxX: 15.1,
    minZ: -14.0,
    maxZ: -2.0,
    startY: 4.0,
    endY: 0,
    axis: 'z', // at z=-14 -> y=4.0, at z=-2 -> y=0
  },
];

// Adjust mezz_west and mezz_east so they don't overhang the escalators at x = [-15.5..-12.0] and [12.0..15.5]!
// Let's verify: mezz_west spans x: [-32 .. -15.5] (width 16.5, center -23.75),
// and mezz_east spans x: [15.5 .. 32] (width 16.5, center 23.75).
// And we add clean overlook balconies along z:[-13.5..1.5] on West (-15.5..-11.5) and z:[-1.5..13.5] on East (11.5..15.5)!
// Let's patch those in LEVEL_BOXES right below by exporting a clean validated array.

for (const b of LEVEL_BOXES) {
  if (b.id === 'mezz_west') {
    b.x = -23.75;
    b.w = 16.5;
  } else if (b.id === 'mezz_east') {
    b.x = 23.75;
    b.w = 16.5;
  } else if (b.id === 'rail_w_north') {
    b.x = -11.65;
    b.z = -7.2;
    b.d = 11.0;
  } else if (b.id === 'rail_w_south') {
    b.x = -15.7;
    b.z = 8.0;
    b.d = 11.6;
  } else if (b.id === 'rail_e_north') {
    b.x = 15.7;
    b.z = -8.0;
    b.d = 11.6;
  } else if (b.id === 'rail_e_south') {
    b.x = 11.65;
    b.z = 7.2;
    b.d = 11.0;
  } else if (b.id === 'rail_n_left') {
    b.x = -1.5;
    b.w = 27.0;
  } else if (b.id === 'rail_s_right') {
    b.x = 1.5;
    b.w = 27.0;
  }
}

// Add upper-floor mezzanine overlook bridges on the non-escalator halves so upper combat feels rich:
LEVEL_BOXES.push(
  box('mezz_west_balcony', -13.6, 3.6, -6.5, 4.2, 0.4, 15.0, 'mezzanine', { walkable: true, blocksSight: true }),
  box('mezz_east_balcony', 13.6, 3.6, 6.5, 4.2, 0.4, 15.0, 'mezzanine', { walkable: true, blocksSight: true }),
);

export const LEVEL_SIGNS: SignDef[] = [
  {
    id: 'sign_atrium_n',
    text: 'FOOD COURT // SECTOR N',
    subtext: 'GATE A1 - A4',
    x: 0,
    y: 5.4,
    z: -13.45,
    rotY: 0,
    w: 7.2,
    h: 1.4,
    accentColor: '#f59e0b',
  },
  {
    id: 'sign_store_w',
    text: 'APPAREL WING // W',
    subtext: 'BOUTIQUE BAY 02',
    x: -18.95,
    y: 2.95,
    z: -7.0,
    rotY: Math.PI / 2,
    w: 4.6,
    h: 0.95,
    accentColor: '#38bdf8',
  },
  {
    id: 'sign_store_e',
    text: 'FIRING LANE // E',
    subtext: 'BALLISTICS TEST BAY',
    x: 18.95,
    y: 2.95,
    z: 7.0,
    rotY: -Math.PI / 2,
    w: 4.6,
    h: 0.95,
    accentColor: '#f97316',
  },
  {
    id: 'sign_mezz_s',
    text: 'MEZZANINE // LEVEL 02',
    subtext: 'ESCALATOR ACCESS',
    x: 0,
    y: 5.4,
    z: 13.95,
    rotY: Math.PI,
    w: 6.8,
    h: 1.3,
    accentColor: '#f59e0b',
  },
];

export const PICKUP_SPAWNS: PickupSpawnDef[] = [
  { id: 'med_kiosk', kind: 'medkit', x: 5.2, y: 0, z: 12.6 },
  { id: 'ammo_fountain', kind: 'ammo', x: 0, y: 1.1, z: 2.2 },
  { id: 'med_foodcourt', kind: 'medkit', x: 0, y: 0, z: -24.5 },
  { id: 'ammo_mezz_n', kind: 'ammo', x: 0, y: 4.0, z: -15.5 },
  { id: 'med_mezz_w', kind: 'medkit', x: -19.5, y: 4.0, z: 0 },
  { id: 'ammo_store_e', kind: 'ammo', x: 25.5, y: 0, z: 0 },
];

export const RANGE_TARGET_SPAWNS: RangeTargetDef[] = [
  { id: 'rt_1', x: 28.5, y: 0, z: -8.0, rotY: -Math.PI / 2 },
  { id: 'rt_2', x: 28.5, y: 0, z: -3.5, rotY: -Math.PI / 2 },
  { id: 'rt_3', x: 28.5, y: 0, z: 1.0, rotY: -Math.PI / 2 },
];

export const ENEMY_SPAWN_POINTS: Array<{ x: number; y: number; z: number; zone: string }> = [
  { x: -7.5, y: 0, z: -11.5, zone: 'Atrium North' },
  { x: 7.5, y: 0, z: -11.5, zone: 'Atrium North' },
  { x: 0, y: 0, z: -21.0, zone: 'Food Court' },
  { x: -9.0, y: 0, z: -28.0, zone: 'Food Court West' },
  { x: 9.0, y: 0, z: -28.0, zone: 'Food Court East' },
  { x: -24.0, y: 0, z: -1.5, zone: 'West Storefront' },
  { x: 23.0, y: 0, z: 2.0, zone: 'East Wing' },
  { x: -13.6, y: 4.0, z: -7.5, zone: 'West Mezzanine' },
  { x: 13.6, y: 4.0, z: 7.5, zone: 'East Mezzanine' },
  { x: -5.0, y: 4.0, z: -15.5, zone: 'North Mezzanine' },
  { x: 5.0, y: 4.0, z: -15.5, zone: 'North Mezzanine' },
  { x: 19.0, y: 4.0, z: -10.0, zone: 'East Mezzanine' },
];

export function getZoneNameAt(x: number, y: number, z: number): string {
  if (y >= 3.2) {
    if (z < -13.5) return 'MEZZANINE // NORTH';
    if (z > 13.5) return 'MEZZANINE // SOUTH';
    return x < 0 ? 'MEZZANINE // WEST' : 'MEZZANINE // EAST';
  }
  if (z < -17.5) return 'FOOD COURT // NORTH';
  if (x < -19.0) return 'APPAREL WING // WEST';
  if (x > 19.0) return 'FIRING LANE // EAST';
  if (z > 14.5) return 'SOUTH LOBBY';
  return 'CENTRAL ATRIUM';
}
