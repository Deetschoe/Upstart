/**
 * The people of `./path-life.ts` as they are seen. Those close by are the figures of Valencia
 * Street, with a face, knees and a bicycle whose rider's feet go round, all in one draw. Farther
 * off, and from the shore, each is a few boxes. They can be talked to while they stand.
 */

import {
  BatchedMesh,
  Color,
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
  type Material,
  type PerspectiveCamera,
} from 'three';

import { hash2 } from '../airport/hash.js';
import { createBubbles, type Mouth } from '../people/bubbles.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { Onlooker } from '../world/sf-near.js';
import { bikeOf } from '../valencia/beasts.js';
import { buildFigure, somebody, type Figure } from '../valencia/folk-shapes.js';
import { createFolk, type Actor } from '../valencia/folk.js';
import { marvel, reach, ride, smooth, stand, walk } from '../valencia/poses.js';
import { MOST_GOERS, type Goer, type GoerKind } from './path-life.js';
import { turnTo } from './path-line.js';
import { Steel, type Point } from './steel.js';

/** Within this they have faces, a step more until they lose them again. */
const SHOWN_M = 96;
const LOST_M = 108;
const MOST_SHOWN = 26;
/** Beyond this somebody on the bridge is less than a pixel. */
const DOT_M = 900;
/** One figure takes a couple of milliseconds to make, so there are only so many different ones. */
const LOOKS = 12;
const MAKE_S = 0.05;
const TALK_M = 2.2;
const BELL_S = 4;

const HIRED = 0x2f7f8f;
const FRAMES: readonly number[] = Object.freeze([0xe9e6dc, 0xb3382c, 0x23252b, 0xe0b13c]);
const JERSEYS: readonly number[] = Object.freeze([
  0xe8c331, 0xd8402f, 0x2f7fc0, 0x4fae5a, 0xe9e6dc, 0xe0702c,
]);
const DARK = 0x23252b;
const LIMBS = 0xc99a78;

/** What they say, one line each. */
export const PATH_LINES: Readonly<Record<GoerKind, readonly string[]>> = Object.freeze({
  visitor: [
    'They said it was golden. We have been to three paint shops.',
    'The bicycle is ours until six. The hill is ours forever.',
    'Could you take one of us? With the bridge? All of it?',
    'We rode over in ten minutes and took two hundred pictures.',
    'My hat is in the bay. It had a good life.',
    'Is it always this windy, or is it for us?',
  ],
  racer: [
    'Forty to Tiburon and back before breakfast.',
    'I am not stopping. This is a tactical pause.',
    'It is a headwind both ways. Look it up.',
  ],
  walker: [
    'It hums when the wind is right. Listen.',
    'I walk over every Sunday. I have never once walked back.',
    'You can see my dentist from here.',
    'There was a whale last week. Everybody missed it but me.',
    'The fog comes in at four. You could set a watch by it.',
    'They never finish painting it. I find that comforting.',
  ],
  runner: ['Sorry, heart rate!', 'One more tower. One more tower.', 'I came for the view. I see shoes.'],
}); // prettier-ignore

export interface FolkNow {
  readonly deltaS: number;
  readonly elapsedS: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  readonly onFoot: boolean;
  readonly camera: PerspectiveCamera;
  /** How much light falls on what has none of its own, see `layers/bridge-layer.ts`. */
  readonly boost: number;
}

export interface PathFolk {
  step(goers: readonly Goer[], now: FolkNow): void;
  /** Somebody who stands next to the player, who faces them. */
  readonly canTalk: boolean;
  talk(): void;
  movers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  setShown(isShown: boolean): void;
  dispose(): void;
}

interface Shown {
  readonly actor: Actor;
  readonly bike: Actor | null;
  readonly mouth: Mouth;
  awayM: number;
  /** Turned to the player, who has said something. */
  facesS: number;
  rungS: number;
}

