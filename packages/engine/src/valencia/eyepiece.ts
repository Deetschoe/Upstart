/**
 * The view through the telescope: the street goes dark, and there is a small round picture with
 * Saturn in it. It hangs in front of whichever camera draws, so a photograph taken with the phone
 * has it too.
 *
 * Three meshes on materials the city has anyway: a black sheet close to the eye that nothing
 * behind it gets past, the sky on it, and a black surround whose round edge trembles.
 */

import { BufferAttribute, BufferGeometry, Mesh, Quaternion, Vector3, type Camera } from 'three';
import type { Material } from 'three';

import type { WorldHost } from '../runtime/world-layer.js';
import { playSound, sound } from '../sights/sounds.js';
import { icon } from '../ui/icons.js';
import { keyPicture } from '../ui/key-picture.js';
import { isTouchLabels } from '../ui/touch-labels.js';

import { saturnGeometry } from './saturn.js';

/**
 * How far before the eye it hangs, by the nearest that eye sees at all. The phone's own eye is
 * right beside the tube, which would be in the picture if there were any room between the two.
 */
const SHEET = 1.04;
const EDGE = 1.02;
/** The round picture's radius by half the height of the screen. */
const ROUND = 0.8;
const SIDES = 72;
const WIDE = 5;
const SHUT_S = 0.35;
const OPEN_S = 1.1;
/** The earth turns, and the telescope does not turn with it. In radii of the picture a second. */
const DRIFT = Object.freeze({ x: 0.021, y: -0.007 });
const NUDGE = 2.4;
/** The camera was put somewhere else: nobody moved the telescope. */
const JUMP = 0.16;
/** Nor while a phone is raised to it or put away, which turns the camera a little at a time. */
const RAISE_S = 0.7;
const HINT_MS = 4200;
const QUIET = 'upv-quiet';

/** A long soft chord that comes out of nothing and goes back there. */
const hush = (): Float32Array =>
  sound('valencia-saturn', 7, () => (t) => {
    const swell = Math.min(1, t / 2.2) * Math.min(1, (7 - t) / 3.6);
    let sum = 0;
    for (const [hz, much] of [[146.8, 0.4], [220, 0.3], [329.6, 0.2], [493.9, 0.1]] as const) {
      sum += Math.sin(t * hz * Math.PI * 2 + Math.sin(t * 0.9) * 0.6) * much;
      sum += Math.sin(t * (hz + 0.7) * Math.PI * 2) * much * 0.6;
    } // prettier-ignore
    return sum * 0.3 * swell * swell;
  });

export interface Eyepiece {
  readonly isOpen: boolean;
  open(): void;
  shut(): void;
  step(deltaS: number, t: number, camera: Camera): void;
  dispose(): void;
}

function sheet(corners: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const normals = new Float32Array(corners * 3);
  for (let n = 2; n < normals.length; n += 3) normals[n] = 1;
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(corners * 3), 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  // No colour at all, whatever light falls on it.
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(corners * 3), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(corners * 2), 2));
  return geometry;
}

function nearOf({ projectionMatrix: { elements } }: Camera): number {
  return (elements[14] ?? -1) / ((elements[10] ?? -1) - 1);
}

