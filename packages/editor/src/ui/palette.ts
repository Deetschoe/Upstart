/**
 * The model palette: what is in `content/models/`, as a panel.
 *
 * The panel reports intent and nothing else. It does not build a command, it does not
 * touch the scene, and it has no opinion about where a model ends up — it says "the user
 * picked this entry" and the runtime decides what that means. That separation is what
 * lets undo stay honest: every scene change in this editor goes through the command
 * stack, and a panel that could place a model directly would be the first exception.
 *
 * ## Vanilla DOM, on purpose
 *
 * GrandFun ships no framework and no CSS file. The initial download budget is 8 MB and
 * the city has to fit in it; a UI library for one list panel would be the most expensive
 * list panel in the project. Styles live in a scoped `<style>` inside the panel's own
 * element, prefixed so nothing here can reach anything else on the page.
 *
 * ## Why the view model is separate from the DOM
 *
 * Everything above {@link createModelPalette} — filtering, grouping, the badge text, the
 * byte formatting — is a pure function from a catalogue to rows. `vitest.config.ts` runs
 * the whole workspace in the `node` environment and neither `jsdom` nor `happy-dom` is
 * installed, so that split is the difference between the palette's logic being tested and
 * not. The DOM half is thin enough to read.
 */

import type {
  ModelCatalogue,
  ModelCatalogueEntry,
  ModelFormat,
  ModelSource,
} from '../model-source.js';
import { MODEL_FORMATS, isModelFormat, truncationNotice } from '../model-source.js';

// ---------------------------------------------------------------------------
// View model
// ---------------------------------------------------------------------------

/** Binary units, because this is a file size and the OS's file browser says KB too. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${String(Math.round(bytes))} B`;
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${kilobytes.toFixed(kilobytes < 10 ? 1 : 0)} KB`;
  return `${(kilobytes / 1024).toFixed(1)} MB`;
}

/** One line in the panel. Everything the DOM half needs and nothing it does not. */
export interface PaletteRow {
  readonly entry: ModelCatalogueEntry;
  readonly title: string;
  /** `"glb · 412 KB"`, plus the material library when an OBJ shipped one. */
  readonly detail: string;
  /** `null` when the model is complete. Shown as a warning badge when it is not. */
  readonly warning: string | null;
}

export interface PaletteGroup {
  readonly folder: string;
  /** `"content/models/"` for the root, so the heading says where the files actually are. */
  readonly label: string;
  readonly rows: readonly PaletteRow[];
}

export interface PaletteFilter {
  /** Case-insensitive substring, matched against the path. Empty matches everything. */
  readonly query?: string;
  /** `null` or absent means every format. */
  readonly format?: ModelFormat | null;
}

export function describePaletteRow(entry: ModelCatalogueEntry): PaletteRow {
  const parts = [entry.format, formatBytes(entry.model.bytes)];
  if (entry.model.materialLibrary !== null) {
    parts.push('+ mtl');
  }
  const missing = entry.missingTextures.length;
  return Object.freeze({
    entry,
    title: entry.model.name,
    detail: parts.join(' · '),
    warning:
      missing === 0
        ? null
        : `${String(missing)} texture${missing === 1 ? '' : 's'} listed but not in the drop folder`,
  });
}

function matchesFilter(entry: ModelCatalogueEntry, filter: PaletteFilter): boolean {
  const format = filter.format ?? null;
  if (format !== null && entry.format !== format) return false;
  const query = (filter.query ?? '').trim().toLowerCase();
  if (query.length === 0) return true;
  return entry.model.path.toLowerCase().includes(query);
}

/** Group the catalogue into the panel's sections, filter applied. Pure. */
export function buildPaletteGroups(
  catalogue: ModelCatalogue,
  filter: PaletteFilter = {},
): readonly PaletteGroup[] {
  const groups: PaletteGroup[] = [];
  for (const folder of catalogue.folders) {
    const rows = folder.entries
      .filter((entry) => matchesFilter(entry, filter))
      .map(describePaletteRow);
    if (rows.length === 0) continue;
    groups.push(
      Object.freeze({
        folder: folder.folder,
        label: folder.folder === '' ? 'content/models/' : folder.folder,
        rows: Object.freeze(rows),
      }),
    );
  }
  return Object.freeze(groups);
}

/**
 * The sentence under the list.
 *
 * The empty case is the one that matters: a first-run palette showing nothing has to say
 * what to do about it, because "drop a file in this folder" is the entire feature and a
 * blank panel does not teach it.
 */
