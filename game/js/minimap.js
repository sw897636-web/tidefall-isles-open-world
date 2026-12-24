// The hand-drawn chart in the corner: terrain painted from the same height
// function the keeper walks on, the gold route to the next dark lighthouse,
// lit towers burning amber, the boat at anchor and the keeper as a red arrow.
// It always matches the world because it is drawn from the world.

import { RUINS, TRAILS, VILLAGE, terrainHeightAt } from "./world-terrain.js";

const CHART_EXTENT = 470;

function chartColour(height, tideLevel) {
  if (height < tideLevel - 6) return "#1d5f7e";
  if (height < tideLevel - 1.2) return "#2e86a8";
  if (height < tideLevel + 0.4) return "#7fc4c9";
  if (height < 3) return "#eed9a0";
  if (height < 16) return "#7fb45e";
  if (height < 32) return "#4e8f4c";
  if (height < 47) return "#3c7350";
  return "#9aa0a2";
}

export function createMinimap(canvas) {
  const base = document.createElement("canvas");
  base.width = 188;
  base.height = 188;
  return { canvas, ctx: canvas.getContext("2d"), base, baseTideBand: null };
}

function paintChartBase(minimap, tideLevel) {
  const band = Math.round(tideLevel * 2);
  if (minimap.baseTideBand === band) return;
  minimap.baseTideBand = band;
  const ctx = minimap.base.getContext("2d");
  const size = minimap.base.width;
  const cell = 2;
  for (let py = 0; py < size; py += cell) {
    for (let px = 0; px < size; px += cell) {
      const x = (px / size) * CHART_EXTENT * 2 - CHART_EXTENT;
      const z = (py / size) * CHART_EXTENT * 2 - CHART_EXTENT;
      ctx.fillStyle = chartColour(terrainHeightAt(x, z), tideLevel);
      ctx.fillRect(px, py, cell, cell);
    }
  }
}

export function drawMinimap(minimap, state) {
  const { ctx, canvas } = minimap;
  const size = canvas.width;
  const toChart = (x, z) => [
    ((x + CHART_EXTENT) / (CHART_EXTENT * 2)) * size,
    ((z + CHART_EXTENT) / (CHART_EXTENT * 2)) * size,
  ];
  paintChartBase(minimap, state.tideLevel);
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(minimap.base, 0, 0, size, size);

  ctx.strokeStyle = "rgba(255, 244, 214, 0.5)";
  ctx.lineWidth = 1.6;
  for (const trail of TRAILS) {
    ctx.beginPath();
    trail.forEach(([x, z], i) => {
      const [px, py] = toChart(x, z);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  if (state.nextLighthouse) {
    const [x0, y0] = toChart(state.keeper.x, state.keeper.z);
    const [x1, y1] = toChart(state.nextLighthouse.x, state.nextLighthouse.z);
    ctx.strokeStyle = "#ffcf5c";
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -state.elapsedSeconds * 26;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const [villageX, villageY] = toChart(VILLAGE.x, VILLAGE.z);
  ctx.fillStyle = "#fff3cf";
  ctx.fillRect(villageX - 3, villageY - 3, 6, 6);
  const [ruinX, ruinY] = toChart(RUINS.x, RUINS.z);
  ctx.strokeStyle = "#bff3f0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ruinX, ruinY, 7, 0, Math.PI * 2);
  ctx.stroke();

  for (const shard of state.shards) {
    if (shard.collected) continue;
    const [px, py] = toChart(shard.x, shard.z);
    ctx.fillStyle = "#8ef2ff";
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
    ctx.restore();
  }

  for (const lighthouse of state.quest) {
    const [px, py] = toChart(lighthouse.x, lighthouse.z);
    const isNext = state.nextLighthouse && lighthouse.id === state.nextLighthouse.id;
    if (lighthouse.lit || isNext) {
      ctx.fillStyle = lighthouse.lit ? "rgba(255, 190, 70, 0.4)" : "rgba(255, 207, 92, 0.3)";
      ctx.beginPath();
      ctx.arc(px, py, 11 + Math.sin(state.elapsedSeconds * 3) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = lighthouse.lit ? "#ffb84d" : "#f4f1e8";
    ctx.strokeStyle = "#c93a30";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px, py - 8);
    ctx.lineTo(px + 5.5, py + 6);
    ctx.lineTo(px - 5.5, py + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const [boatX, boatY] = toChart(state.boat.x, state.boat.z);
  ctx.save();
  ctx.translate(boatX, boatY);
  ctx.rotate(Math.atan2(Math.sin(state.boat.heading), -Math.cos(state.boat.heading)) + Math.PI);
  ctx.fillStyle = "#8a5a33";
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(4, 5);
  ctx.lineTo(-4, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const [keeperX, keeperY] = toChart(state.keeper.x, state.keeper.z);
  ctx.save();
  ctx.translate(keeperX, keeperY);
  ctx.rotate(Math.atan2(Math.sin(state.keeper.heading), -Math.cos(state.keeper.heading)) + Math.PI);
  ctx.fillStyle = "#e23b2e";
  ctx.strokeStyle = "#fff3cf";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3.4);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#fff3cf";
  ctx.font = "bold 15px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("N", size / 2, 19);
  ctx.beginPath();
  ctx.moveTo(size / 2, 24);
  ctx.lineTo(size / 2 - 4.5, 33);
  ctx.lineTo(size / 2 + 4.5, 33);
  ctx.closePath();
  ctx.fill();
}
