/**
 * The city behind the main menu: hills, the Golden Gate, downtown, fog, a row of houses.
 *
 * Drawn from numbers rather than downloaded, because it is on screen before anything else and
 * there is no payload left to spend on a picture. Three still SVG layers with two bands of fog
 * sliding between them. The fog is a gradient on its own element and only ever moves by
 * `transform`, so after the first paint nothing is redrawn and the GPU has two quads to shift.
 *
 * The light is San Francisco's own at this moment, from the same solar maths the sky uses.
 */

import { solarPosition } from '../render/solar.js';

export type SkylineLight = 'night' | 'dawn' | 'day' | 'dusk';

/** Radians. Below this the sky is dark; above the other it is plainly day. */
const NIGHT_BELOW = (-8 * Math.PI) / 180;
const DAY_ABOVE = (7 * Math.PI) / 180;

export function skylineLight(utcMs: number): SkylineLight {
  const { altitudeRad, azimuthRad } = solarPosition(utcMs);
  if (altitudeRad < NIGHT_BELOW) {
    return 'night';
  }
  if (altitudeRad > DAY_ABOVE) {
    return 'day';
  }
  // East of south is a sun still coming up.
  return azimuthRad < Math.PI ? 'dawn' : 'dusk';
}

interface Palette {
  readonly sky: readonly [string, string, string];
  readonly orb: string;
  readonly orbAt: readonly [number, number, number];
  readonly water: string;
  readonly hills: readonly [string, string];
  readonly bridge: string;
  readonly city: readonly [string, string, string];
  /** Lit windows, or `null` in daylight. */
  readonly lamp: string | null;
  readonly fog: string;
  readonly street: string;
  readonly houses: readonly string[];
  readonly trim: string;
  readonly roof: string;
  readonly pane: string;
}

const PALETTES: Readonly<Record<SkylineLight, Palette>> = Object.freeze({
  night: {
    sky: ['#0b1226', '#1a2746', '#3a4668'],
    orb: '#e9eefb',
    orbAt: [1330, 130, 30],
    water: '#1b2846',
    hills: ['#202c4b', '#19233e'],
    bridge: '#a8453a',
    city: ['#2c3a5e', '#243152', '#1d2845'],
    lamp: '#f3c878',
    fog: '150,166,204',
    street: '#0e1424',
    houses: ['#4b5675', '#5d5170', '#3f5f6e', '#66564f', '#4c6158'],
    trim: '#8f9ab8',
    roof: '#1b2338',
    pane: '#26314f',
  },
  dawn: {
    sky: ['#5f7fb0', '#e6b3a4', '#fbdcb2'],
    orb: '#fff1cf',
    orbAt: [1180, 440, 44],
    water: '#a9b3c6',
    hills: ['#8f98b4', '#6f7c9c'],
    bridge: '#cf5a41',
    city: ['#8d97b5', '#7683a5', '#606d91'],
    lamp: '#ffe2a6',
    fog: '255,240,230',
    street: '#39415a',
    houses: ['#e3c9a0', '#c98f8c', '#8fb0ad', '#d9d3c4', '#a99abf'],
    trim: '#fbf3e4',
    roof: '#56566e',
    pane: '#6a7896',
  },
  day: {
    sky: ['#4f97d1', '#92c4e6', '#dcedf3'],
    orb: '#fffbe6',
    orbAt: [1390, 120, 40],
    water: '#5f9dbd',
    hills: ['#8fb0a8', '#6d967f'],
    bridge: '#cd4b32',
    city: ['#c3d2dc', '#a5bac9', '#88a2b6'],
    lamp: null,
    fog: '255,255,255',
    street: '#4a5663',
    houses: ['#f0d391', '#e39a86', '#85bdb6', '#f1ece0', '#a8a0cf'],
    trim: '#ffffff',
    roof: '#5b6270',
    pane: '#54728a',
  },
  dusk: {
    sky: ['#2f3768', '#b5627a', '#f6a56b'],
    orb: '#ffd79a',
    orbAt: [1150, 455, 50],
    water: '#7b5b7c',
    hills: ['#5f4f78', '#483f68'],
    bridge: '#c2452f',
    city: ['#5b4d78', '#4a426c', '#3a375d'],
    lamp: '#ffd27d',
    fog: '246,190,170',
    street: '#1d1d35',
    houses: ['#b98a6a', '#a5626a', '#5d7d8a', '#b8a49a', '#77659a'],
    trim: '#f0cdb0',
    roof: '#33304f',
    pane: '#403c60',
  },
} as const);

