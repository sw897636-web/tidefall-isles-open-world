// The day turns over the archipelago: dawn gold, noon blue, a long amber
// evening when the lit beams start to matter, then a starry night where the
// five towers are the brightest things on the water.

const KEYFRAMES = [
  { hour: 0, skyTop: [0.05, 0.09, 0.2], skyHorizon: [0.14, 0.2, 0.34], fog: [0.13, 0.2, 0.32], sun: [0.4, 0.45, 0.6], waterDeep: [0.04, 0.16, 0.28], waterShallow: [0.1, 0.3, 0.42], tint: [0.42, 0.48, 0.62], stars: 1 },
  { hour: 5.2, skyTop: [0.1, 0.16, 0.34], skyHorizon: [0.45, 0.36, 0.42], fog: [0.34, 0.34, 0.44], sun: [0.9, 0.5, 0.35], waterDeep: [0.07, 0.22, 0.36], waterShallow: [0.18, 0.4, 0.5], tint: [0.62, 0.6, 0.68], stars: 0.45 },
  { hour: 7.2, skyTop: [0.32, 0.55, 0.84], skyHorizon: [0.98, 0.78, 0.55], fog: [0.78, 0.8, 0.82], sun: [1, 0.72, 0.42], waterDeep: [0.08, 0.36, 0.52], waterShallow: [0.24, 0.62, 0.66], tint: [1.04, 0.98, 0.9], stars: 0 },
  { hour: 10, skyTop: [0.24, 0.52, 0.88], skyHorizon: [0.74, 0.88, 0.96], fog: [0.74, 0.85, 0.92], sun: [1, 0.92, 0.72], waterDeep: [0.07, 0.38, 0.58], waterShallow: [0.22, 0.68, 0.72], tint: [1.06, 1.04, 1], stars: 0 },
  { hour: 15.5, skyTop: [0.27, 0.53, 0.86], skyHorizon: [0.8, 0.88, 0.93], fog: [0.76, 0.85, 0.9], sun: [1, 0.88, 0.66], waterDeep: [0.08, 0.37, 0.56], waterShallow: [0.24, 0.66, 0.7], tint: [1.05, 1.01, 0.95], stars: 0 },
  { hour: 18.4, skyTop: [0.3, 0.34, 0.66], skyHorizon: [0.99, 0.58, 0.34], fog: [0.82, 0.62, 0.55], sun: [1, 0.55, 0.3], waterDeep: [0.1, 0.3, 0.5], waterShallow: [0.34, 0.55, 0.6], tint: [1.08, 0.88, 0.76], stars: 0.12 },
  { hour: 19.8, skyTop: [0.12, 0.16, 0.38], skyHorizon: [0.62, 0.36, 0.4], fog: [0.4, 0.34, 0.46], sun: [0.85, 0.42, 0.3], waterDeep: [0.06, 0.2, 0.38], waterShallow: [0.16, 0.36, 0.5], tint: [0.66, 0.6, 0.7], stars: 0.7 },
  { hour: 21.5, skyTop: [0.05, 0.09, 0.2], skyHorizon: [0.14, 0.2, 0.34], fog: [0.13, 0.2, 0.32], sun: [0.4, 0.45, 0.6], waterDeep: [0.04, 0.16, 0.28], waterShallow: [0.1, 0.3, 0.42], tint: [0.42, 0.48, 0.62], stars: 1 },
  { hour: 24, skyTop: [0.05, 0.09, 0.2], skyHorizon: [0.14, 0.2, 0.34], fog: [0.13, 0.2, 0.32], sun: [0.4, 0.45, 0.6], waterDeep: [0.04, 0.16, 0.28], waterShallow: [0.1, 0.3, 0.42], tint: [0.42, 0.48, 0.62], stars: 1 },
];

function mixColour(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function paletteAtHour(hour) {
  const wrapped = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i + 1 < KEYFRAMES.length && KEYFRAMES[i + 1].hour < wrapped) i++;
  const a = KEYFRAMES[i];
  const b = KEYFRAMES[Math.min(i + 1, KEYFRAMES.length - 1)];
  const span = Math.max(0.001, b.hour - a.hour);
  const t = Math.max(0, Math.min(1, (wrapped - a.hour) / span));
  return {
    skyTop: mixColour(a.skyTop, b.skyTop, t),
    skyHorizon: mixColour(a.skyHorizon, b.skyHorizon, t),
    fog: mixColour(a.fog, b.fog, t),
    sun: mixColour(a.sun, b.sun, t),
    waterDeep: mixColour(a.waterDeep, b.waterDeep, t),
    waterShallow: mixColour(a.waterShallow, b.waterShallow, t),
    tint: mixColour(a.tint, b.tint, t),
    stars: a.stars + (b.stars - a.stars) * t,
  };
}

export function sunDirectionAtHour(hour) {
  const angle = ((hour - 6) / 12) * Math.PI;
  const direction = [Math.cos(angle), Math.sin(angle) * 0.92 + 0.04, -0.38];
  const len = Math.hypot(...direction) || 1;
  return direction.map((v) => v / len);
}

export const DAY_LENGTH_SECONDS = 540;
