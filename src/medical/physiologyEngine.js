import {
  BODY_REGIONS,
  MAX_BLOOD_ML,
  NORMAL_BREATH_RPM,
  NORMAL_HR_BPM,
  NORMAL_SPO2
} from './medicalConstants.js';

/**
 * Computes effective external and internal bleed rates in mL/s for a single frame.
 * @param {object} state Anatomy state.
 * @returns {{ externalBleedMl: number, arterialBleedMl: number, internalBleedMl: number, totalBleedMl: number }}
 */
export function calculateBleedRates(state) {
  let externalBleedMl = 0;
  let arterialBleedMl = 0;
  let internalBleedMl = state.baseInternalBleedMl;

  for (const [partId, wounds] of Object.entries(state.woundsByPart)) {
    const limb = state.limbs[partId];
    const tqFactor = limb && limb.tourniquet ? 0.06 : 1.0;

    for (const w of wounds) {
      const bandageFactor = w.bandaged ? (1 - w.bandageQuality) : 1.0;
      const effectiveExternal = w.bleedRate * bandageFactor * tqFactor * w.clotFactor;
      externalBleedMl += effectiveExternal;
      if (w.isArterial) {
        arterialBleedMl += effectiveExternal;
      }
      if (w.internalBleedRate > 0) {
        internalBleedMl += w.internalBleedRate * w.clotFactor;
      }
    }
  }

  // Lower blood pressure slightly slows active hemorrhage
  const pressureFactor = state.status === 'cardiac_arrest' || state.status === 'brain_dead'
    ? 0.22
    : Math.max(0.32, state.bloodVolume / 100);

  return {
    externalBleedMl: externalBleedMl * pressureFactor,
    arterialBleedMl: arterialBleedMl * pressureFactor,
    internalBleedMl: internalBleedMl * pressureFactor,
    totalBleedMl: (externalBleedMl + internalBleedMl) * pressureFactor
  };
}

/**
 * Computes effective patient pain (0..100) from active injuries, fractures, dislocations,
 * tourniquets, and analgesic suppression.
 * @param {object} state Anatomy state.
 * @returns {number} Raw target pain before analgesic suppression.
 */
function calculateRawPain(state) {
  let total = 0;
  for (const [partId, wounds] of Object.entries(state.woundsByPart)) {
    const limb = state.limbs[partId];
    for (const w of wounds) {
      total += w.bandaged ? w.painValue * 0.55 : w.painValue;
    }
    if (limb) {
      if (limb.boneStatus === 'fractured') total += limb.hasCast ? 10 : 28;
      if (limb.jointStatus === 'dislocated') total += 24;
      if (limb.tourniquet) total += 14 + Math.min(20, limb.tourniquetTimer * 0.2);
    }
  }
  return Math.min(100, total);
}

/**
 * Advances pain, adrenaline, and painkiller pharmacokinetics.
 * @param {object} state Anatomy state.
 * @param {number} dt Delta seconds.
 */
function updateNeurochemistry(state, dt) {
  const rawPain = calculateRawPain(state);
  const analgesicMask = Math.min(0.88, state.painkillerLevel / 105);
  const targetPain = state.status === 'brain_dead' ? 0 : rawPain * (1 - analgesicMask);
  state.pain += (targetPain - state.pain) * Math.min(1, dt * 1.4);

  const bloodLossPct = 100 - state.bloodVolume;
  const targetAdrenaline = state.status === 'brain_dead'
    ? 0
    : Math.min(100, state.pain * 0.72 + bloodLossPct * 1.35 + (state.status === 'critical' ? 20 : 0));
  const adrenRate = targetAdrenaline > state.adrenaline ? 2.2 : 0.14;
  state.adrenaline += (targetAdrenaline - state.adrenaline) * Math.min(1, dt * adrenRate);

  // Analgesic metabolizes slowly (~90s half-life feel)
  state.painkillerLevel = Math.max(0, state.painkillerLevel - dt * 0.55);
}

/**
 * Updates respiration rate, blood oxygenation (SpO2), heart rate, and arterial pressure.
 * @param {object} state Anatomy state.
 * @param {number} dt Delta seconds.
 */
