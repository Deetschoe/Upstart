import { describe, expect, it } from 'vitest';
import { isSourceFeatureId } from '@grandfun/shared';
import { createEditSession, randomSessionId } from './session.js';

function session(clock?: () => number) {
  return createEditSession({
    sessionId: 'test',
    author: 'dieter',
    baseBakeRevision: 3,
    ...(clock === undefined ? {} : { clock }),
  });
}

describe('createEditSession', () => {
  it('rejects a session id that would break the feature-id grammar', () => {
    expect(() => createEditSession({ sessionId: 'a:b', author: 'dieter', baseBakeRevision: 0 })) //
      .toThrow(RangeError);
  });

  it('rejects a malformed author id, because attribution is what makes a revert possible', () => {
    expect(() => createEditSession({ sessionId: 'test', author: 'Dieter!', baseBakeRevision: 0 })) //
      .toThrow(RangeError);
  });

  it('mints delta ids that sort in mint order', () => {
    const edits = session();
    const ids = Array.from({ length: 12 }, () => edits.nextDeltaId());
    expect([...ids].sort()).toEqual(ids);
  });

  it('mints well-formed grandfun feature ids', () => {
    const id = session().nextFeatureId();
    expect(isSourceFeatureId(id)).toBe(true);
    expect(id.startsWith('grandfun:')).toBe(true);
  });

  it('never lets the clock run backwards', () => {
    const readings = [1000.7, 900, 1200];
    let index = 0;
    const edits = session(() => readings[index++] ?? 0);
    expect(edits.now()).toBe(1000);
    // The NTP correction. A later edit must not sort before an earlier one.
    expect(edits.now()).toBe(1000);
    expect(edits.now()).toBe(1200);
  });
});

describe('randomSessionId', () => {
  it('produces distinct ids that are legal in a feature id', () => {
    const a = randomSessionId();
    const b = randomSessionId();
    expect(a).not.toBe(b);
    expect(isSourceFeatureId(`grandfun:${a}/1`)).toBe(true);
  });
});
