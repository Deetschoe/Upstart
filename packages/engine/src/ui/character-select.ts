/**
 * The first-run screen: a name, a base character, and a custom paint job.
 *
 * Shown before the world exists, with no camera, no microphone and no network in sight —
 * the permission conversation belongs where the permission is used (`media-consent.ts`),
 * and the picker must never mention either. The preview is a real render of the real
 * GLB: what you see on this screen is byte-for-byte what everyone else will see in the
 * street, because both come from `AVATAR_CHARACTER_URLS` and the same tint slots.
 *
 * A "custom character" here is a base body plus per-material colours — the five tint
 * slots the appearance contract defines. The five-VRM picker the goal document describes
 * needs five cleared licences before it needs any code (01 Step 2); this screen is built
 * so those slot in as more entries when they exist.
 *
 * On a later visit the stored identity skips the screen entirely — the same behaviour
 * the name overlay had, and what lets a browser test seed `localStorage` and go straight
 * to the world. `?select=1` forces the screen back up to change character.
 */

import {
  Color,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import type { Material } from 'three';

import type { AvatarAppearance, AvatarId } from '@grandfun/shared';
import {
  AVATAR_IDS,
  AVATAR_TINT_SLOTS,
  isAvatarAppearance,
  sanitisePlayerName,
} from '@grandfun/shared';

import {
  AVATAR_CHARACTER_URLS,
  AVATAR_DISPLAY_NAMES,
  collectMaterialSlots,
} from '../character/appearance.js';
import { createAnimator } from '../character/animator.js';
import type { Animator } from '../character/animator.js';
import { loadCharacter } from '../character/loader.js';
import type { LoadedCharacter } from '../character/loader.js';

const IDENTITY_STORAGE_KEY = 'grandfun.identity';
/** The multiplayer overlay's old key, kept as a name prefill so nobody retypes theirs. */
const LEGACY_NAME_KEY = 'grandfun.playerName';

/**
 * What each tint slot paints on the shipped characters, in traversal order — established
 * by painting each slot and looking, because the exporter's material names
 * (`Material_2.002`) name nothing.
 */
const SLOT_LABELS: readonly string[] = Object.freeze(['Shirt', 'Shoes', 'Hair', 'Pants', 'Skin']);

const PREVIEW_WIDTH = 380;
const PREVIEW_HEIGHT = 480;

export interface PlayerIdentity {
  readonly name: string;
  readonly appearance: AvatarAppearance;
}

export function readStoredIdentity(): PlayerIdentity | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(IDENTITY_STORAGE_KEY) ?? 'null');
    if (typeof raw === 'object' && raw !== null) {
      const record = raw as Record<string, unknown>;
      const name = sanitisePlayerName(record['name']);
      if (name !== null && isAvatarAppearance(record['appearance'])) {
        return { name, appearance: record['appearance'] };
      }
    }
    // A name stored by the pre-picker overlay still skips the screen — the second visit
    // must not cost a returning player their auto-join, and `?select=1` reopens it.
    const legacy = sanitisePlayerName(localStorage.getItem(LEGACY_NAME_KEY));
    if (legacy !== null) {
      return {
        name: legacy,
        appearance: { avatarId: 'male', tints: [null, null, null, null, null] },
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredIdentity(identity: PlayerIdentity): void {
  try {
    localStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(identity));
    localStorage.setItem(LEGACY_NAME_KEY, identity.name);
  } catch {
    // Private mode: the player types again next time, which is fine.
  }
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.style.cssText = style;
  return node;
}

/**
 * Show the picker and resolve with the chosen identity. The caller decides whether a
 * stored identity skips it (`readStoredIdentity`); this function always shows the UI.
 */
export function showCharacterSelect(prefill: PlayerIdentity | null): Promise<PlayerIdentity> {
  return new Promise<PlayerIdentity>((resolve) => {
    const backdrop = element(
      'div',
      [
        'position:fixed',
        'inset:0',
        'z-index:20',
        'display:grid',
        'place-items:center',
        'background:#0f1420',
        "font:500 14px/1.5 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif",
        'color:#e8edf7',
      ].join(';'),
    );

    const card = element(
      'div',
      'display:flex;gap:28px;align-items:stretch;max-width:860px;padding:24px',
    );

    // ---- left column: the form -------------------------------------------

    const form = element(
      'form',
      'display:flex;flex-direction:column;gap:14px;width:300px;justify-content:center',
    );

    const title = element('h1', 'margin:0;font-size:22px;font-weight:700');
    title.textContent = 'Who are you?';

    const nameLabel = element('label', 'opacity:0.75');
    nameLabel.textContent = 'Your name';
    nameLabel.htmlFor = 'grandfun-name';
    const nameInput = element(
      'input',
      [
        'padding:10px 12px',
        'border-radius:6px',
        'border:1px solid rgba(232,237,247,0.25)',
        'background:rgba(255,255,255,0.06)',
        'color:inherit',
        'font:inherit',
      ].join(';'),
    );
    nameInput.id = 'grandfun-name';
    nameInput.maxLength = 32;
    nameInput.autocomplete = 'off';
    nameInput.value = prefill?.name ?? '';

    const nameReason = element('div', 'color:#e0a53f;font-size:12px;min-height:16px');

    const baseLabel = element('div', 'opacity:0.75');
    baseLabel.textContent = 'Character';
    const baseRow = element('div', 'display:flex;gap:8px');
    const baseButtons = new Map<AvatarId, HTMLButtonElement>();

    const tintLabel = element('div', 'opacity:0.75');
    tintLabel.textContent = 'Make it yours';
    const tintGrid = element('div', 'display:grid;grid-template-columns:1fr 1fr;gap:6px 14px');
    const tintInputs: HTMLInputElement[] = [];

    const resetButton = element(
      'button',
      [
        'padding:6px 10px',
        'border-radius:6px',
        'border:0',
        'background:rgba(232,237,247,0.12)',
        'color:inherit',
        'font:inherit',
        'cursor:pointer',
        'align-self:flex-start',
      ].join(';'),
    );
    resetButton.type = 'button';
    resetButton.textContent = 'Reset colours';

    const joinButton = element(
      'button',
      [
        'padding:12px',
        'border-radius:6px',
        'border:0',
        'background:#5ec27a',
        'color:#0f1420',
        'font:inherit',
        'font-weight:700',
        'cursor:pointer',
      ].join(';'),
    );
    joinButton.type = 'submit';
    joinButton.textContent = 'Join San Francisco';

    form.append(
      title,
      nameLabel,
      nameInput,
      nameReason,
      baseLabel,
      baseRow,
      tintLabel,
      tintGrid,
      resetButton,
      joinButton,
    );

    // ---- right column: the live preview ----------------------------------

    const previewWrap = element(
      'div',
      [
        'width:' + String(PREVIEW_WIDTH) + 'px',
        'height:' + String(PREVIEW_HEIGHT) + 'px',
        'border-radius:12px',
        'background:radial-gradient(ellipse at 50% 30%, #223047 0%, #141b29 70%)',
        'box-shadow:inset 0 0 0 1px rgba(232,237,247,0.12)',
        'display:grid',
        'place-items:center',
        'overflow:hidden',
      ].join(';'),
    );
    const previewNote = element('div', 'opacity:0.6');
    previewNote.textContent = 'Loading character…';
    previewWrap.append(previewNote);

    card.append(form, previewWrap);
    backdrop.append(card);
    document.body.append(backdrop);
    nameInput.focus();

    // ---- preview scene ----------------------------------------------------

    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(PREVIEW_WIDTH, PREVIEW_HEIGHT);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const scene = new Scene();
    // The same cheap lighting philosophy as the game: one hemisphere for fill, one
    // directional for shape. No shadows on a menu.
    scene.add(new HemisphereLight(0xdfe8ff, 0x2a2f3a, 1.1));
    const key = new DirectionalLight(0xffffff, 1.6);
    key.position.set(1.5, 2.5, 2);
    scene.add(key);
    const camera = new PerspectiveCamera(35, PREVIEW_WIDTH / PREVIEW_HEIGHT, 0.1, 20);
    camera.position.set(0, 1.25, 3.2);
    camera.lookAt(0, 0.95, 0);

    interface PreviewCharacter {
      readonly loaded: LoadedCharacter;
      readonly animator: Animator;
      readonly slots: Material[];
      readonly authored: Color[];
    }

    const characters = new Map<AvatarId, PreviewCharacter>();
    const failed = new Set<AvatarId>();
    let selectedBase: AvatarId = prefill?.appearance.avatarId ?? 'male';
    /** The player's chosen colours; null = keep the authored one. Shared across bases. */
    const tints: (string | null)[] = Array.from({ length: AVATAR_TINT_SLOTS }, (_, index) => {
      const stored = prefill?.appearance.tints[index];
      return stored ?? null;
    });
    let disposed = false;

    const applyTints = (character: PreviewCharacter): void => {
      character.slots.forEach((material, index) => {
        if (!('color' in material)) return;
        const color = (material as { color: Color }).color;
        const tint = tints[index] ?? null;
        const authored = character.authored[index];
        if (tint !== null) color.set(tint);
        else if (authored !== undefined) color.copy(authored);
      });
    };

    const syncSwatches = (character: PreviewCharacter): void => {
      tintInputs.forEach((input, index) => {
        const tint = tints[index] ?? null;
        const authored = character.authored[index];
        input.value = tint ?? (authored !== undefined ? `#${authored.getHexString()}` : '#888888');
      });
    };

    const showBase = (avatarId: AvatarId): void => {
      selectedBase = avatarId;
      for (const [id, button] of baseButtons) {
        button.style.boxShadow =
          id === avatarId ? 'inset 0 0 0 2px #5ec27a' : 'inset 0 0 0 1px rgba(232,237,247,0.25)';
      }
      for (const [id, character] of characters) {
        character.loaded.root.visible = id === avatarId;
      }
      const current = characters.get(avatarId);
      if (current !== undefined) {
        applyTints(current);
        syncSwatches(current);
        return;
      }
      if (failed.has(avatarId)) return;
      void loadCharacter({ url: AVATAR_CHARACTER_URLS[avatarId], label: `${avatarId} preview` })
        .then((loaded) => {
          if (disposed) return;
          previewNote.remove();
          const slots = collectMaterialSlots(loaded.root);
          const character: PreviewCharacter = {
            loaded,
            animator: createAnimator(loaded.root, loaded.clips),
            slots,
            authored: slots.map((material) =>
              'color' in material ? (material as { color: Color }).color.clone() : new Color(),
            ),
          };
          characters.set(avatarId, character);
          loaded.root.visible = avatarId === selectedBase;
          scene.add(loaded.root);
          if (avatarId === selectedBase) {
            applyTints(character);
            syncSwatches(character);
          }
        })
        .catch(() => {
          failed.add(avatarId);
          previewNote.textContent = 'Preview unavailable — the character will still load in game.';
          if (previewNote.parentElement === null) previewWrap.append(previewNote);
        });
    };

    for (const avatarId of AVATAR_IDS) {
      const button = element(
        'button',
        [
          'flex:1',
          'padding:10px',
          'border-radius:8px',
          'border:0',
          'background:rgba(255,255,255,0.06)',
          'color:inherit',
          'font:inherit',
          'font-weight:600',
          'cursor:pointer',
        ].join(';'),
      );
      button.type = 'button';
      button.textContent = AVATAR_DISPLAY_NAMES[avatarId];
      button.setAttribute('aria-label', `Choose ${AVATAR_DISPLAY_NAMES[avatarId]}`);
      button.addEventListener('click', () => showBase(avatarId));
      baseButtons.set(avatarId, button);
      baseRow.append(button);
    }

    for (let index = 0; index < AVATAR_TINT_SLOTS; index += 1) {
      const label = element(
        'label',
        'display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px',
      );
      // Native colour input over any picker widget: it is the platform's own dialog,
      // keyboard accessible, and costs zero bytes of ours.
      const input = document.createElement('input');
      input.type = 'color';
      input.style.cssText =
        'width:34px;height:26px;border:0;border-radius:4px;background:none;cursor:pointer';
      const text = document.createElement('span');
      text.textContent = SLOT_LABELS[index] ?? `Slot ${String(index + 1)}`;
      label.append(input, text);
      input.addEventListener('input', () => {
        tints[index] = input.value;
        const current = characters.get(selectedBase);
        if (current !== undefined) applyTints(current);
      });
      tintInputs.push(input);
      tintGrid.append(label);
    }

    resetButton.addEventListener('click', () => {
      tints.fill(null);
      const current = characters.get(selectedBase);
      if (current !== undefined) {
        applyTints(current);
        syncSwatches(current);
      }
    });

    // ---- validation -------------------------------------------------------

    const validate = (): void => {
      const raw = nameInput.value;
      const sanitised = sanitisePlayerName(raw);
      const empty = raw.trim().length === 0;
      joinButton.disabled = sanitised === null;
      joinButton.style.opacity = sanitised === null ? '0.5' : '1';
      nameReason.textContent = empty
        ? ''
        : sanitised === null
          ? 'Names are 1–32 visible characters.'
          : '';
    };
    nameInput.addEventListener('input', validate);
    validate();

    // ---- frame loop -------------------------------------------------------

    let lastMs = performance.now();
    let frame = 0;
    const tick = (nowMs: number): void => {
      if (disposed) return;
      const deltaS = Math.min(0.1, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      const current = characters.get(selectedBase);
      if (current !== undefined) {
        current.loaded.root.rotation.y += deltaS * 0.5;
        current.animator.update(deltaS, 0);
      }
      renderer.render(scene, camera);
      frame = requestAnimationFrame(tick);
    };
    previewWrap.append(renderer.domElement);
    frame = requestAnimationFrame(tick);
    showBase(selectedBase);

    // ---- submit -----------------------------------------------------------

    form.addEventListener('submit', (event: SubmitEvent) => {
      event.preventDefault();
      const name = sanitisePlayerName(nameInput.value);
      if (name === null) return;
      const appearance: AvatarAppearance = {
        avatarId: selectedBase,
        tints: [...tints],
      };
      const identity: PlayerIdentity = { name, appearance };
      writeStoredIdentity(identity);

      disposed = true;
      cancelAnimationFrame(frame);
      for (const character of characters.values()) {
        character.animator.dispose();
        character.loaded.root.traverse((node) => {
          if (
            'geometry' in node &&
            typeof (node as { geometry?: { dispose?: () => void } }).geometry?.dispose ===
              'function'
          ) {
            (node as { geometry: { dispose: () => void } }).geometry.dispose();
          }
        });
        for (const material of character.slots) material.dispose();
      }
      renderer.dispose();
      backdrop.remove();
      resolve(identity);
    });
  });
}
