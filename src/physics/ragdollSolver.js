import * as THREE from 'three';
import { PROP_COLLIDERS, ROOM_CONFIG } from '../config/sceneConfig.js';

export const FIXED_DT = 1 / 120;
const GRAVITY_Y = -9.81;
const AIR_DAMPING = 0.9985;
const SOLVER_ITERATIONS = 10;
const FLOOR_CONTACT_EPS = 0.004;
const SLEEP_SPEED_EPS = 0.0006;

/**
 * Pure fixed-timestep Verlet particle solver with structural bones, min/max distance limits,
 * muscle-tone braces, sphere/capsule self-collision, and realistic ground friction.
 * @typedef {{
 *   name: string,
 *   pos: THREE.Vector3,
 *   prev: THREE.Vector3,
 *   radius: number,
 *   invMass: number,
 *   restOffset: THREE.Vector3
 * }} RagdollParticle
 * @typedef {{
 *   a: number, b: number, restLen: number, stiffness: number,
 *   isMuscle: boolean, mode: 'both' | 'min' | 'max'
 * }} RagdollConstraint
 * @typedef {{ a: number, b: number, minDist: number }} SphereCollisionPair
 * @typedef {{ a1: number, a2: number, b1: number, b2: number, minDist: number }} CapsuleCollisionPair
 */

/**
 * Advances the Verlet ragdoll simulation by one fixed substep (FIXED_DT).
 * @param {RagdollParticle[]} particles
 * @param {RagdollConstraint[]} constraints
 * @param {SphereCollisionPair[]} selfPairs
 * @param {CapsuleCollisionPair[]} capsulePairs
 * @param {number} muscleStiffness Scalar in [0, 1] controlling active joint tone.
 * @param {(() => void) | null} postStepHook Optional anatomical hinge limit hook.
 */
export function stepRagdollSubstep(
  particles, constraints, selfPairs, capsulePairs, muscleStiffness, postStepHook = null
) {
  const dtSq = FIXED_DT * FIXED_DT;
  const activeDamping = AIR_DAMPING - muscleStiffness * 0.003;

  integrateVerlet(particles, dtSq, activeDamping);

  for (let iter = 0; iter < SOLVER_ITERATIONS; iter++) {
    solveAllConstraints(particles, constraints, muscleStiffness);
    if (postStepHook) postStepHook();
    solveSphereCollisions(particles, selfPairs);
    solveCapsuleCollisions(particles, capsulePairs);
    for (const p of particles) resolveParticleBounds(p);
  }

  applyGroundFriction(particles);
  applyRestingSleepDamping(particles);
}

/**
 * Applies an instantaneous impulse to a single particle in fixed-timestep Verlet space.
 * @param {RagdollParticle} particle Target particle.
 * @param {THREE.Vector3} impulse Impulse vector (kg*m/s scaled by invMass).
 */
export function applyParticleImpulse(particle, impulse) {
  const scale = FIXED_DT * particle.invMass;
  particle.prev.x -= impulse.x * scale;
  particle.prev.y -= impulse.y * scale;
  particle.prev.z -= impulse.z * scale;
}

/**
 * Sets an instantaneous velocity delta on a particle in fixed-timestep Verlet space.
 * @param {RagdollParticle} particle Target particle.
 * @param {number} vx Velocity X (m/s).
 * @param {number} vy Velocity Y (m/s).
 * @param {number} vz Velocity Z (m/s).
 */
export function addParticleVelocity(particle, vx, vy, vz) {
  particle.prev.x -= vx * FIXED_DT;
  particle.prev.y -= vy * FIXED_DT;
  particle.prev.z -= vz * FIXED_DT;
}

/** @param {RagdollParticle[]} particles @param {number} dtSq @param {number} damping */
function integrateVerlet(particles, dtSq, damping) {
  const maxStep = 0.12;
  for (const p of particles) {
    if (p.invMass === 0) continue;
    let vx = (p.pos.x - p.prev.x) * damping;
    let vy = (p.pos.y - p.prev.y) * damping;
    let vz = (p.pos.z - p.prev.z) * damping;
    const speedSq = vx * vx + vy * vy + vz * vz;
    if (speedSq > maxStep * maxStep) {
      const s = maxStep / Math.sqrt(speedSq);
      vx *= s; vy *= s; vz *= s;
    }
    p.prev.copy(p.pos);
    p.pos.x += vx;
    p.pos.y += vy + GRAVITY_Y * dtSq;
    p.pos.z += vz;
  }
}

