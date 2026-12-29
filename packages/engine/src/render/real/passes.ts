/**
 * What the realistic look does to the finished world, and in what size.
 *
 * | Step      | Size    | What it knows                                                  |
 * | --------- | ------- | -------------------------------------------------------------- |
 * | distances | half    | how far away everything is, for the steps after it               |
 * | corners   | half    | how much of the sky something close by hides                    |
 * | air       | quarter | mist, sun shafts, the cones under lamps, headlight beams       |
 * | mirror    | third   | what a wet road reflects, looked for in the picture itself     |
 * | glow      | quarter | what a lens spreads round a bright spot, and two sizes under it |
 * | meter     | a pixel | how bright the picture is, and so how far the lens is open      |
 * | print     | full    | puts them together, and develops the lot like a film           |
 *
 * All of them jitter by the same sixteen steps in every square of four by four pixels, and are
 * smoothed by exactly that square afterwards. So there is no grain that crawls from frame to
 * frame, which is what gives such effects away, and nothing has to remember the frame before.
 */

import { SLOW_GLSL } from '../slow-look.js';
import { DISTANCE_GLSL, FOUND_GLSL, LIGHT_GLSL, PLACE_GLSL, SHADE_GLSL, SKY_GLSL } from './glsl.js';

const AIR_STEPS = 12;
const MIRROR_STEPS = 18;

/** In metres. A distance that nothing stands at stays the far end of the lens. */
export const DISTANCES = /* glsl */ `${PLACE_GLSL}
uniform highp sampler2D depth;
void main() {
  ivec2 last = textureSize(depth, 0) - 1;
  float d = texelFetch(depth, min(ivec2(gl_FragCoord.xy) * 2 + 1, last), 0).r;
  gl_FragColor = vec4(metres(d), 0.0, 0.0, 1.0);
}`;

/** R is what is left of the light from the sky, G how far away the pixel is, for the smoothing. */
export const CORNERS = /* glsl */ `${PLACE_GLSL}${DISTANCE_GLSL}${FOUND_GLSL}
uniform vec2 texel;
void main() {
  vec3 p = placeOf(vUv);
  float here = -p.z;
  if (here > 180.0) {
    gl_FragColor = vec4(1.0, here, 0.0, 1.0);
    return;
  }
  // Of the two neighbours the nearer in depth, or every edge would have a normal of its own.
  vec3 l = placeOf(vUv - vec2(texel.x, 0.0)) - p;
  vec3 r = placeOf(vUv + vec2(texel.x, 0.0)) - p;
  vec3 b = placeOf(vUv - vec2(0.0, texel.y)) - p;
  vec3 t = placeOf(vUv + vec2(0.0, texel.y)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? -l : r, abs(b.z) < abs(t.z) ? -b : t));
  float turn = sixteenth(gl_FragCoord.xy) * 6.2831;
  vec2 way = vec2(cos(turn), sin(turn));
  vec2 reach = min(1.7 / (here * lens.zw * 2.0), vec2(0.13));
  float hidden = 0.0;
  for (int i = 0; i < 8; i++) {
    float far = (float(i) + 0.6) / 8.0;
    // The golden angle, so that eight taps are eight directions.
    way = mat2(-0.7374, 0.6755, -0.6755, -0.7374) * way;
    vec2 on = vUv + way * far * far * reach;
    // Past the edge there is no depth to read, and the last row over again would look like a wall.
    if (min(on.x, on.y) < 0.0 || max(on.x, on.y) > 1.0) continue;
    vec3 v = placeOf(on) - p;
    float d2 = dot(v, v);
    float up = max(dot(v, n) - 0.012 - 0.0015 * here, 0.0);
    hidden += up / (d2 + 0.09) * (1.0 - smoothstep(1.6, 5.0, d2)) * (0.4 + far);
  }
  gl_FragColor = vec4(exp(-hidden * 0.5), here, 0.0, 1.0);
}`;

/** One way at a time, over the four pixels that share the jitter, and never across an edge. */
export const SMOOTH = /* glsl */ `
varying vec2 vUv;
uniform sampler2D source;
uniform vec2 along;
void main() {
  vec4 mid = texture2D(source, vUv);
  vec4 sum = mid * 1.0;
  float all = 1.0;
#define TAP(o, w) { vec4 s = texture2D(source, vUv + along * o); float k = w * max(0.0, 1.0 - abs(s.g - mid.g) / (0.04 * mid.g + 0.1)); sum += s * k; all += k; }
  TAP(-1.0, 1.0)
  TAP(1.0, 1.0)
  TAP(-2.0, 0.5)
  TAP(2.0, 0.5)
  gl_FragColor = vec4(sum.r / all, mid.g, 0.0, 1.0);
}`;

