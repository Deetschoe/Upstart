/**
 * The script panel: describe what an object should do, read the code, attach it.
 *
 * Vanilla DOM and one scoped `<style>`. The project ships no CSS framework and no view
 * library, and the editor UI is not the place to introduce either — a panel is a few
 * hundred bytes of markup, and a framework is a dependency in the 8 MB budget forever.
 *
 * The panel owns no state that matters. It reports intent through callbacks and is told
 * what to show; the glue holds the registry and the generation client. That split is what
 * lets {@link scriptPanelView} — where every decision about what is enabled and what the
 * status line says actually lives — be a pure function with a test that needs no DOM.
 *
 * Nothing here persists or transmits anything. See the invariant at the top of
 * `script-binding.ts`: a script body stays on this machine.
 */

import type { SourceFeatureId } from '@grandfun/shared';
import type { ScriptStatus } from '../script-binding.js';

// ---------------------------------------------------------------------------
// The pure half
// ---------------------------------------------------------------------------

/** The part of a `ScriptBinding` the panel reads. A real binding satisfies it. */
export interface ScriptPanelBinding {
  readonly status: ScriptStatus;
  readonly error: string | null;
  readonly lastFrameMs: number;
}

export interface ScriptPanelState {
  readonly featureId: SourceFeatureId | null;
  readonly prompt: string;
  readonly source: string;
  readonly binding: ScriptPanelBinding | null;
  /** A generation is in flight. */
  readonly busy: boolean;
  /** The last action's failure, in the user's terms. Outranks the binding's own error. */
  readonly error: string | null;
}

export const SCRIPT_PANEL_TONES = Object.freeze(['idle', 'ok', 'warn', 'error'] as const);

export type ScriptPanelTone = (typeof SCRIPT_PANEL_TONES)[number];

export interface ScriptPanelView {
  readonly title: string;
  readonly statusLabel: string;
  readonly statusTone: ScriptPanelTone;
  /** The one line of detail under the status, or `null` when there is nothing to say. */
  readonly message: string | null;
  readonly canGenerate: boolean;
  readonly canAttach: boolean;
  readonly canDetach: boolean;
}

function statusOf(state: ScriptPanelState): { label: string; tone: ScriptPanelTone } {
  if (state.busy) {
    return { label: 'Generating…', tone: 'warn' };
  }
  if (state.featureId === null) {
    return { label: 'Nothing selected', tone: 'idle' };
  }
  const binding = state.binding;
  if (binding === null) {
    return { label: 'No script', tone: 'idle' };
  }
  switch (binding.status) {
    case 'running':
      // The per-frame cost is the number worth reading before trusting a script, so it is
      // in the status line rather than behind a debug toggle.
      return { label: `Running · ${binding.lastFrameMs.toFixed(2)} ms/frame`, tone: 'ok' };
    case 'failed':
      return { label: 'Did not compile', tone: 'error' };
    case 'disabled':
      return { label: 'Disabled', tone: 'error' };
  }
}

/**
 * Every enable/disable and every word of status, derived from state alone.
 *
 * Pure so it can be tested without a DOM — `vitest.config.ts` runs in the `node`
 * environment and neither jsdom nor happy-dom is installed, and adding one to test six
 * booleans would be a poor trade.
 */
export function scriptPanelView(state: ScriptPanelState): ScriptPanelView {
  const { label, tone } = statusOf(state);
  const selected = state.featureId !== null;
  const hasPrompt = state.prompt.trim().length > 0;
  const hasSource = state.source.trim().length > 0;
  return Object.freeze({
    title: state.featureId ?? 'No object selected',
    statusLabel: label,
    statusTone: tone,
    message: state.error ?? state.binding?.error ?? null,
    canGenerate: selected && hasPrompt && !state.busy,
    canAttach: selected && hasSource && !state.busy,
    canDetach: selected && state.binding !== null && !state.busy,
  });
}

// ---------------------------------------------------------------------------
// The DOM half
// ---------------------------------------------------------------------------

