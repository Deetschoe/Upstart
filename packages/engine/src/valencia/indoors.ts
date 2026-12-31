/**
 * What goes on in the rooms of the street: bakers at their bench, dumplings being folded, the
 * steam over everything, and food that is eaten where it was bought. The ice cream shop, where
 * it is mostly people, is `scoops-room.ts`.
 *
 * The walls, the counters and who stands at them are `places/eateries/`. This is only what moves.
 * Everything in here is in the room's own metres, with the door at nought.
 */

import type { BufferGeometry, Camera, Mesh } from 'three';

import { BENCH, OVEN, PIZZA_SPOT } from '../places/eateries/arizmendi.js';
import { FOLDING, STACKS, STOVE_Y, TABLES } from '../places/eateries/dumpling-story.js';
import { chilliDish, dumpling, sliceInPaper, steamer, STEAMER_M, steamerLid } from '../places/eateries/food.js'; // prettier-ignore
import { DOORS } from '../places/doors.js';
import { isEatery, type EateryId } from '../places/eateries.js';
import { PlaceBuilder, type Point } from '../places/place-builder.js';
import { pastRunway } from '../places/short-money.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { createTasting, type Morsel } from '../sights/bite.js';
import { ball, lathe, meshOf, strut } from '../sights/shapes.js';
import { noise, playSound, sound } from '../sights/sounds.js';

import { figureOf, buildFigure, type Clothes, type Figure } from './folk-shapes.js';
import { createFolk, type Actor, type Folk } from './folk.js';
import { paint } from './shopfront.js';
import { everySo, reach, smooth, stand } from './poses.js';
import { scoops } from './scoops-room.js';
import { createSteam, type Steam } from './steam.js';

/** Where every room is, as in `places-layer.ts`. */
const ROOM_Y = -120;
const SLICE_DOLLARS = 5;
const BASKET_DOLLARS = 12;
/** From paying to the basket being put down. */
const KITCHEN_S = 3.2;
const LID_S = 0.9;
const IN_A_BASKET = 6;

/** What the layer knows every frame. */
export interface IndoorsNow {
  readonly deltaS: number;
  readonly held: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  readonly camera: Camera;
  /** How many times brighter paint has to be to look lit in the light there is. */
  readonly boost: number;
}

export interface Indoors {
  step(now: IndoorsNow): void;
  prompt(): string | null;
  interact(): boolean;
  dispose(): void;
}

/** One of the rooms, while somebody is in it. */
export interface Room {
  step(now: IndoorsNow, x: number, z: number): void;
  prompt(): string | null;
  interact(): boolean;
  close(): void;
}

const hiss = (): Float32Array =>
  sound('steam-hiss', 1.1, () => {
    const [air, low] = [noise(0.12), noise(0.6)];
    return (t) => (air() * 0.7 + low() * 0.5) * Math.min(1, t * 14) * Math.exp(-t * 3.4);
  });
const thump = (): Float32Array =>
  sound('dough-thump', 0.26, () => {
    const flour = noise(0.72);
    return (t) =>
      Math.sin(2 * Math.PI * (96 - t * 120) * t) * Math.exp(-t * 26) * 0.8 +
      flour() * Math.exp(-t * 38) * 0.7;
  });
const clack = (): Float32Array =>
  sound('bamboo-clack', 0.16, () => {
    const dry = noise(0.4);
    return (t) =>
      (Math.sin(2 * Math.PI * 620 * t) * 0.5 + Math.sin(2 * Math.PI * 940 * t) * 0.3) *
        Math.exp(-t * 48) +
      dry() * Math.exp(-t * 90) * 0.5;
  });

