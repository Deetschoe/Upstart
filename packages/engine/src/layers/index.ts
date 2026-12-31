import { createKitchenLayer } from '../bikekitchen/kitchen-layer.js';
import { createNamesLayer } from '../names/names-layer.js';
import type { WorldLayerFactory } from '../runtime/world-layer.js';
import { createMarketLayer } from '../vehicle/market-layer.js';
import { createSfFurnitureLayer } from '../world/sf-furniture-layer.js';

import { createAirportLayer } from './airport-layer.js';
import { createDistrictLayer } from './district-layer.js';
import { createEastLayer } from './east-layer.js';
import { createAlamoLayer } from './alamo-layer.js';
import { createBartLayer } from './bart-layer.js';
import { createBridgeLayer } from './bridge-layer.js';
import { createCrossingLayer } from './crossing-layer.js';
import { createFreewayLayer } from './freeway-layer.js';
import { createParkLayer } from './park-layer.js';
import { createChinatownLayer } from './chinatown-layer.js';
import { createCoastLayer } from './coast-layer.js';
import { createCivicLayer } from './civic-layer.js';
import { createGreensLayer } from './greens-layer.js';
import { createHillsLayer } from './hills-layer.js';
import { createMissionBayLayer } from './missionbay-layer.js';
import { createPeopleLayer } from './people-layer.js';
import { createPlacesLayer } from './places-layer.js';
import { createPoliceLayer } from './police-layer.js';
import { createPortLayer } from './port-layer.js';
import { createSightsLayer } from './sights-layer.js';
import { createSoundLayer } from './sound-layer.js';
import { createSouthLayer } from './south-layer.js';
import { createSquaresLayer } from './squares-layer.js';
import { createStreetLifeLayer } from './street-life-layer.js';
import { createTrafficLayer } from './traffic-layer.js';
import { createValenciaLayer } from './valencia-layer.js';
import { createWestLayer } from './west-layer.js';

/** In the order they are asked. Somebody in front of you comes before the door behind them. */
export const WORLD_LAYERS: readonly WorldLayerFactory[] = Object.freeze([
  createPeopleLayer,
  createPlacesLayer,
  // Its ground lies in the middle of the peninsula's, so it is asked first.
  createDistrictLayer,
  createCivicLayer,
  createBartLayer,
  createSightsLayer,
  createBridgeLayer,
  createCrossingLayer,
  createFreewayLayer,
  createValenciaLayer,
  createParkLayer,
  createCoastLayer,
  createHillsLayer,
  createPortLayer,
  createMissionBayLayer,
  createSquaresLayer,
  createChinatownLayer,
  createSouthLayer,
  createEastLayer,
  createWestLayer,
  createGreensLayer,
  createAirportLayer,
  createAlamoLayer,
  // What is the player's or for sale, before what is only there to be taken.
  createMarketLayer,
  createKitchenLayer,
  createTrafficLayer,
  createPoliceLayer,
  createSfFurnitureLayer,
  createStreetLifeLayer,
  createSoundLayer,
  createNamesLayer,
]);
