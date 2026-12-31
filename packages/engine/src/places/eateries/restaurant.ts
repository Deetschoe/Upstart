/**
 * What a restaurant is made of: everything a file in `kitchens/` has to say about one, and how
 * that becomes a room with a door, a menu and somebody who brings the food.
 *
 * The file gives the front, the light, the walls, the furniture, the people and the dishes. What
 * every restaurant has is put in here: the street through the windows, the lampshades, the bell on
 * the counter, the pictures drawn from its dishes, and the service at the table.
 */

import type { PersonId } from '../../people/cast-ids.js';
import type { WorldHost } from '../../runtime/world-layer.js';
import type { Origin } from '../../sights/shapes.js';
import { css, fill, HAND, SANS, write, type ArtName, type ArtPainter } from '../cafe-art.js';
import type { CafeFront, CafePlan } from '../cafe-plan.js';
import type { Ware } from '../catalogue.js';
import type { Paint } from '../place-builder.js';
import type { MovingPart, RoomKit, RoomPerson } from '../room-kit.js';
import { paintDish, pictureOf, type Dish } from './dish.js';
import type { RestaurantId } from './restaurants.js';
import type { Slot } from './slots/slot.js';
import { createTableService, type Show } from './table-service.js';

type Names = Readonly<{ x: number; z: number }>;

export interface Restaurant {
  /** Under the name on the menu. */
  readonly tagline: string;
  readonly hours?: readonly [open: number, close: number];
  /** Dinner, after shutting for the afternoon. */
  readonly again?: readonly [open: number, close: number];
  readonly front: Omit<CafeFront, 'width'>;
  readonly room: {
    readonly size: readonly [width: number, depth: number, height: number];
    readonly walls: Paint;
    /** The lower part of the walls, up to `h`. */
    readonly dado?: Paint & { readonly h: number };
    readonly back?: Paint;
    readonly floor: Paint & { readonly tile: number };
    readonly ceiling: number;
    readonly ambient: readonly [number, number, number];
    /** Each with a shade of this colour under it, unless there is none. */
    readonly shade: number | null;
    readonly lamps: readonly (readonly [x: number, y: number, z: number, reachM: number, power: number, tint?: readonly [number, number, number]])[]; // prettier-ignore
  };
  /** Where to order something to take along. Something to stand at has to be built there. */
  readonly counter: Names;
  /** Where the plates come out, on the floor somebody can walk on. The waiter waits there. */
  readonly pass: Names;
  readonly waiter: { readonly id: PersonId; readonly says: readonly string[] };
  readonly staff: readonly RoomPerson[];
  readonly guests: readonly RoomPerson[];
  /** Up to six, the thing it is known for first: that is the one in the window. */
  readonly dishes: readonly Dish[];
  readonly art?: Partial<Readonly<Record<ArtName, ArtPainter>>>;
  readonly moving?: readonly MovingPart[];
  /** The furniture, all of it: from the counter to the pictures. In as many goes as there are. */
  readonly furnish: readonly ((kit: RoomKit) => void)[];
  /** The one thing there is to do or to look at here. */
  readonly show?: Show;
}

/** The pictures a restaurant has without drawing any: all of them made of its own dishes. */
function artOf(dishes: readonly Dish[]): Partial<Readonly<Record<ArtName, ArtPainter>>> {
  const at = (i: number): Dish => {
    const dish = dishes[i % dishes.length];
    if (dish === undefined) throw new Error('A restaurant has to cook something.');
    return dish;
  };
  const portrait = (i: number, ground: 'body' | 'door' | 'trim'): ArtPainter => {
    return (c, w, h, { plan }) => {
      fill(c, css(plan.front[ground]), 0, 0, w, h);
      fill(c, '#fbf4e2', 5, 5, w - 10, h - 10);
      paintDish(c, at(i), 6, 10, w - 12);
      write(c, at(i).name, w / 2, h - 15, { font: `700 11px ${SANS}`, colour: '#2c2a2b', align: 'center', max: w - 14 }); // prettier-ignore
    };
  };
  const shelf = (from: number): ArtPainter => {
    return (c, w, h) => {
      fill(c, '#f1e2c4', 0, 0, w, h);
      for (let i = 0; i < 4; i += 1) paintDish(c, at(from + i), i * 45 + 1, 3, 46);
    };
  };
  return {
    fascia: (c, w, h, { plan }) => {
      const { ink, ground } = plan.front.sign;
      fill(c, ground, 0, 0, w, h);
      fill(c, ink, 0, h - 4, w, 4);
      paintDish(c, at(0), 12, 2, 74);
      paintDish(c, at(1), w - 86, 2, 74);
      write(c, plan.name, w / 2, h / 2, { font: `700 48px ${LETTERS[plan.front.lettering]}`, colour: ink, align: 'center', max: w - 196 }); // prettier-ignore
    },
    menu: (c, w, h, { plan }) => {
      fill(c, css(plan.front.trim), 0, 0, w, h);
      fill(c, '#1f2527', 5, 5, w - 10, h - 10);
      dishes.slice(0, 6).forEach((dish, i) => {
        const [x, y] = [10 + (i % 3) * 80, 9 + Math.floor(i / 3) * 73];
        fill(c, '#f4ead2', x, y, 74, 68);
        paintDish(c, dish, x + 9, y - 1, 56);
        write(c, `$${String(dish.price)}`, x + 37, y + 59, { font: `800 14px ${SANS}`, colour: '#a5301e', align: 'center', max: 70 }); // prettier-ignore
      });
    },
    board: (c, w, h, { plan }) => {
      const { ink, ground } = plan.front.sign;
      fill(c, ground, 0, 0, w, h);
      c.strokeStyle = ink;
      c.lineWidth = 3;
      c.strokeRect(5, 5, w - 10, h - 10);
      paintDish(c, at(0), 16, 6, 64);
      write(c, plan.name, w / 2, 80, { font: `700 16px ${LETTERS[plan.front.lettering]}`, colour: ink, align: 'center', max: w - 18 }); // prettier-ignore
      write(c, `$${String(at(0).price)}`, w / 2, 97, { font: `800 14px ${SANS}`, colour: ink, align: 'center', max: w - 18 }); // prettier-ignore
    },
    poster: portrait(0, 'door'),
    posterTwo: portrait(2, 'body'),
    strip: shelf(0),
    stripTwo: shelf(2),
  };
}

