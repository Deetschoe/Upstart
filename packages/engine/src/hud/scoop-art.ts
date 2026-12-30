/**
 * Every flavour of the ice cream shop in a cone and in a cup, drawn as `item-art.ts` draws. One
 * drawing of each, coloured from the list the case is filled from.
 */

import { FLAVOURS, type Flavour, type Scoop } from '../places/eateries/flavours.js';

const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

/** The ball itself, its middle at 24, 17, with the skirt it gets from being pressed down. */
const SCOOP = 'M11.5 20C9.500 11 16 5 24 5s14.500 6 12.500 15c1.500 3-1.500 5-4 3.500-1.500 2.500-5 2.500-6.500.4-2 2.200-5.500 1.800-6.500-.6-2 1.800-9 1-8-3.300z'; // prettier-ignore

const scoop = ({ scoop, swirl }: Flavour): string =>
  `<path d="${SCOOP}" fill="${css(scoop)}"/>` +
  `<path d="M14.500 17c4 2.500 13 2 18.500-3M16.500 11.500c4 1.500 9 .5 12-2" stroke="${css(swirl)}" stroke-width="3"/>` +
  '<path d="M17 9.500c1.200-1.300 2.500-2 4-2.300" stroke="#fff" stroke-opacity=".75" stroke-width="2.200"/>' +
  `<path d="${SCOOP}"/>`;

const cone = (one: Flavour): string =>
  '<path d="M13 21h22L25.500 44h-3z" fill="#e0aa62"/>' +
  '<path d="M17 24l11 13M24 23l7 8M31 24L20 37M24 23l-7 8" stroke="#a9722f" stroke-width="1.500"/>' +
  `<path d="M13 21h22L25.500 44h-3z"/>${scoop(one)}`;

const cup = (one: Flavour): string =>
  '<path d="M34 7l6-4" stroke="#1a2130" stroke-width="5"/><path d="M33 8l7-5" stroke="#e4545c" stroke-width="2.600"/>' +
  scoop(one) +
  '<path d="M10 22h28l-3.500 19h-21z" fill="#fff8ec"/><path d="M11.200 28.500h25.600l-1.500 7.500H12.700z" fill="#e4545c"/>' +
  '<path d="M10 22h28l-3.500 19h-21z"/>';

export const SCOOP_SHAPES = Object.freeze(
  Object.fromEntries(
    FLAVOURS.flatMap((one) => [
      [`cone-${one.id}`, cone(one)],
      [`cup-${one.id}`, cup(one)],
    ]),
  ),
) as Readonly<Record<Scoop, string>>;
