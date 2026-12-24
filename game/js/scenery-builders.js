// Builds the island's static geometry once at load: the heightfield terrain
// with trail and shoreline colouring, pine forest, boulders, wildflowers, the
// fishing village, the harbour dock and the drowned ruin ring. Colliders for
// houses and columns are collected alongside so walking feels solid.

import { MeshBuilder } from "./renderer-webgl.js";
import {
  DOCK, RUINS, VILLAGE, scatterBoulders, scatterPineForest, scatterWildflowers,
  terrainColourAt, terrainHeightAt, terrainSlopeAt,
} from "./world-terrain.js";

const PINE_TRUNK = [0.36, 0.24, 0.16];
const PINE_DARK = [0.13, 0.36, 0.24];
const PINE_LIGHT = [0.2, 0.48, 0.3];
const ROCK = [0.55, 0.54, 0.56];
const RUIN_STONE = [0.78, 0.74, 0.64];
const RUIN_MOSS = [0.45, 0.58, 0.42];
const TIMBER = [0.45, 0.32, 0.2];
const PLASTER = [0.94, 0.88, 0.76];

export function buildTerrainMesh(gl) {
  const builder = new MeshBuilder();
  const extent = 560;
  const cells = 150;
  const step = (extent * 2) / cells;
  const vertex = (x, z) => {
    const h = terrainHeightAt(x, z);
    return { p: [x, h, z], c: terrainColourAt(x, z, h, terrainSlopeAt(x, z)) };
  };
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const x = -extent + i * step;
      const z = -extent + j * step;
      const a = vertex(x, z);
      const b = vertex(x + step, z);
      const c = vertex(x + step, z + step);
      const d = vertex(x, z + step);
      builder.colouredTriangle(a, c, b);
      builder.colouredTriangle(a, d, c);
    }
  }
  return builder.upload(gl);
}

function addPineTree(builder, tree) {
  const s = tree.scale;
  builder.cylinder(tree.x, tree.h - 0.4, tree.z, 0.42 * s, 0.3 * s, 2.6 * s, PINE_TRUNK, 6, false);
  const greens = tree.hue > 0.5 ? PINE_LIGHT : PINE_DARK;
  builder.cone(tree.x, tree.h + 1.6 * s, tree.z, 2.5 * s, 4.6 * s, greens, 8, tree.lean * 6);
  builder.cone(tree.x, tree.h + 4.2 * s, tree.z, 1.85 * s, 3.9 * s, greens, 8, tree.lean * 9);
  builder.cone(tree.x, tree.h + 6.6 * s, tree.z, 1.2 * s, 3.1 * s, PINE_LIGHT, 7, tree.lean * 12);
}

function addBoulder(builder, rock) {
  const s = rock.scale;
  const top = [rock.x, rock.h + s * rock.squash * 1.5, rock.z];
  const ring = [];
  for (let i = 0; i < 7; i++) {
    const a = rock.spin + (i / 7) * Math.PI * 2;
    const wobble = 0.78 + 0.4 * Math.abs(Math.sin(i * 2.7 + rock.spin));
    ring.push([rock.x + Math.cos(a) * s * wobble, rock.h - s * 0.35, rock.z + Math.sin(a) * s * wobble]);
  }
  for (let i = 0; i < 7; i++) {
    builder.triangle(ring[i], ring[(i + 1) % 7], top, ROCK);
  }
}

const FLOWER_TINTS = [
  [0.98, 0.55, 0.62], [0.99, 0.85, 0.4], [0.72, 0.6, 0.98], [0.98, 0.97, 0.92],
];

function addWildflower(builder, flower) {
  const tint = FLOWER_TINTS[Math.floor(flower.tint * FLOWER_TINTS.length) % FLOWER_TINTS.length];
  builder.cone(flower.x, flower.h, flower.z, 0.55, 1.15, [0.3, 0.55, 0.3], 5);
  builder.octahedron(flower.x, flower.h + 1.35, flower.z, 0.42, tint, flower.tint * 3);
}

