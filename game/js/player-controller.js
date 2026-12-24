// The lighthouse keeper: a red-cloaked walker with weight in the stride, a
// jump for the boulders, a slow swim when the tide catches them, and a lantern
// that swings as they run. Movement is camera-relative, as open-world players
// expect, and steep faces push back instead of being climbed by accident.

import { MeshBuilder } from "./renderer-webgl.js";
import { START, terrainHeightAt, terrainSlopeAt } from "./world-terrain.js";

export function createKeeper() {
  return {
    x: START.x,
    z: START.z,
    y: terrainHeightAt(START.x, START.z),
    heading: START.heading,
    speed: 0,
    verticalVelocity: 0,
    grounded: true,
    stridePhase: 0,
    swimming: false,
    stamina: 1,
  };
}

// input: { forward, strafe, sprint, jump } each -1..1 or boolean.
// Returns the ground height under the keeper after the move.
export function updateKeeperOnFoot(keeper, input, cameraYaw, deltaSeconds, tideLevel, colliders) {
  const groundHere = terrainHeightAt(keeper.x, keeper.z);
  keeper.swimming = groundHere < tideLevel - 1.5 && keeper.y <= tideLevel + 0.4;
  const wantsSprint = input.sprint && keeper.stamina > 0.04 && !keeper.swimming;
  keeper.stamina = Math.max(0, Math.min(1,
    keeper.stamina + (wantsSprint && input.forward !== 0 ? -deltaSeconds * 0.22 : deltaSeconds * 0.3)));
  const topSpeed = keeper.swimming ? 7.5 : wantsSprint ? 27 : 16.5;
  const moveX = Math.sin(cameraYaw) * input.forward + Math.cos(cameraYaw) * input.strafe;
  const moveZ = Math.cos(cameraYaw) * input.forward - Math.sin(cameraYaw) * input.strafe;
  const moveLength = Math.hypot(moveX, moveZ);
  const targetSpeed = moveLength > 0.05 ? topSpeed * Math.min(1, moveLength) : 0;
  const acceleration = keeper.swimming ? 2.2 : 5.2;
  keeper.speed += (targetSpeed - keeper.speed) * Math.min(1, deltaSeconds * acceleration);
  if (moveLength > 0.05) {
    const wantedHeading = Math.atan2(moveX, moveZ);
    let turn = wantedHeading - keeper.heading;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    keeper.heading += turn * Math.min(1, deltaSeconds * 9);
    const stepX = (moveX / moveLength) * keeper.speed * deltaSeconds;
    const stepZ = (moveZ / moveLength) * keeper.speed * deltaSeconds;
    tryStepKeeper(keeper, stepX, stepZ, tideLevel, colliders);
  }
  keeper.stridePhase += deltaSeconds * keeper.speed * 0.62;

  const ground = terrainHeightAt(keeper.x, keeper.z);
  const floorY = Math.max(ground, keeper.swimming ? tideLevel - 0.7 : ground);
  if (input.jump && keeper.grounded && !keeper.swimming) {
    keeper.verticalVelocity = 13.5;
    keeper.grounded = false;
  }
  if (!keeper.grounded) {
    keeper.verticalVelocity -= 34 * deltaSeconds;
    keeper.y += keeper.verticalVelocity * deltaSeconds;
    if (keeper.y <= floorY) {
      keeper.y = floorY;
      keeper.landingDip = Math.min(0.85, Math.abs(keeper.verticalVelocity) * 0.045);
      keeper.verticalVelocity = 0;
      keeper.grounded = true;
    }
  } else {
    const bob = keeper.swimming ? Math.sin(keeper.stridePhase * 0.7) * 0.22 : 0;
    keeper.y += (floorY + bob - keeper.y) * Math.min(1, deltaSeconds * 14);
  }
  return ground;
}

function tryStepKeeper(keeper, stepX, stepZ, tideLevel, colliders) {
  const attempts = [[stepX, stepZ], [stepX, 0], [0, stepZ]];
  for (const [dx, dz] of attempts) {
    const nextX = keeper.x + dx;
    const nextZ = keeper.z + dz;
    if (Math.hypot(nextX, nextZ) > 452) continue;
    const ground = terrainHeightAt(nextX, nextZ);
    const climb = ground - keeper.y;
    if (climb > 2.6 && terrainSlopeAt(nextX, nextZ) > 0.95 && keeper.grounded) continue;
    if (colliders.some((c) => Math.hypot(nextX - c.x, nextZ - c.z) < c.radius)) continue;
    keeper.x = nextX;
    keeper.z = nextZ;
    return;
  }
  keeper.speed *= 0.55;
}

