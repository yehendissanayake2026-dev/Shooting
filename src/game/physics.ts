import { MALL_BOUNDS } from './levelData';
import type { BoxDef, RampDef } from './types';

export interface RayHitResult {
  distance: number;
  pointX: number;
  pointY: number;
  pointZ: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  boxId: string;
}

/**
 * Computes the highest walkable floor Y below or within step-up range of `footY`.
 * Supports ground floor (y = 0), walkable boxes (fountain plinth, mezzanine), and sloped escalator ramps.
 */
export function getFloorSupportAt(
  x: number,
  z: number,
  footY: number,
  boxes: readonly BoxDef[],
  ramps: readonly RampDef[],
  stepUpTolerance = 0.58,
  radius = 0.35,
): number {
  let highestY = 0; // ground level everywhere inside mall

  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    if (
      x + radius >= r.minX &&
      x - radius <= r.maxX &&
      z + radius >= r.minZ &&
      z - radius <= r.maxZ
    ) {
      const t =
        r.axis === 'z'
          ? Math.max(0, Math.min(1, (z - r.minZ) / (r.maxZ - r.minZ)))
          : Math.max(0, Math.min(1, (x - r.minX) / (r.maxX - r.minX)));
      const rampY = r.startY + (r.endY - r.startY) * t;
      if (rampY <= footY + stepUpTolerance && rampY > highestY) {
        highestY = rampY;
      }
    }
  }

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (!b.collidable || !b.walkable) continue;
    const topY = b.y + b.h * 0.5;
    if (topY > footY + stepUpTolerance) continue;

    const halfW = b.w * 0.5 + radius * 0.85;
    const halfD = b.d * 0.5 + radius * 0.85;
    if (Math.abs(x - b.x) <= halfW && Math.abs(z - b.z) <= halfD) {
      if (topY > highestY) {
        highestY = topY;
      }
    }
  }

  return highestY;
}

/**
 * Resolves horizontal circle-vs-AABB sliding collisions for an actor cylinder `[footY .. footY + height]`.
 * Only boxes that vertically overlap `[footY + stepClearance, footY + height]` block horizontal motion.
 */
export function resolveCylinderCollisions(
  x: number,
  z: number,
  footY: number,
  actorHeight: number,
  radius: number,
  boxes: readonly BoxDef[],
  stepClearance = 0.42,
): { x: number; z: number; collided: boolean } {
  let outX = Math.max(MALL_BOUNDS.minX + radius, Math.min(MALL_BOUNDS.maxX - radius, x));
  let outZ = Math.max(MALL_BOUNDS.minZ + radius, Math.min(MALL_BOUNDS.maxZ - radius, z));
  let collided = outX !== x || outZ !== z;

  const actorMinY = footY + stepClearance;
  const actorMaxY = footY + actorHeight;

  // Two solver passes prevent corner jitter between adjacent boxes
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b.collidable) continue;

      const boxMinY = b.y - b.h * 0.5;
      const boxMaxY = b.y + b.h * 0.5;
      if (boxMaxY <= actorMinY || boxMinY >= actorMaxY) continue;

      const minX = b.x - b.w * 0.5;
      const maxX = b.x + b.w * 0.5;
      const minZ = b.z - b.d * 0.5;
      const maxZ = b.z + b.d * 0.5;

      const closestX = Math.max(minX, Math.min(outX, maxX));
      const closestZ = Math.max(minZ, Math.min(outZ, maxZ));

      const dx = outX - closestX;
      const dz = outZ - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        collided = true;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          outX += (dx / dist) * overlap;
          outZ += (dz / dist) * overlap;
        } else {
          // Center inside AABB: push out along nearest face
          const penLeft = Math.abs(outX - minX);
          const penRight = Math.abs(maxX - outX);
          const penTop = Math.abs(outZ - minZ);
          const penBottom = Math.abs(maxZ - outZ);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) outX = minX - radius;
          else if (minPen === penRight) outX = maxX + radius;
          else if (minPen === penTop) outZ = minZ - radius;
          else outZ = maxZ + radius;
        }
      }
    }
  }

  return { x: outX, z: outZ, collided };
}

/**
 * Slab ray-vs-AABB intersection returning closest hit across collidable level boxes.
 */
