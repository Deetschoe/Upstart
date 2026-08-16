import { describe, expect, it } from 'vitest';
import {
  isClientEventMessage,
  isGameEvent,
  isGameEventEnvelope,
  isSwingEvent,
  NET_EVENT_RATE_LIMIT_PER_S,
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

it('keeps the event sub-limit under the message rate limit', () => {
  // The whole point of the sub-limit is that events cannot starve snapshots: 10 events
  // plus 15 snapshots a second fits well inside the relay's 60/s cap.
  expect(NET_EVENT_RATE_LIMIT_PER_S).toBeLessThan(60 - 15);
});
