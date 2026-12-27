/** Somebody thrown by a car: up, over, down, and a slide. A drawing of physics, not physics. */

const GRAVITY = 13;
/** Of the falling speed kept by a bounce. Bags of laundry, not rubber balls. */
const BOUNCE = 0.28;
const LOWEST_BOUNCE_MPS = 1.4;
const SLIDE_MPS2 = 7;
export const HIP_HEIGHT_M = 0.95;
/** Middle of a body lying flat. */
const LYING_HEIGHT_M = 0.16;

export interface Tumble {
  x: number;
  /** Feet, or what the feet would be if they were standing. */
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** About their own side, positive forwards. Whole turns by the time they land. */
  pitch: number;
  /** Seconds since the hit, and how long the first flight lasts. */
  age: number;
  readonly flightS: number;
  readonly turns: number;
  landed: boolean;
  resting: boolean;
}

/**
 * `speedMps` is how fast they were hit, along `dirX, dirZ`. `faceYaw` is where they were looking,
 * which decides whether they go over forwards or backwards.
 */
export function startTumble(
  at: { readonly x: number; readonly y: number; readonly z: number },
  dirX: number,
  dirZ: number,
  speedMps: number,
  faceYaw: number,
): Tumble {
  const hard = Math.min(1, speedMps / 18);
  const vy = 2.2 + hard * 4.2;
  const along = Math.min(11, 1.6 + speedMps * 0.55);
  const flightS = (2 * vy) / GRAVITY;
  const forwards = Math.sin(faceYaw) * dirX + Math.cos(faceYaw) * dirZ >= 0 ? 1 : -1;
  const turns = hard > 0.3 ? forwards : 0;
  return {
    x: at.x,
    y: at.y,
    z: at.z,
    vx: dirX * along,
    vy,
    vz: dirZ * along,
    pitch: 0,
    age: 0,
    flightS,
    turns,
    landed: false,
    resting: false,
  };
}

/** `groundY` is the street under them now. Returns how hard they landed this step, or 0. */
export function stepTumble(body: Tumble, deltaS: number, groundY: number): number {
  if (body.resting) {
    body.y = groundY;
    return 0;
  }
  body.age += deltaS;
  body.x += body.vx * deltaS;
  body.z += body.vz * deltaS;
  const share = Math.min(1, body.age / body.flightS);
  body.pitch = body.turns * Math.PI * 2 * share * share * (3 - 2 * share);

  let thump = 0;
  // Once down, a slope falling away under them is slid on, not taken off from.
  const sliding = body.landed && body.vy <= 0 && body.y - groundY < 0.3;
  if (!sliding && (body.y > groundY || body.vy > 0)) {
    body.vy -= GRAVITY * deltaS;
    body.y += body.vy * deltaS;
    if (body.y <= groundY) {
      body.y = groundY;
      thump = -body.vy;
      body.vy = thump * BOUNCE > LOWEST_BOUNCE_MPS ? thump * BOUNCE : 0;
      if (!body.landed) {
        body.landed = true;
        body.vx *= 0.6;
        body.vz *= 0.6;
      }
    }
  } else {
    body.y = groundY;
    body.vy = 0;
    const speed = Math.hypot(body.vx, body.vz);
    const next = Math.max(0, speed - SLIDE_MPS2 * deltaS);
    const keep = speed > 0 ? next / speed : 0;
    body.vx *= keep;
    body.vz *= keep;
    if (next === 0 && share === 1) body.resting = true;
  }
  return thump;
}

/** How far the body has gone from standing to lying, for the point it spins about. */
export function pivotHeight(lying: number): number {
  return HIP_HEIGHT_M + (LYING_HEIGHT_M - HIP_HEIGHT_M) * Math.min(1, Math.max(0, lying));
}
