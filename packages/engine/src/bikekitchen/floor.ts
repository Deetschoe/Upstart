/** Where things are in the workshop, for the room and for whoever walks about in it. */

export const HALL = Object.freeze({ width: 9.4, depth: 12, height: 4.7 });

/** The ones by the door. */
export const FREE_RACK = Object.freeze({
  x: 3.35,
  z: 2.6,
  stand: Object.freeze({ x: 2.05, z: 2.6 }),
});

export const DESK = Object.freeze({ x: 0.9, z: 10.3 });
export const JAR = Object.freeze({
  x: 1.75,
  stand: Object.freeze({ x: 1.6, z: 9.35 }),
});
