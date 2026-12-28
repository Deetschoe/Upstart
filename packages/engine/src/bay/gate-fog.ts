/**
 * The fog at the Golden Gate, which is not that of the hills (`./fog.ts`).
 *
 * The bank in the west stands in front of streets that are not there. Whoever is out on the bridge
 * is past it, and from the walk the city and the ocean are clear ({@link gateClearAt}). What there
 * is out here lies on the headland, over the north end of the road: it is let in as one comes up
 * to the north tower, so that from the city and from the middle of the span the hills of Marin stand
 * there as they do on a good day, and nobody who walks on sees where the road ends.
 */

/** Going west and going north, between which numbers the bank of the hills is left behind. */
const CLEAR = Object.freeze({ west: 3300, wholly: 3700, south: -2700, north: -2950 });
/** Where it starts, going north, and where it is all there. The north tower stands at 5190. */
export const NORTH_BANK = Object.freeze({ from: 5225, thick: 5545 });
/** Between these places of the camera it is let in. */
const LET_IN = Object.freeze({ from: 4850, to: 5240, west: 4000 });
const SIGHT_M = 42;
const TOP_M = 150;

const f = (value: number): string => (Number.isInteger(value) ? value.toFixed(1) : String(value));

/** After `bayPassed` and before `bayVeil`, both of `./fog.ts`. */
export const GATE_FOG_GLSL = /* glsl */ `
/** How far the camera is out of the fog of the hills, on the bridge or over the water round it. */
float gateClear() {
  return smoothstep(${f(CLEAR.west)}, ${f(CLEAR.wholly)}, -cameraPosition.x) * smoothstep(${f(-CLEAR.south)}, ${f(-CLEAR.north)}, -cameraPosition.z);
}
float gateIn() {
  return smoothstep(${f(LET_IN.from)}, ${f(LET_IN.to)}, -cameraPosition.z);
}
/** What of the northern bank lies on the way to a place, for every metre of it. */
float gateNorth(vec3 at, float swell) {
  float way = cameraPosition.z - at.z;
  way = abs(way) < 1.0 ? 1.0 : way;
  // Its front is no straight line. Both ends of the look are moved, or the fog would have an edge
  // where what one looks at is neither farther north nor farther south than the camera.
  float eye = -cameraPosition.z + 26.0 * swell;
  float passed = (bayPassed(eye + way, ${f(NORTH_BANK.from)}, ${f(NORTH_BANK.thick)}) - bayPassed(eye, ${f(NORTH_BANK.from)}, ${f(NORTH_BANK.thick)})) / way;
  float low = min(at.y, cameraPosition.y);
  float tall = max(abs(at.y - cameraPosition.y), 1.0);
  return max(passed, 0.0) * ${f(Number((1 / SIGHT_M).toFixed(5)))} * gateIn() * clamp((${f(TOP_M)} + 22.0 * swell - low) / tall, 0.0, 1.0);
}
/** Whether whoever looks is in it. */
float gateInside() {
  return smoothstep(${f(NORTH_BANK.from + 90)}, ${f(NORTH_BANK.thick)}, -cameraPosition.z) * (1.0 - smoothstep(${f(TOP_M - 30)}, ${f(TOP_M + 30)}, cameraPosition.y));
}
`;
/** The cheap question every pixel of the city asks first: no to it, and nothing else is worked out. */
export const GATE_NEAR_GLSL = `cameraPosition.z < ${f(-LET_IN.from)} && cameraPosition.x < ${f(-LET_IN.west)}`;

const smooth = (from: number, to: number, at: number): number => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** The same two for the sky, which asks once a frame. */
export function gateClearAt(x: number, z: number): number {
  return smooth(CLEAR.west, CLEAR.wholly, -x) * smooth(-CLEAR.south, -CLEAR.north, -z);
}
export function gateInsideAt(x: number, y: number, z: number): number {
  if (x > -LET_IN.west) return 0;
  return (
    smooth(NORTH_BANK.from + 90, NORTH_BANK.thick, -z) * (1 - smooth(TOP_M - 30, TOP_M + 30, y))
  );
}
