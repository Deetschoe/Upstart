/**
 * Multiplayer, joined to the game in the one module allowed to know about both halves.
 *
 * `packages/net` owns the socket, the codec and the interpolation buffer; `packages/engine`
 * owns the avatars. Neither imports the other's entry point, so the wiring — a name, a
 * socket, a frame loop and some DOM — lives here beside the editor wiring and for the same
 * reason.
 *
 * ## Three decisions worth stating
 *
 * - **The socket never blocks the world.** The connection is opened after the runtime is
 *   already rendering, and every failure path ends in a line of text in the corner. A relay
 *   that is down, refusing the schema or refusing the name leaves a single-player game
 *   running, which is the only acceptable outcome for a presence feature. The reconnect
 *   policy itself — which close codes retry, at what backoff — lives in
 *   `relay-connection.ts`, where a headless test can reach it.
 * - **Name tags are DOM, not sprites.** A `Sprite` with a canvas texture is a texture, a
 *   material and a draw call per player against budgets of 20 and 150; a `<div>` is none of
 *   those, and the browser already renders text better than a 256-pixel canvas will. The
 *   text is written with `textContent`, which is what makes a name like
 *   `<img src=x onerror=alert(1)>` render as those characters instead of running. No HTML
 *   sink — no markup-parsing property or `insertAdjacentHTML` — appears anywhere on this
 *   path, and `grep -rn` for one over `src/` is expected to stay empty.
 * - **The relay's roster is the only source of names.** {@link RemotePlayers.names} is fed
 *   from it, so a tag can only ever print a string the relay sanitised.
 *
 * ## One buffer, one clock
 *
 * Remote snapshots flow `RelayClient.onSnapshot` → `runtime.remotePlayers.push`, wire
 * velocity and state intact, and are interpolated exactly once — by the engine's buffer,
 * on the relay clock the snapshots carry. The runtime drives `remotePlayers.update` with
 * `Date.now()`, which is that clock to within client/relay skew; against a same-origin
 * relay that skew is well inside the 100 ms interpolation window, so the pushed snapshots
 * are deliberately *not* corrected by `client.clockOffsetMs`. If a remote deploy ever
 * shows visible stutter here, the fix is to add that offset to each pushed snapshot's
 * `serverTimeMs` — never a second interpolation buffer in this file.
 */

import { createMediaPanel, createVoiceChat, icon } from '@upstart/engine';
import type { PlayerIdentity, Runtime, VoiceChat } from '@upstart/engine';
import type { RelayClient } from '@upstart/net';
import {
  PVP_MAX_HP,
  SELF_DAMAGE_MAX_HP,
  isChatEvent,
  isChatRefusedEvent,
  isDamageEvent,
  isDeathEvent,
  isHitRefusedEvent,
  isRespawnEvent,
  isSwingEvent,
  spawnPointFor,
} from '@upstart/shared';
import type {
  ChatEvent,
  GameModeEvent,
  GameModeEventMode,
  HitEvent,
  PlayerId,
  RosterEntry,
  SelfDamageEvent,
  SwingEvent,
} from '@upstart/shared';

import { healthBarColour, healthBarFill, healthBarVisible, killFeedLine } from './combat-ui.js';
import { openRelayConnection } from './relay-connection.js';
import { wireVehicleSync } from './vehicle-sync.js';
import { wireWorldSync } from './world-sync.js';

/** Where a name tag hangs relative to the avatar's origin, in metres — head height. */
const HEAD_HEIGHT_M = 1.9;

/** Incoming voice level past this shows the speaking indicator on the tag. */
const SPEAKING_THRESHOLD = 0.12;

const NO_SPEAKING_LEVELS: ReadonlyMap<PlayerId, number> = new Map();

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = style;
  return node;
}

/**
 * The relay's address.
 *
 * Same origin by default, because Step 12 serves the client, the bake and `/ws` from one
 * Node process — which is what makes TLS, CORS and the WebSocket upgrade someone else's
 * problem. `VITE_RELAY_URL` is the escape hatch for `pnpm dev` on :5173 against a relay on
 * :3001.
 */
