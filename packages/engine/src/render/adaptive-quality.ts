/**
 * Keeps the frame rate by giving up a little sharpness, and gives it back when it can.
 *
 * ```ts
 * const quality = createAdaptiveQuality({ picture: film, settings: pictureQuality(), redraw });
 * const detach = runtime.onFrame(quality.frame);
 * quality.start(); // once the player is playing
 * ```
 *
 * Resolution goes first, and past the last of it the effects over the picture. The shadow map stays as it is: it covers 1.4 km with a handful of
 * casters in it, so a smaller one saves almost nothing and turns the player's shadow into a blot.
 *
 * Call it from the frame loop before the world is drawn, so that a change is seen at once.
 */

import type { PictureQuality } from '../ui/picture-quality.js';
import { createQualityGovernor, qualitySteps } from './quality-steps.js';

/** What there is to make softer: the picture of `film.ts`, and never the canvas itself. */
export interface PixelRatioTarget {
  getPixelRatio(): number;
  setPixelRatio(ratio: number): void;
}

export interface AdaptiveQualityOptions {
  readonly picture: PixelRatioTarget;
  /** What there is to turn off once the picture is as soft as it may get, see `film.ts`. */
  readonly effects?: {
    enabled: boolean;
    /** A look with effects of its own gives those up first, one by one. See `FilmLook`. */
    readonly look?: { readonly parts: number; spared: number } | null;
  };
  readonly settings: Pick<PictureQuality, 'mode' | 'onChange'>;
  /**
   * Draws the world once more. A paused game calls no frame listeners, so a choice made in the
   * pause menu is applied on the spot, where it can be compared.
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
  const { picture, settings, redraw, effects } = options;
  const ratios = qualitySteps(picture.getPixelRatio());
  // One step more than there are ratios, at the last of them and without the effects.
  const steps = effects === undefined ? ratios : [...ratios, ratios[ratios.length - 1] ?? 1];
  /** Steps before the first of those, at which only a part of the look is given up. */
  let parts = effects?.look?.parts ?? 0;
  let governor = createQualityGovernor(parts + steps.length);
  let judging = false;

  function wantedStep(): number {
    return settings.mode === 'auto'
      ? governor.step
      : settings.mode === 'fast'
        ? parts + steps.length - 1
        : 0;
  }

  function wanted(): number {
    return steps[Math.max(0, wantedStep() - parts)] ?? 1;
  }

  /** Whether another look is being drawn than a frame ago, which has other things to give up. */
  function isOther(): boolean {
    const now = effects?.look?.parts ?? 0;
    if (now === parts) return false;
    parts = now;
    governor = createQualityGovernor(parts + steps.length);
    return true;
  }

  function apply(): boolean {
    let changed = false;
    if (effects !== undefined) {
      const enabled = wantedStep() - parts < ratios.length;
      changed = enabled !== effects.enabled;
      effects.enabled = enabled;
      const { look } = effects;
      if (look != null) {
        const spared = Math.min(wantedStep(), parts);
        changed ||= spared !== look.spared;
        look.spared = spared;
      }
    }
    const ratio = wanted();
    if (ratio !== picture.getPixelRatio()) {
      picture.setPixelRatio(ratio);
      changed = true;
    }
    return changed;
  }

  const stop = settings.onChange(() => {
    isOther();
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
      if (isOther() || (judging && settings.mode === 'auto' && governor.sample(deltaS))) {
        apply();
      }
    },
    start(): void {
      judging = true;
    },
    dispose: stop,
  };
}
