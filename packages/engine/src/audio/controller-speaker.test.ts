import { describe, expect, it } from 'vitest';

import { findControllerSink, speakerReport } from './controller-speaker.js';

describe('findControllerSink', () => {
  const output = (deviceId: string, label: string) =>
    ({ kind: 'audiooutput', deviceId, label }) as const;

  it('finds the pad and not the alias that follows the system default', () => {
    expect(
      findControllerSink([
        output('default', 'Default - DualSense Wireless Controller'),
        output('a', 'MacBook Pro Speakers'),
        output('b', 'DualSense Wireless Controller (054c:0ce6)'),
      ]),
    ).toBe('b');
  });

  it('does not mistake the pad’s microphone for its speaker', () => {
    expect(
      findControllerSink([
        { kind: 'audioinput', deviceId: 'mic', label: 'DualSense Wireless Controller' },
      ]),
    ).toBeNull();
  });
});

describe('speakerReport', () => {
  it('touches audio and leaves the rumble motors to whoever has them', () => {
    const report = speakerReport();
    expect(report).toHaveLength(47);
    expect((report[0] ?? 0) & 0x03).toBe(0);
    expect(report[1]).toBe(0);
    expect(report[7]).toBe(0x30);
  });
});
