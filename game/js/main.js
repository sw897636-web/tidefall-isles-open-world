// Tidefall Isles — an open-world island in one static page. Hike the trails,
// row the channel, wait for the tide to bare the sunken ruins, and light all
// five lighthouses. This module wires the world together: input, the frame
// loop, interactions, route markers, gulls and the screenshot viewpoints the
// maker used (the ?shot= states are real game states, posed and rendered).

import {
  MeshBuilder, buildWaterMesh, createRenderer, drawMesh,
  drawSky, drawSparkParticles, drawWater, identityMatrix, resizeRenderer,
} from "./renderer-webgl.js";
import { STAR_SHARDS, terrainHeightAt } from "./world-terrain.js";
import { buildSceneryMesh, buildTerrainMesh } from "./scenery-builders.js";
import { tideLevelAt } from "./tide-system.js";
import {
  buildLampGlowMesh, buildLightBeamMesh, buildLighthouseMesh, createLighthouseQuest,
  lampPosition, litCount, nextUnlitLighthouse,
} from "./quest-lighthouses.js";
import { buildKeeperMesh, createKeeper, updateKeeperOnFoot } from "./player-controller.js";
import { buildBoatMesh, createBoat, nearestShoreStep, updateBoatUnderway } from "./boat-vehicle.js";
import {
  cameraViewProjection, createCameraRig, orbitCameraByDrag, sunScreenPosition,
  updateCameraRig, zoomCameraByWheel,
} from "./camera-rig.js";
import { createMinimap, drawMinimap } from "./minimap.js";
import { createHud, showToast, updateHud } from "./hud-ui.js";
import { DAY_LENGTH_SECONDS, paletteAtHour, sunDirectionAtHour } from "./day-cycle.js";
import { playBoatSplash, playLighthouseChime, playShardTick, startAmbientAudio } from "./ambient-audio.js";

const canvas = document.getElementById("gl");
const renderer = createRenderer(canvas);
const terrainMesh = buildTerrainMesh(renderer.gl);
const scenery = buildSceneryMesh(renderer.gl);
const quest = createLighthouseQuest();
const lighthouses = buildLighthouseMesh(renderer.gl, quest);
const colliders = [...scenery.colliders, ...lighthouses.colliders];
const waterMesh = buildWaterMesh(renderer.gl);
const keeper = createKeeper();
const boat = createBoat();
const rig = createCameraRig();
const minimap = createMinimap(document.getElementById("minimap"));
const hud = createHud();
const shards = STAR_SHARDS.map((shard) => ({ ...shard, collected: false }));

const state = {
  elapsedSeconds: 30,
  timeOfDay: 8.4,
  day: 1,
  tideLevel: 0,
  prompt: null,
  promptAction: null,
  allLit: false,
  shotMode: null,
};

const keys = new Set();
const touchInput = { forward: 0, strafe: 0, jump: false };
let dragging = null;

window.addEventListener("keydown", (event) => {
  startAmbientAudio();
  const key = event.key.toLowerCase();
  keys.add(key);
  if (key === "e") interact();
  if (key === "m") document.getElementById("minimap-wrap").classList.toggle("large");
  if (key === "r" && state.allLit) resetQuest();
  if ([" ", "arrowup", "arrowdown"].includes(key)) event.preventDefault();
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
canvas.addEventListener("pointerdown", (event) => {
  startAmbientAudio();
  dragging = { x: event.clientX, y: event.clientY, id: event.pointerId };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", (event) => {
  if (!dragging || dragging.id !== event.pointerId) return;
  orbitCameraByDrag(rig, event.clientX - dragging.x, event.clientY - dragging.y);
  dragging = { x: event.clientX, y: event.clientY, id: event.pointerId };
});
canvas.addEventListener("pointerup", () => { dragging = null; });
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  zoomCameraByWheel(rig, event.deltaY);
}, { passive: false });

