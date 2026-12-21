import * as THREE from 'three';
import { createWeaponAudio } from './weaponAudio.js';
import { WEAPON_ORDER, WEAPONS } from './weaponDefinitions.js';
import { buildAllWeaponModels } from './weaponModels.js';

const SPREAD_NDC = new THREE.Vector2();

/**
 * Manages first-person weapon viewmodels (pistol, shotgun, rifle), switching,
 * cooldowns, hitscan/pellet raycasts, recoil animation, muzzle flash, and audio.
 * @param {THREE.PerspectiveCamera} camera Player camera.
 * @param {THREE.Scene} scene Target scene.
 * @returns {object} Weapon controller API.
 */
export function createWeaponController(camera, scene) {
  if (!camera.parent) {
    scene.add(camera);
  }

  const gunPivot = new THREE.Group();
  const models = buildAllWeaponModels();
  for (const id of WEAPON_ORDER) {
    models[id].group.visible = false;
    gunPivot.add(models[id].group);
  }
  camera.add(gunPivot);

  const audio = createWeaponAudio();
  const raycaster = new THREE.Raycaster();

  let activeId = WEAPON_ORDER[0];
  let activeWeapon = WEAPONS[activeId];
  let activeModel = models[activeId];
  activeModel.group.visible = true;
  gunPivot.position.set(activeWeapon.basePos.x, activeWeapon.basePos.y, activeWeapon.basePos.z);

  let recoil = 0;
  let flashTimer = 0;
  let cooldownTimer = 0;
  let equipOffset = 0;

  /**
   * Switches the active weapon by ID.
   * @param {string} id Weapon key from WEAPONS.
   * @returns {object | null} Newly active weapon definition or null if unchanged/invalid.
   */
  function selectWeapon(id) {
    if (!WEAPONS[id] || id === activeId) return null;

    activeModel.group.visible = false;
    activeModel.muzzleFlash.visible = false;
    activeModel.flashLight.intensity = 0;

    activeId = id;
    activeWeapon = WEAPONS[id];
    activeModel = models[id];
    activeModel.group.visible = true;

    recoil = 0;
    flashTimer = 0;
    cooldownTimer = 0.16;
    equipOffset = 1.0;
    return activeWeapon;
  }

  /**
   * Cycles to the next or previous weapon in WEAPON_ORDER.
   * @param {number} step Positive for next, negative for previous.
   * @returns {object | null} Newly active weapon definition.
   */
  function cycleWeapon(step) {
    const idx = WEAPON_ORDER.indexOf(activeId);
    const nextIdx = (idx + (step >= 0 ? 1 : -1) + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    return selectWeapon(WEAPON_ORDER[nextIdx]);
  }

  /**
   * Fires the active weapon if not on cooldown.
   * @param {THREE.Object3D[]} targets Raycastable NPC limb meshes.
   * @returns {Array<{ mesh: THREE.Object3D, partId: string, point: THREE.Vector3, direction: THREE.Vector3, normal: THREE.Vector3 | null, weapon: object }> | null}
   *   Returns null when blocked by cooldown; otherwise returns an array of hits (0..pellets).
   */
  function fire(targets) {
    if (cooldownTimer > 0) return null;

    cooldownTimer = activeWeapon.fireCooldown;
    recoil = 1.0;
    flashTimer = activeWeapon.flashDuration;
    activeModel.muzzleFlash.visible = true;
    activeModel.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    activeModel.flashLight.intensity = activeWeapon.flashIntensity;
    audio.playShot(activeWeapon.audio);

    const results = [];
    for (let i = 0; i < activeWeapon.pellets; i++) {
      const hit = castSingleRay(targets, activeWeapon.spread);
      if (hit) results.push(hit);
    }
    return results;
  }

  /**
   * Casts one hitscan ray with optional circular cone spread in NDC space.
   * @param {THREE.Object3D[]} targets Raycastable meshes.
   * @param {number} spread Spread radius in NDC units.
   * @returns {object | null}
   */
  function castSingleRay(targets, spread) {
    if (spread > 0) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * spread;
      SPREAD_NDC.set(Math.cos(angle) * radius, Math.sin(angle) * radius);
    } else {
      SPREAD_NDC.set(0, 0);
    }

    raycaster.setFromCamera(SPREAD_NDC, camera);
    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;

    const hit = hits[0];
    const normal = hit.face
      ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
      : null;

    return {
      mesh: hit.object,
      partId: hit.object.userData.partId || 'chest',
      point: hit.point.clone(),
      direction: raycaster.ray.direction.clone().normalize(),
      normal,
      weapon: activeWeapon
    };
  }

  /** @param {number} dt Frame delta time in seconds. */
  function update(dt) {
    if (cooldownTimer > 0) {
      cooldownTimer = Math.max(0, cooldownTimer - dt);
    }
    if (recoil > 0) {
      recoil = Math.max(0, recoil - dt * activeWeapon.recoilRecovery);
    }
    if (equipOffset > 0) {
      equipOffset = Math.max(0, equipOffset - dt * 6.0);
    }

    const kick = recoil * recoil;
    const dip = equipOffset * equipOffset;
    const { basePos, recoilKick } = activeWeapon;
    gunPivot.position.set(
      basePos.x,
      basePos.y + kick * recoilKick.y - dip * 0.14,
      basePos.z + kick * recoilKick.z
    );
    gunPivot.rotation.x = kick * recoilKick.rotX - dip * 0.4;

    if (flashTimer > 0) {
      flashTimer -= dt;
      if (flashTimer <= 0) {
        activeModel.muzzleFlash.visible = false;
        activeModel.flashLight.intensity = 0;
      }
    }
  }

  return {
    fire,
    update,
    selectWeapon,
    cycleWeapon,
    getActiveWeapon: () => activeWeapon
  };
}