/** @param {RagdollParticle[]} particles @param {RagdollConstraint[]} constraints @param {number} muscleStiffness */
function solveAllConstraints(particles, constraints, muscleStiffness) {
  for (const c of constraints) {
    const k = c.isMuscle ? c.stiffness * muscleStiffness : c.stiffness;
    if (k <= 0.001) continue;
    solveDistanceConstraint(particles[c.a], particles[c.b], c.restLen, k, c.mode);
  }
}

/**
 * @param {RagdollParticle} a
 * @param {RagdollParticle} b
 * @param {number} restLen
 * @param {number} stiffness
 * @param {'both' | 'min' | 'max'} mode
 */
function solveDistanceConstraint(a, b, restLen, stiffness, mode) {
  const invSum = a.invMass + b.invMass;
  if (invSum === 0) return;

  const dx = b.pos.x - a.pos.x;
  const dy = b.pos.y - a.pos.y;
  const dz = b.pos.z - a.pos.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-5) return;
  if (mode === 'min' && dist >= restLen) return;
  if (mode === 'max' && dist <= restLen) return;

  const diff = ((dist - restLen) / dist) * stiffness;
  const wa = a.invMass / invSum;
  const wb = b.invMass / invSum;
  a.pos.x += dx * diff * wa;
  a.pos.y += dy * diff * wa;
  a.pos.z += dz * diff * wa;
  b.pos.x -= dx * diff * wb;
  b.pos.y -= dy * diff * wb;
  b.pos.z -= dz * diff * wb;
}

/** @param {RagdollParticle[]} particles @param {SphereCollisionPair[]} pairs */
function solveSphereCollisions(particles, pairs) {
  for (const pair of pairs) {
    const a = particles[pair.a];
    const b = particles[pair.b];
    const invSum = a.invMass + b.invMass;
    if (invSum === 0) continue;

    const dx = b.pos.x - a.pos.x;
    const dy = b.pos.y - a.pos.y;
    const dz = b.pos.z - a.pos.z;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq >= pair.minDist * pair.minDist) continue;

    const dist = Math.sqrt(Math.max(distSq, 1e-8));
    const overlap = pair.minDist - dist;
    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;
    const wa = a.invMass / invSum;
    const wb = b.invMass / invSum;

    a.pos.x -= nx * overlap * wa * 0.78;
    a.pos.y -= ny * overlap * wa * 0.78;
    a.pos.z -= nz * overlap * wa * 0.78;
    b.pos.x += nx * overlap * wb * 0.78;
    b.pos.y += ny * overlap * wb * 0.78;
    b.pos.z += nz * overlap * wb * 0.78;
  }
}

/** @param {RagdollParticle[]} particles @param {CapsuleCollisionPair[]} pairs */
function solveCapsuleCollisions(particles, pairs) {
  for (const pair of pairs) {
    const p1 = particles[pair.a1];
    const p2 = particles[pair.a2];
    const q1 = particles[pair.b1];
    const q2 = particles[pair.b2];

    const { s, t } = closestSegmentParams(p1.pos, p2.pos, q1.pos, q2.pos);
    const dx = (q1.pos.x + (q2.pos.x - q1.pos.x) * t) - (p1.pos.x + (p2.pos.x - p1.pos.x) * s);
    const dy = (q1.pos.y + (q2.pos.y - q1.pos.y) * t) - (p1.pos.y + (p2.pos.y - p1.pos.y) * s);
    const dz = (q1.pos.z + (q2.pos.z - q1.pos.z) * t) - (p1.pos.z + (p2.pos.z - p1.pos.z) * s);
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq >= pair.minDist * pair.minDist || distSq < 1e-8) continue;

    const dist = Math.sqrt(distSq);
    const push = (pair.minDist - dist) * 0.65;
    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;

    applyWeightedShift(p1, -nx * push, -ny * push, -nz * push, (1 - s) * 0.5);
    applyWeightedShift(p2, -nx * push, -ny * push, -nz * push, s * 0.5);
    applyWeightedShift(q1, nx * push, ny * push, nz * push, (1 - t) * 0.5);
    applyWeightedShift(q2, nx * push, ny * push, nz * push, t * 0.5);
  }
}

function applyWeightedShift(p, x, y, z, w) {
  if (p.invMass === 0) return;
  p.pos.x += x * w;
  p.pos.y += y * w;
  p.pos.z += z * w;
}

