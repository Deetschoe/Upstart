/**
 * The seam that things living in the city plug into: people, traffic, shops, the airport.
 *
 * The runtime owns the frame, the player and the car. A layer owns everything about one kind of
 * thing in the world, and the two meet only here. A layer never imports the runtime, and the
 * runtime never learns what a layer is about.
 *
 * Every method but `update` and `dispose` is optional, so a layer says only what it means.
 */

import type { PlayerId } from '@upstart/shared';
import type { Mesh, PerspectiveCamera, Scene } from 'three';

import type { Mixer } from '../audio/mixer.js';
import type { Situation } from '../audio/voice-lines.js';
import type { HandsAt } from '../character/hand-pose.js';
import type { LoadedCharacter } from '../character/loader.js';
import type { CharacterLook } from '../character/look.js';
import type { Inventory, ItemKind } from '../gameplay/inventory.js';
import type { SavedPlaces } from '../gameplay/saved-places.js';
import type { StoryEvent, StoryView } from '../gameplay/story.js';
import type { Wallet } from '../gameplay/wallet.js';
import type { PadLabels } from '../input/gamepad.js';
import type { Haptics } from '../input/haptics.js';
import type { Meal } from '../gameplay/meal.js';
import type { PersonId } from '../people/cast-ids.js';
import type { Tone } from '../people/greeting.js';
import type { Gesture } from '../people/pose.js';
import type { MaterialRegistry } from '../render/materials.js';
import type { SceneBudget } from '../render/scene-budget.js';
import type { Honk } from '../vehicle/horn.js';
import type { LoanedRide } from '../vehicle/loaned.js';
import type { MapLand, MapSource } from '../ui/map-land.js';
import type { CompassMark } from '../hud/compass-strip.js';
import type { IconName } from '../ui/icons.js';
import type { MapPin } from '../ui/map-pins.js';
import type { PauseEntry } from '../ui/pause-menu.js';
import type { Car } from '../traffic/driving.js';
import type { Blocker } from '../world/blockers.js';
import type { PlaceFinder } from '../world/place-search.js';
import type { LandSurface } from '../world/sf-landing.js';

/** `mission` is the detailed bake; `city` is the San Francisco model and the land south of it. */
export type WorldKind = 'mission' | 'city';

export interface WorldPose {
  readonly x: number;
  readonly z: number;
  /** 0 faces +z (south); positive turns towards +x (east). As `CharacterController`. */
  readonly headingRad: number;
  /** Where the camera looks, when that is not where the body faces. */
  readonly lookRad?: number;
}

/** One object, rewritten every frame. Copy what you need to keep. */
export interface WorldFrame {
  readonly deltaS: number;
  readonly elapsedS: number;
  readonly world: WorldKind;
  /** A menu is up over the world. Keep things drawn and standing, start nothing new. */
  readonly held: boolean;
  /** The overhead builder camera is in charge. */
  readonly detached: boolean;
  /** Which of the game's own screens the player has open over the street. */
  readonly open?: 'map' | 'bag' | 'chat' | null;
  /** How many lines they have typed and said out loud so far. */
  readonly linesSaid?: number;
  /** Where the stick is, `-1`–`1`: x to the right, z ahead. Nought while anything else has it. */
  readonly steerX?: number;
  readonly steerZ?: number;
  readonly player: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly headingRad: number;
    readonly speedMps: number;
    readonly alive: boolean;
    readonly mode: 'onFoot' | 'driving' | 'passenger';
    readonly flying: boolean;
    readonly drunk?: boolean;
    /** Off the ground by their own legs. */
    readonly jumping?: boolean;
  };
  /** What the player is driving, or `null` on foot. */
  readonly ride: {
    readonly kind: 'car' | 'bike';
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly headingRad: number;
    readonly speedMps: number;
    /** Set for something a layer has lent them, which is not the size their own is. */
    readonly loan?: LoanedRide | null;
  } | null;
  /** The player's bicycle, wherever they left it. */
  readonly bike?: { readonly x: number; readonly z: number; readonly headingRad: number } | null;
  /** The player's car wherever it is, driven or parked, so traffic can wait behind it. */
  readonly car: { readonly x: number; readonly z: number; readonly headingRad: number } | null;
  /** What friends are in or have left standing, for traffic to draw and to wait behind. */
  readonly friendCars?: {
    readonly drawn: readonly Car[];
    readonly solid: readonly Car[];
  };
  readonly camera: PerspectiveCamera;
  /** The camera's heading on the ground, a unit vector. For deciding what is worth spawning. */
  readonly forwardX: number;
  readonly forwardZ: number;
  /**
   * The player is holding the view behind. `forwardX` and `forwardZ` are then what is on screen
   * for a moment, not where anybody is going, so nothing out of sight should be given up for it.
   */
  readonly lookBack: boolean;
  readonly story: StoryView | null;
  /** Story chapters finished so far, this visit or an earlier one. Opens the shops. */
  readonly chaptersDone: number;
}

