// The keeper's rowing boat: the vehicle that crosses the western channel and
// rides the tide into the ruin bay. It floats on the live tide level, pitches
// with the swell, grounds gently on the mud at low water, and rows with a
// satisfying surge when the keeper is aboard.

import { MeshBuilder } from "./renderer-webgl.js";
import { DOCK, terrainHeightAt } from "./world-terrain.js";
import { isSailableDepth } from "./tide-system.js";

export function createBoat() {
  return {
    x: DOCK.x + 7,
    z: DOCK.z + 8,
    y: 0,
    heading: Math.PI,
    speed: 0,
    aboard: false,
    oarPhase: 0,
  };
}

export function boatFloatHeight(boat, tideLevel, elapsedSeconds) {
  const ground = terrainHeightAt(boat.x, boat.z);
  const bob = Math.sin(elapsedSeconds * 1.35 + boat.x * 0.05) * 0.24
    + Math.cos(elapsedSeconds * 1.02 + boat.z * 0.04) * 0.18;
  return Math.max(ground + 0.55, tideLevel + 0.32 + bob);
}

export function updateBoatUnderway(boat, input, cameraYaw, deltaSeconds, tideLevel) {
  const topSpeed = input.sprint ? 34 : 23;
  const target = input.forward * topSpeed;
  boat.speed += (target - boat.speed) * Math.min(1, deltaSeconds * 0.85);
  boat.heading -= input.strafe * deltaSeconds * 0.85 * Math.sign(boat.speed || 1);
  if (Math.abs(input.forward) > 0.05 && Math.abs(boat.speed) > 2) {
    boat.oarPhase += deltaSeconds * (2.2 + Math.abs(boat.speed) * 0.16);
  }
  const nextX = boat.x + Math.sin(boat.heading) * boat.speed * deltaSeconds;
  const nextZ = boat.z + Math.cos(boat.heading) * boat.speed * deltaSeconds;
  const groundAhead = terrainHeightAt(nextX, nextZ);
  if (Math.hypot(nextX, nextZ) < 452 && (isSailableDepth(groundAhead, tideLevel) || groundAhead < tideLevel + 0.4)) {
    boat.x = nextX;
    boat.z = nextZ;
  } else {
    boat.speed *= 0.4;
  }
  return boat;
}

export function nearestShoreStep(boat, tideLevel) {
  for (let ring = 6; ring <= 22; ring += 4) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = boat.x + Math.sin(a) * ring;
      const z = boat.z + Math.cos(a) * ring;
      if (terrainHeightAt(x, z) > tideLevel - 0.4) return { x, z };
    }
  }
  return null;
}

