/**
 * What stands on, in and in front of a wall, as GLSL: brick, rooms behind the glass, murals,
 * posters, paint-can letters, fire escapes, office towers and warehouses.
 *
 * A page of functions like `street-shader.ts`, under the same two rules. `city-shader.ts` decides
 * which wall gets which. All of it is worked out from metres along the wall and metres up, plus
 * one thing more: `citySlope`, how far a line of sight moves across the wall for every metre it
 * goes in. That is what puts a room behind a window and an iron stair in front of one on a wall
 * that is two triangles.
 *
 * There is no loop in here on purpose. ANGLE guards every loop it passes to Metal against running
 * for ever, and that alone made two short ones in a mural cost each wall in the city 5 ms at
 * 2560x1440, painted or not. A function called three times costs nothing until it is reached.
 */
import { SKY_OVER } from './sky-paint.js';

export const DISC_GLSL = /* glsl */ `// A disc with a soft edge a pixel wide.
float disc(vec2 p, float r, float w) {
  return 1.0 - smoothstep(r - w, r + w, length(p));
}
`;

/** What comes out of a can: fat letters and tags. `coast-shader.ts` sprays with it too. */
export const SPRAY_GLSL = /* glsl */ `
// One of those letters: how far p is from the edge of its stroke. k is its place in the word.
float cityLetter(vec2 p, float k, float pick) {
  float h = cityHash(vec2(k, pick * 91.0));
  vec2 q = p - vec2((k - 1.5) * 0.74, 0.08 * sin(k * 2.3 + pick * 9.0));
  float a = (h - 0.5) * 0.7;
  q = vec2(q.x + a * q.y, q.y);
  // Each is a ring or a hook: a stroke bent round a middle that is open or not.
  vec2 b = abs(q) - vec2(0.12, 0.26);
  float ring = abs(length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.1) - 0.13;
  float form = fract(h * 13.0) * 6.0;
  float flip = fract(h * 29.0) < 0.5 ? -1.0 : 1.0;
  if (form < 1.5) {
    // Open on one side, high or low.
    ring = max(ring, -max(abs(q.y - (h > 0.5 ? 0.12 : -0.1)) - 0.09, -q.x * flip));
  } else if (form < 2.5) {
    // Two hooks back to back, with a bar between them.
    ring = max(ring, -max(abs(q.y - 0.17 * flip) - 0.06, -q.x));
    ring = max(ring, -max(abs(q.y + 0.17 * flip) - 0.06, q.x));
    ring = min(ring, length(vec2(max(abs(q.x) - 0.12, 0.0), q.y)) - 0.11);
  } else if (form < 3.5) {
    // A post with two arms.
    ring = min(length(vec2(q.x + 0.14, max(abs(q.y) - 0.27, 0.0))) - 0.13,
      abs(q.x * 0.72 - abs(q.y) * 0.72 + 0.03) - 0.11);
    ring = max(ring, max(abs(q.x) - 0.3, abs(q.y) - 0.42));
  } else if (form < 4.5) {
    // Open at the top or the foot.
    ring = max(ring, -max(abs(q.x) - 0.09, -q.y * flip));
  }
  return ring;
}

// Fat letters nobody can read, filled, outlined and shaded: rounded strokes run together.
void cityThrowUp(inout vec3 colour, vec2 p, float pick, vec2 w) {
  if (abs(p.x) > 2.0 || abs(p.y) > 0.95) return;
  p.y += 0.1 * p.x * (pick - 0.5);
  float d = min(min(cityLetter(p, 0.0, pick), cityLetter(p, 1.0, pick)),
    min(cityLetter(p, 2.0, pick), cityLetter(p, 3.0, pick)));
  float e = max(w.x, w.y);
  vec3 fill = 0.52 + 0.42 * cos(6.2831 * (fract(pick * 5.0) + vec3(0.0, 0.33, 0.6)));
  fill = mix(fill, vec3(0.86), 0.55 * smoothstep(-0.1, 0.45, p.y));
  colour = mix(colour, vec3(0.025, 0.025, 0.05), 0.92 * band(d, -9.0, 0.07, e));
  colour = mix(colour, fill, 0.94 * band(d, -9.0, 0.0, e));
}

// One can, one line: a scrawl.
void cityScrawl(inout vec3 colour, vec2 p, float pick, vec2 w) {
  if (abs(p.x) > 0.8 || abs(p.y) > 0.5) return;
  float x = p.x * 9.0 + pick * 40.0;
  float y = 0.16 * sin(x) + 0.12 * sin(x * 1.7 + 1.0) * sin(x * 0.6);
  float slope = length(vec2(1.0, 1.44 * cos(x) + 1.3 * cos(x * 1.7 + 1.0)));
  float line = band(abs(p.y - y) / slope, 0.0, 0.022, max(w.x, w.y)) * band(abs(p.x), 0.0, 0.7, w.x);
  line = max(line, box(p, vec2(-0.75, -0.36), vec2(0.6 * pick, -0.325), w));
  vec3 ink = pick < 0.4 ? vec3(0.03) : pick < 0.65 ? vec3(0.5, 0.05, 0.12) : pick < 0.85 ? vec3(0.06, 0.12, 0.42) : vec3(0.8);
  colour = mix(colour, ink, 0.85 * line);
}
`;

