/**
 * What a phone is spared, decided once when the game starts.
 *
 * A browser on a phone shuts a page that takes more than about a gigabyte, and counts everything:
 * the city's corners, what the graphics card holds, canvases, sounds. A computer has room for all
 * of it, and gets the numbers it always had. The adaptive quality and the picture setting work
 * inside these limits and are not told about them.
 */

import { touchMode } from '../input/touch-mode.js';

export interface DeviceProfile {
  readonly isPhone: boolean;
  /** Most pixels of the picture to one of the page. */
  readonly pixelRatio: number;
  /** Samples a pixel, which smooth the edges. */
  readonly samples: number;
  readonly shadowMapPx: number;
  /** A square of the outer city nearer than the first comes, one farther than the second goes. */
  readonly nearM: readonly [comes: number, goes: number];
  readonly farM: readonly [comes: number, goes: number];
  /** Downloads of the city at a time. Each is unpacked in memory of its own. */
  readonly downloads: number;
  /** Where the simplest copy of a square takes over when there is none in between, else `null`. */
  readonly farCopyM: number | null;
  /** Whether the processor forgets what the graphics card has and nobody asks for again. */
  readonly forgets: boolean;
  /** The longest side of a painted picture. */
  readonly paintPx: number;
  /** Metres to a pixel of the city on the map. */
  readonly mapM: number;
  /** Sounds are unpacked at so many samples a second. */
  readonly soundHz: number;
  /** Frames closer together than this are left out, which keeps a phone of 120 Hz cool. */
  readonly leastFrameMs: number;
  /** The same behind a menu that stops the world. */
  readonly pausedFrameMs: number;
}

export interface Device {
  /** Played with fingers from the start. */
  readonly isTouch: boolean;
  /** The short side of the screen, in the pixels of the page. */
  readonly shortSide: number;
  /** What the browser admits to, in gigabytes. Safari and Firefox do not. */
  readonly memoryGb: number | undefined;
}

/** What it always was. */
const COMPUTER: DeviceProfile = Object.freeze({
  isPhone: false,
  pixelRatio: 2,
  samples: 4,
  shadowMapPx: 2048,
  nearM: Object.freeze([1150, 1450] as const),
  farM: Object.freeze([4300, 5200] as const),
  downloads: 5,
  farCopyM: null,
  forgets: false,
  paintPx: 2048,
  mapM: 5,
  soundHz: 32_000,
  leastFrameMs: 0,
  pausedFrameMs: 0,
});

const PHONE: DeviceProfile = Object.freeze({
  isPhone: true,
  pixelRatio: 1.5,
  samples: 2,
  shadowMapPx: 1024,
  nearM: Object.freeze([850, 1050] as const),
  // The haze has closed at 3,500 m.
  farM: Object.freeze([3500, 4100] as const),
  downloads: 3,
  farCopyM: 780,
  forgets: true,
  paintPx: 1024,
  mapM: 8,
  soundHz: 24_000,
  leastFrameMs: 10,
  pausedFrameMs: 60,
});

/** The largest tablets are 1032 wide. What is larger is a computer with a screen one can touch. */
const TABLET_PX = 1100;
/** Up to this much memory, and every megabyte counts. */
const SMALL_GB = 3;
/** Shorter than any tablet: a phone, which shows a house a third as large as a computer does. */
const HAND_PX = 600;
/** What a simpler house leaves out is smaller there at 540 m than on a computer at 1500. */
const IN_HAND = Object.freeze({
  nearM: Object.freeze([620, 780] as const),
  farCopyM: 540,
});

export function profileFor({ isTouch, shortSide, memoryGb }: Device): DeviceProfile {
  if (!isTouch || shortSide > TABLET_PX) return COMPUTER;
  const isSmall = memoryGb !== undefined && memoryGb <= SMALL_GB;
  return Object.freeze({
    ...PHONE,
    ...(shortSide < HAND_PX ? IN_HAND : {}),
    ...(isSmall ? { pixelRatio: 1.25, downloads: 2 } : {}),
  });
}

let shared: DeviceProfile | null = null;

/** The one of this device. A keyboard that is plugged in later does not change it. */
export function deviceProfile(): DeviceProfile {
  // The tests of the world run without a page.
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return COMPUTER;
  shared ??= profileFor({
    isTouch: touchMode().active,
    shortSide: Math.min(window.screen.width, window.screen.height),
    memoryGb: (window.navigator as { readonly deviceMemory?: number }).deviceMemory,
  });
  return shared;
}
