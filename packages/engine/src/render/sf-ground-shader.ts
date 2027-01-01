/**
 * What the ground of the San Francisco model is made of, between the streets and the houses.
 *
 * `world/sf-cut.ts` cuts the land into lawns, squares, car parks, pitches and piers after the map
 * and writes on each what it is. This draws them, and what the map has no word for: the lots
 * downtown and south of Market, which are tar and concrete, where the rest of the city has yards.
 *
 * A page of functions for `sf-shader.ts`, to come after `street-shader.ts` and the helpers it
 * needs. The rules there hold here too: no loop, no derivative taken inside, and whatever is
 * smaller than a pixel fades out by `px`, the size of one on the ground in metres.
 */

import { PARK_RING } from '../alamo/trees.js';
import { FOOT_Z } from '../outer/ground.js';

/**
 * What a piece of land is, in the `surface` of its corners. Over every other number in use there,
 * so that one comparison finds them.
 */
export const SF_GROUND_SURFACE = Object.freeze({
  grass: 20,
  wood: 21,
  paving: 22,
  parking: 23,
  pitch: 24,
  pier: 25,
  sand: 26,
  play: 27,
  dirt: 28,
  pond: 29,
});

/** What there is room for round a pitch in the numbers of its corners. See `sf-cut.ts`. */
export const FRAME_SPARE_M = 10;

/**
 * What the third number of a corner says where there is no more to say of the ground than that it
 * is a lot, a fence, or gardens. For gardens the depth of a row of lots is added, in half metres.
 */
export const LOTS_MARK = 100;
export const FENCE_MARK = 50;
export const YARDS_MARK = 256;

/** How far past the edge of Alamo Square its paving goes: over the streets, up to the houses. */
const SQUARE_M = 22;
const squareEdges = PARK_RING.map(([ax, az], i) => {
  const [bx, bz] = PARK_RING[(i + 1) % PARK_RING.length] ?? [ax, az];
  const long = Math.hypot(bx - ax, bz - az);
  const [nx, nz] = [(az - bz) / long, (bx - ax) / long];
  const off = nx * ax + nz * az + SQUARE_M;
  return `dot(at, vec2(${nx.toFixed(5)}, ${nz.toFixed(5)})) < ${off.toFixed(2)}`;
});

/**
 * Which land is what. The why is up here because what is in the string is downloaded.
 *
 * `sfPavedSquare`: What the map of Alamo Square leaves open between its lawns is where people
 * walk.
 *
 * `sfHasYards`: Where there are gardens behind the houses. Not downtown or in Chinatown, not
 * among the sheds south of Market or in the north-east of the Mission, and not along the Bay,
 * where the land was railway until it was laboratories.
 *
 * `sfCampus`: Mission Bay, from King Street to Mariposa and from the freeway to the Bay. It is
 * all new: what is not a building, a park or a street there is pale paving with beds in it, but
 * for the boat yard.
 *
 * `sfMeadow`: How much of the land is meadow. The peninsula beyond the county line is one long
 * one, see MEADOW in `airport/chunk.ts`, and so is the ground `district/mesh.ts` lays round
 * Dolores Park: the yards run out before either. The pavements north of the park are put back on
 * it by `sfMission`.
 */
export const SF_YARDS_GLSL = /* glsl */ `
bool sfPavedSquare(vec2 at) {
  return ${squareEdges.join(' && ')};
}

bool sfHasYards(vec2 at) {
  return distance(at, vec2(1650.0, -1200.0)) > 1500.0 && distance(at, vec2(1150.0, 200.0)) > 950.0
    && distance(at, vec2(20.0, -60.0)) > 420.0 && at.x < 2080.0
    && (at.x < 330.0 || at.x > 1010.0 || at.y < 1150.0 || at.y > 2180.0);
}

bool sfCampus(vec2 at) {
  if (at.y > 1514.0 && at.x > 2795.0 - 0.3 * (at.y - 1550.0)) return false;
  return at.x + 1.13 * at.y > 2560.0 && at.y < 1628.0 && at.x < 2905.0
    && at.x > 1922.0 + 0.342 * (at.y - 777.0) && at.x > 2062.0 + 0.62 * (at.y - 1186.0);
}

float sfMeadow(vec2 at) {
  float ragged = 70.0 * (cityNoise(at * 0.021) - 0.5);
  float park = smoothstep(1690.0, 1868.0, at.y + ragged) * step(at.y, 1880.0)
    * (1.0 - smoothstep(470.0, 520.0, abs(at.x + 500.0)));
  return max(park, smoothstep(${(FOOT_Z - 110).toFixed(1)}, ${FOOT_Z.toFixed(1)}, at.y + ragged));
}
`;