/** Somebody from the cast, wanted in a particular place for as long as the request stands. */
export interface StagedPerson {
  readonly id: PersonId;
  readonly at: WorldPose;
  /** Height of the floor they stand on, for a room. Left out, the street is probed. */
  readonly y?: number;
  /** What they say when talked to, one line at a time, in place of their usual small talk. */
  readonly says?: readonly string[];
  /** What the player can answer to the last of `says`. Which one it was comes with the event. */
  readonly replies?: readonly { readonly say: string; readonly answer: readonly string[] }[];
  /** Somewhere they are on their way to, moved by whoever staged them. They keep up with it. */
  readonly lead?: Readonly<WorldPose>;
  /** Sitting down, for a café chair or a desk. */
  readonly seated?: boolean;
  /** Behind a counter: once they have said what they had to say, the button is the counter's. */
  readonly serves?: boolean;
  /** What their hands are at while nobody is talking to them. */
  readonly hands?: Gesture;
  /** Who they are this time, over their bubble, in place of what the cast calls them. */
  readonly name?: string;
  readonly role?: string;
  /** They were heard out. An index into `replies`, or `null` when nothing was picked. */
  onHeard?(choice: number | null): void;
}

/** A room the player is inside. While there is one, the world outside stops being solid. */
export interface Room {
  readonly id: string;
  /** Floor height, or `null` outside the walls. */
  floorAt(x: number, z: number): number | null;
  readonly blockers: readonly Blocker[];
  /** How far a chair he could take is, `0` in one. Whoever else wants the button is nearer. */
  readonly seatM?: number;
  /** Where walls are close, how near to the camera the picture begins. Half a metre otherwise. */
  readonly nearM?: number;
  /** How much of the camera's arm stays inside, `0`–`1`. */
  armClear?(
    from: { readonly x: number; readonly y: number; readonly z: number },
    to: { readonly x: number; readonly y: number; readonly z: number },
  ): number;
}

/** A line down the middle of a road, for traffic to follow and the map to draw. */
export interface RoadLine {
  readonly points: readonly { readonly x: number; readonly z: number }[];
  readonly lanesEachWay: number;
  /** Only from the first point to the last, with the lanes to both sides of the line. */
  readonly oneWay?: boolean;
  readonly laneWidthM: number;
  readonly speedMps: number;
  /** Where it takes over from a wider one: how far from the line each lane lies at its first point. */
  readonly startsAt?: { readonly offsets: readonly number[]; readonly overM: number };
}

export type Destination = 'mission' | 'airport' | 'city';

/** A phone that is out, and what it asks of the picture behind it. */
export interface PhoneOut {
  /** `camera` looks where the player does, `selfie` back at them. */
  readonly view: 'phone' | 'camera' | 'selfie';
  /** `1` as the eye sees it. */
  readonly zoom: number;
  /** Which pose to pull in front of the lens. */
  readonly pose: number;
}

