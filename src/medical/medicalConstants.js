/**
 * Anatomical constants, organ definitions, arterial vessel maps, and hemorrhage
 * thresholds for realistic physiological simulation.
 */

export const MAX_BLOOD_ML = 5000;
export const NORMAL_HR_BPM = 72;
export const NORMAL_BREATH_RPM = 14;
export const NORMAL_SPO2 = 98;

export const TOURNIQUET_PARTS = new Set([
  'leftUpperArm',
  'leftForearm',
  'rightUpperArm',
  'rightForearm',
  'leftLeg',
  'rightLeg'
]);

export const CAST_PARTS = new Set([
  'leftUpperArm',
  'leftForearm',
  'rightUpperArm',
  'rightForearm',
  'leftLeg',
  'rightLeg'
]);

/**
 * Vital internal organs with physiological roles and damage effects.
 * @type {Record<string, { id: string, label: string, regionId: string, internalBleedMl: number }>}
 */
export const ORGAN_DEFS = Object.freeze({
  brain: { id: 'brain', label: 'Brain', regionId: 'head', internalBleedMl: 18 },
  heart: { id: 'heart', label: 'Heart', regionId: 'chest', internalBleedMl: 65 },
  leftLung: { id: 'leftLung', label: 'Left Lung', regionId: 'chest', internalBleedMl: 28 },
  rightLung: { id: 'rightLung', label: 'Right Lung', regionId: 'chest', internalBleedMl: 28 },
  liver: { id: 'liver', label: 'Liver', regionId: 'abdomen', internalBleedMl: 42 },
  stomach: { id: 'stomach', label: 'Stomach', regionId: 'abdomen', internalBleedMl: 18 },
  spine: { id: 'spine', label: 'Spinal Cord', regionId: 'neck', internalBleedMl: 10 }
});

/**
 * Major arterial vessels mapped by body region.
 * Severing an artery causes high-pressure pulsatile bleeding (mL/s).
 * @type {Record<string, { id: string, label: string, bleedMlPerSec: number, chance: number }>}
 */
export const ARTERY_DEFS = Object.freeze({
  neck: { id: 'carotid', label: 'Carotid Artery', bleedMlPerSec: 88, chance: 0.55 },
  chest: { id: 'aorta', label: 'Thoracic Aorta', bleedMlPerSec: 95, chance: 0.28 },
  abdomen: { id: 'abdominalAorta', label: 'Abdominal Aorta', bleedMlPerSec: 75, chance: 0.24 },
  leftUpperArm: { id: 'leftBrachial', label: 'Left Brachial Artery', bleedMlPerSec: 38, chance: 0.32 },
  rightUpperArm: { id: 'rightBrachial', label: 'Right Brachial Artery', bleedMlPerSec: 38, chance: 0.32 },
  leftForearm: { id: 'leftRadial', label: 'Left Radial Artery', bleedMlPerSec: 22, chance: 0.26 },
  rightForearm: { id: 'rightRadial', label: 'Right Radial Artery', bleedMlPerSec: 22, chance: 0.26 },
  leftLeg: { id: 'leftFemoral', label: 'Left Femoral Artery', bleedMlPerSec: 64, chance: 0.34 },
  rightLeg: { id: 'rightFemoral', label: 'Right Femoral Artery', bleedMlPerSec: 64, chance: 0.34 }
});

/**
 * Body region metadata for ballistic trauma, bone/joint names, and ragdoll particle links.
 * Flow rates are in mL/s (realistic baseline for venous/capillary bleeding before arterial multiplier).
 * @type {Record<string, {
 *   id: string,
 *   label: string,
 *   boneLabel: string,
 *   jointLabel: string | null,
 *   damage: number,
 *   bleedMlPerSec: number,
 *   internalChance: number,
 *   fractureChance: number,
 *   dislocateChance: number,
 *   particleName: string
 * }>}
 */
