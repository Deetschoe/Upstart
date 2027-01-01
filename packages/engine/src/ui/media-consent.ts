/**
 * The consent gate for the camera and the microphone — built before anything that
 * needs consent, and the only place either is ever acquired.
 *
 * Rules this file exists to enforce (goals/avatars/02 Step 1, 03 Step 1):
 *
 * - Nothing is prompted for on load, ever. `getUserMedia` runs only inside a click
 *   handler on this panel. A player who never opens the panel never sees a permission
 *   prompt and never downloads a byte of MediaPipe.
 * - Camera and microphone are **two separate decisions**, acquired in two separate
 *   `getUserMedia` calls — a combined call that is denied denies both, and there is no
 *   way to tell afterwards which the player objected to.
 * - Declining is a first-class way to play. Every rejection is named — the fix for
 *   `NotAllowedError` is different from `NotReadableError` — and nothing re-prompts.
 * - Camera off means `track.stop()`, so the hardware light goes out (the tracker owns
 *   that); microphone mute is `enabled = false`, so resuming is instant. Push-to-talk
 *   (`V`) is the default; open mic is its own opt-in.
 * - The `CAM` / `MIC` pills are on whenever the corresponding device is live, and are
 *   not part of the F3 overlay, so they cannot be toggled away.
 *
 * A stored "yes" is a preference, not a permission: it pre-checks the toggle for the
 * next session, but the browser still owns the prompt and the player still clicks.
 */

import { createFaceTracker } from '../face/face-tracker.js';
import type { FaceTracker } from '../face/face-tracker.js';
import { touchMode } from '../input/touch-mode.js';
import { addStyle, BRIDGE, INK, PAPER, PARK, WELL_OVER } from './paper.js';

const STORAGE_KEY = 'upstart.media';

/**
 * Face tracking is built, tested and wired — and switched off, deliberately, until the
 * avatars can actually wear a face (the shipped rigs carry no facial morph targets; see
 * goals/avatars/01's decision record). Flipping this to `true` restores the camera
 * toggle, the `B` key and the CAM pill; nothing else needs to change. While it is
 * `false`, the panel is voice-only and no MediaPipe byte is ever fetched.
 */
export const FACE_TRACKING_ENABLED = false;

/** Named getUserMedia failures, each with its own fix. Anything else gets the fallback. */
const CAMERA_ERRORS: Readonly<Record<string, string>> = Object.freeze({
  NotAllowedError:
    'Camera declined. The avatar plays on without it — re-enable it in site settings if you change your mind.',
  NotFoundError: 'No camera found on this machine.',
  NotReadableError: 'The camera is in use by another app.',
  OverconstrainedError: 'The camera could not provide a small video stream.',
});

const MIC_ERRORS: Readonly<Record<string, string>> = Object.freeze({
  NotAllowedError:
    'Microphone declined. Voice chat stays off — re-enable it in site settings if you change your mind.',
  NotFoundError: 'No microphone found on this machine.',
  NotReadableError: 'The microphone is in use by another app.',
  OverconstrainedError: 'The microphone could not be opened with voice processing.',
});

interface MediaPreferences {
  camera: boolean;
  microphone: boolean;
  openMic: boolean;
}

function readPreferences(): MediaPreferences {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    const record = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    return {
      camera: record['camera'] === true,
      microphone: record['microphone'] === true,
      openMic: record['openMic'] === true,
    };
  } catch {
    return { camera: false, microphone: false, openMic: false };
  }
}