export interface ScriptPanelCallbacks {
  /** Generate was pressed. The glue calls back with `setSource` or `setError`. */
  onGenerate(prompt: string, featureId: SourceFeatureId): void;
  /** Attach was pressed, with whatever is in the editor — generated or hand-edited. */
  onAttach(source: string, prompt: string, featureId: SourceFeatureId): void;
  onDetach(featureId: SourceFeatureId): void;
}

export interface ScriptPanelOptions extends ScriptPanelCallbacks {
  /** Injected rather than reached for, so the panel can be built against any document. */
  readonly document: Document;
}

export interface ScriptPanel {
  readonly element: HTMLElement;
  /** A new selection clears the prompt, the source and the error — they were about the old object. */
  setSelection(featureId: SourceFeatureId | null): void;
  setPrompt(prompt: string): void;
  setSource(source: string): void;
  setBinding(binding: ScriptPanelBinding | null): void;
  setBusy(busy: boolean): void;
  setError(message: string | null): void;
  /** What the panel would render right now. The seam the glue and the tests share. */
  view(): ScriptPanelView;
  dispose(): void;
}

const CLASS = 'gf-script';

/**
 * Colours are literal rather than themed: the editor has no design system, and a panel
 * that reads its palette from somewhere that does not exist yet is a panel that renders
 * black on black.
 */
const PANEL_CSS = `
.${CLASS} { position: absolute; top: 12px; right: 12px; width: 320px; padding: 10px 12px;
  background: rgba(18,18,22,0.92); color: #e8e8ec; border: 1px solid #34343c; border-radius: 6px;
  font: 12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace; }
.${CLASS}[hidden] { display: none; }
.${CLASS}__title { font-weight: 600; margin-bottom: 6px; overflow-wrap: anywhere; }
.${CLASS}__status { display: flex; align-items: baseline; gap: 6px; margin-bottom: 8px; }
.${CLASS}__dot { width: 7px; height: 7px; border-radius: 50%; background: #6b6b76; flex: none; }
.${CLASS}__status[data-tone="ok"] .${CLASS}__dot { background: #4ade80; }
.${CLASS}__status[data-tone="warn"] .${CLASS}__dot { background: #fbbf24; }
.${CLASS}__status[data-tone="error"] .${CLASS}__dot { background: #f87171; }
.${CLASS}__message { margin: 0 0 8px; color: #f8a5a5; white-space: pre-wrap; overflow-wrap: anywhere; }
.${CLASS}__message[hidden] { display: none; }
.${CLASS} textarea { width: 100%; box-sizing: border-box; background: #101014; color: #e8e8ec;
  border: 1px solid #34343c; border-radius: 4px; padding: 6px; font: inherit; resize: vertical; }
.${CLASS}__prompt { height: 54px; margin-bottom: 6px; }
.${CLASS}__code { height: 168px; margin-bottom: 6px; }
.${CLASS}__row { display: flex; gap: 6px; }
.${CLASS} button { flex: 1; padding: 5px 8px; background: #26262e; color: #e8e8ec;
  border: 1px solid #3d3d47; border-radius: 4px; font: inherit; cursor: pointer; }
.${CLASS} button:hover:not(:disabled) { background: #32323c; }
.${CLASS} button:disabled { opacity: 0.42; cursor: default; }
.${CLASS}__note { margin: 8px 0 0; color: #8a8a95; }
`;

/**
 * Builds the panel. `element` is unparented — the caller decides where it lives, because
 * the editor's layout is not this module's business.
 */