function addVillageHouse(builder, colliders, x, z, spin, roofColour) {
  const ground = terrainHeightAt(x, z);
  const w = 9, d = 7.5, wallH = 5.2;
  builder.box(x, ground + wallH / 2 - 0.4, z, w, wallH, d, PLASTER, spin);
  const cos = Math.cos(spin), sin = Math.sin(spin);
  const at = (lx, ly, lz) => [x + lx * cos - lz * sin, ground + ly, z + lx * sin + lz * cos];
  const ridge = wallH + 3.4;
  const eave = wallH - 0.2;
  builder.quad(at(-w / 2 - 0.8, eave, -d / 2 - 0.8), at(w / 2 + 0.8, eave, -d / 2 - 0.8),
    at(w / 2 + 0.8, ridge, 0), at(-w / 2 - 0.8, ridge, 0), roofColour);
  builder.quad(at(w / 2 + 0.8, eave, d / 2 + 0.8), at(-w / 2 - 0.8, eave, d / 2 + 0.8),
    at(-w / 2 - 0.8, ridge, 0), at(w / 2 + 0.8, ridge, 0), roofColour);
  builder.triangle(at(-w / 2, eave, -d / 2), at(-w / 2, eave, d / 2), at(-w / 2, ridge, 0), PLASTER);
  builder.triangle(at(w / 2, eave, d / 2), at(w / 2, eave, -d / 2), at(w / 2, ridge, 0), PLASTER);
  builder.box(...at(0, 1.9, d / 2 + 0.15), 1.9, 3.8, 0.3, TIMBER, spin);
  const lampGlow = [1, 0.82, 0.42];
  builder.box(...at(-2.7, 3.1, d / 2 + 0.15), 1.5, 1.5, 0.3, lampGlow, spin);
  builder.box(...at(2.7, 3.1, d / 2 + 0.15), 1.5, 1.5, 0.3, lampGlow, spin);
  builder.box(...at(2.9, ridge + 0.6, 0), 1.1, 3.2, 1.1, ROCK, spin);
  colliders.push({ x, z, radius: 6.4 });
}

function addHarbourDock(builder) {
  const startZ = DOCK.z - 26;
  const endZ = DOCK.z + 14;
  for (let z = startZ; z < endZ; z += 3.1) {
    builder.box(DOCK.x, 2.15, z, 6.4, 0.5, 2.8, TIMBER);
  }
  for (const side of [-2.8, 2.8]) {
    for (let z = startZ + 2; z < endZ; z += 9) {
      builder.cylinder(DOCK.x + side, -3.5, z, 0.42, 0.42, 6.2, [0.34, 0.25, 0.17], 6);
    }
  }
  builder.box(DOCK.x - 5.5, 3.1, endZ - 6, 2.2, 2.2, 2.2, [0.62, 0.47, 0.3], 0.4);
  builder.box(DOCK.x + 5.2, 2.9, endZ - 12, 1.8, 1.8, 1.8, [0.58, 0.44, 0.28], -0.3);
  builder.cylinder(DOCK.x + 5.4, 2.4, endZ - 3, 1.05, 0.85, 2.4, [0.5, 0.36, 0.22], 9);
}

function addRuinColumn(builder, colliders, x, z, height, broken) {
  const ground = terrainHeightAt(x, z);
  builder.box(x, ground + 0.7, z, 4.6, 1.4, 4.6, RUIN_STONE, 0.2);
  builder.cylinder(x, ground + 1.2, z, 1.65, 1.45, height, broken ? RUIN_MOSS : RUIN_STONE, 9);
  if (!broken) builder.box(x, ground + 1.2 + height + 0.55, z, 4.3, 1.1, 4.3, RUIN_STONE, 0.2);
  colliders.push({ x, z, radius: 2.6 });
}

