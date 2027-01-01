/**
 * The game itself: the world, and the editor and relay wiring that hangs off it.
 *
 * Apart from `main.ts` so that it is a chunk of its own. The menu can then be drawn and answered
 * while this is still arriving, and none of it is parsed before the first picture is up.
 */

import {
  CHAPTERS,
  createAdaptiveQuality,
  chaptersFinished,
  clockMinutesToUtcMs,
  createRuntime,
  defaultStoryStorage,
  figureOf,
  loadStorySave,
  pictureQuality,
  type ChatReply,
  type PictureStore,
  type PlayerIdentity,
  type Runtime,
  type SessionMode,
  type Start,
} from '@upstart/engine';
import type { BuilderOverlay } from '@upstart/editor';

import type { CityWork } from './career.js';
import { roomInLink, roomsUrl } from './friend-link.js';
import type { Friends } from './friends.js';
import type { Multiplayer } from './multiplayer.js';

const params = new URLSearchParams(window.location.search);

export interface Disposable {
  start(): void;
  dispose(): void;
}

/** A booted game, and the runtime behind it for the shell to steer. */
export interface Game extends Disposable {
  readonly runtime: Runtime;
  /** Hands the controls over. For a game that was built with `held`, once its menu has gone. */
  play(padInHand: boolean): void;
}

/** `off` is a static host with no relay behind it, where trying to connect can only fail. */
const HAS_RELAY = import.meta.env['VITE_RELAY_URL'] !== 'off';

/**
 * Who the deltas this session writes are attributed to.
 *
 * Hard-coded because there is no sign-in yet and an unattributed delta is worse than a
 * wrong one: the delta log is append-only, so an author written today cannot be corrected
 * later without rewriting history, which `CLAUDE.md` forbids outright.
 */
const AUTHOR = 'deetschoe';

export interface BootOptions {
  readonly container: HTMLElement;
  readonly identity: PlayerIdentity;
  readonly pictures: PictureStore;
  readonly session: SessionMode;
  /** Whether a menu is still on top, so the game must not listen yet. */
  readonly held: boolean;
  readonly onQuit: () => void;
  /** Where the player was when the page had to start over, instead of the usual start. */
  readonly backAt?: Start;
  /** The rules of working in the city, for the two modes that have it. */
  readonly work?: CityWork;
}

