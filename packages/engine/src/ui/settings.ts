/**
 * The settings panel: top-right, closed by default, opened with the gear or `F4`.
 *
 * Deliberately a third overlay rather than a section of either existing one. `hud/hud.ts` is
 * the game — health, items, the prompt line — and is always on. `debug/overlay.ts` is F3
 * diagnostics and is meant to be off. This is neither: it is the handful of knobs a person
 * wants while *testing* the game, and it is per-person rather than per-world, which is why it
 * remembers nothing and ships no defaults anybody else has to live with.
 *
 * ## Why the sky control is here and not only in `/time`
 *
 * `/time 18:30` already worked, and it was not enough. A typed override is invisible: nothing
 * on screen says the sun has been frozen, so the only evidence is a sun that will not move —
 * which is why the override used to be locked to builder mode and dropped on exit. A control
 * that shows its own state removes that failure instead of guarding against it, so the lock
 * is gone and the panel is reachable whenever you are.
 *
 * **The game starts in daylight and "Live time" is the opt-in.** The panel is what makes that
 * safe: a frozen sky used to be an invisible state, so freezing it by default would have been
 * indefensible — but the control that undid it is now on screen with the state written next to
 * it, and that is the whole argument for which way round the default goes. Opening the panel
 * still changes nothing until something in it is touched.
 *
 * ## Why the F3 overlay is switchable from here too
 *
 * Same argument. `F3` is only a control if you already know it exists, and on a laptop it is
 * a chord behind a function-key row. The panel does not own that state — it reads and writes
 * the overlay and repaints when the overlay says so, so the key keeps working and the two can
 * never disagree.
 *
 * DOM, not a rendered layer — same reasoning as the HUD. The browser has widgets and they
 * cost no draw calls against a budget of 150.
 */

import type { DebugOverlay } from '../debug/overlay.js';
import {
  MAX_LOOK_SENSITIVITY,
  MIN_LOOK_SENSITIVITY,
  type AccessibilityState,
} from './accessibility.js';
import type { SoundOutput } from '../audio/controller-speaker.js';
import type { ControllerSettings, VibrationStrength } from '../input/controller-settings.js';
import {
  DEFAULT_CLOCK_MINUTES,
  clockMinutesToUtcMs,
  formatClockMinutes,
  utcMsToClockMinutes,
  type TimeOfDayState,
} from '../gameplay/time-of-day.js';

export interface SettingsPanelOptions {
  /** The element the canvas lives in, shared with the HUD. */
  readonly container: HTMLElement;
  readonly time: TimeOfDayState;
  /**
   * The F3 overlay, when there is one. Omitted in a test or a headless embed, and the
   * section is then absent rather than dead.
   */
  readonly overlay?: Pick<DebugOverlay, 'visible' | 'setVisible' | 'onVisibleChange'>;
  /**
   * The accessibility settings, when the caller keeps a set. Omitted in a headless embed, and
   * the section is then absent rather than dead — the same contract `overlay` has.
   */
  readonly accessibility?: AccessibilityState;
  /** The gamepad's settings. Omitted, the section is absent. */
  readonly controller?: ControllerSettings;
  /** Runs after a new vibration strength is picked, so the player can be handed a sample of it. */
  readonly onVibrationChange?: () => void;
  /** `KeyboardEvent.code` that toggles the panel. Defaults to `'F4'`. */
  readonly toggleKey?: string;
  /** Injected so a test does not have to move the machine's clock. Defaults to `Date.now`. */
  readonly now?: () => number;
}

export interface SettingsPanel {
  readonly open: boolean;
  setOpen(open: boolean): void;
  dispose(): void;
}

const MINUTES_PER_DAY = 1440;

const ROOT_STYLE = [
  'position:absolute',
  'inset:0 0 auto auto',
  'padding:16px',
  'display:flex',
  'flex-direction:column',
  'gap:8px',
  'align-items:flex-end',
  "font:500 13px/1.4 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif",
  'color:#e8edf7',
  'user-select:none',
  // The column itself must not eat clicks meant for the world behind it; the two controls
  // below opt back in individually.
  'pointer-events:none',
].join(';');

