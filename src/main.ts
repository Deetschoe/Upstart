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
  loadStorySave,
  openPictureStore,
  picturesIn,
  readStoredIdentity,
  showMainMenu,
  skylineLight,
  createVoiceSettings,
  createWallet,
  deviceProfile,
  standardMenuSettings,
  voiceLineUrl,
  voiceMenuRows,
  chaseMenuRows,
  useOriginalCity,
  useOwnChaseMusic,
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

import { takeComeback, type Comeback } from './come-back.js';
import { isNewPlayer, isUnderWay, noteFirstVisit } from './first-visit.js';
import { coverPicture } from './lost-picture.js';
import { bringOldSaves, browserStorage, tabStorage } from './old-saves.js';
import { createOnPhone } from './on-phone.js';
import { createPageLife, type InPlay } from './page-life.js';

import type { Disposable, Game } from './game.js';

// `pnpm build:static` publishes only the recordings that may be. See `audio/public-sounds.ts`.
if (import.meta.env['VITE_SOUNDS'] === 'public') CUE_BANK.publishedOnly();
// Music for the chase that somebody put into `local/wanted-music`, which is not in the repository.
// A build has it only if `pnpm build:static:own-music` made it.
if (import.meta.env.DEV || import.meta.env['VITE_CHASE_MUSIC'] === 'own') useOwnChaseMusic();
// Only the development server has the 88 MB model that the city can be built again from.
if (import.meta.env.DEV) useOriginalCity();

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
async function resolveIdentity(pictures: PictureStore): Promise<PlayerIdentity> {
  const stored = readStoredIdentity();
  if (stored !== null && params.get('select') !== '1') return stored;
  const { showCharacterSelect } = await import('./creator.js');
  return showCharacterSelect(stored, { pictures });
}

/** Loads the page again without its query, which is the one clean slate that cannot leak. */
function quitToMenu(): void {
  window.location.assign(window.location.pathname);
}

/** How long a computer has to give a lost picture back. It mostly does within a second. */
const PICTURE_PATIENCE_MS = 4000;

/** What this page had to stop in the middle of, if anything. Asked for once. */
const back = takeComeback(tabStorage(), Date.now());

const life = createPageLife({
  page: window,
  tab: tabStorage(),
  back,
  patienceMs: deviceProfile().forgets ? 0 : PICTURE_PATIENCE_MS,
  cover: coverPicture,
  startOver: () => {
    window.location.reload();
  },
  toMenu: quitToMenu,
});

let isPlaying = false;
const onPhone = deviceProfile().isPhone
  ? createOnPhone({ page: window, isPlaying: () => isPlaying })
  : null;

/** The game is in the player's hands: from here on it is worth keeping, and the screen stays on. */
function noteInPlay(game: Game, mode: SessionMode, save: () => void): void {
  life.setGame({
    mode,
    where: () => {
      const body = game.runtime.localSnapshot();
      if (body === null) return null;
      const { position, rotation } = body;
      const headingRad = 2 * Math.atan2(rotation.y, rotation.w);
      return { x: position.x, z: position.z, headingRad };
    },
    save,
  });
  isPlaying = true;
  onPhone?.update();
  game.runtime.onPauseChange((isOpen) => {
    isPlaying = !isOpen;
    onPhone?.update();
  });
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

function inDollars(dollars: number): string {
  return `$${dollars.toLocaleString('en-US')}`;
}

/** What the menu needs to know. Read again every time its list is shown. */
function menuProgress(): MenuProgress {
  const storage = defaultStoryStorage();
  const career = loadCareerSummary(storage);
  const money = inDollars(career?.dollars ?? 0);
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
    isNew: isNewPlayer(storage, isUnderWay(career)),
    // Only read. A wallet writes when money moves, and none does here.
    onlineMoney: inDollars(createWallet(storage).dollars),
  };
}

interface LoadedGame {
  readonly game: Game;
  readonly mode: SessionMode;
  /** Writes down what is not written the moment it happens. */
  save(): void;
}

/** Builds the chosen game under the menu, and takes it down again if the player cancels. */
async function loadGame(
  container: HTMLElement,
  identity: PlayerIdentity,
  pictures: PictureStore,
  choice: MenuChoice,
  backAt: Comeback['at'],
  report: (progress: LoadProgress) => void,
  signal: AbortSignal,
): Promise<LoadedGame> {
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
    ...(backAt === null ? {} : { backAt }),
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
    game.runtime.forgetCareer();
  }
  work?.keep();
  if (mode === 'story') {
    game.runtime.beginStory(choice.startOver);
  }
  return {
    game,
    mode,
    save: () => {
      work?.keep();
    },
  };
}

/** The main menu, from its first frame to the first frame of play. */
async function playFromMenu(container: HTMLElement, pictures: PictureStore): Promise<Game> {
  let identity = await resolveIdentity(pictures);
  await pictures.load(picturesIn(figureOf(identity).look));
  let game: LoadedGame | null = null;
  const startMode = back?.mode ?? requestedMode;
  /** For the first start only: whoever cancels it and chooses again begins where one begins. */
  let backAt = back?.at ?? null;
  let loading: InPlay | null = null;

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
    ...(startMode === null ? {} : { startWith: { mode: startMode, startOver: false } }),
    load: async (choice, report, signal) => {
      // One renderer at a time: the world needs the graphics card more than the picture does.
      stage.setRunning(false);
      const at = backAt;
      backAt = null;
      // A picture that is lost meanwhile is loaded again, and not left at the menu.
      const mine = { mode: choice.mode, where: () => at, save: () => undefined };
      loading = mine;
      life.setGame(mine);
      try {
        game = await loadGame(container, identity, pictures, choice, at, report, signal);
      } catch (error) {
        // One that was cancelled may end after the next has begun.
        if (loading === mine) life.setGame(null);
        stage.setRunning(true);
        throw error;
      }
    },
    changeCharacter: async () => {
      const { showCharacterSelect } = await import('./creator.js');
      identity = await showCharacterSelect(identity, {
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
      extra: [
        ...chaseMenuRows(),
        ...voiceMenuRows(voices, () => {
          // No world yet and so no mixer: the page can play one small file by itself.
          hearing?.pause();
          if (voices.voice === 'off') return;
          hearing = new Audio(voiceLineUrl(voices.voice, 'hello', 0));
          void hearing.play().catch(() => undefined);
        }),
      ],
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
  const loaded = game as LoadedGame | null;
  if (loaded === null) {
    throw new Error('The menu closed without a game.');
  }
  loaded.game.play(padInHand);
  noteInPlay(loaded.game, loaded.mode, loaded.save);
  return loaded.game;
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
  const pictures = await openPictureStore();
  let game: Game;
  if (direct) {
    const identity = await resolveIdentity(pictures);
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
    noteInPlay(game, 'mission', () => undefined);
  } else {
    game = await playFromMenu(container, pictures);
  }
  return game;
}

// Ahead of everything that reads a save or a setting.
bringOldSaves(browserStorage());

const opened = open(mount);

// Vite replaces the module on edit; without this the old render loop keeps running and
// the frame budget quietly doubles every time you save a file.
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    life.dispose();
    onPhone?.dispose();
    void opened.then((game) => {
      game.dispose();
    });
  });
}
