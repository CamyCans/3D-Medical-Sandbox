import * as THREE from 'three';
import {
  BONE_DEF,
  CAPSULE_COLLISION_DEF,
  SELF_COLLISION_DEF,
  SKELETON_DEF,
  enforceAnatomicalHinges
} from '../physics/ragdollSkeleton.js';
import {
  FIXED_DT,
  addParticleVelocity,
  applyParticleImpulse,
  stepRagdollSubstep
} from '../physics/ragdollSolver.js';

const MAX_SUBSTEPS = 6;
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const TEMP_DIR = new THREE.Vector3();
const TEMP_RIGHT = new THREE.Vector3();
const TEMP_FWD = new THREE.Vector3();
const TEMP_ORTHO = new THREE.Vector3();
const TEMP_QUAT = new THREE.Quaternion();
const PARENT_QUAT = new THREE.Quaternion();
const TEMP_BASIS = new THREE.Matrix4();

/**
 * Creates a fixed-timestep Verlet ragdoll controller bound to an existing NPC rig.
 * @param {object} npcRig Rig returned by buildHumanoidNpc.
 * @returns {object} Ragdoll handle with activate, applyHitImpulse, update, reset, and getParticleWorldPos.
 */
export function createNpcRagdoll(npcRig) {
  const indexByName = new Map();
  const particles = SKELETON_DEF.map(([name, x, y, z, radius, invMass], idx) => {
    indexByName.set(name, idx);
    const offset = new THREE.Vector3(x, y, z);
    return { name, pos: offset.clone(), prev: offset.clone(), radius, invMass, restOffset: offset };
  });

  const constraints = BONE_DEF.map(([aName, bName, stiffness, isMuscle, mode, factor]) => {
    const a = indexByName.get(aName);
    const b = indexByName.get(bName);
    const restLen = particles[a].restOffset.distanceTo(particles[b].restOffset) * factor;
    return { a, b, restLen, stiffness, isMuscle, mode };
  });

  const selfPairs = SELF_COLLISION_DEF.map(([a, b, minDist]) => ({
    a: indexByName.get(a), b: indexByName.get(b), minDist
  }));

  const capsulePairs = CAPSULE_COLLISION_DEF.map(([a1, a2, b1, b2, minDist]) => ({
    a1: indexByName.get(a1), a2: indexByName.get(a2),
    b1: indexByName.get(b1), b2: indexByName.get(b2),
    minDist
  }));

  const byName = (name) => particles[indexByName.get(name)];
  const enforceHinges = () => enforceAnatomicalHinges(byName);
  let accumulator = 0;

  function syncFromRootPose() {
    npcRig.root.updateMatrixWorld(true);
    for (const p of particles) {
      p.pos.copy(p.restOffset).applyMatrix4(npcRig.root.matrixWorld);
      p.prev.copy(p.pos);
    }
    accumulator = 0;
  }

  /**
   * Transitions the NPC from animated standing into active ragdoll physics
   * with a subtle natural knee-buckle so vertical equilibrium breaks realistically.
   */
  function activate() {
    syncFromRootPose();
    TEMP_RIGHT.subVectors(byName('rHip').pos, byName('lHip').pos).normalize();
    TEMP_FWD.crossVectors(TEMP_RIGHT, UP).normalize();

    // Gentle forward knee buckle + slight lateral imbalance so the body crumples naturally
    const side = Math.random() < 0.5 ? -1 : 1;
    addParticleVelocity(byName('lKnee'), TEMP_FWD.x * 0.24, -0.08, TEMP_FWD.z * 0.24);
    addParticleVelocity(byName('rKnee'), TEMP_FWD.x * 0.18, -0.06, TEMP_FWD.z * 0.18);
    addParticleVelocity(byName('pelvis'), TEMP_RIGHT.x * side * 0.08, -0.14, TEMP_RIGHT.z * side * 0.08);
    addParticleVelocity(byName('chest'), TEMP_RIGHT.x * side * 0.12, 0, TEMP_RIGHT.z * side * 0.12);
  }

  /**
   * Applies a localized gunshot impact impulse with modest upper-body rotational transfer.
   * @param {string} particleName Target particle name.
   * @param {THREE.Vector3} impulse Impulse vector (kg*m/s).
   */
  function applyHitImpulse(particleName, impulse) {
    const p = byName(particleName) || byName('chest');
    applyParticleImpulse(p, impulse);

    const tipSide = particleName.startsWith('l')
      ? -1
      : particleName.startsWith('r')
        ? 1
        : (Math.random() < 0.5 ? -1 : 1);

    const chestPush = impulse.clone().multiplyScalar(0.28);
    chestPush.x += tipSide * 0.28;
    if (p.name !== 'chest') applyParticleImpulse(byName('chest'), chestPush);
    if (p.name !== 'abdomen') applyParticleImpulse(byName('abdomen'), impulse.clone().multiplyScalar(0.16));
    if (p.name !== 'pelvis') applyParticleImpulse(byName('pelvis'), impulse.clone().multiplyScalar(0.08));
  }

  /** @param {number} dt @param {number} muscleStiffness */
  function update(dt, muscleStiffness) {
    accumulator += Math.min(dt, 0.05);
    let substeps = 0;
    while (accumulator >= FIXED_DT && substeps < MAX_SUBSTEPS) {
      stepRagdollSubstep(
        particles, constraints, selfPairs, capsulePairs, muscleStiffness, enforceHinges
      );
      accumulator -= FIXED_DT;
      substeps++;
    }
    if (substeps === MAX_SUBSTEPS) accumulator = 0;
    applyParticlesToRig(npcRig, byName);
  }

  function reset() {
    npcRig.root.position.set(0, 0, -1.1);
    npcRig.root.rotation.set(0, 0, 0);
    npcRig.hips.position.set(0, 0.9, 0);
    npcRig.hips.quaternion.identity();
    npcRig.spine.position.set(0, 0.04, 0);
    npcRig.spine.quaternion.identity();
    npcRig.spine.scale.set(1, 1, 1);
    npcRig.neckPivot.quaternion.identity();
    npcRig.leftArm.quaternion.identity();
    npcRig.rightArm.quaternion.identity();
    npcRig.leftForearmPivot.quaternion.identity();
    npcRig.rightForearmPivot.quaternion.identity();
    npcRig.leftLeg.quaternion.identity();
    npcRig.rightLeg.quaternion.identity();
    if (npcRig.leftKneePivot) npcRig.leftKneePivot.quaternion.identity();
    if (npcRig.rightKneePivot) npcRig.rightKneePivot.quaternion.identity();
    syncFromRootPose();
  }

  function getParticleWorldPos(name, out = new THREE.Vector3()) {
    return out.copy((byName(name) || byName('chest')).pos);
  }

  syncFromRootPose();
  return { activate, applyHitImpulse, update, reset, getParticleWorldPos };
}

