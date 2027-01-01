/**
 * The frame the main menu and the pause menu share: one list of choices, and the pages behind
 * it. Same type, same highlight, same buttons, so learning one is learning both.
 *
 * Plain HTML in one root element. Only one page exists at a time and Back always leads to the
 * list, on the entry it was left from. `menu-pad.ts` does all the input.
 */

import {
  MAX_LOOK_SENSITIVITY,
  MIN_LOOK_SENSITIVITY,
  type AccessibilityState,
} from './accessibility.js';
import { uiSound } from '../audio/ui-sound.js';
import { PRINT_PICTURE, REAL_PICTURE } from './look-pictures.js';
import { isPictureLookName, pictureLook } from './picture-look.js';
import { isPictureQualityMode, pictureQuality } from './picture-quality.js';
import type { ControllerSettings } from '../input/controller-settings.js';
import { touchMode } from '../input/touch-mode.js';
import { icon } from './icons.js';
import { CONTROL_SECTIONS, TOUCH_SECTIONS, bindingParts, padButtonNames } from './menu-controls.js';
import { faceSymbolColour, padLabels } from '../input/gamepad.js';
import { createMenuPad, type MenuDevice, type MenuFeedback, type MenuPad } from './menu-pad.js';
import {
  FOCUS,
  FOG,
  HAIR,
  INK,
  INK_SOFT,
  PAPER,
  PAPER_SHADE,
  PARK,
  WELL,
  addPaperStyle,
  inkVeil,
  paperVeil,
} from './paper.js';

/** Above the game, its panels and the character picker. Below the debug overlay. */
const MENU_Z = 40;

const STYLE_ID = 'upstart-menu-style';

