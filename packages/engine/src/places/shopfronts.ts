/**
 * A shop from the pavement: one mesh of paint and pictures, and one of the café's own art.
 *
 * Each front is a panel a hand's width proud of the wall it is hung on, tall enough to cover
 * whatever that wall had there, and stopping below the first floor. It is built round its own
 * door, at the foot of the wall and facing +z; the mesh is what is moved and turned.
 */

import type { Blocker } from '../world/blockers.js';
import { DOOR_H, DOOR_W, HEAD, SILL } from './door-leaf.js';
import { beside, type PlaceId, type WallFoot } from './doors.js';
import { PlaceBuilder, type Built, type Paint, type Point } from './place-builder.js';

/** What a front looks like, on the street and from behind. */
export interface FrontLook {
  /** Metres of wall. */
  readonly width: number;
  readonly body: number;
  readonly trim: number;
  readonly door: number;
  /** Two stripe colours, or `null` for a front without awnings. */
  readonly awning: readonly [number, number] | null;
  /** Posts in each window. Two or three make small panes, none one sheet of glass. */
  readonly posts: 0 | 1 | 2 | 3;
  readonly planters: boolean;
  /** Only the view through the doorway: the rest of the front is part of its street. */
  readonly bare?: true;
  /** The door stands open all day, for a shop with a queue through it. */
  readonly propped?: true;
  /** What hangs in the windows, over the door or on the wall of it: the lanterns, the ducks. */
  trimmings?(b: PlaceBuilder): void;
  /** For a front too wide or too odd to be like the others: drawn by the shop itself. */
  readonly own?: OwnFront;
}

/** A front that draws itself, in the same coordinates: the foot of its door, facing +z. */
export interface OwnFront {
  /** @param doorway Puts the view through the door where it always is. */
  build(b: PlaceBuilder, doorway: () => void): void;
  /** What nobody walks through, in metres along the front and out from it. */
  readonly standing: readonly {
    readonly alongM: number;
    readonly outM: number;
    readonly halfM: number;
    readonly tallM: number;
  }[];
  /** One thing hung by a point that turns about it, and knows where the player is. */
  readonly moving?: {
    readonly at: Point;
    build(b: PlaceBuilder): void;
    turn(seconds: number, who: { readonly along: number; readonly out: number }): Point;
  };
}

interface Pictures {
  readonly fascia: Paint;
  readonly window: Paint;
  readonly board: Paint;
}

/** The three story shops have theirs on the shop sheet. Everybody else brings a page of art. */
const ON_THE_SHEET: Partial<Readonly<Record<PlaceId, Pictures>>> = Object.freeze({
  cafe: {
    fascia: { region: 'fasciaCafe' },
    window: { region: 'windowCafe' },
    board: { region: 'boardCafe' },
  },
  'corner-store': {
    fascia: { region: 'fasciaStore' },
    window: { region: 'windowStore' },
    board: { region: 'boardStore' },
  },
  'clothes-shop': {
    fascia: { region: 'fasciaClothes' },
    window: { region: 'windowClothes' },
    board: { region: 'boardClothes' },
  },
});

const OWN_ART: Pictures = Object.freeze({
  fascia: { art: 'fascia' },
  window: { art: 'window' },
  board: { art: 'board' },
} as const);

const TOP = 3.35;
/** Below the pavement, because pavements run downhill and shopfronts do not. */
const FOOTING = 0.7;
/** Twice as far as the front stands out from the wall, which is drawn a little proud of itself. */
const PROUD_M = 0.24;
/** Where the leaf hangs in the street, from the middle of the doorway. */
export const HINGE = Object.freeze({ x: -DOOR_W / 2 + 0.01, z: PROUD_M / 2 + 0.07 });

/** On the pavement, but no farther out than the awning over it: people have to get by. */
const BOARD = Object.freeze({ along: -2.3, out: 0.78 });
const HANGING = Object.freeze({ wide: 0.88, tall: 1.05, low: 2.3 });
const PLANTER = Object.freeze({ along: DOOR_W / 2 + 0.5, out: PROUD_M + 0.42 });

/** The room, seen through the doorway. The door hangs in front of it. */
function doorway(b: PlaceBuilder, pictures: Pictures, id: PlaceId): void {
  b.shining(() => {
    const [halfW, z] = [DOOR_W / 2, PROUD_M / 2 + 0.03];
    const own = id === 'cafe' || pictures === OWN_ART;
    b.quad(
      [-halfW, 0.02, z],
      [halfW, 0.02, z],
      [halfW, DOOR_H, z],
      [-halfW, DOOR_H, z],
      { ...(own ? { art: 'doorway' } : pictures.window), glow: 0.9 },
      // A shop without a picture of it: a door's worth of the window, not all of it squeezed.
      own ? [0, 0, 1, 1] : [0.36, 0, 0.64, 1],
    );
  });
}