function relayUrl(): string {
  const configured: unknown = import.meta.env['VITE_RELAY_URL'];
  if (typeof configured === 'string' && configured.length > 0) return configured;
  return `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`;
}

export interface Multiplayer {
  dispose(): void;
}

/** How the notice line is meant to read: a quiet status, or a problem being handled. */
type NoticeTone = 'info' | 'error';

/** One clickable affordance on the notice line — "Try now" on the full-instance
 * countdown, "Rejoin" (a reload) on the AFK close. */
interface NoticeAction {
  readonly label: string;
  readonly run: () => void;
}

/** One name tag: the positioned root, the name line, and the health bar under it. */
interface RemoteTag {
  readonly root: HTMLDivElement;
  readonly name: HTMLDivElement;
  /** Shown while they are being heard. */
  readonly speaking: HTMLElement;
  readonly bar: HTMLDivElement;
  readonly fill: HTMLDivElement;
}

/** The corner UI: a roster, the name tags with their health bars, and one line for when
 * the relay is not there. */
function createNetUi(runtime: Runtime): {
  setRoster(players: readonly RosterEntry[], self: PlayerId): void;
  notice(text: string, tone?: NoticeTone, action?: NoticeAction): void;
  updateTags(speakingLevels?: ReadonlyMap<PlayerId, number>): void;
  /** A damage or death fact: the server's number, and this player just saw combat. */
  combatHealth(playerId: PlayerId, hp: number): void;
  /** A catch-up or respawn: the number without the 5 s "just fought" flash. */
  combatSeed(playerId: PlayerId, hp: number): void;
  /** The attacker's half of the flash — dealing damage shows your bar too. */
  combatActivity(playerId: PlayerId): void;
  /** Ids are reused; the next owner of this id must not inherit a stale bar. */
  forgetCombat(playerId: PlayerId): void;
  resetCombat(): void;
  dispose(): void;
} {
  const root = element(
    'div',
    [
      'position:fixed',
      'inset:0',
      'z-index:10',
      'pointer-events:none',
      "font:500 13px/1.4 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif",
      'color:#e8edf7',
      'text-shadow:0 1px 2px rgba(0,0,0,0.75)',
    ].join(';'),
  );

  const rosterPanel = element(
    'div',
    [
      'position:absolute',
      'top:12px',
      'right:12px',
      'padding:8px 10px',
      'border-radius:6px',
      'background:rgba(15,20,32,0.55)',
      'display:none',
      'min-width:120px',
    ].join(';'),
  );

  const noticeLine = element(
    'div',
    [
      'position:absolute',
      'left:12px',
      'top:12px',
      'padding:6px 8px',
      'border-radius:6px',
      'background:rgba(15,20,32,0.55)',
      'opacity:0.7',
      'display:none',
    ].join(';'),
  );

  root.append(rosterPanel, noticeLine);
  document.body.append(root);

  const tags = new Map<PlayerId, RemoteTag>();
  /** Server HP and last combat moment per player, off `damage`/`death`/`respawn` facts
   * and the join catch-up. No entry means never fought and never reported: no bar. */
  const combat = new Map<PlayerId, { hp: number; lastCombatAtMs: number }>();
  // One `Vector3`, borrowed from the camera so this file needs no `three` import, reused
  // every frame for every tag. Projection is destructive to it and nothing reads it after.
  const projected = runtime.camera.position.clone();

  function tagFor(playerId: PlayerId, name: string): RemoteTag {
    const existing = tags.get(playerId);
    if (existing !== undefined) {
      // `textContent`, never a markup-parsing sink: the name is attacker-controlled text
      // that the relay bounded but deliberately did not escape.
      if (existing.name.textContent !== name) {
        existing.name.textContent = name;
        existing.root.setAttribute('data-remote-name', name);
      }
      return existing;
    }
    const tagRoot = element(
      'div',
      [
        'position:absolute',
        'left:0',
        'top:0',
        'white-space:nowrap',
        'padding:2px 6px',
        'border-radius:4px',
        'background:rgba(15,20,32,0.5)',
        'text-align:center',
      ].join(';'),
    );
    const nameLine = element('div', 'white-space:nowrap');
    nameLine.textContent = name;
    // The health bar: styled elements only, no markup strings — a 40 × 4 px track with a
    // width-percentage fill. DOM for the same reason the name is: a sprite bar is a
    // material and a draw call per player against budgets of 20 and 150; a div is neither.
    const bar = element(
      'div',
      [
        'width:40px',
        'height:4px',
        'margin:2px auto 0',
        'border-radius:2px',
        'background:rgba(15,20,32,0.8)',
        'display:none',
        'overflow:hidden',
      ].join(';'),
    );
    const fill = element('div', ['height:100%', 'width:100%', 'background:#5ec27a'].join(';'));
    bar.append(fill);
    const speaking = icon('talk', 16);
    speaking.style.display = 'none';
    tagRoot.append(speaking, nameLine, bar);
    tagRoot.setAttribute('data-remote-name', name);
    root.append(tagRoot);
    const tag: RemoteTag = { root: tagRoot, name: nameLine, speaking, bar, fill };
    tags.set(playerId, tag);
    return tag;
  }

  function combatEntry(playerId: PlayerId): { hp: number; lastCombatAtMs: number } {
    const existing = combat.get(playerId);
    if (existing !== undefined) return existing;
    const fresh = { hp: PVP_MAX_HP, lastCombatAtMs: Number.NEGATIVE_INFINITY };
    combat.set(playerId, fresh);
    return fresh;
  }

  return {
    setRoster(players: readonly RosterEntry[], self: PlayerId): void {
      rosterPanel.replaceChildren();
      rosterPanel.style.display = players.length === 0 ? 'none' : 'block';
      for (const player of players) {
        const row = element('div', 'white-space:nowrap');
        row.textContent = player.playerId === self ? `${player.name} (you)` : player.name;
        rosterPanel.append(row);
      }
    },

    notice(text: string, tone: NoticeTone = 'info', action?: NoticeAction): void {
      // Empty clears it: reconnecting successfully must take the warning down, not leave a
      // stale "disconnected" over a working session. The error tone is visually distinct
      // from the quiet "Playing solo" case — a disconnect is a problem being handled, and
      // it should not read like a shrug. The text is a text node, never markup: the relay's
      // error prose is trusted, but the rule is the rule.
      noticeLine.replaceChildren();
      noticeLine.style.display = text === '' ? 'none' : 'block';
      noticeLine.style.opacity = tone === 'error' ? '1' : '0.7';
      noticeLine.style.background =
        tone === 'error' ? 'rgba(122,32,32,0.75)' : 'rgba(15,20,32,0.55)';
      if (text === '') return;
      noticeLine.append(document.createTextNode(text));
      if (action !== undefined) {
        // `pointer-events:auto` re-enables the click the overlay root turned off for
        // everything else; the rest of the UI stays click-through.
        const button = element(
          'button',
          [
            'margin-left:8px',
            'padding:2px 8px',
            'border:1px solid rgba(232,237,247,0.4)',
            'border-radius:4px',
            'background:rgba(232,237,247,0.12)',
            'color:inherit',
            'font:inherit',
            'cursor:pointer',
            'pointer-events:auto',
          ].join(';'),
        );
        button.type = 'button';
        button.textContent = action.label;
        button.addEventListener('click', action.run);
        noticeLine.append(button);
      }
    },

    updateTags(speakingLevels: ReadonlyMap<PlayerId, number> = NO_SPEAKING_LEVELS): void {
      const positions = runtime.remotePlayers.positions();
      const names = runtime.remotePlayers.names();
      for (const [playerId, tag] of tags) {
        if (!positions.has(playerId)) {
          tag.root.remove();
          tags.delete(playerId);
        }
      }
      if (positions.size === 0) return;

      const nowMs = Date.now();
      const canvas = runtime.renderer.domElement;
      const rect = canvas.getBoundingClientRect();
      for (const [playerId, position] of positions) {
        const tag = tagFor(playerId, names.get(playerId) ?? '');
        // The level comes from an analyser on the *incoming* peer stream, so it can only
        // light for audio actually being heard.
        const isSpeaking = (speakingLevels.get(playerId) ?? 0) > SPEAKING_THRESHOLD;
        tag.speaking.style.display = isSpeaking ? 'block' : 'none';
        projected.set(position.x, position.y + HEAD_HEIGHT_M, position.z).project(runtime.camera);
        // `z > 1` is behind the near plane, where the perspective divide has already flipped
        // x and y — drawing it would put a name on the opposite side of the screen.
        const offScreen =
          projected.z > 1 ||
          projected.x < -1 ||
          projected.x > 1 ||
          projected.y < -1 ||
          projected.y > 1;
        if (offScreen) {
          tag.root.style.display = 'none';
          continue;
        }
        tag.root.style.display = 'block';
        // The bar earns its pixels only while hurt or freshly fought — see `combat-ui.ts`.
        // Players tracked in `combat` but not drawn cost nothing here: no tag, no lookup.
        const state = combat.get(playerId);
        const showBar =
          state !== undefined && healthBarVisible(state.hp, state.lastCombatAtMs, nowMs);
        tag.bar.style.display = showBar ? 'block' : 'none';
        if (showBar && state !== undefined) {
          tag.fill.style.width = `${String(healthBarFill(state.hp) * 100)}%`;
          tag.fill.style.background = healthBarColour(state.hp);
        }
        const x = rect.left + (projected.x * 0.5 + 0.5) * rect.width;
        const y = rect.top + (0.5 - projected.y * 0.5) * rect.height;
        // Translate to the point first, then back off by half the tag's own width and all
        // of its height, so the label sits centred just above the head at any text length.
        tag.root.style.transform = `translate(${String(Math.round(x))}px, ${String(Math.round(y))}px) translate(-50%, -100%)`;
      }
    },

    combatHealth(playerId: PlayerId, hp: number): void {
      const entry = combatEntry(playerId);
      entry.hp = hp;
      entry.lastCombatAtMs = Date.now();
    },

    combatSeed(playerId: PlayerId, hp: number): void {
      combatEntry(playerId).hp = hp;
    },

    combatActivity(playerId: PlayerId): void {
      combatEntry(playerId).lastCombatAtMs = Date.now();
    },

    forgetCombat(playerId: PlayerId): void {
      combat.delete(playerId);
    },

    resetCombat(): void {
      combat.clear();
    },

    dispose(): void {
      tags.clear();
      root.remove();
    },
  };
}