const BUTTON_STYLE = [
  'pointer-events:auto',
  'cursor:pointer',
  'width:34px',
  'height:34px',
  'border:0',
  'border-radius:8px',
  'background:rgba(10,14,22,0.72)',
  'box-shadow:inset 0 0 0 1px rgba(232,237,247,0.2)',
  'color:#e8edf7',
  'font-size:16px',
  'line-height:1',
  'display:flex',
  'align-items:center',
  'justify-content:center',
].join(';');

const PANEL_STYLE = [
  'pointer-events:auto',
  'width:236px',
  // Scrolls on a short window, and stops above the camera and microphone button in the corner.
  'box-sizing:content-box',
  'max-height:calc(100vh - 148px)',
  'overflow-y:auto',
  'padding:12px',
  'border-radius:10px',
  'background:rgba(10,14,22,0.82)',
  'box-shadow:inset 0 0 0 1px rgba(232,237,247,0.2)',
  'display:flex',
  'flex-direction:column',
  'gap:10px',
].join(';');

const LABEL_STYLE = [
  'font-size:11px',
  'letter-spacing:0.06em',
  'text-transform:uppercase',
  'color:rgba(232,237,247,0.6)',
].join(';');

const CHOICE_ROW_STYLE = 'display:flex;gap:6px';

const CHOICE_STYLE = [
  'flex:1',
  'cursor:pointer',
  'padding:6px 0',
  'border:0',
  'border-radius:6px',
  'background:rgba(232,237,247,0.08)',
  'color:rgba(232,237,247,0.6)',
  "font:600 12px/1 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif",
].join(';');

/** The line under a control that says what the control did. Tabular so it stops jittering. */
const READOUT_STYLE = 'font-variant-numeric:tabular-nums;font-size:12px';

const DIM_COLOR = 'rgba(232,237,247,0.6)';

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = style;
  return node;
}

/**
 * Lights the selected half of a choice pair. Every pair in the panel reads the same way.
 *
 * `aria-pressed` as well as the colours, because the colours are the entire state indicator
 * and a screen reader cannot see them. Same reason the sliders below carry labels.
 */
function paintChoice(node: HTMLButtonElement, on: boolean): void {
  node.style.background = on ? 'rgba(232,237,247,0.9)' : 'rgba(232,237,247,0.08)';
  node.style.color = on ? '#0d1119' : DIM_COLOR;
  node.setAttribute('aria-pressed', String(on));
}

/** A titled row of mutually exclusive buttons. */
function buildChoiceRow(
  panel: HTMLElement,
  title: string,
  labels: readonly string[],
): HTMLButtonElement[] {
  const heading = element('div', LABEL_STYLE);
  heading.textContent = title;

  const row = element('div', CHOICE_ROW_STYLE);
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', title);

  const buttons = labels.map((label) => {
    const button = element('button', CHOICE_STYLE);
    button.type = 'button';
    button.textContent = label;
    return button;
  });
  row.append(...buttons);

  panel.append(heading, row);
  return buttons;
}

/** The On/Off-style pair, which is most of the panel. They differ only in wording. */
function buildChoicePair(
  panel: HTMLElement,
  title: string,
  labels: readonly [string, string],
): readonly [HTMLButtonElement, HTMLButtonElement] {
  return buildChoiceRow(panel, title, labels) as [HTMLButtonElement, HTMLButtonElement];
}

/** The two halves of the overlay's On/Off pair, kept so `render` can paint them. */
interface OverlayChoices {
  readonly on: HTMLButtonElement;
  readonly off: HTMLButtonElement;
}

function buildOverlayChoices(panel: HTMLElement): OverlayChoices {
  const [on, off] = buildChoicePair(panel, 'Debug overlay', ['On', 'Off']);

  // Named rather than hidden: the key is faster than the panel once you know it exists, and
  // the buttons are how you find out it exists.
  const hint = element('div', `${READOUT_STYLE};color:${DIM_COLOR}`);
  hint.textContent = 'F3 does the same';
  panel.append(hint);

  return { on, off };
}

