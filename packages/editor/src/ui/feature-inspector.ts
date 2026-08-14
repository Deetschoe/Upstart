/**
 * What is this thing I just clicked on, and who says so.
 *
 * The whole of it is a pure function: {@link inspectFeature} takes a selection entry and a
 * few read-only ports and returns a {@link FeatureRecord}. No scene, no DOM, no fetch, no
 * mutation. That shape is the point rather than a convenience — ENGINE.md calls this panel
 * out as buildable before any inference exists and as "the exact surface a future assistant
 * integration would read", and a function from selection to record is a surface something
 * else can read. A panel that assembled its strings inside a DOM callback would not be.
 *
 * {@link FeatureInsightSource} is that seam, declared and deliberately not called. Wiring
 * it is a different task, and POPULATION.md locks behaviour as declarative data rather than
 * anything a model returns at runtime.
 *
 * ## Two of the five fields are `null` today, and that is not a stub
 *
 * The bake writes `extras.grandfunFeatureId` and `extras.grandfunBucket` into every glTF
 * node and nothing else (`pipeline/src/bake/tile.ts`). `heightM` and `heightSource` are
 * known during the bake — `pipeline/src/model/buildings.ts` picks between lidar, an OSM
 * `height` tag, OSM `building:levels` and a default — and are dropped on the way out. So
 * {@link FeatureFactSource} exists as the port that will read them once they are carried,
 * and until then a selected building honestly reports "unknown" instead of a plausible
 * number nobody can trace. Inventing 12 m would be worse than saying nothing: the entire
 * purpose of a provenance panel is that its numbers can be believed.
 *
 * ## Why the dataset is matched on its URL
 *
 * `AssetProvenance` is a licence record, not a join key: it carries a title and a canonical
 * `sourceUrl` and no id. The canonical URL is the only field stable enough to match on, so
 * that is what is matched on. A `datasetId` on `AssetProvenance` would make this exact, and
 * that is a `packages/shared` change rather than something to fake here.
 */

import type {
  AssetLicence,
  AssetProvenance,
  LocalTransform,
  ModelId,
  SourceFeatureId,
  TileId,
} from '@grandfun/shared';
import type { EditorObjectState } from '../scene.js';
import type { SelectionEntry } from '../selection.js';

// ---------------------------------------------------------------------------
// Height provenance
// ---------------------------------------------------------------------------

/**
 * How the bake decided a building's height, in the order it tries them.
 *
 * Mirrors `HeightSource` in `pipeline/src/model/buildings.ts`. Restated rather than
 * imported because `pipeline/` is Node-only and browser packages may not import it; the
 * union's real home is `packages/shared`, which is a reviewed interface change and not
 * something this file may make on its own.
 */
export const HEIGHT_SOURCES = Object.freeze([
  'datasf-lidar',
  'osm-height',
  'osm-levels',
  'default-storeys',
] as const);

export type HeightSource = (typeof HEIGHT_SOURCES)[number];

export function isHeightSource(value: unknown): value is HeightSource {
  return (
    value === 'datasf-lidar' ||
    value === 'osm-height' ||
    value === 'osm-levels' ||
    value === 'default-storeys'
  );
}

/** Wording an editor can act on: the last one means "nobody measured this building". */
export const HEIGHT_SOURCE_LABELS: Readonly<Record<HeightSource, string>> = Object.freeze({
  'datasf-lidar': 'DataSF lidar',
  'osm-height': 'OSM height tag',
  'osm-levels': 'OSM storey count',
  'default-storeys': 'assumed default',
});

/** The per-feature facts the bake knows and does not yet carry. See the header. */
export interface FeatureFacts {
  readonly heightM: number | null;
  readonly heightSource: HeightSource | null;
}

export interface FeatureFactSource {
  /** `null` for a feature nothing is known about, which is every feature today. */
  factsFor(featureId: SourceFeatureId): FeatureFacts | null;
}

/** `TileManifest.dataSources`, keyed by tile. Satisfied by whatever holds the manifests. */
export interface TileProvenanceSource {
  dataSourcesFor(tileId: TileId): readonly AssetProvenance[];
}