function updateCardioRespiratory(state, dt) {
  const heartHealth = state.organs.heart.integrity / 100;
  const lungAvg = (state.organs.leftLung.integrity + state.organs.rightLung.integrity) / 200;
  const brainHealth = state.organs.brain.integrity / 100;
  const spineHealth = state.organs.spine.integrity / 100;
  const bloodPct = state.bloodVolume;
  const overdoseDepress = state.painkillerLevel > 78 ? (state.painkillerLevel - 78) * 0.32 : 0;

  if (state.status === 'brain_dead') {
    state.breathingRate = 0;
    state.heartRate = 0;
    state.spO2 = Math.max(0, state.spO2 - dt * 3.5);
    state.bloodPressure.systolic = 0;
    state.bloodPressure.diastolic = 0;
    return;
  }

  // Respiratory drive depends on brain, spine, lungs, adrenaline, and overdose depression
  const driveFactor = Math.max(0, Math.min(1, brainHealth * 1.25)) * Math.max(0.25, spineHealth);
  const hypoxiaBoost = Math.max(0, NORMAL_SPO2 - state.spO2) * 0.35;
  const targetBreath = state.status === 'cardiac_arrest'
    ? 0
    : Math.max(0, (NORMAL_BREATH_RPM + state.adrenaline * 0.14 + state.pain * 0.08 + hypoxiaBoost - overdoseDepress) * driveFactor);
  state.breathingRate += (targetBreath - state.breathingRate) * Math.min(1, dt * 1.2);

  // Oxygen saturation depends on ventilation, lung integrity, and blood volume
  const ventilationOk = state.breathingRate > 4 ? Math.min(1, state.breathingRate / 12) : state.breathingRate / 8;
  const lungFactor = Math.max(0.2, Math.min(1.0, lungAvg * 1.1));
  const bloodO2Factor = Math.max(0.35, Math.min(1.0, bloodPct / 78));
  const targetSpO2 = Math.max(0, Math.min(99, NORMAL_SPO2 * lungFactor * ventilationOk * bloodO2Factor));
  const o2Speed = targetSpO2 < state.spO2 ? 0.28 : 0.45;
  state.spO2 += (targetSpO2 - state.spO2) * Math.min(1, dt * o2Speed);

  // Heart rate: compensatory tachycardia in shock/pain/adrenaline, collapses on severe hypovolemia or heart damage
  if (state.status === 'cardiac_arrest') {
    state.heartRate = Math.max(0, Math.round(state.heartRate - dt * 28));
  } else {
    const shockBoost = bloodPct < 92 ? (92 - bloodPct) * 1.3 : 0;
    const painBoost = state.pain * 0.38 + state.adrenaline * 0.42;
    const sedativeDrop = state.painkillerLevel * 0.16;
    const rawHr = (NORMAL_HR_BPM + shockBoost + painBoost - sedativeDrop) * Math.max(0.25, heartHealth * 1.1);
    const collapsePenalty = bloodPct < 42 ? (42 - bloodPct) * 4.5 : 0;
    const targetHr = Math.max(0, Math.min(195, rawHr - collapsePenalty));
    state.heartRate += (targetHr - state.heartRate) * Math.min(1, dt * 1.8);
  }

  // Blood pressure scales with volume, heart output, and adrenaline vasoconstriction
  const bpFactor = (bloodPct / 100) * Math.max(0.2, heartHealth) * (1 + state.adrenaline * 0.002);
  const systolic = state.heartRate > 5 ? Math.round(Math.max(0, Math.min(185, 120 * bpFactor))) : 0;
  const diastolic = systolic > 0 ? Math.round(Math.max(0, systolic * 0.65)) : 0;
  state.bloodPressure.systolic = systolic;
  state.bloodPressure.diastolic = diastolic;
}

/**
 * Updates brain oxygenation, irreversible brain damage, and overall patient status.
 * @param {object} state Anatomy state.
 * @param {number} dt Delta seconds.
 */
function updateBrainAndStatus(state, dt) {
  const perfusing = state.heartRate >= 28 && state.bloodVolume >= 34;
  const oxygenSupply = perfusing ? state.spO2 : 0;
  const targetBrainO2 = Math.max(0, Math.min(100, oxygenSupply));
  const o2Rate = targetBrainO2 < state.brainOxygen ? 0.35 : 0.7;
  state.brainOxygen += (targetBrainO2 - state.brainOxygen) * Math.min(1, dt * o2Rate);

  // Irreversible brain damage accumulates during hypoxia or cardiac arrest
  if (state.brainOxygen < 55) {
    const severity = (55 - state.brainOxygen) / 55;
    state.brainDamage = Math.min(100, state.brainDamage + severity * 3.8 * dt);
    state.organs.brain.integrity = Math.max(0, 100 - state.brainDamage);
  }

  if (state.brainDamage >= 99.5 || state.organs.brain.integrity <= 1) {
    state.status = 'brain_dead';
    state.isRagdoll = true;
    state.heartRate = 0;
    state.breathingRate = 0;
    return;
  }

  if (state.bloodVolume <= 30 || state.organs.heart.integrity <= 12 || (state.heartRate <= 8 && state.bloodVolume < 45)) {
    state.status = 'cardiac_arrest';
    state.isRagdoll = true;
    return;
  }

  if (state.bloodVolume <= 58 || state.spO2 < 72 || state.organs.heart.integrity < 45) {
    state.status = 'critical';
    state.isRagdoll = true;
    return;
  }

  if (state.bloodVolume <= 72 || state.brainOxygen < 75 || state.pain > 82) {
    state.status = 'unconscious';
    state.isRagdoll = true;
    return;
  }

  state.status = 'alive';
}

