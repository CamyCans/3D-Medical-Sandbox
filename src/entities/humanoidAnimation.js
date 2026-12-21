import * as THREE from 'three';
import { NPC_CONFIG } from '../config/sceneConfig.js';

const HEAD_WORLD_POS = new THREE.Vector3();
const DELTA = new THREE.Vector3();

/**
 * Updates NPC idle breathing, subtle arm sway, blinking, and smooth gaze tracking.
 * @param {object} npcRig Rig handles returned by buildHumanoidNpc.
 * @param {THREE.Vector3} playerPosition Current player eye position in world space.
 * @param {number} elapsedSeconds Total elapsed simulation time in seconds.
 * @param {number} deltaSeconds Frame delta time in seconds.
 */
export function updateHumanoidNpc(npcRig, playerPosition, elapsedSeconds, deltaSeconds, flinchTimer = 0, breathingRate = 14) {
  updateBreathingAndSway(npcRig, elapsedSeconds, flinchTimer, breathingRate);
  updateBlinking(npcRig.eyelids, elapsedSeconds);
  updateHeadTracking(npcRig.root, npcRig.neckPivot, playerPosition, deltaSeconds);
}

/**
 * @param {object} npcRig
 * @param {number} t
 * @param {number} flinchTimer
 * @param {number} breathingRate
 */
function updateBreathingAndSway(npcRig, t, flinchTimer, breathingRate) {
  const breathFreq = breathingRate > 0 ? (breathingRate / 60) * Math.PI * 2 : 0;
  const breath = breathFreq > 0 ? Math.sin(t * breathFreq) : 0;
  const breathAmp = Math.min(1.4, breathingRate / 14);
  npcRig.spine.position.y = 0.04 + breath * 0.009 * breathAmp;
  npcRig.spine.scale.set(
    1 + breath * 0.013 * breathAmp,
    1 + breath * 0.008 * breathAmp,
    1 + breath * 0.02 * breathAmp
  );

  const sway = Math.sin(t * 0.65);
  npcRig.hips.rotation.z = sway * 0.015;
  npcRig.hips.position.x = sway * 0.012;
  npcRig.spine.rotation.x = flinchTimer > 0 ? -Math.sin(flinchTimer * Math.PI * 4) * 0.24 : 0;

  npcRig.leftArm.rotation.z = -0.06 - breath * 0.018;
  npcRig.rightArm.rotation.z = 0.06 + breath * 0.018;
  npcRig.leftArm.rotation.x = Math.sin(t * 0.72) * 0.03;
  npcRig.rightArm.rotation.x = -Math.sin(t * 0.72) * 0.03;
}

/**
 * @param {THREE.Mesh[]} eyelids
 * @param {number} t
 */
function updateBlinking(eyelids, t) {
  const cycle = t % 4.3;
  const isBlinking = cycle > 4.08 && cycle < 4.24;
  const blinkFactor = isBlinking ? Math.sin(((cycle - 4.08) / 0.16) * Math.PI) : 0;
  const scaleY = 0.05 + blinkFactor * 1.05;
  const posY = 0.228 - blinkFactor * 0.013;

  for (const lid of eyelids) {
    lid.scale.y = scaleY;
    lid.position.y = posY;
  }
}

/**
 * @param {THREE.Group} root
 * @param {THREE.Group} neckPivot
 * @param {THREE.Vector3} targetPos
 * @param {number} dt
 */
function updateHeadTracking(root, neckPivot, targetPos, dt) {
  neckPivot.getWorldPosition(HEAD_WORLD_POS);
  DELTA.subVectors(targetPos, HEAD_WORLD_POS);
  const horizontalDist = Math.hypot(DELTA.x, DELTA.z);

  let targetYaw = 0;
  let targetPitch = 0;

  if (horizontalDist > 0.15 && horizontalDist < NPC_CONFIG.headTrackRange) {
    const rawYaw = Math.atan2(DELTA.x, DELTA.z) - root.rotation.y;
    targetYaw = clamp(normalizeAngle(rawYaw), -NPC_CONFIG.maxHeadYaw, NPC_CONFIG.maxHeadYaw);
    const rawPitch = -Math.atan2(DELTA.y, horizontalDist);
    targetPitch = clamp(rawPitch, -NPC_CONFIG.maxHeadPitch, NPC_CONFIG.maxHeadPitch);
  }

  const blend = Math.min(1, dt * 4.5);
  neckPivot.rotation.y += (targetYaw - neckPivot.rotation.y) * blend;
  neckPivot.rotation.x += (targetPitch - neckPivot.rotation.x) * blend;
}

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Wraps an angle in radians to [-PI, PI].
 * @param {number} angle
 * @returns {number}
 */
function normalizeAngle(angle) {
  let result = angle;
  while (result > Math.PI) result -= Math.PI * 2;
  while (result < -Math.PI) result += Math.PI * 2;
  return result;
}
