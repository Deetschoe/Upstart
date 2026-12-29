/** The Settings app: what is behind the icons, and how the phone rings. Each is what it shows. */

import { PHONE_RINGS, playPhoneSound, playRing, type PhoneRing } from '../audio/phone-sound.js';
import { el } from '../places/panel.js';
import { icon, type IconName } from '../ui/icons.js';
import { addStyle } from '../ui/paper.js';
import { bandOf, type PhoneAppView } from './phone-app.js';
import { popIn } from './phone-motion.js';
import { WALLPAPERS, type PhonePrefs } from './phone-prefs.js';
import { wallpaper, WALLPAPER_NAMES } from './phone-wallpapers.js';
import type { WallSky } from './phone-light.js';
import { FIELD, HAIR, SCREEN, TINT } from './phone-paint.js';

const STYLE_ID = 'upstart-phone-settings-style';

const STYLE = `
.gps{position:absolute;inset:0;padding:var(--gph-top) 0 var(--gph-foot);display:flex;flex-direction:column}
.gps-body{flex:1;min-height:0;overflow-y:auto;padding:16px 16px 20px;scrollbar-width:none}
.gps-body h3{display:flex;align-items:center;gap:8px;margin:0 0 11px;font-size:16px;font-weight:700}
.gps-body h3 .up-icon{line-height:0}
.gps-walls{display:grid;grid-template-columns:repeat(4,1fr);gap:11px;margin-bottom:24px}
.gfp .gps-wall{position:relative;aspect-ratio:9/17;padding:0;border-radius:13px;overflow:hidden;background:${FIELD};box-shadow:0 0 0 1px ${HAIR};line-height:0}
.gps-wall svg{width:100%;height:100%}
.gfp .gps-wall[aria-checked=true]{box-shadow:0 0 0 3px ${SCREEN},0 0 0 6px ${TINT}}
.gps-wall em{position:absolute;left:50%;bottom:7px;display:none;place-items:center;width:26px;height:26px;margin-left:-13px;border-radius:50%;background:${TINT};color:${SCREEN}}
.gps-wall[aria-checked=true] em{display:grid}
.gps-rings{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.gfp .gps-ring{display:flex;flex-direction:column;align-items:center;gap:6px;padding:2px 0;border-radius:14px;background:none;font-size:13.5px;font-weight:600}
.gps-ring i{display:grid;place-items:center;width:54px;height:54px;border-radius:50%;background:${FIELD};line-height:0}
.gps-ring:hover i{background:#e1e5ec}
.gps-ring[aria-checked=true] i{background:${TINT};color:#fff}
@media (max-height:640px){.gps-body{padding-top:11px}.gps-body h3{margin-bottom:8px}.gps-walls{margin-bottom:14px}.gfp .gps-wall{aspect-ratio:9/13}}
`;

const RINGS: Readonly<Record<PhoneRing, { readonly icon: IconName; readonly label: string }>> =
  Object.freeze({
    blocks: { icon: 'blocks', label: 'Blocks' },
    bells: { icon: 'bell', label: 'Bells' },
    foghorn: { icon: 'horn', label: 'Horn' },
    none: { icon: 'bellOff', label: 'Silent' },
  });

export interface PhoneSettingsOptions {
  readonly prefs: PhonePrefs;
  readonly sky: () => WallSky;
  /** The wallpaper is another. */
  readonly onChange: () => void;
}

export function addSettingsStyle(): void {
  addStyle(STYLE_ID, STYLE);
}

export function createPhoneSettings(options: PhoneSettingsOptions): PhoneAppView {
  const { prefs, sky, onChange } = options;
  addSettingsStyle();
  const root = el('div', 'gps');
  const body = el('div', 'gps-body');

  function headed(name: IconName, text: string): HTMLElement {
    const heading = el('h3');
    heading.append(icon(name, 21), text);
    return heading;
  }
  function group(className: string, says: string, buttons: readonly HTMLElement[]): HTMLElement {
    const box = el('div', className);
    box.setAttribute('role', 'radiogroup');
    box.setAttribute('aria-label', says);
    box.append(...buttons);
    return box;
  }
  const radio = (className: string, says: string): HTMLButtonElement => {
    const button = el('button', className);
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', says);
    return button;
  };

  const walls = WALLPAPERS.map((name) => {
    const button = radio('gps-wall', WALLPAPER_NAMES[name]);
    button.innerHTML = wallpaper(name, sky());
    const tick = el('em');
    tick.append(icon('check', 18));
    button.append(tick);
    button.addEventListener('click', () => {
      prefs.setWallpaper(name);
      playPhoneSound('mark');
      mark();
      popIn(tick);
      onChange();
    });
    return { name, button };
  });
  const rings = PHONE_RINGS.map((name) => {
    const { icon: picture, label } = RINGS[name];
    const button = radio('gps-ring', label);
    const face = el('i');
    face.append(icon(picture, 28));
    button.append(face, label);
    button.addEventListener('click', () => {
      prefs.setRing(name);
      playRing(name);
      mark();
      popIn(face);
    });
    return { name, button };
  });

  function mark(): void {
    for (const { name, button } of walls) {
      button.setAttribute('aria-checked', String(name === prefs.wallpaper));
    }
    for (const { name, button } of rings) {
      button.setAttribute('aria-checked', String(name === prefs.ring));
    }
  }

  body.append(
    headed('picture', 'Wallpaper'),
    group(
      'gps-walls',
      'Wallpaper',
      walls.map(({ button }) => button),
    ),
    headed('bell', 'Ring'),
    group(
      'gps-rings',
      'Ring',
      rings.map(({ button }) => button),
    ),
  );
  root.append(bandOf('settings'), body);
  mark();

  return {
    root,
    first: () => walls.find(({ name }) => name === prefs.wallpaper)?.button ?? null,
    dispose(): void {
      root.remove();
    },
  };
}