/** The accessibility controls, kept so `render` can paint them from the state. */
interface AccessibilityControls {
  readonly motionOn: HTMLButtonElement;
  readonly motionOff: HTMLButtonElement;
  readonly sprintHold: HTMLButtonElement;
  readonly sprintToggle: HTMLButtonElement;
  readonly sensitivity: HTMLInputElement;
  readonly sensitivityReadout: HTMLElement;
}

/**
 * The accessibility section.
 *
 * A divider above it and a title on it, because these are not more testing knobs: the rest of
 * the panel changes what you are looking at, and this changes whether the game can be played
 * at all. The wording is what the setting *does* rather than what it is named after — "Reduce
 * motion / Full motion" beats a checkbox called "reduceMotion", which reads as a question
 * about the implementation.
 */
function buildAccessibility(panel: HTMLElement): AccessibilityControls {
  const rule = element(
    'div',
    'flex:none;height:1px;background:rgba(232,237,247,0.16);margin:2px 0',
  );
  const title = element('div', `${LABEL_STYLE};color:rgba(232,237,247,0.85)`);
  title.textContent = 'Accessibility';
  panel.append(rule, title);

  const [motionOn, motionOff] = buildChoicePair(panel, 'Camera motion', ['Full', 'Reduced']);
  const motionHint = element('div', `${READOUT_STYLE};color:${DIM_COLOR}`);
  motionHint.textContent = 'Reduced drops the drunk camera sway';
  panel.append(motionHint);

  const [sprintHold, sprintToggle] = buildChoicePair(panel, 'Sprint', ['Hold', 'Toggle']);

  const sensitivityHeading = element('label', LABEL_STYLE);
  sensitivityHeading.textContent = 'Look sensitivity';
  sensitivityHeading.htmlFor = 'gf-look-sensitivity';
  const sensitivity = element('input', 'width:100%;cursor:pointer;accent-color:#7bc96f');
  sensitivity.id = 'gf-look-sensitivity';
  sensitivity.type = 'range';
  // In hundredths, because `input[type=range]` reports strings and a step of 0.05 accumulates
  // the usual float dust into a readout that says "1.0500000000000003".
  sensitivity.min = String(Math.round(MIN_LOOK_SENSITIVITY * 100));
  sensitivity.max = String(Math.round(MAX_LOOK_SENSITIVITY * 100));
  sensitivity.step = '5';
  const sensitivityReadout = element('div', READOUT_STYLE);
  panel.append(sensitivityHeading, sensitivity, sensitivityReadout);

  return { motionOn, motionOff, sprintHold, sprintToggle, sensitivity, sensitivityReadout };
}

const SOUND_OUTPUTS: readonly { readonly value: SoundOutput; readonly label: string }[] =
  Object.freeze([
    { value: 'computer', label: 'Computer' },
    { value: 'both', label: 'Both' },
    { value: 'controller', label: 'Controller' },
  ]);

const VIBRATION_STRENGTHS: readonly {
  readonly value: VibrationStrength;
  readonly label: string;
}[] = Object.freeze([
  { value: 'off', label: 'Off' },
  { value: 'light', label: 'Light' },
  { value: 'full', label: 'Full' },
]);

/** Builds the controller section. @returns A function that repaints it. */
function buildController(
  panel: HTMLElement,
  controller: ControllerSettings,
  onVibrationChange: (() => void) | undefined,
): () => void {
  const rule = element(
    'div',
    'flex:none;height:1px;background:rgba(232,237,247,0.16);margin:2px 0',
  );
  const title = element('div', `${LABEL_STYLE};color:rgba(232,237,247,0.85)`);
  title.textContent = 'Controller';
  panel.append(rule, title);

  const outputs = buildChoiceRow(
    panel,
    'Sound effects',
    SOUND_OUTPUTS.map(({ label }) => label),
  );
  const status = element('div', `${READOUT_STYLE};color:${DIM_COLOR}`);
  // Announced, because the answer to the click arrives after a permission prompt or two.
  status.setAttribute('role', 'status');
  panel.append(status);
  const strengths = buildChoiceRow(
    panel,
    'Vibration',
    VIBRATION_STRENGTHS.map(({ label }) => label),
  );

  outputs.forEach((button, index) => {
    const output = SOUND_OUTPUTS[index];
    if (output !== undefined) {
      button.addEventListener('click', () => {
        void controller.setSound(output.value);
      });
    }
  });
  strengths.forEach((button, index) => {
    const strength = VIBRATION_STRENGTHS[index];
    if (strength !== undefined) {
      button.addEventListener('click', () => {
        controller.setVibration(strength.value);
        onVibrationChange?.();
      });
    }
  });

  return () => {
    outputs.forEach((button, index) => {
      paintChoice(button, SOUND_OUTPUTS[index]?.value === controller.sound);
    });
    status.textContent = controller.status;
    strengths.forEach((button, index) => {
      paintChoice(button, VIBRATION_STRENGTHS[index]?.value === controller.vibration);
    });
  };
}