const STYLE = `
.gfm{position:fixed;inset:0;z-index:${String(MENU_Z)};overflow:hidden;color:${INK};user-select:none;-webkit-user-select:none;
font:500 14px/1.45 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;transition:opacity .3s}
.gfm *{box-sizing:border-box}
.gfm[data-menu-device=pad]{cursor:none}
.gfm[data-leaving]{opacity:0;pointer-events:none}
.gfm-main{background:${PAPER_SHADE}}
.gfm-pause{background:${FOG}}
.gfm-scrim{position:absolute;inset:0;background:linear-gradient(90deg,${paperVeil(0.94)},${paperVeil(0.88)} 20%,${paperVeil(0.68)} 36%,${paperVeil(0.32)} 52%,${paperVeil(0.09)} 66%,${paperVeil(0)} 80%)}
.gfm-main.gfm-wide .gfm-scrim{background:${FOG}}
.gfm-stage{position:absolute;inset:0 0 56px;padding:0 clamp(28px,6vw,96px);display:flex;flex-direction:column;justify-content:center;align-items:flex-start}
.gfm h1{margin:0;font-size:clamp(46px,6.4vw,84px);line-height:1;font-weight:800;letter-spacing:-.035em}
.gfm-pause .gfm-scrim{background:none}
.gfm-figure{position:absolute;right:2vw;bottom:56px;width:min(46vw,760px);height:min(82vh,900px)}
.gfm-pause h1{font-size:40px;letter-spacing:-.02em}
.gfm h2{margin:0;font-size:28px;line-height:1.2;font-weight:700;letter-spacing:-.01em}
.gfm-sub{margin:8px 0 0;font-size:16px;color:${INK_SOFT};max-width:460px}
.gfm button{font:inherit;color:inherit;cursor:inherit;border:0;background:none;text-align:left}
.gfm[data-menu-device=mouse] button,.gfm[data-menu-device=mouse] input{cursor:pointer}
.gfm-list{list-style:none;margin:26px 0 0 -14px;padding:0;width:min(420px,100%)}
.gfm-list li+li{margin-top:2px}
.gfm-list .gfm-gap{margin-top:14px}
.gfm-item{display:block;width:100%;height:54px;padding:6px 14px;border-radius:9px;outline:0;overflow:hidden}
.gfm-minor .gfm-item{height:46px;padding:4px 14px}
.gfm-item span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gfm-name{font-size:20px;line-height:24px;font-weight:650;transform:translateY(9px);transition:transform .12s}
.gfm-minor .gfm-name{font-size:16px;line-height:20px;font-weight:600}
.gfm-line{font-size:13px;line-height:18px;opacity:0}
.gfm-item[data-describe] .gfm-name{transform:none}
.gfm-item[data-describe] .gfm-line{opacity:.78}
.gfm-item[aria-disabled=true]{cursor:default}
.gfm-item[aria-disabled=true] .gfm-name{opacity:.6}
.gfm-item[data-selected]{background:${INK};color:${PAPER}}
.gfm-item[data-selected] .gfm-name{transform:none}
.gfm-item[data-selected] .gfm-line{opacity:.78}
.gfm-page{width:min(780px,100%);max-height:100%;padding:28px 0;display:flex;flex-direction:column;gap:16px}
.gfm-panel{border-radius:12px;background:${PAPER};box-shadow:0 0 0 1.5px ${INK};padding:8px 18px;overflow-y:auto;min-height:0}
.gfm-button{padding:10px 18px;border-radius:8px;background:${PAPER}!important;box-shadow:inset 0 0 0 1.5px ${INK};font-weight:650!important}
.gfm-go{background:${PARK}!important;color:${PAPER}!important;box-shadow:none}
.gfm-page :focus,.gfm-load :focus{outline:3px solid ${FOCUS};outline-offset:2px}
.gfm-actions{display:flex;gap:12px;flex-wrap:wrap}
.gfm-set{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,300px);gap:2px 24px;align-items:center;padding:12px 0}
.gfm-set+.gfm-set{border-top:1px solid ${HAIR}}
.gfm-set b{font-weight:600;font-size:15px}
.gfm-set small{grid-column:1;font-size:13px;color:${INK_SOFT}}
.gfm-set .gfm-control{grid-column:2;grid-row:1/span 2;display:flex;gap:6px;align-items:center}
.gfm-seg{flex:1;padding:8px 6px!important;border-radius:7px;background:${WELL}!important;color:${INK}!important;text-align:center!important;font-weight:600!important;font-size:13px!important}
.gfm-seg[aria-checked=true],.gfm-seg[aria-selected=true]{background:${INK}!important;color:${PAPER}!important}
.gfm-shot{padding:3px!important;line-height:0}
.gfm-shot svg{display:block;width:100%;height:auto;border-radius:5px}
.gfm-shot[aria-checked=true]{background:${FOCUS}!important}
.gfm-shot[aria-checked=false] svg{opacity:.62}
.gfm-set input[type=range]{flex:1;min-width:0;accent-color:${PARK};height:24px;border-radius:6px}
.gfm-read{min-width:48px;text-align:right;font-variant-numeric:tabular-nums}
.gfm-tabs{display:flex;gap:6px;flex-wrap:wrap}
.gfm-tabs .gfm-seg{flex:0 1 auto;padding:8px 16px!important}
.gfm table{width:100%;border-collapse:collapse}
.gfm th{padding:9px 12px 7px 0;text-align:left;font-size:13px;font-weight:600;color:${INK_SOFT}}
.gfm td{padding:6px 12px 6px 0;border-top:1px solid ${HAIR};width:32%}
.gfm td:first-child{width:36%;font-weight:600}
.gfm kbd{display:inline-block;min-width:24px;padding:1px 7px;margin:1px 0;border-radius:5px;background:${PAPER};box-shadow:inset 0 0 0 1px ${inkVeil(0.45)},inset 0 -2px 0 ${inkVeil(0.2)};font:600 12px/20px ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;text-align:center;white-space:nowrap}
.gfm kbd[data-face]{background:${INK};box-shadow:none;font-size:15px}
.gfm-foot{position:absolute;left:0;right:0;bottom:0;height:56px;padding:0 clamp(28px,6vw,96px);display:flex;align-items:center;gap:20px;font-size:13px;color:${INK};white-space:nowrap}
.gfm-foot span{display:inline-flex;gap:6px;align-items:center}
.gfm-foot .gfm-wake{margin-left:auto}
.gfm-main .gfm-foot{background:${FOG}}
.gfm-load{width:min(520px,100%)}
.gfm-status{display:flex;justify-content:space-between;gap:16px;margin:26px 0 8px;font-size:15px;font-variant-numeric:tabular-nums}
.gfm-track{height:8px;border-radius:4px;background:${inkVeil(0.2)};overflow:hidden}
.gfm-bar{height:100%;width:0;border-radius:4px;background:${PARK}}
.gfm-track[data-unknown] .gfm-bar{width:30%;animation:gfm-slide 1.5s ease-in-out infinite alternate}
.gfm-load .gfm-actions{margin-top:26px}
.gfm-fog{will-change:transform}
@keyframes gfm-drift{from{transform:translate3d(-9%,0,0)}to{transform:translate3d(13%,0,0)}}
@keyframes gfm-slide{from{transform:translateX(0)}to{transform:translateX(233%)}}
@media (max-width:1100px){.gfm-main .gfm-scrim{background:linear-gradient(90deg,${paperVeil(0.9)},${paperVeil(0.8)} 48%,${paperVeil(0.14)} 68%,${paperVeil(0)} 80%)}}
@media (max-width:760px){.gfm-foot{gap:12px;font-size:12px}.gfm-set{grid-template-columns:1fr}.gfm-set .gfm-control{grid-column:1;grid-row:auto}}
@media (max-height:620px){.gfm-item{height:44px;padding:3px 14px}.gfm-minor .gfm-item{height:40px;padding:1px 14px}.gfm-list{margin-top:14px}.gfm-name{transform:translateY(7px)}.gfm-item[data-describe]{height:48px}}
@media (prefers-reduced-motion:reduce){.gfm,.gfm *{animation:none!important;transition:none!important}}
.gfm[data-still],.gfm[data-still] *{animation:none!important;transition:none!important}
[data-touch] .gfm-foot{display:none}
[data-touch] .gfm-stage{inset:0;padding:max(8px,var(--sa-t)) calc(12px + var(--sa-r)) max(8px,var(--sa-b)) calc(12px + var(--sa-l))}
[data-touch] .gfm-page{position:relative;padding:0;gap:8px}
[data-touch] .gfm-page>h2{display:flex;align-items:center;min-height:44px;padding-right:100px;font-size:22px}
[data-touch] .gfm-page>[data-menu-back]{position:absolute;top:0;right:0;min-width:88px;text-align:center}
[data-touch] .gfm-panel{overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y}
[data-touch] .gfm-button{min-width:44px;min-height:44px}
[data-touch] .gfm-seg{min-height:44px}
[data-touch] .gfm-set{padding:6px 0}
[data-touch] .gfm-set input[type=range]{height:44px}
[data-touch] .gfm-tabs{flex:none;margin:-5px;padding:5px;flex-wrap:nowrap;overflow-x:auto;overscroll-behavior:contain;scrollbar-width:none}
[data-touch] .gfm-tabs .gfm-seg{flex:none}
[data-touch] .gfm-item{min-height:44px}
[data-touch] .gfm-keys{display:none}
[data-touch] .gfm .gfm-set small{opacity:1}
[data-touch] .gfm-figure{bottom:0;right:var(--sa-r)}
[data-touch] .gfm-glass td:last-child{width:auto}
[data-touch] .gfm-glass td:first-child{width:96px;text-align:center}
[data-touch] .gfm-glass .up-icon{vertical-align:middle}
@media (orientation:portrait){
[data-touch] .gfm-main .gfm-stage{justify-content:flex-end;padding-bottom:calc(18px + var(--sa-b))}
[data-touch] .gfm-main h1{position:absolute;top:calc(14px + var(--sa-t));left:calc(14px + var(--sa-l))}
[data-touch] .gfm-main.gfm-wide .gfm-stage{justify-content:center}
[data-touch] .gfm-figure{left:0;right:0;width:auto;top:calc(20px + var(--sa-t));bottom:auto;height:calc(100dvh - 372px)}
[data-touch] .gfm-main:not(.gfm-wide) .gfm-scrim{background:linear-gradient(0deg,${paperVeil(0.94)} 300px,${paperVeil(0)} 440px)}
}
@media (max-height:480px){[data-touch] .gfm h1{font-size:30px}[data-touch] .gfm-sub{margin-top:2px;font-size:14px}}
`;

