/**
 * The menu over a game in progress. The main menu's look and its input, on a dimmed view of
 * where the player is standing.
 *
 * It does not stop the world, because it cannot know whether the world may stop: alone it can,
 * with other players in it it cannot. {@link PauseMenuOptions.onOpenChange} is where the
 * caller decides, and where it hands its own keyboard over.
 */

import type { MenuDevice, MenuFeedback } from './menu-pad.js';
import { MODE_NAMES, type GameMode } from './main-menu.js';
import { createMenuShell, type MenuItem, type MenuSettings, type MenuShell } from './menu-view.js';

/** An entry only one mode has: "Restart chapter", "Return to street". */
export interface PauseEntry {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  /** Runs after the menu has closed. */
  run(): void;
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
        run: closeThen(() => {
          entry.run();
        }),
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
    shell = createMenuShell({
      container: options.container ?? document.body,
      label: 'Paused',
      variant: 'pause',
      home: () => ({
        heading: 'Paused',
        subheading: options.subheading?.() ?? MODE_NAMES[options.mode()],
        items: items(),
      }),
      ...(settings === undefined ? {} : { settings }),
      onHomeBack: close,
      onOptions: close,
      ...(options.onFeedback === undefined ? {} : { onFeedback: options.onFeedback }),
      ...(reduceMotion === undefined ? {} : { reduceMotion }),
    });
    options.onOpenChange?.(true);
    shell.showHome('resume');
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