export const AIR = /* glsl */ `${PLACE_GLSL}${SKY_GLSL}${SHADE_GLSL}${LIGHT_GLSL}${DISTANCE_GLSL}
uniform float mist;
uniform vec3 realAbove;
void main() {
  vec3 ray = toWorld * sight(vUv);
  float stretch = length(ray);
  vec3 to = ray / stretch;
  float ahead_ = distanceAt(vUv);
  bool isSky = ahead_ > lens.y * 0.999;
  // The far shore is folded into the last of the depth and has the air of its distance painted on.
  float shore = smoothstep(lens.y * 0.8, lens.y * 0.95, ahead_);
  float far = isSky ? 9000.0 : ahead_ * stretch;
  // The Bay goes on to the horizon there, and a look down on it ends at the water.
  if (to.y < 0.0) far = mix(far, min(9000.0, max(eye.y, 1.0) / -to.y), shore);
  // As much of it as lies nearer than the lens can draw is the same water as the city's own sheet,
  // which gets the blue air as well: without, that one ended in a line across the sea.
  float painted = shore * smoothstep(lens.y, 2.3 * lens.y, far);
  // By night it is for the lamps, whose map ends sooner.
  float near = min(far, mix(360.0, 150.0, realNight));
  // Mist lies on the ground. In the street that is just under the eye, and from the top of a tower or
  // out of a plane it is far below, or one would look through the bank of a street all the way.
  float roofs = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 beside = eye.xz + vec2(i < 2 ? -45.0 : 45.0, i % 2 == 0 ? -45.0 : 45.0);
    roofs += 0.25 * texture2D(openField, fieldUv(beside)).r;
  }
  float base = mix(eye.y - 2.0, min(eye.y - 2.0, max(roofs, 0.0)), fieldTrust(eye.xz));

  float s = dot(to, realSunward);
  // Mist throws light on, not back: a beam is only seen towards the sun.
  float forward = 0.035 + 0.32 * pow(max(0.5 + 0.5 * s, 0.0), 6.0) + 0.5 * pow(max(s, 0.0), 40.0);
  vec3 sky = realHorizon * 0.9 + realAbove * 0.05 * (1.0 - realNight);

  vec3 light = vec3(0.0);
  float through = 1.0;
  float jitter = sixteenth(gl_FragCoord.xy);
  float from = 0.4;
  float grow = pow(max(near, 1.0) / 0.4, 1.0 / ${AIR_STEPS.toFixed(1)});
  vec2 drift = vec2(1.1, -0.35) * realTimeS;
  for (int i = 0; i < ${String(AIR_STEPS)}; i++) {
    float to_ = from * grow;
    float at_ = mix(from, to_, jitter);
    vec3 at = eye + to * at_;
    float high = at.y - base;
    // Banks of it, drifting in from the ocean and torn along their tops.
    vec4 bank = texture2D(realNoise, (at.xz + drift) * 0.0046 + at.y * 0.004);
    vec4 wisp = texture2D(realNoise, (at.xz + drift * 1.8) * 0.021 - at.y * 0.017);
    float thick = mist * exp(-max(high, 0.0) / (14.0 + 30.0 * bank.r)) * (0.35 + 1.5 * bank.r * (0.4 + wisp.b));
    // Between houses it has only a strip of that sky to be lit by.
    float open = mix(1.0, 1.0 / (1.0 + max(texture2D(openField, fieldUv(at.xz)).r - at.y, 0.0) * 0.022), fieldTrust(at.xz));
    vec3 seen = sky * open * thick + realSun * (thick * forward * sunAt(at, 1.5));
    if (realNight > 0.01) {
      vec4 lamp = streetLight(at.xz);
      float h = at.y - lamp.b;
      float drop = 6.5 - h;
      // Far off a step is longer than a lantern is high, and down a hill its hard upper edge would
      // come out in a stripe for each row of the jitter. So it is as soft as a street climbs.
      float soft = 0.2 + 0.17 * (to_ - from);
      float under = smoothstep(-soft, soft, drop);
      // Back from the pool on the ground to how far from the post this is.
      float wide = 0.28 + max(drop, 0.0) * 0.62;
      // Under two lanterns there is more light than any one of them gives. Taken for a distance that
      // would be less than none, and the light of it more than the picture has numbers for.
      float out2 = -30.0 * log(clamp(lamp.r, 1e-3, 1.0));
      float cone = under * exp(-out2 / (wide * wide)) / (0.5 + 0.22 * (drop * drop + soft * soft));
      float ahead = lamp.g * exp(-pow((h - 0.75) / 0.42, 2.0));
      float damp = (thick * 0.6 + 0.0016) * realNight;
      seen += damp * (REAL_LAMP * (cone * 26.0 + lamp.r * 0.5 * under) + REAL_HEAD * ahead * 6.0);
    }
    float len = to_ - from;
    float left = exp(-thick * len);
    light += seen * through * (thick > 1e-6 ? (1.0 - left) / thick : len);
    through *= left;
    from = to_;
  }
  // Past that the haze is even, and a sum will do.
  float rest = far - near;
  if (rest > 0.0) {
    float y0 = max(eye.y + to.y * near - base, 0.0);
    float fall = 1.0 / 55.0;
    float climb = to.y * fall;
    float thick = mist * 0.45 * exp(-y0 * fall);
    float sum = abs(climb * rest) < 1e-3 ? rest : (1.0 - exp(-clamp(climb * rest, -8.0, 60.0))) / climb;
    // And over all of it the clear blue air of any distance. It never closes: across the Bay the
    // hills bring a haze of their own.
    float left = exp(-min(thick * max(sum, 0.0) + (1.0 - painted) * rest * 0.00016 / (1.0 + rest * 0.0004), 30.0));
    vec3 there = realHorizon + realGlare(to) * 0.8;
    light += there * (1.0 - left) * through;
    through *= left;
  }
  gl_FragColor = vec4(light, through);
}`;

