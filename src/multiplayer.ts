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

import type { Runtime } from '@grandfun/engine';
import { connectRelay } from '@grandfun/net';
import type { RelayClient } from '@grandfun/net';
import { NET_SCHEMA_VERSION } from '@grandfun/shared';
import type { LocalVelocity, PlayerId, RosterEntry } from '@grandfun/shared';

/**
 * Where the typed name is remembered.
 *
 * The exact string matters beyond convenience: the browser test seeds this key to skip the
 * overlay, so renaming it silently breaks a test that will still appear to pass locally.
 */
const NAME_STORAGE_KEY = 'grandfun.playerName';

/** The relay's own cap, so the field cannot offer a name the relay will reject. */
const MAX_NAME_LENGTH = 32;

/** Where a name tag hangs relative to the avatar's origin, in metres — head height. */
const HEAD_HEIGHT_M = 1.9;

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

function readStoredName(): string | null {
  try {
    const stored = localStorage.getItem(NAME_STORAGE_KEY)?.trim() ?? '';
    return stored.length > 0 ? stored : null;
  } catch {
    // Safari in private mode throws on `localStorage`. A player who cannot be remembered
    // types their name again; they do not get a blank screen.
    return null;
  }
}

function writeStoredName(name: string): void {
  try {
    localStorage.setItem(NAME_STORAGE_KEY, name);
  } catch {
    // Same as above, and just as unimportant.
  }
}

/**
 * Resolve with the name to join as, showing an overlay only if there is nothing stored.
 *
 * Auto-joining on a stored name is what lets the browser test seed `localStorage` and skip
 * the typing, and it is also the right behaviour for the second visit: nobody wants to
 * retype their name every time they open the tab.
 */
export function askPlayerName(): Promise<string> {
  const stored = readStoredName();
  if (stored !== null) return Promise.resolve(stored);

  return new Promise<string>((resolve) => {
    const backdrop = element(
      'div',
      [
        'position:fixed',
        'inset:0',
        'z-index:20',
        'display:grid',
        'place-items:center',
        'background:#0f1420',
        "font:500 14px/1.5 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif",
        'color:#e8edf7',
      ].join(';'),
    );

    // A <form> rather than a keydown listener: Enter-to-submit is a browser behaviour and
    // reimplementing it would only be a worse version of it.
    const form = element(
      'form',
      ['display:flex', 'flex-direction:column', 'gap:12px', 'width:280px'].join(';'),
    );

    const label = element('label', 'opacity:0.75');
    label.textContent = 'Your name';
    label.htmlFor = 'grandfun-name';

    const input = element(
      'input',
      [
        'padding:10px 12px',
        'border-radius:6px',
        'border:1px solid rgba(232,237,247,0.25)',
        'background:rgba(255,255,255,0.06)',
        'color:inherit',
        'font:inherit',
      ].join(';'),
    );
    input.id = 'grandfun-name';
    input.maxLength = MAX_NAME_LENGTH;
    input.autocomplete = 'off';

    const button = element(
      'button',
      [
        'padding:10px 12px',
        'border-radius:6px',
        'border:0',
        'background:#5ec27a',
        'color:#0f1420',
        'font:inherit',
        'font-weight:600',
        'cursor:pointer',
      ].join(';'),
    );
    button.type = 'submit';
    button.textContent = 'Join';

    form.append(label, input, button);
    backdrop.append(form);
    document.body.append(backdrop);
    input.focus();

    form.addEventListener('submit', (event: SubmitEvent) => {
      event.preventDefault();
      const name = input.value.trim();
      // An empty name is one the relay would close the socket over, so it never leaves here.
      if (name.length === 0) return;
      writeStoredName(name);
      backdrop.remove();
      resolve(name);
    });
  });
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
  updateTags(): void;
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
      // Empty clears it: reconnecting successfully must take the warning down, not leave a
      // stale "disconnected" over a working session.
      noticeLine.textContent = text;
      noticeLine.style.display = text === '' ? 'none' : 'block';
    },

    updateTags(): void {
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
        const tag = tagFor(playerId, names.get(playerId) ?? '');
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
 */
export function startMultiplayer(runtime: Runtime, name: string): Multiplayer {
  const ui = createNetUi(runtime);
  let client: RelayClient | null = null;
  let detachFrame: (() => void) | null = null;
  let disposed = false;

  let localPlayer: SceneObject | null = null;
  let lastX = 0;
  let lastY = 0;
  let lastZ = 0;
  let hasLast = false;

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
   * Connect, and keep connecting. A home connection drops for reasons no one will ever
   * diagnose — a lid closed, a network switched, a phone locked — and a player who comes
   * back to "Multiplayer disconnected" and a dead end blames the game, correctly. So an
   * unexpected drop schedules another attempt with a doubling delay, forever; "forever" is
   * cheap because a failed attempt is one closed socket every half-minute at worst.
   *
   * What this deliberately does not retry: a handshake the relay itself refused. A schema
   * mismatch needs a reload, a rejected name needs a different name, a full instance needs
   * patience — retrying any of those hammers the relay to re-learn the same answer. Those
   * arrive as clean rejections during connect and land in the catch with retry disabled.
   */
  const RETRY_BASE_MS = 2000;
  const RETRY_MAX_MS = 30_000;
  let retryDelayMs = RETRY_BASE_MS;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const scheduleRetry = (): void => {
    if (disposed || retryTimer !== null) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      connect();
    }, retryDelayMs);
    retryDelayMs = Math.min(retryDelayMs * 2, RETRY_MAX_MS);
  };

  const connect = (): void => {
    connectRelay({ url: relayUrl(), name })
      .then((connected) => {
        if (disposed) {
          connected.close();
          return;
        }
        client = connected;
        retryDelayMs = RETRY_BASE_MS;
        ui.notice('');
        ui.setRoster(connected.roster, connected.playerId);

        connected.onRoster((players) => {
          runtime.remotePlayers.setRoster(players);
          ui.setRoster(players, connected.playerId);
        });
        connected.onLeave((playerId) => {
          runtime.remotePlayers.remove(playerId);
        });
        connected.onError((reason) => {
          // Never throws: the client calls this from a socket event, and an exception there
          // would take the frame loop's tab down with it.
          ui.notice(`Multiplayer disconnected — ${reason}. Reconnecting…`);
          detachFrame?.();
          detachFrame = null;
          client = null;
          // Everyone despawns now rather than freezing mid-street for the whole retry.
          runtime.remotePlayers.setRoster([]);
          scheduleRetry();
        });

        detachFrame = runtime.onFrame((deltaS) => {
          const nowMs = performance.now();
          sendLocal(connected, deltaS, nowMs);
          pumpRemotes(connected, nowMs);
          ui.updateTags();
        });
      })
      .catch((error: unknown) => {
        // A handshake rejection is an answer, not an outage — retrying would only re-ask.
        // Only a relay we never reached is worth trying again.
        const reason = error instanceof Error ? error.message : 'the relay is unreachable';
        const refused = /out of date|name|full/i.test(reason);
        if (refused) {
          ui.notice(`Playing solo — ${reason}`);
          return;
        }
        ui.notice(`Playing solo — ${reason}. Retrying…`);
        scheduleRetry();
      });
  };
  connect();

  return {
    dispose(): void {
      disposed = true;
      if (retryTimer !== null) clearTimeout(retryTimer);
      detachFrame?.();
      client?.close();
      ui.dispose();
    },
  };
}
