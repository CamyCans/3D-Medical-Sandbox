/**
 * Facade for NPC anatomical state, ballistic trauma recording, internal organ/artery
 * hits, bone fractures, dislocations, treatments, and physiological vitals.
 */
import {
  ARTERY_DEFS,
  BODY_REGIONS,
  CAST_PARTS,
  INTERNAL_MESH_TO_BONE_REGION,
  INTERNAL_MESH_TO_ORGAN,
  MAX_BLOOD_ML,
  NORMAL_BREATH_RPM,
  NORMAL_HR_BPM,
  NORMAL_SPO2,
  ORGAN_DEFS,
  TOURNIQUET_PARTS
} from '../medical/medicalConstants.js';
import {
  computePartInspectionReport,
  stepPhysiology
} from '../medical/physiologyEngine.js';

export { BODY_REGIONS, CAST_PARTS, MAX_BLOOD_ML, TOURNIQUET_PARTS };
export {
  administerPainkiller,
  applyBandage,
  applyCast,
  applyTourniquet,
  disinfectWound,
  extractBullet,
  relocateJoint,
  removeBandage,
  removeCast,
  removeTourniquet
} from '../medical/medicalTreatments.js';

/**
 * Creates a fresh mutable anatomy & vitals state object for the NPC.
 * @returns {object} State object tracking organs, limbs, wounds, blood, pain, and vitals.
 */
export function createNpcAnatomyState() {
  const woundsByPart = {};
  const limbs = {};
  for (const partId of Object.keys(BODY_REGIONS)) {
    woundsByPart[partId] = [];
    limbs[partId] = {
      boneStatus: 'intact', // 'intact' | 'fractured'
      boneHealProgress: 0,
      hasCast: false,
      jointStatus: 'intact', // 'intact' | 'dislocated'
      tourniquet: false,
      tourniquetTimer: 0
    };
  }

  const organs = {};
  for (const [id, def] of Object.entries(ORGAN_DEFS)) {
    organs[id] = {
      id,
      label: def.label,
      regionId: def.regionId,
      integrity: 100
    };
  }

  return {
    health: 100,
    bloodVolumeMl: MAX_BLOOD_ML,
    bloodVolume: 100,
    internalBloodLossMl: 0,
    externalBleedMl: 0,
    internalBleedMl: 0,
    baseInternalBleedMl: 0,
    muscleStiffness: 1.0,
    heartRate: NORMAL_HR_BPM,
    breathingRate: NORMAL_BREATH_RPM,
    spO2: NORMAL_SPO2,
    bloodPressure: { systolic: 120, diastolic: 78 },
    pain: 0,
    adrenaline: 0,
    painkillerLevel: 0,
    painkillersGiven: 0,
    brainOxygen: 100,
    brainDamage: 0,
    regenActive: false,
    status: 'alive', // 'alive' | 'unconscious' | 'critical' | 'cardiac_arrest' | 'brain_dead'
    isRagdoll: false,
    nextWoundId: 1,
    flinchTimer: 0,
    organs,
    limbs,
    woundsByPart
  };
}

/**
 * Applies ballistic damage to directly struck internal organs or bone meshes.
 * @param {object} state Anatomy state.
 * @param {string[]} internalIds Internal mesh IDs intersected along the bullet ray.
 * @param {number} damageMult Weapon damage multiplier.
 * @returns {{ hitOrgans: string[], hitBoneRegion: string | null }}
 */
function applyInternalRayHits(state, internalIds, damageMult) {
  const hitOrgans = [];
  let hitBoneRegion = null;

  for (const rawId of internalIds) {
    const organId = INTERNAL_MESH_TO_ORGAN[rawId];
    if (organId && state.organs[organId] && !hitOrgans.includes(organId)) {
      const org = state.organs[organId];
      const dmg = Math.min(100, (organId === 'brain' ? 82 : organId === 'heart' ? 68 : 42) * damageMult);
      org.integrity = Math.max(0, org.integrity - dmg);
      hitOrgans.push(organId);
      state.baseInternalBleedMl += ORGAN_DEFS[organId].internalBleedMl * 0.42 * damageMult;
      if (organId === 'brain') {
        state.brainDamage = Math.min(100, state.brainDamage + dmg);
      }
      if (organId === 'spine' && org.integrity < 65) {
        state.isRagdoll = true;
      }
    }

    const boneRegion = INTERNAL_MESH_TO_BONE_REGION[rawId];
    if (boneRegion && !hitBoneRegion) {
      hitBoneRegion = boneRegion;
    }
  }

  return { hitOrgans, hitBoneRegion };
}

