/**
 * What gets put up without asking, as GLSL: posters, paint-can letters, tags, stencils and the
 * pictures on shutters. The drawings of the first three are in `wall-shader.ts`.
 *
 * Which piece hangs where comes from the wall's own number, so a wall keeps its art for good. It
 * goes on the bare stretches between the bays of a side wall: what is in the middle of a bay is a
 * door, a window or the gas meters, and nobody paints those. A house front only has its garage door
 * to paint, and a shop its shutter. How much there is depends on the part of town. No loop in here,
 * for the reason given in `wall-shader.ts`.
 */
import { Vector4 } from 'three';

/** Doors that nothing is painted beside, the nearest ones to whoever looks. */
const KEPT_DOORS = 4;
/** `x, y, z` of the middle of a door and `w` 1 for one that is there. */
export const KEPT_DOOR_UNIFORM = {
  value: Array.from({ length: KEPT_DOORS }, () => new Vector4()),
};
/** Further off than this a piece of paper beside a door is too small to make out. */
const DOOR_REACH_M = 150;

/** Tells the walls which doors are near. A company's front is its own, and stays clean. */
export function keepDoorsClean(
  doors: readonly { readonly x: number; readonly z: number }[],
  eyeX: number,
  eyeZ: number,
): void {
  const near = doors
    .map((door) => ({ door, away: Math.hypot(door.x - eyeX, door.z - eyeZ) }))
    .filter(({ away }) => away < DOOR_REACH_M)
    .sort((a, b) => a.away - b.away);
  KEPT_DOOR_UNIFORM.value.forEach((slot, n) => {
    const door = near[n]?.door;
    slot.set(door?.x ?? 0, 0, door?.z ?? 0, door === undefined ? 0 : 1);
  });
}

