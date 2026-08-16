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

import type { Runtime } from '@grandfun/engine';
import type { RelayClient } from '@grandfun/net';
import { isSwingEvent } from '@grandfun/shared';
import type { PlayerId, RosterEntry, SwingEvent } from '@grandfun/shared';

import { openRelayConnection } from './relay-connection.js';
import { wireWorldSync } from './world-sync.js';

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

/** How the notice line is meant to read: a quiet status, or a problem being handled. */
type NoticeTone = 'info' | 'error';

/** The corner UI: a roster, the name tags, and one line for when the relay is not there. */
function createNetUi(runtime: Runtime): {
  setRoster(players: readonly RosterEntry[], self: PlayerId): void;
  notice(text: string, tone?: NoticeTone): void;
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

    notice(text: string, tone: NoticeTone = 'info'): void {
      // Empty clears it: reconnecting successfully must take the warning down, not leave a
      // stale "disconnected" over a working session. The error tone is visually distinct
      // from the quiet "Playing solo" case — a disconnect is a problem being handled, and
      // it should not read like a shrug.
      noticeLine.textContent = text;
      noticeLine.style.display = text === '' ? 'none' : 'block';
      noticeLine.style.opacity = tone === 'error' ? '1' : '0.7';
      noticeLine.style.background =
        tone === 'error' ? 'rgba(122,32,32,0.75)' : 'rgba(15,20,32,0.55)';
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
 * A dropped connection heals itself — `relay-connection.ts` owns the backoff and the
 * never-retry list — and every wiring below is re-done fresh on each successful (re)join,
 * because the relay reuses player ids and nothing from a dead session may leak into the
 * next one.
 */
export function startMultiplayer(runtime: Runtime, name: string): Multiplayer {
  const ui = createNetUi(runtime);
  let detachFrame: (() => void) | null = null;
  let detachSwing: (() => void) | null = null;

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

    onClient(connected: RelayClient): void {
      ui.notice('');
      ui.setRoster(connected.roster, connected.playerId);
      // Trash bags, drops and pickups become shared facts the moment the socket is up.
      wireWorldSync(runtime, connected);

      connected.onRoster((players) => {
        runtime.remotePlayers.setRoster(players);
        ui.setRoster(players, connected.playerId);
      });
      connected.onLeave((playerId) => {
        runtime.remotePlayers.remove(playerId);
      });

      // The wire's snapshots go straight into the engine's buffer — velocity and state
      // intact, relay-clock timestamps intact — and are interpolated exactly once, there.
      // See the module docblock for why `clockOffsetMs` is not applied.
      connected.onSnapshot((snapshot) => {
        runtime.remotePlayers.push(snapshot);
      });

      // Swings ride the event channel — a punch is a discrete fact the snapshot cannot
      // reconstruct. Our own echo is skipped: the local animator already played the swing
      // when the combat machine started it, and replaying it on the echo would restart the
      // wind-up ~100 ms in.
      connected.onEvent((envelope) => {
        if (envelope.senderId === connected.playerId) return;
        if (isSwingEvent(envelope.event)) {
          runtime.remotePlayers.playSwing(envelope.senderId, envelope.event.clip);
        }
      });
      detachSwing?.();
      detachSwing = runtime.onSwing((clip) => {
        const event: SwingEvent = { kind: 'swing', clip };
        connected.sendEvent(event);
      });

      detachFrame = runtime.onFrame(() => {
        sendLocal(connected, performance.now());
        ui.updateTags();
      });
    },

    onDown(text: string, retrying: boolean): void {
      // Everyone despawns now rather than freezing mid-street: the engine fades each
      // avatar out on its starved buffer instead of pinning a ghost of a dead session.
      detachFrame?.();
      detachFrame = null;
      detachSwing?.();
      detachSwing = null;
      runtime.remotePlayers.setRoster([]);
      ui.notice(retrying ? text : `Playing solo — ${text}`, retrying ? 'error' : 'info');
    },
  });

  return {
    dispose(): void {
      connection.dispose();
      detachFrame?.();
      detachSwing?.();
      ui.dispose();
    },
  };
}
