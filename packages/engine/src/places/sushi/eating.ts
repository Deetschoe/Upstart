/**
 * Eating sushi: the board on the table or held out in front, and a pair of chopsticks that takes
 * one piece after the other up from it. Two small meshes, there only while there is a meal.
 */

import type { BufferGeometry, Mesh } from 'three';

import { playNotes, type PhoneNote } from '../../audio/phone-sound.js';
import type { HandsAt } from '../../character/hand-pose.js';
import type { WorldFrame, WorldHost } from '../../runtime/world-layer.js';
import { meshOf } from '../../sights/shapes.js';
import { PlaceBuilder, type Point } from '../place-builder.js';
import type { SushiKind } from './kinds.js';
import { biteOf, chopsticks, piecesOf, served } from './pieces.js';

/** Two pieces are taken slowly. A whole roll is not. */
const SLOW_S = 1.15;
const QUICK_S = 0.62;
const SLOW_UP_TO = 2;
/** Of the time a piece takes: down to the board, up to the mouth, and gone. */
const TAKEN = 0.3;
const EATEN = 0.78;
/** How high a mouth is over the feet, standing and on a stool. */
const MOUTH_M = 1.5;
const SEATED_MOUTH_M = 1.2;
/** A board that is held, from the feet: to the right, or the camera behind sees only his back. */
const HELD = Object.freeze({ rightM: 0.3, upM: 1.08, aheadM: 0.38 });
/** Under the near end of it, for the hand that holds it. */
const HOLDS = Object.freeze({ rightM: 0.12, upM: 1.06, aheadM: 0.32 });
/** Where the sticks are gripped, from their tips. */
const GRIP = Object.freeze({ rightM: 0.11, upM: 0.085, aheadM: -0.05 });

const click = (atS: number, hz: number, gain: number): PhoneNote => ({
  of: 'wood',
  atS,
  hz,
  longS: 0.022,
  gain,
});
/** Put down on wood: the board, and the two sticks beside it. */
const SERVED_NOTES = Object.freeze([
  { of: 'wood', atS: 0, hz: 240, longS: 0.07, gain: 0.2, toHz: 170 } as const,
  click(0.09, 1900, 0.07),
  click(0.14, 2200, 0.05),
]);
const TAKEN_NOTES = Object.freeze([click(0, 2100, 0.07), click(0.035, 2500, 0.05)]);

export interface SushiMeal {
  readonly busy: boolean;
  /** On the sticks, and on the board when there is no table for it. */
  readonly hands: HandsAt | null;
  /** It is put on the counter, and will be the next thing out of the bag but for those before. */
  serve(kind: SushiKind, at: Point): void;
  /** Off the counter: whoever bought it has it now. */
  takeUp(): void;
  /**
   * @param shown False for somebody who cannot be watched at it.
   * @param table Where the board goes, or `null` to hold it.
   */
  start(shown: boolean, table: Point | null): void;
  step(frame: WorldFrame): void;
  stop(): void;
  dispose(): void;
}

interface Meal {
  readonly pieces: number;
  readonly eachS: number;
  readonly table: Point | null;
  /** Where each piece lay on the board, and how much of the sticks' shape is it. */
  readonly bites: readonly { readonly at: Point; readonly from: number; readonly count: number }[];
  /** How much of the board's shape there is with so many pieces left. */
  readonly left: readonly number[];
  atS: number;
  taken: number;
  eaten: number;
}

const ease = (t: number): number => t * t * (3 - 2 * t);

