/**
 * Pure configuration definitions for all selectable first-person weapons.
 */

export const WEAPON_ORDER = Object.freeze(['pistol', 'shotgun', 'rifle']);

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   slot: string,
 *   keyCode: string,
 *   pellets: number,
 *   spread: number,
 *   damageMultiplier: number,
 *   bleedMultiplier: number,
 *   impulseMultiplier: number,
 *   fireCooldown: number,
 *   recoilKick: { y: number, z: number, rotX: number },
 *   recoilRecovery: number,
 *   flashDuration: number,
 *   flashIntensity: number,
 *   flashScale: [number, number, number],
 *   basePos: { x: number, y: number, z: number },
 *   crosshairClass: string,
 *   audio: {
 *     duration: number,
 *     decay: number,
 *     startFreq: number,
 *     endFreq: number,
 *     volume: number,
 *     punchFreq: number,
 *     punchVolume: number
 *   }
 * }} WeaponDef
 */

/** @type {Record<string, WeaponDef>} */
export const WEAPONS = Object.freeze({
  pistol: Object.freeze({
    id: 'pistol',
    name: 'Pistol',
    slot: '1',
    keyCode: 'Digit1',
    pellets: 1,
    spread: 0.0,
    damageMultiplier: 1.0,
    bleedMultiplier: 1.0,
    impulseMultiplier: 1.0,
    fireCooldown: 0.18,
    recoilKick: { y: 0.018, z: 0.085, rotX: 0.24 },
    recoilRecovery: 6.5,
    flashDuration: 0.055,
    flashIntensity: 4.2,
    flashScale: [1, 1, 2.2],
    basePos: { x: 0.24, y: -0.22, z: -0.44 },
    crosshairClass: '',
    audio: {
      duration: 0.14,
      decay: 0.032,
      startFreq: 2200,
      endFreq: 260,
      volume: 0.32,
      punchFreq: 160,
      punchVolume: 0.18
    }
  }),
  shotgun: Object.freeze({
    id: 'shotgun',
    name: 'Shotgun',
    slot: '2',
    keyCode: 'Digit2',
    pellets: 8,
    spread: 0.068,
    damageMultiplier: 0.42,
    bleedMultiplier: 0.5,
    impulseMultiplier: 0.62,
    fireCooldown: 0.68,
    recoilKick: { y: 0.042, z: 0.155, rotX: 0.36 },
    recoilRecovery: 3.5,
    flashDuration: 0.085,
    flashIntensity: 7.0,
    flashScale: [1.7, 1.7, 3.0],
    basePos: { x: 0.23, y: -0.24, z: -0.42 },
    crosshairClass: 'is-shotgun',
    audio: {
      duration: 0.32,
      decay: 0.085,
      startFreq: 1450,
      endFreq: 110,
      volume: 0.48,
      punchFreq: 95,
      punchVolume: 0.42
    }
  }),
  rifle: Object.freeze({
    id: 'rifle',
    name: 'Rifle',
    slot: '3',
    keyCode: 'Digit3',
    pellets: 1,
    spread: 0.008,
    damageMultiplier: 1.45,
    bleedMultiplier: 1.35,
    impulseMultiplier: 1.55,
    fireCooldown: 0.24,
    recoilKick: { y: 0.024, z: 0.11, rotX: 0.19 },
    recoilRecovery: 5.5,
    flashDuration: 0.06,
    flashIntensity: 5.5,
    flashScale: [1.15, 1.15, 2.9],
    basePos: { x: 0.22, y: -0.23, z: -0.42 },
    crosshairClass: 'is-rifle',
    audio: {
      duration: 0.2,
      decay: 0.048,
      startFreq: 3200,
      endFreq: 185,
      volume: 0.38,
      punchFreq: 130,
      punchVolume: 0.28
    }
  })
});