// The keeper is rebuilt every frame from a dozen boxes and cones so cloak,
// scarf, arms, legs and lantern can swing with the stride. Red cloak and a
// cream hat read clearly against green hills and blue water at any distance.
export function buildKeeperMesh(gl, keeper, elapsedSeconds) {
  const builder = new MeshBuilder();
  const { x, y, z, heading } = keeper;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const local = (lx, ly, lz) => [x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos];
  const swing = Math.sin(keeper.stridePhase) * Math.min(1, keeper.speed / 14);
  const swimTilt = keeper.swimming ? 0.5 : 0;
  const cloak = [0.8, 0.22, 0.2];
  const cloakDark = [0.62, 0.16, 0.16];
  const cream = [0.96, 0.9, 0.76];
  const skin = [0.94, 0.72, 0.55];
  const trousers = [0.24, 0.3, 0.44];

  for (const side of [-1, 1]) {
    const legSwing = swing * side * (keeper.swimming ? 0.5 : 1);
    const hip = local(side * 0.42, 2.15, 0);
    const foot = local(side * 0.46, 0.25, legSwing * 1.15);
    builder.quad(
      [hip[0] - 0.3, hip[1], hip[2]], [hip[0] + 0.3, hip[1], hip[2]],
      [foot[0] + 0.3, foot[1], foot[2]], [foot[0] - 0.3, foot[1], foot[2]], trousers);
    builder.box(foot[0], foot[1] - 0.05, foot[2], 0.62, 0.42, 1.05, [0.3, 0.2, 0.14], -heading);
  }

  const shoulderY = 4.55 - swimTilt * 0.6;
  builder.cylinder(x, y + 1.95, z, 1.28, 0.82, 2.75, cloak, 9, false);
  builder.cone(x - sin * (0.5 + swing * 0.22), y + 1.55, z - cos * (0.5 + swing * 0.22),
    1.32, 3.1, cloakDark, 8);
  builder.box(...local(0, 3.55, -0.92), 1.25, 1.7, 0.75, [0.55, 0.42, 0.26], -heading);
  builder.box(...local(0, shoulderY - 0.15, 0.62), 1.5, 0.62, 0.5, [0.98, 0.78, 0.34], -heading);

  for (const side of [-1, 1]) {
    const armSwing = -swing * side;
    const shoulder = local(side * 0.98, shoulderY, 0);
    const hand = local(side * 1.3, shoulderY - 1.95, armSwing * 0.95 + (keeper.swimming ? 0.7 : 0));
    builder.quad(
      [shoulder[0] - 0.26, shoulder[1], shoulder[2]], [shoulder[0] + 0.26, shoulder[1], shoulder[2]],
      [hand[0] + 0.26, hand[1], hand[2]], [hand[0] - 0.26, hand[1], hand[2]], cloak);
    builder.box(hand[0], hand[1] - 0.22, hand[2], 0.5, 0.55, 0.5, skin, -heading);
    if (side === 1) {
      const lanternSwing = Math.sin(elapsedSeconds * 2.2 + keeper.stridePhase * 0.5) * 0.3;
      const lamp = [hand[0] + lanternSwing * cos, hand[1] - 1.05, hand[2] - lanternSwing * sin];
      builder.box(lamp[0], lamp[1] + 0.42, lamp[2], 0.72, 0.24, 0.72, [0.22, 0.24, 0.3], -heading);
      builder.box(lamp[0], lamp[1], lamp[2], 0.58, 0.72, 0.58, [1, 0.8, 0.36], -heading);
      builder.box(lamp[0], lamp[1] - 0.46, lamp[2], 0.72, 0.2, 0.72, [0.22, 0.24, 0.3], -heading);
    }
  }

  const headY = y + shoulderY + 0.95;
  builder.cylinder(x, headY - 0.62, z, 0.66, 0.6, 1.24, skin, 9);
  builder.cylinder(x, headY + 0.42, z, 1.18, 1.24, 0.24, cream, 11);
  builder.cone(x, headY + 0.58, z, 0.78, 1.25, [0.85, 0.3, 0.24], 9);
  builder.octahedron(x, headY + 1.95, z, 0.3, [0.98, 0.82, 0.36], elapsedSeconds);
  return builder.upload(gl);
}
