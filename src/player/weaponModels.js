import * as THREE from 'three';

/**
 * Creates shared PBR materials for the first-person weapon viewmodels.
 * @returns {{ gunmetal: THREE.MeshStandardMaterial, grip: THREE.MeshStandardMaterial, accent: THREE.MeshStandardMaterial, wood: THREE.MeshStandardMaterial, flash: THREE.MeshBasicMaterial }}
 */
function createWeaponMaterials() {
  return {
    gunmetal: new THREE.MeshStandardMaterial({ color: 0x4b5761, metalness: 0.38, roughness: 0.38 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x262d33, roughness: 0.84, metalness: 0.08 }),
    accent: new THREE.MeshStandardMaterial({ color: 0x9aa9b6, metalness: 0.5, roughness: 0.28 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x6b452c, roughness: 0.72, metalness: 0.05 }),
    flash: new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95 })
  };
}

/**
 * Adds a muzzle flash mesh and point light to a weapon group.
 * @param {THREE.Group} group Weapon root group.
 * @param {THREE.MeshBasicMaterial} flashMat Flash material.
 * @param {number} y Vertical muzzle offset.
 * @param {number} z Forward muzzle offset.
 * @param {[number, number, number]} scale Flash scale multiplier.
 * @returns {{ muzzleFlash: THREE.Mesh, flashLight: THREE.PointLight }}
 */
function attachMuzzleFlash(group, flashMat, y, z, scale) {
  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), flashMat);
  muzzleFlash.scale.set(scale[0], scale[1], scale[2]);
  muzzleFlash.position.set(0, y, z);
  muzzleFlash.visible = false;

  const flashLight = new THREE.PointLight(0xffb85c, 0, 5.5, 2);
  flashLight.position.set(0, y + 0.008, z - 0.02);

  group.add(muzzleFlash, flashLight);
  return { muzzleFlash, flashLight };
}

/**
 * Builds the sidearm pistol viewmodel.
 * @param {object} mats Shared weapon materials.
 * @returns {{ group: THREE.Group, muzzleFlash: THREE.Mesh, flashLight: THREE.PointLight }}
 */
function buildPistolModel(mats) {
  const group = new THREE.Group();
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.055, 0.24), mats.gunmetal);
  slide.position.set(0, 0.025, 0);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 10), mats.accent);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.032, -0.13);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.125, 0.068), mats.grip);
  grip.position.set(0, -0.05, 0.065);
  grip.rotation.x = 0.22;
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.012), mats.accent);
  frontSight.position.set(0, 0.058, -0.105);

  group.add(slide, barrel, grip, frontSight);
  return { group, ...attachMuzzleFlash(group, mats.flash, 0.032, -0.18, [1, 1, 2.2]) };
}

/**
 * Builds a pump-action shotgun viewmodel.
 * @param {object} mats Shared weapon materials.
 * @returns {{ group: THREE.Group, muzzleFlash: THREE.Mesh, flashLight: THREE.PointLight }}
 */
function buildShotgunModel(mats) {
  const group = new THREE.Group();
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.072, 0.23), mats.gunmetal);
  receiver.position.set(0, 0.02, 0.04);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.076, 0.22), mats.wood);
  stock.position.set(0, -0.018, 0.23);
  stock.rotation.x = 0.14;

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.48, 12), mats.gunmetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.038, -0.26);

  const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.36, 10), mats.accent);
  magTube.rotation.x = Math.PI / 2;
  magTube.position.set(0, 0.006, -0.21);

  const pump = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.048, 0.16), mats.wood);
  pump.position.set(0, 0.002, -0.19);

  const beadSight = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), mats.accent);
  beadSight.position.set(0, 0.059, -0.475);

  group.add(receiver, stock, barrel, magTube, pump, beadSight);
  return { group, ...attachMuzzleFlash(group, mats.flash, 0.038, -0.54, [1.7, 1.7, 3.0]) };
}

/**
 * Builds a marksman / tactical rifle viewmodel.
 * @param {object} mats Shared weapon materials.
 * @returns {{ group: THREE.Group, muzzleFlash: THREE.Mesh, flashLight: THREE.PointLight }}
 */
function buildRifleModel(mats) {
  const group = new THREE.Group();
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.068, 0.24), mats.gunmetal);
  receiver.position.set(0, 0.022, 0.03);

  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.054, 0.26), mats.grip);
  handguard.position.set(0, 0.024, -0.21);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.24, 10), mats.accent);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.03, -0.42);

  const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.042, 10), mats.gunmetal);
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.03, -0.53);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.078, 0.2), mats.grip);
  stock.position.set(0, 0.008, 0.23);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.105, 0.052), mats.grip);
  grip.position.set(0, -0.05, 0.095);
  grip.rotation.x = 0.24;

  const magazine = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.115, 0.058), mats.gunmetal);
  magazine.position.set(0, -0.052, -0.03);
  magazine.rotation.x = -0.14;

  const opticMount = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.02, 0.12), mats.accent);
  opticMount.position.set(0, 0.066, 0.02);
  const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.17, 12), mats.grip);
  scopeTube.rotation.x = Math.PI / 2;
  scopeTube.position.set(0, 0.088, 0.015);

  group.add(receiver, handguard, barrel, muzzleBrake, stock, grip, magazine, opticMount, scopeTube);
  return { group, ...attachMuzzleFlash(group, mats.flash, 0.03, -0.59, [1.15, 1.15, 2.9]) };
}

/**
 * Builds all three weapon viewmodels sharing a single material set.
 * @returns {Record<string, { group: THREE.Group, muzzleFlash: THREE.Mesh, flashLight: THREE.PointLight }>}
 */
export function buildAllWeaponModels() {
  const mats = createWeaponMaterials();
  return {
    pistol: buildPistolModel(mats),
    shotgun: buildShotgunModel(mats),
    rifle: buildRifleModel(mats)
  };
}
