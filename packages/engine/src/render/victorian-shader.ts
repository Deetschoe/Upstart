/**
 * What the painted houses round Alamo Square are made of, close up: boards, scalloped shingles,
 * sashes, balusters, carved friezes, slate in bands. No texture, as everywhere in the city; every
 * pattern goes by where it is on its own face, see `alamo/kit.ts`.
 *
 * It is one more part of the city's own shader (`sf-shader.ts`), so the light, the lamps by night
 * and the fog are those of the houses next door.
 */

/** What a face is. Above every kind the city has, because they are told apart by the number. */
export const VICTORIAN = Object.freeze({
  paint: 40,
  boards: 41,
  scales: 42,
  sash: 43,
  arched: 44,
  door: 45,
  garage: 46,
  /** Roof shingles. With a pitch, every other band of that many decimetres is slate. */
  shingles: 47,
  /** Boards with a row of windows to every storey: sides, backs, and whole fronts from afar. */
  storeys: 48,
  /** Balusters, and with a seed of 1 a lattice, 2 a row of rings, 3 brackets under a cornice. */
  rail: 49,
  stone: 50,
  gold: 51,
  lamp: 52,
  /** Pavement. It is drawn as if it lay a little nearer, as the city's own is. */
  slabs: 53,
  steps: 54,
  /** Coloured glass that lights up when somebody rings. The pitch is its turn. */
  stained: 55,
  leaves: 56,
  flowers: 57,
  deck: 58,
  frieze: 59,
  /** Rays from the middle of the foot, as over a porch. */
  sunburst: 60,
});

export type VictorianSurface = keyof typeof VICTORIAN;

/** `x` is how many of the coloured windows are lit, `y` how brightly. See `alamo/doorbell.ts`. */
export const VICTORIAN_UNIFORMS = { show: { value: { x: 0, y: 0 } } };

export const VICTORIAN_VERTEX = /* glsl */ `
// How high it is over the pavement, for the street lamps.
vSurfaceB.w = surface.w * 0.1;
if (abs(surface.x - ${VICTORIAN.slabs.toFixed(1)}) < 0.5) {
  float off = length(mvPosition.xyz);
  gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - min(0.005 * off, 0.4) / max(off, 1.0)), 1.0);
}
`;

const is = (surface: VictorianSurface): string => `kind < ${(VICTORIAN[surface] + 0.5).toFixed(1)}`;

