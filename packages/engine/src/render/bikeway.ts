/**
 * How the two halves of Valencia Street are divided, and the paint that says so.
 *
 * The numbers are read by everything that keeps to them: the paint below, the traffic, the riders,
 * the parklets and whoever parks. From the yellow line outwards there is a lane for cars, the green
 * lane for bicycles, a hatched strip as wide as a car door, and the parking.
 *
 * It is painted by the material of the road, like the crossings, and not laid on it: paint that is
 * geometry a hair over the tar flickers from the air and costs triangles for every bend of the
 * hill. `MARK` is what a road carries in its seed to be painted this way.
 */

/** Metres from the middle of the road. The kerb is at 7.4. */
export const DIVISION = Object.freeze({
  /** Where the traffic ends and the white line of the bicycles begins. */
  bikeM: 3.05,
  /** The other side of it, where the hatching begins. */
  bufferM: 4.5,
  /** From here to the kerb is for parking. */
  parkM: 4.9,
  kerbM: 7.4,
});

/** The edge lines of the bicycles' lane, which are inside it. */
export const EDGE_M = 0.13;
/** Along the kerb: one space, with room to pull out of it. */
export const BAY_M = 6.6;
/** No space and no hatching nearer to a crossing than this. */
export const CLEAR_M = 9;
/** A bicycle on the ground every so many metres, the first of them this far from a junction. */
export const SYMBOL_EVERY_M = 21;
export const SYMBOL_FIRST_M = 11.5;

/** The one lane between the houses that people drive out of, in the plan's metres. */
export const DRIVE = Object.freeze({ v: 133, half: 3.1, side: 1 });

/** The seed of a road that is painted like this; everybody else's is a half. */
export const MARK = 1;

const f = (value: number): string => value.toFixed(3);
const MIDDLE_M = (DIVISION.bikeM + DIVISION.bufferM) / 2;

/** Behind `city-shader.ts`'s own helpers and `street-shader.ts`. */
export const BIKEWAY_GLSL = /* glsl */ `
const vec3 CITY_BIKE = vec3(0.028, 0.3, 0.125);

// A wheel, a line between two points. Stretched along the road, to be read from a saddle.
float bikeLine(vec2 p, vec2 a, vec2 b, float half_, float w) {
  vec2 d = b - a;
  return band(length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)), -1.0, half_, w);
}

// A bicycle from the side with a chevron before it. 'p.y' is the way it goes, 0 at its wheels.
float bikeSymbol(vec2 p, vec2 w) {
  float soft = max(w.x, w.y * 0.6);
  vec2 q = vec2(p.x, p.y * 0.62);
  float ink = 0.0;
  if (q.y < 0.95) {
    vec2 wheel = vec2(abs(q.x) - 0.3, q.y - 0.22);
    ink = band(length(wheel), 0.15, 0.225, soft);
    ink = max(ink, bikeLine(q, vec2(-0.3, 0.22), vec2(-0.14, 0.56), 0.033, soft));
    ink = max(ink, bikeLine(q, vec2(-0.3, 0.22), vec2(0.0, 0.22), 0.033, soft));
    ink = max(ink, bikeLine(q, vec2(-0.16, 0.66), vec2(0.0, 0.22), 0.033, soft));
    ink = max(ink, bikeLine(q, vec2(0.0, 0.22), vec2(0.2, 0.56), 0.033, soft));
    ink = max(ink, bikeLine(q, vec2(-0.14, 0.56), vec2(0.2, 0.56), 0.033, soft));
    ink = max(ink, bikeLine(q, vec2(0.3, 0.22), vec2(0.17, 0.72), 0.033, soft));
    ink = max(ink, bikeLine(q, vec2(0.17, 0.72), vec2(0.32, 0.74), 0.036, soft));
    ink = max(ink, bikeLine(q, vec2(-0.27, 0.68), vec2(-0.07, 0.68), 0.045, soft));
  }
  float tip = p.y + abs(p.x) * 0.95;
  float roof = max(band(tip, 2.32, 2.6, w.y + w.x), band(tip, 2.86, 3.14, w.y + w.x));
  return max(ink, roof * band(abs(p.x), -1.0, 0.45, w.x));
}

/*
 * One half of the street at a time. 'mouth' is how far it is to the junction, below 0 inside it, and
 * 'onwards' is 1 where the way of the traffic on this side leads away from that junction. 'across' is
 * below 0 on the side towards Mission Street.
 */
void cityBikeway(inout vec3 colour, float across, float along, float mouth, float onwards, vec2 w, vec2 at, float px) {
  float off = abs(across);
  if (off < ${f(DIVISION.bikeM - 0.3)}) return;
  // Worn a little by the tyres that cross it, and evenly so from further away.
  float worn = mix(0.8 + 0.3 * cityNoise(at * 3.1), 0.95, smoothstep(0.05, 0.4, px));
  // Solid between the junctions; in one, dashes that show both sides the way across.
  float open = band(mouth, 4.75, 1e4, w.y);
  // The same where cars come out between the houses.
  float drive = across * ${f(DRIVE.side)} < 0.0
    ? band(along, ${f(DRIVE.v - DRIVE.half)}, ${f(DRIVE.v + DRIVE.half)}, w.y) : 0.0;
  open *= 1.0 - drive;
  float over = max(drive, band(mouth, -1e4, 0.35, w.y)) * stripes(along, 2.4, 1.3, w.y);
  float lane = max(open, over);
  float green = band(off, ${f(DIVISION.bikeM + EDGE_M)}, ${f(DIVISION.bufferM - EDGE_M)}, w.x);
  colour = mix(colour, CITY_BIKE * worn, 0.94 * green * lane);
  float paint = band(off, ${f(DIVISION.bikeM)}, ${f(DIVISION.bikeM + EDGE_M)}, w.x)
    + band(off, ${f(DIVISION.bufferM - EDGE_M)}, ${f(DIVISION.bufferM)}, w.x);
  paint *= lane;
  float parked = band(mouth, ${f(CLEAR_M)}, 1e4, w.y) * (1.0 - drive);
  // The hatching that a door opens over, and the spaces behind it.
  float buffer = band(off, ${f(DIVISION.bufferM)}, ${f(DIVISION.parkM)}, w.x);
  paint = max(paint, parked * buffer * stripes(along + off * 1.2, 1.1, 0.2, w.y + w.x));
  float spaces = band(off, ${f(DIVISION.parkM)}, ${f(DIVISION.parkM + 0.12)}, w.x);
  spaces = max(spaces, stripes(along, ${f(BAY_M)}, 0.12, w.y) * band(off, ${f(DIVISION.parkM)}, ${f(DIVISION.kerbM - 0.6)}, w.x));
  paint = max(paint, parked * spaces);
  if (mouth > 7.0 && w.y < 0.6) {
    float nth = floor((mouth - ${f(SYMBOL_FIRST_M - SYMBOL_EVERY_M / 2)}) / ${f(SYMBOL_EVERY_M)});
    float from = mouth - ${f(SYMBOL_FIRST_M)} - nth * ${f(SYMBOL_EVERY_M)};
    vec2 p = vec2(off - ${f(MIDDLE_M)}, from * onwards + 1.55);
    if (abs(p.x) < 0.62 && p.y > -0.3 && p.y < 3.4) {
      paint = max(paint, bikeSymbol(p, w) * (1.0 - smoothstep(0.3, 0.6, w.y)));
    }
  }
  colour = mix(colour, CITY_PAINT * 1.12, 0.94 * worn * min(paint, 1.0));
}
`;

/** The middle of the green lane, where whoever rides in it does. */
export const BIKE_LANE_U = MIDDLE_M;