/**
 * Syncs the hierarchical Three.js humanoid rig to the simulated Verlet particles,
 * including articulated waist/spine bending between pelvis and chest.
 * @param {object} rig
 * @param {(name: string) => { pos: THREE.Vector3 }} byName
 */
function applyParticlesToRig(rig, byName) {
  const pelvis = byName('pelvis').pos;
  const abdomen = byName('abdomen').pos;
  const chest = byName('chest').pos;
  const lHip = byName('lHip').pos;
  const rHip = byName('rHip').pos;
  const lShoulder = byName('lShoulder').pos;
  const rShoulder = byName('rShoulder').pos;

  rig.root.position.set(0, 0, 0);
  rig.root.rotation.set(0, 0, 0);
  rig.hips.position.copy(pelvis);

  // Pelvis orientation from pelvis->abdomen and lHip->rHip
  setBasisQuaternion(rig.hips.quaternion, pelvis, abdomen, lHip, rHip);
  rig.hips.updateMatrixWorld(true);

  // Articulated spine orientation from abdomen->chest and lShoulder->rShoulder
  rig.spine.position.set(0, 0.04, 0);
  rig.spine.scale.set(1, 1, 1);
  if (setBasisQuaternion(TEMP_QUAT, abdomen, chest, lShoulder, rShoulder)) {
    rig.hips.getWorldQuaternion(PARENT_QUAT);
    rig.spine.quaternion.copy(PARENT_QUAT).invert().multiply(TEMP_QUAT);
  } else {
    rig.spine.quaternion.identity();
  }
  rig.spine.updateMatrixWorld(true);

  aimChildGroup(rig.neckPivot, byName('neck').pos, byName('head').pos, UP);
  aimChildGroup(rig.leftArm, lShoulder, byName('lElbow').pos, DOWN);
  aimChildGroup(rig.rightArm, rShoulder, byName('rElbow').pos, DOWN);
  aimChildGroup(rig.leftForearmPivot, byName('lElbow').pos, byName('lHand').pos, DOWN);
  aimChildGroup(rig.rightForearmPivot, byName('rElbow').pos, byName('rHand').pos, DOWN);
  aimChildGroup(rig.leftLeg, lHip, byName('lKnee').pos, DOWN);
  aimChildGroup(rig.rightLeg, rHip, byName('rKnee').pos, DOWN);
  if (rig.leftKneePivot) aimChildGroup(rig.leftKneePivot, byName('lKnee').pos, byName('lFoot').pos, DOWN);
  if (rig.rightKneePivot) aimChildGroup(rig.rightKneePivot, byName('rKnee').pos, byName('rFoot').pos, DOWN);
}

