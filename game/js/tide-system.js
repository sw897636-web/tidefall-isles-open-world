// The tide is the island's clockwork: every ninety seconds the sea falls far
// enough to walk the drowned ruins and the harbour mudflats, then returns and
// floats the boat over shelves that were dry land a minute earlier. Choosing
// when to cross is half the navigation.

export const TIDE_PERIOD_SECONDS = 96;
export const TIDE_AMPLITUDE = 2.5;

export function tideLevelAt(elapsedSeconds) {
  const phase = (elapsedSeconds / TIDE_PERIOD_SECONDS) * Math.PI * 2;
  return Math.sin(phase) * TIDE_AMPLITUDE;
}

export function tideIsFalling(elapsedSeconds) {
  const phase = (elapsedSeconds / TIDE_PERIOD_SECONDS) * Math.PI * 2;
  return Math.cos(phase) < 0;
}

export function tidePhaseName(elapsedSeconds) {
  const level = tideLevelAt(elapsedSeconds);
  const falling = tideIsFalling(elapsedSeconds);
  if (level < -1.9) return "Low tide — the ruins stand dry";
  if (level > 1.9) return "High tide — deep channels open";
  return falling ? "Tide falling — ruins emerging" : "Tide rising — hurry back";
}

// Seconds until the next low tide, for the quest panel's quiet countdown.
export function secondsToLowTide(elapsedSeconds) {
  const cycle = ((elapsedSeconds / TIDE_PERIOD_SECONDS) % 1 + 1) % 1;
  const lowAt = 0.75;
  const ahead = cycle <= lowAt ? lowAt - cycle : 1 - cycle + lowAt;
  return Math.round(ahead * TIDE_PERIOD_SECONDS);
}

export function isWalkableShore(groundHeight, tideLevel) {
  return groundHeight > tideLevel - 0.55;
}

export function isSailableDepth(groundHeight, tideLevel) {
  return tideLevel - groundHeight > 1.15;
}
