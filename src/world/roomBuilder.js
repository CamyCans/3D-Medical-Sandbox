import * as THREE from 'three';
import { ROOM_CONFIG } from '../config/sceneConfig.js';
import { createCeilingTexture, createFloorTileTexture } from './textures.js';

/**
 * Builds the architectural room shell and subtle clinical props.
 * @param {THREE.Scene} scene Target Three.js scene.
 * @returns {THREE.Group} Root group containing room geometry.
 */
export function buildRoom(scene) {
  const roomGroup = new THREE.Group();
  roomGroup.name = 'Room';

  addFloorAndCeiling(roomGroup);
  addWalls(roomGroup);
  addCeilingPanels(roomGroup);
  addObservationWindow(roomGroup);
  addRoomDoor(roomGroup);
  addSideCabinet(roomGroup);
  addClinicalStool(roomGroup);

  scene.add(roomGroup);
  return roomGroup;
}

/** @param {THREE.Group} parent */
function addFloorAndCeiling(parent) {
  const { width, depth, height } = ROOM_CONFIG;

  const floorGeo = new THREE.PlaneGeometry(width, depth);
  const floorMat = new THREE.MeshStandardMaterial({
    map: createFloorTileTexture(),
    roughness: 0.42,
    metalness: 0.04
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  parent.add(floor);

  const ceilingGeo = new THREE.PlaneGeometry(width, depth);
  const ceilingMat = new THREE.MeshStandardMaterial({
    map: createCeilingTexture(),
    roughness: 0.92,
    metalness: 0
  });
  const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = height;
  parent.add(ceiling);
}

/** @param {THREE.Group} parent */
function addWalls(parent) {
  const { width, depth, height, wallThickness } = ROOM_CONFIG;
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6ebee, roughness: 0.88 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x627382, roughness: 0.5 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x4f98a6, roughness: 0.45 });

  const specs = [
    { w: width, d: wallThickness, x: 0, z: -depth / 2 - wallThickness / 2 },
    { w: width, d: wallThickness, x: 0, z: depth / 2 + wallThickness / 2 },
    { w: wallThickness, d: depth, x: -width / 2 - wallThickness / 2, z: 0 },
    { w: wallThickness, d: depth, x: width / 2 + wallThickness / 2, z: 0 }
  ];

  for (const s of specs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(s.w, height, s.d), wallMat);
    wall.position.set(s.x, height / 2, s.z);
    wall.receiveShadow = true;
    parent.add(wall);
  }

  // Baseboards and mid-wall accent rail for depth and spatial orientation
  const trimBands = [
    { y: 0.08, h: 0.16, mat: trimMat },
    { y: 1.05, h: 0.07, mat: railMat }
  ];
  for (const band of trimBands) {
    const fb = new THREE.BoxGeometry(width, band.h, 0.04);
    const lr = new THREE.BoxGeometry(0.04, band.h, depth);
    const front = new THREE.Mesh(fb, band.mat);
    front.position.set(0, band.y, -depth / 2 + 0.02);
    const back = new THREE.Mesh(fb, band.mat);
    back.position.set(0, band.y, depth / 2 - 0.02);
    const left = new THREE.Mesh(lr, band.mat);
    left.position.set(-width / 2 + 0.02, band.y, 0);
    const right = new THREE.Mesh(lr, band.mat);
    right.position.set(width / 2 - 0.02, band.y, 0);
    parent.add(front, back, left, right);
  }
}

/** @param {THREE.Group} parent */
function addCeilingPanels(parent) {
  const panelGeo = new THREE.PlaneGeometry(1.8, 0.7);
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeef6ff,
    emissiveIntensity: 0.9,
    roughness: 0.2
  });
  const positions = [
    [-2.2, -2.0], [2.2, -2.0],
    [-2.2, 2.0], [2.2, 2.0]
  ];
  for (const [x, z] of positions) {
    const panel = new THREE.Mesh(panelGeo, panelMat);
    panel.rotation.x = Math.PI / 2;
    panel.position.set(x, ROOM_CONFIG.height - 0.015, z);
    parent.add(panel);
  }
}

/** @param {THREE.Group} parent */
function addObservationWindow(parent) {
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.4, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x9ec5d8,
    roughness: 0.12,
    metalness: 0.25,
    emissive: 0x223847,
    emissiveIntensity: 0.35
  });
  const winGroup = new THREE.Group();
  winGroup.position.set(ROOM_CONFIG.width / 2 - 0.03, 1.75, -0.4);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 3.2), frameMat);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.2, 3.05), glassMat);
  glass.position.x = -0.02;
  winGroup.add(frame, glass);
  parent.add(winGroup);
}

/** @param {THREE.Group} parent */
function addRoomDoor(parent) {
  const doorGroup = new THREE.Group();
  doorGroup.position.set(0, 0, ROOM_CONFIG.depth / 2 - 0.04);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x455361, roughness: 0.5 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xcbd4da, roughness: 0.55 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x8ea0ad, metalness: 0.7, roughness: 0.25 });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.28, 0.1), frameMat);
  frame.position.y = 1.14;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.02, 2.18, 0.06), leafMat);
  leaf.position.set(0, 1.09, -0.03);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.07), handleMat);
  handle.position.set(-0.38, 1.05, -0.08);
  doorGroup.add(frame, leaf, handle);
  parent.add(doorGroup);
}

/** @param {THREE.Group} parent */
function addSideCabinet(parent) {
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0xf4f7f9, roughness: 0.45 });
  const topMat = new THREE.MeshStandardMaterial({ color: 0x566876, roughness: 0.35 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x16242f,
    emissive: 0x1f6270,
    emissiveIntensity: 0.6,
    roughness: 0.2
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.9, 3.2), cabinetMat);
  base.position.set(-4.58, 0.45, -0.7);
  base.castShadow = true;
  base.receiveShadow = true;

  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.05, 3.3), topMat);
  counter.position.set(-4.56, 0.92, -0.7);
  counter.receiveShadow = true;

  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.7), screenMat);
  monitor.position.set(-4.68, 1.32, -0.7);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.12), topMat);
  stand.position.set(-4.7, 1.05, -0.7);
  parent.add(base, counter, monitor, stand);
}

/** @param {THREE.Group} parent */
function addClinicalStool(parent) {
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9aa8b4, metalness: 0.7, roughness: 0.3 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x2d6a78, roughness: 0.6 });
  const stool = new THREE.Group();
  stool.position.set(2.7, 0, -1.9);

  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 20), cushionMat);
  seat.position.y = 0.56;
  seat.castShadow = true;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.52, 12), metalMat);
  stem.position.y = 0.28;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.04, 16), metalMat);
  base.position.y = 0.02;
  stool.add(seat, stem, base);
  parent.add(stool);
}
