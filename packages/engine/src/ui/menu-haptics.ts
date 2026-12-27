/**
 * Vibration for the menu that is up before there is a game.
 *
 * In play the runtime owns the one haptics mixer and calls it once a frame. The main menu has no
 * runtime under it yet, so this keeps a small loop of its own and is thrown away when play starts.
 */
import type { VibrationStrength } from '../input/controller-settings.js';
import { createGamepad } from '../input/gamepad.js';
import { createHaptics } from '../input/haptics.js';
import type { MenuDevice, MenuFeedback } from './menu-pad.js';

export interface MenuHaptics {
  /** Hand this to a menu as its `onFeedback`. A mouse or keyboard stops the buzzing. */
  feedback(kind: MenuFeedback, device: MenuDevice): void;
  /** What a strength feels like, for the row that chooses one. */
  sample(): void;
  dispose(): void;
}

export function createMenuHaptics(strength: () => VibrationStrength): MenuHaptics {
  const gamepad = createGamepad();
  const haptics = createHaptics({ device: () => gamepad.device, strength });
  let inHand = false;
  let handle = requestAnimationFrame(function tick(): void {
    handle = requestAnimationFrame(tick);
    // Only to learn which controller there is. The menu reads the buttons itself.
    gamepad.sample('menu');
    haptics.update(null, inHand);
  });

  return {
    feedback(kind, device): void {
      inHand = device === 'pad';
      haptics.play(kind === 'move' || kind === 'denied' ? 'menuMove' : 'menuConfirm');
    },
    sample(): void {
      haptics.play('sample');
    },
    dispose(): void {
      cancelAnimationFrame(handle);
      haptics.dispose();
    },
  };
}