function front(b: PlaceBuilder, look: FrontLook, pictures: Pictures, id: PlaceId): void {
  const { width: w, trim } = look;
  const body: Paint = { hex: look.body };
  b.box(0, -FOOTING, 0, w, TOP + FOOTING, PROUD_M, body);
  const across = w / 2 - DOOR_W / 2 - 0.5;
  for (const side of [-1, 1]) {
    // Pilasters at the ends and beside the door.
    b.box(side * (w / 2 - 0.16), -FOOTING, PROUD_M, 0.32, TOP + FOOTING, 0.2, { hex: trim });
    b.box(side * (DOOR_W / 2 + 0.09), -FOOTING, PROUD_M, 0.16, HEAD + FOOTING, 0.16, { hex: trim });
    const middle = side * (DOOR_W / 2 + 0.18 + across / 2);
    b.box(middle, -FOOTING, PROUD_M, across, SILL + FOOTING, 0.12, body);
    b.box(middle, 0.1, PROUD_M + 0.07, across - 0.3, SILL - 0.2, 0.02, { hex: trim });
    b.box(middle, SILL, PROUD_M + 0.05, across + 0.04, 0.07, 0.26, { hex: trim });
    const face = PROUD_M / 2 + 0.03;
    b.shining(() => {
      b.panel(middle, SILL + 0.07, face, across - 0.06, HEAD - SILL - 0.07, {
        ...pictures.window,
        glow: 1,
      });
    });
    for (let post = 1; post <= look.posts; post += 1) {
      const at = middle + (post / (look.posts + 1) - 0.5) * across;
      b.box(at, SILL, PROUD_M / 2 + 0.05, 0.06, HEAD - SILL, 0.08, { hex: trim });
    }
  }
  doorway(b, pictures, id);
  b.box(0, DOOR_H, PROUD_M / 2 + 0.05, DOOR_W, HEAD - DOOR_H, 0.1, body);
  b.box(0, -FOOTING, PROUD_M + 0.25, DOOR_W + 0.5, FOOTING + 0.03, 0.7, { hex: 0x8f8a80 });
  if (pictures === OWN_ART) {
    // Many of the city's pavements have a strip of grass along the wall. Nobody queues on grass.
    b.box(0, -FOOTING, 1, DOOR_W + 1, FOOTING + 0.02, 1.6, { hex: 0xa39d92 });
  }

  // Fascia, with a cornice to stop the wall behind it from starting abruptly.
  b.box(0, HEAD + 0.06, PROUD_M, w, TOP - HEAD - 0.06, 0.16, body);
  const signH = 0.74;
  const signW = Math.min(w - 0.8, signH * (512 / 76));
  b.shining(() => {
    b.panel(0, HEAD + 0.09, PROUD_M + 0.085, signW, signH, { ...pictures.fascia, glow: 1 });
  });
  b.box(0, TOP, PROUD_M + 0.03, w + 0.16, 0.12, 0.38, { hex: trim });
  b.box(0, HEAD - 0.01, PROUD_M + 0.05, w, 0.07, 0.3, { hex: trim });

  // Awnings over the windows only: the name and the door both have to stay in the light.
  // No undersides: the camera slides along the wall beneath them, and would see nothing else.
  for (const side of look.awning === null ? [] : [-1, 1]) {
    const middle = side * (DOOR_W / 2 + 0.18 + across / 2);
    const count = 8;
    const step = (across + 0.1) / count;
    const [near, far] = [PROUD_M / 2 + 0.16, PROUD_M / 2 + 1.0];
    const [high, low] = [HEAD, HEAD - 0.42];
    for (let i = 0; i < count; i += 1) {
      const x0 = middle - (across + 0.1) / 2 + i * step;
      const x1 = x0 + step;
      const hex = look.awning?.[i % 2] ?? 0xffffff;
      b.quad([x0, low, far], [x1, low, far], [x1, high, near], [x0, high, near], { hex });
      b.quad([x0, low - 0.17, far], [x1, low - 0.17, far], [x1, low, far], [x0, low, far], { hex });
    }
  }

  // A sign across the pavement, on a bracket. Seen from along the street it is all there is to
  // see of a shop, so it is as big as fits between people's heads and the top of the front.
  b.at(w / 2 - 0.16, 0, PROUD_M + 0.1, 0, () => {
    const { wide, tall, low } = HANGING;
    const middle = 0.12 + wide / 2;
    b.box(0, low + tall + 0.05, middle / 2, 0.05, 0.05, middle, { hex: 0x2c2a2b });
    b.box(0, low - 0.03, middle, 0.08, tall + 0.06, wide + 0.06, { hex: 0x2c2a2b });
    b.shining(() => {
      for (const yaw of [Math.PI / 2, -Math.PI / 2]) {
        b.at(0, 0, middle, yaw, () => {
          b.panel(0, low, 0.045, wide, tall, { ...pictures.board, glow: 1 });
        });
      }
    });
  });

  // Planters either side, and the board on the pavement.
  for (const side of look.planters ? [-1, 1] : []) {
    b.at(side * PLANTER.along, 0, PLANTER.out, 0, () => {
      b.box(0, -FOOTING, 0, 0.5, FOOTING + 0.38, 0.36, { hex: trim });
      const greens = [0x4f8f52, 0x6cab5b, 0x3f7a4c];
      for (let i = 0; i < 7; i += 1) {
        const x = -0.19 + (i % 4) * 0.125;
        b.tin(
          x,
          0.36,
          i < 4 ? -0.07 : 0.08,
          0.09,
          0.02,
          0.26 + (i % 3) * 0.1,
          {
            hex: greens[i % 3] ?? 0x4f8f52,
          },
          { sides: 5 },
        );
      }
    });
  }
  b.at(BOARD.along, 0, BOARD.out, 0.18, () => {
    for (const side of [1, -1]) {
      b.at(0, 0, 0, side > 0 ? 0 : Math.PI, () => {
        b.quad([-0.33, 0.04, 0.27], [0.33, 0.04, 0.27], [0.33, 1.02, 0.03], [-0.33, 1.02, 0.03], {
          ...pictures.board,
        });
        b.quad([0.33, 0.04, 0.25], [-0.33, 0.04, 0.25], [-0.33, 1.02, 0.01], [0.33, 1.02, 0.01], {
          hex: 0x7b5234,
        });
      });
    }
    b.box(0, 1.0, 0, 0.7, 0.06, 0.08, { hex: 0x7b5234 });
  });
}

