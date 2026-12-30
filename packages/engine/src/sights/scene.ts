/**
 * What a famous place is made of, as far as the layer that runs them is concerned.
 *
 * A `Sight` is one place. It has a yard, which is what stands out of doors round it while the
 * player is near, and halls, which are rooms he can be in. Both are scenes: some meshes, some
 * people, a few things the button does, and a step every frame. They are written as generators
 * that stop for breath every so often, so that a hall of fifty thousand triangles is put up while
 * he walks to the door and no frame is long.
 */

import type { Mesh, PerspectiveCamera } from 'three';

import type { WallFoot } from '../places/doors.js';
import type { Room, StagedPerson, WorldHost, WorldPose } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import type { LandSurface } from '../world/sf-landing.js';
import type { Picture } from './picture.js';

/** One object, rewritten every frame. */
export interface Step {
  deltaS: number;
  elapsedS: number;
  /** A menu is up: keep still. */
  held: boolean;
  x: number;
  y: number;
  z: number;
  headingRad: number;
  speedMps: number;
  onFoot: boolean;
  /** The stick, for what `isSteering`: to the right, and ahead. */
  steerX: number;
  steerZ: number;
  night: boolean;
  /** How many times brighter a lamp in the street has to be painted now than at noon. */
  boost: number;
  /** The moment the sky is showing. */
  skyMs: number;
  camera: PerspectiveCamera;
}

/** Something the button does here. */
export interface Spot {
  readonly prompt: string;
  run(): void;
}

/** The light a hall is seen by, over what is painted into its walls. */
export interface HallLight {
  readonly sky: number;
  readonly sun: number;
}

export interface SightScene {
  readonly meshes: readonly Mesh[];
  readonly people?: readonly StagedPerson[];
  step?(now: Readonly<Step>): void;
  /** The nearest thing to do, or `null`. Asked every frame, so it answers without making any. */
  offer?(now: Readonly<Step>): Spot | null;
  /** The player is brought along in something, or looks through something. */
  readonly inSeat?: boolean;
  /** He stays where he is, and the stick moves something else. */
  readonly isSteering?: boolean;
  /** The controls are held for a moment. */
  readonly busy?: boolean;
  /** He has gone, or been taken away: whatever still sounds or moves stops now. */
  leave?(): void;
}

export interface Yard extends SightScene {
  landAt?(x: number, z: number): number | null;
  surfaceAt?(x: number, z: number): LandSurface | null;
  collectBlockers?(x: number, z: number, radiusM: number, out: Blocker[]): void;
  /** A car's horn, from there. */
  hear?(x: number, z: number): void;
}

export interface Hall extends SightScene {
  readonly room: Room;
  /** `null` is out of doors: the sky's own light, and as far as the eye can see. */
  readonly light: HallLight | null;
  /** Farther than any two walls of it are apart. */
  readonly farM: number;
  /** The ways out that can be walked through. */
  readonly exits: readonly HallExit[];
}

/** A doorway of a hall, in world metres. */
export interface HallExit {
  readonly x: number;
  readonly z: number;
  /** Which way somebody goes who leaves by it. */
  readonly headingRad: number;
  /** Which of the sight's doors it is the back of. */
  readonly door: number;
}

/** Where a move ends: a hall by its name, or `null` for the street. */
export interface Way {
  readonly hall: string | null;
  readonly to: WorldPose;
  /** Floor there. Left out, the street is asked. */
  readonly y?: number;
}

/** What a sight may ask of the layer. */
export interface SightHost {
  readonly host: WorldHost;
  readonly picture: Picture;
  /** Into the dark and out of it somewhere else. */
  go(way: Way): void;
  /** Whether that hall has been built. */
  isReady(hall: string): boolean;
}

/** An entrance that is hung on a wall in the street, with a light, a mat and a sign. */
export interface SightDoor extends WallFoot {
  readonly name: string;
  readonly hex: number;
  /** Where these are in the sight's picture: the name, its mark, and what shows in the glass. */
  readonly sign: Uv;
  readonly mark: Uv;
  readonly view: Uv;
  readonly way: Way;
  /** On a deck of the place's own: how high that is. Left out, it is the pavement of the city. */
  readonly groundY?: number;
}

export type Uv = readonly [u0: number, v0: number, u1: number, v1: number];
export type Building<T> = Generator<void, T, void>;

export interface Sight {
  readonly doors: readonly SightDoor[];
  /** What is painted, one stretch at a time. Before anything else. */
  paint(): Building<void>;
  readonly yard?: (night: boolean) => Building<Yard>;
  /** The yard by night is another than by day, so it is built again at dusk and at dawn. */
  readonly isLitByNight?: boolean;
  readonly halls: Readonly<Record<string, (night: boolean) => Building<Hall>>>;
}
