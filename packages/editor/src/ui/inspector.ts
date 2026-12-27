/**
 * The material inspector panel — one row per material slot, an opacity slider and a
 * texture picker on each, and the selected object's transform above them.
 *
 * The panel reports intent and mutates nothing. It does not touch a `Material`, does not
 * know the registry exists, and does not build commands. The glue turns
 * {@link MaterialInspectorHandlers.onOpacityCommit} into a `createSetPropertyCommand` so
 * the edit lands on the undo stack, and turns
 * {@link MaterialInspectorHandlers.onOpacityPreview} into a direct
 * `applySlotSpec`. Keeping that split is what makes the panel testable and what stops the
 * command stack from growing a dependency on the DOM.
 *
 * ## Why preview and commit are two callbacks
 *
 * A `<input type="range">` fires `input` on every step of the drag and `change` once, when
 * the pointer is released. Pushing a command per `input` gives an undo stack with a
 * hundred entries for one gesture, and undo becomes useless. So `input` drives a live
 * preview that writes straight into the scene, and `change` commits a single command whose
 * `from` is the value latched when the gesture *started*. That `from` is why the commit
 * carries both numbers: `createSetPropertyCommand` never reads the scene back, and the
 * value it needs to restore stopped being observable the moment the preview ran.
 *
 * ## Vanilla DOM
 *
 * GrandFun ships no CSS framework and no UI library — 8 MB of initial download does not
 * have room for one. Styles are a single scoped `<style>` element and every class is
 * prefixed, so the panel cannot collide with the game's own DOM or with the F3 overlay.
 *
 * Everything above {@link createMaterialInspector} is pure and is what the tests cover;
 * the workspace test environment is `node`, with no `jsdom` or `happy-dom` installed and
 * no licence to add one.
 */

import type { LocalTransform } from '@grandfun/shared';
import type { MaterialSlot, MaterialSlotId } from '../material-slots.js';

// ---------------------------------------------------------------------------
// Pure: the row model
// ---------------------------------------------------------------------------

/**
 * The slider runs on integer 0–255 rather than on a float 0–1.
 *
 * That is the same 8-bit grid the editor material registry quantises its dedup key to, so
 * every distinct slider position is a distinct material and no two are — by construction,
 * rather than by two files agreeing to round the same way.
 */
export const OPACITY_SLIDER_MAX = 255;

export function opacityFromSlider(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  const clamped = Math.min(OPACITY_SLIDER_MAX, Math.max(0, Math.round(value)));
  return clamped / OPACITY_SLIDER_MAX;
}

export function sliderFromOpacity(opacity: number): number {
  if (!Number.isFinite(opacity)) {
    return OPACITY_SLIDER_MAX;
  }
  const clamped = Math.min(1, Math.max(0, opacity));
  return Math.round(clamped * OPACITY_SLIDER_MAX);
}

/** `100%`, `42%`. Whole percent: the slider is finer than that, the label need not be. */
export function formatOpacityPercent(opacity: number): string {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(opacity) ? opacity : 1));
  return `${String(Math.round(clamped * 100))}%`;
}

/** The last path segment of a texture URL, which is the part worth reading in a picker. */
export function textureOptionLabel(url: string): string {
  const withoutQuery = url.split('?')[0] ?? url;
  const segments = withoutQuery.split('/').filter((segment) => segment.length > 0);
  const last = segments[segments.length - 1];
  return last === undefined || last.length === 0 ? url : last;
}

/** One row, derived from a slot. Strings, so a test can assert on what is displayed. */
export interface MaterialSlotRow {
  readonly slotId: MaterialSlotId;
  /** What the row is labelled: the material's name where it has one, else the mesh path. */
  readonly title: string;
  readonly subtitle: string;
  readonly colorHex: string | null;
  readonly opacity: number;
  readonly sliderValue: number;
  readonly opacityLabel: string;
  /** The picker's current selection: a URL-ish identity, or `''` for "no texture". */
  readonly mapValue: string;
  readonly mapLabel: string;
  /** Set when the slot's map breaches the 1K ceiling, so the row can say so. */
  readonly warning: string | null;
}

/** Mirrors `MAX_EDITOR_TEXTURE_SIZE_PX`; stated here so the row model imports no budget. */
const WARN_TEXTURE_SIZE_PX = 1024;

