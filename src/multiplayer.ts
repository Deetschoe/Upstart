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
 * - **The socket never blocks the world.** `connectRelay` is started after the runtime is
 *   already rendering, and every failure path ends in a line of text in the corner. A relay
 *   that is down, refusing the schema or refusing the name leaves a single-player game
 *   running, which is the only acceptable outcome for a presence feature.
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
 * ## The two seams that are not clean, and why
 *
 * 1. `Runtime` exposes no local player transform. The character `Group` is a module-local
 *    in `runtime.ts`, so {@link findLocalPlayer} recovers it from the public scene graph.
 *    That is a workaround for a missing accessor, not a design — see the comment on the
 *    function.
 * 2. `RelayClient.sample()` returns *interpolated* transforms while `RemotePlayers.push()`
 *    wants *raw* snapshots, and the client exposes no hook onto the snapshots it decodes.
 *    So the sampled transform is re-wrapped as a snapshot and interpolated a second time by
 *    the engine's own buffer. See {@link pumpRemotes}.
 */

import {
  createMediaPanel,
  createVoiceChat,
  createIdleFace,
  smoothExpression,
} from '@grandfun/engine';
import type { FaceTracker, PlayerIdentity, Runtime, VoiceChat } from '@grandfun/engine';
import { connectRelay } from '@grandfun/net';
import type { RelayClient } from '@grandfun/net';
import { NET_SCHEMA_VERSION, NEUTRAL_EXPRESSION } from '@grandfun/shared';
import type { ExpressionValues, LocalVelocity, PlayerId, RosterEntry } from '@grandfun/shared';

/** Where a name tag hangs relative to the avatar's origin, in metres — head height. */
const HEAD_HEIGHT_M = 1.9;

/** An emotion channel past this drives the tag's emoji. Half-hearted feelings stay private. */
const EMOTION_BADGE_THRESHOLD = 0.5;

/** Incoming voice level past this shows the speaking indicator on the tag. */
const SPEAKING_THRESHOLD = 0.12;

/** The emoji a dominant emotion pins next to the name — the face the rig cannot make. */
const EMOTION_BADGES: readonly (readonly [keyof ExpressionValues, string])[] = [
  ['happy', '😊'],
  ['angry', '😠'],
  ['sad', '😢'],
  ['surprised', '😮'],
];

/** Anything in a scene graph. Spelled through `Runtime` because `src/` may not import three. */
type SceneObject = Runtime['scene']['children'][number];

const ZERO_VELOCITY: LocalVelocity = Object.freeze({ x: 0, y: 0, z: 0 });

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

/**
 * A build-time STUN override, so moving to a self-hosted `coturn` is a config change
 * (goal 03 Step 7). Null falls through to the engine's default public STUN server.
 */
function stunUrl(): string | null {
  const configured: unknown = import.meta.env['VITE_STUN_URL'];
  return typeof configured === 'string' && configured.length > 0 ? configured : null;
}

export interface Multiplayer {
  dispose(): void;
}

/**
 * The local character's `Group`, recovered from the scene graph.
 *
 * **This is a workaround.** `Runtime` publishes `scene`, `camera` and `remotePlayers` but
 * nothing that answers "where is the player" — `const player = new Group()` is a local in
 * `runtime.ts`. One `readonly player: Object3D` on the interface (or, better, a
 * `localSnapshot(): LocalPlayerSnapshot`) would delete this function, and `packages/engine`
 * is not this task's to edit.
 *
 * The local character is the only skinned mesh in the scene until a *remote* avatar loads,
 * which cannot happen before the first remote snapshot has been pushed — so this is called
 * once, off `runtime.ready`, and never again. `isSkinnedMesh` is three's own public brand
 * flag, read through `in` because `src/` may not import three to say `instanceof`.
 */
function findLocalPlayer(scene: Runtime['scene']): SceneObject | null {
  let found: SceneObject | null = null;
  scene.traverse((node) => {
    if (found !== null || !('isSkinnedMesh' in node)) return;
    let cursor: SceneObject = node;
    while (cursor.parent !== null && cursor.parent !== scene) {
      cursor = cursor.parent;
    }
    found = cursor;
  });
  return found;
}

