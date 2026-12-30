/**
 * The first thing on the screen: where to go, over a picture of the place.
 *
 * The menu owns the whole trip from choosing to playing. The caller hands it `load`, which
 * starts the chosen mode and reports how far along it is; the menu shows that, lets the player
 * change their mind, says so plainly when it fails, and only then gets out of the way. That
 * keeps every way back to the list in one place instead of in each mode.
 */

import { CHAPTERS } from '../gameplay/story-script.js';
import { icon } from './icons.js';
import { createSkyline } from './menu-backdrop.js';
import { dressMenu, stepsPicture, type EntryLook } from './menu-dress.js';
import type { MenuDevice, MenuFeedback } from './menu-pad.js';
import { CAREER_SCENE, FREE_SCENE, STORY_SCENE } from './menu-scenes.js';
import {
  createMenuShell,
  menuButton,
  menuElement,
  type MenuItem,
  type MenuSettings,
} from './menu-view.js';

/**
 * A player is offered two: Story Mode, which is `career`, and Online Mode, which is `free`. `story`
 * is the older neighborhood story, a small choice under the first. The names here are older than
 * the ones on the cards, and stay: links and saved games are written with them.
 *
 * The menu offers all but `mission`. `mission` is still a mode: `?mode=mission` and multiplayer
 * links go straight there.
 */
export type GameMode = 'career' | 'mission' | 'story' | 'free';

export interface MenuChoice {
  readonly mode: GameMode;
  /** The career or the story from its beginning, forgetting where the player had got to. */
  readonly startOver: boolean;
}

export interface StoryProgress {
  /** The chapter the player would come back to, as the player knows it. */
  readonly chapter: string;
  /** The same chapter counted from 1. */
  readonly number: number;
}

/** Where a career stands, in the words the menu shows. */
export interface CareerProgress {
  /** "Tuesday 12 January, afternoon". */
  readonly when: string;
  /** "Support, $412". */
  readonly standing: string;
  /** The same two for the foot of a picture: "Tue 12" and "$412". */
  readonly short?: { readonly day: string; readonly money: string };
}

/** What the player has done so far, as far as the list depends on it. */
export interface MenuProgress {
  readonly career: CareerProgress | null;
  readonly story: StoryProgress | null;
  /**
   * Online Mode is opened by the introduction to Story Mode. Until then it is not on the list, nor is
   * anything else: whoever comes for the first time has one button to press.
   */
  readonly isFreeRoamOpen: boolean;
  /** What is in the pocket of Online Mode, which is not the one of Story Mode: "$412". */
  readonly onlineMoney?: string;
}

/** How a load is going. Everything but the label is optional, and nothing is made up. */
export interface LoadProgress {
  /** What is happening, in a few words: "Downloading San Francisco". */
  readonly label: string;
  readonly loadedBytes?: number;
  readonly totalBytes?: number;
  /** `0`–`1`, where bytes are not known. Bytes win when both are given. */
  readonly fraction?: number;
}

export interface MainMenuOptions {
  /** Defaults to `document.body`. */
  readonly container?: HTMLElement;
  /** What has been played. Read on every showing. Left out, nothing has and all is open. */
  readonly progress?: () => MenuProgress;
  /** The entry to stand on. Defaults to Story Mode. */
  readonly initial?: GameMode;
  /** Goes straight to loading this. Cancelling still leads to the menu. */
  readonly startWith?: MenuChoice;
  /**
   * Starts the chosen mode. The menu stays up, showing what `report` says, until this settles.
   *
   * `signal` aborts when the player cancels. The menu does not wait for that to be noticed: it
   * is back on the list at once, and may ask for another mode while this one is winding up. So
   * an aborted load has to take down whatever it had put up.
   */
  readonly load: (
    choice: MenuChoice,
    report: (progress: LoadProgress) => void,
    signal: AbortSignal,
  ) => Promise<void>;
  /** Opens the character picker and settles when it closes. Left out, there is no entry. */
  readonly changeCharacter?: () => Promise<unknown>;
  /** The player's own character, to stand in the picture. */
  readonly stage?: HTMLElement;
  readonly settings?: MenuSettings;
  /** For a sound or a buzz. */
  readonly onFeedback?: (kind: MenuFeedback, device: MenuDevice) => void;
  /** The game's own reduced-motion setting. The system's is always respected. */
  readonly reduceMotion?: boolean;
  /** The instant the picture is lit for. Defaults to now. */
  readonly nowMs?: number;
}

