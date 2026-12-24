// The archipelago itself: analytic terrain height, the five lighthouse sites, the
// walking trails between them, and where every tree, rock, house and ruin stands.
// Everything is placed from a fixed seed so the island is the same on every visit,
// and the minimap chart can be drawn from the same height function the player walks on.

export const WORLD_RADIUS = 470;
export const SEA_FLOOR = -16;

function gauss(x, z, cx, cz, sigma) {
  const dx = x - cx;
  const dz = z - cz;
  return Math.exp(-(dx * dx + dz * dz) / (2 * sigma * sigma));
}

// Height of the land at a point. The main island carries a central peak, an east
// cliff and a north cape; a carved channel separates the western ruin islet so the
// last lighthouse genuinely needs the boat, and a drowned shelf in the south-east
// bay holds the sunken ruins the tide uncovers.
export function terrainHeightAt(x, z) {
  let h = -18;
  h += 48 * gauss(x, z, 20, 0, 185);
  h += 34 * gauss(x, z, 40, -70, 90);
  h += 30 * gauss(x, z, 255, -80, 95);
  h += 26 * gauss(x, z, -55, -270, 105);
  h += 20 * gauss(x, z, -190, 150, 110);
  h += 24 * gauss(x, z, -330, 35, 78);
  h += 9 * gauss(x, z, 150, 120, 120);
  const channelX = (x + 228) / 52;
  const channelZ = (z - 45) / 175;
  h -= 27 * Math.exp(-channelX * channelX - channelZ * channelZ);
  h -= 6.4 * gauss(x, z, 198, 205, 82);
  h += 1.7 * Math.sin(x * 0.021 + z * 0.013) * Math.cos(z * 0.017 - x * 0.009);
  h += 0.8 * Math.sin(x * 0.055) * Math.sin(z * 0.047);
  const rim = Math.hypot(x, z);
  if (rim > 430) h -= (rim - 430) * 0.35;
  return Math.max(h, SEA_FLOOR);
}

export function terrainSlopeAt(x, z) {
  const e = 2.5;
  const dx = terrainHeightAt(x + e, z) - terrainHeightAt(x - e, z);
  const dz = terrainHeightAt(x, z + e) - terrainHeightAt(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

export const LIGHTHOUSE_SITES = [
  { id: "harbor", name: "Harbor Light", x: -98, z: 232, blurb: "Above the fishing village" },
  { id: "peak", name: "Summit Light", x: 52, z: -92, blurb: "On the island's high shoulder" },
  { id: "eastcliff", name: "Eastcliff Light", x: 272, z: -88, blurb: "Where the gulls nest" },
  { id: "northcape", name: "Northcape Light", x: -62, z: -292, blurb: "At the cold end of the trail" },
  { id: "westruin", name: "West Ruin Light", x: -332, z: 30, blurb: "Across the channel, by boat" },
];

export const VILLAGE = { x: -38, z: 248 };
export const DOCK = { x: -16, z: 286, heading: Math.PI };
export const RUINS = { x: 198, z: 205 };
export const START = { x: -34, z: 238, heading: Math.PI * 0.92 };

// Walking trails worn into the grass. The terrain colours vertices near these
// lines as packed earth, and gold waymarkers follow the leg to the next light.
export const TRAILS = [
  [[-34, 238], [-70, 236], [-98, 232]],
  [[-34, 238], [-6, 196], [8, 140], [22, 78], [34, 10], [44, -48], [52, -92]],
  [[34, 10], [96, -18], [158, -44], [218, -68], [272, -88]],
  [[44, -48], [6, -118], [-22, -188], [-44, -248], [-62, -292]],
  [[-34, 238], [-92, 206], [-142, 158], [-168, 96], [-182, 44]],
  [[22, 78], [78, 116], [132, 156], [178, 190], [198, 205]],
];

export function distanceToTrails(x, z) {
  let best = Infinity;
  for (const trail of TRAILS) {
    for (let i = 0; i + 1 < trail.length; i++) {
      const [ax, az] = trail[i];
      const [bx, bz] = trail[i + 1];
      const abx = bx - ax;
      const abz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)));
      const dx = x - (ax + abx * t);
      const dz = z - (az + abz * t);
      best = Math.min(best, Math.hypot(dx, dz));
    }
  }
  return best;
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const CLEARINGS = [
  ...LIGHTHOUSE_SITES.map((s) => [s.x, s.z, 17]),
  [VILLAGE.x, VILLAGE.z, 34],
  [RUINS.x, RUINS.z, 40],
  [START.x, START.z, 12],
];

