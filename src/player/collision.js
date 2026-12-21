import { NPC_CONFIG, PLAYER_CONFIG, PROP_COLLIDERS, ROOM_CONFIG } from '../config/sceneConfig.js';

/**
 * Resolves horizontal player movement against room bounds, static props, and the NPC.
 * @param {number} x Proposed world X coordinate.
 * @param {number} z Proposed world Z coordinate.
 * @param {boolean} [npcStanding=true] Whether the NPC is upright and blocking.
 * @returns {{ x: number, z: number }} Clamped, collision-free position.
 */
export function resolvePlayerCollision(x, z, npcStanding = true) {
  const halfW = ROOM_CONFIG.width / 2 - PLAYER_CONFIG.radius;
  const halfD = ROOM_CONFIG.depth / 2 - PLAYER_CONFIG.radius;

  let resolvedX = Math.max(-halfW, Math.min(halfW, x));
  let resolvedZ = Math.max(-halfD, Math.min(halfD, z));

  for (const box of PROP_COLLIDERS) {
    const out = pushOutOfBox(resolvedX, resolvedZ, PLAYER_CONFIG.radius, box);
    resolvedX = out.x;
    resolvedZ = out.z;
  }

  if (!npcStanding) {
    return { x: resolvedX, z: resolvedZ };
  }

  return pushOutOfCircle(
    resolvedX,
    resolvedZ,
    PLAYER_CONFIG.radius,
    NPC_CONFIG.position.x,
    NPC_CONFIG.position.z,
    NPC_CONFIG.collisionRadius
  );
}

/**
 * @param {number} px
 * @param {number} pz
 * @param {number} radius
 * @param {{ minX: number, maxX: number, minZ: number, maxZ: number }} box
 * @returns {{ x: number, z: number }}
 */
function pushOutOfBox(px, pz, radius, box) {
  const closestX = Math.max(box.minX, Math.min(box.maxX, px));
  const closestZ = Math.max(box.minZ, Math.min(box.maxZ, pz));
  const dx = px - closestX;
  const dz = pz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius || distSq === 0) {
    return { x: px, z: pz };
  }

  const dist = Math.sqrt(distSq);
  const overlap = radius - dist;
  return {
    x: px + (dx / dist) * overlap,
    z: pz + (dz / dist) * overlap
  };
}

/**
 * @param {number} px
 * @param {number} pz
 * @param {number} pRadius
 * @param {number} cx
 * @param {number} cz
 * @param {number} cRadius
 * @returns {{ x: number, z: number }}
 */
function pushOutOfCircle(px, pz, pRadius, cx, cz, cRadius) {
  const minDist = pRadius + cRadius;
  const dx = px - cx;
  const dz = pz - cz;
  const distSq = dx * dx + dz * dz;

  if (distSq >= minDist * minDist) {
    return { x: px, z: pz };
  }

  if (distSq < 1e-6) {
    return { x: cx, z: cz + minDist };
  }

  const dist = Math.sqrt(distSq);
  return {
    x: cx + (dx / dist) * minDist,
    z: cz + (dz / dist) * minDist
  };
}
