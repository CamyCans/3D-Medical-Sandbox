import * as THREE from 'three';

/**
 * Configures balanced clinical room lighting with soft shadows.
 * @param {THREE.Scene} scene Target Three.js scene.
 */
export function setupLighting(scene) {
  const hemiLight = new THREE.HemisphereLight(0xf6fbff, 0x8f9aa3, 0.95);
  hemiLight.position.set(0, 3.4, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.05);
  keyLight.position.set(2.8, 5.2, 3.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 16;
  keyLight.shadow.camera.left = -6;
  keyLight.shadow.camera.right = 6;
  keyLight.shadow.camera.top = 6;
  keyLight.shadow.camera.bottom = -6;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillLight = new THREE.PointLight(0xd9ecff, 0.6, 12, 1.5);
  fillLight.position.set(-2.5, 2.7, -2.2);
  scene.add(fillLight);

  const backLight = new THREE.PointLight(0xf2f7fc, 0.55, 11, 1.5);
  backLight.position.set(2.2, 2.6, -3.4);
  scene.add(backLight);
}
