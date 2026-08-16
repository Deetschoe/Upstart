/**
 * PvP combat: hit claims, the server's health scoreboard, and death and respawn facts.
 *
 * The authority model (`goals/multiplayer-gameplay/README.md`) splits combat in two:
 * **hits are attacker-authoritative** — the attacker's client is the only machine that saw
 * the swing against interpolated targets, so it makes the claim — and **health is
 * server-tracked**, because it is the one number worth lying about. The relay bounds-checks
 * every claim (range, rate, liveness, game mode) and answers with facts of its own,
 * stamped {@link import('./world-events.js').WORLD_SENDER_ID} exactly as world facts are.
 *
 * Client → server intents: {@link HitEvent}, {@link SelfDamageEvent},
 * {@link GameModeEvent}. Server → client facts: {@link DamageEvent}, {@link DeathEvent},
 * {@link RespawnEvent}, {@link HitRefusedEvent}. One control message, {@link CombatMessage},
 * hands a late joiner every member's HP so nobody renders a stale full bar over a player
 * at ten.
 */

import { isFiniteNumber, isNonNegativeInteger, isOneOf, isRecord } from './internal/guards.js';
import { NET_INSTANCE_CAP } from './net.js';
import type { PlayerId } from './net.js';
import type { RingSpot } from './world-events.js';

/**
 * How far apart two players' last relayed snapshots may be for a hit to be believed, in
 * horizontal metres. `PUNCH_REACH_M` is 1.9; the slack covers two interpolation delays
 * plus a sprint's worth of drift. Generosity is deliberate: a false reject feels like
 * packet loss, and the bound only has to stop a claim that is physically absurd.
 */
export const PVP_RANGE_M = 6;

/**
 * HP one accepted punch costs. GAMEPLAY.md defines no player-vs-player damage, so this is
 * a new number sized against its own scale: ten jabs is roughly twelve committed seconds
 * to kill a still target, against the car's 18 HP per pass — brawls are decisive but
 * escapable.
 */
export const PVP_PUNCH_DAMAGE = 10;

/**
 * Minimum seconds between one attacker's accepted hits. Just under the 1.03 s jab — the
 * interval `createCombat` enforces between contacts — so an honest client never trips it
 * and a modified one cannot land faster than the animation allows.
 */
export const PVP_HIT_COOLDOWN_S = 0.9;

/** Seconds a dead player stays down before the server broadcasts their respawn. */
export const RESPAWN_DELAY_S = 5;

/**
 * Seconds after a respawn during which the validator drops every hit on the returner —
 * re-entry must not be a spawn-camp. Enforced server-side only; the attacker's silence is
 * deliberate.
 */
export const RESPAWN_GRACE_S = 3;

/** Every member joins, and respawns, at this. The same 100 the HUD bar draws. */
export const PVP_MAX_HP = 100;

/**
 * The most HP one `self_damage` event may report. A car hit is 18 and the drunk drain is
 * reported in ~1 HP batches, so 25 covers every honest report; anything larger is a client
 * inventing a massacre one event at a time — the relay's event sub-limit caps how fast.
 */
export const SELF_DAMAGE_MAX_HP = 25;

/**
 * Every event kind the combat arbiter owns. Consumed by the relay instead of blind-relayed
 * — including the server-to-client kinds, so a hostile client cannot forge a damage fact,
 * a death, or a respawn by sending one.
 */
export const COMBAT_EVENT_KINDS = Object.freeze([
  'hit',
  'self_damage',
  'gamemode',
  'damage',
  'death',
  'respawn',
  'hit_refused',
] as const);

/** The modes a client may report. Mirrors the engine's `GameMode`, restated here because
 * `@grandfun/shared` imports nothing. */
export const GAME_MODE_EVENT_MODES = Object.freeze(['survival', 'creative'] as const);
export type GameModeEventMode = (typeof GAME_MODE_EVENT_MODES)[number];

function isPlayerIdValue(value: unknown): value is PlayerId {
  return isNonNegativeInteger(value) && value <= 0xffff;
}

/** C → S. "My punch connected with this player", claims the sender. The server bounds-checks. */
export interface HitEvent {
  readonly kind: 'hit';
  readonly targetId: PlayerId;
}

export function isHitEvent(value: unknown): value is HitEvent {
  if (!isRecord(value)) return false;
  return value['kind'] === 'hit' && isPlayerIdValue(value['targetId']);
}

/**
 * C → S. Damage the sender's own mechanics dealt it — the drunk drain, a car hit — which
 * the server cannot see and must be told about, or the scoreboard drifts from the HUD.
 * The honest price of server-tracked health without server-side simulation: yes, a hostile
 * client can decline to report it; it can also decline to drink. Bounds, not anti-cheat.
 */
export interface SelfDamageEvent {
  readonly kind: 'self_damage';
  readonly amount: number;
}

export function isSelfDamageEvent(value: unknown): value is SelfDamageEvent {
  if (!isRecord(value)) return false;
  const amount = value['amount'];
  return (
    value['kind'] === 'self_damage' &&
    isFiniteNumber(amount) &&
    amount > 0 &&
    amount <= SELF_DAMAGE_MAX_HP
  );
}

/**
 * C → S. Sent on join and on every `/gamemode` switch. Client-reported on purpose: a lie
 * here makes a player unhittable *and* harmless, which is self-balancing and within the
 * doctrine.
 */
