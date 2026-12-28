/**
 * Dressed stone: the classical buildings round the Civic Center, drawn on plain landmark walls.
 *
 * All of them are one granite and one handful of ideas, a rusticated foot, tall windows between
 * columns, an attic, gilded lead, so they share one kind of surface and say with a number of their
 * own, the fourth of `surface`, which of the ideas a wall is. Heights inside a storey are measured
 * from its cornice down, because that is the edge the geometry lines up with.
 *
 * By night they are lit as they are in life, by lamps hidden on their own ledges: the walls behind
 * the columns are bright, and the columns stand dark in front of them.
 */

/** Which piece of a classical building a `plain` wall is. Nothing, and it stays plain. */
export const SF_DRESS = Object.freeze({
  /** Smooth courses, floodlit. Columns and cornices too. */
  ashlar: 1,
  /** A ground floor in deep courses with arched openings, a pitch apart. */
  rustic: 2,
  /** Two storeys of windows in one tall bronze frame, for the wall behind a row of columns. */
  bays: 3,
  /** A row of small square windows under the eaves. */
  attic: 4,
  /** Arched windows twice as tall as their pitch. */
  arched: 5,
  /** A dome of blue-grey lead with a gilded rib on every pitch. */
  lead: 6,
  gold: 7,
  /** An open lantern, gilded, with the lamp in it. */
  lantern: 8,
  /** Slate on a steep roof. */
  slate: 9,
  /** Smooth concrete with a row of slots of window under each band. */
  bands: 10,
  /** {@link rustic}, with its openings down to the floor and gilded ironwork in them. */
  portal: 11,
});