export function createSushiMeal(host: WorldHost): SushiMeal {
  const { budget } = host;
  /** In the order they were bought, which is the order they come out again. */
  const bought: SushiKind[] = [];
  let dish: Mesh | null = null;
  let board: Mesh | null = null;
  let sticks: Mesh | null = null;
  let meal: Meal | null = null;
  let hands: HandsAt | null = null;

  const show = (name: string, geometry: BufferGeometry): Mesh => {
    const mesh = meshOf(host, name, geometry, { x: 0, y: 0, z: 0 });
    // Moved every frame, and small enough to be drawn wherever it is.
    mesh.frustumCulled = false;
    budget.addMergedStatic(name, mesh, 'sushi on its board, or the chopsticks');
    return mesh;
  };
  const clear = (mesh: Mesh | null): void => {
    if (mesh === null) return;
    budget.remove(mesh.name);
    mesh.geometry.dispose();
  };

  const takeUp = (): void => {
    clear(dish);
    dish = null;
  };
  const stop = (): void => {
    clear(board);
    clear(sticks);
    board = sticks = null;
    meal = null;
    hands = null;
  };

  return {
    get busy(): boolean {
      return meal !== null;
    },
    get hands(): HandsAt | null {
      return hands;
    },

    serve(kind, at): void {
      takeUp();
      bought.push(kind);
      const b = new PlaceBuilder();
      served(b, kind);
      dish = show('sushi-dish', b.build());
      dish.position.set(...at);
      // Turned to whoever ordered it.
      dish.rotation.y = Math.PI;
      playNotes(SERVED_NOTES);
    },
    takeUp,

    start(shown, table): void {
      stop();
      const kind = bought.shift() ?? 'salmon-nigiri';
      if (!shown) return;
      const pieces = piecesOf(kind);
      const whole = new PlaceBuilder();
      const left: number[] = [];
      served(whole, kind, (count) => {
        left[count] = whole.triangles * 3;
      });
      const pinch = new PlaceBuilder();
      const bites = Array.from({ length: pieces }, (_, i) => {
        const from = pinch.triangles * 3;
        chopsticks(pinch);
        const at = biteOf(pinch, kind, i);
        return { at, from, count: pinch.triangles * 3 - from };
      });
      board = show('sushi-board', whole.build());
      sticks = show('sushi-sticks', pinch.build());
      board.visible = sticks.visible = false;
      const eachS = pieces <= SLOW_UP_TO ? SLOW_S : QUICK_S;
      meal = { pieces, eachS, table, bites, left, atS: 0, taken: 0, eaten: 0 };
      playNotes(SERVED_NOTES);
    },

    step({ player, deltaS, held }): void {
      if (meal === null || board === null || sticks === null) return;
      if (!player.alive || player.mode !== 'onFoot') {
        stop();
        return;
      }
      if (!held) meal.atS += deltaS;
      const index = Math.floor(meal.atS / meal.eachS);
      const bite = meal.bites[index];
      if (bite === undefined) {
        stop();
        return;
      }
      const t = meal.atS / meal.eachS - index;
      const [sin, cos] = [Math.sin(player.headingRad), Math.cos(player.headingRad)];
      const { x, y, z, headingRad } = player;
      const offBy = (at: Point, rightM: number, upM: number, aheadM: number): Point => [
        at[0] + sin * aheadM - cos * rightM,
        at[1] + upM,
        at[2] + cos * aheadM + sin * rightM,
      ];
      const feet: Point = [x, y, z];
      board.position.set(...(meal.table ?? offBy(feet, HELD.rightM, HELD.upM, HELD.aheadM)));
      board.rotation.y = headingRad + Math.PI;
      board.visible = true;

      const gone = t > TAKEN ? index + 1 : index;
      if (gone > meal.taken) {
        meal.taken = gone;
        playNotes(TAKEN_NOTES);
      }
      board.geometry.setDrawRange(0, meal.left[meal.pieces - gone] ?? 0);

      const [bx, by, bz] = bite.at;
      const [bs, bc] = [Math.sin(board.rotation.y), Math.cos(board.rotation.y)];
      const from: Point = [
        board.position.x + bx * bc + bz * bs,
        board.position.y + by,
        board.position.z - bx * bs + bz * bc,
      ];
      const mouth = offBy(feet, 0.05, meal.table === null ? MOUTH_M : SEATED_MOUTH_M, 0.2);
      // Down with nothing in them, then up with it.
      const up = t < TAKEN ? 1 - ease(t / TAKEN) : ease(Math.min(1, (t - TAKEN) / (EATEN - TAKEN)));
      const arc = Math.sin(up * Math.PI) * 0.07;
      sticks.position.set(
        from[0] + (mouth[0] - from[0]) * up,
        from[1] + (mouth[1] - from[1]) * up + arc,
        from[2] + (mouth[2] - from[2]) * up,
      );
      sticks.rotation.y = headingRad + Math.PI;
      const { x: tipX, y: tipY, z: tipZ } = sticks.position;
      hands = {
        right: offBy([tipX, tipY, tipZ], GRIP.rightM, GRIP.upM, GRIP.aheadM),
        left: meal.table === null ? offBy(feet, HOLDS.rightM, HOLDS.upM, HOLDS.aheadM) : null,
      };
      sticks.visible = true;
      const isHeld = t > TAKEN && t < EATEN;
      const bare = STICKS_VERTICES;
      sticks.geometry.setDrawRange(bite.from, isHeld ? bite.count : bare);
      if (t >= EATEN && meal.eaten <= index) {
        meal.eaten = index + 1;
        if (index > 0 && !host.mixer.cue('eat', { strength: 0.6 }))
          host.mixer.play('eat', { gain: 0.5 });
      }
    },

    stop,
    dispose(): void {
      takeUp();
      stop();
    },
  };
}

/** How much of every bite's shape is the chopsticks, which are drawn first. */
const STICKS_VERTICES = ((): number => {
  const b = new PlaceBuilder();
  chopsticks(b);
  return b.triangles * 3;
})();
