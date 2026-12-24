// Third-person camera: it trails the keeper with a little weight, frames the
// distance ahead so landmarks pull the player forward, and never dips under
// the hillside it is flying over.

import { terrainHeightAt } from "./world-terrain.js";
import { lookAtMatrix, multiplyMat4, perspectiveMatrix } from "./renderer-webgl.js";

export function createCameraRig() {
  return {
    yaw: Math.PI * 0.92,
    pitch: 0.34,
    distance: 30,
    fov: 1.08,
    dip: 0,
    sideOffset: 0,
    eye: [0, 40, 300],
    target: [0, 12, 238],
  };
}

export function orbitCameraByDrag(rig, dxPixels, dyPixels) {
  rig.yaw -= dxPixels * 0.0052;
  rig.pitch = Math.max(0.04, Math.min(1.18, rig.pitch + dyPixels * 0.0042));
}

export function zoomCameraByWheel(rig, deltaY) {
  rig.distance = Math.max(13, Math.min(74, rig.distance * (deltaY > 0 ? 1.1 : 0.9)));
}

// Eases the eye toward its orbit position; the lag is what gives movement
// weight instead of a camera welded to the character's back.
export function updateCameraRig(rig, focus, deltaSeconds, snap = false) {
  const rightX = Math.cos(rig.yaw);
  const rightZ = -Math.sin(rig.yaw);
  const wantedTarget = [
    focus.x + rightX * rig.sideOffset,
    focus.y + 4.2 - rig.dip,
    focus.z + rightZ * rig.sideOffset,
  ];
  rig.dip = Math.max(0, rig.dip - deltaSeconds * 2.4);
  const pulledDistance = rig.distance * (1 + (rig.pullFactor ?? 0) * 0.2);
  const horizontal = Math.cos(rig.pitch) * pulledDistance;
  const wantedEye = [
    focus.x - Math.sin(rig.yaw) * horizontal,
    focus.y + 4.2 + Math.sin(rig.pitch) * pulledDistance,
    focus.z - Math.cos(rig.yaw) * horizontal,
  ];
  const groundAtEye = terrainHeightAt(wantedEye[0], wantedEye[2]) + 2.6;
  wantedEye[1] = Math.max(wantedEye[1], groundAtEye);
  const ease = snap ? 1 : 1 - Math.exp(-deltaSeconds * 5.2);
  for (let i = 0; i < 3; i++) {
    rig.eye[i] += (wantedEye[i] - rig.eye[i]) * ease;
    rig.target[i] += (wantedTarget[i] - rig.target[i]) * (snap ? 1 : 1 - Math.exp(-deltaSeconds * 8));
  }
  return rig;
}

export function cameraViewProjection(rig, aspect) {
  const projection = perspectiveMatrix(rig.fov, aspect, 0.5, 2400);
  const view = lookAtMatrix(rig.eye, rig.target);
  return { viewProjection: multiplyMat4(projection, view), projection, view };
}

// Where the sun sits on screen, for the sky shader's glow. Returns a point far
// off-screen when the sun is behind the camera.
export function sunScreenPosition(rig, sunDirection, aspect) {
  const forward = [
    rig.target[0] - rig.eye[0],
    rig.target[1] - rig.eye[1],
    rig.target[2] - rig.eye[2],
  ];
  const len = Math.hypot(...forward) || 1;
  const f = forward.map((v) => v / len);
  const right = [f[2], 0, -f[0]];
  const rightLen = Math.hypot(...right) || 1;
  const r = right.map((v) => v / rightLen);
  const up = [
    r[1] * f[2] - r[2] * f[1],
    r[2] * f[0] - r[0] * f[2],
    r[0] * f[1] - r[1] * f[0],
  ];
  const depth = sunDirection[0] * f[0] + sunDirection[1] * f[1] + sunDirection[2] * f[2];
  if (depth < 0.08) return [4, 4];
  const x = (sunDirection[0] * r[0] + sunDirection[1] * r[1] + sunDirection[2] * r[2]) / depth;
  const y = (sunDirection[0] * up[0] + sunDirection[1] * up[1] + sunDirection[2] * up[2]) / depth;
  const focal = 1 / Math.tan(1.08 / 2);
  return [0.5 + (x * focal) / aspect / 2, 0.5 + (y * focal) / 2];
}
