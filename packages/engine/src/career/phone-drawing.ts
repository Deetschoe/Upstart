/**
 * The hand that holds the phone.
 *
 * It is always the player's own. No colour is in here: skin, cloth and the light on both are the
 * custom properties of `phone-light.ts`, so a new coat or a sunset draws nothing again. All that
 * is drawn differently is an arm with no sleeve on it.
 */

const drawing = (box: string, inside: string): string =>
  `<svg viewBox="${box}" aria-hidden="true" focusable="false"><defs>${nailPaint()}</defs>${inside}</svg>`;

/** In the pixels of the phone, which stands on the lower edge of the box. */
const UPRIGHT = '0 0 344 640';
/** One end of a phone on its side: the left one, and the right one is its mirror picture. */
const ASIDE = '0 0 160 360';

type Stop = readonly [at: number, paint: string, opacity?: number];
const stops = (all: readonly Stop[]): string =>
  all
    .map(
      ([at, paint, opacity]) =>
        `<stop offset="${String(at)}" style="stop-color:${paint}${opacity === undefined ? '' : `;stop-opacity:${String(opacity)}`}"/>`,
    )
    .join('');
const run = (id: string, line: readonly number[], all: readonly Stop[]): string => {
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = line;
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${String(x1)}" y1="${String(y1)}" x2="${String(x2)}" y2="${String(y2)}">${stops(all)}</linearGradient>`;
};
const spot = (id: string, at: readonly number[], all: readonly Stop[]): string => {
  const [cx = 0, cy = 0, r = 0] = at;
  return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${String(cx)}" cy="${String(cy)}" r="${String(r)}">${stops(all)}</radialGradient>`;
};

const [SKIN, LIT, DIM] = ['var(--gph-skin)', 'var(--gph-skin-lit)', 'var(--gph-skin-dim)'];
const [CLOTH, CLOTH_LIT, CLOTH_DIM] = [
  'var(--gph-cloth)',
  'var(--gph-cloth-lit)',
  'var(--gph-cloth-dim)',
];
/**
 * Nails are painted with a gradient of one colour, as the skin is with one of three. An add-on that
 * darkens web pages looks for a plain `fill` and `stroke`, and gave the hand black nails.
 */
const NAIL = 'fill="url(#gph-nail)"';
const EDGE = 'stroke="url(#gph-line)"';
/** The screen after dark, on whatever is next to it. */
const GLOW = '#c3d9ff';
const nailPaint = (): string =>
  run(
    'gph-nail',
    [0, 0, 1, 0],
    [
      [0, 'var(--gph-nail)'],
      [1, 'var(--gph-nail)'],
    ],
  ) +
  run(
    'gph-line',
    [0, 0, 1, 0],
    [
      [0, DIM],
      [1, DIM],
    ],
  );
const by = (property: string): string => `style="opacity:var(${property})"`;

/** What is seen of a hand past the end of a phone on its side. `side` is the light on it. */
function heelDrawing(hasSleeve: boolean, side: string): string {
  const heel =
    'M60 78C26 66 -8 74 -28 96C-46 116 -50 142 -60 168C-76 208 -102 242 -128 276C-160 318 -196 352 -232 388L-150 520C-94 470 -46 424 0 380L70 330Z';
  const cuff = 'M-134 262C-96 288 -62 322 -36 360C-34 364 -35 368 -38 372L-180 540L-330 440Z';
  return drawing(
    ASIDE,
    `<defs>${run(
      'gph-heel',
      [-70, 130, 20, 300],
      [
        [0, LIT],
        [0.4, SKIN],
        [1, DIM],
      ],
    )}${run(
      'gph-end',
      [-200, 330, -80, 460],
      [
        [0, CLOTH_LIT],
        [0.35, CLOTH],
        [1, CLOTH_DIM],
      ],
    )}${run(
      'gph-heel-far',
      [-70, 0, 30, 0],
      [
        [0, '#fff', 0.7],
        [1, '#fff', 0],
      ],
    )}${run(
      'gph-heel-near',
      [2, 0, -34, 0],
      [
        [0, '#000', 0.4],
        [1, '#000', 0],
      ],
    )}</defs>
<path d="${heel}" fill="url(#gph-heel)"/>
<path d="M-40 122C-24 108 -8 104 8 106M-50 168C-32 150 -14 144 6 146M-64 214C-42 194 -20 188 4 190" fill="none" ${EDGE} stroke-width="3" stroke-linecap="round" opacity=".6"/>
<path d="${heel}" fill="url(#gph-heel-far)" ${by(side)}/><path d="${heel}" fill="url(#gph-heel-near)"/>${
      hasSleeve
        ? `<path d="${cuff}" fill="url(#gph-end)"/><path d="M-146 276C-108 302 -74 336 -48 376" fill="none" stroke="${CLOTH_DIM}" stroke-width="2.500"/>`
        : ''
    }`,
  );
}

