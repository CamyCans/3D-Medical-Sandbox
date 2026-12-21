import * as THREE from 'three';
import { ROOM_CONFIG } from '../config/sceneConfig.js';

const FLOOR_RES = 1024;
const WALL_RES_W = 1024;
const WALL_RES_H = 512;
const MAX_ACTIVE_DRIPS = 180;
const MAX_PROP_STAINS = 80;

/**
 * Persistent canvas-backed blood layer for the floor and all 4 room walls.
 * Composites unlimited splatters, splashes, smears, layered pools, and live
 * gravity drip streaks directly onto glossy transparent PBR overlay textures.
 * Zero eviction — blood accumulates indefinitely until reset().
 * @param {THREE.Group} container Parent BloodEffects group.
 * @param {{ dripTex: THREE.CanvasTexture, wallTextures: THREE.CanvasTexture[] }} textures
 * @returns {object} Surface stains API.
 */
export function createSurfaceStains(container, textures) {
  const { width, depth, height } = ROOM_CONFIG;
  const halfW = width / 2;
  const halfD = depth / 2;

  const floor = createSurfaceLayer(FLOOR_RES, FLOOR_RES, width, depth, 0.08, 1.0);
  floor.mesh.rotation.x = -Math.PI / 2;
  floor.mesh.position.set(0, 0.005, 0);
  container.add(floor.mesh);

  const walls = {
    north: createSurfaceLayer(WALL_RES_W, WALL_RES_H, width, height, 0.14, 0.92),
    south: createSurfaceLayer(WALL_RES_W, WALL_RES_H, width, height, 0.14, 0.92),
    west: createSurfaceLayer(WALL_RES_W, WALL_RES_H, depth, height, 0.14, 0.92),
    east: createSurfaceLayer(WALL_RES_W, WALL_RES_H, depth, height, 0.14, 0.92)
  };
  walls.north.mesh.position.set(0, height / 2, -halfD + 0.005);
  walls.south.mesh.position.set(0, height / 2, halfD - 0.005);
  walls.south.mesh.rotation.y = Math.PI;
  walls.west.mesh.position.set(-halfW + 0.005, height / 2, 0);
  walls.west.mesh.rotation.y = Math.PI / 2;
  walls.east.mesh.position.set(halfW - 0.005, height / 2, 0);
  walls.east.mesh.rotation.y = -Math.PI / 2;
  container.add(walls.north.mesh, walls.south.mesh, walls.west.mesh, walls.east.mesh);

  // Small decal fallback only for interior props (cabinet / stool)
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  const propMat = new THREE.MeshPhysicalMaterial({
    map: textures.dripTex,
    color: 0xffffff,
    roughness: 0.12,
    clearcoat: 0.9,
    transparent: true,
    depthWrite: false
  });
  /** @type {THREE.Mesh[]} */
  const propStains = [];
  /** @type {Array<{ layer: object, x: number, y: number, targetY: number, width: number, speed: number }>} */
  const activeDrips = [];
  /** @type {Array<{ x: number, z: number, radius: number, maxRadius: number, phase: number }>} */
  const poolCenters = [];
  const tempLook = new THREE.Vector3();

  /** Paints an irregular organic crimson droplet splash onto the floor canvas. */
  function addFloorDrip(x, z, speed = 2.5) {
    const px = ((x + halfW) / width) * FLOOR_RES;
    const py = ((z + halfD) / depth) * FLOOR_RES;
    const baseR = 0.8 + Math.random() * 1.4 + Math.min(1.6, speed * 0.16);
    paintOrganicBlob(floor.ctx, px, py, baseR, 0.9, Math.random() < 0.35);

    // Satellite micro-specks for crisp natural spray
    const specks = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < specks; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = baseR * (1.2 + Math.random() * 2.2);
      const sr = 0.4 + Math.random() * 0.9;
      paintOrganicBlob(floor.ctx, px + Math.cos(a) * dist, py + Math.sin(a) * dist, sr, 0.82, false);
    }
    floor.dirty = true;
  }

  /** Paints a soft stretched contact smear when a wounded limb drags on the floor. */
  function addFloorSmear(x, z, dirX, dirZ) {
    const px = ((x + halfW) / width) * FLOOR_RES;
    const py = ((z + halfD) / depth) * FLOOR_RES;
    const angle = Math.atan2(dirZ, dirX);
    const ctx = floor.ctx;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 20);
    grad.addColorStop(0, 'rgba(92, 6, 12, 0.58)');
    grad.addColorStop(0.65, 'rgba(132, 12, 18, 0.34)');
    grad.addColorStop(1, 'rgba(132, 12, 18, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 20 + Math.random() * 14, 5 + Math.random() * 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    floor.dirty = true;
  }

  /** Paints and slowly grows organic layered floor pools that merge seamlessly. */
  function addOrGrowFloorPool(x, z, amount) {
    const px = ((x + halfW) / width) * FLOOR_RES;
    const py = ((z + halfD) / depth) * FLOOR_RES;
    let pool = null;
    for (const existing of poolCenters) {
      if (Math.hypot(existing.x - x, existing.z - z) < 0.72) {
        pool = existing;
        break;
      }
    }
    if (!pool) {
      pool = { x, z, radius: 4.5, maxRadius: 48 + Math.random() * 26, phase: Math.random() * Math.PI * 2 };
      poolCenters.push(pool);
    }
    pool.radius = Math.min(pool.maxRadius, pool.radius + amount * 18);
    const jitterX = (Math.random() - 0.5) * pool.radius * 0.25;
    const jitterY = (Math.random() - 0.5) * pool.radius * 0.25;
    paintPoolLayer(floor.ctx, px + jitterX, py + jitterY, pool.radius, pool.phase);
    floor.dirty = true;
  }

  /** Paints velocity-aligned splatter onto the matching room wall canvas or a prop decal. */
  function addWallStain(pos, normal, vel) {
    const mapped = mapWallHit(pos, normal, width, depth, height, halfW, halfD);
    if (!mapped) {
      addPropStain(pos, normal);
      return;
    }
    const { layer, px, py } = mapped;
    const speed = vel ? vel.length() : 4;
    const r = 1.8 + Math.random() * 3.2 + Math.min(3.5, speed * 0.3);
    const stretchY = vel ? 1.0 + Math.min(0.85, Math.abs(vel.y) / Math.max(1, speed)) : 1.1;

    paintWallSplatter(layer.ctx, px, py, r, stretchY);
    layer.dirty = true;

    if (activeDrips.length < MAX_ACTIVE_DRIPS && Math.random() < 0.42) {
      activeDrips.push({
        layer,
        x: px + (Math.random() - 0.5) * r * 0.7,
        y: py + r * 0.25,
        targetY: Math.min(WALL_RES_H - 2, py + 18 + Math.random() * 90),
        width: 0.7 + Math.random() * 1.1,
        speed: 10 + Math.random() * 18
      });
    }
  }

  function addPropStain(pos, normal) {
    if (propStains.length >= MAX_PROP_STAINS) container.remove(propStains.shift());
    const s = 0.08 + Math.random() * 0.09;
    const mesh = new THREE.Mesh(unitPlane, propMat);
    mesh.position.copy(pos).addScaledVector(normal, 0.008);
    tempLook.copy(pos).add(normal);
    mesh.lookAt(tempLook);
    mesh.scale.set(s, s, 1);
    mesh.rotation.z += Math.random() * Math.PI * 2;
    container.add(mesh);
    propStains.push(mesh);
  }

  function update(dt) {
    for (let i = activeDrips.length - 1; i >= 0; i--) {
      const d = activeDrips[i];
      const step = d.speed * dt;
      const nextY = Math.min(d.targetY, d.y + step);
      const ctx = d.layer.ctx;
      ctx.fillStyle = 'rgba(104, 7, 13, 0.88)';
      ctx.fillRect(d.x - d.width * 0.5, d.y, d.width, nextY - d.y + 1);
      ctx.beginPath();
      ctx.arc(d.x, nextY, d.width * 0.68, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(82, 5, 10, 0.94)';
      ctx.fill();
      d.y = nextY;
      d.layer.dirty = true;
      if (d.y >= d.targetY) activeDrips.splice(i, 1);
    }

    flushLayer(floor);
    flushLayer(walls.north);
    flushLayer(walls.south);
    flushLayer(walls.west);
    flushLayer(walls.east);
  }

  function reset() {
    clearLayer(floor);
    clearLayer(walls.north);
    clearLayer(walls.south);
    clearLayer(walls.west);
    clearLayer(walls.east);
    activeDrips.length = 0;
    poolCenters.length = 0;
    for (const ps of propStains) container.remove(ps);
    propStains.length = 0;
  }

  function mapWallHit(pos, normal, w, d, h, hw, hd) {
    const py = ((h - pos.y) / h) * WALL_RES_H;
    if (normal.z > 0.8 && Math.abs(pos.z + hd) < 0.08) {
      return { layer: walls.north, px: ((pos.x + hw) / w) * WALL_RES_W, py };
    }
    if (normal.z < -0.8 && Math.abs(pos.z - hd) < 0.08) {
      return { layer: walls.south, px: ((hw - pos.x) / w) * WALL_RES_W, py };
    }
    if (normal.x > 0.8 && Math.abs(pos.x + hw) < 0.08) {
      return { layer: walls.west, px: ((hd - pos.z) / d) * WALL_RES_W, py };
    }
    if (normal.x < -0.8 && Math.abs(pos.x - hw) < 0.08) {
      return { layer: walls.east, px: ((pos.z + hd) / d) * WALL_RES_W, py };
    }
    return null;
  }

  return { addWallStain, addFloorDrip, addFloorSmear, addOrGrowFloorPool, update, reset };
}