export function castRayAgainstBoxes(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  boxes: readonly BoxDef[],
  sightOnly = false,
): RayHitResult | null {
  let closestDist = maxDist;
  let bestHit: RayHitResult | null = null;

  const invDx = Math.abs(dx) > 1e-8 ? 1 / dx : 1e8 * Math.sign(dx || 1);
  const invDy = Math.abs(dy) > 1e-8 ? 1 / dy : 1e8 * Math.sign(dy || 1);
  const invDz = Math.abs(dz) > 1e-8 ? 1 / dz : 1e8 * Math.sign(dz || 1);

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (!b.collidable) continue;
    if (sightOnly && b.blocksSight === false) continue;

    const minX = b.x - b.w * 0.5;
    const maxX = b.x + b.w * 0.5;
    const minY = b.y - b.h * 0.5;
    const maxY = b.y + b.h * 0.5;
    const minZ = b.z - b.d * 0.5;
    const maxZ = b.z + b.d * 0.5;

    const tx1 = (minX - ox) * invDx;
    const tx2 = (maxX - ox) * invDx;
    const ty1 = (minY - oy) * invDy;
    const ty2 = (maxY - oy) * invDy;
    const tz1 = (minZ - oz) * invDz;
    const tz2 = (maxZ - oz) * invDz;

    const tminX = Math.min(tx1, tx2);
    const tmaxX = Math.max(tx1, tx2);
    const tminY = Math.min(ty1, ty2);
    const tmaxY = Math.max(ty1, ty2);
    const tminZ = Math.min(tz1, tz2);
    const tmaxZ = Math.max(tz1, tz2);

    const tEnter = Math.max(tminX, tminY, tminZ);
    const tExit = Math.min(tmaxX, tmaxY, tmaxZ);

    if (tExit >= Math.max(0.001, tEnter) && tEnter < closestDist && tEnter > 0.001) {
      closestDist = tEnter;
      let nx = 0;
      let ny = 0;
      let nz = 0;
      if (tEnter === tminX) nx = dx > 0 ? -1 : 1;
      else if (tEnter === tminY) ny = dy > 0 ? -1 : 1;
      else nz = dz > 0 ? -1 : 1;

      bestHit = {
        distance: tEnter,
        pointX: ox + dx * tEnter,
        pointY: oy + dy * tEnter,
        pointZ: oz + dz * tEnter,
        normalX: nx,
        normalY: ny,
        normalZ: nz,
        boxId: b.id,
      };
    }
  }

  // Also check ground plane y = 0 if ray points downward
  if (dy < -1e-5 && oy > 0) {
    const tGround = -oy / dy;
    if (tGround > 0.001 && tGround < closestDist) {
      closestDist = tGround;
      bestHit = {
        distance: tGround,
        pointX: ox + dx * tGround,
        pointY: 0,
        pointZ: oz + dz * tGround,
        normalX: 0,
        normalY: 1,
        normalZ: 0,
        boxId: 'ground_floor',
      };
    }
  }

  return bestHit;
}

/**
 * Checks unobstructed line of sight between two 3D points against sight-blocking boxes.
 */
export function hasLineOfSight(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  boxes: readonly BoxDef[],
): boolean {
  const vx = bx - ax;
  const vy = by - ay;
  const vz = bz - az;
  const dist = Math.sqrt(vx * vx + vy * vy + vz * vz);
  if (dist < 0.05) return true;
  const hit = castRayAgainstBoxes(ax, ay, az, vx / dist, vy / dist, vz / dist, dist - 0.05, boxes, true);
  return hit === null;
}

/**
 * Ray-vs-sphere intersection for fast deterministic head/body hitscan checks.
 * Returns hit distance along normalized ray or null.
 */
export function rayIntersectsSphere(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  maxDist: number,
): number | null {
  const fx = ox - cx;
  const fy = oy - cy;
  const fz = oz - cz;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const c = fx * fx + fy * fy + fz * fz - radius * radius;
  const disc = b * b - 4 * c;
  if (disc < 0) return null;
  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-b - sqrtDisc) * 0.5;
  const t2 = (-b + sqrtDisc) * 0.5;
  const t = t1 > 0.05 ? t1 : t2 > 0.05 ? t2 : -1;
  if (t > 0.05 && t <= maxDist) return t;
  return null;
}
