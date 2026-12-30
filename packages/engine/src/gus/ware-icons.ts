/** The twelve things as drawings, for the chalk card and the till. On a 48 by 48 square. */

import type { WareId } from './wares.js';

const LEAF = '#4d7a35';

const ICONS: Readonly<Record<WareId, string>> = Object.freeze({
  tomato:
    '<ellipse cx="24" cy="28" rx="17" ry="14" fill="#a92a22"/><ellipse cx="17" cy="27" rx="9.5" ry="12" fill="#cf4434"/><ellipse cx="31" cy="27" rx="9.5" ry="12" fill="#c13a2d"/><ellipse cx="24" cy="28" rx="8" ry="12.5" fill="#dd5a41"/><ellipse cx="15" cy="22" rx="3.5" ry="2.3" fill="#ffd9c4"/><path d="M24 17l-9-4 7-1 1-6h3l1 6 7 1-8 4 3 5-5-3-6 3z" fill="#4d7a35"/>',
  avocado:
    '<path d="M24 4c8 0 8 9 11 15 6 13-1 25-11 25S7 32 13 19c3-6 3-15 11-15z" fill="#35491f"/><path d="M24 8c5 0 6 8 8 13 5 11 0 19-8 19s-13-8-8-19c2-5 3-13 8-13z" fill="#c7d57a"/><circle cx="24" cy="29" r="7" fill="#7a4a26"/><circle cx="22" cy="27" r="2" fill="#b98558"/>',
  strawberries:
    '<path d="M4 38h40l-3 6H7z" fill="#d2c19a"/><g fill="#cb2a35"><path d="M13 37C7 32 5 24 8 21s8-3 10 0 1 11-5 16z"/><path d="M35 37c6-5 8-13 5-16s-8-3-10 0-1 11 5 16z"/><path d="M24 35c-6-5-8-14-5-18s7-3 10 0 1 13-5 18z"/></g><g fill="#4d7a35"><path d="M8 21l5-4 5 4-5 2zM30 21l5-4 5 4-5 2zM18 16l6-5 6 5-6 3z"/></g><g fill="#ffe0a0"><circle cx="22" cy="23" r="1"/><circle cx="26" cy="26" r="1"/><circle cx="12" cy="28" r="1"/><circle cx="36" cy="28" r="1"/></g>',
  sourdough:
    '<ellipse cx="24" cy="28" rx="20" ry="13" fill="#8f5626"/><ellipse cx="24" cy="25" rx="19" ry="12" fill="#c98842"/><path d="M12 28c5-9 17-12 25-9-7 1-17 4-25 9z" fill="#f2d7a4"/><path d="M12 28c6-6 17-9 25-9" stroke="#8f5626" stroke-width="1.5" fill="none"/>',
  eggs: '<g stroke="#7a5a3c" stroke-width="1"><ellipse cx="12" cy="24" rx="7" ry="9.5" fill="#e9c9a4"/><ellipse cx="24" cy="24" rx="7" ry="9.5" fill="#f8efdc"/><ellipse cx="36" cy="24" rx="7" ry="9.5" fill="#bfd4cf"/></g><path d="M2 27h44l-4 14H6z" fill="#7d8b86"/><path d="M8 33h32" stroke="#5d6a66" stroke-width="2"/>',
  olive:
    '<ellipse cx="24" cy="34" rx="20" ry="7" fill="#e6e0cf"/><ellipse cx="24" cy="32" rx="19" ry="6" fill="#fffaf0"/><path d="M13 30L37 8" stroke="#d2b27a" stroke-width="2"/><ellipse cx="23" cy="24" rx="9" ry="7.5" fill="#7f9440"/><circle cx="29" cy="22" r="2.6" fill="#c8372d"/><ellipse cx="19" cy="21" rx="2.5" ry="1.5" fill="#c3d28a"/>',
  sandwich:
    '<path d="M5 37L24 9l19 28z" fill="#b87b3c"/><path d="M8 36L24 13l16 23z" fill="#f2dcae"/><path d="M4 37h40v3H4z" fill="#7fae4a"/><path d="M6 40h36v3H6z" fill="#d98a7a"/><path d="M8 43h32v3H8z" fill="#c98842"/><path d="M24 2v12" stroke="#d2b27a" stroke-width="2"/><circle cx="24" cy="4" r="3" fill="#6f8f3a"/>',
  cheese:
    '<path d="M4 26L36 12l8 12v2z" fill="#f7de92"/><path d="M4 26h40v14H4z" fill="#eec45c"/><path d="M44 24v16h-3V25z" fill="#b5733a"/><g fill="#c99a38"><circle cx="13" cy="33" r="3.5"/><circle cx="26" cy="31" r="2.5"/><circle cx="33" cy="36" r="3"/></g>',
  juice:
    '<path d="M20 5h8v6c0 3 5 5 5 10v20c0 2-1 3-3 3H18c-2 0-3-1-3-3V21c0-5 5-7 5-10z" fill="#6fa83c"/><path d="M19 3h10v5H19z" fill="#f6f2e6" stroke="#8a8a7a" stroke-width="1"/><path d="M15 25h18v11H15z" fill="#fffaf0"/><path d="M24 27c4 0 5 4 0 7-5-3-4-7 0-7z" fill="#4d7a35"/>',
  oatMilk:
    '<path d="M14 16h20v28H14z" fill="#f8f4e8" stroke="#8d9aa3" stroke-width="1"/><path d="M14 16l4-9h12l4 9z" fill="#7ea6c4"/><path d="M18 3h12v4H18z" fill="#f8f4e8" stroke="#8d9aa3" stroke-width="1"/><path d="M14 38h20v6H14z" fill="#7ea6c4"/><path d="M24 20c5 5 4 11 0 15-4-4-5-10 0-15z" fill="#c99a4e"/><path d="M24 22v12" stroke="#8a6430" stroke-width="1.2"/>',
  ice: '<path d="M8 16L25 8l16 8-16 9z" fill="#eefaff"/><path d="M8 16l17 9v19L8 34z" fill="#a9d8ea"/><path d="M41 16l-16 9v19l16-10z" fill="#c9e9f4"/><path d="M12 22l5 3v7" stroke="#fff" stroke-width="2.5" fill="none"/><ellipse cx="35" cy="44" rx="8" ry="2" fill="#a9d8ea"/>',
  wine: '<path d="M20 2h8v13c0 3 5 4 5 9v19c0 2-1 3-3 3H18c-2 0-3-1-3-3V24c0-5 5-6 5-9z" fill="#26382b"/><path d="M20 2h8v8h-8z" fill="#8f2430"/><path d="M15 26h18v12H15z" fill="#f3ead2"/><path d="M17 34c3-4 4 0 7-2s4 0 7-2" stroke="#3f6f9c" stroke-width="2" fill="none"/>',
});

