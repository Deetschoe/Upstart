/**
 * Where the people of the street act: puts them on the ground of the plan, turns them its way,
 * and lets somebody be taken off again. One little scene owns one stage.
 */

import type { Camera } from 'three';

import type { Place } from '../district/place.js';
import { toWorld } from '../district/plan.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

import type { Figure } from './folk-shapes.js';
import type { Actor, Folk } from './folk.js';

/** What a scene is told every frame. Everything is in the plan's metres. */
export interface Now {
  readonly deltaS: number;
  /** Seconds since the street was put up. */
  readonly t: number;
  /** The player. */
  readonly u: number;
  readonly v: number;
  /** On foot and out in the street. */
  readonly isAfoot: boolean;
  /** Metres a second. */
  readonly speed: number;
  readonly minutes: number;
  /** 0 by day, 1 at night. */
  readonly dark: number;
  readonly camera: Camera;
}

/** Something that goes on in one spot. */
export interface Scene {
  readonly u: number;
  readonly v: number;
  /** So many come for it that they are drawn by themselves. */
  readonly isCrowd?: boolean;
  /** For something that is made out from further off than a table with two at it. */
  readonly seenM?: number;
  /** The most corners its people and their things have, for whoever has to find them room. */
  readonly corners: number;
  isOn(minutes: number): boolean;
  /** Brings its people one at a time, so that no frame has to make them all. */
  open(stage: Stage): Generator<undefined, Playing>;
}

export interface Playing {
  step(now: Now): void;
  /** What the button would do here. */
  prompt?(): string | null;
  interact?(): boolean;
  /** Where the player goes by themselves, up a line they stand in. */
  walksTo?(): { readonly u: number; readonly v: number } | null;
  /** The player is bent over something: no jumping, no punching. */
  isBent?(): boolean;
  close?(): void;
}

const [X0, Z0] = toWorld(0, 0);
/** The way somebody is turned who looks along `du`, `dv` of the plan. */
export function yawOf(du: number, dv: number): number {
  const [x, z] = toWorld(du, dv);
  return Math.atan2(x - X0, z - Z0);
}

export class Stage {
  readonly actors: Actor[] = [];
  /** Whoever can be walked into on the pavement, and whoever sits where nobody drives. */
  readonly standing: Actor[] = [];
  readonly seated: Actor[] = [];
  /** Things in the road that have to be gone round. In the city's metres. */
  readonly solids: Blocker[] = [];
  /** Of the mesh, taken by whoever is on. */
  corners = 0;
  private readonly light: (readonly [actor: Actor, share: number])[] = [];

  constructor(
    private readonly folk: Folk,
    private readonly place: Place,
    readonly host: WorldHost,
  ) {}

  /**
   * `null` when the street is full.
   *
   * @param isSeated At a table with a candle on it and a string of lamps over it.
   * @param share Of the way from what the night makes of them to what they are by day.
   */
  add(figure: Figure, size = 1, isSeated = false, share = isSeated ? 0.42 : 0.16): Actor | null {
    const actor = this.folk.add(figure, size);
    if (actor === null) return null;
    this.corners += figure.position.length / 3;
    this.actors.push(actor);
    this.light.push([actor, share]);
    if (figure.rig !== 'thing') (isSeated ? this.seated : this.standing).push(actor);
    return actor;
  }

  /** Something round and low in the road, `radiusM` to every side. */
  block(u: number, v: number, radiusM: number, highM: number): void {
    const [x, z] = toWorld(u, v);
    this.solids.push({
      minX: x - radiusM,
      maxX: x + radiusM,
      minZ: z - radiusM,
      maxZ: z + radiusM,
      maxY: (this.place.heightAt(x, z) ?? this.place.groundAt(x, z)) + highM,
      isSetDown: true,
    });
  }

  put(actor: Actor, u: number, v: number, up = 0): void {
    const [x, z] = toWorld(u, v);
    actor.x = x;
    actor.z = z;
    actor.y = (this.place.heightAt(x, z) ?? this.place.groundAt(x, z)) + up;
    actor.isShown = true;
  }

  /** @param lamp How much brighter whoever sits by a lamp is than the night round them. */
  shine(lamp: number): void {
    for (const [actor, share] of this.light) {
      const by = 1 + (lamp - 1) * share;
      const warm = Math.min(1, (lamp - 1) / 2) * share * 0.4;
      this.folk.tint(actor, by * (1 + warm), by, by * (1 - warm * 1.4));
    }
  }

  clear(): void {
    for (const actor of this.actors) this.folk.remove(actor);
    this.actors.length = 0;
    this.corners = 0;
    this.standing.length = this.seated.length = this.solids.length = this.light.length = 0;
  }
}