/** White from neck to knee, with something of their own showing at the collar. */
const WHITES = Object.freeze({ under: 0xf4efe2, legs: 0x39424d, shoes: 0x23262a, shortSleeves: true }); // prettier-ignore
const BAKER: Clothes = { ...WHITES, skin: 0x9a6440, hair: 0x1c1a1c, cut: 'bun', top: 0xf4efe2, scarf: 0xb5382a }; // prettier-ignore
const OVENS: Clothes = { ...WHITES, skin: 0xe0ac7e, hair: 0x8a5a30, cut: 'beanie', hat: 0x2f6b4c, beard: true, top: 0xf4efe2 }; // prettier-ignore
const FOLDER: Clothes = { ...WHITES, skin: 0xf0c8a0, hair: 0x2a1d18, cut: 'bun', top: 0xf4efe2, scarf: 0xb3271f }; // prettier-ignore
const STEAMS: Clothes = { ...WHITES, skin: 0xe0ac7e, hair: 0x1c1a1c, cut: 'cap', hat: 0xb3271f, top: 0xf4efe2 }; // prettier-ignore

const peel = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      strut(b, [0, 0, -0.35], [0, 0, 0.95], 0.035, paint(0xc79a5c));
      b.box(0, -0.012, 1.18, 0.34, 0.02, 0.46, paint(0xdcb27a));
      ball(b, 0, 0.07, 1.18, [0.13, 0.09, 0.13], paint(0xb8692f), 9, 5);
      b.box(0, 0.145, 1.18, 0.15, 0.012, 0.02, paint(0xf3e2c0));
    },
  ]);
const lid = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      lathe(b, 0, 0, 0, [[0.15, 0], [0.15, 0.024], [0.1, 0.05], [0, 0.062]], (ring, side) => paint((side + ring) % 2 === 0 ? 0xe6bb78 : 0xb98544), 14); // prettier-ignore
      b.box(0, 0.06, 0, 0.05, 0.03, 0.014, paint(0xa8763a));
    },
  ]);
const dough = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      ball(b, 0, 0.05, 0, [0.15, 0.07, 0.12], paint(0xf6e9cc), 9, 5);
    },
  ]);

const built = (make: (b: PlaceBuilder) => void): BufferGeometry => {
  const b = new PlaceBuilder();
  make(b);
  return b.build();
};
const cornersOf = (geometry: BufferGeometry): number =>
  geometry.index?.count ?? geometry.getAttribute('position').count;

/** The fullest room is the ice cream shop. */
const MOST_CORNERS = 100_000;

/** What every room works with. Stands at the origin of the room it is in. */
export class Kitchen {
  readonly steam: Steam;
  private readonly folk: Folk;
  private readonly actors: Actor[] = [];
  private readonly own: Mesh[] = [];
  readonly tasting;
  t = 0;

  constructor(
    readonly host: WorldHost,
    readonly at: { readonly x: number; readonly y: number; readonly z: number },
  ) {
    const { budget, materials } = host;
    this.folk = createFolk(materials.get('sights'), { x: 0, z: 0 }, MOST_CORNERS);
    this.folk.mesh.receiveShadow = false;
    budget.addMergedStatic('eatery-folk', this.folk.mesh, 'who works in the kitchen');
    this.steam = createSteam(materials.get('tyre-smoke'), 'eatery-steam');
    budget.addMergedStatic('eatery-steam', this.steam.mesh, 'steam over the food');
    this.tasting = createTasting(host, 'eatery');
    for (const mesh of this.tasting.meshes) {
      budget.addMergedStatic(mesh.name, mesh, 'what is on its way to the mouth');
    }
  }

  add(figure: Figure, x: number, y: number, z: number, yawRad: number, size = 1): Actor {
    const actor = this.folk.add(figure, size);
    if (actor === null) throw new Error('No room in the kitchen for one more.');
    this.actors.push(actor);
    actor.yawRad = yawRad;
    actor.isShown = true;
    this.put(actor, x, y, z);
    return actor;
  }

  put(actor: Actor, x: number, y: number, z: number): void {
    [actor.x, actor.y, actor.z] = [this.at.x + x, this.at.y + y, this.at.z + z];
  }