function createSurfaceLayer(resW, resH, worldW, worldH, roughness, clearcoat) {
  const canvas = document.createElement('canvas');
  canvas.width = resW;
  canvas.height = resH;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const mat = new THREE.MeshPhysicalMaterial({
    map: tex,
    color: 0xffffff,
    roughness,
    metalness: 0.04,
    clearcoat,
    clearcoatRoughness: 0.06,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldH), mat);
  return { canvas, ctx, tex, mesh, dirty: false };
}

function flushLayer(layer) {
  if (!layer.dirty) return;
  layer.tex.needsUpdate = true;
  layer.dirty = false;
}

function clearLayer(layer) {
  layer.ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
  layer.tex.needsUpdate = true;
  layer.dirty = false;
}

function paintOrganicBlob(ctx, cx, cy, radius, alpha, darkCore) {
  ctx.beginPath();
  const phase = Math.random() * Math.PI * 2;
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = radius * (0.82 + 0.18 * Math.sin(a * 3 + phase) + 0.1 * Math.cos(a * 5 - phase));
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const grad = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius * 1.15);
  grad.addColorStop(0, darkCore ? `rgba(62, 4, 9, ${alpha})` : `rgba(116, 10, 16, ${alpha})`);
  grad.addColorStop(0.75, `rgba(142, 15, 22, ${alpha * 0.92})`);
  grad.addColorStop(1, 'rgba(156, 20, 28, 0.0)');
  ctx.fillStyle = grad;
  ctx.fill();
}