function writePreferences(preferences: MediaPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Private mode. The player decides again next session, which is fine.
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

const PILL_BASE = [
  'padding:3px 10px',
  'border-radius:999px',
  'font-weight:700',
  'font-size:11px',
  'letter-spacing:0.08em',
].join(';');

export interface MediaPanel {
  /** A live tracker after camera opt-in; null when the camera is turned off. */
  onCamera(listener: (tracker: FaceTracker | null) => void): void;
  /** A live microphone stream after mic opt-in; null when it is released. */
  onMicrophone(listener: (stream: MediaStream | null) => void): void;
  /** Push-to-talk and open-mic state — true while the player is transmitting. */
  onTransmit(listener: (on: boolean) => void): void;
  dispose(): void;
}

/** The corner it stands in belongs to the right thumb on a phone, so there it is under the health bar. */
const TOUCH_STYLE = `
[data-touch] .up-media-chip{right:auto!important;bottom:auto!important;left:calc(10px + var(--sa-l));top:calc(50px + var(--sa-t));min-height:44px}
[data-touch] .up-media-panel{right:auto!important;bottom:auto!important;left:calc(10px + var(--sa-l));top:calc(50px + var(--sa-t));box-sizing:border-box;max-width:calc(100vw - 20px - var(--sa-l) - var(--sa-r));max-height:calc(100dvh - 58px - var(--sa-t) - var(--sa-b));overflow-y:auto;z-index:1}
[data-touch] .up-media-panel :is(label,button){min-height:44px}
`;

export function createMediaPanel(container: HTMLElement): MediaPanel {
  const preferences = readPreferences();

  const cameraListeners: ((tracker: FaceTracker | null) => void)[] = [];
  const micListeners: ((stream: MediaStream | null) => void)[] = [];
  const transmitListeners: ((on: boolean) => void)[] = [];

  let tracker: FaceTracker | null = null;
  let micStream: MediaStream | null = null;
  let pttHeld = false;
  let acquiringCamera = false;
  let acquiringMic = false;

  const root = element(
    'div',
    [
      'position:absolute',
      'inset:0',
      'pointer-events:none',
      'z-index:12',
      "font:500 13px/1.5 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif",
      `color:${INK}`,
    ].join(';'),
  );

  // --- the always-on pills -------------------------------------------------

  const pillRow = element(
    'div',
    'position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;gap:8px',
  );
  const camPill = element('div', `${PILL_BASE};background:${PARK};color:${PAPER};display:none`);
  camPill.textContent = 'CAM';
  const micPill = element('div', `${PILL_BASE};display:none`);
  pillRow.append(camPill, micPill);

  const updatePills = (): void => {
    camPill.style.display = tracker === null ? 'none' : 'block';
    if (micStream === null) {
      micPill.style.display = 'none';
      return;
    }
    micPill.style.display = 'block';
    const live = transmitting();
    micPill.textContent = live ? 'MIC LIVE' : 'MIC muted';
    micPill.style.background = live ? BRIDGE : PAPER;
    micPill.style.color = live ? PAPER : INK;
    micPill.style.boxShadow = live ? 'none' : `0 0 0 1.5px ${INK}`;
  };

  // --- the notice line (named errors, dismissible) -------------------------

  const notice = element(
    'div',
    [
      'position:absolute',
      'top:44px',
      'left:50%',
      'transform:translateX(-50%)',
      'max-width:420px',
      'padding:6px 10px',
      'border-radius:6px',
      `background:${PAPER}`,
      `box-shadow:0 0 0 1.5px ${INK}`,
      'pointer-events:auto',
      'cursor:pointer',
      'display:none',
    ].join(';'),
  );
  notice.title = 'Dismiss';
  notice.addEventListener('click', () => (notice.style.display = 'none'));
  const showNotice = (text: string): void => {
    notice.textContent = text;
    notice.style.display = 'block';
  };

  // --- the affordance and the panel ----------------------------------------

  const affordance = element(
    'button',
    [
      'position:absolute',
      'right:12px',
      'bottom:12px',
      'padding:8px 12px',
      'border-radius:8px',
      'border:0',
      `background:${PAPER}`,
      `box-shadow:0 0 0 1.5px ${INK}`,
      `color:${INK}`,
      'font:inherit',
      'cursor:pointer',
      'pointer-events:auto',
    ].join(';'),
  );
  affordance.type = 'button';
  affordance.className = 'up-media-chip';
  affordance.textContent = 'Face & voice…';

  const panel = element(
    'div',
    [
      'position:absolute',
      'right:12px',
      'bottom:56px',
      'width:340px',
      'padding:14px',
      'border-radius:10px',
      `background:${PAPER}`,
      `box-shadow:0 0 0 1.5px ${INK}`,
      'pointer-events:auto',
      'display:none',
      'flex-direction:column',
      'gap:10px',
    ].join(';'),
  );

  panel.className = 'up-media-panel';
  addStyle('upstart-media-style', TOUCH_STYLE);

  const paragraph = (text: string): HTMLParagraphElement => {
    const node = element('p', 'margin:0;opacity:0.8');
    node.textContent = text;
    return node;
  };

  const toggleRow = (
    label: string,
    checked: boolean,
  ): { row: HTMLLabelElement; input: HTMLInputElement } => {
    const row = element(
      'label',
      'display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:600',
    );
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    const text = document.createElement('span');
    text.textContent = label;
    row.append(input, text);
    return { row, input };
  };

  const title = element('div', 'font-weight:700;font-size:14px');
  title.textContent = 'Face & voice';

  const camera = toggleRow('Camera — your face drives your avatar', preferences.camera);
  const cameraNote = paragraph(
    'Video and face landmarks stay on this computer and are never uploaded. Other players ' +
      'receive eight numbers describing an expression. B turns it off at any time; turning ' +
      'it back on may ask again.',
  );
  const microphone = toggleRow('Microphone — talk to nearby players', preferences.microphone);
  // There is no V on the glass, so a finger talks with the microphone open.
  const onGlass = touchMode().active;
  const micNote = paragraph(
    'Your voice goes directly to nearby players, encrypted between browsers — not through ' +
      (onGlass ? 'our server. Open mic lets you talk.' : 'our server. Hold V to talk.') +
      (FACE_TRACKING_ENABLED
        ? ' With the camera on but the microphone off, your avatar keeps an expressive ' +
          'face and a still mouth.'
        : ''),
  );
  const openMic = toggleRow(
    onGlass ? 'Open mic' : 'Open mic (transmit without holding V)',
    preferences.openMic,
  );

  const notNow = element(
    'button',
    [
      'padding:8px 12px',
      'border-radius:6px',
      'border:0',
      `background:${WELL_OVER}`,
      'color:inherit',
      'font:inherit',
      'font-weight:600',
      'cursor:pointer',
    ].join(';'),
  );
  notNow.type = 'button';
  notNow.textContent = 'Not now';
  notNow.addEventListener('click', () => (panel.style.display = 'none'));

  if (!FACE_TRACKING_ENABLED) {
    camera.row.style.display = 'none';
    cameraNote.style.display = 'none';
  }
  panel.append(title, camera.row, cameraNote, microphone.row, micNote, openMic.row, notNow);

  const secure = window.isSecureContext;
  if (!secure) {
    // getUserMedia does not exist off HTTPS (localhost aside); saying so beats letting it
    // reject with something opaque (goal 03 Step 8).
    camera.input.disabled = true;
    microphone.input.disabled = true;
    openMic.input.disabled = true;
    panel.append(
      paragraph(
        'Camera and microphone need a secure (https) connection, and this page is not one.',
      ),
    );
  }

  affordance.addEventListener('click', () => {
    panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
  });

  // --- state changes --------------------------------------------------------

  const transmitting = (): boolean => micStream !== null && (openMic.input.checked || pttHeld);

  const notifyTransmit = (): void => {
    const on = transmitting();
    for (const listener of transmitListeners) listener(on);
    updatePills();
  };

  const stopCamera = (): void => {
    tracker?.stop();
    tracker = null;
    for (const listener of cameraListeners) listener(null);
    updatePills();
  };

  const startCamera = (): void => {
    if (!FACE_TRACKING_ENABLED) return;
    if (tracker !== null || acquiringCamera) return;
    acquiringCamera = true;
    createFaceTracker()
      .then((created) => {
        tracker = created;
        for (const listener of cameraListeners) listener(created);
      })
      .catch((error: unknown) => {
        camera.input.checked = false;
        const name = error instanceof Error ? error.name : '';
        showNotice(CAMERA_ERRORS[name] ?? 'The camera could not be started.');
      })
      .finally(() => {
        acquiringCamera = false;
        preferences.camera = camera.input.checked;
        writePreferences(preferences);
        updatePills();
      });
  };

  const stopMicrophone = (): void => {
    if (micStream !== null) {
      for (const track of micStream.getTracks()) track.stop();
    }
    micStream = null;
    for (const listener of micListeners) listener(null);
    notifyTransmit();
  };

  const startMicrophone = (): void => {
    if (micStream !== null || acquiringMic) return;
    acquiringMic = true;
    // Its own call, never combined with video: declining one must not deny the other.
    // The browser's voice processing is worth more than any DSP we would write.
    navigator.mediaDevices
      .getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      })
      .then((stream) => {
        micStream = stream;
        for (const listener of micListeners) listener(stream);
      })
      .catch((error: unknown) => {
        microphone.input.checked = false;
        const name = error instanceof Error ? error.name : '';
        showNotice(MIC_ERRORS[name] ?? 'The microphone could not be started.');
      })
      .finally(() => {
        acquiringMic = false;
        preferences.microphone = microphone.input.checked;
        writePreferences(preferences);
        notifyTransmit();
      });
  };

  camera.input.addEventListener('change', () => {
    if (camera.input.checked) startCamera();
    else stopCamera();
    preferences.camera = camera.input.checked;
    writePreferences(preferences);
  });
  microphone.input.addEventListener('change', () => {
    if (microphone.input.checked) startMicrophone();
    else stopMicrophone();
    preferences.microphone = microphone.input.checked;
    writePreferences(preferences);
  });
  openMic.input.addEventListener('change', () => {
    preferences.openMic = openMic.input.checked;
    writePreferences(preferences);
    notifyTransmit();
  });

  // --- keys: B for camera, V for push-to-talk -------------------------------

  const isTyping = (target: EventTarget | null): boolean =>
    target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (isTyping(event.target) || event.repeat) return;
    if (event.code === 'KeyB' && FACE_TRACKING_ENABLED) {
      // Toggle, honestly: off is a hard stop (the light goes out); on re-acquires and
      // may re-prompt, which the panel says up front.
      if (tracker !== null) {
        camera.input.checked = false;
        stopCamera();
        preferences.camera = false;
        writePreferences(preferences);
      } else {
        camera.input.checked = true;
        startCamera();
      }
    }
    if (event.code === 'KeyV' && micStream !== null) {
      pttHeld = true;
      notifyTransmit();
    }
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === 'KeyV' && pttHeld) {
      pttHeld = false;
      notifyTransmit();
    }
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  root.append(pillRow, notice, panel, affordance);
  if (getComputedStyle(container).position === 'static') {
    container.style.position = 'relative';
  }
  container.append(root);

  return {
    onCamera: (listener) => void cameraListeners.push(listener),
    onMicrophone: (listener) => void micListeners.push(listener),
    onTransmit: (listener) => void transmitListeners.push(listener),
    dispose(): void {
      stopCamera();
      stopMicrophone();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      root.remove();
    },
  };
}