const WIDTH = 1600;
const HEIGHT = 900;
const WATERLINE = 600;

const rect = (x: number, y: number, w: number, h: number, fill: string, extra = ''): string =>
  `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}"${extra}/>`;
const path = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;

/** The same city every time: a skyline that reshuffled between visits would not be one. */
function scatter(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function sky(palette: Palette, light: SkylineLight): string {
  const [top, middle, low] = palette.sky;
  const [orbX, orbY, orbR] = palette.orbAt;
  const random = scatter(41);
  let out =
    `<defs><linearGradient id="gfm-sky" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="${top}"/><stop offset=".45" stop-color="${middle}"/>` +
    `<stop offset=".68" stop-color="${low}"/></linearGradient></defs>` +
    rect(0, 0, WIDTH, HEIGHT, 'url(#gfm-sky)');
  if (light === 'night') {
    for (let index = 0; index < 90; index += 1) {
      const size = 0.7 + random() * 1.2;
      out += `<circle cx="${(random() * WIDTH).toFixed(0)}" cy="${(random() * 400).toFixed(0)}" r="${size.toFixed(1)}" fill="#fff" opacity="${(0.25 + random() * 0.6).toFixed(2)}"/>`;
    }
  }
  out += `<circle cx="${String(orbX)}" cy="${String(orbY)}" r="${String(orbR * 2.4)}" fill="${palette.orb}" opacity=".14"/>`;
  out += `<circle cx="${String(orbX)}" cy="${String(orbY)}" r="${String(orbR)}" fill="${palette.orb}"/>`;
  return out;
}

function bridge(colour: string): string {
  const deck = 545;
  const towers = [1105, 1430];
  const top = 300;
  let out = '';
  for (const x of towers) {
    // Two legs and four portals, narrowing as they rise.
    out += path(
      `M${String(x - 15)} 650L${String(x - 11)} ${String(top)}h7L${String(x - 6)} 650z` +
        `M${String(x + 6)} 650L${String(x + 4)} ${String(top)}h7L${String(x + 15)} 650z`,
      colour,
    );
    for (const y of [top + 4, 365, 425, 485]) {
      out += rect(x - 11, y, 22, 9, colour);
    }
  }
  const cables =
    `M860 ${String(deck)}Q1010 ${String(deck - 45)} 1105 ${String(top)}` +
    `Q1267 ${String(deck * 2 - top - 20)} 1430 ${String(top)}Q1520 ${String(deck - 60)} 1660 ${String(deck)}`;
  out += `<path d="${cables}" fill="none" stroke="${colour}" stroke-width="4"/>`;
  let hangers = '';
  for (let x = 1105 + 18; x < 1430; x += 18) {
    const along = (x - 1105) / 325;
    // The same quadratic the cable is drawn with; its control point is midway, so x is linear.
    const control = deck * 2 - top - 20;
    const y = (1 - along) ** 2 * top + 2 * along * (1 - along) * control + along ** 2 * top;
    if (y < deck) {
      hangers += `M${String(x)} ${y.toFixed(1)}V${String(deck)}`;
    }
  }
  out += `<path d="${hangers}" stroke="${colour}" stroke-width="1.4" opacity=".75"/>`;
  out += rect(850, deck, 820, 9, colour);
  return out;
}

function far(palette: Palette, light: SkylineLight): string {
  const [back, front] = palette.hills;
  return (
    sky(palette, light) +
    path(
      `M0 ${String(WATERLINE)}V505Q150 455 300 500T600 480Q760 440 900 505T1160 500Q1320 420 1450 455T1600 430V${String(WATERLINE)}z`,
      back,
    ) +
    path(
      `M1370 ${String(WATERLINE + 20)}Q1450 520 1540 500T1600 480V${String(WATERLINE + 20)}z`,
      front,
    ) +
    rect(0, WATERLINE - 6, WIDTH, HEIGHT - WATERLINE, palette.water) +
    bridge(palette.bridge)
  );
}

function windows(x: number, y: number, w: number, h: number, lamp: string, seed: number): string {
  const random = scatter(seed);
  let out = '';
  for (let row = y + 10; row < y + h - 10; row += 13) {
    for (let column = x + 6; column < x + w - 7; column += 10) {
      if (random() < 0.42) {
        out += `M${column.toFixed(0)} ${row.toFixed(0)}h4v6h-4z`;
      }
    }
  }
  return `<path d="${out}" fill="${lamp}" opacity=".8"/>`;
}

function downtown(palette: Palette): string {
  const [pale, middle, dark] = palette.city;
  const base = 690;
  let out = '';
  // Sutro Tower on its hill, west of everything.
  out += path(`M330 ${String(base)}Q470 470 600 520T860 ${String(base)}z`, palette.hills[1]);
  out += `<path d="M452 520L460 330M492 520L484 330M472 520V318M455 440h34M457 390h30M459 350h26" stroke="${dark}" stroke-width="4" fill="none"/>`;
  // x, width, height, shade. Behind first.
  const blocks: readonly (readonly [number, number, number, string])[] = [
    [610, 44, 170, pale],
    [700, 40, 240, pale],
    [776, 46, 275, pale],
    [868, 42, 230, pale],
    [940, 44, 190, pale],
    [640, 50, 215, middle],
    [738, 44, 205, middle],
    [826, 48, 250, middle],
    [908, 40, 170, middle],
    [980, 52, 130, middle],
    [585, 46, 110, dark],
    [672, 48, 150, dark],
    [756, 52, 135, dark],
    [850, 46, 165, dark],
    [930, 56, 105, dark],
    [1024, 44, 80, dark],
  ];
  blocks.forEach(([x, w, h, shade], index) => {
    out += rect(x, base - h, w, h, shade);
    if (palette.lamp !== null) {
      out += windows(x, base - h, w, h, palette.lamp, 100 + index * 37);
    }
    if (index === 6) {
      // Salesforce Tower and the Pyramid stand between the middle row and the near one.
      out += path(
        `M790 ${String(base)}V378Q792 322 815 318Q838 322 840 378V${String(base)}z`,
        middle,
      );
      out += path(`M884 ${String(base)}L911 290L938 ${String(base)}z`, pale);
      out += path(`M911 290L938 ${String(base)}H911z`, middle);
      if (palette.lamp !== null) {
        out += rect(809, 324, 12, 7, palette.lamp, ' opacity=".9"');
        out += `<circle cx="911" cy="291" r="3" fill="${palette.lamp}"/>`;
      }
    }
  });
  // Coit Tower on Telegraph Hill.
  out += path(`M1040 ${String(base)}Q1100 610 1165 ${String(base)}z`, palette.hills[1]);
  out += rect(1095, 578, 15, 70, pale) + rect(1093, 574, 19, 6, middle);
  return out;
}

function house(
  x: number,
  base: number,
  width: number,
  colour: string,
  palette: Palette,
  seed: number,
): string {
  const random = scatter(seed);
  const height = 176;
  const top = base - height;
  const pane = (px: number, py: number, w: number, h: number): string => {
    const lit = palette.lamp !== null && random() < 0.55;
    return (
      rect(px - 3, py - 3, w + 6, h + 6, palette.trim) +
      rect(px, py, w, h, lit ? (palette.lamp ?? palette.pane) : palette.pane) +
      rect(px, py + h / 2 - 1, w, 2, palette.trim)
    );
  };
  const bay = x + 12;
  return (
    // Runs well past the street, so a tall window never sees the bottom of a house.
    rect(x, top, width, height + 260, colour) +
    path(
      `M${String(x - 5)} ${String(top)}L${String(x + width / 2)} ${String(top - 62)}L${String(x + width + 5)} ${String(top)}z`,
      palette.roof,
    ) +
    path(
      `M${String(x + 9)} ${String(top - 3)}L${String(x + width / 2)} ${String(top - 48)}L${String(x + width - 9)} ${String(top - 3)}z`,
      colour,
    ) +
    pane(x + width / 2 - 8, top - 29, 16, 20) +
    rect(x - 5, top - 3, width + 10, 8, palette.trim) +
    // The bay window, which is what makes it a San Francisco house and not just a house.
    rect(bay - 6, top + 18, 62, 146, palette.roof, ' opacity=".18"') +
    rect(bay - 6, top + 14, 62, 5, palette.trim) +
    pane(bay, top + 28, 20, 38) +
    pane(bay + 29, top + 28, 20, 38) +
    rect(bay - 6, top + 80, 62, 5, palette.trim) +
    pane(bay, top + 96, 20, 40) +
    pane(bay + 29, top + 96, 20, 40) +
    pane(x + width - 34, top + 28, 18, 38) +
    // Door and steps.
    rect(x + width - 38, top + 96, 27, 56, palette.trim) +
    rect(x + width - 35, top + 99, 21, 53, palette.roof) +
    rect(x + width - 42, top + 152, 35, 8, palette.trim) +
    rect(x + width - 46, top + 160, 43, 8, palette.trim) +
    rect(x + width - 50, top + 168, 51, 8, palette.trim)
  );
}

function palm(x: number, base: number, colour: string): string {
  let out = `<path d="M${String(x)} ${String(base)}Q${String(x + 7)} ${String(base - 110)} ${String(x + 2)} ${String(base - 215)}" stroke="${colour}" stroke-width="8" fill="none"/>`;
  for (const [dx, dy] of [
    [-54, 24],
    [-62, -8],
    [-34, -34],
    [4, -44],
    [40, -32],
    [64, -4],
    [52, 26],
  ] as const) {
    const crown = base - 215;
    out += `<path d="M${String(x + 2)} ${String(crown)}Q${String(x + dx * 0.55)} ${String(crown + dy - 20)} ${String(x + dx)} ${String(crown + dy)}Q${String(x + dx * 0.5)} ${String(crown + dy * 0.5)} ${String(x + 2)} ${String(crown + 8)}z" fill="${colour}"/>`;
  }
  return out;
}

function street(palette: Palette): string {
  const width = 124;
  const count = 14;
  let out = '';
  for (const [x, base] of [
    [418, 800],
    [1062, 752],
  ] as const) {
    out += palm(x, base, palette.roof);
  }
  for (let index = 0; index < count; index += 1) {
    const x = -60 + index * width;
    // One step per house up the hill, which is how the real ones are built.
    const base = 868 - index * 8;
    const colour = palette.houses[index % palette.houses.length] ?? palette.trim;
    out += house(x, base, width, colour, palette, 500 + index * 91);
  }
  out += path(`M0 862L${String(WIDTH)} 752V${String(HEIGHT)}H0z`, palette.street);
  out += `<path d="M0 884L${String(WIDTH)} 776" stroke="${palette.trim}" stroke-width="2" opacity=".35"/>`;
  return out;
}

function layer(content: string): string {
  return (
    `<svg viewBox="0 0 ${String(WIDTH)} ${String(HEIGHT)}" preserveAspectRatio="xMaxYMax slice" ` +
    `style="position:absolute;inset:0;width:100%;height:100%;display:block">${content}</svg>`
  );
}

function fogBand(rgb: string, top: string, opacity: number, animation: string): string {
  const puff = (at: string, size: string, alpha: number): string =>
    `radial-gradient(${size} at ${at},rgba(${rgb},${String(alpha)}),rgba(${rgb},0) 70%)`;
  const background = [
    puff('12% 60%', '18% 42%', 0.95),
    puff('30% 48%', '20% 50%', 0.8),
    puff('50% 62%', '22% 44%', 0.95),
    puff('70% 50%', '18% 52%', 0.75),
    puff('88% 60%', '20% 42%', 0.95),
  ].join(',');
  return (
    `<div class="gfm-fog" style="position:absolute;left:-40%;width:180%;height:34%;top:${top};` +
    `opacity:${String(opacity)};background:${background};animation:${animation}"></div>`
  );
}

/** A still image to anyone who cannot see it, so it is hidden from a screen reader. */
export function createSkyline(utcMs: number): HTMLElement {
  const light = skylineLight(utcMs);
  const palette = PALETTES[light];
  const root = document.createElement('div');
  root.setAttribute('aria-hidden', 'true');
  root.dataset['light'] = light;
  root.style.cssText = `position:absolute;inset:0;overflow:hidden;background:${palette.sky[1]}`;
  // Every string here is built from the constants above; nothing in it came from outside.
  root.innerHTML =
    layer(far(palette, light)) +
    fogBand(palette.fog, '45%', 0.85, 'gfm-drift 70s ease-in-out infinite alternate') +
    layer(downtown(palette)) +
    fogBand(palette.fog, '60%', 0.8, 'gfm-drift 95s ease-in-out -30s infinite alternate-reverse') +
    layer(street(palette));
  return root;
}