/**
 * Records a gunshot wound on a body region, resolving artery hits, internal organ hits,
 * bone fractures, joint dislocations, pain, and adrenaline spikes.
 * @param {object} state Anatomy state.
 * @param {string} partId Key in BODY_REGIONS.
 * @param {{ x: number, y: number, z: number }} localOffset Impact position in mesh local space.
 * @param {number} elapsedSeconds Current simulation time in seconds.
 * @param {{
 *   damageMultiplier?: number,
 *   bleedMultiplier?: number,
 *   weaponName?: string,
 *   internalHits?: string[]
 * }} [options] Optional weapon and raycast modifiers.
 * @returns {{ region: object, wound: object, triggeredRagdoll: boolean }}
 */
export function recordGunshotWound(state, partId, localOffset, elapsedSeconds, options = {}) {
  const region = BODY_REGIONS[partId] || BODY_REGIONS.chest;
  const damageMult = options.damageMultiplier ?? 1.0;
  const bleedMult = options.bleedMultiplier ?? 1.0;
  const weaponName = options.weaponName || 'Pistol';
  const internalHits = options.internalHits || [];

  const { hitOrgans, hitBoneRegion } = applyInternalRayHits(state, internalHits, damageMult);
  const arteryDef = ARTERY_DEFS[region.id];
  const isArterial = Boolean(arteryDef && Math.random() < Math.min(0.9, arteryDef.chance * bleedMult));

  const scaledDamage = region.damage * damageMult;
  const baseBleedMl = isArterial
    ? arteryDef.bleedMlPerSec * (0.85 + Math.random() * 0.3) * bleedMult
    : region.bleedMlPerSec * bleedMult;

  const hasInternalBleed = hitOrgans.length > 0 || Math.random() < region.internalChance * 0.55;
  const internalBleedRate = hasInternalBleed
    ? (10 + Math.random() * 18) * bleedMult
    : 0;

  const severity = isArterial || hitOrgans.includes('heart') || hitOrgans.includes('brain') || scaledDamage >= 45
    ? 'Critical'
    : scaledDamage >= 20 || hitOrgans.length > 0
      ? 'Severe'
      : 'Moderate';

  const hasBullet = Math.random() < 0.68; // ~68% lodged, ~32% pass-through
  const wound = {
    id: state.nextWoundId++,
    partId: region.id,
    severity,
    bleedRate: baseBleedMl,
    internalBleedRate,
    isArterial,
    arteryLabel: isArterial ? arteryDef.label : null,
    organHits: hitOrgans.map((id) => ORGAN_DEFS[id].label),
    weaponName,
    localOffset,
    time: elapsedSeconds,
    hasBullet,
    disinfected: false,
    infectionRisk: hasBullet ? 18 : 10,
    bandaged: false,
    bandageQuality: 0,
    clotFactor: 1.0,
    painValue: Math.min(34, 8 + scaledDamage * 0.42)
  };
  state.woundsByPart[region.id].push(wound);

  const limb = state.limbs[region.id];
  const wasRagdoll = state.isRagdoll;
  if (limb) {
    const fractureRoll = Math.random() < Math.min(0.92, region.fractureChance * damageMult);
    if ((hitBoneRegion === region.id || fractureRoll) && limb.boneStatus !== 'fractured') {
      limb.boneStatus = 'fractured';
      limb.boneHealProgress = 0;
    }
    const dislocateRoll = region.jointLabel && Math.random() < region.dislocateChance * damageMult;
    if (dislocateRoll && limb.jointStatus !== 'dislocated') {
      limb.jointStatus = 'dislocated';
    }
  }

  state.health = Math.max(0, state.health - scaledDamage * 0.85);
  state.pain = Math.min(100, state.pain + wound.painValue);
  state.adrenaline = Math.min(100, state.adrenaline + Math.min(48, 18 + scaledDamage * 0.6));
  state.flinchTimer = 0.25;

  if (region.id === 'head' && hitOrgans.includes('brain')) {
    if (damageMult >= 0.8 || state.brainDamage >= 95) {
      state.brainDamage = 100;
      state.organs.brain.integrity = 0;
      state.status = 'brain_dead';
      state.heartRate = 0;
      state.breathingRate = 0;
    }
    state.isRagdoll = true;
  } else if (state.health <= 38 || (limb && limb.boneStatus === 'fractured' && region.id.includes('Leg'))) {
    state.isRagdoll = true;
  }

  return {
    region,
    wound,
    triggeredRagdoll: !wasRagdoll && state.isRagdoll
  };
}

/**
 * Advances physiological simulation (hemorrhage, organs, pain, adrenaline, HR/RR, regen).
 * @param {object} state Anatomy state.
 * @param {number} dt Delta seconds.
 * @returns {number} Active blood loss rate in mL/s.
 */
export function updateNpcVitals(state, dt) {
  return stepPhysiology(state, dt);
}

/**
 * Returns a clinical inspection report for a specific body region.
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @returns {object}
 */
export function getPartInspectionReport(state, partId) {
  return computePartInspectionReport(state, partId);
}
