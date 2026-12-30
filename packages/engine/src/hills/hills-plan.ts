/**
 * Where everything stands on the two heights in the south that somebody has built on: the roofs of
 * Sunset Reservoir and the top of Bernal Heights. In the game's metres, `[x, z]`. Numbers only: the
 * bake of the ground (`outer/areas/south.ts`) and what is put up on it have to agree about them.
 *
 * The roofs, the ways and the benches are OpenStreetMap's.
 */

import type { Corners } from '../outer/areas/area.js';

export const RESERVOIR = Object.freeze({
  x: -5672,
  z: 3196,
  /** The survey has both roofs as level as they are: this, to a hand's breadth. */
  roofY: 121.3,
  /** Under the sun panels. */
  north: Object.freeze([
    [-5800, 3080], [-5780, 3060], [-5622, 3023], [-5546, 3018], [-5526, 3037],
    [-5518, 3183], [-5531, 3197], [-5802, 3213], [-5824, 3185],
  ]) as Corners,
  /** Bare concrete, with the hatches of the tank under it. */
  south: Object.freeze([
    [-5832, 3242], [-5803, 3219], [-5552, 3205], [-5521, 3225],
    [-5515, 3336], [-5544, 3359], [-5795, 3373], [-5826, 3353],
  ]) as Corners,
  /** Along the edge of the plateau. Between the first two corners stands the gate. */
  fence: Object.freeze([
    [-5689, 3034], [-5681, 3032], [-5622, 3018], [-5544, 3012], [-5520, 3034],
    [-5510, 3222], [-5508, 3339], [-5541, 3365], [-5797, 3379], [-5833, 3356],
    [-5839, 3238], [-5831, 3187], [-5807, 3077], [-5783, 3054],
  ]) as Corners,
}); // prettier-ignore

export const BERNAL = Object.freeze({
  x: 351,
  z: 3986,
  /** Under the relay station, made level at the very top. */
  padY: 139.6,
  pad: Object.freeze([[330, 3966], [366.5, 3964], [368.5, 3992.5], [332, 3996]]) as Corners,
  /** Its concrete, with not a window in it, and the mast that stands on that. */
  hut: Object.freeze([[331.5, 3967.5], [365, 3965.5], [367, 3991], [333.5, 3994.5]]) as Corners,
  hutHighM: 4,
  mast: Object.freeze([350, 3981] as const),
  mastHighM: 40,
  /** The open top, inside the road that runs round it: grass and rock, and hardly a tree. */
  top: Object.freeze([
    [176, 4056], [184, 4032], [212, 4000], [214, 3956], [232, 3930], [262, 3909], [292, 3858],
    [320, 3848], [440, 3884], [560, 3942], [606, 3915], [660, 3905], [780, 3990], [776, 4040],
    [700, 4054], [580, 4070], [440, 4048], [390, 4060], [345, 4082], [240, 4098], [196, 4080],
  ]) as Corners,
  /** The ways people have trodden over it, and the drive to the mast. Nothing grows on them. */
  ways: Object.freeze([
    [
      [424, 3720], [405, 3762], [376, 3827], [381, 3861], [391, 3932], [394, 3951],
      [376, 3993], [349, 4004], [307, 3984], [265, 3966], [257, 3941], [260, 3934],
    ],
    [[354, 3828], [338, 3871], [335, 3881], [318, 3900], [313, 3911], [305, 3931], [324, 3940], [307, 3968], [301, 3982]],
    [[318, 3900], [330, 3895], [343, 3910], [339, 3919], [324, 3940]],
    [[322, 3848], [307, 3888], [291, 3881], [280, 3906], [303, 3917], [296, 3931], [314, 3947], [307, 3966]],
    [[307, 3827], [275, 3900]],
    [[357, 3895], [345, 3924], [356, 3937], [344, 3960], [322, 3950], [318, 3962], [311, 3974]],
    [
      [368, 4032], [385, 4020], [405, 4004], [416, 3988], [411, 3971], [401, 3966],
      [390, 3968], [380, 3988], [368, 3996],
    ],
  ]) as readonly Corners[],
  /** Where the hill shows what it is made of. How wide each of them is comes last. */
  crags: Object.freeze([
    [258, 3984, 9], [276, 4012, 6], [312, 3950, 8], [330, 3914, 6], [392, 3934, 8],
    [436, 3972, 6], [470, 4014, 9], [548, 4002, 7], [612, 3978, 8], [640, 3990, 6],
    [346, 4030, 7], [222, 4050, 5],
  ]) as readonly (readonly [x: number, z: number, wide: number])[],
  /** A boulder by the road that is a different colour every few weeks. */
  painted: Object.freeze([670, 3909] as const),
  /** Benches, and the way each looks. */
  benches: Object.freeze([
    [418, 3975, 2.9], [326, 3848, 3.1], [320, 3849, 3.1], [188, 4083, -1.9], [178, 4043, -1.6],
    [443, 3887, 2.8], [475, 3903, 2.8], [300, 3976, 2.9],
  ]) as readonly (readonly [x: number, z: number, headingRad: number])[],
}); // prettier-ignore

const WAY_WIDE_M = 1.7;

export function isTrodden(x: number, z: number): boolean {
  return BERNAL.ways.some((way) =>
    way.some(([bx, bz], n) => {
      const [ax, az] = way[Math.max(0, n - 1)]!;
      const [dx, dz] = [bx - ax, bz - az];
      const share = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); // prettier-ignore
      return Math.hypot(x - ax - dx * share, z - az - dz * share) < WAY_WIDE_M;
    }),
  );
}
