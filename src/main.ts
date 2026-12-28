import {
  browserPads,
  CHAPTERS,
  CUE_BANK,
  createAccessibilityState,
  createCharacterStage,
  createControllerSettings,
  createMenuHaptics,
  defaultStoryStorage,
  figureOf,
  handleDisplayName,
  loadStorySave,
  openPictureStore,
  picturesIn,
  readStoredIdentity,
  showMainMenu,
  skylineLight,
  createVoiceSettings,
  standardMenuSettings,
  voiceLineUrl,
  voiceMenuRows,
  warmSfPreview,
  type LoadProgress,
  type MenuChoice,
  type MenuProgress,
  type PictureStore,
  type PlayerIdentity,
  type SessionMode,
  type StoryProgress,
} from '@upstart/engine';
import { loadCareerSummary, shortDateOf } from '@upstart/game';

import { roomInLink, roomsUrl } from './friend-link.js';
import { isFreeRoamOpen, noteFirstVisit } from './free-roam-lock.js';
import { bringOldSaves, browserStorage } from './old-saves.js';

import type { Disposable, Game } from './game.js';
import { createSojoSession } from './sojo.js';
import type { SojoSession } from './sojo.js';

// `pnpm build:static` publishes only the recordings that may be. See `audio/public-sounds.ts`.
if (import.meta.env['VITE_SOUNDS'] === 'public') CUE_BANK.publishedOnly();

/**
 * The Upstart client shell.
 *
 * It finds the mount point, picks a scene from the query string, starts it and gets out
 * of the way. Everything visible — the frame loop, the world, the F3 overlay — belongs to
 * UpstartEngine. The shell exists so that `pnpm build` produces a real production bundle
 * from the real workspace graph, which is what makes the 8 MB budget gate in CI
 * meaningful.
 *
 * ## Scenes
 *
 * | URL                          | What runs                                          |
 * |------------------------------|----------------------------------------------------|
 * | `/`                          | The main menu, then the mode chosen there          |
 * | `/?mode=mission`             | Straight into a mode: also `career`, `story`, `free` |
 * | `/?spawn=x,z`, `/?time=hh:mm` | Straight into the Mission, for the harnesses      |
 * | `/?scene=phase0`             | Phase 0 proving ground, free drive                 |
 * | `/?scene=phase0&bench=1`     | Phase 0 benchmark: scripted route, pinned 1440x900 |
 *
 * The default is deliberately *not* the proving ground. Phase 0 is a measurement rig, and
 * a measurement rig that greets everyone who opens the page will eventually be mistaken
 * for the game.
 *
 * ## Why the editor is wired up by the shell, in `./game.ts`
 *
 * The shell is the only module allowed to know about both halves. ESLint forbids
 * `packages/engine` from importing `@upstart/editor`, and correctly so — the game must
 * not carry the editor's weight for a player who never types `/build`. The engine
 * therefore publishes three seams and nothing more: {@link Runtime.onBuilderChange} to
 * say *when*, {@link Runtime.onFrame} to say *how often*, and
 * {@link Runtime.setEditorMaterialStats} to put imported art's budget on the F3 overlay
 * beside the city's. The `import('@upstart/editor')` there is dynamic so that the whole
 * editor — three's FBX and OBJ loaders included — is a separate chunk that is fetched on
 * the first `/build` and never on a cold load.
 *
 * The one non-obvious consequence: `/save` has to be handed *down* into the runtime as a
 * chat command, because the chat line belongs to the engine and its body belongs to the
 * editor.
 *
 * ## And why the relay is wired up there too
 *
 * The same rule, one boundary over. `packages/engine` may not open a socket and
 * `packages/net` may not know what an avatar is, so the shell owns the join: it asks for a
 * name, connects, and feeds `runtime.remotePlayers` from `RelayClient`. `./multiplayer.js`
 * holds the body of that, and the game starts whether or not the socket ever opens — a
 * relay that is down is a single-player session with a line of text in the corner, never a
 * black screen.
 */

const mount = document.querySelector<HTMLElement>('#app');
if (mount === null) {
  throw new Error('Client shell could not find #app.');
}

const params = new URLSearchParams(window.location.search);

/**
 * The URLs that promise a world rather than a menu.
 *
 * Every one of them is used by a script that starts measuring or driving as soon as the page is
 * up, and a menu in front of it would be a script that hangs.
 */
const HARNESS_PARAMS = ['scene', 'spawn', 'select', 'time', 'bench', 'props', 'shadows'] as const;

const modeParam = params.get('mode');
const requestedMode: SessionMode | null =
  modeParam === 'career' || modeParam === 'mission' || modeParam === 'story' || modeParam === 'free'
    ? modeParam
    : null;

