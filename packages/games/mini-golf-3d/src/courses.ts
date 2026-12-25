export interface GolfWall {
  x: number;
  z: number;
  w: number;
  d: number;
  h?: number;
}

export interface GolfBumper {
  x: number;
  z: number;
  radius: number;
  boost?: number;
}

export interface GolfMovingGate {
  cx: number;
  cz: number;
  w: number;
  d: number;
  axis: 'x' | 'z';
  range: number;
  speed: number;
}

export interface GolfBoostPad {
  x: number;
  z: number;
  w: number;
  d: number;
  accelX: number;
  accelZ: number;
}

export interface GolfWaterZone {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface GolfHoleDef {
  index: number;
  name: { id: string; en: string };
  par: number;
  tee: [number, number];
  cup: [number, number];
  cupRadius: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  walls: GolfWall[];
  bumpers: GolfBumper[];
  movingGate?: GolfMovingGate;
  boostPads: GolfBoostPad[];
  waterZones: GolfWaterZone[];
  botWaypoint?: [number, number];
}

export const GOLF_COURSES: readonly GolfHoleDef[] = [
  {
    index: 0,
    name: { id: 'Padang Zamrud', en: 'Emerald Straight' },
    par: 2,
    tee: [0, 5.4],
    cup: [0, -5.2],
    cupRadius: 0.42,
    bounds: { minX: -3.2, maxX: 3.2, minZ: -6.8, maxZ: 6.8 },
    walls: [
      { x: -2.4, z: 0, w: 0.5, d: 3.2 },
      { x: 2.4, z: 0, w: 0.5, d: 3.2 },
    ],
    bumpers: [{ x: 0, z: 0.2, radius: 0.55, boost: 1.15 }],
    boostPads: [],
    waterZones: [],
  },
  {
    index: 1,
    name: { id: 'Tikungan Kayu', en: 'Timber L-Bend' },
    par: 3,
    tee: [-4.2, 4.6],
    cup: [4.2, -3.6],
    cupRadius: 0.42,
    bounds: { minX: -6.0, maxX: 6.0, minZ: -5.5, maxZ: 6.2 },
    walls: [
      { x: 1.6, z: 2.4, w: 8.8, d: 0.8 },
      { x: -2.0, z: -0.9, w: 0.8, d: 6.0 },
    ],
    bumpers: [{ x: -4.2, z: -3.2, radius: 0.52, boost: 1.2 }],
    boostPads: [],
    waterZones: [],
    botWaypoint: [-3.1, -4.6],
  },
  {
    index: 2,
    name: { id: 'Bumper Kembar', en: 'Twin Arcade Bumpers' },
    par: 3,
    tee: [0, 6.0],
    cup: [0, -5.8],
    cupRadius: 0.42,
    bounds: { minX: -4.2, maxX: 4.2, minZ: -7.2, maxZ: 7.2 },
    walls: [],
    bumpers: [
      { x: -1.65, z: 1.8, radius: 0.65, boost: 1.22 },
      { x: 1.65, z: 1.8, radius: 0.65, boost: 1.22 },
      { x: 0, z: -1.6, radius: 0.72, boost: 1.25 },
    ],
    boostPads: [],
    waterZones: [],
  },
  {
    index: 3,
    name: { id: 'Lintasan Kincir', en: 'Windmill Crossing' },
    par: 3,
    tee: [0, 6.2],
    cup: [0, -5.8],
    cupRadius: 0.42,
    bounds: { minX: -3.6, maxX: 3.6, minZ: -7.2, maxZ: 7.2 },
    walls: [
      { x: -2.6, z: -0.6, w: 2.0, d: 0.7 },
      { x: 2.6, z: -0.6, w: 2.0, d: 0.7 },
    ],
    bumpers: [],
    movingGate: { cx: 0, cz: -0.6, w: 1.8, d: 0.45, axis: 'x', range: 1.5, speed: 1.75 },
    boostPads: [{ x: 0, z: 3.0, w: 1.6, d: 2.0, accelX: 0, accelZ: -12 }],
    waterZones: [],
  },
  {
    index: 4,
    name: { id: 'Jalur Turbo', en: 'Turbo Ramp' },
    par: 3,
    tee: [-3.2, 6.0],
    cup: [3.2, -5.6],
    cupRadius: 0.42,
    bounds: { minX: -5.2, maxX: 5.2, minZ: -7.2, maxZ: 7.2 },
    walls: [{ x: 0, z: 0.4, w: 0.6, d: 8.6 }],
    bumpers: [{ x: 3.2, z: -2.2, radius: 0.58, boost: 1.18 }],
    boostPads: [
      { x: -2.8, z: 1.0, w: 2.0, d: 3.2, accelX: 0, accelZ: -15 },
      { x: 0.2, z: -5.2, w: 2.6, d: 1.6, accelX: 12, accelZ: 0 },
    ],
    waterZones: [{ x: 2.8, z: 2.6, w: 3.2, d: 2.4 }],
    botWaypoint: [-2.8, -5.2],
  },
  {
    index: 5,
    name: { id: 'Final Pulau Mahkota', en: 'Island Crown Finale' },
    par: 4,
    tee: [0, 7.0],
    cup: [0, -6.8],
    cupRadius: 0.42,
    bounds: { minX: -5.4, maxX: 5.4, minZ: -8.2, maxZ: 8.2 },
    walls: [
      { x: -3.2, z: -2.8, w: 2.4, d: 0.65 },
      { x: 3.2, z: -2.8, w: 2.4, d: 0.65 },
    ],
    bumpers: [
      { x: -1.8, z: 2.2, radius: 0.55, boost: 1.2 },
      { x: 1.8, z: 2.2, radius: 0.55, boost: 1.2 },
    ],
    movingGate: { cx: 0, cz: -2.8, w: 2.0, d: 0.45, axis: 'x', range: 1.8, speed: 2.0 },
    boostPads: [{ x: 0, z: 4.2, w: 1.5, d: 2.0, accelX: 0, accelZ: -14 }],
    waterZones: [
      { x: -4.2, z: 2.2, w: 2.0, d: 4.6 },
      { x: 4.2, z: 2.2, w: 2.0, d: 4.6 },
    ],
  },
];

export function getGateRect(gate: GolfMovingGate, elapsedMs: number): { x: number; z: number; w: number; d: number } {
  const offset = Math.sin((elapsedMs / 1000) * gate.speed) * gate.range;
  return {
    x: gate.axis === 'x' ? gate.cx + offset : gate.cx,
    z: gate.axis === 'z' ? gate.cz + offset : gate.cz,
    w: gate.w,
    d: gate.d,
  };
}
