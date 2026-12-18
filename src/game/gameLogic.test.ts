import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENEMY_SPAWN_POINTS,
  LEVEL_BOXES,
  LEVEL_RAMPS,
  PICKUP_SPAWNS,
  PLAYER_SPAWN,
  getZoneNameAt,
} from './levelData';
import {
  castRayAgainstBoxes,
  getFloorSupportAt,
  hasLineOfSight,
  rayIntersectsSphere,
  resolveCylinderCollisions,
} from './physics';
import {
  WEAPON_SPECS,
  applyReload,
  computeShotDamage,
  createInitialWeaponStates,
  getWaveDefinition,
} from './combat';

test('player spawn is unobstructed and faces a clear atrium sightline', () => {
  const res = resolveCylinderCollisions(
    PLAYER_SPAWN.x,
    PLAYER_SPAWN.z,
    PLAYER_SPAWN.y,
    1.8,
    0.38,
    LEVEL_BOXES,
  );
  assert.equal(res.collided, false);
  assert.equal(res.x, PLAYER_SPAWN.x);
  assert.equal(res.z, PLAYER_SPAWN.z);

  // Check forward sightline (-Z direction) at eye height (1.6m) is clear for at least 15m
  const hit = castRayAgainstBoxes(
    PLAYER_SPAWN.x,
    PLAYER_SPAWN.y + 1.6,
    PLAYER_SPAWN.z,
    0,
    0,
    -1,
    25,
    LEVEL_BOXES,
    true,
  );
  assert.ok(hit === null || hit.distance >= 15, `Expected >= 15m clear forward view, got ${hit?.distance}`);
});

test('all enemy spawns and pickup spawns are unobstructed', () => {
  for (const sp of ENEMY_SPAWN_POINTS) {
    const res = resolveCylinderCollisions(sp.x, sp.z, sp.y, 1.85, 0.45, LEVEL_BOXES);
    assert.equal(res.collided, false, `Enemy spawn ${sp.zone} (${sp.x},${sp.y},${sp.z}) overlaps geometry`);
  }
  for (const pk of PICKUP_SPAWNS) {
    const res = resolveCylinderCollisions(pk.x, pk.z, pk.y, 1.0, 0.3, LEVEL_BOXES);
    assert.equal(res.collided, false, `Pickup ${pk.id} overlaps geometry`);
  }
});

test('escalator ramp smoothly elevates player from ground (0m) to mezzanine (4.0m)', () => {
  const x = -13.8; // center of West-South escalator ramp
  const bottomY = getFloorSupportAt(x, 2.0, 0, LEVEL_BOXES, LEVEL_RAMPS);
  const midY = getFloorSupportAt(x, 8.0, 1.8, LEVEL_BOXES, LEVEL_RAMPS);
  const topY = getFloorSupportAt(x, 14.0, 3.8, LEVEL_BOXES, LEVEL_RAMPS);
  const mezzDeckY = getFloorSupportAt(x, 16.0, 4.0, LEVEL_BOXES, LEVEL_RAMPS);

  assert.ok(Math.abs(bottomY - 0) < 0.01);
  assert.ok(Math.abs(midY - 2.0) < 0.01);
  assert.ok(Math.abs(topY - 4.0) < 0.01);
  assert.ok(Math.abs(mezzDeckY - 4.0) < 0.01);
});

test('cylinder collision allows walking underneath mezzanine and slides along walls', () => {
  // Walking under North mezzanine at y=0, z=-20 should NOT collide with mezz_north (y=3.6..4.0)
  const underMezz = resolveCylinderCollisions(0, -20.0, 0, 1.8, 0.38, LEVEL_BOXES);
  assert.equal(underMezz.collided, false);

  // Pushing into North perimeter wall (z = -36) clamps player at wall boundary
  const intoWall = resolveCylinderCollisions(3.0, -35.8, 0, 1.8, 0.38, LEVEL_BOXES);
  assert.equal(intoWall.collided, true);
  assert.ok(intoWall.z >= -35.5);
});

test('line of sight and sphere hitscan behave accurately', () => {
  // Fountain core at (0, 1.1..3.5, 0) blocks LOS between z=-4 and z=4 at y=2.0
  const blocked = hasLineOfSight(0, 2.0, 4, 0, 2.0, -4, LEVEL_BOXES);
  assert.equal(blocked, false);

  // Open atrium lane x=-5 is clear between z=-10 and z=10 at y=1.6
  const clear = hasLineOfSight(-5, 1.6, 10, -5, 1.6, -10, LEVEL_BOXES);
  assert.equal(clear, true);

  // Direct hitscan ray intersects sphere at distance ~10
  const hitDist = rayIntersectsSphere(0, 1.6, 10, 0, 0, -1, 0, 1.6, 0, 0.5, 50);
  assert.ok(hitDist !== null && Math.abs(hitDist - 9.5) < 0.01);
});

test('combat weapon reload, damage multipliers, and wave progression', () => {
  const weapons = createInitialWeaponStates();
  weapons.carbine.mag = 10;
  const { next, reloaded } = applyReload(weapons.carbine, WEAPON_SPECS.carbine);
  assert.equal(reloaded, 20);
  assert.equal(next.mag, 30);
  assert.equal(next.reserve, 100);

  const bodyDmg = computeShotDamage(WEAPON_SPECS.carbine, false, 15);
  const headDmg = computeShotDamage(WEAPON_SPECS.carbine, true, 15);
  assert.equal(headDmg, bodyDmg * 2);

  const w1 = getWaveDefinition(1);
  const w5 = getWaveDefinition(5);
  assert.ok(w5.strikers + w5.rushers + w5.sentinels > w1.strikers + w1.rushers + w1.sentinels);
  assert.ok(w5.aggressionMult > w1.aggressionMult);

  assert.equal(getZoneNameAt(0, 0, 0), 'CENTRAL ATRIUM');
  assert.equal(getZoneNameAt(0, 4.0, -18), 'MEZZANINE // NORTH');
});