// `container` is taken as a parameter rather than closed over: narrowing a
// module-scope `const` to non-null does not survive into a function body.
async function bootPhase0(container: HTMLElement): Promise<Disposable> {
  const { createPhase0Runtime } = await import('./phase0.js');
  return createPhase0Runtime({
    container,
    benchmark: params.get('bench') === '1',
    // `?props=` exists so a failing budget can be bisected without a rebuild: halve the
    // count, re-measure, and the difference names the cause.
    propCount: Number.parseInt(params.get('props') ?? '', 10) || 10_000,
    shadows: params.get('shadows') === '1',
  });
}

// Asked before anything else, because the identity is answered by a human and the world is built
// with it. A stored identity skips the screen (the second visit, and what a browser test
// seeds); `?select=1` forces it back up to change character.
//
// Sojo is asked first. A signed-in player wears their handle whatever the stored identity
// says, and a stored handle whose sign-in has since lapsed is not kept: the `@` is a
// proof, and a proof that expired goes back through the screen.
async function resolveIdentity(sojo: SojoSession, pictures: PictureStore): Promise<PlayerIdentity> {
  const stored = readStoredIdentity();
  const signedIn = sojo.provider.current;
  const handle = signedIn === null ? null : handleDisplayName(signedIn);
  if (stored !== null && params.get('select') !== '1') {
    if (handle !== null) return { ...stored, name: handle };
    if (!stored.name.startsWith('@')) return stored;
  }
  const { showCharacterSelect } = await import('./creator.js');
  return showCharacterSelect(stored, { signIn: sojo.provider, pictures });
}

/** Loads the page again without its query, which is the one clean slate that cannot leak. */
function quitToMenu(): void {
  window.location.assign(window.location.pathname);
}

/** Where the story stands, for the menu's "Continue". `null` before there is anything to lose. */
function storyProgress(): StoryProgress | null {
  const save = loadStorySave(
    defaultStoryStorage(),
    CHAPTERS.map(({ id }) => id),
  );
  const chapter = CHAPTERS[save.chapter];
  return save.chapter === 0 || chapter === undefined
    ? null
    : { chapter: chapter.title, number: save.chapter + 1 };
}

function isInvited(): boolean {
  return roomsUrl() !== null && roomInLink(window.location.search) !== null;
}

/** What the menu needs to know. Read again every time its list is shown. */
function menuProgress(): MenuProgress {
  const storage = defaultStoryStorage();
  const career = loadCareerSummary(storage);
  const money = `$${(career?.dollars ?? 0).toLocaleString('en-US')}`;
  return {
    career:
      career === null
        ? null
        : {
            when: career.when,
            standing: `${career.role}, ${money}`,
            short: { day: shortDateOf(career.day), money },
          },
    story: storyProgress(),
    // A friend's link opens it for this visit and is written nowhere: leaving the city loads the
    // page without it, and then it has to be earned like everybody else's.
    isFreeRoamOpen: isFreeRoamOpen(storage, career?.hasBeenPaid === true) || isInvited(),
  };
}

/** Builds the chosen game under the menu, and takes it down again if the player cancels. */
async function loadGame(
  container: HTMLElement,
  identity: PlayerIdentity,
  pictures: PictureStore,
  choice: MenuChoice,
  report: (progress: LoadProgress) => void,
  signal: AbortSignal,
): Promise<Game> {
  const { mode } = choice;
  const isInCity = mode === 'career' || mode === 'free';
  if (isInCity) {
    warmSfPreview(signal);
  }
  const [{ bootGame }, work] = await Promise.all([
    import('./game.js'),
    isInCity ? import('./career.js').then(({ openCityWork }) => openCityWork(mode, signal)) : null,
  ]);
  signal.throwIfAborted();
  const game = bootGame({
    container,
    identity,
    pictures,
    session: mode,
    ...(work === null ? {} : { work }),
    held: true,
    onQuit: quitToMenu,
  });
  try {
    game.start();
    await game.runtime.whenPlayable(report, signal);
    if (isInCity && !signal.aborted) {
      await game.runtime.enterFreeRoam(report, signal);
    }
    if (!signal.aborted) {
      await game.runtime.warmUp(report, signal);
    }
    signal.throwIfAborted();
  } catch (error) {
    game.dispose();
    throw error;
  }
  // Only now: a load that failed or was cancelled has cost nobody their career.
  if (mode === 'career' && choice.startOver) {
    work?.startOver();
  }
  work?.keep();
  if (mode === 'story') {
    game.runtime.beginStory(choice.startOver);
  }
  return game;
}

