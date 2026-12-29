/**
 * The pictures behind the icons, by day, at dusk and by night: the bridge, a row of painted
 * houses, the tower over the fog, and the ocean.
 *
 * Each is a few layers of air, the far ones closest to the colour of the sky. The upper half is
 * always quiet and never pale, because the time and the names of the apps are written on it in
 * white; the sky goes on above the picture, because a low window pushes the picture down to keep
 * it so.
 */

import type { WallSky } from './phone-light.js';
import type { WallpaperName } from './phone-prefs.js';

type Pick3 = <T>(day: T, dusk: T, night: T) => T;

const n = (value: number): string => value.toFixed(1).replace('.0', '');

/** From the top down. An id is good for one drawing, so the wallpaper is in it. */
function fade(id: string, from: number, to: number, stops: readonly string[]): string {
  const marks = stops
    .map((one, at) => {
      const [colour = '', opacity = '1'] = one.split('/');
      return `<stop offset="${n((at / (stops.length - 1)) * 100)}%" stop-color="${colour}" stop-opacity="${opacity}"/>`;
    })
    .join('');
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${n(from)}" x2="0" y2="${n(to)}">${marks}</linearGradient>`;
}

const STARS = [
  [34, 40],
  [88, 22],
  [140, 64],
  [212, 30],
  [262, 78],
  [300, 24],
  [18, 118],
  [118, 132],
  [236, 146],
  [304, 176],
  [66, 190],
  [172, 214],
] as const;

type Wall = (pick: Pick3, id: string) => string;

const bridge: Wall = (pick, id) => {
  const steel = pick('#d5472c', '#c23c30', '#8d3a3c');
  const shade = pick('#a83522', '#8a2a2c', '#5d2a35');
  const tower = (x: number, foot: number, scale: number): string =>
    `<g transform="translate(${n(x)} ${n(foot)}) scale(${n(scale)})"><path d="M-23 0L-20 -292H-9L-10 0ZM10 0L9 -292H20L23 0Z" fill="${steel}"/><path d="M-13 0L-11 -292H-9L-10 0ZM20 0L18 -292H20L23 0Z" fill="${shade}"/><path d="M-20 -292H20V-276H-20ZM-20 -226H20V-212H-20ZM-21 -160H21V-145H-21ZM-22 -92H22V-76H-22Z" fill="${steel}"/><path d="M-9 -276H9V-272H-9ZM-9 -212H9V-208H-9ZM-9 -145H9V-141H-9ZM-10 -76H10V-72H-10Z" fill="${shade}"/></g>`;
  const hangers = Array.from({ length: 15 }, (_, at) => {
    const t = (at + 1) / 16;
    const x = 78 + 176 * t;
    const sag = 316 + 28 * t + 4 * 92 * t * (1 - t);
    return `M${n(x)} ${n(sag)}V${n(456 - 14 * t)}`;
  }).join('');
  return `<defs>${fade(`${id}-far`, 380, 520, pick(['#7fa6bf', '#a9c6d2'], ['#8a5a86', '#c27a86'], ['#2a3c66', '#3b4f7c']))}${fade(`${id}-near`, 496, 640, pick(['#3f7a63', '#24523f'], ['#5a3558', '#35203c'], ['#16213f', '#0b1226']))}${fade(`${id}-fog`, 440, 580, pick(['#ffffff/0', '#ffffff/.92', '#eaf3f8/.95'], ['#ffd9c4/0', '#ffcdb8/.88', '#e9a6a6/.9'], ['#8ea4d6/0', '#7389bd/.62', '#53689c/.7']))}</defs>
<path d="M-6 438C30 420 62 402 104 412C142 384 196 372 240 392C276 382 304 388 332 400V640H-6Z" fill="url(#${id}-far)"/>
<path d="M-10 402C28 396 58 372 78 316M78 316C112 432 214 446 254 344M254 344C272 396 300 420 336 430" fill="none" stroke="${steel}" stroke-width="3.200"/>
<path d="${hangers}M4 401V459M22 393V458M42 376V458M61 350V457M274 392V442M294 414V440" stroke="${steel}" stroke-width="1.100" opacity=".75"/>
${tower(254, 520, 0.6)}
<path d="M-10 455L336 434V443L-10 467Z" fill="${steel}"/><path d="M-10 463L336 441V443L-10 467Z" fill="${shade}"/>
${tower(78, 570, 0.87)}
<path d="M-6 480C34 448 74 458 104 474C146 446 200 452 226 470C262 450 304 454 332 468V646H-6Z" fill="url(#${id}-fog)"/>
<path d="M-6 530C44 500 112 498 168 516C220 494 286 498 332 520V646H-6Z" fill="url(#${id}-near)"/>`;
};