/** A picture of the game, cut out of the page. All in CSS pixels of the window. */
export interface PhoneShot {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  /** What it is drawn on, filled from corner to corner. */
  readonly onto: HTMLCanvasElement;
  readonly onTaken: () => void;
}

export interface PreviewWay {
  readonly leftM: number;
  /** `null` until it is found, and where there is none. The same list while it is the same. */
  readonly xz: ArrayLike<number> | null;
}

/** What is seen of the player when they look at their own hand. */
export interface HandLook {
  readonly skin: string;
  /** The cloth at the wrist, or `null` where the arm is bare. */
  readonly sleeve: string | null;
}

/** What the runtime lends whoever has a phone in the player's hand. */
export interface PhoneHost {
  /** Not while falling, flying fast or being knocked about. */
  readonly mayBeOut: boolean;
  /** The hand that holds it, as its owner is dressed at the moment. */
  readonly hand: HandLook;
  /** The way they look, clockwise from north, for the light on it. */
  readonly headingRad: number;
  /** Nobody to be seen behind the glass of some vehicles. */
  readonly canSelfie: boolean;
  /** Turns the head, or the whole person on foot. Up is positive, and so is left. */
  look(yawRad: number, pitchRad: number): void;
  /** The sticks, which a panel reads instead of the game. Good for one frame. */
  push(x: number, z: number, brake: number): void;
  /** Copies the next picture the game draws, before anything of the page is on it. */
  take(shot: PhoneShot): void;
  /** The place marked on the big map. There is one, whichever map it was marked on. */
  readonly waypoint: MapPin | null;
  toggleWaypoint(pin: MapPin): void;
  clearWaypoint(): void;
  /** The way there from where the player is, as `x, z, x, z`, before they have said to go. */
  wayTo(to: { readonly x: number; readonly z: number }, deltaS: number): PreviewWay;
  /** The land of the big map, which is drawn already and is only up while the phone is not. */
  readonly land: MapLand;
  readonly landSource: MapSource | null;
}

/** Something one of them said, or the player did. */
export interface FriendLine {
  /** Counts up. */
  readonly id: number;
  readonly from: string;
  readonly text: string;
  readonly isMine: boolean;
  /** The friend it is between the player and, or `null` for what everybody in the room gets. */
  readonly withName: string | null;
}

/** The friends in the same city, for whoever has a phone to reach them with. */
export interface FriendsHost {
  /** What the clock everybody in the room has in common is ahead of this computer's. */
  readonly aheadMs: number;
  /** Rises when somebody comes, goes or says something. */
  readonly version: number;
  readonly names: ReadonlyMap<PlayerId, string>;
  /** The oldest first. */
  readonly lines: readonly FriendLine[];
  /** Sends a line to all of them. False where nobody would hear it. */
  say(text: string): boolean;
  /** The same to one of them, which the others never get. */
  tell(playerId: PlayerId, text: string): boolean;
  pins(): readonly MapPin[];
  /** Inviting and talking, as the pause menu has them. */
  entries(): readonly PauseEntry[];
  /** Down on the pavement next to one of them. */
  goTo(playerId: PlayerId): boolean;
}