function installStyle(): void {
  // The safe areas a touch page is laid out by are declared there.
  addPaperStyle();
  if (document.getElementById(STYLE_ID) !== null) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE;
  document.head.append(style);
}

export function menuElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== '') {
    node.className = className;
  }
  node.textContent = text;
  return node;
}

export function menuButton(label: string, className: string, run: () => void): HTMLButtonElement {
  const button = menuElement('button', className, label);
  button.type = 'button';
  button.addEventListener('click', run);
  return button;
}

export interface MenuItem {
  readonly id: string;
  readonly label: string;
  /** One line: what choosing it does. */
  readonly description: string;
  run(): void;
  /** Drawn smaller, under a gap: the entries that are not what most people came for. */
  readonly minor?: boolean;
  /** Keeps the line on screen, for entries that have to be told apart before one is chosen. */
  readonly describe?: boolean;
  /** Asked before `run`, for anything that cannot be taken back. */
  readonly confirm?: { readonly title: string; readonly body: string; readonly accept: string };
}

/** One line of the Settings page. `get` is read again after every change. */
export type MenuSetting =
  | {
      readonly kind: 'choice';
      readonly label: string;
      /** About a key, and so left out where there are none. */
      readonly needsKeys?: true;
      readonly hint?: string | (() => string);
      readonly options: readonly {
        readonly value: string;
        readonly label: string;
        /** Shown in place of the label, which is then only read out. Markup of our own making. */
        readonly picture?: string;
      }[];
      get(): string;
      set(value: string): void;
    }
  | {
      readonly kind: 'switch';
      readonly label: string;
      readonly hint?: string | (() => string);
      get(): boolean;
      set(on: boolean): void;
    }
  | {
      readonly kind: 'range';
      readonly label: string;
      readonly hint?: string | (() => string);
      readonly min: number;
      readonly max: number;
      readonly step: number;
      readonly format?: (value: number) => string;
      get(): number;
      set(value: number): void;
    };

