import * as THREE from 'three';

/**
 * Generates procedural canvas textures for glossy crimson blood pools,
 * varied velocity-aligned wall splatters, animated drip streaks, wound marks,
 * fabric soak masks, mist puffs, and a subtle wet normal map.
 */

/** @returns {THREE.CanvasTexture[]} Three organic liquid pool textures with crisp meniscus edges. */
export function createPoolTextures() {
  return [
    buildPoolTexture(1.3, 0.7, 2.1),
    buildPoolTexture(2.6, 1.9, 0.4),
    buildPoolTexture(0.4, 3.1, 1.6)
  ];
}

/** @returns {THREE.CanvasTexture} Small crisp splash texture for individual floor drips. */
export function createFloorDripTexture() {
  const { canvas, ctx, size } = makeCanvas(128);
  const cx = size / 2;
  const cy = size / 2;

  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r = (0.31 + 0.045 * Math.sin(a * 3 + 0.8) + 0.025 * Math.cos(a * 5)) * size;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, size * 0.38);
  grad.addColorStop(0, 'rgba(84, 6, 11, 0.98)');
  grad.addColorStop(0.7, 'rgba(136, 13, 20, 0.94)');
  grad.addColorStop(1, 'rgba(155, 20, 28, 0.86)');
  ctx.fillStyle = grad;
  ctx.fill();
  return finalizeTexture(canvas);
}

/** @returns {THREE.CanvasTexture[]} Four varied wall impact splatter textures. */
export function createWallSplatterTextures() {
  return [
    buildSplatterVariant(0.5, 0.22, 1.0, 0.78, 10),
    buildSplatterVariant(1.9, 0.18, 0.72, 1.25, 14),
    buildSplatterVariant(3.1, 0.24, 1.15, 0.65, 18),
    buildSplatterVariant(4.4, 0.16, 0.88, 1.1, 12)
  ];
}