/** The main menu, from its first frame to the first frame of play. */
async function playFromMenu(
  container: HTMLElement,
  sojo: SojoSession,
  pictures: PictureStore,
): Promise<Game> {
  let identity = await resolveIdentity(sojo, pictures);
  await pictures.load(picturesIn(figureOf(identity).look));
  let game: Game | null = null;

  // The same saved settings the runtime reads when it is built. There is no mixer yet for the
  // speaker choice to act on, so it is only remembered.
  const accessibility = createAccessibilityState();
  const voices = createVoiceSettings();
  let hearing: HTMLAudioElement | null = null;
  const controller = createControllerSettings({ mixer: { setController: async () => true } });
  const haptics = createMenuHaptics(() => controller.vibration);
  // `?mode=` never shows the list, so nothing has been pressed yet to tell.
  let padInHand = browserPads().some((pad) => pad !== null);

  const stage = createCharacterStage({
    pictures: pictures.source,
    mood: skylineLight(Date.now()),
    reduceMotion: accessibility.reduceMotion,
  });
  stage.show(figureOf(identity));
  // The menu is up, so the world's code may come. A failure is reported by the load that needs it.
  void import('./game.js').catch(() => undefined);

  const menu = showMainMenu({
    stage: stage.element,
    progress: menuProgress,
    ...(requestedMode === null ? {} : { startWith: { mode: requestedMode, startOver: false } }),
    load: async (choice, report, signal) => {
      // One renderer at a time: the world needs the graphics card more than the picture does.
      stage.setRunning(false);
      try {
        game = await loadGame(container, identity, pictures, choice, report, signal);
      } catch (error) {
        stage.setRunning(true);
        throw error;
      }
    },
    changeCharacter: async () => {
      const { showCharacterSelect } = await import('./creator.js');
      identity = await showCharacterSelect(identity, {
        signIn: sojo.provider,
        pictures,
        stage,
        cancellable: true,
        submitLabel: 'Save',
        onFeedback: haptics.feedback,
      });
    },
    settings: standardMenuSettings({
      accessibility,
      controller,
      onVibrationChange: haptics.sample,
      extra: voiceMenuRows(voices, () => {
        // No world yet and so no mixer: the page can play one small file by itself.
        hearing?.pause();
        if (voices.voice === 'off') return;
        hearing = new Audio(voiceLineUrl(voices.voice, 'hello', 0));
        void hearing.play().catch(() => undefined);
      }),
    }),
    onFeedback: (kind, device) => {
      padInHand = device === 'pad';
      haptics.feedback(kind, device);
    },
    reduceMotion: accessibility.reduceMotion,
  });
  await menu.chosen;
  menu.dispose();
  // After the menu's own fade, or the character blinks out before the street does.
  setTimeout(() => {
    stage.dispose();
  }, 500);
  haptics.dispose();
  controller.dispose();
  // Assigned inside `load`, which has settled or `chosen` would not have.
  const loaded = game as Game | null;
  if (loaded === null) {
    throw new Error('The menu closed without a game.');
  }
  loaded.play(padInHand);
  return loaded;
}

async function open(container: HTMLElement): Promise<Disposable> {
  if (params.get('scene') === 'phase0') {
    const rig = await bootPhase0(container);
    rig.start();
    return rig;
  }
  const direct = requestedMode === null && HARNESS_PARAMS.some((name) => params.has(name));
  // Before anything else is saved, or a new player's own name would count as an old save.
  noteFirstVisit(defaultStoryStorage());
  const sojo = await createSojoSession();
  const pictures = await openPictureStore();
  let game: Game;
  if (direct) {
    const identity = await resolveIdentity(sojo, pictures);
    await pictures.load(picturesIn(figureOf(identity).look));
    const { bootGame } = await import('./game.js');
    game = bootGame({
      container,
      identity,
      pictures,
      session: 'mission',
      held: false,
      onQuit: quitToMenu,
    });
    game.start();
  } else {
    game = await playFromMenu(container, sojo, pictures);
  }
  sojo.track('play_start');
  // Sojo's pill sits over the health bar and wants a pointer, so it is up only while the game
  // is paused. A controller never locks the pointer, which is why the lock is not the test.
  sojo.showUi(false);
  game.runtime.onPauseChange((paused) => {
    sojo.showUi(paused);
  });
  return game;
}

// Ahead of everything that reads a save or a setting.
bringOldSaves(browserStorage());

const opened = open(mount);

// Vite replaces the module on edit; without this the old render loop keeps running and
// the frame budget quietly doubles every time you save a file.
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    void opened.then((game) => {
      game.dispose();
    });
  });
}