function addSunkenRuins(builder, colliders) {
  const ringRadius = 30;
  const columns = 12;
  for (let i = 0; i < columns; i++) {
    const a = (i / columns) * Math.PI * 2;
    const x = RUINS.x + Math.cos(a) * ringRadius;
    const z = RUINS.z + Math.sin(a) * ringRadius;
    const broken = i % 3 === 1;
    addRuinColumn(builder, colliders, x, z, broken ? 5 + (i % 4) : 13.5, broken);
  }
  // Two standing arches and a fallen statue keep the ring readable from the sea.
  for (const a of [0.5, 2.6]) {
    const x1 = RUINS.x + Math.cos(a) * 17;
    const z1 = RUINS.z + Math.sin(a) * 17;
    const x2 = RUINS.x + Math.cos(a + 0.55) * 17;
    const z2 = RUINS.z + Math.sin(a + 0.55) * 17;
    addRuinColumn(builder, colliders, x1, z1, 11, false);
    addRuinColumn(builder, colliders, x2, z2, 11, false);
    const midX = (x1 + x2) / 2;
    const midZ = (z1 + z2) / 2;
    const ground = terrainHeightAt(midX, midZ);
    const spin = Math.atan2(z2 - z1, x2 - x1);
    builder.box(midX, ground + 13.4, midZ, Math.hypot(x2 - x1) + 4, 1.7, 3.6, RUIN_STONE, -spin);
  }
  const statueGround = terrainHeightAt(RUINS.x, RUINS.z);
  builder.cylinder(RUINS.x, statueGround, RUINS.z, 5.2, 6.2, 2.2, RUIN_STONE, 10);
  builder.cone(RUINS.x, statueGround + 2.2, RUINS.z, 3.1, 8.5, RUIN_MOSS, 8);
  builder.octahedron(RUINS.x, statueGround + 12.4, RUINS.z, 1.7, [0.55, 0.95, 0.95], 0.6);
  colliders.push({ x: RUINS.x, z: RUINS.z, radius: 6.5 });
}

const HOUSE_SPOTS = [
  [-52, 258, 0.25, [0.78, 0.32, 0.26]],
  [-26, 262, -0.18, [0.3, 0.45, 0.62]],
  [-58, 238, 0.7, [0.36, 0.55, 0.42]],
  [-18, 236, -0.5, [0.82, 0.55, 0.28]],
  [-42, 272, 0.05, [0.62, 0.34, 0.5]],
  [2, 256, -0.9, [0.78, 0.32, 0.26]],
];

export function buildSceneryMesh(gl) {
  const builder = new MeshBuilder();
  const colliders = [];
  for (const tree of scatterPineForest()) addPineTree(builder, tree);
  for (const rock of scatterBoulders()) addBoulder(builder, rock);
  for (const flower of scatterWildflowers()) addWildflower(builder, flower);
  for (const [x, z, spin, roof] of HOUSE_SPOTS) addVillageHouse(builder, colliders, x, z, spin, roof);
  addHarbourDock(builder);
  addSunkenRuins(builder, colliders);
  // A stone circle on the summit shoulder and a windswept arch on the cape give
  // the high trails their own landmarks between lighthouses.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const x = 6 + Math.cos(a) * 11;
    const z = -128 + Math.sin(a) * 11;
    const ground = terrainHeightAt(x, z);
    builder.box(x, ground + 2.6, z, 2.4, 5.6, 1.6, RUIN_STONE, a);
    colliders.push({ x, z, radius: 1.9 });
  }
  const archGround = terrainHeightAt(238, -150);
  builder.box(232, archGround + 5, -150, 3, 11, 3.4, ROCK, 0.3);
  builder.box(245, archGround + 5, -150, 3, 11, 3.4, ROCK, -0.2);
  builder.box(238.5, archGround + 11.4, -150, 17, 2.6, 3.8, ROCK, 0.05);
  return { mesh: builder.upload(gl), colliders };
}

export { VILLAGE };
