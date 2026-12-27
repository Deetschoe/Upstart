/**
 * The creator's controls: pictures to choose from, colours, and sliders.
 *
 * Each reads the current value again when {@link Control.sync} is called and never keeps its
 * own, so undo, a preset and a random look all show up on every one of them for free.
 */

import { Color, SRGBColorSpace } from 'three';

import { menuButton, menuElement } from './menu-view.js';

export interface Control {
  readonly node: HTMLElement;
  sync(): void;
}

let ids = 0;
/** For the `for`s and `aria-labelledby`s, which need a name nothing else on the page has. */
export function freshId(prefix: string): string {
  ids += 1;
  return `gfc-${prefix}-${String(ids)}`;
}

/** A titled block, so that a screen reader can say which "Colour" this is. */
export function section(
  title: string,
  ...children: readonly (HTMLElement | string)[]
): HTMLElement {
  const node = menuElement('section', 'gfc-section');
  const heading = menuElement('h2', '', title);
  heading.id = freshId('heading');
  node.setAttribute('aria-labelledby', heading.id);
  node.append(heading, ...children);
  return node;
}

/** Marks one of a set as chosen, and leaves Tab one place to stop. */
export function markChosen(buttons: readonly HTMLElement[], chosen: number): void {
  const stop = Math.max(0, chosen);
  buttons.forEach((button, index) => {
    button.setAttribute('aria-checked', String(index === chosen));
    button.tabIndex = index === stop ? 0 : -1;
  });
}

export interface ChoiceOptions<T extends string> {
  readonly label: string;
  readonly options: readonly T[];
  readonly names: Readonly<Record<T, string>>;
  get(): T;
  set(value: T): void;
}

/** A row of words, for a short list with nothing to picture. */
export function segments<T extends string>(options: ChoiceOptions<T>): Control {
  const node = menuElement('div', 'gfc-tabs');
  node.style.margin = '0';
  node.setAttribute('role', 'radiogroup');
  node.setAttribute('aria-label', options.label);
  const buttons = options.options.map((value) => {
    const button = menuButton(options.names[value], 'gfc-tab', () => {
      options.set(value);
    });
    button.setAttribute('role', 'radio');
    return button;
  });
  node.append(...buttons);
  return {
    node,
    sync(): void {
      markChosen(buttons, options.options.indexOf(options.get()));
    },
  };
}

export interface Tiles extends Control {
  /** Where each option's portrait goes, in the order of the options. */
  readonly canvases: readonly HTMLCanvasElement[];
}

/** One picture of each option. */
export function tiles<T extends string>(options: ChoiceOptions<T>): Tiles {
  const node = menuElement('div', 'gfc-tiles');
  node.setAttribute('role', 'radiogroup');
  node.setAttribute('aria-label', options.label);
  const canvases: HTMLCanvasElement[] = [];
  const buttons = options.options.map((value) => {
    const button = menuButton('', 'gfc-tile', () => {
      options.set(value);
    });
    button.setAttribute('role', 'radio');
    const canvas = menuElement('canvas');
    canvas.width = canvas.height = 1;
    canvases.push(canvas);
    button.append(canvas, menuElement('span', '', options.names[value]));
    return button;
  });
  node.append(...buttons);
  return {
    node,
    canvases,
    sync(): void {
      markChosen(buttons, options.options.indexOf(options.get()));
    },
  };
}

export interface SliderOptions {
  readonly label: string;
  /** What the two ends mean, for a screen reader: "Slim" and "Broad". */
  readonly ends?: readonly [string, string];
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly format?: (value: number) => string;
  /** In the slider's own units. */
  get(): number;
  set(value: number): void;
}

export function slider(options: SliderOptions): Control {
  const { min = 0, max = 100, step = 2, format = String } = options;
  const node = menuElement('label', 'gfc-slide');
  const input = menuElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.setAttribute('aria-label', options.label);
  const read = menuElement('output');
  read.setAttribute('aria-hidden', 'true');
  // An `output` speaks on every change, on top of the slider itself, which already does.
  read.setAttribute('aria-live', 'off');
  input.addEventListener('input', () => {
    options.set(Number(input.value));
  });
  node.append(menuElement('span', '', options.label), input, read);
  return {
    node,
    sync(): void {
      const value = Math.min(max, Math.max(min, options.get()));
      input.value = String(value);
      read.textContent = format(Math.round(value));
      const { ends } = options;
      input.setAttribute(
        'aria-valuetext',
        ends === undefined
          ? read.textContent
          : `${read.textContent}, from ${ends[0]} to ${ends[1]}`,
      );
    },
  };
}

export interface SwatchOptions {
  readonly label: string;
  readonly colours: readonly string[];
  get(): string;
  /** @param dragging Part of a slide, and so one change with the ones around it. */
  set(colour: string, dragging: boolean): void;
}

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

