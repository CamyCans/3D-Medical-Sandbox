import * as THREE from 'three';

/**
 * Builds the procedural internal skeleton and vital organ rig attached directly
 * to the humanoid's articulated joint groups so bones/organs follow ragdoll motion.
 * @param {object} rig Articulated rig pivots from buildHumanoidNpc.
 * @param {Record<string, THREE.MeshStandardMaterial>} mat Anatomy materials.
 * @returns {{ internalGroups: THREE.Group[], internalMeshes: THREE.Mesh[], setVisible: (v: boolean) => void }}
 */
export function buildInternalAnatomy(rig, mat) {
  /** @type {THREE.Group[]} */
  const internalGroups = [];
  /** @type {THREE.Mesh[]} */
  const internalMeshes = [];

  const register = (group) => {
    group.visible = false;
    internalGroups.push(group);
    return group;
  };

  const tag = (mesh, internalId) => {
    mesh.userData.internalPartId = internalId;
    internalMeshes.push(mesh);
    return mesh;
  };

  rig.hips.add(register(buildPelvisBone(mat, tag)));
  rig.spine.add(register(buildTorsoInternals(mat, tag)));
  rig.neckPivot.add(register(buildHeadInternals(mat, tag)));

  rig.leftLeg.add(register(buildUpperLegBone(mat, tag, 'leftFemur')));
  rig.rightLeg.add(register(buildUpperLegBone(mat, tag, 'rightFemur')));
  rig.leftKneePivot.add(register(buildLowerLegBone(mat, tag, 'leftTibia')));
  rig.rightKneePivot.add(register(buildLowerLegBone(mat, tag, 'rightTibia')));

  rig.leftArm.add(register(buildUpperArmBone(mat, tag, 'leftHumerus')));
  rig.rightArm.add(register(buildUpperArmBone(mat, tag, 'rightHumerus')));
  rig.leftForearmPivot.add(register(buildForearmBones(mat, tag, 'leftForearmBone')));
  rig.rightForearmPivot.add(register(buildForearmBones(mat, tag, 'rightForearmBone')));

  const setVisible = (visible) => {
    for (const group of internalGroups) {
      group.visible = visible;
    }
  };

  return { internalGroups, internalMeshes, setVisible };
}

function buildPelvisBone(mat, tag) {
  const group = new THREE.Group();
  const ilium = tag(new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 8, 18), mat.bone), 'pelvisBone');
  ilium.rotation.x = Math.PI / 2 - 0.18;
  ilium.scale.set(1.18, 0.72, 1.0);
  ilium.position.set(0, 0.01, 0);

  const sacrum = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.018, 0.09, 8), mat.bone), 'sacrum');
  sacrum.position.set(0, 0.01, -0.055);
  sacrum.rotation.x = -0.25;

  group.add(ilium, sacrum);
  return group;
}

