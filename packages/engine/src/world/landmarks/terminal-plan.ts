/**
 * The measures of the Salesforce Transit Center that its walls, the streets that go through under
 * it and the park on its roof have to agree on, in metres. `along` runs from Second Street to
 * Beale Street, `across` towards Mission Street.
 */
export const TERMINAL = Object.freeze({
  x: 1961.5,
  z: -1140,
  turnDeg: 45,
  /** From the middle to either end. */
  half: 215.5,
  /** The deck of the park over the highest pavement, and the ceiling over the streets. */
  roof: 20.4,
  ceiling: 6.4,
  /** First Street and Fremont Street go through between these. */
  passages: [
    [-7, 20],
    [106, 132],
  ] as readonly (readonly [from: number, to: number])[],
  /** The glass at street level stands back this far across, on the side of Mission and of Howard. */
  glass: [16.6, -18.6] as readonly [north: number, south: number],
  /** The two-storey pavilion of the park, near Second Street. */
  pavilion: Object.freeze({ along: -190, halfAlong: 11, halfAcross: 7.5, high: 7.6 }),
  /** Glass domes that let the day down into the halls: where along the middle, how wide, how high. */
  domes: [
    [62, 7.2, 2.6],
    [-60, 3.4, 1.2],
    [-108, 3.4, 1.2],
    [150, 3.4, 1.2],
  ] as readonly (readonly [along: number, radius: number, high: number])[],
});

/** Where the white skin swings out, which it does seven times on either side. */
const SWELLS = [-162, -110, -58, -6, 47, 102, 155];
const SWELL_M = 2.5;
const CORNER_M = 5;

/** The edge of the roof: how far it is from the middle line, towards Mission and towards Howard. */
export function terminalEdge(along: number): readonly [north: number, south: number] {
  const swell = SWELLS.reduce((sum, at) => sum + Math.exp(-(((along - at) / 7) ** 2)), 0);
  const toEnd = Math.max(0, CORNER_M - (TERMINAL.half - Math.abs(along)));
  const cut = CORNER_M - Math.sqrt(Math.max(0, CORNER_M ** 2 - Math.min(CORNER_M, toEnd) ** 2));
  return [22.4 + swell * SWELL_M - cut, -(24.4 + swell * SWELL_M - cut)];
}

/** Stops along the building: closer together where its edge bends. */
export function terminalStops(everyM: number): readonly number[] {
  const { half } = TERMINAL;
  const count = Math.round((half * 2) / everyM);
  const even = Array.from({ length: count + 1 }, (_, i) => -half + (half * 2 * i) / count);
  const ends = [0.5, 1.7, 3.3, CORNER_M].flatMap((m) => [m - half, half - m]);
  return [...new Set([...even, ...(everyM < 8 ? ends : [])])].sort((a, b) => a - b);
}

/** A place of the city in the plan of the building. */
function inPlan(x: number, z: number): readonly [along: number, across: number] {
  const [east, south] = [x - TERMINAL.x, z - TERMINAL.z];
  return [(east - south) * Math.SQRT1_2, -(east + south) * Math.SQRT1_2];
}

/** Whether something of the map is on that roof, although the map says nothing of its height. */
export function isOnTerminal(points: readonly (readonly [x: number, z: number])[]): boolean {
  return points.every(([x, z]) => {
    const [along, across] = inPlan(x, z);
    const [north, below] = terminalEdge(along);
    return Math.abs(along) < TERMINAL.half + 3 && across < north + 3 && across > below - 3;
  });
}

/** Whether this is in the open under it, where First Street and Fremont Street go through. */
export function isUnderTerminal(x: number, z: number): boolean {
  const [along] = inPlan(x, z);
  return (
    isOnTerminal([[x, z]]) && TERMINAL.passages.some(([from, to]) => along > from && along < to)
  );
}