export interface MainMenu {
  /** The mode that is now running. Resolves once, when it has finished loading. */
  readonly chosen: Promise<MenuChoice>;
  dispose(): void;
}

/** What each mode is called wherever it is named. */
export const MODE_NAMES: Readonly<Record<GameMode, string>> = Object.freeze({
  career: 'Story Mode',
  mission: 'The Mission',
  story: 'Neighborhood story',
  free: 'Online Mode',
});

/** What Story Mode begins with. */
const FIRST_MONEY = '$240';

/** An entry that starts a mode, as the player reads it. */
export interface ModeEntry {
  readonly id: 'career' | 'story' | 'free';
  readonly label: string;
  readonly description: string;
}

/**
 * The two ways to play, and the older story under the first. Each line says what the others are not.
 * Story Mode alone for as long as that is all there is to press.
 */
export function modeEntries(progress: MenuProgress): readonly ModeEntry[] {
  const { career, story, isFreeRoamOpen } = progress;
  const entries: readonly ModeEntry[] = [
    {
      id: 'career',
      label: career === null ? MODE_NAMES.career : `Continue ${MODE_NAMES.career}`,
      description:
        career === null
          ? `Arrive with ${FIRST_MONEY}. Get hired, pay rent, start a company`
          : `${career.when}. ${career.standing}`,
    },
    {
      id: 'free',
      label: MODE_NAMES.free,
      description: 'The whole city and no missions. Drive, fly, take jobs',
    },
    {
      id: 'story',
      label: story === null ? MODE_NAMES.story : `Continue ${MODE_NAMES.story.toLowerCase()}`,
      description:
        story === null
          ? `A story in ${String(CHAPTERS.length)} chapters. It starts in the Mission`
          : `Chapter ${String(story.number)} of ${String(CHAPTERS.length)}: ${story.chapter}`,
    },
  ];
  return isFreeRoamOpen ? entries : entries.slice(0, 1);
}

/**
 * How an entry is drawn. The words of {@link modeEntries} stay behind it for a screen reader, and
 * the picture says the rest: where the player had got to.
 *
 * Each card has a price tag of its own with what is in its pocket, in the same corner. Two different
 * sums side by side say that the money is not shared, and nobody has to read it.
 */
export function entryLook(id: string, progress: MenuProgress): EntryLook | null {
  const { career, story, isFreeRoamOpen, onlineMoney } = progress;
  switch (id) {
    case 'career':
      return {
        kind: 'poster',
        scene: CAREER_SCENE,
        name: MODE_NAMES.career,
        foot: career?.short === undefined ? [] : [icon('calendar', 18), career.short.day],
        money: career === null ? FIRST_MONEY : (career.short?.money ?? null),
        ...(isFreeRoamOpen ? {} : { action: career === null ? 'Start' : 'Continue' }),
      };
    case 'free':
      return {
        kind: 'poster',
        scene: FREE_SCENE,
        name: MODE_NAMES.free,
        foot: [],
        money: onlineMoney ?? null,
      };
    case 'story':
      return {
        kind: 'slip',
        scene: STORY_SCENE,
        name: MODE_NAMES.story,
        foot: story === null ? [] : [stepsPicture(story.number, CHAPTERS.length)],
      };
    case 'careerOver':
      return { kind: 'tool', icon: 'again', name: `${MODE_NAMES.career} from day one` };
    case 'startOver':
      return { kind: 'tool', icon: 'again', name: `${MODE_NAMES.story} from chapter one` };
    case 'settings':
      return { kind: 'tool', icon: 'gear', name: 'Settings' };
    case 'character':
      return { kind: 'tool', icon: 'person', name: 'Your character' };
    case 'controls':
      return { kind: 'tool', icon: 'pad', name: 'Controls' };
    default:
      return null;
  }
}

const NOTHING_PLAYED: MenuProgress = Object.freeze({
  career: null,
  story: null,
  isFreeRoamOpen: true,
});

const MEGABYTE = 1_000_000;

export interface LoadFigures {
  /** `0`–`1`, or `null` when nobody knows. */
  readonly fraction: number | null;
  readonly text: string;
}