  /** A mesh of its own, at the origin of the room and lit as the furniture is. */
  hang(name: string, geometry: BufferGeometry): Mesh {
    const mesh = meshOf(this.host, name, geometry, this.at);
    mesh.visible = false;
    this.own.push(mesh);
    this.host.budget.addMergedStatic(name, mesh, 'food on the table');
    return mesh;
  }

  puff(x: number, y: number, z: number, size?: number, alpha?: number): void {
    this.steam.puff(this.at.x + x, this.at.y + y, this.at.z + z, size, alpha);
  }

  /** Quieter the further off it is. */
  play(samples: Float32Array, gain: number, awayM: number): void {
    playSound(this.host.mixer, samples, gain / (1 + awayM * awayM * 0.12));
  }

  eat(morsel: Morsel, [x, y, z]: Point): void {
    this.tasting.start(morsel, [this.at.x + x, this.at.y + y, this.at.z + z]);
  }

  /** Pays, or is told no. */
  pays(dollars: number, place: EateryId): boolean {
    const { host } = this;
    if (!host.wallet.spend(dollars)) {
      host.mixer.cue('refused');
      host.note(pastRunway(dollars, host.wallet.dollars));
      host.haptics.play('menuMove');
      return false;
    }
    host.mixer.cue('till');
    host.emit({ kind: 'buy', item: 'food', place });
    return true;
  }

  step(now: IndoorsNow, isSeated: boolean): void {
    const { deltaS, held, x, z, headingRad, camera, boost } = now;
    this.t += deltaS;
    for (const actor of this.actors) this.folk.tint(actor, boost, boost, boost);
    // A head at a table is lower than one in the street.
    const y = now.y - (isSeated ? 0.34 : 0);
    this.tasting.step({ deltaS, elapsedS: this.t, held, x, y, z, headingRad, steerX: 0, steerZ: 0, speedMps: 0, onFoot: true, night: false, boost, skyMs: 0, camera: camera as never }); // prettier-ignore
    this.steam.step(deltaS, camera);
    this.folk.write(x, z);
  }

  close(): void {
    const { budget } = this.host;
    this.tasting.stop();
    for (const mesh of [this.folk.mesh, this.steam.mesh, ...this.tasting.meshes, ...this.own]) {
      budget.remove(mesh.name);
    }
    for (const mesh of this.own) mesh.geometry.dispose();
    for (const mesh of this.tasting.meshes) mesh.geometry.dispose();
    this.folk.dispose();
    this.steam.dispose();
  }
}

/** Something that comes round every so often, on average `everyS` apart. */
function owed(everyS: number): (deltaS: number) => boolean {
  let left = Math.random() * everyS;
  return (deltaS) => {
    left -= deltaS;
    if (left > 0) return false;
    left = everyS * (0.7 + Math.random() * 0.6);
    return true;
  };
}