const stick = document.getElementById("stick");
const stickKnob = document.getElementById("stick-knob");
let stickPointer = null;
stick.addEventListener("pointerdown", (event) => {
  stickPointer = event.pointerId;
  stick.setPointerCapture(event.pointerId);
});
stick.addEventListener("pointermove", (event) => {
  if (stickPointer !== event.pointerId) return;
  const rect = stick.getBoundingClientRect();
  const dx = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
  const dy = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
  touchInput.strafe = Math.max(-1, Math.min(1, dx));
  touchInput.forward = Math.max(-1, Math.min(1, -dy));
  stickKnob.style.transform = `translate(calc(-50% + ${dx * 34}px), calc(-50% + ${dy * 34}px))`;
});
const releaseStick = () => {
  stickPointer = null;
  touchInput.forward = 0;
  touchInput.strafe = 0;
  stickKnob.style.transform = "translate(-50%, -50%)";
};
stick.addEventListener("pointerup", releaseStick);
stick.addEventListener("pointercancel", releaseStick);
document.getElementById("touch-action").addEventListener("click", () => { startAmbientAudio(); interact(); });
document.getElementById("touch-jump").addEventListener("pointerdown", () => { touchInput.jump = true; });
document.getElementById("touch-jump").addEventListener("pointerup", () => { touchInput.jump = false; });

function readInput() {
  const forward = (keys.has("w") || keys.has("arrowup") ? 1 : 0)
    - (keys.has("s") || keys.has("arrowdown") ? 1 : 0) + touchInput.forward;
  const strafe = (keys.has("d") || keys.has("arrowright") ? 1 : 0)
    - (keys.has("a") || keys.has("arrowleft") ? 1 : 0) + touchInput.strafe;
  return {
    forward: Math.max(-1, Math.min(1, forward)),
    strafe: Math.max(-1, Math.min(1, strafe)),
    sprint: keys.has("shift"),
    jump: keys.has(" ") || touchInput.jump,
  };
}

function refreshPrompt() {
  state.prompt = null;
  state.promptAction = null;
  if (boat.aboard) {
    state.prompt = nearestShoreStep(boat, state.tideLevel) ? "Step ashore" : "Slip overboard and swim";
    state.promptAction = "disembark";
    return;
  }
  for (const lighthouse of quest) {
    if (!lighthouse.lit && Math.hypot(lighthouse.x - keeper.x, lighthouse.z - keeper.z) < 14) {
      state.prompt = `Light the ${lighthouse.name}`;
      state.promptAction = lighthouse;
      return;
    }
  }
  if (Math.hypot(boat.x - keeper.x, boat.z - keeper.z) < 12) {
    state.prompt = "Board the rowing boat";
    state.promptAction = "board";
  }
}

function interact() {
  refreshPrompt();
  const action = state.promptAction;
  if (!action) return;
  if (action === "board") {
    boat.aboard = true;
    boat.heading = keeper.heading;
    playBoatSplash();
    showToast(hud, "Aboard. W rows, A and D steer, Shift pulls hard.", state.elapsedSeconds);
  } else if (action === "disembark") {
    boat.aboard = false;
    boat.speed = 0;
    const shore = nearestShoreStep(boat, state.tideLevel);
    if (shore) {
      keeper.x = shore.x;
      keeper.z = shore.z;
      keeper.y = terrainHeightAt(shore.x, shore.z);
    } else {
      keeper.x = boat.x + 6;
      keeper.z = boat.z;
      keeper.y = state.tideLevel;
    }
    playBoatSplash();
  } else {
    action.lit = true;
    action.litAt = state.elapsedSeconds;
    playLighthouseChime();
    const lit = litCount(quest);
    if (lit >= 5) {
      state.allLit = true;
      showToast(hud, "The fifth light catches. The whole archipelago answers.", state.elapsedSeconds, 6);
    } else {
      showToast(hud, `${action.name} is lit — ${lit} of 5. Follow the gold route onward.`, state.elapsedSeconds);
    }
  }
  refreshPrompt();
}

function resetQuest() {
  for (const lighthouse of quest) lighthouse.lit = false;
  for (const shard of shards) shard.collected = false;
  state.allLit = false;
  showToast(hud, "A new night is coming. Light them all again, keeper.", state.elapsedSeconds);
}