export const SF_STONE_GLSL = /* glsl */ `
const vec3 SF_FLOOD = vec3(1.0, 0.83, 0.6);
const vec3 SF_GILT = vec3(0.74, 0.47, 0.11);

// Inside an opening with a round head: p is metres from the foot of its middle line.
float sfArched(vec2 p, float half_, float spring, float soft) {
  float reach = p.y > spring ? length(vec2(p.x, p.y - spring)) : abs(p.x);
  return band(reach, -1.0, half_, soft) * step(0.0, p.y);
}

void sfStone(inout vec3 colour, inout vec3 glow, float dress, float u, float v, float run, float top, float pitch, float seed, vec2 w, float gleam) {
  float soft = max(w.x, w.y);
  float bay = pitch > 0.0 ? run / max(1.0, floor(run / pitch + 0.5)) : 1.0;
  float x = (fract(u / bay) - 0.5) * bay;
  float down = top - v;
  float cell = floor(u / bay);
  vec3 stone = colour * (0.93 + 0.13 * cityNoise(vec2(u * 0.31 + seed * 9.0, v * 0.17)));
  float hole = 0.0;
  float frame = 0.0;
  float flood = 0.13;
  float lamp = sfLit(vec2(cell, floor(down / 7.0)), vec2(w.x / bay, w.y / 7.0), seed, 0.55);
  if (dress < 1.5) {
    stone *= 1.0 - 0.07 * stripes(v, 1.1, 0.045, w.y);
    flood = 0.13;
  } else if (dress < 2.5 || dress > 10.5) {
    // Every course stands proud of a joint you could lay a hand in.
    float course = floor(v / 0.62);
    float joints = max(stripes(v, 0.62, 0.08, w.y), 0.6 * stripes(u + 0.62 * mod(course, 2.0), 1.24, 0.05, w.x));
    float portal = step(10.5, dress);
    float half_ = bay * mix(0.25, 0.31, portal);
    float sill = mix(1.3, 0.0, portal);
    float spring = top - 1.9 - half_ - sill;
    vec2 p = vec2(x, v - sill);
    hole = sfArched(p, half_, spring, soft);
    float rim = sfArched(p, half_ + 0.55, spring, soft) * step(spring, p.y);
    float wedge = stripes(atan(p.x, p.y - spring) * (half_ + 0.4) + 0.2, 0.44, 0.06, soft);
    joints = mix(joints, wedge, rim);
    stone *= 1.0 - 0.3 * joints;
    stone *= 1.0 - 0.35 * band(down, 0.62, 0.86, w.y);
    frame = max(stripes(x, half_ * 0.5, 0.09, w.x), stripes(p.y, 1.05, 0.09, w.y));
    glow += SF_GILT * portal * hole * frame * (0.12 + 0.6 * cityNight);
    flood = 0.1 + 0.12 * portal;
  } else if (dress < 3.5) {
    float half_ = bay * 0.25;
    float lower = box(vec2(x, down), vec2(-half_, 5.9), vec2(half_, 11.9), w);
    float upper = box(vec2(x, down), vec2(-half_, 1.5), vec2(half_, 4.5), w);
    float panel = box(vec2(x, down), vec2(-half_, 4.5), vec2(half_, 5.9), w);
    float surround = box(vec2(x, down), vec2(-half_ - 0.35, 1.1), vec2(half_ + 0.35, 12.0), w);
    // The columns and the entablature keep this wall in shade, deepest under the cornice.
    stone *= mix(0.66, 0.92, smoothstep(0.0, 9.0, down));
    stone *= 1.0 + 0.16 * surround;
    hole = max(lower, upper);
    frame = max(stripes(x, half_, 0.1, w.x), stripes(down, 1.5, 0.1, w.y));
    vec3 bronze = mix(vec3(0.055, 0.06, 0.06), SF_GILT * 0.6, 0.35 * box(vec2(abs(x), down), vec2(0.0, 4.9), vec2(half_ * 0.62, 5.5), w));
    stone = mix(stone, bronze, panel);
    flood = (0.3 + 0.75 * smoothstep(0.0, 13.0, down)) * (1.0 - 0.9 * panel);
  } else if (dress < 4.5) {
    float half_ = bay * 0.17;
    hole = box(vec2(x, down), vec2(-half_, 1.0), vec2(half_, 1.0 + half_ * 2.6), w);
    frame = stripes(x + 0.5 * half_, half_, 0.08, w.x);
    stone *= 1.0 - 0.07 * stripes(v, 0.9, 0.05, w.y);
    flood = 0.1;
  } else if (dress < 5.5) {
    float half_ = bay * 0.29;
    float tall = pitch * 2.1;
    vec2 p = vec2(x, tall - down + 1.1);
    float spring = tall - half_;
    hole = sfArched(p, half_, spring, soft);
    float rim = sfArched(p + vec2(0.0, 0.3), half_ + 0.4, spring + 0.3, soft);
    stone *= (1.0 - 0.07 * stripes(v, 0.95, 0.05, w.y)) * (1.0 + 0.1 * rim);
    stone *= 1.0 - 0.3 * band(p.y, -0.5, -0.2, w.y);
    frame = max(stripes(x, half_ * 0.66, 0.1, w.x), stripes(p.y, 1.7, 0.12, w.y));
    flood = 0.42 + 0.4 * smoothstep(1.0, tall, down);
  } else if (dress < 6.5) {
    // Two thin lines of gold with lead between them, which is how a rib reads from the street.
    float edge = bay * 0.5 - abs(x);
    float rib = band(edge, 0.3, 0.52, w.x) + 0.5 * band(edge, 0.0, 0.3, w.x);
    float seam = max(stripes(v, 1.9, 0.07, w.y), 0.8 * stripes(x, bay * 0.25, 0.06, w.x));
    // High up between every two of them, a gilded wreath with a little window in it.
    vec2 wreath = vec2(x * 0.72, down - 6.4) / vec2(0.95, 1.35);
    float boss = band(length(wreath), 0.42, 1.0, soft) + 0.8 * band(down, 0.0, 0.5, w.y) + 0.7 * stripes(down + 0.6, 40.0, 0.4, w.y);
    float gilt = min(rib + boss, 1.0);
    vec3 plate = stone * (1.0 - 0.22 * seam) * (0.9 + 0.22 * cityNoise(vec2(u * 0.8, v * 0.12)));
    stone = mix(plate, SF_GILT * 0.82, gilt);
    glow += (SF_GILT * 1.6 * gilt + plate * 0.35 * (1.0 - gilt)) * gleam;
    flood = mix(0.2, 0.4, gilt);
  } else if (dress < 7.5) {
    stone = colour * (0.9 + 0.2 * cityNoise(vec2(u, v) * 1.7));
    glow += SF_GILT * (0.07 * (1.0 - cityNight) + 2.2 * gleam);
    flood = 0.85;
  } else if (dress < 8.5) {
    float half_ = bay * 0.3;
    float open = sfArched(vec2(x, v), half_, top - 0.7 - half_, soft);
    stone = mix(colour, vec3(0.08, 0.075, 0.06), open);
    glow += SF_GILT * gleam * 1.6 * (1.0 - open) + open * vec3(1.0, 0.78, 0.42) * 1.35 * cityNight;
    flood = 0.75;
  } else if (dress < 9.5) {
    stone *= 0.88 + 0.16 * cityHash(floor(vec2(u / 0.6 + 0.5 * mod(floor(v / 0.45), 2.0), v / 0.45))) * (1.0 - smoothstep(0.2, 0.6, soft));
    stone *= 1.0 - 0.12 * stripes(v, 0.45, 0.05, w.y);
    flood = 0.05;
  } else {
    float storey = 4.6;
    float y = mod(down, storey);
    hole = band(y, 1.7, 3.3, w.y) * (pitch > 0.0 ? band(abs(x), -1.0, bay * 0.36, w.x) : 1.0);
    stone *= 1.0 - 0.18 * band(y, 0.0, 0.16, w.y);
    flood = 0.16;
  }
  vec3 glass = mix(vec3(0.05, 0.06, 0.068), vec3(0.2, 0.17, 0.11), frame);
  colour = mix(stone, glass, hole);
  glow += hole * (1.0 - 0.8 * frame) * (sfSky(v) * 0.13 + vec3(1.0, 0.74, 0.42) * (0.1 + 0.5 * lamp) * cityNight);
  glow += stone * (1.0 - hole) * SF_FLOOD * flood * cityNight;
}
`;