/** Smooths the air over its jitter. Its own edges are soft, so only the picture's are minded. */
export const AIR_SMOOTH = /* glsl */ `
varying vec2 vUv;
uniform sampler2D source;${DISTANCE_GLSL}
uniform vec2 along;
void main() {
  float here = distanceAt(vUv);
  vec4 sum = texture2D(source, vUv);
  float all = 1.0;
#define TAP(o, w) { float there = distanceAt(vUv + along * o); float k = w * max(0.02, 1.0 - abs(there - here) / (0.1 * here + 0.5)); sum += texture2D(source, vUv + along * o) * k; all += k; }
  TAP(-1.0, 1.0)
  TAP(1.0, 1.0)
  TAP(-2.0, 0.5)
  TAP(2.0, 0.5)
  gl_FragColor = sum / all;
}`;

/** RGB what is mirrored, A how much of a mirror there is and whether anything was found. */
export const MIRROR = /* glsl */ `${PLACE_GLSL}${DISTANCE_GLSL}${FOUND_GLSL}
uniform sampler2D picture;
uniform sampler2D realNoise;
uniform vec2 texel;
uniform float wet;
void main() {
  gl_FragColor = vec4(0.0);
  vec3 p = placeOf(vUv);
  float here = -p.z;
  if (here > 140.0) return;
  vec3 l = placeOf(vUv - vec2(texel.x, 0.0)) - p;
  vec3 r = placeOf(vUv + vec2(texel.x, 0.0)) - p;
  vec3 b = placeOf(vUv - vec2(0.0, texel.y)) - p;
  vec3 t = placeOf(vUv + vec2(0.0, texel.y)) - p;
  vec3 face = toWorld * normalize(cross(abs(l.z) < abs(r.z) ? -l : r, abs(b.z) < abs(t.z) ? -b : t));
  float flat_ = smoothstep(0.93, 0.975, face.y);
  if (flat_ <= 0.0) return;
  // Grass holds its water, and is the only green there is on the ground.
  vec3 own = texture2D(picture, vUv).rgb;
  flat_ *= 1.0 - smoothstep(1.03, 1.16, own.g / max(max(own.r, own.b), 1e-4));
  vec3 at = eye + toWorld * p;
  vec3 broad = texture2D(realNoise, at.xz * 0.021).rgb;
  vec3 fine = texture2D(realNoise, at.xz * 0.43).rgb;
  vec3 grit = texture2D(realNoise, at.xz * 2.3).rgb;
  // Standing water in the hollows is a clean mirror. The rest is wet stones.
  float pool = smoothstep(0.46, 0.62, broad.r * 0.75 + fine.r * 0.25);
  float rough = mix(0.075, 0.012, pool) * (1.0 - smoothstep(20.0, 90.0, here) * 0.6);
  vec2 lean = (vec2(fine.g, fine.b) - 0.5) + 0.8 * (vec2(grit.g, grit.b) - 0.5);
  vec3 n = normalize(face + vec3(lean.x, 0.0, lean.y) * rough);
  vec3 ray = normalize(toWorld * p);
  vec3 back = reflect(ray, n);
  back.y = max(back.y, 0.01);
  float mirror = 0.03 + 0.97 * pow(1.0 - clamp(-dot(ray, n), 0.0, 1.0), 5.0);
  float share = flat_ * wet * mix(0.4, 1.0, pool) * min(mirror * 1.35, 1.0);
  if (share < 0.012) return;

  // Along the ray in ever longer steps, seen from the camera.
  vec3 way = back * toWorld;
  float step_ = 0.16 + here * 0.012;
  float gone = step_ * (0.3 + sixteenth(gl_FragCoord.xy));
  float before = 0.0;
  float found = 0.0;
  vec2 uv = vUv;
  for (int i = 0; i < ${String(MIRROR_STEPS)}; i++) {
    vec3 q = p + way * gone;
    if (q.z > -0.3) break;
    uv = q.xy / (-q.z * lens.zw) * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float there = distanceAt(uv);
    float under = -q.z - there;
    if (under > 0.0 && under < 0.6 + (gone - before) * 1.6 && there < 2000.0) {
      found = 1.0;
      break;
    }
    before = gone;
    step_ *= 1.34;
    gone += step_;
  }
  if (found < 0.5) return;
  float lo = before;
  float hi = gone;
  for (int i = 0; i < 4; i++) {
    float mid = 0.5 * (lo + hi);
    vec3 q = p + way * mid;
    vec2 on = q.xy / (-q.z * lens.zw) * 0.5 + 0.5;
    if (-q.z > distanceAt(on)) { hi = mid; uv = on; } else lo = mid;
  }
  vec2 edge = smoothstep(vec2(0.0), vec2(0.1, 0.08), min(uv, 1.0 - uv));
  vec3 seen = min(texture2D(picture, uv).rgb, vec3(6.0));
  float sure = edge.x * edge.y * share;
  gl_FragColor = vec4(seen * sure, sure);
}`;

