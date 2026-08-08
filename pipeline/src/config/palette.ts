/**
 * Colour, which in this project is the entire material system.
 *
 * ENGINE.md's art direction is GTA III: flat-shaded `MeshLambertMaterial` with
 * `vertexColors`, no textures, no PBR, no normal maps. So every decision a texture artist
 * would make lives in this file as eight RGB triples, and the "facade atlas" the brief
 * asks for is a palette rather than an image — one material family, zero texture bytes,
 * and a tile that merges without an atlas packing step.
 *
 * Facade colour is chosen by hashing the building's **stable source feature id**, so the
 * same building is the same colour across re-bakes, across upstream row reordering, and
 * after its neighbour is demolished. Nothing here depends on array position.
 */

import { fnv1a32 } from '../core/num.js';

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

function rgb(r: number, g: number, b: number): Rgb {
  return Object.freeze({ r, g, b });
}

/**
 * Mission District facades, sampled by eye from the stucco-and-Victorian palette that runs
 * along Valencia and 16th: warm off-whites, pale ochres, faded terracotta, two greys and
 * one mint that the Mission has more of than any other neighbourhood in the city.
 *
 * Eight entries because a smaller set reads as repetition from the air and a larger one
 * stops reading as a neighbourhood.
 */
export const FACADE_PALETTE: readonly Rgb[] = Object.freeze([
  rgb(226, 219, 202),
  rgb(211, 196, 168),
  rgb(198, 168, 140),
  rgb(186, 141, 118),
  rgb(174, 178, 168),
  rgb(203, 208, 199),
  rgb(163, 186, 173),
  rgb(220, 205, 178),
]);

/** Flat roofs, uniformly dark. Seen only from above, and only briefly. */
export const ROOF_COLOUR = rgb(88, 88, 86);

/** Asphalt. Deliberately not black — black roads read as holes under fog. */
export const ROADWAY_COLOUR = rgb(64, 64, 68);

/** Concrete sidewalk, and the kerb ribbon that edges every drivable way. */
export const SIDEWALK_COLOUR = rgb(146, 144, 138);

/** Painted centre line, baked as geometry because there are no textures to paint it on. */
export const ROAD_MARKING_COLOUR = rgb(196, 184, 130);

/** Everything that is not road and not building: the ground plane between them. */
export const GROUND_COLOUR = rgb(112, 116, 100);

/** Deterministic facade colour for a stable feature id. */
export function facadeColourFor(featureId: string): Rgb {
  const index = fnv1a32(featureId) % FACADE_PALETTE.length;
  return FACADE_PALETTE[index] ?? FACADE_PALETTE[0] ?? ROOF_COLOUR;
}

/**
 * The sun, as a unit vector in the local frame (+x East, +y Up, +z South).
 *
 * Azimuth 235° — west-south-west, mid-afternoon — at 42° elevation. Chosen because it
 * puts light on the west-facing Valencia Street frontages, which is the side the player
 * drives up, and leaves the cross-street facades in enough shade that corners read.
 */
function sunDirection(): { readonly x: number; readonly y: number; readonly z: number } {
  const azimuthRad = (235 * Math.PI) / 180;
  const elevationRad = (42 * Math.PI) / 180;
  const horizontal = Math.cos(elevationRad);
  // Azimuth is measured clockwise from North. North is −z here, East is +x.
  return Object.freeze({
    x: horizontal * Math.sin(azimuthRad),
    y: Math.sin(elevationRad),
    z: -horizontal * Math.cos(azimuthRad),
  });
}

export const SUN_DIRECTION = sunDirection();

/**
 * How much of the baked shade is ambient.
 *
 * High on purpose. The engine still applies a real `MeshLambertMaterial` and a real
 * directional light on top of these colours, so anything baked here is applied *twice*.
 * 0.62 ambient keeps the doubled result readable while still giving the flat-shaded
 * silhouette the corner definition it needs. Reconciling baked light with the engine's
 * light rig is called out in the final report as an open question rather than guessed at.
 */
export const AMBIENT_FRACTION = 0.62;

/**
 * Contact darkening at the base of every wall, over the first {@link AO_HEIGHT_M} metres.
 *
 * This is the cheapest trick in the GTA III book and the one that does the most work:
 * without it, extruded boxes look like they are hovering, and no amount of terrain
 * fidelity fixes that impression.
 */
export const AO_GROUND_FACTOR = 0.66;
export const AO_HEIGHT_M = 4;

/** Lambert shade for a unit normal, folded together with the ambient term. */
export function shadeFor(nx: number, ny: number, nz: number): number {
  const lambert = Math.max(0, nx * SUN_DIRECTION.x + ny * SUN_DIRECTION.y + nz * SUN_DIRECTION.z);
  return AMBIENT_FRACTION + (1 - AMBIENT_FRACTION) * lambert;
}

/** Multiplies a colour by a shade factor and clamps to a byte. */
export function shadeColour(colour: Rgb, factor: number): Rgb {
  const scale = (channel: number): number =>
    Math.max(0, Math.min(255, Math.round(channel * factor)));
  return rgb(scale(colour.r), scale(colour.g), scale(colour.b));
}
