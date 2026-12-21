import * as THREE from 'three';
import { NPC_CONFIG } from '../config/sceneConfig.js';
import { buildInternalAnatomy } from './humanoidAnatomyBuilder.js';
import {
  createAnatomyMaterials,
  createHumanoidMaterials,
  setOuterShellXray
} from './humanoidMaterials.js';

/**
 * Helper to build a smooth LatheGeometry from [radius, y] profile points.
 * Uses SplineCurve sampling and recomputed vertex normals for continuous shading.
 * @param {Array<[number, number]>} pts Profile coordinates [radius, y].
 * @param {number} segments Radial segment count.
 * @returns {THREE.LatheGeometry}
 */
function latheProfile(pts, segments = 20) {
  const curve = new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y)));
  const sampled = curve.getPoints(Math.max(pts.length * 2, 16));
  const geo = new THREE.LatheGeometry(sampled, segments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an articulated dual-shell humanoid NPC (~1.80m tall, ~7.5 head-heights) facing +Z.
 * @param {THREE.Scene} scene Target Three.js scene.
 * @returns {object} Rig handles used by animation, raycasting, ragdoll sync, and X-ray mode.
 */
export function buildHumanoidNpc(scene) {
  const materials = createHumanoidMaterials();
  const anatomyMaterials = createAnatomyMaterials();
  const root = new THREE.Group();
  root.name = 'HumanoidNPC';
  root.position.set(NPC_CONFIG.position.x, NPC_CONFIG.position.y, NPC_CONFIG.position.z);
  root.rotation.y = NPC_CONFIG.facingYaw;

  /** @type {THREE.Mesh[]} */
  const hitMeshes = [];
  const tag = (mesh, partId) => {
    mesh.userData.partId = partId;
    hitMeshes.push(mesh);
    return mesh;
  };

  const hips = new THREE.Group();
  hips.position.y = 0.9;
  root.add(hips);

  const leftLeg = addLeg(hips, -0.095, -1, materials, tag, 'leftLeg');
  const rightLeg = addLeg(hips, 0.095, 1, materials, tag, 'rightLeg');

  const spine = buildTorso(hips, materials, tag);
  const leftArm = buildArm(spine, -0.205, -1, materials, tag, 'leftUpperArm', 'leftForearm');
  const rightArm = buildArm(spine, 0.205, 1, materials, tag, 'rightUpperArm', 'rightForearm');
  const headRig = buildHead(spine, materials, tag);

  const rig = {
    root, hips, spine,
    leftArm: leftArm.shoulder, leftForearmPivot: leftArm.elbow,
    rightArm: rightArm.shoulder, rightForearmPivot: rightArm.elbow,
    leftLeg: leftLeg.hip, leftKneePivot: leftLeg.knee,
    rightLeg: rightLeg.hip, rightKneePivot: rightLeg.knee,
    hitMeshes,
    materials,
    ...headRig
  };

  const anatomy = buildInternalAnatomy(rig, anatomyMaterials);
  let xrayEnabled = false;
  rig.internalMeshes = anatomy.internalMeshes;
  rig.isXrayEnabled = () => xrayEnabled;
  rig.setXrayMode = (enabled) => {
    xrayEnabled = Boolean(enabled);
    anatomy.setVisible(xrayEnabled);
    setOuterShellXray(materials, xrayEnabled);
  };

  scene.add(root);
  return rig;
}

function addLeg(hips, offsetX, side, mat, tag, partId) {
  const legGroup = new THREE.Group();
  legGroup.position.set(offsetX, 0, 0);

  const hipCap = tag(new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 12), mat.trousers), partId);
  hipCap.scale.set(0.96, 1.0, 1.04);
  hipCap.position.y = -0.015;

  const thighGeo = latheProfile([
    [0.078, -0.01], [0.082, -0.09], [0.076, -0.21], [0.064, -0.34], [0.055, -0.425]
  ], 16);
  const thigh = tag(new THREE.Mesh(thighGeo, mat.trousers), partId);
  thigh.scale.set(0.96, 1.0, 1.04);
  thigh.castShadow = true;

  const kneePivot = new THREE.Group();
  kneePivot.position.set(0, -0.42, 0);

  // Flush knee joint sphere matching thigh/shin radii
  const kneeCap = tag(new THREE.Mesh(new THREE.SphereGeometry(0.053, 14, 12), mat.trousers), partId);
  kneeCap.scale.set(0.96, 1.02, 1.02);

  const shinGeo = latheProfile([
    [0.053, 0.0], [0.056, -0.08], [0.060, -0.16], [0.050, -0.28], [0.040, -0.38], [0.038, -0.42]
  ], 16);
  const shin = tag(new THREE.Mesh(shinGeo, mat.trousers), partId);
  shin.scale.set(0.95, 1.0, 1.04);
  shin.castShadow = true;

  const footGroup = new THREE.Group();
  footGroup.position.set(0, -0.435, 0.046);
  footGroup.rotation.y = side * 0.10;

  const shoe = tag(new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.13, 6, 14), mat.shoes), partId);
  shoe.rotation.x = Math.PI / 2;
  shoe.scale.set(1.04, 1.0, 0.70);
  shoe.position.set(0, 0.012, 0.0);
  shoe.castShadow = true;

  const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.049, 0.136, 4, 12), mat.sole);
  sole.rotation.x = Math.PI / 2;
  sole.scale.set(1.05, 1.0, 0.24);
  sole.position.set(0, -0.026, 0.0);

  footGroup.add(shoe, sole);
  kneePivot.add(kneeCap, shin, footGroup);
  legGroup.add(hipCap, thigh, kneePivot);
  hips.add(legGroup);
  return { hip: legGroup, knee: kneePivot };
}

