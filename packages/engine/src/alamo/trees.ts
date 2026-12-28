/**
 * The trees and benches of Alamo Square, where they really stand: as mapped by the contributors to
 * OpenStreetMap, like the rest of the city. The lawn above the painted houses has none, which is
 * what makes the view.
 *
 * `world/sf-furniture-plan.ts` plants these before it goes on to the rest of the city.
 */

export interface Planted {
  readonly sort: 'streetTree' | 'parkTree' | 'cypress' | 'bench' | 'bin';
  readonly x: number;
  readonly z: number;
}

/** The old Monterey cypresses on the hilltop and down to the south-west. */
const CYPRESSES =
  '-1408,271 -1403,282 -1393,302 -1404,304 -1408,326 -1385,325 -1372,315 -1374,332 -1363,342 ' +
  '-1355,275 -1349,251 -1334,272 -1315,245 -1317,276 -1305,281 -1339,334 -1325,319 -1345,306 ' +
  '-1347,323 -1429,362 -1422,366 -1416,363 -1418,369 -1437,376 -1481,352 -1375,225 -1268,231 ' +
  '-1257,209 -1278,188 -1269,180 -1311,265 -1279,216 -1278,209 -1270,218 -1412,250 -1402,242 ' +
  '-1394,246 -1354,300 -1366,302 -1456,376 -1450,369 -1444,363 -1451,356 -1445,350 -1422,354 ' +
  '-1427,372 -1423,376 -1434,365 -1398,374 -1394,283 -1253,190 -1251,220 -1245,226 -1476,345 ' +
  '-1478,372';
/** And everything else that grows in the park. */
const BROAD =
  '-1398,334 -1286,295 -1281,305 -1296,325 -1486,339 -1484,326 -1491,286 -1496,275 -1505,236 ' +
  '-1480,251 -1469,248 -1485,236 -1470,232 -1489,217 -1476,211 -1457,213 -1436,204 -1389,199 ' +
  '-1357,201 -1337,207 -1315,203 -1322,218 -1312,234 -1256,235 -1257,270 -1268,255 -1277,247 ' +
  '-1320,335 -1279,327 -1343,365 -1358,366 -1296,197 -1301,219 -1413,232 -1431,243 -1423,236 ' +
  '-1405,225 -1389,373 -1375,374 -1383,369 -1376,367 -1381,355 -1372,356 -1367,361 -1329,361 ' +
  '-1341,361 -1339,353 -1331,348 -1318,347 -1249,246 -1244,252 -1456,234 -1441,215 -1498,264 ' +
  '-1491,254 -1499,248 -1485,330 -1465,343 -1458,340';
/** Along the kerbs round it: the round ones before the painted houses are clipped figs. */
const KERB =
  '-1204,327 -1206,320 -1207,312 -1208,304 -1209,298 -1211,290 -1212,281 -1348,163 -1360,165 ' +
  '-1338,162 -1331,161 -1324,160 -1314,159 -1308,157 -1300,155 -1400,173 -1415,175 -1419,177 ' +
  '-1428,176 -1434,176 -1443,177 -1454,181 -1463,181 -1491,187 -1503,190 -1515,191 -1202,348 ' +
  '-1202,341';
/** Seats. */
const BENCHES =
  '-1484.4,270.6 -1454.8,332.4 -1272.3,272.2 -1299.3,262.8 -1391.2,288.0 -1343.9,215.3 ' +
  '-1293.7,247.1 -1243.5,306.2 -1370.1,346.7 -1408.8,313.0 -1467.8,355.4 -1295.9,245.9 ' +
  '-1330.8,302.7 -1350.3,349.9 -1242.8,308.9 -1274.6,266.8 -1288.5,279.8';
/** Somewhere for the coffee cups. */
const BINS = '-1358,351 -1249,164 -1456,252 -1463,334 -1504,301 -1519,212 -1283,256';

/** The corners of the park, along the inside of its pavements. */
export const PARK_RING: readonly (readonly [x: number, z: number])[] = Object.freeze([
  [-1486, 392],
  [-1217, 353],
  [-1250, 166],
  [-1514, 209],
]);
/**
 * How far out of each edge of it the trees are mapped as well: over Steiner Street to the painted
 * houses and over Fulton Street, but not on the far side of the other two.
 */
const MAPPED_M: readonly number[] = Object.freeze([4, 34, 40, 4]);

const read = (sort: Planted['sort'], list: string): Planted[] =>
  list.split(' ').map((spot) => {
    const [x = 0, z = 0] = spot.split(',').map(Number);
    return { sort, x, z };
  });

export const PLANTED: readonly Planted[] = Object.freeze([
  ...read('cypress', CYPRESSES),
  ...read('parkTree', BROAD),
  ...read('streetTree', KERB),
  ...read('bench', BENCHES),
  ...read('bin', BINS),
]);

/** Whether every tree there is known, so that none has to be made up. */
export function isMapped(x: number, z: number): boolean {
  return outOf(x, z).every((outM, edge) => outM < (MAPPED_M[edge] ?? 0));
}

/** The strip of pavement before the painted houses, corner to corner. */
const FIGS = Object.freeze({ minX: -1216, maxX: -1200, minZ: 262, maxZ: 332 });

/**
 * How much of its size a tree is let grow to. The figs before the painted houses are cut back to the
 * height of the first floor, or nobody would see the houses.
 */
export function trimAt(x: number, z: number): number {
  return x > FIGS.minX && x < FIGS.maxX && z > FIGS.minZ && z < FIGS.maxZ ? 0.62 : 1;
}

export function inPark(x: number, z: number, marginM = 0): boolean {
  return outOf(x, z).every((outM) => outM < -marginM);
}

/** How far outside of each edge of the park a place is: Hayes, Steiner, Fulton and Scott Street. */
function outOf(x: number, z: number): number[] {
  return PARK_RING.map(([ax, az], i) => {
    const [bx, bz] = PARK_RING[(i + 1) % PARK_RING.length] ?? [ax, az];
    return ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / Math.hypot(bx - ax, bz - az);
  });
}