/** What the runtime lends a layer. */
export interface WorldHost {
  readonly container: HTMLElement;
  readonly scene: Scene;
  readonly budget: SceneBudget;
  readonly materials: MaterialRegistry;
  readonly mixer: Mixer;
  readonly haptics: Haptics;
  readonly inventory: Inventory;
  readonly wallet: Wallet;
  /** The character everybody is dressed over. Shared: clone the skeleton, never dispose it. */
  character(): Promise<LoadedCharacter>;
  /** Terrain or roof. Zero while the tile under the point is still on its way. */
  groundAt(x: number, z: number): number;
  /** Street height, never a roof. */
  streetAt(x: number, z: number): number;
  /** Where a wheel rests: the street as it is drawn, which `streetAt` only comes close to. */
  wheelAt?(x: number, z: number): number;
  /**
   * The ground as it is drawn, nearest to a height that is known: right up to a wall, where
   * `streetAt` already has the roof. `null` where nothing is drawn near that height.
   */
  pavementAt?(x: number, z: number, nearY: number): number | null;
  /** Road surface under a point, or `null` where that is not known. */
  isRoad(x: number, z: number): boolean | null;
  /** Building footprints within `radiusM` of a point. Allocates: not for every frame. */
  footprintsNear(x: number, z: number, radiusM: number): readonly Blocker[];
  /** Adds the people and cars of every layer near a point. */
  moversNear?(x: number, z: number, radiusM: number, out: Blocker[]): void;
  /** Every road any layer has declared. */
  roads(): readonly RoadLine[];
  /** One line above the hotbar for a couple of seconds. */
  note(text: string): void;
  /** Something the story may be waiting for. */
  emit(event: StoryEvent): void;
  /** Feet on the ground at a place, out of any vehicle. `y` for a floor that is not the street. */
  movePlayer(pose: WorldPose, y?: number): void;
  /**
   * In the blink of a door to somewhere else, still at the wheel if they are, and as fast. `onThere`
   * is called in the dark, before the ground there is asked for.
   */
  whisk?(pose: WorldPose, y: number, onThere: () => void): void;
  hurt(amount: number): void;
  /** Who should be standing where, on behalf of `owner`. Replaces that owner's last request. */
  stage(owner: string, people: readonly StagedPerson[]): void;
  /** Everybody staged by anybody. The array is replaced when it changes, never edited. */
  staged(): readonly StagedPerson[];
  /** The room the player is in, whichever layer it belongs to. */
  room?(): Room | null;
  /** Something of the game's lies over the picture: a map, a bag, the phone, somebody's panel. */
  isCovered?(): boolean;
  /** Fades out, changes world if it has to, and arrives. Resolves false if it could not. */
  travel(to: Destination): Promise<boolean>;
  /**
   * Puts the player down at the home they saved, in the dark and out of whatever they were in.
   * False where there is none to go to. Unlike `travel` it works among friends.
   */
  goHome?(): boolean;
  /** Free roam: the whole city is home, so the Mission needs a way back to it. */
  readonly isFreeRoam?: boolean;
  /** What the player saved, and the one search for places and addresses. */
  readonly places?: {
    readonly saved: SavedPlaces;
    readonly finder: PlaceFinder;
    /** Everything the big map shows. The same list until something in it changes. */
    readonly pins: () => readonly MapPin[];
  };
  /** A career: money comes from its own jobs, so nobody is paid for work without end elsewhere. */
  readonly isCareer?: boolean;
  /** Button names while a controller is in hand, `null` for a keyboard. */
  padLabels(): PadLabels | null;
  /** Holds the player in a chair, or lets go. False when the character cannot yet. */
  sit?(seated: boolean): boolean;
  /**
   * Puts the player at the wheel of something of this layer's, which goes on drawing it. False
   * where that is not to be had: not on foot, or online, where cars belong to the server.
   */
  lend?(ride: LoanedRide): boolean;
  /** Whether `lend` would say yes, so nobody is offered what they cannot have. */
  readonly mayLend?: boolean;
  /**
   * Somebody drives into a vehicle of the player's: their car, their bicycle, or whatever they
   * sit in. Moves and turns it, stopping at walls and at the edge of the world, rocks it by
   * `joltRad`, and says where it ended up. It costs nobody any health. `null` where there is no
   * such vehicle, or where others share the world and would not see it move.
   */
  push?(
    what: 'car' | 'bike' | 'ride',
    dx: number,
    dz: number,
    turnRad: number,
    joltRad: number,
  ): WorldPose | null;
  /** What the player drives went through something, and keeps this share of its speed, `0`–`1`. */
  slowRide?(kept: number): void;
  /**
   * Out of whatever the player was in or doing, and onto the pavement by (x, z), well again, with
   * their own car at the kerb. Among friends the relay sees to the health and to the cars.
   */
  wakeAt?(x: number, z: number): void;
  /**
   * A night's sleep: sober again, and well again where the health is not the relay's. The sky
   * is let go of, for whoever had put the clock at an hour of their own.
   */
  restUp?(): void;
  /**
   * What a meal does for whoever had it. Given the item if it came out of the bag, from which
   * the layer has already taken it, what it was and cost if it was eaten where it was bought, and
   * nothing where that has no name.
   */
  eat?(had?: 'sushi' | Meal): void;
  /** They have asked for less movement on the screen. */
  lessMotion?(): boolean;
  /** How far the nearest rubbish bag is that a punch from here would land on, `null` for none. */
  bagWithinM?(x: number, z: number, headingRad: number): number | null;
  /** Dresses the player in this for as long as the world is up. */
  wear?(look: CharacterLook): void;
  /** The moment the sky is showing, for anything that is different at night. */
  skyMs?(): number;
  /** The player says a line that suits what just happened, out loud, if they have a voice. */
  playPlayerLine?(situation: Situation): void;
  /** Whether they are in the middle of saying one. */
  isPlayerTalking?(): boolean;
  readonly phone?: PhoneHost;
  readonly friends?: FriendsHost;
}