function buildTorso(hips, mat, tag) {
  const spine = new THREE.Group();
  spine.position.y = 0.04;

  // Slimmer rounded pelvis tucked cleanly inside the flared scrub hem (no waist z-fighting)
  const pelvisGeo = latheProfile([
    [0.09, -0.085], [0.130, -0.04], [0.140, 0.02], [0.132, 0.075], [0.120, 0.105]
  ], 20);
  const pelvis = tag(new THREE.Mesh(pelvisGeo, mat.trousers), 'abdomen');
  pelvis.scale.set(1.05, 1.0, 0.68);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Taller, athletic scrub torso with hem draping cleanly over trousers
  const torsoGeo = latheProfile([
    [0.148, -0.025], [0.142, 0.06], [0.140, 0.18], [0.160, 0.30],
    [0.175, 0.40], [0.162, 0.46], [0.106, 0.50], [0.064, 0.525]
  ], 22);
  const torso = tag(new THREE.Mesh(torsoGeo, mat.scrubs), 'chest');
  torso.scale.set(1.03, 1.0, 0.66);
  torso.castShadow = true;

  const traps = tag(new THREE.Mesh(new THREE.SphereGeometry(0.112, 18, 12), mat.scrubs), 'chest');
  traps.scale.set(1.74, 0.46, 0.76);
  traps.position.set(0, 0.445, -0.006);

  const collar = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.086, 0.042, 18), mat.scrubsDark), 'neck');
  collar.scale.set(1.04, 1.0, 0.92);
  collar.position.set(0, 0.515, 0.004);

  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.036, 0.008), mat.badge);
  badge.position.set(0.078, 0.37, 0.112);
  badge.rotation.y = 0.18;

  spine.add(torso, traps, collar, badge);
  hips.add(spine);
  return spine;
}

