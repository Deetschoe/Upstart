/**
 * The fog that comes over the western hills and lies in the south of the city.
 *
 * It is not a thing in the scene. It is a layer with a place, a depth and a top, and whatever is
 * drawn asks how much of it is between itself and the camera ({@link BAY_FOG_GLSL}): the houses, the
 * ground, the cars, and the far hills behind them all (`./far-land.ts`). So there is nothing to
 * sort, nothing is drawn twice, a hill taller than the fog stands out of it like an island, and
 * driving into it is the same thing seen from closer.
 *
 * The layer is thin at its near side and thick farther in, which is worked out exactly and not by
 * steps: along either axis the fog between two places is the difference of what has been passed
 * (`bayPassed`) at the one and at the other.
 *
 * All of it is in the game's metres.
 */

import { GATE_FOG_GLSL, GATE_NEAR_GLSL, gateClearAt, gateInsideAt } from './gate-fog.js';

/** Where the southern bank starts, is all there, starts to thin and is gone, going south. */
export const SOUTH_BANK = Object.freeze({ from: 3060, thick: 3700, thins: 5500, to: 6700 });
/**
 * The same for the west, going west from the middle of the map. The last streets of the model lie in
 * the first of it. Past them there are no streets, and it is thick enough to say so.
 */
export const WEST_BANK = Object.freeze({ from: 2350, edge: 3035, closed: 3170 });
/** North of this is the strait, which keeps a low sheet of its own. */
export const STRAIT_Z = -3300;

/** How far one sees in the thick of it, as the way light loses two thirds on. */
export const SOUTH_SIGHT_M = 170;
const WEST_SIGHT_M = 750;
/**
 * It stands on the last of the model's ground, this far in from the edge, or that would be cut out
 * of it along a ruler. Nobody loses sight of their own feet in it.
 */
const LAST_GROUND_M = 80;
const CLOSED_SIGHT_M = 60;

/** Where the top is, and how far it rises and falls. */
export const SOUTH_TOP_M = 112;
export const WEST_TOP_M = 128;

/**
 * Streets and roofs are as deep in it as each other: told apart, every row of houses is a streak.
 * So whatever stands lower than this is taken to stand at it.
 */
const STREETS_M = 58;
/** Between these heights a camera comes out of the top of it. */
const OUT_M = Object.freeze({ from: 90, to: 165 });

/** Everything that moves in it comes round again after this long. */
export const DRIFT_WRAP_S = 3600;

/** Shared by whatever draws the fog moving. Written by `./far-land.ts`, once a frame. */
export const BAY_DRIFT = { value: 0 };

/** For a fragment shader with the uniform `bayNow`: its fog moves. See `render/edge-fog.ts`. */
export const BAY_NOW_GLSL = '\nuniform float bayNow;\n#define BAY_NOW bayNow\n';

const f = (value: number): string => (Number.isInteger(value) ? value.toFixed(1) : String(value));

/** How a clock of seconds moves a wave on, in whole turns to the wrap so that nothing ever jumps. */
const wave = (turns: number): string => `now * ${(turns / DRIFT_WRAP_S).toFixed(7)}`;
/** Radians a metre, as turns a metre. */
const per = (radians: number): string => (radians / (2 * Math.PI)).toFixed(6);

/**
 * `bayVeil(at, away, now, air)`: the colour of the fog in front of a place in the world, `away` metres
 * off, and how much of it there is. `air` is the colour of the horizon and `now` {@link BAY_DRIFT}, or
 * 0.
 */
