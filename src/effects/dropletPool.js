import * as THREE from 'three';
import { PROP_COLLIDERS, ROOM_CONFIG } from '../config/sceneConfig.js';

const GRAVITY = -11.5;
const MAX_DROPLETS = 480;
const MAX_FRAGMENTS = 48;
const MAX_MIST = 56;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Manages instanced velocity-stretched blood droplets, kinetic mist puffs,
 * and heavier tissue flecks with wall, floor, and prop collision detection.
 * @param {THREE.Group} container Parent BloodEffects group.
 * @param {THREE.CanvasTexture} mistTex Radial soft mist texture.
 * @param {{
 *   onFloorHit: (x: number, z: number, isDrip: boolean, speed: number) => void,
 *   onWallHit: (pos: THREE.Vector3, normal: THREE.Vector3, vel: THREE.Vector3) => void
 * }} callbacks
 * @returns {object} Droplet pool API.
 */
export function createDropletPool(container, mistTex, callbacks) {
  const dropGeo = new THREE.SphereGeometry(0.0038, 6, 6);
  const dropMat = new THREE.MeshStandardMaterial({
    color: 0xa6111a, roughness: 0.14, metalness: 0.06
  });
  const dropInst = new THREE.InstancedMesh(dropGeo, dropMat, MAX_DROPLETS);
  dropInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dropInst.frustumCulled = false;
  dropInst.count = 0;

  const fragGeo = new THREE.DodecahedronGeometry(0.006, 0);
  const fragMat = new THREE.MeshStandardMaterial({
    color: 0x5c0c12, roughness: 0.42, metalness: 0.03
  });
  const fragInst = new THREE.InstancedMesh(fragGeo, fragMat, MAX_FRAGMENTS);
  fragInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fragInst.frustumCulled = false;
  fragInst.count = 0;

  const mistGeo = new THREE.PlaneGeometry(1, 1);
  const mistMat = new THREE.MeshBasicMaterial({
    map: mistTex, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide
  });

  /** @type {Array<{ pos: THREE.Vector3, vel: THREE.Vector3, scale: number, age: number, isDrip: boolean }>} */
  const droplets = [];
  /** @type {Array<{ pos: THREE.Vector3, vel: THREE.Vector3, rot: THREE.Euler, scale: number, age: number, settled: boolean }>} */
  const fragments = [];
  /** @type {Array<{ mesh: THREE.Mesh, vel: THREE.Vector3, age: number, life: number, startScale: number }>} */
  const mistPuffs = [];

  const dummy = new THREE.Object3D();
  const dirVec = new THREE.Vector3();
  const hitPos = new THREE.Vector3();
  const hitNormal = new THREE.Vector3();

  container.add(dropInst, fragInst);

  function spawnDroplet(origin, velocity, scale, isDrip) {
    if (droplets.length >= MAX_DROPLETS) droplets.shift();
    droplets.push({
      pos: origin.clone(),
      vel: velocity.clone(),
      scale,
      age: 0,
      isDrip
    });
  }

  function spawnFragment(origin, velocity, scale) {
    if (fragments.length >= MAX_FRAGMENTS) fragments.shift();
    fragments.push({
      pos: origin.clone(),
      vel: velocity.clone(),
      rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      scale,
      age: 0,
      settled: false
    });
  }

  function spawnMistBurst(origin, shotDir, count) {
    for (let i = 0; i < count; i++) {
      if (mistPuffs.length >= MAX_MIST) {
        container.remove(mistPuffs.shift().mesh);
      }
      const mat = mistMat.clone();
      const mesh = new THREE.Mesh(mistGeo, mat);
      mesh.position.copy(origin);
      const startScale = 0.08 + Math.random() * 0.09;
      mesh.scale.setScalar(startScale);
      container.add(mesh);

      const vel = shotDir.clone().multiplyScalar(1.4 + Math.random() * 2.2);
      vel.x += (Math.random() - 0.5) * 1.4;
      vel.y += (Math.random() - 0.1) * 0.8;
      vel.z += (Math.random() - 0.5) * 1.4;
      mistPuffs.push({ mesh, vel, age: 0, life: 0.28 + Math.random() * 0.2, startScale });
    }
  }

  function update(dt, cameraPos) {
    updateDroplets(dt);
    updateFragments(dt);
    updateMist(dt, cameraPos);
  }

  function updateDroplets(dt) {
    const halfW = ROOM_CONFIG.width / 2 - 0.02;
    const halfD = ROOM_CONFIG.depth / 2 - 0.02;

    for (let i = droplets.length - 1; i >= 0; i--) {
      const d = droplets[i];
      d.age += dt;
      d.vel.y += GRAVITY * dt;
      d.pos.addScaledVector(d.vel, dt);

      const hit = checkSurfaceHit(d.pos, halfW, halfD);
      if (hit === 'floor') {
        callbacks.onFloorHit(d.pos.x, d.pos.z, d.isDrip, d.vel.length());
        droplets.splice(i, 1);
      } else if (hit === 'wall') {
        callbacks.onWallHit(hitPos, hitNormal, d.vel);
        droplets.splice(i, 1);
      } else if (d.age > 3.5) {
        droplets.splice(i, 1);
      }
    }

    dropInst.count = droplets.length;
    for (let i = 0; i < droplets.length; i++) {
      const d = droplets[i];
      const speed = d.vel.length();
      dummy.position.copy(d.pos);
      if (speed > 0.05) {
        dirVec.copy(d.vel).multiplyScalar(1 / speed);
        dummy.quaternion.setFromUnitVectors(UP, dirVec);
      } else {
        dummy.quaternion.identity();
      }
      const stretch = Math.min(2.6, 1.0 + speed * 0.18);
      dummy.scale.set(d.scale * 0.72, d.scale * stretch, d.scale * 0.72);
      dummy.updateMatrix();
      dropInst.setMatrixAt(i, dummy.matrix);
    }
    dropInst.instanceMatrix.needsUpdate = true;
  }

  function checkSurfaceHit(p, halfW, halfD) {
    if (p.y <= 0.012) return 'floor';
    if (p.x <= -halfW) { hitPos.set(-halfW, p.y, p.z); hitNormal.set(1, 0, 0); return 'wall'; }
    if (p.x >= halfW) { hitPos.set(halfW, p.y, p.z); hitNormal.set(-1, 0, 0); return 'wall'; }
    if (p.z <= -halfD) { hitPos.set(p.x, p.y, -halfD); hitNormal.set(0, 0, 1); return 'wall'; }
    if (p.z >= halfD) { hitPos.set(p.x, p.y, halfD); hitNormal.set(0, 0, -1); return 'wall'; }

    if (p.y > 0.92) return null;
    for (const box of PROP_COLLIDERS) {
      if (p.x > box.minX && p.x < box.maxX && p.z > box.minZ && p.z < box.maxZ) {
        const dxMin = Math.abs(p.x - box.minX);
        const dxMax = Math.abs(box.maxX - p.x);
        const dzMin = Math.abs(p.z - box.minZ);
        const dzMax = Math.abs(box.maxZ - p.z);
        const minD = Math.min(dxMin, dxMax, dzMin, dzMax);
        hitPos.copy(p);
        if (minD === dxMin) hitNormal.set(-1, 0, 0);
        else if (minD === dxMax) hitNormal.set(1, 0, 0);
        else if (minD === dzMin) hitNormal.set(0, 0, -1);
        else hitNormal.set(0, 0, 1);
        return 'wall';
      }
    }
    return null;
  }

  function updateFragments(dt) {
    for (const f of fragments) {
      f.age += dt;
      if (f.settled) continue;
      f.vel.y += GRAVITY * 1.15 * dt;
      f.pos.addScaledVector(f.vel, dt);
      f.rot.x += dt * 7;
      f.rot.z += dt * 5;
      if (f.pos.y <= 0.011 * f.scale) {
        f.pos.y = 0.011 * f.scale;
        f.vel.multiplyScalar(0.32);
        f.vel.y = Math.abs(f.vel.y) * 0.22;
        if (f.vel.lengthSq() < 0.04) f.settled = true;
      }
    }

    fragInst.count = fragments.length;
    for (let i = 0; i < fragments.length; i++) {
      const f = fragments[i];
      dummy.position.copy(f.pos);
      dummy.rotation.copy(f.rot);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      fragInst.setMatrixAt(i, dummy.matrix);
    }
    fragInst.instanceMatrix.needsUpdate = true;
  }

  function updateMist(dt, cameraPos) {
    for (let i = mistPuffs.length - 1; i >= 0; i--) {
      const m = mistPuffs[i];
      m.age += dt;
      if (m.age >= m.life) {
        m.mesh.material.dispose();
        container.remove(m.mesh);
        mistPuffs.splice(i, 1);
        continue;
      }
      const t = m.age / m.life;
      m.vel.multiplyScalar(Math.max(0, 1 - dt * 5.2));
      m.mesh.position.addScaledVector(m.vel, dt);
      m.mesh.scale.setScalar(m.startScale * (1 + t * 2.4));
      m.mesh.material.opacity = 0.42 * (1 - t);
      if (cameraPos) m.mesh.lookAt(cameraPos);
    }
  }

  function reset() {
    droplets.length = 0;
    fragments.length = 0;
    dropInst.count = 0;
    fragInst.count = 0;
    for (const m of mistPuffs) {
      m.mesh.material.dispose();
      container.remove(m.mesh);
    }
    mistPuffs.length = 0;
  }

  return { spawnDroplet, spawnFragment, spawnMistBurst, update, reset };
}