export interface MenuSettings {
  readonly rows: readonly MenuSetting[];
  /** Subscribes to changes from elsewhere. @returns An unsubscribe function. */
  readonly onChange?: (listener: () => void) => () => void;
}

export interface StandardSettingsOptions {
  readonly accessibility: AccessibilityState;
  readonly controller?: Pick<
    ControllerSettings,
    'vibration' | 'setVibration' | 'sound' | 'setSound' | 'status' | 'onChange'
  >;
  /** Runs after a new vibration strength is picked, so the player can be handed a sample. */
  readonly onVibrationChange?: () => void;
  /** Rows of the caller's own, after the standard ones. */
  readonly extra?: readonly MenuSetting[];
}

/** The settings a player wants from a menu, over the states the game already keeps. */
export function standardMenuSettings(options: StandardSettingsOptions): MenuSettings {
  const { accessibility, controller, extra = [] } = options;
  const rows: MenuSetting[] = [
    {
      kind: 'range',
      label: 'Look sensitivity',
      hint: 'How fast the camera turns',
      // In hundredths, so the slider never reports 1.0500000000000003.
      min: Math.round(MIN_LOOK_SENSITIVITY * 100),
      max: Math.round(MAX_LOOK_SENSITIVITY * 100),
      step: 5,
      format: (value) => `${String(value)}%`,
      get: () => Math.round(accessibility.lookSensitivity * 100),
      set: (value) => {
        accessibility.set({ lookSensitivity: value / 100 });
      },
    },
    {
      kind: 'choice',
      label: 'Camera motion',
      hint: 'Reduced drops the drunk sway',
      options: [
        { value: 'full', label: 'Full' },
        { value: 'reduced', label: 'Reduced' },
      ],
      get: () => (accessibility.reduceMotion ? 'reduced' : 'full'),
      set: (value) => {
        accessibility.set({ reduceMotion: value === 'reduced' });
      },
    },
    {
      kind: 'choice',
      label: 'Sprint on Shift',
      needsKeys: true,
      hint: 'Hold it down, or press once',
      options: [
        { value: 'hold', label: 'Hold' },
        { value: 'toggle', label: 'Toggle' },
      ],
      get: () => accessibility.sprintMode,
      set: (value) => {
        accessibility.set({ sprintMode: value === 'toggle' ? 'toggle' : 'hold' });
      },
    },
    {
      kind: 'choice',
      label: 'Picture',
      hint: 'Automatic softens it a little when the game runs slow',
      options: [
        { value: 'auto', label: 'Automatic' },
        { value: 'sharp', label: 'Sharp' },
        { value: 'fast', label: 'Fast' },
      ],
      get: () => pictureQuality().mode,
      set: (value) => {
        pictureQuality().setMode(isPictureQualityMode(value) ? value : 'auto');
      },
    },
    {
      kind: 'choice',
      label: 'Look',
      options: [
        { value: 'print', label: 'Printed', picture: PRINT_PICTURE },
        { value: 'real', label: 'Photographed', picture: REAL_PICTURE },
      ],
      get: () => pictureLook().name,
      set: (value) => {
        pictureLook().setName(isPictureLookName(value) ? value : 'print');
      },
    },
  ];
  if (controller !== undefined) {
    rows.push(
      {
        kind: 'choice',
        label: 'Vibration',
        hint: 'Punches, crashes and engines, in your hands',
        options: [
          { value: 'off', label: 'Off' },
          { value: 'light', label: 'Light' },
          { value: 'full', label: 'Full' },
        ],
        get: () => controller.vibration,
        set: (value) => {
          controller.setVibration(value === 'off' || value === 'light' ? value : 'full');
          options.onVibrationChange?.();
        },
      },
      {
        kind: 'choice',
        label: 'Sound effects',
        hint: () => controller.status,
        options: [
          { value: 'computer', label: 'Computer' },
          { value: 'both', label: 'Both' },
          { value: 'controller', label: 'Controller' },
        ],
        get: () => controller.sound,
        set: (value) => {
          void controller.setSound(value === 'both' || value === 'controller' ? value : 'computer');
        },
      },
    );
  }
  return {
    rows: [...rows, ...extra],
    onChange: (listener) => {
      const stops = [accessibility.onChange(listener), controller?.onChange(listener)];
      return () => {
        for (const stop of stops) {
          stop?.();
        }
      };
    },
  };
}