export function createPathFolk(host: WorldHost, paint: Material): PathFolk {
  const { budget } = host;
  const folk = createFolk(host.materials.get('sights'), { x: 0, z: 0 });
  folk.mesh.castShadow = true;
  budget.addMergedStatic('bridge-folk', folk.mesh, 'people on the walks of the bridge');
  const onlooker = new Onlooker((camera) => {
    folk.look(camera);
  });
  host.scene.add(onlooker);
  const bubbles = createBubbles(host.container);
  const dots = createDots(paint);
  budget.addBatched(
    'bridge-folk-far',
    dots.mesh,
    { triangles: dots.triangles, instances: MOST_GOERS },
    'people on the walks of the bridge, from afar',
  );

  const figures = new Map<string, Figure>();
  const shown = new Map<Goer, Shown>();
  let makeS = 0;
  let lamp = 1;
  let isUp = false;
  let nearest: Goer | null = null;
  let said = 0;

  const figureOf = (key: string, make: () => Figure): Figure => {
    const had = figures.get(key);
    if (had !== undefined) return had;
    const made = make();
    figures.set(key, made);
    return made;
  };
  function personOf({ kind, id }: Goer): Figure {
    const look = id % LOOKS;
    return figureOf(`${kind} ${look}`, () => {
      const seed = 900 + look * 7 + kind.length * 31;
      const jersey = JERSEYS[look % JERSEYS.length] ?? 0xe8c331;
      // A cap pulled low is what a helmet looks like at this size.
      if (kind === 'racer') return buildFigure(somebody(seed, { cut: 'beanie', hat: look % 2 === 0 ? 0xe9e6dc : DARK, top: jersey, legs: DARK, shoes: 0xe9e6dc, glasses: true, shortSleeves: true }, true)); // prettier-ignore
      if (kind === 'visitor') return buildFigure(somebody(seed, { cut: 'beanie', hat: look % 3 === 0 ? 0xe9e6dc : HIRED, ...(look % 4 === 1 ? { pack: jersey } : {}), ...(look % 2 === 0 ? { holds: 'phone' as const } : {}) }, true)); // prettier-ignore
      if (kind === 'runner') return buildFigure(somebody(seed, { cut: look % 3 === 0 ? 'cap' : look % 3 === 1 ? 'bun' : 'short', top: jersey, legs: DARK, shoes: jersey, shortSleeves: true }, true)); // prettier-ignore
      return buildFigure(somebody(seed, id % 3 === 0 ? { holds: 'phone' } : {}));
    });
  }
  function bikeFor({ kind, id }: Goer): Figure {
    if (kind === 'visitor') return figureOf('hired', () => bikeOf(HIRED, true));
    const n = id % FRAMES.length;
    return figureOf(`bike ${n}`, () => bikeOf(FRAMES[n] ?? DARK, false));
  }

  function hide(goer: Goer): void {
    const one = shown.get(goer);
    if (one === undefined) return;
    bubbles.hush(one.mouth);
    folk.remove(one.actor);
    if (one.bike !== null) folk.remove(one.bike);
    shown.delete(goer);
  }

  function show(goer: Goer, awayM: number): boolean {
    const actor = folk.add(personOf(goer), 0.97 + hash2(goer.id, 5) * 0.07);
    if (actor === null) return false;
    const bike = goer.bike === null ? null : folk.add(bikeFor(goer));
    if (bike === null && goer.bike !== null) {
      folk.remove(actor);
      return false;
    }
    const mouth: Mouth = {
      get visible() {
        return shown.has(goer) && isUp;
      },
      headAt(out): void {
        out.set(goer.x, goer.y + 2, goer.z);
      },
    };
    const one: Shown = { actor, bike, mouth, awayM, facesS: 0, rungS: 0 };
    shown.set(goer, one);
    shine(one);
    return true;
  }

  function shine({ actor, bike }: Shown): void {
    folk.tint(actor, lamp, lamp, lamp);
    if (bike !== null) folk.tint(bike, lamp, lamp, lamp);
  }

  function choose(goers: readonly Goer[], now: FolkNow): void {
    for (const [goer, one] of shown) {
      one.awayM = Math.hypot(goer.x - now.x, goer.z - now.z);
      if (one.awayM > LOST_M || !goer.isOut) hide(goer);
    }
    makeS -= now.deltaS;
    if (makeS > 0) return;
    let best: Goer | null = null;
    let bestM = SHOWN_M;
    for (const goer of goers) {
      if (!goer.isOut || shown.has(goer)) continue;
      const awayM = Math.hypot(goer.x - now.x, goer.z - now.z);
      if (awayM >= bestM) continue;
      best = goer;
      bestM = awayM;
    }
    if (best === null) return;
    makeS = MAKE_S;
    if (shown.size >= MOST_SHOWN || !show(best, bestM)) {
      const [last] = [...shown].sort((a, b) => b[1].awayM - a[1].awayM);
      if (last !== undefined && last[1].awayM > bestM + 8) hide(last[0]);
    }
  }

  function pose(goer: Goer, one: Shown, now: FolkNow): void {
    const { actor, bike } = one;
    const t = now.elapsedS + goer.id * 3.7;
    const p = actor.pose;
    actor.x = goer.x;
    actor.y = goer.y;
    actor.z = goer.z;
    actor.yawRad = goer.yawRad;
    actor.isShown = true;
    if (bike !== null && goer.bike !== null) {
      bike.x = goer.bike.x;
      bike.y = goer.bike.y;
      bike.z = goer.bike.z;
      bike.yawRad = goer.bike.yawRad;
      bike.isShown = true;
    }
    switch (goer.act) {
      case 'ride':
      case 'halt': {
        // Two and a half metres to a turn of the pedals, and three to four in a hurry.
        const isRacer = goer.kind === 'racer';
        ride(p, (goer.wentM / (isRacer ? 4.4 : 2.9)) * Math.PI * 2, t, isRacer ? 0.86 : 0.46);
        if (goer.act === 'halt') {
          p.legRight.fore = 0.1;
          p.legRight.bend = 0;
          p.legRight.out = 0.28;
        }
        break;
      }
      case 'walk':
        walk(p, goer.wentM / 1.45, 1);
        break;
      case 'run':
        walk(p, goer.wentM / 2.5, 1.5);
        p.lean = 0.14;
        p.left.bend += 1.15;
        p.right.bend += 1.15;
        p.left.fore += 0.1;
        p.right.fore += 0.1;
        break;
      case 'gaze':
        stand(p, t, goer.id);
        break;
      case 'shoot':
        stand(p, t, goer.id);
        // Both hands round a phone, in front of the eyes, and the knees help.
        for (const arm of [p.left, p.right]) {
          reach(arm, 0.36, -0.02, p.lean);
          arm.turn = 0.55;
        }
        p.look *= 0.15;
        p.up = 0.05 + Math.sin(t * 0.7) * 0.05;
        break;
      case 'pose':
        stand(p, t, goer.id);
        p.look *= 0.3;
        // Now and then with everything they have.
        marvel(p, t, smooth(Math.sin(t * 0.8) * 2 - 0.4) * 0.9);
        break;
    }
    if (!goer.isStanding || one.awayM > 7) {
      one.facesS = 0;
      return;
    }
    one.facesS = Math.max(0, one.facesS - now.deltaS);
    const to = turnTo(goer.yawRad, Math.atan2(now.x - goer.x, now.z - goer.z));
    if (one.facesS > 0 && goer.act !== 'halt') {
      stand(p, t, goer.id);
      actor.yawRad += to;
      p.look = 0;
    } else if (one.awayM < 3.2 && goer.act !== 'shoot') p.look = Math.min(1.1, Math.max(-1.1, to));
  }

  /** A bell for somebody who walks in front of a wheel. */
  function ring(goer: Goer, one: Shown, now: FolkNow): void {
    one.rungS -= now.deltaS;
    if (goer.bike === null || goer.act !== 'ride' || one.rungS > 0 || one.awayM > 14) return;
    const [sin, cos] = [Math.sin(goer.yawRad), Math.cos(goer.yawRad)];
    const [dx, dz] = [now.x - goer.x, now.z - goer.z];
    const ahead = dx * sin + dz * cos;
    if (ahead < 2 || ahead > (goer.kind === 'racer' ? 13 : 7) || Math.abs(dx * cos - dz * sin) > 1) return; // prettier-ignore
    one.rungS = BELL_S;
    host.mixer.cue('bikeBell', { at: { x: goer.x, z: goer.z } });
  }

  function lookFor(now: FolkNow): void {
    nearest = null;
    if (!now.onFoot) return;
    let least = TALK_M;
    for (const [goer, one] of shown) {
      if (!goer.isStanding || one.awayM >= least) continue;
      const to = turnTo(now.headingRad, Math.atan2(goer.x - now.x, goer.z - now.z));
      if (Math.abs(to) > 1.1) continue;
      least = one.awayM;
      nearest = goer;
    }
  }

  return {
    step(goers, now): void {
      if (!isUp) return;
      if (Math.abs(now.boost - lamp) > lamp * 0.05) {
        lamp = now.boost;
        for (const one of shown.values()) shine(one);
      }
      choose(goers, now);
      for (const [goer, one] of shown) {
        pose(goer, one, now);
        ring(goer, one, now);
      }
      folk.write(now.x, now.z);
      lookFor(now);
      dots.write(goers, shown, now.camera, lamp);
      const { clientWidth, clientHeight } = host.container;
      bubbles.update(now.deltaS, now.camera, clientWidth, clientHeight);
    },
    get canTalk() {
      const one = nearest === null ? undefined : shown.get(nearest);
      return one !== undefined && !bubbles.isTalking(one.mouth);
    },
    talk(): void {
      const one = nearest === null ? undefined : shown.get(nearest);
      if (nearest === null || one === undefined) return;
      const lines = PATH_LINES[nearest.kind];
      said += 1;
      const line = lines[(nearest.id + said) % lines.length];
      if (line === undefined) return;
      one.facesS = 5;
      bubbles.say(one.mouth, line);
    },
    movers(x, z, radiusM, out): void {
      const add = (at: { x: number; y: number; z: number }, halfX: number, halfZ: number): void => {
        if (Math.abs(at.x - x) > radiusM + 1 || Math.abs(at.z - z) > radiusM + 1) return;
        out.push({ minX: at.x - halfX, maxX: at.x + halfX, minZ: at.z - halfZ, maxZ: at.z + halfZ, maxY: at.y + 1.8 }); // prettier-ignore
      };
      for (const goer of shown.keys()) {
        add(goer, 0.28, 0.28);
        if (goer.bike === null) continue;
        const { yawRad } = goer.bike;
        add(goer.bike, 0.25 + Math.abs(Math.sin(yawRad)) * 0.5, 0.25 + Math.abs(Math.cos(yawRad)) * 0.5); // prettier-ignore
      }
    },
    setShown(want): void {
      if (isUp === want) return;
      isUp = want;
      dots.mesh.visible = want;
      if (want) return;
      for (const goer of [...shown.keys()]) hide(goer);
      bubbles.clear();
      nearest = null;
      folk.mesh.visible = false;
    },
    dispose(): void {
      this.setShown(false);
      onlooker.removeFromParent();
      budget.remove('bridge-folk');
      budget.remove('bridge-folk-far');
      folk.dispose();
      dots.mesh.dispose();
      bubbles.dispose();
    },
  };
}