/** A thumb along the end of it, where the buttons are. */
function thumbDrawing(side: string): string {
  const thumb =
    'M-74 262C-58 226 -34 204 -8 188C10 177 30 164 46 160C62 157 72 166 71 180C70 194 58 203 44 210C24 220 8 236 -4 258C-16 282 -26 306 -44 332Z';
  const nail =
    'M44 165C56 161 67 167 67 178C66 188 57 195 47 199C39 199 34 192 34 184C34 175 37 168 44 165Z';
  return drawing(
    ASIDE,
    `<defs>${run(
      'gph-pad',
      [0, 168, 26, 232],
      [
        [0, LIT],
        [0.45, SKIN],
        [1, DIM],
      ],
    )}${run(
      'gph-pad-far',
      [-60, 200, -10, 250],
      [
        [0, '#fff', 0.7],
        [1, '#fff', 0],
      ],
    )}${run(
      'gph-pad-in',
      [-70, 296, -30, 214],
      [
        [0, '#000'],
        [1, '#fff'],
      ],
    )}<mask id="gph-pad-on" maskUnits="userSpaceOnUse" x="-100" y="140" width="200" height="210"><path d="M-100 140H100V350H-100Z" fill="url(#gph-pad-in)"/></mask></defs>
<g mask="url(#gph-pad-on)"><path d="${thumb}" fill="url(#gph-pad)"/><path d="${thumb}" fill="url(#gph-pad-far)" ${by(side)}/></g>
<path d="M8 180C14 188 16 198 12 210M16 177C21 185 23 194 20 204" fill="none" ${EDGE} stroke-width="2" stroke-linecap="round" opacity=".55"/>
<path d="${nail}" ${NAIL} ${EDGE} stroke-width="1.200"/>
<path d="M44 171C52 168 60 171 61 177" fill="none" stroke="#fff" stroke-width="2.400" stroke-linecap="round" opacity=".4"/>`,
  );
}