/** Somebody the player is focused on. One object, rewritten: read it, do not keep it. */
export interface FocusTarget {
  /** `null` for a passer-by. */
  readonly name: string | null;
  /** Just over their head. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The player has already said hello to this one. */
  readonly greeted: boolean;
  /** There is a bubble over their head, where a marker would cover the words. */
  readonly speaking: boolean;
}

export interface LayerGoal {
  readonly name: string;
  /** What kind of place it is, for the sign on the compass. A flag where that is not said. */
  readonly icon?: IconName;
  /** Asked for by the player and not by the game, which is then where the compass points. */
  readonly isAsked?: boolean;
  readonly x: number;
  readonly z: number;
}

/** The rest of a long drive, for a driver who would rather be there. */
export interface Shortcut {
  readonly to: Destination;
  /** Where the car can stand at the other end, the best place first. */
  readonly spots: readonly WorldPose[];
  /** Whether what is round the player can be seen yet. Asked once they are there. */
  isBuilt(): boolean;
}

/** What a street laid beside the model is made of: one we can park along and walk beside. */
export type LaidSurface = 'road' | 'pavement' | 'yard';

export interface WorldLayer {
  readonly id: string;
  /**
   * The world has just changed. A player is stood in the new one before its first frame, and the
   * streets are asked for in between.
   */
  enter?(world: WorldKind): void;
  /** Every frame, after the player and the car have moved and before the picture is drawn. */
  update(frame: WorldFrame): void;
  /** What the interact button would do here, e.g. "to talk to Gus". `null` for nothing. */
  prompt?(): string | null;
  /** The interact button (F, or Circle) was pressed on foot. True when it was used up. */
  interact?(): boolean;
  /**
   * The focus button is down and the camera looks along `headingRad`: whoever that means.
   * `null` lets them go.
   */
  focus?(headingRad: number | null): FocusTarget | null;
  /** The player says something to whoever is focused on. They answer once it has been said. */
  address?(tone: Tone, afterS: number): boolean;
  /**
   * The player has typed a line and said it out loud. Whoever stands ahead within `reachM` answers.
   * True when somebody does.
   */
  tell?(text: string, headingRad: number, reachM: number): boolean;
  /** The use button was pressed with this in hand. True when it was dealt with. */
  useItem?(kind: ItemKind): boolean;
  /** A punch landed in front of the player. True when somebody or something took it. */
  punch?(x: number, z: number, headingRad: number): boolean;
  /**
   * The player sounds the horn of what they drive. Everybody hears it, whoever answers. Once when
   * it begins and about once a second for as long as it goes on, never every frame.
   */
  hear?(honk: Honk): void;
  /** Ground this layer has laid, or `null` where it has none. City world only. */
  landAt?(x: number, z: number): number | null;
  /** The same beside the baked blocks, where the bake has no ground. Mission world only. */
  besideAt?(x: number, z: number): number | null;
  /** What that ground is, `null` where {@link landAt} has none. City world only. */
  surfaceAt?(x: number, z: number): LandSurface | null;
  /**
   * The streets this layer has laid to live in, `null` everywhere else. Either world. Not
   * {@link surfaceAt}: that knows freeways and sea too, where nobody is put down or parks.
   */
  laidAt?(x: number, z: number): LaidSurface | null;
  /** Adds walls and other fixed things near a point that do not come from the bake. */
  collectBlockers?(x: number, z: number, radiusM: number, out: Blocker[]): void;
  /** Adds what is solid and moves: cars, people. The camera ignores these. */
  collectMovers?(x: number, z: number, radiusM: number, out: Blocker[]): void;
  readonly room?: Room | null;
  /** Where the player's hands are wanted this frame, for something the clips know nothing of. */
  readonly hands?: HandsAt | null;
  /** True while a panel of this layer's owns the controls: the body stands still. */
  readonly busy?: boolean;
  /**
   * True while the player rides in something of this layer's, which then draws the picture from
   * the seat. The body is only brought along so the city loads round it, and is not drawn.
   */
  readonly inSeat?: boolean;
  /** On a chair indoors: a step gets up, and there is nothing to jump over or punch. */
  readonly isSittingDown?: boolean;
  /** Where the player walks to by themselves, up a line they stand in. `null` when in none. */
  readonly walksTo?: { readonly x: number; readonly z: number } | null;
  /** The stick steers something of this layer's, which reads it off the frame. The body waits. */
  readonly isSteering?: boolean;
  roads?(): readonly RoadLine[];
  /** How far this layer's land reaches, so the map can be drawn to include it. City only. */
  readonly landBounds?: {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
  } | null;
  /** The phone button. True when this layer has a phone and it is out now. */
  openPhone?(): boolean;
  /** Puts it away, at once, for something else that was asked for. */
  closePhone?(): void;
  /** The phone while it is out: the picture is then seen through the player's own eyes. */
  readonly phoneOut?: PhoneOut | null;
  /** Something on that phone has not been read. Asked every frame. */
  readonly phoneHasNews?: boolean;
  /** Where the player is being sent, for the light in the street and the map. */
  readonly goal?: LayerGoal | null;
  /** What else should be on the compass at the top of the screen, whether or not there is a goal. */
  readonly compass?: readonly CompassMark[];
  /** The moment its own day has got to, where the day is a rule of the game. */
  readonly skyMs?: number | null;
  /** Doors of this layer's for the map. The same array until they change. City only. */
  readonly pins?: readonly MapPin[];
  /** Where travelling to a destination puts the player down, or `null` if not this layer's. */
  arrival?(to: Destination): WorldPose | null;
  /** The way past the drive the player is on, while they may take it. The same one until then. */
  readonly shortcut?: Shortcut | null;
  /**
   * Somebody else is about to move the player: a chapter, a trip, a hospital. Shut the room they
   * are in and whatever they were doing in it now, and say that they left.
   */
  vacate?(): void;
  /**
   * That story is begun again, just before its first picture: whatever this layer keeps for it in
   * a save of its own is new. Nothing of another mode is touched.
   */
  startOver?(story: 'story' | 'career'): void;
  /**
   * Behind the loading screen: a small mesh for everything this layer draws in a way nothing else
   * does, and only makes when somebody comes near. Each is drawn once, so that the graphics card
   * knows it, and its geometry is thrown away. The materials have to be the real ones: a shader
   * goes with the last material that uses it.
   */
  standIns?(): readonly Mesh[];
  dispose(): void;
}

