/**
 * Lawns and hilltops that are bare in reality and that the rules of `sf-furniture-plan.ts` would
 * plant with groves: drill grounds, meadows for a concert or a kite, and a summit of rock.
 *
 * Golden Gate Park has meadows of its own in `park/park-plan.ts`, and what an area of
 * `outer/areas/` clears is listed there. The outlines are OpenStreetMap's, in the game's metres.
 */

type Outline = readonly (readonly [x: number, z: number])[];

// prettier-ignore
export const OPEN_LAWNS: Readonly<Record<string, Outline>> = Object.freeze({
  greatMeadow: [
    [-1124, -2909], [-1097, -2742], [-969, -2751], [-959, -2778], [-965, -2804], [-997, -2801],
    [-1032, -2811], [-1044, -2824], [-1033, -2841], [-997, -2827], [-952, -2834], [-932, -2849],
    [-929, -2877], [-890, -2884], [-872, -2909], [-848, -2907], [-843, -2917], [-826, -2931],
    [-840, -2968], [-851, -2985], [-900, -3027], [-943, -3045], [-953, -2983], [-969, -2961],
    [-1005, -2948], [-1042, -2927], [-1047, -2897], [-1087, -2891],
  ],
  /** Seven acres of grass before the brick barracks of the Presidio, once drill ground. */
  mainParade: [[-3505, -2267], [-3548, -2300], [-3391, -2561], [-3372, -2558], [-3337, -2544]],
  oldParade: [
    [-3410, -2254], [-3383, -2236], [-3376, -2238], [-3289, -2384], [-3259, -2404], [-3304, -2430],
  ],
  parkedParade: [[-3441, -2231], [-3380, -2332], [-3407, -2348], [-3449, -2280], [-3455, -2246]],
  /** Red chert under thin grass. The trees stand round the foot of it. */
  coronaHeights: [
    [-1925, 1511], [-1874, 1507], [-1795, 1450], [-1755, 1450], [-1690, 1478], [-1655, 1520],
    [-1625, 1535], [-1625, 1560], [-1700, 1580], [-1735, 1605], [-1780, 1622], [-1880, 1560],
  ],
  /** Where the Stern Grove Festival sits, on the slope before the stage. */
  concertMeadow: [
    [-5378, 4735], [-5348, 4731], [-5308, 4722], [-5268, 4727], [-5236, 4738], [-5226, 4760],
    [-5228, 4788], [-5290, 4796], [-5324, 4793], [-5378, 4770],
  ],
});

function isWithin(outline: Outline, x: number, z: number): boolean {
  let inside = false;
  outline.forEach(([ax, az], n) => {
    const [bx, bz] = outline.at(n - 1)!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  });
  return inside;
}

const LAWNS = Object.values(OPEN_LAWNS);

/** Whether nothing taller than grass grows here. */
export const isOpenLawn = (x: number, z: number): boolean =>
  LAWNS.some((outline) => isWithin(outline, x, z));
