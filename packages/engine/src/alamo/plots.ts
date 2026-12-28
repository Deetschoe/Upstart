/**
 * The plots round Alamo Square: where each house stands and how the ground lies before it.
 *
 * A house is thought of as seen from the street, whichever way that is: `u` runs from its left end
 * to its right, `w` out towards the street, and both are nought where the front of it is.
 */

import { HOUSE_ROWS } from './plan.js';

export interface Plot {
  readonly id: string;
  /** Its place in the plan, which its colours and its shape are picked by. */
  readonly index: number;
  /** The left end of the front, engine metres. */
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly widthM: number;
  /** The lowest its walls reach and the level top the city's model gives it. */
  readonly foot: number;
  readonly top: number;
  /** How far out of the front the pavement and then the road begin. */
  readonly pathM: number;
  readonly roadM: number;
  /** The ground at the left and the right of the wall, and at the left and right of the pavement. */
  readonly ground: readonly [number, number, number, number];
  /** How far the lawn comes up over a flat sheet between those four. */
  readonly bulgeM: number;
  /** Which side looks out on another street: -1 the left, 1 the right, 0 neither. */
  readonly corner: -1 | 0 | 1;
  /** Its outline as `u` and `w`, against the clock seen from above. */
  readonly ring: readonly (readonly [number, number])[];
}

const cm = (text: string | undefined): number => Number(text ?? 0) / 100;

export function parsePlot(row: string, index: number): Plot {
  const [name = '', frame = '', lay = '', side = '', outline = ''] = row.split('|');
  const [x, z, turn, width] = frame.split(' ');
  const headingRad = Number(turn) / 1e4;
  const [nx, nz] = [Math.sin(headingRad), Math.cos(headingRad)];
  const [foot, top, path, road, wallL, wallR, pathL, pathR, bulge] = lay.split(' ').map(cm);
  // How far the other street lies to the left of this one, as the sine of the turn between them.
  const off = side === '' ? 0 : Math.sin(Number(side) / 1e4 - headingRad);
  return {
    id: name === '' ? `house-${String(index)}` : name,
    index,
    x: cm(x),
    z: cm(z),
    headingRad,
    widthM: cm(width),
    foot: foot ?? 0,
    top: top ?? 0,
    pathM: path ?? 0,
    roadM: road ?? 0,
    ground: [wallL ?? 0, wallR ?? 0, pathL ?? 0, pathR ?? 0],
    bulgeM: bulge ?? 0,
    corner: off > 0.5 ? 1 : off < -0.5 ? -1 : 0,
    ring: outline.split(' ').map((corner) => {
      const [dx, dz] = corner.split(',').map(cm);
      return [(dx ?? 0) * nz - (dz ?? 0) * nx, (dx ?? 0) * nx + (dz ?? 0) * nz] as const;
    }),
  };
}

/** A porch on a block of flats is no house front: how much wider than its front a house can be. */
const WINGS_M = 10;

function isHouse({ ring, widthM }: Plot): boolean {
  const us = ring.map(([u]) => u);
  return Math.max(...us) - Math.min(...us) - widthM < WINGS_M;
}

/** Left out only after they are numbered, or every other house would change its colours. */
export const PLOTS: readonly Plot[] = Object.freeze(HOUSE_ROWS.map(parsePlot).filter(isHouse));

/** Where a spot of a plot is in the world. */
export function inWorld(plot: Plot, u: number, w: number): { x: number; z: number } {
  const [nx, nz] = [Math.sin(plot.headingRad), Math.cos(plot.headingRad)];
  return { x: plot.x + nz * u + nx * w, z: plot.z - nx * u + nz * w };
}

/** And the other way round. */
export function onPlot(plot: Plot, x: number, z: number): { u: number; w: number } {
  const [nx, nz] = [Math.sin(plot.headingRad), Math.cos(plot.headingRad)];
  const [dx, dz] = [x - plot.x, z - plot.z];
  return { u: dx * nz - dz * nx, w: dx * nx + dz * nz };
}

/** How high the strip between the house and the pavement is. Further out it goes on level. */
export function groundOf(plot: Plot, u: number, w: number): number {
  const [wallL, wallR, pathL, pathR] = plot.ground;
  const across = Math.min(1.2, Math.max(-0.2, u / plot.widthM));
  const out = plot.pathM < 0.3 ? 1 : Math.min(1, Math.max(0, w / plot.pathM));
  const wall = wallL + (wallR - wallL) * across;
  const path = pathL + (pathR - pathL) * across;
  return wall + (path - wall) * out;
}

/** How far in from the side of a lot its garage begins, at the least. */
const BESIDE_GARAGE_M = 1.7;

/** Whether a spot on the pavement is where a car would come out of a house. */
export function isBeforeGarage(x: number, z: number): boolean {
  return PLOTS.some((plot) => {
    const { u, w } = onPlot(plot, x, z);
    return w > 0 && w < plot.roadM + 1 && Math.min(u, plot.widthM - u) > BESIDE_GARAGE_M;
  });
}