function buildArm(spine, offsetX, side, mat, tag, upperId, lowerId) {
  const shoulder = new THREE.Group();
  shoulder.position.set(offsetX, 0.43, 0);

  // Flush deltoid cap matching sleeve width (no step ledge)
  const deltoid = tag(new THREE.Mesh(new THREE.SphereGeometry(0.054, 14, 12), mat.scrubs), upperId);
  deltoid.scale.set(0.96, 1.04, 0.98);
  deltoid.position.set(-side * 0.006, -0.005, 0);
  deltoid.castShadow = true;

  const sleeveGeo = latheProfile([
    [0.053, -0.008], [0.052, -0.09], [0.048, -0.17]
  ], 14);
  const sleeve = tag(new THREE.Mesh(sleeveGeo, mat.scrubs), upperId);
  sleeve.castShadow = true;

  const upperGeo = latheProfile([
    [0.045, -0.155], [0.043, -0.24], [0.039, -0.34]
  ], 14);
  const upperArm = tag(new THREE.Mesh(upperGeo, mat.skin), upperId);
  upperArm.castShadow = true;

  const elbow = new THREE.Group();
  elbow.position.set(0, -0.335, 0);

  // Flush elbow sphere matching upper/lower arm radii
  const elbowCap = tag(new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), mat.skin), lowerId);

  const foreGeo = latheProfile([
    [0.038, 0.0], [0.040, -0.055], [0.035, -0.14], [0.028, -0.235], [0.025, -0.255]
  ], 14);
  const forearm = tag(new THREE.Mesh(foreGeo, mat.skin), lowerId);
  forearm.rotation.x = -0.08;
  forearm.castShadow = true;

  const wrist = tag(new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), mat.skin), lowerId);
  wrist.position.set(0, -0.25, 0.02);

  // Longer, flatter human palm + tucked thumb
  const hand = tag(new THREE.Mesh(new THREE.SphereGeometry(0.041, 12, 10), mat.skin), lowerId);
  hand.scale.set(0.58, 1.38, 0.50);
  hand.position.set(0, -0.298, 0.028);

  const thumb = tag(new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.028, 4, 6), mat.skin), lowerId);
  thumb.position.set(-side * 0.019, -0.276, 0.042);
  thumb.rotation.set(0.28, 0, side * 0.42);

  elbow.add(elbowCap, forearm, wrist, hand, thumb);
  shoulder.add(deltoid, sleeve, upperArm, elbow);
  spine.add(shoulder);
  return { shoulder, elbow };
}

function buildHead(spine, mat, tag) {
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.52, 0);

  // Slimmer, proportional adult neck
  const neck = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.055, 0.095, 16), mat.skin), 'neck');
  neck.position.set(0, 0.038, 0);
  neck.castShadow = true;

  const headCenterY = 0.180;
  const applyEggShape = (geo) => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      const y = pos.getY(i);
      let z = pos.getZ(i);
      const jawTaper = y < 0 ? 1 + y * 2.0 : 1 + y * 0.40;
      x *= 0.90 * jawTaper;
      z *= 1.02 * (y < 0 ? 0.96 : 1.0);
      pos.setXYZ(i, x, y * 1.12, z);
    }
    geo.computeVertexNormals();
    return geo;
  };

  // Properly scaled adult head (~24cm tall, ~19.5cm wide)
  const head = tag(new THREE.Mesh(applyEggShape(new THREE.SphereGeometry(0.108, 28, 22)), mat.skin), 'head');
  head.position.set(0, headCenterY, 0);
  head.castShadow = true;

  // Hair cap lifted cleanly above eyebrows (thetaLength 0.48π) with zero clipping
  const hairGeo = applyEggShape(new THREE.SphereGeometry(0.115, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.48));
  const hairCap = tag(new THREE.Mesh(hairGeo, mat.hair), 'head');
  hairCap.position.set(0, headCenterY + 0.008, -0.008);
  hairCap.rotation.x = -0.32;
  hairCap.castShadow = true;

  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.025, 4, 8), mat.skin);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, headCenterY - 0.012, 0.112);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.008, 0.008), mat.mouth);
  mouth.position.set(0, headCenterY - 0.052, 0.097);

  const leftEar = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), mat.skin);
  leftEar.scale.set(0.45, 1.05, 0.72);
  leftEar.position.set(-0.097, headCenterY - 0.004, -0.006);
  const rightEar = leftEar.clone();
  rightEar.position.x = 0.097;

  const eyelids = addEyesAndBrows(neckPivot, mat, headCenterY);
  neckPivot.add(neck, head, hairCap, nose, mouth, leftEar, rightEar);
  spine.add(neckPivot);
  return { neckPivot, eyelids };
}

function addEyesAndBrows(neckPivot, mat, headCenterY) {
  const eyelids = [];
  for (const side of [-1, 1]) {
    const x = side * 0.034;
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), mat.eyeWhite);
    sclera.position.set(x, headCenterY + 0.008, 0.094);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0076, 8, 8), mat.iris);
    iris.position.set(x, headCenterY + 0.008, 0.106);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.006, 0.009), mat.hair);
    brow.position.set(x, headCenterY + 0.032, 0.101);
    brow.rotation.z = side * -0.06;

    const eyelid = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 10, 8), mat.skin);
    eyelid.scale.set(1.05, 0.05, 1.0);
    eyelid.position.set(x, headCenterY + 0.019, 0.095);

    neckPivot.add(sclera, iris, brow, eyelid);
    eyelids.push(eyelid);
  }
  return eyelids;
}
