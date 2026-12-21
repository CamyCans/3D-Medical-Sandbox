import { CAST_PARTS, TOURNIQUET_PARTS } from './medicalConstants.js';

/**
 * Finds a specific wound on a body region.
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @param {number} woundId Wound ID.
 * @returns {object | null}
 */
function findWound(state, partId, woundId) {
  const wounds = state.woundsByPart[partId];
  if (!wounds) return null;
  return wounds.find((w) => w.id === woundId) || null;
}

/**
 * Extracts a lodged bullet from a wound. Removes mechanical irritation and lowers pain slightly.
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @param {number} woundId Wound ID.
 * @returns {boolean} True if bullet was extracted.
 */
export function extractBullet(state, partId, woundId) {
  const wound = findWound(state, partId, woundId);
  if (!wound || !wound.hasBullet || wound.bandaged) return false;
  wound.hasBullet = false;
  wound.painValue = Math.max(2, wound.painValue * 0.72);
  wound.bleedRate = wound.bleedRate * 1.12; // brief reopening if not yet bandaged
  state.pain = Math.min(100, state.pain + 14);
  state.adrenaline = Math.min(100, state.adrenaline + 10);
  return true;
}

/**
 * Disinfects an unbandaged wound to eliminate contamination and accelerate healing.
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @param {number} woundId Wound ID.
 * @returns {boolean} True if wound was disinfected.
 */
export function disinfectWound(state, partId, woundId) {
  const wound = findWound(state, partId, woundId);
  if (!wound || wound.disinfected || wound.bandaged) return false;
  wound.disinfected = true;
  wound.infectionRisk = 0;
  state.pain = Math.min(100, state.pain + 4);
  return true;
}

/**
 * Applies a sterile bandage to a specific gunshot wound, dramatically reducing external bleeding.
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @param {number} woundId Wound ID.
 * @returns {boolean} True if bandage was applied.
 */
export function applyBandage(state, partId, woundId) {
  const wound = findWound(state, partId, woundId);
  if (!wound || wound.bandaged) return false;
  wound.bandaged = true;
  wound.bandageQuality = wound.isArterial ? 0.82 : 0.96;
  return true;
}

/**
 * Removes an applied bandage from a wound (e.g., to extract a bullet or disinfect).
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @param {number} woundId Wound ID.
 * @returns {boolean} True if bandage was removed.
 */
export function removeBandage(state, partId, woundId) {
  const wound = findWound(state, partId, woundId);
  if (!wound || !wound.bandaged) return false;
  wound.bandaged = false;
  wound.bandageQuality = 0;
  return true;
}

/**
 * Applies a tourniquet to a limb, clamping arterial and venous blood loss from that region.
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @returns {boolean} True if tourniquet was applied.
 */
export function applyTourniquet(state, partId) {
  const limb = state.limbs[partId];
  if (!limb || !TOURNIQUET_PARTS.has(partId) || limb.tourniquet) return false;
  limb.tourniquet = true;
  limb.tourniquetTimer = 0;
  state.pain = Math.min(100, state.pain + 12);
  return true;
}

/**
 * Removes an active tourniquet from a limb.
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @returns {boolean} True if tourniquet was removed.
 */
export function removeTourniquet(state, partId) {
  const limb = state.limbs[partId];
  if (!limb || !limb.tourniquet) return false;
  limb.tourniquet = false;
  limb.tourniquetTimer = 0;
  return true;
}

/**
 * Applies a plaster cast to immobilize a fractured limb bone.
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @returns {boolean} True if cast was applied.
 */
export function applyCast(state, partId) {
  const limb = state.limbs[partId];
  if (!limb || !CAST_PARTS.has(partId) || limb.hasCast || limb.boneStatus !== 'fractured') {
    return false;
  }
  limb.hasCast = true;
  limb.boneHealProgress = Math.max(limb.boneHealProgress, 0);
  return true;
}

/**
 * Removes a cast from a limb.
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @returns {boolean} True if cast was removed.
 */
export function removeCast(state, partId) {
  const limb = state.limbs[partId];
  if (!limb || !limb.hasCast) return false;
  limb.hasCast = false;
  return true;
}

/**
 * Reduces (relocates) a dislocated joint on a limb.
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @returns {boolean} True if joint was relocated.
 */
export function relocateJoint(state, partId) {
  const limb = state.limbs[partId];
  if (!limb || limb.jointStatus !== 'dislocated') return false;
  limb.jointStatus = 'intact';
  state.pain = Math.min(100, state.pain + 16);
  state.adrenaline = Math.min(100, state.adrenaline + 12);
  return true;
}

/**
 * Administers a dose of analgesic painkiller (morphine-like).
 * High cumulative doses (>80) slightly depress respiratory rate.
 * @param {object} state Anatomy state.
 * @param {number} [amount=38] Dose potency (0..100 scale).
 * @returns {boolean} True if administered.
 */
export function administerPainkiller(state, amount = 38) {
  if (state.status === 'brain_dead') return false;
  state.painkillerLevel = Math.min(100, state.painkillerLevel + amount);
  state.painkillersGiven += 1;
  return true;
}
