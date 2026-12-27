/**
 * Sojo, the game's sign-in.
 *
 * Sojo is the only account system Upstart has, and this module is the only place that
 * knows it. The engine sees a {@link SignInProvider} — a handle and a `signIn()` — and the
 * relay will see a game token. Nothing here is secret: the SDK mounts Sojo's own frame on
 * `id.sojo.gg` and every credentialed call happens inside it, which is exactly why the
 * page may hold the SDK and must never hold a key.
 *
 * ## What a signed-in player is, here
 *
 * - **In the street:** their X handle with an `@`, by way of {@link handleDisplayName}.
 *   The typed-name path still exists for guests; it just cannot produce a name that
 *   starts with `@`.
 * - **To the game:** `me.sub`, Sojo's pairwise id for this player in this game. That is
 *   the key to use for anything that persists — never the handle, which a player can
 *   change on X and someone else can later own.
 * - **To the relay:** a 15-minute token from {@link SojoSession.token}, to be verified
 *   server-side with `verifySojoToken` from `@sojogg/sdk/server`. The join message does not
 *   carry it yet — that is an interface change in `packages/shared` and `server/`, recorded
 *   in `docs/ARCHITECTURE.md`.
 *
 * ## The pill
 *
 * Sojo draws a small pill (picture, @handle; tap for gems and account) in its own frame.
 * It goes bottom-left: the roster owns top-right, notices own top-left, and the camera
 * and microphone consent prompts own bottom-right.
 */

import { init } from '@sojogg/sdk/client';
import type { SojoClient, SojoMe } from '@sojogg/sdk/client';

import type { SignInProvider, SignedInPlayer } from '@upstart/engine';

/**
 * How long the world waits to hear who is signed in. The SDK's own limit is eight seconds,
 * which is eight seconds of black screen every time Sojo is down or does not know this origin —
 * and that includes `localhost`.
 */
const SOJO_PATIENCE_MS = 1500;

/**
 * The game id Sojo registered: the token audience, and the `<game>.` prefix on events. It is
 * the name from before Upstart, and sign-in stops working if it differs from Sojo's own.
 */
export const SOJO_GAME = 'grandfun';

export interface SojoSession {
  /** The engine-facing half: what the picker draws and the click it runs. */
  readonly provider: SignInProvider;
  /** Sojo's stable id for this player in Upstart, or null as a guest. */
  readonly sub: string | null;
  /** A fresh game token for the relay, or null as a guest. */
  token(): Promise<string | null>;
  /** A best-effort client event: a core name, or one of ours as `grandfun.<name>`. */
  track(event: string, props?: Record<string, unknown>): void;
  /** Hide or show Sojo's pill. Hidden while the pointer is locked: the pill takes clicks. */
  showUi(visible: boolean): void;
}

function toPlayer(me: SojoMe | null): SignedInPlayer | null {
  return me === null ? null : { handle: me.handle };
}

/**
 * Builds the session and asks Sojo who is already signed in. The question is answered by
 * Sojo's frame, so this waits on a network round trip — but it is a short one, and the
 * world is not built until the identity is known anyway.
 *
 * A Sojo outage is a guest session, not a black screen: the game is a single-player walk
 * with a typed name if the frame never answers, which is the same promise the relay makes. A
 * slow answer is a guest until it lands, and is then what {@link SojoSession} reports.
 */
export async function createSojoSession(): Promise<SojoSession> {
  let client: SojoClient | null = null;
  let me: SojoMe | null = null;
  try {
    client = init({ game: SOJO_GAME, ui: { corner: 'bottom-left', inset: 12 } });
    const asked = client.me().then(
      (answer) => {
        // Not over a sign-in the player completed by hand while this was still pending.
        me ??= answer;
      },
      (error: unknown) => {
        console.warn('Sojo did not answer; continuing as a guest.', error);
      },
    );
    await Promise.race([
      asked,
      new Promise((resolve) => {
        setTimeout(resolve, SOJO_PATIENCE_MS);
      }),
    ]);
  } catch (error: unknown) {
    console.warn('Sojo could not start; continuing as a guest.', error);
  }
  const sojo = client;

  return {
    provider: {
      get current() {
        return toPlayer(me);
      },
      async signIn() {
        if (sojo === null) return null;
        me = await sojo.signIn();
        return toPlayer(me);
      },
    },
    get sub() {
      return me?.sub ?? null;
    },
    token() {
      return sojo === null ? Promise.resolve(null) : sojo.token();
    },
    track(event, props) {
      sojo?.track(event, props);
    },
    showUi(visible) {
      sojo?.ui(visible);
    },
  };
}
