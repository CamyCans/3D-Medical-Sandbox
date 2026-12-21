import * as THREE from 'three';

const HOVER_COLOR = new THREE.Color(0x4cb0c4);
const SELECT_COLOR = new THREE.Color(0xf0a14a);
const WOUND_COLOR_OPEN = new THREE.Color(0xd93844);
const WOUND_COLOR_BANDAGED = new THREE.Color(0xeef4f6);
const WOUND_COLOR_SELECTED = new THREE.Color(0xf7ce73);

/**
 * Manages 3D limb hover/selection highlights, physical treatment meshes
 * (tourniquets and plaster casts), clickable wound markers, and organ pulsing.
 * @param {object} npcRig Rig returned by buildHumanoidNpc.
 * @returns {object} Limb visuals API.
 */
export function createLimbVisuals(npcRig) {
  const highlightMap = new Map();
  const tourniquetMeshes = new Map();
  const castMeshes = new Map();
  const woundMarkers = new Map(); // woundId -> { mesh, parent, partId }

  let hoveredPartId = null;
  let selectedPartId = null;
  let selectedWoundId = null;
  let heartPhase = 0;
  let breathPhase = 0;

  // Clone material per hit mesh so individual limbs can highlight independently
  for (const mesh of npcRig.hitMeshes) {
    if (!mesh.material || highlightMap.has(mesh)) continue;
    const cloned = mesh.material.clone();
    cloned.userData = { ...mesh.material.userData };
    mesh.material = cloned;
    highlightMap.set(mesh, {
      partId: mesh.userData.partId,
      material: cloned,
      baseEmissive: cloned.emissive.clone(),
      baseIntensity: cloned.emissiveIntensity
    });
  }

  buildTreatmentMeshes(npcRig, tourniquetMeshes, castMeshes);

  const markerGeo = new THREE.SphereGeometry(0.017, 10, 8);
  const hitSphereGeo = new THREE.SphereGeometry(0.042, 8, 6);
  const hitSphereMat = new THREE.MeshBasicMaterial({ visible: false });
  const markerRingGeo = new THREE.RingGeometry(0.022, 0.030, 16);
  const gauzeGeo = new THREE.BoxGeometry(0.056, 0.042, 0.008);
  const tapeHGeo = new THREE.BoxGeometry(0.076, 0.011, 0.006);
  const tapeVGeo = new THREE.BoxGeometry(0.011, 0.062, 0.006);
  const gauzeMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.94, metalness: 0.0 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xddd6c5, roughness: 0.85, metalness: 0.0 });
  const tempWorld = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);

  /**
   * Updates limb emissive highlight for hover and active selection.
   * @param {string | null} hoverId Currently hovered limb region ID.
   * @param {string | null} selectId Currently selected limb region ID.
   */
  function setHighlights(hoverId, selectId) {
    if (hoverId === hoveredPartId && selectId === selectedPartId) return;
    hoveredPartId = hoverId;
    selectedPartId = selectId;

    for (const entry of highlightMap.values()) {
      if (entry.partId && entry.partId === selectId) {
        entry.material.emissive.copy(SELECT_COLOR);
        entry.material.emissiveIntensity = 0.28;
      } else if (entry.partId && entry.partId === hoverId) {
        entry.material.emissive.copy(HOVER_COLOR);
        entry.material.emissiveIntensity = 0.24;
      } else {
        entry.material.emissive.copy(entry.baseEmissive);
        entry.material.emissiveIntensity = entry.baseIntensity;
      }
    }
  }

  /**
   * Adds a selectable 3D wound marker and a hidden sterile gauze bandage mesh
   * oriented flush against the limb surface (shown when wound.bandaged === true).
   * @param {THREE.Mesh} targetMesh Struck limb mesh.
   * @param {THREE.Vector3} localOffset Impact position in mesh local space.
   * @param {number} woundId Unique wound ID.
   * @param {string} partId Body region ID.
   * @param {THREE.Vector3 | null} [worldNormal] Optional world-space hit normal.
   */
  function addWoundMarker(targetMesh, localOffset, woundId, partId, worldNormal = null) {
    const mat = new THREE.MeshBasicMaterial({
      color: WOUND_COLOR_OPEN.clone(),
      transparent: true,
      opacity: 0.92,
      depthTest: false
    });
    const mesh = new THREE.Mesh(markerGeo, mat);
    mesh.position.copy(localOffset);
    mesh.renderOrder = 9;
    mesh.visible = false;
    mesh.userData.woundId = woundId;
    mesh.userData.partId = partId;

    const hitProxy = new THREE.Mesh(hitSphereGeo, hitSphereMat);
    hitProxy.userData.woundId = woundId;
    hitProxy.userData.partId = partId;
    mesh.add(hitProxy);

    const ring = new THREE.Mesh(
      markerRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthTest: false
      })
    );
    ring.renderOrder = 8;
    mesh.add(ring);

    // 3D visible sterile gauze pad + cross tape oriented flush against surface normal
    const bandage = new THREE.Group();
    const pad = new THREE.Mesh(gauzeGeo, gauzeMat);
    const tapeH = new THREE.Mesh(tapeHGeo, tapeMat);
    tapeH.position.z = -0.001;
    const tapeV = new THREE.Mesh(tapeVGeo, tapeMat);
    tapeV.position.z = -0.001;
    bandage.add(pad, tapeH, tapeV);

    targetMesh.updateMatrixWorld(true);
    const localNormal = new THREE.Vector3(0, 0, 1);
    if (worldNormal && worldNormal.lengthSq() > 0.01) {
      targetMesh.getWorldQuaternion(tempQuat);
      localNormal.copy(worldNormal).normalize().applyQuaternion(tempQuat.invert()).normalize();
    }
    bandage.position.copy(localOffset).addScaledVector(localNormal, 0.005);
    bandage.quaternion.setFromUnitVectors(zAxis, localNormal);
    bandage.visible = false;

    targetMesh.add(mesh);
    targetMesh.add(bandage);
    woundMarkers.set(woundId, { mesh, hitProxy, ring, bandage, parent: targetMesh, partId });
  }

  /**
   * Syncs 3D tourniquets, casts, wound marker visibility, and organ animations.
   * @param {object} anatomy NPC anatomy state.
   * @param {boolean} inspectMode Whether cursor-free inspect mode is active.
   * @param {number | null} activeWoundId Currently focused wound ID.
   * @param {number} dt Delta seconds.
   * @param {THREE.Vector3} cameraPos Camera position for ring billboarding.
   */
  function update(anatomy, inspectMode, activeWoundId, dt, cameraPos) {
    selectedWoundId = activeWoundId;

    for (const [partId, mesh] of tourniquetMeshes.entries()) {
      const limb = anatomy.limbs[partId];
      mesh.visible = Boolean(limb && limb.tourniquet);
    }

    for (const [partId, mesh] of castMeshes.entries()) {
      const limb = anatomy.limbs[partId];
      mesh.visible = Boolean(limb && limb.hasCast);
    }

    // Keep cloned per-mesh skin materials synced with progressive blood-loss paling
    const skinColor = npcRig.materials && npcRig.materials.skin ? npcRig.materials.skin.color : null;
    if (skinColor) {
      for (const entry of highlightMap.values()) {
        if (entry.material.userData && entry.material.userData.isSkin) {
          entry.material.color.copy(skinColor);
        }
      }
    }

    for (const [woundId, entry] of woundMarkers.entries()) {
      const wounds = anatomy.woundsByPart[entry.partId] || [];
      const w = wounds.find((item) => item.id === woundId);

      // Show 3D sterile gauze bandage whenever wound is bandaged (visible in normal + inspect view)
      if (entry.bandage) {
        entry.bandage.visible = Boolean(w && w.bandaged);
      }

      entry.mesh.visible = inspectMode;
      if (!inspectMode) continue;
      entry.ring.lookAt(cameraPos);
      const isSelected = woundId === selectedWoundId;
      const color = isSelected
        ? WOUND_COLOR_SELECTED
        : (w && w.bandaged) ? WOUND_COLOR_BANDAGED : WOUND_COLOR_OPEN;
      entry.mesh.material.color.copy(color);
      entry.mesh.scale.setScalar(isSelected ? 1.38 : 1.0);
    }

    updateOrganPulsing(npcRig, anatomy, dt);
  }

  function updateOrganPulsing(rig, anatomy, dt) {
    if (!rig.internalMeshes) return;
    if (anatomy.heartRate > 0) {
      heartPhase += (anatomy.heartRate / 60) * Math.PI * 2 * dt;
    }
    if (anatomy.breathingRate > 0) {
      breathPhase += (anatomy.breathingRate / 60) * Math.PI * 2 * dt;
    }

    const beat = anatomy.heartRate > 0 ? Math.pow(Math.max(0, Math.sin(heartPhase)), 6) * 0.14 : 0;
    const breath = anatomy.breathingRate > 0 ? Math.sin(breathPhase) * 0.08 : 0;

    for (const mesh of rig.internalMeshes) {
      const id = mesh.userData.internalPartId;
      if (id === 'heart') {
        mesh.scale.set(0.9 + beat, 1.18 + beat, 0.85 + beat);
      } else if (id === 'leftLung' || id === 'rightLung') {
        mesh.scale.set(0.95 + breath, 1.0 + breath * 0.5, 0.78 + breath);
      }
    }
  }

  function getWoundMarkerMeshes() {
    const out = [];
    for (const entry of woundMarkers.values()) {
      if (entry.mesh.visible) {
        out.push(entry.mesh, entry.hitProxy);
      }
    }
    return out;
  }

  /**
   * Projects a wound's live 3D world position to viewport pixel coordinates.
   * @param {number} woundId Wound ID.
   * @param {THREE.Camera} camera Active camera.
   * @returns {{ x: number, y: number, visible: boolean } | null}
   */
  function getWoundScreenPos(woundId, camera) {
    const entry = woundMarkers.get(woundId);
    if (!entry) return null;
    entry.parent.updateMatrixWorld(true);
    entry.mesh.getWorldPosition(tempWorld);
    tempWorld.project(camera);
    const inFront = tempWorld.z >= -1 && tempWorld.z <= 1;
    const x = (tempWorld.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-tempWorld.y * 0.5 + 0.5) * window.innerHeight;
    return { x, y, visible: inFront };
  }

  function reset() {
    for (const entry of woundMarkers.values()) {
      entry.parent.remove(entry.mesh);
      if (entry.bandage) entry.parent.remove(entry.bandage);
      entry.mesh.material.dispose();
      entry.ring.material.dispose();
    }
    woundMarkers.clear();
    for (const mesh of tourniquetMeshes.values()) mesh.visible = false;
    for (const mesh of castMeshes.values()) mesh.visible = false;
    setHighlights(null, null);
  }

  function setXray(enabled) {
    for (const entry of highlightMap.values()) {
      const mat = entry.material;
      mat.transparent = enabled;
      mat.opacity = enabled ? 0.24 : (mat.userData.baseOpacity ?? 1);
      mat.depthWrite = !enabled;
      mat.needsUpdate = true;
    }
  }

  return {
    setHighlights,
    addWoundMarker,
    getWoundMarkerMeshes,
    getWoundScreenPos,
    setXray,
    update,
    reset
  };
}