/** The ball of the thumb, the wrist and what is on it, all of it behind the phone. */
export function palmDrawing(hasSleeve: boolean, isWide: boolean): string {
  if (isWide) return heelDrawing(hasSleeve, '--gph-left') + heelDrawing(hasSleeve, '--gph-right');
  const arm = `M214 600C222 640 244 668 276 690C300 708 310 738 318 772L346 910H548C520 830 486 760 476 704C470 672 476 640 474 604C472 548 452 498 424 452L330 430Z`;
  const cuff = `M286 706C340 690 420 676 482 676C492 676 496 682 498 692C510 760 536 830 566 910H326C316 850 300 780 280 722C278 714 280 708 286 706Z`;
  return drawing(
    UPRIGHT,
    `<defs>${run(
      'gph-arm',
      [246, 700, 496, 640],
      [
        [0, DIM],
        [0.24, SKIN],
        [0.56, LIT],
        [0.8, SKIN],
        [1, DIM],
      ],
    )}${run(
      'gph-cuff',
      [284, 790, 536, 740],
      [
        [0, CLOTH_DIM],
        [0.28, CLOTH],
        [0.55, CLOTH_LIT],
        [0.78, CLOTH],
        [1, CLOTH_DIM],
      ],
    )}${spot(
      'gph-under',
      [286, 634, 96],
      [
        [0, '#000', 0.5],
        [0.4, '#000', 0.36],
        [1, '#000', 0],
      ],
    )}${run(
      'gph-day-l',
      [250, 700, 400, 660],
      [
        [0, '#fff', 0.7],
        [1, '#fff', 0],
      ],
    )}${run(
      'gph-day-r',
      [500, 640, 400, 670],
      [
        [0, '#fff', 0.7],
        [1, '#fff', 0],
      ],
    )}</defs>
<path d="${arm}" fill="url(#gph-arm)"/>
<path d="M404 690C426 684 452 682 470 684M330 716C348 708 366 704 384 702" fill="none" ${EDGE} stroke-width="2" stroke-linecap="round" opacity=".55"/>
<path d="${arm}" fill="url(#gph-day-l)" ${by('--gph-left')}/><path d="${arm}" fill="url(#gph-day-r)" ${by('--gph-right')}/>
<path d="${arm}" fill="url(#gph-under)"/>${
      hasSleeve
        ? `<path d="M280 712C340 692 420 678 488 676L494 694C430 694 350 710 286 730Z" fill="url(#gph-line)" opacity=".8"/>
<path d="${cuff}" fill="url(#gph-cuff)"/>
<path d="M290 742C350 722 430 708 502 708" fill="none" stroke="${CLOTH_DIM}" stroke-width="2.500"/>
<path d="M284 716C344 696 424 682 494 682" fill="none" stroke="${CLOTH_LIT}" stroke-width="2" opacity=".8"/>
<path d="M352 770C366 800 372 840 378 900M452 748C466 790 484 830 502 890" fill="none" stroke="${CLOTH_DIM}" stroke-width="3" stroke-linecap="round" opacity=".6"/>`
        : ''
    }`,
  );
}

/** Where each fingertip comes round the edge: its middle, half its height, and how far it gets. */
const TIPS = Object.freeze([
  [322, 27, 11],
  [379, 29, 14],
  [437, 28, 13],
  [490, 24, 9],
] as const);

