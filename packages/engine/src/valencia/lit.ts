/** Windows and lamps that are turned up after dark, by the shop they belong to. */

import type { BufferGeometry } from 'three';

import type { Lit } from './shopfront.js';
import { isOpen, type Shop } from './shops.js';

/** What the light of a moment does to a window. */
export interface Glow {
  readonly by: number;
  /** The share more of red and less of blue. */
  readonly warm: number;
}

export interface Evening {
  readonly minutes: number;
  /** What a colour has to be multiplied with to look as it is painted: 1 by day. */
  readonly boost: number;
}

export function glowOf(shop: Shop, { minutes, boost }: Evening): Glow {
  const dark = Math.min(1, (boost - 1) / 1.6);
  if (isOpen(shop, minutes)) return { by: 1.1 + (boost * 0.92 - 1.1) * dark, warm: 0.13 * dark };
  // One lamp left on at the back.
  return { by: 0.72 + (boost * 0.2 - 0.72) * dark, warm: -0.06 * dark };
}

/** The colours of one mesh, some of which belong to a shop that can be lit. */
export class Lamps {
  private readonly painted: Float32Array;
  private readonly before: { readonly shop: Shop; readonly spans: readonly Lit[]; by: number }[];

  constructor(
    private readonly geometry: BufferGeometry,
    shops: readonly { readonly shop: Shop; readonly spans: readonly Lit[] }[],
  ) {
    this.painted = Float32Array.from(geometry.getAttribute('color').array);
    this.before = shops.map((one) => ({ ...one, by: NaN }));
  }

  /** Writes only what has changed enough to be seen. */
  light(now: Evening): void {
    const colour = this.geometry.getAttribute('color');
    let isChanged = false;
    for (const one of this.before) {
      const { by, warm } = glowOf(one.shop, now);
      if (Math.abs(by - one.by) < by * 0.04) continue;
      one.by = by;
      isChanged = true;
      const rgb = [by * (1 + warm), by, by * (1 - warm)];
      for (const { from, to } of one.spans) {
        for (let i = from * 9; i < to * 9; i += 1) {
          colour.array[i] = (this.painted[i] ?? 1) * (rgb[i % 3] ?? by);
        }
      }
    }
    if (isChanged) colour.needsUpdate = true;
  }
}
