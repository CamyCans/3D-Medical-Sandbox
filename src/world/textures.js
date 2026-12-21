import * as THREE from 'three';

/**
 * Generates a subtle procedural ceramic tile texture for the room floor.
 * @returns {THREE.CanvasTexture} Repeating tile color texture.
 */
export function createFloorTileTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#dce2e6';
  ctx.fillRect(0, 0, size, size);

  const tiles = 2;
  const step = size / tiles;
  ctx.strokeStyle = '#bec8cf';
  ctx.lineWidth = 4;

  for (let i = 0; i <= tiles; i++) {
    const pos = i * step;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // Subtle tonal speckling so the floor catches light naturally
  ctx.fillStyle = 'rgba(130, 148, 160, 0.09)';
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    const r = (i % 3) + 1;
    ctx.fillRect(x, y, r, r);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 5);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Generates a matte acoustic panel grid texture for the ceiling.
 * @returns {THREE.CanvasTexture} Repeating ceiling texture.
 */
export function createCeilingTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#eef2f5';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#d3dbe0';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 8);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