function isClearOfLandmarks(x, z) {
  return CLEARINGS.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r);
}

// Pine forest, scattered by the seeded dice: dense on the green slopes, thinning
// to windswept singles near the cliffs, never on a trail or in a clearing.
export function scatterPineForest(count = 520) {
  const rand = seededRandom(20261224);
  const trees = [];
  let guard = 0;
  while (trees.length < count && guard++ < count * 40) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * 400;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const h = terrainHeightAt(x, z);
    if (h < 3.2 || h > 47) continue;
    if (terrainSlopeAt(x, z) > 0.62) continue;
    if (!isClearOfLandmarks(x, z)) continue;
    if (distanceToTrails(x, z) < 7) continue;
    const density = 0.35 + 0.65 * gauss(x, z, -60, 60, 230);
    if (rand() > density) continue;
    trees.push({ x, z, h, scale: 0.8 + rand() * 0.85, lean: (rand() - 0.5) * 0.09, hue: rand() });
  }
  return trees;
}

export function scatterBoulders(count = 170) {
  const rand = seededRandom(77123);
  const rocks = [];
  let guard = 0;
  while (rocks.length < count && guard++ < count * 40) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * 420;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const h = terrainHeightAt(x, z);
    if (h < -3.5) continue;
    if (!isClearOfLandmarks(x, z)) continue;
    if (distanceToTrails(x, z) < 5) continue;
    rocks.push({ x, z, h, scale: 0.7 + rand() * 2.6, spin: rand() * Math.PI * 2, squash: 0.55 + rand() * 0.5 });
  }
  return rocks;
}

export function scatterWildflowers(count = 420) {
  const rand = seededRandom(4451);
  const flowers = [];
  let guard = 0;
  while (flowers.length < count && guard++ < count * 30) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * 360;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const h = terrainHeightAt(x, z);
    if (h < 3.4 || h > 38) continue;
    if (terrainSlopeAt(x, z) > 0.45) continue;
    flowers.push({ x, z, h, tint: rand() });
  }
  return flowers;
}

// Twelve star shards reward detours: some on high ground, some in the drowned
// ruins, two out on the water where only the boat (or a brave swim) reaches.
export const STAR_SHARDS = [
  { x: 44, z: -60 }, { x: 150, z: -30 }, { x: -120, z: -150 }, { x: -196, z: 120 },
  { x: 186, z: 192 }, { x: 210, z: 218 }, { x: 198, z: 205 }, { x: 228, z: 168 },
  { x: -228, z: -60 }, { x: -250, z: 150 }, { x: -318, z: 78 }, { x: 96, z: 196 },
];

// Colour of one terrain vertex: sand at the waterline, meadow green, pine-dark
// high ground, bare rock on the steep faces, packed earth on the trails, and a
// pale seabed under the shallows so the ruins read through clear water.
export function terrainColourAt(x, z, h, slope) {
  const trail = distanceToTrails(x, z);
  if (trail < 2.3 && h > 1.6) return [0.72, 0.58, 0.38];
  if (h < -2.5) return [0.36, 0.52, 0.5];
  if (h < 2.6) return [0.93, 0.82, 0.58];
  if (slope > 1.25) return [0.52, 0.5, 0.5];
  if (h > 59) return [0.6, 0.6, 0.58];
  const meadow = [0.36, 0.62, 0.3];
  const highland = [0.24, 0.5, 0.32];
  const t = Math.max(0, Math.min(1, (h - 8) / 34));
  const patch = 0.94 + 0.1 * Math.sin(x * 0.11 + z * 0.07);
  return [
    (meadow[0] + (highland[0] - meadow[0]) * t) * patch,
    (meadow[1] + (highland[1] - meadow[1]) * t) * patch,
    (meadow[2] + (highland[2] - meadow[2]) * t) * patch,
  ];
}
