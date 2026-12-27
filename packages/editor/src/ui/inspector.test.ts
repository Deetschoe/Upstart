/**
 * The pure half of the inspector.
 *
 * `vitest.config.ts` sets `environment: 'node'`, and neither `jsdom` nor `happy-dom` is
 * installed. Adding one to test a panel would be a dependency the browser bundle never
 * sees but CI has to install, so the row model, the slider mapping, the formatters and the
 * diff live outside the DOM builder and are tested here. `createMaterialInspector` itself
 * is exercised by hand in the browser.
 */

import { IDENTITY_QUATERNION } from '@grandfun/shared';
import type { LocalTransform } from '@grandfun/shared';
import { describe, expect, it } from 'vitest';
import type { MaterialSlot } from '../material-slots.js';
import type { MaterialSlotRow } from './inspector.js';
import {
  ALL_SLOTS_TARGET,
  OPACITY_SLIDER_MAX,
  defaultTextureName,
  diffMaterialSlotRows,
  formatOpacityPercent,
  formatTransformReadout,
  materialSlotRowsEqual,
  opacityFromSlider,
  sliderFromOpacity,
  textureOptionLabel,
  toMaterialSlotRow,
  textureTargetOptions,
  toMaterialSlotRows,
  yawDegreesOf,
} from './inspector.js';

function slot(overrides: Partial<MaterialSlot> = {}): MaterialSlot {
  return {
    id: 'Wall#0',
    path: 'Wall',
    meshName: 'Wall',
    materialIndex: 0,
    materialName: 'facade',
    colorHex: '#c9b8a4',
    opacity: 1,
    transparent: false,
    map: null,
    ...overrides,
  };
}

describe('the opacity slider grid', () => {
  it('round-trips every step, because the registry dedups on the same grid', () => {
    for (let value = 0; value <= OPACITY_SLIDER_MAX; value += 1) {
      expect(sliderFromOpacity(opacityFromSlider(value))).toBe(value);
    }
  });

  it('maps the ends to fully transparent and fully opaque', () => {
    expect(opacityFromSlider(0)).toBe(0);
    expect(opacityFromSlider(OPACITY_SLIDER_MAX)).toBe(1);
  });

  it('clamps values outside the track', () => {
    expect(opacityFromSlider(-40)).toBe(0);
    expect(opacityFromSlider(9000)).toBe(1);
    expect(sliderFromOpacity(-1)).toBe(0);
    expect(sliderFromOpacity(2)).toBe(OPACITY_SLIDER_MAX);
  });

  it('falls back to opaque for a non-finite value rather than to an invisible object', () => {
    expect(opacityFromSlider(Number.NaN)).toBe(1);
    expect(sliderFromOpacity(Number.NaN)).toBe(OPACITY_SLIDER_MAX);
  });
});

describe('formatOpacityPercent', () => {
  it('renders whole percent', () => {
    expect(formatOpacityPercent(1)).toBe('100%');
    expect(formatOpacityPercent(0)).toBe('0%');
    expect(formatOpacityPercent(0.425)).toBe('43%');
  });
});

describe('textureOptionLabel', () => {
  it('shows the file name, not the path', () => {
    expect(textureOptionLabel('/content/models/victorian/brick_diffuse.png')).toBe(
      'brick_diffuse.png',
    );
  });

  it('drops a query string', () => {
    expect(textureOptionLabel('/content/models/brick.png?v=3')).toBe('brick.png');
  });

  it('falls back to the whole string when there is no path to cut', () => {
    expect(textureOptionLabel('brick.png')).toBe('brick.png');
    expect(textureOptionLabel('')).toBe('');
  });
});

describe('toMaterialSlotRow', () => {
  it('titles a row with the material name and qualifies it with the mesh path', () => {
    const row = toMaterialSlotRow(slot({ path: 'Wheels/FL', materialIndex: 1 }));

    expect(row.title).toBe('facade');
    expect(row.subtitle).toBe('Wheels/FL · slot 1');
  });

  it('falls back to the mesh path when the material is unnamed', () => {
    const row = toMaterialSlotRow(slot({ materialName: '' }));

    expect(row.title).toBe('Wall');
    expect(row.subtitle).toBe('slot 0');
  });

  it('puts the slider on the same 8-bit grid as the opacity', () => {
    const row = toMaterialSlotRow(slot({ opacity: 0.5 }));

    expect(row.sliderValue).toBe(128);
    expect(row.opacityLabel).toBe('50%');
  });

  it('shows "no texture" as an empty picker value', () => {
    const row = toMaterialSlotRow(slot());

    expect(row.mapValue).toBe('');
    expect(row.mapLabel).toBe('none');
  });

  it('labels a map with its file name and selects it in the picker', () => {
    const row = toMaterialSlotRow(
      slot({
        map: { name: '/content/models/brick.png', uuid: 'abc', widthPx: 512, heightPx: 512 },
      }),
    );

    expect(row.mapValue).toBe('/content/models/brick.png');
    expect(row.mapLabel).toBe('brick.png');
    expect(row.warning).toBeNull();
  });

  it('warns about a map over the 1K ceiling instead of silently accepting it', () => {
    const row = toMaterialSlotRow(
      slot({ map: { name: 'huge.png', uuid: 'abc', widthPx: 4096, heightPx: 2048 } }),
    );

    expect(row.warning).toBe('4096x2048 exceeds the 1024 px ceiling');
  });

  it('does not warn about a map whose size could not be read', () => {
    const row = toMaterialSlotRow(
      slot({ map: { name: 'unknown.png', uuid: 'abc', widthPx: null, heightPx: null } }),
    );

    expect(row.warning).toBeNull();
  });

  it('labels a nameless map by its uuid, so the picker never shows a blank option', () => {
    const row = toMaterialSlotRow(
      slot({ map: { name: '', uuid: 'f3a9', widthPx: 64, heightPx: 64 } }),
    );

    expect(row.mapLabel).toBe('f3a9');
  });
});