export type WorldLayerFactory = (host: WorldHost) => WorldLayer;

const NO_PINS: readonly MapPin[] = Object.freeze([]);
const NO_MARKS: readonly CompassMark[] = Object.freeze([]);

/** All the layers, asked as one. First to answer wins, in the order they were given. */
export interface LayerStack {
  enter(world: WorldKind): void;
  update(frame: WorldFrame): void;
  prompt(): string | null;
  interact(): boolean;
  focus(headingRad: number | null): FocusTarget | null;
  address(tone: Tone, afterS: number): boolean;
  tell(text: string, headingRad: number, reachM: number): boolean;
  useItem(kind: ItemKind): boolean;
  punch(x: number, z: number, headingRad: number): boolean;
  hear(honk: Honk): void;
  landAt(x: number, z: number): number | null;
  surfaceAt(x: number, z: number): LandSurface | null;
  besideAt(x: number, z: number): number | null;
  laidAt(x: number, z: number): LaidSurface | null;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  collectMovers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  readonly room: Room | null;
  readonly hands: HandsAt | null;
  readonly busy: boolean;
  readonly inSeat: boolean;
  readonly isSittingDown: boolean;
  readonly walksTo: { readonly x: number; readonly z: number } | null;
  readonly isSteering: boolean;
  roads(): readonly RoadLine[];
  landBounds(): NonNullable<WorldLayer['landBounds']> | null;
  openPhone(): boolean;
  closePhone(): void;
  readonly phoneOut: PhoneOut | null;
  readonly phoneHasNews: boolean;
  readonly goal: LayerGoal | null;
  readonly compass: readonly CompassMark[];
  readonly skyMs: number | null;
  readonly pins: readonly MapPin[];
  arrival(to: Destination): WorldPose | null;
  readonly shortcut: Shortcut | null;
  vacate(): void;
  startOver(story: 'story' | 'career'): void;
  standIns(): readonly Mesh[];
  dispose(): void;
}