/** Returns closest-point parameters (s, t) in [0, 1] between segments p1-p2 and q1-q2. */
function closestSegmentParams(p1, p2, q1, q2) {
  const d1x = p2.x - p1.x; const d1y = p2.y - p1.y; const d1z = p2.z - p1.z;
  const d2x = q2.x - q1.x; const d2y = q2.y - q1.y; const d2z = q2.z - q1.z;
  const rx = p1.x - q1.x;  const ry = p1.y - q1.y;  const rz = p1.z - q1.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;

  if (a < 1e-6 && e < 1e-6) return { s: 0, t: 0 };
  if (a < 1e-6) return { s: 0, t: Math.max(0, Math.min(1, f / e)) };
  const c = d1x * rx + d1y * ry + d1z * rz;
  if (e < 1e-6) return { s: Math.max(0, Math.min(1, -c / a)), t: 0 };

  const b = d1x * d2x + d1y * d2y + d1z * d2z;
  const denom = a * e - b * b;
  let s = denom !== 0 ? Math.max(0, Math.min(1, (b * f - c * e) / denom)) : 0;
  let t = (b * s + f) / e;
  if (t < 0) {
    t = 0;
    s = Math.max(0, Math.min(1, -c / a));
  } else if (t > 1) {
    t = 1;
    s = Math.max(0, Math.min(1, (b - c) / a));
  }
  return { s, t };
}

/**
 * Positional clamping against floor, ceiling, room walls, and static props.
 * @param {RagdollParticle} p
 */
function resolveParticleBounds(p) {
  const halfW = ROOM_CONFIG.width / 2 - p.radius;
  const halfD = ROOM_CONFIG.depth / 2 - p.radius;

  if (p.pos.y < p.radius) p.pos.y = p.radius;
  const maxY = ROOM_CONFIG.height - p.radius;
  if (p.pos.y > maxY) p.pos.y = maxY;

  p.pos.x = Math.max(-halfW, Math.min(halfW, p.pos.x));
  p.pos.z = Math.max(-halfD, Math.min(halfD, p.pos.z));

  for (const box of PROP_COLLIDERS) {
    if (p.pos.y > 0.96) continue;
    const cx = Math.max(box.minX, Math.min(box.maxX, p.pos.x));
    const cz = Math.max(box.minZ, Math.min(box.maxZ, p.pos.z));
    const dx = p.pos.x - cx;
    const dz = p.pos.z - cz;
    const distSq = dx * dx + dz * dz;
    if (distSq >= p.radius * p.radius || distSq < 1e-6) continue;
    const dist = Math.sqrt(distSq);
    const push = p.radius - dist;
    p.pos.x += (dx / dist) * push;
    p.pos.z += (dz / dist) * push;
  }
}

/**
 * Applies realistic rubber-sole and body-cloth floor friction once per substep,
 * plus static sleep thresholding so settled bodies stop completely without creeping.
 * @param {RagdollParticle[]} particles
 */
function applyGroundFriction(particles) {
  for (const p of particles) {
    if (p.pos.y > p.radius + FLOOR_CONTACT_EPS) continue;

    // Very low vertical restitution so bodies thud onto the floor rather than bouncing
    if (p.prev.y > p.pos.y) {
      p.prev.y = p.pos.y + (p.prev.y - p.pos.y) * 0.05;
    }

    const vx = p.pos.x - p.prev.x;
    const vz = p.pos.z - p.prev.z;
    const horizSpeed = Math.hypot(vx, vz);

    if (horizSpeed < SLEEP_SPEED_EPS) {
      p.prev.x = p.pos.x;
      p.prev.z = p.pos.z;
      continue;
    }

    // Rubber shoe soles grip the floor firmly so the ragdoll buckles & topples instead of skating
    const friction = p.name.endsWith('Foot') ? 0.72 : 0.45;
    p.prev.x += vx * friction;
    p.prev.z += vz * friction;
  }
}

/**
 * Gently damps residual micro-jitter on stacked limbs once most of the body is resting on the floor.
 * @param {RagdollParticle[]} particles
 */
function applyRestingSleepDamping(particles) {
  let groundedCount = 0;
  let totalSpeedSq = 0;
  for (const p of particles) {
    if (p.pos.y <= p.radius + 0.16) groundedCount++;
    const vx = p.pos.x - p.prev.x;
    const vy = p.pos.y - p.prev.y;
    const vz = p.pos.z - p.prev.z;
    totalSpeedSq += vx * vx + vy * vy + vz * vz;
  }
  if (groundedCount < 8) return;
  const avgSpeed = Math.sqrt(totalSpeedSq / particles.length);
  if (avgSpeed > 0.004) return;

  const damp = avgSpeed < 0.0012 ? 0.35 : 0.12;
  for (const p of particles) {
    p.prev.x += (p.pos.x - p.prev.x) * damp;
    p.prev.y += (p.pos.y - p.prev.y) * damp;
    p.prev.z += (p.pos.z - p.prev.z) * damp;
  }
}