export const VICTORIAN_GLSL = /* glsl */ `
uniform vec2 victorianShow;

vec3 vicBoards(vec3 colour, float u, float v, float seed, vec2 w) {
  float fine = 1.0 - smoothstep(0.03, 0.12, w.y);
  colour *= 1.0 + 0.07 * fine * (cityHash(vec2(floor(v / 0.15), seed * 91.0)) - 0.5);
  colour *= 1.0 + 0.09 * (cityNoise(vec2(u, v) * 0.5 + seed * 50.0) - 0.5);
  return colour * (1.0 - 0.3 * stripes(v, 0.15, 0.026, w.y));
}

vec3 vicScales(vec3 colour, float u, float v, vec2 w) {
  vec2 q = vec2(u / 0.22, v / 0.17);
  float row = floor(q.y);
  q.x += 0.5 * mod(row, 2.0);
  float x = 2.0 * abs(fract(q.x) - 0.5);
  float hang = fract(q.y) - 0.62 * (1.0 - sqrt(max(0.0, 1.0 - x * x)));
  float fine = 1.0 - smoothstep(0.03, 0.1, max(w.x, w.y));
  float gap = 1.0 - smoothstep(-0.05, 0.12, hang);
  float tone = 0.2 * (cityHash(vec2(floor(q.x), row)) - 0.5);
  return colour * mix(0.86, (1.0 + tone) * (1.0 - 0.45 * gap), fine);
}

vec3 vicShingles(vec3 colour, float u, float v, float bands, vec2 w) {
  if (bands > 0.0) {
    float on = stripes(v + 0.5 * bands, bands * 2.0, bands, w.y);
    colour = mix(colour, vec3(0.2, 0.21, 0.23), on);
  }
  float row = floor(v / 0.2);
  float fine = 1.0 - smoothstep(0.05, 0.2, max(w.x, w.y));
  float tone = cityHash(vec2(floor(u / 0.3 + 0.5 * mod(row, 2.0)), row));
  colour *= 1.0 + 0.3 * fine * (tone - 0.5);
  colour *= 0.92 + 0.16 * cityNoise(vec2(u, v) * 0.4);
  return colour * (1.0 - 0.32 * stripes(v, 0.2, 0.03, w.y));
}

// One window, drawn over its whole face: the face is the frame, and its colour is the trim's.
void vicSash(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, float seed, vec2 w) {
  vec3 trim = colour;
  vec2 half_ = vec2(max(0.5 * run - 0.14, 0.12), max(0.5 * top - 0.2, 0.1));
  cityWindow(vec2(u - 0.5 * run, v), w, half_, 0.16, trim, vec2(seed * 255.0, 3.0), 0.55, 1.0, colour, glow);
}

void vicStoreys(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, float seed, vec2 w) {
  vec3 body = vicBoards(colour, u, v, seed, w);
  vec3 trim = mix(colour, vec3(0.8, 0.77, 0.7), 0.75);
  float bay = run / max(1.0, floor(run / 3.1 + 0.5));
  // Storeys are counted down from the cornice, for it is the foot of a wall that a hill cuts off.
  float down = top - v - 0.5;
  float storey = floor(down / 3.3);
  float up = 3.3 - (down - storey * 3.3);
  vec2 cell = vec2(floor(u / bay), storey);
  float has = step(0.14, cityHash(cell + seed * 71.0)) * step(0.0, down) * step(1.6, v - up + 0.8) * step(1.8, run);
  colour = body;
  if (has > 0.5) {
    cityWindow(vec2((fract(u / bay) - 0.5) * bay, up), w, vec2(0.46, 0.86), 0.8, trim, cell + seed * 255.0, 0.4, 1.0, colour, glow);
  }
  colour = mix(colour, trim, band(top - v, 0.0, 0.34, w.y));
}

void vicRail(inout vec3 colour, float u, float v, float run, float top, float style, vec2 w) {
  vec3 gap = colour * 0.2;
  float on;
  if (style < 0.5) {
    on = stripes(u, 0.17, 0.075 + 0.03 * cos(v / top * 18.8), w.x);
  } else if (style < 1.5) {
    on = max(stripes(u + v, 0.26, 0.09, w.x + w.y), stripes(u - v, 0.26, 0.09, w.x + w.y));
  } else if (style < 2.5) {
    float r = length(vec2((fract(u / 0.3) - 0.5) * 0.3, v - 0.5 * top));
    float soft = max(w.x, w.y);
    on = mix(band(r, 0.075, 0.125, soft), 0.35, smoothstep(0.08, 0.2, soft));
  } else {
    // Brackets: broad at the top and tapering to the wall below.
    float at = abs(fract(u / 0.5) - 0.5) * 0.5;
    on = mix(band(at, 0.0, 0.05 + 0.08 * smoothstep(0.0, 1.0, v / top), w.x), 0.4, smoothstep(0.2, 0.5, w.x));
    gap = colour * 0.62;
  }
  float edge = max(1.0 - band(v, 0.07, top - 0.07, w.y), 1.0 - band(u, 0.05, run - 0.05, w.x));
  colour = mix(gap, colour, max(on, style < 2.5 ? edge : 0.0));
}

void vicDoor(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, float seed, vec2 w) {
  vec3 wood = colour;
  float x = abs(u - 0.5 * run);
  float leaf = run > 1.5 ? abs(x - 0.25 * run) : x;
  float wide = run > 1.5 ? 0.25 * run : 0.5 * run;
  float panel = box(vec2(leaf, v), vec2(-1.0, 0.22), vec2(wide - 0.16, 0.86), w);
  float light = box(vec2(leaf, v), vec2(-1.0, 1.02), vec2(wide - 0.16, min(1.92, top - 0.12)), w);
  float over = box(vec2(x, v), vec2(-1.0, 2.2), vec2(0.5 * run - 0.1, top - 0.08), w);
  colour = mix(colour, wood * 0.66, panel);
  float glass = max(light, over);
  colour = mix(colour, vec3(0.05, 0.06, 0.075), glass);
  colour = mix(colour, wood * 0.45, run > 1.5 ? band(x, -1.0, 0.015, w.x) : 0.0);
  colour = mix(colour, vec3(0.75, 0.52, 0.16), disc(vec2(x - (run > 1.5 ? 0.1 : 0.5 * run - 0.1), v - 0.98), 0.04, max(w.x, w.y)));
  glow += glass * (vec3(1.0, 0.68, 0.36) * cityNight * (0.75 + 0.25 * seed) + vec3(0.05, 0.06, 0.07) * (1.0 - cityNight));
}

void vicStained(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, float seed, float turn, vec2 w) {
  vec3 trim = colour;
  vec2 p = vec2(u - 0.5 * run, v);
  float pane = box(p, vec2(-0.5 * run + 0.13, 0.16), vec2(0.5 * run - 0.13, top - 0.16), w);
  vicSash(colour, glow, u, v, run, top, seed, w);
  // Leaded panes: small ones above in many colours, two tall ones below.
  float high = step(0.68 * top, v);
  vec2 q = high > 0.5 ? p / vec2(0.2, 0.2) : p / vec2(0.36, 0.52);
  vec2 cell = floor(q);
  float lead = 1.0 - box(fract(q), vec2(0.06), vec2(0.94), w * (high > 0.5 ? 5.0 : 2.4));
  float pick = cityHash(cell + seed * 41.0 + high * 7.0);
  vec3 hue = 0.52 + 0.48 * cos(6.2831 * (pick * 0.55 + turn * 0.13 + vec3(0.0, 0.33, 0.67)));
  colour = mix(colour, mix(hue * 0.3, vec3(0.04), lead), pane * high * 0.9);
  glow = mix(glow, hue * cityNight * 0.7 * (1.0 - lead), pane * high);
  float on = victorianShow.y * smoothstep(turn - 0.5, turn + 0.1, victorianShow.x);
  // The one whose turn it is just now is brightest.
  on *= 1.0 + 0.7 * (1.0 - smoothstep(0.0, 1.4, abs(victorianShow.x - turn)));
  vec3 lit = mix(hue * hue * 1.35, vec3(0.03), lead * 0.85);
  colour = mix(colour, vec3(0.02), pane * min(on, 1.0) * 0.8);
  glow = mix(glow, lit * on, pane * min(on, 1.0));
  glow += trim * hue * 0.25 * on * (1.0 - pane);
}

vec3 vicFrieze(vec3 colour, float u, float v, float top, vec2 w) {
  // A running scroll in white with a gold flower in every other bend of it.
  float soft = max(w.x, w.y);
  float x = u / 0.62;
  float side = mod(floor(x), 2.0) * 2.0 - 1.0;
  vec2 p = vec2((fract(x) - 0.5) * 0.62, v - 0.5 * top);
  float r = length(p) ;
  float curl = band(abs(r - 0.17 - 0.025 * side * sin(atan(p.y, p.x))), 0.0, 0.028, soft);
  curl = max(curl, band(abs(p.y - side * 0.13 * cos(p.x * 5.0)), 0.0, 0.024, soft));
  curl = mix(curl, 0.35, smoothstep(0.06, 0.16, soft));
  colour = mix(colour, vec3(0.82, 0.8, 0.74), curl * band(v, 0.05, top - 0.05, w.y));
  colour = mix(colour, vec3(0.78, 0.5, 0.12), disc(p, 0.075, soft));
  return mix(colour, vec3(0.8, 0.77, 0.7), 1.0 - band(v, 0.04, top - 0.04, w.y));
}

void victorian(inout vec3 colour, inout vec3 glow, vec3 lamp) {
  float kind = vSurfaceB.x;
  float seed = vSurfaceB.y;
  float pitch = vSurfaceB.z;
  float u = vSurfaceA.x;
  float v = vSurfaceA.y;
  float run = max(vSurfaceA.z, 0.01);
  float top = max(vSurfaceA.w, 0.01);
  vec2 w = max(vec2(fwidth(u), fwidth(v)), vec2(1e-4));
  float soft = max(w.x, w.y);
  float wall = 1.0;
  citySlope = clamp(citySight(u), -6.0, 6.0);
  if (${is('paint')}) {
    colour *= 0.97 + 0.06 * cityNoise(vec2(u, v) * 1.3);
  } else if (${is('boards')}) {
    colour = vicBoards(colour, u, v, seed, w);
    colour *= 1.0 - 0.34 * smoothstep(0.9, 0.0, top - v);
  } else if (${is('scales')}) {
    colour = vicScales(colour, u, v, w);
  } else if (${is('sash')}) {
    vicSash(colour, glow, u, v, run, top, seed, w);
  } else if (${is('arched')}) {
    vec3 trim = colour;
    float x = u - 0.5 * run;
    float spring = top - 0.5 * run;
    float reach = v > spring ? length(vec2(x, v - spring)) : abs(x);
    float pane = band(reach, -1.0, 0.5 * run - 0.14, soft) * step(0.16, v);
    cityWindow(vec2(x, v), w, vec2(0.5 * run + 1.0, 0.5 * top), 0.0, trim, vec2(seed * 255.0, 5.0), 0.6, 1.0, colour, glow);
    float bar = band(v, 0.55 * top - 0.035, 0.55 * top + 0.035, w.y);
    colour = mix(trim, colour, pane * (1.0 - bar));
    glow *= pane * (1.0 - bar);
  } else if (${is('door')}) {
    vicDoor(colour, glow, u, v, run, top, seed, w);
  } else if (${is('garage')}) {
    vec2 q = vec2(u / (run / max(2.0, floor(run / 0.62 + 0.5))), v / 0.55);
    float panel = box(fract(q), vec2(0.13), vec2(0.87), w * vec2(1.6, 1.8));
    float eyes = seed > 0.5 ? panel * step(top - 0.58, v) : 0.0;
    colour *= 1.0 - 0.2 * panel;
    colour = mix(colour, vec3(0.05, 0.06, 0.07), eyes);
    colour *= 1.0 - 0.5 * smoothstep(0.35, 0.0, top - v);
  } else if (${is('shingles')}) {
    colour = vicShingles(colour, u, v, pitch, w);
    wall = 0.0;
  } else if (${is('storeys')}) {
    vicStoreys(colour, glow, u, v, run, top, seed, w);
  } else if (${is('rail')}) {
    vicRail(colour, u, v, run, top, seed * 255.0, w);
  } else if (${is('stone')}) {
    colour = cityBrick(colour, vec2(u, v) / 3.1, w / 3.1);
    colour *= 0.86 + 0.28 * cityNoise(vec2(u, v) * 1.7);
  } else if (${is('gold')}) {
    colour *= 0.85 + 0.3 * cityNoise(vec2(u, v) * 9.0);
    glow += colour * (0.14 * (1.0 - cityNight) + 0.1 * cityNight);
  } else if (${is('lamp')}) {
    glow += colour * (0.12 + 1.5 * cityNight);
  } else if (${is('slabs')}) {
    vec2 at = vCityPosition.xz;
    float px = max(length(fwidth(at)) * 0.7, 1e-4);
    colour = cityConcrete(colour, vec2(u, v), at, w, 1.5, px);
    wall = 0.0;
  } else if (${is('steps')}) {
    colour *= 0.86 + 0.2 * cityNoise(vCityPosition.xz * 3.0 + v);
    colour *= 1.0 - 0.3 * band(top - v, 0.0, 0.03, w.y) * step(top, 1.0);
  } else if (${is('stained')}) {
    vicStained(colour, glow, u, v, run, top, seed, pitch * 10.0, w);
  } else if (${is('leaves')}) {
    float leaf = cityNoise(vCityPosition.xz * 7.0 + vCityPosition.y * 5.0);
    colour *= 0.62 + 0.75 * leaf;
    wall = 0.0;
  } else if (${is('flowers')}) {
    // From above on whatever lies, from the side on whatever stands: neither draws them out long.
    vec3 lies = normalize(cross(dFdx(vCityPosition), dFdy(vCityPosition)));
    vec2 at = 11.0 * (abs(lies.y) > 0.5 ? vCityPosition.xz : vec2(vCityPosition.x + vCityPosition.z, vCityPosition.y));
    vec2 cell = floor(at);
    float near = 1.0 - smoothstep(0.05, 0.2, soft);
    float dot_ = disc(fract(at) - 0.5, 0.4, 11.0 * soft) * step(0.3, cityHash(cell));
    vec3 green = vec3(0.09, 0.2, 0.07) * (0.7 + 0.6 * cityHash(cell + 3.0));
    colour = mix(mix(green, colour, 0.45), mix(green, colour * (0.75 + 0.5 * cityHash(cell + 9.0)), dot_), near);
    wall = 0.0;
  } else if (${is('deck')}) {
    cityRoof(colour, glow);
    wall = 0.0;
  } else if (${is('frieze')}) {
    colour = vicFrieze(colour, u, v, top, w);
  } else {
    vec2 p = vec2(u - 0.5 * run, v + 0.05);
    float turn = atan(p.y, p.x) / 3.14159 * 13.0;
    float ray = mix(band(abs(fract(turn) - 0.5), 0.0, 0.27, max(fwidth(turn), 1e-3)), 0.5, smoothstep(0.1, 0.3, soft));
    colour = mix(colour * 0.42, colour, ray);
    colour = mix(colour, vec3(0.78, 0.5, 0.12), disc(p, 0.22, soft));
    glow += colour * 0.05;
  }
  vec3 paint = colour;
  // The street lamps reach the first floor or so, and what is above is left to its windows.
  float high = vSurfaceB.w;
  if (wall > 0.5) {
    glow += paint * lamp * 0.2 * (1.0 - smoothstep(0.0, 10.0, high));
    colour *= 1.0 - cityNight * mix(0.4, 0.74, smoothstep(2.5, 13.0, high));
  } else {
    glow += paint * NIGHT_AIR * 0.8 * cityNight;
    colour *= 1.0 - 0.72 * cityNight;
  }
}
`;
