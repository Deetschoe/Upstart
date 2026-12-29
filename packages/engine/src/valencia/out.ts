/** Who is out on Valencia Street round the player, and what can be done with them. */

import type { Place } from '../district/place.js';
import { toWorld } from '../district/plan.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { Onlooker } from '../world/sf-near.js';

import type { Actor } from './folk.js';
import { createFolk } from './folk.js';
import { createRiders } from './riders.js';
import { scenesOf } from './scenes.js';
import { Stage, type Now, type Playing, type Scene } from './stage.js';
import { stargazerOf } from './stargazer.js';
import { createStrings } from './strings.js';

const SEEN_M = 70;
const LOST_M = 84;
/** Nobody gets up and vanishes with the player looking on. */
const UNSEEN_M = 34;
const PERSON_M = 0.3;

export interface Out {
  step(now: Now, lamp: number): void;
  prompt(): string | null;
  interact(): boolean;
  /** See `WorldLayer.walksTo`, in the city's metres. */
  readonly walksTo: { readonly x: number; readonly z: number } | null;
  readonly isBent: boolean;
  /** In the city's metres, as everything here. */
  blockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  movers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

interface Open {
  readonly stage: Stage;
  readonly work: Generator<undefined, Playing>;
  playing: Playing | null;
}

export function createOut(
  host: WorldHost,
  place: Place,
  shift: { readonly x: number; readonly z: number },
): Out {
  const { budget } = host;
  const material = host.materials.get('sights');
  const folk = createFolk(material, shift);
  folk.mesh.castShadow = true;
  // In the scene before them, so that nobody is a picture late.
  const onlooker = new Onlooker((camera) => { folk.look(camera); }); // prettier-ignore
  host.scene.add(onlooker);
  budget.addMergedStatic('valencia-folk', folk.mesh, 'everybody out on Valencia Street');
  const strings = createStrings(material, place, shift);
  budget.addMergedStatic('valencia-strings', strings.mesh, 'the lamps over the parklets');

  const scenes = [...scenesOf(place), stargazerOf(host)].filter(({ u, v }) =>
    place.isHere(...toWorld(u, v)),
  );
  const open = new Map<Scene, Open>();
  const stageOf = (): Stage => new Stage(folk, place, host);
  const riders = createRiders(stageOf, (u, v) => {
    const [x, z] = toWorld(u, v);
    host.mixer.cue('bikeBell', { at: { x: x + shift.x, z: z + shift.z } });
  });
  let lookS = 0;
  let lamp = 1;

  function close(scene: Scene): void {
    const one = open.get(scene);
    if (one === undefined) return;
    one.playing?.close?.();
    one.stage.clear();
    open.delete(scene);
  }

  function choose({ u, v, minutes }: Now): void {
    const away = (scene: Scene): number => Math.hypot(scene.u - u, scene.v - v);
    for (const scene of open.keys()) {
      if (away(scene) > (scene.isOn(minutes) ? LOST_M : UNSEEN_M)) close(scene);
    }
    let best: Scene | null = null;
    for (const scene of scenes) {
      if (open.has(scene) || away(scene) > SEEN_M || !scene.isOn(minutes)) continue;
      if (best === null || away(scene) < away(best)) best = scene;
    }
    if (best === null) return;
    const stage = stageOf();
    open.set(best, { stage, work: best.open(stage), playing: null });
  }

  /** One more of them, if there is anybody to come. */
  function bring(): boolean {
    for (const one of open.values()) {
      if (one.playing !== null) continue;
      const next = one.work.next();
      if (next.done === true) {
        one.playing = next.value;
        one.stage.shine(lamp);
      }
      return true;
    }
    return false;
  }

  const box = ({ x, y, z }: Actor): Blocker => ({
    minX: x - PERSON_M,
    maxX: x + PERSON_M,
    minZ: z - PERSON_M,
    maxZ: z + PERSON_M,
    maxY: y + 1.8,
  });
  const near = (
    actors: readonly Actor[],
    x: number,
    z: number,
    r: number,
    out: Blocker[],
  ): void => {
    for (const actor of actors) {
      if (actor.isShown && Math.abs(actor.x - x) < r + 1 && Math.abs(actor.z - z) < r + 1) out.push(box(actor)); // prettier-ignore
    }
  };

  return {
    step(now, nowLamp): void {
      if (!bring()) {
        lookS -= now.deltaS;
        if (lookS <= 0) {
          lookS = 0.2;
          choose(now);
        }
      }
      if (Math.abs(nowLamp - lamp) > lamp * 0.05) {
        lamp = nowLamp;
        for (const { stage } of open.values()) stage.shine(lamp);
        riders.shine(lamp);
      }
      strings.shine(lamp, now.minutes);
      for (const { playing } of open.values()) playing?.step(now);
      riders.step(now);
      folk.write(...toWorld(now.u, now.v));
    },
    prompt(): string | null {
      for (const { playing } of open.values()) {
        const says = playing?.prompt?.() ?? null;
        if (says !== null) return says;
      }
      return null;
    },
    interact(): boolean {
      for (const { playing } of open.values()) if (playing?.interact?.() === true) return true;
      return false;
    },
    get walksTo() {
      for (const { playing } of open.values()) {
        const to = playing?.walksTo?.() ?? null;
        if (to === null) continue;
        const [x, z] = toWorld(to.u, to.v);
        return { x, z };
      }
      return null;
    },
    get isBent() {
      for (const { playing } of open.values()) if (playing?.isBent?.() === true) return true;
      return false;
    },
    blockers(x, z, radiusM, out): void {
      for (const { stage } of open.values()) near(stage.seated, x, z, radiusM, out);
    },
    movers(x, z, radiusM, out): void {
      for (const { stage } of open.values()) {
        near(stage.standing, x, z, radiusM, out);
        for (const box of stage.solids) {
          if (box.maxX > x - radiusM && box.minX < x + radiusM && box.maxZ > z - radiusM && box.minZ < z + radiusM) out.push(box); // prettier-ignore
        }
      }
      near(riders.actors, x, z, radiusM, out);
    },
    dispose(): void {
      for (const scene of [...open.keys()]) close(scene);
      riders.dispose();
      strings.dispose();
      onlooker.removeFromParent();
      for (const { mesh } of [folk, strings]) budget.remove(mesh.name);
      folk.dispose();
    },
  };
}
