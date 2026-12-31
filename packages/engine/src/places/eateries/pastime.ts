/**
 * The one thing there is to do in a restaurant, for the most part: press, watch, press again.
 * This keeps count of the presses, so a kitchen only says what it looks like in between.
 */

import type { Mesh } from 'three';

import type { PlaceBuilder, Point } from '../place-builder.js';
import type { Spot } from './routes.js';
import type { Scene, Stage } from './table-service.js';

export interface Turn {
  readonly prompt: string;
  readonly sound: () => Float32Array;
  readonly gain?: number;
  /** Until the next one can be done, or until it all begins again. */
  readonly lastsS: number;
}

export interface Pastime {
  /** Where to stand, and how near to it. */
  readonly x: number;
  readonly z: number;
  readonly reachM?: number;
  readonly turns: readonly Turn[];
  /**
   * Every frame.
   *
   * @param done How many turns have been taken, none at the start.
   * @param sinceS Since the last of them.
   */
  pose(done: number, sinceS: number, deltaS: number, t: number): void;
  /** Once, as a turn is taken. `done` counts it already. */
  took?(done: number, rounds: number, at: Spot): void;
}

export function pastime(stage: Stage, how: Pastime): Scene {
  const { x, z, reachM = 1.15, turns } = how;
  let done = 0;
  let sinceS = 0;
  let rounds = 0;
  let here: Spot = { x: 0, z: 0 };
  const isReady = (): boolean => done === 0 || sinceS > (turns[done - 1]?.lastsS ?? 0);
  const isNear = (at: Spot): boolean => Math.hypot(at.x - x, at.z - z) < reachM;
  how.pose(0, 0, 0, 0);
  return {
    step(deltaS, t, at): void {
      here = at;
      sinceS += deltaS;
      if (done === turns.length && isReady()) [done, sinceS, rounds] = [0, 0, rounds + 1];
      how.pose(done, sinceS, deltaS, t);
    },
    prompt: (at) => (isNear(at) && isReady() ? (turns[done]?.prompt ?? null) : null), // prettier-ignore
    isUnderWay: (at) => isNear(at) && !isReady(),
    use(): void {
      const turn = turns[done];
      if (turn === undefined || !isReady()) return;
      [done, sinceS] = [done + 1, 0];
      stage.play(turn.sound(), turn.gain ?? 0.6, x, z);
      how.took?.(done, rounds, here);
    },
  };
}

/** From 0 to 1 and gently at both ends. */
export const ease = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** A piece of a {@link pastime}, moved in metres from where it lies. */
export interface Loose {
  readonly mesh: Mesh;
  to(x: number, y: number, z: number): void;
  /** @param size In every direction, or flat: across, and up. */
  see(is: boolean, size?: number, up?: number): void;
}

export function loose(
  stage: Stage,
  name: string,
  [x, y, z]: Point,
  build: (b: PlaceBuilder) => void,
): Loose {
  // prettier-ignore
  const mesh = stage.piece(name, build, x, y, z);
  const home = mesh.position.clone();
  return {
    mesh,
    to(dx, dy, dz): void {
      mesh.position.set(home.x + dx, home.y + dy, home.z + dz);
    },
    see(is, size = 1, up = size): void {
      mesh.visible = is;
      mesh.scale.set(Math.max(0.01, size), Math.max(0.01, up), Math.max(0.01, size));
    },
  };
}
