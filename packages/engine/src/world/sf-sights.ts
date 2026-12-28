/**
 * The parks and the well-known buildings of the city, for the map: what they are called, how far
 * they reach, and where in them a person can stand.
 *
 * The city itself has no names in it. The outlines are those of `content/osm`, which the ground of
 * the model was painted from, with the corners nobody would miss at the size of a map left out and
 * cut off where the model ends. `sf-sights.test.ts` holds them against both.
 */

import type { SightSign } from '../ui/map-pins.js';

export interface Sight {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  /** Where somebody who comes to see it is put down, and which way they look. */
  readonly stand: { readonly x: number; readonly z: number; readonly headingRad: number };
  /** Its own drawing on the map, where the one of all landmarks would not do. */
  readonly sign?: SightSign;
}

export interface Park extends Sight {
  /** One or more lawns, each `x, z, x, z` from corner to corner, engine metres. */
  readonly outlines: readonly (readonly number[])[];
}

// prettier-ignore
export const PARKS: readonly Park[] = Object.freeze([
  { id: 'alamo-square', name: 'Alamo Square', x: -1366, z: 281, stand: { x: -1345, z: 300, headingRad: 1.57 },
    outlines: [[-1486,392, -1483,395, -1217,353, -1250,166, -1514,209]] },
  { id: 'panhandle', name: 'The Panhandle', x: -2482, z: 727, stand: { x: -2481.5, z: 727.2, headingRad: 3.34 },
    outlines: [[-3031,766, -2968,755, -2920,755, -1925,595, -1911,678, -2926,841, -2943,840, -2945,853, -3031,867]] },
  { id: 'golden-gate-park', name: 'Golden Gate Park', x: -3018, z: 1282, stand: { x: -3012, z: 1240, headingRad: 0.39 },
    outlines: [[-3031,1367, -2992,1363, -3031,1116]] },
  { id: 'washington-square', name: 'Washington Square', x: 804, z: -2446, stand: { x: 803.7, z: -2445.8, headingRad: 5.11 },
    outlines: [[727,-2473, 730,-2452, 792,-2398, 864,-2409, 853,-2492]] },
  { id: 'yerba-buena', name: 'Yerba Buena Gardens', x: 1471, z: -650, stand: { x: 1471.2, z: -649.4, headingRad: 3.73 },
    outlines: [[1559,-637, 1519,-683, 1516,-680, 1506,-690, 1503,-687, 1459,-735, 1447,-723, 1439,-732, 1390,-686, 1403,-673, 1403,-648, 1411,-632, 1445,-604, 1489,-549, 1504,-564, 1487,-581, 1492,-585, 1500,-576]] },
  { id: 'union-square', name: 'Union Square', x: 1025, z: -1007, stand: { x: 1024.9, z: -1007.4, headingRad: 4.12 },
    outlines: [[961,-1024, 969,-972, 981,-962, 1077,-976, 1088,-986, 1080,-1043, 1071,-1053, 971,-1038]] },
  { id: 'civic-center', name: 'Civic Center Plaza', x: 136, z: -64, stand: { x: 135.7, z: -64.2, headingRad: -1.13 },
    outlines: [[97,29, 210,11, 193,-92, 181,-112, 176,-146, 185,-148, 184,-158, 174,-164, 148,-160, 150,-151, 106,-144, 83,-149, 69,-146, 64,-138, 89,24]] },
  { id: 'lafayette', name: 'Lafayette Park', x: -749, z: -1411, stand: { x: -748.9, z: -1410.8, headingRad: 0.2 },
    outlines: [[-602,-1383, -596,-1344, -865,-1301, -893,-1476, -624,-1520, -609,-1422, -651,-1415, -645,-1376]] },
  { id: 'alta-plaza', name: 'Alta Plaza', x: -1628, z: -1369, stand: { x: -1627.9, z: -1368.9, headingRad: 0 },
    outlines: [[-1748,-1260, -1776,-1435, -1507,-1478, -1480,-1303]] },
  { id: 'jefferson-square', name: 'Jefferson Square', x: -572, z: -325, stand: { x: -571.9, z: -325, headingRad: 0.98 },
    outlines: [[-699,-261, -712,-346, -445,-389, -431,-304]] },
  { id: 'duboce', name: 'Duboce Park', x: -1247, z: 1031, stand: { x: -1249.3, z: 1030.5, headingRad: 3.34 },
    outlines: [[-1399,935, -1373,1076, -1349,1075, -1350,1067, -1290,1061, -1238,1063, -1105,1053, -1115,989, -1268,1012, -1375,1015, -1389,934]] },
  { id: 'buena-vista', name: 'Buena Vista Park', x: -1954, z: 1150, stand: { x: -1956.7, z: 1149.7, headingRad: 0 },
    outlines: [[-2106,943, -2099,992, -2042,1019, -2035,1040, -2126,1121, -2165,1259, -2161,1292, -2145,1343, -2104,1381, -2085,1419, -2018,1439, -1898,1328, -1846,1233, -1734,1160, -1695,1091, -1798,946, -1873,908]] },
  { id: 'corona-heights', name: 'Corona Heights', x: -1708, z: 1554, stand: { x: -1712.4, z: 1556.3, headingRad: 0 },
    outlines: [[-1610,1724, -1598,1647, -1546,1626, -1584,1513, -1568,1484, -1647,1460, -1637,1436, -1685,1418, -1695,1443, -1774,1413, -1874,1507, -1925,1511, -1779,1627, -1649,1566, -1620,1613, -1728,1656, -1756,1704]] },
  { id: 'huntington', name: 'Huntington Park', x: 615, z: -1479, stand: { x: 615, z: -1479.3, headingRad: 0.98 },
    outlines: [[583,-1517, 634,-1525, 647,-1442, 596,-1434]] },
  { id: 'sue-bierman', name: 'Sue Bierman Park', x: 2038, z: -1905, stand: { x: 2037.9, z: -1904.9, headingRad: 3.34 },
    outlines: [[2006,-1948, 1975,-1937, 1970,-1931, 1982,-1857, 2048,-1867, 2050,-1854, 2077,-1859, 2087,-1870, 2102,-1873, 2100,-1888, 2115,-1894, 2082,-1947, 2073,-1954]] },
  { id: 'pioneer', name: 'Pioneer Park', x: 1177, z: -2663, stand: { x: 1176.7, z: -2661, headingRad: 4.71 },
    outlines: [[1226,-2570, 1204,-2552, 1146,-2543, 1138,-2553, 1127,-2560, 1116,-2630, 1110,-2643, 1100,-2642, 1099,-2696, 1140,-2732, 1141,-2744, 1137,-2751, 1268,-2770, 1276,-2712, 1204,-2701]] },
  { id: 'rincon', name: 'Rincon Park', x: 2601, z: -1375, stand: { x: 2601.3, z: -1374.2, headingRad: 5.5 },
    outlines: [[2697,-1225, 2560,-1376, 2498,-1515, 2504,-1521, 2668,-1347, 2655,-1357, 2650,-1353, 2702,-1228]] },
  { id: 'south-park', name: 'South Park', x: 2216, z: -301, stand: { x: 2219.9, z: -291.9, headingRad: 3.93 },
    outlines: [[2160,-245, 2168,-243, 2180,-248, 2271,-340, 2274,-357, 2266,-360, 2253,-354, 2163,-265, 2158,-254]] },
  { id: 'patricias-green', name: "Patricia's Green", x: -463, z: 295, stand: { x: -455.7, z: 297.7, headingRad: 0.2 },
    outlines: [[-466,341, -446,338, -460,249, -481,252]] },
  { id: 'great-meadow', name: 'Fort Mason', x: -997, z: -2861, stand: { x: -999.3, z: -2859.9, headingRad: 0 },
    outlines: [[-1124,-2909, -1085,-2732, -969,-2751, -965,-2804, -1033,-2811, -1044,-2824, -1033,-2841, -997,-2827, -952,-2834, -932,-2849, -929,-2877, -890,-2883, -827,-2931, -838,-2957, -977,-2957, -1042,-2927, -1047,-2896, -1087,-2891]] },
  { id: 'palace', name: 'Palace of Fine Arts', x: -2524, z: -2684, stand: { x: -2450, z: -2578, headingRad: 3.63 }, sign: 'rotunda',
    outlines: [[-2425,-2558, -2468,-2824, -2549,-2820, -2558,-2822, -2561,-2840, -2603,-2820, -2609,-2812, -2580,-2776, -2602,-2752, -2617,-2722, -2622,-2668, -2602,-2619, -2575,-2592, -2548,-2578, -2564,-2534]] },
  { id: 'moscone', name: 'Moscone Park', x: -1230, z: -2588, stand: { x: -1229.9, z: -2588.1, headingRad: 0.59 },
    outlines: [[-1379,-2655, -1351,-2477, -1080,-2521, -1109,-2699]] },
  { id: 'francisco', name: 'Francisco Park', x: -151, z: -2790, stand: { x: -151.6, z: -2790.3, headingRad: 1.57 },
    outlines: [[-216,-2800, -214,-2747, -201,-2709, -77,-2729, -100,-2874, -224,-2851]] },
  { id: 'george-sterling', name: 'George Sterling Park', x: -105, z: -2509, stand: { x: -141, z: -2511, headingRad: 5.69 },
    outlines: [[-173,-2543, -158,-2447, -117,-2456, -119,-2465, -33,-2479, -47,-2563]] },
  { id: 'franklin-square', name: 'Franklin Square', x: 861, z: 1541, stand: { x: 861.5, z: 1541.2, headingRad: 2.75 },
    outlines: [[774,1487, 783,1610, 942,1597, 939,1542, 949,1541, 945,1475]] },
  { id: 'jackson', name: 'Jackson Playground', x: 1719, z: 1620, stand: { x: 1719, z: 1619.6, headingRad: 3.14 },
    outlines: [[1639,1565, 1650,1687, 1798,1675, 1788,1552]] },
  { id: 'china-basin', name: 'China Basin Park', x: 2706, z: 291, stand: { x: 2704, z: 289.9, headingRad: 0.2 },
    outlines: [[2583,258, 2580,303, 2635,312, 2640,378, 2656,377, 2651,316, 2710,321, 2715,372, 2732,370, 2728,323, 2775,328, 2780,367, 2796,366, 2793,314, 2819,311, 2802,253, 2781,235]] },
  { id: 'embarcadero-plaza', name: 'Embarcadero Plaza', x: 2142, z: -1787, stand: { x: 2141.8, z: -1786.9, headingRad: 2.16 },
    outlines: [[2051,-1855, 2059,-1807, 2121,-1746, 2137,-1763, 2229,-1672, 2263,-1706, 2208,-1748, 2174,-1785, 2115,-1894, 2100,-1888, 2102,-1873, 2087,-1870, 2077,-1859]] },
  { id: 'mission-creek', name: 'Mission Creek Park', x: 2115, z: 752, stand: { x: 2116.2, z: 753.4, headingRad: 2.36 },
    outlines: [[2186,651, 2203,642, 2373,467, 2407,502, 2050,856, 2025,902, 2005,922, 1969,937, 1930,962, 1870,971, 1832,1002, 1806,980, 1812,973, 1828,986, 1847,971, 1891,921, 1964,851], [1933,773, 2102,606, 2062,566, 2101,528, 2140,568, 2307,399, 2322,414, 2283,442, 1803,932, 1816,954, 1806,980, 1737,909, 1739,892, 1894,734]] },
  { id: 'bayfront', name: 'Bayfront Park', x: 2945, z: 1166, stand: { x: 2944.8, z: 1166, headingRad: 3.93 },
    outlines: [[2897,1033, 2904,1028, 2965,1025, 3002,1126, 2975,1221, 2975,1282, 2939,1352, 2921,1346]] },
  { id: 'kimbell', name: 'Raymond Kimbell Park', x: -1408, z: -453, stand: { x: -1407.7, z: -452.2, headingRad: 1.77 },
    outlines: [[-1468,-543, -1361,-562, -1331,-373, -1458,-352, -1473,-393, -1480,-437, -1489,-443, -1491,-455, -1465,-459, -1472,-499, -1460,-501]] },
  { id: 'presidio', name: 'The Presidio', x: -2771, z: -2105, stand: { x: -2700, z: -2250, headingRad: 2.36 },
    outlines: [[-3031,-1318, -2403,-1476, -2431,-1709, -2460,-1709, -2459,-1796, -2442,-1795, -2530,-2510, -2585,-2523, -2628,-2554, -2681,-2619, -2698,-2666, -2693,-2733, -2671,-2784, -2646,-2817, -2577,-2880, -2585,-2957, -3031,-2957]] },
] as const);