export const BAY_FOG_GLSL = /* glsl */ `
/** What a fog that comes in between two places amounts to on the way to a third. */
float bayPassed(float at, float from, float to) {
  float t = clamp((at - from) / (to - from), 0.0, 1.0);
  return 0.5 * t * t * (to - from) + max(at - to, 0.0);
}
float baySouth(float z) {
  return bayPassed(z, ${f(SOUTH_BANK.from)}, ${f(SOUTH_BANK.thick)}) - bayPassed(z, ${f(SOUTH_BANK.thins)}, ${f(SOUTH_BANK.to)});
}
float bayWest(float x) {
  return bayPassed(-x, ${f(WEST_BANK.from)}, ${f(WEST_BANK.edge)}) * ${f(1 / WEST_SIGHT_M)}
    + bayPassed(-x, ${f(WEST_BANK.edge)}, ${f(WEST_BANK.closed)}) * ${f(1 / CLOSED_SIGHT_M)};
}
${GATE_FOG_GLSL}
/** The fog's own colour, out of the horizon's: whiter by day, apricot late, lit by the town at night. */
vec3 bayInk(vec3 air) {
  float most = max(air.r, max(air.g, air.b));
  return air * 0.96 + most * vec3(0.27, 0.215, 0.235) + vec3(0.05, 0.034, 0.022) * (1.0 - smoothstep(0.05, 0.3, most));
}
/** A wave from -1 to 1 for every whole turn. A sine to look at, and this is asked at every pixel. */
float bayWave(float turns) {
  float t = abs(fract(turns) * 2.0 - 1.0);
  return t * t * (6.0 - 4.0 * t) - 1.0;
}
/** Long slow swells, from -1 to 1. */
float baySwell(vec2 at, float now) {
  return 0.6 * bayWave(at.x * ${per(0.0031)} + at.y * ${per(0.0017)} - ${wave(150)}) + 0.4 * bayWave(at.y * ${per(0.0073)} - at.x * ${per(0.0021)} + ${wave(230)});
}
/** How far down the near slope the fog has come, in tongues that reach out and draw back. */
float bayTongue(vec3 at, float now) {
  float reach = 0.62 * bayWave(at.z * ${per(0.0083)} + ${wave(70)}) + 0.38 * bayWave(at.z * ${per(0.019)} + at.x * ${per(0.002)} - ${wave(110)});
  // The farther south, the farther it has come: there it runs into the bank at the foot of the hills.
  float edge = -1790.0 + 340.0 * reach + 0.24 * clamp(at.z - 2700.0, 0.0, 2200.0);
  // It pours over the saddles, and only the tops and the mast are clear of it.
  float top = 243.0 + 24.0 * bayWave(at.z * ${per(0.011)} + at.x * ${per(0.004)} - ${wave(190)});
  return (1.0 - smoothstep(edge - 330.0, edge + 70.0, at.x)) * (1.0 - smoothstep(top - 34.0, top + 8.0, at.y))
    * smoothstep(1100.0, 2100.0, at.z);
}
vec4 bayVeil(vec3 at, float away, float now, vec3 air) {
  // Most of the city is not in it and does not look through it. This runs for every pixel, so each
  // part is worked out only by what can be in it.
  bool isSouth = max(at.z + 190.0, cameraPosition.z) > ${f(SOUTH_BANK.from)};
  bool isWest = min(at.x - 95.0, cameraPosition.x) < ${f(-WEST_BANK.from)};
  bool isUnderTongue = at.x < -850.0 && at.z > 1100.0 && at.y < 281.0;
  bool isGate = ${GATE_NEAR_GLSL};
  if (!isSouth && !isWest && !isUnderTongue && !isGate) return vec4(0.0);
  float hills = isWest ? 1.0 - gateClear() : 0.0;
  float swell = baySwell(at.xz, now);
  float strait = 1.0 - smoothstep(${f(STRAIT_Z - 500)}, ${f(STRAIT_Z)}, at.z);
  float atY = max(at.y, ${f(STREETS_M)});
  float eyeY = max(cameraPosition.y, ${f(STREETS_M)});
  float low = min(atY, eyeY);
  float tall = max(abs(atY - eyeY), 1.0);
  // Its front is no straight line either: it reaches into some streets and not yet into others.
  float worn = 190.0 * swell * smoothstep(250.0, 1000.0, away);
  float south = 0.0;
  if (isSouth) {
    float way = at.z - cameraPosition.z;
    way = abs(way) < 1.0 ? 1.0 : way;
    south = (baySouth(cameraPosition.z + way + worn) - baySouth(cameraPosition.z)) / way * ${f(1 / SOUTH_SIGHT_M)};
    south *= clamp((${f(SOUTH_TOP_M)} + 20.0 * swell - low) / tall, 0.0, 1.0);
  }
  float west = 0.0;
  if (hills > 0.0) {
    float way = at.x - cameraPosition.x;
    way = abs(way) < 1.0 ? -1.0 : way;
    west = -(bayWest(cameraPosition.x + way - 0.5 * worn) - bayWest(cameraPosition.x)) / way;
    west = abs(west) * clamp((mix(${f(WEST_TOP_M)}, 46.0, strait) + mix(26.0, 14.0, strait) * swell - low) / tall, 0.0, 1.0) * hills;
  }
  float north = isGate ? gateNorth(at, swell) : 0.0;
  float clear = exp(-away * (south + west * mix(1.0, 0.06, strait) + north));
  if (at.x < ${f(-WEST_BANK.edge + LAST_GROUND_M + 14)})
    clear *= 1.0 - (1.0 - smoothstep(${f(-WEST_BANK.edge + 15)}, ${f(-WEST_BANK.edge + LAST_GROUND_M)}, at.x + 14.0 * swell)) * smoothstep(4.0, 45.0, away)
      * (1.0 - smoothstep(${f(WEST_TOP_M - 30)}, ${f(WEST_TOP_M + 26)}, at.y)) * (1.0 - strait) * hills;
  if (isUnderTongue) clear *= 1.0 - 0.9 * bayTongue(at, now) * away / (away + 650.0);
  float fog = 1.0 - clear;
  if (fog < 0.002) return vec4(0.0);
  // Whoever is in it sees nothing else, and then it is the sky as well.
  float inside = clamp((baySouth(cameraPosition.z + 1.0) - baySouth(cameraPosition.z)) + smoothstep(${f(WEST_BANK.edge)}, ${f(WEST_BANK.closed)}, -cameraPosition.x) * hills, 0.0, 1.0)
    * (1.0 - smoothstep(${f(OUT_M.from)}, ${f(OUT_M.to)}, cameraPosition.y));
  if (isGate) inside = max(inside, gateInside());
  // Light catches the top of it, and it has a lit side to every swell, cut like the clouds'.
  vec3 ink = bayInk(air) * (0.9 + 0.09 * smoothstep(20.0, 170.0, at.y) + 0.075 * smoothstep(-0.06, 0.06, swell) * smoothstep(300.0, 900.0, away));
  return vec4(mix(ink, air, inside), fog);
}
/** Water, farther out than the model's: the same wash of air, and gone only at the horizon. */
vec3 bayWater(vec3 colour, float away, vec3 air, float night) {
  colour = mix(colour, air * vec3(0.6, 0.72, 0.98), smoothstep(180.0, 2600.0, away) * (0.4 - 0.16 * night));
  return mix(colour, air, 1.0 - exp(-max(away - 2000.0, 0.0) * 0.00007));
}
`;

/** How thick the fog is round a camera, `0`–`1`, for the sky over it. The sum is the shader's. */
export function fogRoundAt(x: number, y: number, z: number): number {
  const ramp = (at: number, from: number, to: number): number =>
    Math.min(1, Math.max(0, (at - from) / (to - from)));
  const south =
    ramp(z, SOUTH_BANK.from, SOUTH_BANK.thick) - ramp(z, SOUTH_BANK.thins, SOUTH_BANK.to);
  const west =
    ramp(-x, WEST_BANK.edge, WEST_BANK.closed) *
    ramp(z, STRAIT_Z - 500, STRAIT_Z) *
    (1 - gateClearAt(x, z));
  const hills = Math.min(1, south + west) * (1 - ramp(y, OUT_M.from, OUT_M.to));
  return Math.max(hills, gateInsideAt(x, y, z));
}