export function createSettingsPanel(options: SettingsPanelOptions): SettingsPanel {
  const { container, time, overlay, accessibility, controller } = options;
  const { toggleKey = 'F4', now = Date.now } = options;

  if (getComputedStyle(container).position === 'static') {
    container.style.position = 'relative';
  }

  const root = element('div', ROOT_STYLE);

  const button = element('button', BUTTON_STYLE);
  button.type = 'button';
  button.textContent = '⚙';
  button.title = 'Settings (F4)';
  button.setAttribute('aria-label', 'Settings');
  root.append(button);

  const panel = element('div', PANEL_STYLE);
  panel.style.display = 'none';
  root.append(panel);

  const heading = element('div', LABEL_STYLE);
  heading.textContent = 'Time of day';
  panel.append(heading);

  const choices = element('div', CHOICE_ROW_STYLE);
  const liveButton = element('button', CHOICE_STYLE);
  liveButton.type = 'button';
  // "Live time", not "Real time": it is now the thing you switch on, and the label has to say
  // what switching it on does rather than describe a default that is no longer the default.
  liveButton.textContent = 'Live time';
  const fixedButton = element('button', CHOICE_STYLE);
  fixedButton.type = 'button';
  fixedButton.textContent = 'Fixed';
  choices.append(liveButton, fixedButton);
  panel.append(choices);

  const slider = element('input', 'width:100%;cursor:pointer;accent-color:#7bc96f');
  slider.type = 'range';
  slider.min = '0';
  slider.max = String(MINUTES_PER_DAY - 1);
  slider.step = '5';
  // Where the slider sits before `render` reads the state, and where "Fixed" lands if it is
  // ever clicked without one — the same daylight the game boots in, not a second opinion.
  slider.value = String(DEFAULT_CLOCK_MINUTES);
  panel.append(slider);

  const readout = element('div', READOUT_STYLE);
  panel.append(readout);

  const overlayChoices = overlay === undefined ? null : buildOverlayChoices(panel);
  const renderController =
    controller === undefined ? null : buildController(panel, controller, options.onVibrationChange);
  const a11y = accessibility === undefined ? null : buildAccessibility(panel);

  container.append(root);

  let open = false;

  /**
   * Paints the controls from the state rather than from what was last clicked, so a `/time`
   * typed into chat while the panel is open moves the slider too. There is one source of
   * truth and it is not in this file.
   */
  function render(): void {
    const override = time.overrideMs;
    const custom = override !== null;

    paintChoice(liveButton, !custom);
    paintChoice(fixedButton, custom);

    if (overlay !== undefined && overlayChoices !== null) {
      paintChoice(overlayChoices.on, overlay.visible);
      paintChoice(overlayChoices.off, !overlay.visible);
    }

    if (accessibility !== null && accessibility !== undefined && a11y !== null) {
      paintChoice(a11y.motionOn, !accessibility.reduceMotion);
      paintChoice(a11y.motionOff, accessibility.reduceMotion);
      paintChoice(a11y.sprintHold, accessibility.sprintMode === 'hold');
      paintChoice(a11y.sprintToggle, accessibility.sprintMode === 'toggle');
      a11y.sensitivity.value = String(Math.round(accessibility.lookSensitivity * 100));
      a11y.sensitivityReadout.textContent = `${accessibility.lookSensitivity.toFixed(2)}x`;
      a11y.sensitivityReadout.style.color = DIM_COLOR;
    }

    renderController?.();

    slider.disabled = !custom;
    slider.style.opacity = custom ? '1' : '0.35';
    if (custom) {
      slider.value = String(utcMsToClockMinutes(override));
    }

    readout.textContent = custom
      ? `Fixed at ${formatClockMinutes(Number(slider.value))}`
      : 'Following San Francisco';
    // Both states are dim now. The amber this used to paint a fixed sky in meant "something
    // unusual is in force" — it cannot mean that about the state the game boots in.
    readout.style.color = DIM_COLOR;
  }

  function scrubTo(minutes: number): void {
    time.set(clockMinutesToUtcMs(minutes, now()));
  }

  const onLive = (): void => {
    time.set(null);
  };
  const onFixed = (): void => {
    // Picking up whatever the slider is showing means coming back from "Live time" lands where
    // you left it — or on daylight — rather than on midnight, which nobody is trying to reach.
    scrubTo(Number(slider.value));
  };
  const onSlider = (): void => {
    scrubTo(Number(slider.value));
  };

  function setOpen(next: boolean): void {
    const opening = next && !open;
    // First, so that whoever hears the mouse let go can see that this panel is why.
    open = next;
    if (opening && typeof document !== 'undefined') {
      // `F4` works with the mouse captured, and a captured mouse has no cursor to click with.
      document.exitPointerLock();
    }
    panel.style.display = next ? 'flex' : 'none';
    button.style.background = next ? 'rgba(232,237,247,0.9)' : 'rgba(10,14,22,0.72)';
    button.style.color = next ? '#0d1119' : '#e8edf7';
  }

  const onButton = (): void => {
    setOpen(!open);
  };

  function onKeyDown(event: KeyboardEvent): void {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    if (event.code === 'Escape' && open && !event.defaultPrevented) {
      // Marked as used, or the same press goes on to open the pause menu.
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.code !== toggleKey) {
      return;
    }
    // Chat stops propagation on its own field, so this cannot fire mid-sentence.
    event.preventDefault();
    setOpen(!open);
  }

  button.addEventListener('click', onButton);
  liveButton.addEventListener('click', onLive);
  fixedButton.addEventListener('click', onFixed);
  slider.addEventListener('input', onSlider);
  if (overlay !== undefined && overlayChoices !== null) {
    overlayChoices.on.addEventListener('click', () => {
      overlay.setVisible(true);
    });
    overlayChoices.off.addEventListener('click', () => {
      overlay.setVisible(false);
    });
  }
  if (accessibility !== undefined && a11y !== null) {
    a11y.motionOn.addEventListener('click', () => {
      accessibility.set({ reduceMotion: false });
    });
    a11y.motionOff.addEventListener('click', () => {
      accessibility.set({ reduceMotion: true });
    });
    a11y.sprintHold.addEventListener('click', () => {
      accessibility.set({ sprintMode: 'hold' });
    });
    a11y.sprintToggle.addEventListener('click', () => {
      accessibility.set({ sprintMode: 'toggle' });
    });
    a11y.sensitivity.addEventListener('input', () => {
      accessibility.set({ lookSensitivity: Number(a11y.sensitivity.value) / 100 });
    });
  }
  window.addEventListener('keydown', onKeyDown);
  const unsubscribe = time.onChange(render);
  // Subscribed so F3 pressed with the panel open moves the buttons; the panel keeps no copy
  // of the overlay's state to go stale.
  const unsubscribeOverlay = overlay?.onVisibleChange(render);
  // Same contract as the overlay's: the panel keeps no copy of the values, so a setting
  // changed from anywhere else still moves these controls.
  const unsubscribeAccessibility = accessibility?.onChange(render);
  const unsubscribeController = controller?.onChange(render);

  setOpen(false);
  render();

  return {
    get open(): boolean {
      return open;
    },

    setOpen,

    dispose(): void {
      unsubscribe();
      unsubscribeOverlay?.();
      unsubscribeAccessibility?.();
      unsubscribeController?.();
      window.removeEventListener('keydown', onKeyDown);
      root.remove();
    },
  };
}
