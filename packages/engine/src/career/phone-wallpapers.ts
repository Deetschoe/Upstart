/**
 * The pictures behind the icons, by day and by night: the bridge, a row of painted houses, the
 * tower over the fog, and the ocean.
 *
 * Drawn the way the icons are, flat colour and one dark line. The upper third is always quiet,
 * because the time is written there; the sky goes on above the picture, because a low window
 * pushes the picture down to keep it so.
 */

import { BRIDGE, DAY_SKY, INK, NIGHT_SKY } from '../ui/paper.js';
import type { WallpaperName } from './phone-prefs.js';

const LINE = `stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;
const WINDOW = '#ffdf8a';

const n = (value: number): string => value.toFixed(1).replace('.0', '');

function bridge(isNight: boolean): string {
  const [far, near] = isNight ? ['#324468', '#1b2640'] : ['#8fb7a0', '#4f8064'];
  const fog = isNight ? '#5b6b8c' : '#ffffff';
  const tower = (x: number, scale: number): string =>
    `<g transform="translate(${n(x)} 470) scale(${n(scale)})" fill="none" stroke="${BRIDGE}" stroke-width="13"><path d="M-17 0V-236M17 0V-236M-17 -222H17M-17 -168H17M-17 -112H17M-17 -56H17"/></g>`;
  return `<path d="M0 452C40 424 88 418 128 436C176 398 240 392 326 420V640H0Z" fill="${far}"/>
<path d="M-10 236C40 372 60 420 82 432M82 240C120 420 220 440 262 300M262 300C290 380 310 410 336 424" fill="none" stroke="${BRIDGE}" stroke-width="5"/>
${tower(82, 1)}${tower(262, 0.7)}
<path d="M-10 452H336" stroke="${BRIDGE}" stroke-width="12"/>
<path d="M0 492C30 470 62 474 84 486C112 466 150 468 172 484C206 464 246 470 268 486C290 474 312 474 326 484V640H0Z" fill="${fog}" fill-opacity=".86"/>
<path d="M0 566C52 532 116 530 168 556C222 528 280 534 326 562V640H0Z" fill="${near}"/>`;
}

const FRONTS = Object.freeze(['#d9795d', '#efc65a', '#6fa8a0', '#c98aa5', '#8fb06a'] as const);
const FRONTS_BY_NIGHT = Object.freeze([
  '#7c4a4a',
  '#8a7440',
  '#3f6470',
  '#6f5270',
  '#50694e',
] as const);

/** Up the hill, each a little higher than the last, a bay window over every stoop. */
function houses(isNight: boolean): string {
  const colours = isNight ? FRONTS_BY_NIGHT : FRONTS;
  const trim = isNight ? '#c9cfdd' : '#fff8e6';
  const glass = isNight ? WINDOW : '#41597a';
  const one = (colour: string, at: number): string => {
    const x = -14 + at * 72;
    const y = 400 - at * 24;
    return `<g transform="translate(${n(x)} ${n(y)})"><path d="M0 0L36 -46L72 0V270H0Z" fill="${colour}" ${LINE}/>
<path d="M-3 2L36 -48L75 2" fill="none" stroke="${trim}" stroke-width="7" stroke-linejoin="round"/>
<circle cx="36" cy="-10" r="7" fill="${glass}" ${LINE}/>
<path d="M13 22H59V84H13Z" fill="${trim}" ${LINE}/><path d="M19 29H33V77H19ZM39 29H53V77H39Z" fill="${glass}"/>
<path d="M8 92H64" stroke="${trim}" stroke-width="7"/>
<path d="M12 106H34V170H12Z" fill="${trim}" ${LINE}/><path d="M17 112H29V140H17Z" fill="${glass}"/>
<path d="M42 104H62V176H42Z" fill="${isNight ? '#2a2f45' : '#7a4a33'}" ${LINE}/></g>`;
  };
  return `<path d="M0 420C90 380 210 330 326 322V640H0Z" fill="${isNight ? '#2c3d5c' : '#9cc0a8'}"/>