/**
 * Builds an orthonormal world quaternion from an up segment and a left-to-right segment.
 * @param {THREE.Quaternion} outTarget
 * @param {THREE.Vector3} basePos
 * @param {THREE.Vector3} topPos
 * @param {THREE.Vector3} leftPos
 * @param {THREE.Vector3} rightPos
 * @returns {boolean} True if basis was valid.
 */
function setBasisQuaternion(outTarget, basePos, topPos, leftPos, rightPos) {
  TEMP_DIR.subVectors(topPos, basePos);
  TEMP_RIGHT.subVectors(rightPos, leftPos);
  if (TEMP_DIR.lengthSq() < 1e-6 || TEMP_RIGHT.lengthSq() < 1e-6) return false;
  TEMP_DIR.normalize();
  TEMP_RIGHT.normalize();
  TEMP_FWD.crossVectors(TEMP_RIGHT, TEMP_DIR);
  if (TEMP_FWD.lengthSq() < 1e-6) return false;
  TEMP_FWD.normalize();
  TEMP_ORTHO.crossVectors(TEMP_DIR, TEMP_FWD).normalize();
  TEMP_BASIS.makeBasis(TEMP_ORTHO, TEMP_DIR, TEMP_FWD);
  outTarget.setFromRotationMatrix(TEMP_BASIS);
  return true;
}

/** @param {THREE.Object3D} group @param {THREE.Vector3} startPos @param {THREE.Vector3} endPos @param {THREE.Vector3} localAxis */
function aimChildGroup(group, startPos, endPos, localAxis) {
  if (!group.parent) return;
  group.parent.getWorldQuaternion(PARENT_QUAT);
  TEMP_DIR.subVectors(endPos, startPos);
  if (TEMP_DIR.lengthSq() < 1e-6) return;
  TEMP_DIR.normalize();
  TEMP_QUAT.setFromUnitVectors(localAxis, TEMP_DIR);
  group.quaternion.copy(PARENT_QUAT).invert().multiply(TEMP_QUAT);
  group.updateMatrixWorld(true);
}