export function createScriptPanel(options: ScriptPanelOptions): ScriptPanel {
  const doc = options.document;

  let state: ScriptPanelState = {
    featureId: null,
    prompt: '',
    source: '',
    binding: null,
    busy: false,
    error: null,
  };

  const root = doc.createElement('div');
  root.className = CLASS;

  const style = doc.createElement('style');
  style.textContent = PANEL_CSS;
  root.appendChild(style);

  const title = doc.createElement('div');
  title.className = `${CLASS}__title`;
  root.appendChild(title);

  const status = doc.createElement('div');
  status.className = `${CLASS}__status`;
  const dot = doc.createElement('span');
  dot.className = `${CLASS}__dot`;
  const statusText = doc.createElement('span');
  status.append(dot, statusText);
  root.appendChild(status);

  const message = doc.createElement('p');
  message.className = `${CLASS}__message`;
  root.appendChild(message);

  const prompt = doc.createElement('textarea');
  prompt.className = `${CLASS}__prompt`;
  prompt.placeholder = 'Spin slowly and say hello when I click it';
  root.appendChild(prompt);

  const code = doc.createElement('textarea');
  code.className = `${CLASS}__code`;
  code.spellcheck = false;
  code.placeholder = '// generated script, editable';
  root.appendChild(code);

  const row = doc.createElement('div');
  row.className = `${CLASS}__row`;
  const generateButton = doc.createElement('button');
  generateButton.type = 'button';
  generateButton.textContent = 'Generate';
  const attachButton = doc.createElement('button');
  attachButton.type = 'button';
  attachButton.textContent = 'Attach';
  const detachButton = doc.createElement('button');
  detachButton.type = 'button';
  detachButton.textContent = 'Detach';
  row.append(generateButton, attachButton, detachButton);
  root.appendChild(row);

  const note = doc.createElement('p');
  note.className = `${CLASS}__note`;
  note.textContent = 'Scripts stay on this machine. They are never written into a delta.';
  root.appendChild(note);

  const render = (): void => {
    const view = scriptPanelView(state);
    title.textContent = view.title;
    statusText.textContent = view.statusLabel;
    status.dataset['tone'] = view.statusTone;
    message.textContent = view.message ?? '';
    message.hidden = view.message === null;
    generateButton.disabled = !view.canGenerate;
    attachButton.disabled = !view.canAttach;
    detachButton.disabled = !view.canDetach;
  };

  const set = (patch: Partial<ScriptPanelState>): void => {
    state = { ...state, ...patch };
    render();
  };

  const onPromptInput = (): void => {
    set({ prompt: prompt.value });
  };
  const onCodeInput = (): void => {
    set({ source: code.value });
  };
  const onGenerateClick = (): void => {
    const featureId = state.featureId;
    if (featureId === null || !scriptPanelView(state).canGenerate) {
      return;
    }
    options.onGenerate(state.prompt.trim(), featureId);
  };
  const onAttachClick = (): void => {
    const featureId = state.featureId;
    if (featureId === null || !scriptPanelView(state).canAttach) {
      return;
    }
    options.onAttach(state.source, state.prompt.trim(), featureId);
  };
  const onDetachClick = (): void => {
    const featureId = state.featureId;
    if (featureId === null || !scriptPanelView(state).canDetach) {
      return;
    }
    options.onDetach(featureId);
  };

  prompt.addEventListener('input', onPromptInput);
  code.addEventListener('input', onCodeInput);
  generateButton.addEventListener('click', onGenerateClick);
  attachButton.addEventListener('click', onAttachClick);
  detachButton.addEventListener('click', onDetachClick);

  render();

  return {
    element: root,

    setSelection(featureId): void {
      prompt.value = '';
      code.value = '';
      set({ featureId, prompt: '', source: '', binding: null, error: null });
    },

    setPrompt(value): void {
      prompt.value = value;
      set({ prompt: value });
    },

    setSource(value): void {
      code.value = value;
      set({ source: value });
    },

    setBinding(binding): void {
      set({ binding });
    },

    setBusy(busy): void {
      set({ busy });
    },

    setError(text): void {
      set({ error: text });
    },

    view(): ScriptPanelView {
      return scriptPanelView(state);
    },

    dispose(): void {
      prompt.removeEventListener('input', onPromptInput);
      code.removeEventListener('input', onCodeInput);
      generateButton.removeEventListener('click', onGenerateClick);
      attachButton.removeEventListener('click', onAttachClick);
      detachButton.removeEventListener('click', onDetachClick);
      root.remove();
    },
  };
}
