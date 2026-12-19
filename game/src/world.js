// The canyon itself: a winding river valley between terraced hills.
// Everything is a pure function of position, so the world is identical on
// every run and needs no stored map data.

import { WORLD } from './config.js';

// Small deterministic hash -> [0,1). Used for trees, houses and cloud drift.
export function hash2(a, b) {
  let h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

// The river (and the valley floor) snakes gently down the route.
export function riverCentreX(z) {
  return Math.sin(z * 0.00055) * 150 + Math.sin(z * 0.0017 + 1.3) * 55;
}

// Terrain height in metres at world (x, z). Flat meadow near the river,
// rising in terraces to ridges on both sides; flattened again for the strip.
export function terrainHeight(x, z) {
  const dx = Math.abs(x - riverCentreX(z));
  const valley = Math.max(0, dx - WORLD.valleyHalfWidth);
  let h = Math.pow(valley / 420, 1.5) * 170;
  h += Math.sin(x * 0.011 + z * 0.004) * 7 * Math.min(1, valley / 160);
  h += Math.sin(z * 0.0021 + x * 0.002) * 5;
  h += 6; // meadow base height
  // Flatten a bench for the home strip and its village.
  const stripBlend = smoothBand(z, WORLD.runwayStart - 700, WORLD.runwayStart - 150);
  const stripDx = Math.abs(x - riverCentreX(WORLD.runwayStart));
  const nearStrip = Math.max(0, 1 - stripDx / 420);
  h = h * (1 - stripBlend * nearStrip) + 8 * stripBlend * nearStrip;
  return h;
}

function smoothBand(v, lo, hi) {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

// The glowing courier rings, alternating across the valley so the route
// asks for real banking, not a straight line.
export function buildRings() {
  const rings = [];
  const count = 9;
  for (let i = 0; i < count; i++) {
    const z = 900 + i * 720;
    const swing = (i % 2 === 0 ? 1 : -1) * (90 + (i % 3) * 55);
    rings.push({
      index: i,
      x: riverCentreX(z) + swing,
      y: 150 + (i % 4) * 55,
      z,
      radius: 46,
      state: 'waiting', // waiting | next | cleared | missed
    });
  }
  rings[0].state = 'next';
  return rings;
}

// Village parcel pad: a lit circle on the meadow before the strip.
export const PARCEL_PAD = {
  x: riverCentreX(7450) + 120,
  z: 7450,
  radius: 85,
};

// Scattered pines on the slopes and meadow edges, generated per grid cell
// so the renderer only asks for the cells in view.
export function treesInCell(cx, cz) {
  const trees = [];
  const cell = 160;
  for (let i = 0; i < 5; i++) {
    const x = cx * cell + hash2(cx * 7 + i, cz * 13) * cell;
    const z = cz * cell + hash2(cx * 17, cz * 3 + i) * cell;
    const dx = Math.abs(x - riverCentreX(z));
    if (dx < 70) continue;              // keep the river clear
    if (z > WORLD.runwayStart - 500 && Math.abs(x - riverCentreX(z)) < 200) continue;
    trees.push({ x, z, y: terrainHeight(x, z), s: 0.8 + hash2(i, cx + cz) * 0.9 });
  }
  return trees;
}

// Village houses clustered around the parcel pad, plus a few by the strip.
export function buildVillage() {
  const houses = [];
  for (let i = 0; i < 16; i++) {
    const a = hash2(i, 41) * Math.PI * 2;
    const r = 130 + hash2(i, 97) * 260;
    const x = PARCEL_PAD.x + Math.cos(a) * r;
    const z = PARCEL_PAD.z + Math.sin(a) * r * 0.8;
    houses.push({ x, z, y: terrainHeight(x, z), w: 26 + hash2(i, 7) * 22, hue: hash2(i, 23) });
  }
  for (let i = 0; i < 6; i++) {
    const x = riverCentreX(WORLD.runwayStart) + 150 + hash2(i, 55) * 160;
    const z = WORLD.runwayStart - 300 + i * 150;
    houses.push({ x, z, y: terrainHeight(x, z), w: 30 + hash2(i, 61) * 18, hue: hash2(i, 71) });
  }
  return houses;
}

// Clouds drift slowly; positions wrap around the route.
export function buildClouds() {
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (hash2(i, 3) - 0.5) * 2600,
      y: 540 + hash2(i, 5) * 240,
      z: hash2(i, 11) * WORLD.routeLength,
      s: 65 + hash2(i, 13) * 115,
      drift: 2 + hash2(i, 17) * 4,
    });
  }
  return clouds;
}

// Hot-air balloons bobbing over the meadow — pure scenery, and a gentle
// reminder that the sky is shared.
export function buildBalloons() {
  const balloons = [];
  for (let i = 0; i < 5; i++) {
    const z = 1400 + i * 1500;
    balloons.push({
      x: riverCentreX(z) + (i % 2 ? -320 : 330),
      y: 300 + hash2(i, 29) * 120,
      z,
      hue: hash2(i, 31),
      phase: hash2(i, 37) * Math.PI * 2,
    });
  }
  return balloons;
}