export interface MenuPage {
  /** Goes on the stage. */
  readonly node: HTMLElement;
  /** Focused first. Left out, the first control is. */
  readonly focus?: HTMLElement;
  readonly onBack?: () => void;
  readonly onSection?: (step: -1 | 1) => void;
  /** Dims the whole picture, for a page that spreads across it. */
  readonly wide?: boolean;
  readonly dispose?: () => void;
}

export interface MenuShellOptions {
  readonly container: HTMLElement;
  /** Read out by a screen reader when the menu opens. */
  readonly label: string;
  readonly variant: 'main' | 'pause';
  readonly backdrop?: HTMLElement;
  /** Read each time the list is shown, so a chapter finished since is a chapter named. */
  readonly home: () => {
    readonly heading: string;
    readonly subheading?: string;
    readonly items: readonly MenuItem[];
  };
  readonly settings?: MenuSettings;
  /** Back, pressed on the list itself. */
  readonly onHomeBack?: () => void;
  readonly onOptions?: () => void;
  readonly onFeedback?: (kind: MenuFeedback, device: MenuDevice) => void;
  /** The game's own reduced-motion setting. The system's is always respected. */
  readonly reduceMotion?: boolean;
}

export interface MenuShell {
  readonly root: HTMLElement;
  readonly pad: MenuPad;
  /** @param focusId Which item to stand on. Defaults to the one last chosen. */
  showHome(focusId?: string): void;
  showControls(): void;
  showSettings(): void;
  showPage(page: MenuPage): void;
  /** @param fade Lets go of the input at once and the picture a moment later. */
  dispose(fade?: boolean): void;
}

const FADE_MS = 320;

/** What to call buttons before any pad has spoken: the pad this game was made with. */
const USUAL_LABELS = padLabels('DualSense');

function namesFor(pad: MenuPad): Readonly<Record<string, string>> {
  return padButtonNames(pad.connected ? pad.labels : USUAL_LABELS);
}

