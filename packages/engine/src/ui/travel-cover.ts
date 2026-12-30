/** The picture over the world while it is swapped for another part of itself. */

import { INK, inkVeil, PAPER } from './paper.js';

export interface TravelCover {
  show(label: string): void;
  /** 0..1, or `null` when the size of the download is not known. */
  progress(fraction: number | null): void;
  hide(): void;
  dispose(): void;
}

export const COVER_FADE_MS = 250;

export function createTravelCover(mount: HTMLElement): TravelCover {
  const root = document.createElement('div');
  root.setAttribute('role', 'status');
  root.style.cssText =
    'position:absolute;inset:0;z-index:60;display:none;flex-direction:column;align-items:center;' +
    'justify-content:center;gap:14px;opacity:0;' +
    `background:${PAPER};color:${INK};` +
    `transition:opacity ${String(COVER_FADE_MS)}ms;font:500 20px system-ui,sans-serif`;
  const label = document.createElement('div');
  const track = document.createElement('div');
  track.style.cssText = `width:220px;height:4px;border-radius:2px;background:${inkVeil(0.18)}`;
  const bar = document.createElement('div');
  bar.style.cssText = `height:100%;width:0;border-radius:2px;background:${INK}`;
  track.append(bar);
  root.append(label, track);
  mount.append(root);
  let timer: ReturnType<typeof setTimeout> | null = null;

  return {
    show(text): void {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      label.textContent = text;
      bar.style.width = '0';
      root.style.display = 'flex';
      // Laid out once while it is clear, or it would be there at once instead of fading in.
      root.getBoundingClientRect();
      root.style.opacity = '1';
    },
    progress(fraction): void {
      bar.style.width = `${String(Math.round((fraction ?? 0) * 100))}%`;
    },
    hide(): void {
      root.style.opacity = '0';
      timer = setTimeout(() => {
        root.style.display = 'none';
      }, COVER_FADE_MS);
    },
    dispose(): void {
      if (timer !== null) clearTimeout(timer);
      root.remove();
    },
  };
}
