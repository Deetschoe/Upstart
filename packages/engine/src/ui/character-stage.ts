/**
 * The player's character on a transparent canvas: standing in the main menu, and up close in
 * the creator.
 *
 * One stage serves both, moved from one screen to the other, so the model loads once and what
 * was turned in the creator is what is standing outside when it closes. It also takes the small
 * portraits on the creator's buttons, with the same renderer, because a page may only have a
 * handful of WebGL contexts and the game is about to want one.
 */

import {
  AmbientLight,
  CanvasTexture,
  CircleGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three';

import type { AvatarId } from '@upstart/shared';

import { createAnimator, type Animator } from '../character/animator.js';
import { AVATAR_CHARACTER_URLS } from '../character/appearance.js';
import type { PrintSpot } from '../character/clothes-layout.js';
import { dressCharacter, type DressedCharacter, type Expression } from '../character/dresser.js';
import { loadCharacter, type LoadedCharacter } from '../character/loader.js';
import type { CharacterLook, PictureSource } from '../character/look.js';
import { LOADED_BONE_PREFIX } from '../character/rig.js';
import { drawnOut } from '../render/drawn-out.js';
import type { SkylineLight } from './menu-backdrop.js';
import type { Figure } from './player-identity.js';

/** What the camera is looking at. `home` is the whole figure, standing on the street. */
export type Framing = 'home' | 'body' | 'head' | 'torso' | 'legs';

/** Metres of the world from the top of the picture to the bottom, for each framing. */
const FRAME_HEIGHT_M: Readonly<Record<Framing, number>> = Object.freeze({
  home: 2.3,
  body: 2.25,
  head: 0.62,
  torso: 0.98,
  legs: 1.3,
});

/** Room for the buttons under the feet, which are otherwise standing on them. */
const TOOLBAR_LIFT_M = 0.24;

const FIELD_OF_VIEW = 24;
const HALF_VIEW = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
/** Seconds for the camera to cover most of the way to where it was sent. */
const SETTLE_S = 0.16;
const MIN_ZOOM = 0.45;
const MAX_ZOOM = 1.5;
const MIN_PITCH = -0.25;
const MAX_PITCH = 0.55;
/** At home the figure looks about rather than spinning: a back view says nothing hello. */
const SWAY_RAD = 0.42;
const SWAY_PER_S = 0.45;
const HOME_YAW = -0.32;

/** The side of a portrait, in pixels of the drawing buffer. */
export const PORTRAIT_PX = 176;
/** Portraits share the frame with the figure, and the figure comes first. */
const PORTRAIT_BUDGET_MS = 7;

interface Mood {
  readonly above: string;
  readonly below: string;
  readonly fill: number;
  readonly sun: string;
  readonly strength: number;
}

const MOODS: Readonly<Record<SkylineLight | 'studio', Mood>> = Object.freeze({
  studio: { above: '#eef3ff', below: '#5a5f70', fill: 1.9, sun: '#fff6e8', strength: 1.9 },
  day: { above: '#e8f4ff', below: '#7d7a6e', fill: 2, sun: '#fff3da', strength: 2.1 },
  dawn: { above: '#f3dcd8', below: '#6d6478', fill: 1.8, sun: '#ffd9ae', strength: 1.9 },
  dusk: { above: '#d9b9d0', below: '#57466b', fill: 1.7, sun: '#ffb884', strength: 1.9 },
  night: { above: '#a9bbea', below: '#3b415f', fill: 1.6, sun: '#ffe0b0', strength: 1.3 },
});

export interface Portrait {
  readonly figure: Figure;
  readonly framing: Framing;
  readonly yaw?: number;
  /** Below 1 comes closer than the framing does. */
  readonly zoom?: number;
  /** Drawn into when its turn comes. What was there stays until then. */
  readonly canvas: HTMLCanvasElement;
}

export interface CharacterStage {
  /** Fills whatever it is put in. */
  readonly element: HTMLElement;
  show(figure: Figure): void;
  /** A picture on the clothes has finished loading or has changed. */
  refreshPrints(): void;
  /**
   * Sends the camera somewhere.
   *
   * @param yaw Which way to turn the figure: `0` faces us. Left out, it stays as it is.
   */
  frame(framing: Framing, yaw?: number): void;
  /** Radians. A turn by hand ends any turn the stage was making by itself. */
  turn(yaw: number, pitch: number): void;
  /** Multiplies how much is in view: below 1 comes closer. */
  zoom(by: number): void;
  /** The place on the clothes under a point on the screen, in client pixels. */
  spotAt(clientX: number, clientY: number): PrintSpot | null;
  express(expression: Expression, forS: number): void;
  setMood(mood: SkylineLight | 'studio'): void;
  /** Asks for portraits, replacing any not yet taken. */
  portraits(wanted: readonly Portrait[]): void;
  setRunning(running: boolean): void;
  dispose(): void;
}

export interface CharacterStageOptions {
  readonly pictures: PictureSource;
  readonly mood?: SkylineLight | 'studio';
  readonly reduceMotion?: boolean;
  /** The model would not load. The words are for the player. */
  readonly onProblem?: (message: string) => void;
}

interface Body {
  readonly loaded: LoadedCharacter;
  readonly animator: Animator;
  readonly dressed: DressedCharacter;
  worn: CharacterLook;
}

function lights(scene: Scene): (mood: Mood) => void {
  const sky = new HemisphereLight();
  const sun = new DirectionalLight();
  sun.position.set(1.6, 2.6, 3);
  // From behind, so dark hair and a dark hoodie still have an outline against a night sky.
  const rim = new DirectionalLight('#dfe8ff', 1.1);
  rim.position.set(-2, 2.4, -2.5);
  const base = new AmbientLight('#ffffff', 0.25);
  scene.add(sky, sun, rim, base);
  return (mood) => {
    sky.color = new Color(mood.above);
    sky.groundColor = new Color(mood.below);
    sky.intensity = mood.fill;
    sun.color = new Color(mood.sun);
    sun.intensity = mood.strength;
  };
}

/** A soft dark spot under the feet. The game's one shadow caster is not worth it here. */
function groundShadow(): Mesh<CircleGeometry, MeshBasicMaterial> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context !== null) {
    const fade = context.createRadialGradient(64, 64, 4, 64, 64, 64);
    fade.addColorStop(0, 'rgba(6,9,16,.62)');
    fade.addColorStop(0.55, 'rgba(6,9,16,.28)');
    fade.addColorStop(1, 'rgba(6,9,16,0)');
    context.fillStyle = fade;
    context.fillRect(0, 0, 128, 128);
  }
  const mesh = new Mesh(
    new CircleGeometry(0.62, 40),
    new MeshBasicMaterial({
      map: new CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.004;
  return mesh;
}

function disposeModel(root: Object3D): void {
  root.traverse((node) => {
    if (node instanceof Mesh) {
      (node as Mesh).geometry.dispose();
      const { material } = node as Mesh;
      for (const each of Array.isArray(material) ? material : [material]) {
        each.dispose();
      }
    }
  });
}

/** How far up a figure each framing looks, from where its own bones are. */
function landmarks(root: Object3D): Readonly<Record<Framing, number>> {
  root.updateMatrixWorld(true);
  const at = new Vector3();
  const height = (bone: string, otherwise: number): number =>
    root.getObjectByName(LOADED_BONE_PREFIX + bone)?.getWorldPosition(at).y ?? otherwise;
  const head = height('Head', 1.55);
  const hips = height('Hips', 0.95);
  return {
    // Low in the picture at home, because the feet have to be on the street.
    home: 1.02,
    body: (head + 0.28) / 2,
    head: head + 0.09,
    torso: (head + hips) / 2 - 0.02,
    legs: hips / 2 + 0.05,
  };
}

export function createCharacterStage(options: CharacterStageOptions): CharacterStage {
  const element = document.createElement('div');
  element.className = 'gfs';
  element.style.cssText = 'position:relative;width:100%;height:100%;min-height:0;overflow:hidden';

  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const { domElement: canvas } = renderer;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  canvas.setAttribute('aria-hidden', 'true');
  element.append(canvas);

  const scene = new Scene();
  const light = lights(scene);
  light(MOODS[options.mood ?? 'studio']);
  const shadow = groundShadow();
  scene.add(shadow);
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 40);

  const portraitScene = new Scene();
  lights(portraitScene)(MOODS.studio);
  const portraitCamera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 40);
  let queue: Portrait[] = [];

  const reduced =
    options.reduceMotion === true || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Finished models, and the ones on their way, by where they stand and whose body it is. */
  const bodies = new Map<string, Promise<Body>>();
  const arrived = new Map<string, Body>();
  let wanted: Figure | null = null;
  let current: Body | null = null;
  let marks: Readonly<Record<Framing, number>> | null = null;

  let framing: Framing = 'home';
  let swaying = true;
  let swayS = 0;
  let yaw = HOME_YAW;
  let pitch = 0;
  let zoomed = 1;
  /** Where the camera is now, on its way to where it should be. */
  const seen = { yaw, pitch, y: 1.02, height: FRAME_HEIGHT_M.home };
  /** Set until the first picture, which should not start by flying in from somewhere. */
  let jump = true;

  let disposed = false;
  let running = true;

  const fetchBody = (place: 'stage' | 'portrait', avatarId: AvatarId): Promise<Body> => {
    const name = `${place}:${avatarId}`;
    const already = bodies.get(name);
    if (already !== undefined) {
      return already;
    }
    const look = wanted?.look;
    const coming = loadCharacter({ url: AVATAR_CHARACTER_URLS[avatarId], label: name }).then(
      (loaded) => {
        if (look === undefined || disposed) {
          throw new Error('The stage closed while a character was loading.');
        }
        const body: Body = {
          loaded,
          animator: createAnimator(loaded.root, loaded.clips),
          dressed: dressCharacter(loaded, look, options.pictures),
          worn: look,
        };
        body.animator.update(0, 0);
        arrived.set(name, body);
        loaded.root.visible = false;
        (place === 'stage' ? scene : portraitScene).add(loaded.root);
        return body;
      },
    );
    bodies.set(name, coming);
    coming.catch((error: unknown) => {
      // Forgotten, so that choosing the body again tries again.
      bodies.delete(name);
      if (!disposed) {
        console.error('A character could not be shown.', error);
        options.onProblem?.('The preview could not load. Your choices are still kept.');
      }
    });
    return coming;
  };

  const wear = (body: Body, look: CharacterLook): void => {
    if (body.worn !== look) {
      body.worn = look;
      body.dressed.apply(look);
    }
  };

  const put = (body: Body): void => {
    if (current !== body) {
      if (current !== null) {
        current.loaded.root.visible = false;
      }
      current = body;
      body.loaded.root.visible = true;
    }
    marks = landmarks(body.loaded.root);
  };

  const show = (figure: Figure): void => {
    wanted = figure;
    const here = arrived.get(`stage:${figure.avatarId}`);
    if (here !== undefined) {
      wear(here, figure.look);
      put(here);
      return;
    }
    void fetchBody('stage', figure.avatarId).then(
      (body) => {
        if (wanted?.avatarId === figure.avatarId && !disposed) {
          wear(body, wanted.look);
          put(body);
        }
      },
      () => undefined,
    );
  };

  const place = (
    view: PerspectiveCamera,
    height: number,
    y: number,
    turnedBy: number,
    tilt: number,
  ): void => {
    const away = height / 2 / HALF_VIEW;
    // The camera goes round rather than the figure, so the shadow and the sun stay put...
    view.position.set(0, y + Math.sin(tilt) * away, Math.cos(tilt) * away);
    view.lookAt(0, y, 0);
    // ...except for the yaw, which turns the figure, so its face is always towards the light.
    if (current !== null && view === camera) {
      current.loaded.root.rotation.y = turnedBy;
    }
  };

  const takePortrait = (portrait: Portrait, body: Body): void => {
    const context = portrait.canvas.getContext('2d');
    if (context === null) {
      return;
    }
    wear(body, portrait.figure.look);
    body.loaded.root.visible = true;
    body.loaded.root.rotation.y = portrait.yaw ?? -0.3;
    const heights = landmarks(body.loaded.root);
    const height = FRAME_HEIGHT_M[portrait.framing] * (portrait.zoom ?? 1);
    place(portraitCamera, height, heights[portrait.framing], 0, 0.04);
    const ratio = renderer.getPixelRatio();
    const side = Math.min(PORTRAIT_PX, canvas.width, canvas.height);
    renderer.setViewport(0, 0, side / ratio, side / ratio);
    renderer.setScissor(0, 0, side / ratio, side / ratio);
    renderer.setScissorTest(true);
    renderer.clear();
    renderer.render(portraitScene, portraitCamera);
    renderer.setScissorTest(false);
    body.loaded.root.visible = false;
    portrait.canvas.width = portrait.canvas.height = side;
    // Read back in the same task that drew it, before the browser takes the buffer away.
    drawnOut(renderer);
    context.drawImage(canvas, 0, canvas.height - side, side, side, 0, 0, side, side);
  };

  const takePortraits = (): void => {
    const until = performance.now() + PORTRAIT_BUDGET_MS;
    while (queue.length > 0 && performance.now() < until) {
      const next = queue[0];
      if (next === undefined) {
        return;
      }
      const body = arrived.get(`portrait:${next.figure.avatarId}`);
      if (body === undefined) {
        void fetchBody('portrait', next.figure.avatarId).catch(() => undefined);
        return;
      }
      queue.shift();
      takePortrait(next, body);
    }
  };

  const resize = (): void => {
    const { clientWidth, clientHeight } = element;
    if (clientWidth === 0 || clientHeight === 0) {
      return;
    }
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(() => {
    resize();
    // A resized canvas is blank until it is drawn again, and that would be a blink.
    if (running && !disposed) {
      draw(0);
    }
  });
  observer.observe(element);

  const draw = (deltaS: number): void => {
    if (canvas.width < 2 || canvas.height < 2) {
      return;
    }
    if (swaying && !reduced) {
      swayS += deltaS;
      yaw = HOME_YAW + Math.sin(swayS * SWAY_PER_S) * SWAY_RAD;
    }
    // A narrow window has to stand further back to fit the shoulders in.
    const narrow = Math.max(1, 0.62 / camera.aspect);
    const lift = framing === 'body' || framing === 'legs' ? TOOLBAR_LIFT_M : 0;
    const height = (FRAME_HEIGHT_M[framing] + lift) * zoomed * narrow;
    const y = (marks?.[framing] ?? 1) - lift * 0.75;
    const step = jump || reduced ? 1 : 1 - Math.exp(-deltaS / SETTLE_S);
    if (current !== null) {
      jump = false;
    }
    seen.yaw += (yaw - seen.yaw) * step;
    seen.pitch += (pitch - seen.pitch) * step;
    seen.y += (y - seen.y) * step;
    seen.height += (height - seen.height) * step;
    if (current !== null) {
      // Glances and blinks are movement as much as the idle clip is.
      const livedS = reduced ? 0 : deltaS;
      current.animator.update(livedS, 0);
      current.dressed.update(livedS);
    }
    place(camera, seen.height, seen.y, seen.yaw, seen.pitch);
    const { clientWidth, clientHeight } = element;
    renderer.setViewport(0, 0, clientWidth, clientHeight);
    renderer.clear();
    renderer.render(scene, camera);
  };

  let frame = 0;
  let lastMs = performance.now();
  const tick = (nowMs: number): void => {
    if (disposed || !running) {
      return;
    }
    frame = requestAnimationFrame(tick);
    const deltaS = Math.min(0.1, Math.max(0, nowMs - lastMs) / 1000);
    lastMs = nowMs;
    if (canvas.width < 2 || element.clientWidth === 0) {
      return;
    }
    takePortraits();
    draw(deltaS);
  };
  frame = requestAnimationFrame(tick);

  const caster = new Raycaster();

  return {
    element,
    show,

    refreshPrints(): void {
      for (const body of arrived.values()) {
        body.dressed.refreshPrints();
      }
    },

    frame(next, turnTo): void {
      framing = next;
      zoomed = 1;
      pitch = 0;
      swaying = next === 'home';
      if (turnTo !== undefined) {
        // The short way round, wherever the player had spun it to.
        const full = Math.PI * 2;
        yaw = turnTo + Math.round((seen.yaw - turnTo) / full) * full;
      }
    },

    turn(byYaw, byPitch): void {
      swaying = false;
      yaw += byYaw;
      pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, pitch + byPitch));
    },

    zoom(by): void {
      zoomed = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoomed * by));
    },

    spotAt(clientX, clientY): PrintSpot | null {
      if (current === null) {
        return null;
      }
      const box = canvas.getBoundingClientRect();
      const at = new Vector2(
        ((clientX - box.left) / box.width) * 2 - 1,
        1 - ((clientY - box.top) / box.height) * 2,
      );
      if (Math.abs(at.x) > 1 || Math.abs(at.y) > 1) {
        return null;
      }
      caster.setFromCamera(at, camera);
      // The nearest thing hit, not the nearest cloth: an arm in front of the shirt is in the way.
      const [hit] = caster.intersectObject(current.loaded.root, true);
      return hit?.uv === undefined
        ? null
        : current.dressed.printAt({ object: hit.object, uv: hit.uv });
    },

    express(next, forS): void {
      current?.dressed.setExpression(next, forS);
    },

    setMood(mood): void {
      light(MOODS[mood]);
    },

    portraits(next): void {
      queue = [...next];
    },

    setRunning(next): void {
      if (next === running) {
        return;
      }
      running = next;
      cancelAnimationFrame(frame);
      if (running) {
        lastMs = performance.now();
        frame = requestAnimationFrame(tick);
      }
    },

    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const body of arrived.values()) {
        body.animator.dispose();
        body.dressed.dispose();
        disposeModel(body.loaded.root);
      }
      shadow.geometry.dispose();
      shadow.material.map?.dispose();
      shadow.material.dispose();
      renderer.dispose();
      // Handed back now rather than when the garbage is next collected: the game is starting.
      renderer.forceContextLoss();
      element.remove();
    },
  };
}