/** Wet stones smear a light down the road, and hardly sideways. */
export const SMEAR = /* glsl */ `
varying vec2 vUv;
uniform sampler2D source;
uniform vec2 along;
void main() {
  vec4 sum = texture2D(source, vUv) * 1.4;
  sum += texture2D(source, vUv + along);
  sum += texture2D(source, vUv - along);
  sum += texture2D(source, vUv + along * 2.3) * 0.6;
  sum += texture2D(source, vUv - along * 2.3) * 0.6;
  gl_FragColor = sum / 4.6;
}`;

const FOUR = /* glsl */ `
varying vec2 vUv;
uniform sampler2D source;
uniform vec2 along;
`;

/** The first step down. One very bright pixel must not blink over half the street. */
export const BRIGHT = /* glsl */ `${FOUR}
uniform float realNight;
vec4 tap(vec2 off) {
  vec3 c = min(texture2D(source, vUv + along * off).rgb, vec3(12.0));
  float peak = max(c.r, max(c.g, c.b));
  c *= smoothstep(mix(0.9, 0.3, realNight), mix(1.7, 1.2, realNight), peak);
  return vec4(c, 1.0) / (1.0 + peak);
}
void main() {
  vec4 sum = tap(vec2(-1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0));
  gl_FragColor = vec4(sum.rgb / sum.a, 1.0);
}`;

export const SPREAD = /* glsl */ `${FOUR}
void main() {
  vec4 d = along.xyxy * vec4(-1.0, -1.0, 1.0, 1.0);
  gl_FragColor = vec4(0.25 * (texture2D(source, vUv + d.xy).rgb + texture2D(source, vUv + d.zy).rgb
    + texture2D(source, vUv + d.xw).rgb + texture2D(source, vUv + d.zw).rgb), 1.0);
}`;

/**
 * How bright the picture is, and by that how far the lens opens: a street in the shade of its towers
 * is as easy to see as an open square, and the sky over it burns out. The answer is one pixel, and
 * it follows the eye because it is blended into the one of the frame before.
 */
export const METER = /* glsl */ `
uniform sampler2D picture;
uniform float realNight;
uniform float follow;
void main() {
  float sum = 0.0;
  float all = 0.0;
  for (int y = 0; y < 8; y++) {
    for (int x = 0; x < 8; x++) {
      vec2 uv = (vec2(float(x), float(y)) + 0.5) / 8.0;
      vec2 off = uv - vec2(0.5, 0.42);
      float w = 1.0 - 1.2 * dot(off, off);
      float light = dot(texture2D(picture, uv).rgb, vec3(0.2126, 0.7152, 0.0722));
      sum += w * log(clamp(light, 0.004, 1.2));
      all += w;
    }
  }
  float usual = mix(0.24, 0.035, realNight);
  float open = clamp(pow(usual / exp(sum / all), 0.6), 0.72, mix(2.3, 1.5, realNight));
  gl_FragColor = vec4(vec3(open), follow);
}`;