function buildTorsoInternals(mat, tag) {
  const group = new THREE.Group();

  // Lumbar + thoracic spine vertebrae stack
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const vertebra = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.032, 8), mat.bone), 'spine');
    vertebra.position.set(0, 0.03 + t * 0.43, -0.052 + Math.sin(t * Math.PI) * -0.014);
    group.add(vertebra);
  }

  // Curved ribcage hoops
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const radius = 0.092 + Math.sin(t * Math.PI * 0.9 + 0.2) * 0.036;
    const rib = tag(new THREE.Mesh(new THREE.TorusGeometry(radius, 0.0085, 6, 18), mat.bone), 'ribcage');
    rib.rotation.x = Math.PI / 2 + 0.12;
    rib.scale.set(1.14, 0.74, 1.0);
    rib.position.set(0, 0.21 + t * 0.22, -0.005);
    group.add(rib);
  }

  // Sternum plate
  const sternum = tag(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.014), mat.cartilage), 'sternum');
  sternum.position.set(0, 0.34, 0.088);
  group.add(sternum);

  // Clavicles
  for (const side of [-1, 1]) {
    const clavicle = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0095, 0.2, 8), mat.bone), 'clavicle');
    clavicle.rotation.z = Math.PI / 2 + side * -0.09;
    clavicle.rotation.y = side * -0.18;
    clavicle.position.set(side * 0.11, 0.435, 0.04);
    group.add(clavicle);
  }

  // Lungs
  for (const side of [-1, 1]) {
    const lung = tag(new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.10, 6, 12), mat.lung), side < 0 ? 'rightLung' : 'leftLung');
    lung.scale.set(0.95, 1.0, 0.78);
    lung.position.set(side * 0.062, 0.32, 0.004);
    group.add(lung);
  }

  // Heart (slightly anatomical left -> +X on +Z facing rig)
  const heart = tag(new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), mat.heart), 'heart');
  heart.scale.set(0.9, 1.18, 0.85);
  heart.position.set(0.022, 0.305, 0.032);
  heart.rotation.z = 0.28;
  group.add(heart);

  // Liver (anatomical right -> -X) & Stomach (anatomical left -> +X)
  const liver = tag(new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), mat.liver), 'liver');
  liver.scale.set(1.18, 0.62, 0.78);
  liver.position.set(-0.05, 0.175, 0.024);
  liver.rotation.z = 0.18;

  const stomach = tag(new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), mat.stomach), 'stomach');
  stomach.scale.set(0.95, 0.75, 0.78);
  stomach.position.set(0.042, 0.165, 0.022);
  stomach.rotation.z = -0.35;

  group.add(liver, stomach);
  return group;
}

function buildHeadInternals(mat, tag) {
  const group = new THREE.Group();

  // Cervical spine
  for (let i = 0; i < 3; i++) {
    const cVert = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.028, 8), mat.bone), 'cervicalSpine');
    cVert.position.set(0, 0.01 + i * 0.035, -0.022);
    group.add(cVert);
  }

  // Brain hemispheres
  for (const side of [-1, 1]) {
    const lobe = tag(new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), mat.brain), 'brain');
    lobe.scale.set(0.76, 0.88, 1.08);
    lobe.position.set(side * 0.022, 0.195, -0.008);
    group.add(lobe);
  }

  // Lower mandible curve
  const jaw = tag(new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 6, 14, Math.PI), mat.bone), 'mandible');
  jaw.rotation.x = Math.PI / 2 + 0.3;
  jaw.position.set(0, 0.105, 0.022);
  group.add(jaw);

  return group;
}

function buildUpperLegBone(mat, tag, id) {
  const group = new THREE.Group();
  const femur = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.016, 0.36, 8), mat.bone), id);
  femur.position.y = -0.21;
  const ball = tag(new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), mat.bone), id);
  ball.position.y = -0.01;
  const condyle = tag(new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), mat.bone), id);
  condyle.scale.set(1.25, 0.85, 0.95);
  condyle.position.y = -0.40;
  group.add(femur, ball, condyle);
  return group;
}

function buildLowerLegBone(mat, tag, id) {
  const group = new THREE.Group();
  const patella = tag(new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), mat.bone), id);
  patella.scale.set(1.0, 1.1, 0.65);
  patella.position.set(0, 0.0, 0.042);

  const tibia = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.013, 0.38, 8), mat.bone), id);
  tibia.position.set(0, -0.20, 0.005);

  const fibula = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.006, 0.35, 6), mat.bone), id);
  fibula.position.set(0.019, -0.20, -0.008);

  group.add(patella, tibia, fibula);
  return group;
}

function buildUpperArmBone(mat, tag, id) {
  const group = new THREE.Group();
  const humerus = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.012, 0.30, 8), mat.bone), id);
  humerus.position.y = -0.17;
  const head = tag(new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), mat.bone), id);
  head.position.y = -0.01;
  group.add(humerus, head);
  return group;
}

function buildForearmBones(mat, tag, id) {
  const group = new THREE.Group();
  const radius = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.007, 0.22, 6), mat.bone), id);
  radius.position.set(0.009, -0.12, 0.02);
  radius.rotation.x = -0.12;

  const ulna = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0065, 0.23, 6), mat.bone), id);
  ulna.position.set(-0.009, -0.12, 0.018);
  ulna.rotation.x = -0.12;

  group.add(radius, ulna);
  return group;
}
