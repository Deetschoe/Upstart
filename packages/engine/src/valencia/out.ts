/** Who is out on Valencia Street round the player, and what can be done with them. */

import type { Place } from '../district/place.js';
import { toWorld } from '../district/plan.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { Onlooker } from '../world/sf-near.js';

import type { Actor } from './folk.js';
import { creamery } from './creamery.js';
import { createFolk, type Folk } from './folk.js';
import { createRiders } from './riders.js';
import { scenesOf } from './scenes.js';
import { Stage, type Now, type Playing, type Scene } from './stage.js';
import { stargazerOf } from './stargazer.js';
import { createStrings } from './strings.js';

const SEEN_M = 70;
/** Further off than where they were seen first, or they would come and go with every step. */
const LOST_M = 14;
/** Nobody gets up and vanishes with the player looking on. */
const UNSEEN_M = 34;
/** How much nearer somebody has to be to be given the room of somebody else. */
const NEARER_M = 12;
/** What the scenes may take of the one mesh. The rest is for the people on bicycles. */
const SCENES_CORNERS = 60_000;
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

/** Room for the longest line there is, with everybody who already has their ice cream. */
export const CROWD_CORNERS = 120_000;

const seenOf = ({ seenM }: Scene): number => seenM ?? SEEN_M;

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
  /** A second mesh, for whoever brings so many that the street has no room for them. */
  let crowd: Folk | null = null;
  // In the scene before them, so that nobody is a picture late.
  const onlooker = new Onlooker((camera) => {
    folk.look(camera);
    crowd?.look(camera);
  });
  host.scene.add(onlooker);
  const hang = (name: string, who: Folk, what: string): void => {
    who.mesh.castShadow = true;
    budget.addMergedStatic(name, who.mesh, what);
  };
  hang('valencia-folk', folk, 'everybody out on Valencia Street');
  const strings = createStrings(material, place, shift);
  budget.addMergedStatic('valencia-strings', strings.mesh, 'the lamps over the parklets');

  const scenes = [...scenesOf(place), stargazerOf(host), creamery(shift)].filter(({ u, v }) =>
    place.isHere(...toWorld(u, v)),
  );
  const open = new Map<Scene, Open>();
  const stageOf = (): Stage => new Stage(folk, place, host);
  function crowdStage(): Stage {
    if (crowd === null) {
      crowd = createFolk(material, shift, CROWD_CORNERS);
      hang('valencia-crowd', crowd, 'a whole line of people');
    }
    return new Stage(crowd, place, host);
  }
  function sendCrowdHome(): void {
    if (crowd === null) return;
    budget.remove(crowd.mesh.name);
    crowd.dispose();
    crowd = null;
  }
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
    if (scene.isCrowd === true && ![...open.keys()].some(({ isCrowd }) => isCrowd)) sendCrowdHome();
  }

  /**
   * Whether there is room for one more scene. Somebody near by gets that of whoever is a good way
   * further off, and somebody far off waits until they are not.
   */
  function makeRoom(best: Scene, away: (scene: Scene) => number): boolean {
    if (best.isCrowd === true) return true;
    const others = [...open].filter(([scene]) => scene.isCrowd !== true);
    let room = SCENES_CORNERS - others.reduce((sum, [, { stage }]) => sum + stage.corners, 0);
    const least = Math.max(UNSEEN_M, away(best) + NEARER_M);
    const leaving: Scene[] = [];
    for (const [scene, { stage }] of others.sort(([a], [b]) => away(b) - away(a))) {
      if (room >= best.corners || away(scene) < least) break;
      leaving.push(scene);
      room += stage.corners;
    }
    if (room < best.corners) return false;
    leaving.forEach(close);
    return true;
  }

  function choose({ u, v, minutes }: Now): void {
    const away = (scene: Scene): number => Math.hypot(scene.u - u, scene.v - v);
    for (const scene of open.keys()) {
      if (away(scene) > (scene.isOn(minutes) ? seenOf(scene) + LOST_M : UNSEEN_M)) close(scene);
    }
    let best: Scene | null = null;
    for (const scene of scenes) {
      if (open.has(scene) || away(scene) > seenOf(scene) || !scene.isOn(minutes)) continue;
      if (best === null || away(scene) < away(best)) best = scene;
    }
    if (best === null || !makeRoom(best, away)) return;
    const stage = best.isCrowd === true ? crowdStage() : stageOf();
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
      strings.look(now.camera.position);
      for (const { playing } of open.values()) playing?.step(now);
      riders.step(now);
      const [x, z] = toWorld(now.u, now.v);
      folk.write(x, z);
      crowd?.write(x, z);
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
