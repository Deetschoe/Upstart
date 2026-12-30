/**
 * Tar, concrete, and everything painted on them, as GLSL that both cities draw their ground with.
 *
 * It is a page of functions and not a material: `city-shader.ts` puts it after its own helpers
 * (`band`, `box`, `stripes`, `cityHash`, `cityNoise`), and the two materials each work out how far
 * a fragment is from the middle of its street and from the next junction in their own way.
 *
 * Two rules hold throughout. Widths are handed in, because a derivative taken inside a branch is
 * undefined, and `cityVein` only takes one because where it could go wrong its crack has already
 * faded out; and whatever is smaller than a pixel is faded out by `px`, the size of a pixel on
 * the ground in metres, before it can crawl.
 */
export const STREET_GLSL = /* glsl */ `
const vec3 CITY_TAR = vec3(0.125, 0.12, 0.155);
const vec3 CITY_PAINT = vec3(0.66, 0.65, 0.61);
const vec3 CITY_YELLOW = vec3(0.66, 0.4, 0.05);
const vec3 CITY_KERB = vec3(0.5, 0.485, 0.45);
// How far from a junction a kerb starts to turn into the next street. CORNER_M in sf-streets.ts.
const float CITY_CORNER_M = 2.6;

// A crack along a contour of noise, 'half_' metres to either side. Dividing by how steep the noise
// is there keeps its width: on the flat a contour spreads into a puddle.
float cityVein(float n, float half_, float px) {
  float steep = clamp(fwidth(n) / (px * 1.4), 0.3, 6.0);
  return band(abs(n) / steep, 0.0, half_, px);
}

vec3 cityAsphalt(vec2 at, float px) {
  float mid = 1.0 - smoothstep(0.12, 0.7, px);
  float near = 1.0 - smoothstep(0.02, 0.11, px);
  float tone = 0.88 + 0.26 * cityNoise(at * 0.085);
  vec3 c = CITY_TAR;
  if (mid > 0.0) {
    float broad = cityNoise(at * 0.62 + 4.7);
    tone += (broad - 0.5) * 0.16 * mid;
    // Trenches dug for a pipe and filled again: fresher tar, sealed round the edge.
    vec2 cell = floor(at / 9.0);
    float pick = cityHash(cell + 3.1);
    if (pick < 0.34) {
      vec2 p = at - (cell + 0.5) * 9.0;
      vec2 half_ = vec2(0.6 + 2.6 * fract(pick * 41.0), 0.5 + 2.2 * fract(pick * 97.0));
      float in_ = box(p, -half_, half_, vec2(px));
      float seal = in_ - box(p, 0.07 - half_, half_ - 0.07, vec2(px));
      tone *= 1.0 + mid * in_ * (pick < 0.2 ? -0.2 : 0.17) - 0.3 * seal * mid;
    }
    // Oil, where cars stand and drip.
    vec2 spot = floor(at / 3.7);
    float drip = cityHash(spot + 11.0);
    if (drip < 0.3) {
      vec2 p = at - (spot + 0.5) * 3.7 - (vec2(fract(drip * 57.0), fract(drip * 91.0)) - 0.5) * 2.2;
      float r = 0.18 + 1.1 * fract(drip * 23.0) * fract(drip * 71.0);
      tone *= 1.0 - 0.34 * mid * (1.0 - smoothstep(r * 0.35, r, length(p) + (broad - 0.5) * 0.4));
    }
  }
  if (near > 0.0) {
    // Cracks follow the contours of a noise, and only where another says the road is old. Some have
    // been run over with a bead of hot tar, which is wider and blacker.
    // Both ask first whether they are here at all, which over most of the tar they are not.
    float old = smoothstep(0.48, 0.66, cityNoise(at * 0.13 + 31.0));
    float crack = 0.0;
    if (old > 0.0) {
      float n = cityNoise(at * 0.7) + 0.14 * cityNoise(at * 2.9) + 0.07 * cityNoise(at * 8.0) + 0.06;
      crack = cityVein(n - 0.62, 0.011, px) * old;
    }
    float reach = at.y * 0.96 + at.x * 0.28;
    float seam = floor(reach / 11.0);
    float bead = smoothstep(0.42, 0.55, cityNoise(vec2(at.x * 0.17, seam * 3.0 + 40.0)));
    if (bead > 0.0) {
      float wander = 2.6 * (cityNoise(vec2(at.x * 0.45, seam * 7.0)) - 0.5) + 0.5 * cityNoise(vec2(at.x * 1.9, seam));
      bead *= band(abs(reach - (seam + 0.5) * 11.0 + wander), 0.0, 0.035, px * 1.2);
    }
    tone *= 1.0 - near * min(0.75, 0.5 * crack + 0.55 * bead);
    float grain = cityNoise(at * 11.0) - 0.5;
    tone *= 1.0 + 0.24 * grain * (1.0 - smoothstep(0.015, 0.05, px));
  }
  return c * tone;
}

// Slabs, their joints, and what the years leave on them. p.x runs along the kerb.
vec3 cityConcrete(vec3 colour, vec2 p, vec2 at, vec2 w, float slab, float px) {
  float mid = 1.0 - smoothstep(0.15, 0.8, px);
  float near = 1.0 - smoothstep(0.015, 0.07, px);
  colour *= 0.86 + 0.28 * cityNoise(at * 0.16);
  float joints = max(stripes(p.x, slab, 0.03, w.x), stripes(p.y, slab, 0.03, w.y));
  vec2 tile = floor(p / slab + 0.5);
  float pick = cityHash(tile + 5.0);
  // One in a dozen has been poured again, and one in a dozen should be.
  float tone = 1.0 + (pick - 0.5) * 0.09 + (pick > 0.92 ? 0.1 : 0.0) - (pick < 0.08 ? 0.12 : 0.0);
  // Gone well before the joints are: seen flat and far off, single slabs only look like dirt.
  colour *= mix(1.0, tone, 1.0 - smoothstep(0.04, 0.22, px));
  if (mid > 0.0) {
    float damp = cityNoise(at * 0.9 + 9.0);
    colour *= 1.0 - 0.22 * mid * smoothstep(0.6, 0.95, damp);
  }
  if (near > 0.0) {
    colour *= 1.0 + 0.16 * near * (cityNoise(at * 8.0) - 0.5);
    float crack = cityVein(cityNoise(at * 0.9 + 3.0) + 0.12 * cityNoise(at * 4.0) + 0.06 * cityNoise(at * 11.0) - 0.56, 0.008, px);
    colour *= 1.0 - 0.45 * near * crack * step(0.72, fract(pick * 17.0));
    // Gum, trodden flat and black.
    vec2 cell = floor(at / 0.42);
    float gum = cityHash(cell + 1.7);
    if (gum < 0.3) {
      vec2 q = at - (cell + 0.5 + (vec2(fract(gum * 37.0), fract(gum * 83.0)) - 0.5) * 0.7) * 0.42;
      float r = 0.014 + 0.018 * fract(gum * 19.0);
      colour *= 1.0 - 0.45 * near * (1.0 - smoothstep(r - px * 0.5, r + px * 0.5, length(q)));
    }
  }
  return colour * (1.0 - 0.34 * joints);
}

// A lid in the pavement for the water or the light, a hand across.
void cityCover(inout vec3 colour, vec2 p, vec2 w) {
  vec2 cell = floor(p / vec2(13.0, 40.0));
  float pick = cityHash(cell + 23.0);
  vec2 q = p - (cell + vec2(0.2 + 0.6 * pick, 0.0)) * vec2(13.0, 40.0) - vec2(0.0, 0.75);
  if (pick > 0.6 || abs(q.x) > 0.6 || abs(q.y) > 0.5) return;
  vec2 half_ = pick < 0.3 ? vec2(0.32, 0.2) : vec2(0.45, 0.3);
  colour = mix(colour, vec3(0.13), box(q, -half_ - 0.03, half_ + 0.03, w));
  vec3 lid = pick < 0.3 ? vec3(0.42, 0.41, 0.38) : vec3(0.2, 0.195, 0.19) * (1.0 - 0.3 * stripes(q.x + q.y, 0.07, 0.02, w.x + w.y));
  colour = mix(colour, lid, box(q, -half_, half_, w));
}

// What the city paints a kerb: red for keep clear, yellow and white for loading, green, blue.
vec3 cityKerbPaint(vec3 stone, float along, float side, float mouth, float w) {
  float cell = floor(along / 8.0);
  float pick = cityHash(vec2(cell, side * 3.0 + 7.0));
  vec3 paint = pick < 0.08 || (mouth < 7.5 && fract(side * 5.3 + 0.2) < 0.7) ? vec3(0.55, 0.05, 0.035)
    : pick < 0.14 ? vec3(0.66, 0.44, 0.04) : pick < 0.18 ? vec3(0.72)
    : pick < 0.21 ? vec3(0.06, 0.32, 0.14) : pick < 0.25 ? vec3(0.04, 0.16, 0.46) : stone;
  float on = mouth < 7.5 ? 1.0 : band(along - cell * 8.0, 0.25, 7.75, w);
  return mix(stone, paint, 0.85 * on * (0.75 + 0.25 * cityHash(vec2(floor(along * 3.0), 4.0))));
}

float cityLetters(vec2 p, vec2 w) {
  // STOP, stretched to be read from a driver's seat. Origin at the bottom left; 2 m wide, 2.1 high.
  float ink = 0.0;
  const float t = 0.085;
  float slot = clamp(floor(p.x / 0.52), 0.0, 3.0);
  vec2 q = vec2(p.x - slot * 0.52, p.y);
  float cap = box(q, vec2(0.0, 1.9), vec2(0.4, 2.1), w);
  float foot = box(q, vec2(0.0), vec2(0.4, 0.2), w);
  float waist = box(q, vec2(0.0, 0.95), vec2(0.4, 1.15), w);
  float left = box(q, vec2(0.0), vec2(t, 2.1), w);
  float right = box(q, vec2(0.4 - t, 0.0), vec2(0.4, 2.1), w);
  float over = band(q.y, 0.95, 3.0, w.y);
  if (slot < 0.5) ink = max(max(cap, foot), max(waist, max(left * over, right * band(q.y, -1.0, 1.15, w.y))));
  else if (slot < 1.5) ink = max(cap, box(q, vec2(0.2 - t * 0.5, 0.0), vec2(0.2 + t * 0.5, 2.1), w));
  else if (slot < 2.5) ink = max(max(cap, foot), max(left, right));
  else ink = max(max(cap, waist), max(left, right * over));
  return ink;
}

// An arrow 2.4 m long. 'turn' is 0 for ahead, or the side it bends to.
float cityArrow(vec2 p, float turn, vec2 w) {
  float head = max(w.x, w.y);
  if (turn == 0.0) {
    float stem = box(p, vec2(-0.07, 0.0), vec2(0.07, 1.5), w);
    return max(stem, band(abs(p.x), -1.0, (2.4 - p.y) * 0.33, head) * band(p.y, 1.45, 2.4, w.y));
  }
  p.x *= turn;
  float stem = box(p, vec2(-0.07, 0.0), vec2(0.07, 1.6), w);
  float arm = box(p, vec2(-0.07, 1.5), vec2(0.4, 1.75), w);
  return max(max(stem, arm),
    band(abs(p.y - 1.62), -1.0, (0.95 - p.x) * 0.8, head) * band(p.x, 0.38, 0.95, w.x));
}

/*
 * One carriageway. 'across' is from its middle, 'half_' to the kerb, 'mouth' how far it is still to
 * the junction (below 0 inside it), and 'ahead' is 'across' with the lane that is driving towards
 * that junction on its positive side. 'kerb' is 0 where the kerb has turned away, and 'beside' is
 * what the traffic leaves free at the side: more than a row of parked cars, and somebody else paints it.
 */
void cityCarriageway(
  inout vec3 colour, float across, float along, float half_, float mouth, float ahead,
  float kerb, float divided, float beside, vec2 w, vec2 at, float px
) {
  colour = cityAsphalt(at, px);
  float edge = half_ - abs(across);
  float side = across > 0.0 ? 1.0 : 0.0;
  float open = band(mouth, 0.0, 1e4, w.y);
  float worn = 0.62 + 0.38 * cityNoise(at * 4.0) * (1.0 - smoothstep(0.1, 0.5, px)) + 0.19 * smoothstep(0.1, 0.5, px);
  // Tyres polish two tracks a lane, and what they do not sweep gathers along the kerb.
  float lane = half_ > 4.2 ? (half_ - beside) * 0.5 : half_ * 0.45;
  float track = abs(abs(abs(across) - lane) - 0.72);
  colour *= 1.0 + open * (0.13 * (1.0 - smoothstep(0.1, 0.5, track)) - 0.12 * (1.0 - smoothstep(0.2, 1.6, edge)));

  // Manholes: an iron lid on a collar of newer tar, somewhere down the lane.
  float spaced = 27.0;
  float hole = floor(along / spaced);
  float pick = cityHash(vec2(hole, floor(half_ * 100.0)));
  vec2 m = vec2(across - (pick - 0.5) * half_ * 0.9, along - (hole + 0.2 + 0.6 * fract(pick * 13.0)) * spaced);
  float r = length(m);
  if (r < 0.7 && mouth > 5.0) {
    float hw = max(w.x, w.y);
    colour *= 1.0 - 0.35 * band(r, 0.0, 0.52, hw);
    float grid = max(stripes(m.x, 0.11, 0.03, w.x), stripes(m.y, 0.11, 0.03, w.y));
    colour = mix(colour, mix(vec3(0.15, 0.135, 0.125), vec3(0.07), grid), band(r, 0.0, 0.36, hw));
    colour = mix(colour, vec3(0.05), band(r, 0.33, 0.37, hw));
  }

  float paint = 0.0;
  if (mouth > 0.0 && mouth < 16.0) {
    // The crossing: ladder bars on some streets, two plain lines on the rest.
    float style = fract(floor(half_ * 100.0) * 0.377);
    float bars = style < 0.6
      ? stripes(across, 1.2, 0.6, w.x) * band(mouth, 0.7, 3.3, w.y)
      : band(mouth, 0.6, 0.9, w.y) + band(mouth, 3.1, 3.4, w.y);
    paint = bars * band(edge, 0.55, 1e3, w.x);
    float drives = divided > 0.5 ? 1.0 : band(ahead, 0.12, 1e3, w.x);
    paint = max(paint, band(mouth, 4.3, 4.65, w.y) * drives * band(edge, 0.55, 1e3, w.x));
    vec2 p = vec2(ahead - (divided > 0.5 ? 0.0 : lane), 8.0 - mouth);
    if (half_ < 5.2) {
      if (p.y > -0.3 && p.y < 2.6 && abs(p.x) < 1.3) paint = max(paint, cityLetters(p + vec2(0.98, 0.0), w));
    } else if (p.y > -4.3 && p.y < -0.9 && abs(p.x) < 1.3) {
      float turn = style < 0.33 ? 1.0 : style < 0.66 ? -1.0 : 0.0;
      paint = max(paint, cityArrow(p + vec2(0.0, 4.0), turn, w));
    }
  }
  float clear_ = band(mouth, 4.65, 1e4, w.y);
  if (half_ > 4.2) {
    // Bays for parking: a tee at the corner of each.
    float tee = half_ - 2.25;
    paint = max(paint, max(
      stripes(along, 6.2, 0.1, w.y) * band(abs(across), tee, tee + 0.5, w.x),
      stripes(along, 6.2, 0.7, w.y) * band(abs(across), tee - 0.05, tee + 0.05, w.x)
    ) * band(mouth, 9.0, 1e4, w.y) * 0.8 * step(beside, 3.0));
    if (divided > 0.5) {
      paint = max(paint, clear_ * stripes(along, 12.0, 3.0, w.y) * band(across, -0.06, 0.06, w.x));
    } else {
      float lines = band(abs(across), 0.07, 0.18, w.x);
      colour = mix(colour, CITY_YELLOW, 0.9 * worn * clear_ * lines);
    }
  }
  colour = mix(colour, CITY_PAINT, 0.92 * worn * paint);

  if (kerb > 0.0) {
    // Out from the kerb: the stone, the shade under its lip, and the concrete gutter.
    vec3 pan = vec3(0.27, 0.262, 0.245) * (0.8 + 0.4 * cityNoise(vec2(along * 0.7, across)));
    pan *= 1.0 - 0.3 * stripes(along, 3.0, 0.04, w.y);
    // A drain by the crossing, where the water would otherwise cross with you.
    float grate = box(vec2(edge, mouth), vec2(0.2, 5.0), vec2(0.6, 6.0), w);
    pan = mix(pan, vec3(0.1) * (1.0 - 0.8 * stripes(along, 0.1, 0.05, w.y)), grate);
    vec3 stone = cityKerbPaint(CITY_KERB, along, side + half_, mouth, w.y);
    colour = mix(colour, pan, 0.8 * kerb * band(edge, 0.18, 0.62, w.x));
    colour = mix(colour, stone * 0.34, kerb * band(edge, 0.15, 0.25, w.x));
    colour = mix(colour, stone, kerb * band(edge, -1.0, 0.16, w.x));
  }
}
`;