/** The ones `sf-landmarks.ts` builds, where it builds them. */
export const LANDMARKS: readonly Sight[] = Object.freeze([
  {
    id: 'city-hall',
    name: 'City Hall',
    x: -6,
    z: -43.3,
    stand: { x: 112.5, z: -62.3, headingRad: -1.41 },
    sign: 'dome',
  },
  {
    id: 'salesforce-tower',
    name: 'Salesforce Tower',
    x: 1955.1,
    z: -1213.1,
    stand: { x: 1933.2, z: -963.1, headingRad: 3.05 },
  },
  {
    id: 'transamerica-pyramid',
    name: 'Transamerica Pyramid',
    x: 1440.05,
    z: -1812.9,
    stand: { x: 1261.6, z: -1960.7, headingRad: 0.88 },
  },
  {
    id: '555-california-street',
    name: '555 California Street',
    x: 1355.7,
    z: -1471.8,
    stand: { x: 1138.6, z: -1390.8, headingRad: 1.93 },
  },
  {
    id: '181-fremont',
    name: '181 Fremont',
    x: 2099.7,
    z: -1210.2,
    stand: { x: 2232.8, z: -1016.7, headingRad: -2.54 },
  },
  {
    id: 'ferry-building',
    name: 'Ferry Building',
    x: 2261.5,
    z: -1853.1,
    stand: { x: 2199.4, z: -1802.6, headingRad: 2.25 },
    sign: 'clockTower',
  },
  {
    id: 'coit-tower',
    name: 'Coit Tower',
    x: 1172,
    z: -2615.6,
    stand: { x: 1183.6, z: -2547.6, headingRad: -2.97 },
    sign: 'column',
  },
  {
    id: 'st-marys-cathedral',
    name: "St Mary's Cathedral",
    x: -547,
    z: -596,
    stand: { x: -548.5, z: -671, headingRad: 0.02 },
    sign: 'sails',
  },
  {
    id: 'oracle-park',
    name: 'Oracle Park',
    x: 2625,
    z: 45,
    stand: { x: 2463.5, z: 0.3, headingRad: 1.3 },
    sign: 'ballpark',
  },
] as const);