const svg = (inside: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${inside}</svg>`;

export const wareIcon = (ware: WareId): string => svg(ICONS[ware]);

export const BASKET_ICON = svg(
  '<path d="M8 22C10 4 38 4 40 22" fill="none" stroke="#a9763c" stroke-width="4"/><path d="M4 21h40l-5 23H9z" fill="#c79352"/><path d="M6 28h36M8 36h32" stroke="#8a5a30" stroke-width="2.5"/><path d="M16 21l2 23M32 21l-2 23M24 21v23" stroke="#8a5a30" stroke-width="2"/>',
);

/** Four payments. All of them are today. */
export const PLAN_ICON = svg(
  '<rect x="5" y="8" width="38" height="36" rx="5" fill="#fffaf0" stroke="#2c2a2b" stroke-width="2.5"/><path d="M5 13a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v5H5z" fill="#c8372d"/><path d="M14 3v9M34 3v9" stroke="#2c2a2b" stroke-width="3.5" stroke-linecap="round"/><rect x="17" y="23" width="14" height="14" rx="3" fill="#f2c65a"/><g fill="#2c2a2b"><circle cx="21" cy="27" r="1.7"/><circle cx="27" cy="27" r="1.7"/><circle cx="21" cy="33" r="1.7"/><circle cx="27" cy="33" r="1.7"/></g>',
);

export const GRAPE_ICON = svg(
  '<path d="M24 22c0-8 3-13 9-16" stroke="#7a5a3c" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="24" cy="31" r="12" fill="#6a3568"/><ellipse cx="20" cy="26" rx="3.5" ry="2.5" fill="#c79ac4"/>',
);

/**
 * Whoever is next in the queue, from the nose up. `data-mood` on what holds it goes from 0 to 3,
 * and the style sheet of the till does the rest.
 */
export const SHOPPER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
<path d="M18 122c2-22 26-30 62-30s60 8 62 30z" fill="#4a6fa5"/>
<path d="M36 60C30 14 58 4 82 4s50 12 43 58c-3 24 2 34 8 44H28c6-12 10-22 8-46z" fill="#3a2a22"/>
<ellipse cx="80" cy="62" rx="36" ry="42" fill="#c98f66"/>
<path d="M44 50c2-26 20-34 38-34s34 10 34 34c-10-12-18-17-28-18-12 10-30 14-44 18z" fill="#3a2a22"/>
<g class="gus-brows" stroke="#2a1d17" stroke-width="4" stroke-linecap="round"><path d="M55 49q9-5 17-1"/><path d="M89 48q9-4 17 1"/></g>
<g class="gus-eyes"><ellipse cx="64" cy="61" rx="9" ry="8" fill="#fff"/><ellipse cx="97" cy="61" rx="9" ry="8" fill="#fff"/><circle class="gus-pupil" cx="64" cy="63" r="4.2" fill="#1c1a1c"/><circle class="gus-pupil" cx="97" cy="63" r="4.2" fill="#1c1a1c"/></g>
<path d="M79 64q-6 11 2 13" stroke="#9a6440" stroke-width="3" fill="none" stroke-linecap="round"/>
<ellipse class="gus-mouth" cx="81" cy="89" rx="9" ry="2" fill="#5a1f22"/>
<g class="gus-hands" fill="#d79c72"><ellipse cx="52" cy="98" rx="14" ry="19" transform="rotate(18 52 98)"/><ellipse cx="110" cy="98" rx="14" ry="19" transform="rotate(-18 110 98)"/></g>
</svg>`;
