/**
 * The menu over a game in progress. The main menu's look and its input, on a dimmed view of
 * where the player is standing.
 *
 * It does not stop the world, because it cannot know whether the world may stop: alone it can,
 * with other players in it it cannot. {@link PauseMenuOptions.onOpenChange} is where the
 * caller decides, and where it hands its own keyboard over.
 */

import { uiSound } from '../audio/ui-sound.js';
import type { IconName } from './icons.js';
import { createInviteCard, type InviteLink } from './invite-card.js';
import { dressMenu, type EntryLook } from './menu-dress.js';
import type { MenuDevice, MenuFeedback } from './menu-pad.js';
import { MODE_NAMES, type GameMode } from './main-menu.js';
import {
  createMenuShell,
  menuButton,
  menuElement,
  type MenuItem,
  type MenuSettings,
  type MenuShell,
} from './menu-view.js';

/** An entry only one mode has: "Restart chapter", "Return to street". */
export interface PauseEntry {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  /** Runs after the menu has closed, or as the card with its link opens. */
  run(): void;
  /** The entry is a link to give away: it opens a card with it instead of closing the menu. */
  readonly invite?: InviteLink;
  /** Asked first, for anything that cannot be taken back. */
  readonly confirm?: { readonly title: string; readonly body: string; readonly accept: string };
}

export interface PauseMenuOptions {
  /** Defaults to `document.body`. */
  readonly container?: HTMLElement;
  readonly mode: () => GameMode;
  /** The line under "Paused". Defaults to the name of the mode. */
  readonly subheading?: () => string;
  /** Read each time the menu opens. */
  readonly entries?: () => readonly PauseEntry[];
  readonly settings?: MenuSettings;
  readonly onOpenChange?: (open: boolean) => void;
  /** Runs after the menu has closed. */
  readonly onQuit: () => void;
  /** Asked before quitting, for a mode that would lose something. */
  readonly quitConfirm?: () => PauseEntry['confirm'];
  readonly onFeedback?: (kind: MenuFeedback, device: MenuDevice) => void;
  /** Read each time the menu opens. */
  readonly reduceMotion?: () => boolean;
}

export interface PauseMenu {
  readonly open: boolean;
  setOpen(open: boolean): void;
  dispose(): void;
}

/** The picture and the one or two words of every entry the game has. */
const TILES: Readonly<Record<string, readonly [icon: IconName, name: string]>> = Object.freeze({
  resume: ['play', 'Resume'],
  invite: ['people', 'Invite'],
  talk: ['talk', 'Talk'],
  hush: ['talk', 'Mic off'],
  car: ['car', 'Bring car'],
  city: ['map', 'Whole city'],
  retry: ['again', 'Try again'],
  again: ['flag', 'From the start'],
  skip: ['skip', 'Skip'],
  ending: ['star', 'Ending'],
  controls: ['pad', 'Controls'],
  settings: ['gear', 'Settings'],
  quit: ['leave', 'Main menu'],
});

/** An entry nobody drew a picture for still gets a tile, under its own name. */
export function pauseLook(id: string, label: string): EntryLook {
  const [icon, name] = (Object.hasOwn(TILES, id) ? TILES[id] : undefined) ?? ['flag', label];
  return { kind: 'tile', icon, name };
}

