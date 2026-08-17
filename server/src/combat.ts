/**
 * The combat arbiter: the relay's health scoreboard.
 *
 * Hits are attacker-authoritative — the attacker's client is the only machine that saw the
 * swing against the interpolated target it actually aimed at — so this module never judges
 * a hit, it *bounds* one: range against the two members' last relayed snapshots, rate
 * against the jab clip, and state (both alive, neither creative). The bounds do not stop a
 * modified client from punching perfectly; they stop it from killing the whole roster from
 * across the city in one tick. Health, death and respawn are the opposite — **server
 * owned** outright, because health is the one number worth lying about and no client may
 * refuse to die.
 *
 * Same shape as `world.ts` on purpose: facts ride the event channel through the relay's
 * envelope stamp, respawns ride the relay's existing tick via {@link CombatArbiter.sweep},
 * and an invalid claim is dropped silently — a cheater gets no oracle. The one deliberate
 * exception is the creative refusal, which is policy rather than cheating and is told to
 * the attacker once.
 */

import type {
  DamageEvent,
  DeathEvent,
  GameEvent,
  GameModeEventMode,
  HitRefusedEvent,
  PlayerId,
  RespawnEvent,
  CombatMessage,
} from '@grandfun/shared';
import {
  COMBAT_EVENT_KINDS,
  PVP_HIT_COOLDOWN_S,
  PVP_MAX_HP,
  PVP_PUNCH_DAMAGE,
  PVP_RANGE_M,
  RESPAWN_DELAY_S,
  RESPAWN_GRACE_S,
  TILE_SIZE_M,
  isGameModeEvent,
  isHitEvent,
  isSelfDamageEvent,
  spawnPointFor,
  tileOriginLocal,
} from '@grandfun/shared';

import { SPAWN_TILE_X, SPAWN_TILE_Z } from './world.js';

const COMBAT_KIND_SET: ReadonlySet<string> = new Set(COMBAT_EVENT_KINDS);

interface Fighter {
  hp: number;
  mode: GameModeEventMode;
  /** When this member's previous *accepted* hit landed. Rejected claims spend nothing. */
  lastHitAtMs: number;
  /** When the pending respawn fires, or `null` while alive. */
  respawnAtMs: number | null;
  /** Hits on this member are dropped until then — the respawn grace window. */
  invulnerableUntilMs: number;
  /** Targets already told "they're in creative", so the line prints once per pair. */
  refusalsSent: Set<PlayerId>;
}

export interface CombatArbiterDeps {
  /** Wraps the relay's envelope: stamps `WORLD_SENDER_ID`, assigns `seq`, broadcasts. */
  readonly broadcast: (event: GameEvent) => void;
  /** Same stamp, one socket — the creative refusal is the attacker's business only. */
  readonly sendTo: (playerId: PlayerId, event: GameEvent) => void;
  /** The member's last relayed snapshot position, or `null` before the first one. */
  readonly positionOf: (playerId: PlayerId) => { readonly x: number; readonly z: number } | null;
  /** Injectable for the tests. Defaults to `Date.now`. */
  readonly now?: () => number;
  /** Test overrides for the three combat clocks; production takes the shared constants. */
  readonly hitCooldownMs?: number;
  readonly respawnDelayMs?: number;
  readonly respawnGraceMs?: number;
}

export interface CombatArbiter {
  /**
   * Offer an inbound event to the arbiter. Returns `true` when the kind is combat-owned —
   * valid or not — so the relay never blind-forwards one: a client sending a forged
   * `damage`, `death` or `respawn` finds it consumed and dropped here.
   */
  handleEvent(senderId: PlayerId, event: GameEvent): boolean;
  /** Register a member at full HP and build their catch-up: everyone's current number. */
  onJoin(playerId: PlayerId): CombatMessage;
  /** Forget a member. A pending respawn dies with them — there is nobody to respawn. */
  onLeave(playerId: PlayerId): void;
  /** Fire due respawns. Runs on the relay's existing tick; no second timer. */
  sweep(): void;
}