export interface GameModeEvent {
  readonly kind: 'gamemode';
  readonly mode: GameModeEventMode;
}

export function isGameModeEvent(value: unknown): value is GameModeEvent {
  if (!isRecord(value)) return false;
  return value['kind'] === 'gamemode' && isOneOf(value['mode'], GAME_MODE_EVENT_MODES);
}

/**
 * S → C. A validated hit (or an accepted self-damage report, where `attackerId` equals
 * `targetId`) landed. `hp` is the server's number after the damage — the one every client
 * reconciles to, so drift between local drains and server bookkeeping cannot accumulate.
 */
export interface DamageEvent {
  readonly kind: 'damage';
  readonly targetId: PlayerId;
  readonly attackerId: PlayerId;
  readonly hp: number;
}

export function isDamageEvent(value: unknown): value is DamageEvent {
  if (!isRecord(value)) return false;
  const hp = value['hp'];
  return (
    value['kind'] === 'damage' &&
    isPlayerIdValue(value['targetId']) &&
    isPlayerIdValue(value['attackerId']) &&
    isFiniteNumber(hp) &&
    hp >= 0 &&
    hp <= PVP_MAX_HP
  );
}

/** S → C. The target reached 0 HP. Exactly one per death; the kill credit is `attackerId`. */
export interface DeathEvent {
  readonly kind: 'death';
  readonly targetId: PlayerId;
  readonly attackerId: PlayerId;
}

export function isDeathEvent(value: unknown): value is DeathEvent {
  if (!isRecord(value)) return false;
  return (
    value['kind'] === 'death' &&
    isPlayerIdValue(value['targetId']) &&
    isPlayerIdValue(value['attackerId'])
  );
}

/**
 * S → C. The player is back, at a server-chosen spot, at full HP, under the grace window.
 * The one movement the server ever dictates — acceptable because a respawn is re-entry,
 * not movement, and the client teleporting itself on the event keeps the doctrine's
 * letter. `y` is advisory; the client's own ground probe wins, as it does for spawns.
 */
export interface RespawnEvent {
  readonly kind: 'respawn';
  readonly playerId: PlayerId;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function isRespawnEvent(value: unknown): value is RespawnEvent {
  if (!isRecord(value)) return false;
  return (
    value['kind'] === 'respawn' &&
    isPlayerIdValue(value['playerId']) &&
    isFiniteNumber(value['x']) &&
    isFiniteNumber(value['y']) &&
    isFiniteNumber(value['z'])
  );
}

/**
 * S → C, to the attacker only. A hit refused because the target is in creative. Policy,
 * not cheating, so unlike every other rejection it is surfaced — once per attacker-target
 * pair — as a chat line rather than silence.
 */
export interface HitRefusedEvent {
  readonly kind: 'hit_refused';
  readonly targetId: PlayerId;
}

export function isHitRefusedEvent(value: unknown): value is HitRefusedEvent {
  if (!isRecord(value)) return false;
  return value['kind'] === 'hit_refused' && isPlayerIdValue(value['targetId']);
}

/** One member's HP in the catch-up. */
export interface PlayerHpState {
  readonly playerId: PlayerId;
  readonly hp: number;
}

export function isPlayerHpState(value: unknown): value is PlayerHpState {
  if (!isRecord(value)) return false;
  const hp = value['hp'];
  return isPlayerIdValue(value['playerId']) && isFiniteNumber(hp) && hp >= 0 && hp <= PVP_MAX_HP;
}

/**
 * S → C control message: every member's HP, once, at join — the combat half of the `world`
 * catch-up, sent in the same synchronous block as the `ack` so nothing stale can follow
 * it on an ordered socket. Without it a late joiner defaults everyone to 100 and renders
 * a confident full bar over a player at ten.
 */
export interface CombatMessage {
  readonly type: 'combat';
  readonly players: readonly PlayerHpState[];
}

export function isCombatMessage(value: unknown): value is CombatMessage {
  if (!isRecord(value)) return false;
  return (
    value['type'] === 'combat' &&
    Array.isArray(value['players']) &&
    value['players'].every(isPlayerHpState)
  );
}

// ---------------------------------------------------------------------------
// Spawn spreading — shared so client and server agree without a message
// ---------------------------------------------------------------------------

/**
 * Radius of the spawn ring. The Part 06 plan says 3 m, but its own done-when demands the
 * 30 slots sit ≥ 1 m apart, and 30 chords on a 3 m ring are 0.63 m: the geometry loses to
 * the test. 5 m is the smallest round radius whose 30 chords clear a metre (2·5·sin(π/30)
 * ≈ 1.05 m).
 */
export const SPAWN_RING_RADIUS_M = 5;

/**
 * The per-player offset from the instance spawn: `NET_INSTANCE_CAP` evenly spaced slots on
 * a {@link SPAWN_RING_RADIUS_M} ring, indexed by `playerId`. Deterministic, so the
 * server's respawn events and the client's initial placement land on the same spot with
 * zero wire bytes; ids are reused, so slots are too, which is fine — you moved.
 */
export function spawnPointFor(playerId: PlayerId): RingSpot {
  const angle = ((playerId % NET_INSTANCE_CAP) / NET_INSTANCE_CAP) * Math.PI * 2;
  return {
    x: Math.sin(angle) * SPAWN_RING_RADIUS_M,
    z: Math.cos(angle) * SPAWN_RING_RADIUS_M,
  };
}