export function paletteStatusLines(
  catalogue: ModelCatalogue,
  visibleRows: number,
): readonly string[] {
  const lines: string[] = [];
  if (catalogue.entries.length === 0) {
    lines.push('Nothing here yet — drop a .glb, .fbx or .obj into content/models/ and refresh.');
  } else if (visibleRows === 0) {
    lines.push(`No match. The drop folder has ${String(catalogue.entries.length)} models.`);
  } else {
    lines.push(
      `${String(visibleRows)} of ${String(catalogue.entries.length)} models, ` +
        `${String(catalogue.textures.length)} textures.`,
    );
  }

  const notice = truncationNotice(catalogue);
  if (notice !== null) lines.push(notice);

  if (catalogue.unsupported.length > 0) {
    const names = catalogue.unsupported.map((model) => model.path).join(', ');
    lines.push(`Cannot load: ${names}. Supported formats are ${MODEL_FORMATS.join(', ')}.`);
  }
  return Object.freeze(lines);
}

// ---------------------------------------------------------------------------
// The panel
// ---------------------------------------------------------------------------

export interface ModelPaletteOptions {
  readonly source: ModelSource;
  /** The user chose a model to place. The panel's whole output. */
  readonly onPick: (entry: ModelCatalogueEntry) => void;
  /**
   * The user asked to fix a model's missing textures.
   *
   * Optional: without it the warning badge is informational. With it the badge is a
   * button, and the material inspector — a different task, in a different file — decides
   * what reassignment means.
   */
  readonly onRepairTextures?: (entry: ModelCatalogueEntry) => void;
}

export interface ModelPalette {
  /** Append this to wherever the editor's chrome lives. Carries its own styles. */
  readonly element: HTMLElement;
  /** Re-fetch the listing and redraw. Resolves when the panel is up to date. */
  refresh(): Promise<void>;
  /** Redraw from a catalogue already in hand, without a fetch. */
  setCatalogue(catalogue: ModelCatalogue): void;
  dispose(): void;
}

/** Prefixed so the scoped stylesheet cannot reach anything else on the page. */
const CLASS = 'gf-palette';

const STYLES = `
.${CLASS} {
  position: absolute; top: 12px; right: 12px; width: 260px; max-height: calc(100vh - 24px);
  display: flex; flex-direction: column; gap: 8px; padding: 10px;
  box-sizing: border-box; border-radius: 6px;
  background: rgba(20, 22, 26, 0.92); color: #d8d2c6;
  font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
  border: 1px solid rgba(216, 210, 198, 0.18);
}
.${CLASS}__head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.${CLASS}__title { font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; }
.${CLASS}__refresh {
  background: none; border: 1px solid rgba(216, 210, 198, 0.3); border-radius: 3px;
  color: inherit; font: inherit; cursor: pointer; padding: 1px 6px;
}
.${CLASS}__refresh:hover { border-color: #d8d2c6; }
.${CLASS}__controls { display: flex; gap: 6px; }
.${CLASS}__search, .${CLASS}__format {
  flex: 1 1 auto; min-width: 0; background: rgba(0, 0, 0, 0.35); color: inherit;
  border: 1px solid rgba(216, 210, 198, 0.22); border-radius: 3px; font: inherit; padding: 3px 5px;
}
.${CLASS}__format { flex: 0 0 auto; }
.${CLASS}__list { overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
.${CLASS}__group-label { opacity: 0.55; letter-spacing: 0.03em; margin-bottom: 3px; }
.${CLASS}__row {
  display: block; width: 100%; text-align: left; background: rgba(255, 255, 255, 0.04);
  border: 1px solid transparent; border-radius: 3px; color: inherit; font: inherit;
  cursor: pointer; padding: 5px 7px; margin-bottom: 3px;
}
.${CLASS}__row:hover { background: rgba(255, 255, 255, 0.1); border-color: rgba(216, 210, 198, 0.35); }
.${CLASS}__row-title { display: block; }
.${CLASS}__row-detail { display: block; opacity: 0.55; }
.${CLASS}__row-warning { display: block; color: #e8b04b; }
.${CLASS}__repair {
  background: none; border: 1px solid rgba(232, 176, 75, 0.5); border-radius: 3px;
  color: #e8b04b; font: inherit; cursor: pointer; padding: 0 5px; margin-top: 3px;
}
.${CLASS}__status { opacity: 0.6; white-space: pre-wrap; }
.${CLASS}__error { color: #e0685c; white-space: pre-wrap; }
`;

/** Every format, plus the "all" sentinel the select uses. */
const ALL_FORMATS = 'all';

