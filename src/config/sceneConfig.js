/**
 * Shared dimensional and gameplay constants for the 3D prototype.
 * All units are meters and seconds.
 */

export const ROOM_CONFIG = Object.freeze({
  width: 10,
  depth: 10,
  height: 3.4,
  wallThickness: 0.2
});

export const PLAYER_CONFIG = Object.freeze({
  eyeHeight: 1.65,
  radius: 0.38,
  walkSpeed: 3.4,
  sprintSpeed: 5.6,
  mouseSensitivity: 0.0022,
  pitchLimit: Math.PI / 2 - 0.08,
  bobFrequency: 9.0,
  bobAmplitude: 0.032,
  spawnPosition: Object.freeze({ x: 0, y: 1.65, z: 3.4 }),
  spawnYaw: 0
});

export const NPC_CONFIG = Object.freeze({
  position: Object.freeze({ x: 0, y: 0, z: -1.1 }),
  collisionRadius: 0.42,
  facingYaw: 0,
  headTrackRange: 8.5,
  maxHeadYaw: 0.85,
  maxHeadPitch: 0.42
});

/**
 * Static axis-aligned solid obstacles in the room (min/max X and Z).
 * @typedef {{ minX: number, maxX: number, minZ: number, maxZ: number }} BoxCollider
 * @type {ReadonlyArray<BoxCollider>}
 */
export const PROP_COLLIDERS = Object.freeze([
  // Side cabinet & monitor desk along the left wall
  Object.freeze({ minX: -4.95, maxX: -4.15, minZ: -2.4, maxZ: 1.0 }),
  // Compact stool near the observation window
  Object.freeze({ minX: 2.35, maxX: 3.05, minZ: -2.25, maxZ: -1.55 })
]);