function bakery(kitchen: Kitchen): Room {
  const kneader = kitchen.add(buildFigure(BAKER), BENCH.x - 0.35, 0, BENCH.z + 0.82, Math.PI);
  const ovens = kitchen.add(buildFigure(OVENS), OVEN.x + 0.12, 0, 7.62, 0);
  const board = kitchen.add(peel(), OVEN.x + 0.12, 1.2, 7.7, 0);
  const lump = kitchen.add(dough(), BENCH.x - 0.35, 0.92, BENCH.z + 0.32, 0);
  const morsel: Morsel = { shape: built(sliceInPaper), crumbs: 0xe3a552, how: 'bite' };
  const fromRolls = owed(0.5);
  const fromOven = owed(0.32);
  const fromSlices = owed(0.42);
  let beat = 0;
  let isNear = false;

  return {
    step({ deltaS }, x, z): void {
      const { t } = kitchen;
      // Heel of the hand down and away, fold it back, a quarter turn; then a breath.
      const works = t % 15 < 12;
      const push = works ? Math.sin(t * 4.4) : -1;
      stand(kneader.pose, t, 1);
      kneader.pose.lean = 0.24 + push * 0.09;
      kneader.pose.up = works ? 0.32 : -0.05;
      kneader.pose.look = works ? 0 : Math.sin(t) * 0.5;
      for (const arm of [kneader.pose.left, kneader.pose.right]) {
        reach(arm, 0.34 + push * 0.08, 0.36 + push * 0.03, kneader.pose.lean);
        arm.turn = 0.22;
      }
      lump.yawRad = Math.floor((t * 4.4) / (Math.PI * 2)) * 1.4;
      kitchen.put(lump, BENCH.x - 0.35, 0.92 - Math.max(0, push) * 0.02, BENCH.z + 0.32 - push * 0.03); // prettier-ignore
      const now = Math.floor((t * 4.4 - Math.PI / 2) / (Math.PI * 2));
      if (works && now !== beat) {
        beat = now;
        kitchen.play(thump(), 0.16, Math.hypot(x - BENCH.x, z - BENCH.z));
      }

      // In with the long board, out with it, and a look at the colour in between.
      const inside = smooth(everySo(t, 7.5, 0.62));
      stand(ovens.pose, t, 4);
      ovens.pose.lean = 0.06 + inside * 0.2;
      ovens.pose.look = 0;
      ovens.pose.up = 0.05;
      reach(ovens.pose.right, 0.3 + inside * 0.16, 0.2, ovens.pose.lean);
      reach(ovens.pose.left, 0.42 + inside * 0.12, 0.17, ovens.pose.lean);
      ovens.pose.left.turn = 0.5;
      ovens.pose.right.turn = 0.2;
      kitchen.put(board, OVEN.x + 0.12, 1.24, 7.52 + inside * 0.42);

      if (fromRolls(deltaS)) kitchen.puff(1.3 + (Math.random() - 0.5) * 0.6, 1.55, 5.2, 0.05, 0.26);
      if (fromSlices(deltaS)) kitchen.puff(PIZZA_SPOT.x + 0.45, 1.1, 5.15, 0.06, 0.22);
      if (fromOven(deltaS))
        kitchen.puff(OVEN.x + (Math.random() - 0.5) * 1.8, 1.5, 8.7, 0.07, 0.22);
      isNear = Math.hypot(x - PIZZA_SPOT.x, z - PIZZA_SPOT.z) < PIZZA_SPOT.reachM;
    },
    prompt: () => isNear && !kitchen.tasting.busy ? `to have a slice $${String(SLICE_DOLLARS)}` : null, // prettier-ignore
    interact(): boolean {
      if (!isNear) return false;
      if (kitchen.tasting.busy) return true;
      if (!kitchen.pays(SLICE_DOLLARS, 'arizmendi')) return true;
      kitchen.eat(morsel, [PIZZA_SPOT.x + 0.1, 1.1, 5.05]);
      kitchen.puff(PIZZA_SPOT.x + 0.1, 1.15, 5, 0.09, 0.4);
      kitchen.host.eat?.({ item: 'food', name: 'Pizza', dollars: SLICE_DOLLARS });
      return true;
    },
    close(): void {
      morsel.shape.dispose();
    },
  };
}

type Course = 'none' | 'coming' | 'covered' | 'open';