function collectNearbyShards() {
  for (const shard of shards) {
    if (shard.collected) continue;
    const shardY = Math.max(terrainHeightAt(shard.x, shard.z), state.tideLevel) + 2.4;
    if (Math.hypot(shard.x - keeper.x, shard.z - keeper.z) < 5 && Math.abs(shardY - keeper.y) < 8) {
      shard.collected = true;
      playShardTick();
      const found = shards.filter((s) => s.collected).length;
      showToast(hud, `Star shard ${found} of 12 — it hums with old starlight.`, state.elapsedSeconds, 2.6);
    }
  }
}

// Floating gold diamonds mark the chosen route across hills and water alike,
// so the next objective is readable in the world, not only on the chart.
function buildRouteMarkerMesh(next) {
  const builder = new MeshBuilder();
  if (!next) return builder.upload(renderer.gl);
  const dx = next.x - keeper.x;
  const dz = next.z - keeper.z;
  const distance = Math.hypot(dx, dz);
  const steps = Math.min(11, Math.floor(distance / 17));
  for (let i = 1; i <= steps; i++) {
    const t = (i * 17) / distance;
    const x = keeper.x + dx * t;
    const z = keeper.z + dz * t;
    const ground = Math.max(terrainHeightAt(x, z), state.tideLevel);
    const bob = Math.sin(state.elapsedSeconds * 2.4 + i * 0.9) * 0.55;
    builder.octahedron(x, ground + 4.6 + bob, z, 0.68, [1, 0.78, 0.3], state.elapsedSeconds * 1.6 + i);
    builder.cylinder(x, ground + 0.4, z, 0.14, 0.14, 3.4, [1, 0.85, 0.45], 5, false);
  }
  return builder.upload(renderer.gl);
}

function buildShardMesh() {
  const builder = new MeshBuilder();
  for (const shard of shards) {
    if (shard.collected) continue;
    const y = Math.max(terrainHeightAt(shard.x, shard.z), state.tideLevel) + 2.4
      + Math.sin(state.elapsedSeconds * 2 + shard.x) * 0.4;
    builder.octahedron(shard.x, y, shard.z, 1.15, [0.45, 0.92, 1], state.elapsedSeconds * 2.2);
  }
  return builder.upload(renderer.gl);
}

// Gulls wheel over the harbour and the east cliff; two triangles each, but the
// sky feels inhabited.
function buildGullMesh() {
  const builder = new MeshBuilder();
  const flocks = [
    { cx: -60, cz: 270, radius: 55, height: 46, count: 7 },
    { cx: 250, cz: -70, radius: 70, height: 62, count: 6 },
    { cx: 198, cz: 205, radius: 48, height: 34, count: 5 },
  ];
  for (const flock of flocks) {
    for (let i = 0; i < flock.count; i++) {
      const a = state.elapsedSeconds * 0.14 + (i / flock.count) * Math.PI * 2;
      const x = flock.cx + Math.cos(a) * flock.radius;
      const z = flock.cz + Math.sin(a) * flock.radius;
      const y = flock.height + Math.sin(state.elapsedSeconds * 0.9 + i * 1.7) * 3.2;
      const heading = a + Math.PI / 2;
      const flap = Math.sin(state.elapsedSeconds * 7 + i * 2.1) * 0.85;
      const cos = Math.cos(heading);
      const sin = Math.sin(heading);
      const wing = (side) => [x + side * 2.6 * cos, y + flap, z - side * 2.6 * sin];
      const nose = [x + sin * 1.5, y, z + cos * 1.5];
      const tail = [x - sin * 1.3, y, z - cos * 1.3];
      builder.triangle(tail, wing(-1), nose, [0.97, 0.97, 0.95], 1.15);
      builder.triangle(tail, nose, wing(1), [0.92, 0.93, 0.94], 1.15);
    }
  }
  return builder.upload(renderer.gl);
}