export function buildBoatMesh(gl, boat, tideLevel, elapsedSeconds) {
  const builder = new MeshBuilder();
  const y = boatFloatHeight(boat, tideLevel, elapsedSeconds);
  boat.y = y;
  const { x, z, heading } = boat;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const pitch = Math.sin(elapsedSeconds * 1.2 + boat.oarPhase * 0.4) * 0.035
    + Math.min(0.09, Math.abs(boat.speed) * 0.0022);
  const lean = Math.sin(elapsedSeconds * 0.95 + boat.z * 0.03) * 0.045
    + (boat.aboard ? Math.sin(boat.oarPhase) * Math.min(0.06, Math.abs(boat.speed) * 0.002) : 0);
  const local = (lx, ly, lz) => [x + lx * cos + lz * sin, y + ly + lx * lean, z - lx * sin + lz * cos];
  const hull = [0.55, 0.36, 0.2];
  const hullTrim = [0.82, 0.26, 0.22];
  const deck = [0.72, 0.56, 0.36];

  // Tapered hull: wide amidships, rising to a pointed bow.
  const sections = [
    { at: -5.4, half: 1.55, rise: 1.5 },
    { at: -2.6, half: 2.35, rise: 0.55 },
    { at: 1.2, half: 2.5, rise: 0.45 },
    { at: 4.2, half: 1.8, rise: 0.95 },
    { at: 6.4, half: 0.18, rise: 2.1 },
  ];
  for (let i = 0; i + 1 < sections.length; i++) {
    const a = sections[i];
    const b = sections[i + 1];
    for (const side of [-1, 1]) {
      builder.quad(
        local(side * a.half, a.rise + pitch * a.at, a.at),
        local(side * b.half, b.rise + pitch * b.at, b.at),
        local(side * b.half * 0.55, -0.85 + pitch * b.at, b.at),
        local(side * a.half * 0.55, -0.85 + pitch * a.at, a.at),
        hull,
      );
      builder.quad(
        local(side * a.half, a.rise + 0.42 + pitch * a.at, a.at),
        local(side * b.half, b.rise + 0.42 + pitch * b.at, b.at),
        local(side * b.half, b.rise + pitch * b.at, b.at),
        local(side * a.half, a.rise + pitch * a.at, a.at),
        hullTrim,
      );
    }
    builder.quad(
      local(-a.half * 0.55, -0.85 + pitch * a.at, a.at),
      local(a.half * 0.55, -0.85 + pitch * a.at, a.at),
      local(b.half * 0.55, -0.85 + pitch * b.at, b.at),
      local(-b.half * 0.55, -0.85 + pitch * b.at, b.at),
      hull,
    );
    builder.quad(
      local(-a.half * 0.92, a.rise - 0.25 + pitch * a.at, a.at),
      local(a.half * 0.92, a.rise - 0.25 + pitch * a.at, a.at),
      local(b.half * 0.92, b.rise - 0.25 + pitch * b.at, b.at),
      local(-b.half * 0.92, b.rise - 0.25 + pitch * b.at, b.at),
      deck,
    );
  }
  builder.quad(
    local(-1.55, 1.92, -5.4), local(1.55, 1.92, -5.4),
    local(0.85, -0.85, -5.4), local(-0.85, -0.85, -5.4), hull);

  for (const benchAt of [-3.4, -0.4, 2.6]) {
    builder.box(...local(0, 0.95 + pitch * benchAt, benchAt), 3.9, 0.32, 1.05, deck, -heading);
  }
  builder.cylinder(...local(0, 0.6, 4.6), 0.22, 0.16, 6.4, [0.42, 0.3, 0.19], 7);
  const flagWave = Math.sin(elapsedSeconds * 3.4) * 0.35;
  builder.triangle(local(0, 6.9, 4.6), local(0, 5.5, 4.6), local(2.5 + flagWave, 6.25, 4.6), hullTrim);
  builder.box(...local(-1.1, 1.35, -4.4), 1.5, 1.1, 1.5, [0.62, 0.47, 0.3], -heading + 0.3);
  builder.cylinder(...local(1.25, 0.85, -4.5), 0.62, 0.52, 1.35, [0.5, 0.36, 0.22], 8);
  builder.octahedron(...local(0, 2.6, 6.15), 0.55, [1, 0.82, 0.38], elapsedSeconds * 1.4);

  const rowing = boat.aboard && Math.abs(boat.speed) > 1.5;
  for (const side of [-1, 1]) {
    const sweep = rowing ? Math.sin(boat.oarPhase) * 1.5 : 0.25;
    const grip = local(side * 1.9, 1.65, -0.4 + sweep * 0.4);
    const blade = local(side * 6.4, 0.15, -0.4 - sweep);
    builder.quad(
      [grip[0], grip[1] + 0.14, grip[2]], [grip[0], grip[1] - 0.14, grip[2]],
      [blade[0], blade[1] - 0.14, blade[2]], [blade[0], blade[1] + 0.14, blade[2]],
      [0.66, 0.5, 0.32],
    );
    builder.box(blade[0], blade[1], blade[2], 0.18, 1.15, 1.7, deck, -heading);
  }
  return builder.upload(gl);
}
