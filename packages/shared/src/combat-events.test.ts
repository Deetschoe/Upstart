import { describe, expect, it } from 'vitest';

import {
  PVP_MAX_HP,
  SELF_DAMAGE_MAX_HP,
  isCombatMessage,
  isDamageEvent,
  isDeathEvent,
  isGameModeEvent,
  isHitEvent,
  isHitRefusedEvent,
  isRespawnEvent,
  isSelfDamageEvent,
  spawnPointFor,
} from './combat-events.js';
import { NET_INSTANCE_CAP } from './net.js';

describe('combat event guards', () => {
  it('accepts a hit claim and rejects a malformed one', () => {
    expect(isHitEvent({ kind: 'hit', targetId: 3 })).toBe(true);
    expect(isHitEvent({ kind: 'hit', targetId: -1 })).toBe(false);
    expect(isHitEvent({ kind: 'hit', targetId: 0x1_0000 })).toBe(false);
    expect(isHitEvent({ kind: 'hit', targetId: 1.5 })).toBe(false);
    expect(isHitEvent({ kind: 'hit' })).toBe(false);
    expect(isHitEvent(null)).toBe(false);
  });

  it('caps self-damage at the per-event maximum and refuses non-damage', () => {
    expect(isSelfDamageEvent({ kind: 'self_damage', amount: 18 })).toBe(true);
    expect(isSelfDamageEvent({ kind: 'self_damage', amount: SELF_DAMAGE_MAX_HP })).toBe(true);
    expect(isSelfDamageEvent({ kind: 'self_damage', amount: SELF_DAMAGE_MAX_HP + 1 })).toBe(false);
    expect(isSelfDamageEvent({ kind: 'self_damage', amount: 0 })).toBe(false);
    expect(isSelfDamageEvent({ kind: 'self_damage', amount: -5 })).toBe(false);
    expect(isSelfDamageEvent({ kind: 'self_damage', amount: Number.NaN })).toBe(false);
  });

  it('accepts only the two known game modes', () => {
    expect(isGameModeEvent({ kind: 'gamemode', mode: 'survival' })).toBe(true);
    expect(isGameModeEvent({ kind: 'gamemode', mode: 'creative' })).toBe(true);
    expect(isGameModeEvent({ kind: 'gamemode', mode: 'spectator' })).toBe(false);
    expect(isGameModeEvent({ kind: 'gamemode' })).toBe(false);
  });

  it('bounds a damage fact to 0..max HP', () => {
    expect(isDamageEvent({ kind: 'damage', targetId: 1, attackerId: 2, hp: 90 })).toBe(true);
    expect(isDamageEvent({ kind: 'damage', targetId: 1, attackerId: 2, hp: 0 })).toBe(true);
    expect(isDamageEvent({ kind: 'damage', targetId: 1, attackerId: 2, hp: -1 })).toBe(false);
    expect(isDamageEvent({ kind: 'damage', targetId: 1, attackerId: 2, hp: PVP_MAX_HP + 1 })).toBe(
      false,
    );
    expect(isDamageEvent({ kind: 'damage', targetId: 1, hp: 50 })).toBe(false);
  });

  it('guards death, respawn and refusal facts', () => {
    expect(isDeathEvent({ kind: 'death', targetId: 1, attackerId: 2 })).toBe(true);
    expect(isDeathEvent({ kind: 'death', targetId: 1 })).toBe(false);
    expect(isRespawnEvent({ kind: 'respawn', playerId: 1, x: 3, y: 0, z: -4 })).toBe(true);
    expect(isRespawnEvent({ kind: 'respawn', playerId: 1, x: Number.NaN, y: 0, z: 0 })).toBe(false);
    expect(isHitRefusedEvent({ kind: 'hit_refused', targetId: 7 })).toBe(true);
    expect(isHitRefusedEvent({ kind: 'hit_refused' })).toBe(false);
  });

  it('guards the combat catch-up message', () => {
    expect(isCombatMessage({ type: 'combat', players: [] })).toBe(true);
    expect(isCombatMessage({ type: 'combat', players: [{ playerId: 2, hp: 40 }] })).toBe(true);
    expect(isCombatMessage({ type: 'combat', players: [{ playerId: 2 }] })).toBe(false);
    expect(isCombatMessage({ type: 'combat', players: [{ playerId: 2, hp: 101 }] })).toBe(false);
    expect(isCombatMessage({ type: 'world', players: [] })).toBe(false);
  });
});

describe('spawnPointFor', () => {
  it('gives every member of a full instance a distinct slot at least a metre apart', () => {
    const spots = Array.from({ length: NET_INSTANCE_CAP }, (...[, playerId]) =>
      spawnPointFor(playerId),
    );
    for (let a = 0; a < spots.length; a += 1) {
      for (let b = a + 1; b < spots.length; b += 1) {
        const first = spots[a];
        const second = spots[b];
        if (first === undefined || second === undefined) throw new Error('missing slot');
        expect(Math.hypot(first.x - second.x, first.z - second.z)).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('is deterministic and reuses slots beyond the cap, as ids are reused', () => {
    expect(spawnPointFor(3)).toEqual(spawnPointFor(3));
    expect(spawnPointFor(NET_INSTANCE_CAP + 3)).toEqual(spawnPointFor(3));
  });
});
