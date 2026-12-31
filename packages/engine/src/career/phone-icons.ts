/**
 * The picture on each app's tile, on a square of 64 that is the whole tile.
 *
 * A plain shape in white on the colour of the app, except for the three that are themselves
 * something to look at: a piece of map, a photo, and the day on a calendar. The line drawings of
 * `ui/icons.ts` stand for the same apps where there is only room for a line.
 */

import type { PhoneScreen } from './phone-app.js';

const W = 'fill="#fff"';
const line = (width: number, colour = '#fff'): string =>
  `fill="none" stroke="${colour}" stroke-width="${String(width)}" stroke-linecap="round" stroke-linejoin="round"`;
/** One tooth of the gear, twelve times. */
const TEETH = Array.from(
  { length: 12 },
  (_, at) =>
    `<rect x="29.200" y="10" width="5.600" height="9" rx="2" transform="rotate(${String(at * 30)} 32 32)" ${W}/>`,
).join('');

const PICTURES: Readonly<Record<PhoneScreen, string>> = Object.freeze({
  messages: `<path d="M32 13.500C19.800 13.500 10.500 21.200 10.500 31C10.500 36.300 13.300 41 17.800 44.200C17.600 47.300 16.300 50 14 52C18.500 51.900 22.500 50.400 25.400 47.800C27.500 48.300 29.700 48.500 32 48.500C44.200 48.500 53.500 40.800 53.500 31S44.200 13.500 32 13.500Z" ${W}/>`,
  map: `<rect width="64" height="64" fill="#eef1ea"/><path d="M0 0H26L0 34Z" fill="#9ad3a4"/><path d="M64 34V64H30Z" fill="#8cc4f0"/>
<path d="M-4 48L50 -6M14 70L70 14" ${line(9, '#fff')}/><path d="M-6 14L56 72" ${line(12, '#dfa51c')}/><path d="M-6 14L56 72" ${line(8.5, '#ffcf4a')}/>
<path d="M41 47C32 37 28.500 31.500 28.500 25A12.500 12.500 0 0 1 53.500 25C53.500 31.500 50 37 41 47Z" fill="#e2412f"/><circle cx="41" cy="25" r="4.800" ${W}/>`,
  startups: `<path d="M13 50V24.500C13 23 14 22 15.500 22H27V50Z" ${W} opacity=".72"/><path d="M27 50V15.500C27 14 28 13 29.500 13H48.500C50 13 51 14 51 15.500V50H43V42.500H35V50Z" ${W}/>
<path d="M18 29.500H22M18 36.500H22M18 43.500H22" ${line(3.4, '#c4502f')}/><path d="M34 21H37M41 21H44M34 28H37M41 28H44M34 35H37M41 35H44" ${line(3.4, '#d9603a')}/>
<path d="M45.5 57C38.5 49.5 35.5 45 35.5 40A10 10 0 0 1 55.5 40C55.5 45 52.5 49.5 45.5 57Z" fill="#23508f" stroke="#d9603a" stroke-width="3"/><circle cx="45.5" cy="40" r="3.8" ${W}/>`,
  jobs: `<path d="M24.500 21V17.500C24.500 15.300 26 14 28 14H36C38 14 39.500 15.300 39.500 17.500V21" ${line(3.8)}/>
<path d="M10 25.500C10 22.700 11.700 21 14.500 21H49.500C52.300 21 54 22.700 54 25.500V33.500C40 38.500 24 38.500 10 33.500Z" ${W}/><path d="M10 37C16 39.100 22 40.300 28 40.600V42.500C28 44 29 45 30.500 45H33.500C35 45 36 44 36 42.500V40.600C42 40.300 48 39.100 54 37V45.500C54 48.300 52.300 50 49.500 50H14.500C11.700 50 10 48.300 10 45.500Z" ${W} opacity=".82"/>`,
  camera: `<path d="M23.500 18.500L26 14.900C26.700 13.900 27.500 13.500 28.700 13.500H35.300C36.500 13.500 37.300 13.900 38 14.900L40.500 18.500H48.500C52 18.500 54 20.500 54 24V44.500C54 48 52 50 48.500 50H15.500C12 50 10 48 10 44.500V24C10 20.500 12 18.500 15.500 18.500Z" ${W}/>
<circle cx="32" cy="34" r="11.200" fill="#424956"/><circle cx="32" cy="34" r="7.600" fill="#6f7f9d"/><circle cx="29.200" cy="31" r="2.300" ${W} opacity=".85"/><circle cx="47.500" cy="25" r="2" fill="#f0a020"/>`,
  photos: `<rect width="64" height="64" fill="#7fc4f2"/><circle cx="45" cy="18" r="7" fill="#ffd95e"/><path d="M-2 46L18 24C19.500 22.400 21.500 22.400 23 24L46 50V66H-2Z" fill="#3f9e78"/><path d="M22 66L43 39C44.500 37.200 46.500 37.200 48 39L68 62V66Z" fill="#2b7a63"/><path d="M-2 56C14 50 30 55 40 58S58 60 66 57V66H-2Z" fill="#1f5f55"/>`,
  bank: `<path d="M30.600 12.600C31.500 12.100 32.500 12.100 33.400 12.600L51 22C52.200 22.700 52.400 23.300 52.400 24.300C52.400 25.500 51.700 26.200 50.500 26.200H13.500C12.300 26.200 11.600 25.500 11.600 24.300C11.600 23.300 11.800 22.700 13 22Z" ${W}/>
<path d="M18.500 31V41.500M27.500 31V41.500M36.500 31V41.500M45.500 31V41.500" ${line(4.6)}/><path d="M13.500 49H50.500" ${line(4.6)}/>`,
  calendar: `<rect width="64" height="64" fill="#fbfbfd"/><path d="M0 0H64V18H0Z" fill="#e2412f"/><path d="M20 9H44" ${line(3.4)} opacity=".9"/>`,
  company: `<path d="M32 11.500L37.900 24.100L51.600 25.900L41.500 35.400L44.100 49L32 42.300L19.900 49L22.500 35.400L12.400 25.900L26.100 24.100Z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>`,
  friends: `<circle cx="42" cy="23.500" r="7.200" ${W} opacity=".7"/><path d="M40 33.500C49 33 54.500 38 54.500 45.500C54.500 47 53.700 48 52 48H43Z" ${W} opacity=".7"/>
<circle cx="25" cy="22.500" r="8.800" ${W}/><path d="M25 34C34.500 34 41 39.300 41 47C41 49 40 50 38 50H12C10 50 9 49 9 47C9 39.300 15.500 34 25 34Z" ${W}/>`,
  settings: `${TEETH}<circle cx="32" cy="32" r="13.500" ${line(6)}/><circle cx="32" cy="32" r="4.200" ${W}/>`,
  market: `<path d="M9 53V43H20V33H31V23H55V53Z" fill="#3c2f63"/><path d="M9 43H20V33H31V23H55" ${line(4.4)}/><path d="M27 8.500L45 11.500C46.500 11.800 47.300 12.600 47.500 14L49 24L38 26L24.500 14.500C23 13 24.500 8 27 8.500Z" fill="#d8402c" transform="rotate(8 36 17)"/><circle cx="29.500" cy="14" r="2.300" ${W}/>`,
});

/** The day it is, as it is on the wall. */
function dayOn(day: number): string {
  return `<text x="32" y="51" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="32" font-weight="500" letter-spacing="-1" fill="#1d2230">${String(day)}</text>`;
}
const NO_DAY = `<path d="M16 30H18M27 30H29M38 30H40M48 30H49M16 41H18M27 41H29M38 41H40M48 41H49M16 52H18M27 52H29" ${line(5, '#4a5163')}/>`;

/** `day` is the day of the month, for the one that shows it. */
export function appPicture(app: PhoneScreen, day: number | null = null): string {
  const more = app === 'calendar' ? (day === null ? NO_DAY : dayOn(Math.round(day))) : '';
  return `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false">${PICTURES[app]}${more}</svg>`;
}
