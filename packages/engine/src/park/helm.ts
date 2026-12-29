/** Anything that goes where the player looks: a pedal boat, a model of one, a pair of skates. */

import type { Step } from '../sights/scene.js';
import { turnBetween } from './parts.js';

export interface HelmPlan {
  isClear(x: number, z: number): boolean;
  readonly topMps: number;
  readonly turnRadps: number;
  /** How quickly it comes up to its speed. */
  readonly gather: number;
  /** From its middle to its bow. */
  readonly reachM: number;
}

export interface Helm {
  readonly at: { x: number; z: number; yaw: number; mps: number };
  /** `true` in the moment when it runs into something at some speed. */
  step(deltaS: number, towardRad: number): boolean;
}

export function createHelm({ isClear, topMps, turnRadps, gather, reachM }: HelmPlan): Helm {
  const at = { x: 0, z: 0, yaw: 0, mps: 0 };
  return {
    at,
    step(deltaS, towardRad): boolean {
      const turn = turnBetween(at.yaw, towardRad);
      at.yaw += Math.max(-turnRadps, Math.min(turnRadps, turn * 1.6)) * deltaS;
      // Nobody turns round at full speed.
      const wanted = Math.abs(turn) > 1.6 ? topMps * 0.35 : topMps;
      at.mps += (wanted - at.mps) * Math.min(1, deltaS * gather);
      const [dx, dz] = [Math.sin(at.yaw), Math.cos(at.yaw)];
      if (isClear(at.x + dx * reachM, at.z + dz * reachM)) {
        at.x += dx * at.mps * deltaS;
        at.z += dz * at.mps * deltaS;
        return false;
      }
      const hasHit = at.mps > topMps * 0.3;
      at.mps = topMps * 0.12;
      // Off again, and round to the side where there is room.
      const isLeft = isClear(
        at.x + Math.sin(at.yaw + 0.9) * reachM * 1.4,
        at.z + Math.cos(at.yaw + 0.9) * reachM * 1.4,
      );
      at.yaw += (isLeft ? 1 : -1) * deltaS * turnRadps * 1.3;
      return hasHit;
    },
  };
}

/** Which way somebody looks, as a heading. */
export function lookedAt({ camera }: Readonly<Step>): number {
  const look = camera.matrixWorld.elements;
  return Math.atan2(-(look[8] ?? 0), -(look[10] ?? 1));
}

/** Behind it and over it, on the side that he looks from. */
export function follow(
  now: Readonly<Step>,
  at: { readonly x: number; readonly z: number },
  floorY: number,
  backM: number,
  upM: number,
): void {
  const toward = lookedAt(now);
  now.camera.position.set(
    at.x - Math.sin(toward) * backM,
    floorY + upM,
    at.z - Math.cos(toward) * backM,
  );
}