export function toMaterialSlotRow(slot: MaterialSlot): MaterialSlotRow {
  const title = slot.materialName.length > 0 ? slot.materialName : slot.path;
  const subtitle =
    slot.materialName.length > 0
      ? `${slot.path} · slot ${String(slot.materialIndex)}`
      : `slot ${String(slot.materialIndex)}`;

  const map = slot.map;
  const oversized =
    map !== null &&
    ((map.widthPx !== null && map.widthPx > WARN_TEXTURE_SIZE_PX) ||
      (map.heightPx !== null && map.heightPx > WARN_TEXTURE_SIZE_PX));

  return Object.freeze({
    slotId: slot.id,
    title,
    subtitle,
    colorHex: slot.colorHex,
    opacity: slot.opacity,
    sliderValue: sliderFromOpacity(slot.opacity),
    opacityLabel: formatOpacityPercent(slot.opacity),
    mapValue: map === null ? '' : map.name,
    mapLabel: map === null ? 'none' : textureOptionLabel(map.name.length > 0 ? map.name : map.uuid),
    warning:
      oversized && map !== null
        ? `${String(map.widthPx ?? 0)}x${String(map.heightPx ?? 0)} exceeds the ` +
          `${String(WARN_TEXTURE_SIZE_PX)} px ceiling`
        : null,
  });
}

export function toMaterialSlotRows(slots: readonly MaterialSlot[]): readonly MaterialSlotRow[] {
  return Object.freeze(slots.map(toMaterialSlotRow));
}

export function materialSlotRowsEqual(a: MaterialSlotRow, b: MaterialSlotRow): boolean {
  return (
    a.slotId === b.slotId &&
    a.title === b.title &&
    a.subtitle === b.subtitle &&
    a.colorHex === b.colorHex &&
    a.sliderValue === b.sliderValue &&
    a.mapValue === b.mapValue &&
    a.warning === b.warning
  );
}

/** Slot ids whose row changed, appeared or vanished. Order follows `next`, then removals. */
export function diffMaterialSlotRows(
  previous: readonly MaterialSlotRow[],
  next: readonly MaterialSlotRow[],
): readonly MaterialSlotId[] {
  const before = new Map(previous.map((row) => [row.slotId, row]));
  const changed: MaterialSlotId[] = [];
  for (const row of next) {
    const was = before.get(row.slotId);
    if (was === undefined || !materialSlotRowsEqual(was, row)) {
      changed.push(row.slotId);
    }
    before.delete(row.slotId);
  }
  for (const slotId of before.keys()) {
    changed.push(slotId);
  }
  return Object.freeze(changed);
}

// ---------------------------------------------------------------------------
// Pure: the texture generator's own view model
// ---------------------------------------------------------------------------

/** The `value` a target picker uses for "every material on this object". */
export const ALL_SLOTS_TARGET = '';

export interface TextureTargetOption {
  /** The slot id, or {@link ALL_SLOTS_TARGET}. */
  readonly value: string;
  readonly label: string;
}

/**
 * What the "apply to" picker offers.
 *
 * "Every material" comes first and is the default, because a facade model that arrives with
 * six slots almost always wants one texture across all of them — the slots are the
 * exporter's idea of the mesh, not the builder's idea of the building. Naming a single slot
 * is the escape hatch for the case where they differ.
 */
export function textureTargetOptions(
  rows: readonly MaterialSlotRow[],
): readonly TextureTargetOption[] {
  const options: TextureTargetOption[] = [
    { value: ALL_SLOTS_TARGET, label: `every material (${String(rows.length)})` },
  ];
  for (const row of rows) {
    options.push({ value: row.slotId, label: row.title });
  }
  return Object.freeze(options.map((option) => Object.freeze(option)));
}

/**
 * The first few words of the description, as the filename the texture is written under.
 *
 * The server slugs whatever it is given, so this only has to be the *interesting* part.
 * Sending the whole paragraph would produce a name slugged from "a" and "the".
 */
export function defaultTextureName(description: string): string {
  return description.trim().split(/\s+/).slice(0, 6).join(' ');
}

/** What the panel emits when Generate is pressed. The glue does the rest. */
export interface TextureGenerationIntent {
  readonly description: string;
  /** `null` for a purely written description. */
  readonly reference: File | null;
  /** `null` means every slot on the selected object. */
  readonly slotId: MaterialSlotId | null;
}

// ---------------------------------------------------------------------------
// Pure: the transform read-out
// ---------------------------------------------------------------------------