// ---------------------------------------------------------------------------
// The record
// ---------------------------------------------------------------------------

/** One upstream dataset, flattened out of an `AssetProvenance` for display. */
export interface DatasetRecord {
  readonly title: string;
  readonly sourceUrl: string;
  readonly licence: AssetLicence;
  readonly attribution: string | null;
}

export interface FeatureRecord {
  readonly featureId: SourceFeatureId;
  readonly tileId: TileId;
  /** The namespace half of the id: `osm` for baked geometry, `grandfun` for editor work. */
  readonly namespace: string;
  readonly origin: 'baked' | 'editor';
  /** Where the geometry came from. `null` for anything the editor itself created. */
  readonly dataset: DatasetRecord | null;
  readonly heightM: number | null;
  readonly heightSource: HeightSource | null;
  /** The dataset the *height* came from, which is often not the one the geometry did. */
  readonly heightDataset: DatasetRecord | null;
  /** True when an edit overrides the baked height, so the number above is the artist's. */
  readonly heightOverridden: boolean;
  readonly modelId: ModelId | null;
  readonly transform: LocalTransform | null;
  readonly hidden: boolean;
  /** True when any edit in this session touched the feature. */
  readonly edited: boolean;
}

/** Everything the inspector is allowed to read. All of it optional; all of it read-only. */
export interface FeatureInspectionDeps {
  readonly facts?: FeatureFactSource;
  readonly provenance?: TileProvenanceSource;
  /** `EditorSceneModel`'s view of the feature, or `null` if the editor has never seen it. */
  readonly stateOf?: (featureId: SourceFeatureId) => EditorObjectState | null;
}

/**
 * The canonical URLs the bake's own provenance records carry, from
 * `pipeline/src/sources/registry.ts`. Substrings, so a path change upstream does not
 * silently blank the panel.
 */
const OSM_URL_HINT = 'openstreetmap.org';
const DATASF_URL_HINT = 'data.sfgov.org';

const HEIGHT_SOURCE_URL_HINTS: Readonly<Record<HeightSource, string | null>> = Object.freeze({
  'datasf-lidar': DATASF_URL_HINT,
  'osm-height': OSM_URL_HINT,
  'osm-levels': OSM_URL_HINT,
  // A default storey count is an assumption the pipeline made, not a dataset. Attributing
  // it to one would put a licence on a number nobody measured.
  'default-storeys': null,
});

const NAMESPACE_URL_HINTS: Readonly<Record<string, string>> = Object.freeze({
  osm: OSM_URL_HINT,
});

function toDatasetRecord(provenance: AssetProvenance): DatasetRecord {
  return Object.freeze({
    title: provenance.title,
    sourceUrl: provenance.sourceUrl,
    licence: provenance.licence,
    attribution: provenance.attribution,
  });
}

function findDataset(
  dataSources: readonly AssetProvenance[],
  urlHint: string | null,
): DatasetRecord | null {
  if (urlHint === null) {
    return null;
  }
  const match = dataSources.find((source) => source.sourceUrl.includes(urlHint));
  return match === undefined ? null : toDatasetRecord(match);
}

/** `osm:way/24601` → `osm`. Everything before the first colon; ids always have one. */
function namespaceOf(featureId: SourceFeatureId): string {
  const colon = featureId.indexOf(':');
  return colon === -1 ? featureId : featureId.slice(0, colon);
}