export const WALL_GLSL = /* glsl */ `
// Metres along and up the wall for each metre into it, along the line of sight. Set by cityWall.
vec2 citySlope = vec2(0.0);
// Which part of town: 0 is houses, 1 the towers downtown, 2 the sheds south of them.
float cityDistrict = 0.0;

// Where a wall stands on the pavement neither sun nor sky gets into the corner.
float cityFoot(float v) {
  return 0.68 + 0.32 * smoothstep(-0.05, 0.7, v);
}

// How much of the sky a pane gives back: little straight on and more the flatter one looks along
// it, and above the line where the houses across the street end. No two panes hang quite true.
float cityPane(float pick) {
  float slant = dot(citySlope, citySlope);
  float rise = vSurfaceA.y + 20.0 * citySlope.y + 5.0 * pick;
  return (0.15 + 0.6 * slant / (slant + 5.0)) * (0.4 + 0.9 * smoothstep(8.0, 15.0, rise));
}

// The same on a tower, whose own share grows with the storey.
float cityPaneTall() {
  float slant = dot(citySlope, citySlope);
  return 0.8 + 1.3 * slant / (slant + 5.0);
}

vec2 citySight(float u) {
  // From the lens and not from the middle of the city, or a float has too few digits left for the
  // step between two pixels.
  vec3 dx = dFdx(vCityRay);
  vec3 dy = dFdy(vCityRay);
  vec3 ray = vCityRay;
  vec3 n = cross(dx, dy);
  vec2 flat_ = n.xz / max(length(n.xz), 1e-9);
  if (dot(flat_, ray.xz) > 0.0) flat_ = -flat_;
  vec2 t = vec2(flat_.y, -flat_.x);
  if (dFdx(u) * dot(dx.xz, t) + dFdy(u) * dot(dy.xz, t) < 0.0) t = -t;
  float into = max(-dot(ray.xz, flat_), 0.12 * length(ray));
  return vec2(dot(ray.xz, t), ray.y) / into;
}

${DISC_GLSL}
vec3 cityBrick(vec3 colour, vec2 p, vec2 w) {
  vec2 q = p / vec2(0.3, 0.1);
  float row = floor(q.y);
  q.x += 0.5 * mod(row, 2.0);
  float close = 1.0 - smoothstep(0.02, 0.06, max(w.x * 0.5, w.y));
  float tone = 1.0 + close * 0.34 * (cityHash(vec2(floor(q.x), row)) - 0.5);
  float joint = max(stripes(q.x * 0.3 + 0.15, 0.3, 0.018, w.x), stripes(q.y * 0.1 + 0.05, 0.1, 0.016, w.y));
  return mix(colour * tone, colour * 0.45 + 0.16, joint * 0.75);
}

// Weather: streaks down from the top, and patches somebody plastered over.
vec3 cityWeather(vec3 colour, float u, float v, float top, float seed, vec2 w) {
  float mid = 1.0 - smoothstep(0.08, 0.4, max(w.x, w.y));
  if (mid <= 0.0) return colour;
  float streak = cityNoise(vec2(u * 2.3 + seed * 90.0, v * 0.12));
  colour *= 1.0 - 0.16 * mid * smoothstep(0.55, 0.95, streak) * smoothstep(-5.0, 0.0, v - top);
  colour *= 1.0 + 0.1 * mid * (cityNoise(vec2(u, v) * 0.45 + seed * 50.0) - 0.5);
  return colour;
}

/*
 * The room behind a pane. p is on the glass: x from its middle, y above the floor. The ray goes on
 * until it meets a wall, the floor, the ceiling or the back, and that is what is drawn.
 */
vec3 cityParlour(vec2 p, float half_, float pick) {
  vec2 s = citySlope;
  s += vec2(s.x < 0.0 ? -1e-3 : 1e-3, s.y < 0.0 ? -1e-3 : 1e-3);
  vec2 lo = vec2(-half_, 0.0);
  vec2 hi = vec2(half_, 2.6);
  const float deep = 2.8;
  vec2 reach = (mix(lo, hi, step(vec2(0.0), s)) - p) / s;
  float t = min(min(reach.x, reach.y), deep);
  vec2 q = p + s * t;
  vec3 paper = 0.62 + 0.22 * cos(6.2831 * (fract(pick * 19.0) + vec3(0.02, 0.14, 0.3)));
  vec3 c = paper;
  if (t >= deep) {
    float kind = fract(pick * 43.0);
    if (kind < 0.35) {
      // Books, floor to head height.
      float shelf = floor(q.y / 0.36);
      float spine = cityHash(vec2(floor(q.x / 0.07), shelf + pick * 90.0));
      vec3 book = 0.36 + 0.16 * cos(6.2831 * (spine + vec3(0.0, 0.12, 0.3)));
      if (abs(q.x + 0.3) < 0.8 && q.y < 2.16) c = fract(q.y / 0.36) < 0.12 + 0.3 * spine * step(0.2, spine) ? vec3(0.13, 0.08, 0.05) : book;
    } else if (kind < 0.75) {
      vec2 m = abs(q - vec2(0.25, 1.55));
      if (m.x < 0.5 && m.y < 0.36) c = m.x > 0.45 || m.y > 0.31 ? vec3(0.1, 0.07, 0.05) : mix(vec3(0.75, 0.42, 0.2), vec3(0.16, 0.3, 0.42), smoothstep(-0.1, 0.1, q.y - 1.5 - 0.1 * sin(q.x * 7.0)));
    } else if (abs(q.x - 0.4) < 0.42 && q.y < 2.0) {
      c = vec3(0.4, 0.25, 0.14);
    }
    // Somebody's sofa along the bottom of it.
    if (q.y < 0.75 && abs(q.x) < 1.0) c = 0.3 + 0.11 * cos(6.2831 * (fract(pick * 71.0) + vec3(0.0, 0.16, 0.36)));
  } else if (reach.y < reach.x) {
    c = s.y > 0.0 ? vec3(0.85, 0.82, 0.76) : vec3(0.34, 0.2, 0.11);
  } else {
    c = paper * 0.82;
  }
  vec3 at = vec3(q, t);
  vec3 away = at - vec3(0.0, 2.1, 1.5);
  return c * (0.45 + 0.75 / (1.0 + dot(away, away) * 0.7));
}

// A paste-up: paper, a picture, and lines of type too small to read.
void cityPosters(inout vec3 colour, float u, float v, float seed, vec2 w) {
  float cell = floor(u / 0.74);
  float pick = cityHash(vec2(cell, seed * 77.0));
  vec2 p = vec2(u - (cell + 0.5) * 0.74, v - 1.42 - 0.07 * (pick - 0.5));
  p.x += p.y * 0.05 * (fract(pick * 9.0) - 0.5);
  vec2 half_ = vec2(0.31, 0.45);
  float paper = box(p, -half_, half_, w) * step(0.16, pick);
  vec3 ink = 0.5 + 0.42 * cos(6.2831 * (fract(pick * 7.0) + vec3(0.0, 0.3, 0.58)));
  vec3 ground = fract(pick * 31.0) < 0.5 ? vec3(0.82, 0.78, 0.66) : ink * 0.35;
  vec3 c = ground;
  float r = 0.11 + 0.1 * fract(pick * 51.0);
  vec2 m = p - vec2(0.0, 0.12);
  c = mix(c, ink, fract(pick * 13.0) < 0.5 ? disc(m, r, w.x)
    : band(abs(m.x) + abs(m.y), 0.0, r * 1.2, w.x + w.y));
  c = mix(c, vec3(0.9), 0.7 * stripes(m.x + m.y, 0.12, 0.03, w.x + w.y) * disc(m, r, w.x));
  float type = stripes(p.y, 0.075, 0.035, w.y) * band(p.y, -0.4, -0.16, w.y);
  c = mix(c, ground.r > 0.5 ? vec3(0.08) : vec3(0.85), type * band(abs(p.x), 0.0, 0.14 + 0.12 * cityHash(vec2(floor(p.y / 0.075), cell)), w.x));
  colour = mix(colour * (1.0 - 0.3 * box(p, -half_ - 0.015, half_ + 0.015, w) * step(0.16, pick)), c * 0.8, paper);
}

${SPRAY_GLSL}
vec3 cityInks(float pick, float which) {
  // Five palettes of three, all of them paint that has been out in the sun for a few summers.
  float k = floor(pick * 5.0);
  if (which < 0.5) return k < 1.0 ? vec3(0.78, 0.3, 0.1) : k < 2.0 ? vec3(0.06, 0.3, 0.36) : k < 3.0 ? vec3(0.72, 0.5, 0.12) : k < 4.0 ? vec3(0.62, 0.16, 0.24) : vec3(0.1, 0.18, 0.42);
  if (which < 1.5) return k < 1.0 ? vec3(0.1, 0.33, 0.42) : k < 2.0 ? vec3(0.8, 0.42, 0.24) : k < 3.0 ? vec3(0.12, 0.3, 0.24) : k < 4.0 ? vec3(0.86, 0.6, 0.3) : vec3(0.8, 0.34, 0.3);
  return k < 1.0 ? vec3(0.86, 0.76, 0.56) : k < 2.0 ? vec3(0.8, 0.76, 0.62) : k < 3.0 ? vec3(0.84, 0.72, 0.6) : k < 4.0 ? vec3(0.16, 0.24, 0.34) : vec3(0.84, 0.78, 0.6);
}

// One row of poppies across a painted wall.
void cityPoppies(inout vec3 ink, vec2 p, float h, float row, float pick, vec2 w) {
  float e = max(w.x, w.y);
  float gap = 1.9;
  float cell = floor(p.x / gap + row * 0.5);
  float j = cityHash(vec2(cell, row * 5.0 + pick * 60.0));
  vec2 q = vec2(p.x - (cell + 0.5 - row * 0.5) * gap - (j - 0.5) * 0.5, p.y - h * (0.62 - row * 0.28 + 0.2 * (j - 0.5)));
  float stem = band(abs(q.x + 0.12 * sin(q.y * 1.4)), 0.0, 0.045, w.x) * band(q.y, -9.0, 0.0, w.y);
  ink = mix(ink, vec3(0.13, 0.32, 0.12), stem);
  float angle = atan(q.y, q.x);
  float r = length(q * vec2(1.0, 1.15));
  float petal = (0.62 + 0.1 * abs(sin(angle * 2.0 + j * 6.0))) * (0.8 + 0.4 * j);
  vec3 bloom = mix(vec3(0.85, 0.24, 0.03), vec3(0.95, 0.5, 0.05), smoothstep(0.1, 0.6, r));
  bloom *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.16, abs(sin(angle * 2.0 + j * 6.0))));
  ink = mix(ink, bloom, band(r, 0.0, petal, e));
  ink = mix(ink, vec3(0.16, 0.07, 0.05), band(r, 0.0, 0.13, e));
}

// One row of scales, each drawn over the row above it.
void cityScales(inout vec3 ink, vec2 p, float row, float pick, vec3 a, vec3 b, vec3 c, float e) {
  const float s = 1.5;
  vec2 q = vec2(p.x + 0.5 * s * mod(row, 2.0), p.y - row * s * 0.5);
  float cell = floor(q.x / s);
  q.x -= (cell + 0.5) * s;
  float r = length(q);
  float in_ = band(r, 0.0, s * 0.5, e);
  float ring = floor(r / (s * 0.125));
  vec3 tone = ring > 2.5 ? c : ring > 1.5 ? a : ring > 0.5 ? c * 0.95 : b;
  if (cityHash(vec2(cell, row) + pick * 31.0) < 0.14) tone = ring > 1.5 ? vec3(0.85, 0.42, 0.1) : tone;
  ink = mix(ink, tone, in_);
}

/*
 * A painted wall: p from the bottom middle of the picture, 'size' its width and height. Five
 * pictures, each in five sets of colours, and all in shapes big enough to read across a street.
 */
vec3 cityMural(vec2 p, vec2 size, float pick, vec2 w) {
  float kind = floor(fract(pick * 11.0) * 5.0);
  vec3 a = cityInks(fract(pick * 23.0), 0.0);
  vec3 b = cityInks(fract(pick * 23.0), 1.0);
  vec3 c = cityInks(fract(pick * 23.0), 2.0);
  float e = max(w.x, w.y);
  float h = size.y;
  float side = fract(pick * 37.0) < 0.5 ? -1.0 : 1.0;
  vec3 ink;
  if (kind < 1.0) {
    // The hills at dusk: a sun in rings, the mast on the ridge, and the fog coming in over it.
    float step_ = floor(clamp(p.y / h, 0.0, 0.99) * 6.0) / 6.0;
    ink = mix(mix(c, a, 0.55), mix(b, vec3(0.05, 0.08, 0.2), 0.5), step_);
    vec2 sun = p - vec2(size.x * 0.2 * side, h * 0.62);
    float r = length(sun);
    ink = mix(ink, mix(ink, c, 0.45), band(r, 0.0, h * 0.27, e));
    ink = mix(ink, c, band(r, 0.0, h * 0.18, e));
    float far = h * (0.44 + 0.1 * sin(p.x * 0.55 + pick * 20.0) + 0.05 * sin(p.x * 1.3));
    ink = mix(ink, mix(a, b, 0.6) * 0.75, band(p.y, -9.0, far, w.y));
    vec2 m = p - vec2(-size.x * 0.18 * side, h * 0.36);
    float mast = band(abs(abs(m.x) - 0.2 - 0.05 * abs(m.y / h * 6.0 - 1.6)), 0.0, 0.05, w.x)
      + band(abs(m.x), 0.0, 0.05, w.x);
    mast += band(abs(m.x), 0.0, 0.42, w.x) * stripes(m.y + 0.2, h * 0.17, 0.09, w.y);
    ink = mix(ink, vec3(0.62, 0.13, 0.07), min(mast, 1.0) * band(m.y, 0.0, h * 0.52, w.y));
    float fog = h * (0.3 + 0.05 * sin(p.x * 0.9 + pick * 40.0) + 0.03 * sin(p.x * 2.3));
    ink = mix(ink, vec3(0.8, 0.82, 0.82), 0.92 * band(p.y, fog - h * 0.09, fog, w.y));
    ink = mix(ink, vec3(0.7, 0.74, 0.76), band(p.y, fog - h * 0.17, fog - h * 0.09, w.y));
    float near_ = h * (0.17 + 0.07 * sin(p.x * 0.7 + 2.0));
    ink = mix(ink, b * 0.4, band(p.y, -9.0, near_, w.y));
  } else if (kind < 2.0) {
    // Poppies as tall as a door.
    ink = mix(b * 0.55, b * 0.9, smoothstep(0.0, h, p.y));
    ink = mix(ink, c, 0.8 * disc(p - vec2(size.x * 0.27 * side, h * 0.76), h * 0.12, e));
    cityPoppies(ink, p, h, 0.0, pick, w);
    cityPoppies(ink, p, h, 1.0, pick, w);
  } else if (kind < 3.0) {
    // The sea in scales.
    ink = b;
    float row = floor(p.y / 0.75);
    cityScales(ink, p, row + 1.0, pick, a, b, c, e);
    cityScales(ink, p, row, pick, a, b, c, e);
    cityScales(ink, p, row - 1.0, pick, a, b, c, e);
  } else if (kind < 4.0) {
    // A sun over the bay, and its light in rays.
    vec2 q = p - vec2(size.x * 0.12 * side, h * 0.34);
    float ray = fract(atan(q.y, q.x) / 6.2831 * 22.0);
    float r = length(q);
    float soft = max(e / max(r, 0.2) * 3.5, 0.01);
    ink = mix(a, c, smoothstep(0.0, soft, ray) - smoothstep(0.5, 0.5 + soft, ray));
    ink = mix(ink, vec3(0.86, 0.36, 0.08), band(r, 0.0, h * 0.24, e));
    ink = mix(ink, vec3(0.92, 0.68, 0.26), band(r, 0.0, h * 0.18, e));
    float swell = h * 0.3 + 0.12 * sin(p.x * 1.6);
    float wave = floor((swell - p.y) / (h * 0.075) + 0.25 * sin(p.x * 1.6 + p.y));
    vec3 sea = mix(b * 0.45, b, fract(wave * 0.5) * 1.6);
    ink = mix(ink, wave < 0.5 ? c : sea, band(p.y, -9.0, swell, w.y));
  } else {
    // Quarter circles, turned as they fell.
    float s = max(1.1, h / 5.0);
    vec2 cell = floor(p / s);
    float j = cityHash(cell + pick * 70.0);
    vec2 q = fract(p / s);
    if (j < 0.5) q.x = 1.0 - q.x;
    if (fract(j * 7.0) < 0.5) q.y = 1.0 - q.y;
    float t = fract(j * 23.0);
    vec3 back = t < 0.33 ? a : t < 0.66 ? b : c;
    vec3 front = t < 0.33 ? c : t < 0.66 ? a : b;
    float r = length(q);
    ink = mix(back, front, band(r, 0.0, 0.96, e / s));
    if (fract(j * 41.0) < 0.6) ink = mix(ink, back, band(r, 0.3, 0.62, e / s));
  }
  // Rolled on by hand, so never quite even.
  return ink * (0.84 + 0.2 * cityNoise(p * 2.1));
}

/*
 * An iron fire escape, a metre out from the wall. p is x from its middle and y above the first
 * landing. Where the line of sight crosses the plane of its railing, or a landing, there is iron.
 */
float cityEscape(vec2 p, float storey, float landings, vec2 w, out float shade) {
  const float out_ = 0.85;
  const float half_ = 1.45;
  float ink = 0.0;
  float fine = 1.0 - smoothstep(0.03, 0.09, w.x);
  vec2 q = p - clamp(citySlope, -2.5, 2.5) * out_;
  float level = floor(q.y / storey);
  float y = q.y - level * storey;
  float on = step(-0.5, level) * step(level, landings - 0.5);
  float inside = band(q.x, -half_, half_, w.x);
  float rails = max(band(y, 0.0, 0.09, w.y), max(band(y, 0.92, 0.98, w.y), 0.75 * band(y, 0.5, 0.53, w.y)));
  float bars = band(y, 0.0, 0.95, w.y) * mix(0.2, stripes(q.x, 0.18, 0.03, w.x), fine);
  float posts = band(abs(q.x), half_ - 0.05, half_, w.x) * band(y, 0.0, 1.0, w.y);
  ink = on * inside * max(rails, max(bars, posts));
  // The stair between two landings, halfway out, and the drop ladder under the lowest.
  vec2 s = p - clamp(citySlope, -2.5, 2.5) * out_ * 0.45;
  float flight = floor(s.y / storey);
  float up = fract(s.y / storey);
  float lean = mod(flight, 2.0) < 0.5 ? 1.0 : -1.0;
  float run = (s.x * lean + 0.95) - up * 1.9;
  float stairs = max(band(abs(run), 0.17, 0.24, w.x + w.y * 0.5), 0.8 * band(abs(run), 0.0, 0.2, w.x) * stripes(s.y, 0.26, 0.05, w.y));
  ink = max(ink, stairs * step(-0.5, flight) * step(flight, landings - 1.5));
  float ladder = max(band(abs(s.x + 0.9), 0.17, 0.21, w.x), band(abs(s.x + 0.9), 0.0, 0.2, w.x) * stripes(s.y, 0.3, 0.04, w.y));
  ink = max(ink, ladder * band(s.y, -1.5, 0.0, w.y));
  // Landings, seen from underneath or above: where between wall and railing the sight meets one.
  float slope = clamp(citySlope.y, -2.5, 2.5);
  float next = slope > 0.0 ? floor(p.y / storey) : ceil(p.y / storey);
  float t = (p.y - next * storey) / (abs(slope) < 0.02 ? 0.02 : slope);
  if (t > 0.0 && t < out_ && next > -0.5 && next < landings - 0.5) {
    float x = p.x - clamp(citySlope.x, -2.5, 2.5) * t;
    ink = max(ink, band(x, -half_, half_, w.x) * mix(0.72, 0.5 + 0.5 * stripes(x, 0.12, 0.06, w.x), fine));
  }
  // What it throws on the wall behind, down and to one side.
  vec2 k = p + vec2(0.35, 0.55);
  float ky = fract(k.y / storey) * storey;
  shade = band(k.x, -half_, half_, 0.3) * band(ky, -0.1, 0.9, 0.25)
    * step(0.0, k.y) * step(k.y, landings * storey);
  return min(ink, 1.0);
}

// The money: glass, stone ribs or ribbons of window, forty floors of them.
void cityTower(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, float seed, vec2 w) {
  float style = fract(seed * 29.3);
  float tint = fract(seed * 53.7);
  vec3 stone = tint < 0.25 ? vec3(0.62, 0.58, 0.5) : tint < 0.5 ? vec3(0.44, 0.44, 0.45)
    : tint < 0.7 ? vec3(0.72, 0.7, 0.66) : tint < 0.85 ? vec3(0.4, 0.29, 0.22) : vec3(0.2, 0.21, 0.23);
  vec3 glass = tint < 0.4 ? vec3(0.09, 0.15, 0.19) : tint < 0.75 ? vec3(0.07, 0.12, 0.13) : vec3(0.1, 0.11, 0.13);
  const float lobby = 5.2;
  float storey = 3.7;
  bool curtain = style < 0.4;
  bool ribs = !curtain && style < 0.72;
  float pitch = curtain ? 1.6 : ribs ? 2.4 : 3.2;
  float bays = max(1.0, floor(run / pitch + 0.5));
  float bay = run / bays;
  float crown = top - 3.4;
  float level = floor((v - lobby) / storey);
  float y = v - lobby - level * storey;
  float column = floor(u / bay);
  float x = u - (column + 0.5) * bay;
  float fade = 1.0 - smoothstep(0.16, 0.45, max(w.x / bay, w.y / storey));
  float pane;
  float share;
  if (curtain) {
    pane = band(abs(x), 0.0, bay * 0.5 - 0.05, w.x) * band(y, 0.95, storey - 0.06, w.y);
    share = 0.7;
    stone = mix(glass * 1.7, stone * 0.5, 0.25);
  } else if (ribs) {
    pane = band(abs(x), 0.0, bay * 0.5 - 0.42, w.x) * band(y, 0.9, storey - 0.35, w.y);
    share = 0.42;
  } else {
    pane = band(y, 1.05, storey - 0.75, w.y) * band(abs(x), 0.0, bay * 0.5 - 0.04, w.x);
    share = 0.5;
  }
  float pick = cityHash(vec2(column + seed * 191.0, level));
  // No two panes hang quite true, so each holds a slightly different piece of sky.
  float sky = 0.55 + 0.9 * pick * pick;
  vec3 pale = stone;
  if (ribs) {
    pale *= 1.0 - 0.32 * band(abs(x), 0.0, bay * 0.5 - 0.42, w.x) * fade;
    pale *= 1.0 - 0.2 * band(x, bay * 0.5 - 0.14, bay * 0.5, w.x) * fade;
  }
  pale *= 1.0 - 0.22 * fade * stripes(v - lobby, storey, 0.06, w.y);
  vec3 blind = vec3(0.4, 0.38, 0.33);
  vec3 face = mix(glass, blind, 0.5 * step(0.82, fract(pick * 7.0)) * band(y, 2.0, 9.0, w.y));
  colour = mix(mix(pale, glass, share), mix(pale, face, pane), fade);
  float lights = 0.12 + 0.36 * step(0.6, cityHash(vec2(level, seed * 311.0)));
  float lit = step(1.0 - lights, fract(pick * 13.7)) * cityNight;
  vec3 lamp = mix(vec3(1.0, 0.78, 0.5), vec3(0.78, 0.9, 1.0), step(0.6, fract(pick * 31.0)));
  // Ceiling panels, further off than the glass.
  float tiles = 0.75 + 0.35 * step(0.5, fract((y - citySlope.y * 0.6) * 0.9));
  glow = lamp * lit * pane * fade * (0.35 + 0.4 * fract(pick * 53.0)) * tiles;
  glow += vec3(1.0, 0.78, 0.5) * 0.4 * lights * share * cityNight * (1.0 - fade);
#ifdef USE_FOG
  float up = clamp(v / 120.0, 0.0, 1.0);
  glow += 1.25 * ${SKY_OVER} * mix(0.24 * share, 0.27 * sky * pane, fade) * (0.55 + 0.6 * up) * cityPaneTall() * (1.0 - lit) * (curtain ? 1.25 : 0.8);
#endif
  if (v > crown) {
    float louvre = stripes(v, 0.4, 0.2, w.y);
    colour = mix(stone, stone * 0.5, louvre * band(v, crown + 0.5, top - 0.6, w.y));
    glow *= 0.0;
  }
  if (v < lobby) {
    // The lobby: tall glass between columns, a canopy, and a floor bright enough to see through it.
    float gap = max(1.0, floor(run / 5.4 + 0.5));
    float wide = run / gap;
    float at = u - (floor(u / wide) + 0.5) * wide;
    float open = band(abs(at), 0.0, wide * 0.5 - 0.45, w.x) * band(v, 0.12, 4.1, w.y);
    float bar = max(stripes(at, 1.5, 0.07, w.x), band(v, 2.6, 2.7, w.y));
    vec2 s = vec2(at, v) + citySlope * 3.0;
    vec3 hall = mix(vec3(0.42, 0.36, 0.28), vec3(0.24, 0.2, 0.17), step(s.y, 0.9));
    float blur = max(0.08, fwidth(s.x));
    hall += vec3(0.4, 0.34, 0.24) * stripes(s.x, 2.0, 0.4, blur) * step(1.0, s.y);
    vec3 stone_ = stone * (1.0 - 0.2 * max(stripes(v, 1.3, 0.03, w.y), stripes(u, wide, 0.03, w.x)));
    colour = mix(stone_, mix(hall * 0.35, vec3(0.06), bar), open);
    colour = mix(colour, stone * 0.4, band(v, 4.15, 4.5, w.y));
    glow = hall * vec3(1.0, 0.85, 0.62) * 0.8 * open * (1.0 - bar) * cityNight;
#ifdef USE_FOG
    glow += 1.25 * ${SKY_OVER} * 0.12 * open * (1.0 - bar) * (1.0 - cityNight);
#endif
  }
  colour *= (0.82 + 0.18 * smoothstep(-0.2, 3.0, v)) * cityFoot(v);
}

// What stands below the front door on a hill, which can be three storeys of it: stone courses with
// a cap, and small barred windows to the cellars. How deep it goes is the hill's business, so the
// windows sit in rows and the pavement buries whatever it reaches.
vec3 cityFooting(vec3 body, float u, float v, float seed, vec2 w) {
  float mid = 1.0 - smoothstep(0.05, 0.3, max(w.x, w.y));
  vec3 stone = mix(body * 0.42, vec3(0.23, 0.215, 0.19), 0.55);
  float course = floor(v / 0.62);
  float block = floor(u / 1.3 + 0.5 * mod(course, 2.0));
  stone *= 1.0 + 0.2 * mid * (cityHash(vec2(block, course + seed * 91.0)) - 0.5);
  stone *= 0.86 + 0.28 * cityNoise(vec2(u * 0.5, v * 0.16) + seed * 40.0);
  float joint = max(stripes(v, 0.62, 0.035, w.y), stripes(u + 0.65 * mod(course, 2.0), 1.3, 0.03, w.x));
  stone *= 1.0 - 0.34 * joint;
  float bay = 3.6 + seed * 1.4;
  vec2 cell = vec2(floor(u / bay), floor((v + 0.7) / 2.8));
  vec2 p = vec2(u - (cell.x + 0.5) * bay, v + 0.7 - (cell.y + 0.5) * 2.8);
  if (cell.y < -0.5 && mid > 0.0 && cityHash(cell + seed * 57.0) < 0.62) {
    vec2 m = vec2(abs(p.x), p.y);
    stone = mix(stone, stone * 1.45, mid * box(m, vec2(-1.0, -0.5), vec2(0.68, 0.52), w));
    float hole = box(m, vec2(-1.0, -0.38), vec2(0.54, 0.38), w);
    float bars = max(stripes(p.x, 0.18, 0.04, w.x), band(p.y, -0.03, 0.03, w.y));
    stone = mix(stone, mix(vec3(0.035, 0.04, 0.045), vec3(0.13), bars), mid * hole);
  }
  // The cap, and its shadow.
  stone = mix(stone, stone * 1.35 + 0.03, band(v, -0.3, -0.06, w.y));
  return stone * (1.0 - 0.35 * band(v, -0.42, -0.3, w.y));
}

// Sheds and works: piers, steel windows in small panes, a loading door or two.
void cityShed(inout vec3 colour, inout vec3 glow, float u, float v, float run, float top, float seed, vec2 w) {
  float skin = fract(seed * 37.0);
  vec3 body = skin < 0.45 ? vec3(0.36, 0.13, 0.08) : skin < 0.65 ? vec3(0.5, 0.47, 0.41)
    : skin < 0.82 ? vec3(0.28, 0.33, 0.35) : vec3(0.6, 0.55, 0.45);
  colour = body;
  if (skin < 0.45) colour = cityBrick(body, vec2(u, v), w);
  else if (skin > 0.65 && skin < 0.82) colour *= 1.0 - 0.2 * stripes(u, 0.26, 0.12, w.x);
  colour = cityWeather(colour, u, v, top, seed, w);
  float bays = max(1.0, floor(run / 5.0 + 0.4));
  float bay = run / bays;
  float column = floor(u / bay);
  float x = u - (column + 0.5) * bay;
  float walls = top - 0.8;
  float floors = max(1.0, floor(walls / 4.4 + 0.3));
  float storey = walls / floors;
  float level = clamp(floor(v / storey), 0.0, floors - 1.0);
  float y = v - level * storey;
  float pick = cityHash(vec2(column + seed * 71.0, level + 3.0));
  float fade = 1.0 - smoothstep(0.1, 0.32, max(w.x / bay, w.y / storey));
  float half_ = min(bay * 0.5 - 0.6, 1.9);
  vec3 plain = colour;
  if (level < 0.5 && pick < 0.34) {
    // Roller door, with its number and the guard rails trucks have found.
    float h = min(3.4, storey - 0.8);
    float leaf = box(vec2(abs(x), y), vec2(-1.0, 0.0), vec2(half_, h), w);
    vec3 door = (pick < 0.12 ? vec3(0.13, 0.26, 0.34) : pick < 0.22 ? vec3(0.42, 0.4, 0.37) : vec3(0.36, 0.12, 0.08));
    door *= 1.0 - 0.28 * stripes(y, 0.16, 0.05, w.y);
    colour = mix(colour, vec3(0.12), box(vec2(abs(x), y), vec2(-1.0, 0.0), vec2(half_ + 0.14, h + 0.3), w));
    colour = mix(colour, door, leaf);
    if (fract(pick * 147.0) < 0.54) cityThrowUp(colour, vec2(x + 0.4, y - 1.25), fract(pick * 47.0), w);
    vec3 guard = mix(vec3(0.62, 0.42, 0.04), vec3(0.05), stripes(y + x, 0.4, 0.2, w.x + w.y));
    colour = mix(colour, guard, box(vec2(abs(x), y), vec2(half_ + 0.05, 0.0), vec2(half_ + 0.22, 1.1), w));
  } else {
    float sill = level < 0.5 ? 1.35 : 0.95;
    float head = storey - 0.6;
    float pane = box(vec2(x, y), vec2(-half_, sill), vec2(half_, head), w);
    vec2 cell = vec2(floor(x / 0.48), floor((y - sill) / 0.52));
    float bars = max(stripes(x + 0.24, 0.48, 0.05, w.x), stripes(y - sill + 0.26, 0.52, 0.05, w.y));
    float one = cityHash(cell + pick * 90.0);
    vec3 glass = mix(vec3(0.07, 0.1, 0.12), vec3(0.2, 0.24, 0.23), step(0.7, one)) * (one > 0.95 ? 0.3 : 1.0);
    colour = mix(colour, vec3(0.45, 0.42, 0.37), box(vec2(x, y), vec2(-half_ - 0.15, sill - 0.18), vec2(half_ + 0.15, sill), w));
    colour = mix(colour, mix(glass, vec3(0.045), bars), pane);
    // Low on the brick, where a hand reaches and no window is.
    if (level < 0.5 && pick > 0.97) cityScrawl(colour, vec2(x, y - 0.62) / 0.8, fract(pick * 53.0), w / 0.8);
    float lit = step(0.72, fract(pick * 17.0)) * cityNight;
    vec2 s = vec2(x, y) + citySlope * 2.5;
    float tube = 1.0 - smoothstep(0.05, 0.22, abs(fract(s.x / 1.8) - 0.5) * 1.8);
    glow += vec3(0.95, 0.9, 0.68) * lit * pane * (1.0 - bars) * (0.2 + 0.5 * tube * step(2.0, s.y)) * fade;
#ifdef USE_FOG
    glow += 1.25 * ${SKY_OVER} * cityPane(one) * pane * (1.0 - bars) * (1.0 - lit) * fade;
#endif
  }
  colour = mix(mix(plain, vec3(0.1, 0.12, 0.13), 0.34), colour, fade);
  // Piers between the bays, a string course, and the coping.
  float pier = band(abs(x), bay * 0.5 - 0.28, bay, w.x);
  colour = mix(colour, plain * 1.12, pier * fade);
  colour *= 1.0 - 0.25 * band(x, 0.28 - bay * 0.5, 0.4 - bay * 0.5, w.x) * fade;
  float coping = band(v, walls + 0.45, top + 1.0, w.y);
  colour = mix(colour, vec3(0.5, 0.48, 0.43), coping);
  colour *= 1.0 - 0.3 * band(v, walls + 0.3, walls + 0.45, w.y);
  colour *= (0.78 + 0.22 * smoothstep(-0.2, 2.2, v)) * cityFoot(v);
}

// Felt laid in strips, gravel, the ponds that dry on it, pipes, and here and there a skylight.
void cityDeck(inout vec3 colour, inout vec3 glow, vec2 at, float seed, float px) {
  float mid = 1.0 - smoothstep(0.15, 0.7, px);
  float near = 1.0 - smoothstep(0.02, 0.1, px);
  colour *= 0.86 + 0.28 * cityNoise(at * 0.35 + seed * 30.0);
  if (mid <= 0.0) return;
  float a = seed < 0.5 ? 0.0 : 1.0;
  vec2 p = mix(at, at.yx, a);
  float pond = cityNoise(at * 0.21 + seed * 70.0);
  colour *= 1.0 - 0.2 * mid * smoothstep(0.6, 0.72, pond);
  colour *= 1.0 + 0.1 * mid * band(abs(pond - 0.62), 0.0, 0.02, 0.02);
  if (fract(seed * 7.0) < 0.55) {
    colour *= 1.0 - 0.24 * mid * stripes(p.x + 0.1 * cityNoise(p * 0.6), 1.05, 0.06, px * 1.4);
  }
  colour *= 1.0 + 0.4 * near * (cityNoise(at * 14.0) - 0.5);
  vec2 cell = floor(p / 6.5);
  float pick = cityHash(cell + seed * 40.0);
  vec2 q = p - (cell + 0.3 + 0.4 * vec2(fract(pick * 17.0), fract(pick * 29.0))) * 6.5;
  vec2 w = vec2(px * 1.4);
  if (pick < 0.3) {
    // A pipe with its lead collar, and the shadow it throws.
    colour *= 1.0 - 0.4 * mid * box(q, vec2(0.0, -0.1), vec2(0.9, 0.1), w + 0.08);
    colour = mix(colour, vec3(0.42), mid * disc(q, 0.26, px));
    colour = mix(colour, vec3(0.06), mid * disc(q, 0.11, px));
  } else if (pick < 0.42) {
    vec2 half_ = vec2(0.55, 0.85);
    colour *= 1.0 - 0.35 * mid * box(q - vec2(0.18, 0.12), -half_ - 0.1, half_ + 0.1, w + 0.1);
    colour = mix(colour, vec3(0.5), mid * box(q, -half_ - 0.1, half_ + 0.1, w));
    float pane = mid * box(q, -half_, half_, w) * (1.0 - stripes(q.y, 0.57, 0.05, w.y));
    colour = mix(colour, vec3(0.1, 0.15, 0.19), pane);
    glow += vec3(1.0, 0.75, 0.42) * 0.3 * pane * step(0.37, pick) * cityNight;
  } else if (pick < 0.54) {
    // A hatch in a square of newer felt.
    colour *= 1.0 - 0.25 * mid * box(q, vec2(-1.3), vec2(1.3), w);
    colour = mix(colour, vec3(0.34, 0.33, 0.31), mid * box(q, vec2(-0.45), vec2(0.45), w));
  }
}
`;