/**
 * Yaw in degrees, from a Y-up quaternion.
 *
 * Only yaw is shown. GrandFun's coordinate frame is Y-up with `+z` south, props stand on
 * the ground, and a three-angle Euler read-out invites somebody to type gimbal-locked
 * numbers into a field. Pitch and roll are the gizmo's job, not a label's.
 */
export function yawDegreesOf(transform: LocalTransform): number {
  const { x, y, z, w } = transform.rotation;
  const radians = Math.atan2(2 * (w * y + x * z), 1 - 2 * (y * y + z * z));
  return (radians * 180) / Math.PI;
}

/** Label/value pairs, metres and degrees, ready to be written into a definition list. */
export function formatTransformReadout(
  transform: LocalTransform | null,
): readonly (readonly [string, string])[] {
  if (transform === null) {
    return Object.freeze([Object.freeze(['position', 'as baked'] as const)]);
  }
  const { position, scale } = transform;
  return Object.freeze([
    Object.freeze([
      'position',
      `${position.x.toFixed(2)} ${position.y.toFixed(2)} ${position.z.toFixed(2)} m`,
    ] as const),
    Object.freeze(['yaw', `${yawDegreesOf(transform).toFixed(1)}°`] as const),
    Object.freeze([
      'scale',
      `${scale.x.toFixed(3)} ${scale.y.toFixed(3)} ${scale.z.toFixed(3)}`,
    ] as const),
  ]);
}

// ---------------------------------------------------------------------------
// The panel
// ---------------------------------------------------------------------------

/** What the inspector is looking at. `null` slots means "selected, but no materials". */
export interface InspectorTarget {
  /** Shown as the heading. The glue passes the `SourceFeatureId` as a string. */
  readonly label: string;
  readonly transform: LocalTransform | null;
  readonly slots: readonly MaterialSlot[];
}

export interface MaterialInspectorHandlers {
  /**
   * Every step of a slider drag. Write it straight into the scene; do **not** push a
   * command. Called at pointer rate, so it must stay allocation-free downstream.
   */
  readonly onOpacityPreview: (slotId: MaterialSlotId, opacity: number) => void;
  /**
   * Once, when the drag ends. `from` is the opacity the gesture started at — the value the
   * scene no longer holds, and the one `createSetPropertyCommand` needs for its undo.
   * Not called when `from` and `to` land on the same slider step.
   */
  readonly onOpacityCommit: (slotId: MaterialSlotId, from: number, to: number) => void;
  /** A texture picked from the drop folder, or `null` for "clear the map". */
  readonly onTextureSelected: (slotId: MaterialSlotId, url: string | null) => void;
  /**
   * The user asked for a texture to be drawn for the selection.
   *
   * Optional, and the whole generator section is absent without it — the panel is
   * constructible by a host that has no dev server behind it, and a Generate button that
   * can only ever fail is worse than no button. The glue posts the request, writes the
   * result through the command stack, and reports back through
   * {@link MaterialInspector.setGenerationStatus}.
   */
  readonly onGenerateTexture?: (intent: TextureGenerationIntent) => void;
}

export interface MaterialInspectorOptions {
  readonly handlers: MaterialInspectorHandlers;
  /** Defaults to `document.body`. */
  readonly mount?: HTMLElement;
  /** Injectable so a host with its own document (an iframe, a test) can supply one. */
  readonly document?: Document;
  /** Texture URLs offered in every picker. Supplied by the model-drop client. */
  readonly textureUrls?: readonly string[];
  /** Whether the panel starts visible. Defaults to `true`. */
  readonly visible?: boolean;
}

