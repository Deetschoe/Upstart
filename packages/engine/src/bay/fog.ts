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

import { CITY_PARTS, type Bounds } from '../district/edge.js';
import { FOOT_Z } from '../outer/ground.js';
import { GATE_FOG_GLSL, GATE_NEAR_GLSL, gateInsideAt } from './gate-fog.js';

/** Where the southern bank starts, is all there, starts to thin and is gone, going south. */
export const SOUTH_BANK = Object.freeze({
  from: FOOT_Z + 188,
  thick: FOOT_Z + 628,
  thins: FOOT_Z + 1028,
  to: FOOT_Z + 1828,
});
/**
 * West of Mount Davidson, where there is no land beyond the last streets, it lies farther north.
 * Between `from` and `to`, going west, it draws up this much, and stands higher, because so do those
 * hills. Lake Merced and the campus beside it are clear of it.
 */
export const SUNSET_BANK = Object.freeze({ from: 2750, to: 3450, northM: 500, topM: 250 });

/** How far one sees in the thick of it, as the way light loses two thirds on. */
export const SOUTH_SIGHT_M = 170;
/** Where the top is, and how far it rises and falls. */
export const SOUTH_TOP_M = 112;

/**
 * Streets and roofs are as deep in it as each other: told apart, every row of houses is a streak.
 * So whatever stands lower than this is taken to stand at it.
 */
const STREETS_M = 58;
/** Between these heights a camera comes out of the top of it. */
const OUT_M = Object.freeze({ from: 90, to: 165 });

/**
 * Where the world ends the air itself thickens, over this much of the way there, whatever one looks
 * at. It goes by where the camera is: from inside the city the far shores stand as clear as ever, and
 * from out there the city is what fades.
 */
export const END_M = 520;
/** How far one sees in the last of it, as the way light loses two thirds on. */
const END_SIGHT_M = 34;
/** On the road north of the Golden Gate the fog of the headland does this, and does it alone. */
const END_PARTS: readonly Bounds[] = CITY_PARTS.map((part) =>
  part.minZ < -5000 ? { ...part, minZ: part.minZ - 2 * END_M } : part,
);

/** Going south, where it begins to come over the last hills and where all of it does. */
const TONGUE_Z = Object.freeze({ from: FOOT_Z - 812, to: FOOT_Z + 88 });

/** Everything that moves in it comes round again after this long. */
export const DRIFT_WRAP_S = 3600;

/** Shared by whatever draws the fog moving. Written by `./far-land.ts`, once a frame. */
export const BAY_DRIFT = { value: 0 };

/** For a fragment shader with the uniform `bayNow`: its fog moves. See `render/edge-fog.ts`. */
export const BAY_NOW_GLSL = '\nuniform float bayNow;\n#define BAY_NOW bayNow\n';

const f = (value: number): string => (Number.isInteger(value) ? value.toFixed(1) : String(value));