/**
 * Join the relay and keep the world and the socket in step, for as long as both last.
 *
 * Returns immediately: the connection is in flight and the game is already playable.
 * A dropped connection heals itself — `relay-connection.ts` owns the backoff and the
 * never-retry list — and every wiring below is re-done fresh on each successful (re)join,
 * because the relay reuses player ids and nothing from a dead session may leak into the
 * next one.
 */
export function startMultiplayer(runtime: Runtime, identity: PlayerIdentity): Multiplayer {
  const { name, appearance } = identity;
  const ui = createNetUi(runtime);
  let detachFrame: (() => void) | null = null;
  let detachSwing: (() => void) | null = null;
  let detachHit: (() => void) | null = null;
  let detachSelfDamage: (() => void) | null = null;
  /** The live client, for the F3 ping row. `null` reads as `—`. */
  let activeClient: RelayClient | null = null;
  runtime.setPingSource(() => activeClient?.rttMs ?? null);

  // --- voice ---------------------------------------------------------------
  // The consent panel owns the microphone; this wiring owns one VoiceChat per relay
  // session, rebuilt on every (re)join because the playerId may differ between sessions
  // and the mesh's glare tiebreak hangs off it.
  const panel = createMediaPanel(runtime.renderer.domElement.parentElement ?? document.body);
  let voice: VoiceChat | null = null;
  let micStream: MediaStream | null = null;
  let transmitWanted = false;

  function stunUrl(): string | null {
    const configured: unknown = import.meta.env['VITE_STUN_URL'];
    return typeof configured === 'string' && configured.length > 0 ? configured : null;
  }

  function rebuildVoice(): void {
    voice?.dispose();
    voice = null;
    const connected = activeClient;
    if (micStream === null || connected === null) return;
    const stun = stunUrl();
    voice = createVoiceChat({
      localPlayerId: connected.playerId,
      camera: runtime.camera,
      stream: micStream,
      sendSignal: (type, to, payload) => connected.sendVoiceSignal(type, to, payload),
      avatarRoot: (playerId) => runtime.remotePlayers.avatarRoot(playerId),
      ...(stun === null ? {} : { stunUrl: stun }),
    });
    voice.setTransmitting(transmitWanted);
  }

  panel.onMicrophone((stream) => {
    micStream = stream;
    rebuildVoice();
  });
  panel.onTransmit((on) => {
    transmitWanted = on;
    voice?.setTransmitting(on);
  });

  /** Drive the proximity mesh from the same interpolated positions the renderer uses. */
  const pumpVoice = (connected: RelayClient, nowMs: number): void => {
    if (voice === null) return;
    const self = runtime.localSnapshot();
    if (self === null) return;
    voice.update(
      self.position,
      connected.sample(nowMs).map((remote) => ({
        playerId: remote.playerId,
        position: remote.position,
      })),
    );
  };
  /**
   * Whether the character has been moved to its spawn-ring slot. Once, on the session's
   * first successful join: a reconnect mid-game must never yank the player back to
   * spawn, and offline players stay at the default spawn, unchanged.
   */
  let spawnSpread = false;

  const sendLocal = (connected: RelayClient, nowMs: number): void => {
    // The engine answers "where is the player and what are they doing" through one
    // accessor: position, rotation, the controller's real velocity and the mode's state,
    // already in the wire's shape. Null until the character has loaded.
    const snapshot = runtime.localSnapshot();
    if (snapshot === null) return;
    connected.maybeSend(snapshot, nowMs);
  };

  const connection = openRelayConnection({
    url: relayUrl(),
    name,
    ...(appearance === undefined ? {} : { appearance }),

    onClient(connected: RelayClient): void {
      ui.notice('');
      ui.setRoster(connected.roster, connected.playerId);
      activeClient = connected;
      rebuildVoice();
      connected.onVoiceSignal((message) => {
        voice?.handleSignal(message);
      });
      // Trash bags, drops and pickups become shared facts the moment the socket is up —
      // and so do cars: seats arbitrated by the relay, transforms by their drivers.
      wireWorldSync(runtime, connected);
      wireVehicleSync(runtime, connected);

      // Spawn spreading: the ack delivered our playerId, so the shared ring slot is now
      // known — the same `spawnPointFor` the server's respawns use, so client and server
      // agree with zero wire bytes. The move rides the `/tp`-style respawn teleport
      // (ground-probed), before the first snapshot is sent, and only on the session's
      // first join — see `spawnSpread`.
      if (!spawnSpread) {
        spawnSpread = true;
        const slot = spawnPointFor(connected.playerId);
        runtime.applyNetRespawn(runtime.spawnPoint.x + slot.x, runtime.spawnPoint.z + slot.z);
      }

      // Plain chat travels: say lines go out as `chat` events and print on the relay's
      // echo — sender included — so everyone sees every line in the instance's one order.
      // Cleared on every drop; offline chat falls back to the local echo it always had.
      runtime.setChatDelivery((text) => {
        const line: ChatEvent = { kind: 'chat', text };
        connected.sendEvent(line);
        return true;
      });

      /**
       * The join/leave toasts, from roster diffs — the chat log is the toast surface.
       * `null` until the first roster lands: that one describes the room being walked
       * into (and the walker), which is not news. A reconnect tears these listeners down
       * with the dead client and re-seeds here, so a healed relay never announces the
       * whole room as arrivals.
       */
      let previousRoster: Map<PlayerId, string> | null =
        connected.roster.length > 0
          ? new Map(connected.roster.map((entry) => [entry.playerId, entry.name]))
          : null;
      connected.onRoster((players) => {
        runtime.remotePlayers.setRoster(players);
        ui.setRoster(players, connected.playerId);
        const next = new Map(players.map((entry) => [entry.playerId, entry.name]));
        if (previousRoster === null) {
          previousRoster = next;
          return;
        }
        for (const [playerId, playerName] of next) {
          if (playerId !== connected.playerId && !previousRoster.has(playerId)) {
            runtime.announce(`${playerName} joined`);
          }
        }
        for (const [playerId, playerName] of previousRoster) {
          if (playerId !== connected.playerId && !next.has(playerId)) {
            runtime.announce(`${playerName} left`);
          }
        }
        previousRoster = next;
      });
      connected.onLeave((playerId) => {
        runtime.remotePlayers.remove(playerId);
        // Ids are reused; the next occupant must not inherit a stale bar.
        ui.forgetCombat(playerId);
      });

      // The combat catch-up: everyone's server HP at join, so a late joiner never renders
      // a confident full bar over a player at ten. Replayed by the client if we subscribe
      // after it arrived, exactly like the world catch-up.
      ui.resetCombat();
      connected.onCombat((message) => {
        ui.resetCombat();
        for (const player of message.players) {
          if (player.playerId !== connected.playerId) ui.combatSeed(player.playerId, player.hp);
        }
      });

      // The wire's snapshots go straight into the engine's buffer — velocity and state
      // intact, relay-clock timestamps intact — and are interpolated exactly once, there.
      // See the module docblock for why `clockOffsetMs` is not applied.
      connected.onSnapshot((snapshot) => {
        runtime.remotePlayers.push(snapshot);
      });

      // Swings ride the event channel — a punch is a discrete fact the snapshot cannot
      // reconstruct. Our own swing echo is skipped: the local animator already played it
      // when the combat machine started it, and replaying it on the echo would restart
      // the wind-up ~100 ms in. Combat *facts* are the opposite: server-authored, applied
      // when they arrive, whoever they name — the server's number is the number.
      connected.onEvent((envelope) => {
        const { event } = envelope;
        if (isChatEvent(event)) {
          // `name: text`, both halves server-bounded, printed with `textContent` like
          // every chat line — the name resolved from the relay's roster by the stamped
          // senderId, never from anything the payload could claim.
          const names = new Map(connected.roster.map((entry) => [entry.playerId, entry.name]));
          runtime.announce(`${names.get(envelope.senderId) ?? 'Someone'}: ${event.text}`, 'say');
          return;
        }
        if (isChatRefusedEvent(event)) {
          // Sent to us alone: our line was dropped by the chat rate limit. Chat is the
          // one place silence reads as a bug, so the drop is said out loud.
          runtime.announce('Slow down — three messages every five seconds is the cap.', 'error');
          return;
        }
        if (isSwingEvent(event)) {
          if (envelope.senderId !== connected.playerId) {
            runtime.remotePlayers.playSwing(envelope.senderId, event.clip);
          }
          return;
        }
        if (isDamageEvent(event)) {
          ui.combatHealth(event.targetId, event.hp);
          ui.combatActivity(event.attackerId);
          if (event.targetId === connected.playerId) {
            // Reconcile to the server's hp. The echo of self-reported damage carries no
            // new reaction — the body already felt that one once, locally.
            runtime.applyNetDamage(event.hp, event.attackerId !== connected.playerId);
          } else if (event.attackerId !== event.targetId) {
            // A remote player's self-damage (their drunk drain) played no reaction on
            // their own screen either; only a real hit staggers the avatar.
            runtime.remotePlayers.playReaction(event.targetId, 'ribHit');
          }
          return;
        }
        if (isDeathEvent(event)) {
          ui.combatHealth(event.targetId, 0);
          if (event.targetId === connected.playerId) {
            runtime.applyNetDeath();
          } else {
            runtime.remotePlayers.playReaction(event.targetId, 'death');
          }
          // The kill feed: one chat line, names from the relay-sanitised roster only,
          // printed via `textContent` — attributed even when the attacker is undrawn.
          const names = new Map(connected.roster.map((entry) => [entry.playerId, entry.name]));
          runtime.announce(
            killFeedLine(
              names.get(event.attackerId) ?? 'Someone',
              names.get(event.targetId) ?? 'Someone',
              event.attackerId === event.targetId,
            ),
          );
          return;
        }
        if (isRespawnEvent(event)) {
          ui.combatSeed(event.playerId, PVP_MAX_HP);
          if (event.playerId === connected.playerId) {
            runtime.applyNetRespawn(event.x, event.z);
          } else {
            runtime.remotePlayers.respawnAt(event.playerId, event.x, event.z);
          }
          return;
        }
        if (isHitRefusedEvent(event)) {
          // Sent to us alone, once per target, when a punch met a creative player.
          runtime.announce("They're in creative.");
        }
      });
      detachSwing?.();
      detachSwing = runtime.onSwing((clip) => {
        const event: SwingEvent = { kind: 'swing', clip };
        connected.sendEvent(event);
      });
      // The hit claim: a contact frame landed on a remote player. The engine changed
      // nothing locally; the damage comes back as the server's fact, or not at all.
      detachHit?.();
      detachHit = runtime.onPlayerHit((targetId) => {
        const event: HitEvent = { kind: 'hit', targetId };
        connected.sendEvent(event);
      });

      // Self-damage the server cannot see, batched: the drunk drain arrives in per-frame
      // fractions, and an event per frame would starve the 10/s budget. Whole HP at a
      // time is invisible on a 100-point bar and costs at most one event a second in
      // practice. Seeded with any deficit taken before this connection existed, so the
      // scoreboard and the HUD start on one number.
      let pendingSelfDamage = Math.max(0, PVP_MAX_HP - runtime.health);
      detachSelfDamage?.();
      detachSelfDamage = runtime.onSelfDamage((amount) => {
        pendingSelfDamage += amount;
      });
      // The reported mode: sent on join and re-sent whenever `/gamemode` moves it — one
      // enum compare per frame, no new engine surface.
      let sentMode: GameModeEventMode | null = null;

      detachFrame = runtime.onFrame(() => {
        const frameNowMs = performance.now();
        sendLocal(connected, frameNowMs);
        pumpVoice(connected, frameNowMs);
        const mode = runtime.gameMode;
        if (mode !== sentMode) {
          sentMode = mode;
          const event: GameModeEvent = { kind: 'gamemode', mode };
          connected.sendEvent(event);
        }
        if (pendingSelfDamage >= 1) {
          const amount = Math.min(pendingSelfDamage, SELF_DAMAGE_MAX_HP);
          pendingSelfDamage -= amount;
          const event: SelfDamageEvent = { kind: 'self_damage', amount };
          connected.sendEvent(event);
        }
        ui.updateTags(voice?.levels());
      });
    },

    onDown(text: string, retrying: boolean, code: number | null): void {
      // Everyone despawns now rather than freezing mid-street: the engine fades each
      // avatar out on its starved buffer instead of pinning a ghost of a dead session.
      detachFrame?.();
      detachFrame = null;
      detachSwing?.();
      detachSwing = null;
      detachHit?.();
      detachHit = null;
      detachSelfDamage?.();
      detachSelfDamage = null;
      ui.resetCombat();
      activeClient = null;
      voice?.dispose();
      voice = null;
      // Chat drops back to the local echo; a message typed mid-outage is not lost, it is
      // just talking to yourself again, exactly as offline always was.
      runtime.setChatDelivery(null);
      // Back to the offline car; a passenger steps out rather than riding a dead stream.
      runtime.vehicles.detach();
      runtime.remotePlayers.setRoster([]);
      if (retrying) {
        // "Try now" collapses the countdown — the affordance the full-instance banner
        // exists for, and harmless on any other retryable wait.
        ui.notice(text, 'error', { label: 'Try now', run: () => connection.retryNow() });
      } else if (code === 4008) {
        // The AFK close never auto-retries — reconnecting an absent player defeats the
        // timeout — so the rejoin is a button, and the button is a reload.
        ui.notice(`Playing solo — ${text}`, 'info', {
          label: 'Rejoin',
          run: () => location.reload(),
        });
      } else {
        ui.notice(`Playing solo — ${text}`, 'info');
      }
    },
  });

  return {
    dispose(): void {
      connection.dispose();
      voice?.dispose();
      panel.dispose();
      detachFrame?.();
      detachSwing?.();
      detachHit?.();
      detachSelfDamage?.();
      runtime.setChatDelivery(null);
      runtime.setPingSource(null);
      ui.dispose();
    },
  };
}