function dumplings(kitchen: Kitchen): Room {
  const folder = kitchen.add(buildFigure(FOLDER), FOLDING.x, 0, FOLDING.z + 0.72, Math.PI);
  const steams = kitchen.add(buildFigure(STEAMS), 1, 0, 9.22, Math.PI);
  const big = STACKS[1];
  const topOf = (high: number): number => STOVE_Y + 0.05 + high * STEAMER_M;
  const bigLid = kitchen.add(lid(), big.x, topOf(big.high), big.z, 0);

  // The basket on the player's table, the dumplings last, so that fewer of them can be drawn.
  const withDip = (full: number) => (b: PlaceBuilder): void => {
    chilliDish(b, 0.2, 0, -0.14);
    steamer(b, 0, 0, 0, { full });
  }; // prettier-ignore
  const bare = built(withDip(0));
  const basket = kitchen.hang('eatery-basket', built(withDip(IN_A_BASKET)));
  const own = kitchen.hang('eatery-lid', built((b) => { steamerLid(b, 0, 0, 0); })); // prettier-ignore
  const none = cornersOf(bare);
  const each = (cornersOf(basket.geometry) - none) / IN_A_BASKET;
  bare.dispose();
  const morsel: Morsel = { shape: built((b) => { dumpling(b, 0, 0, 0, 0.042); }), crumbs: 0xe2c98f, how: 'bite' }; // prettier-ignore

  const fromStacks = owed(0.16);
  const fromMine = owed(0.3);
  const fromTheirs = owed(0.6);
  let course: Course = 'none';
  let sinceS = 0;
  let left = 0;
  /** The table the player is at, by its place in `TABLES`. */
  let table = -1;
  let wasUp = false;

  const seatedAt = (): boolean => kitchen.host.room?.()?.seatM === 0;
  const spot = (): readonly [number, number] => {
    const one = TABLES[table];
    return one === undefined ? [0, 0] : [one.x + one.chair * 0.06, one.z - 0.03];
  };
  function clear(): void {
    course = 'none';
    basket.visible = own.visible = false;
  }

  return {
    step({ deltaS }, x, z): void {
      const { t } = kitchen;
      // A skin from the pile, a spoon in it, round and round with the thumbs, and onto the board.
      const at = t % 5.2;
      const pleats = at > 1.2 && at < 4;
      const away = smooth(Math.min(at, 1.2 - at) * 2.4) - smooth(Math.min(at - 4, 5.2 - at) * 2.4);
      stand(folder.pose, t, 2);
      folder.pose.lean = 0.2;
      folder.pose.up = 0.34;
      folder.pose.look = pleats ? 0 : -away * 0.35;
      const quick = pleats ? Math.sin(t * 13) * 0.022 : 0;
      reach(folder.pose.left, 0.35 + quick, 0.3, 0.2);
      reach(folder.pose.right, 0.35 - quick, 0.3 + (away < 0 ? 0.05 : 0), 0.2);
      folder.pose.left.turn = 0.52;
      folder.pose.right.turn = 0.52 - Math.abs(away) * 0.95;

      // The tallest stack is looked into now and then.
      const lifted = smooth(everySo(t + 3, 9, 0.34));
      const isUp = lifted > 0.3;
      stand(steams.pose, t, 6);
      steams.pose.lean = 0.05 + lifted * 0.08;
      steams.pose.look *= 1 - lifted;
      reach(steams.pose.right, 0.24 + lifted * 0.2, 0.36 - lifted * 0.46, steams.pose.lean);
      reach(steams.pose.left, 0.3, 0.38, steams.pose.lean);
      kitchen.put(bigLid, big.x - lifted * 0.05, topOf(big.high) + lifted * 0.24, big.z + lifted * 0.1); // prettier-ignore
      const far = Math.hypot(x - big.x, z - big.z);
      if (isUp !== wasUp) {
        wasUp = isUp;
        if (!isUp) kitchen.play(clack(), 0.3, far);
        else {
          kitchen.play(hiss(), 0.34, far);
          for (let k = 0; k < 9; k += 1) kitchen.puff(big.x, topOf(big.high), big.z, 0.11, 0.42);
        }
      }
      if (fromStacks(deltaS)) {
        const one = STACKS[Math.floor(Math.random() * STACKS.length)] ?? big;
        kitchen.puff(one.x, topOf(one.high) + 0.05, one.z, 0.08, 0.3);
      }
      const theirs = TABLES[1];
      if (fromTheirs(deltaS)) kitchen.puff(theirs.x, 0.84, theirs.z, 0.05, 0.22);

      sinceS += deltaS;
      const isSeated = seatedAt();
      if (!isSeated) {
        if (course !== 'none') clear();
        table = -1;
        return;
      }
      if (table < 0) {
        const away = TABLES.map((one) => Math.hypot(one.x + one.chair * 0.72 - x, one.z - z));
        table = away.indexOf(Math.min(...away));
      }
      const [tx, tz] = spot();
      const { x: ox, y: oy, z: oz } = kitchen.at;
      if (course === 'coming' && sinceS > KITCHEN_S) {
        course = 'covered';
        left = IN_A_BASKET;
        basket.geometry.setDrawRange(0, Infinity);
        kitchen.play(clack(), 0.5, 0);
        kitchen.host.mixer.cue('crockery', { strength: 0.5 });
      }
      basket.visible = course === 'covered' || course === 'open';
      own.visible = basket.visible;
      if (!basket.visible) return;
      basket.position.set(ox + tx, oy + 0.757, oz + tz);
      const off = course === 'open' ? smooth(sinceS / LID_S) : 0;
      const side = TABLES[table]?.chair ?? 1;
      own.position.set(ox + tx - off * side * 0.24, oy + 0.757 + STEAMER_M * (1 - off) + Math.sin(off * Math.PI) * 0.2, oz + tz - off * 0.17); // prettier-ignore
      if (left > 0 && fromMine(deltaS)) kitchen.puff(tx, 0.85, tz, 0.06, course === 'open' ? 0.3 : 0.14); // prettier-ignore
    },
    prompt(): string | null {
      if (table < 0 || kitchen.tasting.busy) return null;
      if (course === 'none') return `to have a basket $${String(BASKET_DOLLARS)}`;
      if (course === 'covered') return 'to lift the lid';
      return course === 'open' && sinceS > LID_S ? 'to eat one' : null;
    },
    interact(): boolean {
      if (table < 0) return false;
      if (kitchen.tasting.busy || course === 'coming') return true;
      const [tx, tz] = spot();
      if (course === 'none') {
        if (kitchen.pays(BASKET_DOLLARS, 'dumpling-story')) [course, sinceS] = ['coming', 0];
      } else if (course === 'covered') {
        [course, sinceS] = ['open', 0];
        kitchen.play(hiss(), 0.45, 0);
        kitchen.host.haptics.play('eat');
        for (let k = 0; k < 14; k += 1) kitchen.puff(tx, 0.84, tz, 0.1, 0.46);
      } else {
        left -= 1;
        basket.geometry.setDrawRange(0, none + each * left);
        kitchen.eat(morsel, [tx, 0.82, tz]);
        kitchen.puff(tx, 0.84, tz, 0.07, 0.36);
        // The six of them are one meal.
        if (left === 0) {
          kitchen.host.eat?.({ item: 'food', name: 'Soup dumplings', dollars: BASKET_DOLLARS });
          clear();
        }
      }
      return true;
    },
    close(): void {
      morsel.shape.dispose();
    },
  };
}

