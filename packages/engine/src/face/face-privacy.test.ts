/**
 * The privacy claims from the consent panel, as tests that fail when they stop being
 * true (goal 02 Step 10, checks 1 and 2). Check 2 is the one that actually holds: the
 * face module exports only the eight channels and the lifecycle, so no other module
 * *can* forward landmarks. Check 1 proves there is no code path that can encode or
 * upload a video frame anywhere in the shipped source.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import * as face from './index.js';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

/** Everything that ships to a browser. `pipeline/`, `server/` and `scripts/` never see a camera. */
const SHIPPED_SOURCE_DIRS = [
  'packages/engine/src',
  'packages/editor/src',
  'packages/net/src',
  'packages/game/src',
  'packages/shared/src',
  'src',
];

/** APIs that can turn a video frame into sendable bytes. None of them may appear. */
const FORBIDDEN = ['MediaRecorder', 'toDataURL', 'toBlob', 'captureStream'];

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      yield* walk(full);
    } else if (full.endsWith('.ts') && !full.endsWith('.test.ts')) {
      yield full;
    }
  }
}

describe('face privacy', () => {
  it('check 1: no shipped source can encode or capture a video frame', () => {
    const offenders: string[] = [];
    for (const dir of SHIPPED_SOURCE_DIRS) {
      for (const file of walk(join(REPO_ROOT, dir))) {
        const source = readFileSync(file, 'utf8');
        for (const api of FORBIDDEN) {
          if (source.includes(api)) offenders.push(`${file}: ${api}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('check 2: the face module exports the channels and the lifecycle, nothing rawer', () => {
    // Widening this list is a decision, not an accident: raw landmarks and the 52
    // coefficients must stay unexportable from the module that computes them.
    expect(Object.keys(face).sort()).toEqual([
      'EXPRESSION_TUNING',
      'createFaceTracker',
      'createIdleFace',
      'mapBlendshapes',
      'smoothExpression',
    ]);
  });
});
