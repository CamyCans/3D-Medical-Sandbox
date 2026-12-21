import * as THREE from 'three';
import { PLAYER_CONFIG } from '../config/sceneConfig.js';
import { resolvePlayerCollision } from './collision.js';

const FORWARD = new THREE.Vector3();
const RIGHT = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const MOVE_DIR = new THREE.Vector3();

/**
 * Creates a first-person camera controller with Pointer Lock and drag-look fallback.
 * @param {THREE.PerspectiveCamera} camera Controlled player camera.
 * @param {HTMLElement} domElement Canvas or container element receiving input.
 * @param {(locked: boolean) => void} onLockChange Callback fired when pointer lock changes.
 * @returns {{ update: (dt: number) => void, lock: () => void, isLocked: () => boolean, dispose: () => void }}
 */
export function createFirstPersonController(camera, domElement, onLockChange) {
  const keys = new Set();
  let yaw = PLAYER_CONFIG.spawnYaw;
  let pitch = 0;
  let bobTimer = 0;
  let isPointerLocked = false;
  let isDragging = false;
  let lookDisabled = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  camera.rotation.order = 'YXZ';
  camera.position.set(
    PLAYER_CONFIG.spawnPosition.x,
    PLAYER_CONFIG.spawnPosition.y,
    PLAYER_CONFIG.spawnPosition.z
  );

  function applyRotation() {
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
  }

  function applyLookDelta(dx, dy) {
    yaw -= dx * PLAYER_CONFIG.mouseSensitivity;
    pitch -= dy * PLAYER_CONFIG.mouseSensitivity;
    pitch = Math.max(-PLAYER_CONFIG.pitchLimit, Math.min(PLAYER_CONFIG.pitchLimit, pitch));
    applyRotation();
  }

  function handleKeyDown(event) {
    keys.add(event.code);
  }

  function handleKeyUp(event) {
    keys.delete(event.code);
  }

  function handleMouseMove(event) {
    if (lookDisabled) return;
    if (isPointerLocked) {
      applyLookDelta(event.movementX, event.movementY);
      return;
    }
    if (!isDragging) return;
    applyLookDelta(event.clientX - lastPointerX, event.clientY - lastPointerY);
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
  }

  function handleMouseDown(event) {
    if (lookDisabled || isPointerLocked || event.button !== 0) return;
    isDragging = true;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
  }

  function handleMouseUp() {
    isDragging = false;
  }

  function handlePointerLockChange() {
    isPointerLocked = document.pointerLockElement === domElement;
    if (isPointerLocked) isDragging = false;
    onLockChange(isPointerLocked);
  }

  /**
   * Attempts to acquire pointer lock, returning false gracefully if disallowed.
   * @returns {Promise<boolean>}
   */
  async function lock() {
    if (document.pointerLockElement === domElement) return true;
    if (typeof domElement.requestPointerLock !== 'function') return false;
    try {
      const result = domElement.requestPointerLock();
      if (result && typeof result.then === 'function') {
        await result;
      }
      return document.pointerLockElement === domElement;
    } catch {
      return false;
    }
  }

  function unlock() {
    isDragging = false;
    if (document.pointerLockElement === domElement && typeof document.exitPointerLock === 'function') {
      document.exitPointerLock();
    }
  }

  /** @param {boolean} disabled */
  function setLookDisabled(disabled) {
    lookDisabled = Boolean(disabled);
    if (lookDisabled) isDragging = false;
  }

  /** @param {number} dt Frame delta time in seconds. @param {boolean} [npcStanding=true] */
  function update(dt, npcStanding = true) {
    if (lookDisabled) return;
    const moveForward = Number(keys.has('KeyW') || keys.has('ArrowUp')) -
      Number(keys.has('KeyS') || keys.has('ArrowDown'));
    const moveRight = Number(keys.has('KeyD') || keys.has('ArrowRight')) -
      Number(keys.has('KeyA') || keys.has('ArrowLeft'));

    FORWARD.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    RIGHT.crossVectors(FORWARD, UP).normalize();

    MOVE_DIR.set(0, 0, 0);
    MOVE_DIR.addScaledVector(FORWARD, moveForward);
    MOVE_DIR.addScaledVector(RIGHT, moveRight);

    const isMoving = MOVE_DIR.lengthSq() > 0;
    if (isMoving) {
      const isSprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const speed = isSprinting ? PLAYER_CONFIG.sprintSpeed : PLAYER_CONFIG.walkSpeed;
      MOVE_DIR.normalize();
      const nextX = camera.position.x + MOVE_DIR.x * speed * dt;
      const nextZ = camera.position.z + MOVE_DIR.z * speed * dt;
      const resolved = resolvePlayerCollision(nextX, nextZ, npcStanding);
      camera.position.x = resolved.x;
      camera.position.z = resolved.z;

      const bobRate = isSprinting ? PLAYER_CONFIG.bobFrequency * 1.28 : PLAYER_CONFIG.bobFrequency;
      bobTimer += dt * bobRate;
      camera.position.y = PLAYER_CONFIG.eyeHeight + Math.sin(bobTimer) * PLAYER_CONFIG.bobAmplitude;
      return;
    }

    camera.position.y += (PLAYER_CONFIG.eyeHeight - camera.position.y) * Math.min(1, dt * 10);
  }

  function dispose() {
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('keyup', handleKeyUp);
    window.removeEventListener('mousemove', handleMouseMove);
    domElement.removeEventListener('mousedown', handleMouseDown);
    window.removeEventListener('mouseup', handleMouseUp);
    document.removeEventListener('pointerlockchange', handlePointerLockChange);
  }

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('mousemove', handleMouseMove);
  domElement.addEventListener('mousedown', handleMouseDown);
  window.addEventListener('mouseup', handleMouseUp);
  document.addEventListener('pointerlockchange', handlePointerLockChange);
  applyRotation();

  return { update, lock, unlock, setLookDisabled, isLocked: () => isPointerLocked, dispose };
}
