/**
 * The creator: who you are, and what you look like, down to the picture on your shirt.
 *
 * The character on the left is the real one, dressed by the code that dresses it in the game,
 * so what is on this screen is what walks down the street. Every change shows on it at once and
 * every change can be undone; nothing is kept until Save.
 *
 * It is shown before the world exists, with no camera, no microphone and no network in sight.
 * Pictures are read, shrunk and stored in this browser and go nowhere else.
 */

import { AVATAR_IDS, type AvatarId } from '@upstart/shared';

import { AVATAR_DISPLAY_NAMES } from '../character/appearance.js';
import type { PrintSpot } from '../character/clothes-layout.js';
import {
  BOTTOMS,
  CLOTHES_COLOURS,
  DEFAULT_LOOK,
  EXTRAS,
  EYEWEAR,
  EYE_COLOURS,
  EYE_SHAPES,
  FACIAL_HAIR,
  HAIR_COLOURS,
  HAIR_STYLES,
  HATS,
  LOOK_PRESETS,
  MOUTH_SHAPES,
  SKIN_COLOURS,
  TOPS,
  randomLook,
  type CharacterLook,
  type PrintArea,
} from '../character/look.js';
import {
  createCharacterStage,
  type CharacterStage,
  type Framing,
  type Portrait,
} from './character-stage.js';
import {
  section,
  segments,
  slider,
  swatches,
  tiles,
  type Control,
  type Tiles,
} from './creator-controls.js';
import { installCreatorStyle } from './creator-style.js';
import { touchMode } from '../input/touch-mode.js';
import { createHistory } from './look-history.js';
import { skylineLight } from './menu-backdrop.js';
import { createMenuPad, type MenuDevice, type MenuFeedback, type MenuPad } from './menu-pad.js';
import { menuButton, menuElement } from './menu-view.js';
import {
  MAX_OUTFITS,
  exportOutfits,
  importOutfits,
  nextOutfitName,
  readOutfits,
  writeOutfits,
  type Outfit,
} from './outfits.js';
import {
  PictureError,
  createPictureStore,
  isSvgText,
  memoryShelf,
  type PictureStore,
} from './picture-store.js';
import {
  figureOf,
  identityOf,
  picturesIn,
  plainName,
  randomPlayerName,
  withPictures,
  writeStoredIdentity,
  type Figure,
  type PlayerIdentity,
} from './player-identity.js';
import { STICKER_DRAG_TYPE, createPrintEditor } from './print-editor.js';

export interface CreatorOptions {
  /**
   * Adds a way out that changes nothing: Back, Circle or `Escape` resolves with the identity
   * the screen was opened with. Ignored without one, because a first visit needs an answer.
   */
  readonly cancellable?: boolean;
  /** What the main button says. Defaults to joining, which is what it does on a first visit. */
  readonly submitLabel?: string;
  /** For a sound or a buzz. */
  readonly onFeedback?: (kind: MenuFeedback, device: MenuDevice) => void;
  /** Where the player's pictures live. Without one they last as long as this screen does. */
  readonly pictures?: PictureStore;
  /** Borrowed while this is open and put back where it was. Without one, it makes its own. */
  readonly stage?: CharacterStage;
}

const TABS = Object.freeze([
  'presets',
  'body',
  'face',
  'hair',
  'clothes',
  'print',
  'extras',
] as const);
type TabId = (typeof TABS)[number];

const TAB_NAMES: Readonly<Record<TabId, string>> = Object.freeze({
  presets: 'Presets',
  body: 'Body',
  face: 'Face',
  hair: 'Hair',
  clothes: 'Clothes',
  print: 'Print',
  extras: 'Extras',
});