export const DEVELOP = /* glsl */ `${PLACE_GLSL}${DISTANCE_GLSL}${SLOW_GLSL}
uniform sampler2D picture;
uniform highp sampler2D depth;
uniform sampler2D corners;
uniform sampler2D air;
uniform sampler2D mirror;
uniform sampler2D glow;
uniform vec2 airTexel;
uniform sampler2D meter;
uniform float exposure;
uniform float realNight;
// How much of the corners, the air, the mirror and the glow, each from 0 to 1.
uniform vec4 parts;

vec4 airHere(float here) {
  // The four pixels of the small picture round this one, by how near they are to it in depth too.
  vec2 on = vUv / airTexel - 0.5;
  vec2 base = floor(on);
  vec2 f = on - base;
  vec4 sum = vec4(0.0);
  float all = 0.0;
#define CORNER(o, w) { vec2 uv = (base + o + 0.5) * airTexel; float there = distanceAt(uv); float k = (w + 0.004) / (0.02 + abs(there - here) / here); sum += texture2D(air, uv) * k; all += k; }
  CORNER(vec2(0.0, 0.0), (1.0 - f.x) * (1.0 - f.y))
  CORNER(vec2(1.0, 0.0), f.x * (1.0 - f.y))
  CORNER(vec2(0.0, 1.0), (1.0 - f.x) * f.y)
  CORNER(vec2(1.0, 1.0), f.x * f.y)
  return sum / all;
}

// Straight in the middle, a soft toe that never quite reaches black, and a long shoulder.
vec3 film(vec3 x) {
  return (x * (1.9 * x + 0.055)) / (x * (1.86 * x + 0.62) + 0.17);
}

void main() {
  // The ring only bends the picture: the air and the corners are too soft to show that they stay.
  vec3 seen = max(texture2D(picture, slowAt(vUv)).rgb, 0.0);
  float here = metres(texture2D(depth, vUv).r);
  if (parts.x > 0.0) {
    float open = mix(1.0, texture2D(corners, vUv).r, parts.x);
    float light = dot(seen, vec3(0.2126, 0.7152, 0.0722));
    // Where the sun gets in itself there is less to hide, and a lamp is never dimmed by its shade.
    open = mix(open, 1.0, smoothstep(0.25, 1.3, light) * 0.7);
    // Light that has bounced about in a corner comes out warmer.
    seen *= pow(vec3(open), vec3(0.94, 1.0, 1.05));
  }
  if (parts.z > 0.0) {
    vec4 in_ = texture2D(mirror, vUv) * parts.z;
    seen = seen * (1.0 - 0.8 * in_.a) + in_.rgb;
  }
  if (parts.y > 0.0) {
    vec4 between = mix(vec4(0.0, 0.0, 0.0, 1.0), airHere(here), parts.y);
    seen = seen * between.a + between.rgb;
  }
  seen += texture2D(glow, vUv).rgb * parts.w * mix(0.05, 0.13, realNight);
  vec2 off = vUv - 0.5;
  seen *= exposure * texture2D(meter, vec2(0.5)).r * (1.0 - 0.34 * dot(off, off));
  // By its brightness for the one half, so that a red coat stays red in the sun, and by each colour
  // for the other, so that a lamp burns out to white.
  float light = dot(seen, vec3(0.2126, 0.7152, 0.0722));
  vec3 even = seen * (film(vec3(light)).x / max(light, 1e-4));
  vec3 shown = mix(film(seen), min(even, vec3(1.0)), 0.35);
  shown = sRGBTransferOETF(vec4(clamp(shown, 0.0, 1.0), 1.0)).rgb;
  // A little more colour than the eye saw, as any film has, and most of it where there was least.
  float grey = dot(shown, vec3(0.3, 0.59, 0.11));
  float loud = max(shown.r, max(shown.g, shown.b)) - min(shown.r, min(shown.g, shown.b));
  shown = max(mix(vec3(grey), shown, 1.24 - 0.26 * loud), 0.0);
  shown = mix(shown, shown * shown * (3.0 - 2.0 * shown), 0.22);
  shown = shown * 0.975 + vec3(0.017, 0.018, 0.021);
  shown = slowed(shown, vUv);
  // Grain, as fine as a pixel and strongest in the middle tones. It stands still: moving, it is noise.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))
    + fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 1.0;
  shown += grain * mix(0.004, 0.016, 4.0 * light / ((1.0 + light) * (1.0 + light)));
  gl_FragColor = vec4(shown, 1.0);
}`;