const ROOMS: Readonly<Record<EateryId, (kitchen: Kitchen) => Room>> = Object.freeze({
  arizmendi: bakery,
  'dumpling-story': dumplings,
  'garden-creamery': scoops,
});

export function createIndoors(host: WorldHost): Indoors {
  let open: { readonly id: EateryId; readonly kitchen: Kitchen; readonly room: Room } | null = null;

  function close(): void {
    open?.room.close();
    open?.kitchen.close();
    open = null;
  }

  return {
    step(now): void {
      const room = host.room?.() ?? null;
      const id = room === null ? undefined : room.id;
      if (open !== null && open.id !== id) close();
      if (id === undefined || !isEatery(id)) return;
      if (open === null) {
        const door = DOORS.find((one) => one.id === id);
        if (door === undefined) return;
        const kitchen = new Kitchen(host, { x: door.x, y: ROOM_Y, z: door.z });
        open = { id, kitchen, room: ROOMS[id](kitchen) };
      }
      const { kitchen } = open;
      open.room.step(now, now.x - kitchen.at.x, now.z - kitchen.at.z);
      kitchen.step(now, room?.seatM === 0);
    },
    prompt: () => open?.room.prompt() ?? null,
    interact: () => open?.room.interact() ?? false,
    dispose: close,
  };
}
