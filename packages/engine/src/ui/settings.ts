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
 * The default is unchanged and stays unchanged: **real San Francisco time**. Opening the
 * panel changes nothing until something in it is touched, and "Real time" is one click away
 * from wherever it was left.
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

/** Noon. Where the slider starts when someone asks for a custom time without naming one. */
const DEFAULT_SCRUB_MINUTES = 12 * 60;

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

/** Lights the selected half of a choice pair. Both pairs in the panel read the same way. */
function paintChoice(node: HTMLButtonElement, on: boolean): void {
  node.style.background = on ? 'rgba(232,237,247,0.9)' : 'rgba(232,237,247,0.08)';
  node.style.color = on ? '#0d1119' : DIM_COLOR;
}

/** The two halves of the overlay's On/Off pair, kept so `render` can paint them. */
interface OverlayChoices {
  readonly on: HTMLButtonElement;
  readonly off: HTMLButtonElement;
}

function buildOverlayChoices(panel: HTMLElement): OverlayChoices {
  const heading = element('div', LABEL_STYLE);
  heading.textContent = 'Debug overlay';

  const row = element('div', CHOICE_ROW_STYLE);
  const on = element('button', CHOICE_STYLE);
  on.type = 'button';
  on.textContent = 'On';
  const off = element('button', CHOICE_STYLE);
  off.type = 'button';
  off.textContent = 'Off';
  row.append(on, off);

  // Named rather than hidden: the key is faster than the panel once you know it exists, and
  // the buttons are how you find out it exists.
  const hint = element('div', `${READOUT_STYLE};color:${DIM_COLOR}`);
  hint.textContent = 'F3 does the same';

  panel.append(heading, row, hint);
  return { on, off };
}

export function createSettingsPanel(options: SettingsPanelOptions): SettingsPanel {
  const { container, time, overlay, toggleKey = 'F4', now = Date.now } = options;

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
  const realButton = element('button', CHOICE_STYLE);
  realButton.type = 'button';
  realButton.textContent = 'Real time';
  const customButton = element('button', CHOICE_STYLE);
  customButton.type = 'button';
  customButton.textContent = 'Custom';
  choices.append(realButton, customButton);
  panel.append(choices);

  const slider = element('input', 'width:100%;cursor:pointer;accent-color:#7bc96f');
  slider.type = 'range';
  slider.min = '0';
  slider.max = String(MINUTES_PER_DAY - 1);
  slider.step = '5';
  slider.value = String(DEFAULT_SCRUB_MINUTES);
  panel.append(slider);

  const readout = element('div', READOUT_STYLE);
  panel.append(readout);

  const overlayChoices = overlay === undefined ? null : buildOverlayChoices(panel);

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

    paintChoice(realButton, !custom);
    paintChoice(customButton, custom);

    if (overlay !== undefined && overlayChoices !== null) {
      paintChoice(overlayChoices.on, overlay.visible);
      paintChoice(overlayChoices.off, !overlay.visible);
    }

    slider.disabled = !custom;
    slider.style.opacity = custom ? '1' : '0.35';
    if (custom) {
      slider.value = String(utcMsToClockMinutes(override));
    }

    readout.textContent = custom
      ? `Frozen at ${formatClockMinutes(Number(slider.value))}`
      : 'Following San Francisco';
    readout.style.color = custom ? '#d9a441' : DIM_COLOR;
  }

  function scrubTo(minutes: number): void {
    time.set(clockMinutesToUtcMs(minutes, now()));
  }

  const onReal = (): void => {
    time.set(null);
  };
  const onCustom = (): void => {
    // Picking up whatever the slider is showing means the first click on "Custom" lands on
    // noon rather than on midnight, which is the one time of day nobody is trying to reach.
    scrubTo(Number(slider.value));
  };
  const onSlider = (): void => {
    scrubTo(Number(slider.value));
  };

  function setOpen(next: boolean): void {
    open = next;
    panel.style.display = next ? 'flex' : 'none';
    button.style.background = next ? 'rgba(232,237,247,0.9)' : 'rgba(10,14,22,0.72)';
    button.style.color = next ? '#0d1119' : '#e8edf7';
  }

  const onButton = (): void => {
    setOpen(!open);
  };

  function onKeyDown(event: KeyboardEvent): void {
    if (event.code !== toggleKey || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    // Chat stops propagation on its own field, so this cannot fire mid-sentence.
    event.preventDefault();
    setOpen(!open);
  }

  button.addEventListener('click', onButton);
  realButton.addEventListener('click', onReal);
  customButton.addEventListener('click', onCustom);
  slider.addEventListener('input', onSlider);
  if (overlay !== undefined && overlayChoices !== null) {
    overlayChoices.on.addEventListener('click', () => {
      overlay.setVisible(true);
    });
    overlayChoices.off.addEventListener('click', () => {
      overlay.setVisible(false);
    });
  }
  window.addEventListener('keydown', onKeyDown);
  const unsubscribe = time.onChange(render);
  // Subscribed so F3 pressed with the panel open moves the buttons; the panel keeps no copy
  // of the overlay's state to go stale.
  const unsubscribeOverlay = overlay?.onVisibleChange(render);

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
      window.removeEventListener('keydown', onKeyDown);
      root.remove();
    },
  };
}
