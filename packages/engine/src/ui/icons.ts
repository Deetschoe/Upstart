/**
 * Every small picture on the screen that is not a thing in somebody's bag.
 *
 * One pen drew all of them: a 24 unit square, one round-ended line, corners that do not quite
 * meet. Where a shape could be from anywhere it is from here instead: the sign on its pole, the
 * meter at the kerb, the bay window, the bridge. A picture never carries a meaning alone. Whoever
 * places one says the same in words, on screen or for a screen reader.
 *
 * Markup rather than nodes, because `innerHTML` needs no SVG namespace and works wherever the
 * panels are tested. Nothing here is ever built from anything a player typed.
 */

/** The line's width, in the drawing's own units. */
const STROKE = 1.9;

const DRAWINGS = Object.freeze({
  play: '<path d="M7.4 4.8c4.2 2 8 4.3 11.3 7.1-3.3 2.9-7 5.3-11.2 7.3-.4-4.8-.4-9.6-.1-14.4Z"/>',
  phone:
    '<path d="M7.5 3.2c3-.3 6-.3 9 0 .4 5.9.4 11.8 0 17.6-3 .3-6 .3-9 0-.4-5.9-.4-11.8 0-17.6ZM10.7 17.9h2.7"/>',
  message:
    '<path d="M3.8 5.2c5.5-.5 11-.5 16.4 0 .4 3.5.4 7 0 10.5-3.2.4-6.4.5-9.6.3L6 20v-4.1l-2.2-.2c-.4-3.5-.4-7 0-10.5ZM8 9.3h8M8 12.3h5"/>',
  work: '<path d="M3.6 8.3c5.6-.4 11.2-.4 16.8 0 .3 3.7.3 7.3 0 11-5.6.4-11.2.4-16.8 0-.3-3.7-.3-7.3 0-11ZM8.8 8V5.2c2.1-.3 4.3-.3 6.4 0V8M3.7 13.2c5.5.8 11.1.8 16.6 0M12 12.7v2"/>',
  pin: '<path d="M12 21c-4-4.5-6.2-8-6.2-11.2a6.2 6.2 0 0 1 12.4 0C18.2 13 16 16.5 12 21Z"/><circle cx="12" cy="9.8" r="2.1"/>',
  map: '<path d="M3.5 6.4 9 4.3l6 2.2 5.5-2.1v13.2L15 19.7l-6-2.2-5.5 2.1ZM9 4.5v12.9M15 6.7v12.8"/>',
  bank: '<path d="M3.5 9.3 12 4.2l8.5 5.1ZM6 12v5M12 12v5M18 12v5M3.8 20.1h16.4"/>',
  calendar:
    '<path d="M4 6.2c5.3-.3 10.7-.3 16 0 .3 4.6.3 9.2 0 13.8-5.3.3-10.7.3-16 0-.3-4.6-.3-9.2 0-13.8ZM4 10.5h16M8.2 3.8v4M15.8 3.8v4"/>',
  company:
    '<path d="M4.2 20.2c0-5.5 0-11 .3-16.4 3.1-.2 6.1-.2 9.2 0 .2 5.5.3 11 .3 16.4M13.9 9.4c1.9-.1 3.7 0 5.5.2.2 3.5.3 7 .3 10.6M2.8 20.3h18.4M7.7 8h2.8M7.7 12h2.8M7.7 16h2.8"/>',
  coin: '<ellipse cx="12" cy="12" rx="8.3" ry="8.5"/><path d="M14.9 9.2c-.9-1.2-5.3-1.7-5.5.6-.2 2.5 5.7 1.7 5.5 4.3-.1 2.3-4.8 2.1-6 .4M12.1 6.3v11.5"/>',
  /** A bay window over a stoop: what the rent is for. */
  rent: '<path d="M3.4 11.1 12 3.8l8.6 7.3M5.6 9.5c-.2 3.6-.2 7.2 0 10.8h12.8c.2-3.6.2-7.2 0-10.8M9.7 20.1v-6.3h4.7v6.3"/>',
  bed: '<path d="M3.5 5.5v14M3.5 16.2h17M20.5 19.5v-6c-.1-1.5-1-2.5-2.5-2.6l-7.3-.2v5.3M7 13.6a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8Z"/>',
  lock: '<path d="M5.7 10.7c4.2-.3 8.4-.3 12.6 0 .3 3.1.3 6.2 0 9.3-4.2.4-8.4.4-12.6 0-.3-3.1-.3-6.2 0-9.3ZM8.2 10.4V7.8c.2-5 7.4-5 7.6 0v2.6M12 14.1v2.6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.2v2.6M12 18.2v2.6M3.2 12h2.6M18.2 12h2.6M5.8 5.8l1.8 1.8M16.4 16.4l1.8 1.8M18.2 5.8l-1.8 1.8M7.6 16.4l-1.8 1.8"/><circle cx="12" cy="12" r="6.3"/>',
  person:
    '<circle cx="12" cy="7.9" r="3.9"/><path d="M4.8 20.2c.4-4.6 3-6.9 7.2-6.9s6.8 2.3 7.2 6.9"/>',
  pad: '<path d="M7.7 6.9c2.9-.3 5.8-.3 8.6 0 2.9.5 4.3 4.4 4.7 8.6.2 3-2.4 3.7-3.9 1.6l-1.5-2.1H8.4l-1.5 2.1c-1.5 2.1-4.1 1.4-3.9-1.6.4-4.2 1.8-8.1 4.7-8.6ZM8.4 9.2v3M6.9 10.7h3M15.9 9.7v.1M17 12v.1"/>',
  sign: '<path d="M12 8.9v12M5 3.7c4.7-.2 9.4-.2 14 0 .2 1.7.2 3.4 0 5.1-4.7.2-9.4.2-14 0-.2-1.7-.2-3.4 0-5.1ZM8.2 6.3h7.6"/>',
  car: '<path d="M3.5 16.5c-.3-1.8-.2-3.6.3-5.2l2.1-.8 1.9-4c2.8-.6 5.7-.6 8.5 0l1.9 4 2 .8c.5 1.7.6 3.4.3 5.2ZM6 10.5h12"/><circle cx="7.4" cy="17" r="2"/><circle cx="16.7" cy="17" r="2"/>',
  /** The front of a train, coming: its one slanted window, and the rails under it. */
  train:
    '<path d="M6.4 4.6c3.7-.9 7.5-.9 11.2 0 .9 4 .9 8.1.1 12.1-3.8.6-7.6.6-11.4 0-.8-4-.8-8.1.1-12.1ZM6.1 11.3c3.9.5 7.9.5 11.8 0M9.6 7.2h4.8M9 14.1h.1M15 14.1h.1M8.6 17.2l-2.4 3.6M15.4 17.2l2.4 3.6M8 19.4h8"/>',
  bike: '<circle cx="6" cy="16" r="3.6"/><circle cx="18" cy="16" r="3.6"/><path d="M6 16l3.5-7h5.7l2.8 7M9.5 9l3.2 7H6M15.2 9l-2.5 7M14.3 6.3l.9 2.7M8 8.9h3"/>',
  /** The other end of a corridor. */
  leave:
    '<path d="M13.5 4.2c-3-.3-6-.3-9 0-.3 5.2-.3 10.4 0 15.6 3 .3 6 .3 9 0M9.8 12h10.4M16.7 8.4l3.6 3.6-3.6 3.6"/>',
  door: '<path d="M6 20.2c-.3-5.4-.3-10.8 0-16.2 4-.3 8-.3 12 0 .3 5.4.3 10.8 0 16.2M3.7 20.3h16.6M14.8 12v1.2"/>',
  lift: '<path d="M4.5 3.7c5-.3 10-.3 15 0 .3 5.5.3 11 0 16.6-5 .3-10 .3-15 0-.3-5.5-.3-11 0-16.6ZM9 10.2 12 7l3 3.2M9 13.8l3 3.2 3-3.2"/>',
  again: '<path d="M18.9 8.2A8 8 0 1 0 20 12.5M19.5 3.9l-.4 4.6-4.6-.4"/>',
  skip: '<path d="M5 5.5c3.3 1.9 6.2 4 8.9 6.5-2.7 2.5-5.6 4.6-8.9 6.5-.3-4.4-.3-8.7 0-13ZM18.3 5.2v13.6"/>',
  flag: '<path d="M5.5 21V4c4.5-1.7 8.5 1.9 13.3.3-.6 3.1-.6 5.7.1 8.8-4.9 1.6-8.9-1.9-13.4-.2"/>',
  star: '<path d="m12 3.5 2.5 5.7 6 .6-4.5 4.1 1.3 6-5.3-3.1-5.3 3.1 1.3-6-4.5-4.1 6-.6Z"/>',
  parcel:
    '<path d="m12 3.3 8.2 4c.2 3.2.2 6.3 0 9.4L12 20.8l-8.2-4.1c-.2-3.1-.2-6.2 0-9.4ZM3.9 7.4l8.1 4 8.1-4M12 11.5v9.2M7.9 5.3l8.1 4.1"/>',
  talk: '<path d="M4.3 11c0-4 3.3-6.6 7.8-6.6s7.7 2.6 7.7 6.6-3.2 6.7-7.7 6.7c-.9 0-1.7-.1-2.5-.3L5.7 20l.5-4.3C5 14.6 4.3 13 4.3 11ZM8.7 11v.1M12.1 11v.1M15.5 11v.1"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.3v5l3.3 1.9"/>',
  sun: '<circle cx="12" cy="12" r="4.1"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>',
  moon: '<path d="M19.4 14.3A8.2 8.2 0 0 1 9.6 4.5a8.2 8.2 0 1 0 9.8 9.8Z"/>',
  arrow: '<path d="M12 20V4.5M5.6 11 12 4.3l6.4 6.7"/>',
  check: '<path d="m4.5 12.8 4.7 4.9L19.7 6.3"/>',
  cross: '<path d="M6 6.2c4.1 3.7 8 7.6 11.9 11.7M18 6c-4.1 3.8-8.1 7.8-12 12"/>',
  up: '<path d="m5.3 15 6.7-6.7 6.7 6.7"/>',
  heart:
    '<path d="M12 20c-5.3-3.7-8.3-7-8.3-10.7C3.7 4.6 9.7 3.5 12 8c2.3-4.5 8.3-3.4 8.3 1.3 0 3.7-3 7-8.3 10.7Z"/>',
  drink:
    '<path d="M6 4.3c4-.3 8-.3 12 0l-1.3 7.5c-1.4 3.7-8 3.7-9.4 0ZM12 14.7v5.5M8.3 20.4h7.4M6.6 8.3h10.8"/>',
  fly: '<path d="M3.5 15.5c4-1.2 7-4 8.5-9.5 1.5 5.5 4.5 8.3 8.5 9.5-3.3.9-5.9.3-8.5-2-2.6 2.3-5.2 2.9-8.5 2ZM12 17v3.5"/>',
  land: '<path d="M12 3.5v11.3M6.3 9.4l5.7 5.7 5.7-5.7M4 20.2h16"/>',
  run: '<circle cx="14.8" cy="4.8" r="1.9"/><path d="M7.2 10.2l3.7-2.5 3.3 1.5-2.3 5 3.4 2.5-.6 4.3M14.2 9.2l2 2.7 3-.4M11.7 14.5l-2.1 3.2-4.2.6M2.8 7.5h3M2.3 13h3.5"/>',
  boost:
    '<path d="M4.5 17.7a8.7 8.7 0 1 1 15 0M12 14.5l4-5.2"/><circle cx="12" cy="14.5" r="1.3"/>',
  brake:
    '<circle cx="12" cy="12" r="7"/><path d="M12 8.2v4.6M12 15.7v.1M3 7.2c-1 3.2-1 6.4 0 9.6M21 7.2c1 3.2 1 6.4 0 9.6"/>',
  behind:
    '<path d="M4.3 9.3C8.2 4.5 16.5 4.3 20 9.7c2.3 4.3-.8 8.6-5.5 8.8M4 4.5l.2 5 5-.2"/><path d="M11 18.5v.1"/>',
  fist: '<path d="M6 11.5V8.3c.2-1.7 2.7-1.7 2.9 0V7c.2-1.7 2.8-1.7 3 0v-.4c.2-1.7 2.8-1.7 3 0v1.2c.3-1.5 2.8-1.4 2.9.3v5.7c-.2 4.5-2.9 6.3-6 6.3-3.5 0-5.8-2-5.8-5.3ZM6 11.7c2.5-.9 4.8-.6 6.5 1l-1.9 2.7"/>',
  eye: '<path d="M2.8 12C7.5 5.6 16.5 5.6 21.2 12 16.5 18.4 7.5 18.4 2.8 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  laptop:
    '<path d="M5.2 5.5c4.5-.3 9.1-.3 13.6 0 .2 3.2.2 6.4 0 9.6-4.5.2-9.1.2-13.6 0-.2-3.2-.2-6.4 0-9.6ZM2.7 18.6h18.6"/>',
  cafe: '<path d="M4.5 8.6c4.2-.3 8.3-.3 12.5 0-.2 3.7-.8 6.8-2.1 9.9-2.8.4-5.5.4-8.3 0-1.3-3.1-1.9-6.2-2.1-9.9ZM16.9 10.4c3.9-.8 3.8 4.9-1 4.8M8.6 5.9c-.7-1 .7-1.6 0-2.7M12.7 5.9c-.7-1 .7-1.6 0-2.7"/>',
  /** A paper bag by its handles: a shop. */
  bag: '<path d="M5 8.3c4.7-.3 9.3-.3 14 0 .5 4 .7 7.9.6 11.8-5.1.4-10.1.4-15.2 0-.1-3.9.1-7.8.6-11.8ZM8.7 11.2V7.3c.2-4.6 6.4-4.6 6.6 0v3.9"/>',
  tree: '<path d="M12 21v-8.5M12 16.6l3-2.3M7.3 15.3c-3.9-.3-4.7-4.9-1.5-6.3C5.5 4.8 10 2.2 13 4.3c3.5-.9 6 2.3 4.9 5.2 2.9 1.9 1.3 6-2.1 5.8M8.5 21h7"/>',
  /** One tower of the bridge. */
  tower: '<path d="M12 2.6 7 20.2M12 2.6l5 17.6M9.4 12.3h5.2M8.2 16.3h7.6M3.5 20.5h17"/>',
  /** City Hall: the dome with its lantern, over the columns. */
  dome: '<path d="M12 2.4v3.1M5.9 13.2C6 8.2 8.3 5.5 12 5.5s6 2.7 6.1 7.7M4.3 13.2c5.2-.2 10.3-.2 15.4 0M7.2 13.3v6.9M12 13.3v6.9M16.8 13.3v6.9M3.3 20.5h17.4"/>',
  /** The Ferry Building: a clock tower over a long hall. */
  clockTower:
    '<path d="M12 2.4 10 6.3h4ZM9.3 20.3c.1-4.7.3-9.3.6-13.9h4.2c.3 4.6.5 9.2.6 13.9M3.2 20.4c-.2-1.9-.2-3.8 0-5.7h6.1M20.8 20.4c.2-1.9.2-3.8 0-5.7h-6.1M2.6 20.5h18.8"/><circle cx="12" cy="10.2" r="1.3"/>',
  /** Coit Tower, with its flutes and its open top. */
  column:
    '<path d="M8.4 3.6c2.4-.3 4.8-.3 7.2 0M8.9 3.7l.1 3.2h6l.1-3.2M9 7l-.7 11.2h7.4L15 7M11.1 9.4l-.3 8.6M12.9 9.4l.3 8.6M5.6 20.6v-2.3h12.8v2.3M4.4 20.6h15.2"/>',
  /** The Palace of Fine Arts, over its lagoon. */
  rotunda:
    '<path d="M6.2 8.6C6.8 5 9 3.2 12 3.2s5.2 1.8 5.8 5.4M4.9 8.7h14.2M6.4 8.9v8.4M17.6 8.9v8.4M9.3 17.3v-4.4c0-3.4 5.4-3.4 5.4 0v4.4M3.4 17.4h17.2M4.4 20.6c1.3-.9 2.5-.9 3.8 0s2.5.9 3.8 0 2.5-.9 3.8 0 2.5.9 3.8 0"/>',
  /** St Mary's Cathedral: four sails that meet in a cross. */
  sails:
    '<path d="M12 2.4v4.4M10.4 4h3.2M12 6.8c-.5 5.8-3.1 9.6-8.2 11.6M12 6.8c.5 5.8 3.1 9.6 8.2 11.6M12 6.8v11.4M3.8 18.4c5.5-.5 10.9-.5 16.4 0M5.4 20.8h13.2"/>',
  ballpark:
    '<path d="M12 3.3a8.7 8.7 0 1 1 0 17.4 8.7 8.7 0 0 1 0-17.4ZM6.6 5.4c3 3.9 3 9.3 0 13.2M17.4 5.4c-3 3.9-3 9.3 0 13.2M8 9.2l1.8-.6M8 14.8l1.8.6M16 9.2l-1.8-.6M16 14.8l-1.8.6"/>',
  /** Pier 39: a sea lion with its nose in the air. */
  seaLion:
    '<path d="M2.6 15.4c.9 1.7 2.2 2.2 3.8 1.6 3.4-1.3 4.1-5.7 5.3-9.3.9-2.7 2.7-4.2 5.2-4.2l4.4 1.5c.2 1.6-.7 2.6-2.2 2.8l-1.9.3c.1 2.3 1.1 4.6.9 7.3-.1 1.6-.5 3-1.1 4.4h4.2M17 19.8H5.4c-1.9 0-2.9-1.6-2.8-4.4M13.2 12.6c.2 2.9-.6 5.3-2.3 7.2"/>',
  /** The sign over Fisherman's Wharf. */
  shipWheel:
    '<circle cx="12" cy="12" r="6.4"/><circle cx="12" cy="12" r="2"/><path d="M12 2.6v7.3M12 14.1v7.3M2.6 12h7.3M14.1 12h7.3M5.4 5.4l5.1 5.1M13.5 13.5l5.1 5.1M18.6 5.4l-5.1 5.1M10.5 13.5l-5.1 5.1"/>',
  /** Fort Mason: a long house of the old port, on its quay. */
  portHouse:
    '<path d="M2.6 10.6 6 6.2h12l3.4 4.4ZM4.3 10.7v6.6h15.4v-6.6M7.6 17.2v-3.5h2.6v3.5M13.8 17.2v-3.5h2.6v3.5M10.4 6V4.1h3.2V6M3.4 20.6c1.4-.9 2.9-.9 4.3 0s2.9.9 4.3 0 2.9-.9 4.3 0 2.9.9 4.3 0"/>',
  /** Hyde Street Pier: the old ship with her three masts. */
  tallShip:
    '<path d="M2.6 15.4c5.7 1.3 11.6 1.3 17.6 0l1.4-1.8M4 15.7l1.7 4.2h12l1.6-4.2M7.2 15.8V5M12.2 16.1V3M17 15.8V5.4M5 7.6h4.4M4.6 11h5.2M9.6 6h5.2M9.2 10.4h6M15 7.9h4M14.8 11.3h4.4"/>',
  kite: '<path d="M14.4 2.9 20 7.4l-6.9 7.4-4.4-6.4ZM14.4 2.9l-1.3 11.9M8.7 8.4 20 7.4M13.1 14.8c-.7 2.6-5 .6-5.5 2.9-.4 1.9-2.4 2.6-4 2.8M8.3 15.7l1.8 2.4"/>',
  hangar:
    '<path d="M2.8 20.3v-8.1l4-2.4V7.6L12 4.7l5.2 2.9v2.2l4 2.4v8.1M2.4 20.5h19.2M7.4 20.3v-6.1h9.2v6.1M12 14.2v6.1M9.4 9.8h5.2"/>',
  /** Somebody swimming in the bay. */
  swim: '<circle cx="16.6" cy="8.6" r="2.1"/><path d="M4.4 14.2 10.6 11 7.9 7.6l5-2.4M10.6 11l3.6 3.2M2.8 17c1.5-1 3-1 4.6 0s3 1 4.6 0 3-1 4.6 0 3 1 4.6 0M4.4 20.6c1.3-.8 2.5-.8 3.8 0s2.5.8 3.8 0 2.5-.8 3.8 0 2.5.8 3.8 0"/>',
  /** The hands of whoever makes something. */
  wrench:
    '<path d="M19.9 6.2a4.6 4.6 0 0 1-6.1 5.6l-6.9 7.6c-1.7 1.6-4-.8-2.4-2.4l7.6-6.9A4.6 4.6 0 0 1 17.6 4l-2.4 2.6.5 1.7 1.7.5Z"/>',
  plane:
    '<path d="M12 3c1 0 1.5 1 1.5 2.3V10l6.5 4v1.8l-6.5-2v4l2 1.6V21L12 20l-3.5 1v-1.6l2-1.6v-4l-6.5 2V14l6.5-4V5.3C10.5 4 11 3 12 3Z"/>',
  spark:
    '<path d="M12 3.2c.9 5 3.6 7.7 8.6 8.7-5 1-7.7 3.8-8.6 8.8-.9-5-3.7-7.8-8.7-8.8 5-1 7.8-3.7 8.7-8.7Z"/>',
  code: '<path d="M8.3 6.5C6.4 8.2 4.7 10 3 12c1.7 1.9 3.4 3.7 5.3 5.5M15.7 6.5c1.9 1.7 3.6 3.5 5.3 5.5-1.7 1.9-3.4 3.7-5.3 5.5M13.6 4.5l-3.2 15"/>',
  health:
    '<path d="M9.1 3.9c1.9-.2 3.9-.2 5.8 0V9c1.7 0 3.4 0 5.2.1.2 2 .2 3.9 0 5.8H14.9v5.2c-1.9.2-3.9.2-5.8 0v-5.2H3.9c-.2-1.9-.2-3.8 0-5.8H9.1Z"/>',
  chip: '<path d="M7 7.2c3.3-.2 6.7-.2 10 0 .2 3.2.2 6.4 0 9.6-3.3.2-6.7.2-10 0-.2-3.2-.2-6.4 0-9.6ZM9.5 3.6v3.3M14.5 3.6v3.3M9.5 17.1v3.3M14.5 17.1v3.3M3.5 9.5h3.3M3.5 14.5h3.3M17.2 9.5h3.3M17.2 14.5h3.3"/>',
  people:
    '<path d="M12.3 8.2a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0ZM2.8 19.5c.3-4 2.5-6 6.2-6s5.9 2 6.2 6M15.3 5.2a3.2 3.2 0 0 1 .2 6M17 13.7c2.6.5 4 2.4 4.2 5.6"/>',
  /** A paper plane, folded once. */
  send: '<path d="M20.6 3.7 3.5 10.6l6.6 3.2 3.4 6.7ZM20.4 3.9 10.3 13.6"/>',
  bell: '<path d="M4.6 17.3c1.5-1.4 1.9-3 2-6.1.2-7.1 10.6-7.1 10.8 0 .1 3.1.5 4.7 2 6.1-4.9.4-9.9.4-14.8 0ZM10.2 20.3c1 .8 2.6.8 3.6 0M12 5.6V3.7"/>',
  bellOff:
    '<path d="M16.7 17.5c-4 .3-8.1.2-12.1-.2 1.5-1.4 1.9-3 2-6.1 0-.9.2-1.7.5-2.4M9.3 6.3c3.3-1.9 7.9-.1 8.1 4.9.1 1.6.2 2.8.5 3.8M10.2 20.3c1 .8 2.6.8 3.6 0M4 3.7l16.2 16.8"/>',
  /** Three blocks of wood, struck one after the other. */
  blocks:
    '<path d="M4.2 7.3c1.3-.2 2.6-.2 3.9 0v11.4c-1.3.2-2.6.2-3.9 0ZM10.1 8.8c1.3-.2 2.6-.2 3.9 0v8.4c-1.3.2-2.6.2-3.9 0ZM16 10.3c1.3-.2 2.6-.2 3.9 0v5.4c-1.3.2-2.6.2-3.9 0Z"/>',
  /** What calls through the fog. */
  horn: '<path d="M4 9.7c3.9-.3 7.7-1.7 11.4-4.3.6 4.4.6 8.8 0 13.2-3.7-2.6-7.5-4-11.4-4.3-.5-1.5-.5-3.1 0-4.6ZM6.8 14.6l1.3 4.6M18.5 9.3c1.3 1.7 1.3 3.7 0 5.4"/>',
  /** Two rings of a chain: an address to hand to somebody. */
  link: '<path d="M10.3 13.6c-1.6-1.7-1.5-3.8.1-5.4l3-2.9c3.4-3 7.9 1.3 5 4.8l-1.8 1.9M13.7 10.4c1.6 1.7 1.5 3.8-.1 5.4l-3 2.9c-3.4 3-7.9-1.3-5-4.8l1.8-1.9"/>',
  dots: '<path d="M7.2 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM13.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM19.8 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z"/>',
  plus: '<path d="M12 5.2c.1 4.5.1 9.1 0 13.6M5.2 12c4.5-.1 9.1-.1 13.6 0"/>',
  minus: '<path d="M5.2 12c4.5-.1 9.1-.1 13.6 0"/>',
  /** The arrow on every compass: where you are. */
  here: '<path d="M19.8 4.2 4.3 10.7l6.8 2.2 2.3 6.8Z"/>',
  search:
    '<path d="M16.3 10.4a5.9 5.9 0 1 1-11.8 0 5.9 5.9 0 0 1 11.8 0ZM14.7 14.8c1.7 1.7 3.3 3.2 4.9 4.9"/>',
  /** The next corners of a way: a quarter turn, a slight one, and back where one came from. */
  turnLeft:
    '<path d="M18.5 20.3c.3-4.4.2-7.6-1-9.2-1.8-2.1-6.5-2-12.3-1.9M10 4.3 4.9 9.2l5.2 4.9"/>',
  turnRight:
    '<path d="M5.5 20.3c-.3-4.4-.2-7.6 1-9.2 1.8-2.1 6.5-2 12.3-1.9M14 4.3l5.1 4.9-5.2 4.9"/>',
  bearLeft:
    '<path d="M14.5 20.5c.2-4.3-.2-7.1-1.7-9.2-1.3-1.8-3.3-3.5-5.8-5.3M13.2 5.2 6.4 5.5l.5 6.9"/>',
  bearRight:
    '<path d="M9.5 20.5c-.2-4.3.2-7.1 1.7-9.2 1.3-1.8 3.3-3.5 5.8-5.3M10.8 5.2l6.8.3-.5 6.9"/>',
  turnBack:
    '<path d="M17.7 20.3c.2-4.3.3-8.3-.4-11.3-1-4.3-8.3-4.5-9.4 0-.5 2-.5 4-.4 6.5M3.7 11.7l3.9 4.2 4.2-4"/>',
  /** One on a spring beside a door. */
  doorBell:
    '<path d="M5.4 16.6c1.5-1.5 1.8-3.3 1.9-6 .1-3 1.8-4.9 4.7-4.9s4.6 1.9 4.7 4.9c.1 2.7.4 4.5 1.9 6-4.4.4-8.8.4-13.2 0ZM10 19.3c.9 1.5 3.1 1.5 4 0M12 5.5V3.4M4 6.2c-.7 1.2-1 2.5-1 3.9M20 6.2c.7 1.2 1 2.5 1 3.9"/>',
  /** The light on the roof of a police car. */
  siren:
    '<path d="M4.8 19.9c4.8-.3 9.6-.3 14.4 0M7.1 16.7v-3.4c.1-6.1 9.7-6.1 9.8 0v3.4c-3.3.3-6.5.3-9.8 0ZM12 11.6v2.2M12 3v2M4.4 6.1l1.5 1.4M19.6 6.1l-1.5 1.4"/>',
  cuffs:
    '<circle cx="6.9" cy="14.6" r="4.1"/><circle cx="17.1" cy="14.6" r="4.1"/><path d="M8.6 10.8c1.9-2.9 4.9-2.9 6.8 0M6.9 14.6v.1M17.1 14.6v.1"/>',
  /** Down out of the sky onto a spot. */
  drop: '<path d="M12 3v10.5M7.8 9.7l4.2 4.2 4.2-4.2M7.5 15.2c-2.6.6-4 1.5-4 2.5 0 1.9 3.7 3 8.5 3s8.5-1.1 8.5-3c0-1-1.4-1.9-4-2.5"/>',
  camera:
    '<path d="M3.6 7.6c1.5-.2 2.9-.2 4.3-.2l1.5-2.5c1.7-.2 3.5-.2 5.2 0l1.5 2.5c1.4 0 2.8 0 4.3.2.3 3.8.3 7.6 0 11.4-5.6.4-11.2.4-16.8 0-.3-3.8-.3-7.6 0-11.4ZM15.6 13a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 0 1 7.2 0Z"/>',
  /** Round to the other side: the lens that looks back at you. */
  flip: '<path d="M4.3 10.4c1-3.6 4-5.7 7.7-5.7 2.7 0 5 1.1 6.5 3.2M19.2 4.2c.1 1.5 0 2.9-.3 4.4-1.5.1-2.9 0-4.3-.4M19.7 13.6c-1 3.6-4 5.7-7.7 5.7-2.7 0-5-1.1-6.5-3.2M4.8 19.8c-.1-1.5 0-2.9.3-4.4 1.5-.1 2.9 0 4.3.4"/>',
  picture:
    '<path d="M3.7 5.3c5.5-.4 11.1-.4 16.6 0 .3 4.5.3 8.9 0 13.4-5.5.4-11.1.4-16.6 0-.3-4.5-.3-8.9 0-13.4ZM4 16.8l4.6-4.9 3.7 3.8 2.6-2.4 5 4.4M16.5 9.2a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0Z"/>',
  list: '<path d="M9.2 6.3c3.7-.1 7.3-.1 11 0M9.2 12c3.7.1 7.3.1 11 0M9.2 17.7c3.7-.1 7.3-.1 11 0M4.2 6.3h.6M4.2 12h.6M4.2 17.7h.6"/>',
  /** A strip of film: how the picture is developed. */
  film: '<path d="M4 5.3c5.3-.3 10.7-.3 16 0 .3 4.5.3 8.9 0 13.4-5.3.3-10.7.3-16 0-.3-4.5-.3-8.9 0-13.4ZM8.2 5.2v13.6M15.8 5.2v13.6M4 9.7h4M4 14.3h4M16 9.7h4M16 14.3h4"/>',
  face: '<path d="M20.4 12a8.4 8.4 0 1 1-16.8 0 8.4 8.4 0 0 1 16.8 0ZM8.3 14.2c1.9 2.7 5.5 2.7 7.4 0M9 9.3v.7M15 9.3v.7"/>',
} as const);

