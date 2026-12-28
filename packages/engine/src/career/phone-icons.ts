/**
 * The picture on each app's tile, in its own colour.
 *
 * Little printed things rather than signs: paper, one dark line, and one or two flat colours, on
 * a square of 64. The line drawings of `ui/icons.ts` stand for the same apps where there is only
 * room for a line.
 */

import { BRIDGE, INK, PAPER } from '../ui/paper.js';
import type { PhoneScreen } from './phone-app.js';

const GOLD = '#ffcf4a';
const SEA = '#8cc6d3';
const LEAF = '#7fb27d';

const L = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;

const PICTURES: Readonly<Record<PhoneScreen, string>> = Object.freeze({
  messages: `<path d="M29 14C39 12.600 49 13 55 15C57 21 57 27 55 33L55 41L48 35.500C42 36 35 36 29 35C27 28 27 20 29 14Z" fill="${GOLD}" ${L}/>
<path d="M9 23C19 21.500 30 21.500 41 23C43 30 43 37 41 44C35 45.500 28 46 22 45.500L12 53L13 45C11 45 10 44.500 9 44C7 37 7 30 9 23Z" fill="${PAPER}" ${L}/>
<circle cx="17" cy="34" r="2.700" fill="${INK}"/><circle cx="25" cy="34" r="2.700" fill="${INK}"/><circle cx="33" cy="34" r="2.700" fill="${INK}"/>`,
  map: `<path d="M8 17L24 11L41 17L56 11V47L41 53L24 47L8 53Z" fill="${PAPER}" ${L}/>
<path d="M24 11L41 17V32C35 36 29 34 24 38Z" fill="${LEAF}"/><path d="M8 40C16 36 20 42 24 38V47L8 53Z" fill="${SEA}"/>
<path d="M41 45C46 42 51 44 56 40V47L41 53Z" fill="${SEA}"/>
<path d="M8 17L24 11L41 17L56 11V47L41 53L24 47L8 53ZM24 11V47M41 17V53" fill="none" ${L}/>
<path d="M42 41C34 32 31 27 31 21.500A11 11 0 0 1 53 21.500C53 27 50 32 42 41Z" fill="${BRIDGE}" ${L}/><circle cx="42" cy="21.500" r="4" fill="${PAPER}"/>`,
  startups: `<path d="M11 54V25L31 18V54Z" fill="${PAPER}" ${L}/><path d="M31 54V11L53 20V54Z" fill="${GOLD}" ${L}/>
<path d="M17 31H25M17 38.500H25M17 46H25M38 26H46M38 34H46" fill="none" ${L}/><path d="M38 54V43H46V54" fill="${INK}"/><path d="M7 54H57" ${L}/>`,
  jobs: `<path d="M24 21V15C24 12 40 12 40 15V21" fill="none" stroke="${INK}" stroke-width="3.400"/>
<path d="M9 22C24 20.500 40 20.500 55 22C56 32 56 42 55 51C40 52.500 24 52.500 9 51C8 42 8 32 9 22Z" fill="${PAPER}" ${L}/>
<path d="M9 22C24 20.500 40 20.500 55 22C55.500 27 55.600 31 55.600 35C40 39.500 24 39.500 8.400 35C8.400 31 8.500 27 9 22Z" fill="${GOLD}" ${L}/>
<path d="M28 33H36V42H28Z" fill="${BRIDGE}" ${L}/>`,
  camera: `<path d="M22 19L26 12H38L42 19" fill="${GOLD}" ${L}/>
<path d="M8 20C24 18.500 40 18.500 56 20C57 30 57 41 56 51C40 52.500 24 52.500 8 51C7 41 7 30 8 20Z" fill="${PAPER}" ${L}/>
<circle cx="32" cy="35" r="12" fill="${INK}"/><circle cx="32" cy="35" r="7.500" fill="${SEA}"/><circle cx="29.500" cy="32" r="2.400" fill="#fff"/><circle cx="49" cy="27" r="2.400" fill="${BRIDGE}"/>`,
  photos: `<path d="M21 10L56 17L49 49L14 42Z" fill="${GOLD}" ${L}/><path d="M8 18L44 14L48 50L12 54Z" fill="${PAPER}" ${L}/>
<path d="M13 22.500L40 19.500L42.500 41L15.500 44Z" fill="${SEA}"/><path d="M15 40L23 31L30 37.500L35 32L42 38.500L42.500 41L15.500 44Z" fill="${LEAF}"/><circle cx="33.500" cy="26" r="3.200" fill="${GOLD}"/>
<path d="M13 22.500L40 19.500L42.500 41L15.500 44Z" fill="none" ${L}/>`,
  bank: `<path d="M9 45C9 41 37 41 37 45V51C37 56 9 56 9 51Z" fill="${GOLD}" ${L}/><path d="M9 37C9 33 37 33 37 37V43C37 48 9 48 9 43Z" fill="${GOLD}" ${L}/>
<ellipse cx="23" cy="36" rx="14" ry="4.800" fill="#ffe28d" ${L}/><circle cx="41" cy="23" r="14" fill="${PAPER}" ${L}/>
<path d="M45.500 18.500C43 15.500 36 16 36 20C36 24.500 46 22 46 26.500C46 30.500 38.500 30.500 36 27.500M41 13.500V32.500" fill="none" ${L}/>`,
  calendar: `<path d="M10 16C25 14.500 39 14.500 54 16C55 28 55 41 54 53C39 54.500 25 54.500 10 53C9 41 9 28 10 16Z" fill="${PAPER}" ${L}/>
<path d="M10 16C25 14.500 39 14.500 54 16L54.500 27H9.500Z" fill="${BRIDGE}" ${L}/><path d="M21 10V19M43 10V19" ${L}/>`,
  company: `<path d="M32 8L39 23L55 25L43 36L46 53L32 45L18 53L21 36L9 25L25 23Z" fill="${GOLD}" ${L}/>`,
  friends: `<circle cx="43" cy="22" r="9.500" fill="${GOLD}" ${L}/><path d="M28 53C28 40 35 36 43 36C52 36 58 41 58 53Z" fill="${GOLD}" ${L}/>
<circle cx="23" cy="26" r="10.500" fill="${PAPER}" ${L}/><path d="M6 54C6 45 13 40.500 23 40.500C33 40.500 40 45 40 54Z" fill="${PAPER}" ${L}/>
<path d="M19 25V26.500M27 25V26.500M19 30.500C21 33 25 33 27 30.500" fill="none" ${L}/>`,
  settings: `<path d="M28 8H36L37.500 15L43 17.500L49.500 13.500L54.500 19.500L50.500 25.500L52 31.500L58 34L56 42L49 42.500L45.500 47L47 54L39.500 57L35 51.500H29L24.500 57L17 54L18.500 47L15 42.500L8 42L6 34L12 31.500L13.500 25.500L9.500 19.500L14.500 13.500L21 17.500L26.500 15Z" fill="${PAPER}" ${L}/><circle cx="32" cy="34" r="8.500" fill="${GOLD}" ${L}/>`,
});

/** On the wallpaper the date is the picture, as it is on the wall. */
function dayOn(day: number): string {
  return `<text x="32" y="47" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="20" font-weight="800" letter-spacing="-1" fill="${INK}">${String(day)}</text>`;
}
const NO_DAY = `<path d="M18 36H24M29 36H35M40 36H46M18 45H24M29 45H35" fill="none" ${L}/>`;

/** `day` is the day of the month, for the one that shows it. */
export function appPicture(app: PhoneScreen, day: number | null = null): string {
  const more = app === 'calendar' ? (day === null ? NO_DAY : dayOn(Math.round(day))) : '';
  return `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false">${PICTURES[app]}${more}</svg>`;
}
