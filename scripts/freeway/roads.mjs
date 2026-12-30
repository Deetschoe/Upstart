/**
 * Which freeways and ramps stand on columns, each as the ways of the map it is made of, in the
 * order they are driven. `lay.mjs` works out the rest from `content/osm/freeways.txt`.
 *
 * `from` and `to` say where a road meets the ground: so many metres of it at that end stay a street
 * of the city, which is what the kerb, the crossing and the junction at its foot are made of. A road
 * with neither leaves from another road up there, or goes into one.
 */
export const ROADS = Object.freeze({
  // I-80, the skyway. It takes over from the road that crossing/ lays at 18th Street.
  E80: { from: 0, startZ: 1641, ways: [478345678, 1213789620, 617895234, 31129765, 617730081, 123741465, 123741454, 394443188, 394443190, 859701761, 394443187, 394443189, 513706009, 31129771, 839972870, 123741452, 661905443, 739661211, 50690291, 661905446], endM: 330, endY: 35.1 },
  W80: { to: 0, endZ: 1641, startM: 330, startY: 43.3, ways: [8921938, 1343738800, 120813417, 202485364, 1343730967, 617730080, 510583844, 845978827, 31129732, 254299122, 1343735695, 154966358, 26943964, 58841187] },
  // I-280 with its end at King Street and the pair of ramps at Sixth.
  N280: { from: 0, startZ: 1742, to: 48, ways: [681658474, 48569999, 123867457, 123867455, 617730085, 32007403] },
  S280: { from: 60, to: 0, endZ: 1745, ways: [30454437, 617730086, 32007409, 123867419, 123867417, 48570005] },
  off6: { to: 40, ways: [508664746, 22277701, 27659857, 394443193, 1122562434, 27432750, 27669012] },
  on6: { from: 40, ways: [8918874, 27660104, 617730087] },
  // The ramps of I-80.
  off4: { to: 34, ways: [8915415, 754401925, 754401924, 31560837, 754401923] },
  off5: { to: 34, ways: [8915062, 417400772, 839813778, 28824888, 394443192] },
  on5: { from: 34, ways: [394443195, 26779600, 839813777, 1118881224, 394443196, 28825281] },
  on4: { from: 34, ways: [8915151, 31609103, 876616474] },
  off7: { to: 74, ways: [8915117, 8915115, 1064362373] },
  off7s: { to: 24, ways: [27432609, 513705405] },
  on8e: { from: 26, ways: [8915123, 1161024302, 27093144] },
  off8w: { to: 34, ways: [26779355, 394443194, 8915704, 394443198, 525662692] },
  off8s: { to: 20, ways: [27093008] },
  on8w: { from: 46, ways: [8915588, 27397440, 394443199] },
  // The Central Freeway and what joins it to the skyway.
  N101: { to: 30, ways: [8915288, 27167768, 617730082, 119237653, 222603227, 1520221792, 8922462, 28596014] },
  S101: { from: 38, ways: [28596015, 222603228, 222603229, 33111467, 628897455, 119237698, 765856919, 765856567, 765856566, 765856920, 1464489028, 256787734] },
  C2E: { ways: [617730083, 179235236, 765856755, 765856573, 765856572, 765856754] },
  W2N: { ways: [8915263, 27167756, 765856753, 765856570, 765856571, 765856756, 617730084] },
  off9: { to: 12, lanes: 1, ways: [394691476, 1020770381, 8915254, 27093197, 515521092] },
  on10: { from: 30, ways: [1111545068, 8915261, 394691481, 26944068] },
  off13: { to: 26, ways: [25337748, 395566672, 27167749, 119237657] },
  on13: { from: 26, ways: [385184173, 692910508, 27167746, 198651498] },
}); // prettier-ignore

/** Two carriageways of one freeway: side by side they are one deck, whatever the map says of either. */
export const TWINS = Object.freeze([
  ['N280', 'S280'],
  ['N101', 'S101'],
]);

/**
 * Taken off the ground and not put up. The ramps between I-280 and 18th Street run over the ones to
 * Mariposa Street, and 18th Street over all of them: here the freeway still lies on the ground there.
 * The ones on Rincon Hill go to the Bay Bridge or come from it, where nobody drives, and are steeper
 * than a car takes.
 */
export const DROPPED = Object.freeze([
  8915244, 1563350187, 394691480, 394691479, 8915636, 40829048, 8915638, 953287542, 1563350186,
  619027325, 110361656, 417400771, 111319423, 27397919, 712552382, 31129372, 60319196, 397094812,
  175354957, 423425773, 397094805, 397094807, 839972871, 661905445, 179235237, 1021031302, 468201421,
  1122562271, 1122562272, 27772070, 394443197,
]); // prettier-ignore