const LETTERS = Object.freeze({
  hand: HAND,
  sans: SANS,
  serif: "Georgia,'Times New Roman',serif",
  mono: "ui-monospace,'SF Mono',Menlo,Consolas,monospace",
});

const wareOf = (dish: Dish): Ware => ({
  item: itemOf(dish),
  name: dish.name,
  line: dish.line,
  price: dish.price,
  picture: pictureOf(dish),
});
export const isDrink = ({ sips, isSoup }: Dish): boolean => sips === true && isSoup !== true;
/** What it is in the bag. There a hot chocolate is a cup, and only what goes to the head a can. */
export const itemOf = (dish: Dish): 'food' | 'drink' | 'coffee' =>
  !isDrink(dish) ? 'food' : dish.isStrong === true ? 'drink' : 'coffee';

const WALL_PIECE_M = 1;

function shell(kit: RoomKit, { room }: Restaurant): void {
  const { b } = kit;
  const { width, depth, height } = kit.plan.size;
  const { walls, dado, back = walls } = room;
  kit.shopfront(walls);
  const wall = (which: 'back' | 'west' | 'east', wide: number, paint: Paint): void => {
    kit.onWall(which, () => {
      const low = which === 'back' && room.back !== undefined ? undefined : dado;
      b.tiledPanel(0, low?.h ?? 0, 0, wide, height - (low?.h ?? 0), WALL_PIECE_M, paint);
      if (low === undefined) return;
      b.tiledPanel(0, 0, 0, wide, low.h, low.h, low);
      b.box(0, low.h - 0.02, 0.015, wide, 0.05, 0.03, { hex: kit.plan.front.trim });
    });
  };
  wall('back', width, back);
  wall('west', depth, walls);
  wall('east', depth, walls);
  kit.ceiling(room.ceiling);
  if (room.shade === null) return;
  // What is lower than this is the light of a fire or a tank, and has no shade over it.
  for (const [x, y, z] of room.lamps) if (y > 1.6) kit.pendant(x, z, y, room.shade);
}

export function planOf(what: Restaurant, { id, name, frontM }: Slot): CafePlan {
  const { size, floor, ambient, lamps } = what.room;
  const [width, depth, height] = size;
  const last = what.furnish.length - 1;
  const plan: CafePlan = Object.freeze({
    id: id as RestaurantId,
    name,
    size: { width, depth, height },
    ambient,
    lamps: lamps.map(([x, y, z, reachM, power, tint = [1, 0.86, 0.66]]) => ({ x, y, z, reachM, power, tint })), // prettier-ignore
    counter: { ...what.counter, reachM: 1.35 },
    counterPrompt: 'to order',
    staff: what.staff,
    guests: what.guests,
    tagline: what.tagline,
    menu: what.dishes.map(wareOf),
    front: { width: frontM, ...what.front },
    art: { ...artOf(what.dishes), ...what.art },
    ...(what.moving === undefined ? {} : { moving: what.moving }),
    ...(what.hours === undefined ? {} : { hours: what.hours }),
    ...(what.again === undefined ? {} : { again: what.again }),
    servesAtTable: true,
    selfService: (host: WorldHost, origin: Origin) =>
      createTableService({ host, origin, what, plan }),
    furnish: (kit: RoomKit) => {
      shell(kit, what);
    },
    furnishMore: what.furnish.map((some, i) => (kit: RoomKit) => {
      some(kit);
      if (i === last) kit.floor(floor.tile, floor);
    }),
  });
  return plan;
}