const houses: Wall = (pick, id) => {
  const fronts = pick(
    ['#e08468', '#f0cb72', '#7db5b8', '#d79ab4', '#9cbd7c'],
    ['#b8605c', '#c9925a', '#6b7f98', '#a86a90', '#87855f'],
    ['#54405c', '#665a52', '#33506a', '#54476c', '#405a56'],
  );
  const trim = pick('#fffaf0', '#ffe3cf', '#a9b3cc');
  const glass = pick('#5b7da0', '#ffd894', '#ffd98a');
  const one = (colour: string, at: number): string => {
    const x = -20 + at * 74;
    const y = 418 - at * 25;
    return `<g transform="translate(${n(x)} ${n(y)})"><path d="M0 0L37 -50L74 0V280H0Z" fill="${colour}"/><path d="M58 -22L74 0V280H58Z" fill="#000" opacity=".1"/>
<path d="M-3 3L37 -51L77 3" fill="none" stroke="${trim}" stroke-width="6" stroke-linejoin="round"/>
<circle cx="37" cy="-9" r="7.500" fill="${glass}" stroke="${trim}" stroke-width="3"/>
<path d="M11 18H63V88H11Z" fill="${trim}"/><path d="M11 18H20L22 88H11Z" fill="#000" opacity=".08"/><path d="M17 25H27V80H17ZM31 25H44V80H31ZM48 25H57V80H48Z" fill="${glass}"/>
<path d="M4 94H70V100H4Z" fill="${trim}"/><path d="M4 100H70V103H4Z" fill="#000" opacity=".14"/>
<path d="M12 112H34V172H12Z" fill="${trim}"/><path d="M16 117H30V167H16Z" fill="${glass}"/>
<path d="M43 108H64V180H43Z" fill="${trim}"/><path d="M47 113H60V180H47Z" fill="${pick('#6b4a45', '#5a3540', '#232a44')}"/></g>`;
  };
  return `<defs>${fade(`${id}-hill`, 330, 480, pick(['#8db6c4', '#a9c9c4'], ['#94638a', '#c98a8c'], ['#24365e', '#33486f']))}${fade(`${id}-road`, 480, 640, pick(['#8b94a3', '#6d7686'], ['#6b5470', '#4a3a56'], ['#1c2744', '#10182f']))}</defs>
<path d="M-6 430C70 396 190 338 332 326V640H-6Z" fill="url(#${id}-hill)"/>
${fronts.map(one).join('')}
<path d="M-6 578L332 462V646H-6Z" fill="${pick('#d6dade', '#a98f9d', '#313f63')}"/><path d="M-6 592L332 476V646H-6Z" fill="url(#${id}-road)"/>
<path d="M-6 634L332 518" stroke="#fff" stroke-width="3" stroke-dasharray="20 15" opacity=".45"/>`;
};

/** Only the top of the hill is out, with the mast on it. */
const fog: Wall = (pick, id) => {
  const steel = pick('#d5472c', '#b83c36', '#8d3a42');
  const pale = pick('#f4f7fa', '#ffd9c8', '#9aa8c8');
  const lamp = pick('#d5472c', '#ff6a50', '#ff6a50');
  const bank = (at: number, y: number, tones: readonly string[]): string =>
    `<defs>${fade(`${id}-bank-${String(at)}`, y - 40, y + 150, tones)}</defs><path d="M-6 ${n(y)}C30 ${n(y - 34)} 72 ${n(y - 26)} 98 ${n(y - 6)}C134 ${n(y - 38)} 186 ${n(y - 32)} 210 ${n(y - 8)}C246 ${n(y - 36)} 296 ${n(y - 28)} 332 ${n(y - 10)}V646H-6Z" fill="url(#${id}-bank-${String(at)})"/>`;
  return `<defs>${fade(`${id}-hill`, 360, 470, pick(['#4d8470', '#6fa292'], ['#6d4668', '#94607c'], ['#1a274a', '#283a62']))}</defs>
<path d="M20 480C84 420 136 384 176 376C222 384 276 420 332 470V640H20Z" fill="url(#${id}-hill)"/>
<path d="M146 384C158 338 164 316 166 290M206 384C194 338 188 316 186 290M176 380V292M155 352H197M161 326H191M165 304H187" fill="none" stroke="${steel}" stroke-width="3.400" stroke-linecap="round"/>
<path d="M156 288H196V293H156Z" fill="${pale}"/><path d="M165 288V262M187 288V262" stroke="${steel}" stroke-width="4"/><path d="M165 262V244M187 262V244M176 288V236" stroke="${pale}" stroke-width="3" stroke-linecap="round"/>
<circle cx="165" cy="243" r="2.600" fill="${lamp}"/><circle cx="187" cy="243" r="2.600" fill="${lamp}"/><circle cx="176" cy="234" r="2.600" fill="${lamp}"/>
${bank(0, 448, pick(['#eef5fa/.9', '#d6e5ef'], ['#f7bfae/.9', '#d98f98'], ['#5f76aa/.85', '#445a8c']))}
${bank(1, 512, pick(['#ffffff', '#dceaf3'], ['#ffd2bb', '#cf8492'], ['#6d84b8', '#3d5283']))}
${bank(2, 578, pick(['#ffffff', '#c9dcea'], ['#ffc4ae', '#a9647f'], ['#53699c', '#26365f']))}`;
};