/** Four fingertips round the far edge and the thumb along the near one, in front of the case. */
export function fingersDrawing(isWide: boolean): string {
  if (isWide) return thumbDrawing('--gph-left') + thumbDrawing('--gph-right');
  const n = (value: number): string => value.toFixed(1);
  const tips = TIPS.map(([y, half, reach], at) => {
    const finger = `M-14 ${n(y - half)}C-2 ${n(y - half - 1)} ${n(reach)} ${n(y - half * 0.72)} ${n(reach + 1)} ${n(y - 1)}C${n(reach + 1)} ${n(y + half * 0.7)} -2 ${n(y + half + 1)} -14 ${n(y + half)}C-30 ${n(y + half - 1)} -37 ${n(y + half * 0.5)} -37 ${n(y + 1)}C-37 ${n(y - half * 0.5)} -30 ${n(y - half + 1)} -14 ${n(y - half)}Z`;
    const wide = half * 0.56;
    const nail = `M-17 ${n(y - wide)}C-8 ${n(y - wide - 2)} ${n(reach - 6)} ${n(y - wide)} ${n(reach - 3)} ${n(y - 1)}C${n(reach - 6)} ${n(y + wide)} -8 ${n(y + wide + 1)} -17 ${n(y + wide - 1)}C-22 ${n(y + wide * 0.5)} -22 ${n(y - wide * 0.5)} -17 ${n(y - wide)}Z`;
    const id = `gph-tip-${String(at)}`;
    return `<defs>${run(
      id,
      [0, y - half, 0, y + half],
      [
        [0, SKIN],
        [0.3, LIT],
        [0.66, SKIN],
        [1, DIM],
      ],
    )}</defs>
<path d="${finger}" fill="url(#${id})"/><path d="${finger}" fill="url(#gph-round)"/>
<path d="${nail}" ${NAIL}/><path d="${nail}" fill="none" ${EDGE} stroke-width="1.200" opacity=".55"/>
<path d="M-14 ${n(y - wide + 5)}C-6 ${n(y - wide + 3)} 0 ${n(y - wide + 5)} ${n(reach - 8)} ${n(y - 5)}" fill="none" stroke="#fff" stroke-width="2.400" stroke-linecap="round" opacity=".38"/>
<path d="${finger}" fill="url(#gph-round-l)" ${by('--gph-left')}/><path d="${finger}" fill="url(#gph-lamp-l)" ${by('--gph-glow')}/>`;
  }).join('');
  const thumb =
    'M349 268C372 266 386 284 389 312C392 346 402 372 418 400C442 440 466 500 473 560C476 590 474 618 474 640H350C349 560 350 500 349 452C348 420 340 396 333 370C326 342 322 318 324 298C326 280 335 269 349 268Z';
  const nail =
    'M342 279C352 274 364 277 369 288C373 299 374 312 372 324C362 330 348 330 338 326C333 312 332 290 342 279Z';
  return drawing(
    UPRIGHT,
    `<defs>${run(
      'gph-round',
      [-38, 0, 14, 0],
      [
        [0, DIM, 0.95],
        [0.42, DIM, 0],
        [0.86, DIM, 0],
        [1, DIM, 0.5],
      ],
    )}${run(
      'gph-round-l',
      [-38, 0, 0, 0],
      [
        [0, '#fff', 0.8],
        [1, '#fff', 0],
      ],
    )}${run(
      'gph-lamp-l',
      [16, 0, -14, 0],
      [
        [0, GLOW, 0.8],
        [1, GLOW, 0],
      ],
    )}${run(
      'gph-thumb',
      [338, 470, 474, 420],
      [
        [0, DIM],
        [0.2, SKIN],
        [0.52, LIT],
        [0.78, SKIN],
        [1, DIM],
      ],
    )}${run(
      'gph-tip',
      [322, 316, 392, 304],
      [
        [0, DIM, 0.75],
        [0.24, DIM, 0],
        [0.74, DIM, 0],
        [1, DIM, 0.85],
      ],
    )}${run(
      'gph-fold',
      [0, 400, 0, 320],
      [
        [0, '#000'],
        [1, '#fff'],
      ],
    )}${run(
      'gph-thumb-r',
      [478, 460, 400, 480],
      [
        [0, '#fff', 0.8],
        [1, '#fff', 0],
      ],
    )}${run(
      'gph-lamp-r',
      [324, 0, 362, 0],
      [
        [0, GLOW, 0.9],
        [0.4, GLOW, 0.3],
        [1, GLOW, 0],
      ],
    )}${spot(
      'gph-shine',
      [354, 292, 30],
      [
        [0, '#fff', 0.5],
        [1, '#fff', 0],
      ],
    )}${run(
      'gph-shade',
      [0, 560, 0, 640],
      [
        [0, '#fff'],
        [1, '#000'],
      ],
    )}<mask id="gph-into" maskUnits="userSpaceOnUse" x="300" y="240" width="220" height="420"><path d="M300 240H520V660H300Z" fill="url(#gph-shade)"/></mask><mask id="gph-end-only" maskUnits="userSpaceOnUse" x="300" y="240" width="220" height="420"><path d="M300 240H520V660H300Z" fill="url(#gph-fold)"/></mask></defs>
${tips}
<g mask="url(#gph-into)"><path d="${thumb}" fill="url(#gph-thumb)"/></g><g mask="url(#gph-end-only)"><path d="${thumb}" fill="url(#gph-tip)"/></g>
<path d="M352 384C364 378 380 376 394 380M358 394C370 389 384 388 396 391" fill="none" ${EDGE} stroke-width="2" stroke-linecap="round" opacity=".6"/>
<path d="${nail}" ${NAIL}/><path d="${nail}" fill="url(#gph-shine)"/><path d="${nail}" fill="none" ${EDGE} stroke-width="1.300" opacity=".6"/>
<g mask="url(#gph-into)"><path d="${thumb}" fill="url(#gph-thumb-r)" ${by('--gph-right')}/><path d="${thumb}" fill="url(#gph-lamp-r)" ${by('--gph-glow')}/></g>`,
  );
}