/** @param page Where its art is, see `cafe-art.ts`. */
export function buildFront(id: PlaceId, look: FrontLook, page: number): Built {
  // Outside there is a real sun, so nothing is baked in.
  const b = new PlaceBuilder(null, page);
  const pictures = ON_THE_SHEET[id] ?? OWN_ART;
  if (look.own !== undefined) {
    look.own.build(b, () => {
      doorway(b, pictures, id);
    });
  } else if (look.bare === true) doorway(b, pictures, id);
  else {
    front(b, look, pictures, id);
    look.trimmings?.(b);
  }
  return b.finish();
}

/**
 * The wall a front hangs on, for the city, where the grid that would have stopped anybody is
 * under the doorstep. Solid across the door too: whoever walks in is gone before he touches it.
 */
export function wallBlocker(look: FrontLook, foot: WallFoot, y: number): Blocker {
  const half = look.width / 2 + 1.5;
  // Round it with the outside on the side `wallAhead` looks from. The other way about, the
  // camera stops at the back of the wall, inside the building.
  const corners = [
    beside(foot, half, 0),
    beside(foot, -half, 0),
    beside(foot, -half, -1.6),
    beside(foot, half, -1.6),
  ];
  const xs = corners.map(({ x }) => x);
  const zs = corners.map(({ z }) => z);
  const outline = corners.flatMap((from, i) => {
    const to = corners[(i + 1) % corners.length] ?? from;
    return [from.x, from.z, to.x, to.z];
  });
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
    maxY: y + 3.5,
    outline: Float64Array.from(outline),
  };
}

/** What stands on the pavement in front of it. `y` is the height of that pavement. */
export function frontBlockers(look: FrontLook, foot: WallFoot, y: number): Blocker[] {
  if (look.bare === true) return [];
  const stand = (alongM: number, outM: number, halfM: number, tallM: number): Blocker => {
    const { x, z } = beside(foot, alongM, outM);
    return { minX: x - halfM, maxX: x + halfM, minZ: z - halfM, maxZ: z + halfM, maxY: y + tallM };
  };
  if (look.own !== undefined) {
    return look.own.standing.map(({ alongM, outM, halfM, tallM }) =>
      stand(alongM, outM, halfM, tallM),
    );
  }
  return [
    stand(BOARD.along, BOARD.out, 0.32, 0.9),
    ...(look.planters
      ? [-1, 1].map((side) => stand(side * PLANTER.along, PLANTER.out, 0.25, 0.4))
      : []),
  ];
}