/** `#abc`, `ABCDEF` and `#abcdef` all as `#abcdef`. `null` for anything else. */
export function readHex(text: string): string | null {
  const digits = HEX.exec(text.trim())?.[1]?.toLowerCase();
  if (digits === undefined) {
    return null;
  }
  return `#${digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits}`;
}

/** Roughly what a person would call it, because a screen reader saying "#3c5fa8" says nothing. */
export function colourName(hex: string): string {
  const { h, s, l } = new Color(hex).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
  if (l < 0.1 || (l < 0.16 && s < 0.3)) return 'black';
  if (l > 0.94) return 'white';
  const shade = l < 0.32 ? 'dark ' : l > 0.72 ? 'light ' : '';
  if (s < 0.12) return `${shade}grey`;
  // One for every thirty degrees round the wheel, and red again at the end.
  const hues = ['red', 'orange', 'yellow', 'green', 'green', 'green', 'teal', 'blue', 'blue'];
  const more = [...hues, 'purple', 'purple', 'pink', 'red'];
  const name = more[Math.round(h * 12)] ?? 'red';
  return shade + (name === 'orange' && l < 0.5 ? 'brown' : name);
}

/**
 * Swatches, and a mixer behind the last one.
 *
 * The mixer is ours rather than the browser's colour dialog, which a controller cannot reach
 * and which covers the character the colour is for.
 */
export function swatches(options: SwatchOptions): Control {
  const node = menuElement('div');
  const row = menuElement('div', 'gfc-swatches');
  const group = menuElement('div', 'gfc-swatches');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', options.label);
  const buttons = options.colours.map((colour) => {
    const button = menuButton('', 'gfc-swatch', () => {
      options.set(colour, false);
    });
    button.style.background = colour;
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', colourName(colour));
    button.title = colourName(colour);
    return button;
  });
  group.append(...buttons);

  const mixer = menuElement('div', 'gfc-custom');
  mixer.id = freshId('mixer');
  mixer.hidden = true;
  mixer.setAttribute('role', 'group');
  mixer.setAttribute('aria-label', `Your own ${options.label.toLowerCase()}`);
  const own = menuButton('Custom', 'gfc-button gfc-small', () => {
    mixer.hidden = !mixer.hidden;
    own.setAttribute('aria-expanded', String(!mixer.hidden));
    if (!mixer.hidden) {
      mixer.scrollIntoView({ block: 'nearest' });
    }
  });
  own.setAttribute('aria-expanded', 'false');
  own.setAttribute('aria-controls', mixer.id);
  own.setAttribute('aria-label', `Custom ${options.label.toLowerCase()}`);
  row.append(group, own);

  /**
   * Kept beside the colour itself: a grey has no hue and black has no saturation, so reading
   * them back from the colour would make those two sliders jump while another is dragged.
   */
  const mixed = { h: 0, s: 0, l: 0 };
  let mixedHex = '';
  const mix = (): void => {
    mixedHex = `#${new Color().setHSL(mixed.h, mixed.s, mixed.l, SRGBColorSpace).getHexString()}`;
    options.set(mixedHex, true);
  };
  const sliders = [
    slider({
      label: 'Hue',
      max: 360,
      step: 4,
      get: () => mixed.h * 360,
      set: (value) => {
        mixed.h = value / 360;
        mix();
      },
    }),
    slider({
      label: 'Strength',
      get: () => mixed.s * 100,
      set: (value) => {
        mixed.s = value / 100;
        mix();
      },
    }),
    slider({
      label: 'Lightness',
      get: () => mixed.l * 100,
      set: (value) => {
        mixed.l = value / 100;
        mix();
      },
    }),
  ];
  const code = menuElement('label', 'gfc-slide');
  const field = menuElement('input', 'gfc-hex');
  field.type = 'text';
  field.maxLength = 7;
  field.spellcheck = false;
  field.autocomplete = 'off';
  code.append(menuElement('span', '', 'Colour code'), field);
  field.addEventListener('input', () => {
    const colour = readHex(field.value);
    field.setAttribute('aria-invalid', String(colour === null));
    if (colour !== null) {
      options.set(colour, true);
    }
  });
  field.addEventListener('blur', () => {
    sync();
  });
  mixer.append(...sliders.map((each) => each.node), code);
  node.append(row, mixer);

  const sync = (): void => {
    const colour = options.get();
    const at = options.colours.indexOf(colour);
    markChosen(buttons, at);
    own.style.boxShadow = at < 0 ? `inset 0 -4px 0 ${colour}` : '';
    if (colour !== mixedHex) {
      mixedHex = colour;
      new Color(colour).getHSL(mixed, SRGBColorSpace);
    }
    for (const each of sliders) {
      each.sync();
    }
    // Not while it is being typed in: "#ab" is on its way to something.
    if (document.activeElement !== field) {
      field.value = colour;
      field.removeAttribute('aria-invalid');
    }
  };
  return { node, sync };
}
