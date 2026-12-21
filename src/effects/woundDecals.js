import * as THREE from 'three';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';

/**
 * Projects curved PBR wound decals (entry + exit) onto NPC limb meshes and
 * animates expanding fabric soak stains on scrubs/trousers.
 * @param {{
 *   entry: THREE.CanvasTexture[],
 *   exit: THREE.CanvasTexture,
 *   soak: THREE.CanvasTexture,
 *   normalMap: THREE.CanvasTexture
 * }} textures
 * @returns {object} Wound decals API.
 */
export function createWoundDecals(textures) {
  const entryMaterials = textures.entry.map((map) => new THREE.MeshPhysicalMaterial({
    map,
    normalMap: textures.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4
  }));

  const exitMaterial = new THREE.MeshPhysicalMaterial({
    map: textures.exit,
    normalMap: textures.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.12,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4
  });

  const soakBaseMat = new THREE.MeshStandardMaterial({
    map: textures.soak,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });

  const fallbackPlane = new THREE.PlaneGeometry(0.068, 0.068);
  const exitRaycaster = new THREE.Raycaster();
  const tempOrient = new THREE.Object3D();
  const tempScale = new THREE.Vector3();

  /** @type {Array<{ mesh: THREE.Mesh, parent: THREE.Object3D, isDynamicGeo: boolean }>} */
  const decals = [];
  /** @type {Array<{ mesh: THREE.Mesh, parent: THREE.Object3D, age: number, targetScale: number, baseScale: number }>} */
  const soaks = [];
  let entryIdx = 0;

  /**
   * Attaches a curved entry wound decal, optional fabric soak decal, and attempts
   * to cast an exit wound on the far side of the struck mesh.
   * @param {THREE.Mesh} targetMesh Struck limb mesh.
   * @param {THREE.Vector3} worldPoint Impact point in world space.
   * @param {THREE.Vector3} shotDir Normalized bullet direction.
   * @param {THREE.Vector3 | null} hitNormal Surface normal in world space.
   * @param {THREE.Object3D[] | null} allTargets Optional array for exit raycast.
   */
  function attachImpactWounds(targetMesh, worldPoint, shotDir, hitNormal, allTargets = null) {
    const entryNormal = (hitNormal && hitNormal.lengthSq() > 0.01)
      ? hitNormal.clone().normalize()
      : shotDir.clone().negate().normalize();
    const entryMat = entryMaterials[entryIdx++ % entryMaterials.length];
    spawnProjectedDecal(targetMesh, worldPoint, entryNormal, 0.064, entryMat);

    const mat = targetMesh.material;
    if (mat && mat.userData && mat.userData.isFabric) {
      spawnSoakDecal(targetMesh, worldPoint, entryNormal);
    }

    const exitHit = findExitHit(targetMesh, worldPoint, shotDir, allTargets);
    if (exitHit) {
      spawnProjectedDecal(exitHit.mesh, exitHit.point, exitHit.normal, 0.095, exitMaterial);
    }
  }

  function findExitHit(targetMesh, entryPoint, shotDir, allTargets) {
    // Cast backwards from slightly past the entry point toward the entry point to hit the rear shell
    const probeOrigin = entryPoint.clone().addScaledVector(shotDir, 0.42);
    const reverseDir = shotDir.clone().negate();
    exitRaycaster.set(probeOrigin, reverseDir);
    const targets = allTargets || [targetMesh];
    const hits = exitRaycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;

    for (const h of hits) {
      const dist = h.point.distanceTo(entryPoint);
      if (dist > 0.035 && dist < 0.38) {
        const normal = h.face
          ? h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize()
          : shotDir.clone().normalize();
        return { mesh: h.object, point: h.point.clone(), normal };
      }
    }
    return null;
  }

  function spawnProjectedDecal(targetMesh, worldPoint, worldNormal, size, material) {
    targetMesh.updateMatrixWorld(true);
    tempOrient.position.copy(worldPoint);
    tempOrient.lookAt(worldPoint.clone().add(worldNormal));
    tempOrient.rotation.z += Math.random() * Math.PI * 2;

    let mesh;
    let isDynamicGeo = false;
    try {
      const geo = new DecalGeometry(
        targetMesh,
        worldPoint,
        tempOrient.rotation,
        tempScale.set(size, size, size * 1.15)
      );
      if (geo.attributes.position && geo.attributes.position.count > 0) {
        // DecalGeometry produces world-space vertices; transform back into targetMesh local space
        const invWorld = targetMesh.matrixWorld.clone().invert();
        geo.applyMatrix4(invWorld);
        mesh = new THREE.Mesh(geo, material);
        isDynamicGeo = true;
      } else {
        geo.dispose();
        mesh = makeFallbackDecal(targetMesh, worldPoint, worldNormal, material, size);
      }
    } catch {
      mesh = makeFallbackDecal(targetMesh, worldPoint, worldNormal, material, size);
    }

    targetMesh.add(mesh);
    decals.push({ mesh, parent: targetMesh, isDynamicGeo });
  }

  function spawnSoakDecal(targetMesh, worldPoint, worldNormal) {
    const mat = soakBaseMat.clone();
    const mesh = makeFallbackDecal(targetMesh, worldPoint, worldNormal, mat, 0.075);
    const startScale = 0.72;
    mesh.scale.setScalar(startScale);
    targetMesh.add(mesh);
    soaks.push({
      mesh,
      parent: targetMesh,
      age: 0,
      baseScale: startScale,
      targetScale: 1.85 + Math.random() * 0.45
    });
  }

  function makeFallbackDecal(targetMesh, worldPoint, worldNormal, material, size) {
    const mesh = new THREE.Mesh(fallbackPlane, material);
    const localPos = targetMesh.worldToLocal(worldPoint.clone().addScaledVector(worldNormal, 0.004));
    const localTarget = targetMesh.worldToLocal(worldPoint.clone().addScaledVector(worldNormal, 0.2));
    mesh.position.copy(localPos);
    mesh.lookAt(localTarget);
    mesh.rotation.z += Math.random() * Math.PI * 2;
    const s = size / 0.068;
    mesh.scale.setScalar(s);
    return mesh;
  }

  function update(dt) {
    for (const soak of soaks) {
      if (soak.age > 14) continue;
      soak.age += dt;
      const t = Math.min(1, soak.age / 14);
      const ease = 1 - Math.pow(1 - t, 2);
      const s = soak.baseScale + (soak.targetScale - soak.baseScale) * ease;
      soak.mesh.scale.setScalar(s);
    }
  }

  function reset() {
    for (const d of decals) {
      d.parent.remove(d.mesh);
      if (d.isDynamicGeo) d.mesh.geometry.dispose();
    }
    for (const s of soaks) {
      s.parent.remove(s.mesh);
      s.mesh.material.dispose();
    }
    decals.length = 0;
    soaks.length = 0;
  }

  return { attachImpactWounds, update, reset };
}
