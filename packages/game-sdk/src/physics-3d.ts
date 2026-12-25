export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const add3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale3 = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot3 = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const lenSq3 = (a: Vec3): number => dot3(a, a);
export const len3 = (a: Vec3): number => Math.sqrt(lenSq3(a));

export function normalize3(a: Vec3): Vec3 {
  const l = len3(a);
  if (l < 1e-8) return { x: 0, y: 0, z: 0 };
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}

export function reflect3(v: Vec3, normal: Vec3): Vec3 {
  const n = normalize3(normal);
  const d = dot3(v, n);
  return {
    x: v.x - 2 * d * n.x,
    y: v.y - 2 * d * n.y,
    z: v.z - 2 * d * n.z,
  };
}

export interface SphereBody {
  pos: Vec3;
  vel: Vec3;
  radius: number;
  mass?: number;
}

/**
 * Resolves collision between a moving sphere and an infinite plane defined by point + unit normal.
 */
export function resolveSpherePlane(
  body: SphereBody,
  planePoint: Vec3,
  planeNormal: Vec3,
  restitution = 0.72,
): boolean {
  const n = normalize3(planeNormal);
  const dist = dot3(sub3(body.pos, planePoint), n);
  if (dist >= body.radius) return false;

  const penetration = body.radius - dist;
  body.pos = add3(body.pos, scale3(n, penetration));

  const vn = dot3(body.vel, n);
  if (vn < 0) {
    body.vel = sub3(body.vel, scale3(n, (1 + restitution) * vn));
  }
  return true;
}

/**
 * Resolves elastic collision between two spheres in deterministic 3D space.
 */
export function resolveSphereSphere(a: SphereBody, b: SphereBody, restitution = 0.85): boolean {
  const delta = sub3(b.pos, a.pos);
  const dist = len3(delta);
  const minDist = a.radius + b.radius;
  if (dist >= minDist || dist < 1e-8) return false;

  const n = scale3(delta, 1 / dist);
  const overlap = minDist - dist;
  const invMa = 1 / (a.mass ?? 1);
  const invMb = 1 / (b.mass ?? 1);
  const invSum = invMa + invMb;

  a.pos = sub3(a.pos, scale3(n, overlap * (invMa / invSum)));
  b.pos = add3(b.pos, scale3(n, overlap * (invMb / invSum)));

  const relVel = sub3(b.vel, a.vel);
  const velAlongNormal = dot3(relVel, n);
  if (velAlongNormal > 0) return true;

  const impulseMag = (-(1 + restitution) * velAlongNormal) / invSum;
  const impulse = scale3(n, impulseMag);
  a.vel = sub3(a.vel, scale3(impulse, invMa));
  b.vel = add3(b.vel, scale3(impulse, invMb));
  return true;
}