/** @returns {THREE.CanvasTexture} Vertical tapered drip streak texture for animated wall runs. */
export function createDripStreakTexture() {
  const { canvas, ctx, size } = makeCanvas(64, 256);
  const cx = size / 2;

  const grad = ctx.createLinearGradient(cx, 0, cx, 256);
  grad.addColorStop(0, 'rgba(92, 6, 12, 0.0)');
  grad.addColorStop(0.08, 'rgba(110, 8, 14, 0.9)');
  grad.addColorStop(0.82, 'rgba(138, 14, 21, 0.92)');
  grad.addColorStop(1, 'rgba(82, 5, 10, 0.98)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - 10, 8);
  ctx.quadraticCurveTo(cx - 5, 130, cx - 7, 232);
  ctx.arc(cx, 236, 9, Math.PI, 0, true);
  ctx.quadraticCurveTo(cx + 5, 130, cx + 10, 8);
  ctx.closePath();
  ctx.fill();
  return finalizeTexture(canvas);
}

/**
 * Creates wound, fabric soak, mist, and normal textures for PBR decals.
 * @returns {{ entry: THREE.CanvasTexture[], exit: THREE.CanvasTexture, soak: THREE.CanvasTexture, mist: THREE.CanvasTexture, normalMap: THREE.CanvasTexture }}
 */
export function createWoundTextures() {
  return {
    entry: [buildEntryWound(0.4), buildEntryWound(2.1)],
    exit: buildExitWound(),
    soak: buildSoakTexture(),
    mist: buildMistTexture(),
    normalMap: buildWoundNormalMap()
  };
}

function buildPoolTexture(p1, p2, p3) {
  const { canvas, ctx, size } = makeCanvas(256);
  const cx = size / 2;
  const cy = size / 2;

  ctx.beginPath();
  const steps = 96;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const lobe = 0.34
      + 0.048 * Math.sin(a * 2 + p1)
      + 0.034 * Math.cos(a * 3 + p2)
      + 0.022 * Math.sin(a * 5 + p3)
      + 0.011 * Math.cos(a * 7 - p1);
    const r = lobe * size;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  ctx.save();
  ctx.clip();
  const baseGrad = ctx.createRadialGradient(cx - 10, cy - 8, 6, cx, cy, size * 0.44);
  baseGrad.addColorStop(0, 'rgba(64, 4, 8, 0.99)');
  baseGrad.addColorStop(0.55, 'rgba(116, 10, 16, 0.96)');
  baseGrad.addColorStop(0.88, 'rgba(156, 18, 26, 0.94)');
  baseGrad.addColorStop(1, 'rgba(176, 24, 32, 0.92)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  const sheen = ctx.createRadialGradient(cx - 28, cy - 26, 2, cx - 28, cy - 26, size * 0.24);
  sheen.addColorStop(0, 'rgba(230, 100, 105, 0.24)');
  sheen.addColorStop(0.6, 'rgba(180, 35, 42, 0.08)');
  sheen.addColorStop(1, 'rgba(180, 35, 42, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  ctx.strokeStyle = 'rgba(102, 7, 13, 0.78)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  return finalizeTexture(canvas);
}

function buildSplatterVariant(seed, baseR, sx, sy, speckCount) {
  const { canvas, ctx, size } = makeCanvas(256);
  const cx = size / 2;
  const cy = size * 0.48;

  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const r = (baseR + 0.055 * Math.sin(a * 4 + seed) + 0.032 * Math.cos(a * 7 - seed)) * size;
    const x = cx + Math.cos(a) * r * sx;
    const y = cy + Math.sin(a) * r * sy;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(cx, cy - 6, 4, cx, cy, size * 0.34);
  grad.addColorStop(0, 'rgba(78, 5, 10, 0.96)');
  grad.addColorStop(0.68, 'rgba(138, 14, 21, 0.90)');
  grad.addColorStop(1, 'rgba(158, 20, 28, 0.78)');
  ctx.fillStyle = grad;
  ctx.fill();

  for (let i = 0; i < speckCount; i++) {
    const a = (i / speckCount) * Math.PI * 2 + seed * 1.7 + Math.sin(i * 3.1) * 0.35;
    const dist = (0.24 + ((i * 37) % 19) * 0.011) * size;
    const r = 3 + ((i * 13) % 7);
    const x = cx + Math.cos(a) * dist * sx;
    const y = cy + Math.sin(a) * dist * sy;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(116, 10, 16, 0.92)' : 'rgba(148, 16, 24, 0.86)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 1.35, a, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(canvas);
}

function buildEntryWound(seed) {
  const { canvas, ctx, size } = makeCanvas(128);
  const cx = size / 2;
  const cy = size / 2;

  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.44);
  halo.addColorStop(0, 'rgba(20, 2, 4, 0.99)');
  halo.addColorStop(0.24, 'rgba(64, 5, 9, 0.97)');
  halo.addColorStop(0.52, 'rgba(134, 14, 21, 0.88)');
  halo.addColorStop(0.82, 'rgba(92, 16, 22, 0.32)');
  halo.addColorStop(1, 'rgba(92, 16, 22, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
  ctx.fill();

  // Slightly irregular dark core
  ctx.fillStyle = 'rgba(16, 1, 3, 0.99)';
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = size * (0.11 + 0.025 * Math.sin(a * 5 + seed));
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  return finalizeTexture(canvas);
}

function buildExitWound() {
  const { canvas, ctx, size } = makeCanvas(128);
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, size * 0.48);
  grad.addColorStop(0, 'rgba(28, 2, 5, 0.99)');
  grad.addColorStop(0.32, 'rgba(104, 7, 13, 0.97)');
  grad.addColorStop(0.62, 'rgba(156, 18, 26, 0.86)');
  grad.addColorStop(1, 'rgba(156, 18, 26, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const r = size * (0.34 + 0.09 * Math.sin(a * 5 + 0.9) + 0.05 * Math.cos(a * 9));
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  return finalizeTexture(canvas);
}

function buildSoakTexture() {
  const { canvas, ctx, size } = makeCanvas(128);
  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.48);
  grad.addColorStop(0, 'rgba(42, 4, 7, 0.72)');
  grad.addColorStop(0.55, 'rgba(72, 7, 12, 0.48)');
  grad.addColorStop(0.85, 'rgba(84, 10, 15, 0.16)');
  grad.addColorStop(1, 'rgba(84, 10, 15, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
  ctx.fill();
  return finalizeTexture(canvas);
}

function buildMistTexture() {
  const { canvas, ctx, size } = makeCanvas(64);
  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, size * 0.48);
  grad.addColorStop(0, 'rgba(155, 18, 24, 0.65)');
  grad.addColorStop(0.5, 'rgba(130, 12, 18, 0.28)');
  grad.addColorStop(1, 'rgba(130, 12, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return finalizeTexture(canvas);
}

function buildWoundNormalMap() {
  const { canvas, ctx, size } = makeCanvas(128);
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / (size * 0.5);
      const dy = (y - cy) / (size * 0.5);
      const d = Math.hypot(dx, dy);
      if (d > 0.72 || d < 0.01) continue;
      // Concave rim around wound core for subtle wet specular relief
      const strength = Math.sin(Math.min(1, d / 0.72) * Math.PI) * 0.65;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(128 - (dx / d) * strength * 90);
      img.data[idx + 1] = Math.round(128 - (dy / d) * strength * 90);
      img.data[idx + 2] = 235;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function makeCanvas(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  return { canvas, ctx, size: width };
}

function finalizeTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