export type IconName = keyof typeof DRAWINGS;

export function isIconName(name: string): name is IconName {
  return Object.hasOwn(DRAWINGS, name);
}

/** One drawing at `size` pixels, in the colour of the text around it. Hidden from a reader. */
export function iconMarkup(name: IconName, size = 24): string {
  const px = String(size);
  return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${String(STROKE)}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${DRAWINGS[name]}</svg>`;
}

const attribute = (tag: string, name: string): number =>
  Number(new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1] ?? 0);

/** The same drawing as a line for a canvas, in the 24 units it was drawn in. */
export function iconPath(name: IconName): Path2D {
  const line = new Path2D();
  for (const [tag, shape] of DRAWINGS[name].matchAll(/<(\w+)[^>]*>/g)) {
    if (shape === 'path') {
      line.addPath(new Path2D(/ d="([^"]*)"/.exec(tag)?.[1] ?? ''));
      continue;
    }
    const x = attribute(tag, 'cx');
    const y = attribute(tag, 'cy');
    const wide = attribute(tag, shape === 'circle' ? 'r' : 'rx');
    line.moveTo(x + wide, y);
    line.ellipse(x, y, wide, shape === 'circle' ? wide : attribute(tag, 'ry'), 0, 0, Math.PI * 2);
  }
  return line;
}

/** The same in an element of its own. */
export function icon(name: IconName, size = 24, className = 'up-icon'): HTMLElement {
  const node = document.createElement('span');
  node.className = className;
  node.innerHTML = iconMarkup(name, size);
  return node;
}