function sparkPositions() {
  const positions = [];
  const sizes = [];
  for (const lighthouse of quest) {
    if (!lighthouse.lit) continue;
    const [x, y, z] = lampPosition(lighthouse);
    for (let i = 0; i < 26; i++) {
      const a = state.elapsedSeconds * 0.9 + i * 2.4;
      const r = 4 + (i % 5) * 1.7;
      positions.push(x + Math.cos(a) * r, y + Math.sin(state.elapsedSeconds * 1.7 + i) * 2.6, z + Math.sin(a) * r);
      sizes.push(2.6);
    }
  }
  if (boat.aboard && Math.abs(boat.speed) > 4) {
    for (let i = 0; i < 22; i++) {
      const back = 4 + i * 0.85;
      positions.push(
        boat.x - Math.sin(boat.heading) * back + Math.sin(i * 7.3) * (1 + i * 0.14),
        state.tideLevel + 0.55,
        boat.z - Math.cos(boat.heading) * back + Math.cos(i * 5.1) * (1 + i * 0.14),
      );
      sizes.push(3.4);
    }
  }
  return { positions, sizes };
}

// Screenshot viewpoints: ordinary game states with the keeper posed where a
// player would stand, used by the maker to photograph the real game.
function applyShotPreset(name) {
  const place = (x, z, yaw, pitch, distance, hour, tideAtSeconds, litIds, collectedShards) => {
    keeper.x = x;
    keeper.z = z;
    keeper.y = terrainHeightAt(x, z);
    keeper.heading = yaw;
    keeper.speed = 0;
    rig.yaw = yaw;
    rig.pitch = pitch;
    rig.distance = distance;
    state.timeOfDay = hour;
    state.elapsedSeconds = tideAtSeconds;
    for (const lighthouse of quest) lighthouse.lit = litIds.includes(lighthouse.id);
    shards.forEach((shard, i) => { shard.collected = i < collectedShards; });
    state.allLit = litIds.length >= 5;
    state.shotMode = name;
    updateCameraRig(rig, keeper, 0, true);
  };
  if (name === "cover") {
    place(6, 62, 0.2, 0.34, 47, 8.3, 42, ["harbor", "peak"], 2);
    rig.sideOffset = -8.5;
    boat.x = -4;
    boat.z = 302;
    boat.heading = 3.0;
  } else if (name === "ruins") {
    place(170, 242, Math.PI + 0.38, 0.24, 41, 10.3, 68, ["harbor", "peak"], 5);
    keeper.heading = Math.PI + 0.38;
  } else if (name === "boat") {
    place(-238, 64, -1.8, 0.17, 35, 11.1, 17, ["harbor", "peak"], 4);
    boat.x = -238;
    boat.z = 64;
    boat.heading = -1.8;
    boat.aboard = true;
    boat.speed = 17;
    boat.oarPhase = 2.2;
    keeper.y = tideLevelAt(state.elapsedSeconds) + 1.6;
  } else if (name === "dusk") {
    place(98, -34, -2.02, 0.26, 47, 18.55, 55, ["harbor", "peak", "eastcliff", "northcape"], 8);
    keeper.heading = -2.0;
  }
}

const shotName = new URLSearchParams(window.location.search).get("shot");
if (shotName) applyShotPreset(shotName);