/** Builds the world and everything that hangs off it. */
export function bootGame(options: BootOptions): Game {
  const { container, identity, pictures, session, held, onQuit, work, backAt } = options;
  const cityStart = backAt ?? work?.startsAt;
  let overlay: BuilderOverlay | null = null;
  // The in-flight import, kept so that toggling `/build` twice in the second it takes to
  // fetch the chunk builds one overlay rather than two.
  let pending: Promise<BuilderOverlay> | null = null;
  let detachFrame: (() => void) | null = null;

  // `?spawn=x,z` (local ENU metres) starts the session somewhere specific — the parity
  // and interaction harnesses spawn on the Stonemill sidewalk instead of walking there.
  const spawnParam = (params.get('spawn') ?? '').split(',').map(Number);
  const spawnAt =
    spawnParam.length === 2 && spawnParam.every(Number.isFinite)
      ? { x: spawnParam[0] ?? 0, z: spawnParam[1] ?? 0 }
      : session === 'mission'
        ? backAt
        : undefined;

  // `?time=hh:mm` freezes the sky at that time in San Francisco, wherever this is played — the
  // parity harness captures in stable light, and anyone can sightsee at noon during a real dusk.
  const timeParam = /^(\d{1,2}):(\d{2})$/.exec(params.get('time') ?? '');
  let skyTimeOverrideMs: number | undefined;
  if (timeParam !== null) {
    const minutes = Number(timeParam[1]) * 60 + Number(timeParam[2]);
    skyTimeOverrideMs = clockMinutesToUtcMs(minutes, Date.now());
  }

  // What the player made for themselves, and the pictures it needs, already in memory.
  const worn = { look: figureOf(identity).look, pictures: pictures.source };

  const save = loadStorySave(
    defaultStoryStorage(),
    CHAPTERS.map(({ id }) => id),
  );
  const runtime = createRuntime({
    container,
    chaptersDone: chaptersFinished(
      save,
      CHAPTERS.map(({ id }) => id),
    ),
    ...(spawnAt !== undefined ? { spawnAt } : {}),
    ...(skyTimeOverrideMs !== undefined ? { skyTimeOverrideMs } : {}),
    appearance: identity.appearance,
    ...worn,
    session,
    ...(work === undefined ? {} : { extraLayers: [work.layer] }),
    ...(cityStart === undefined ? {} : { cityStart }),
    held,
    onQuit,
    commands: [
      {
        name: 'save',
        usage: '/save — write this session’s edits to content/deltas/',
        summary: 'Write this session’s edits to disk.',
        group: 'build',
        run: (): ChatReply => {
          if (overlay === null) {
            return { tone: 'error', text: 'Nothing to save — use /build first.' };
          }
          // Fire and forget: `run` is synchronous, and the overlay prints the outcome to
          // its own hint bar, which is on screen precisely when there is anything to save.
          void overlay.save();
          return { tone: 'system', text: 'Saving…' };
        },
      },
    ],
  });

  const load = async (): Promise<BuilderOverlay> => {
    const { createBuilderOverlay } = await import('@upstart/editor');
    const built = createBuilderOverlay({
      canvas: runtime.renderer.domElement,
      camera: runtime.camera,
      root: runtime.scene,
      // Null when the bake is not being served. The overlay composes its own authored
      // index in front of this, so placing and re-selecting a model still works without
      // a city; only picking baked geometry goes away.
      resolver: runtime.city,
      // The same object answers both questions, but the overlay is not told that. `city`
      // is null when no bake is being served, and then the panel honestly reports no
      // licence rather than an empty one.
      provenance:
        runtime.city === null
          ? null
          : {
              dataSourcesFor: (tileId) => runtime.city?.tile(tileId)?.manifest.dataSources ?? [],
            },
      author: AUTHOR,
    });
    overlay = built;
    detachFrame = runtime.onFrame((deltaS) => {
      built.update(deltaS);
    });
    runtime.setEditorMaterialStats(() => built.materials.stats());
    return built;
  };

  runtime.onBuilderChange((active) => {
    if (!active) {
      overlay?.setActive(false);
      return;
    }
    pending ??= load();
    void pending
      .then((built) => {
        // `runtime.building` is re-read rather than trusting `active`: the chunk may take a
        // second to arrive, and `/build` twice in that second must not leave the panels up
        // over a camera that has already gone back to the player.
        built.setActive(runtime.building);
      })
      .catch((error: unknown) => {
        pending = null;
        console.error('The builder failed to load.', error);
      });
  });

  if (import.meta.env.DEV) {
    // The parity harness (scripts/parity/capture.mjs) drives the camera and reads the
    // renderer stats through this. Dev-only: production bundles expose nothing.
    (globalThis as { __upstart?: unknown }).__upstart = runtime;
  }

  // Started after the runtime exists and before the first frame: the socket needs somewhere
  // to put the avatars, and the world must not wait on the socket to draw.
  // Two modes are ever shared. The Mission is one place that the relay looks after; Free Roam is
  // everybody's own city, in which friends who have the link can be seen. The stories are not:
  // they move the player and the car about as they like.
  let multiplayer: Multiplayer | null = null;
  let disposed = false;
  if (session === 'mission' && HAS_RELAY) {
    // Its own chunk: a static host has no relay, and the other two modes never open a socket.
    void import('./multiplayer.js')
      .then(({ startMultiplayer }) => {
        if (!disposed) {
          multiplayer = startMultiplayer(runtime, identity);
        }
      })
      .catch((error: unknown) => {
        console.error('Multiplayer failed to load. Playing alone.', error);
      });
  }
  let friends: Friends | null = null;
  let isPlaying = !held;
  const rooms = session === 'free' ? roomsUrl() : null;
  if (rooms !== null) {
    void import('./friends.js')
      .then(({ startFriends }) => {
        if (disposed) return;
        friends = startFriends(runtime, identity, {
          url: rooms,
          room: roomInLink(window.location.search),
        });
        if (isPlaying) friends.play();
      })
      .catch((error: unknown) => {
        console.error('Friends failed to load. Playing alone.', error);
      });
  }

  const quality = createAdaptiveQuality({
    picture: runtime.film,
    effects: runtime.film,
    settings: pictureQuality(),
    redraw: () => {
      runtime.redraw();
    },
  });
  const detachQuality = runtime.onFrame(quality.frame);
  if (!held) {
    quality.start();
  }

  return {
    runtime,
    start(): void {
      runtime.start();
    },
    play(padInHand: boolean): void {
      runtime.setHeld(false, padInHand);
      isPlaying = true;
      friends?.play();
      quality.start();
    },
    dispose(): void {
      disposed = true;
      multiplayer?.dispose();
      friends?.dispose();
      detachQuality();
      quality.dispose();
      detachFrame?.();
      overlay?.dispose();
      runtime.dispose();
    },
  };
}
