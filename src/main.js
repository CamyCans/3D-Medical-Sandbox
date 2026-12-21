import * as THREE from 'three';
import { createBloodSystem } from './effects/bloodSystem.js';
import { updateHumanoidNpc } from './entities/humanoidAnimation.js';
import { buildHumanoidNpc } from './entities/humanoidBuilder.js';
import { updateSkinPaling } from './entities/humanoidMaterials.js';
import { createLimbVisuals } from './entities/limbVisuals.js';
import {
  administerPainkiller,
  applyBandage,
  applyCast,
  applyTourniquet,
  createNpcAnatomyState,
  disinfectWound,
  extractBullet,
  recordGunshotWound,
  relocateJoint,
  removeBandage,
  removeCast,
  removeTourniquet,
  updateNpcVitals
} from './entities/npcAnatomy.js';
import { createNpcRagdoll } from './entities/npcRagdoll.js';
import { createFirstPersonController } from './player/firstPersonController.js';
import { createWeaponController } from './player/weaponController.js';
import { WEAPON_ORDER, WEAPONS } from './player/weaponDefinitions.js';
import { createInspectionHud } from './ui/inspectionHud.js';
import { createWoundPopover } from './ui/woundPopover.js';
import { setupLighting } from './world/lighting.js';
import { buildRoom } from './world/roomBuilder.js';

const MAX_DELTA_SECONDS = 0.05;
const CENTER_NDC = new THREE.Vector2(0, 0);

/**
 * Bootstraps the 3D scene, first-person controller, weapon, ragdoll NPC, blood system, and medical HUD.
 */