/**
 * What each of them looks like.
 *
 * `sfCampusGround`: Slabs a stride wide in bands of two greys, and every so often a bed of long
 * grass with a kerb.
 *
 * `sfLots`: The lots without a garden: tar in some, concrete in the rest, squared to the streets
 * round them, which south of Market run at half a right angle to the others. Mostly the same as
 * its neighbours: picked for each alone they are a chequerboard. A kerb between two lots, which is
 * all that is left of a fence from above. Each lot is a pixel across from the other side of the
 * Bay.
 *
 * `sfGardens`: The gardens inside a block, two rows of them back to back. 'p' runs along the block
 * and across it from its corner, and a row is 'deep' metres. What is in one is picked for each lot
 * alone, as its owner did. The end by the house is always hard, and how far that goes is the
 * owner's business. Beds along the fences, ragged on the side of the lawn. A shed in the corner
 * that is farthest from the kitchen. The fences: pale along the top, and dark on the ground at
 * either side.
 *
 * `sfMission`: The Mission's own streets, from 14th down to where district/plan.ts takes over. The
 * model has the tar but no pavement beside it, and of the last block before 18th not even the tar:
 * here is concrete from house to house, and the road wherever its ribbon stopped short. Same frame
 * as there. The strip of grass between the two halves of Dolores stays.
 *
 * `sfRound`: A line painted round a box, from its middle.
 *
 * `sfFence`: A fence of boards, 'on.x' along it and 'on.y' up it. Every few metres it is someone
 * else's.
 *
 * `sfWithin`: Within so many metres of the middle of something, either side.
 *
 * `sfTennis`: A row of courts side by side is one pitch on the map. The net, from above.
 *
 * `sfDiamond`: Home is where the two straight sides of the field meet, and the bases are 27 metres
 * apart.
 *
 * `sfBits`: Small things lying about, one in so many squares of a size.
 *
 * `sfSand`: What the wind has done with it, broad and in ripples, who has walked there, and what
 * the sea left. Hollows of feet where it is not blown smooth, dark on one side and light on the
 * other. Kelp in torn strands where the tide has dropped it, and shells.
 *
 * `sfGround`: The pieces the land is cut into. 'colour' comes in as the mean of the kind. On a
 * pitch or a car park: metres along and across the box round it, and how big that is. Under trees:
 * last year's leaves, and earth where nothing grows. In front of a house it is the pavement that
 * goes on to the wall. See pave in world/sf-land-map.ts. Two rows nose to nose, then the way
 * between them, and again. Planks, bleached, on beams six metres apart. Rubber, poured in two
 * colours with a soft line between. Dry grass at its edges and in the middle, and stones that
 * wheels and shoes have left over.
 */