/** Somebody from two hundred metres off, on foot or on a bicycle. Looks along +z. */
function dot(isRiding: boolean): Steel {
  const steel = new Steel();
  const box = ([x, y, z]: Point, [w, h, d]: Point, hex: number): void => {
    const [a, b, c, e] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
    const ring = (up: number): readonly Point[] => [[a, up, e], [b, up, e], [b, up, c], [a, up, c]]; // prettier-ignore
    steel.walls(ring(y), ring(y + h), hex);
    steel.lid(ring(y + h), hex);
  };
  const up = isRiding ? 0.12 : 0;
  box([0, 0.86 + up, isRiding ? -0.04 : 0], [0.4, 0.56, isRiding ? 0.5 : 0.25], 0xffffff);
  box([0, 1.45 + up, isRiding ? 0.14 : 0], [0.2, 0.25, 0.2], LIMBS);
  box([0, isRiding ? 0.4 : 0, 0], [0.28, isRiding ? 0.6 : 0.86, 0.22], DARK);
  if (isRiding) for (const z of [-0.52, 0.52]) box([0, 0.02, z], [0.06, 0.64, 0.6], DARK);
  return steel;
}

function createDots(material: Material): {
  readonly mesh: BatchedMesh;
  readonly triangles: number;
  write(
    goers: readonly Goer[],
    shown: ReadonlyMap<Goer, unknown>,
    camera: PerspectiveCamera,
    lamp: number,
  ): void;
} {
  const shapes = [dot(false).build().geometry, dot(true).build().geometry];
  const corners = shapes.reduce((sum, shape) => sum + shape.getAttribute('position').count, 0);
  const indices = shapes.reduce((sum, shape) => sum + (shape.index?.count ?? 0), 0);
  const mesh = new BatchedMesh(MOST_GOERS, corners, Math.max(1, indices), material);
  const [onFoot = 0, riding = 0] = shapes.map((shape) => mesh.addGeometry(shape));
  for (const shape of shapes) shape.dispose();
  mesh.frustumCulled = false;
  mesh.sortObjects = false;
  mesh.visible = false;
  const ids: number[] = [];
  const paints = new Map<number, Color>();
  const [matrix, turn, euler] = [new Matrix4(), new Quaternion(), new Euler()];
  const [at, size] = [new Vector3(), new Vector3(1, 1, 1)];
  const lit = new Color();
  const eye = new Vector3();
  let litBy = 1;
  const paintOf = ({ id, kind }: Goer): Color => {
    const had = paints.get(id);
    if (had !== undefined) return had;
    const look = id % LOOKS;
    const { top } = somebody(900 + look * 7 + kind.length * 31, {}, kind !== 'walker');
    const made = new Color(kind === 'racer' || kind === 'runner' ? (JERSEYS[look % JERSEYS.length] ?? 0) : top); // prettier-ignore
    paints.set(id, made);
    return made;
  };
  return {
    mesh,
    triangles: ((indices === 0 ? corners : indices) / 3) * MOST_GOERS * 0.5,
    write(goers, shown, camera, lamp): void {
      camera.getWorldPosition(eye);
      const isDimmed = Math.abs(lamp - litBy) > litBy * 0.05;
      if (isDimmed) litBy = lamp;
      goers.forEach((goer, i) => {
        let id = ids[i];
        if (id === undefined) {
          id = mesh.addInstance(goer.bike === null ? onFoot : riding);
          ids.push(id);
          mesh.setColorAt(id, lit.copy(paintOf(goer)).multiplyScalar(litBy));
        } else if (isDimmed) mesh.setColorAt(id, lit.copy(paintOf(goer)).multiplyScalar(litBy));
        const { x, y, z, yawRad } = goer;
        const isSeen = goer.isOut && !shown.has(goer) && Math.hypot(x - eye.x, z - eye.z) < DOT_M;
        mesh.setVisibleAt(id, isSeen);
        if (!isSeen) return;
        turn.setFromEuler(euler.set(0, yawRad, 0));
        mesh.setMatrixAt(id, matrix.compose(at.set(x, y, z), turn, size));
      });
    },
  };
}
