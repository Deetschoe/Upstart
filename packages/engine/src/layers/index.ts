import type { WorldLayerFactory } from '../runtime/world-layer.js';
import { createSfFurnitureLayer } from '../world/sf-furniture-layer.js';

import { createAirportLayer } from './airport-layer.js';
import { createPeopleLayer } from './people-layer.js';
import { createPlacesLayer } from './places-layer.js';
import { createPoliceLayer } from './police-layer.js';
import { createSoundLayer } from './sound-layer.js';
import { createStreetLifeLayer } from './street-life-layer.js';
import { createTrafficLayer } from './traffic-layer.js';

/** In the order they are asked. Somebody in front of you comes before the door behind them. */
export const WORLD_LAYERS: readonly WorldLayerFactory[] = Object.freeze([
  createPeopleLayer,
  createPlacesLayer,
  createAirportLayer,
  createTrafficLayer,
  createPoliceLayer,
  createSfFurnitureLayer,
  createStreetLifeLayer,
  createSoundLayer,
]);