let lastTimestamp = performance.now();
function frame(timestamp) {
  const deltaSeconds = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (!state.shotMode) {
    state.elapsedSeconds += deltaSeconds;
    state.timeOfDay += (deltaSeconds / DAY_LENGTH_SECONDS) * 24;
    if (state.timeOfDay >= 24) {
      state.timeOfDay -= 24;
      state.day += 1;
    }
  } else {
    state.elapsedSeconds += deltaSeconds * 0.12;
  }
  state.tideLevel = tideLevelAt(state.elapsedSeconds);

  const input = state.shotMode ? { forward: 0, strafe: 0, sprint: false, jump: false } : readInput();
  if (boat.aboard) {
    if (!state.shotMode) updateBoatUnderway(boat, input, rig.yaw, deltaSeconds, state.tideLevel);
    keeper.x = boat.x - Math.sin(boat.heading) * 0.4;
    keeper.z = boat.z - Math.cos(boat.heading) * 0.4;
    keeper.y = boat.y + 1.15;
    keeper.heading = boat.heading;
    keeper.speed = Math.abs(boat.speed);
    keeper.stridePhase += deltaSeconds * (Math.abs(boat.speed) > 1.5 ? 3.4 : 0.6);
  } else if (!state.shotMode) {
    updateKeeperOnFoot(keeper, input, rig.yaw, deltaSeconds, state.tideLevel, colliders);
  }
  if (!state.shotMode) collectNearbyShards();
  if (keeper.landingDip) {
    rig.dip = keeper.landingDip;
    keeper.landingDip = 0;
  }
  const speedFeel = Math.min(1, keeper.speed / 30);
  rig.fov += (1.08 + speedFeel * 0.1 - rig.fov) * Math.min(1, deltaSeconds * 3.2);
  rig.pullFactor = (rig.pullFactor ?? 0) + (speedFeel - (rig.pullFactor ?? 0)) * Math.min(1, deltaSeconds * 2.4);
  if (!state.tideHintShown && state.tideLevel < -1.9 && !state.shotMode) {
    state.tideHintShown = true;
    showToast(hud, "Something glints where the sea withdrew — search the ruin ring at low tide.", state.elapsedSeconds, 5);
  }
  refreshPrompt();
  updateCameraRig(rig, keeper, deltaSeconds, Boolean(state.shotMode));

  const aspect = resizeRenderer(renderer);
  const palette = paletteAtHour(state.timeOfDay);
  const sunDirection = sunDirectionAtHour(state.timeOfDay);
  const { viewProjection } = cameraViewProjection(rig, aspect);
  const identity = identityMatrix();
  const drawOptions = { fogColour: palette.fog, tint: palette.tint };

  drawSky(renderer, palette, sunScreenPosition(rig, sunDirection, aspect));
  drawMesh(renderer, terrainMesh, viewProjection, identity, drawOptions);
  drawMesh(renderer, scenery.mesh, viewProjection, identity, drawOptions);
  drawMesh(renderer, lighthouses.mesh, viewProjection, identity, drawOptions);

  const next = nextUnlitLighthouse(quest, keeper.x, keeper.z);
  const dynamicMeshes = [
    buildRouteMarkerMesh(next),
    buildShardMesh(),
    buildGullMesh(),
    buildLampGlowMesh(renderer.gl, quest, state.elapsedSeconds),
  ];
  for (const mesh of dynamicMeshes) {
    drawMesh(renderer, mesh, viewProjection, identity, drawOptions);
    renderer.gl.deleteBuffer(mesh.buffer);
  }

  const boatMesh = buildBoatMesh(renderer.gl, boat, state.tideLevel, state.elapsedSeconds);
  drawMesh(renderer, boatMesh, viewProjection, identity, drawOptions);
  renderer.gl.deleteBuffer(boatMesh.buffer);
  const keeperMesh = buildKeeperMesh(renderer.gl, keeper, state.elapsedSeconds);
  drawMesh(renderer, keeperMesh, viewProjection, identity, drawOptions);
  renderer.gl.deleteBuffer(keeperMesh.buffer);

  drawWater(renderer, waterMesh, viewProjection, palette, state.elapsedSeconds, state.tideLevel);

  const beamMesh = buildLightBeamMesh(renderer.gl, quest, state.elapsedSeconds);
  if (beamMesh.count > 0) {
    drawMesh(renderer, beamMesh, viewProjection, identity, {
      ...drawOptions, alpha: palette.stars > 0.05 ? 0.13 : 0.032, additive: true,
    });
  }
  renderer.gl.deleteBuffer(beamMesh.buffer);

  const sparks = sparkPositions();
  if (sparks.sizes.length > 0) {
    drawSparkParticles(renderer, sparks.positions, sparks.sizes, viewProjection, [1, 0.82, 0.45], 0.85);
  }

  drawMinimap(minimap, {
    keeper, boat, quest, shards, nextLighthouse: next,
    tideLevel: state.tideLevel, elapsedSeconds: state.elapsedSeconds,
  });
  updateHud(hud, {
    quest, keeper, nextLighthouse: next, tideLevel: state.tideLevel,
    elapsedSeconds: state.elapsedSeconds, timeOfDay: state.timeOfDay, day: state.day,
    lit: litCount(quest), shardsCollected: shards.filter((s) => s.collected).length,
    lowTideShards: shards.filter((s) => !s.collected && terrainHeightAt(s.x, s.z) < 0.6).length,
    prompt: state.prompt, allLit: state.allLit, cameraYaw: rig.yaw,
  });

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
