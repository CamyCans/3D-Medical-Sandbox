import * as THREE from 'three';

const TEMP_UP = new THREE.Vector3();
const TEMP_RIGHT = new THREE.Vector3();
const TEMP_FWD = new THREE.Vector3();

/**
 * Local offsets for the 17-particle humanoid ragdoll skeleton (floor at y = 0).
 * Aligned with buildHumanoidNpc joint positions so meshes match physics contacts.
 * Tuple: [name, x, y, z, radius, invMass]
 */
export const SKELETON_DEF = [
  ['pelvis', 0, 0.90, 0, 0.12, 0.45],
  ['abdomen', 0, 1.08, 0, 0.115, 0.55],
  ['chest', 0, 1.32, 0, 0.145, 0.36],
  ['neck', 0, 1.46, 0, 0.075, 1.15],
  ['head', 0, 1.66, 0, 0.12, 0.75],
  ['lShoulder', -0.235, 1.35, 0, 0.08, 0.95],
  ['lElbow', -0.235, 1.01, 0.01, 0.062, 1.25],
  ['lHand', -0.235, 0.76, 0.04, 0.052, 1.60],
  ['rShoulder', 0.235, 1.35, 0, 0.08, 0.95],
  ['rElbow', 0.235, 1.01, 0.01, 0.062, 1.25],
  ['rHand', 0.235, 0.76, 0.04, 0.052, 1.60],
  ['lHip', -0.105, 0.90, 0, 0.09, 0.65],
  ['lKnee', -0.105, 0.48, 0.015, 0.078, 0.85],
  ['lFoot', -0.105, 0.055, 0.025, 0.055, 1.15],
  ['rHip', 0.105, 0.90, 0, 0.09, 0.65],
  ['rKnee', 0.105, 0.48, 0.015, 0.078, 0.85],
  ['rFoot', 0.105, 0.055, 0.025, 0.055, 1.15]
];

/**
 * Distance constraints: [a, b, stiffness, isMuscle, mode, lengthFactor]
 * Only true structural bones, realistic anatomical ROM stops, and light muscle tone.
 */
export const BONE_DEF = [
  // Structural spine & head
  ['pelvis', 'abdomen', 0.98, false, 'both', 1],
  ['abdomen', 'chest', 0.98, false, 'both', 1],
  ['chest', 'neck', 0.96, false, 'both', 1],
  ['neck', 'head', 0.96, false, 'both', 1],
  // Rigid ribcage / shoulder girdle
  ['chest', 'lShoulder', 0.98, false, 'both', 1],
  ['chest', 'rShoulder', 0.98, false, 'both', 1],
  ['lShoulder', 'rShoulder', 0.96, false, 'both', 1],
  // Arms
  ['lShoulder', 'lElbow', 0.98, false, 'both', 1],
  ['lElbow', 'lHand', 0.98, false, 'both', 1],
  ['rShoulder', 'rElbow', 0.98, false, 'both', 1],
  ['rElbow', 'rHand', 0.98, false, 'both', 1],
  // Rigid pelvic girdle
  ['pelvis', 'lHip', 0.98, false, 'both', 1],
  ['pelvis', 'rHip', 0.98, false, 'both', 1],
  ['lHip', 'rHip', 0.98, false, 'both', 1],
  // Legs
  ['lHip', 'lKnee', 0.98, false, 'both', 1],
  ['lKnee', 'lFoot', 0.98, false, 'both', 1],
  ['rHip', 'rKnee', 0.98, false, 'both', 1],
  ['rKnee', 'rFoot', 0.98, false, 'both', 1],
  // Torso integrity: allows natural waist flexion (~35-45 deg) without collapsing flat
  ['pelvis', 'chest', 0.82, false, 'min', 0.82],
  ['lShoulder', 'lHip', 0.55, false, 'min', 0.68],
  ['rShoulder', 'rHip', 0.55, false, 'min', 0.68],
  ['lShoulder', 'rHip', 0.50, false, 'min', 0.72],
  ['rShoulder', 'lHip', 0.50, false, 'min', 0.72],
  ['lShoulder', 'lHip', 0.55, false, 'max', 1.12],
  ['rShoulder', 'rHip', 0.55, false, 'max', 1.12],
  // Anatomical minimum-distance stops (allow full natural joint flexion without clipping)
  ['chest', 'head', 0.65, false, 'min', 0.70],
  ['chest', 'lKnee', 0.50, false, 'min', 0.44],
  ['chest', 'rKnee', 0.50, false, 'min', 0.44],
  ['lHip', 'lFoot', 0.75, false, 'min', 0.38],
  ['rHip', 'rFoot', 0.75, false, 'min', 0.38],
  ['lShoulder', 'lHand', 0.65, false, 'min', 0.36],
  ['rShoulder', 'rHand', 0.65, false, 'min', 0.36],
  // Gentle active muscle-tone braces that fade to completely limp post-mortem
  ['pelvis', 'chest', 0.22, true, 'both', 1],
  ['abdomen', 'head', 0.16, true, 'both', 1],
  ['lShoulder', 'pelvis', 0.18, true, 'both', 1],
  ['rShoulder', 'pelvis', 0.18, true, 'both', 1],
  ['lHip', 'lFoot', 0.08, true, 'both', 1],
  ['rHip', 'rFoot', 0.08, true, 'both', 1]
];