export function createPauseMenu(options: PauseMenuOptions): PauseMenu {
  const { settings } = options;
  let shell: MenuShell | null = null;

  const close = (): void => {
    if (shell === null) {
      return;
    }
    const closing = shell;
    shell = null;
    closing.dispose();
    options.onOpenChange?.(false);
  };

  const showInvite = (entry: PauseEntry, invite: InviteLink) => (): void => {
    entry.run();
    const card = createInviteCard({
      invite,
      onSound: (sound) => {
        uiSound.play(
          sound === 'denied' ? 'uiDenied' : sound === 'copied' ? 'filterPop' : 'friendPing',
        );
      },
    });
    const node = menuElement('div', 'gfm-page gfm-invite');
    const goBack = (): void => {
      shell?.showHome();
    };
    const back = menuButton('Back', 'gfm-button', goBack);
    back.dataset['menuBack'] = '';
    back.style.alignSelf = 'flex-start';
    node.append(
      menuElement('h2', '', entry.label),
      menuElement('p', 'gfm-sub', entry.description),
      card.root,
      back,
    );
    shell?.showPage({ node, focus: card.first, onBack: goBack, dispose: card.dispose });
  };

  const items = (): MenuItem[] => {
    const closeThen = (run: () => void) => (): void => {
      close();
      run();
    };
    const quitConfirm = options.quitConfirm?.();
    return [
      { id: 'resume', label: 'Resume', description: 'Back to the game', run: close },
      ...(options.entries?.() ?? []).map((entry) => ({
        ...entry,
        run:
          entry.invite === undefined
            ? closeThen(() => {
                entry.run();
              })
            : showInvite(entry, entry.invite),
      })),
      {
        id: 'controls',
        label: 'Controls',
        description: 'What every button does',
        run: () => {
          shell?.showControls();
        },
      },
      ...(settings === undefined
        ? []
        : [
            {
              id: 'settings',
              label: 'Settings',
              description: 'Camera, vibration and sound',
              run: () => {
                shell?.showSettings();
              },
            },
          ]),
      {
        id: 'quit',
        label: 'Quit to main menu',
        description: 'Leave here and choose somewhere else',
        minor: true,
        ...(quitConfirm === undefined ? {} : { confirm: quitConfirm }),
        run: closeThen(options.onQuit),
      },
    ];
  };

  const show = (): void => {
    if (shell !== null) {
      return;
    }
    if (document.pointerLockElement !== null) {
      // A locked pointer cannot point at a menu.
      document.exitPointerLock();
    }
    const reduceMotion = options.reduceMotion?.();
    const opened = createMenuShell({
      container: options.container ?? document.body,
      label: 'Paused',
      variant: 'pause',
      home: () => {
        const list = items();
        // Once the shell has built the list, and before anything is drawn.
        queueMicrotask(() => {
          dressMenu(opened.root, (id) =>
            pauseLook(id, list.find((item) => item.id === id)?.label ?? ''),
          );
        });
        return {
          heading: 'Paused',
          subheading: options.subheading?.() ?? MODE_NAMES[options.mode()],
          items: list,
        };
      },
      ...(settings === undefined ? {} : { settings }),
      onHomeBack: close,
      onOptions: close,
      ...(options.onFeedback === undefined ? {} : { onFeedback: options.onFeedback }),
      ...(reduceMotion === undefined ? {} : { reduceMotion }),
    });
    shell = opened;
    options.onOpenChange?.(true);
    opened.showHome('resume');
  };

  return {
    get open(): boolean {
      return shell !== null;
    },

    setOpen(open: boolean): void {
      if (open) {
        show();
      } else {
        close();
      }
    },

    dispose: close,
  };
}

export interface PauseKeyOptions {
  /** The canvas the follow camera locks the pointer to. */
  readonly canvas: HTMLElement;
  /**
   * Whether `Escape` should pause right now. False while anything else is open that `Escape`
   * or the mouse belongs to: chat, the inventory, the map, the builder, the settings panel.
   */
  readonly canPause: () => boolean;
  readonly onPause: () => void;
}

/**
 * `Escape`, which reaches a game two different ways.
 *
 * With the mouse captured, the browser takes the key for itself: it frees the pointer and never
 * tells the page a key was pressed. The freed pointer is the only sign, so that is what is
 * watched for, and `canPause` tells it apart from the times the game let go on purpose. With
 * the mouse free — anyone on a controller — it is an ordinary key press.
 *
 * @returns Stops listening.
 */
export function watchPauseKey(options: PauseKeyOptions): () => void {
  const { canvas, canPause, onPause } = options;
  let locked = document.pointerLockElement === canvas;

  const onLockChange = (): void => {
    const was = locked;
    locked = document.pointerLockElement === canvas;
    if (was && !locked && canPause()) {
      onPause();
    }
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (
      event.code === 'Escape' &&
      !event.repeat &&
      // Something else has already closed itself on this press.
      !event.defaultPrevented &&
      document.pointerLockElement === null &&
      canPause()
    ) {
      event.preventDefault();
      onPause();
    }
  };
  document.addEventListener('pointerlockchange', onLockChange);
  window.addEventListener('keydown', onKeyDown);
  return () => {
    document.removeEventListener('pointerlockchange', onLockChange);
    window.removeEventListener('keydown', onKeyDown);
  };
}