export function createLayerStack(
  host: WorldHost,
  factories: readonly WorldLayerFactory[],
): LayerStack {
  const layers = factories.map((make) => make(host));
  const failed = new Set<WorldLayer>();

  function first<T>(ask: (layer: WorldLayer) => T | null | undefined): T | null {
    for (const layer of layers) {
      const answer = failed.has(layer) ? null : ask(layer);
      if (answer !== null && answer !== undefined) return answer;
    }
    return null;
  }

  return {
    enter(world): void {
      for (const layer of layers) {
        if (!failed.has(layer)) layer.enter?.(world);
      }
    },
    update(frame): void {
      for (const layer of layers) {
        if (failed.has(layer)) continue;
        try {
          layer.update(frame);
        } catch (error) {
          // One broken shop must not stop the city, and it would only throw again next frame.
          failed.add(layer);
          console.error(`[upstart] ${layer.id} stopped:`, error);
        }
      }
    },
    prompt: () => first((layer) => layer.prompt?.()),
    interact: () => first((layer) => (layer.interact?.() === true ? true : null)) ?? false,
    focus: (headingRad) => first((layer) => layer.focus?.(headingRad)),
    address: (tone, afterS) =>
      first((layer) => (layer.address?.(tone, afterS) === true ? true : null)) ?? false,
    tell: (text, headingRad, reachM) =>
      first((layer) => (layer.tell?.(text, headingRad, reachM) === true ? true : null)) ?? false,
    useItem: (kind) => first((layer) => (layer.useItem?.(kind) === true ? true : null)) ?? false,
    punch: (x, z, headingRad) =>
      first((layer) => (layer.punch?.(x, z, headingRad) === true ? true : null)) ?? false,
    hear(honk): void {
      for (const layer of layers) {
        if (!failed.has(layer)) layer.hear?.(honk);
      }
    },
    landAt: (x, z) => first((layer) => layer.landAt?.(x, z)),
    besideAt: (x, z) => first((layer) => layer.besideAt?.(x, z)),
    laidAt: (x, z) => first((layer) => layer.laidAt?.(x, z)),
    surfaceAt: (x, z) => first((layer) => layer.surfaceAt?.(x, z)),
    collectBlockers(x, z, radiusM, out): void {
      for (const layer of layers) {
        if (!failed.has(layer)) layer.collectBlockers?.(x, z, radiusM, out);
      }
    },
    collectMovers(x, z, radiusM, out): void {
      for (const layer of layers) {
        if (!failed.has(layer)) layer.collectMovers?.(x, z, radiusM, out);
      }
    },
    get hands() {
      return first((layer) => layer.hands);
    },
    get room() {
      return first((layer) => layer.room);
    },
    get busy() {
      return layers.some((layer) => !failed.has(layer) && layer.busy === true);
    },
    get isSittingDown() {
      return layers.some((layer) => !failed.has(layer) && layer.isSittingDown === true);
    },
    get walksTo() {
      return first((layer) => layer.walksTo);
    },
    get isSteering() {
      return layers.some((layer) => !failed.has(layer) && layer.isSteering === true);
    },
    get inSeat() {
      return layers.some((layer) => !failed.has(layer) && layer.inSeat === true);
    },
    roads: () => layers.flatMap((layer) => layer.roads?.() ?? []),
    landBounds: () => first((layer) => layer.landBounds),
    openPhone: () => first((layer) => (layer.openPhone?.() === true ? true : null)) ?? false,
    closePhone(): void {
      for (const layer of layers) {
        if (!failed.has(layer)) layer.closePhone?.();
      }
    },
    get phoneOut() {
      return first((layer) => layer.phoneOut);
    },
    get phoneHasNews() {
      return first((layer) => (layer.phoneHasNews === true ? true : null)) ?? false;
    },
    get goal() {
      return first((layer) => layer.goal);
    },
    get compass() {
      return first((layer) => (layer.compass?.length ? layer.compass : null)) ?? NO_MARKS;
    },
    get skyMs() {
      return first((layer) => layer.skyMs);
    },
    get pins() {
      return first((layer) => layer.pins) ?? NO_PINS;
    },
    arrival: (to) => first((layer) => layer.arrival?.(to)),
    get shortcut() {
      return first((layer) => layer.shortcut);
    },
    standIns: () => layers.flatMap((layer) => layer.standIns?.() ?? []),
    vacate(): void {
      for (const layer of layers) {
        if (!failed.has(layer)) layer.vacate?.();
      }
    },
    startOver(story): void {
      for (const layer of layers) {
        if (!failed.has(layer)) layer.startOver?.(story);
      }
    },
    dispose(): void {
      for (const layer of layers) layer.dispose();
    },
  };
}

/** Joins the requests of several owners into the one list the people layer reads. */
export function createStage(): {
  set(owner: string, people: readonly StagedPerson[]): void;
  all(): readonly StagedPerson[];
} {
  const byOwner = new Map<string, readonly StagedPerson[]>();
  let joined: readonly StagedPerson[] = Object.freeze([]);
  return {
    set(owner, people): void {
      if (byOwner.get(owner) === people || (people.length === 0 && !byOwner.has(owner))) return;
      if (people.length === 0) byOwner.delete(owner);
      else byOwner.set(owner, people);
      // The same person cannot be in two places. The story asked last and wins.
      const seen = new Map<PersonId, StagedPerson>();
      for (const [who, list] of byOwner) {
        for (const person of list) {
          if (who === 'story' || !seen.has(person.id)) seen.set(person.id, person);
        }
      }
      joined = Object.freeze([...seen.values()]);
    },
    all: () => joined,
  };
}