/** What to print beside the bar. */
export function loadFigures(progress: LoadProgress): LoadFigures {
  const { loadedBytes, totalBytes } = progress;
  if (loadedBytes !== undefined) {
    const loaded = Math.round(loadedBytes / MEGABYTE);
    if (totalBytes === undefined || totalBytes <= 0) {
      return { fraction: null, text: `${String(loaded)} MB` };
    }
    const fraction = Math.min(1, Math.max(0, loadedBytes / totalBytes));
    // Rounded down: "100%" with a second still to go is the oldest lie a progress bar tells.
    const percent = Math.floor(fraction * 100);
    return {
      fraction,
      text: `${String(loaded)} of ${String(Math.round(totalBytes / MEGABYTE))} MB, ${String(percent)}%`,
    };
  }
  if (progress.fraction === undefined || !Number.isFinite(progress.fraction)) {
    return { fraction: null, text: '' };
  }
  const fraction = Math.min(1, Math.max(0, progress.fraction));
  return { fraction, text: `${String(Math.floor(fraction * 100))}%` };
}

/** Resolves once what is on the page now has been drawn, or shortly after in a hidden tab. */
function painted(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 120);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        resolve();
      });
    });
  });
}

/** The street, with somebody standing in it on the side the list is not. */
function peopled(skyline: HTMLElement, stage: HTMLElement | undefined): HTMLElement {
  if (stage === undefined) {
    return skyline;
  }
  const scene = menuElement('div');
  scene.style.cssText = 'position:absolute;inset:0';
  const spot = menuElement('div');
  spot.style.cssText =
    'position:absolute;right:2vw;bottom:56px;width:min(46vw,760px);height:min(82vh,900px)';
  spot.append(stage);
  scene.append(skyline, spot);
  return scene;
}

