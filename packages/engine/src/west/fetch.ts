/** A dog with a ball: it runs after what is thrown, and brings something back. */

export interface Fetch {
  readonly doing: 'waits' | 'flies' | 'runs' | 'back';
  readonly dog: { x: number; z: number; yaw: number; mps: number };
  /** `up` is over the ground. */
  readonly ball: { x: number; z: number; up: number };
  /** From a hand to where it is to come down. */
  throwTo(from: readonly [number, number], to: readonly [number, number]): void;
  /** `true` when it has just laid the ball down before `[x, z]`. */
  step(deltaS: number, x: number, z: number): boolean;
}

const FLIES_S = 1.5;
const RUNS_MPS = 8.5;
/** Nobody who has walked off is run after. */
const LOST_M = 26;

export function createFetch(home: readonly [number, number]): Fetch {
  const dog = { x: home[0], z: home[1], yaw: 0, mps: 0 };
  const ball = { x: home[0], z: home[1] + 0.5, up: 0 };
  let doing: Fetch['doing'] = 'waits';
  let inAirS = 0;
  let from = home;
  let to = home;
  /** Towards a place, and whether it is there. */
  function run(deltaS: number, x: number, z: number, nearM: number): boolean {
    const [dx, dz] = [x - dog.x, z - dog.z];
    const far = Math.hypot(dx, dz);
    if (far > 0.05) dog.yaw = Math.atan2(dx, dz);
    if (far <= nearM) {
      dog.mps = 0;
      return true;
    }
    dog.mps = Math.min(RUNS_MPS, dog.mps + 14 * deltaS, 1.5 + (far - nearM) * 4);
    const go = Math.min(far - nearM, dog.mps * deltaS);
    dog.x += (dx / far) * go;
    dog.z += (dz / far) * go;
    return false;
  }
  const carry = (): void => {
    ball.x = dog.x + Math.sin(dog.yaw) * 0.55;
    ball.z = dog.z + Math.cos(dog.yaw) * 0.55;
  };
  return {
    get doing() {
      return doing;
    },
    dog,
    ball,
    throwTo(hand, there): void {
      [doing, inAirS, from, to] = ['flies', 0, hand, there];
    },
    step(deltaS, x, z): boolean {
      if (doing === 'flies') {
        inAirS += deltaS;
        const u = Math.min(1, inAirS / FLIES_S);
        ball.x = from[0] + (to[0] - from[0]) * u;
        ball.z = from[1] + (to[1] - from[1]) * u;
        ball.up = 1.6 * (1 - u) + 4 * 3.4 * u * (1 - u);
        if (inAirS > 0.35) run(deltaS, to[0], to[1], 0.5);
        if (u >= 1) doing = 'runs';
      } else if (doing === 'runs') {
        if (run(deltaS, to[0], to[1], 0.5)) doing = 'back';
      } else if (doing === 'back') {
        const isLost = Math.hypot(x - home[0], z - home[1]) > LOST_M;
        const there = run(deltaS, isLost ? home[0] : x, isLost ? home[1] : z, isLost ? 0.1 : 1.3);
        carry();
        ball.up = there ? 0 : 0.42;
        if (!there) return false;
        doing = 'waits';
        return !isLost;
      } else dog.mps = 0;
      return false;
    },
  };
}