/** Non-adjacent sphere collision pairs [a, b, minDist] to prevent limb interpenetration. */
export const SELF_COLLISION_DEF = [
  ['lKnee', 'rKnee', 0.16],
  ['lFoot', 'rFoot', 0.13],
  ['lHand', 'rHand', 0.11],
  ['lHand', 'head', 0.17],
  ['rHand', 'head', 0.17],
  ['lElbow', 'pelvis', 0.17],
  ['rElbow', 'pelvis', 0.17],
  ['lHand', 'pelvis', 0.16],
  ['rHand', 'pelvis', 0.16],
  ['lHand', 'chest', 0.19],
  ['rHand', 'chest', 0.19],
  ['lElbow', 'abdomen', 0.17],
  ['rElbow', 'abdomen', 0.17],
  ['head', 'lKnee', 0.20],
  ['head', 'rKnee', 0.20],
  ['lFoot', 'pelvis', 0.18],
  ['rFoot', 'pelvis', 0.18]
];

/** Capsule segment collision pairs [a1, a2, b1, b2, minDist] for realistic limb stacking. */
export const CAPSULE_COLLISION_DEF = [
  ['lHip', 'lKnee', 'rHip', 'rKnee', 0.155],
  ['lKnee', 'lFoot', 'rKnee', 'rFoot', 0.135],
  ['lKnee', 'lFoot', 'pelvis', 'chest', 0.19],
  ['rKnee', 'rFoot', 'pelvis', 'chest', 0.19],
  ['lElbow', 'lHand', 'pelvis', 'chest', 0.175],
  ['rElbow', 'rHand', 'pelvis', 'chest', 0.175],
  ['lShoulder', 'lElbow', 'pelvis', 'chest', 0.17],
  ['rShoulder', 'rElbow', 'pelvis', 'chest', 0.17],
  ['lElbow', 'lHand', 'lHip', 'lKnee', 0.135],
  ['rElbow', 'rHand', 'rHip', 'rKnee', 0.135],
  ['lElbow', 'lHand', 'rElbow', 'rHand', 0.11]
];

/**
 * Damped anatomical knee-hinge stop: prevents knees from bending backward
 * (hyperextension) without injecting non-conservative Verlet velocity.
 * @param {(name: string) => { pos: THREE.Vector3, prev: THREE.Vector3, invMass: number }} byName
 */
export function enforceAnatomicalHinges(byName) {
  const pelvis = byName('pelvis');
  const chest = byName('chest');
  const lHip = byName('lHip');
  const rHip = byName('rHip');

  TEMP_UP.subVectors(chest.pos, pelvis.pos);
  TEMP_RIGHT.subVectors(rHip.pos, lHip.pos);
  if (TEMP_UP.lengthSq() < 1e-6 || TEMP_RIGHT.lengthSq() < 1e-6) return;
  TEMP_UP.normalize();
  TEMP_RIGHT.normalize();
  TEMP_FWD.crossVectors(TEMP_RIGHT, TEMP_UP);
  if (TEMP_FWD.lengthSq() < 1e-6) return;
  TEMP_FWD.normalize();

  constrainKneeHyperextension(lHip, byName('lKnee'), byName('lFoot'), TEMP_FWD);
  constrainKneeHyperextension(rHip, byName('rKnee'), byName('rFoot'), TEMP_FWD);
}

/**
 * Stops the knee from bending backward (hyperextension) using velocity-damped,
 * equal-and-opposite corrections so the hinge never catapults the leg.
 * @param {{ pos: THREE.Vector3, prev: THREE.Vector3, invMass: number }} hip
 * @param {{ pos: THREE.Vector3, prev: THREE.Vector3, invMass: number }} knee
 * @param {{ pos: THREE.Vector3, prev: THREE.Vector3, invMass: number }} foot
 * @param {THREE.Vector3} pelvisFwd
 */
function constrainKneeHyperextension(hip, knee, foot, pelvisFwd) {
  const midX = (hip.pos.x + foot.pos.x) * 0.5;
  const midY = (hip.pos.y + foot.pos.y) * 0.5;
  const midZ = (hip.pos.z + foot.pos.z) * 0.5;
  const fwdDot = (knee.pos.x - midX) * pelvisFwd.x
    + (knee.pos.y - midY) * pelvisFwd.y
    + (knee.pos.z - midZ) * pelvisFwd.z;

  if (fwdDot >= -0.015) return;

  const push = Math.min(0.01, (-fwdDot - 0.015) * 0.35);
  const totalW = knee.invMass + 0.5 * (hip.invMass + foot.invMass);
  if (totalW < 1e-6) return;

  const dKnee = push * (knee.invMass / totalW);
  const dHip = -push * ((0.5 * hip.invMass) / totalW);
  const dFoot = -push * ((0.5 * foot.invMass) / totalW);

  applyDampedShift(knee, pelvisFwd, dKnee);
  applyDampedShift(hip, pelvisFwd, dHip);
  applyDampedShift(foot, pelvisFwd, dFoot);
}

/**
 * Shifts a particle's position and partially shifts prev to avoid injecting phantom energy.
 * @param {{ pos: THREE.Vector3, prev: THREE.Vector3 }} p
 * @param {THREE.Vector3} axis
 * @param {number} amount
 */
function applyDampedShift(p, axis, amount) {
  p.pos.addScaledVector(axis, amount);
  p.prev.addScaledVector(axis, amount * 0.85);
}
