/**
 * The walls of what is built anew: laboratories, offices, flats and the brick halls of Mission Bay
 * and the Dogpatch, and what the Embarcadero had to have back, with the sheds on its piers.
 *
 * None of them has sash windows or an awning. They have ribbons of glass between bands of panel,
 * curtain walls behind fins, rows of balconies, and machines behind louvres on the roof, and the
 * floor at the street is a hall behind glass. A wall comes with what `world/quarter.ts` writes on it:
 * its kind, how high its storeys are, and in the last number what its ground floor is and which of
 * four variants it is drawn in.
 */

/** What a face of the quarter is. Above every other kind of face there is. */
export const SF_LAB_SURFACE = Object.freeze({
  /** Bands of glass and bands of panel. */
  ribbon: 30,
  /** Glass from floor to floor. */
  glass: 31,
  /** Panels with holes for the windows. */
  panels: 32,
  homes: 33,
  /** The screen round the machines on a roof. */
  louvres: 34,
  /** A garage: open floors with cars in them. */
  decks: 35,
  brick: 36,
  /** Corrugated iron, and from its third variant on the plaster of the sheds on the piers. */
  shed: 37,
  /** Smooth metal in long panels, round the arena. */
  metal: 38,
  /** Copings, pipes, and whatever has only a colour. */
  trim: 39,
  roof: 40,
});

/** What there is at the street, the low three bits of a wall's dress. */
export const LAB_GROUND = Object.freeze({
  /** The same as the floors over it. */
  same: 0,
  lobby: 1,
  shops: 2,
  blank: 3,
  homes: 4,
});

export function isLabSurface(kind: number): boolean {
  return kind >= SF_LAB_SURFACE.ribbon && kind <= SF_LAB_SURFACE.roof;
}