export function inspectFeature(
  entry: SelectionEntry,
  deps: FeatureInspectionDeps = {},
): FeatureRecord {
  const namespace = namespaceOf(entry.featureId);
  const state = deps.stateOf?.(entry.featureId) ?? null;
  const facts = deps.facts?.factsFor(entry.featureId) ?? null;
  const dataSources = deps.provenance?.dataSourcesFor(entry.tileId) ?? [];

  const overriddenHeightM = state?.heightM ?? null;
  const bakedHeightM = facts?.heightM ?? null;
  const heightSource = facts?.heightSource ?? null;

  return Object.freeze({
    featureId: entry.featureId,
    tileId: entry.tileId,
    namespace,
    // A `grandfun:` id is minted by `EditSession.nextFeatureId`, so it exists only because
    // somebody placed it. Nothing upstream can be attributed for it.
    origin: namespace === 'grandfun' ? 'editor' : 'baked',
    dataset:
      namespace === 'grandfun'
        ? null
        : findDataset(dataSources, NAMESPACE_URL_HINTS[namespace] ?? null),
    heightM: overriddenHeightM ?? bakedHeightM,
    heightSource,
    heightDataset:
      // An overridden height has one source — the person who typed it — and claiming lidar
      // measured it would be a false citation.
      overriddenHeightM !== null || heightSource === null
        ? null
        : findDataset(dataSources, HEIGHT_SOURCE_URL_HINTS[heightSource]),
    heightOverridden: overriddenHeightM !== null,
    modelId: state?.modelId ?? null,
    transform: state?.transform ?? null,
    hidden: state?.hidden ?? false,
    edited:
      state !== null &&
      (state.modelId !== null ||
        state.transform !== null ||
        state.heightM !== null ||
        state.hidden ||
        Object.keys(state.properties).length > 0),
  });
}

export function inspectSelection(
  entries: readonly SelectionEntry[],
  deps: FeatureInspectionDeps = {},
): readonly FeatureRecord[] {
  return Object.freeze(entries.map((entry) => inspectFeature(entry, deps)));
}

/**
 * The seam a future assistant integration plugs into, and the reason the record above is
 * structured rather than pre-formatted.
 *
 * Declared and not implemented anywhere in this package on purpose: POPULATION.md locks
 * behaviour as declarative data, and an inference call the editor could make at runtime is
 * precisely the thing that decision rules out. Nothing here calls it.
 */
export interface FeatureInsightSource {
  describe(record: FeatureRecord): Promise<string>;
}

// ---------------------------------------------------------------------------
// Presentation
// ---------------------------------------------------------------------------

export interface InspectorRow {
  readonly label: string;
  readonly value: string;
  /** Secondary line — an attribution, a caveat. `null` when there is nothing to add. */
  readonly hint: string | null;
}

/** Shown wherever a fact is genuinely not known, so it cannot be mistaken for a zero. */
export const UNKNOWN_VALUE = 'unknown';

function heightRowValue(record: FeatureRecord): string {
  if (record.heightM === null) {
    return UNKNOWN_VALUE;
  }
  return `${record.heightM.toFixed(1)} m`;
}

function heightRowHint(record: FeatureRecord): string | null {
  if (record.heightOverridden) {
    return 'edited in this session';
  }
  if (record.heightSource === null) {
    return record.heightM === null ? 'not carried by the bake' : null;
  }
  const label = HEIGHT_SOURCE_LABELS[record.heightSource];
  return record.heightDataset === null ? label : `${label} — ${record.heightDataset.title}`;
}

/** Pure. The DOM panel below renders exactly these rows and adds nothing of its own. */
export function formatFeatureRecord(record: FeatureRecord): readonly InspectorRow[] {
  const rows: InspectorRow[] = [
    { label: 'Feature', value: record.featureId, hint: null },
    { label: 'Tile', value: record.tileId, hint: null },
    {
      label: 'Origin',
      value: record.origin === 'editor' ? 'placed in the editor' : 'baked from source data',
      hint: null,
    },
    {
      label: 'Dataset',
      value: record.dataset?.title ?? UNKNOWN_VALUE,
      hint: record.dataset?.sourceUrl ?? null,
    },
    {
      label: 'Licence',
      value: record.dataset?.licence ?? UNKNOWN_VALUE,
      hint: record.dataset?.attribution ?? null,
    },
    { label: 'Height', value: heightRowValue(record), hint: heightRowHint(record) },
  ];
  if (record.modelId !== null) {
    rows.push({ label: 'Model', value: record.modelId, hint: null });
  }
  if (record.hidden) {
    rows.push({ label: 'State', value: 'deleted', hint: 'hidden by an edit, not destroyed' });
  } else if (record.edited) {
    rows.push({ label: 'State', value: 'edited', hint: null });
  }
  return Object.freeze(rows);
}

