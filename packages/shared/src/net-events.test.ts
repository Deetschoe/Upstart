import { describe, expect, it } from 'vitest';
import {
  isChatEvent,
  isChatRefusedEvent,
  isDirectEvent,
  isDirectLostEvent,
  isClientEventMessage,
  isGameEvent,
  isGameEventEnvelope,
  isHornEvent,
  isSwingEvent,
  NET_CHAT_RATE_LIMIT,
  NET_CHAT_RATE_WINDOW_MS,
  NET_EVENT_RATE_LIMIT_PER_S,
  NET_MAX_CHAT_LENGTH,
  sanitiseChatText,
} from './net-events.js';

describe('isGameEvent', () => {
  it('accepts any record with a non-empty kind, because the union is still open', () => {
    expect(isGameEvent({ kind: 'punch' })).toBe(true);
    expect(isGameEvent({ kind: 'punch', targetId: 3 })).toBe(true);
  });

  it('rejects a missing, empty or non-string kind', () => {
    expect(isGameEvent({})).toBe(false);
    expect(isGameEvent({ kind: '' })).toBe(false);
    expect(isGameEvent({ kind: 7 })).toBe(false);
    expect(isGameEvent(null)).toBe(false);
    expect(isGameEvent('punch')).toBe(false);
    expect(isGameEvent([{ kind: 'punch' }])).toBe(false);
  });
});

describe('isSwingEvent', () => {
  it('accepts both allowlisted clips', () => {
    expect(isSwingEvent({ kind: 'swing', clip: 'punch' })).toBe(true);
    expect(isSwingEvent({ kind: 'swing', clip: 'punchCombo' })).toBe(true);
  });

  it('is an allowlist, not a passthrough to the animator', () => {
    // `death` is a clip the animator can play; a forged event naming it must be refused,
    // or any client can puppet fake deaths on other people's screens.
    expect(isSwingEvent({ kind: 'swing', clip: 'death' })).toBe(false);
    expect(isSwingEvent({ kind: 'swing', clip: 'ribHit' })).toBe(false);
    expect(isSwingEvent({ kind: 'swing' })).toBe(false);
    expect(isSwingEvent({ kind: 'swing', clip: 7 })).toBe(false);
    expect(isSwingEvent({ kind: 'punch', clip: 'punch' })).toBe(false);
    expect(isSwingEvent(null)).toBe(false);
  });
});

describe('isHornEvent', () => {
  it('is on or off, and nothing in between', () => {
    expect(isHornEvent({ kind: 'horn', isOn: true })).toBe(true);
    expect(isHornEvent({ kind: 'horn', isOn: false })).toBe(true);
    expect(isHornEvent({ kind: 'horn' })).toBe(false);
    expect(isHornEvent({ kind: 'horn', isOn: 1 })).toBe(false);
    expect(isHornEvent({ kind: 'swing', isOn: true })).toBe(false);
    expect(isHornEvent(null)).toBe(false);
  });
});

describe('isClientEventMessage', () => {
  it('accepts the client shape — type and event, nothing owned by the server', () => {
    expect(isClientEventMessage({ type: 'event', event: { kind: 'punch' } })).toBe(true);
  });

  it('rejects a wrong type or an invalid inner event', () => {
    expect(isClientEventMessage({ type: 'join', event: { kind: 'punch' } })).toBe(false);
    expect(isClientEventMessage({ type: 'event', event: { kind: '' } })).toBe(false);
    expect(isClientEventMessage({ type: 'event' })).toBe(false);
  });
});

describe('isGameEventEnvelope', () => {
  const valid = { type: 'event', seq: 1, senderId: 0, event: { kind: 'punch' } };

  it('accepts a server-stamped envelope', () => {
    expect(isGameEventEnvelope(valid)).toBe(true);
  });

  it('rejects a missing or out-of-range seq or senderId', () => {
    expect(isGameEventEnvelope({ ...valid, seq: -1 })).toBe(false);
    expect(isGameEventEnvelope({ ...valid, seq: 1.5 })).toBe(false);
    expect(isGameEventEnvelope({ ...valid, senderId: 0x10000 })).toBe(false);
    expect(isGameEventEnvelope({ ...valid, senderId: null })).toBe(false);
  });

  it('rejects an invalid inner event', () => {
    expect(isGameEventEnvelope({ ...valid, event: {} })).toBe(false);
  });
});

