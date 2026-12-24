// The quest: five striped lighthouses, dark since the storm. The keeper lights
// each one by hand; a lit tower throws a rotating beam across the water and
// becomes a landmark that pulls the next leg of the journey into view.

import { MeshBuilder } from "./renderer-webgl.js";
import { LIGHTHOUSE_SITES, terrainHeightAt } from "./world-terrain.js";

export const LIGHTHOUSE_HEIGHT = 30;

export function createLighthouseQuest() {
  return LIGHTHOUSE_SITES.map((site) => ({
    ...site,
    ground: terrainHeightAt(site.x, site.z),
    lit: false,
    litAt: 0,
  }));
}

export function lampPosition(lighthouse) {
  return [lighthouse.x, lighthouse.ground + LIGHTHOUSE_HEIGHT + 2.4, lighthouse.z];
}

export function nextUnlitLighthouse(quest, fromX, fromZ) {
  let best = null;
  let bestDistance = Infinity;
  for (const lighthouse of quest) {
    if (lighthouse.lit) continue;
    const distance = Math.hypot(lighthouse.x - fromX, lighthouse.z - fromZ);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = lighthouse;
    }
  }
  return best;
}

export function litCount(quest) {
  return quest.filter((lighthouse) => lighthouse.lit).length;
}

function addLighthouseTower(builder, colliders, lighthouse) {
  const { x, z, ground } = lighthouse;
  const stone = [0.62, 0.6, 0.58];
  const red = [0.82, 0.24, 0.2];
  const white = [0.96, 0.94, 0.9];
  builder.cylinder(x, ground - 1.5, z, 7.4, 6.4, 3.4, stone, 12);
  const bands = 5;
  const bandHeight = LIGHTHOUSE_HEIGHT / bands;
  for (let i = 0; i < bands; i++) {
    const rBottom = 4.6 - i * 0.34;
    const rTop = 4.6 - (i + 1) * 0.34;
    builder.cylinder(x, ground + 1.6 + i * bandHeight, z, rBottom, rTop, bandHeight + 0.06,
      i % 2 === 0 ? red : white, 14, false);
  }
  const galleryY = ground + 1.6 + LIGHTHOUSE_HEIGHT;
  builder.cylinder(x, galleryY, z, 4.5, 4.5, 0.9, [0.25, 0.28, 0.34], 14);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    builder.box(x + Math.cos(a) * 4.25, galleryY + 1.7, z + Math.sin(a) * 4.25, 0.28, 1.7, 0.28, [0.25, 0.28, 0.34]);
  }
  builder.cylinder(x, galleryY + 0.9, z, 2.9, 2.9, 3.6, [0.32, 0.42, 0.5], 10, false);
  builder.cone(x, galleryY + 4.5, z, 3.9, 3.6, [0.16, 0.2, 0.28], 10);
  builder.box(x, ground + 3.6, z + 4.45, 2.2, 4.6, 0.5, [0.3, 0.2, 0.13]);
  builder.box(x, ground + 15, z + 3.85, 1.3, 1.9, 0.4, [1, 0.84, 0.45]);
  builder.box(x, ground + 23, z - 3.4, 1.3, 1.9, 0.4, [1, 0.84, 0.45]);
  colliders.push({ x, z, radius: 5.6 });
}

export function buildLighthouseMesh(gl, quest) {
  const builder = new MeshBuilder();
  const colliders = [];
  for (const lighthouse of quest) addLighthouseTower(builder, colliders, lighthouse);
  return { mesh: builder.upload(gl), colliders };
}

// Lamp crystals are rebuilt each frame so lit towers can pulse and unlit ones
// stay cold glass; five octahedrons cost nothing.
export function buildLampGlowMesh(gl, quest, elapsedSeconds) {
  const builder = new MeshBuilder();
  for (const lighthouse of quest) {
    const [x, y, z] = lampPosition(lighthouse);
    if (lighthouse.lit) {
      const pulse = 1 + 0.14 * Math.sin(elapsedSeconds * 2.6 + lighthouse.x);
      builder.octahedron(x, y, z, 2.15 * pulse, [1, 0.82, 0.38], elapsedSeconds * 0.7);
    } else {
      builder.octahedron(x, y, z, 1.7, [0.45, 0.6, 0.68], 0.4);
    }
  }
  return builder.upload(gl);
}

// One translucent cone of light per lit tower, sweeping slowly across the sea.
export function buildLightBeamMesh(gl, quest, elapsedSeconds) {
  const builder = new MeshBuilder();
  const beamLength = 175;
  const beamRadius = 13;
  for (const lighthouse of quest) {
    if (!lighthouse.lit) continue;
    const [x, y, z] = lampPosition(lighthouse);
    const heading = elapsedSeconds * 0.32 + lighthouse.x * 0.05;
    for (const flip of [0, Math.PI]) {
      const dirX = Math.sin(heading + flip);
      const dirZ = Math.cos(heading + flip);
      const endX = x + dirX * beamLength;
      const endZ = z + dirZ * beamLength;
      const endY = y - 13;
      const sideX = Math.cos(heading + flip);
      const sideZ = -Math.sin(heading + flip);
      const sides = 10;
      for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2;
        const a1 = ((i + 1) / sides) * Math.PI * 2;
        const ringPoint = (a) => [
          endX + sideX * Math.cos(a) * beamRadius,
          endY + Math.sin(a) * beamRadius * 0.62,
          endZ + sideZ * Math.cos(a) * beamRadius,
        ];
        builder.triangle([x, y, z], ringPoint(a0), ringPoint(a1), [1, 0.85, 0.45], 1.6);
      }
    }
  }
  return builder.upload(gl);
}
