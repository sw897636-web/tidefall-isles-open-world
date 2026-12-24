// Everything written over the world: compass ribbon, quest log with live
// distances, tide meter, counters, the context prompt and the toast that
// celebrates each lighthouse as it catches light.

import { secondsToLowTide, tidePhaseName } from "./tide-system.js";

const COMPASS_POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

export function createHud() {
  const strip = document.getElementById("compass-strip");
  let stripHtml = "";
  for (let repeat = 0; repeat < 3; repeat++) {
    for (const point of COMPASS_POINTS) {
      const cardinal = point.length === 1;
      stripHtml += `<span class="${cardinal ? "cardinal" : ""}">${point}</span>`;
    }
  }
  strip.innerHTML = stripHtml;
  return {
    strip,
    questList: document.getElementById("quest-list"),
    questText: document.getElementById("quest-text"),
    tideLabel: document.getElementById("tide-label"),
    tideFill: document.getElementById("tide-fill"),
    litCount: document.getElementById("lit-count"),
    shardCount: document.getElementById("shard-count"),
    clock: document.getElementById("clock"),
    dayLabel: document.getElementById("day-label"),
    prompt: document.getElementById("prompt"),
    toast: document.getElementById("toast"),
    banner: document.getElementById("banner"),
    toastUntil: 0,
    lastQuestHtml: "",
  };
}

export function showToast(hud, message, nowSeconds, seconds = 3.6) {
  hud.toast.textContent = message;
  hud.toast.hidden = false;
  hud.toastUntil = nowSeconds + seconds;
}

export function updateHud(hud, state) {
  const headingDegrees = ((Math.atan2(Math.sin(state.cameraYaw), -Math.cos(state.cameraYaw)) * 180) / Math.PI + 360) % 360;
  const pointWidth = 46;
  const compassCentre = hud.strip.parentElement.clientWidth / 2;
  const stripOffset = -(headingDegrees / 45) * pointWidth - COMPASS_POINTS.length * pointWidth + compassCentre - pointWidth / 2;
  hud.strip.style.transform = `translateX(${stripOffset}px)`;

  const rows = state.quest.map((lighthouse) => {
    const distance = Math.round(Math.hypot(lighthouse.x - state.keeper.x, lighthouse.z - state.keeper.z));
    const cls = lighthouse.lit ? "done" : state.nextLighthouse?.id === lighthouse.id ? "next" : "";
    const note = lighthouse.lit ? "lit" : `${distance} m`;
    return `<li class="${cls}"><span class="dot"></span>${lighthouse.name}<span class="dist">${note}</span></li>`;
  }).join("");
  if (rows !== hud.lastQuestHtml) {
    hud.questList.innerHTML = rows;
    hud.lastQuestHtml = rows;
  }

  if (state.nextLighthouse) {
    const distance = Math.round(Math.hypot(
      state.nextLighthouse.x - state.keeper.x, state.nextLighthouse.z - state.keeper.z));
    hud.questText.textContent =
      `${state.nextLighthouse.name} — ${state.nextLighthouse.blurb.toLowerCase()}, ${distance} m by the gold route.`;
  } else {
    hud.questText.textContent = "Every tower burns. The channel is safe, and the shards are still out there.";
  }

  const tideFraction = (state.tideLevel + 2.5) / 5;
  hud.tideFill.style.width = `${Math.round(tideFraction * 100)}%`;
  const shardNote = state.lowTideShards > 0 ? ` · ${state.lowTideShards} shards need low tide` : "";
  hud.tideLabel.textContent = `${tidePhaseName(state.elapsedSeconds)} · low in ${secondsToLowTide(state.elapsedSeconds)}s${shardNote}`;
  hud.litCount.textContent = `${state.lit} / 5`;
  hud.shardCount.textContent = `${state.shardsCollected} / 12`;
  const hours = Math.floor(state.timeOfDay);
  const minutes = Math.floor((state.timeOfDay - hours) * 60);
  hud.clock.textContent = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  hud.dayLabel.textContent = `day ${state.day}`;

  if (state.prompt) {
    hud.prompt.innerHTML = `<kbd>E</kbd>${state.prompt}`;
    hud.prompt.hidden = false;
  } else {
    hud.prompt.hidden = true;
  }
  if (!hud.toast.hidden && state.elapsedSeconds > hud.toastUntil) hud.toast.hidden = true;
  hud.banner.hidden = !state.allLit;
}
