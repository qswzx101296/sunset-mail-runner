// world.js — the coastal mail route: seeded terrain, villages, rings and runway.
// Everything is generated from a seed so a route is the same every time it is flown.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(a, b) {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const ROUTES = [
  {
    name: 'Route 1 · Amber Coast', seed: 1207, rings: 8, ringGap: 265, wind: 0,
    fuel: 100, sky: ['#2c1e5a', '#7a2e6d', '#e2603f', '#ffb35c'], sun: '#ffd98a',
    fields: ['#7fae4c', '#a8bf4e', '#d9b84a', '#5d9448', '#c98f3d', '#8fbf6a'],
    sea: ['#274b8f', '#1d3a73', '#35619f'], fog: 'rgba(255,150,90,0.16)', night: 0,
  },
  {
    name: 'Route 2 · Violet Headland', seed: 4413, rings: 10, ringGap: 245, wind: 5.5,
    fuel: 92, sky: ['#191238', '#4a2568', '#a03d63', '#f07f4a'], sun: '#ffb37a',
    fields: ['#5f9150', '#7fa653', '#b39a45', '#477a4c', '#a87c3c', '#6da35e'],
    sea: ['#1d3a73', '#162c5c', '#274b8f'], fog: 'rgba(220,110,110,0.15)', night: 0.35,
  },
  {
    name: 'Route 3 · Lantern Run', seed: 9021, rings: 11, ringGap: 235, wind: 8,
    fuel: 86, sky: ['#060a24', '#14204d', '#3a2a63', '#8a4a63'], sun: '#f4e9c8',
    fields: ['#2f5c40', '#3d6b45', '#5c6636', '#274f3e', '#4d5a33', '#35634a'],
    sea: ['#12294f', '#0d1f3f', '#1a3560'], fog: 'rgba(90,90,160,0.18)', night: 1,
  },
];

// A course: mail rings over villages, then a runway to land on.
export function makeCourse(routeIndex) {
  const route = ROUTES[routeIndex];
  const rand = mulberry32(route.seed);
  const rings = [];
  let x = 0;
  for (let i = 0; i < route.rings; i++) {
    x = clamp(x + (rand() - 0.5) * 95, -72, 72);
    rings.push({
      s: 330 + i * route.ringGap + rand() * 40,
      x,
      y: 34 + rand() * 52,
      r: 17,
      state: 'open', // open | delivered | missed
      village: VILLAGE_NAMES[i % VILLAGE_NAMES.length],
    });
  }
  const runwayS = rings[rings.length - 1].s + 430;
  const houses = [];
  for (const ring of rings) {
    const n = 7 + Math.floor(rand() * 6);
    for (let i = 0; i < n; i++) {
      houses.push({
        s: ring.s + (rand() - 0.5) * 150,
        x: ring.x + (rand() - 0.5) * 130,
        w: 9 + rand() * 7, h: 6 + rand() * 6,
        tone: rand(), lit: rand(),
      });
    }
  }
  for (let i = 0; i < 46; i++) {
    houses.push({
      s: rand() * runwayS, x: -140 + rand() * 330,
      w: 8 + rand() * 7, h: 5 + rand() * 6, tone: rand(), lit: rand(),
    });
  }
  const trees = [];
  for (let i = 0; i < 260; i++) {
    trees.push({ s: rand() * (runwayS + 300), x: -150 + rand() * 380, h: 7 + rand() * 8, tone: rand() });
  }
  const clouds = [];
  for (let i = 0; i < 42; i++) {
    clouds.push({ s: rand() * (runwayS + 900), x: -420 + rand() * 840, y: 125 + rand() * 95, w: 90 + rand() * 170, tone: rand() });
  }
  return {
    route, rings, houses, trees, clouds, runwayS, runwayLen: 300, runwayX: 0,
    lighthouse: { s: 620 + rand() * 500, x: -168 },
    windmill: { s: 980 + rand() * 700, x: 118 },
    length: runwayS + 300,
  };
}

export const VILLAGE_NAMES = [
  'Brinewick', 'Gull Hollow', 'Emberford', 'Saltmarsh', 'Cinder Bay',
  'Foxglove', 'Tern Point', 'Amberley', 'Low Lantern', 'Wrencombe', 'Duskhaven',
];

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }

// The river snakes through the fields; x of its centre at distance s.
export function riverX(s) { return 105 + Math.sin(s * 0.0016) * 55 + Math.sin(s * 0.00043) * 30; }