describe('sanitiseChatText', () => {
  it('bounds without escaping: markup survives as literal text', () => {
    // The renderer's `textContent` is what defuses this, not the sanitiser — the same
    // decision, and the same test, as `sanitisePlayerName`.
    expect(sanitiseChatText('<img src=x onerror=alert(1)>')).toBe('<img src=x onerror=alert(1)>');
  });

  it('normalises, strips the invisible category and collapses whitespace', () => {
    expect(sanitiseChatText('  hello‮world  ')).toBe('helloworld');
    // Newlines and tabs are category Cc, deleted with the rest of the invisibles —
    // exactly as names do it — and any surviving space run collapses to one.
    expect(sanitiseChatText('one\n\ttwo   three')).toBe('onetwo three');
    // NFC before inspection, so a decomposed é is one code point when counted.
    expect(sanitiseChatText('café')).toBe('café');
  });

  it('rejects empty, non-string and over-length input rather than truncating', () => {
    expect(sanitiseChatText('')).toBeNull();
    expect(sanitiseChatText('​​')).toBeNull();
    expect(sanitiseChatText(42)).toBeNull();
    expect(sanitiseChatText('x'.repeat(NET_MAX_CHAT_LENGTH))).toHaveLength(NET_MAX_CHAT_LENGTH);
    // 300 code points — the spec's own over-length case. Rejected, not cut mid-sentence.
    expect(sanitiseChatText('x'.repeat(300))).toBeNull();
    // Counted in code points, not UTF-16 units: 200 emoji are 400 units and still legal.
    expect(sanitiseChatText('🦀'.repeat(200))).toBe('🦀'.repeat(200));
  });
});

describe('chat event guards', () => {
  it('accepts a chat line and refuses the shapeless', () => {
    expect(isChatEvent({ kind: 'chat', text: 'hi' })).toBe(true);
    expect(isChatEvent({ kind: 'chat', text: '' })).toBe(false);
    expect(isChatEvent({ kind: 'chat' })).toBe(false);
    expect(isChatEvent({ kind: 'swing', text: 'hi' })).toBe(false);
    expect(isChatEvent(null)).toBe(false);
  });

  it('recognises the targeted refusal', () => {
    expect(isChatRefusedEvent({ kind: 'chat_refused' })).toBe(true);
    expect(isChatRefusedEvent({ kind: 'chat' })).toBe(false);
  });
});

describe('a line for one player', () => {
  const line = { kind: 'direct', to: 1, name: 'Bo', text: 'hi' };

  it('says who it is for, by number and by name', () => {
    expect(isDirectEvent(line)).toBe(true);
    for (const wrong of [
      { ...line, to: undefined },
      { ...line, to: -1 },
      { ...line, to: 1.5 },
      { ...line, to: 0x1_0000 },
      { ...line, to: '1' },
      { ...line, name: '' },
      { ...line, name: undefined },
      { ...line, text: '' },
      { ...line, kind: 'chat' },
      null,
    ]) {
      expect(isDirectEvent(wrong)).toBe(false);
    }
  });

  it('is not a line of the chat, which everybody gets', () => {
    expect(isChatEvent(line)).toBe(false);
    expect(isDirectLostEvent({ kind: 'direct_lost' })).toBe(true);
    expect(isDirectLostEvent(line)).toBe(false);
  });
});

it('keeps the chat sub-limit under the event sub-limit', () => {
  // 3 per 5 s must fit inside 10 per 1 s, or the targeted "slow down" could never fire.
  expect(NET_CHAT_RATE_LIMIT / (NET_CHAT_RATE_WINDOW_MS / 1000)).toBeLessThan(
    NET_EVENT_RATE_LIMIT_PER_S,
  );
});

it('keeps the event sub-limit under the message rate limit', () => {
  // The whole point of the sub-limit is that events cannot starve snapshots: 10 events
  // plus 15 snapshots a second fits well inside the relay's 60/s cap.
  expect(NET_EVENT_RATE_LIMIT_PER_S).toBeLessThan(60 - 15);
});