${colours.map(one).join('')}
<path d="M-4 584L330 470V644H-4Z" fill="${isNight ? '#1b2640' : '#cfc6b2'}" ${LINE}/>
<path d="M-4 612L330 498" stroke="${isNight ? '#3a4a6c' : '#a89f8b'}" stroke-width="3" stroke-dasharray="20 14"/>`;
}

/** Only the top of the hill is out, with the mast on it, kept short so it stays under the clock. */
function fog(isNight: boolean): string {
  const [hill, one, two, three] = isNight
    ? ['#22304e', '#41527a', '#566890', '#6d7ea6']
    : ['#4f8064', '#dfe8ea', '#eef3f2', '#ffffff'];
  const lamp = isNight ? '#ff6b52' : BRIDGE;
  return `<path d="M40 470C96 402 142 372 176 368C214 372 262 410 326 456V640H40Z" fill="${hill}" ${LINE}/>
<g transform="translate(0 205) scale(1 .44)"><path d="M150 372L166 206M202 372L186 206M176 366V214M154 330H198M159 286H193M163 246H189" fill="none" stroke="${BRIDGE}" stroke-width="6" stroke-linecap="round"/>
<path d="M164 208V132M188 208V132M176 214V116" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
<circle cx="164" cy="130" r="4" fill="${lamp}"/><circle cx="188" cy="130" r="4" fill="${lamp}"/><circle cx="176" cy="113" r="4" fill="${lamp}"/></g>
<path d="M-6 438C28 408 66 414 86 434C116 404 166 408 186 432C222 402 268 408 288 430C304 418 318 416 332 420V644H-6Z" fill="${one}"/>
<path d="M-6 498C36 466 78 476 100 494C142 464 190 470 212 492C250 466 292 470 332 488V644H-6Z" fill="${two}"/>
<path d="M-6 564C44 530 104 538 134 560C180 528 240 534 266 556C290 542 312 542 332 550V644H-6Z" fill="${three}"/>`;
}

/** The end of the city, where the streetcar turns round. */
function waves(isNight: boolean): string {
  const [far, mid, near, foam, sand] = isNight
    ? ['#243a5e', '#2f4d76', '#3c608c', '#c4d2e6', '#4d4a58']
    : ['#3f8696', '#57a0aa', '#7cbcbf', '#ffffff', '#e8c98d'];
  const crest = (y: number): string =>
    `M-6 ${n(y)}C22 ${n(y - 22)} 44 ${n(y - 18)} 60 ${n(y)}C88 ${n(y - 22)} 110 ${n(y - 18)} 126 ${n(y)}C154 ${n(y - 22)} 176 ${n(y - 18)} 192 ${n(y)}C220 ${n(y - 22)} 242 ${n(y - 18)} 258 ${n(y)}C286 ${n(y - 22)} 308 ${n(y - 18)} 332 ${n(y)}`;
  return `<path d="M-6 330H332V644H-6Z" fill="${far}"/>
<path d="M-6 330H332" stroke="${INK}" stroke-width="2.5"/>
<path d="M210 330L226 296C238 286 250 292 256 304L268 330Z" fill="${isNight ? '#18233c' : '#5b6f63'}" ${LINE}/>
<path d="M${n(150)} 344H${n(212)}M168 358H196M${n(40)} 372H84" stroke="${foam}" stroke-width="3" stroke-linecap="round" opacity=".6"/>
<path d="${crest(410)}V644H-6Z" fill="${mid}"/><path d="${crest(410)}" fill="none" stroke="${foam}" stroke-width="6" stroke-linecap="round"/>
<path d="${crest(482)}V644H-6Z" fill="${near}"/><path d="${crest(482)}" fill="none" stroke="${foam}" stroke-width="8" stroke-linecap="round"/>
<path d="M-6 566C60 544 120 560 176 552C236 544 282 558 332 546V644H-6Z" fill="${sand}"/>
<path d="M-6 566C60 544 120 560 176 552C236 544 282 558 332 546" fill="none" stroke="${foam}" stroke-width="9" stroke-linecap="round"/>`;
}

const PICTURES: Readonly<Record<WallpaperName, (isNight: boolean) => string>> = Object.freeze({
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

export function wallpaper(name: WallpaperName, isNight: boolean): string {
  const [sky, light] = isNight ? [NIGHT_SKY, '#fff3c4'] : [DAY_SKY, '#ffd23f'];
  return `<svg viewBox="0 0 326 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
<rect y="-240" width="326" height="880" fill="${sky}"/>
<circle cx="${name === 'fog' ? '48' : '282'}" cy="88" r="19" fill="${light}" ${LINE}/>
${PICTURES[name](isNight)}
</svg>`;
}