export const BODY_REGIONS = Object.freeze({
  head: {
    id: 'head', label: 'Head', boneLabel: 'Skull / Cranium', jointLabel: 'Jaw',
    damage: 72, bleedMlPerSec: 18, internalChance: 0.65,
    fractureChance: 0.55, dislocateChance: 0.12, particleName: 'head'
  },
  neck: {
    id: 'neck', label: 'Neck', boneLabel: 'Cervical Spine', jointLabel: 'C-Spine',
    damage: 58, bleedMlPerSec: 26, internalChance: 0.35,
    fractureChance: 0.35, dislocateChance: 0.15, particleName: 'neck'
  },
  chest: {
    id: 'chest', label: 'Chest / Thorax', boneLabel: 'Ribcage / Sternum', jointLabel: null,
    damage: 34, bleedMlPerSec: 22, internalChance: 0.58,
    fractureChance: 0.42, dislocateChance: 0.0, particleName: 'chest'
  },
  abdomen: {
    id: 'abdomen', label: 'Abdomen', boneLabel: 'Pelvis / Lumbar Spine', jointLabel: 'Hip',
    damage: 24, bleedMlPerSec: 16, internalChance: 0.62,
    fractureChance: 0.25, dislocateChance: 0.1, particleName: 'abdomen'
  },
  leftUpperArm: {
    id: 'leftUpperArm', label: 'Left Upper Arm', boneLabel: 'Left Humerus', jointLabel: 'Left Shoulder',
    damage: 12, bleedMlPerSec: 10, internalChance: 0.05,
    fractureChance: 0.34, dislocateChance: 0.24, particleName: 'lElbow'
  },
  leftForearm: {
    id: 'leftForearm', label: 'Left Forearm', boneLabel: 'Left Radius / Ulna', jointLabel: 'Left Elbow',
    damage: 8, bleedMlPerSec: 7, internalChance: 0.0,
    fractureChance: 0.32, dislocateChance: 0.2, particleName: 'lHand'
  },
  rightUpperArm: {
    id: 'rightUpperArm', label: 'Right Upper Arm', boneLabel: 'Right Humerus', jointLabel: 'Right Shoulder',
    damage: 12, bleedMlPerSec: 10, internalChance: 0.05,
    fractureChance: 0.34, dislocateChance: 0.24, particleName: 'rElbow'
  },
  rightForearm: {
    id: 'rightForearm', label: 'Right Forearm', boneLabel: 'Right Radius / Ulna', jointLabel: 'Right Elbow',
    damage: 8, bleedMlPerSec: 7, internalChance: 0.0,
    fractureChance: 0.32, dislocateChance: 0.2, particleName: 'rHand'
  },
  leftLeg: {
    id: 'leftLeg', label: 'Left Leg', boneLabel: 'Left Femur / Tibia', jointLabel: 'Left Knee',
    damage: 16, bleedMlPerSec: 14, internalChance: 0.08,
    fractureChance: 0.36, dislocateChance: 0.2, particleName: 'lKnee'
  },
  rightLeg: {
    id: 'rightLeg', label: 'Right Leg', boneLabel: 'Right Femur / Tibia', jointLabel: 'Right Knee',
    damage: 16, bleedMlPerSec: 14, internalChance: 0.08,
    fractureChance: 0.36, dislocateChance: 0.2, particleName: 'rKnee'
  }
});

/**
 * Maps internal mesh names from humanoidAnatomyBuilder.js to ORGAN_DEFS keys.
 * @type {Record<string, string>}
 */
export const INTERNAL_MESH_TO_ORGAN = Object.freeze({
  brain: 'brain',
  heart: 'heart',
  leftLung: 'leftLung',
  rightLung: 'rightLung',
  liver: 'liver',
  stomach: 'stomach',
  spine: 'spine',
  cervicalSpine: 'spine'
});

/**
 * Maps internal bone mesh names to BODY_REGIONS IDs for direct bone fracture detection.
 * @type {Record<string, string>}
 */
export const INTERNAL_MESH_TO_BONE_REGION = Object.freeze({
  pelvisBone: 'abdomen',
  sacrum: 'abdomen',
  ribcage: 'chest',
  sternum: 'chest',
  clavicle: 'chest',
  mandible: 'head',
  leftFemur: 'leftLeg',
  leftTibia: 'leftLeg',
  rightFemur: 'rightLeg',
  rightTibia: 'rightLeg',
  leftHumerus: 'leftUpperArm',
  rightHumerus: 'rightUpperArm',
  leftForearmBone: 'leftForearm',
  rightForearmBone: 'rightForearm'
});
