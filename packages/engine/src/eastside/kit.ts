/** What the houses and yards of the south east share: walls with windows, awnings, and what the button does. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Spot } from '../sights/scene.js';
import { facingOut, lathe } from '../sights/shapes.js';
import type { SquareLife } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { write } from '../missionbay/letters.js';
import { paint } from '../park/parts.js';

export const TAR = paint(0x6d6a66);
export const CREAM = paint(0xf1e6cc);
export const DARK = paint(0x2b2a2e);
/** A pane by day. After dark it is lit from inside. */
export const PANE: Paint = Object.freeze({ hex: 0x7d7a66, glow: 0.8 });
export const WARM: Paint = Object.freeze({ hex: 0xffd990, glow: 0.9 });

/** A house from `x0` to `x1` with its front on z 0, looking to +z. */
export function house(
  b: PlaceBuilder,
  [x0, x1]: readonly [number, number],
  deep: number,
  high: number,
  front: Paint,
  rest: Paint = front,
): void {
  const [x, w] = [(x0 + x1) / 2, x1 - x0];
  b.box(x, -1, -deep / 2, w, high + 1, deep, rest, front);
  b.box(x, high, -deep / 2 - 0.1, w - 0.5, 0.04, deep - 0.6, TAR);
}

/** A window or a glass door in a wall that looks to +z, cut in `across` by `down` panes. */
export function pane(
  b: PlaceBuilder,
  [x, y, z]: Point,
  w: number,
  h: number,
  frame: Paint,
  across = 2,
  down = 1,
  glass: Paint = PANE,
): void {
  b.box(x, y - 0.08, z + 0.02, w + 0.18, h + 0.16, 0.07, frame);
  b.shining(() => {
    b.panel(x, y, z + 0.06, w, h, glass);
  });
  for (let i = 1; i < across; i += 1) b.panel(x - w / 2 + (w * i) / across, y, z + 0.066, 0.06, h, frame); // prettier-ignore
  for (let i = 1; i < down; i += 1) b.panel(x, y + (h * i) / down - 0.03, z + 0.068, w, 0.06, frame); // prettier-ignore
}

/** Cloth on a frame over a shop window, in stripes. */
export function awning(
  b: PlaceBuilder,
  [x, y, z]: Point,
  w: number,
  out: number,
  colours: readonly Paint[],
): void {
  const n = Math.max(2, Math.round(w / 0.55));
  for (let i = 0; i < n; i += 1) {
    const [p, q] = [x - w / 2 + (w * i) / n, x - w / 2 + (w * (i + 1)) / n];
    const wears = colours[i % colours.length]!;
    const low = y - out * 0.45;
    b.quad([p, low, z + out], [q, low, z + out], [q, y, z], [p, y, z], wears);
    b.quad([q, low, z + out], [p, low, z + out], [p, y, z], [q, y, z], wears);
    b.quad([p, low - 0.24, z + out], [q, low - 0.24, z + out], [q, low, z + out], [p, low, z + out], wears); // prettier-ignore
  }
}

/** A name on a wall, that shines after dark. */
export function sign(b: PlaceBuilder, at: Point, text: string, high: number, wears: Paint): void {
  b.shining(() => {
    b.at(...at, 0, () => {
      write(b, text, high, wears);
    });
  });
}

/** A ring lying flat: a doughnut, a tyre, a lifebelt. */
export function torus(
  b: PlaceBuilder,
  [x, y, z]: Point,
  radius: number,
  thick: number,
  wears: (ring: number, side: number) => Paint,
  sides: number,
  rings: number,
): void {
  const line = Array.from({ length: rings + 1 }, (_, i) => {
    const a = (i / rings) * Math.PI * 2;
    return [radius + Math.sin(a) * thick, thick - Math.cos(a) * thick] as const;
  });
  lathe(b, x, y, z, line, wears, sides);
}

/** Something to do at a place. */
export interface Deed extends Spot {
  readonly at: Spot2;
  readonly within: number;
  isOpen?(): boolean;
}

/** The life of a place without a floor of its own: the nearest of its deeds, and what moves. */
export function lifeOf(deeds: readonly Deed[], more: Partial<SquareLife> = {}): SquareLife {
  return {
    above: { solids: [], fromY: Infinity },
    inSeat: false,
    landAt: () => null,
    step: () => undefined,
    leave: () => undefined,
    offer({ onFoot, x, z }) {
      if (!onFoot) return null;
      let best: Deed | null = null;
      let near = Infinity;
      for (const deed of deeds) {
        const away = Math.hypot(x - deed.at[0], z - deed.at[1]);
        if (away > deed.within || away >= near || deed.isOpen?.() === false) continue;
        [best, near] = [deed, away];
      }
      return best;
    },
    ...more,
  };
}

/** Something to eat over a counter, and what is said about it, in turn. */
export function counter(
  host: WorldHost,
  at: Spot2,
  name: string,
  dollars: number,
  said: readonly string[],
  item: 'food' | 'drink' | 'coffee' = 'food',
): Deed {
  let n = 0;
  return {
    at,
    within: 1.9,
    prompt: `${name} · $${String(dollars)}`,
    run() {
      if (!host.wallet.spend(dollars)) {
        host.note('It smells free. It is not');
        return;
      }
      host.mixer.cue('till', { at: { x: at[0], z: at[1] }, strength: 0.6 });
      host.eat?.({ item, name, dollars });
      host.note(said[n % said.length]!);
      n += 1;
    },
  };
}

/** Walls round any plan, flat on top, and `each` for what hangs on a wall: put there with +x along it and +z out. */
export function walls(
  b: PlaceBuilder,
  corners: readonly Spot2[],
  y0: number,
  high: number,
  wears: Paint,
  roof: Paint | null = TAR,
  each?: (long: number, wall: number) => void,
): void {
  const ring = facingOut(corners);
  for (const [i, a] of ring.entries()) {
    const c = ring[(i + 1) % ring.length]!;
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    // The open side is on the right of the way they go.
    const yaw = Math.atan2(a[1] - c[1], c[0] - a[0]);
    b.at((a[0] + c[0]) / 2, y0, (a[1] + c[1]) / 2, yaw, () => {
      b.panel(0, 0, 0, long, high, wears);
      each?.(long, i);
    });
  }
  if (roof === null) return;
  const middle = [0, 1].map((k) => ring.reduce((sum, p) => sum + p[k as 0 | 1], 0) / ring.length);
  for (const [i, a] of ring.entries()) {
    const c = ring[(i + 1) % ring.length]!;
    b.triangle([middle[0]!, y0 + high, middle[1]!], [a[0], y0 + high, a[1]], [c[0], y0 + high, c[1]], roof); // prettier-ignore
  }
}