/** Heading for a multi-selection, where per-feature rows would be a wall of text. */
export function summariseSelection(records: readonly FeatureRecord[]): string {
  if (records.length === 0) {
    return 'Nothing selected';
  }
  const first = records[0];
  if (records.length === 1 && first !== undefined) {
    return first.featureId;
  }
  return `${String(records.length)} features selected`;
}

// ---------------------------------------------------------------------------
// The panel
// ---------------------------------------------------------------------------

const CSS_PREFIX = 'gf-feature';

/**
 * Bottom-right: the F3 overlay owns the top-left and the material inspector the top-right,
 * and a provenance panel that covered either of them would be read once and then closed.
 */
const PANEL_CSS = `
.${CSS_PREFIX}{position:fixed;right:8px;bottom:8px;width:280px;max-height:45vh;overflow-y:auto;
z-index:2147483645;padding:10px 12px;background:rgba(10,14,20,0.9);color:#d8dee9;
font:11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;border:1px solid rgba(143,188,187,0.3);
border-radius:4px;box-sizing:border-box}
.${CSS_PREFIX}__title{color:#a3be8c;margin-bottom:6px;overflow-wrap:anywhere}
.${CSS_PREFIX}__empty{color:#7d8899}
.${CSS_PREFIX}__row{border-top:1px solid rgba(143,188,187,0.18);padding:5px 0}
.${CSS_PREFIX}__label{color:#7d8899}
.${CSS_PREFIX}__value{overflow-wrap:anywhere}
.${CSS_PREFIX}__hint{color:#7d8899;overflow-wrap:anywhere}
`;

export interface FeatureInspectorOptions {
  /** Defaults to `document.body`. */
  readonly mount?: HTMLElement;
  /** Injectable so a host with its own document — an iframe, a test — can supply one. */
  readonly document?: Document;
  readonly visible?: boolean;
}

export interface FeatureInspector {
  readonly element: HTMLElement;
  readonly visible: boolean;
  /** Read-only: there is no handler on this panel and nothing in it is editable. */
  setRecords(records: readonly FeatureRecord[]): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

export function createFeatureInspector(options: FeatureInspectorOptions = {}): FeatureInspector {
  const doc = options.document ?? document;
  const mount = options.mount ?? doc.body;

  const panel = doc.createElement('div');
  panel.className = CSS_PREFIX;

  const style = doc.createElement('style');
  style.textContent = PANEL_CSS;
  panel.append(style);

  const heading = doc.createElement('div');
  heading.className = `${CSS_PREFIX}__title`;
  panel.append(heading);

  const body = doc.createElement('div');
  panel.append(body);

  let visible = options.visible ?? true;
  panel.style.display = visible ? '' : 'none';
  mount.append(panel);

  const appendLine = (parent: HTMLElement, className: string, text: string): void => {
    const line = doc.createElement('div');
    line.className = `${CSS_PREFIX}__${className}`;
    line.textContent = text;
    parent.append(line);
  };

  return {
    element: panel,

    get visible(): boolean {
      return visible;
    },

    setRecords(records: readonly FeatureRecord[]): void {
      heading.textContent = summariseSelection(records);
      body.replaceChildren();
      if (records.length === 0) {
        appendLine(body, 'empty', 'Click a building to inspect it.');
        return;
      }
      // Only the first is expanded. A multi-selection is usually a dozen buildings, and
      // twelve provenance blocks is not information, it is a scrollbar.
      for (const record of records.slice(0, 1)) {
        for (const row of formatFeatureRecord(record)) {
          const rowElement = doc.createElement('div');
          rowElement.className = `${CSS_PREFIX}__row`;
          appendLine(rowElement, 'label', row.label);
          appendLine(rowElement, 'value', row.value);
          if (row.hint !== null) {
            appendLine(rowElement, 'hint', row.hint);
          }
          body.append(rowElement);
        }
      }
    },

    setVisible(next: boolean): void {
      visible = next;
      panel.style.display = next ? '' : 'none';
    },

    dispose(): void {
      panel.remove();
    },
  };
}