export const STREET_ART_GLSL = /* glsl */ `
uniform vec4 cityDoors[${String(KEPT_DOORS)}];

// How much paint a quarter wears: the Mission most, then the warehouses, the quiet hills least.
float cityPaint() {
  vec2 at = vCityWorld.xz;
  vec2 off = abs(at - vec2(-300.0, 1900.0)) - vec2(660.0, 1120.0);
  float mission = 1.0 - smoothstep(0.0, 260.0, max(off.x, off.y));
  return max(mission, 0.55 * (1.0 - smoothstep(700.0, 1050.0, distance(at, vec2(1150.0, 200.0)))));
}

bool cityByDoor(vec4 door) {
  return door.w > 0.5 && distance(vCityWorld.xz, door.xz) < 4.5;
}
bool cityKeptClean() {
  return cityByDoor(cityDoors[0]) || cityByDoor(cityDoors[1]) || cityByDoor(cityDoors[2])
    || cityByDoor(cityDoors[3]);
}

// Cut out of card and sprayed through in one go: a fish, an umbrella, a cat, a moon over a wave.
void cityStencil(inout vec3 colour, vec2 p, float pick, vec2 w) {
  if (abs(p.x) > 0.6 || abs(p.y) > 0.6) return;
  float e = max(w.x, w.y);
  float kind = floor(fract(pick * 17.0) * 4.0);
  float flip = fract(pick * 43.0) < 0.5 ? -1.0 : 1.0;
  vec2 q = vec2(p.x * flip, p.y);
  float cut;
  if (kind < 1.0) {
    cut = band(length(q * vec2(0.75, 1.5)), 0.0, 0.25, e);
    cut = max(cut, band(abs(q.y), 0.0, (q.x - 0.24) * 0.95, e) * band(q.x, 0.24, 0.45, w.x));
    cut *= 1.0 - disc(q - vec2(-0.19, 0.04), 0.03, e);
    cut *= 1.0 - band(abs(length(q - vec2(-0.32, 0.0)) - 0.27), 0.0, 0.014, e);
  } else if (kind < 2.0) {
    float r = length(q - vec2(0.0, 0.05));
    cut = band(r, 0.0, 0.36, e) * band(q.y, 0.05 + 0.05 * abs(sin(q.x * 17.0)), 1.0, w.y);
    cut *= 1.0 - band(abs(abs(q.x) - 0.12 - 0.1 * (0.4 - q.y)), 0.0, 0.012, w.x);
    cut = max(cut, band(abs(q.x), 0.0, 0.018, w.x) * band(q.y, -0.34, 0.08, w.y));
    cut = max(cut, band(abs(length(q - vec2(0.06, -0.34)) - 0.06), 0.0, 0.018, e) * band(q.y, -1.0, -0.33, w.y));
  } else if (kind < 3.0) {
    // Sitting with its back to the street.
    cut = band(length((q - vec2(0.0, -0.2)) * vec2(1.25, 0.9)), 0.0, 0.24, e);
    cut = max(cut, disc(q - vec2(0.0, 0.13), 0.13, e));
    cut = max(cut, band(abs(abs(q.x) - 0.085), 0.0, 0.045 - (q.y - 0.21) * 0.42, w.x) * band(q.y, 0.17, 0.32, w.y));
    cut = max(cut, band(abs(length(q - vec2(0.3, -0.27)) - 0.13), 0.0, 0.03, e) * step(-0.36, q.y - q.x * 0.3));
  } else {
    cut = disc(q - vec2(0.02, 0.13), 0.2, e) * (1.0 - disc(q - vec2(0.11, 0.18), 0.17, e));
    cut = max(cut, band(abs(q.y + 0.2 - 0.045 * sin(q.x * 15.0)), 0.0, 0.026, w.y) * band(abs(q.x), 0.0, 0.36, w.x));
    cut = max(cut, band(abs(q.y + 0.31 - 0.045 * sin(q.x * 15.0 + 1.5)), 0.0, 0.026, w.y) * band(abs(q.x), 0.0, 0.28, w.x));
  }
  float t = fract(pick * 71.0);
  vec3 ink = t < 0.4 ? vec3(0.03) : t < 0.6 ? vec3(0.62, 0.07, 0.05) : t < 0.8 ? vec3(0.03, 0.2, 0.32) : vec3(0.85, 0.83, 0.76);
  colour = mix(colour, ink, 0.1 * (1.0 - smoothstep(0.2, 0.55, length(p))));
  colour = mix(colour, ink, 0.88 * cut);
}

// 'bay' is the width of one, and 'own' the number no other wall has.
void cityStreetArt(inout vec3 colour, float u, float v, float run, float bay, float own, vec2 w) {
  if (v < 0.1 || v > 2.6 || run < 3.2 || w.x > 0.2) return;
  float bays = floor(run / bay + 0.5);
  float cell = clamp(floor(u / bay + 0.5), 0.0, bays);
  bool end_ = cell < 0.5 || cell > bays - 0.5;
  // Half the width of the bare wall here, which at either end of the building is half as wide.
  float free_ = (bay * 0.5 - 0.68) * (end_ ? 0.5 : 1.0);
  float x = u - cell * bay + (cell < 0.5 ? -free_ : end_ ? free_ : 0.0);
  if (abs(x) > free_ + 0.1) return;
  float much = cityPaint();
  float pick = cityHash(vec2(cell, own * 611.0)) / (end_ ? 0.04 + 0.2 * much : 0.4 + 0.34 * much);
  if (pick >= 1.0 || cityKeptClean()) return;
  float fade = 1.0 - smoothstep(0.08, 0.2, w.x);
  vec3 before = colour;
  if (!end_ && pick < 0.3) {
    float sheets = free_ > 1.5 ? 2.0 : 1.5;
    if (abs(x) < sheets * 0.74) cityPosters(colour, x + sheets * 0.74, v, own + cell, w);
  } else if (!end_ && pick < 0.64) {
    float size = min(1.0, free_ / 1.6);
    cityThrowUp(colour, vec2(x, v - 1.2) / size, fract(pick * 37.0), w / size);
  } else if (pick < (end_ ? 0.55 : 0.8)) {
    cityScrawl(colour, vec2(x, v - 1.35), fract(pick * 53.0), w);
  } else {
    cityStencil(colour, vec2(x, v - 1.15), fract(pick * 29.0), w);
  }
  colour = mix(before, colour, fade);
}

// A shop that is shut and stays shut, or a garage: slats, and something on them up to 'head'.
vec3 cityShutter(float u, float v, float run, float head, float own, vec2 w) {
  float t = fract(own * 57.0);
  vec3 steel = t < 0.3 ? vec3(0.3, 0.32, 0.32) : t < 0.55 ? vec3(0.07, 0.2, 0.24) : t < 0.8 ? vec3(0.42, 0.3, 0.12) : vec3(0.3, 0.09, 0.08);
  vec3 colour = steel;
  float x = u - run * 0.5;
  if (t < 0.45) {
    // The whole of it painted: hills one behind another, and a sun.
    vec3 a = cityInks(fract(own * 91.0), 0.0);
    vec3 b = cityInks(fract(own * 91.0), 1.0);
    vec3 c = cityInks(fract(own * 91.0), 2.0);
    colour = mix(c, a, smoothstep(0.4, 1.0, v / head) * 0.6);
    colour = mix(colour, vec3(0.86, 0.42, 0.1), disc(vec2(x - run * 0.16, v - head * 0.62), head * 0.2, max(w.x, w.y)));
    colour = mix(colour, mix(a, b, 0.5), band(v, -1.0, head * (0.46 + 0.1 * sin(x * 1.1 + own * 30.0)), w.y));
    colour = mix(colour, b, band(v, -1.0, head * (0.28 + 0.09 * sin(x * 1.7 + own * 50.0)), w.y));
    colour = mix(colour, b * 0.45, band(v, -1.0, head * (0.12 + 0.05 * sin(x * 2.9 + own * 70.0)), w.y));
  } else {
    float gap = run / max(1.0, floor(run / 4.6));
    float cell = floor(u / gap);
    float pick = cityHash(vec2(cell, own * 331.0));
    float size = min(min(1.15, head * 0.5), gap * 0.3);
    cityThrowUp(colour, vec2(u - (cell + 0.5) * gap, v - head * 0.48) / size, pick, w / size);
  }
  colour *= 1.0 - 0.34 * stripes(v, 0.11, 0.035, w.y);
  return colour * (0.75 + 0.1 * v);
}
`;