function paintPoolLayer(ctx, cx, cy, radius, phase) {
  ctx.beginPath();
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = radius * (0.78 + 0.14 * Math.sin(a * 2 + phase) + 0.09 * Math.cos(a * 3 - phase) + 0.05 * Math.sin(a * 5));
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const grad = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
  grad.addColorStop(0, 'rgba(58, 3, 7, 0.20)');
  grad.addColorStop(0.65, 'rgba(104, 8, 14, 0.14)');
  grad.addColorStop(0.95, 'rgba(138, 14, 21, 0.08)');
  grad.addColorStop(1, 'rgba(138, 14, 21, 0)');
  ctx.fillStyle = grad;
  ctx.fill();
}

function paintWallSplatter(ctx, cx, cy, r, stretchY) {
  paintOrganicBlob(ctx, cx, cy, r, 0.9, true);
  const specks = 4 + Math.floor(Math.random() * 5);
  for (let i = 0; i < specks; i++) {
    const a = Math.random() * Math.PI * 2;
    const dist = r * (1.1 + Math.random() * 2.1);
    const sr = 0.5 + Math.random() * 1.2;
    paintOrganicBlob(ctx, cx + Math.cos(a) * dist, cy + Math.sin(a) * dist * stretchY, sr, 0.85, i % 3 === 0);
  }
}
