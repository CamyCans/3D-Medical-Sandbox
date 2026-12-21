import * as THREE from 'three';
import {
  createFloorDripTexture,
  createWoundTextures
} from './bloodTextures.js';
import { createDropletPool } from './dropletPool.js';
import { createSurfaceStains } from './surfaceStains.js';
import { createWoundDecals } from './woundDecals.js';

const ARTERIAL_PARTS = new Set(['neck', 'head', 'chest']);

/**
 * Orchestrates curved PBR entry/exit wound decals, fabric soak expansion,
 * instanced velocity-stretched droplets, mist puffs, tissue flecks,
 * heartbeat-coupled arterial spurts, animated wall drips, and aging pools.
 * @param {THREE.Scene} scene Target Three.js scene.
 * @returns {object} Blood system API.
 */
export function createBloodSystem(scene) {
  const container = new THREE.Group();
  container.name = 'BloodEffects';
  scene.add(container);

  const woundTextures = createWoundTextures();
  const stains = createSurfaceStains(container, {
    dripTex: createFloorDripTexture()
  });

  const pool = createDropletPool(container, woundTextures.mist, {
    onFloorHit: (x, z, isDrip, speed) => {
      if (isDrip) stains.addOrGrowFloorPool(x, z, 0.036);
      else stains.addFloorDrip(x, z, speed);
    },
    onWallHit: (pos, normal, vel) => stains.addWallStain(pos, normal, vel)
  });

  const wounds = createWoundDecals(woundTextures);

  /** @type {Array<{ parent: THREE.Object3D, localPos: THREE.Vector3, localNormal: THREE.Vector3, bleedRate: number, partId: string, timer: number, age: number, lastWorldPos: THREE.Vector3, smearCooldown: number }>} */
  const activeWounds = [];
  let beatPhase = 0;

  const tempWorldPos = new THREE.Vector3();
  const tempWorldNormal = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();
  const tempVel = new THREE.Vector3();

  /**
   * Spawns entry/exit wound decals, directional velocity-stretched spray,
   * mist puff, and optional tissue flecks on high-damage/head impacts.
   * @param {THREE.Mesh} targetMesh Struck limb mesh.
   * @param {THREE.Vector3} worldPoint Impact point in world space.
   * @param {THREE.Vector3} shotDir Normalized direction of the bullet.
   * @param {number} bleedRate Bleed intensity of the struck region.
   * @param {THREE.Vector3 | null} [hitNormal] Optional surface normal in world space.
   * @param {string} [partId] Anatomical region ID.
   * @param {THREE.Object3D[] | null} [allTargets] Optional list for exit-wound raycast.
   */
  function addImpact(targetMesh, worldPoint, shotDir, bleedRate, hitNormal = null, partId = 'chest', allTargets = null, woundId = null) {
    wounds.attachImpactWounds(targetMesh, worldPoint, shotDir, hitNormal, allTargets);

    const worldNormal = (hitNormal && hitNormal.lengthSq() > 0.01)
      ? hitNormal.clone().normalize()
      : shotDir.clone().negate().normalize();
    targetMesh.getWorldQuaternion(tempQuat);
    const localNormal = worldNormal.clone().applyQuaternion(tempQuat.invert()).normalize();

    activeWounds.push({
      parent: targetMesh,
      localPos: targetMesh.worldToLocal(worldPoint.clone()),
      localNormal,
      bleedRate,
      partId,
      woundId,
      timer: 0,
      age: 0,
      lastWorldPos: worldPoint.clone(),
      smearCooldown: 0
    });

    const count = Math.min(44, Math.max(18, Math.round(bleedRate * 5.2)));
    for (let i = 0; i < count; i++) {
      const dir = shotDir.clone().add(new THREE.Vector3(
        (Math.random() - 0.5) * 0.95,
        (Math.random() - 0.15) * 0.62,
        (Math.random() - 0.5) * 0.95
      )).normalize();
      const speed = 3.4 + Math.random() * 6.4;
      pool.spawnDroplet(worldPoint, dir.multiplyScalar(speed), 0.72 + Math.random() * 0.75, false);
    }

    // Back-spatter toward shooter
    for (let i = 0; i < 6; i++) {
      const back = shotDir.clone().negate().add(new THREE.Vector3(
        (Math.random() - 0.5) * 0.65,
        (Math.random() - 0.15) * 0.55,
        (Math.random() - 0.5) * 0.65
      )).normalize();
      pool.spawnDroplet(worldPoint, back.multiplyScalar(1.3 + Math.random() * 2.1), 0.62, false);
    }

    // Kinetic crimson aerosol mist puff
    const mistCount = partId === 'head' || partId === 'neck' ? 5 : 3;
    pool.spawnMistBurst(worldPoint, shotDir, mistCount);

    // Subtle darker tissue flecks for fatal/head/neck hits
    if (partId === 'head' || partId === 'neck') {
      const fragCount = partId === 'head' ? 7 : 4;
      for (let i = 0; i < fragCount; i++) {
        const dir = shotDir.clone().add(new THREE.Vector3(
          (Math.random() - 0.5) * 0.85,
          Math.random() * 0.45,
          (Math.random() - 0.5) * 0.85
        )).normalize();
        pool.spawnFragment(worldPoint, dir.multiplyScalar(2.0 + Math.random() * 3.4), 0.7 + Math.random() * 0.75);
      }
    }
  }

  /**
   * Advances blood droplets, aging pools, live drips, soak expansion, and arterial spurts.
   * @param {number} dt Frame delta time in seconds.
   * @param {object} anatomy NPC anatomy state from npcAnatomy.js.
   * @param {THREE.Vector3 | null} [cameraPos] Optional camera position for mist billboarding.
   */
  function update(dt, anatomy, cameraPos = null) {
    const bloodVolume = typeof anatomy === 'number' ? anatomy : anatomy.bloodVolume;
    const heartRate = typeof anatomy === 'number' ? 0 : anatomy.heartRate;
    const isAliveOrCritical = typeof anatomy === 'number'
      ? false
      : anatomy.status !== 'brain_dead' && anatomy.status !== 'cardiac_arrest';

    stains.update(dt);
    wounds.update(dt);
    pool.update(dt, cameraPos);

    if (bloodVolume <= 1) return;

    const prevBeat = beatPhase;
    if (heartRate > 0) {
      beatPhase += (heartRate / 60) * dt;
    }
    const pulseFired = heartRate > 0 && Math.floor(beatPhase) > Math.floor(prevBeat);

    emitWoundActivity(dt, anatomy, bloodVolume, isAliveOrCritical, pulseFired);
  }

  function emitWoundActivity(dt, anatomy, bloodVolume, isAliveOrCritical, pulseFired) {
    const pressure = Math.max(0.2, bloodVolume / 100);
    const hasState = typeof anatomy === 'object' && anatomy !== null && anatomy.woundsByPart;
    for (const w of activeWounds) {
      w.age += dt;
      w.smearCooldown = Math.max(0, w.smearCooldown - dt);
      w.parent.updateMatrixWorld(true);
      tempWorldPos.copy(w.localPos).applyMatrix4(w.parent.matrixWorld);

      let bleedFactor = 1.0;
      let isArterial = ARTERIAL_PARTS.has(w.partId);
      if (hasState) {
        const limb = anatomy.limbs && anatomy.limbs[w.partId];
        if (limb && limb.tourniquet) bleedFactor *= 0.06;
        const record = (anatomy.woundsByPart[w.partId] || []).find((item) => item.id === w.woundId);
        if (record) {
          if (record.bandaged) bleedFactor *= (1 - record.bandageQuality);
          bleedFactor *= record.clotFactor;
          isArterial = Boolean(record.isArterial);
        }
      }

      // Floor smear when a wounded ragdoll limb drags near floor level
      const dx = tempWorldPos.x - w.lastWorldPos.x;
      const dz = tempWorldPos.z - w.lastWorldPos.z;
      const horizDist = Math.hypot(dx, dz);
      if (bleedFactor > 0.2 && tempWorldPos.y < 0.24 && horizDist > 0.035 && w.smearCooldown <= 0) {
        stains.addFloorSmear(tempWorldPos.x, tempWorldPos.z, dx, dz);
        w.smearCooldown = 0.16;
      }
      w.lastWorldPos.copy(tempWorldPos);

      // Heartbeat-driven arterial spurting for major vessels
      if (pulseFired && isAliveOrCritical && isArterial && bleedFactor > 0.18) {
        w.parent.getWorldQuaternion(tempQuat);
        tempWorldNormal.copy(w.localNormal).applyQuaternion(tempQuat).normalize();
        const spurtCount = w.partId === 'neck' ? 4 : 3;
        for (let i = 0; i < spurtCount; i++) {
          tempVel.copy(tempWorldNormal).multiplyScalar((1.6 + Math.random() * 1.6) * pressure * Math.min(1, bleedFactor + 0.3));
          tempVel.x += (Math.random() - 0.5) * 0.45;
          tempVel.y += 0.35 + Math.random() * 0.35;
          tempVel.z += (Math.random() - 0.5) * 0.45;
          pool.spawnDroplet(tempWorldPos, tempVel, 0.72 + Math.random() * 0.32, false);
        }
      }

      // Continuous gravity dripping & gradual floor pooling
      if (w.age < 1.2 || bleedFactor < 0.15) continue;
      w.timer += dt * Math.min(w.bleedRate * 0.16, 5.5) * bleedFactor * (isAliveOrCritical ? 0.55 : 0.32);
      if (w.timer < 0.75) continue;
      w.timer = 0;
      pool.spawnDroplet(tempWorldPos, new THREE.Vector3(
        (Math.random() - 0.5) * 0.16,
        -0.25 - Math.random() * 0.28,
        (Math.random() - 0.5) * 0.16
      ), 0.65 + Math.random() * 0.28, true);
    }
  }

  function reset() {
    pool.reset();
    stains.reset();
    wounds.reset();
    activeWounds.length = 0;
    beatPhase = 0;
  }

  return { addImpact, update, reset };
}