/** How a clock of seconds moves a wave on, in whole turns to the wrap so that nothing ever jumps. */
const wave = (turns: number): string => `now * ${(turns / DRIFT_WRAP_S).toFixed(7)}`;
const roomGlsl = ({ minX, maxX, minZ, maxZ }: Bounds): string =>
  `min(min(p.x - ${f(minX)}, ${f(maxX)} - p.x), min(p.y - ${f(minZ)}, ${f(maxZ)} - p.y))`;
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
/** How much of the bank behind the Sunset there is at a place, from 0 to 1. */
float baySunset(float x) {
  return smoothstep(${f(SUNSET_BANK.from)}, ${f(SUNSET_BANK.to)}, -x);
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
  float edge = -2010.0 + 340.0 * reach + 0.24 * clamp(at.z - ${f(FOOT_Z - 412)}, 0.0, 2200.0);
  // It pours over the saddles, and only the tops and the mast are clear of it.
  float top = 243.0 + 24.0 * bayWave(at.z * ${per(0.011)} + at.x * ${per(0.004)} - ${wave(190)});
  return (1.0 - smoothstep(edge - 330.0, edge + 70.0, at.x)) * (1.0 - smoothstep(top - 34.0, top + 8.0, at.y))
    * smoothstep(${f(TONGUE_Z.from)}, ${f(TONGUE_Z.to)}, at.z);
}
/** How near whoever looks is to the end of the world, from 0 to 1. */
float bayEnd() {
  vec2 p = cameraPosition.xz;
  float room = ${END_PARTS.map(roomGlsl).reduce((all, one) => `max(${all}, ${one})`)};
  return clamp(1.0 - room * ${f(Number((1 / END_M).toFixed(6)))}, 0.0, 1.0);
}
vec4 bayVeil(vec3 at, float away, float now, vec3 air) {
  // Most of the city is not in it and does not look through it. This runs for every pixel, so each
  // part is worked out only by what can be in it.
  // The one of the two places that lies farther west says which bank it is: neither end of a look
  // into it is ever clear of it.
  float sunset = baySunset(min(at.x, cameraPosition.x));
  float north = sunset * ${f(SUNSET_BANK.northM)};
  bool isSouth = max(at.z + 190.0, cameraPosition.z) + north > ${f(SOUTH_BANK.from)};
  bool isUnderTongue = at.x < -950.0 && at.z > ${f(TONGUE_Z.from)} && at.y < 281.0;
  bool isGate = ${GATE_NEAR_GLSL};
  float end = bayEnd();
  if (!isSouth && !isUnderTongue && !isGate && end <= 0.0) return vec4(0.0);
  float swell = baySwell(at.xz, now);
  float clear = 1.0;
  if (isSouth) {
    float atY = max(at.y, ${f(STREETS_M)});
    float eyeY = max(cameraPosition.y, ${f(STREETS_M)});
    // Its front is no straight line either: it reaches into some streets and not yet into others.
    float worn = 190.0 * swell * smoothstep(250.0, 1000.0, away);
    // Over the way that is asked about, worn front and all: over the bare one it grew without end
    // where somebody looks due east or west, and the bank had a cut from top to bottom there.
    float way = at.z - cameraPosition.z + worn;
    way = abs(way) < 1.0 ? 1.0 : way;
    float from = cameraPosition.z + north;
    float south = (baySouth(from + way) - baySouth(from)) / way * ${f(1 / SOUTH_SIGHT_M)};
    float top = mix(${f(SOUTH_TOP_M)}, ${f(SUNSET_BANK.topM)}, sunset) + 20.0 * swell;
    south *= clamp((top - min(atY, eyeY)) / max(abs(atY - eyeY), 1.0), 0.0, 1.0);
    clear = exp(-away * south);
  }
  if (isGate) clear *= exp(-away * gateNorth(at, swell));
  if (isUnderTongue) clear *= 1.0 - 0.9 * bayTongue(at, now) * away / (away + 650.0);
  clear *= exp(-away * end * end * end * ${f(Number((1 / END_SIGHT_M).toFixed(5)))});
  float fog = 1.0 - clear;
  if (fog < 0.002) return vec4(0.0);
  // Whoever is in it sees nothing else, and then it is the sky as well.
  float stands = cameraPosition.z + baySunset(cameraPosition.x) * ${f(SUNSET_BANK.northM)};
  float inside = clamp(baySouth(stands + 1.0) - baySouth(stands), 0.0, 1.0)
    * (1.0 - smoothstep(${f(OUT_M.from)}, ${f(OUT_M.to)}, cameraPosition.y - baySunset(cameraPosition.x) * ${f(SUNSET_BANK.topM - SOUTH_TOP_M)}));
  if (isGate) inside = max(inside, gateInside());
  inside = max(inside, smoothstep(0.1, 0.65, end));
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
  const sunset = ramp(-x, SUNSET_BANK.from, SUNSET_BANK.to);
  const at = z + sunset * SUNSET_BANK.northM;
  const south =
    ramp(at, SOUTH_BANK.from, SOUTH_BANK.thick) - ramp(at, SOUTH_BANK.thins, SOUTH_BANK.to);
  const topM = sunset * (SUNSET_BANK.topM - SOUTH_TOP_M);
  const hills = Math.min(1, south) * (1 - ramp(y - topM, OUT_M.from, OUT_M.to));
  const end = ramp(endAt(x, z), 0.1, 0.65);
  return Math.max(hills, gateInsideAt(x, y, z), end * end * (3 - 2 * end));
}

/** How near a camera is to the end of the world, `0`–`1`. The sum is the shader's. */
export function endAt(x: number, z: number): number {
  let room = -Infinity;
  for (const { minX, maxX, minZ, maxZ } of END_PARTS) {
    room = Math.max(room, Math.min(x - minX, maxX - x, z - minZ, maxZ - z));
  }
  return Math.min(1, Math.max(0, 1 - room / END_M));
}