function drawBinding(
  cell: HTMLElement,
  binding: string,
  names?: Readonly<Record<string, string>>,
): void {
  const parts = bindingParts(binding, names);
  if (parts.length === 0) {
    cell.textContent = 'None';
    cell.style.opacity = '0.6';
    return;
  }
  parts.forEach((part, index) => {
    if (index > 0) {
      cell.append(' ');
    }
    if (!part.key) {
      cell.append(part.text);
      return;
    }
    const key = menuElement('kbd', '', part.text);
    const colour = faceSymbolColour(part.text);
    if (colour !== undefined) {
      key.dataset['face'] = '';
      key.style.color = colour;
    }
    cell.append(key);
  });
}

export function createMenuShell(options: MenuShellOptions): MenuShell {
  installStyle();
  const root = menuElement('div', `gfm gfm-${options.variant}`);
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', options.label);
  if (options.reduceMotion === true) {
    root.dataset['still'] = '';
  }
  const stage = menuElement('div', 'gfm-stage');
  const foot = menuElement('div', 'gfm-foot');
  if (options.backdrop !== undefined) {
    root.append(options.backdrop);
  }
  root.append(menuElement('div', 'gfm-scrim'), stage, foot);
  options.container.append(root);

  let page: MenuPage | null = null;
  let lastItem: string | undefined;
  /** Redraws whatever on the page names a button, when the pad in use changes. */
  let relabel: (() => void) | null = null;

  const paintFoot = (pad: MenuPad): void => {
    const byPad = pad.device === 'pad';
    const names = namesFor(pad);
    const hint = (binding: string, meaning: string): HTMLElement => {
      const node = menuElement('span');
      drawBinding(node, binding, names);
      node.append(meaning);
      return node;
    };
    const hints = byPad
      ? [hint('{dpad}', 'Move'), hint('{south}', 'Select')]
      : [hint('{↑} {↓}', 'Move'), hint('{Enter}', 'Select')];
    if (page?.onSection !== undefined) {
      hints.push(
        hint(byPad ? '{leftShoulder} {rightShoulder}' : '{Page Up} {Page Down}', 'Section'),
      );
    }
    if (page?.onBack !== undefined) {
      hints.push(hint(byPad ? '{east}' : '{Esc}', 'Back'));
    }
    if (!pad.connected) {
      hints.push(menuElement('span', 'gfm-wake', 'Using a controller? Press any button on it'));
    }
    foot.replaceChildren(...hints);
  };

  const pad = createMenuPad({
    root,
    hoverFocus: true,
    onBack: () => {
      page?.onBack?.();
    },
    onSection: (step) => {
      page?.onSection?.(step);
    },
    ...(options.onOptions === undefined ? {} : { onOptions: options.onOptions }),
    onFeedback: (kind, device) => {
      // Back on the main list leads nowhere, and should not sound as if it did.
      const real = kind === 'back' && page?.onBack === undefined ? 'denied' : kind;
      options.onFeedback?.(real, device);
    },
    onDeviceChange: (changed) => {
      paintFoot(changed);
      relabel?.();
    },
  });

  const showPage = (next: MenuPage): void => {
    // The page a menu opens with is not turned to.
    if (page !== null) uiSound.play('cardSlide');
    page?.dispose?.();
    page = next;
    relabel = null;
    root.classList.toggle('gfm-wide', next.wide === true);
    stage.replaceChildren(next.node);
    paintFoot(pad);
    pad.focus(next.focus ?? null);
  };

  const backButton = (onBack: () => void): HTMLButtonElement => {
    const button = menuButton('Back', 'gfm-button', onBack);
    button.dataset['menuBack'] = '';
    button.style.alignSelf = 'flex-start';
    return button;
  };

  const showConfirm = (item: MenuItem, ask: NonNullable<MenuItem['confirm']>): void => {
    const node = menuElement('div', 'gfm-page');
    const actions = menuElement('div', 'gfm-actions');
    const goBack = (): void => {
      showHome(item.id);
    };
    const keep = backButton(goBack);
    actions.append(
      keep,
      menuButton(ask.accept, 'gfm-button gfm-go', () => {
        item.run();
      }),
    );
    node.append(menuElement('h2', '', ask.title), menuElement('p', 'gfm-sub', ask.body), actions);
    // Focus starts on the way out: a second press of the same button must not be the yes.
    showPage({ node, focus: keep, onBack: goBack });
  };

  const showHome = (focusId: string | undefined = lastItem): void => {
    const { heading, subheading, items } = options.home();
    const node = menuElement('div');
    node.style.width = '100%';
    node.append(menuElement('h1', '', heading));
    if (subheading !== undefined) {
      node.append(menuElement('p', 'gfm-sub', subheading));
    }
    const list = menuElement('ul', 'gfm-list');
    const buttons: HTMLButtonElement[] = [];
    let focus: HTMLButtonElement | undefined;
    items.forEach((item, index) => {
      const button = menuButton('', 'gfm-item', () => {
        lastItem = item.id;
        if (item.confirm === undefined) {
          item.run();
        } else {
          showConfirm(item, item.confirm);
        }
      });
      const name = menuElement('span', 'gfm-name', item.label);
      const line = menuElement('span', 'gfm-line', item.description);
      button.toggleAttribute('data-describe', item.describe === true);
      // Most lines are on screen only for the item in hand, but a screen reader gets them always.
      name.id = `gfm-name-${item.id}`;
      line.id = `gfm-line-${item.id}`;
      button.setAttribute('aria-labelledby', name.id);
      button.setAttribute('aria-describedby', line.id);
      button.append(name, line);
      button.addEventListener('focus', () => {
        for (const other of buttons) {
          other.toggleAttribute('data-selected', other === button);
        }
      });
      buttons.push(button);
      if (item.id === focusId) {
        focus = button;
      }
      const entry = menuElement('li', item.minor === true ? 'gfm-minor' : '');
      if (item.minor === true && items[index - 1]?.minor !== true) {
        entry.classList.add('gfm-gap');
      }
      entry.append(button);
      list.append(entry);
    });
    node.append(list);
    showPage({
      node,
      ...(focus === undefined ? {} : { focus }),
      ...(options.onHomeBack === undefined ? {} : { onBack: options.onHomeBack }),
    });
  };

  const showControls = (): void => {
    const node = menuElement('div', 'gfm-page');
    const tabs = menuElement('div', 'gfm-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Controls');
    const panel = menuElement('div', 'gfm-panel');
    panel.id = 'gfm-controls';
    panel.dataset['menuScroll'] = '';
    panel.setAttribute('role', 'tabpanel');
    let index = 0;
    const isGlass = touchMode().active;
    const sections = isGlass ? TOUCH_SECTIONS : CONTROL_SECTIONS;

    const draw = (): void => {
      const section = sections[index];
      if (section === undefined) {
        return;
      }
      buttons.forEach((button, at) => {
        button.setAttribute('aria-selected', String(at === index));
        button.tabIndex = at === index ? 0 : -1;
      });
      panel.setAttribute('aria-label', section.label);
      const table = menuElement('table', isGlass ? 'gfm-glass' : '');
      const body = table.createTBody();
      panel.replaceChildren(table);
      panel.scrollTop = 0;
      if ('glass' in section) {
        for (const { icons, says } of section.glass) {
          const line = body.insertRow();
          line.insertCell().append(...icons.map((name) => icon(name, 28)));
          line.insertCell().textContent = says;
        }
        return;
      }
      const head = table.createTHead().insertRow();
      for (const title of ['Action', 'Controller', 'Keyboard and mouse']) {
        const cell = menuElement('th', '', title);
        cell.scope = 'col';
        head.append(cell);
      }
      const names = namesFor(pad);
      for (const row of section.rows) {
        const line = body.insertRow();
        line.insertCell().textContent = row.action;
        drawBinding(line.insertCell(), row.pad, names);
        drawBinding(line.insertCell(), row.keys);
      }
    };
    const buttons = sections.map((section, at) => {
      const button = menuButton(section.label, 'gfm-seg', () => {
        index = at;
        draw();
      });
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', panel.id);
      return button;
    });
    tabs.append(...buttons);
    const goBack = (): void => {
      showHome();
    };
    // The licences of the map and the city model ask for this to be where a player can find it.
    const credit = menuElement(
      'p',
      '',
      'Map data © OpenStreetMap contributors (ODbL). City model by jack.simmons on Sketchfab (CC BY 4.0), changed.',
    );
    credit.style.cssText = 'margin:0;font-size:12px;opacity:.75';
    node.append(menuElement('h2', '', 'Controls'), tabs, panel, credit, backButton(goBack));
    draw();
    const first = buttons[0];
    showPage({
      node,
      wide: true,
      ...(first === undefined ? {} : { focus: first }),
      onBack: goBack,
      onSection: (step) => {
        const next = buttons[(index + step + buttons.length) % buttons.length];
        next?.focus();
        next?.click();
      },
    });
    relabel = draw;
  };

  const showSettings = (): void => {
    const settings = options.settings;
    if (settings === undefined) {
      return;
    }
    const node = menuElement('div', 'gfm-page');
    const panel = menuElement('div', 'gfm-panel');
    const paints: (() => void)[] = [];
    const paint = (): void => {
      for (const each of paints) {
        each();
      }
    };

    settings.rows.forEach((setting, at) => {
      const row = menuElement(
        'div',
        setting.kind === 'choice' && setting.needsKeys === true ? 'gfm-set gfm-keys' : 'gfm-set',
      );
      const label = menuElement('b', '', setting.label);
      label.id = `gfm-setting-${String(at)}`;
      const control = menuElement('div', 'gfm-control');
      row.append(label, control);
      const { hint } = setting;
      if (hint !== undefined) {
        const small = menuElement('small');
        if (typeof hint === 'function') {
          small.setAttribute('role', 'status');
        }
        row.append(small);
        paints.push(() => {
          const text = typeof hint === 'function' ? hint() : hint;
          // Written only when it differs, or a screen reader announces it on every change.
          if (small.textContent !== text) {
            small.textContent = text;
          }
        });
      }
      if (setting.kind === 'range') {
        const input = menuElement('input');
        input.type = 'range';
        input.min = String(setting.min);
        input.max = String(setting.max);
        input.step = String(setting.step);
        input.setAttribute('aria-labelledby', label.id);
        const read = menuElement('span', 'gfm-read');
        input.addEventListener('input', () => {
          setting.set(Number(input.value));
          paint();
        });
        control.append(input, read);
        paints.push(() => {
          const value = setting.get();
          input.value = String(value);
          read.textContent = setting.format?.(value) ?? String(value);
          input.setAttribute('aria-valuetext', read.textContent);
        });
      } else if (setting.kind === 'switch') {
        const button = menuButton('', 'gfm-seg', () => {
          setting.set(!setting.get());
          paint();
        });
        button.setAttribute('role', 'switch');
        button.setAttribute('aria-labelledby', label.id);
        control.append(button);
        paints.push(() => {
          const on = setting.get();
          button.setAttribute('aria-checked', String(on));
          button.textContent = on ? 'On' : 'Off';
        });
      } else {
        control.setAttribute('role', 'radiogroup');
        control.setAttribute('aria-labelledby', label.id);
        for (const option of setting.options) {
          const button = menuButton(option.label, 'gfm-seg', () => {
            setting.set(option.value);
            paint();
          });
          button.setAttribute('role', 'radio');
          if (option.picture !== undefined) {
            button.classList.add('gfm-shot');
            button.setAttribute('aria-label', option.label);
            button.innerHTML = option.picture;
          }
          control.append(button);
          paints.push(() => {
            const on = setting.get() === option.value;
            button.setAttribute('aria-checked', String(on));
            button.tabIndex = on ? 0 : -1;
          });
        }
      }
      panel.append(row);
    });
    paint();
    const stop = settings.onChange?.(paint);
    const goBack = (): void => {
      showHome();
    };
    node.append(menuElement('h2', '', 'Settings'), panel, backButton(goBack));
    showPage({
      node,
      wide: true,
      onBack: goBack,
      ...(stop === undefined ? {} : { dispose: stop }),
    });
  };

  let gone = false;
  return {
    root,
    pad,
    showHome,
    showControls,
    showSettings,
    showPage,
    dispose(fade = false): void {
      if (gone) {
        return;
      }
      gone = true;
      page?.dispose?.();
      page = null;
      pad.dispose();
      if (!fade) {
        root.remove();
        return;
      }
      root.dataset['leaving'] = '';
      root.inert = true;
      setTimeout(() => {
        root.remove();
      }, FADE_MS);
    },
  };
}