export const SF_GROUND_GLSL = /* glsl */ `${SF_YARDS_GLSL}
void sfCampusGround(inout vec3 colour, vec2 at, float px) {
  vec2 p = mat2(0.997, -0.078, 0.078, 0.997) * at;
  float near = 1.0 - smoothstep(0.1, 0.5, px);
  float mid = 1.0 - smoothstep(1.0, 4.0, px);
  float broad = cityNoise(at * 0.13);
  vec3 slabs = vec3(0.43, 0.405, 0.37) * (0.9 + 0.16 * broad);
  slabs *= 1.0 - 0.17 * mid * stripes(p.y, 9.6, 2.4, px);
  slabs *= 1.0 - 0.2 * near * max(stripes(p.x, 1.6, 0.03, px), stripes(p.y, 0.8, 0.03, px));
  slabs *= 1.0 + 0.1 * near * (cityNoise(at * 14.0) - 0.5);
  vec2 cell = floor(p / vec2(13.0, 9.6));
  vec2 q = p - cell * vec2(13.0, 9.6);
  float pick = cityHash(cell + 41.0);
  float bed = step(0.46, pick) * box(q, vec2(1.4, 2.4), vec2(5.0 + 6.8 * fract(pick * 17.0), 7.6), vec2(px));
  float kerb = step(0.46, pick) * box(q, vec2(1.2, 2.2), vec2(5.2 + 6.8 * fract(pick * 17.0), 7.8), vec2(px)) - bed;
  float blades = cityNoise(vec2(at.x * 5.1, at.y * 2.3));
  vec3 grass = mix(vec3(0.115, 0.2, 0.085), vec3(0.33, 0.34, 0.16), smoothstep(0.25, 0.85, mix(0.5, blades, near) * 0.7 + 0.3 * pick));
  grass = mix(grass, vec3(0.34, 0.17, 0.3), near * step(0.8, fract(pick * 5.0)) * smoothstep(0.6, 0.75, cityNoise(at * 7.7 + 9.0)));
  colour = mix(mix(slabs, vec3(0.5, 0.48, 0.45), kerb), grass, bed);
}

void sfLots(inout vec3 colour, vec2 at, float px) {
  if (sfCampus(at)) {
    sfCampusGround(colour, at, px);
    return;
  }
  float beyond = at.x + at.y;
  bool slant = beyond > 410.0 && beyond < 2700.0 && at.x - at.y > 150.0;
  vec2 p = (slant ? mat2(0.7071, -0.7071, 0.7071, 0.7071) : mat2(0.997, -0.078, 0.078, 0.997)) * at;
  vec2 size = vec2(26.0, 19.0);
  vec2 cell = floor(p / size);
  vec2 q = p - cell * size;
  float pick = cityNoise(cell * 0.23 + 2.0) + 0.22 * (cityHash(cell + 17.0) - 0.5);
  vec3 tar = cityAsphalt(at, px) * (1.35 + 0.3 * cityHash(cell + 3.0));
  vec3 slabs = cityConcrete(vec3(0.36, 0.315, 0.3), q, at, vec2(px), 3.0, px);
  vec3 lot = pick < 0.52 ? tar : slabs * (0.92 + 0.14 * cityHash(cell + 9.0));
  float edge = 1.0 - box(q, vec2(0.12), size - 0.12, vec2(px));
  lot = mix(lot, vec3(0.38, 0.33, 0.31), 0.6 * edge);
  colour = mix(lot, vec3(0.23, 0.205, 0.21), smoothstep(4.0, 14.0, px));
}

void sfGardens(inout vec3 colour, vec2 p, float deep, float seed, vec2 at, float px) {
  const float LOT = 7.6;
  vec2 lot = floor(p / vec2(LOT, deep));
  vec2 q = p - lot * vec2(LOT, deep);
  float back = mod(lot.y, 2.0) < 0.5 ? deep - q.y : q.y;
  float side = min(q.x, LOT - q.x);
  float pick = cityHash(lot + seed * 91.0 + 0.5);
  float other = cityHash(lot.yx + seed * 57.0 + 4.5);
  float near = 1.0 - smoothstep(0.05, 0.4, px);
  float mid = 1.0 - smoothstep(0.3, 1.6, px);
  float soft = cityNoise(at * 0.9);
  float fine = cityNoise(at * 5.3 + 3.0);
  vec3 earth = vec3(0.30, 0.225, 0.16) * (0.8 + 0.4 * soft + 0.3 * near * (fine - 0.5));
  vec3 bush = mix(vec3(0.075, 0.17, 0.075), vec3(0.17, 0.29, 0.10), smoothstep(0.3, 0.8, fine * mid + soft * (1.0 - mid)));
  vec3 bed = mix(earth, bush, smoothstep(0.35, 0.5, soft * 0.6 + fine * 0.4));
  vec3 lawn = mix(vec3(0.15, 0.31, 0.13), vec3(0.27, 0.32, 0.14), other * 0.7) * (0.84 + 0.32 * soft);
  vec3 slabs = mix(vec3(0.36, 0.32, 0.30), vec3(0.34, 0.215, 0.165), step(0.6, other)) * (0.9 + 0.2 * soft);
  slabs *= 1.0 - 0.22 * near * max(stripes(q.x, 0.9, 0.05, px), stripes(q.y, 0.9, 0.05, px));
  vec3 boards = mix(vec3(0.31, 0.21, 0.135), vec3(0.33, 0.30, 0.275), other) * (0.9 + 0.2 * soft);
  boards *= 1.0 - 0.3 * near * stripes(q.x, 0.18, 0.03, px);
  float line = 5.0 + 5.0 * other;
  float in_ = band(back, 0.0, line, px);
  vec3 yard = pick < 0.34 ? mix(slabs, lawn, in_)
    : pick < 0.56 ? slabs
    : pick < 0.72 ? mix(boards, bed, in_)
    : pick < 0.86 ? mix(slabs, earth, in_)
    : mix(slabs, bush, band(back, 0.0, line + 3.0, px));
  float ragged = 0.35 + 1.5 * cityNoise(at * 0.6 + 11.0) * step(0.25, fract(pick * 7.0));
  float edge = min(side, back);
  yard = mix(yard, bed, band(edge, -1.0, ragged, max(px, 0.12)) * (pick < 0.56 && pick > 0.4 ? 0.0 : 1.0));
  if (fract(pick * 13.0) < 0.3) {
    vec2 s = vec2(fract(pick * 29.0) < 0.5 ? q.x : LOT - q.x, back);
    float shade = box(s, vec2(0.3), vec2(3.2, 3.0), vec2(px));
    float roof = box(s, vec2(0.3), vec2(2.8, 2.5), vec2(px));
    yard = mix(yard * (1.0 - 0.55 * shade), mix(vec3(0.24, 0.235, 0.24), vec3(0.36, 0.25, 0.19), other) * (1.0 - 0.2 * near * stripes(s.y, 0.4, 0.05, px)), roof);
  }
  yard *= 1.0 - 0.45 * band(edge, -1.0, 0.45, max(px, 0.1));
  yard = mix(yard, vec3(0.37, 0.29, 0.215), band(edge, -1.0, 0.07, px));
  colour = mix(yard, vec3(0.235, 0.245, 0.165), smoothstep(3.0, 9.0, px));
}

vec3 sfFence(vec2 on, vec2 w) {
  float whose = floor(on.x / 3.4);
  float pick = cityHash(vec2(whose, 7.0));
  vec3 wood = pick < 0.45 ? vec3(0.33, 0.215, 0.135) : pick < 0.8 ? vec3(0.30, 0.27, 0.24) : vec3(0.43, 0.40, 0.35);
  float board = floor(on.x / 0.145);
  float close = 1.0 - smoothstep(0.03, 0.12, w.x);
  wood *= 1.0 + 0.22 * close * (cityHash(vec2(board, 3.0)) - 0.5);
  wood *= 1.0 - 0.5 * stripes(on.x, 0.145, 0.014, w.x);
  wood *= 0.72 + 0.28 * smoothstep(0.0, 0.7, on.y);
  return mix(wood, wood * 1.25, band(on.y, 1.7, 2.0, w.y));
}

void sfSouth(inout vec3 colour, vec2 at, float px) {
  float on = sfMeadow(at);
  if (on <= 0.0) return;
  vec3 turf = vec3(0.14, 0.31, 0.15);
  cityTurf(turf, at, px);
  colour = mix(colour, turf, on);
}

float sfWithin(float off, float reach, float px) {
  return 1.0 - smoothstep(-px, px, abs(off) - reach);
}

void sfMission(inout vec3 colour, vec2 at, float px) {
  vec2 d = at - vec2(-217.0, 1867.0);
  vec2 p = mat2(0.99701, 0.07727, -0.07727, 0.99701) * d;
  if (p.x < -625.0 || p.x > 215.0 || p.y < -690.0 || p.y > 14.0) return;
  float walk = max(
    max(sfWithin(p.x + 597.0, 10.0, px), sfWithin(p.x + 396.5, 15.0, px)),
    max(sfWithin(p.x + 195.0, 11.0, px), max(sfWithin(p.x, 11.9, px), sfWithin(p.x - 196.0, 13.0, px))));
  walk = max(walk, max(
    max(sfWithin(p.y + 134.0, 9.0, px), sfWithin(p.y + 313.5, 10.5, px)),
    max(sfWithin(p.y + 496.0, 9.5, px), sfWithin(p.y + 675.0, 9.5, px))));
  float median = sfWithin(p.x + 396.5, 2.1, px);
  walk *= 1.0 - median;
  if (walk <= 0.0 && median <= 0.0) return;
  colour = mix(colour, cityConcrete(vec3(0.36, 0.315, 0.3), p, at, vec2(px), 1.5, px), walk);
  float last = smoothstep(-60.0 - px, -60.0 + px, p.y);
  if (last <= 0.0) return;
  float road = max(
    max(sfWithin(p.x + 599.0, 5.6, px), sfWithin(p.x + 195.0, 7.0, px)),
    max(sfWithin(p.x, 7.4, px), sfWithin(p.x + 396.5, 10.6, px)));
  if (road <= 0.0) return;
  vec3 tar = cityAsphalt(at, px);
  float line = max(band(abs(p.x), 0.07, 0.18, px), band(abs(p.x + 195.0), 0.07, 0.18, px));
  line = max(line, band(abs(p.x + 599.0), 0.07, 0.18, px));
  tar = mix(tar, CITY_YELLOW, 0.85 * line);
  if (median > 0.0) {
    vec3 turf = vec3(0.14, 0.31, 0.15);
    cityTurf(turf, at, px);
    tar = mix(tar, turf, median);
  }
  colour = mix(colour, tar, road * last);
}

float sfRound(vec2 p, vec2 half_, float wide, float px) {
  vec2 w = vec2(px);
  return box(p, -half_ - wide, half_ + wide, w) - box(p, -half_, half_, w);
}

float sfRing(vec2 p, float r, float wide, float px) {
  return band(abs(length(p) - r), 0.0, wide, px);
}

vec3 sfTennis(vec2 p, vec2 size, vec2 at, float px) {
  if (size.x > 44.0 && size.y > 26.0) {
    float each = size.x / floor(size.x / 16.0);
    p = vec2(p.y, mod(p.x + 0.5 * size.x, each) - 0.5 * each);
  } else if (size.y > 28.0) {
    float each = size.y / floor(size.y / 16.0);
    p.y = mod(p.y + 0.5 * size.y, each) - 0.5 * each;
  }
  vec2 w = vec2(px);
  vec3 c = mix(vec3(0.07, 0.17, 0.1), vec3(0.06, 0.13, 0.25), box(p, vec2(-11.89, -5.49), vec2(11.89, 5.49), w));
  float line = sfRound(p, vec2(11.86, 5.46), 0.06, px);
  line = max(line, sfRound(p, vec2(11.86, 4.1), 0.05, px));
  line = max(line, sfRound(p, vec2(6.4, 4.1), 0.05, px));
  line = max(line, box(p, vec2(-6.4, -0.03), vec2(6.4, 0.03), w));
  c *= 0.86 + 0.24 * cityNoise(at * 0.4);
  c = mix(c, vec3(0.7), line);
  return mix(c, vec3(0.05), 0.8 * box(p, vec2(-0.07, -6.4), vec2(0.07, 6.4), w));
}

vec3 sfHoops(vec2 p, vec2 size, vec2 at, float px) {
  vec2 half_ = min(vec2(14.0, 7.5), 0.5 * size - 0.6);
  vec2 w = vec2(px);
  vec3 c = cityAsphalt(at, px) * 1.7;
  float in_ = box(p, -half_, half_, w);
  c = mix(c, vec3(0.1, 0.17, 0.2) * (0.86 + 0.24 * cityNoise(at * 0.5)), in_);
  vec2 end = vec2(half_.x - abs(p.x), p.y);
  float key = box(end, vec2(0.0, -2.45), vec2(5.8, 2.45), w);
  c = mix(c, vec3(0.36, 0.12, 0.07), key);
  float line = sfRound(p, half_, 0.05, px);
  line = max(line, in_ * band(p.x, -0.03, 0.03, px));
  line = max(line, sfRing(p, 1.8, 0.03, px));
  line = max(line, in_ * sfRing(end - vec2(1.6, 0.0), min(6.7, half_.y - 0.4), 0.03, px));
  line = max(line, sfRound(end - vec2(2.9, 0.0), vec2(2.9, 2.45), 0.05, px));
  return mix(c, vec3(0.68), line);
}

vec3 sfDiamond(vec2 p, vec3 turf, vec2 at, float px) {
  vec2 q = p - 5.0;
  vec3 clay = vec3(0.34, 0.19, 0.105) * (0.84 + 0.3 * cityNoise(at * 0.7));
  float reach = length(q - vec2(13.0));
  float skin = band(reach, -1.0, 29.0, px) * step(-3.0, min(q.x, q.y));
  float lawn = box(q, vec2(2.0), vec2(25.0), vec2(px)) * (1.0 - band(length(q - 13.7), -1.0, 2.7, px));
  vec3 c = mix(turf, clay, max(skin * (1.0 - lawn), band(length(q), -1.0, 4.0, px)));
  float line = max(band(q.x, -0.05, 0.05, px) * step(0.0, q.y), band(q.y, -0.05, 0.05, px) * step(0.0, q.x));
  vec2 base = abs(q - 27.4 * floor(q / 27.4 + 0.5));
  float bag = box(base, vec2(-1.0), vec2(0.2), vec2(px)) * step(max(q.x, q.y), 30.0);
  return mix(c, vec3(0.72), max(line, bag));
}

vec3 sfField(vec2 p, vec2 size, vec3 turf, float px) {
  vec2 half_ = 0.5 * size - vec2(2.5, 2.0);
  vec2 w = vec2(px);
  float line = sfRound(p, half_, 0.06, px);
  float in_ = box(p, -half_, half_, w);
  line = max(line, in_ * band(p.x, -0.06, 0.06, px));
  float small = min(1.0, half_.y / 32.0);
  line = max(line, in_ * sfRing(p, 9.15 * small, 0.06, px));
  vec2 end = vec2(half_.x - abs(p.x), p.y);
  line = max(line, sfRound(end - vec2(8.25 * small, 0.0), vec2(8.25, 20.15) * small, 0.06, px) * in_);
  line = max(line, sfRound(end - vec2(2.75 * small, 0.0), vec2(2.75, 9.15) * small, 0.06, px) * in_);
  return mix(turf, vec3(0.7), line);
}

float sfBits(vec2 at, float each, float share, float px) {
  vec2 cell = floor(at / each);
  float bit = cityHash(cell + 11.0);
  vec2 q = at - (cell + 0.3 + 0.4 * vec2(fract(bit * 131.0), fract(bit * 257.0))) * each;
  float wide = each * (0.05 + 0.13 * fract(bit * 17.0));
  return step(bit, share) * (1.0 - smoothstep(wide - px, wide + px, length(q * vec2(1.0, 1.35))));
}

void sfSand(inout vec3 colour, vec2 at, float near, float px) {
  float broad = cityNoise(at * 0.09);
  float some = cityNoise(at * 0.61 + 7.0);
  colour *= 0.84 + 0.26 * broad + 0.1 * (some - 0.5) + 0.14 * near * (cityNoise(at * 6.0) - 0.5);
  float blown = smoothstep(0.42, 0.62, cityNoise(at * 0.14 + 31.0));
  float fine = 1.0 - smoothstep(0.02, 0.09, px);
  float wave = sin(at.x * 17.0 + at.y * 5.0 + 4.5 * some + 2.5 * cityNoise(at * 1.7));
  colour *= 1.0 + 0.085 * fine * blown * wave;
  vec2 cell = floor(at / 0.46);
  float foot = cityHash(cell + 41.0);
  vec2 q = (at - (cell + 0.5) * 0.46) * mat2(0.6, 0.8, -0.8, 0.6) * vec2(1.0, 1.9);
  float hollow = step(foot, 0.5) * (1.0 - blown) * (1.0 - smoothstep(0.05, 0.17, length(q)));
  colour *= 1.0 - fine * hollow * (0.16 + 1.1 * q.x);
  colour *= 1.0 + 0.22 * fine * (cityNoise(at * 37.0) - 0.5);
  float strand = cityNoise(mat2(0.8, 0.6, -0.6, 0.8) * at * vec2(15.0, 2.4) + 3.0 * some);
  float kelp = smoothstep(0.78, 0.9, cityNoise(at * 0.53 + 53.0)) * smoothstep(0.66, 0.74, strand + 0.16 * (cityNoise(at * 31.0) - 0.5));
  colour = mix(colour, vec3(0.13, 0.1, 0.045), 0.75 * near * kelp);
  colour = mix(colour, vec3(0.66, 0.61, 0.52), 0.7 * fine * sfBits(at, 0.31, 0.07, px));
}

void sfGround(inout vec3 colour, vec2 at, float px) {
  float kind = vSurfaceB.x;
  float near = 1.0 - smoothstep(0.03, 0.25, px);
  float packed_ = floor(-vSurfaceA.y * 100.0 + 0.5);
  vec2 size = vec2(floor(packed_ / 256.0), mod(packed_, 256.0)) * 0.5;
  vec2 p = vec2(vSurfaceA.x, vSurfaceA.z) - ${FRAME_SPARE_M.toFixed(1)};
  vec2 slab = mat2(0.997, -0.078, 0.078, 0.997) * at;
  if (kind < 20.5) {
    cityTurf(colour, at, px);
  } else if (kind < 21.5) {
    cityTurf(colour, at, px);
    float litter = smoothstep(0.42, 0.7, cityNoise(at * 0.27 + 3.0) + 0.3 * near * (cityNoise(at * 3.1) - 0.5));
    colour = mix(colour, vec3(0.17, 0.12, 0.07) * (0.8 + 0.4 * cityNoise(at * 5.0)), 0.7 * litter);
  } else if (kind < 22.5) {
    vec3 stone = cityConcrete(colour, slab, at, vec2(px), 1.2, px);
    float brick = max(stripes(slab.x, 9.6, 1.2, px), stripes(slab.y, 9.6, 1.2, px));
    vec3 clay = vec3(0.32, 0.17, 0.12) * (0.85 + 0.3 * cityNoise(at * 2.0));
    clay *= 1.0 - 0.25 * near * max(stripes(slab.x, 0.2, 0.02, px), stripes(slab.y, 0.1, 0.02, px));
    colour = packed_ > 0.5 ? stone : mix(stone, clay, 0.75 * brick);
  } else if (kind < 23.5) {
    colour = cityAsphalt(at, px) * 1.12;
    if (packed_ > 0.5 && size.y > 8.0) {
      float module_ = size.y < 15.0 ? size.y : size.y / floor(size.y / 15.0);
      float q = mod(p.y, module_);
      float deep = min(q, size.y < 15.0 ? 99.0 : module_ - q);
      float bay = band(deep, 0.25, 5.0, px);
      float ends = band(p.x, 1.5, size.x - 1.5, px);
      float line = max(bay * stripes(p.x, 2.6, 0.1, px), band(deep, 0.1, 0.22, px)) * ends;
      colour = mix(colour, CITY_PAINT, 0.8 * line);
    }
  } else if (kind < 24.5) {
    float sport = floor(vSurfaceB.y * 255.0 + 0.5);
    vec3 turf = colour;
    cityTurf(turf, at, px);
    turf *= 0.94 + 0.14 * stripes(p.x, 11.0, 5.5, px);
    if (packed_ < 0.5) {
      colour = turf;
    } else if (sport < 1.5) {
      colour = sfTennis(p - 0.5 * size, size, at, px);
    } else if (sport < 2.5) {
      colour = sfHoops(p - 0.5 * size, size, at, px);
    } else if (sport < 3.5) {
      colour = sfDiamond(p, turf, at, px);
    } else {
      colour = sfField(p - 0.5 * size, size, turf, px);
    }
  } else if (kind < 25.5) {
    float plank = floor(slab.y / 0.28);
    colour *= 0.84 + 0.3 * cityNoise(at * 0.12);
    colour *= 1.0 + 0.3 * near * (cityHash(vec2(plank, floor(slab.x / 6.0))) - 0.5);
    colour *= 1.0 - 0.4 * max(near * stripes(slab.y, 0.28, 0.025, px), 0.4 * stripes(slab.x, 6.0, 0.06, px));
  } else if (kind < 26.5) {
    sfSand(colour, at, near, px);
  } else if (kind < 27.5) {
    float pool = cityNoise(at * 0.11 + 5.0);
    colour = mix(colour, vec3(0.1, 0.22, 0.27), smoothstep(-px, px, (pool - 0.5) * 9.0));
    colour *= 0.94 + 0.2 * near * (cityHash(floor(at * 40.0)) - 0.5);
  } else if (kind < 28.5) {
    float wet = cityNoise(at * 0.17);
    colour *= 0.74 + 0.46 * wet + 0.3 * near * (cityNoise(at * 7.0) - 0.5);
    float tracks = stripes(slab.y + 3.0 * cityNoise(at * 0.05), 7.0, 0.5, px);
    colour *= 1.0 - 0.2 * tracks * smoothstep(0.4, 0.6, wet);
    float dry = smoothstep(0.5, 0.66, cityNoise(at * 0.33 + 21.0) + 0.3 * near * (cityNoise(at * 2.7) - 0.5));
    colour = mix(colour, vec3(0.31, 0.28, 0.13) * (0.7 + 0.6 * mix(0.5, cityNoise(at * vec2(23.0, 13.0)), near)), 0.5 * dry);
    colour = mix(colour, vec3(0.4, 0.37, 0.31), near * 0.8 * sfBits(at, 0.34, 0.3, px));
  } else {
    colour = SF_WATER * (0.9 + 0.25 * cityNoise(at * 0.2));
  }
}
`;
