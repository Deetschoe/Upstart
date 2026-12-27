/**
 * Keeps the frame rate by giving up a little sharpness, and gives it back when it can.
 *
 * ```ts
 * const quality = createAdaptiveQuality({ renderer, settings: pictureQuality(), redraw });
 * const detach = runtime.onFrame(quality.frame);
 * quality.start(); // once the player is playing
 * ```
 *
 * Only the resolution moves. The shadow map stays as it is: it covers 1.4 km with a handful of
 * casters in it, so a smaller one saves almost nothing and turns the player's shadow into a blot.
 *
 * Call it from the frame loop before the world is drawn. Resizing clears the canvas, and a
 * canvas cleared after the draw is one black frame.
 */

import type { PictureQuality } from '../ui/picture-quality.js';
import { createQualityGovernor, qualitySteps } from './quality-steps.js';

/** The part of a `WebGLRenderer` this needs. */
export interface PixelRatioTarget {
  getPixelRatio(): number;
  setPixelRatio(ratio: number): void;
}

export interface AdaptiveQualityOptions {
  readonly renderer: PixelRatioTarget;
  readonly settings: Pick<PictureQuality, 'mode' | 'onChange'>;
  /**
   * Draws the world once more. A paused game calls no frame listeners, so a choice made in the
   * pause menu is applied on the spot, and resizing has just cleared the canvas behind it.
   */
  readonly redraw: () => void;
}

export interface AdaptiveQuality {
  /** The ratio in force. */
  readonly pixelRatio: number;
  /** Bound, so it can be handed over as a listener. */
  readonly frame: (deltaS: number) => void;
  /**
   * Begins judging frames. Not before: frames drawn while the world is being built are slow
   * whatever the resolution, and a player would start with a softer picture for no reason.
   */
  start(): void;
  dispose(): void;
}

export function createAdaptiveQuality(options: AdaptiveQualityOptions): AdaptiveQuality {
  const { renderer, settings, redraw } = options;
  const steps = qualitySteps(renderer.getPixelRatio());
  const governor = createQualityGovernor(steps.length);
  let judging = false;

  function wanted(): number {
    const step =
      settings.mode === 'auto' ? governor.step : settings.mode === 'fast' ? steps.length - 1 : 0;
    return steps[step] ?? 1;
  }

  function apply(): boolean {
    const ratio = wanted();
    if (ratio === renderer.getPixelRatio()) {
      return false;
    }
    renderer.setPixelRatio(ratio);
    return true;
  }

  const stop = settings.onChange(() => {
    governor.reset();
    if (apply()) {
      redraw();
    }
  });
  // Nothing has been drawn yet, so there is nothing to redraw.
  apply();

  return {
    get pixelRatio(): number {
      return wanted();
    },
    frame(deltaS: number): void {
      // No redraw: the world is drawn right after this.
      if (judging && settings.mode === 'auto' && governor.sample(deltaS)) {
        apply();
      }
    },
    start(): void {
      judging = true;
    },
    dispose: stop,
  };
}
