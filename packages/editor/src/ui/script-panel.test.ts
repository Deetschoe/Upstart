import { describe, expect, it } from 'vitest';
import { sourceFeatureId } from '@grandfun/shared';
import { SCRIPT_PANEL_TONES, scriptPanelView, type ScriptPanelState } from './script-panel.js';

const SIGN = sourceFeatureId('osm', 'way/1');

/**
 * `vitest.config.ts` runs in the `node` environment and neither jsdom nor happy-dom is
 * installed, so the DOM half of the panel is exercised in the browser and the decisions it
 * makes are exercised here.
 */
function state(patch: Partial<ScriptPanelState> = {}): ScriptPanelState {
  return {
    featureId: SIGN,
    prompt: '',
    source: '',
    binding: null,
    busy: false,
    error: null,
    ...patch,
  };
}

describe('scriptPanelView', () => {
  it('offers nothing without a selection', () => {
    const view = scriptPanelView(state({ featureId: null, prompt: 'spin', source: 'api;' }));
    expect(view.title).toBe('No object selected');
    expect(view.statusLabel).toBe('Nothing selected');
    expect(view.statusTone).toBe('idle');
    expect([view.canGenerate, view.canAttach, view.canDetach]).toEqual([false, false, false]);
  });

  it('names the selected feature and reports that it has no script', () => {
    const view = scriptPanelView(state());
    expect(view.title).toBe(SIGN);
    expect(view.statusLabel).toBe('No script');
    expect(view.statusTone).toBe('idle');
  });

  it('enables Generate only for a non-blank prompt', () => {
    expect(scriptPanelView(state({ prompt: '   ' })).canGenerate).toBe(false);
    expect(scriptPanelView(state({ prompt: 'spin slowly' })).canGenerate).toBe(true);
  });

  it('enables Attach only for non-blank source', () => {
    expect(scriptPanelView(state({ source: '\n  \n' })).canAttach).toBe(false);
    expect(scriptPanelView(state({ source: 'api.setScale(2);' })).canAttach).toBe(true);
  });

  it('enables Detach only once something is attached', () => {
    expect(scriptPanelView(state()).canDetach).toBe(false);
    expect(
      scriptPanelView(state({ binding: { status: 'running', error: null, lastFrameMs: 0 } }))
        .canDetach,
    ).toBe(true);
  });

  it('locks every button while a generation is in flight', () => {
    const view = scriptPanelView(
      state({
        prompt: 'spin',
        source: 'api;',
        busy: true,
        binding: { status: 'running', error: null, lastFrameMs: 0 },
      }),
    );
    expect(view.statusLabel).toBe('Generating…');
    expect(view.statusTone).toBe('warn');
    expect([view.canGenerate, view.canAttach, view.canDetach]).toEqual([false, false, false]);
  });

  it('puts the per-frame cost in the status line of a running script', () => {
    const view = scriptPanelView(
      state({ binding: { status: 'running', error: null, lastFrameMs: 0.4237 } }),
    );
    expect(view.statusLabel).toBe('Running · 0.42 ms/frame');
    expect(view.statusTone).toBe('ok');
    expect(view.message).toBeNull();
  });

  it('surfaces a compile failure legibly', () => {
    const view = scriptPanelView(
      state({
        source: 'api.onTick(() => {',
        binding: {
          status: 'failed',
          error: 'SyntaxError: Unexpected end of input',
          lastFrameMs: 0,
        },
      }),
    );
    expect(view.statusLabel).toBe('Did not compile');
    expect(view.statusTone).toBe('error');
    expect(view.message).toBe('SyntaxError: Unexpected end of input');
    // Still attachable: the fix is to edit the code and press Attach again.
    expect(view.canAttach).toBe(true);
  });

  it('surfaces a script the runtime disabled', () => {
    const view = scriptPanelView(
      state({
        binding: {
          status: 'disabled',
          error: 'threw on 3 consecutive frames — Error: boom',
          lastFrameMs: 0.1,
        },
      }),
    );
    expect(view.statusLabel).toBe('Disabled');
    expect(view.statusTone).toBe('error');
    expect(view.message).toContain('consecutive frames');
  });

  it('lets the newest action’s error outrank the binding’s', () => {
    const view = scriptPanelView(
      state({
        error: 'The dev server has no ANTHROPIC_API_KEY.',
        binding: { status: 'disabled', error: 'threw on 3 consecutive frames', lastFrameMs: 0 },
      }),
    );
    expect(view.message).toBe('The dev server has no ANTHROPIC_API_KEY.');
    expect(view.statusLabel).toBe('Disabled');
  });

  it('has one tone per state it can be in', () => {
    expect(new Set(SCRIPT_PANEL_TONES).size).toBe(SCRIPT_PANEL_TONES.length);
    const tones = [
      scriptPanelView(state({ featureId: null })).statusTone,
      scriptPanelView(state()).statusTone,
      scriptPanelView(state({ busy: true })).statusTone,
      scriptPanelView(state({ binding: { status: 'running', error: null, lastFrameMs: 0 } }))
        .statusTone,
      scriptPanelView(state({ binding: { status: 'failed', error: 'x', lastFrameMs: 0 } }))
        .statusTone,
    ];
    expect(tones).toEqual(['idle', 'idle', 'warn', 'ok', 'error']);
  });
});