export function createModelPalette(options: ModelPaletteOptions): ModelPalette {
  const element = document.createElement('div');
  element.className = CLASS;

  const style = document.createElement('style');
  style.textContent = STYLES;
  element.append(style);

  const head = document.createElement('div');
  head.className = `${CLASS}__head`;
  const title = document.createElement('span');
  title.className = `${CLASS}__title`;
  title.textContent = 'Models';
  const refreshButton = document.createElement('button');
  refreshButton.className = `${CLASS}__refresh`;
  refreshButton.type = 'button';
  refreshButton.textContent = 'reload';
  head.append(title, refreshButton);

  const controls = document.createElement('div');
  controls.className = `${CLASS}__controls`;
  const search = document.createElement('input');
  search.className = `${CLASS}__search`;
  search.type = 'search';
  search.placeholder = 'filter…';
  const formatSelect = document.createElement('select');
  formatSelect.className = `${CLASS}__format`;
  for (const value of [ALL_FORMATS, ...MODEL_FORMATS]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    formatSelect.append(option);
  }
  controls.append(search, formatSelect);

  const list = document.createElement('div');
  list.className = `${CLASS}__list`;
  const status = document.createElement('div');
  status.className = `${CLASS}__status`;
  const error = document.createElement('div');
  error.className = `${CLASS}__error`;

  element.append(head, controls, list, status, error);

  let catalogue: ModelCatalogue | null = null;
  let disposed = false;

  const currentFilter = (): PaletteFilter => {
    const format = formatSelect.value;
    return {
      query: search.value,
      format: format === ALL_FORMATS ? null : formatFrom(format),
    };
  };

  const draw = (): void => {
    list.replaceChildren();
    if (catalogue === null) {
      status.textContent = 'Loading…';
      return;
    }

    const groups = buildPaletteGroups(catalogue, currentFilter());
    let visible = 0;
    for (const group of groups) {
      visible += group.rows.length;
      const section = document.createElement('div');
      const label = document.createElement('div');
      label.className = `${CLASS}__group-label`;
      label.textContent = group.label;
      section.append(label);
      for (const row of group.rows) {
        section.append(renderRow(row, options));
      }
      list.append(section);
    }
    status.textContent = paletteStatusLines(catalogue, visible).join('\n');
  };

  const refresh = async (): Promise<void> => {
    error.textContent = '';
    try {
      const loaded = await options.source.load();
      // A refresh that lands after `dispose` would repopulate a detached panel and keep
      // the whole catalogue alive behind it.
      if (disposed) return;
      catalogue = loaded;
    } catch (cause) {
      if (disposed) return;
      catalogue = null;
      error.textContent = cause instanceof Error ? cause.message : String(cause);
    }
    draw();
  };

  const onRefreshClick = (): void => {
    void refresh();
  };
  const onFilterChange = (): void => {
    draw();
  };

  refreshButton.addEventListener('click', onRefreshClick);
  search.addEventListener('input', onFilterChange);
  formatSelect.addEventListener('change', onFilterChange);

  return {
    element,
    refresh,
    setCatalogue(next): void {
      catalogue = next;
      error.textContent = '';
      draw();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      refreshButton.removeEventListener('click', onRefreshClick);
      search.removeEventListener('input', onFilterChange);
      formatSelect.removeEventListener('change', onFilterChange);
      element.replaceChildren();
      element.remove();
    },
  };
}

function formatFrom(value: string): ModelFormat | null {
  return isModelFormat(value) ? value : null;
}

function renderRow(row: PaletteRow, options: ModelPaletteOptions): HTMLElement {
  const wrapper = document.createElement('div');

  const button = document.createElement('button');
  button.className = `${CLASS}__row`;
  button.type = 'button';
  // `title` carries the full path: the visible label is the filename, and two models
  // called `tree` in different folders are otherwise indistinguishable.
  button.title = row.entry.model.path;

  const name = document.createElement('span');
  name.className = `${CLASS}__row-title`;
  name.textContent = row.title;
  const detail = document.createElement('span');
  detail.className = `${CLASS}__row-detail`;
  detail.textContent = row.detail;
  button.append(name, detail);

  if (row.warning !== null) {
    const warning = document.createElement('span');
    warning.className = `${CLASS}__row-warning`;
    warning.textContent = row.warning;
    button.append(warning);
  }

  button.addEventListener('click', () => {
    options.onPick(row.entry);
  });
  wrapper.append(button);

  const repair = options.onRepairTextures;
  if (row.warning !== null && repair !== undefined) {
    const repairButton = document.createElement('button');
    repairButton.className = `${CLASS}__repair`;
    repairButton.type = 'button';
    repairButton.textContent = 'reassign textures';
    repairButton.addEventListener('click', () => {
      repair(row.entry);
    });
    wrapper.append(repairButton);
  }

  return wrapper;
}