/**
 * Handles natural clotting on minor/bandaged wounds and slow passive regeneration when stabilized.
 * @param {object} state Anatomy state.
 * @param {number} dt Delta seconds.
 * @param {number} totalBleedMl Current total bleed rate in mL/s.
 */
function updateClottingAndRegen(state, dt, totalBleedMl) {
  for (const [partId, wounds] of Object.entries(state.woundsByPart)) {
    const limb = state.limbs[partId];
    for (const w of wounds) {
      if (w.bandaged || !w.isArterial) {
        const clotSpeed = w.bandaged ? 0.018 : (w.disinfected ? 0.008 : 0.003);
        w.clotFactor = Math.max(0.05, w.clotFactor - clotSpeed * dt);
      }
      if (!w.disinfected && !w.bandaged) {
        w.infectionRisk = Math.min(100, w.infectionRisk + dt * 0.45);
      }
    }

    if (!limb) continue;
    if (limb.tourniquet) limb.tourniquetTimer += dt;
    if (limb.boneStatus === 'fractured' && limb.hasCast) {
      limb.boneHealProgress = Math.min(100, limb.boneHealProgress + dt * 1.1);
      if (limb.boneHealProgress >= 100) {
        limb.boneStatus = 'intact';
      }
    }
  }

  const isStable = state.status === 'alive' && totalBleedMl < 8 && state.spO2 >= 86;
  state.regenActive = isStable && (state.bloodVolume < 100 || state.health < 100);
  if (!state.regenActive) return;

  state.bloodVolumeMl = Math.min(MAX_BLOOD_ML, state.bloodVolumeMl + dt * 18);
  state.bloodVolume = (state.bloodVolumeMl / MAX_BLOOD_ML) * 100;
  state.health = Math.min(100, state.health + dt * 0.9);
}

/**
 * Steps the complete physiological simulation forward by dt seconds.
 * @param {object} state Anatomy state.
 * @param {number} dt Delta seconds.
 * @returns {number} Total active blood loss rate in mL/s.
 */
export function stepPhysiology(state, dt) {
  state.flinchTimer = Math.max(0, state.flinchTimer - dt);

  const rates = calculateBleedRates(state);
  state.externalBleedMl = rates.externalBleedMl;
  state.internalBleedMl = rates.internalBleedMl;

  if (rates.totalBleedMl > 0 && state.bloodVolumeMl > 0) {
    const loss = Math.min(state.bloodVolumeMl, rates.totalBleedMl * dt);
    state.bloodVolumeMl -= loss;
    state.bloodVolume = (state.bloodVolumeMl / MAX_BLOOD_ML) * 100;
    state.internalBloodLossMl += Math.min(loss, rates.internalBleedMl * dt);
  }

  updateNeurochemistry(state, dt);
  updateCardioRespiratory(state, dt);
  updateBrainAndStatus(state, dt);
  updateClottingAndRegen(state, dt, rates.totalBleedMl);

  const targetStiffness = state.status === 'brain_dead'
    ? 0.04
    : state.status === 'cardiac_arrest'
      ? 0.06
      : state.status === 'critical'
        ? 0.22
        : state.status === 'unconscious'
          ? 0.34
          : 0.85;
  state.muscleStiffness += (targetStiffness - state.muscleStiffness) * Math.min(1, dt * 0.9);

  return rates.totalBleedMl;
}

/**
 * Computes a concise clinical inspection report for a single body region.
 * @param {object} state Anatomy state.
 * @param {string} partId Body region ID.
 * @returns {object} Detailed limb report for the inspection UI.
 */
export function computePartInspectionReport(state, partId) {
  const region = BODY_REGIONS[partId];
  const limb = state.limbs[partId];
  const wounds = state.woundsByPart[partId] || [];
  let status = 'Intact';
  let activeBleedMl = 0;
  let internalBleedMl = 0;
  let severedArtery = null;

  for (const w of wounds) {
    const tqFactor = limb && limb.tourniquet ? 0.06 : 1.0;
    const bandageFactor = w.bandaged ? (1 - w.bandageQuality) : 1.0;
    activeBleedMl += w.bleedRate * bandageFactor * tqFactor * w.clotFactor;
    internalBleedMl += w.internalBleedRate * w.clotFactor;
    if (w.isArterial && w.arteryLabel) severedArtery = w.arteryLabel;
    if (w.severity === 'Critical') status = 'Critical';
    else if (w.severity === 'Severe' && status !== 'Critical') status = 'Severe';
    else if (status === 'Intact') status = 'Injured';
  }

  if (limb && (limb.boneStatus === 'fractured' || limb.jointStatus === 'dislocated') && status === 'Intact') {
    status = 'Injured';
  }

  const organs = Object.values(state.organs).filter((org) => org.regionId === partId);
  return {
    partId,
    label: region ? region.label : partId,
    boneLabel: region ? region.boneLabel : 'Bone',
    jointLabel: region ? region.jointLabel : null,
    status,
    wounds,
    activeBleedMl,
    internalBleedMl,
    severedArtery,
    limb,
    organs
  };
}