export function createEyepiece(host: WorldHost): Eyepiece {
  const { scene, container, mixer } = host;
  const back = sheet(6);
  const corners = back.getAttribute('position');
  [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1].forEach((side, n) => {
    corners.array[Math.floor(n / 2) * 3 + (n % 2)] = side * WIDE;
  });
  const surround = sheet(SIDES * 6);
  const saturn = saturnGeometry();
  const offset = { x: 0.12, y: 0.05 };

  /** Hangs a flat thing in front of the camera that is drawing. */
  function hang(
    geometry: BufferGeometry,
    material: Material,
    name: string,
    order: number,
    ahead: number,
    isSky: boolean,
  ): Mesh {
    // prettier-ignore
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
    mesh.visible = false;
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      const { elements } = camera.projectionMatrix;
      const aheadM = nearOf(camera) * ahead;
      const scale = (aheadM / (elements[5] ?? 1)) * ROUND;
      mesh.matrixWorld.makeScale(scale, scale, scale);
      mesh.matrixWorld.setPosition(
        isSky ? offset.x * scale : 0,
        isSky ? offset.y * scale : 0,
        -aheadM,
      );
      mesh.matrixWorld.premultiply(camera.matrixWorld);
    };
    scene.add(mesh);
    return mesh;
  }
  const black = host.materials.get('sights');
  const night = host.materials.get('sun-disc');
  // After the sky and before everything else, one over the other.
  const sheetMesh = hang(back, black, 'valencia-eyepiece-sheet', -901, SHEET, false);
  const skyMesh = hang(saturn, night, 'valencia-eyepiece-sky', -900, SHEET, true);
  const edgeMesh = hang(surround, black, 'valencia-eyepiece-edge', -899, EDGE, false);

  /** `street` closes over the street, `sky` opens on Saturn, and `back` lets the street in again. */
  let state: 'none' | 'street' | 'sky' | 'back' = 'none';
  let forS = 0;
  const looks = new Quaternion();
  const before = { yaw: 0, pitch: 0, nearM: 0, isKnown: false };
  let raisingS = 0;
  const ahead = new Vector3();
  let hint: HTMLElement | null = null;
  let hintTimer = 0;
  let style: HTMLStyleElement | null = null;
  const hushed: HTMLElement[] = [];

  /** Everything over the picture that is only there to be read. */
  function quieten(): void {
    style = document.createElement('style');
    style.textContent = `.${QUIET}{visibility:hidden!important}.${QUIET} *{visibility:hidden!important}
.upv-hint{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);display:flex;gap:8px;align-items:center;color:#d9d2c2;opacity:.75;transition:opacity .8s;pointer-events:none}
.upv-hint .up-key[data-touch]{width:56px;height:56px}`;
    container.append(style);
    for (const child of container.children) {
      if (!(child instanceof HTMLElement) || child.tagName === 'STYLE') continue;
      if (getComputedStyle(child).pointerEvents !== 'none') continue;
      child.classList.add(QUIET);
      hushed.push(child);
    }
    hint = document.createElement('div');
    hint.className = 'upv-hint';
    hint.append(keyPicture(host.padLabels()?.north ?? 'E'), icon('leave', 22));
    container.append(hint);
    // On the glass it is the button itself, and the only way out.
    if (isTouchLabels(host.padLabels())) return;
    hintTimer = window.setTimeout(() => {
      if (hint !== null) hint.style.opacity = '0';
    }, HINT_MS);
  }
  function loud(): void {
    for (const child of hushed) child.classList.remove(QUIET);
    hushed.length = 0;
    window.clearTimeout(hintTimer);
    hint?.remove();
    style?.remove();
    hint = null;
    style = null;
  }

  /** @param open 1 is the round picture, 0 nothing at all, and 3 wider than the screen. */
  function edge(open: number, t: number): void {
    const position = surround.getAttribute('position');
    const tremble = host.lessMotion?.() === true ? 0 : 1;
    const [slipX, slipY] = [
      Math.sin(t * 1.3) * 0.009 + Math.sin(t * 7.1) * 0.0022,
      Math.cos(t * 1.7) * 0.007 + Math.sin(t * 8.3) * 0.0022,
    ].map((by) => by * tremble) as [number, number];
    const point = (n: number, isOut: boolean, at: number): void => {
      const turn = (n / SIDES) * Math.PI * 2;
      const wobble =
        1 + (Math.sin(turn * 3 + t * 2.1) * 0.0035 + Math.sin(turn * 7 - t * 5.3) * 0.0014) * tremble; // prettier-ignore
      const r = isOut ? WIDE : open * wobble;
      const slip = isOut ? 0 : Math.min(1, open);
      position.setXYZ(at, Math.cos(turn) * r + slipX * slip, Math.sin(turn) * r + slipY * slip, 0);
    };
    for (let n = 0; n < SIDES; n += 1) {
      const from = n * 6;
      point(n, false, from);
      point(n, true, from + 1);
      point(n + 1, true, from + 2);
      point(n, false, from + 3);
      point(n + 1, true, from + 4);
      point(n + 1, false, from + 5);
    }
    position.needsUpdate = true;
  }

  function nudge(camera: Camera, deltaS: number): void {
    const nearM = nearOf(camera);
    const isOtherEye = before.isKnown && Math.abs(nearM - before.nearM) > 0.01;
    raisingS = isOtherEye ? RAISE_S : Math.max(0, raisingS - deltaS);
    camera.getWorldQuaternion(looks);
    ahead.set(0, 0, -1).applyQuaternion(looks);
    const yaw = Math.atan2(ahead.x, ahead.z);
    const pitch = Math.asin(Math.max(-1, Math.min(1, ahead.y)));
    const dYaw = Math.atan2(Math.sin(yaw - before.yaw), Math.cos(yaw - before.yaw));
    const dPitch = pitch - before.pitch;
    const isTurned = before.isKnown && raisingS === 0;
    if (isTurned && Math.abs(dYaw) < JUMP && Math.abs(dPitch) < JUMP) {
      // Turning right is a smaller yaw, and sends what is in the picture to the left.
      offset.x += dYaw * NUDGE;
      offset.y -= dPitch * NUDGE;
    }
    Object.assign(before, { yaw, pitch, nearM, isKnown: true });
  }

  const show = (isSky: boolean, isEdge: boolean): void => {
    sheetMesh.visible = skyMesh.visible = isSky;
    edgeMesh.visible = isEdge;
  };

  return {
    get isOpen() {
      return state === 'street' || state === 'sky';
    },
    open(): void {
      if (state === 'street' || state === 'sky') return;
      loud();
      quieten();
      state = 'street';
      forS = 0;
      Object.assign(offset, { x: 0.1, y: 0.04 });
      before.isKnown = false;
    },
    shut(): void {
      if (state !== 'street' && state !== 'sky') return;
      state = 'back';
      forS = 0;
      loud();
    },
    step(deltaS, t, camera): void {
      if (state === 'none') return;
      forS += deltaS;
      const ease = (s: number): number => s * s * (3 - 2 * s);
      if (state === 'street') {
        const s = Math.min(1, forS / SHUT_S);
        show(false, true);
        edge(3 * (1 - ease(s)), t);
        if (s < 1) return;
        state = 'sky';
        forS = 0;
        playSound(mixer, hush(), 0.5);
        return;
      }
      if (state === 'sky') {
        show(true, true);
        edge(ease(Math.min(1, Math.max(0, forS - 0.15) / OPEN_S)), t);
        nudge(camera, deltaS);
        offset.x += DRIFT.x * deltaS;
        offset.y += DRIFT.y * deltaS;
        // It can be lost, but not so far that nobody finds it again.
        offset.x = Math.max(-2.2, Math.min(2.2, offset.x));
        offset.y = Math.max(-1.6, Math.min(1.6, offset.y));
        return;
      }
      const s = Math.min(1, forS / 0.5);
      show(false, s < 1);
      edge(3 * ease(s), t);
      if (s >= 1) state = 'none';
    },
    dispose(): void {
      loud();
      for (const mesh of [sheetMesh, skyMesh, edgeMesh]) mesh.removeFromParent();
      for (const geometry of [back, saturn, surround]) geometry.dispose();
    },
  };
}