/** The corner UI: a roster, the name tags, and one line for when the relay is not there. */
function createNetUi(runtime: Runtime): {
  setRoster(players: readonly RosterEntry[], self: PlayerId): void;
  notice(text: string): void;
  updateTags(
    expressions: ReadonlyMap<PlayerId, ExpressionValues>,
    speakingLevels: ReadonlyMap<PlayerId, number>,
  ): void;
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

  const tags = new Map<PlayerId, HTMLDivElement>();
  // One `Vector3`, borrowed from the camera so this file needs no `three` import, reused
  // every frame for every tag. Projection is destructive to it and nothing reads it after.
  const projected = runtime.camera.position.clone();

  function tagFor(playerId: PlayerId, name: string): HTMLDivElement {
    const existing = tags.get(playerId);
    if (existing !== undefined) {
      // `textContent`, never a markup-parsing sink: the name is attacker-controlled text
      // that the relay bounded but deliberately did not escape.
      if (existing.textContent !== name) {
        existing.textContent = name;
        existing.setAttribute('data-remote-name', name);
      }
      return existing;
    }
    const tag = element(
      'div',
      [
        'position:absolute',
        'left:0',
        'top:0',
        'white-space:nowrap',
        'padding:2px 6px',
        'border-radius:4px',
        'background:rgba(15,20,32,0.5)',
      ].join(';'),
    );
    tag.textContent = name;
    tag.setAttribute('data-remote-name', name);
    root.append(tag);
    tags.set(playerId, tag);
    return tag;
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

    notice(text: string): void {
      noticeLine.textContent = text;
      noticeLine.style.display = 'block';
    },

    updateTags(
      expressions: ReadonlyMap<PlayerId, ExpressionValues>,
      speakingLevels: ReadonlyMap<PlayerId, number>,
    ): void {
      const positions = runtime.remotePlayers.positions();
      const names = runtime.remotePlayers.names();
      for (const [playerId, tag] of tags) {
        if (!positions.has(playerId)) {
          tag.remove();
          tags.delete(playerId);
        }
      }
      if (positions.size === 0) return;

      const canvas = runtime.renderer.domElement;
      const rect = canvas.getBoundingClientRect();
      for (const [playerId, position] of positions) {
        // The label composes the name with the two faces the rig cannot make: a dominant
        // remote emotion as an emoji, and a speaking indicator from that peer's incoming
        // audio level. Plain text through `textContent`, like everything on this path.
        const name = names.get(playerId) ?? '';
        const expression = expressions.get(playerId);
        let badge = '';
        if (expression !== undefined) {
          for (const [channel, emoji] of EMOTION_BADGES) {
            if (expression[channel] > EMOTION_BADGE_THRESHOLD) {
              badge = `${emoji} `;
              break;
            }
          }
        }
        const speaking = (speakingLevels.get(playerId) ?? 0) > SPEAKING_THRESHOLD ? ' 🔊' : '';
        const tag = tagFor(playerId, `${badge}${name}${speaking}`);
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
          tag.style.display = 'none';
          continue;
        }
        tag.style.display = 'block';
        const x = rect.left + (projected.x * 0.5 + 0.5) * rect.width;
        const y = rect.top + (0.5 - projected.y * 0.5) * rect.height;
        // Translate to the point first, then back off by half the tag's own width and all
        // of its height, so the label sits centred just above the head at any text length.
        tag.style.transform = `translate(${String(Math.round(x))}px, ${String(Math.round(y))}px) translate(-50%, -100%)`;
      }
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
 * Also owns the face-and-voice wiring, because everything it needs — the consent panel,
 * the tracker, the peer mesh and the socket — meets here and nowhere else.
 */
export function startMultiplayer(runtime: Runtime, identity: PlayerIdentity): Multiplayer {
  const { name, appearance } = identity;
  const ui = createNetUi(runtime);
  let client: RelayClient | null = null;
  let detachFrame: (() => void) | null = null;
  let disposed = false;

  let localPlayer: SceneObject | null = null;
  let lastX = 0;
  let lastY = 0;
  let lastZ = 0;
  let hasLast = false;

  // --- face and voice state --------------------------------------------------

  const panel = createMediaPanel(runtime.renderer.domElement.parentElement ?? document.body);
  const idleFace = createIdleFace();
  let tracker: FaceTracker | null = null;
  let voice: VoiceChat | null = null;
  let micStream: MediaStream | null = null;
  let transmitWanted = false;
  /** The local face as rendered and sent: smoothed toward the tracker at render rate. */
  let localFace = NEUTRAL_EXPRESSION;
  /** Latest remote expression per player, for the tag badges. */
  const remoteExpressions = new Map<PlayerId, ExpressionValues>();

  panel.onCamera((created) => {
    tracker = created;
  });
  panel.onTransmit((on) => {
    transmitWanted = on;
    voice?.setTransmitting(on);
  });
  panel.onMicrophone((stream) => {
    micStream = stream;
    voice?.dispose();
    voice = null;
    maybeStartVoice();
  });

  function maybeStartVoice(): void {
    const connected = client;
    if (voice !== null || micStream === null || connected === null || disposed) return;
    voice = createVoiceChat({
      localPlayerId: connected.playerId,
      camera: runtime.camera,
      stream: micStream,
      sendSignal: (type, to, payload) => connected.sendVoiceSignal(type, to, payload),
      avatarRoot: (playerId) => runtime.remotePlayers.avatarRoot(playerId),
      ...(stunUrl() === null ? {} : { stunUrl: stunUrl() ?? '' }),
    });
    voice.setTransmitting(transmitWanted);
  }

  void runtime.ready
    .then(() => {
      localPlayer = findLocalPlayer(runtime.scene);
      if (localPlayer === null) {
        ui.notice('Multiplayer: no local character to broadcast.');
      }
    })
    .catch(() => {
      // The runtime already reports a failed character load; a second notice would only
      // cover the first.
    });

  const sendLocal = (connected: RelayClient, deltaS: number, nowMs: number): void => {
    const player = localPlayer;
    if (player === null) return;
    const { position, quaternion } = player;
    // Differentiated rather than read: the controller's velocity is not on `Runtime`
    // either. It is only used to extrapolate through packet loss, and the difference over
    // one 16 ms frame is the honest answer for that.
    const velocity =
      hasLast && deltaS > 0
        ? {
            x: (position.x - lastX) / deltaS,
            y: (position.y - lastY) / deltaS,
            z: (position.z - lastZ) / deltaS,
          }
        : ZERO_VELOCITY;
    lastX = position.x;
    lastY = position.y;
    lastZ = position.z;
    hasLast = true;

    connected.maybeSend(
      {
        position: { x: position.x, y: position.y, z: position.z },
        rotation: { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w },
        velocity,
        // `Runtime.mode` is the one piece of player state the interface does publish.
        // `passenger` is unreachable — there is one seat.
        state: runtime.mode === 'driving' ? 'driving' : 'walking',
        // The car is not shared (goals/multiplayer README, "Out of scope"), so there is no
        // id that would mean the same thing in another tab.
        vehicleId: null,
      },
      nowMs,
    );
  };

  /**
   * Hand the relay's remote players to the engine's avatar pool.
   *
   * `sample()` returns interpolated transforms and `push()` takes raw snapshots, and the
   * client exposes no hook onto the snapshots it decodes — so the two buffers end up in
   * series. Consequences, both accepted rather than hidden:
   *
   * - Remote avatars render `NET_INTERPOLATION_DELAY_MS` *twice*, ~200 ms behind live. At
   *   15 Hz with no reconciliation that is a smoothness cost, not a correctness one.
   * - `velocity` and `state` do not survive `sample()`, so this pushes zero velocity and
   *   `walking`. The engine derives gait from the interpolated path rather than from the
   *   wire's velocity, so walk/run still tracks speed; only the seated pose is lost.
   *
   * A `onSnapshot(cb)` on `RelayClient` would collapse this to one buffer and restore both
   * fields. That is a `packages/net` change and is reported rather than made.
   *
   * `serverTimeMs` is stamped on `Date.now()` because that is the clock `runtime.ts` drives
   * `remotePlayers.update` with — correcting the snapshot, exactly as `remote-players.ts`
   * asks, rather than trying to shift a clock owned by the frame loop. Samples stop being
   * pushed once `fade` hits 0, which lets the engine's buffer starve and dissolve the
   * avatar on its own schedule instead of pinning it in the street forever.
   */
  const pumpRemotes = (connected: RelayClient, nowMs: number): void => {
    const serverTimeMs = Date.now();
    for (const remote of connected.sample(nowMs)) {
      if (remote.fade <= 0) continue;
      runtime.remotePlayers.push({
        schemaVersion: NET_SCHEMA_VERSION,
        playerId: remote.playerId,
        position: remote.position,
        rotation: remote.rotation,
        velocity: ZERO_VELOCITY,
        state: 'walking',
        vehicleId: null,
        serverTimeMs,
      });
    }
  };

  /**
   * The face, every frame: smooth toward the tracker (or the idle face), turn the local
   * character's head, and put it on the wire when the camera is actually on. The idle
   * face never transmits — a declined camera must cost zero bytes as well as zero prompts.
   */
  const pumpFace = (deltaS: number, nowMs: number): void => {
    const target = tracker?.target ?? idleFace.sample(nowMs);
    localFace = smoothExpression(localFace, target, deltaS);
    const head =
      localPlayer !== null ? (localPlayer.getObjectByName('mixamorig:Head') ?? null) : null;
    if (head !== null) {
      // After the animator has written the bone this frame, so nothing accumulates.
      head.rotateY(localFace.lookX * 0.5);
      head.rotateX(-localFace.lookY * 0.3);
    }
    if (tracker !== null) {
      client?.maybeSendExpression(localFace, nowMs);
    }
  };

  /** Drive the proximity mesh from the same interpolated positions the renderer uses. */
  const pumpVoice = (connected: RelayClient, nowMs: number): void => {
    if (voice === null || localPlayer === null) return;
    const { position } = localPlayer;
    voice.update(
      { x: position.x, y: position.y, z: position.z },
      connected.sample(nowMs).map((remote) => ({
        playerId: remote.playerId,
        position: remote.position,
      })),
    );
  };

  connectRelay({ url: relayUrl(), name, appearance })
    .then((connected) => {
      if (disposed) {
        connected.close();
        return;
      }
      client = connected;
      ui.setRoster(connected.roster, connected.playerId);
      maybeStartVoice();

      connected.onRoster((players) => {
        runtime.remotePlayers.setRoster(players);
        ui.setRoster(players, connected.playerId);
      });
      connected.onLeave((playerId) => {
        runtime.remotePlayers.remove(playerId);
        remoteExpressions.delete(playerId);
      });
      connected.onExpression((frame) => {
        remoteExpressions.set(frame.playerId, frame.values);
        runtime.remotePlayers.setExpression(frame.playerId, frame.values);
      });
      connected.onVoiceSignal((message) => {
        voice?.handleSignal(message);
      });
      connected.onError((reason) => {
        // Never throws: the client calls this from a socket event, and an exception there
        // would take the frame loop's tab down with it.
        ui.notice(`Multiplayer disconnected — ${reason}`);
      });

      detachFrame = runtime.onFrame((deltaS) => {
        const nowMs = performance.now();
        sendLocal(connected, deltaS, nowMs);
        pumpRemotes(connected, nowMs);
        pumpFace(deltaS, nowMs);
        pumpVoice(connected, nowMs);
        ui.updateTags(remoteExpressions, voice?.levels() ?? EMPTY_LEVELS);
      });
    })
    .catch((error: unknown) => {
      // Single player is the fallback, not an error state. The world is already running.
      const reason = error instanceof Error ? error.message : 'the relay is unreachable';
      ui.notice(`Playing solo — ${reason}`);
      // The face still runs: a solo session with the camera on is the whole of goal 02
      // Steps 1–7, and it must not depend on a relay being up.
      detachFrame = runtime.onFrame((deltaS) => {
        pumpFace(deltaS, performance.now());
      });
    });

  return {
    dispose(): void {
      disposed = true;
      detachFrame?.();
      voice?.dispose();
      panel.dispose();
      client?.close();
      ui.dispose();
    },
  };
}

const EMPTY_LEVELS: ReadonlyMap<PlayerId, number> = new Map();
