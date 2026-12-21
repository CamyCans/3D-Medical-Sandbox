import * as THREE from 'three';

const HEALTHY_SKIN = new THREE.Color(0xe3b89a);
const PALE_SKIN = new THREE.Color(0xd2c4bc);

/**
 * Shared PBR material palette for the humanoid NPC outer shell.
 * Stores base opacity/depthWrite metadata so optional X-ray mode can toggle cleanly.
 * @returns {Record<string, THREE.MeshStandardMaterial>} Material map.
 */
export function createHumanoidMaterials() {
  const skin = new THREE.MeshStandardMaterial({
    color: HEALTHY_SKIN.clone(),
    roughness: 0.62,
    metalness: 0.02
  });
  skin.userData.isSkin = true;

  const scrubs = new THREE.MeshStandardMaterial({
    color: 0x3b7a8c,
    roughness: 0.78,
    metalness: 0.02
  });
  scrubs.userData.isFabric = true;

  const scrubsDark = new THREE.MeshStandardMaterial({
    color: 0x2c5c6b,
    roughness: 0.82,
    metalness: 0.02
  });
  scrubsDark.userData.isFabric = true;

  const trousers = new THREE.MeshStandardMaterial({
    color: 0x2c3642,
    roughness: 0.84,
    metalness: 0.03
  });
  trousers.userData.isFabric = true;

  const materials = {
    skin,
    scrubs,
    scrubsDark,
    trousers,
    shoes: new THREE.MeshStandardMaterial({ color: 0x1d232b, roughness: 0.6, metalness: 0.05 }),
    sole: new THREE.MeshStandardMaterial({ color: 0xd9e0e5, roughness: 0.75 }),
    hair: new THREE.MeshStandardMaterial({ color: 0x332720, roughness: 0.72, metalness: 0.04 }),
    eyeWhite: new THREE.MeshStandardMaterial({ color: 0xf7f7f5, roughness: 0.2 }),
    iris: new THREE.MeshStandardMaterial({ color: 0x2c4a5e, roughness: 0.15 }),
    badge: new THREE.MeshStandardMaterial({ color: 0xe9eff2, roughness: 0.35 }),
    mouth: new THREE.MeshStandardMaterial({ color: 0xa66b5e, roughness: 0.65 })
  };

  for (const mat of Object.values(materials)) {
    mat.userData.baseOpacity = mat.opacity;
  }
  return materials;
}

/**
 * Shared PBR material palette for the internal skeleton and organ shells.
 * @returns {Record<string, THREE.MeshStandardMaterial>} Internal anatomy material map.
 */
export function createAnatomyMaterials() {
  return {
    bone: new THREE.MeshStandardMaterial({
      color: 0xeee6d6,
      roughness: 0.58,
      metalness: 0.04
    }),
    cartilage: new THREE.MeshStandardMaterial({
      color: 0xc5d2d8,
      roughness: 0.45,
      metalness: 0.02
    }),
    brain: new THREE.MeshStandardMaterial({
      color: 0xd69099,
      roughness: 0.42,
      metalness: 0.05
    }),
    heart: new THREE.MeshStandardMaterial({
      color: 0xc42830,
      roughness: 0.32,
      metalness: 0.08
    }),
    lung: new THREE.MeshStandardMaterial({
      color: 0xb85f6f,
      roughness: 0.48,
      metalness: 0.04
    }),
    liver: new THREE.MeshStandardMaterial({
      color: 0x87342b,
      roughness: 0.38,
      metalness: 0.06
    }),
    stomach: new THREE.MeshStandardMaterial({
      color: 0xc47b69,
      roughness: 0.45,
      metalness: 0.04
    })
  };
}

/**
 * Toggles outer-shell materials between solid PBR and translucent X-ray ghost rendering.
 * @param {Record<string, THREE.MeshStandardMaterial>} materials Outer shell material palette.
 * @param {boolean} enabled True to reveal internal anatomy through the outer shell.
 */
export function setOuterShellXray(materials, enabled) {
  if (!materials) return;
  for (const [key, mat] of Object.entries(materials)) {
    if (key === 'badge' || key === 'eyeWhite' || key === 'iris') {
      mat.transparent = enabled;
      mat.opacity = enabled ? 0.12 : (mat.userData.baseOpacity ?? 1);
    } else if (key === 'hair' || key === 'mouth') {
      mat.transparent = enabled;
      mat.opacity = enabled ? 0.16 : (mat.userData.baseOpacity ?? 1);
    } else {
      mat.transparent = enabled;
      mat.opacity = enabled ? 0.24 : (mat.userData.baseOpacity ?? 1);
    }
    mat.depthWrite = !enabled;
    mat.needsUpdate = true;
  }
}

/**
 * Progressively desaturates and pales NPC skin as blood volume drops.
 * @param {Record<string, THREE.MeshStandardMaterial>} materials Material palette.
 * @param {number} bloodVolume Remaining blood volume (0..100).
 */
export function updateSkinPaling(materials, bloodVolume) {
  if (!materials || !materials.skin) return;
  const loss = Math.max(0, Math.min(1, (100 - bloodVolume) / 85));
  materials.skin.color.copy(HEALTHY_SKIN).lerp(PALE_SKIN, loss);
}