/** The end of the city, where the streetcar turns round. */
const waves: Wall = (pick, id) => {
  const foam = pick('#ffffff', '#ffe2d2', '#b9cbea');
  const crest = (y: number, high: number): string =>
    `M-6 ${n(y)}C40 ${n(y - high)} 84 ${n(y - high * 0.8)} 128 ${n(y - high * 0.2)}S224 ${n(y - high)} 332 ${n(y - high * 0.5)}`;
  return `<defs>${fade(`${id}-sea`, 330, 480, pick(['#2f7fa8', '#2a92a8'], ['#7a5688', '#5c4a80'], ['#1c3158', '#1d3b66']))}${fade(`${id}-mid`, 400, 520, pick(['#46b0b8', '#2b8c9f'], ['#a06a8c', '#6a4f86'], ['#2c4d7c', '#1e3860']))}${fade(`${id}-near`, 470, 590, pick(['#9adccf', '#4bb0b2'], ['#e0a092', '#98668a'], ['#44679a', '#2a4672']))}${fade(`${id}-sand`, 550, 640, pick(['#f0d9ae', '#d9b67f'], ['#c78a78', '#8c5a62'], ['#3c4260', '#262b45']))}</defs>
<path d="M-6 330H332V646H-6Z" fill="url(#${id}-sea)"/><path d="M-6 330H332V332H-6Z" fill="#fff" opacity=".35"/>
<path d="M212 331L224 306C232 294 242 292 250 298L258 310L270 331Z" fill="${pick('#4d6b78', '#5a3f66', '#121d3a')}"/><path d="M224 306C232 294 242 292 250 298L244 312Z" fill="#fff" opacity=".16"/>
<path d="M30 352H88M132 346H176M96 372H150M236 366H300M18 388H58M196 386H246" stroke="${foam}" stroke-width="2" stroke-linecap="round" opacity=".4"/>
<path d="${crest(420, 26)}V646H-6Z" fill="url(#${id}-mid)"/><path d="${crest(420, 26)}" fill="none" stroke="${foam}" stroke-width="5" stroke-linecap="round" opacity=".9"/><path d="${crest(429, 24)}" fill="none" stroke="${foam}" stroke-width="3" stroke-linecap="round" opacity=".35"/>
<path d="${crest(496, 34)}V646H-6Z" fill="url(#${id}-near)"/><path d="${crest(496, 34)}" fill="none" stroke="${foam}" stroke-width="8" stroke-linecap="round"/><path d="${crest(510, 30)}" fill="none" stroke="${foam}" stroke-width="4" stroke-linecap="round" opacity=".45"/>
<path d="M-6 578C60 552 120 570 176 560C236 550 282 566 332 552V646H-6Z" fill="${foam}"/><path d="M-6 588C60 562 120 580 176 570C236 560 282 576 332 562V646H-6Z" fill="url(#${id}-sand)"/>`;
};

const PICTURES: Readonly<Record<WallpaperName, Wall>> = Object.freeze({
  bridge,
  houses,
  fog,
  waves,
});

export const WALLPAPER_NAMES: Readonly<Record<WallpaperName, string>> = Object.freeze({
  bridge: 'The bridge',
  houses: 'Painted houses',
  fog: 'The tower in the fog',
  waves: 'The ocean',
});

export function wallpaper(name: WallpaperName, sky: WallSky): string {
  const pick: Pick3 = (day, dusk, night) => (sky === 'day' ? day : sky === 'dusk' ? dusk : night);
  const id = `gpw-${name}-${sky}`;
  const air = pick(
    ['#2563ad', '#3d83c6', '#74addb', '#b5d8ec'],
    ['#33306b', '#7a4683', '#d86f72', '#ffb277'],
    ['#070d24', '#101c44', '#1e3266', '#34508a'],
  );
  const [x, y] = name === 'fog' ? [70, 250] : name === 'waves' ? [92, 330] : [196, 330];
  const stars = STARS.map(
    ([sx, sy], at) =>
      `<circle cx="${String(sx)}" cy="${String(sy)}" r="${at % 3 === 0 ? '1.3' : '.8'}"/>`,
  ).join('');
  const light =
    sky === 'night'
      ? `<g fill="#fff" opacity=".8">${stars}</g><circle cx="284" cy="206" r="15" fill="#f4efdc"/><circle cx="290" cy="201" r="13" fill="#1b2d5e"/>`
      : `<radialGradient id="${id}-sun"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".14" stop-color="${pick('#fff6d8', '#ffe6b0', '')}" stop-opacity=".85"/><stop offset="1" stop-color="${pick('#ffffff', '#ffb070', '')}" stop-opacity="0"/></radialGradient><circle cx="${String(x)}" cy="${String(y)}" r="${pick('96', '150', '')}" fill="url(#${id}-sun)"/>`;
  return `<svg viewBox="0 0 326 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
<defs>${fade(`${id}-air`, 0, 440, air)}</defs><rect y="-240" width="326" height="880" fill="url(#${id}-air)"/>
${light}
${PICTURES[name](pick, id)}
</svg>`;
}