function buildTreatmentMeshes(rig, tourniquetMeshes, castMeshes) {
  const tqMat = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.7 });
  const tqBarMat = new THREE.MeshStandardMaterial({ color: 0xc93a40, roughness: 0.35, metalness: 0.3 });
  const castMat = new THREE.MeshStandardMaterial({ color: 0xe6e4dd, roughness: 0.92, metalness: 0.0 });

  const makeTq = (radius, y) => {
    const group = new THREE.Group();
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.036, 16), tqMat);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.068, 0.012), tqBarMat);
    bar.position.set(0, 0, radius + 0.006);
    bar.rotation.z = 0.35;
    group.add(strap, bar);
    group.position.y = y;
    group.visible = false;
    return group;
  };

  const makeCast = (topR, botR, height, y) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, height, 16), castMat);
    mesh.position.y = y;
    mesh.visible = false;
    return mesh;
  };

  const mount = (parent, partId, tq, cast) => {
    parent.add(tq, cast);
    tourniquetMeshes.set(partId, tq);
    castMeshes.set(partId, cast);
  };

  mount(rig.leftArm, 'leftUpperArm', makeTq(0.052, -0.22), makeCast(0.055, 0.049, 0.24, -0.22));
  mount(rig.rightArm, 'rightUpperArm', makeTq(0.052, -0.22), makeCast(0.055, 0.049, 0.24, -0.22));
  mount(rig.leftForearmPivot, 'leftForearm', makeTq(0.043, -0.09), makeCast(0.046, 0.034, 0.22, -0.13));
  mount(rig.rightForearmPivot, 'rightForearm', makeTq(0.043, -0.09), makeCast(0.046, 0.034, 0.22, -0.13));
  mount(rig.leftLeg, 'leftLeg', makeTq(0.083, -0.18), makeCast(0.086, 0.065, 0.34, -0.21));
  mount(rig.rightLeg, 'rightLeg', makeTq(0.083, -0.18), makeCast(0.086, 0.065, 0.34, -0.21));
}
