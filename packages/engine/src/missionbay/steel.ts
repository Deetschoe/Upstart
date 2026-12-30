/** What polished steel at the corner of the arena mirrors, a corner of it at a time. */

export interface Ball {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
}
/** Linear light, red, green and blue. */
export type Shade = [number, number, number];
type Three = readonly [number, number, number];

// All in linear light, as the painters mix it.
const DAY = { zenith: [0.13, 0.34, 0.6], rim: [0.72, 0.86, 0.9], wall: [0.24, 0.31, 0.37], far: [0.46, 0.42, 0.37], near: [0.17, 0.155, 0.14] } as const; // prettier-ignore
const NIGHT = { zenith: [0.012, 0.018, 0.045], rim: [0.05, 0.06, 0.1], wall: [0.02, 0.025, 0.04], far: [0.09, 0.075, 0.07], near: [0.04, 0.035, 0.035] } as const; // prettier-ignore
/** Where it comes from by day, as good as at any hour. */
const SUN: Three = [-0.45, 0.72, 0.53];

/** How high the roofs stand all round, as the sine of the angle: the arena to the north-west. */
function roofsAt(x: number, z: number): number {
  const turn = Math.atan2(x, z);
  const step = Math.floor((turn + Math.PI) * 3.2);
  const arena = Math.max(0, -x * 0.75 - z * 0.66) ** 2 * 0.42;
  return 0.1 + (((step * 37) % 11) / 11) * 0.2 + arena;
}

const mix = (out: Shade, a: Three, b: Three, share: number): void => {
  for (const i of [0, 1, 2] as const) out[i] = a[i] + (b[i] - a[i]) * share;
};

/** What one sees from `eye` in the steel at `at`, which faces `facing`. */
export function reflected(
  out: Shade,
  eye: Readonly<Omit<Ball, 'r'>>,
  at: Three,
  facing: Three,
  balls: readonly Ball[],
  own: number,
  isNight: boolean,
  lamp: number,
): void {
  const [vx, vy, vz] = [at[0] - eye.x, at[1] - eye.y, at[2] - eye.z];
  const far = Math.hypot(vx, vy, vz) || 1;
  const into = (vx * facing[0] + vy * facing[1] + vz * facing[2]) / far;
  const x = vx / far - 2 * into * facing[0];
  const y = vy / far - 2 * into * facing[1];
  const z = vz / far - 2 * into * facing[2];
  const has = isNight ? NIGHT : DAY;
  const roofs = roofsAt(x, z);
  if (y > roofs) mix(out, has.rim, has.zenith, Math.min(1, Math.max(0, y - 0.05) * 1.25));
  else if (y > 0) {
    mix(out, has.wall, has.rim, 0.12);
    // Storeys, and at night the windows of who is still at it.
    const floors = Math.floor(y * 26);
    const lit = isNight && (floors * 7 + Math.floor(Math.atan2(x, z) * 9)) % 3 === 0;
    if (lit) mix(out, has.wall, [0.5 * lamp, 0.36 * lamp, 0.16 * lamp], 0.6);
    else if (floors % 2 === 0) mix(out, has.wall, has.rim, 0.34);
  } else mix(out, has.far, has.near, Math.min(1, -y * 1.5));
  if (!isNight) {
    const glare = x * SUN[0] + y * SUN[1] + z * SUN[2];
    if (glare > 0.94) mix(out, out, [2.4, 2.3, 2.1], Math.min(1, (glare - 0.94) * 22));
  }
  // The others stand in it too, darker, with a bright cap.
  for (const [i, one] of balls.entries()) {
    if (i === own) continue;
    const [dx, dy, dz] = [one.x - at[0], one.y - at[1], one.z - at[2]];
    const along = dx * x + dy * y + dz * z;
    if (along <= 0) continue;
    const off = dx * dx + dy * dy + dz * dz - along * along;
    if (off > one.r * one.r) continue;
    const height = y * along - dy;
    mix(out, has.near, has.rim, Math.max(0.06, Math.min(0.85, 0.32 + (height / one.r) * 0.55)));
    return;
  }
}