/** Needs the noise and bands of `city-shader.ts` and `citySight` of `wall-shader.ts`. */
export const SF_LAB_GLSL = /* glsl */ `
struct LabPane { vec3 colour; vec3 glow; };

// What is behind a pane: p is metres from the left end of the wall and above the floor of a room
// that is high metres to its ceiling and deep metres to its back wall. A lit ceiling with rows of
// lamps, a pale wall with something standing along it, and over all of it the sky in the glass.
LabPane labPane(vec2 p, vec2 cell, float high, float deep, vec3 tint, float v, vec2 s, vec2 w, float seed, float warm) {
  vec2 eye = clamp(s, -5.0, 5.0);
  float up = eye.y > 0.0 ? (high - p.y) / max(eye.y, 1e-3) : p.y / max(-eye.y, 1e-3);
  // Over the ceiling the way to it is behind the eye, and the dimming below would overflow.
  float t = clamp(up, 0.0, deep);
  vec2 at = vec2(p.x + eye.x * t, p.y + eye.y * t);
  float isBack = step(deep, up);
  float isTop = (1.0 - isBack) * step(0.0, eye.y);
  float soft = max(0.05, max(w.x, w.y) * (1.0 + 0.6 * t));
  float pick = cityHash(cell + seed * 31.0);
  // Desks, shelves and somebody's plants: columns of different heights along the back.
  float col = floor(at.x / 0.9);
  float tall = 0.7 + 1.5 * cityHash(vec2(col, cell.y) + seed * 7.0);
  float stuff = band(at.y, -1.0, tall, soft) * isBack;
  vec3 wall = mix(vec3(0.5, 0.5, 0.48), vec3(0.52, 0.4, 0.27), warm);
  vec3 room = wall * (0.55 + 0.45 * clamp(at.y / high, 0.0, 1.0));
  vec3 thing = mix(vec3(0.16, 0.2, 0.24), vec3(0.42, 0.44, 0.44), cityHash(vec2(col, 3.0 + cell.y)));
  room = mix(room, thing, stuff * 0.8);
  float lamps = isTop * stripes(t, 1.8, 0.35, max(0.08, soft)) * stripes(at.x, 1.5, 1.1, soft);
  room = mix(room, vec3(0.66, 0.67, 0.66), isTop);
  room = mix(room, vec3(0.2, 0.19, 0.18), (1.0 - isBack) * (1.0 - isTop));
  float share = 0.62 - 0.12 * warm;
  float lit = mix(step(1.0 - share, pick), share, smoothstep(0.4, 0.9, max(w.x / 3.0, w.y / high)));
  float dim = mix(0.5, 1.0, exp(-t * 0.18));
  vec3 light = mix(vec3(0.93, 0.97, 1.0), vec3(1.0, 0.8, 0.52), max(warm, step(0.8, cityHash(cell.yx + seed))));
  LabPane pane;
  // Straight on the glass is clear, and along the wall it is a mirror.
  float edge = 1.0 / sqrt(1.0 + dot(eye, eye));
  float mirror = 0.3 + 0.7 * pow(1.0 - edge, 2.0);
  float cloud = 0.72 + 0.56 * cityNoise(vec2(p.x * 0.05 + seed * 40.0, v * 0.03));
  // The houses across the street stand in the lower floors.
  float across = smoothstep(4.0, 13.0, v + 5.0 * cityNoise(vec2(p.x * 0.09, seed * 60.0)));
  pane.colour = tint * 0.12 * (0.8 + 0.4 * pick) + room * 0.07;
  pane.glow = sfSky(max(v, 30.0)) * tint * mirror * cloud * mix(0.42, 1.0, across);
  pane.glow += room * light * dim * (1.0 - mirror) * lit * mix(0.17, 0.62, cityNight);
  pane.glow += light * lamps * lit * (1.0 - 0.7 * mirror) * mix(0.3, 0.85, cityNight);
  return pane;
}

// The storeys above the street. y is metres over the floor of this one, high from floor to floor.
void labFloor(float kind, float variant, inout vec3 colour, inout vec3 glow, float u, float v, float run,
  float y, float level, float high, vec2 s, vec2 w, float seed) {
  float side = 0.0;
  vec3 paint = colour;
  float solid = 1.0;
  vec3 skin = paint;
  vec3 tint = vec3(0.5, 0.72, 0.86);
  float deep = 6.0;
  float warm = 0.0;
  float bay = run / max(1.0, floor(run / 1.5 + 0.5));
  vec2 cell = vec2(floor(u / (bay * 2.0)), level);
  float fade = 1.0 - smoothstep(0.3, 0.9, max(w.x / bay, w.y / high));
  float broad = cityNoise(vec2(u * 0.35 + seed * 90.0, v * 0.16));
  skin *= 0.95 + 0.1 * broad;
  if (kind < 30.5) {
    float sill = variant > 2.5 ? 0.75 : 1.05;
    float head = high - (variant > 0.5 && variant < 1.5 ? 0.55 : 0.75);
    float mullion = stripes(u, bay, 0.07, w.x);
    solid = 1.0 - band(y, sill, head, w.y);
    // Joints between the panels, and the shade under the lip of each band.
    skin *= 1.0 - 0.2 * fade * max(stripes(u, bay * 2.0, 0.03, w.x), band(abs(y - sill * 0.5), 0.0, 0.015, w.y));
    float lip = band(y, head - 0.15 - 0.35 * max(s.y, 0.0), head, w.y) * (1.0 - solid);
    if (variant < 0.5) {
      tint = vec3(0.4, 0.68, 0.9);
      solid = max(solid, mullion * 0.9);
      skin = mix(skin, vec3(0.62, 0.66, 0.68), mullion * band(y, sill, head, w.y));
    } else if (variant < 1.5) {
      // Fins of fired clay from the top to the lobby, half an arm deep.
      float fin = sfProud(u, bay, 0.16, 0.42, s.x, w.x);
      skin *= 1.0 - 0.14 * stripes(y, 0.22, 0.05, w.y) * (1.0 - fin);
      skin *= mix(1.0, 0.8 + 0.4 * step(0.0, s.x), fin * fade);
      solid = max(solid, fin);
      tint = vec3(0.5, 0.7, 0.78);
    } else if (variant < 2.5) {
      float panel = step(0.7, cityHash(vec2(floor(u / (bay * 2.0)), level * 3.0) + seed * 53.0)) * fade + 0.3 * (1.0 - fade);
      skin *= 1.0 + 0.14 * (cityHash(vec2(floor(u / (bay * 2.0)), level) + seed * 11.0) - 0.5);
      solid = max(max(solid, panel), mullion * 0.85);
      tint = vec3(0.46, 0.7, 0.8);
    } else {
      solid = max(solid, mullion * 0.8);
      tint = vec3(0.42, 0.56, 0.64);
    }
    side = lip * (1.0 - solid);
  } else if (kind < 31.5) {
    // Curtain wall: glass the whole way, printed where the edge of the floor is behind it.
    float frame = max(stripes(u, bay, 0.06, w.x), stripes(y, high, 0.07, w.y));
    float spandrel = band(y, 0.0, 0.75, w.y) + band(y, high - 0.35, high + 1.0, w.y);
    skin = vec3(0.34, 0.37, 0.39);
    solid = frame * 0.85;
    tint = mix(vec3(0.44, 0.7, 0.86), paint, 0.45);
    if (variant > 0.5 && variant < 1.5) {
      float fin = sfProud(u, bay, 0.09, 0.45, s.x, w.x);
      skin = mix(skin, vec3(0.78, 0.8, 0.8) * (0.8 + 0.3 * step(0.0, s.x)), fin / max(max(fin, solid), 0.01));
      solid = max(solid, fin);
    } else if (variant > 1.5) {
      float belt = band(y, -0.05, 0.62, w.y);
      skin = mix(skin, mix(vec3(0.8, 0.8, 0.78), paint, 0.3) * (0.95 + 0.1 * broad), belt);
      solid = max(solid, belt);
    }
    tint *= 1.0 - 0.38 * spandrel;
    cell.x = floor(u / (bay * 3.0));
  } else if (kind < 32.5) {
    float hole;
    float frame;
    if (variant < 0.5) {
      // Two narrow windows, a pier, two narrow windows.
      float pair = run / max(1.0, floor(run / 4.2 + 0.5));
      float x = abs(fract(u / pair) - 0.5) * pair;
      hole = band(x, 0.12, 1.3, w.x) * band(y, 0.95, high - 0.8, w.y);
      frame = band(abs(x - 0.71), 0.52, 0.62, w.x) * hole;
      cell.x = floor(u / pair);
      side = band(y, high - 1.0 - 0.25 * max(s.y, 0.0), high - 0.8, w.y) * hole;
    } else if (variant < 1.5) {
      // Tall slits that never stand in line with those of the next floor.
      float cellw = run / max(1.0, floor(run / 2.4 + 0.5));
      float n = floor(u / cellw);
      float pick = cityHash(vec2(n, level) + seed * 71.0);
      float x = u - (n + 0.2 + 0.3 * pick) * cellw;
      hole = band(x, 0.0, (0.3 + 0.24 * fract(pick * 7.0)) * cellw, w.x) * band(y, 0.45, high - 0.45, w.y);
      hole = mix(0.4, hole, 1.0 - smoothstep(0.4, 1.0, w.x / cellw));
      frame = 0.0;
      cell.x = n;
      side = band(y, high - 0.7 - 0.25 * max(s.y, 0.0), high - 0.45, w.y) * hole;
    } else if (variant < 2.5) {
      // Slots two floors tall.
      float cellw = run / max(1.0, floor(run / 2.7 + 0.5));
      float x = abs(fract(u / cellw) - 0.5) * cellw;
      float odd = mod(level, 2.0);
      float gap = odd < 0.5 ? band(y, 0.75, high + 1.0, w.y) : band(y, -1.0, high - 0.55, w.y);
      hole = band(x, 0.0, 0.72, w.x) * gap;
      frame = hole * (odd < 0.5 ? band(y, high - 0.3, high + 1.0, w.y) : band(y, -1.0, 0.45, w.y));
      cell.x = floor(u / cellw);
    } else {
      // Precast frames with the glass set back in them.
      float cellw = run / max(1.0, floor(run / 3.1 + 0.5));
      float x = abs(fract(u / cellw) - 0.5) * cellw;
      hole = band(x, 0.0, cellw * 0.5 - 0.42, w.x) * band(y, 0.55, high - 0.45, w.y);
      frame = hole * band(x, 0.0, 0.04, w.x);
      side = hole * max(band(y, high - 0.8 - 0.3 * max(s.y, 0.0), high - 0.45, w.y),
        band(fract(u / cellw) * cellw * sign(s.x + 1e-3) + (s.x < 0.0 ? cellw : 0.0), 0.42, 0.42 + 0.35 * min(abs(s.x), 1.5), w.x));
      cell.x = floor(u / cellw);
    }
    solid = 1.0 - hole + frame;
    skin *= 1.0 - 0.18 * fade * max(stripes(y + 0.02, high, 0.035, w.y), stripes(u, bay * 2.0, 0.025, w.x));
    skin = mix(skin, vec3(0.2, 0.22, 0.23), clamp(frame, 0.0, 1.0));
    tint = vec3(0.42, 0.6, 0.72);
  } else if (kind < 33.5) {
    // Flats: a window to a room, and every third bay is a stack of balconies.
    float wide = run / max(1.0, floor(run / 3.7 + 0.5));
    float n = floor(u / wide);
    float x = (fract(u / wide) - 0.5) * wide;
    float every = variant < 0.5 ? step(mod(n + floor(seed * 9.0), 3.0), 0.5) : variant > 1.5 && variant < 2.5 ? 1.0 : step(mod(n, 4.0), 0.5);
    every *= step(6.0, run);
    float hole = box(vec2(x, y), vec2(-0.95, 0.75), vec2(0.95, high - 0.45), w);
    float rail = 0.0;
    vec3 accent = variant > 0.5 && variant < 1.5
      ? mix(vec3(0.62, 0.29, 0.13), vec3(0.2, 0.31, 0.36), step(0.5, seed))
      : paint * 0.55;
    if (variant > 0.5) skin = mix(skin, accent * (0.95 + 0.1 * broad), step(mod(n + floor(level / 3.0), 3.0), 0.5) * step(variant, 1.5) * fade + 0.33 * step(variant, 1.5) * (1.0 - fade));
    if (every > 0.5) {
      // The balcony stands a stride off the wall: from below its floor hides the door behind it.
      float under = 1.35 * max(s.y, 0.0);
      hole = box(vec2(x, y), vec2(-1.35, 0.1), vec2(1.35, high - 0.3), w);
      float slab = box(vec2(x, y), vec2(-1.6, high - 0.16 - min(under, 1.3)), vec2(1.6, high + 0.05), w);
      float bars = max(stripes(x, 0.14, 0.035, w.x), band(y, 1.0, 1.1, w.y));
      rail = box(vec2(x, y), vec2(-1.6, 0.0), vec2(1.6, 1.1), w) * bars;
      skin = mix(skin, vec3(0.6, 0.59, 0.56), slab);
      hole *= 1.0 - slab;
    }
    float frame = max(band(abs(x), 0.0, 0.04, w.x), band(abs(abs(x) - (every > 0.5 ? 1.35 : 0.95)), 0.0, 0.06, w.x)) * hole;
    solid = 1.0 - hole;
    skin = mix(skin, vec3(0.13, 0.14, 0.15), max(rail, frame));
    solid = max(solid, max(rail, frame));
    skin *= 1.0 - 0.14 * fade * stripes(y, high, 0.05, w.y);
    tint = vec3(0.44, 0.56, 0.64);
    warm = 1.0;
    deep = 4.0;
    cell.x = n;
  } else if (kind < 34.5) {
    float slats = stripes(v, 0.26, 0.11, w.y);
    float post = stripes(u, bay * 2.0, 0.12, w.x);
    skin *= (1.0 - 0.52 * slats * (1.0 - post)) * (0.94 + 0.12 * broad);
  } else if (kind < 35.5) {
    float open = band(y, 1.05, high - 0.4, w.y);
    float column = stripes(u, run / max(1.0, floor(run / 8.0 + 0.5)), 0.55, w.x);
    vec2 back = vec2(u, y) + clamp(s, -4.0, 4.0) * 3.0;
    float car = floor(back.x / 2.7);
    float pick = cityHash(vec2(car, level) + seed * 17.0);
    float roof_ = 1.5 - 1.2 * pow(abs(fract(back.x / 2.7) - 0.5) * 2.0, 4.0);
    float isCar = step(0.35, pick) * step(back.y, roof_);
    vec3 dark = mix(vec3(0.075, 0.075, 0.08), mix(vec3(0.3, 0.31, 0.33), vec3(0.14, 0.05, 0.05), step(0.85, pick)), isCar * 0.7);
    float lamps = step(high - 0.55, back.y) * stripes(back.x, 5.0, 1.4, max(0.1, w.x));
    skin *= 1.0 - 0.14 * stripes(u, bay * 2.0, 0.03, w.x);
    colour = mix(skin, dark, open * (1.0 - column));
    glow = open * (1.0 - column) * (vec3(0.95, 1.0, 0.92) * lamps * 0.6 + dark * cityNight * 0.9);
    return;
  } else if (kind < 36.5) {
    // A hall of the shipyard: tall iron windows of small panes between piers of brick.
    float wide = run / max(1.0, floor(run / 5.2 + 0.5));
    float x = (fract(u / wide) - 0.5) * wide;
    float hole = box(vec2(x, y), vec2(-1.55, 0.95), vec2(1.55, high - 0.75), w);
    float arch = band(y - (high - 0.75) + 0.14 * x * x, -9.0, 0.0, w.y);
    hole *= arch;
    float bars = max(stripes(x, 0.52, 0.05, w.x), stripes(y + 0.1, 0.62, 0.05, w.y)) * hole;
    skin = cityBrick(paint, vec2(u, v), w);
    skin = mix(skin, paint * 0.6 + 0.12, box(vec2(x, y), vec2(-1.75, 0.8), vec2(1.75, 0.95), w));
    skin *= 1.0 - 0.18 * band(abs(x), wide * 0.5 - 0.5, wide * 0.5 - 0.42, w.x);
    skin = mix(skin, vec3(0.1, 0.13, 0.12), bars);
    solid = max(1.0 - hole, bars);
    tint = vec3(0.45, 0.56, 0.54);
    deep = 9.0;
    warm = 1.0;
    cell.x = floor(u / wide);
  } else if (kind < 37.5 && variant > 1.5) {
    // A shed on a pier of the Embarcadero: plaster, a gate in every other bay and steel windows
    // under the eaves. What is as wide as a pier is its front, with one arch over the way in.
    float wide = run / max(1.0, floor(run / 6.4 + 0.5));
    float n = floor(u / wide);
    float x = (fract(u / wide) - 0.5) * wide;
    float isFront = step(14.0, run) * step(run, 95.0);
    float mid = u - run * 0.5;
    float half_ = min(min(4.8, run * 0.2), high * 0.42);
    float spring = high - 1.5 - half_;
    float reach = length(vec2(mid, max(y - spring, 0.0)));
    float away = 1.0 - isFront * band(abs(mid), 0.0, half_ + 1.4, w.x);
    float gate = band(abs(x), 0.0, 2.1, w.x) * band(y, -9.0, min(4.3, high - 4.2), w.y) * step(0.5, mod(n, 2.0)) * away;
    float hole = band(abs(x), 0.0, 2.25, w.x) * band(y, high - 3.5, high - 1.4, w.y) * away;
    float arch = isFront * band(reach, 0.0, half_, w.x);
    float rim = isFront * band(reach, half_, half_ + 0.75, w.x);
    gate = max(gate, arch * band(y, -9.0, spring, w.y));
    hole = max(hole, arch * band(y, spring + 0.3, high, w.y));
    float bars = hole * max(stripes(x, 0.56, 0.06, w.x), stripes(y, 0.7, 0.06, w.y));
    skin *= 0.9 + 0.2 * cityNoise(vec2(u * 0.7, v * 0.1 + seed * 20.0));
    skin *= 1.0 - 0.16 * band(abs(x), wide * 0.5 - 0.4, wide * 0.5 - 0.32, w.x);
    skin = mix(skin, paint * 1.12, max(rim, band(y, high - 0.75, high - 0.2, w.y)));
    skin *= 1.0 - 0.3 * band(y, high - 0.95, high - 0.75, w.y);
    vec3 leaf = mix(vec3(0.13, 0.2, 0.19), vec3(0.3, 0.33, 0.33), step(0.6, seed));
    skin = mix(skin, leaf * (1.0 - 0.28 * stripes(y, 0.42, 0.07, w.y)), gate);
    skin = mix(skin, vec3(0.13, 0.17, 0.16), bars);
    solid = max(1.0 - hole, bars);
    tint = vec3(0.45, 0.56, 0.56);
    deep = 9.0;
    cell.x = n;
  } else if (kind < 37.5) {
    float rib = stripes(u, 0.34, 0.12, w.x);
    skin *= (1.0 - 0.2 * rib) * (0.86 + 0.28 * broad);
    skin = mix(skin, vec3(0.3, 0.13, 0.06), 0.55 * smoothstep(0.62, 0.86, cityNoise(vec2(u * 0.8, v * 0.13 + seed * 20.0))));
    float hole = band(y, high - 1.7, high - 0.6, w.y);
    float bars = max(stripes(u, 0.9, 0.07, w.x), 0.0);
    solid = max(1.0 - hole, bars);
    tint = vec3(0.45, 0.56, 0.58);
    deep = 9.0;
    cell.x = floor(u / 5.4);
  } else {
    // Long panels of white metal, each a shade of its own.
    float row = floor(v / 1.6);
    float shift = cityHash(vec2(row, 4.0)) * 9.0;
    float shade = cityHash(vec2(floor((u + shift) / 9.0), row) + 3.0);
    skin *= 0.93 + 0.12 * shade * fade;
    skin *= 1.0 - 0.3 * fade * max(stripes(v, 1.6, 0.05, w.y), stripes(u + shift, 9.0, 0.05, w.x));
  }
  solid = clamp(solid, 0.0, 1.0);
  LabPane pane = labPane(vec2(u, y), cell, high - 0.45, deep, tint, v, s, w, seed, warm);
  pane.colour *= 1.0 - 0.7 * side;
  pane.glow *= 1.0 - 0.75 * side;
  colour = mix(pane.colour, skin, solid);
  glow = pane.glow * (1.0 - solid);
}

// The floor on the street. high is up to where the storeys begin.
void labStreet(float kind, float ground, inout vec3 colour, inout vec3 glow, float u, float v, float run,
  float high, vec2 s, vec2 w, float seed) {
  vec3 paint = colour * (0.94 + 0.12 * cityNoise(vec2(u * 0.4 + seed * 9.0, v * 0.3)));
  vec3 steel = vec3(0.17, 0.18, 0.19);
  float foot = band(v, -99.0, 0.22, w.y);
  float beam = band(v, high - 0.6, high + 0.2, w.y);
  if (ground < 1.5) {
    // A hall behind panes as tall as itself, its columns, and glass doors in a dark frame.
    float bay = run / max(1.0, floor(run / 2.4 + 0.5));
    float span = run / max(1.0, floor(run / 26.0 + 0.5));
    float door = abs(fract(u / span) - 0.5) * span;
    float isDoor = band(door, 0.0, 1.9, w.x) * band(v, -9.0, 2.7, w.y) * step(7.0, run);
    float frame = max(stripes(u, bay, 0.08, w.x), band(v, 3.0, 3.09, w.y));
    float leaf = max(max(band(abs(door - 1.85), 0.0, 0.09, w.x), band(door, 0.0, 0.05, w.x)), band(v, 2.55, 2.72, w.y));
    leaf = max(leaf, band(abs(door - 0.22), 0.0, 0.03, w.x) * band(v, 0.85, 1.5, w.y));
    frame = mix(frame, leaf, isDoor);
    LabPane pane = labPane(vec2(u, max(v, 0.0)), vec2(floor(u / span), -1.0), high - 0.6, 7.0, vec3(0.5, 0.64, 0.7), v, s, w, seed, 0.75);
    // Somebody is always at the front desk.
    pane.glow *= 1.12;
    float pier = stripes(u + bay * 0.5, bay * 4.0, 0.62, w.x) * (1.0 - isDoor);
    float solid = max(max(pier, beam), max(frame, foot * (1.0 - isDoor)));
    vec3 skin = mix(steel, paint, max(pier, beam));
    colour = mix(pane.colour, skin, solid);
    glow = pane.glow * (1.0 - solid);
  } else if (ground < 2.5) {
    float shop = run / max(1.0, floor(run / 8.5 + 0.5));
    float n = floor(u / shop);
    float x = (fract(u / shop) - 0.5) * shop;
    float pick = cityHash(vec2(n, 5.0) + seed * 43.0);
    float pier = band(abs(x), shop * 0.5 - 0.35, shop, w.x);
    float sign_ = band(v, 3.15, high - 0.35, w.y) * (1.0 - pier);
    vec3 ink = 0.1 + 0.3 * (0.5 + 0.5 * cos(6.2831 * (pick + vec3(0.0, 0.33, 0.6))));
    ink = mix(ink, vec3(0.09, 0.1, 0.11), step(0.55, fract(pick * 9.0)));
    float door = x - (pick > 0.5 ? 1.0 : -1.0) * shop * 0.27;
    float isDoor = band(abs(door), 0.0, 0.62, w.x) * band(v, -9.0, 2.5, w.y);
    float frame = max(max(stripes(x, shop * 0.25, 0.07, w.x), band(v, 2.5, 2.6, w.y)), band(abs(abs(door) - 0.6), 0.0, 0.06, w.x) * band(v, -9.0, 2.5, w.y));
    LabPane pane = labPane(vec2(u, max(v, 0.0)), vec2(n, -2.0), 3.1, 6.0, vec3(0.5, 0.6, 0.62), v, s, w, seed, 0.9);
    pane.glow *= 1.3;
    float solid = max(max(pier, sign_), max(max(frame, beam), foot * (1.0 - isDoor)));
    vec3 skin = mix(mix(steel, ink, sign_), paint, max(pier, beam));
    colour = mix(pane.colour, skin, solid);
    glow = pane.glow * (1.0 - solid) + ink * sign_ * cityNight * 0.7;
  } else if (ground < 3.5) {
    // The back: panels, vents and a gate for the lorries.
    float span = run / max(1.0, floor(run / 22.0 + 0.5));
    float x = abs(fract(u / span) - 0.5) * span;
    float gate = band(x, 0.0, 1.9, w.x) * band(v, -9.0, 3.0, w.y) * step(8.0, run);
    float vent = band(x, 4.0, 7.0, w.x) * band(v, 1.9, 2.9, w.y);
    vec3 skin = kind > 35.5 && kind < 36.5 ? cityBrick(paint, vec2(u, v), w) : paint * 0.86;
    skin *= 1.0 - 0.16 * max(stripes(u, 3.0, 0.03, w.x), stripes(v, 1.5, 0.03, w.y));
    skin = mix(skin, vec3(0.36, 0.38, 0.39) * (1.0 - 0.35 * stripes(v, 0.4, 0.05, w.y)), gate);
    skin = mix(skin, vec3(0.2) * (1.0 - 0.5 * stripes(v, 0.16, 0.07, w.y)), vent);
    colour = skin;
    glow = vec3(0.0);
  } else {
    // Front doors of the flats at the street, up a step and each with a window beside it.
    float wide = run / max(1.0, floor(run / 6.2 + 0.5));
    float n = floor(u / wide);
    float x = (fract(u / wide) - 0.5) * wide;
    float pick = cityHash(vec2(n, 8.0) + seed * 23.0);
    float door = box(vec2(x + 1.7, v), vec2(-0.5, 0.3), vec2(0.5, 2.45), w);
    float hole = box(vec2(x - 0.9, v), vec2(-1.3, 0.85), vec2(1.3, 2.75), w);
    float frame = hole * band(abs(abs(x - 0.9) - 0.65), 0.0, 0.05, w.x);
    vec3 leaf = mix(vec3(0.42, 0.13, 0.09), mix(vec3(0.1, 0.24, 0.27), vec3(0.4, 0.27, 0.1), step(0.66, pick)), step(0.33, pick));
    vec3 skin = mix(paint, vec3(0.45, 0.44, 0.42), foot);
    skin = mix(skin, leaf * (1.0 - 0.25 * band(abs(x + 1.7), 0.3, 0.33, w.x)), door);
    skin = mix(skin, vec3(0.15), max(frame, box(vec2(x + 1.7, v), vec2(-1.0, 2.62), vec2(1.0, 2.8), w)));
    LabPane pane = labPane(vec2(u, max(v, 0.0)), vec2(n, -3.0), 3.0, 4.0, vec3(0.44, 0.56, 0.64), v, s, w, seed, 1.0);
    float solid = max(1.0 - hole, frame);
    colour = mix(pane.colour, skin, solid);
    glow = pane.glow * (1.0 - solid);
    float lamp = exp(-3.0 * dot(vec2(x + 0.9, v - 2.2), vec2(x + 0.9, v - 2.2)));
    glow += vec3(1.0, 0.75, 0.42) * lamp * cityNight * 0.7;
  }
}

void sfLabs(inout vec3 colour, inout vec3 glow) {
  float kind = vSurfaceB.x;
  float seed = vSurfaceB.y;
  float dress = floor(vSurfaceB.w + 0.5);
  float ground = mod(dress, 8.0);
  float variant = floor(dress / 8.0);
  vec3 bare = colour;
  float v = vSurfaceA.y;
  if (kind > 39.5) {
    vec2 at = vCityPosition.xz;
    vec2 w = max(fwidth(at), vec2(1e-4));
    colour *= 0.86 + 0.24 * cityNoise(at * 0.21) + 0.08 * cityNoise(at * 1.7);
    if (dress > 0.5) {
      // Fans in a row, as big as a table each.
      vec2 cell = fract(at / 3.4) - 0.5;
      float r = length(cell) * 3.4;
      float soft = max(w.x, w.y);
      float fan = band(r, 0.0, 1.15, soft) * (1.0 - smoothstep(0.5, 1.6, soft));
      colour = mix(colour, vec3(0.06) + 0.1 * stripes(atan(cell.y, cell.x) * 1.2732, 1.0, 0.35, soft / max(r, 0.2)), fan * 0.85);
    } else {
      colour *= 1.0 - 0.1 * stripes(at.x + at.y * 0.08, 3.0, 0.07, w.x);
    }
    glow = colour * NIGHT_AIR * 0.7 * cityNight;
    colour *= 1.0 - 0.8 * cityNight;
    return;
  }
  if (kind < 38.5) {
    float u = vSurfaceA.x;
    float run = max(vSurfaceA.z, 0.01);
    float top = vSurfaceA.w;
    float storey = max(vSurfaceB.z, 2.0);
    vec2 w = max(vec2(fwidth(u), fwidth(v)), vec2(1e-4));
    vec2 s = citySight(u);
    float street = ground < 0.5 ? 0.0 : ground < 1.5 ? 5.4 : ground < 2.5 ? 4.6 : 3.6;
    street = min(street, top);
    float left = top - street - (ground < 0.5 && kind > 33.5 && kind < 34.5 ? 0.0 : 0.9);
    if (v < street) {
      labStreet(kind, ground, colour, glow, u, v, run, street, s, w, seed);
    } else {
      float floors = max(1.0, floor(left / storey + 0.5));
      float high = left / floors;
      float level = floor((v - street) / high);
      float y = v - street - level * high;
      if (level < floors - 0.5 && left > 1.5) {
        labFloor(kind, variant, colour, glow, u, v, run, y, level, high, s, w, seed);
      } else {
        // The parapet, with its coping.
        colour = kind > 30.5 && kind < 31.5 ? mix(vec3(0.34, 0.37, 0.39), colour, 0.35) : colour * 0.96;
        colour *= 1.0 - 0.3 * band(v, top - 0.16, top - 0.1, w.y);
      }
    }
  }
  glow += bare * sfSky(v) * 0.1;
  glow += bare * cityNight * (NIGHT_AIR * 0.45 + LAMP_COLOUR * 0.16 * (1.0 - smoothstep(0.0, 11.0, v)));
  colour *= 1.0 - 0.74 * cityNight;
}
`;
