# Upstart — Architecture

Upstart is a browser-native San Francisco social life-sim. UpstartEngine is Upstart's
browser runtime layer, built **on top of Three.js**.

This document describes the repository as it exists: package ownership, which package may
depend on which, the coordinate rules every package obeys, how a tile's final contents are
composed, and what is deliberately not built yet.

The prose plans (`README.md`, `ENGINE.md`, `CITY-PIPELINE.md`, `GAME.md`, `ROADMAP.md`)
live in `~/Documents/Games/Upstart/`. Nothing in this repository is a plan; nothing in
that repository is code.

---

## 1. Packages and ownership

| Package               | Owner          | Owns                                                                                                                                               |
| --------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared`     | **Shared**     | Cross-package contracts: coordinates, IDs, tile manifest, deltas, net snapshot, provenance                                                         |
| `packages/engine`     | Claude Code    | UpstartEngine: the Three.js-based runtime — scene graph, streaming, camera, input, debug overlay                                                   |
| `packages/game`       | **Unassigned** | Game systems: player state, driving, activities, progression, NPC behaviour                                                                        |
| `packages/net`        | Codex #2       | Wire encoding/decoding, client transport, interpolation                                                                                            |
| `packages/editor`     | Claude Code    | In-browser city editor; produces edit deltas                                                                                                       |
| `packages/rules`      | Codex #1       | Deterministic rule layer applied on top of generated geometry                                                                                      |
| `pipeline/`           | Codex #1       | Offline OSM/DataSF → tile baking                                                                                                                   |
| `server/`             | Codex #2       | Economy API, position relay, weather poll, geocoding                                                                                               |
| `src/` + `index.html` | Shared         | The client shell — the single Vite entry point that CI builds and measures                                                                         |
| `desktop/`            | Claude Code    | Tauri wrapper: a native window onto the deployed site. Rust and config only — no TypeScript, no `@upstart/*` import, nothing in the browser bundle |

`packages/shared` is owned by nobody and changed by everybody, which is exactly why it is
the one package with a version number, a full test suite, and a review requirement.

> **`packages/game` has no owner.** The agent-assignment table in `ROADMAP.md` covers
> engine, editor, pipeline, rules, web, server and QA, but never names an owner for game
> systems. This is a real gap, not an oversight in this scaffold. See §6.

### Ownership rule

An agent may not edit a package it does not own. Changing another package requires an
**interface change**: propose the contract change in `packages/shared`, get it reviewed,
bump the relevant schema version, and only then adapt the consumers. "I needed one field"
is how a shared contract becomes nobody's contract.

---

## 2. Dependency direction

Dependencies point one way. There are no cycles, and the direction is enforced by ESLint
(`no-restricted-imports` in `eslint.config.js`), not merely documented.

```
                    ┌───────────────────┐
                    │ @upstart/shared  │   contracts only; imports nothing
                    └───────────────────┘
                              ▲
        ┌──────────┬──────────┼──────────┬──────────┬──────────┐
        │          │          │          │          │          │
   ┌────┴────┐ ┌───┴───┐ ┌────┴────┐ ┌───┴────┐ ┌───┴────┐ ┌───┴────┐
   │ engine  │ │  net  │ │  rules  │ │pipeline│ │ server │ │ editor │
   │ (three) │ │       │ │         │ │        │ │        │ │(three) │
   └────┬────┘ └───┬───┘ └────┬────┘ └────────┘ └────────┘ └────────┘
        │          │          │
        │          │          └──────────► pipeline, server
        │          └─────────────────────► server, client shell
        └────────────────────────────────► game, editor, client shell
                              │
                    ┌─────────┴─────────┐
                    │  @upstart/game   │
                    └───────────────────┘
```

Concretely:

- **`shared` imports nothing.** Not another `@upstart/*` package, not Three.js. It is
  types, constants, pure functions and validators. This is what makes it safe for the
  pipeline (Node) and the client (browser) to share it.
- **`engine` depends on `shared` and Three.js.** It may not import `game`, `editor` or
  `rules` — the engine does not know what a game is.
- **`game` depends on `shared` and `engine`.** It expresses gameplay in terms of the
  UpstartEngine surface.
- **`net` and `rules` depend on `shared` only.** Both are consumed by Node and by the
  browser, so neither may reach into the runtime.
- **`editor` depends on `shared` and `engine`.** It emits deltas; it never talks to the
  network directly.
- **`pipeline` depends on `shared` and `rules`.** It is Node-only and must never import
  the runtime.
- **`server` depends on `shared`, `net` and `rules`.**

### Three.js containment

**Only `packages/engine` and `packages/editor` may `import 'three'`.** Everything else
reaches rendering through the UpstartEngine surface. This is enforced by lint.

The point is not purity. It is that when the frame budget is blown, there is exactly one
package to look in — and that Upstart never accidentally grows a second, competing
renderer. **UpstartEngine is a layer on top of Three.js. It is not a custom WebGL renderer,
and one must not be written.**

### Starting a session

`src/main.ts` decides _what_ to start and the engine knows how. The order is identity, main menu,
loading, play. The menu is all that loads first: the game (`src/game.ts`), the character creator
(`src/creator.ts`), the relay client (`src/multiplayer.ts`) and the test scene (`src/phase0.ts`) are
separate chunks, asked for when they are needed.

- `ui/paper.ts` also holds what every panel needs under a finger: `closeButton`, the classes `up-scroll`,
  `up-fit`, `up-safe` and `up-tap`, and `--kb`, how much of the page the phone's keyboard covers.
- `showMainMenu` (`ui/main-menu.ts`) returns a choice. `?mode=` answers it in advance, and any test
  address skips it.
- Menus, cards and panels share one material and one set of drawings: `ui/paper.ts`, `ui/icons.ts` and
  `ui/key-picture.ts`. `hud/prompt-text.ts` turns the prompt line's string into keys and pictures.
- `openPanel` (`places/panel.ts`) is every panel a place opens. Give it `onBack` and under a finger it has
  the cross in the corner and keeps clear of the notch and the home bar. What a panel does by key alone
  needs a button too, with the class `gfp-finger` if nobody else should see it. `gfp-hint` is the reverse.
- `createRuntime({ session })` takes `mission`, `story` or `free`. The world is built **held**:
  it loads behind the menu's loading screen and `setHeld(false)` starts it.
- `startMultiplayer` is called for the Mission only, and `startFriends` (`src/friends.ts`) for Free Roam
  only: see section 8.
- The pause menu's Quit calls back into the shell, which reloads the page.

Inside the runtime, story rules (`gameplay/story.ts`) see the world as a list of events and answer
with commands, so they are tested without a scene. `input/haptics.ts` is the only thing that
drives a pad's motors, apart from `ui/menu-haptics.ts`, which runs the same mixer before there is a
runtime.

### World layers

People, shops, the airport, traffic and sound are **layers** (`runtime/world-layer.ts`). The runtime owns
the frame, the player and the player's car; a layer owns one kind of thing in the world. A layer
never imports the runtime, and the runtime never learns what a layer is about.

| Layer        | Entry point                  | The rest is in |
| ------------ | ---------------------------- | -------------- |
| `people`     | `layers/people-layer.ts`     | `people/`      |
| `places`     | `layers/places-layer.ts`     | `places/`      |
| `district`   | `layers/district-layer.ts`   | `district/`    |
| `valencia`   | `layers/valencia-layer.ts`   | `valencia/`    |
| `airport`    | `layers/airport-layer.ts`    | `airport/`     |
| `traffic`    | `layers/traffic-layer.ts`    | `traffic/`     |
| `police`     | `layers/police-layer.ts`     | `wanted/`      |
| `alamo`      | `layers/alamo-layer.ts`      | `alamo/`       |
| `sights`     | `layers/sights-layer.ts`     | `sights/`      |
| `bridge`     | `layers/bridge-layer.ts`     | `bridge/`      |
| `crossing`   | `layers/crossing-layer.ts`   | `crossing/`    |
| `freeway`    | `layers/freeway-layer.ts`    | `freeway/`     |
| `park`       | `layers/park-layer.ts`       | `park/`        |
| `coast`      | `layers/coast-layer.ts`      | `coast/`       |
| `missionbay` | `layers/missionbay-layer.ts` | `missionbay/`  |
| `squares`    | `layers/squares-layer.ts`    | `squares/`     |
| `chinatown`  | `layers/chinatown-layer.ts`  | `chinatown/`   |
| `names`      | `names/names-layer.ts`       | `names/`       |
| `sound`      | `layers/sound-layer.ts`      | `audio/`       |

- `WorldHost` is what the runtime lends a layer: the scene, its budget and materials, sound,
  vibration, the bag, the wallet, ground heights, moving the player, and `travel`. `streetAt` is
  the ground people walk on; `wheelAt` is the road as drawn, which is what wheels rest on.
- `WorldFrame` is one object rewritten every frame. A layer copies what it wants to keep.
  Its `deltaS` and `elapsedS` are the world's, which slowed time slows (`gameplay/slow-time.ts`): what a
  layer moves or counts down goes by those, never by `performance.now()`.
  `lookBack` says the camera only glances behind: nothing out of sight may be given up for it.
- `inSeat` says the player rides in something of the layer's, which draws the picture itself. The
  runtime hides the body meanwhile.
- `createLayerStack` asks the layers in the order of the table and the first answer wins, for the
  prompt, the interact button, the use button and a punch. So a person beside a shop door is talked
  to before the door is opened, and all of them come before getting into the player's own car.
- `hear(honk)` goes to every layer, whoever answers: once when the player's horn starts and every 1.2 s
  while it is held. It is an event with a place, so whoever reacts looks round once and not every frame.
- `tell(text, headingRad, reachM)` hands on what the player typed, and the first layer with somebody to
  listen has them answer. `closePhone()` puts the phone away for a key that opens something else.
  `WorldFrame.open` and `linesSaid` say what is in front of the player and how often they have spoken.
- Layers add walls with `collectBlockers` and things that move with `collectMovers`. The camera
  ignores the second kind.
- A `Room` replaces the ground and the walls while the player is in it. Its `armClear` says how far the
  camera may reach, and its `seatM` how near a chair is: a chair nearer than a person wins the button.
  `nearM` is for narrow ones, which the near plane of a whole city would cut open.
- A layer whose `update` throws is dropped for the rest of the session and the game goes on.
- `goal` is where the layer sends the player, and `compass` what else belongs on the strip at the top of
  the screen. `world/waypoint.ts` draws both, so a layer never draws an arrow of its own.
- The police need the streets of one layer and the people of another. `wanted/bus.ts` is where each says
  what it has and what was done; no layer imports another for it.
- A place with simple figures (`park/folk.ts`, `park/boats.ts`, `wharf/crowd.ts`, `wharf/sitters.ts`,
  `coast/troupe.ts`) puts them up in `people/extras.ts`: where each is, what it wears and how its limbs
  are. The people layer gives the nearest a walker and a body and marks the figure `isPlayed`, and its
  owner stops drawing it. `isHeld` stops its clock while somebody talks. A new place needs no more than
  `createExtra` for each figure and `offerExtras` for all of them.
- `host.stage(owner, people)` asks for people from the cast in particular places. When two owners
  want the same person, the story gets them.
  A layer may also say where the player's `hands` are this frame, for something the clips know nothing
  of (chopsticks), and is told with `enter` that the world has changed, before anybody is stood in it.

**Two worlds, one coordinate frame.** `mission` is the detailed bake. `city` is the San Francisco
model and the land south of it, down to the airport, which the airport layer lays through `landAt`.
`host.travel('mission' | 'airport' | 'city')` fades out, changes world if it has to and arrives. The Mission's
tile streamer is frozen while the city is up. `host.goHome()` is the way back to a saved home, and says
`false` in a mode that has none.

**The south Mission is laid by code, in both worlds.** `district/` holds Dolores Park, Valencia down to
24th and the streets between, in the city's metres: `plan.ts` is the streets, `park-plan.ts` the park,
`relief.ts` the ground and `place.ts` what is solid, and nothing is drawn that does not come from those.
The city has it where its model ends and answers with `landAt`; the Mission has it beside the baked
blocks, `BAKE_SHIFT` further over, and answers with `besideAt`. `laidAt` says what its streets are made of, and `surfaceAt` what any laid land is, for the map.
The model's own search for a street knows none of this, so `arrival.ts` finds the pavement and the kerb here.
It is nine squares and the park, one mesh each, in the shared `buildings` material.
One lot on Valencia is the player's **home**, and `home/` has all of it: `facade.ts` the house, `site.ts` its
doors and where a visit begins, `keypad.ts` the lock, `stairs.ts` the way up, and `own-clock.ts` the morning that
only its sleeper has. In the flat `plan.ts` has the walls, the openings and how far the camera's arm reaches
between them, `flat.ts` and `bathroom.ts` furnish it, and `view.ts` is what the windows look out on. The hours of paid work are in `packages/shared`,
`work-hours.ts`, because the rules, the offices and the laptop all ask.
Where the city model's last streets stop short of it, `sfMission` in `render/sf-ground-shader.ts` paints the
missing road and pavement on the model's own land, and `BARE` in `plan.ts` lists the frontages it left empty.
How Valencia is divided, lane, green lane, buffer and parking, is `DIVISION` in `render/bikeway.ts`, which also
paints it: in the material of the road, not as geometry on top. The traffic, the riders, the parklets and the
spaces in `district/bays.ts` read the same numbers, and cars left at that kerb stand in those spaces.
`yardsOf` in `plan.ts` says what lies behind the houses: `mesh.ts` lays one patch of ground for each garden, and
puts floors, sheds and trees on it only close by.

**Valencia Street is dressed by `valencia/`.** `shops.ts` lists the shops that are really there, by their number
in the street, from OpenStreetMap and the city's register of businesses; `frontage.ts` finds the lot each one
stands on. `shopfront.ts` builds the fronts, one mesh for each two blocks, and `goods.ts` a window full of what
is sold, only for the few that are close. No sign copies one: the lettering is `lettering.ts`. Everybody
out there is one mesh, `folk.ts`, written piece by piece as they move; `scenes.ts` says who does what and when.
All of it is painted with the shared `sights` material. The rooms are in `places/eateries/`, and
`valencia/indoors.ts` is who works and sits in them.

**Garden Creamery is always full.** It stands at 20th and Lexington, so its front goes round the corner
(`valencia/round.ts`). `valencia/queue.ts` is a line that never ends and may bend: only where everybody is, and
nothing about how they look. `creamery.ts` runs it on the pavement and `scoops-room.ts` in the room. The line
outside is a scene with `isOn: () => true`, in the crowd's own mesh, seen from Valencia. A ware with `eatenHere`
is never in the bag: it goes to the hand (`places/eateries/cone.ts`). The flavours are one list, `flavours.ts`;
the case, the menu, the icons and the cones in the street are all coloured from it.

**A restaurant is one file.** `eateries/slots/city.ts` says its name and where it wants to be, `eateries/kitchens/<id>.ts`
is the rest: front, room, people, lines and menu. `restaurants.ts` finds the kitchens by itself, one lazy chapter each.
`node scripts/places/place-eateries.mjs` looks for the wall, clear of every other door, and writes the `*.doors.ts` next
to the slots; `--check` says whether they still hang right, `--why` what was wrong with the walls near by. A slot with
a `street` only takes a wall on that street, and `--check` complains when its door is no longer there. A slot with
`on: 'valencia'` gets its door from the front of the same id in `valencia/shops.ts`.
`dish.ts` draws a dish once and gives both the picture on the menu and the thing on the table. `table-service.ts` is the
waiter, the plate and the bites, and `pastime.ts` the one thing to do in the room, in steps. `restaurants.test.ts` builds
every room and walks it: every seat, the counter, the pastime and the way out must be reachable past the waiter.

**Gus's Community Market is `gus/`.** It is a place like the others, with two things of its own. `FrontLook.own`
is a front that builds itself, here fourteen metres of it with a dog whose head turns (`gus/front.ts`).
`RoomPlan.selfService` is a visit (`gus/visit.ts`): it offers the shelf or the till near by, and
`places-layer.ts` gives it the button before anybody who only wants to talk. Everything about where the shop
stands follows from the two points in `gus/site.ts`; when the building moves, move those. The money is `basket.ts` and
`bill.ts`, which draw nothing. Prices climb on the chalk card only, a basket lives as long as the visit, and
nothing is charged but through `wallet.spend`, so there is no debt and nothing in the save.

A layer that puts something down in the road for a while marks it `isSetDown` in `collectMovers`. Traffic goes
round that at once, and does not wait for it as it does for somebody on foot.

**Mission Bay is baked, and dressed by `missionbay/`.** Its buildings are `content/osm/mission-bay.txt`, written by
`scripts/mission-bay.mjs`: outlines from OpenStreetMap, and a table by hand in that script of how many floors each has,
what it is clad in and what is at street level. `world/quarter.ts` puts them up in `optimise-sf.mjs` and in the outer
squares, after `clearHouses` has taken away what the model had there, and `render/sf-lab-shader.ts` paints them: glass
walls, ribbon windows, stone or brick panels, homes, garages, halls and sheds are kinds of `surface`, not geometry. A new
building is a line in the table and a bake. The same table holds what the bought model leaves out along the
Embarcadero, from the ballpark to Chinatown: mostly houses round a courtyard, which the map keeps as relations, and the
halls on the piers. On a hill `standOn` puts a building at the foot of the slope and adds storeys. What is over the pavement or moves is in the layer, because walls come
from the baked mesh as seen from above, and a roof over a door would close it. `places.ts` lists the sites, each put up
within sight and taken down behind the player. `rails.ts` is the T-Third as the map has it, `tram-mind.ts` when its
trains go, `lobby-plan.ts` the names over the doors, `crowd-plan.ts` who is where, and `lot-plan.ts` the parked cars,
which `scripts/mission-bay-lots.mjs` writes from the ground.

**The world ends in haze, and nobody is turned round.** `district/edge.ts` says where. It only ever makes a step or a
speed shorter, by how much room is left, so nobody arrives at the end and no camera is touched: it has no word for a heading.
`render/edge-fog.ts` adds the bank to three's own fog chunks, so it is not a thing in the scene and costs
no draw call. That bank is only in the exponential fog, the Mission's; the city's is linear and has the one in
`bay/fog.ts`, worked out first, so that what is lost in it is not shaded. In the bank the
low sky goes too (`SKY_INK.haze`), or the roofs it hides would stand out against the blue. The city ends the
same way on every side (`CITY_PARTS`), over land and over water: `bayEnd()` in `bay/fog.ts` thickens the air by where the
camera is, over the last 520 m, and `endAt` is the same for the sky. North of the Golden Gate Bridge the fog
of the bridge does it alone (`bay/gate-fog.ts`).

**What is round the city is `bay/`.** `far-land.ts` is the hills, islands, bridges and lamps of the whole Bay
Area: three draws and about 12,000 triangles, with their depth folded in behind the world's, so that the world
always stands in front. The land comes right after the sky and its see-through sheets of fog after the world. `scripts/bay-round.mjs` makes its two data files, the hills
from USGS 3DEP and the map from Census shore lines and roads, with the parks from OpenStreetMap. The towers
of downtown are in it a second time, for whoever is further from them than the camera draws. They and the real
ones stop at the same share of air (`AIR_MOST`, `render/sky-paint.ts`), or one of the two hangs in the sky. The fog over
the southern hills and Twin Peaks (`fog.ts`) is not a thing in the scene. It is a layer with a place, a depth and
a top, and the shaders of the houses, the ground, the cars and the hills each work out how much of it lies
before them. So it covers nothing twice, a hill taller than it is an island in it, and driving in is the same
thing from closer.

**The Golden Gate Bridge is `bridge/`.** `bridge-plan.ts` is all of it in numbers, without three: metres along the
road from the south tower and metres to the east of it, for the map, the traffic, the walls and the tests. From the
city it is one draw in the bay's material. Within three kilometres `near-bridge.ts` is fetched and put up a little every
frame, and hides the other. Its small parts are one buffer in the order in which they stand, of which a window is drawn
(`stretch.ts`). The city is too far off out there to be drawn by the model, so `city-view.ts` paints it on the same
ground. Its towers are where the real ones are and as tall (`tall-houses.ts`). The sea covers nothing, it is
painted behind, so the shore is cut off where the water begins and gets its foam and its boulders there (`site.ts`,
`riprap.ts`). The fog has a part of its own at the bridge (`bay/gate-fog.ts`): none as far as the north tower, thick beyond.
The hill it starts from is the outer city's, levelled for the toll plaza in `outer/areas/bridge.ts`, and the city's
streets end where the plaza begins. Its two carriageways are two one-way `roads()` of three lanes, and
`traffic/highway-map.ts` joins them to the city's streets as six streams from the Marina to the fog. `traffic/highway.ts`
runs those apart from the city's cars: within 112 m of the player a car is one of the traffic's own, further off it is a
number on a lane, drawn in bulk by `highway-view.ts` in the same shape and paint, so nobody sees one turn into the other.
The walks are lines too (`path-line.ts`), metres along and metres to the right. `path-life.ts` is who is out on them, without
three, and `path-folk.ts` draws them: whole people near by, small ones further off.

**The walking bridge over US-101 at 18th Street is `crossing/`**, with the freeway below it. `plan.ts` is both in
numbers, without three: the road by station and metres across, the way by metres along it, which passes over its own
foot in a loop, so `floorAt` is asked with the height of whoever asks. The survey has one height per cell and lays the
freeway as a hillside. Within half a kilometre `near-crossing.ts` waits for the city's squares to hang, reads how high
the edges are (`ground.ts`), lays road, wall and banks between them, and takes the old skin out of the squares in the
same frame (`squares.ts`, `cut.ts`). `solids.ts` is what stops whom at which height. The freeway's cars are its own
(`flow.ts`): eight lanes in two draws, and the city's traffic leaves that street to them (`withoutFreeway`).

**The freeways on columns are `freeway/`**: the skyway from US-101 to the Bay Bridge, I-280 to King Street, the Central
Freeway to Octavia and their ramps. `plan.ts` is all of it in numbers, without three: 24 one-way roads by station and metres
across, with columns, joints and signs. `scripts/freeway/lay.mjs` lays the lines (`lines.ts`) and the lots below
(`lots-laid.ts`) from OpenStreetMap, the ground and the houses, and both are committed. `decks.mjs` there says which edge
has a wall: a merge is open until the ramp runs out, and gets a station at that spot. `noses.ts` puts barrels only where a way
really leaves (`edges.test.ts`). `below.ts` takes the flat motorway and
the few houses in the way out of the model when that is baked. `spans.ts` is the decks and what is seen of them from afar,
`under.ts` the lots, fences, murals and masts, fetched and built by `near-freeway.ts`; `underside.ts` lights the ceilings by what is
under them. **There are two floors**, so whoever asks for the ground says from where: `aloft.ts` holds the level that is asked
(`atLevel`), the player's own is where they were a moment ago, and everybody else is on the street (`onStreet`). The decks are in the
baked lanes with their heights (`scripts/traffic/deck-lanes.mjs`), for the map, the route finder and the police. The town's
traffic leaves them out (`withoutDecks`), and `flow.ts` fills them, hands its cars to US-101 lane by lane (`us-101.ts`) and sends the
rest over the bay.

**The Bay Bridge is the same roads going on.** `bay-line.ts` is its axis, both decks, the loop on Yerba Buena Island and the lookout,
in metres of the bridge; `bay-streets.ts` adds them to the map and the route finder, so nothing is baked. `island.ts` is the hill
as one net of heights, cut wherever a road lies, and both the drawing (`sights/yerba-buena.ts`) and the feet read it.
`lookout.ts` says what stands on the lookout and `solids.ts` who runs into it. A click on the map out there ends on the lookout
(`bay-landing.ts`), because a deck has no single ground to land on. The steel is `sights/bay-bridge.ts`, and `over-bay.ts` says
from where on the bridge, the island or only the far shore (`bay/far-land.ts`) is drawn.

**The ocean coast is `coast/`.** `coast-plan.ts` and `baths-plan.ts` are the places in numbers, without three. From the bridge
it is one draw (`far-coast.ts`). `near-coast.ts` is fetched within 1.9 kilometres and puts up three stretches, each only
while somebody is near it and a little every frame: `point-part.ts` (the baths, the Cliff House, Mile Rock), `beach-part.ts` and
`lands-end.ts`. Long meshes are cut by `slices.ts` into pieces that share their corners, and only those within reach are drawn.
The surf (`surf.ts`) has no state: where each wave is follows from the clock, so the sound, the foam and the surfers ask the
same function. The ruin and the hall of 1896 (`old-baths.ts`) stand on the same outlines and are never drawn both, but
for the seconds in which one becomes the other. The ground there is the outer city's, levelled in `outer/areas/coast.ts`.
The evening is the coast's own: `sun-path.ts` lays the light on the water and the long shadow on the sand, and in the realistic
look `evening-sky.ts` paints the sky while `render/clear-air.ts` tells the renderer how much of its mist to leave out there.
What the coast is made of is painted by `render/coast-shader.ts`, on the landmarks' own material: `Steel.of(...)` writes a
fourth number into the colour of each corner, which says concrete, ground, rock or scrub and how much of it is wet or grown over,
so that one goes over into the next. A mesh without that number is drawn as before.
The paragliders are one mesh for the whole coast (`wings.ts`), and only the nearest has all its lines. How they fly is
`soaring.ts`, without three.

**The hills in the south are `hills/`.** `hills-plan.ts` is Sunset Reservoir and the top of Bernal Heights in numbers,
`reservoir.ts` and `bernal.ts` build them, and `layers/hills-layer.ts` fetches `near-hills.ts` when somebody comes near one.
The ground under them is the outer city's, levelled and paved in `outer/areas/south.ts`. `heights-plan.ts` and `heights.ts` are
what the parks there are known for (the overlook, crags and radio mast of Twin Peaks, the cross on Mount Davidson, Tank Hill's
ring, Glen Canyon), `skatepark.ts` the bowls of Potrero del Sol.
A part says how high its floor is over the lawn (`floorAt`) or, where there is no ground, over the sea (`levelAt`).
McLaren, Balboa Park and Candlestick are parks of the outer city like the others (`outer/parks.ts`): lawns, woods and paths
from the map. What is built by hand in and near them is `eastside/`, see below.

**What stands on the lawns of the northern and western parks is `greens/`**: the crag of Corona Heights, Pershing Square and
the red chairs of the Main Post, the parapet of Sutro Heights, the stage and stone terraces of Stern Grove. `greens-plan.ts`
is all of it in numbers. A place on open land needs no layer of its own: `park/raised.ts` builds a list of parts in steps and
shows each within its `seenM`, and `layers/raised-layer.ts` fetches and forgets the code. The hills use the same two. The
ground of Stern Grove is levelled in `outer/areas/grove.ts`.

**The port is `port/`**, from Pier 80 to Cargo Way, in the same way. `port-plan.ts` is all of it in numbers, each yard on axes
along its quay. The containers and cranes are seen from far off, so they carry their own ground heights; the rest waits for the
fine ground, which a part of `raised.ts` tells by the height of a few roofs (`known`).

**What is behind the camera is not sent.** A square is one draw however little of it is in the picture. `world/sf-near.ts`
sorts its triangles once by where they lie and which way they look, and draws only those that can be in view, for the squares
close by and for `district/`. What casts a shadow is drawn whole. Further off, `world/sf-facing.ts` leaves out what faces away.

**The second-hand market is `vehicle/market*.ts`, the free bicycles `bikekitchen/`.** `market.ts` is what is up on which day
and who says what to an offer, without three. `garage-save.ts` is one save per mode. `market-desk.ts` is what the phone and
the layer both read. `market-layer.ts` parks the cars (`kerb.ts`), stages the sellers and hands cars to the runtime through
`host.lend` (`kept.ts`). Nothing here draws a vehicle: `market-bus.ts` carries the few that are near to the traffic's own view, which
knows the look of a used one by its number (`used-models.ts`, `used-shapes.ts`), and friends know it by the same number.
The Bike Kitchen's workshop is one of the `places/` (`bikekitchen/plan.ts`), and `state.ts` is how the room asks the street
for a bicycle.

**Street art is in the wall shader** (`render/street-art.ts`), picked by the wall's own number. How much
there is depends on the quarter. `keepDoorsClean` keeps it off the companies' doors.

**The subway** (`layers/bart-layer.ts`, `bart/`) is fetched within 520 m of a station. `stations.ts` says where they are,
`plan.ts` turns one into floors and walls, and the meshes, the walls and the camera all read that. `line.ts` works the trains out
from the clock, so nothing about them is sent. In a room it is the clock of the room, which `net/` already keeps from the
answers to its pings, or friends whose computers disagree would see different trains. Down there the player is in a `Room` and `outdoors.ts` takes the city off
the camera's layer. A rider stands still, 40 m under the platform, while the station and its tunnel are moved past them; half
way they are carried to the same place in the next station's tunnel, which looks the same.

### City data

The game does not load `san_francisco_california_usa.glb`. `scripts/optimise-sf.mjs` turns it into
two files in `content/sf/`, `scripts/sf-furniture.mjs` adds a third and `scripts/sf-addresses.mjs` the
last six. They belong in the repository:

| File                      | Size    | Holds                                                                                      |
| ------------------------- | ------- | ------------------------------------------------------------------------------------------ |
| `city.bin`                | 26.0 MB | The city in 500 m squares, each at three levels of detail, and the landmarks               |
| `ground.bin`              | 2.6 MB  | Heights every 2 m, and what each of those cells is                                         |
| `furniture.bin`           | 0.2 MB  | Where the trees, lamps, benches, bins and shelters stand                                   |
| `addresses.txt`           | 0.3 MB  | House numbers along the streets, downloaded when the map's search is opened                |
| `addresses-outer.txt`     | 0.3 MB  | The same for the rest of the city, from the ocean to Precita, right after it               |
| `addresses-south.txt`     | 0.2 MB  | The same from Bernal Heights and the reservoir on south                                    |
| `addresses-far-south.txt` | 0.2 MB  | The same from Glen Park down to the county line                                            |
| `street-names.txt`        | 0.1 MB  | Every street of the city with its name, width and course, and the parks. 54 KB on the wire |
| `street-names-south.txt`  | 32 KB   | The same south of Glen Park, joined to it when both are there. 16 KB on the wire           |

**The streets have one plan.** The model has no usable ones, so they come from
`content/osm/san-francisco-ways.txt`: OpenStreetMap's streets and paths in a compact form, 1.0 MB, which
`node scripts/sf-ways.mjs` fetches again. `world/sf-ways.ts` reads it, `world/sf-streets.ts` works out
where each street runs, how wide it is between the houses and where its kerbs turn (`planStreets`), and
`world/sf-roads.ts` lays the tar. `scripts/sf-city.mjs` gives that same plan to the script that draws the
city and to the one that makes the traffic lanes. `world/sf-land.ts` first levels the land downtown,
where the survey under the model had measured roofs, and lowers the towers with it.

**House numbers** are the city's own: DataSF's street centrelines (`3psu-pn9h`) and its list of
addresses (`3mea-di5p`), both Open Data Commons PDDL. The script turns them into metres and keeps
the city from the ocean to the Bay, down to the county line. The game never asks a service where an address is.

**Street names have one book.** `names/street-book.ts` reads `street-names.txt` and `street-names-south.txt`, and the sign on the screen,
the signs on the corners and the names on the maps all ask it, so they cannot disagree. It needs nothing to be
built: a street is known where there is no road yet. The signs on the corners (`names/corner-signs.ts`) are one
mesh with one canvas for the names around, one draw call, and look for a free piece of pavement
(`corner-spots.ts`) a corner at a time. The Mission's own world asks with `BAKE_SHIFT` taken off.

**The land has a plan too.** `content/osm/san-francisco-land.txt`, which `node scripts/sf-land-use.mjs`
fetches again, says what is park, square, car park, pier, beach or sea. `world/sf-cut.ts` cuts the
ground along those lines, so no square of it is left empty. In `ground.bin` surface kinds 20 to 29 are
kinds of ground and 10 to 19 are landmarks. Whoever asks for flat ground has to accept the first.

**The landmarks are built in code** by `world/sf-landmarks.ts`: Salesforce Tower, the Transamerica
Pyramid, 555 California Street, 181 Fremont, the Ferry Building, Coit Tower, Oracle Park, St Mary's
Cathedral and the Palace of Fine Arts. The ones in the model are taken out. They are meshes named
`Landmark:<n>`, each with a simpler copy that stays up when its square has gone to the distant level.
Newer ones have a file each in `world/landmarks/`, with their measures in a `-plan.ts` beside it that
the game may load without the builder.

**Five of them can be walked into**, and what is there is in `sights/`: the Ferry Building, Coit Tower,
the Palace of Fine Arts, St Mary's Cathedral and the ballpark. `sights/sites.ts` says where each is and
fetches its code when the player comes near; `sights/scene.ts` says what one is made of: doors, a yard
out of doors, and halls. They are generators, and the layer gives them 1.6 ms of a frame, so nothing is
put up in one go. Only the nearest place is in memory and all of it goes when the player has left. A
hall whose `light` is `null` is out of doors in the real city: the top of Coit Tower, the seats of the
ballpark. They all paint on one canvas over the one `sights` material.

**Pier 39 and Fisherman's Wharf** are the sixth of these places, in `wharf/`. All measures are numbers in
`wharf/wharf-plan.ts`, from OpenStreetMap and the city's outlines. The sea lions are `lion-mind.ts` (what
each wants, no three, with tests) and `lion-body.ts` (one mesh for all of them, bent in code). They stand
still when nobody is within 170 m. `pieces.ts` cuts the long meshes into lengths that share their corners,
so that what is behind the camera is not drawn. The land and the streets are those of the squares round the model:
`wharfOwns`, which is the slot `outer/areas/pier.ts`, says what the open data leaves out there.

**Golden Gate Park is `park/`.** `park-plan.ts` is all of it in numbers, without three: where each great place
stands and which way it faces, the meadows, the woods, the promenade and what the bake leaves out or levels
(`parkOwns`, `ponds.ts`). `places.ts` lists the places. Each has a file that builds it, in steps, once the player
is within its `seenM`; `near-park.ts` puts them up and takes them away. People (`folk.ts`), animals
(`critters.ts`), ferns and the morning mist are one mesh each and go with the player. Which trees stand
in the park, and how tall, is `woodsAt` and `grownAt`: the furniture layer asks them for the city's own trees. The bison are
`bison-mind.ts`, without three and with tests. `park-weight.test.ts` holds what all of it may draw at any one spot.

**The northern shore** is `northshore/`: four more of these places, Fort Mason, Aquatic Park, the Marina and
Crissy Field, listed in `sites-plan.ts`, with every measure in `shore-plan.ts` (`northOwns` is the slot
`outer/areas/fortmason.ts`). They lie side by side, so `siteAt` in `layers/sights-layer.ts` takes the one with the
smallest share of its own reach, and the one that is up keeps its place until another is clearly nearer. `shore-yard.ts`
puts together what is out of doors; whatever moves (dogs, kites, sails) is one mesh in `movers.ts`. `afar.ts` is all four
in a few big shapes, one mesh each, drawn within 2.6 km while the real one is not up. The yacht harbours use the hulls of
`wharf/marina.ts`. The hall of Founders, Inc. is `founders-hall.ts` and what can be done in it `founders-plays.ts`.
Which house at Fort Mason it has is not confirmed: `FOUNDERS_HOUSE` is a guess, and one line to change.

**The squares of downtown, North Beach and the waterfront** are `squares/`. Their ground, paths and trees
belong to the city; what makes each one known (a column, a bow, chess tables, a waterfall) is built here.
`squares-plan.ts` has the places as numbers, `near-squares.ts` lists the squares and builds one, in steps, while the
player is within its reach, and `kit.ts` has the shapes they share. `planted.ts` tells the furniture bake where the trees and
benches really stand, so none is put there at random: change it and run `scripts/sf-furniture.mjs`.
`squares-ground.test.ts` measures every wall round thirteen of the parks in `city.bin` against the ground.

`squares/north/` has seven more of them: Japantown's Peace Plaza, the turntable on Powell Street, the bends of Lombard
Street, the Fog Bridge, the Redwood Park, and the steps of Lyon and Filbert Street, with their measures in `north/plan.ts`.
A place with a floor of its own (`landAt`) must know its heights from when it was built: the city's ground asks it, so
one that asked the ground back would never end. SFMOMA and the Fairmont are landmarks (`world/landmarks/`).

**Chinatown** is `chinatown/`: what is put in front of the city's own houses between Bush Street and Broadway, never a
house. `plan.ts` has the walls that get a shop, the lanterns' strings and the lamps as numbers, and cuts the quarter into
eight parts; `near-chinatown.ts` builds a part in steps while the player is near and takes it down behind him. A part is one
mesh in the `sights` material, and all its signs, windows and crates are painted on one page (`page.ts`), so
a street costs two draws. `words.ts` is every name in Chinese and English: a sign is one line there. `KEEP` is where nothing may be
put, and the doors of the restaurants are in it by themselves. The people are one more mesh, `life.ts`: who is where and
until when is `people.ts`, and what the lion does so many seconds after the first beat is `lion.ts`. Its drum, brass and
strings are `tones.ts`. The nine restaurants are `chinatown/kitchens/`, one file each, listed in
`places/eateries/slots/chinatown.ts`.

**Salesforce Transit Center** (`world/landmarks/transit-center.ts`, measures in `terminal-plan.ts`) stands across
First and Fremont Streets, which run on under it: a landmark that carries `userData.standing` answers for its roof only
to somebody who is up there. The park on it is `squares/salesforce-park.ts`, with its own floor, gondola and
escalators.

**Round Alamo Square the houses are built in code too**, 341 of them in `alamo/`. The model's boxes
give where each stands, its outline, its height and how the ground lies in front of it:
`scripts/sf-victorians.mjs` measures that and writes `alamo/plan.ts`. `alamo/styles.ts` picks a style, a
paint and the trim for each, `ladies.ts` and `mansion.ts` hold the ones that are portraits, and
`park.ts` what stands in the park. All of it is one `BatchedMesh` on one material, so one draw call,
with two simpler shapes of every house for further off; the boxes under it are taken out of the index of
their squares (`alamo/victorians.ts`). `alamo/stoops.ts` gives the feet the stairs that are drawn. To
dress another part of town, widen the script's outline: nothing in the shapes knows the neighbourhood.

City Hall and the six buildings round Civic Center are files of their own in `world/landmarks/`, each a
`Design` made with `world/landmark-model.ts` and listed in `sf-landmarks.ts`. Their granite, windows
and floodlight at night are `render/sf-stone-shader.ts`, a part of the landmarks' program.

**Civic Center** is `civic/`, put together by `layers/civic-layer.ts`. `hall-plan.ts` is the hall under
the dome as numbers (floors, walls, room for the camera), `hall-build.ts` its stone in sections that are
built a few milliseconds at a time, and `hall.ts`, downloaded when somebody comes near a door, the
whole of it while it is there. `plaza-plan.ts` says where every tree, flag and lamp stands, in the plan
of City Hall itself; `scripts/sf-furniture.mjs` plants from it, and `plaza.ts` makes the rest within
430 m. `civic/hall-doors.test.ts` holds the doors against the building.

**Trees and street furniture** are planned by `world/sf-furniture-plan.ts` and drawn by
`world/sf-furniture-layer.ts` as instances near the camera. The date palms along
the Embarcadero are a kind of their own, each where the map has it (`world/embarcadero-palms.ts`).

Four rules hold in every park. Meters and newspaper boxes stand only along streets with houses (`world/kerbside.ts`).
Meadows and drill grounds that are bare in the real city are outlines in `world/open-lawns.ts`, and no grove is planted
there. Nothing is planted on tar, which both furniture scripts ask of the whole city's ground at once, so also where the
model meets the squares round it (`outer/parks.test.ts`). And a house in a park has no shopfront: the painter reads
what a house is from the height of its roof, so `world/sf-park-walls.ts` moves that by a few centimetres.

**Stairs in the model** are the `steps` of `san-francisco-ways.txt`. `layStairs` in `world/sf-source.ts` lays them on the
finished ground with treads, side walls and rails, after the heights are baked: one walks on the slope under them.

**The ground floor starts at the pavement.** The model stands a house on one flat foot, as deep as the
lowest ground beside it, and the painter used to count storeys from there, so on a slope whole shopfronts
were under the street. `world/sf-seat.ts` looks up the ground before every wall and has the painter begin
there; what is below becomes a stone base. The bake does it for `city.bin`, and `outer/city.ts` for the
squares outside as they load. Shop windows begin at the highest ground before their wall, and a wall whose foot
hung in the air is drawn down to the land. `world/sf-park-houses.ts` gives a kiosk or lavatory in a park one floor, where the
model had made everything of unknown height twenty metres tall. Paving with a hole in it keeps the hole, and lamps,
trees and benches over a cliff or the water are left out (`FLOATS_M` in `world/sf-furniture-plan.ts`).

Run `optimise-sf.mjs` again after changing any of the files its header lists, the street or land file, or the fit in
`content/georef/`. After it, in this order: `scripts/traffic/bake-lanes.mjs`,
`scripts/places/place-cafes.mjs`, `node pipeline/tools/run.mjs companies build`,
`scripts/places/place-companies.mjs`, `scripts/sf-victorians.mjs`, `scripts/sf-furniture.mjs` and
`scripts/places/place-eateries.mjs`. Trees come last, because they keep clear of every door and stair. The same inputs give the same bytes,
and `--check` says whether the files on disk are what the code would write. `render/sf-shader.ts`
runs in the game and needs no new files.

The city is drawn by several small programs, not one large one: houses, landmarks, streets, land and
places (`SfPart` in `render/sf-shader.ts`; `world/sf-parts.ts` sorts each square's triangles by
part). As one program it took about 150 ms a frame downtown at 2880x1800 on an M2 Pro, as five about
11 ms, with the same picture. Squares from 1.5 km away are drawn in one go by a sixth, `distant`,
and twelve of them at a time (`world/sf-skyline.ts`), because every part is a draw call for every square in
view. From a hill the simpler copies start twice as close (`furtherFrom` in `world/sf-facing.ts`): one
looks down on all the roofs at once there.

`world/sf-files.ts` downloads them, starting from the menu when Online Mode is chosen, and
`world/sf-preview.ts` puts them in the scene. If they are missing or were made for another
calibration, `world/sf-source.ts` loads the original GLB and does the same work in the browser, in development
only (`useOriginalCity`): no published game carries the GLB. The
Mission never asks for any of this.

Traffic lanes come from `scripts/traffic/bake-lanes.mjs`, which writes `traffic/lanes-mission.ts` (from
OpenStreetMap) and `content/sf/lanes.txt` (from the plan the city's streets are drawn by). The first is its own chunk, the
second is only fetched when the next one does not come. The streets round the model are in `content/sf/outer/lanes.txt` with
the model's own, joined into one net, and take its place when the city's outer files are there. `traffic/lanes-city.test.ts` holds the lanes against `city.bin`
itself: at least 99.5% of their length on drawn tar for the whole width of a car, none of it in a
house, and every junction reachable. It fails when one script is run without the other. South of the model the freeways lie on
the ground and cross streets there; `lanes.txt` marks them, and nobody on one stops: whoever comes in from the side waits.

### The rest of the city

The model ends at Fort Mason, the Panhandle and 17th Street. What lies round it, to the piers, the ocean and
the county line in the south (`FOOT_Z`, z 7872), is `outer/`: 573 more squares of 500 m, made from open data by the same code
that dresses the model, so that the shaders, the walls, the lanes and the map treat them alike. `OUTER_BOX` is all of it, less
`BAY_BOX`, its north east corner, which is water with an island of `bay/` in it. `isInCity` knows both. `scripts/outer/` makes them:

| Script                     | Does                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| `terrain.mjs`              | Heights from USGS 3DEP, on the model's own grid cut in four, equal to it along its edges |
| `houses.mjs`               | Outlines and heights of buildings from DataSF (`ynuv-fyni`), less the ones the model has |
| `seams.mjs`                | Where the model's streets stop, and how high and wide they are there                     |
| `bake.mjs`                 | `content/sf/outer/`: a near file and a ground file per square, a far file for every nine |
| `furniture.mjs`, `map.mjs` | Trees, lamps and benches in one file; what the map draws in another                      |

**The city was fetched in two goes**, first down to z 5112 and then to the county line. `sf-ways.mjs`, `sf-land-use.mjs` and
`new-houses.mjs` take `--south`, which adds the second part to the end of the file and leaves what is there as it is: places,
companies and murals were measured off it. Do not fetch the north again for a change in the south.

After a bake come `furniture.mjs`, `map.mjs` and `scripts/traffic/bake-lanes.mjs whole`, in this order. `outer/city.ts` fetches
the coarse ground and the index first, then near squares within 1150 m, which it gives back at 1450 m, and far
files within 4300 m. The ground of a square is asked for before its houses (`outer/height-tiles.ts` keeps the last few), and a jump on the map waits behind the fade until it is there. Where
none is loaded the coarse ground answers, so there is a floor everywhere.

At `FOOT_Z` the city's streets go over into those of the next town. Where they cross that line is written
down in `airport/street-ends.ts`, and a test holds it against `lanes.txt`. The 101 is the one that is not in that list: its two
halves come down as streets of the city and `airport/routes.ts` takes them over at `ENTRY`, on the line, so nothing of the
airport's own road is drawn north of it. West of the airport's land the ground runs out in the fog, with the beach and the ocean
beside it, and a street that crosses there ends in that fog. On the other borders `furniture.mjs`
leaves out what would stand on top of the model's lamps and trees.

Only the index, the coarse ground and the ground beside the player load behind the loading screen. The far files, the map's file,
`lanes.txt` and the outer furniture come once the game is open, so a layer that needs one of them must do without at first.

**What is inside a block** is `layYards` in `outer/bake/yards.ts`: stone from the kerb to the front doors, gardens
behind homes, lots behind sheds, turf where nobody built. It writes them on the land map of `world/sf-land-map.ts`,
and `cutLand` puts a fence wherever a garden meets a pavement. The beds, decks and lots are painted by
`render/sf-ground-shader.ts` from the number on the land (`YARDS_MARK`, `LOTS_MARK`, `FENCE_MARK`), at no draw call.
Where a street ends below a slope the strip beyond stays open hillside, with the city's public stairs on it.
The trees behind the houses are `outer/bake/yard-trees.ts`. `outer/districts.ts` says what colours a part of town is
painted in.

**A street that crosses the edge has one owner on each side.** `outer/bake/plan.ts` bends ours onto the end of the
model's, and lays an _apron_ inside the edge where the model stops short. `outer/seams.test.ts` measures the drawn
tar on both sides of the line. The model lost the houses along its cut edge, so `houses.mjs` lists those too, in
`content/osm/rim-houses.txt`, and `optimise-sf.mjs` puts them up inside the model. A house that reaches over the
line is drawn by the side its middle is on and is solid on both. The model's streets that run along the line lie on
`skirtOf` in `outer/bake/sheet.ts`, a strip of the land outside. So `optimise-sf.mjs` reads the heights and houses of
the first two scripts: after either changes, bake the model first and then the squares.

**Lots the model left bare.** It skipped nearly every house that has a yard in it, and what was built since: schools,
hotels, blocks of flats. `scripts/yard-houses.mjs` compares it with OpenStreetMap and lists some 800 in
`content/osm/yard-houses.txt`, and `optimise-sf.mjs` puts them up the same way. A new one is a wall like any other:
bake the lanes, the cafes, the companies, the Victorians and the furniture again after it.
The outer city's survey is of 2010 to 2015, so `scripts/outer/new-houses.mjs` lists what was built since in
`content/osm/new-houses.txt`, from an Overpass answer, and `scripts/outer/source.mjs` reads it with the rest.

**The freeways on the ground** are baked like streets. `outer/freeways.ts` finds them again by the map of the lanes and
sets a bit at their corners as a square lands (`ROAD_FLAG.freeway`), by which `sfFreeway` in `render/sf-shader.ts` paints
lanes and a low wall there instead of pavements. Whatever stands or walks along streets asks `isByFreeway` first, and the
carts of `gameplay/trash.ts` ask `isOffTheRound`, which also keeps them off the open land beyond the county line.

**Two more things are put right as a square lands**, in `withWalls` of `outer/city.ts`: `outer/tanks.ts` lists the round
buildings that are tanks and takes their windows away, and `outer/hoops.ts` reads the basketball courts out of the
square's lawns and stands baskets on them, all in one mesh with the materials of the city.

West of x -4000 there is no land of `airport/` beyond the county line, so `outer/verge.ts` lets the ground of the last
squares run on level for 160 m, into the fog. Nobody can walk on it; the cars of the last streets turn round there.

**To build a place by hand out there**, each area has a file in `outer/areas/`: `pier`, `fortmason`, `bridge`, `park`,
`coast`, `south`, `east`, `grove`, `quarters` and `stations`. It is lists of outlines in the game's metres:

- `houses`: no building whose middle is inside is put up. `streets`: no street or path is laid inside, and one from
  outside ends at the line. `furniture`: no tree, lamp or bench. `treeless`: open land with benches and lamps.
- `level`: ground made flat at `y`, back to what it was over `fadeM`. The points of the ground are 26 m by 19 m
  apart, so stairs, walls and kerbs are for the area's own meshes.
- `sheds`: what the city lists as a home inside is a shed, with tar round it instead of gardens. `ground`: what the
  ground is where the map has no word for it, such as `paving` or `parking`; with `over: 'growth'` it covers the map's
  lawns, woods and sand too, and with `'all'` everything, as the dunes do where the map still has the Great Highway.
- `piers`: no pier of the open data whose middle is inside is put up.
- `places`: names for the map's list and its search, with a `sign` where one has a drawing of its own, where to
  stand, and an `id` where a park has the name. They are written in `outer/areas/places.ts`: the game downloads that
  and `inside.ts`, and none of the outlines. Nothing in the game may import `outer/areas/index.ts`.

Then `node scripts/outer/bake.mjs --area NAME`, which redoes the blocks of nine squares it touches, and the three scripts above.
Whatever stands there after that is a world layer like any other: a folder of its own, walls through `collectBlockers`,
ground through `landAt` where it is not the ground of the squares, and a line in the table of layers. Two areas
must not list the same ground. `content/sf/outer/` is the output of the bake: never merge it, run the bake again.

**The places in the south are `south/`.** `south-plan.ts` has where they stand and their pins, `near-south.ts` is the
table of them, and each is a `Square` as those downtown are: a generator that is fetched when somebody comes near, built
piece by piece and taken down again behind them. The layer is `layers/south-layer.ts`, the machine `squares/near-squares.ts`.
What the bakes put on the same ground is taken out there: two blocks of Mission Dolores in `KNOWN_HOUSES`, the lots of the
Castro Theatre and its street tree in `outer/areas/quarters.ts`. Murals hang on walls that were measured off the baked
houses once and are kept as numbers (`ALLEYS`, `HAIGHT`, `CALLE`): after the outline of a house there changes, measure again.
Paint on a road (`castro.ts`, crossings) waits for `isReady`, until the near mesh with its fine height is there.

**The places in the south east are `eastside/`**, made the same way: `east-plan.ts`, the table `near-east.ts`, a file for each
quarter, and `layers/east-layer.ts`. Who stands there is `people.ts`, put among the people of the street by
`people/extras.ts`, which gives them lines of their own and lets some of them walk or skate a round.
The Cow Palace stands on the county line: one half on the outer city's ground, the other on the airport's, whose random
trees leave it out (`isCowPalace` in `airport/site.ts`). `outer/areas/east-lots.ts` says what the ground is where the map only
says whose it is: tar and a basketball court for a school, dirt for a works, turf for a campus. Without a word it is back yards.

**The south-west is `west/`**, made the same way: `west-plan.ts` (where, and the pins), `near-west.ts` (the table),
`layers/west-layer.ts`, people in `people.ts`. The ground is `outer/areas/west.ts`. What has rules of its own is apart from
what is drawn and has tests: `rod.ts`, `glide.ts`, `fetch.ts`, `dial.ts`, `puffer-mind.ts`, and `line-k.ts`, which gives the K
to the trams of `missionbay/`. `yards.ts` is one table of courts and playgrounds measured off the map: the bake paints them,
the table puts up hoops, nets and slides.

### Companies

`content/companies/companies.json` holds the companies and the doors of their buildings, and is only
downloaded by Story Mode or Online Mode. `career/career-layer.ts` in the engine puts the doors, lobbies,
offices, phone and work on the map, and asks a `CareerDirector` for every rule. `src/career.ts` hands it
the one from `packages/game`. See `docs/CAREER.md`. A floor is one mesh; `CareerRoom.moving` is the one
thing in it that may move, a second mesh in the same paint, such as the robot of a lab.

What an office looks like comes from three tables, read by `career/offices.ts`: the plan (`office-templates.ts`),
the trade (`office-themes.ts`) and the company (`office-brands.ts`). They only name furniture
(`office-props.ts`), pictures (`office-art.ts`) and things for a desk (`office-desk.ts`), and
`office-dressing.ts` puts them where they fit. It is all baked into the one mesh of the floor. Discord's
tournament is the exception: `rally.ts` and `rally-cup.ts` are its rules, `rally-corner.ts` its screen on the wall,
one draw call painted only from close by, and `rally-panel.ts` the same picture with a pad in the player's hands.

A layer that keeps something in a save clears it in `startOver(story)`, which `Runtime.forgetCareer` calls when Story Mode
begins anew. What belongs to Online Mode stays.

A layer can ask for the player's own eyes with `WorldLayer.phoneOut`, and the runtime then owns the camera
through `runtime/phone-in-hand.ts`; the layer gets `WorldHost.phone` for looking about, braking, the
waypoint and a copy of the frame just drawn. The phone is a page over the canvas and adds no draw call.
It is handed the look of the player as a question, not as a value, because clothes change during play.
`career/phone-life.ts` is what goes on on it while it is in the pocket, and the apps are looks at that. The
friends in the room come to it as `WorldHost.friends`.

The four nearest street doors within 140 m are drawn, in three draw calls however many there are. How
one is built is in `career/entrance.ts`, and everything painted for it in `career/entrance-marks.ts`.

### The static build

`pnpm build:static` writes a site to `deploy/site` that needs no server: the client, the
Mission bake, `content/models`, `content/sf`, `content/companies`, the calibration, an edit file for every tile and
`credits.txt`, and the pieces of the city a phone starts with. Of the sounds it takes only those `scripts/sound-pack/recipe.json` marks `library`, and
the game plays those in place of the rest (`audio/public-sounds.ts`); `pnpm build:static:all-sounds`
takes them all. The chase music in `local/wanted-music/` is never taken, except by `pnpm build:static:own-music`. It has no authoring endpoints and no relay, so no Invite button either, unless
`VITE_ROOMS_URL` says where the rooms are: see section 8. `node scripts/check-bundle-budget.mjs`
checks the 8 MB limit, which it counts as 8 MiB, on `dist/`. The city files are not in `dist/`, because
only Story Mode, Online Mode and the airport download them.

`public/manifest.webmanifest` puts the game on a home screen; `node scripts/icon.mjs` draws its icon.

The site is published on Cloudflare Pages, where being visited costs nothing, with
`npx wrangler pages deploy deploy/site --project-name playupstart --branch main`. Only files that changed
are sent. `_headers` says how long each kind may be kept, `404.html` keeps a missing file from being answered with
the start page, and the script stops at the limits of the free plan: 20,000 files, 25 MiB each.

---

## 3. Coordinate rules

Upstart renders in a **local ENU tangent plane, in metres**, with its origin at San
Francisco City Hall:

```
SF_LOCAL_ORIGIN = { latitudeDeg: 37.7793, longitudeDeg: -122.4193, ellipsoidHeightM: 0 }
```

The axis mapping is Three.js-native, Y-up, right-handed:

| Axis | Direction                |
| ---- | ------------------------ |
| `+x` | East                     |
| `+y` | Up                       |
| `+z` | **South** (`z = -north`) |

`packages/shared/src/coords.ts` is the only place this conversion exists:

```ts
geodeticToLocal(coordinate, origin?) -> LocalPosition   // WGS84 -> ECEF -> ENU
localToGeodetic(position, origin?)   -> GeodeticCoordinate
```

The round trip is accurate to sub-millimetre across the whole city.

### The hard rule

**Raw lat/lon must never reach runtime rendering code.** Geographic coordinates are a
stage-1 pipeline concern. They are converted to the local frame during baking, and
everything downstream — tile manifests, deltas, network snapshots, the scene graph —
speaks metres.

This is enforced mechanically: ESLint bans the identifiers `lat`, `lon`, `lng`,
`latitude` and `longitude` in `packages/engine`, `packages/game`, `packages/editor`,
`packages/net` and `src/`. If you find yourself wanting one, you want
`geodeticToLocal` in the pipeline instead.

`GeodeticCoordinate` deliberately uses the long names `latitudeDeg` / `longitudeDeg`, so
the type itself remains usable in the pipeline and at the conversion boundary while the
short forms stay banned in the browser.

### Tiles

The city is a flat grid of **250 m × 250 m** tiles in the local frame, addressed by
`TileId` (`sf_p012_m003`, where `p`/`m` are plus/minus). SF's ~121 km² is roughly 1,936
tiles. `tileCoordFromLocal` floors, so tile boundaries are half-open and every position
belongs to exactly one tile.

---

## 4. How a tile's contents are composed

A tile is not authored. It is **composed**, in a fixed order, from three layers:

```
final tile = generated_base  +  rules  +  ordered human deltas
```

1. **Generated base** — the pipeline bakes OSM and DataSF footprints into geometry. Every
   feature carries a stable `SourceFeatureId` (`osm:way/12345`), which is what makes the
   later layers addressable at all.

2. **Rules** — deterministic, city-wide passes in `packages/rules`: paint this district's
   buildings in this palette, add bay windows to Victorians, place street furniture at
   these intervals. Rules are a function of the generated base, so a re-bake reproduces
   them exactly.

3. **Human deltas** — an append-only, attributed, timestamped log of manual edits from the
   in-browser editor, with five operations: `add`, `move`, `delete`, `replace`,
   `setHeight`. Deltas are ordered by `(ts, deltaId)` — `sortDeltas` is deterministic and
   non-mutating.

### Precedence

`CONTENT_PRECEDENCE = ['generated', 'rules', 'deltas']` — later beats earlier. Deltas beat
rules; rules beat generation.

### Pinning

`pinnedFeatureIds(deltas)` returns every feature a human has touched. **A pinned feature
is never regenerated or re-ruled.** This is the property that makes the pipeline safe to
re-run: a fresh bake of new OSM data cannot silently undo somebody's afternoon of hand
work. Each delta records `baseBakeRevision`, so a delta applied against a stale base is
detectable rather than silently wrong.

### Delivery

A baked tile is delivered as **optimized glTF/GLB plus a JSON manifest**
(`TileManifest`), with LOD rings 0/1/2, an optional KTX2 atlas, and instance sets that
may be inline JSON or a packed binary buffer (20-byte stride: `f32` xyz + yaw + scale).

**Vendor neutrality:** every asset URI inside a manifest is a _relative_ reference, and
`isRelativeUriReference` rejects anything absolute. Exactly one absolute URI exists in the
whole contract — `TileSetManifest.baseUri` — so moving the city from one CDN, bucket or
local directory to another is a one-line change and nothing about the format assumes a
particular cloud vendor.

---

## 4a. The authoring loop

Editing the city needs five things a browser tab cannot do for itself: read a bake that is
gitignored, write edits back into the working copy, list a folder of dropped models, reach
an LLM with a key that must never be handed to the client, and put an image that LLM drew
somewhere the palette can serve it back. All five are dev-only
Vite middleware in `scripts/dev-server.ts`, mounted with `apply: 'serve'` so **none of it
exists in a production build**.

| Route                  | Method      | Purpose                                                     |
| ---------------------- | ----------- | ----------------------------------------------------------- |
| `/bake/…`              | `GET`       | Serves `pipeline/out/…`. Read-only; anything else is `405`. |
| `/api/deltas/<tileId>` | `GET`/`PUT` | Reads and writes `content/deltas/<tileId>.json`.            |
| `/api/models`          | `GET`       | Lists the `content/models/` drop folder.                    |
| `/content/models/…`    | `GET`       | Serves a dropped model or texture.                          |
| `/api/script`          | `POST`      | Proxies one prompt to the Anthropic Messages API.           |
| `/api/texture`         | `POST`      | Draws a facade texture with the OpenAI image API.           |

Three rules hold this together:

- **The API key never reaches the browser.** `ANTHROPIC_API_KEY` and `OPENAI_API_KEY` are
  read from `.env` at the repo root — the same file `scripts/meshy/api.mjs` already takes
  `MESHY_API_KEY` from — or from the shell the dev server was started in, which wins when
  both define a name. `loadRootEnv` runs per request rather than at boot, so a key pasted
  into `.env` works without a restart, and a missing file is not an error because CI has
  none. Vite's own `loadEnv` is deliberately not used: it exists to hand `VITE_`-prefixed
  values to the _client_ bundle, which is exactly the shape a key must never have. It is deliberately not a `VITE_`-prefixed variable,
  because that would inline it into the bundle. A missing key is a `503` with that
  instruction in the body, and upstream errors are passed through with their real status —
  a bad key, a bad model name and an exhausted balance have three different fixes and
  flattening them to "request failed" costs an hour each time.
- **There is no upload endpoint.** Dropping a file into `content/models/` _is_ the
  workflow. An upload form would be an unauthenticated write path for arbitrary binaries
  on a server whose whole security model is "it is bound to localhost".
  `/api/texture` is not one either, and the distinction is worth stating because it _does_
  write a file: the bytes it writes came back from OpenAI, not from the request, and the
  name is a slug the server derives, so a caller controls neither the content nor the path.
  A reference image posted with the prompt is forwarded upstream and discarded — it is
  never written to disk, under any name.
- **Every path is resolved and confined.** `resolveWithin` rejects anything that escapes
  its root, so `../../.ssh/id_rsa` is a `400` rather than a file.

### What is written, and what is not

`content/deltas/` is committed. It is the one artefact in the repository that cannot be
regenerated — a bake can always be rebuilt from source data, a hand-placed building cannot.
`content/models/` is committed too, minus the raw download folders (`meshy-raw/`,
`facade-raw/`) that `scripts/meshy/ledger.jsonl` can re-fetch: the packaged runtime folders
are what the game serves, and a fresh clone with no city is worse than 35 MB of git objects.
Nothing in it has an `AssetProvenance` record yet, so the licence gate in `CITY-PIPELINE.md`
does not run on it.

**Local object scripts.** The editor can attach a small prompt-generated script to an
object: transform, visibility, a per-frame tick, interact and enter callbacks, and a chat
line. `POPULATION.md` locks executable scripts out of world content; this is a narrow,
deliberate override, and it holds only because scripts are **local-only**. A script is
never serialised into an `EditDelta` and never written to `content/deltas/` — it lives in
this browser's `localStorage`, not a file in the working tree, because a file is one
`git add .` away from being shared and that would break the invariant the override rests
on. That is what keeps the delta stream pure data and keeps the re-bake test meaningful:
re-baking a tile from `generated_base + rules + deltas` reproduces it exactly, with no
script needed to explain the result. The generation call is proxied by the dev server,
which holds `ANTHROPIC_API_KEY`; the key never reaches the browser. The compiled-function
mechanism shadows the globals a generated script reaches for by reflex — it is a footgun
guard, not a security sandbox, and is dev-only for that reason.

**Generated facade textures.** The inspector can draw a building's texture from a
description, optionally from a photograph you hand it, and put it on one material slot or
all of them as a single undo entry. The prompt goes to `/api/texture`, which holds
`OPENAI_API_KEY` on the server side and writes the returned image into
`content/models/generated/`. It lands in the drop folder on purpose: `/api/models` already
lists that folder and `/content/models/` already serves it, so a texture drawn for one
facade is in every other building's picker immediately and after a reload, with no second
catalogue and no second server route. One 1024×1024 base-colour map per generation, webp,
and nothing else — no normal, roughness or AO map, because §"no PBR" is a look, not a
performance compromise, and 1K is the ceiling `MAX_EDITOR_TEXTURE_SIZE_PX` enforces on the
loader anyway. The files are not copied into `dist/`, so the 8 MB gate is untouched.

#### Not everything the editor can do can be saved

`EditDelta` is a **closed union of five operations** — `add`, `move`, `delete`, `replace`,
`setHeight`. So `/save` writes placements, moves, duplicates and deletions, and cannot
write anything else. Concretely:

| Edit                           | Undo/redo | Survives reload     | In `content/deltas/` |
| ------------------------------ | --------- | ------------------- | -------------------- |
| Place, move, duplicate, delete | yes       | **yes**             | yes                  |
| Opacity                        | yes       | locally — see below | **no**               |
| Texture reassignment           | yes       | locally — see below | **no**               |
| Script prompt                  | yes       | locally — by design | no — by design       |

`createSetPropertyCommand` is therefore `persists: false` and its `toDeltas()` returns
nothing. That is stated in the code rather than papered over by smuggling a material
override into a `replace`, which would put data in a field the pipeline and the server
both read and neither expects.

**Locally** means `material-storage.ts`: the same narrow, local-only escape hatch script
bodies take. A feature's whole override set — `{ slotId, opacity, mapUrl }` per slot — is
kept in this browser's `localStorage` under `upstart.editor.materials.v1` and replayed the
moment the scene can resolve the feature again, which for a baked building is the moment it
is next picked. Nothing in that module constructs, imports or references `EditDelta`. It
buys back the thing the missing op costs — a generated facade surviving F5 on the machine
that generated it — and buys back nothing else: the skin is not in the repository, so it is
not on anybody else's clone, and an authored placement's session-scoped id means its skin
lives only as long as the session that placed it.

Closing the first two rows _properly_ is an **interface change, not an editor change**: a
`setMaterial` op on the union, an arm in `isEditDelta`, `DELTA_SCHEMA_VERSION` 1 → 2, and
a persisting command to emit it. `packages/shared` is review-gated precisely so that a
version every other package decodes does not move because one package found it convenient.
The editor side is already built and round-trip tested against it —
`collectMaterialOverrides` / `restoreMaterialOverrides` in `editor-materials.ts` produce
and replay exactly the payload such an op would carry.

### Who wires the editor up

Nobody in `packages/`. §2's dependency direction forbids `packages/engine` from importing
`@upstart/editor`, and the reason is a budget one: a player who never types `/build` must
not download an editor, and `packages/editor` pulls in three's FBX, OBJ and MTL loaders.

So the engine publishes seams and the **client shell** (`src/game.ts`) is the only module
that knows about both halves:

| Seam                             | What the shell does with it                                      |
| -------------------------------- | ---------------------------------------------------------------- |
| `Runtime.onBuilderChange`        | `await import('@upstart/editor')` on the first `/build`          |
| `Runtime.onFrame`                | Ticks the overlay before the draw, so a drag lands on that frame |
| `Runtime.setEditorMaterialStats` | Puts imported art's budget on the F3 overlay, in its own row     |
| `RuntimeOptions.commands`        | Hands `/save` down, since the chat line is the engine's          |

The dynamic import is load-bearing, not stylistic: it is what keeps the editor out of every
chunk the cold load fetches. Imported models get a **separate** material budget
(`MAX_EDITOR_MATERIALS`) rather than spending the city's 20 — hence the second F3 row and
not a bigger first one.

---

## 5. Contract versioning

`packages/shared/src/version.ts` carries one package-level version and four independent
schema versions:

```ts
CONTRACT_VERSION = '0.1.0';
TILE_SCHEMA_VERSION = 1;
DELTA_SCHEMA_VERSION = 1;
NET_SCHEMA_VERSION = 1;
PROVENANCE_SCHEMA_VERSION = 1;
```

Adding an optional field is a minor bump. Removing a field, changing a field's meaning,
or changing the binary net layout is a schema-version bump and requires review by the
owners of every affected package — for the net layout, that means client and server ship
together or not at all.

### Provenance is not optional

`AssetProvenance.rightsDeclared` is typed as the literal `true`. There is no `false` and
no "unknown" licence in `ASSET_LICENCES`. An asset whose rights nobody has declared is
**unrepresentable in the type system**, which is a stronger guarantee than a code review.
`isAssetProvenance` additionally enforces that any licence requiring attribution actually
carries one.

---

## 6. Explicitly deferred

None of the following exists yet, and none of it should be added as a side effect of some
other change:

**Runtime**

- No physics engine, and no general collision. Buildings are the one exception:
  `world/blockers.ts` pushes the car and the character out of the axis-aligned footprints
  the tile builder emits alongside the geometry. World layers add their own walls, people and cars to
  the same list (§2). Street furniture, trash and trees are passable, and there is no
  solver and no contact manifold behind the part that does work.
- No imposters for ring 2. Fog and the ring policy are the whole LOD story.
- No weather. The clouds drift and take the sun's colour, and that is all they do: there is
  no rain, no wind that anything else feels, no overcast state and no forecast. A cloud is
  scenery at altitude, not a system.
- No server-side persistence. Editor deltas are written into the working copy by dev
  middleware and committed by hand; that is authoring, not persistence. (Multiplayer has
  since been built. There are no accounts; see §7.)

Built since Phase 0, and therefore no longer deferred:

- **Tile streaming.** `stream/tile-decode.ts` → `tile-mesh.ts` → `tile-scene.ts` →
  `tile-loader.ts` fetch, decode (off the main thread, via `tile-decode-worker.ts`), build
  and evict real baked glTF against the ring policy in `tile-residency.ts`. LOD switching
  is live. `Runtime` streams the nine-tile Mission bake and spawns on `sf_m001_p006`.
- **Time of day, and a drawn sky.** `render/solar.ts` computes the sun from San Francisco's
  real wall clock; `render/sun.ts` drives sky colour, fog and the one shadow caster from it,
  and publishes the one `SkyState` that `render/sky-dome.ts` (gradient + baked sun glow),
  `render/celestial.ts` (sun disc + stars) and `render/clouds.ts` (drifting instanced
  geometry) all read. Four draw calls and 15,576 triangles, measured, against budgets of 150
  and 350,000 — up to 14,112 of those triangles are the clouds, which is what it costs for a puff
  to read as vapour rather than as a faceted object; only the clouds in the picture are drawn. All three are opt-in: `createSky` draws none of them unless it is handed the
  material registry, which is how the bench still measures a world with no sky in it.
- **A painted look.** `render/sky-paint.ts` makes the sky a printed poster: seven flat bands with a
  dry-brush edge, three level sheets of fog that stand highest in the west, rings round the sun, and
  clouds of cut paper with a lit side and a shaded one. The lowest band is the horizon colour to the
  last bit, because the fog fades the city into it. The brush marks are one 1024x64 texture made in
  code, once. `AIR_WASH` in the same file tints whatever is far off with the sky, under the fog, and
  every shader a far building can have includes it. `render/sun.ts` keeps shade cool by day and
  blue at night through the two hemisphere lights, so there is still one sun and one shadow caster.
  At night the lower half of the second one is warm, for lamplight off the pavement: without it the
  people in the street are darker than the street.
  No picture, pass or light was added.
- **Where things touch.** No program, pass or draw call was added for any of this. `cityFoot` in
  `render/wall-shader.ts` darkens the foot of every wall, and `cityPane` lets a window mirror more of
  the sky the higher it is and the flatter one looks at it. `UNDERFOOT_VERTEX` in
  `render/city-shader.ts` is the shade under whoever is followed; the distance to them is a varying,
  because the same sum per pixel cost over a millisecond on Valencia Street. `SHADE_REACH_M` in
  `render/car-finish.ts` grows the black pane under a car and thins it out to its edge. People other
  than the player, and trees, have no such shade. `leafTufts` breaks up the flat faces of a crown; in
  the baked streets it knows leaves by their green, since nothing there marks them. The other look takes
  the leaves and the shade underfoot out again: together they cost it a millisecond at night, and its
  corners pass finds the second by itself.
- **Cars with a surface.** `render/car-finish.ts` works out lacquer, chrome, lamp glass, tyres, dust
  and wear per pixel, inside `car-body` and `car-glass`. A vertex says what it is made of with one
  number, `finish`; people and street furniture share the material, read 0 and stay as they were.
  What the lacquer mirrors is the painted sky's own colours and a made-up row of roofs, so there is
  no texture, no pass and no extra material or draw call. Each pattern turns into its own average
  before its lines are a pixel wide. How old a car is comes from its `look` and travels in the alpha
  of its batch colour, which solid bodywork has no other use for. The other look takes the painted
  mirror out and puts its own in. The numbers on the plates begin their letters with I, O or Q,
  which California never does, and are drawn within 26 m.
- **The picture's last step.** `render/film.ts` draws the world into a target instead of the canvas,
  spreads what is bright (lit windows, lamps, headlights) and puts one colour grade over it: six
  screen triangles, nothing drawn twice, and no `EffectComposer`. At night the tar is damp:
  `render/wet-street-shader.ts` works out for each pixel of road where its reflected ray meets the
  house fronts, and the lamps, from the numbers the street already carries. It is not a
  screen-space reflection and there is no environment map, so `CLAUDE.md` §4 stands; and it knows
  nothing of cars or people, which leave no reflection. Both together cost 2 to 3 ms at 2880x1800
  on an M2 Pro. `render/adaptive-quality.ts` turns both off as its last step on a slow machine; the
  world still goes into that target then and is copied to the canvas (`render/plain-copy.ts`),
  because three writes other shaders for the canvas and would link all of them in the middle of play.
  The canvas has no depth and no antialiasing of its own.
- **A second look, on trial.** `render/real/` lights and photographs the same city instead of
  printing it: `?look=real`, or Look in the menus. The printed one stays the default and is
  untouched, and none of the other is fetched before somebody asks for it. While it is on it goes
  past two rules on purpose. It reads the picture's depth, for contact shade, for light in the mist
  and for what a wet road mirrors (so there is a screen-space reflection, in this look only), and
  paint and glass reflect a sky worked out from the hour. It adds no PBR material, normal map,
  environment map, light or shadow caster: every Lambert program there is gets a few more lines
  (`real/surfaces.ts`), which stay with the material beside the original. Where sun and lamplight
  fall further off than the shadow map comes from two maps of the streets seen from above
  (`real/height-field.ts`, `real/street-lights.ts`). The rooms under the city keep their own light
  and know neither map, hour nor mist. `render/adaptive-quality.ts` takes away the
  mirror, the contact shade and the fine air before it softens the picture. On a fine screen the
  world is drawn at 0.82 of its sharpness and developed at the full one, which pays for a good part
  of it. `render/look-switch.ts` changes over in play, linking one thing a frame behind the old
  look. To take it out, delete those two, `ui/picture-look.ts` and `ui/look-pictures.ts`; what no
  longer compiles is all of its hooks.
- **Nothing drawn for the first time in play.** `Runtime.warmUp`, the last step of the loading
  screen, links every program and then really draws one of each kind of thing there is, seen or not
  (`render/warm-up.ts`): `compileAsync` alone left frames of 0.4 to 1.4 s with an empty shader cache.
  A layer that builds things later, such as the rooms behind the doors, hands over one stand-in for
  each material through `WorldLayer.standIns`. A new material that first appears in play belongs
  there too.
  The other way round, a mesh that is still empty gets its materials with its first corners: three
  links a shader of its own for every material on a shape without corners.
- **Adaptive quality.** `render/quality-steps.ts` aims at 60 frames a second, whatever the display
  could show. It judges fifths of a second, is at the resolution it needs within about two, waits
  twelve calm seconds before giving any back, twice as long after each mistake, and returns to full
  sharpness where a softer picture was no faster. A browser saving the battery holds every page to
  30 (Chrome does below 20 %), which no resolution changes: the picture stays sharp there.
- **A phone is told apart once, at the start.** `render/device-profile.ts` calls it one by its touch
  screen and its short side, and says what it gets: pixels, shadow map, load and fog distances, how
  many downloads at once, the size of painted canvases, and half the frames of a 120 Hz screen (16 a second while
  paused). Everything else asks it; no other code looks at the device. Adaptive quality and the
  Picture setting work below that. An iPhone closes a tab at 1 to 1.5 GB, and typed arrays, buffers
  on the graphics card, canvases and decoded sound all count. So a phone lets go of vertices once
  they are sent (`render/let-go.ts`), but for the squares in `world/sf-asked.ts` that a bridge, a
  hole or a mirror reads later: **a layer that reads the city's vertices in play adds its square
  there.** Squares of true houses farther off stay packed as they came (`world/sf-packed.ts`), and
  whoever reads their corners calls `openPacked` first; they are shut again 2 s later. On every
  device `render/give-back.ts` frees an unpacked file at once, which is the difference between the
  highest point while loading and what is kept.
- **A phone starts with a fifth of the city.** `scripts/sf-phone-city.mjs` cuts `city.bin` into
  `/content/sf/phone/`: `start.bin` (5.8 MB) has every square as it looks from afar and the true ones
  under the houses of Alamo Square, and each other true square is a file of at most 0.3 MB.
  `world/sf-close.ts` fetches those round the player, and the simple copy stands in until they come.
  Nothing in the pieces is rounded again, `world/sf-phone-city.test.ts` holds them against the whole.
  They are made by `pnpm build:static` and by the development server when asked, never committed, and
  a phone whose server has none takes `city.bin`. A computer always does, and nothing of this runs
  there. **On a phone a square's `levels[0]` may be its simple copy**: whoever wants the true one
  asks `isFarthest`, and looks again later.
- **A page a phone puts away.** `src/page-life.ts` saves when the page is hidden and keeps the place
  for this tab (`src/come-back.ts`), and the game goes on there if the browser threw the page away.
  A lost graphics context gets a cover, never a black picture: a computer waits four seconds for
  three to send everything again, a phone has let go of it and loads anew at the same place, or the
  nearest pavement (`keepSfSpot` in `world/sf-arrival.ts`). After
  three losses in a row the menu opens. `audio/awake.ts` rests the sound in the background.
  `src/on-phone.ts` has full screen, landscape and the wake lock, where the browser allows them.
- **Building collision.** `stream/tile-mesh.ts` emits one footprint per building and
  `world/blockers.ts` pushes movers out of them. `Runtime`'s `groundHeightAt` remains a
  _height_ query — it raycasts the resident tile so the player stands on the Mission's real
  terrain rather than at `y = 0`, which the DEM puts ten metres underground — and it counts
  a rooftop on purpose, which is exactly why the wall test has to run before it.

Built in Phase 0, and therefore no longer deferred: the renderer wiring, the scene, the
orbit and chase cameras, keyboard input, the three-bucket scene registry, the capped
material registry, one directional sun with an optional shadow pass, a hand-rolled arcade
vehicle, and the F3 overlay with the scripted benchmark behind it. See
`packages/engine/README.md` and `docs/benchmarks/`.

**Game**

- `packages/game` is still empty. Story, wallet, shops, people and traffic are built, but they live in
  `packages/engine` under `gameplay/`, `people/`, `places/`, `airport/` and `traffic/`.
- No shared economy. Money, clothes, story progress and what people remember are in one browser's
  `localStorage`; no server knows about them.
- People and traffic are not networked. Each player sees their own.

**City**

- `packages/rules` contains no rules, so nothing populates a block that the source data
  does not already describe.
- Baked walls and streets get their windows, shopfronts, kerbs and crossings in the fragment
  shader (`render/city-shader.ts`), from two vertex attributes that `stream/city-surface.ts`
  recovers from the bake's triangle order on load, in the decode worker (`stream/tile-paint.ts`). Decorative, not surveyed: which wall has a
  door or a shop is a stable hash. Crosswalks are the mapped footpaths that cross a street.
- The authored main-street buildings are drawn by that same shader. `stream/facade-models.ts` needs
  only each GLB's bounding box. Those are written down in `stream/facade-sizes.ts`, so the GLBs are not
  downloaded; `facade-sizes.test.ts` fails if one no longer matches its file. The shop names are
  lettered on one 1024 px sheet. The names, and what each shop's window shows, are tables in that file.
- Seven packed street props and the street lamp are generated instead (`stream/block-props.ts`,
  `stream/lamp-post.ts`), because `content/models/block` stores positions as 16-bit fractions of one
  metre and anything taller was crushed. Fixing the scale in `scripts/meshy/atlas.mjs` would let the
  GLBs be used again.
- No texture atlasing. Tiles ship vertex colour only, which is what the flat look wants
  and what keeps a tile inside its 400 KB payload.
- Detailed coverage is nine tiles of the Mission. The rest of San Francisco is the simpler city model
  above, which has no tiles, and no interiors except the cafés in `places/cafes/` and the restaurants in
  `places/eateries/`. `pipeline/` bakes what it is
  pointed at; pointing it at the rest of the city is a running cost, not a missing feature.

**Network and server**

- No transport, no encoding implementation. `packages/net` defines the wire _layout_
  (`NET_SNAPSHOT_LAYOUT`, 30 bytes/player at 15 Hz, 30 players/instance) but encodes
  nothing.
- No HTTP, no WebSocket, no database, no auth. `server/` is a scaffold.

**Editor**

- No multi-user editing, no conflict resolution, no review flow. The delta log is
  append-only and attributed, which is what makes those buildable later; nothing merges two
  authors' logs today.
- No terrain editing, no road or parcel authoring. The editor places, moves, retextures and
  deletes _objects_; the shape of the city itself comes from the bake.
- No baking of authored objects back into a tile. A delta is replayed over the base at load
  time, every time; it is never folded into the glTF.

Built since, and therefore no longer deferred: picking, selection, both transform gizmos, the
undo/redo command stack, the model palette and importer, the per-slot material inspector,
prompt-authored object scripts and the delta publisher. See §4a.

"Both" is deliberate. `gizmo.ts` is arithmetic — ray/plane intersection, the ENU grid and yaw
quantisers, the drag session that turns a start pose plus a ray into a `move` command. It
owns no handle and touches no scene, and it backs the modal `G`/`R` holds and the ground hit
a palette drop needs before any handle exists. `transform-controls.ts` wraps three's
`TransformControls` addon: the visible, draggable handles, and the only path to **scale**. It
is imported lazily inside `createTransformGizmo`, so the addon downloads on the first
`/build` and never on a cold load. Neither one is a custom renderer and neither duplicates
the other; both commit through `createMoveCommand`, so the stack and the publisher see one
kind of edit.

**Tooling**

- No per-package build step. Packages are consumed as TypeScript source ("internal
  packages"); Vite and Vitest compile them. There is exactly one build, at the repo root.
- No E2E tests, no visual regression, no performance-regression harness in CI. CI enforces
  the payload budget only; the frame-time budgets are enforced by the F3 overlay and by
  hand until there is something to measure.

### Open questions

1. **`packages/game` has no owner.** Every other package has one. Game systems are the
   largest surface in `GAME.md` and currently nobody's job.
2. **The bake drops per-feature height provenance, and the editor needs it.** _(For the
   owner of `pipeline/`.)_ `pipeline/src/model/buildings.ts` computes `heightM` and
   `heightSource` (`'datasf-lidar' | 'osm-height' | 'osm-levels' | 'default-storeys'`), but
   `pipeline/src/bake/tile.ts` writes only `extras.grandfunFeatureId` and
   `extras.grandfunBucket`, so both are lost at bake time. The editor's feature inspector
   can therefore show a building's id and its tile's licence, but reports its height as
   unknown — and an author correcting a height wants most to know whether they are
   overriding LiDAR or a three-storey guess.

   The fix is additive (two more `extras` keys) but it is **not** a change the editor may
   make: `pipeline/` is owned by Codex #1, and `featureIdEncoding: 'gltf-node-extras'`
   makes the extras payload part of the tile contract, so it needs a `TILE_SCHEMA_VERSION`
   decision alongside it. Licence is unaffected — it is per-tile in
   `TileManifest.dataSources` and already reaches the editor.

3. **TypeScript is pinned to 6.x.** TypeScript 7.0 is current and typechecks this
   repository cleanly, but `typescript-eslint` (8.66.0, latest) refuses to load under it;
   TS 7 support is tracked at `typescript-eslint#10940`. Unpin when that lands.
4. **Instance-set binary layout is fixed at one variant** (`f32-xyz-yaw-scale`, 20-byte
   stride). If trees and parked cars need per-instance colour or variant indices, that is
   a second layout and a `TILE_SCHEMA_VERSION` bump.
5. **`InstanceId` is a `number` with a cap of 30 players.** Instance _discovery_ — how a
   client learns which instance to join — is unspecified and belongs to `server/`.
6. **Tile vertical bounds are per-tile (`minY`/`maxY`)**, which is right for streaming but
   means the pipeline must compute them before the manifest is written. Twin Peaks and the
   Marina will differ by a hundred metres.

---

## 7. Who a player is: a name and a character, and no account

There is no sign-in. Between 2026-10-26 and 2026-12-27 a player could sign in with X through Sojo;
the owner took it out in favour of making your own character, and the wait for Sojo's frame went
with it. The menu loads nothing from anybody else's server.

- A player types a name, or takes a random one, and dresses a character by hand
  (`ui/creator.ts`). Both are kept in this browser under `upstart.identity`
  (`ui/player-identity.ts`), and only the name, the body and the colours go to the relay.
- A name proves nothing, so nothing that costs or grants anything may trust one.
- Names used to start with an `@` where somebody had signed in. `plainName` drops the sign from a
  stored name and from a typed one, so those players keep their name, their character and their saves.

---

## 8. Online Mode: rooms of friends

Online Mode with whoever has the link, at most 8. There is no list of rooms and no way to meet a
stranger. Everybody keeps a city of their own, with their own traffic, jobs and car, and sees the others
in it. The Mission is the other kind of multiplayer: there the server owns the cars.

**To try it:** `pnpm dev`. The dev server keeps the rooms itself (`scripts/dev-friends.ts`). Online Mode,
pause, Invite, and open the link in another window.

| Piece                                                         | Where                                              |
| ------------------------------------------------------------- | -------------------------------------------------- |
| The code in a link, names, limits and close codes             | `packages/shared/src/room.ts`                      |
| What happens in a room, knowing nothing about its host        | `server/src/friend-room.ts`                        |
| Its two hosts: Node, and Cloudflare for the internet          | `server/src/friend-rooms.ts`, `server/cloudflare/` |
| When a position is worth sending                              | `packages/net/src/quiet.ts`                        |
| Who sits where in which car: the rules, and hostile input     | `packages/shared/src/car-seats.ts`                 |
| The player's part in that: getting in, over and out           | `packages/engine/src/runtime/shared-ride.ts`       |
| The cars themselves, and one nobody drives any more           | `packages/engine/src/net/friend-rides.ts`          |
| Friends in the world: look, vehicle, map, landing beside them | `packages/engine/src/runtime/company.ts`           |
| The pause menu, the link, coming back after a lost connection | `src/friends.ts`, `src/friend-*.ts`                |

- A link is `/?mode=free&room=CODE`: 12 characters say which room, 12 more are the key to it. **New link**
  changes the key, so the room stays and the old link lets nobody in.
- Alone there is no socket and `@upstart/net` is not even downloaded. With friends, somebody who stands
  still sends nothing, and somebody far away sends a third as often. A tab nobody looks at says once
  where it stands, so whoever opens the link finds the friend who is still busy sending it.
- A look goes over the wire as fixed choices and colours (`look.ts`). A pasted picture never leaves the
  computer: friends see a plain shirt.
- A message to one friend is a `direct` event with the id and the name it is for
  (`packages/shared/src/net-events.ts`). The room cleans it like the chat, counts it against the same
  limit, and sends it to that one and back to the sender, whose own line appears when it returns. When
  nobody by that id and name is there it answers `direct_lost`, so a line never lands with whoever was
  given the id next. Both hosts run the same room. A client without it ignores the event, and a server
  without it drops it, so the rooms are deployed before, or with, the page.
- Time cannot be slowed in Online Mode (`maySlowTime`), so nothing on the wire has to know about it.
- A horn is a `horn` event, on or off. Which horn it is follows from what the friend drives, and it stops by
  itself after 6 s (`vehicle/friend-horns.ts`). Here too, an old client ignores it and an old server drops it.
- `runtime.company` is "connected"; a server that owns the cars is a different thing. Taking a car,
  travelling and jobs ask for the second one only.
- Every failure is one short line, then the city goes on alone and tries again by itself, later each time.

| Setting           | Where                       | What                                                               |
| ----------------- | --------------------------- | ------------------------------------------------------------------ |
| `VITE_ROOMS_URL`  | building the client         | Address of the rooms. Goes before `VITE_RELAY_URL`; `off` for none |
| `ALLOWED_ORIGINS` | the relay, `wrangler.jsonc` | Pages that may connect, with commas between them                   |
| `VITE_STUN_URL`   | building the client         | Finds the way for voices. Google's public one when not set         |

- **Shared cars.** The room keeps a book of cars: id, what it looks like, up to four seats, and a keeper,
  who has the foremost taken seat, or sat in it last once it is empty. One friend keeps one car. A client asks
  with `seat`: `bring` a car, `in`, `swap`, `out`, `gone`. The room answers everybody with `seats`, the whole
  book, and the one who asked with yes or no. Messages are taken in turn, so two claims on a seat cannot both
  win, and no client moves into a seat before the room has said so.
- Whoever drives sends the usual binary snapshot and nothing else, and everybody in the car is drawn in its
  seats from that one body, so nobody drifts against the car. A passenger who sits still sends next to nothing.
- `out` and `swap` from the wheel carry the exact place, heading and speed. From those every client lets the
  car brake in a straight line up to the first wall (`net/roll-out.ts`), and so finds it standing in the same
  place without a message. When a driver vanishes, the room uses their last snapshot.
- The next driver takes over that body at the speed it has. It is out of the solid things from then on
  (`FriendRides.solid`): a car in its own way is thrown out of itself every frame.
- No new `NET_SCHEMA_VERSION`. An old server drops `seat` and never sends `seats`, and then a client goes by
  the same rules alone. An old client ignores `seats`, and still sees what the others drive.

Not in it: fighting between friends, the same traffic for everybody, pictures on shirts, strangers.