describe('diffMaterialSlotRows', () => {
  const base = toMaterialSlotRows([slot()]);

  it('reports nothing when the rows are unchanged', () => {
    expect(diffMaterialSlotRows(base, toMaterialSlotRows([slot()]))).toEqual([]);
  });

  it('reports a row whose opacity crossed a slider step', () => {
    expect(diffMaterialSlotRows(base, toMaterialSlotRows([slot({ opacity: 0.5 })]))).toEqual([
      'Wall#0',
    ]);
  });

  it('ignores an opacity change too small for the slider to show', () => {
    // The repaint would rewrite the `<input>` under the pointer for no visible reason,
    // which on some browsers ends the drag.
    const nudged = toMaterialSlotRows([slot({ opacity: 1 - 1 / 4096 })]);
    expect(diffMaterialSlotRows(base, nudged)).toEqual([]);
  });

  it('reports rows that appeared and rows that vanished', () => {
    const next = toMaterialSlotRows([slot({ id: 'Roof#0', path: 'Roof' })]);
    expect(diffMaterialSlotRows(base, next)).toEqual(['Roof#0', 'Wall#0']);
  });

  it('reports a map reassignment', () => {
    const next = toMaterialSlotRows([
      slot({ map: { name: 'brick.png', uuid: 'abc', widthPx: 64, heightPx: 64 } }),
    ]);
    expect(diffMaterialSlotRows(base, next)).toEqual(['Wall#0']);
  });
});

describe('materialSlotRowsEqual', () => {
  it('compares what is drawn, not what is behind it', () => {
    const a = toMaterialSlotRow(slot({ transparent: false, opacity: 0.5 }));
    const b = toMaterialSlotRow(slot({ transparent: true, opacity: 0.5 }));

    // `transparent` is derived from opacity by the apply path and is never drawn, so it
    // must not force a repaint on its own.
    expect(materialSlotRowsEqual(a, b)).toBe(true);
  });
});

describe('the transform read-out', () => {
  function transformAt(yawRadians: number): LocalTransform {
    return {
      position: { x: 12.345, y: 0, z: -6.5 },
      rotation: { x: 0, y: Math.sin(yawRadians / 2), z: 0, w: Math.cos(yawRadians / 2) },
      scale: { x: 1, y: 1, z: 1 },
    };
  }

  it('recovers yaw from a Y-up quaternion', () => {
    expect(yawDegreesOf(transformAt(Math.PI / 2))).toBeCloseTo(90, 6);
    expect(yawDegreesOf(transformAt(-Math.PI / 4))).toBeCloseTo(-45, 6);
    expect(
      yawDegreesOf({
        position: { x: 0, y: 0, z: 0 },
        rotation: IDENTITY_QUATERNION,
        scale: { x: 1, y: 1, z: 1 },
      }),
    ).toBe(0);
  });

  it('states position in metres and yaw in degrees', () => {
    expect(formatTransformReadout(transformAt(Math.PI / 2))).toEqual([
      ['position', '12.35 0.00 -6.50 m'],
      ['yaw', '90.0°'],
      ['scale', '1.000 1.000 1.000'],
    ]);
  });

  it('says so rather than inventing zeros when the feature has no override', () => {
    expect(formatTransformReadout(null)).toEqual([['position', 'as baked']]);
  });
});

// ---------------------------------------------------------------------------
// The texture generator's view model
// ---------------------------------------------------------------------------

describe('textureTargetOptions', () => {
  const rowOf = (slotId: string, title: string): MaterialSlotRow =>
    Object.freeze({
      slotId,
      title,
      subtitle: '',
      colorHex: null,
      opacity: 1,
      sliderValue: 255,
      opacityLabel: '100%',
      mapValue: '',
      mapLabel: 'none',
      warning: null,
    });

  it('offers every material first, because that is what a facade usually wants', () => {
    const options = textureTargetOptions([rowOf('Mesh#0', 'brick'), rowOf('Mesh#1', 'glass')]);
    expect(options[0]).toEqual({ value: ALL_SLOTS_TARGET, label: 'every material (2)' });
    expect(options.map((option) => option.value)).toEqual([ALL_SLOTS_TARGET, 'Mesh#0', 'Mesh#1']);
    expect(options[2]?.label).toBe('glass');
  });

  it('still offers the all-slots option for an object with no materials', () => {
    expect(textureTargetOptions([])).toEqual([
      { value: ALL_SLOTS_TARGET, label: 'every material (0)' },
    ]);
  });
});

describe('defaultTextureName', () => {
  it('is the first few words, which is what makes the filename readable', () => {
    expect(defaultTextureName('  red brick Mission storefront with tall sash windows ')).toBe(
      'red brick Mission storefront with tall',
    );
  });

  it('is empty for an empty description, and the server names it', () => {
    expect(defaultTextureName('   ')).toBe('');
  });
});