export function showMainMenu(options: MainMenuOptions): MainMenu {
  const { load, changeCharacter, settings } = options;
  let resolveChosen: (choice: MenuChoice) => void = () => undefined;
  const chosen = new Promise<MenuChoice>((resolve) => {
    resolveChosen = resolve;
  });
  /** The load on screen. Replaced or cleared, any other one still running is ignored. */
  let attempt: AbortController | null = null;

  const items = (): MenuItem[] => {
    const progress = options.progress?.() ?? NOTHING_PLAYED;
    const { career, story, isFreeRoamOpen } = progress;
    const go =
      (mode: GameMode, startOver = false) =>
      (): void => {
        startLoading({ mode, startOver });
      };
    const list: MenuItem[] = modeEntries(progress).map((entry) => ({
      ...entry,
      describe: true,
      run: go(entry.id),
    }));
    if (career !== null && isFreeRoamOpen) {
      list.push({
        id: 'careerOver',
        label: `Start ${MODE_NAMES.career} over`,
        description: `Back to the first Monday, with ${FIRST_MONEY}`,
        minor: true,
        confirm: {
          title: `Start ${MODE_NAMES.career} over?`,
          body: `You are at ${career.when}: ${career.standing}. Starting over loses that.`,
          accept: 'Start over',
        },
        run: go('career', true),
      });
    }
    if (story !== null && isFreeRoamOpen) {
      list.push({
        id: 'startOver',
        label: 'Start the neighborhood story over',
        description: 'Go back to the first chapter',
        minor: true,
        confirm: {
          title: 'Start the neighborhood story over?',
          body: `You are at “${story.chapter}”. Starting over loses that.`,
          accept: 'Start over',
        },
        run: go('story', true),
      });
    }
    if (settings !== undefined) {
      list.push({
        id: 'settings',
        label: 'Settings',
        description: 'Camera, vibration and sound',
        minor: true,
        run: () => {
          shell.showSettings();
        },
      });
    }
    // Volume and vibration may be wanted before anything is played. The rest can wait.
    if (!isFreeRoamOpen) return list;
    if (changeCharacter !== undefined) {
      list.push({
        id: 'character',
        label: 'Your character',
        description: 'Face, hair, clothes, and a shirt of your own making',
        minor: true,
        run: () => {
          void pickCharacter(changeCharacter);
        },
      });
    }
    list.push({
      id: 'controls',
      label: 'Controls',
      description: 'What every button does',
      minor: true,
      run: () => {
        shell.showControls();
      },
    });
    return list;
  };

  const pickCharacter = async (change: () => Promise<unknown>): Promise<void> => {
    // The picker is a screen of its own under this one. Its controller reader opens after ours
    // and so takes over by itself.
    shell.root.style.visibility = 'hidden';
    try {
      await change();
    } catch (error: unknown) {
      console.error('The character picker failed.', error);
    }
    shell.root.style.visibility = '';
    shell.showHome('character');
  };

  /** The entry a load was started from. */
  const homeEntry = ({ mode, startOver }: MenuChoice): string =>
    !startOver ? mode : mode === 'career' ? 'careerOver' : 'startOver';

  const showFailure = (choice: MenuChoice, error: unknown): void => {
    const node = menuElement('div', 'gfm-page gfm-load');
    const actions = menuElement('div', 'gfm-actions');
    const back = (): void => {
      shell.showHome(choice.mode);
    };
    const again = menuButton('Try again', 'gfm-button gfm-go', () => {
      startLoading(choice);
    });
    const leave = menuButton('Back to the menu', 'gfm-button', back);
    leave.dataset['menuBack'] = '';
    actions.append(again, leave);
    const reason = menuElement(
      'p',
      'gfm-sub',
      error instanceof Error && error.message !== '' ? error.message : 'Nothing said why.',
    );
    reason.style.overflowWrap = 'anywhere';
    const message = menuElement('div');
    message.setAttribute('role', 'alert');
    message.append(menuElement('h2', '', `${MODE_NAMES[choice.mode]} did not load`), reason);
    node.append(message, actions);
    shell.showPage({ node, focus: again, onBack: back });
  };

  const startLoading = (choice: MenuChoice): void => {
    const mine = new AbortController();
    attempt = mine;

    const node = menuElement('div', 'gfm-load');
    const status = menuElement('div', 'gfm-status');
    const label = menuElement('span', '', 'Getting ready');
    label.setAttribute('role', 'status');
    const figures = menuElement('span');
    status.append(label, figures);
    const track = menuElement('div', 'gfm-track');
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', `Loading ${MODE_NAMES[choice.mode]}`);
    track.dataset['unknown'] = '';
    const bar = menuElement('div', 'gfm-bar');
    track.append(bar);
    const actions = menuElement('div', 'gfm-actions');
    const cancel = (): void => {
      attempt = null;
      mine.abort();
      shell.showHome(homeEntry(choice));
    };
    const cancelButton = menuButton('Cancel', 'gfm-button', cancel);
    cancelButton.dataset['menuBack'] = '';
    actions.append(cancelButton);
    node.append(menuElement('h2', '', MODE_NAMES[choice.mode]), status, track, actions);
    shell.showPage({ node, focus: cancelButton, onBack: cancel });

    const report = (progress: LoadProgress): void => {
      if (attempt !== mine) {
        return;
      }
      if (label.textContent !== progress.label) {
        label.textContent = progress.label;
      }
      const { fraction, text } = loadFigures(progress);
      figures.textContent = text;
      if (fraction === null) {
        track.dataset['unknown'] = '';
        track.removeAttribute('aria-valuenow');
        bar.style.width = '';
      } else {
        delete track.dataset['unknown'];
        track.setAttribute('aria-valuenow', String(Math.floor(fraction * 100)));
        bar.style.width = `${(fraction * 100).toFixed(1)}%`;
      }
    };

    const run = async (): Promise<void> => {
      // Building a world holds the page still, so the screen saying so has to be up first.
      await painted();
      if (attempt !== mine) {
        return;
      }
      try {
        await load(choice, report, mine.signal);
      } catch (error: unknown) {
        if (attempt === mine) {
          attempt = null;
          console.error(`Loading ${choice.mode} failed.`, error);
          showFailure(choice, error);
        }
        return;
      }
      if (attempt === mine) {
        attempt = null;
        shell.dispose(true);
        resolveChosen(choice);
      }
    };
    void run();
  };

  const shell = createMenuShell({
    container: options.container ?? document.body,
    label: 'Upstart main menu',
    variant: 'main',
    backdrop: peopled(createSkyline(options.nowMs ?? Date.now()), options.stage),
    home: () => {
      // Once the shell has built the list, and before anything is drawn.
      queueMicrotask(() => {
        const progress = options.progress?.() ?? NOTHING_PLAYED;
        dressMenu(shell.root, (id) => entryLook(id, progress));
      });
      return { heading: 'Upstart', items: items() };
    },
    ...(settings === undefined ? {} : { settings }),
    ...(options.onFeedback === undefined ? {} : { onFeedback: options.onFeedback }),
    ...(options.reduceMotion === undefined ? {} : { reduceMotion: options.reduceMotion }),
  });
  if (options.startWith === undefined) {
    shell.showHome(options.initial ?? 'career');
  } else {
    startLoading(options.startWith);
  }

  return {
    chosen,
    dispose(): void {
      const running = attempt;
      attempt = null;
      running?.abort();
      shell.dispose();
    },
  };
}