export function createCombatArbiter(deps: CombatArbiterDeps): CombatArbiter {
  const now = deps.now ?? Date.now;
  const hitCooldownMs = deps.hitCooldownMs ?? PVP_HIT_COOLDOWN_S * 1000;
  const respawnDelayMs = deps.respawnDelayMs ?? RESPAWN_DELAY_S * 1000;
  const respawnGraceMs = deps.respawnGraceMs ?? RESPAWN_GRACE_S * 1000;
  const fighters = new Map<PlayerId, Fighter>();

  // The instance spawn: the centre of the seeded trash ring's tile, shared with world.ts.
  const spawnOrigin = tileOriginLocal({ x: SPAWN_TILE_X, z: SPAWN_TILE_Z });
  const spawnCentreX = spawnOrigin.x + TILE_SIZE_M / 2;
  const spawnCentreZ = spawnOrigin.z + TILE_SIZE_M / 2;

  const applyDamage = (target: Fighter, targetId: PlayerId, attackerId: PlayerId): void => {
    const damage: DamageEvent = { kind: 'damage', targetId, attackerId, hp: target.hp };
    deps.broadcast(damage);
    if (target.hp > 0) return;
    // Exactly one death per death: the hp>0 bound above drops every later claim, so two
    // attackers emptying one victim yield one fact and one kill credit — arrival order's.
    const death: DeathEvent = { kind: 'death', targetId, attackerId };
    deps.broadcast(death);
    target.respawnAtMs = now() + respawnDelayMs;
  };

  return {
    handleEvent(senderId, event): boolean {
      if (!COMBAT_KIND_SET.has(event.kind)) return false;
      const sender = fighters.get(senderId);
      if (sender === undefined) return true;

      if (isGameModeEvent(event)) {
        sender.mode = event.mode;
        return true;
      }

      if (isSelfDamageEvent(event)) {
        // The client reporting what its own mechanics did — drunk drain, a car hit — so
        // the scoreboard tracks the same 100 HP the HUD shows. The guard caps one event
        // at 25 HP and the relay's event sub-limit caps how many arrive; a client lying
        // *upward* only hurts itself, which is self-balancing. Creative reports nothing
        // its rules would have ignored.
        if (sender.hp <= 0 || sender.mode === 'creative') return true;
        sender.hp = Math.max(0, sender.hp - event.amount);
        applyDamage(sender, senderId, senderId);
        return true;
      }

      if (isHitEvent(event)) {
        const target = fighters.get(event.targetId);
        const atMs = now();
        // The bounds, in order. Each is a case in relay-combat.test.ts that fails when
        // the line is commented out — the removable-rule discipline.
        if (target === undefined) return true;
        if (sender.hp <= 0) return true;
        if (target.hp <= 0) return true;
        if (sender.mode === 'creative') return true;
        if (target.mode === 'creative') {
          // Policy, not cheating: told to the attacker once per pair, as a chat line.
          if (!sender.refusalsSent.has(event.targetId)) {
            sender.refusalsSent.add(event.targetId);
            const refusal: HitRefusedEvent = { kind: 'hit_refused', targetId: event.targetId };
            deps.sendTo(senderId, refusal);
          }
          return true;
        }
        // The grace window. Dropped silently on purpose — the attacker-side silence is
        // deliberate: re-entry must not be a spawn-camp, and the returner owes no receipt.
        if (atMs < target.invulnerableUntilMs) return true;
        if (atMs - sender.lastHitAtMs < hitCooldownMs) return true;
        const attackerAt = deps.positionOf(senderId);
        const targetAt = deps.positionOf(event.targetId);
        if (attackerAt === null || targetAt === null) return true;
        if (Math.hypot(attackerAt.x - targetAt.x, attackerAt.z - targetAt.z) > PVP_RANGE_M) {
          return true;
        }

        sender.lastHitAtMs = atMs;
        target.hp = Math.max(0, target.hp - PVP_PUNCH_DAMAGE);
        applyDamage(target, event.targetId, senderId);
        return true;
      }

      // A combat kind that failed its guard, or a client forging a server-to-client fact
      // (damage, death, respawn, hit_refused). Consumed, never relayed.
      return true;
    },

    onJoin(playerId): CombatMessage {
      fighters.set(playerId, {
        hp: PVP_MAX_HP,
        mode: 'survival',
        lastHitAtMs: Number.NEGATIVE_INFINITY,
        respawnAtMs: null,
        invulnerableUntilMs: Number.NEGATIVE_INFINITY,
        refusalsSent: new Set(),
      });
      return {
        type: 'combat',
        players: [...fighters.entries()].map(([id, fighter]) => ({ playerId: id, hp: fighter.hp })),
      };
    },

    onLeave(playerId): void {
      fighters.delete(playerId);
    },

    sweep(): void {
      const atMs = now();
      for (const [playerId, fighter] of fighters) {
        if (fighter.respawnAtMs === null || atMs < fighter.respawnAtMs) continue;
        fighter.respawnAtMs = null;
        fighter.hp = PVP_MAX_HP;
        fighter.invulnerableUntilMs = atMs + respawnGraceMs;
        // The instance spawn plus the shared per-player ring offset — the one movement the
        // server ever dictates, and it is re-entry, not movement. `y` 0 is advisory; the
        // client's own ground probe wins, exactly as world spawns do.
        const offset = spawnPointFor(playerId);
        const respawn: RespawnEvent = {
          kind: 'respawn',
          playerId,
          x: spawnCentreX + offset.x,
          y: 0,
          z: spawnCentreZ + offset.z,
        };
        deps.broadcast(respawn);
      }
    },
  };
}
