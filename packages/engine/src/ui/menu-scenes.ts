/**
 * The postcards on the first screen, drawn in the same dark line as the icons.
 *
 * Each shows the one thing its mode is: somebody with a bag looking up at an office, neighbours
 * with something to say to each other, and a drive over the bridge in company.
 */

import { INK, PAPER } from './paper.js';

const OPEN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 140" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">`;

/** A house with a gable and a bay window, its left foot on the slope at `x`, `y`. */
function house(x: number, y: number, wall: string, trim: string): string {
  return `<g transform="translate(${String(x)} ${String(y)})"><path d="M0 0v-52l21-22 21 22V0z" fill="${wall}"/><path d="M-3-51l24-25 24 25" /><path d="M14-56a7 7 0 0 1 14 0v5H14z" fill="${trim}"/><path d="M5-42h20v18H5z" fill="${PAPER}"/><path d="M12-42v18M18-42v18M4-24h22" /><path d="M29 0v-19h9V0" fill="${trim}"/><path d="M6-17h15V-5H6z" fill="${PAPER}"/></g>`;
}

/** Seen from the side, its left bumper at `x` on the deck of the bridge. */
function car(x: number, paint: string): string {
  return `<g transform="translate(${String(x - 104)} 0)"><path d="M104 81v-9q0-3 4-4l6-9q1-2 4-2h15q3 0 5 2l7 9q6 1 6 5v8z" fill="${paint}"/><path d="M117 67l4-6h11l5 6z" fill="${PAPER}" stroke-width="1.8"/><circle cx="115" cy="81" r="5" fill="${INK}"/><circle cx="140" cy="81" r="5" fill="${INK}"/></g>`;
}

function windows(x: number, y: number, columns: number, rows: number, lit: number): string {
  let marks = '';
  for (let index = 0; index < columns * rows; index += 1) {
    const left = x + (index % columns) * 11;
    const top = y + Math.floor(index / columns) * 13;
    marks += `<path d="M${String(left)} ${String(top)}h5v6h-5z" fill="${index === lit ? '#ffcf5c' : PAPER}" stroke-width="1.4"/>`;
  }
  return marks;
}

export const CAREER_SCENE = `${OPEN}
<path d="M0 0h210v140H0z" fill="#f4b183" stroke="none"/><circle cx="62" cy="52" r="21" fill="#ffe2a0" stroke="none"/>
<path d="M0 88q34-16 70-7t62-6v65H0z" fill="#d98d6c" stroke="none"/>
<path d="M98 126V44l17-11 17 11v82z" fill="#5f8fa8"/>${windows(104, 52, 2, 5, -1)}
<path d="M137 126V14h45v112z" fill="#2f6c86"/><path d="M151 14V5M168 14V8"/>${windows(144, 24, 3, 6, 7)}
<path d="M153 126v-20h14v20" fill="#ffcf5c"/>
<path d="M-4 126h218v18H-4z" fill="#59627a"/><path d="M8 134h16M40 134h16M72 134h16M104 134h16M136 134h16M168 134h16" stroke="${PAPER}" stroke-width="2"/>
<circle cx="58" cy="83" r="6.5" fill="#8a5337"/><path d="M52 92q6-3 12 0l2 17H50z" fill="#b23a24"/><path d="M54 109l-4 16M62 109l5 15"/><path d="M64 95l7 11"/><path d="M65 106h13v10H65z" fill="#f0c34e"/><path d="M69 106v-3h5v3"/>
</svg>`;

export const STORY_SCENE = `${OPEN}
<path d="M0 0h210v140H0z" fill="#9fd0d3" stroke="none"/><path d="M0 70q40-22 86-10t124-14v94H0z" fill="#7fb7a4" stroke="none"/>
${house(12, 128, '#e9a13b', '#b23a24')}${house(82, 122, '#d9697a', '#2f6c86')}${house(152, 116, '#5a9c86', '#e9a13b')}
<path d="M-4 128l218-14v30H-4z" fill="#59627a"/>
<path d="M48 12h42q6 0 6 6v13q0 6-6 6H70l-9 10 1-10H48q-6 0-6-6V18q0-6 6-6z" fill="${PAPER}"/><path d="M54 22h29M54 29h18"/>
<path d="M126 7h28q6 0 6 6v10q0 6-6 6h-5l1 9-9-9h-15q-6 0-6-6V13q0-6 6-6z" fill="#ffcf5c"/><path d="M133 18h.1M140 18h.1M147 18h.1" stroke-width="4"/>
</svg>`;

export const FREE_SCENE = `${OPEN}
<path d="M0 0h210v140H0z" fill="#8fc6dc" stroke="none"/><path d="M0 84q30-24 62-18t52 18z" fill="#6fa07b" stroke="none"/><path d="M0 84h210v56H0z" fill="#2f6c86" stroke="none"/>
<path d="M18 100h20M58 110h26M150 106h30M184 96h16" stroke="#8fc6dc" stroke-width="2.4"/>
<path d="M-4 40Q34 92 76 16q46 92 110 0 12 26 30 42" stroke="#b23a24" stroke-width="3.4"/>
<path d="M18 66v16M34 66v16M50 56v26M98 54v28M114 68v14M130 72v10M146 66v16M162 52v30M204 48v34" stroke="#b23a24" stroke-width="1.8"/>
<path d="M69 126V12h14v114zM179 126V12h14v114z" fill="#cf4a2e"/><path d="M69 30h14M69 48h14M179 30h14M179 48h14"/>
<path d="M-4 82h218v9H-4z" fill="#cf4a2e"/>
${car(108, '#ffcf5c')}${car(20, '#5a9c86')}
<path d="M160 24h22q5 0 5 5M153 32q0-7 8-7h11q10 0 12 8l22 2v4l-24 2q-4 3-10 3h-10q-9 0-9-7z" transform="translate(-22 -4) scale(.82)" fill="#d9697a"/><path d="M106 14h34M123 14v4"/>
<path d="M-4 128q22-14 44-5t48-4 50 5 40-5 36 6v20H-4z" fill="${PAPER}" stroke="none" opacity=".92"/>
</svg>`;
