import { describe, expect, it } from 'vitest';
import { NET_VOICE_MAX_PAYLOAD_BYTES, isVoiceSignalMessage } from './net-voice.js';

const OFFER = { type: 'voice-offer', from: 1, to: 2, payload: '{"type":"offer","sdp":"v=0"}' };

describe('isVoiceSignalMessage', () => {
  it('accepts the three signal types', () => {
    expect(isVoiceSignalMessage(OFFER)).toBe(true);
    expect(isVoiceSignalMessage({ ...OFFER, type: 'voice-answer' })).toBe(true);
    expect(isVoiceSignalMessage({ ...OFFER, type: 'voice-ice' })).toBe(true);
  });

  it('rejects an unknown type, so the relay never forwards arbitrary envelopes', () => {
    expect(isVoiceSignalMessage({ ...OFFER, type: 'voice-hijack' })).toBe(false);
    expect(isVoiceSignalMessage({ ...OFFER, type: 'join' })).toBe(false);
  });

  it('rejects ids outside uint16, matching the wire contract', () => {
    expect(isVoiceSignalMessage({ ...OFFER, from: -1 })).toBe(false);
    expect(isVoiceSignalMessage({ ...OFFER, to: 0x10000 })).toBe(false);
    expect(isVoiceSignalMessage({ ...OFFER, from: 1.5 })).toBe(false);
  });

  it('rejects an empty or oversized payload', () => {
    expect(isVoiceSignalMessage({ ...OFFER, payload: '' })).toBe(false);
    expect(
      isVoiceSignalMessage({ ...OFFER, payload: 'x'.repeat(NET_VOICE_MAX_PAYLOAD_BYTES + 1) }),
    ).toBe(false);
    expect(
      isVoiceSignalMessage({ ...OFFER, payload: 'x'.repeat(NET_VOICE_MAX_PAYLOAD_BYTES) }),
    ).toBe(true);
  });

  it('rejects non-records', () => {
    expect(isVoiceSignalMessage(null)).toBe(false);
    expect(isVoiceSignalMessage('voice-offer')).toBe(false);
  });
});