function initializeApp() {
  const canvas = document.getElementById('game-canvas');
  const overlay = document.getElementById('overlay');
  const startButton = document.getElementById('start-button');
  const statusText = document.getElementById('status-text');
  const crosshair = document.getElementById('crosshair');

  if (!canvas || !overlay || !startButton || !statusText || !crosshair) {
    throw new Error('Required DOM elements are missing.');
  }

  const renderer = createRenderer(canvas);
  const scene = createScene();
  const camera = createCamera();

  setupLighting(scene);
  buildRoom(scene);

  const npcRig = buildHumanoidNpc(scene);
  const limbVisuals = createLimbVisuals(npcRig);
  const ragdoll = createNpcRagdoll(npcRig);
  const blood = createBloodSystem(scene);
  const weapon = createWeaponController(camera, scene);

  let anatomy = createNpcAnatomyState();
  let hoveredPartId = null;
  let inspectMode = false;
  let hasEntered = false;
  let pointerDownPos = { x: 0, y: 0 };
  const mouseNdc = new THREE.Vector2(0, 0);
  const hoverRaycaster = new THREE.Raycaster();
  const organRaycaster = new THREE.Raycaster();
  const clock = new THREE.Clock();

  const woundPopover = createWoundPopover({
    onTreatment: (action, partId, woundId) => handleTreatment(action, partId, woundId),
    onClose: () => hud.setSelectedWoundId(null)
  });

  const hud = createInspectionHud({
    onTreatment: (action, partId, woundId) => handleTreatment(action, partId, woundId),
    onSelectWound: (woundId) => {
      hud.setSelectedWoundId(woundId);
      const partId = hud.getOpenPartId();
      if (partId && woundId !== null) woundPopover.open(partId, woundId);
    },
    onClose: () => {
      woundPopover.close();
      if (!inspectMode) setInspectMode(false);
    }
  });
  hud.setActiveWeapon(weapon.getActiveWeapon());
  hud.setXrayState(false);

  const setActiveUi = (locked) => {
    overlay.classList.toggle('is-hidden', locked || hasEntered);
    crosshair.classList.toggle('is-visible', (locked || hasEntered) && !inspectMode);
    statusText.textContent = inspectMode
      ? 'Inspect Mode'
      : locked ? 'Pointer Locked' : hasEntered ? 'Drag to look' : 'Ready';
  };

  const controller = createFirstPersonController(camera, canvas, setActiveUi);

  const toggleXray = () => {
    const next = !npcRig.isXrayEnabled();
    npcRig.setXrayMode(next);
    limbVisuals.setXray(next);
    hud.setXrayState(next);
  };

  function setInspectMode(enabled, partToOpen = null) {
    inspectMode = Boolean(enabled);
    hud.setInspectMode(inspectMode);
    controller.setLookDisabled(inspectMode);
    if (inspectMode) {
      controller.unlock();
      statusText.textContent = 'Inspect Mode';
      if (partToOpen) hud.openPart(anatomy, partToOpen);
      return;
    }
    hud.close();
    woundPopover.close();
    hoveredPartId = null;
    limbVisuals.setHighlights(null, null);
    if (hasEntered) controller.lock();
    statusText.textContent = controller.isLocked() ? 'Pointer Locked' : 'Drag to look';
  }

  function handleTreatment(action, partId, woundId) {
    const handlers = {
      'extract-bullet': () => extractBullet(anatomy, partId, woundId),
      disinfect: () => disinfectWound(anatomy, partId, woundId),
      'apply-bandage': () => applyBandage(anatomy, partId, woundId),
      'remove-bandage': () => removeBandage(anatomy, partId, woundId),
      'apply-tq': () => applyTourniquet(anatomy, partId),
      'remove-tq': () => removeTourniquet(anatomy, partId),
      'apply-cast': () => applyCast(anatomy, partId),
      'remove-cast': () => removeCast(anatomy, partId),
      'relocate-joint': () => relocateJoint(anatomy, partId),
      painkiller: () => administerPainkiller(anatomy, 38)
    };
    const fn = handlers[action];
    if (fn) {
      fn();
      hud.refreshIfOpen(anatomy, true);
    }
  }

  function selectWeapon(id) {
    const next = weapon.selectWeapon(id);
    if (next) hud.setActiveWeapon(next);
  }

  function traceInternalHits(origin, direction) {
    if (!npcRig.internalMeshes || npcRig.internalMeshes.length === 0) return [];
    organRaycaster.set(origin, direction);
    organRaycaster.near = 0.01;
    organRaycaster.far = 0.55;
    npcRig.root.updateMatrixWorld(true);
    const hits = organRaycaster.intersectObjects(npcRig.internalMeshes, false);
    const ids = [];
    for (const h of hits) {
      const id = h.object.userData.internalPartId;
      if (id && !ids.includes(id)) ids.push(id);
    }
    return ids;
  }

  function shoot() {
    if (!hasEntered || inspectMode) return;
    const hits = weapon.fire(npcRig.hitMeshes);
    if (hits === null) return;

    crosshair.classList.add('is-recoil');
    setTimeout(() => crosshair.classList.remove('is-recoil'), 90);

    for (const hit of hits) {
      const localOffset = hit.mesh.worldToLocal(hit.point.clone());
      const internalHits = traceInternalHits(hit.point, hit.direction);
      const result = recordGunshotWound(anatomy, hit.partId, localOffset, clock.elapsedTime, {
        damageMultiplier: hit.weapon.damageMultiplier,
        bleedMultiplier: hit.weapon.bleedMultiplier,
        weaponName: hit.weapon.name,
        internalHits
      });

      limbVisuals.addWoundMarker(hit.mesh, localOffset, result.wound.id, result.region.id, hit.normal);
      blood.addImpact(
        hit.mesh, hit.point, hit.direction, result.wound.bleedRate,
        hit.normal, result.region.id, npcRig.hitMeshes, result.wound.id
      );

      if (result.triggeredRagdoll) ragdoll.activate();
      if (!anatomy.isRagdoll) continue;

      const baseImpulse = result.region.id === 'head'
        ? 3.4
        : result.region.id === 'chest' || result.region.id === 'abdomen' ? 2.8 : 2.2;
      const impulse = hit.direction.clone().multiplyScalar(baseImpulse * hit.weapon.impulseMultiplier);
      ragdoll.applyHitImpulse(result.region.particleName, impulse);
    }
  }

  function resetSimulation() {
    anatomy = createNpcAnatomyState();
    blood.reset();
    ragdoll.reset();
    limbVisuals.reset();
    updateSkinPaling(npcRig.materials, anatomy.bloodVolume);
    setInspectMode(false);
    hud.updateVitals(anatomy);
  }

  function updateHoveredLimb() {
    const ndc = inspectMode ? mouseNdc : CENTER_NDC;
    hoverRaycaster.setFromCamera(ndc, camera);
    const hits = hoverRaycaster.intersectObjects(npcRig.hitMeshes, false);
    hoveredPartId = hits.length > 0 && hits[0].distance < 6.0
      ? hits[0].object.userData.partId || null
      : null;
    hud.setHoveredPart(hasEntered ? hoveredPartId : null);
    limbVisuals.setHighlights(hasEntered ? hoveredPartId : null, hud.getOpenPartId());
  }

  function handleInspectClick() {
    hoverRaycaster.setFromCamera(mouseNdc, camera);
    const markers = limbVisuals.getWoundMarkerMeshes();
    const woundHits = markers.length > 0 ? hoverRaycaster.intersectObjects(markers, false) : [];
    if (woundHits.length > 0) {
      const { partId, woundId } = woundHits[0].object.userData;
      hud.openPart(anatomy, partId, woundId);
      woundPopover.open(partId, woundId);
      return;
    }

    const limbHits = hoverRaycaster.intersectObjects(npcRig.hitMeshes, false);
    if (limbHits.length > 0) {
      const partId = limbHits[0].object.userData.partId;
      if (partId) {
        hud.openPart(anatomy, partId, null);
        woundPopover.close();
      }
    }
  }

  document.getElementById('xray-toggle')?.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleXray();
  });

  document.getElementById('inspect-toggle')?.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!hasEntered) return;
    setInspectMode(!inspectMode, hoveredPartId);
  });

  startButton.addEventListener('click', async () => {
    hasEntered = true;
    overlay.classList.add('is-hidden');
    crosshair.classList.add('is-visible');
    const locked = await controller.lock();
    statusText.textContent = locked ? 'Pointer Locked' : 'Drag to look';
  });

  window.addEventListener('mousemove', (event) => {
    mouseNdc.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouseNdc.y = -(event.clientY / window.innerHeight) * 2 + 1;
  });

  canvas.addEventListener('mousedown', (event) => {
    pointerDownPos = { x: event.clientX, y: event.clientY };
    if (inspectMode && event.button === 0) {
      handleInspectClick();
      return;
    }
    if (controller.isLocked() && event.button === 0) shoot();
  });

  canvas.addEventListener('mouseup', (event) => {
    if (!hasEntered || inspectMode || controller.isLocked() || event.button !== 0) return;
    const moved = Math.hypot(event.clientX - pointerDownPos.x, event.clientY - pointerDownPos.y);
    if (moved < 6) shoot();
  });

  for (const btn of document.querySelectorAll('.weapon-slot')) {
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      selectWeapon(btn.dataset.weapon);
    });
  }

  window.addEventListener('wheel', (event) => {
    if (!hasEntered || inspectMode || event.deltaY === 0) return;
    const next = weapon.cycleWeapon(event.deltaY > 0 ? 1 : -1);
    if (next) hud.setActiveWeapon(next);
  }, { passive: true });

  window.addEventListener('keydown', (event) => {
    if (!hasEntered) return;
    const matchedWeapon = WEAPON_ORDER.find((id) => WEAPONS[id].keyCode === event.code);
    if (matchedWeapon && !inspectMode) selectWeapon(matchedWeapon);
    if (event.code === 'KeyF') shoot();
    if (event.code === 'KeyX') toggleXray();
    if (event.code === 'KeyR') resetSimulation();
    if (event.code === 'KeyE' || event.code === 'Tab') {
      event.preventDefault();
      setInspectMode(!inspectMode, !inspectMode ? hoveredPartId : null);
    }
    if (event.code === 'Escape' && inspectMode) setInspectMode(false);
  });

  window.addEventListener('resize', () => handleResize(camera, renderer));

  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), MAX_DELTA_SECONDS);
    const elapsed = clock.elapsedTime;

    controller.update(delta, !anatomy.isRagdoll);
    weapon.update(delta);
    updateNpcVitals(anatomy, delta);

    if (anatomy.isRagdoll) {
      ragdoll.update(delta, anatomy.muscleStiffness);
    } else {
      updateHumanoidNpc(npcRig, camera.position, elapsed, delta, anatomy.flinchTimer, anatomy.breathingRate);
    }

    blood.update(delta, anatomy, camera.position);
    limbVisuals.update(anatomy, inspectMode, hud.getSelectedWoundId(), delta, camera.position);
    updateSkinPaling(npcRig.materials, anatomy.bloodVolume);
    updateHoveredLimb();
    hud.updateVitals(anatomy);
    hud.refreshIfOpen(anatomy);
    const activeWoundId = woundPopover.getWoundId();
    const screenPos = activeWoundId !== null ? limbVisuals.getWoundScreenPos(activeWoundId, camera) : null;
    woundPopover.update(anatomy, inspectMode, screenPos);
    renderer.render(scene, camera);
  }

  animate();
}

function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  return renderer;
}

function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdce5eb);
  scene.fog = new THREE.Fog(0xdce5eb, 10, 22);
  return scene;
}

function createCamera() {
  return new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 40);
}

function handleResize(camera, renderer) {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

initializeApp();
