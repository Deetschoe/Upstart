import { describe, expect, it } from 'vitest';

import { MODE_NAMES, entryLook, type MenuProgress } from './main-menu.js';
import { padLabels } from '../input/gamepad.js';
import { keyFace } from './key-picture.js';
import {
  BRIDGE,
  FOCUS,
  FOG,
  INK,
  INK_SOFT,
  PAPER,
  PAPER_SHADE,
  PARK,
  WELL_OVER,
  keyboardCover,
} from './paper.js';
import { pauseLook } from './pause-menu.js';

function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5]
    .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(a: string, b: string): number {
  const [dark = 0, light = 0] = [luminance(a), luminance(b)].sort((one, two) => one - two);
  return (light + 0.05) / (dark + 0.05);
}

/** The colour of a veil, `rgba(r,g,b,a)`, with a plain ground behind it. */
function over(veil: string, ground: string): string {
  const parts = (veil.match(/[\d.]+/g) ?? []).map(Number);
  const alpha = parts[3] ?? 1;
  const mixed = [1, 3, 5].map((at, index) => {
    const behind = Number.parseInt(ground.slice(at, at + 2), 16);
    return Math.round((parts[index] ?? 0) * alpha + behind * (1 - alpha));
  });
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

describe('the paper', () => {
  it('can be read in every ink that is used on it', () => {
    for (const ink of [INK, INK_SOFT, BRIDGE, PARK]) {
      expect(contrast(ink, PAPER)).toBeGreaterThanOrEqual(4.5);
    }
    for (const ink of [INK, INK_SOFT]) {
      expect(contrast(ink, PAPER_SHADE)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('stays readable where the paper is thin, over the darkest night and the brightest day', () => {
    for (const street of ['#000000', '#ffffff']) {
      expect(contrast(INK, over(FOG, street))).toBeGreaterThanOrEqual(4.5);
    }
    for (const ink of [INK, INK_SOFT]) {
      expect(contrast(ink, over(WELL_OVER, PAPER))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('shows what is in focus on either ground, and on the ink', () => {
    for (const ground of [PAPER, PAPER_SHADE, INK]) {
      expect(contrast(FOCUS, ground)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('keyFace', () => {
  it('draws the four face buttons as coloured symbols that can be read on the cap', () => {
    const { south, east, west, north } = padLabels('dualsense');
    for (const name of [south, east, west, north]) {
      const { text, colour } = keyFace(name);
      expect(text).toHaveLength(1);
      expect(colour).not.toBeNull();
      expect(contrast(colour ?? INK, INK)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('leaves every other key as it is called', () => {
    expect(keyFace('Space')).toEqual({ text: 'Space', colour: null });
    expect(keyFace('R2')).toEqual({ text: 'R2', colour: null });
    expect(keyFace('constructor')).toEqual({ text: 'constructor', colour: null });
  });
});

describe('the choices as pictures', () => {
  const NEW: MenuProgress = { career: null, story: null, isNew: true };

  it('gives the two modes a card each', () => {
    expect(entryLook('career', NEW)).toMatchObject({ kind: 'poster', name: MODE_NAMES.career });
    expect(entryLook('free', NEW)).toMatchObject({ kind: 'poster', name: MODE_NAMES.free });
  });

  it('keeps the older story as a smaller choice', () => {
    expect(entryLook('story', NEW)).toMatchObject({ kind: 'slip', name: MODE_NAMES.story });
  });

  it('puts on each card what is in the pocket of that mode', () => {
    const played: MenuProgress = {
      career: null,
      story: null,
      isNew: false,
      onlineMoney: '$1,840',
    };
    expect(entryLook('career', played)).toMatchObject({ money: '$240' });
    expect(entryLook('free', played)).toMatchObject({ money: '$1,840' });
  });

  it('gives everything else a picture and a name of a word or two', () => {
    for (const id of ['settings', 'character', 'controls']) {
      expect(entryLook(id, NEW)).toMatchObject({ kind: 'tool' });
    }
    for (const id of ['resume', 'invite', 'talk', 'car', 'city', 'controls', 'settings', 'quit']) {
      const look = pauseLook(id, 'What it used to say');
      expect('name' in look && look.name.split(' ').length).toBeLessThanOrEqual(2);
    }
    // One nobody drew anything for is still there, under its own name.
    expect(pauseLook('toString', 'Something new')).toMatchObject({ name: 'Something new' });
  });
});

describe('the keyboard of a phone', () => {
  it('covers nothing while it is down', () => {
    expect(keyboardCover(660, { height: 660, offsetTop: 0 })).toBe(0);
  });

  it('covers what the page has and the glass no longer shows', () => {
    expect(keyboardCover(660, { height: 324.4, offsetTop: 0 })).toBe(336);
  });

  it('covers less once the browser has pushed the page up to show the field', () => {
    expect(keyboardCover(660, { height: 324, offsetTop: 120 })).toBe(216);
  });

  it('is never less than nothing, whatever a browser reports while its bars move', () => {
    expect(keyboardCover(660, { height: 700, offsetTop: 0 })).toBe(0);
  });
});