export interface MaterialInspector {
  readonly element: HTMLElement;
  readonly visible: boolean;
  /** Point the panel at a selection, or at `null` for nothing selected. */
  setTarget(target: InspectorTarget | null): void;
  /**
   * Refresh slider positions and labels from the scene without rebuilding rows.
   *
   * Rebuilding would destroy the `<input>` under the pointer and end the drag, so this is
   * the call the glue makes after an undo, a redo or an external edit.
   */
  syncSlots(slots: readonly MaterialSlot[]): void;
  setTextureUrls(urls: readonly string[]): void;
  /** Disable the generator's controls while a request is in flight, and say so. */
  setGenerationBusy(busy: boolean): void;
  /** The generator's own status line. `''` clears it. */
  setGenerationStatus(line: string, tone?: 'ok' | 'error'): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

const CSS_PREFIX = 'gf-inspector';

const PANEL_CSS = `
.${CSS_PREFIX}{position:fixed;top:8px;right:8px;width:280px;max-height:70vh;overflow-y:auto;
z-index:2147483646;padding:10px 12px;background:rgba(10,14,20,0.9);color:#d8dee9;
font:11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;border:1px solid rgba(143,188,187,0.3);
border-radius:4px;box-sizing:border-box}
.${CSS_PREFIX}__title{color:#a3be8c;margin-bottom:2px;overflow-wrap:anywhere}
.${CSS_PREFIX}__empty{color:#7d8899}
.${CSS_PREFIX}__transform{margin:6px 0 10px;color:#7d8899}
.${CSS_PREFIX}__transform span{color:#d8dee9;float:right}
.${CSS_PREFIX}__row{border-top:1px solid rgba(143,188,187,0.18);padding:8px 0}
.${CSS_PREFIX}__rowhead{display:flex;align-items:center;gap:6px}
.${CSS_PREFIX}__swatch{width:10px;height:10px;border-radius:2px;border:1px solid rgba(0,0,0,0.5);
flex:0 0 auto}
.${CSS_PREFIX}__name{overflow-wrap:anywhere}
.${CSS_PREFIX}__sub{color:#7d8899;overflow-wrap:anywhere}
.${CSS_PREFIX}__warn{color:#d9707a}
.${CSS_PREFIX}__slider{display:flex;align-items:center;gap:6px;margin-top:4px}
.${CSS_PREFIX}__slider input{flex:1 1 auto;min-width:0}
.${CSS_PREFIX}__pct{width:34px;text-align:right;flex:0 0 auto}
.${CSS_PREFIX} select{width:100%;margin-top:4px;background:#161b22;color:#d8dee9;
border:1px solid rgba(143,188,187,0.3);border-radius:3px;font:inherit;padding:2px}
.${CSS_PREFIX}__gen{border-top:1px solid rgba(143,188,187,0.18);
border-bottom:1px solid rgba(143,188,187,0.18);padding:8px 0;margin-bottom:2px}
.${CSS_PREFIX}__genhead{color:#a3be8c;margin-bottom:4px}
.${CSS_PREFIX}__gen textarea{width:100%;box-sizing:border-box;resize:vertical;min-height:44px;
background:#161b22;color:#d8dee9;border:1px solid rgba(143,188,187,0.3);border-radius:3px;
font:inherit;padding:3px}
.${CSS_PREFIX}__genfile{display:flex;align-items:center;gap:6px;margin-top:4px}
.${CSS_PREFIX}__genfile input{flex:1 1 auto;min-width:0;font:inherit;color:#7d8899}
.${CSS_PREFIX}__genrun{width:100%;margin-top:6px;background:#2e3b30;color:#d8dee9;
border:1px solid rgba(163,190,140,0.5);border-radius:3px;font:inherit;padding:3px;cursor:pointer}
.${CSS_PREFIX}__genrun:hover:enabled{background:#3a4a3c}
.${CSS_PREFIX}__genrun:disabled{opacity:0.45;cursor:default}
.${CSS_PREFIX}__genstatus{margin-top:4px;color:#7d8899;overflow-wrap:anywhere}
.${CSS_PREFIX}__genstatus[data-tone="error"]{color:#d9707a}
`;

interface GeneratorElements {
  readonly root: HTMLElement;
  readonly description: HTMLTextAreaElement;
  readonly file: HTMLInputElement;
  readonly fileName: HTMLElement;
  readonly clear: HTMLButtonElement;
  readonly target: HTMLSelectElement;
  readonly run: HTMLButtonElement;
  readonly status: HTMLElement;
}

/**
 * The generator block's DOM, with no listeners on it.
 *
 * Built out here rather than inline so the panel's constructor stays readable, and returned
 * as bare elements so the wiring lives beside the state it reads — `busy` and `hasTarget`
 * are the panel's, not this function's.
 */
function buildGenerator(doc: Document): GeneratorElements {
  const root = doc.createElement('div');
  root.className = `${CSS_PREFIX}__gen`;

  const head = doc.createElement('div');
  head.className = `${CSS_PREFIX}__genhead`;
  head.textContent = 'generate texture';

  const description = doc.createElement('textarea');
  description.rows = 2;
  description.placeholder = 'red brick Mission storefront, tall sash windows…';

  const fileLine = doc.createElement('div');
  fileLine.className = `${CSS_PREFIX}__genfile`;
  const file = doc.createElement('input');
  file.type = 'file';
  file.accept = 'image/png,image/jpeg,image/webp';
  file.style.display = 'none';
  const pick = doc.createElement('button');
  pick.type = 'button';
  pick.className = `${CSS_PREFIX}__genrun`;
  pick.style.marginTop = '0';
  pick.textContent = 'reference…';
  pick.addEventListener('click', () => {
    file.click();
  });
  const fileName = doc.createElement('span');
  fileName.textContent = 'no reference';
  const clear = doc.createElement('button');
  clear.type = 'button';
  clear.className = `${CSS_PREFIX}__genrun`;
  clear.style.marginTop = '0';
  clear.style.width = 'auto';
  clear.textContent = 'x';
  fileLine.append(pick, fileName, clear, file);

  const target = doc.createElement('select');

  const run = doc.createElement('button');
  run.type = 'button';
  run.className = `${CSS_PREFIX}__genrun`;
  run.textContent = 'select a building first';
  run.disabled = true;

  const status = doc.createElement('div');
  status.className = `${CSS_PREFIX}__genstatus`;

  root.append(head, description, fileLine, target, run, status);
  return { root, description, file, fileName, clear, target, run, status };
}

interface RowElements {
  readonly root: HTMLElement;
  readonly swatch: HTMLElement;
  readonly name: HTMLElement;
  readonly sub: HTMLElement;
  readonly warn: HTMLElement;
  readonly slider: HTMLInputElement;
  readonly percent: HTMLElement;
  readonly picker: HTMLSelectElement;
  /** Opacity when the current drag began, or `null` when no drag is in progress. */
  gestureFrom: number | null;
}

export function createMaterialInspector(options: MaterialInspectorOptions): MaterialInspector {
  const doc = options.document ?? document;
  const mount = options.mount ?? doc.body;
  const { handlers } = options;
  let textureUrls: readonly string[] = options.textureUrls ?? [];

  const panel = doc.createElement('div');
  panel.className = CSS_PREFIX;

  const style = doc.createElement('style');
  style.textContent = PANEL_CSS;
  panel.append(style);

  const heading = doc.createElement('div');
  heading.className = `${CSS_PREFIX}__title`;
  panel.append(heading);

  // The generator sits above the transform read-out and the slot rows because it is the
  // thing you came here to do once a building is selected; the rows below it are what you
  // reach for afterwards, to fix one slot the generated map did not suit.
  const generate = options.handlers.onGenerateTexture;
  const gen = generate === undefined ? null : buildGenerator(doc);
  if (gen !== null) {
    panel.append(gen.root);
    gen.description.addEventListener('input', () => {
      settleGenerateButton();
    });
    gen.run.addEventListener('click', () => {
      const intent = readGeneratorIntent();
      if (intent !== null) {
        generate?.(intent);
      }
    });
    gen.clear.addEventListener('click', () => {
      gen.file.value = '';
      gen.fileName.textContent = 'no reference';
    });
    gen.file.addEventListener('change', () => {
      const picked = gen.file.files?.[0];
      gen.fileName.textContent = picked === undefined ? 'no reference' : picked.name;
    });
  }

  const transformBlock = doc.createElement('div');
  transformBlock.className = `${CSS_PREFIX}__transform`;
  panel.append(transformBlock);

  const rowHost = doc.createElement('div');
  panel.append(rowHost);

  const rows = new Map<MaterialSlotId, RowElements>();
  let rowModels: readonly MaterialSlotRow[] = [];
  let shown = options.visible ?? true;
  /** True while a generation request is in flight; the controls are inert meanwhile. */
  let busy = false;
  /** Whether anything is selected. Without a selection there is nothing to texture. */
  let hasTarget = false;

  /**
   * The panel's state as an intent, or `null` when there is nothing to ask for.
   *
   * Returning `null` rather than emitting an empty request is deliberate: the button is
   * already disabled in both of these cases, so reaching here means something raced, and the
   * right answer is silence rather than a round trip that will be refused.
   */
  function readGeneratorIntent(): TextureGenerationIntent | null {
    if (gen === null || !hasTarget) {
      return null;
    }
    const description = gen.description.value.trim();
    if (description.length === 0) {
      return null;
    }
    const target = gen.target.value;
    return Object.freeze({
      description,
      reference: gen.file.files?.[0] ?? null,
      slotId: target === ALL_SLOTS_TARGET ? null : target,
    });
  }

  /** Repopulate the "apply to" picker and settle whether Generate can be pressed. */
  function syncGenerator(models: readonly MaterialSlotRow[]): void {
    if (gen === null) {
      return;
    }
    const previous = gen.target.value;
    gen.target.replaceChildren();
    for (const option of textureTargetOptions(models)) {
      const element = doc.createElement('option');
      element.value = option.value;
      element.textContent = option.label;
      gen.target.append(element);
    }
    // Held across a reselect where the slot still exists — re-texturing the same slot on
    // building after building is a real workflow, and resetting the picker every click
    // would make it a two-step one.
    gen.target.value = models.some((model) => model.slotId === previous)
      ? previous
      : ALL_SLOTS_TARGET;
    settleGenerateButton();
  }

  function settleGenerateButton(): void {
    if (gen === null) {
      return;
    }
    const ready = hasTarget && !busy && gen.description.value.trim().length > 0;
    gen.run.disabled = !ready;
    gen.run.textContent = busy
      ? 'drawing…'
      : hasTarget
        ? 'Generate texture'
        : 'select a building first';
  }

  function fillPicker(picker: HTMLSelectElement, selected: string): void {
    picker.replaceChildren();
    const none = doc.createElement('option');
    none.value = '';
    none.textContent = 'no texture';
    picker.append(none);

    // The slot's current map may not be in the drop folder listing — an imported model
    // brings its own. Offered anyway, so selecting another texture and changing your mind
    // does not need an undo.
    const offered =
      textureUrls.includes(selected) || selected.length === 0
        ? textureUrls
        : [selected, ...textureUrls];
    for (const url of offered) {
      const option = doc.createElement('option');
      option.value = url;
      option.textContent = textureOptionLabel(url);
      picker.append(option);
    }
    picker.value = selected;
  }

  function buildRow(model: MaterialSlotRow): RowElements {
    const root = doc.createElement('div');
    root.className = `${CSS_PREFIX}__row`;

    const head = doc.createElement('div');
    head.className = `${CSS_PREFIX}__rowhead`;
    const swatch = doc.createElement('span');
    swatch.className = `${CSS_PREFIX}__swatch`;
    const name = doc.createElement('span');
    name.className = `${CSS_PREFIX}__name`;
    head.append(swatch, name);

    const sub = doc.createElement('div');
    sub.className = `${CSS_PREFIX}__sub`;
    const warn = doc.createElement('div');
    warn.className = `${CSS_PREFIX}__warn`;

    const sliderLine = doc.createElement('div');
    sliderLine.className = `${CSS_PREFIX}__slider`;
    const slider = doc.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = String(OPACITY_SLIDER_MAX);
    slider.step = '1';
    const percent = doc.createElement('span');
    percent.className = `${CSS_PREFIX}__pct`;
    sliderLine.append(slider, percent);

    const picker = doc.createElement('select');

    root.append(head, sub, warn, sliderLine, picker);

    const elements: RowElements = {
      root,
      swatch,
      name,
      sub,
      warn,
      slider,
      percent,
      picker,
      gestureFrom: null,
    };

    slider.addEventListener('input', () => {
      const opacity = opacityFromSlider(Number(slider.value));
      if (elements.gestureFrom === null) {
        // Latched once, at the first step of the gesture. After this the scene no longer
        // holds the value the undo has to restore.
        elements.gestureFrom = model.opacity;
      }
      percent.textContent = formatOpacityPercent(opacity);
      handlers.onOpacityPreview(model.slotId, opacity);
    });

    slider.addEventListener('change', () => {
      const to = opacityFromSlider(Number(slider.value));
      const from = elements.gestureFrom ?? model.opacity;
      elements.gestureFrom = null;
      if (sliderFromOpacity(from) === sliderFromOpacity(to)) {
        // The pointer went down and came back to the same step. One undo entry per click
        // that changed nothing is exactly as annoying as one per pixel.
        return;
      }
      handlers.onOpacityCommit(model.slotId, from, to);
    });

    picker.addEventListener('change', () => {
      handlers.onTextureSelected(model.slotId, picker.value.length === 0 ? null : picker.value);
    });

    return elements;
  }

  function paintRow(elements: RowElements, model: MaterialSlotRow): void {
    elements.name.textContent = model.title;
    elements.sub.textContent = model.subtitle;
    elements.warn.textContent = model.warning ?? '';
    elements.swatch.style.background = model.colorHex ?? 'transparent';
    // Never write to the slider mid-drag: it would fight the pointer and snap the handle.
    if (elements.gestureFrom === null) {
      elements.slider.value = String(model.sliderValue);
      elements.percent.textContent = model.opacityLabel;
    }
    fillPicker(elements.picker, model.mapValue);
  }

  function rebuild(models: readonly MaterialSlotRow[]): void {
    for (const [slotId, elements] of rows) {
      if (!models.some((model) => model.slotId === slotId)) {
        elements.root.remove();
        rows.delete(slotId);
      }
    }
    for (const model of models) {
      const existing = rows.get(model.slotId);
      const elements = existing ?? buildRow(model);
      if (existing === undefined) {
        rows.set(model.slotId, elements);
      }
      paintRow(elements, model);
      rowHost.append(elements.root);
    }
    rowModels = models;
    syncGenerator(models);
  }

  function paintTransform(transform: LocalTransform | null): void {
    transformBlock.replaceChildren();
    for (const [label, value] of formatTransformReadout(transform)) {
      const line = doc.createElement('div');
      const key = doc.createTextNode(label);
      const held = doc.createElement('span');
      held.textContent = value;
      line.append(key, held);
      transformBlock.append(line);
    }
  }

  function setVisible(next: boolean): void {
    shown = next;
    panel.style.display = next ? 'block' : 'none';
  }

  mount.append(panel);
  setVisible(shown);
  heading.textContent = 'nothing selected';
  heading.className = `${CSS_PREFIX}__title ${CSS_PREFIX}__empty`;
  paintTransform(null);

  return {
    element: panel,

    get visible(): boolean {
      return shown;
    },

    setTarget(target: InspectorTarget | null): void {
      hasTarget = target !== null;
      if (target === null) {
        heading.textContent = 'nothing selected';
        heading.className = `${CSS_PREFIX}__title ${CSS_PREFIX}__empty`;
        paintTransform(null);
        rebuild([]);
        return;
      }
      heading.textContent = target.label;
      heading.className = `${CSS_PREFIX}__title`;
      paintTransform(target.transform);
      rebuild(toMaterialSlotRows(target.slots));
    },

    syncSlots(slots: readonly MaterialSlot[]): void {
      const models = toMaterialSlotRows(slots);
      const changed = new Set(diffMaterialSlotRows(rowModels, models));
      if (changed.size === 0) {
        rowModels = models;
        return;
      }
      // Structural change — a slot appeared or vanished — needs the full rebuild. A pure
      // value change repaints in place so the row under the pointer survives.
      const sameShape =
        models.length === rowModels.length &&
        models.every((model, index) => rowModels[index]?.slotId === model.slotId);
      if (!sameShape) {
        rebuild(models);
        return;
      }
      for (const model of models) {
        if (!changed.has(model.slotId)) {
          continue;
        }
        const elements = rows.get(model.slotId);
        if (elements !== undefined) {
          paintRow(elements, model);
        }
      }
      rowModels = models;
    },

    setGenerationBusy(next: boolean): void {
      busy = next;
      if (gen !== null) {
        gen.description.disabled = next;
        gen.target.disabled = next;
        gen.file.disabled = next;
        gen.clear.disabled = next;
      }
      settleGenerateButton();
    },

    setGenerationStatus(line: string, tone: 'ok' | 'error' = 'ok'): void {
      if (gen === null) {
        return;
      }
      gen.status.textContent = line;
      gen.status.dataset['tone'] = tone;
    },

    setTextureUrls(urls: readonly string[]): void {
      textureUrls = Object.freeze([...urls]);
      for (const model of rowModels) {
        const elements = rows.get(model.slotId);
        if (elements !== undefined) {
          fillPicker(elements.picker, model.mapValue);
        }
      }
    },

    setVisible,

    dispose(): void {
      // Every listener is bound to an element inside `panel`, so removing it is the whole
      // teardown; nothing is attached to `window` or `document`.
      rows.clear();
      rowModels = [];
      panel.remove();
    },
  };
}
