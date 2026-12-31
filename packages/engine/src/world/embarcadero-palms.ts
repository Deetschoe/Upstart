/**
 * The date palms along the Embarcadero, from the ballpark to the piers of the cruise ships, where
 * OpenStreetMap has each of them (c, ODbL). `scripts/sf-furniture.mjs` hands them to the planner.
 */
import { SF_FURNITURE } from './sf-furniture.js';
import type { PlantedPlace } from './sf-furniture-plan.js';

/** `x,z` in whole metres, from north to south. */
const PALMS = `
1201,-3077 1197,-3071 1226,-3061 1223,-3055 1252,-3045 1248,-3038 1278,-3027 1273,-3020
1301,-3009 1295,-3002 1323,-2989 1316,-2982 1343,-2970 1446,-2880 1438,-2871 1459,-2869
1476,-2853 1496,-2818 1516,-2810 1532,-2768 1549,-2744 1575,-2728 1565,-2722 1609,-2680
1603,-2668 1619,-2666 1630,-2647 1621,-2641 1647,-2623 1638,-2618 1662,-2602 1653,-2596
1678,-2580 1669,-2573 1694,-2556 1685,-2550 1710,-2533 1702,-2526 1727,-2509 1718,-2503
1799,-2406 1817,-2380 1808,-2374 1835,-2356 1826,-2350 1851,-2331 1842,-2325 1862,-2316
1852,-2310 1920,-2213 1936,-2190 1953,-2166 1978,-2148 1970,-2142 2005,-2111 1996,-2106
2024,-2086 2014,-2079 2041,-2062 2031,-2054 2054,-2042 2073,-2019 2097,-1956 2084,-1947
2105,-1944 2093,-1936 2112,-1933 2100,-1924 2119,-1923 2107,-1914 2128,-1913 2113,-1905
2124,-1888 2129,-1879 2121,-1877 2133,-1872 2125,-1869 2136,-1863 2130,-1860 2140,-1856
2132,-1852 2143,-1847 2136,-1844 2147,-1839 2140,-1835 2151,-1831 2144,-1827 2156,-1823
2148,-1819 2160,-1815 2153,-1811 2164,-1808 2157,-1803 2169,-1800 2161,-1795 2166,-1787
2158,-1780 2164,-1774 2196,-1766 2190,-1759 2179,-1759 2203,-1759 2173,-1754 2208,-1753
2197,-1753 2184,-1752 2179,-1748 2203,-1747 2215,-1747 2222,-1741 2209,-1741 2230,-1735
2217,-1734 2237,-1730 2224,-1728 2244,-1725 2231,-1723 2251,-1719 2239,-1718 2297,-1718
2246,-1712 2306,-1708 2253,-1706 2315,-1698 2324,-1688 2333,-1677 2366,-1638 2359,-1631
2384,-1618 2376,-1611 2402,-1599 2394,-1593 2421,-1579 2413,-1572 2438,-1560 2432,-1552
2457,-1539 2491,-1490 2469,-1481 2501,-1468 2476,-1459 2510,-1445 2483,-1436 2518,-1423
2492,-1413 2528,-1401 2502,-1390 2539,-1382 2549,-1364 2578,-1304 2597,-1284 2626,-1275
2615,-1265 2645,-1257 2634,-1246 2663,-1238 2652,-1228 2707,-1161 2730,-1146 2717,-1140
2739,-1120 2724,-1117 2751,-1064 2737,-1061 2755,-1039 2742,-1036 2761,-1007 2763,-976 2764,-945
2744,-884 2743,-854 2741,-825 2739,-798 2737,-770 2752,-767 2734,-738 2751,-738 2748,-711
2748,-689 2728,-622 2726,-595 2724,-567 2738,-566 2723,-539 2732,-475 2718,-475 2717,-447
2730,-445 2714,-417 2728,-416 2726,-384 2725,-357 2707,-298
`;
/** Nothing else is planted or stood closer to one of them. */
const ALONE_M = 5;
/** A stem stands this far in from the kerb. */
const KERB_M = 0.9;
/** The roads of the game are a little wider than those of the map: as far as this a palm steps aside. */
const ASIDE_M = 4.5;
const STEP_M = 0.5;
const WAYS = 16;
/** Two that stepped aside to one place are one. */
const APART_M = 3;

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Where the map has them. */
export const MAPPED_PALMS: readonly Spot[] = Object.freeze(
  PALMS.trim()
    .split(/\s+/)
    .map((pair) => {
      const [x, z] = pair.split(',').map(Number) as [number, number];
      return { x, z };
    }),
);

/** All of them that find ground beside the road, each where that is nearest. */
export function embarcaderoPalms(isRoad: (x: number, z: number) => boolean): PlantedPlace {
  const isClear = (x: number, z: number): boolean =>
    !isRoad(x, z) && around(KERB_M).every(([dx, dz]) => !isRoad(x + dx, z + dz));
  const stood: Spot[] = [];
  for (const { x, z } of MAPPED_PALMS) {
    let spot: Spot | null = isClear(x, z) ? { x, z } : null;
    for (let m = STEP_M; spot === null && m <= ASIDE_M; m += STEP_M) {
      const way = around(m).find(([dx, dz]) => isClear(x + dx, z + dz));
      if (way !== undefined) spot = { x: x + way[0], z: z + way[1] };
    }
    if (spot === null) continue;
    const { x: atX, z: atZ } = spot;
    if (stood.every((other) => Math.hypot(other.x - atX, other.z - atZ) > APART_M))
      stood.push(spot);
  }
  return Object.freeze({
    items: stood.map(({ x, z }) => ({ kind: SF_FURNITURE.palm, x, z, headingRad: 0 })),
    has: (x: number, z: number): boolean =>
      stood.some((palm) => Math.hypot(palm.x - x, palm.z - z) < ALONE_M),
  });
}

/** The plaza by the Ferry Building counts some of them among its trees: those stand as palms. */
export function withPalms(
  places: readonly PlantedPlace[],
  palms: PlantedPlace,
): readonly PlantedPlace[] {
  const isCounted = ({ kind, x, z }: PlantedPlace['items'][number]): boolean =>
    kind < SF_FURNITURE.lamp && palms.has(x, z);
  return [
    ...places.map((place) => ({
      items: place.items.filter((item) => !isCounted(item)),
      has: (x: number, z: number): boolean => place.has(x, z),
    })),
    palms,
  ];
}

function around(m: number): readonly (readonly [dx: number, dz: number])[] {
  return Array.from({ length: WAYS }, (_, way) => {
    const rad = (way / WAYS) * Math.PI * 2;
    return [Math.cos(rad) * m, Math.sin(rad) * m] as const;
  });
}