/** `side-part` as `Side part`. The few that need more than that are in {@link NAMES}. */
function nameFor(value: string): string {
  const words = value.replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
const NAMES: Readonly<Record<string, string>> = Object.freeze({
  tee: 'T-shirt',
  'long-sleeve': 'Long sleeves',
  bucket: 'Bucket hat',
  tote: 'Tote bag',
  visor: 'Wraparound',
});
function namesOf<T extends string>(
  options: readonly T[],
  none = 'None',
): Readonly<Record<T, string>> {
  return Object.fromEntries(
    options.map((value) => [value, value === 'none' ? none : (NAMES[value] ?? nameFor(value))]),
  ) as Record<T, string>;
}

const THREE_QUARTER = -0.35;
const AREA_YAW: Readonly<Record<PrintArea, number>> = Object.freeze({
  front: 0,
  back: Math.PI,
  // The character's own left, which is on our right as it faces us.
  'left-sleeve': -1.25,
  'right-sleeve': 1.25,
});

/** Long enough that a slider's whole journey is one step to undo. */
const GESTURE_GAP_MS = 700;
/** Portraits follow the colours, but not at sixty a second. */
const PORTRAIT_WAIT_MS = 180;
/** Dropping a whole folder is a slip of the hand, not a request. */
const MAX_FILES_AT_ONCE = 6;

type StyleKey =
  'eyeShape' | 'mouth' | 'hair' | 'facialHair' | 'top' | 'bottom' | 'hat' | 'eyewear' | 'extra';
type ColourKey =
  'skin' | 'eyeColour' | 'hairColour' | 'topColour' | 'bottomColour' | 'shoeColour' | 'hatColour';
type SliderKey =
  | 'build'
  | 'height'
  | 'headSize'
  | 'jaw'
  | 'nose'
  | 'eyeSize'
  | 'eyeSpacing'
  | 'browWeight'
  | 'browAngle';

interface Shot {
  readonly framing: Framing;
  readonly yaw?: number;
  readonly zoom?: number;
  /** Taken off for the picture, so what is being chosen is not hidden behind it. */
  readonly without?: Partial<CharacterLook>;
}

interface Page {
  readonly node: HTMLElement;
  sync(): void;
  portraits(): readonly Portrait[];
  readonly framing: Framing;
  readonly yaw?: number;
}

/**
 * Shows the creator and resolves with the identity chosen. The caller decides whether a stored
 * identity skips it (`readStoredIdentity`); this always shows the screen.
 */
export function showCreator(
  prefill: PlayerIdentity | null,
  options: CreatorOptions = {},
): Promise<PlayerIdentity> {
  installCreatorStyle();
  const pictures = options.pictures ?? createPictureStore(memoryShelf());
  const cancelTo = options.cancellable === true ? prefill : null;
  const start = figureOf(prefill);
  const initial: Figure = { ...start, look: withPictures(start.look) };
  const history = createHistory<Figure>(initial);
  let outfits = readOutfits();
  let closed = false;

  let settle: (identity: PlayerIdentity) => void = () => undefined;
  const chosen = new Promise<PlayerIdentity>((resolve) => {
    settle = resolve;
  });

  // ---- the frame -----------------------------------------------------------

  const root = menuElement('div', 'gfc');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Your character');
  const view = menuElement('div', 'gfc-view');
  const head = menuElement('div', 'gfc-head');
  const problem = menuElement('p');
  problem.setAttribute('role', 'status');
  head.append(menuElement('h1', '', 'Your character'), problem);
  const hint = menuElement('p', 'gfc-hint');
  const tools = menuElement('div', 'gfc-tools');
  const side = menuElement('form', 'gfc-side');
  side.noValidate = true;
  const drop = menuElement('div', 'gfc-drop', 'Drop it on the shirt');
  root.append(view, side, drop);

  const ownStage = options.stage === undefined;
  const stage =
    options.stage ??
    createCharacterStage({
      pictures: pictures.source,
      onProblem: (message) => {
        problem.textContent = message;
      },
    });
  const stageHome = stage.element.parentElement;
  view.append(stage.element, head, hint, tools);
  stage.setMood('studio');
  stage.setRunning(true);

  const status = menuElement('p', 'gfc-status');
  status.setAttribute('role', 'status');
  let quietTimer = 0;
  const say = (message: string, bad = false): void => {
    status.textContent = message;
    status.dataset['tone'] = bad ? 'bad' : 'good';
    window.clearTimeout(quietTimer);
    // Trouble stays until something else happens. Good news does not need reading twice.
    if (!bad) {
      quietTimer = window.setTimeout(() => {
        status.textContent = '';
      }, 6000);
    }
  };

  // ---- the character, and changing it --------------------------------------

  const look = (): CharacterLook => history.current.look;
  let sealTimer = 0;
  let portraitTimer = 0;
  let paintFrame = 0;
  let page: Page | null = null;

  const askForPortraits = (): void => {
    window.clearTimeout(portraitTimer);
    portraitTimer = window.setTimeout(() => {
      stage.portraits(page?.portraits() ?? []);
    }, PORTRAIT_WAIT_MS);
  };

  /** Everything on the screen that says what the figure is, brought up to date. */
  const refresh = (): void => {
    // Once a frame however fast the mouse is: repainting a shirt is the dearest thing here.
    if (paintFrame === 0) {
      paintFrame = requestAnimationFrame(() => {
        paintFrame = 0;
        if (!closed) {
          stage.show(history.current);
        }
      });
    }
    undoButton.disabled = !history.canUndo;
    redoButton.disabled = !history.canRedo;
    page?.sync();
    askForPortraits();
  };

  const change = (next: Figure, gesture?: string): void => {
    history.set(next, gesture);
    window.clearTimeout(sealTimer);
    if (gesture !== undefined) {
      sealTimer = window.setTimeout(() => {
        history.seal();
      }, GESTURE_GAP_MS);
    }
    refresh();
  };
  const changeLook = (update: Partial<CharacterLook>, gesture?: string): void => {
    change({ ...history.current, look: { ...look(), ...update } }, gesture);
  };
  const wear = (figure: Figure): void => {
    void pictures.load(picturesIn(figure.look)).then(() => {
      change({ ...figure, look: withPictures(figure.look) });
      stage.express('happy', 1.4);
    });
  };

  const undo = (): void => {
    if (history.canUndo) {
      history.undo();
      refresh();
      say('Undone.');
    }
    keepFocus(undoButton);
  };
  const redo = (): void => {
    if (history.canRedo) {
      history.redo();
      refresh();
      say('Redone.');
    }
    keepFocus(redoButton);
  };
  const undoButton = menuButton('Undo', 'gfc-button', undo);
  const redoButton = menuButton('Redo', 'gfc-button', redo);
  const randomButton = menuButton('Random', 'gfc-button', () => {
    // A picture somebody placed by hand is not the dice's to throw away.
    change({ ...history.current, look: { ...randomLook(), prints: look().prints } });
    stage.express('happy', 1.2);
    say('A new you. Undo goes back.');
  });
  const resetButton = menuButton('Reset', 'gfc-button', () => {
    change({ ...history.current, look: DEFAULT_LOOK });
    say('Back to plain. Undo brings it all back.');
  });
  tools.append(undoButton, redoButton, randomButton, resetButton);
  /** The last undo turns its own button off, and a controller would be left standing nowhere. */
  const keepFocus = (button: HTMLButtonElement): void => {
    if (button.disabled && document.activeElement === button) {
      randomButton.focus({ preventScroll: true });
    }
  };

  // ---- the shirt studio ----------------------------------------------------

  const frameArea = (area: PrintArea): void => {
    stage.frame('torso', AREA_YAW[area]);
  };
  const editor = createPrintEditor({
    pictures,
    prints: () => look().prints,
    setPrints: (prints, gesture) => {
      changeLook({ prints }, gesture);
    },
    shirtColour: () => look().topColour,
    say,
    onArea: frameArea,
  });

  // ---- the pages -----------------------------------------------------------

  const styled = <K extends StyleKey>(
    key: K,
    label: string,
    values: readonly CharacterLook[K][],
    shot: Shot,
    none?: string,
  ): { readonly tiles: Tiles; readonly portraits: () => readonly Portrait[] } => {
    const choices = tiles<CharacterLook[K]>({
      label,
      options: values,
      names: namesOf<CharacterLook[K]>(values, none),
      get: () => look()[key],
      set: (value) => {
        changeLook({ [key]: value });
      },
    });
    return {
      tiles: choices,
      portraits: () =>
        choices.canvases.map((canvas, index) => ({
          canvas,
          framing: shot.framing,
          ...(shot.yaw === undefined ? {} : { yaw: shot.yaw }),
          ...(shot.zoom === undefined ? {} : { zoom: shot.zoom }),
          figure: {
            ...history.current,
            look: { ...look(), ...shot.without, [key]: values[index] ?? look()[key] },
          },
        })),
    };
  };
  const coloured = (key: ColourKey, label: string, colours: readonly string[]): Control =>
    swatches({
      label,
      colours,
      get: () => look()[key],
      set: (colour, dragging) => {
        changeLook({ [key]: colour }, dragging ? `colour-${key}` : undefined);
      },
    });
  const sliding = (key: SliderKey, label: string, ends: readonly [string, string]): Control =>
    slider({
      label,
      ends,
      get: () => look()[key] * 100,
      set: (value) => {
        changeLook({ [key]: value / 100 }, `slider-${key}`);
      },
    });

  /** Sends the camera to a part when the player gets to its controls, by whatever means. */
  const looksAt = (node: HTMLElement, framing: Framing, yaw: number): HTMLElement => {
    const go = (): void => {
      if (view.dataset['part'] !== framing + String(yaw)) {
        view.dataset['part'] = framing + String(yaw);
        stage.frame(framing, yaw);
      }
    };
    node.addEventListener('focusin', go);
    // Safari does not focus a button that is clicked.
    node.addEventListener('click', go);
    return node;
  };

  const makePage = (
    framing: Framing,
    yaw: number,
    parts: readonly HTMLElement[],
    controls: readonly Control[],
    portraits: readonly (() => readonly Portrait[])[] = [],
  ): Page => {
    const node = menuElement('div');
    node.append(...parts);
    return {
      node,
      framing,
      yaw,
      sync(): void {
        for (const control of controls) {
          control.sync();
        }
      },
      portraits: () => portraits.flatMap((take) => take()),
    };
  };

  const pictureTile = (label: string, run: () => void, hintText: string): HTMLButtonElement => {
    const button = menuButton('', 'gfc-tile', run);
    const canvas = menuElement('canvas');
    canvas.width = canvas.height = 1;
    button.append(canvas, menuElement('span', '', label));
    button.setAttribute('aria-label', hintText);
    return button;
  };
  const canvasIn = (node: HTMLElement): HTMLCanvasElement =>
    node.querySelector('canvas') ?? menuElement('canvas');

  const presetsPage = (): Page => {
    const presetGrid = menuElement('div', 'gfc-tiles');
    presetGrid.dataset['large'] = '';
    const presetCanvases = LOOK_PRESETS.map((preset) => {
      const button = pictureTile(
        preset.name,
        () => {
          wear({ ...history.current, look: preset.look });
          say(`${preset.name}. Now make it yours.`);
        },
        `Wear ${preset.name}`,
      );
      presetGrid.append(button);
      return canvasIn(button);
    });

    const outfitGrid = menuElement('div', 'gfc-tiles');
    outfitGrid.dataset['large'] = '';
    const outfitCanvases = new Map<string, HTMLCanvasElement>();
    const keepOutfits = (next: readonly Outfit[], message: string): void => {
      outfits = next;
      const kept = writeOutfits(next);
      say(kept ? message : 'This browser is not keeping outfits. Export them instead.', !kept);
      drawOutfits();
      askForPortraits();
    };
    const drawOutfits = (): void => {
      outfitCanvases.clear();
      const slots = outfits.map((outfit) => {
        const slot = menuElement('div', 'gfc-slot');
        const button = pictureTile(
          outfit.name,
          () => {
            wear(outfit.figure);
            say(`Wearing ${outfit.name}.`);
          },
          `Wear ${outfit.name}`,
        );
        const remove = menuButton('', 'gfc-remove', () => {
          keepOutfits(
            outfits.filter((other) => other !== outfit),
            `${outfit.name} deleted.`,
          );
          outfitGrid.querySelector('button')?.focus();
        });
        remove.innerHTML =
          '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1L1 9" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>';
        remove.setAttribute('aria-label', `Delete ${outfit.name}`);
        remove.title = 'Delete';
        slot.append(button, remove);
        outfitCanvases.set(outfit.id, canvasIn(button));
        return slot;
      });
      if (outfits.length < MAX_OUTFITS) {
        const save = menuButton('Save this outfit', 'gfc-empty', () => {
          const name = nextOutfitName(outfits);
          keepOutfits(
            [...outfits, { id: `outfit-${crypto.randomUUID()}`, name, figure: history.current }],
            `Saved as ${name}.`,
          );
          outfitGrid.querySelector<HTMLElement>('.gfc-slot:last-of-type button')?.focus();
        });
        outfitGrid.replaceChildren(...slots, save);
      } else {
        outfitGrid.replaceChildren(...slots);
      }
      exportButton.disabled = outfits.length === 0;
    };
    const bring = menuElement('input');
    bring.type = 'file';
    bring.accept = 'application/json,.json';
    bring.hidden = true;
    bring.addEventListener('change', () => {
      const file = bring.files?.[0];
      bring.value = '';
      if (file !== undefined) {
        void bringOutfits(file);
      }
    });
    const importButton = menuButton('Import', 'gfc-button gfc-small', () => {
      bring.click();
    });
    importButton.setAttribute('aria-label', 'Import outfits from a file');
    const exportButton = menuButton('Export', 'gfc-button gfc-small', () => {
      void exportOutfits(outfits, pictures).then((file) => {
        const link = menuElement('a');
        link.href = URL.createObjectURL(file);
        link.download = 'upstart-outfits.json';
        link.click();
        setTimeout(() => {
          URL.revokeObjectURL(link.href);
        }, 10_000);
        say('Outfits exported, pictures included.');
      });
    });
    exportButton.setAttribute('aria-label', 'Export outfits to a file');
    redrawOutfits = () => {
      drawOutfits();
      askForPortraits();
    };
    drawOutfits();

    const buttons = menuElement('div', 'gfc-row');
    buttons.append(importButton, exportButton, bring);
    buttons.style.marginTop = '10px';
    const saved = section(`Your outfits, up to ${String(MAX_OUTFITS)}`, outfitGrid, buttons);
    return makePage(
      'body',
      THREE_QUARTER,
      [section('Start from someone', presetGrid), saved],
      [],
      [
        () =>
          LOOK_PRESETS.map((preset, index) => ({
            canvas: presetCanvases[index] ?? menuElement('canvas'),
            framing: 'body',
            zoom: 0.93,
            figure: { ...history.current, look: withPictures(preset.look) },
          })),
        () =>
          outfits.flatMap(({ id, figure }) => {
            const canvas = outfitCanvases.get(id);
            return canvas === undefined
              ? []
              : [{ canvas, framing: 'body', zoom: 0.93, figure } as const];
          }),
      ],
    );
  };

  const bodyPage = (): Page => {
    const base = segments<AvatarId>({
      label: 'Body',
      options: AVATAR_IDS,
      names: AVATAR_DISPLAY_NAMES,
      get: () => history.current.avatarId,
      set: (avatarId) => {
        change({ ...history.current, avatarId });
      },
    });
    const skin = coloured('skin', 'Skin colour', SKIN_COLOURS);
    const sizes = [
      sliding('height', 'Height', ['short', 'tall']),
      sliding('build', 'Build', ['slim', 'broad']),
      sliding('headSize', 'Head', ['small', 'big']),
    ];
    return makePage(
      'body',
      THREE_QUARTER,
      [
        section('Body', base.node),
        section('Shape', ...sizes.map(({ node }) => node)),
        section('Skin', skin.node),
      ],
      [base, skin, ...sizes],
    );
  };

  const facePage = (): Page => {
    const bare = { eyewear: 'none', hat: 'none' } as const;
    const eyes = styled('eyeShape', 'Eyes', EYE_SHAPES, {
      framing: 'head',
      yaw: 0,
      zoom: 0.56,
      without: bare,
    });
    const mouths = styled('mouth', 'Mouth', MOUTH_SHAPES, {
      framing: 'head',
      yaw: 0,
      zoom: 0.62,
      without: { ...bare, facialHair: 'none' },
    });
    const eyeColour = coloured('eyeColour', 'Eye colour', EYE_COLOURS);
    const skin = coloured('skin', 'Skin colour', SKIN_COLOURS);
    const eyeSliders = [
      sliding('eyeSize', 'Eye size', ['small', 'big']),
      sliding('eyeSpacing', 'Eye spacing', ['close', 'wide']),
    ];
    const shape = [
      sliding('jaw', 'Jaw', ['narrow', 'square']),
      sliding('nose', 'Nose', ['small', 'big']),
      sliding('browWeight', 'Brow weight', ['thin', 'thick']),
      sliding('browAngle', 'Brow angle', ['worried', 'stern']),
    ];
    const freckles = segments<'no' | 'yes'>({
      label: 'Freckles',
      options: ['no', 'yes'],
      names: { no: 'None', yes: 'Freckles' },
      get: () => (look().freckles ? 'yes' : 'no'),
      set: (value) => {
        changeLook({ freckles: value === 'yes' });
      },
    });
    return makePage(
      'head',
      -0.2,
      [
        section('Eyes', eyes.tiles.node, ...eyeSliders.map(({ node }) => node), eyeColour.node),
        section('Mouth', mouths.tiles.node),
        section('Shape', ...shape.map(({ node }) => node)),
        section('Skin', skin.node),
        section('Freckles', freckles.node),
      ],
      [eyes.tiles, mouths.tiles, eyeColour, skin, freckles, ...eyeSliders, ...shape],
      [eyes.portraits, mouths.portraits],
    );
  };

  const hairPage = (): Page => {
    const hair = styled(
      'hair',
      'Hair',
      HAIR_STYLES,
      { framing: 'head', yaw: -0.5, without: { hat: 'none', eyewear: 'none' } },
      'Shaved',
    );
    const beard = styled('facialHair', 'Facial hair', FACIAL_HAIR, {
      framing: 'head',
      yaw: -0.25,
      zoom: 0.78,
      without: { eyewear: 'none' },
    });
    const colour = coloured('hairColour', 'Hair colour', HAIR_COLOURS);
    return makePage(
      'head',
      THREE_QUARTER,
      [
        section('Colour', colour.node),
        section('Hair', hair.tiles.node),
        section('Facial hair', beard.tiles.node),
      ],
      [hair.tiles, beard.tiles, colour],
      [hair.portraits, beard.portraits],
    );
  };

  const clothesPage = (): Page => {
    const tops = styled('top', 'Top', TOPS, {
      framing: 'torso',
      yaw: -0.3,
      zoom: 1.12,
      without: { extra: 'none' },
    });
    const bottoms = styled('bottom', 'Bottoms', BOTTOMS, { framing: 'legs', yaw: -0.3 });
    const topColour = coloured('topColour', 'Top colour', CLOTHES_COLOURS);
    const bottomColour = coloured('bottomColour', 'Bottoms colour', CLOTHES_COLOURS);
    const shoeColour = coloured('shoeColour', 'Shoe colour', CLOTHES_COLOURS);
    return makePage(
      'body',
      THREE_QUARTER,
      [
        looksAt(section('Top', tops.tiles.node, gap(topColour.node)), 'torso', THREE_QUARTER),
        looksAt(
          section('Bottoms', bottoms.tiles.node, gap(bottomColour.node)),
          'legs',
          THREE_QUARTER,
        ),
        looksAt(section('Shoes', shoeColour.node), 'legs', THREE_QUARTER - 0.1),
      ],
      [tops.tiles, bottoms.tiles, topColour, bottomColour, shoeColour],
      [tops.portraits, bottoms.portraits],
    );
  };

  const extrasPage = (): Page => {
    const hats = styled('hat', 'Hat', HATS, { framing: 'head', yaw: -0.5 });
    const glasses = styled('eyewear', 'Glasses', EYEWEAR, {
      framing: 'head',
      yaw: -0.35,
      zoom: 0.8,
      without: { hat: 'none' },
    });
    const extras = styled('extra', 'Carrying', EXTRAS, { framing: 'torso', yaw: -0.7, zoom: 1.25 });
    const hatColour = coloured('hatColour', 'Hat colour', CLOTHES_COLOURS);
    return makePage(
      'head',
      THREE_QUARTER,
      [
        looksAt(section('Hat', hats.tiles.node, gap(hatColour.node)), 'head', THREE_QUARTER),
        looksAt(section('Glasses', glasses.tiles.node), 'head', -0.2),
        looksAt(section('Carrying', extras.tiles.node), 'body', -0.75),
      ],
      [hats.tiles, glasses.tiles, extras.tiles, hatColour],
      [hats.portraits, glasses.portraits, extras.portraits],
    );
  };

  const printPage = (): Page => ({
    node: editor.node,
    framing: 'torso',
    yaw: AREA_YAW[editor.area],
    sync: () => {
      editor.sync();
    },
    portraits: () => [],
  });

  const PAGES: Readonly<Record<TabId, () => Page>> = {
    presets: presetsPage,
    body: bodyPage,
    face: facePage,
    hair: hairPage,
    clothes: clothesPage,
    print: printPage,
    extras: extrasPage,
  };
  /** Set while the outfits are on the screen. */
  let redrawOutfits: (() => void) | null = null;

  // ---- name, tabs and buttons ----------------------------------------------

  const nameRow = menuElement('div', 'gfc-name');
  const nameLabel = menuElement('label', '', 'Your name');
  nameLabel.htmlFor = 'upstart-name';
  const nameInput = menuElement('input', 'gfc-field');
  nameInput.id = 'upstart-name';
  nameInput.type = 'text';
  nameInput.maxLength = 32;
  nameInput.autocomplete = 'off';
  nameInput.spellcheck = false;
  nameInput.value = prefill?.name ?? '';
  // Already a name to play under, so nobody has to think of one to get past this screen.
  nameInput.placeholder = randomPlayerName();
  const nameReason = menuElement('div', 'gfc-reason');
  nameReason.id = 'upstart-name-reason';
  nameReason.setAttribute('role', 'status');
  nameInput.setAttribute('aria-describedby', nameReason.id);
  const useRandomName = (): void => {
    nameInput.value = randomPlayerName();
    validate();
  };
  const randomName = menuButton('Random', 'gfc-button', useRandomName);
  randomName.setAttribute('aria-label', 'Pick a random name');

  nameRow.append(nameLabel, nameInput, randomName, nameReason);

  const tabRow = menuElement('div', 'gfc-tabs');
  tabRow.setAttribute('role', 'tablist');
  tabRow.setAttribute('aria-label', 'What to change');
  const panel = menuElement('div', 'gfc-page');
  panel.id = 'upstart-creator-page';
  panel.dataset['menuScroll'] = '';
  panel.setAttribute('role', 'tabpanel');
  let tab: TabId = 'presets';
  const tabButtons = TABS.map((id) => {
    const button = menuButton(TAB_NAMES[id], 'gfc-tab', () => {
      openTab(id);
    });
    button.id = `upstart-tab-${id}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', panel.id);
    return button;
  });
  tabRow.append(...tabButtons);

  const openTab = (id: TabId): void => {
    if (id === tab && page !== null) {
      // Pressed again, it is a way back to the side these controls are about.
      stage.frame(page.framing, page.yaw);
      return;
    }
    tab = id;
    redrawOutfits = null;
    tabButtons.forEach((button, index) => {
      const on = TABS[index] === id;
      button.setAttribute('aria-selected', String(on));
      button.tabIndex = on ? 0 : -1;
    });
    // On a phone the row is longer than the glass.
    const chosen = tabButtons[TABS.indexOf(id)];
    if (chosen !== undefined) {
      tabRow.scrollLeft = chosen.offsetLeft - (tabRow.clientWidth - chosen.offsetWidth) / 2;
    }
    panel.setAttribute('aria-labelledby', `upstart-tab-${id}`);
    page = PAGES[id]();
    panel.replaceChildren(page.node);
    panel.scrollTop = 0;
    delete view.dataset['part'];
    stage.frame(page.framing, page.yaw);
    page.sync();
    askForPortraits();
    paintHint();
  };

  const foot = menuElement('div', 'gfc-foot');
  const saveButton = menuElement(
    'button',
    'gfc-button gfc-go',
    options.submitLabel ?? 'Join San Francisco',
  );
  saveButton.type = 'submit';
  const leave = (): void => {
    if (cancelTo === null) {
      return;
    }
    if (history.current === initial || !history.canUndo) {
      finish(cancelTo);
      return;
    }
    askToKeep(cancelTo);
  };
  if (cancelTo !== null) {
    const back = menuButton('Back', 'gfc-button', leave);
    back.dataset['menuBack'] = '';
    foot.append(back);
  }
  foot.append(status, saveButton);
  side.append(nameRow, tabRow, panel, foot);

  const nameNow = (): string =>
    nameInput.value.trim() === '' ? nameInput.placeholder : nameInput.value;

  const validate = (): void => {
    const raw = nameNow();
    const refused = plainName(raw) === null;
    saveButton.disabled = refused;
    nameReason.textContent = refused ? 'Names are 1–32 visible characters.' : '';
    nameInput.setAttribute('aria-invalid', String(refused));
  };
  nameInput.addEventListener('input', validate);

  const submit = (): void => {
    const name = plainName(nameNow());
    if (name === null) {
      nameInput.focus();
      return;
    }
    const identity = identityOf(name, history.current);
    writeStoredIdentity(identity);
    finish(identity);
  };
  side.addEventListener('submit', (event: SubmitEvent) => {
    event.preventDefault();
    submit();
  });

  const askToKeep = (without: PlayerIdentity): void => {
    const shade = menuElement('div');
    const box = menuElement('div');
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');
    const title = menuElement('h2', '', 'Keep your changes?');
    title.id = 'upstart-keep';
    box.setAttribute('aria-labelledby', title.id);
    const row = menuElement('div', 'gfc-row');
    const close = (): void => {
      askPad.dispose();
      shade.remove();
    };
    const save = menuButton('Save', 'gfc-button gfc-go', () => {
      close();
      submit();
    });
    row.append(
      save,
      menuButton('Discard', 'gfc-button', () => {
        close();
        finish(without);
      }),
      menuButton('Keep editing', 'gfc-button', close),
    );
    box.append(
      title,
      menuElement('p', '', 'You have changed your character and not saved it.'),
      row,
    );
    shade.append(box);
    // Beside the root rather than in it, so that only one of the two readers hears each click.
    shade.className = 'gfc gfc-ask';
    document.body.append(shade);
    const askPad = createMenuPad({
      root: shade,
      onBack: close,
      ...(options.onFeedback === undefined ? {} : { onFeedback: options.onFeedback }),
    });
    askPad.focus(save);
  };

  // ---- turning the character ------------------------------------------------

  type Turning = { readonly kind: 'turn'; x: number; y: number } | { readonly kind: 'carry' };
  let turning: Turning | null = null;
  /** Every finger on the picture. Two of them are a pinch, and then nothing turns. */
  const fingers = new Map<number, { x: number; y: number }>();
  const spread = (): number => {
    const [one, two] = [...fingers.values()];
    return one === undefined || two === undefined ? 0 : Math.hypot(one.x - two.x, one.y - two.y);
  };
  view.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || (event.target instanceof Element && tools.contains(event.target))) {
      return;
    }
    view.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    // Said once. On a phone the words lie on the character, and are in the way from then on.
    view.dataset['turned'] = '';
    if (fingers.size > 1) {
      turning = null;
      return;
    }
    const spot = tab === 'print' ? stage.spotAt(event.clientX, event.clientY) : null;
    if (spot !== null && editor.pick(spot)) {
      turning = { kind: 'carry' };
    } else {
      turning = { kind: 'turn', x: event.clientX, y: event.clientY };
    }
    view.dataset['turning'] = '';
  });
  view.addEventListener('pointermove', (event) => {
    const finger = fingers.get(event.pointerId);
    if (finger !== undefined && fingers.size > 1) {
      const before = spread();
      finger.x = event.clientX;
      finger.y = event.clientY;
      const after = spread();
      if (before > 0 && after > 0) {
        stage.zoom(before / after);
      }
      return;
    }
    if (turning?.kind === 'turn') {
      stage.turn((event.clientX - turning.x) * 0.009, (event.clientY - turning.y) * 0.004);
      turning.x = event.clientX;
      turning.y = event.clientY;
    } else if (turning?.kind === 'carry') {
      const spot = stage.spotAt(event.clientX, event.clientY);
      if (spot !== null) {
        editor.carry(spot);
      }
    }
  });
  const stopTurning = (event: PointerEvent): void => {
    fingers.delete(event.pointerId);
    turning = null;
    delete view.dataset['turning'];
  };
  view.addEventListener('pointerup', stopTurning);
  view.addEventListener('pointercancel', stopTurning);
  view.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      stage.zoom(Math.exp(event.deltaY * 0.0014));
    },
    { passive: false },
  );

  // ---- pictures from outside -------------------------------------------------

  const bringOutfits = async (file: Blob): Promise<void> => {
    const room = MAX_OUTFITS - outfits.length;
    if (room === 0) {
      say(`All ${String(MAX_OUTFITS)} places are taken. Delete an outfit first.`, true);
      return;
    }
    try {
      const { outfits: brought, found } = await importOutfits(file, pictures, room);
      for (const outfit of brought) {
        const taken = outfits.some(({ name }) => name === outfit.name);
        const name = taken ? nextOutfitName(outfits) : outfit.name;
        outfits = [...outfits, { ...outfit, name, id: `outfit-${crypto.randomUUID()}` }];
      }
      const kept = writeOutfits(outfits);
      redrawOutfits?.();
      say(
        !kept
          ? 'This browser is not keeping outfits.'
          : brought.length < found
            ? `${String(brought.length)} of ${String(found)} outfits fitted.`
            : `${String(found)} outfit${found === 1 ? '' : 's'} imported.`,
        !kept,
      );
    } catch (error: unknown) {
      say(error instanceof PictureError ? error.message : 'That file could not be read.', true);
    }
  };

  const takeFiles = async (files: readonly File[], spot: PrintSpot | null): Promise<void> => {
    const outfitFile = files.find(
      (file) => file.type === 'application/json' || file.name.toLowerCase().endsWith('.json'),
    );
    if (outfitFile !== undefined) {
      openTab('presets');
      await bringOutfits(outfitFile);
      return;
    }
    openTab('print');
    for (const file of files.slice(0, MAX_FILES_AT_ONCE)) {
      await editor.addFile(file, spot);
    }
    if (files.length > MAX_FILES_AT_ONCE) {
      say(`Took the first ${String(MAX_FILES_AT_ONCE)} pictures.`);
    }
  };

  const spotUnder = (event: DragEvent): PrintSpot | null =>
    (tab === 'print' ? editor.spotAt(event.clientX, event.clientY) : null) ??
    stage.spotAt(event.clientX, event.clientY);
  let droppingTimer = 0;
  const onDragOver = (event: DragEvent): void => {
    // Without this the browser opens the file itself, and the page is gone.
    event.preventDefault();
    if (event.dataTransfer !== null) {
      event.dataTransfer.dropEffect = 'copy';
    }
    root.dataset['dropping'] = '';
    // `dragleave` fires for every element crossed, so its absence is what is timed instead.
    window.clearTimeout(droppingTimer);
    droppingTimer = window.setTimeout(() => {
      delete root.dataset['dropping'];
    }, 250);
  };
  const onDrop = (event: DragEvent): void => {
    event.preventDefault();
    delete root.dataset['dropping'];
    const spot = spotUnder(event);
    const sticker = event.dataTransfer?.getData(STICKER_DRAG_TYPE) ?? '';
    if (sticker !== '') {
      void editor.addSticker(sticker, spot);
      return;
    }
    const files = [...(event.dataTransfer?.files ?? [])];
    if (files.length === 0) {
      say('Only a file can be dropped here. Save the picture first, or copy and paste it.', true);
      return;
    }
    void takeFiles(files, spot);
  };
  const onPaste = (event: ClipboardEvent): void => {
    const data = event.clipboardData;
    if (data === null) {
      return;
    }
    const files = [...data.files];
    const text = data.getData('text/plain');
    if (files.length === 0 && isSvgText(text)) {
      files.push(new File([text], 'pasted.svg', { type: 'image/svg+xml' }));
    }
    if (files.length > 0) {
      event.preventDefault();
      // Copying a picture puts it on the clipboard once for each format it comes in.
      void takeFiles(files, null);
    } else if (!(event.target instanceof HTMLInputElement)) {
      say('There is no picture on the clipboard.', true);
    }
  };
  const onShortcut = (event: KeyboardEvent): void => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || document.querySelector('.gfc-ask')) {
      return;
    }
    const key = event.key.toLowerCase();
    const typing = event.target instanceof HTMLInputElement && event.target.type === 'text';
    if (key === 'z' && !typing) {
      (event.shiftKey ? redo : undo)();
    } else if (key === 'y' && !typing) {
      redo();
    } else if (key === 'd' && tab === 'print') {
      editor.duplicate();
    } else if (key === 's') {
      submit();
    } else {
      return;
    }
    event.preventDefault();
  };
  window.addEventListener('dragover', onDragOver);
  window.addEventListener('drop', onDrop);
  window.addEventListener('paste', onPaste);
  window.addEventListener('keydown', onShortcut);

  // ---- controller ------------------------------------------------------------

  let pad: MenuPad | null = null;
  function paintHint(): void {
    if (pad === null) {
      return;
    }
    if (touchMode().active) {
      hint.textContent = 'Drag to turn, pinch to zoom';
      return;
    }
    if (pad.device !== 'pad') {
      hint.textContent = pad.connected
        ? 'Drag to turn, scroll to zoom'
        : 'Drag to turn, scroll to zoom. Using a controller? Press any button on it.';
      return;
    }
    const { south, east, leftShoulder, rightShoulder, leftTrigger, rightTrigger } = pad.labels;
    hint.textContent =
      document.activeElement === editor.flat && editor.selected !== null
        ? `Left stick: move. Right stick: turn. ${leftTrigger} ${rightTrigger}: size. ${south}: next. D-pad: leave.`
        : `${south}: choose. ${leftShoulder} ${rightShoulder}: tabs. Right stick: turn. ${leftTrigger} ${rightTrigger}: zoom.${
            cancelTo === null ? '' : ` ${east}: back.`
          }`;
  }
  /** Nobody holding a controller wants to put it down to type. Theirs to change. */
  const suggestName = (changed: MenuPad): void => {
    if (changed.device === 'pad' && nameInput.value.trim() === '') {
      useRandomName();
    }
  };
  document.body.append(root);
  pad = createMenuPad({
    root,
    ...(cancelTo === null ? {} : { onBack: leave }),
    onSection: (step) => {
      const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length] ?? 'presets';
      openTab(next);
      tabButtons[TABS.indexOf(next)]?.focus({ preventScroll: true });
      options.onFeedback?.('move', pad?.device ?? 'keyboard');
    },
    onSticks: (sticks) => {
      if (editor.sticks(sticks)) {
        return true;
      }
      const { right, leftTrigger, rightTrigger, deltaS } = sticks;
      if (right.x !== 0 || right.y !== 0) {
        stage.turn(right.x * deltaS * 3.2, right.y * deltaS * 1.2);
      }
      if (leftTrigger !== rightTrigger) {
        stage.zoom(Math.exp((leftTrigger - rightTrigger) * deltaS * 1.4));
      }
      return false;
    },
    onKey: (event) => editor.key(event),
    onDeviceChange: (changed) => {
      suggestName(changed);
      paintHint();
    },
    ...(options.onFeedback === undefined ? {} : { onFeedback: options.onFeedback }),
  });
  const opened = pad;
  // A controller already awake when the screen opened is not a change, so nothing said so.
  suggestName(opened);
  root.addEventListener('focusin', paintHint);
  const stopTouchWatch = touchMode().onChange(paintHint);

  function finish(identity: PlayerIdentity): void {
    if (closed) {
      return;
    }
    closed = true;
    opened.dispose();
    stopTouchWatch();
    window.removeEventListener('dragover', onDragOver);
    window.removeEventListener('drop', onDrop);
    window.removeEventListener('paste', onPaste);
    window.removeEventListener('keydown', onShortcut);
    for (const timer of [quietTimer, sealTimer, portraitTimer, droppingTimer]) {
      window.clearTimeout(timer);
    }
    stage.portraits([]);
    if (ownStage) {
      stage.dispose();
    } else {
      stage.show(figureOf(identity));
      stage.frame('home');
      stage.setMood(skylineLight(Date.now()));
      stageHome?.append(stage.element);
    }
    root.remove();
    // Whatever was tried on and left behind. Not waited for: it is only housekeeping.
    const used = [figureOf(identity), ...outfits.map(({ figure }) => figure)].flatMap((figure) =>
      picturesIn(figure.look),
    );
    pictures.prune(used).catch((error: unknown) => {
      console.warn('Unused pictures could not be cleared.', error);
    });
    settle(identity);
  }

  validate();
  openTab(tab);
  refresh();
  paintHint();
  void pictures
    .load(
      [history.current, ...outfits.map(({ figure }) => figure)].flatMap((figure) =>
        picturesIn(figure.look),
      ),
    )
    .then(() => {
      if (!closed) {
        stage.refreshPrints();
        editor.sync();
        askForPortraits();
      }
    });
  // A field in focus brings up the keyboard of a phone, over half of what this screen is for.
  if (prefill === null && !touchMode().active) {
    nameInput.focus();
  } else {
    opened.focus(tabButtons[TABS.indexOf(tab)] ?? null);
  }
  return chosen;
}

/** Room between the pictures of a thing and the colours for it. */
function gap(node: HTMLElement): HTMLElement {
  node.style.marginTop = '12px';
  return node;
}
