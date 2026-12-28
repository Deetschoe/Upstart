/**
 * The measures of the Palace of Fine Arts that its stonework, its floor and the lagoon have to
 * agree on, in metres of its own plan: `along` from the middle of the rotunda towards the lagoon,
 * `across` to the north.
 */
export const PALACE_PLAN = Object.freeze({
  x: -2571,
  z: -2676,
  turnDeg: 10.25,
  /** The rotunda is eight-sided: how far its faces and the inner ones are from its middle. */
  face: 18.4,
  inner: 14.4,
  /** Half an opening, where its arch begins, and how high the order round it is. */
  open: 4.7,
  spring: 13.6,
  beam: 19.6,
  cornice: 24.6,
  attic: 33.4,
  dome: 49,
  /** The columns outside stand in pairs: this far out, and this far off the middle of a face. */
  columnOut: 20.6,
  columnSide: 6.1,
  /** The colonnade is a piece of a ring round a point in the lagoon, in two wings. */
  ringAt: 46.4,
  ringIn: 80.6,
  ringOut: 87.6,
  from: (18 * Math.PI) / 180,
  to: (74 * Math.PI) / 180,
  /** Columns in a row of a wing, first and last included. */
  columns: 13,
  wingBeam: 13.6,
  wingTop: 17.2,
  /** The hall behind it, which is shut. */
  hallIn: 100,
  hallOut: 140,
  hallTo: (65 * Math.PI) / 180,
  hallTop: 11,
});

/** A point of the ring: `turn` from the axis, positive to the north. */
export const onRing = (radius: number, turn: number): readonly [number, number] => [
  PALACE_PLAN.ringAt - Math.cos(turn) * radius,
  Math.sin(turn) * radius,
];
