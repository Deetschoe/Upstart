# Upstart — gameplay spec

The mechanics an agent needs in order to implement anything player-facing. This is the
code repository's copy; the prose rationale lives in `~/Documents/Games/Upstart/GAME.md`
and `ENGINE.md`. Where they disagree, they are both wrong and someone needs to reconcile
them.

Most of this is a description now rather than a target. Locomotion, jumping, punching,
health, driving, trash, food, inventory, consuming, building, the drunk state, the HUD, chat,
the survival/creative game modes, builder mode, people, shops, the laptop, traffic and the airport
all exist.

---

## Menus

The game opens on a main menu with two ways to play, side by side as drawn posters: **Story Mode**
(`career` in the code and in addresses, with its day on the poster once it has begun) and **Online
Mode** (`free`: the whole city, no missions). Each poster carries a price tag with the money that mode
has, read from its own save and never written there. The two purses never touch, and
`src/two-balances.test.ts` holds that. Both can be chosen from the first visit on, and each begins
with an introduction for somebody new (docs/CAREER.md, Decisions). Until one is over, the two posters and
the settings are all there is on this page. Anybody who had played before sees the rest at once
(`src/first-visit.ts`).
Under Story Mode hangs a smaller slip, **Neighborhood story**: the older Mission story, with its own
save and a bar for its thirteen chapters. What a poster is, said in a sentence, is its accessible label.
Settings, Your character and Controls are square icon buttons with a label and a tooltip. Starting
either story over is one more each, shown only when there is something to lose and asking first.
The loading screen says what is happening and how far along it is. Cancel returns to the menu, and
a failure says why and offers another try.

`?mode=mission`, `?mode=story` and `?mode=free` go straight in. So do the test addresses
(`?scene=`, `?spawn=`, `?time=`, `?bench` and the rest), which never stop at the menu.
`?mode=mission` is the Mission without the story. The menu does not offer it, because the story
starts there; links to it, multiplayer ones included, still work.

`Options` or `Escape` opens the **pause menu**: Resume, whatever the mode adds (such as **Bring the
car here**), Controls, Settings, Quit to main menu. Alone, everything stops: the simulation, the sounds and the
vibration. Online the world carries on and only your input is held still. Quitting reloads the
page, which is the one way to be sure nothing of the last world is left.

|                | Controller          | Keyboard           |
| -------------- | ------------------- | ------------------ |
| Move           | D-pad or left stick | Arrow keys or Tab  |
| Choose         | Cross               | Enter              |
| Back           | Circle              | Escape             |
| Change section | L1 / R1             | Page Up, Page Down |
| Close pause    | Options or Circle   | Escape             |

In the character picker, Cross or R1 on a colour takes the next one and L1 the previous one. A
new player is offered a random name in the empty field, and joins under it unless they type another.
With a controller it is filled in, and can be changed.

The Mission is multiplayer, and Online Mode is with friends. Story Mode and the Neighborhood story never open a connection.

### Friends in Online Mode

**Invite** in the pause menu shows the link in large; pressing it copies it, and **New link** under it makes
another in its place, which closes the old one to newcomers. The phone has the same card in **Friends**
(`ui/invite-card.ts`). Whoever opens the link, up to 8 in all, picks a character and lands on
the pavement beside whoever sent it. Somebody new gets the introduction to Online Mode there.
Until somebody is invited there is no connection at all.

- Friends look the way they made themselves, in the car, on the bike or in the air as they are. Their
  name is over their head up to 160 m away, with a drawing of a voice while they talk.
- They are on the map with their names. Choose one there to go to them.
- Traffic, jobs and money are your own, and a friend cannot knock you down. Cars you can share: see below.
- Write to one of them, or to everybody, from **Messages** on the phone, or press the bubble beside a
  friend in **Friends**. What is written to one friend reaches nobody else.
- Time cannot be slowed here: see _Slowed time_.
- **Talk** turns the microphone on for friends near you.
- When the connection goes, one line says so and the city goes on. It comes back by itself.

**Riding together.** Up to four friends fit in one car, their own or one off the street.

- `E` beside a friend's car that stands or creeps gets you in: at the wheel if nobody is there, else beside
  the driver, then in the back. Nobody is ever pulled out of their seat, and two who press at once get
  two seats. A pickup and a truck have two seats, a bicycle has one.
- With company, or away from the wheel, a small car over the street sign shows who sits where. `V`, or
  D-pad right, moves you to the seat marked with that button: the next free one.
- When the driver gets out or is gone, the car brakes to a stop and stays. Anybody in it can move over to
  the wheel and drive on, even before it stands. If two reach for it, the slower one stays where they are.
- Alone it works too: move over, and the car rolls to a halt until you move back.
- The phone, the map and the chat work as ever for whoever is not driving. Travelling somewhere, being arrested
  or passing out takes you out of the car, and only you.

---

## Input map

| Input     | Action                                                                                                     |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| `W A S D` | Move. Camera-relative; the character turns to face travel                                                  |
| `Shift`   | Sprint — dizzier while drunk. **Descend** flying, **handbrake** driving                                    |
| `C`       | **Descend**, held — character flight only. Alias for `Shift`                                               |
| `Space`   | Jump. Driving: accelerate, and **boost** while the meter lasts                                             |
| `W` + `S` | Driving: **burnout** at a standstill, **drift** while moving. `Space` with `S` does the same               |
| `Q`       | **Punch.** Tap to jab; taps queue. Hold to chain the combo                                                 |
| `E`       | **Do what the prompt says**: talk, enter, buy, ride, get in / out. Otherwise **use** the selected item     |
| `G` / `H` | **Say hello** / something cheeky to whoever is ahead. Hold the right mouse button to pick them first       |
| `G`       | Driving, held: **skip the rest of the freeway**, when the line at the bottom offers it — see _The airport_ |
| `H`       | Driving: the **horn**, for as long as it is held. The bell on a bicycle — see _The horn_                   |
| `V`       | In a car: **change seats**, to the next free one — see _Friends in Online Mode_                            |
| `Tab`     | **Inventory.** Twenty-two slots, crafting, and your own character                                          |
| `T`       | **Chat.** Opens the input, bottom-left. `Escape` closes it                                                 |
| `/`       | Chat, with the slash already typed. Straight to a command                                                  |
| `Z`       | **Look behind you**, held. On foot, flying, driving, and in a Waymore — see below                          |
| `F`       | **Focus**, in the stories: slow time down, and up again — see below                                        |
| `M`       | **Map.** Drag it, zoom it, search it, and in Online Mode go where you click — see below                    |
| `P`, `8`  | **Phone**, in Story Mode and Online Mode — see _Story Mode and work in the city_                           |
| `B`       | **Place a building** in front of you — see _Building_ below                                                |
| `[` `]`   | Previous / next building in the catalogue                                                                  |
| `R`       | Turn the nearest placed building a twelfth of a turn                                                       |
| `-` `=`   | Shrink / grow the nearest placed building                                                                  |
| `X`       | Remove the nearest placed building                                                                         |
| `1`–`7`   | Select a quick slot — the seven the strip draws. `8` is the phone beside them                              |
| `F3`      | Debug overlay. **Off on load.** Also a switch in the settings                                              |
| `F4`      | A quick settings panel, top-right. A player's way in is `Escape`, then Settings — see below                |
| `Escape`  | Closes what is open. With the pointer free: the **pause menu**                                             |
| `/help`   | **Every command, listed.** The only discovery surface there is                                             |
| `/build`  | Toggle builder mode. A chat command, never a key — see below                                               |

### Controller

A PlayStation or Xbox controller works as soon as a button on it is pressed, alongside the
keyboard. `input/gamepad.ts` turns it into the same `MoveIntent` the keys produce, so no rule
below knows which one was used. It needs the browser's _standard_ mapping; a pad without one is
ignored rather than guessed at. Names are PlayStation's; prompts use whichever is printed on the
pad in use, and go back to keys at the next key press.

| Button              | On foot                            | Flying                     | Driving                                                              |
| ------------------- | ---------------------------------- | -------------------------- | -------------------------------------------------------------------- |
| Left stick          | Move. A part push is a slower walk | Move. Flick twice to boost | Steer                                                                |
| Right stick         | Camera                             | Camera                     | Camera; recentres at rest                                            |
| Cross               | Jump. Creative: twice to fly       | Rise                       | **Handbrake**: drift round a corner                                  |
| Square              | Use what is held                   | Use what is held           | —                                                                    |
| Triangle            | Talk, enter, buy, ride or get in   | Inventory                  | Get out                                                              |
| Circle              | Inventory                          | Descend                    | **Boost**, held                                                      |
| R2                  | Punch. Hold for the combo          | Rise                       | Accelerate, analogue                                                 |
| L2                  | **Focus** on somebody, held        | Descend                    | Brake and reverse, analogue                                          |
| R2 and L2 together  | —                                  | —                          | **Burnout**, or **drift**                                            |
| L3                  | Sprint until the stick is released | —                          | **Horn**, held. The bell on a bicycle                                |
| L1, R1              | Previous / next slot, or the phone | The same                   | R1 is the handbrake too. L1 held: **skip the freeway**, when offered |
| D-pad left / right  | Previous / next building           | Previous / next building   | Right: **change seats**                                              |
| D-pad up / down     | Place / turn a building            | Place / turn a building    | Down: inventory                                                      |
| R3, tapped          | Remove a building                  | Remove a building          | —                                                                    |
| R3, held            | Look behind you                    | Look behind you            | Look behind you                                                      |
| L3 and R3 together  | **Slow time** down, and up again   | The same                   | The same                                                             |
| Options             | Pause menu                         | Pause menu                 | Pause menu                                                           |
| Create, or touchpad | Map. Create held: the **phone**    | Map                        | Map. Create held: the phone                                          |

The PS button also opens the inventory in browsers that report it.

### Touch

On a phone or a tablet the controls are on the glass. `input/touch-mode.ts` says whether the game is
played by touch and changes over by itself: the next key or controller button takes the buttons away,
the next finger brings them back. `input/touch.ts` turns fingers into the same `MoveIntent`;
`ui/touch-layout.ts` says which buttons are there. Only what does something is shown.

| Place                 | What the thumbs do                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| Left, anywhere low    | A stick that begins where the thumb lands. A part push walks slower, the edge runs. It steers at the wheel   |
| The rest of the glass | Drag to turn the camera. A tap on the world does nothing                                                     |
| Rest a finger on it   | **Focus** on whoever is ahead: _Hello_ and _Cheeky_ are the two buttons for the next seconds                 |
| Top right             | Pause, map, phone, and three dots with the rest: bag, chat, a command, hello, cheeky, look behind, slow time |
| Item bar              | Tap a place to hold it                                                                                       |
| A picture in a hint   | It is the button. Tapping it does what the hint says                                                         |

The cross on the phone puts it away from any app in one tap. The introduction waits while the phone
covers the glass. The first time at the wheel the hint shows the two pedals; "look behind" comes the
time after. In Story Mode the arrow goes on leading indoors: to the elevator, the person, the desk.

Every control, and where it is by touch:

| Control                             | By touch                                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------------------- |
| Walk, run, turn the camera          | Stick, stick at its edge, drag                                                                  |
| Jump                                | The corner button                                                                               |
| Punch                               | The fist. Tap, or hold for the combo. It goes where the character faces                         |
| Talk, enter, buy, ride, get in, sit | One big button with the picture and the words, only while something is offered                  |
| Use what is held                    | A button with the drawing of the thing, only for what can be used                               |
| Greet, tease                        | Rest a finger on the view, or the three dots                                                    |
| Fly, come down, go fast             | Creative and wherever flying is allowed: the wing. Then up, down and fast; the stick is the way |
| Drive                               | Stick to steer, pedals for gas and reverse, handbrake, boost with its meter, horn, get out      |
| Burnout, drift                      | Both pedals; at speed also the handbrake                                                        |
| Bicycle                             | Pedal, brake, bell, hop off, look behind                                                        |
| Boats, skates, models you steer     | The stick, and pushed sideways it also turns the view. The big button gets in and out           |
| A seat on a plane or a cable car    | The big button, whenever there is something to do                                               |
| Passenger of a friend               | Get out and look behind, and drag to look round                                                 |
| Waymore                             | Look behind, held. _Skip_ is on the card of the ride                                            |
| Change seats                        | Tap the drawing of the seats                                                                    |
| Skip the rest of the freeway        | A button beside _get out_, held, when it is offered                                             |
| Trains                              | Walk in and out by the doors. The big button for the ticket machine and for a seat              |
| Telescope                           | Drag to aim. The button in the hint puts it down                                                |
| Look behind                         | Held at the wheel. On foot from the three dots, for two seconds                                 |
| Slow time                           | The three dots, in the stories only                                                             |
| Inventory, map, phone, pause        | Bag behind the three dots, the other three at the top                                           |
| Chat and `/` commands               | _Chat_ and _Command_ behind the three dots; the phone's keyboard opens with the tap             |
| Place, turn, size, change, remove   | Creative, or with a house in the hand: a row above the thumb                                    |
| Builder                             | `/build`. One finger selects and drags, two turn and pinch, the stick moves, the corner leaves  |
| Debug overlay, quick settings       | Settings. There is no button for `F3` and `F4`                                                  |

The buttons are at least 44 px and those under the thumb 48 to 76. Losing the window, a menu or a
call lets go of everything. Two fingers on one button are one press, which ends with the last of them. A
hint that comes up where the stick is leaves that place to the stick.

### Looking behind

Hold R3 or `Z` and the camera shows what is behind, facing backwards. Let go and the view from
before is back, both on the next frame: it is a cut, so nothing swings and reduced motion has
nothing to change. Only the picture turns. Walking and steering stay relative to the view from
before, the mouse and right stick are ignored until it ends, and traffic and people ahead are kept.

- R3 is two buttons (`STICK_TAP_MS`, 250 ms). Let go sooner it is a tap, which happens on release;
  held longer it looks behind and is never also a tap. `Z` has no wait.
- In a vehicle it faces straight back from the vehicle. With a wall at the bumper the camera goes
  over the roof instead of into the car. In a Waymore it is the view out of the back.
- Pause, the bag, chat, any panel, builder mode, dying and losing the window end it, and it stays
  ended until the button is pressed again (`camera/look-back.ts`).

### Slowed time

Press `F`, or L3 and R3 together, and the city goes at a quarter of its speed until you press it
again. There is no meter and no wait. It works on foot, flying, at the wheel, in rooms and in the
back of a Waymore. In the controls it is called Focus; in code it is `slowTime`, because focus was
already the word for looking at one person.

**Story Mode and the neighborhood story only.** Online Mode is a city shared with friends and has one
speed for everybody, so there the keys do nothing and no hint names them.

| Clock  | Pace | What goes by it                                                                                                    |
| ------ | ---- | ------------------------------------------------------------------------------------------------------------------ |
| World  | 0.25 | People, traffic, police, animals, weather, things thrown and knocked over, the Story clock, the timers of missions |
| Player | 0.4  | You, what you drive, boost, punches, getting sober                                                                 |
| Real   | 1    | The camera, menus, map, phone, hints                                                                               |

- Both ease in and out over `SLOW_EASE_S`, 0.35 s (`gameplay/slow-time.ts`). The frame hands out
  shorter steps, never fewer, so physics is finer in there and the picture as smooth as before.
- **Two sticks are three buttons.** Both down within `CHORD_MS`, 200 ms (`input/stick-chord.ts`), slow time, and neither
  does its own thing: no building is removed, nobody looks back, and a sprint or a horn that L3 had
  begun is over. Nothing more happens until both are up.
- **The picture** loses its colour, all but the reds: brake lights, signals, sirens. The edges
  close in, and a ring runs out from the middle, or back into it. It is a few lines in the step
  that finishes the picture anyway (`render/slow-look.ts`), so it costs no pass and the HUD keeps
  its colours. Reduced motion has no ring.
- **A small stopwatch** at the bottom says that it is on (`hud/slow-sign.ts`). A hint names the
  keys once ever: after a minute of play or when the police are first after you, and not at all to
  somebody who has already done it.
- **It ends by itself** when you die, are arrested, sleep, go through a door that takes you
  somewhere, travel, build from above, open the pause menu or leave the window. It does not come
  back on its own. The bag, the map and the phone leave it on.

**Holding L2 on foot changes two buttons.** Cross says hello and Square something cheeky; nothing
is jumped over or eaten while it is held. See _Talking to people_. It was the held sprint, which
is now L3 alone on foot. Inside rooms, where there is nobody to focus on, L2 still sprints.

In menus the D-pad or left stick moves and repeats while held, Cross confirms, Circle backs out
and L1 / R1 switch sections. Options closes the pause menu too. A
button held while the context changes does nothing until it is let go and pressed again, so the
Cross that closes a menu is not also a jump. In a chair the jump and punch buttons do nothing, and
while the player is down the bag and the map stay shut, so Cross only gets them up. The one exception is the pedals: R2 or L2 held through
a menu drives again as soon as it closes.

**The controller vibrates** through `input/haptics.ts`, which mixes every effect in software
because a pad plays only one at a time. Impacts, pickups, food, doors, buildings and menu moves
are one-shots; the engine, boost, tyre slip, road, flight wind, low health and drink last as long
as they do. Ordinary walking is silent. It stops at once in a menu, in a hidden tab, or when the
player goes back to the keyboard. Settings has Off, Light and Full. A browser without vibration
support plays the same game without it.

In **creative** only, some bindings gain a second meaning — see _Game modes_ below:

| Input             | Action in creative                                                 |
| ----------------- | ------------------------------------------------------------------ |
| `Space` `Space`   | **Double-tap to take off.** Double-tap again to come down          |
| `Space` in flight | **Rise**, held                                                     |
| `Shift` in flight | **Descend**, held                                                  |
| `W` `W` in flight | **5× boost.** Latches; holding `W` keeps it, releasing drops it    |
| `C` in flight     | **Descend**, held. The old binding, kept as an alias               |
| `B`               | Places a building **without spending one.** Survival must hold one |

**The 5× boost is a double-tap latch on `W`, and `Shift` descends.** San Francisco is 6.8 km
on its long side; at the 6.5 m/s flight speed that is seventeen minutes of holding `W` to cross
it once, which is not exploring a city, it is commuting. 5× makes the same crossing three and a
half minutes.

It was `Shift` held, and holding a modifier for three and a half minutes is the problem with
that: it is a key every player already has under a finger for something else, and it left
descent on `C`, which nobody finds. Both verbs now sit where Minecraft's creative mode puts
them — the flight scheme the largest number of people have already learned — and a gesture
nobody has to be told about beats a better one nobody discovers. `C` still descends, so
existing muscle memory keeps working.

**Releasing `W` drops the latch**, which is the whole reason it can be a latch at all: a fast
state that survived a stop would leave you crawling forward at 32 m/s the next time you nudged
the stick, in a city where a block is 100 m. Landing drops it too, so a takeoff never begins
already boosted. The boost spends no stamina, because a stamina bar that empties mid-air over
the Bay drops you into it.

**`E` is the contextual key, and `Space` is not.** Triangle is the same button on a controller. `Space` used to board a car when one was in
reach, which cost it the jump next to every parked car and — once driving arrived — left one
key meaning jump, rise, and board depending on three unrelated pieces of state. `Space` is now
the accelerator and nothing else, and boarding is on `E`, under the finger
that is already on `W`.

`E` therefore has two meanings, and the keyboard does not choose between them: it raises
`edges.consume` and `edges.vehicle` from the same press and lets the runtime pick, because only
the runtime knows whether a car is within `VEHICLE_ENTER_REACH_M`. Boarding wins when it is.
While driving, `E` gets out, and the edge is **spent** — a flag stops the same press from also
eating the item you were holding on the frame you land back on foot. `V` was an alias for
boarding and is now unbound; it existed only because `Space` could not be trusted to board.

Movement steers a **heading plus a speed scalar**, not a velocity vector. Lerping a
vector's components makes its magnitude dip whenever direction changes, so a hard turn at
a sprint passes through near-zero speed — the character stalls mid-stride and the animator
flickers across its walk/run thresholds. Steering a heading keeps speed flat through the
turn, so a sprint curves instead of stopping. Below 0.6 m/s the heading snaps rather than
turns: arcing out of a standstill reads as indecision.

**There is no walk-backwards.** Pressing `S` turns the character around and swings the
camera rather than reversing. This is a deliberate simplification: it removes a clip, and
turn-to-face already handles every other direction, so backwards is the only case that
would need special handling.

**While chat is open, movement keys go to the text field only.** The classic bug is `W`
typing a letter _and_ stepping the character into traffic.

**Buildings are solid.** Walk into a wall and you slide along it; the
push is horizontal and it happens before the ground under your feet is sampled. That order
is the whole fix: the ground query counts a rooftop — walk onto a roof and you are standing
on it — so a step into a footprint used to find the roof twenty metres up and snap you onto
it, which read as an invisible barrier at the edge of a building you were somehow standing
on top of. A blocker is ignored once your feet are at or above its roof, so flying over the
city is unobstructed and a landing sticks. People and traffic are solid too. Trash is
passable. San Francisco's street furniture and trees are solid while they stand (_Streets that
break_ below).

**The wall you hit is the wall you see.** Mission streets run about 4.5° off the axes, so a
bounding box stood up to two metres off some fronts and inside others. Baked buildings carry the
outline of what is drawn (`world/footprint.ts`) and `world/blockers.ts` pushes against that; a
placed building has no outline and keeps its box.

**The Mission starts, and starts again after a death, at `MISSION_START`** in `world/spawn.ts`: a
measured spot on open pavement. The relay's own respawn point is inside a building, so
`streetSpot` moves it to the same pavement.

---

## Health

- **100 HP**, drawn as the HUD bar top-left, backed by `runtime.health`.
- Damage plays `ribHit`. Reaching 0 plays `death`.
- **Offline, jump respawns you** at the spawn point with full health, 1.5 s after dying. Online
  the server sequences it.
- **Four damage sources.** Somebody you hit, hitting back — see Fist fights. Being run over: the car, above 4 m/s, overlapping a 1.9 × 4.4 m
  box, costs 18 HP with a 1.2 s cooldown so one pass is one hit rather than one hit per
  frame. Being drunk, which drains continuously — see below. And, connected, another
  player's punch — see PvP under Combat.
- **Continuous damage does not play `ribHit`.** A per-frame reaction restarts the clip every
  frame and freezes the character in its first pose. `applyDamage(amount, reaction)` takes
  the flag explicitly for that reason; only discrete hits pass `true`.
- Health exists so that the food loop has stakes, being drunk has a real cost, and a fight can be
  lost.

## Combat

One button, no blocking, no weapons. Adding either is a separate decision and not a natural
extension.

| Input         | Clip         |
| ------------- | ------------ |
| `Q` tapped    | `punch`      |
| `Q` held      | `punchCombo` |
| Taking damage | `ribHit`     |
| 0 HP          | `death`      |

`Q` is resolved by `createCombat` in `character/combat.ts`, which is pure timing — no scene,
no animator, no controller — and is where the rules below are tested. The runtime feeds it
the press edge, the held state and the two clip lengths, and acts on what it returns.

**PvP, connected.** The same punch aimed at people: on each contact frame, visible remote
players and trash carts compete under one reach-and-arc rule (`gameplay/melee.ts` — 1.9 m,
±69°), nearest wins, one swing hits one thing. A player hit is a _claim_ on the event
channel; the relay bounds-checks it (≤ 6 m between the two last snapshots, ≥ 0.9 s between
an attacker's accepted hits, both parties alive, neither creative) and answers with facts:
`damage` at **10 HP per punch** — ten jabs to kill a still target, against the car's 18 —
`death`, and, 5 s later, `respawn` at a per-player slot on a 5 m ring around the spawn,
with a 3 s grace window the validator enforces. Health is **server-tracked** (the client
reports self-damage the server cannot see — drain, car — and reconciles to the server's
number); death locks input and the death prompt promises the respawn; dying keeps your
inventory. Creative neither takes nor deals PvP damage — the `damage(): ignored` row, both
ways — and a punch refused for that reason is the one rejection the attacker is told about
("They're in creative", once). Remote health bars are DOM under the name tags, shown only
while hurt or within 5 s of combat; kills print one chat line, "A knocked out B".
A tag shows only to whoever is in the same space: nobody reads one through the pavement above a station
(`net/name-tags.ts`).

**A swing turns the body to what it can reach.** The nearest bin, city can, locked bike or player
in reach is faced as the swing starts: in any direction standing still, within 90° while moving.
On a stick, small turns move the character, so facing something exactly was a fight of its own.
What is in front wins over something slightly nearer behind (`headingToTarget`).

**A swing cannot be interrupted.** Not by another press, not by a held key, not by anything
short of jumping. This is the rule the other two exist to serve: you cannot punch out of a
punch, any more than you can in GTA. Mashing `Q` used to restart the clip from frame one,
which is a character who winds up over and over and never actually hits anybody.

**Presses queue.** A press arriving mid-swing is buffered and spends itself the instant that
swing ends, so tapping repeatedly chains jab into jab with no gap — the player never has to
time a press against an animation whose end they cannot see. The buffer is **one deep**: it
remembers that you asked, not how many times, so a panicked mash cannot bank ten seconds of
punching.

**And presses expire**, after `PRESS_MEMORY_S` — 0.45 s, a little under half a jab. A buffer
with no expiry is not an input buffer, it is a queue of debts: double-tap `Q`, roll into the
two-second combo, and the character throws a _third_ swing on his own at the end of it, from a
press the player made two seconds ago and had long since forgotten. That is the one thing in
the fighting that reads as the game acting by itself. 0.45 s is short enough to kill it and
long enough that anyone mashing above roughly two presses a second always has a live press
waiting at the boundary — mashing is recent by definition, so the chaining above is untouched.

**Holding continues into the combo**, and this is read _only at a swing boundary_. A tap can
therefore never be mistaken for a hold no matter where the frame lands, and the first press
always throws a plain jab with zero latency. Hold through the end of that jab and it rolls
into `punchCombo`, and keeps rolling for as long as `Q` is down. Release and the next swing
is a jab again.

| At the end of a swing | Next         |
| --------------------- | ------------ |
| `Q` held              | `punchCombo` |
| `Q` pressed meanwhile | `punch`      |
| neither               | nothing      |

`punchCombo` is a sequence of punches in one clip, so it lands **one hit per jab-length**
rather than one hit total — otherwise holding would be strictly weaker than tapping, two
seconds of animation for a single point of damage. The interval is the jab's own measured
duration from `animator.durations`, not a number on a wall clock, so re-exporting `punch` at
a different length cannot silently invalidate it. A character exported without `punchCombo`
(the female pack) falls back to the jab, so holding still throws punches.

Taking off **cancels** the swing and the queue. The jump clip has taken the body over by
then, so there is no swing left on screen to protect, and holding the state would leave the
character unable to punch through the remainder of something the player can no longer see.

### Commitment

A punch **commits the character**, in the GTA sense: you throw it where you are standing and
facing, and you cannot jog out of it. `controller.commit(durationS, faceLockS)` is the whole
mechanism, and the runtime calls it with the duration of the clip that is actually playing —
the combo is twice the jab, so committing for the jab's length would set the character free
halfway through his own combo.

| While committed          | Effect                             |
| ------------------------ | ---------------------------------- |
| Top speed                | **1.1 m/s**, against a 4.2 m/s run |
| Sprint                   | Unavailable                        |
| First **0.2 s** (facing) | Heading **pinned outright**        |
| After that (facing)      | Steers at 2.8 rad/s instead of 9   |
| Jump                     | **Still allowed**, deliberately    |

Three things this is not, each of which was the tempting wrong answer:

- **It is not a slowed animation.** The cap is on the character's actual XZ travel; the clip
  runs at its authored rate throughout. Slowing the clip to sell the weight would just look
  broken, and the problem was never that the punch looked fast — it was that the body kept
  moving.
- **It is not a replacement for `speedScale`.** The cap composes as `min(free, 1.1)`, so a
  drunk brawler keeps the slower of the two rather than being _sped up_ by throwing a punch.
- **It is not a freeze.** After the 0.2 s lock the character can still turn, just slowly:
  enough to track someone backing away, not enough to pirouette through a swing. And jumping
  is left open on purpose — it is the escape a player reaches for, and removing it reads as
  the controls having stopped responding rather than as weight.

The 0.2 s lock is sized against the wind-up. Contact is around 40% of a 1.03 s jab, so the
fist is already committed to a direction before it lands; letting WASD swing the whole body
during that window is what made punches read as flailing rather than as aimed.

Two details that only show up in the code. Re-committing **extends** rather than replaces, so
a combo stays committed throughout instead of unlocking between its punches. And the
snap-to-heading shortcut used at low speed is suppressed while committed — a commitment holds
the character below the snap threshold, so leaving it in would hand back an instant 180.

### Guard stance

Standing still shortly after a punch plays `fightingIdle` rather than `idle`, via
`animator.setFighting()`. It mirrors `setDrunk` exactly: a flag that re-resolves the gait
table, not a clip anyone plays directly.

- **The idle slot only.** No fighting _walk_ exists in either pack, and playing a static
  guard pose while the character moves would slide it across the ground. Walking out of a
  fight looks like walking.
- **3 seconds past the last punch.** A punch is an event; being in a fight is a state, and
  the state is the longer of the two. Without the tail the character drops his hands the
  instant the clip ends and has to put them back up for the next punch.
- **Applied after the drunk branch**, so a drunk brawler still puts his fists up.
- **Degrades**, like everything else: the female pack has no `fightingIdle`, so it falls back
  to `idle` instead of freezing.

### Fist fights

People on the street fight back, in the Mission and in Online Mode. The rules are `people/fight.ts`,
`street-life.ts` decides what else is going on, and `body.ts` draws it from `doing` and `bout`.

| Rule                 | Value                                                               |
| -------------------- | ------------------------------------------------------------------- |
| Punches to knock out | 3, 4 or 5, fixed per person                                         |
| Comes after you      | After the first or second punch. About a quarter run away instead   |
| Their swing          | 0.5 s drawn back, lands at 0.6 s. A step back and it misses         |
| Their punch          | 6–9 HP                                                              |
| Attackers            | Three at most, one swing at a time. The others wait 2.2 m away      |
| Friends              | Who they were talking to often joins in, somebody near sometimes    |
| Speed                | 4.3–4.8 m/s, a fifth less after 7 s. You run at 4.2 and sprint 6.4  |
| Give up              | 34 m away, 16 s without getting near, or 40 s without a blow landed |
| Give up at once      | You drive, fly, go indoors or die                                   |
| Knocked out          | On the floor for 9–13 s under a ring of stars, then off, and wary   |

- **Your blow lands 0.3 s after the button**, when the fist gets there. A hit early in their wind-up
  stops the swing; a late one does not, so hammering the button wins against one and costs some health.
- **Round corners** they follow the way you went (a trail of points), not a straight line through the
  building. They do not climb onto roofs.
- **Whoever is needed is protected** (`isProtected`): people a story step or a shop has placed,
  shopkeepers, and everybody in a room. They flinch and complain, and stay where they are.
- While you are in a conversation, attackers stand off.
- Hitting somebody with a car counts, once you get out near them. `ejectDriver` in
  `people/presence.ts` puts a driver on the street with the same grievance, and `provoke` gives one to
  anybody already there.

## Trash bags and food

The first thing to do in the city that is not driving, and it works before any economy exists.
Built, in `gameplay/trash.ts`, with the drawing in `trash-visuals.ts`, the shapes in
`trash-geometry.ts` and the choice of spot in `trash-site.ts`.

- **14 wheeled carts** in a ring 8–34 m around the player: black landfill, blue recycling and
  green compost, some with a tied bag beside them. They stand on the pavement, and never on
  the road, on a roof or in a yard. Where the surface is unknown, as in San
  Francisco, they stand at the foot of a wall you can walk to. None is put within 2.8 m of a story door or of
  where the story stands somebody (`STORY_POSTS`), nor in the way to a door that opens (`world/doorways.ts`).
- **Everything is built in code** with vertex colours, in two batches: two draw calls and two
  materials for the whole field.
- **2–4 hits** to break, randomised per cart so it does not feel like a metronome. A struck cart
  rocks away from the fist, its lid flaps and the dents add up. The last hit throws the lid and
  some scraps, and the empty cart lies there for 14 s before it fades.
- The hit test is a **reach plus an arc**: 1.9 m, within roughly ±69° of the facing.
- **One swing hits at most one cart** — the nearest qualifying one.
- Breaking one drops a pickup: **60% food, 40% drink**, a burrito or a can over a coloured ring.
  It is collected by walking within 1.4 m — and only if there is a free slot, since collecting
  removes it from the world.
- **Carts come back.** Offline, 45 s after bursting, at least 18 m away and never in the half of
  the street the camera is looking at. Carts left more than 120 m behind move up to the player. In a shared room the server
  decides both.
- `TrashField.onImpact` reports every hit, burst and landing with its direction, which is what
  sound and vibration are driven by.

## Inventory

- **Twenty-two slots, of which the first seven are the quick bar.** Still no weight and no
  stacking — those are design constraints, not unfinished work. `gameplay/inventory.ts`, pure
  data with no Three.js in it.
- `1`–`7` selects a **quick slot**, `E` consumes what is in it, `Tab` opens the screen. On a
  controller L1 / R1 step through the slots, Square consumes and Circle opens the screen.
- **The phone is the last tile of the bar and not a slot.** It stands a little apart, wherever there
  is a phone, with its key on it and a red dot while something on it is unread. `8`, `P`, a click with
  a free pointer, or Create held opens it. L1 / R1 stop at it as well, and on foot Square opens it
  then; at a wheel Square does nothing, so the tile goes on showing Create.
  Nothing can be put in its place and it cannot be dropped, eaten or crafted with, because the bag
  does not know it exists: `gameplay/quick-bar.ts` is where the two meet. While it is in hand no slot
  is, so Square never eats what is not lit.
- **`select` is bounded by the quick bar, not by the slot count, and that is the invariant
  the HUD rests on.** The strip along the bottom draws exactly the seven slots `E` can reach,
  so there is no state in which the player consumes something they were never shown. Storage
  is reached by opening the screen and moving an item down into the bar — dragged, clicked, or
  picked up and put down with `Enter`.
- It grew because the catalogue grew. Five was enough when everything carried was food or drink;
  buildings are carried the same way and are chosen from, not eaten. The quick bar went from five to
  seven at its end, and the bag with it, so `1`–`5` are what they were, the laptop is still on `5`
  and there are still fifteen slots of storage. The bag is not saved: each visit starts a new one.
- A full inventory **refuses** a pickup rather than dropping the oldest item. Silently
  discarding something the player walked over is worse than not picking it up.

## The inventory screen

`Tab`, in **every** mode — on foot, driving, creative, survival, builder mode. It is a piece of
UI rather than a gameplay verb, so nothing about the world decides whether it opens. The one
things it does not do are fire while chat has the keyboard, which is the ordinary capture path, and
open over the map, where `Tab` is the next filter. The browser's own use of the key is stopped only
while nothing on the page has the focus.

- **Click and drag, or the keyboard — the same one rule.** Clicking a slot takes what is in it
  onto the cursor; clicking another puts it down, exchanging if that one is occupied. Dragging
  is those two halves without letting go in between: a press picks up, a release over a
  _different_ cell puts down, a release over the same one leaves the item on the cursor.
  `Enter` is a click on whichever cell the keyboard cursor is on, arrows move it, `Q` crosses
  to the crafting grid, `1`–`7` choose the quick slot the HUD highlights, `Tab` or `Escape`
  closes.
- **The mouse costs pointer lock, and that is the trade.** The follow camera holds the lock,
  and a locked pointer has no position to click a slot with — so opening the screen releases
  it, exactly as chat does. Closing asks for it back and swallows a refusal: a browser will
  decline a lock with no user gesture behind it, or one released moments ago, and the fallback
  is the click on the world the camera already answers. The panel swallows every click inside
  it, so clicking a slot can never re-lock the camera underneath.
- **The hand is state, and it is emptied on close.** An item on the cursor is out of its slot
  and in nothing else. Closing the screen puts it back in the bag along with the crafting grid,
  so there is no way to leave the panel holding something invisible.
- **Storage on top, the quick bar underneath, past a gap.** Fifteen slots in three rows of
  five, then the seven the number keys reach, centred under them — the same order the HUD strip draws them in
  along the bottom of the screen. The slots themselves are numbered the other way round
  (`0`–`6` _are_ the quick bar), and `slotForVisual` is where the two orders are reconciled.
  The heading counts what is carried, so "how much can I hold" is answered in words as well
  as in boxes.
- **Grey panel, bevelled boxes, no full-screen dim.** The panel used to be a dark translucent
  sheet with slots outlined at 6% white, and against a bright street it read as one black
  rectangle with nothing in it. Two-tone insets — light top-left, dark bottom-right raised;
  reversed sunken — survive being drawn at 40 px in a way a hairline ring does not. The dim
  went because it cannot exist without covering the portrait: see below.
- **The character turns above the slots, live.** Not a portrait, not a render-to-texture: a
  second render of _one object_ into a scissored rectangle of the same canvas, in a private
  two-light scene, only while the screen is open — `render/preview-pass.ts`. The rig is
  reparented in and back out inside the call rather than cloned, so it is the body the player
  is actually wearing, in the pose it is actually in, including drunk and including seated.
  The light casts no shadow, so the one-realtime-shadow-caster budget is untouched.
- **Nothing in the panel paints across the portrait, and that is a rule rather than a
  detail.** The character is drawn by the canvas _underneath_ the overlay, so the portrait cell
  is only a hole if every ancestor between it and the canvas is transparent. It was not: the
  cell was `background: transparent` inside a panel at `rgba(18,21,27,0.92)` inside a root at
  `rgba(8,10,14,0.55)`, and those two veils let **3.6%** of the render through onto a
  near-black base. The character was rendering perfectly and arriving as an almost-black
  rectangle. The background now belongs to the _blocks_ — crafting, bag, hint — which sit
  beside and below the window, never behind it. The full-screen dim is the price, and the
  reason there is not one.
- **The character keeps still while it is open.** The frame loop feeds `STILL_INTENT` for the
  same reason builder mode does: `W` held when the screen opened must not leave the character
  walking into traffic behind the panel.

### Crafting

A 2×2 grid beside the portrait, an arrow, and an output cell. `gameplay/crafting.ts` — pure
data, so every rule below is a Node assertion rather than a thing you have to play to check.

| Recipe        | Makes        |
| ------------- | ------------ |
| Four `drink`s | One building |

- **It exists to close a loop, not because inventories have crafting.** In survival a
  `building` has exactly two sources: the `/building` command and the refund for removing one
  you placed. So a survival player who wants to build has to type a chat command, which is not
  a game loop — it is a cheat code with better manners. Trash is everywhere and punching it
  drops food and drink. Four empties into a building makes the loop close: punch bags, collect
  cans, build something with them.
- **Drink rather than food**, because food is what keeps you alive. A recipe that ate it would
  make the health economy pay for the building economy.
- **Shapeless, deliberately.** Position is a real mechanic when there are dozens of recipes and
  the arrangement is the puzzle. There are three item kinds. A recipe is a multiset: what is in
  the grid, in any order, in any cells — and it must be _exactly_ that, so three drinks make
  nothing and three drinks plus a sandwich make nothing.
- Drag items into the grid, or `Q` across and use `Enter` — a craft cell is a cell like any
  other. The **output** is the one exception: it yields to an empty cursor only, and taking it
  spends the whole grid. A decision, not an automatic thing, because a grid that emptied itself
  the moment a recipe matched would craft what you were halfway through arranging — and
  exchanging _into_ the output would need somewhere to put what came off the cursor, which
  there is not.
- **The grid is not the bag.** An item on it is out of the bag: it does not count against
  capacity, `E` cannot consume it, and the HUD never draws it. `Inventory.exchange` is the one
  call that crosses the boundary, and it hands back what it refuses so a bad index loses
  nothing. Closing the screen empties the grid back into the bag, so there is no way to leave
  four drinks stranded in a panel.

## Building

**Creative places for free; survival spends a `building` item.** That is the whole difference
between the two modes here, and it is deliberately the same difference Minecraft draws with
the same word — a creative player arranging a street should never be counting boxes, and a
survival player has to find one first, which is what makes the slot in their bag mean
something. `/building` drops one in front of you.

- **A catalogue of six stylised shapes** — shed, house, store, block, tower, spire — not
  arbitrary models. `content/models/` ships empty, and the editor's drop-folder objects are
  dev-only and walk-through, so this is its own system: `world/placed-buildings.ts`.
- `B` places the selected kind in front of the camera, facing you, and turns you to look at it, on
  the ground that is actually there. `[` and `]` step through the catalogue. `R` turns the nearest one, `-` and `=` resize
  it between 0.4× and 4×, `X` removes it — refunding the item in survival (with a full bag it stays up), and not in creative,
  where a bag slowly filling with deleted buildings would be a bug.
- **Survival refuses a spot that another placed building stands in.** Walls may touch. Creative does not.
- **Adjustments aim at the nearest building within 40 m, not at a selection.** There is no
  cursor in this game, and adding one would mean a raycast, a highlight and a mode. Walking up
  to the thing you want to change is the interaction bags, cars and pickups already use.
- **The shed and the house are small San Francisco houses** — bay window, steps, cornice, painted
  trim, windows that light after dark — in five paint schemes picked from where they stand, so
  nothing new is saved or sent. The larger kinds get windows and shopfronts from the city shader.
  Shapes are in `world/house-geometry.ts` and stay inside the footprint that blocks you.
- **One `BatchedMesh` on the existing `buildings` material**, capped at 128. A street the
  player has filled in costs **one draw call and no new material**, against budgets of 150 and 20. 128 individually-meshed boxes would have spent most of the frame's draw calls on them.
- **They are solid, in both worlds.** Each placed building contributes a rotated-footprint AABB
  to the same blocker caches the baked city feeds — including inside `/sf`, where the
  heightfield is otherwise the only thing that stops you and has never heard of them. The
  caches refresh on distance travelled, on resident tile count, and now on a revision counter,
  because a building dropped at a stationary player's feet has to become solid on that frame
  and distance cannot see it.
- **They are not deltas.** Nothing here is persisted or shared yet; this is placement in a
  running session. Writing them into the delta stream is an interface change to
  `packages/shared` and would need the schema bump and the review that go with it.

## Consuming

**Eating and drinking are the same action for now.** One `consume` verb, on `E`. Food restores
28 HP; a drink restores 10 and adds 0.34 to drunkenness. A `building` in the selected slot is
not consumed and not lost — `E` simply does nothing with it.

**It is `E` because `E` is "interact with the thing in front of me"**, and the inventory screen,
which had that key for a while, is on `Tab`. `E` carries boarding as well, resolved by reach rather than by a second key.
Consuming is far the more frequent of the two: the loop is punch trash, eat what falls out,
and boarding a car happens once a minute at most, so the car only takes the key when it is
close enough that "get in" is obviously what you meant.

**Neither pack ships an eat or a drink clip**, so consuming is currently instant: the health
bar moves, a sound plays, and the body does not. Mixamo's "Drinking" is the missing asset,
and it is the one gap in this loop that art rather than code would close.

The loop: low health → find trash → punch it → eat → keep going.

## Drunk state

Drinking makes you drunk, and being drunk is **bad for you** — that is the point, not a
punishment bolted on afterwards.

- Drunkenness runs 0–1 and a drink adds 0.34. More drinks make it **stronger, never longer**: it
  falls to zero 20 to 30 seconds after the last one, drawn anew for each drink. Coffee halves both.
  The rules are in `gameplay/drunk.ts`.
- It drains **1.4 HP/s at full**, scaled by the level: about 6 HP for one drink and 18 for three.
- The drunk clip set replaces the whole locomotion triple — idle, walk, run — for exactly as long as
  the level is above zero. The walk, the camera, the car and what people say all end together.
- The character is **slowed to 0.23× as well**, not just re-clipped. The drunk walk is
  authored at 0.63 m/s and the drunk run at 1.31, against a sober free speed of 4.2; playing
  those clips over sober speeds is a moonwalk. 0.23 puts an unsprinting drunk at 0.97 m/s and
  a sprinting one at 1.47, so each clip plays somewhere the animator can reach without pinning
  at its 1.9× rate ceiling and sliding its feet. The slowdown doubles as the mechanical cost,
  and it is the reason the car is worth walking to.
- **0.23 is the top of a band, not a taste call.** The scale has to stay under 0.25 or the
  unsprinting drunk crosses `START_DRUNK_RUNNING_MPS` at 1.05 m/s and simply walks in the run
  clip — the stagger, which is the whole read, would only ever appear standing still. It has
  to stay over 0.164 or the sprint never reaches that crossover and `drunkRunForward` is
  unreachable again. 0.23 is as fast as a drunk gets while both clips still play: 28% quicker
  than the 0.18 it replaces, which was slow enough to read as the game having hung.
- **The gait crossover is its own pair while drunk** — 1.05 m/s entering, 0.85 leaving,
  against the sober 3.1/2.5. A drunk character never reaches 3.1, so under the sober
  threshold `drunkRunForward` was simply unreachable: every drunk step, sprinting included,
  played the 0.63 m/s shuffle. The thresholds are written out rather than derived from the
  authored speeds, because deriving them would move the sober crossover too, and the sober
  one is tuned.
- **The drunk set loads lazily**, on the first drink, from `/models/clips-drunk.glb`. Most
  sessions never touch it, so it must not cost anything against the 5 s
  time-to-first-drive budget. Between the sip and the response the gait stays sober rather
  than falling into a missing clip, and a failed fetch degrades to sober with a warning.

### The dizzy camera

`camera/dizzy.ts` returns a roll and an FOV offset for a given time and drunkenness, and
`follow-camera.ts` applies them. It is a sum of sines at incommensurable rates — 0.75 and
1.97 Hz on the roll, 0.63 on the lens — so the wobble never repeats inside a minute and never
reads as a loop. Peaks are ~7.5° of roll and 3° of FOV at full, on a square-root ramp so that
one drink — 0.34 — already carries most of the effect rather than a third of it.

Five things about it are deliberate, and three of them are corrections:

- **Running while drunk makes it worse, by amplitude and only by amplitude.** `dizzySway` takes
  a third argument, `0`–`1` exertion, and multiplies roll by 1.75 and FOV by 2 at the top of it.
  Speeding the sway up instead is the obvious version and it cannot be done: the sway is a
  function of absolute time so that it never restarts, so changing a frequency changes the phase
  and the horizon jumps on the frame `Shift` goes down. The runtime damps the exertion input
  towards the sprint flag over ~0.25 s rather than passing the boolean, so easing into a run
  eases into the sway. Sober is still exactly `NO_SWAY` at any exertion — running does not make
  you drunk.

- **It tips the horizon. It does not re-aim.** There were yaw and pitch drift terms and they
  were simply the wrong idea: drifting where the camera points fights the mouse for the shot,
  so what the player reads is not "I am drunk", it is "the camera is broken". Roll costs them
  nothing — a tipped horizon still shows exactly what a level one would — which is why it can
  carry the whole effect on its own, at a smaller number than it needed when it was sharing
  the screen with two other terms.
- **The roll is composed onto `lookAt`, not assigned over it.** `camera.rotation.z = roll` is
  the obvious way to write this and it is a bug. `lookAt` writes the whole rotation, and in
  Three's default `XYZ` Euler order the `z` component of a yaw-then-pitch orientation is _part
  of the aim_, not roll. Assigning over it tilted the camera by an amount that depended on
  where the player was looking — and clamping it to zero tilted it while stone cold sober.
  `camera.rotateZ` multiplies a roll about the view axis onto that quaternion instead, which
  is what the assignment was pretending to be. Nothing accumulates: `lookAt` has just rebuilt
  the rotation from scratch.
- **It is gated on the drunk flag, not on the raw level.** The gait is handed back at 0.20 but
  the number takes another forty seconds to reach zero, and a player who is visibly sober
  watching a horizon that still is not reads it as a fault rather than as a hangover. The
  camera goes level on the same frame the drunk walk ends.
- **It is released on `setEnabled(false)`.** The `PerspectiveCamera` is shared with the
  builder's overhead camera, so the FOV is handed back as it was found. The roll needs no
  undoing — the overhead camera calls `lookAt` too, which rebuilds the rotation on its first
  frame.

### Drunk driving

Getting into a car does not sober you up. `drunkTuning` in `vehicle-math.ts` returns a
`VehicleTuning` interpolated toward drunk numbers by the current level, and the runtime swaps
it onto the car whenever drunkenness has moved more than 1% — the tuning is read fresh every
step and held across none, so swapping it mid-corner is safe.

The car gets **more** lock (1.45×), turns into it faster (1.3×) and lets go of it more slowly
(0.62×): heavy, over-eager, sloppy about coming back to centre.

**The grip ceiling goes up, not down, and the instinct that it should go down is wrong.**
`maxLateralAccelMps2` is 13, and at 18 m/s the bicycle model asks for about 43 — so every
corner above walking pace is _entirely_ grip-limited, and the steer angle sets nothing at all.
Lowering the ceiling therefore does not make the car loose; it makes every turn strictly
wider, which is the opposite of "easier to curve" and feels like a flat tyre rather than like
a driver who has had three. Raising it 1.4× takes roughly a quarter off the turn radius, which
is the swervy, over-responsive car the state is supposed to hand you.

**The car also gets slightly quicker — 1.12× engine force and 1.12× top speed — and nothing
takes that back.** Brakes, drag and mass are left exactly alone. This is not realism; it is
the shape of the cost. A drunk character walks at 0.76 m/s, which is already the entire price
of drinking, and making the car slow as well would leave a drunk player with no way to move
at all for half a minute. Being drunk should change _how_ you get somewhere, not
whether you can, so the car is the fast, sloppy, dangerous way out of a slow state rather
than a second helping of the same punishment.

## How the screens look

Words cost the player more than pictures do, so a screen has as few of them as it can: a picture, a
number or a bar says it, and the sentence it replaces is kept as an `aria-label` or as text that only a
screen reader hears. Nothing is taken away from whoever is listening.

- **Paper and ink** (`ui/paper.ts`). Menus, cards, the phone, the map and the dialogue box are one
  material: a Muni transfer on off-white stock, dark ink, a thin printed frame, bridge red for what is next
  and park green for what is paid. `PAPER` and `PAPER_SHADE` there are
  the one place to make every ground warmer, cooler or darker.
- **One set of drawings** (`ui/icons.ts`). Inline SVG on a 24-unit grid with one stroke width. No font,
  no library, no emoji, no logos.
- **Keys are drawn** (`ui/key-picture.ts`), and a pad's four symbols have their own colors.
- **Everything opens, plays and closes with a finger.** Shops, the phone, the laptop and every small game
  have a cross of 44 px in the corner instead of `Esc`, scroll inside themselves, and never name a key on
  a phone. The in-game phone is as wide as the glass upright and lies on its side in landscape.

## HUD

`hud/hud.ts`, a DOM overlay — deliberately **separate from the F3 debug overlay**, which is
a developer tool with a different owner and lifetime. It draws the health bar, the drunk
meter (hidden at zero), the quick-bar strip with the phone at its end — the quick bar only,
never the whole bag; see _Inventory_ — and a one-line context prompt that is almost always empty.
While the police are after you there are also four stars in the top right: see _Being wanted_.

**On a phone the HUD stands in the middle and along the top**, because both lower corners belong to the
thumbs: health top left, the street sign beside the buttons, the item bar between stick and jump, and in
portrait the item bar along the bottom with empty slots left out. The introduction shows the button's own
picture, and no step of it waits for a key. All of it is `html[data-touch]` in the style of each part, so a
mouse sees nothing of it.

**The street you are on is a street sign** in the bottom right corner (`names/corner-post.ts`): the street on
the large plate, the next one that crosses it on the small one, turned the other way. A plate flips with a
tick when you have turned into another street, never for one you only cross (`names/street-sense.ts`). In a
park it is green with the park's name, on a freeway the number in its shield. It goes down indoors, high in the
air, and while the phone, a panel or a conversation is up. The same plates stand on the corners around you; a car knocks
them over.

**The prompt line used to be a control legend and is not one any more.** It cycled through
how to punch a bag, how to eat, how to fly and how to board a car — each true, each taught in
the first thirty seconds, and each still on screen an hour later. That is the failure mode of
a permanent hint: it stops being read and stays being in the way. `/help` is the discovery
surface now, because a player who wants the list can ask for it and a player who does not is
not shown it sixty times a second.

The line is one string in a small markup (`hud/prompt-text.ts`): keys, pictures and a gauge between
words. It is read again only when the string changes, so a line that stays costs nothing, and a screen
reader gets the same line in words.

Three things nobody would guess are shown at the moment they are of use, as a key and a picture of what
it does, **twice each and then never again** (`hud/control-hints.ts`, counted in `upstart.hints`):
how to fly, how to come down and go fast, and the view behind. One that has to be held says "Hold".

Apart from those, six lines survive. Three are state rather than instruction — the answer to "why can I not do
anything right now", which is the one question the HUD can answer better than the player can:

- **You died.** The frame loop is still running and nothing responds; without this it reads
  as a hang.
- **`Enter` Send, `Esc` Close.** The keys are captured while chat is open, so there
  is no way out the player can guess: `T` opened it and `T` cannot close it, because it is a
  letter they are trying to type.
- **Click or drag to move items · `Enter` picks up and puts down · `Q` to crafting · `Tab`
  closes** — replaced, while something is on the cursor, by what that something is. The same
  case as chat: the screen suppresses the character, and the keys it wants are not the keys the
  game uses.

The other three are instructions, and each earns it by being scoped to the moment it applies.
**The building line** (`B` Place Shed, `[` `]` Change, `R` Turn, `−` `=` Size, `X` Remove) is
seven bindings that nothing else could teach, and it is shown only to a player who is already
in creative or already holding a building. **`E` and "Get in"** appears only inside boarding reach
of a car, which is also exactly the state in which `E` stops meaning "eat" — so the line that
teaches the binding is the same line that warns the key has changed hands. **The driving line**
carries the boost meter as a bar, because a spendable resource with no gauge, no
gear and no engine note is otherwise invisible — and a meter the player cannot see is one they
will empty on a straight they did not care about and then find missing on one they did. All three disappear when they stop applying, which is
the property the old permanent legend lacked.

**No drag ever selects text.** A right-drag to look, a box select over the city, dragging an
item across the inventory — every one of them used to paint the HUD and the editor's panels
in browser blue, because a drag that starts on a selectable element selects every selectable
element the pointer crosses. A selection is anchored at the _origin_ of the gesture, so
refusing it at the three places a drag can start is enough: the canvas, the inventory screen's
root, and the builder dock. The chat field and the editor's text inputs opt back in — the one
place a selection is the point is a field you are typing in. `-webkit-user-select` is written
alongside the unprefixed property because Safari only unprefixed it recently, and
"browser-first" means the browsers people actually have.

## The map

`M` opens a top-down view of the world you are in, with you on it. It works in both worlds —
the default spawn and San Francisco — and in builder mode, because it is a thing you look at
rather than a thing the character does. A captured keyboard still suppresses it, so the `m` in
a chat message does not open a map over what you are typing.

**It is a 2D canvas, not a second camera.** Rendering the scene again from above would double the
frame's draw calls to show something flat. The heightfield the character walks on _is_ a bitmap of
heights, the model says what is a road, and the tiled city's blockers are already rectangles, so the
map is drawn from what collision reads and cannot disagree with the world about where a building is.

**North-up, always.** `+z` is South in the ENU frame and screen-down is South, so there is no flip
anywhere. The player is an arrow at their heading; a car, when you are not in it, is a rectangle at its
own. In story mode an amber dot in a ring is where the story wants you, kept on the edge of the picture
when the place is off it. The way to where you are going is a teal line along the streets.

**The mouse is yours while it is open**, and goes back to the camera when it closes. Nothing done on
the map reaches the game behind it, though you can still walk with `W A S D` or the left stick. The
camera is held (`FollowCamera.setHeld`), whoever asks it to turn: letting go of the pointer is not
enough, because a browser may grant a pointer lock after the map has asked for it back. A pointer
resting near an edge moves the map that way, the nearer the faster, and not over a button or a card.

|             | Mouse or trackpad                    | Keyboard      | Controller        |
| ----------- | ------------------------------------ | ------------- | ----------------- |
| Move        | Drag                                 | Arrows        | Right stick       |
| Zoom        | Wheel, pinch, the two buttons        | `+` `-`       | R2, L2            |
| Back to you | The arrow button                     | `Home`        | D-pad down        |
| Filters     | Press one, or several                | `1`, `2` …    | L1, R1            |
| Search      | The magnifier                        | `/`, `F`      | Triangle          |
| Next place  | Point at a sign for its name         | `N`           | D-pad up          |
| Waypoint    | Press the place, then the flag       | `Enter`       | Cross             |
| Go here     | Press it, then **Go here**. Or twice | `G`           | Square            |
| Close       | The cross, or a press beside the map | `M`, `Escape` | Circle, or Create |

With keys or a pad, the place in the ring in the middle is the one that is meant. While driving the
triggers stay pedals; D-pad left and right zoom.

**Filters** (`ui/map-filter.ts`) are Companies, Cafes, Restaurants, Shops, Parks, Sights and Home, with how
many there are of each. A kind the world has none of is not shown. None pressed is everything. Companies opens
a second row with nine types of them, labs among them, which `career/company-types.ts` sorts every `industry` in the
company list into; a new one fails its test until it has a type. What was chosen is kept in
`upstart.map`. If none of it is in view, the map goes out as far as the nearest. Signs that would
overlap become one with a number, parks and sights only when most of the city is in view, and pressing
one goes closer. The companies of one building share one sign and its card lists them.

**The map goes on past the game** to Marin, the East Bay and the airport. The first look is as
near as it was; zooming out shows the rest. All of the city can be walked, out to the ocean and south to Glen Park, Portola and Stern Grove. Where one cannot go is paler, under drawn fog, and its names
are few. A press there puts the flag on the nearest place that can be reached. The phone's map has the same
land.

**Streets carry their names** (`names/map-names.ts`), along the street, the widest first and more of them the
closer one is, never over a sign or another name. Highways have their shields. The street you are on is
marked and its name stands on a plate. The phone's map does the same.

**BART** is a blue line from the airport under Mission and Market Street and the bay to Berkeley, with a round stop at
each station. The ones in the city and at SFO take a waypoint like any place, and can be ridden to: see _BART_.
Those over the bay carry a small clock, and pressing one shows a train and **Coming soon**.

**Parks and sights** are `world/sf-sights.ts`: the parks with their outlines, from OpenStreetMap and
tested against it, 9 landmarks, and somewhere to stand in front of each. Those outside the model, from Golden
Gate Park to Warm Water Cove, are in `outer/parks.ts`, the Golden Gate Bridge is in `outer/areas/bridge.ts`,
and the places in Golden Gate Park are in `park/park-plan.ts`.
Only what is built is there. City Hall and the places that can be walked into have a drawing of their own (`sign` in the entry);
the other landmarks share the tower. They stay under every other filter as well, small and pale, and
give way to any sign they would touch.

**Search** (`ui/map-search.ts` over `world/place-search.ts`) finds companies, cafés, shops, parks,
sights, friends, saved places and addresses, with the best on top and a letter or two wrong. Before
anything is typed it offers what was found last and what is near. Everything typed stays in the field.

**An address** needs no service on the net. `content/sf/addresses.txt` holds the house numbers of 771
streets, downloaded when the search is first opened, and
`addresses-outer.txt` and `addresses-south.txt` those of the rest of the city. `world/sf-addresses.ts` puts a number on its
side of the street, on the pavement in front of the nearest house. Half of them are within 1.3 m of the
city's own point for that address and nine in ten within 5 m. A number
the street does not have is "Not on this map".

**Home and starred places** (`gameplay/saved-places.ts`) are kept in this browser under
`upstart.places`, are on the map under every filter, and are sent to nobody. Any place on the map can be
either, from its card.

**Go here is only in Online Mode** (`world/sf-landing.ts`). It fades, and you stand at the nearest safe
place: pavement first, then a street or open ground, never a roof, water, a wall or a freeway where
there is anything else, looking along the street or into the open and not at a wall. At a company, a
café or home it is on the doorstep, facing the door, nearly always with the prompt to go in already up.
Whatever you were driving, riding or flying stays behind, and your car comes to a kerb nearby if there
is one. In Story Mode, the Neighborhood story and the Mission it is not offered, a press on the map moves the
waypoint, and two presses zoom: getting there is part of the game.

**Nobody stays stuck** (`world/shut-in.ts`), in either mode and without a button. Whoever stands where no
way leads out, such as a yard between houses, or pushes on for seconds without moving at all, finds
themselves on the nearest pavement after a blink. It counts as a way out if it can be walked, jumped or
dropped down, so a roof is not a trap. It never happens in a chase, a room, a vehicle or the air.

**The waypoint** (`world/waypoint.ts`) is shown rather than told, by five things that agree:

- **The compass** (`hud/compass-strip.ts`), a slip of paper at the top of the screen that is only there
  when there is somewhere to go. The sign of the place slides along it as you turn. Beside or behind you
  it waits at the end that is the shorter way round, with an arrow. In the middle the slip goes green,
  the sign gets a tick, and there is a small sound: this is the way. That sound is for finding the way
  again, and never for a glance aside. How far it still is stands below, and in a car the next corner.
- **The sign over the place** (`hud/target-marker.ts`), pale through walls, gone once the beam is near
  enough to see.
- **The beam**, teal and 70 m tall.
- **The way** along the real streets (`world/route.ts`, `world/way-finder.ts`), as a line on the map. It
  is looked for a few junctions a frame. A car keeps to one-way streets and would rather not turn round;
  when it does point the wrong way, the slip shows a U-turn. Off it for a second, you get another. Where there is none, near the door, and in the air, it is a
  straight line.
- **Chalk on the ground** (`world/way-trail.ts`): small arrow heads for the next few dozen metres.

The compass points along the way and not through the houses. It does the same for the next step of a
career, a delivery and the story, in amber and without the distance, which their card already shows. A
place the player picked goes before those, and the last one asked for, on the map or on the phone, goes
before the one picked earlier. Arriving stamps the sign, and it is gone. A layer can put more signs on it with
`WorldLayer.compass`.

**The police** are signs on it while they are after you, and Go here is refused until that is over.

**It costs nothing while nobody touches it.** Land is on the lower canvas and signs on the upper one,
and each is drawn again only when something on it changed. The city's land is painted once into a kept
picture: 0.6 ms of every frame while the map is shut, and some of what the browser says is left over
from it, until there is all of it; and about a fifth of a frame while it is open and there is something
sharper to be had. So opening it is not a long frame. The Mission is a window round the player with the footprints that are loaded, redrawn at most twice a second.

## Chat

`T` opens a text field at the bottom-left; `Enter` sends and closes it, `Escape` closes it
without sending. **`/` opens it too, with the slash already in the field** — Minecraft's
binding, and for its reason: commands are most of what anybody types here, and reaching them
should not cost two keys.

The two are separate edges rather than one, because they do not mean the same thing. `T`
toggles the field. `/` says "I am about to type a command", so it only ever opens — a player
who presses it with the field already up wants a slash character, not the field shut under
them. While chat holds the keys the `/` edge is never raised at all, so a slash inside a
sentence is just a slash. It is DOM, and it mounts **inside the HUD's column** rather than beside it:
both are anchored to the bottom-left corner, and two independently bottom-anchored overlays
sit on top of each other. Sharing the flex column makes the log grow upward off the top of
the health bar and makes the layout the browser's problem rather than a magic number.

The last **eight** lines stay on screen, and they linger **six seconds** after the field
closes. They cannot vanish with the field: the reply to a command is printed by the same
submit that closes it, so a log tied to "is chat open" would show every answer for zero
frames.

**Typing must not drive the character**, and two separate things are needed for that.

- `keyboard.setCaptured(true)`, which makes movement read as still and suppresses every edge.
- `stopPropagation()` on the field's own keydown. Capture alone is not enough, because the
  window listener calls `preventDefault()` on `Space` to stop the page scrolling — and
  `preventDefault` cancels the default action from anywhere on the propagation path, so with
  the event allowed to bubble **you could not type a space**. That listener also reads `KeyT`
  as "toggle chat", which would eat the first `t` of every message.

**People answer.** What is typed stands over the player's head as well, and whoever is ahead within 9 m
stops, turns round and says something back (`people/small-talk.ts`: they listen for a word they know, such
as a greeting, a name, the way, work, food, or an insult, which they mind). Friends read the line too; while
any are here, only somebody within 3 m thinks it was meant for them. `/hey` is taken for speech, since `/`
is a key that talks: the word after it has to be one of a short list, so a misspelled command is still an
error and is never said out loud.

**`M`, `T` and `/` work with the phone out.** It goes away by itself.

This is a listener on one input element. There is still exactly **one** window-level key
listener in the engine, in `input/keyboard.ts`, and it stays that way — it is the thing that
handles browser chords and the blur-clears-held-keys case correctly.

**`T` does not close the field while you are typing**, and cannot: it is a letter, and "the"
would come out as "he". `Escape` is the close key. `T` closes chat only in the state where
the field is open but has lost focus, which is the recovery path `input/keyboard.ts`
describes when it lets the `chat` edge through while captured. Losing focus at all closes
chat anyway — the cost is a half-typed message lost to an alt-tab, against a player who is
captured, not typing, and unable to move. That trade is not close.

Opening chat **releases pointer lock**, because a locked pointer means every twitch while
typing swings the camera and there is no way to click into the field.

**`Enter` and `Escape` give the mouse back.** For a long time nothing did: you finished
typing, and the camera stayed dead until you remembered to click the canvas. That is a full
stop in the middle of playing, and it is worse for being invisible — nothing on screen says
the game is waiting for a click. Only those two keys re-lock, and only if chat is what
released the lock in the first place. Both are keystrokes, which is what a browser demands
behind a pointer-lock request; a blur is not a gesture, and re-grabbing on one would mean
losing the cursor to the game on the way to the settings panel. The `T`-while-unfocused
recovery path does not re-lock either — it runs from the frame loop, where there is no
gesture to spend, so the browser would refuse and the player would be back to clicking.

Anything not starting with `/` is echoed into the log locally. There is no network and no
player name yet — `packages/net` is a different owner — so for now a message is one player
talking to themselves. A leading `//` escapes to a literal slash, because otherwise a sentence
beginning with one silently becomes an unknown-command error.

### Commands

The command line was built **before** its first command on purpose: mode switching then
costs no keybind, and each command after it is a line of code. That has already paid for
itself four times over.

| Command                          | What it does                                                  |
| -------------------------------- | ------------------------------------------------------------- |
| `/gamemode <survival\|creative>` | Switches the ruleset. See _Game modes_                        |
| `/build`                         | Toggles builder mode and its overhead camera. See _Modes_     |
| `/tp <x> <z>` or `/tp spawn`     | Moves the player, in local metres. See _Coordinates_          |
| `/sf`, `/tp sf`, `/sf off`       | Spawns you into the whole city. See _San Francisco_           |
| `/car`                           | Parks the car 4 m in front of you, facing your way            |
| `/trash`, `/food`, `/drink`      | Drops one, 2 m in front of you. See _Spawning things_         |
| `/time <hh:mm\|now>`             | Scrubs the sky. See _Time of day_                             |
| `/help`, `/help <command>`       | Lists every command, including the host's                     |
| `/save`                          | Writes the session's edits to `content/deltas/`. Builder only |

`/save` is the odd one out: the chat line belongs to the engine and the editor does not,
so the shell passes the command down through `RuntimeOptions.commands` rather than the
runtime owning it. Built-in names win a collision — a player is entitled to assume
`/gamemode` is `/gamemode`.

**`/save` does not save everything the builder can change.** Placements, moves, duplicates
and deletions persist. Opacity and texture reassignment undo perfectly inside a session and
are **gone on reload**, because the five-op delta schema has no operation that can carry
them; script prompts are local-only on purpose. See `docs/ARCHITECTURE.md` §4a.

There are eight comfortable keys left on the keyboard and none of this spends one.

An unknown command prints a readable error in red, naming what was typed and listing what
exists — a typo is the usual cause and a bare "unknown command" makes the player guess twice.
Parsing and dispatch are pure functions in `ui/chat.ts` (`parseChatLine`, `runChatLine`),
testable with no DOM, the same split as `character/combat.ts`.

`ChatCommand.run` is **synchronous and answers in one line**, which is right for everything
that finishes inside the frame it was called in. `/sf` does not, so `Chat.print` exists: the
runtime prints the download's progress, its size and its failures into the same log, and the
command itself stays a pure decision about whether entering is allowed.

`/tp` takes named destinations as well as coordinates, and `sf` is the only one: `/tp sf` and
`/sf` open the same world. It is not tidy to have two spellings, and it is much better than
answering "not a position" to the guess everybody makes first.

**`/help` is built from the command objects, not from a list in a file.** It is handed a
getter rather than an array, because the array it describes contains it — including whatever
the host passed down through `RuntimeOptions.commands`, which is as real to the player as
anything the engine registered. A hand-written list would be correct on the day it was
written and wrong by the second command after it.

**It prints one command per line, under headings.** _Getting around_, _The world_,
_Building_, _Items_, _Chat_ — grouped by what the player is trying to do, because that is the
question someone opening `/help` actually has. Alphabetical order answers "what is this
command called", which you only ask once you know it exists; inside a group the order is
alphabetical, so a group stays scannable. An empty heading is never printed, and a command
naming no group is listed under the last one rather than dropped — unlisted means
undiscoverable. It opens with two lines saying what the chat line _is_: that plain text is
speech, that `/` makes a line a command, and that `//` escapes a leading slash. None of that
is on screen anywhere else.

Alignment is deliberately not attempted. The HUD font is proportional, so padding names out to
a column produces a ragged edge that looks broken rather than tabular.

This costs each command a **`summary`** as well as a `usage`, and the split is the point. The
index is _scanned_, so an entry must fit a line and say only what tells it apart from its
neighbours. `usage` is _read_, by someone who already got an argument wrong or typed
`/help <command>` — that is where argument grammar goes. Folded together, as they were, the
index explained which key eats food, four separate times, to a player who has known that since
their first pickup.

For a long time `/help` was a single wrapped paragraph with `·` between entries, and the
stated reason was that `\n` collapses to a space when assigned through `textContent`. That was
a rendering limit wearing a design decision's clothes; it is fixed where it lived, with
`white-space: pre-wrap` on a chat line.

**`/car` brings the car to you.** There is one car in the world, it is wherever you last left
it, and the walk back across the bake is nine hundred metres of nothing happening — and in
San Francisco it is six kilometres. It arrives 4 m ahead facing the way you are facing: clear
of the 0.35 m player radius and of the car's own 2.2 m half-length, one step outside the 1.6 m
boarding reach, and pointed at the road rather than at you. The arithmetic is in
`gameplay/summon-car.ts` and testable in Node; `Vehicle.park` is the runtime half, and it puts
the car down at rest — a car that arrives carrying the speed it was summoned with drives off
without you.

### Spawning things

**`/trash`, `/food` and `/drink`** put one of a thing on the ground 2 m ahead. Same shape as
`/car` — `gameplay/spawn-item.ts` decides where, the runtime owns the scene — and they exist
for the same reason: the street refills slowly and out of sight, and sometimes you want one now. A spawned cart takes the same 2–4 hits
as any other and bursts into the same 60/40 food-or-drink; a spawned pickup is the same thing
that a burst leaves behind. A spawned cart stays exactly where you put it and does not come back once broken. Nothing about them is a special case downstream.

2 m rather than `/car`'s 4: a car has to arrive **clear** of you, an item has to arrive where
you can **use** it. `PICKUP_RADIUS_M` is 1.4 and `PLAYER_RADIUS_M` is 0.35, so two metres is
outside your own body and inside a single step — and inside `PUNCH_REACH_M` (1.9) the moment
you lean into it, which is what makes `/trash` a thing to hit rather than a thing to walk to.

The height comes from the **character's** probe, not the car's: a cart dropped on a rooftop
belongs on the rooftop you are standing on, which is exactly the case `drivableHeightAt`
exists to refuse for a car.

**The field itself is scattered around the player now, and settles onto the street.** It used
to be built with no options at all, which centred it on the frame origin — City Hall — at a
height of zero, while the player spawns in the Mission where the streets run 9 to 15 m up. The
bags were a kilometre and a half away _and_ inside the tarmac, so from the spawn point the
game had no trash in it. It is now centred on the spawn, and `TrashField.settle` re-seats every
bag and pickup on the real ground the first frame there is a tile to probe — construction
happens before a single tile has streamed in, so zero is the only honest answer it can give at
the time.

## Talking to people

Hold L2 (or the right mouse button) and the camera leans towards the nearest person ahead, within
9 m and 60° either side, with nothing solid between. A white chevron marks them and the prompt
says what the buttons do. Whoever is picked stays picked until they are 11 m off, the player
looks away, or a wall has been between the two for 0.7 s. `G` and `H` do it in one press. Only on foot in the street: vehicles, builder mode,
menus and rooms keep their own L2. With reduced motion the camera stays where it is.

The player says something out loud, and the other person answers in nonsense once the player has
finished: `people/greeting.ts`
picks a wave, nod, laugh, blank look or offence from their mood, how annoyed they are and whether
they were hit. Cheek annoys, and wears thin quickly; a hello calms somebody slightly annoyed. It
is forgotten in a minute or two. Somebody fighting the player or running away only yells back: a
greeting neither ends a fight nor stops anybody fleeing. Starting a conversation cuts the
player's line short.

`audio/player-voice.ts` speaks on other occasions as well: bumping into somebody, a near miss,
being hit, a won fight, a lost one (killed by a blow, not by a car), taking a vehicle, a crash, coffee, money coming in, a hard landing. Each has a cooldown,
nothing said unasked comes within 3.5 s of the last line, and no line comes twice running.
The everyday ones are said about three times in ten (`NOW_AND_THEN`), or they would wear out.
Anything else can use `Runtime.playPlayerLine(situation)`; `VOICE_LINES` lists the situations.
Four voices and _Off_ are in the settings of the main and pause menus, with captions for the
player's own lines, off by default. Where the files come from is in `content/voice/README.md`.

## Sound

Web Audio, one context. `audio/mixer.ts` owns the `AudioContext` and `audio/cue-player.ts` plays
into it (menus have a small one of their own, `audio/ui-sound.ts`); everything that can be decided rather than scheduled lives in `audio/sfx.ts`,
`audio/motion-sound.ts` and `audio/handbrake-sound.ts`, which are pure and tested in Node —
the same split `character/combat.ts` and the runtime already use.

**Silence is always an acceptable outcome.** A failed fetch, a codec the browser will not
decode, a context it refuses to resume: every one ends in a sound that does not play, never in
a throw. Audio is the one subsystem where degrading beats reporting, because the game
underneath it is untouched. Nothing is heard before a user gesture either — browsers start a
context suspended — so it resumes on the first pointer or key event, which is the same gesture
that takes pointer lock.

**A DualSense can play it.** Settings → Controller → Sound effects sends the mix to the
computer, to the speaker in the controller, or to both, and remembers which. It needs a **USB
cable** — over Bluetooth the pad has no audio — and Chrome, Edge or another Chromium browser,
which asks for the controller and then for the microphone. The microphone is never recorded:
browsers hide the names of speakers until one is allowed. Unplugging falls back to the computer
and plugging back in returns, and any refusal is a line of text in the panel, never silence.
Voice chat does not follow; only the game's own sounds do.

**Two sets of sounds.** The dozen in the table below came first and ship with the first load, except
the engine loop (`content/sounds/early/car-driving.mp3`), fetched when the first car is near. The
other 313 are **cues**: `audio/cues.ts` names 147 of them, each with how many takes it has, how
loud, how far it carries and, in words, what sets it off. That file is the list to read. A take is
an mp3 in `content/sounds/`. Playing one is `mixer.cue('punch', { at: { x, z } })`, and
`mixer.cueLoop('burnout')` hands back something to turn up, down and off. `cue` answers whether it
played, so a caller can fall back on the older sound: `if (!mixer.cue('x')) mixer.play('y')`.

**Slowed time slows the sound with it.** Everything of the world goes through one tape
(`audio/tape.ts`, `audio/slow-room.ts`): engines, feet, voices, the street and the music of a chase
run at the player's 0.4, so they drop in pitch as well, behind a low-pass and with a large room round
them. Over it are three cues of its own: `focusIn` sinks, `focusOut` rises, and `focusHum` is a low
hum with a heartbeat for as long as it lasts. Menus sound as always.

**None of it is in the first load.** `layers/sound-layer.ts` asks for the groups two seconds after
the first frame, the airport's only near the airport, and the loops only while heard. Until a group
arrives the older and synthesised sounds play.

**Repeats are kept apart.** The same take never comes twice running, pitch and level wander a few
per cent (tuned things such as chimes do not), every cue has a shortest gap, and at most 24 play at
once, the oldest giving way.

**Distance is a level and a pan**, not a `PannerNode`: a cue given a place fades to nothing at its
range and leans to the side it is on. A cue without a place is at the ear, which is where the
player's own body and car are.

**What is underfoot** is `audio/surfaces.ts`: road, pavement, grass in the parks, sand and shallows
on the south shore, gravel on a low roof, metal on a high one, wood or tile indoors.
**What is around** is `audio/surroundings.ts`: loops mixed by place, height and hour, and one-shots
now and then (a bird, a skateboard, the cable car's bell, a foghorn).

**Where they come from.** `scripts/sound-pack/recipe.json` says which recording, which part of it
and how loud; `python3 -I scripts/sound-pack/build.py <effects folder> <packs folder>` trims, fades,
levels and encodes them, without tags or original names. The recordings themselves are not in the
repository. `audio/cues.test.ts` fails if a cue has no file, a file no cue, or a cue nothing that
plays it.

**The chase has a score** (`audio/chase-music.ts`), and one switch and level in the settings,
kept in `upstart.chaseMusic`. The one in the repository is made by `scripts/sound-pack/chase.py`: 150 beats
a minute, four layers that play together, one more for each star. If `local/wanted-music/star-1.mp3` to
`star-4.mp3` are there (git ignores the folder), a development server plays those instead, one for each star, fetched when
you are first wanted. `scripts/sound-pack/music.py` cuts loops like that out of whole tracks. **No build takes
them** but `pnpm build:static:own-music`, which is only for whoever may publish them.

**The small sounds made by code** (`scripts/sound-pack/made.py`) are the menu's cards, the map's zoom and
filters, the waypoint going in and out, the seat belt, the stars, the release slip and a friend coming in.

**A public copy has fewer.** `pnpm build:static` leaves out the recordings the recipe marks `kit` or
`loose`. `audio/public-sounds.ts` lists them and what is heard instead: another take, or a similar
cue. Background loops have no stand-in there and are silent.

**What people on foot say** is nonsense made on the spot (`audio/gibberish.ts`), on a level of its
own under the master one, also positional by level and pan only.

| Event                 | Sound                                         |
| --------------------- | --------------------------------------------- |
| Punch lands           | one of three impacts, 0.3 s after the key     |
| Punch lands on a bag  | one of two bag hits, layered under the impact |
| Bag bursts            | `trashbagbreaks`                              |
| Eat / drink           | `eat` / `drink`                               |
| Walking               | `walking`, looped, resampled by speed         |
| Entering the car      | `car-enter`, and the engine starts idling     |
| Driving               | `car-driving`, looped, resampled by speed     |
| Handbrake             | `carhandbreak`, once per press                |
| Leaving the car       | `cargetout`                                   |
| `/trash /food /drink` | `placeitem`                                   |

**Impacts are 0.3 s late on purpose.** The swing plays from frame one and the fist lands about
a third of the way in. The bag still bursts on the frame the swing starts — that simplification
is unchanged — but a _sound_ on that frame is a punch connecting before the arm moves, and the
ear notices what the eye forgives. So the audio is moved to meet the fist rather than the
mechanic being moved to meet the audio. It is scheduled on the audio clock, not a timer, so a
frame that runs long cannot slide it back off.

**Variants never repeat back to back.** With three impacts, plain random repeats about a third
of the time, and a repeat is the one outcome that sounds _less_ varied than a single sample —
it draws attention to the fact that there is a sample at all. `pickVariant` excludes the last
pick, and the memory persists for the session, so the first punch of a fight does not repeat
the last punch of the previous one.

**Walking and driving are one clip resampled.** Playback rate moves pitch and cadence together,
which is the point and also the limit: the ear reads pitch as size, so a footstep loop sped up
much past 1.25 stops sounding like a bigger stride and starts sounding like a smaller person.
The gait hinges at a run — rate is exactly 1 at `RUN_SPEED_MPS`, 0.85 at a walk, 1.25 at a
sprint — so shift-to-sprint is a slight lift rather than a chipmunk. The engine spans 0.72 to
1.5 over the car's own `maxSpeedMps`, on a square-root curve so most of the rise is in pulling
away, where you can hear it, rather than stacked at speeds you rarely reach. Its level rises
from an idle 0.55 to full by a third of top speed. Rate changes glide (`setTargetAtTime`);
stepping a rate on a running buffer clicks.

**The handbrake is a one-shot that can be held**, and it is the only sound with a state machine
of its own. Press it and it plays as recorded. Keep holding and it cannot loop — a tyre howl on
a loop is a siren — so after 0.9 s it winds down over 0.8 s, dropping to 0.55× rate as it fades
to nothing. Then it stays ended: the key is still down, and a sound that restarted itself under
a held finger is the loop it was written to avoid. Only a release and a fresh press starts it
again. Stepping out of the car mid-skid cancels it, so the next drive does not begin already
spent.

**People talk gibberish.** Nothing is recorded or downloaded: `audio/gibberish.ts` turns a line into
syllables and renders them as a small voice, a buzz through three resonances that glide from vowel to
vowel. Pitch, speed, size of head, roughness and nerves come from who is speaking, so a person always
sounds like themselves. A question goes up at the end, an exclamation is louder, and the length follows
the text. `audio/voices.ts` plays at most three at once, the nearest, fading out by 30 m. They go
through the mixer, so mute, volume and the controller's speaker apply, and Settings has a "Voices of
others" level of its own, kept under `upstart.voices`. Cars never talk.

### Time of day

**Online Mode shows the time it is in San Francisco.** Sky, sun, lamps, windows, traffic and every
clock on the screen read one moment, `skyMs()` in `runtime.ts`. It used to start at 13:00 by the
clock of the machine, which was 10 in the morning on the card for somebody in New York, at nine in
the evening in San Francisco: `gameplay/city-clock.ts` now turns every time of day into one _there_,
wherever the game is played. The old fear, that a dark city makes a bad first impression, is met by
a night that is lit well enough to play in.

Somebody who picks a time in the settings, or types `/time`, keeps it on that machine
(`upstart.time`) until `Live time` or `/time now` gives the sky back. `?time=hh:mm` is for one visit
and is not kept. The other places that are not Online Mode or Story Mode start at 13:00, when the
sun is high and still throws a shadow.

**Story Mode keeps its own hours.** Its day has parts and not minutes, so the sky stands at one hour
for each, `career/day-sky.ts`, and moves on when a part is used up. The clock on the card and on the
phone is that sky's.

**It looks like a printed travel poster, on purpose.** The sky is a few flat bands with brushed edges:
turquoise by day, apricot under violet at sunset, navy at night. Clouds are cut paper, the sun is a
plain disc with rings, and the city's fog lies in level sheets over the hills to the west. Shade is
cool by day, violet at sunset and blue at night, never brown, and what is far off steps back into the
sky's colour. By day it is only a little cooler than the light: a cream wall in shade is still cream.
A new thing in the world should keep to that: flat colour, no beams of light in the air.

**Night is lit by the city, not by lights.** Windows, shopfronts, porches, car lamps and an even
street-lamp wash on roads and pavements are all emission in the shared shaders, scaled by one
`night` uniform the sky writes. Fronts and roofs darken with height, so the street is the bright
part. People, trees and cars get their share from one shadowless `street` hemisphere light in
`render/sun.ts`, which stays on at about half by day so that faces and walls in shade keep their colour. There is still one sun and one shadow caster.

Up to eight placed street lamps also throw a pool of light on the pavement, road and walls around
them. It is worked out in the same shaders from the lamps' positions, so it costs no draw call and
no light. About one main-street shop in six is shut after dark; those around the spawn never are.

A tree between the camera and whoever it follows is taken out whole, trunk and all, on foot and in
a car. It fades over about half a metre of movement and comes back as soon as the line is clear. Lamp posts and
parking meters go the same way, over the width of the car when driving. Those beyond it stay.

A session starts with the car at a kerb (`world/parking.ts`), or a step away where none is listed.

Scrubbing to a specific time — `/time 18:30`, or the slider — remains an authoring need. You
are lighting a building, not playing, and after sunset you otherwise cannot see it.

The override **used to be locked to builder mode and dropped on exit**, which `ENGINE.md`
records as "real SF clock always; scrub only in builder mode". That lock is gone. The risk it
guarded against was real but indirect: a frozen sky was _invisible_, so a player who typed
`/time` once had no way to discover why the sun had stopped, and the only evidence was a
sunset that never came. A settings panel that shows the override, with the control that
clears it beside it, removes that failure rather than fencing it off — and the fence made the
panel useless in exactly the case it was built for, which is testing the game at 2am.

So: `gameplay/time-of-day.ts` owns the override, `ui/settings.ts` and `/time` are two faces of
it, and `render/sun.ts` still owns the sun that draws. Leaving builder mode no longer touches
the clock.

### The settings panel

`ui/settings.ts`, top-right, closed on load, opened with `F4`. Nothing on the screen offers it: a
player presses `Escape` and picks Settings, and the street stays clear. It is a **third**
overlay on purpose: `hud/hud.ts` is the game and is always on, `debug/overlay.ts` is F3
diagnostics and is meant to be off, and this is the per-person knobs you want while testing.
The pause and main menus show the player's half of it: camera, picture, vibration, sound and the chase music, with the time of day and other people's voices in the pause menu's.
**Picture** is Automatic, Sharp or Fast; Automatic lowers the resolution a little within
two seconds of the game running below 60 frames a second, and the choice is remembered. **Look** is two small pictures of
one street: the printed city, which is the default, and a photographed one that is on trial
(`?look=real` and `?look=print` say it for one visit). It changes while the game goes on, within a
few seconds, and is remembered too. The panel itself persists nothing across a reload — a setting somebody else has to live with belongs in the
world, not in a panel. **The accessibility section is the exception**, and is described below.

**The F3 overlay is off on first load.** It used to start visible, from the phase where it was
the only evidence the engine was running at all; it is a diagnostic now, and a wall of frame
counters is not what a first load should be.

**It is switchable from here too**, and the panel keeps no copy of that state: it
reads and writes `DebugOverlay` and repaints on `onVisibleChange`, so the key keeps working
and the two can never disagree. `F3` is only a control if you already know it exists, and on
a laptop it is a chord behind a function-key row; the panel is where it is discoverable and
the key is where it is fast.

### On a phone

The first tap starts the sound and, where the browser allows it, full screen in landscape. An iPhone
does not: there the game is played in the page, or from the home screen without Safari's bars. The
screen stays on while playing, but not over the pause menu. A call or another app pauses picture and
sound and saves the game. If the phone has closed the page by then, the game goes on where the player stood.

### Accessibility

Three settings, in their own section of the panel under a rule and a heading, because they are
not more testing knobs: the rest of the panel changes what you are looking at, and these change
whether the game can be played at all.

| Setting              | Options              | What it does                                 |
| -------------------- | -------------------- | -------------------------------------------- |
| **Camera motion**    | Full / Reduced       | Reduced drops the drunk camera sway entirely |
| **Sprint**           | Hold / Toggle        | Toggle latches `Shift` instead of holding it |
| **Look sensitivity** | 0.25×–3×, default 1× | Multiplier on mouse look                     |

**Camera motion is the one that matters most.** The drunk camera rolls the horizon — harder
still if you sprint while drunk — and for a player with a vestibular disorder that is not a
mechanic, it is the end of the session. Reduced motion is not a difficulty setting: drunkenness
still slows the character, still costs health and still loosens the car, and sprinting while
drunk is still faster. Only the part that moves the viewport is dropped, exertion term
included — the runtime never calls `dizzySway` at all under reduced motion.

**Sprint is `Shift` held for minutes at a time** in a city 6.8 km across, which is the same
problem operating systems ship sticky keys for. Hold stays the default — it is what the genre
does, and a toggle surprises a hand that has learnt the other one. The latch drops on a blur,
on chat taking the keys, and on the setting itself changing: a rule change must never leave the
player sprinting under a rule that no longer exists. The car's handbrake reads the raw key
instead, because a handbrake is a sustained request and a latched one would hold the car in a
drift until it was pressed again.

**These three persist, in `localStorage`, and the rest of the panel does not.** That looks
inconsistent and is not: a testing knob that persisted would be a default somebody else
inherits, while a player who needs reduced motion needs it on the second visit as much as the
first. Storage is treated as advisory throughout — private browsing throws on write, an
extension can leave anything at all under the key, and a bad read falls back field by field so
one corrupt value cannot cost the player the other two.

**`reduceMotion` defaults from `prefers-reduced-motion`.** It is a choice the player already
made once, for everything they run; asking them to make it again is both rude and unreliable.

The panel's controls carry `aria-pressed` and labels as well as their colours, because the
colour _is_ the state indicator and a screen reader cannot see it.

### San Francisco

`/sf` hides the streamed Mission, hangs the whole 6.8 km × 4.8 km terrain export in the scene,
and **puts the character into it, flying**. `/sf off` puts everything back, including you, on
the block you left from. It is a 21 MB download, asked for only when somebody goes there: the city in
500 m squares, each with a simpler copy that is drawn past 780 m, and the ground as a table of
heights. `scripts/optimise-sf.mjs` makes both files (see _City data_ in `ARCHITECTURE.md`). High
views over downtown are still above the 350,000 triangle budget, and F3 says so in red.

**Online Mode (`?mode=free`) is the same model, begun on foot at `SF_START`** in
`world/sf-arrival.ts`. That script changes the model on the way, and leaves the original alone: the
terrain, which is wound inside out, is turned over, and levelled downtown where it had roofs in it;
the bars that stood for streets, nearly three metres tall, and for the shore, ten, are thrown away;
streets are laid on the ground instead along OpenStreetMap's lines (`world/sf-roads.ts`), by the same
plan the traffic drives by; houses standing inside others, needles and walls with no roof are dropped
(`world/sf-tidy.ts`); and walls are measured so that `render/sf-shader.ts` can draw windows and floors
on them.

**It used to be an establishing shot, and that was the whole problem with it.** The camera
detached, flew three kilometres up and framed the city beautifully while the character stayed
behind in the Mission — so there was a San Francisco and no way to be in it. Now it is a place
you are put into, over the ordinary follow camera, like anywhere else: you arrive 250 m up,
fly to wherever you actually want to be, come down, and walk around there.

**Flight is granted for as long as the model is up, whatever the game mode says.** Survival
cannot fly, and survival is where most people type this: 6.8 km of city with no bake under it
is an hour of walking to cross and an instant to fall out of. `Flight.start` exists for that —
it puts the character in the air with no gesture and announces `entered` on the next step, so
the clip starts on the right frame even though the command ran before the model finished
loading. On `/sf off` the permission narrows back and `flight.step` lands you by itself.

**Both worlds are the same ENU frame**, which is what makes arriving and leaving cheap:
`/sf` keeps the `x`/`z` you were standing on (clamped 400 m inside the export's edge, so you
are never dropped over the void beside it) and `/sf off` teleports you back to the exact
position it saved. The car stays visible and is set on whatever terrain is under it every
frame, in either world — so `/car` works in San Francisco, which is the point of having it.

**Buildings are solid here too, and the heightfield is the only thing that knows it.**
Footprints come from baked tiles, and there is no bake under San Francisco — applying the
Mission's blockers at these coordinates would put invisible walls across empty streets. So a
wall is inferred instead: a cell more than **0.9 m** above your feet is one. That threshold is
picked to sit above a kerb and well under a storey, and it has to clear the hills, because a
slope is sampled as a staircase: Filbert Street's 31.5% grade rises 0.63 m per 2 m cell, and
anything under that would make San Francisco's own streets unclimbable. Resolution is per-axis, so a
diagonal into a wall keeps the component that is still legal and you slide rather than stick.
It is **skipped entirely while flying**, or every roof in the city would be a ceiling.
The pavement laid in front of a door is asked before the grid, whose last cell there holds the
roof: otherwise a step off the side of a doorstep ends 67 m up (`withLaidGround`).

One thing is still missing and it is honest rather than accidental: the ground has **one
bucket** — the export does not separate street from roof, so a car under an overpass is
standing on the overpass.

While it is up the tile streamer is **frozen**, not merely hidden. Ranging six kilometres over
a bake that covers nine tiles would otherwise evict the Mission and then ask the server for
hundreds of tiles nobody has ever baked.

#### Alamo Square

The streets round the park are Victorians, each on its own lot and as high as it really is: Italianates,
Stick houses, Queen Annes and flats, with bays, cornices, garages and stairs that can be climbed to the
door. The seven on Steiner Street and the mansion at the corner of Golden Gate Avenue are portraits.
Clipped figs stand at their kerb. The park has its hill, paths, stairs, tennis court, playground, dog
lawn and shoe garden, and there are always three regulars on it.

**The mansion's bell** is the button at its front door; the prompt is a picture of a bell. It plays a
music box, and with each of the twelve notes another stained window lights up, from the door to the top
of the tower. Ringing again plays the next part of the waltz. It is shown only there: no marker, no
text. The rules are in `alamo/doorbell.ts`.

#### Streets that break

**Bins, benches, planters, bus shelters, lamps, parking meters and newspaper boxes come loose.** A car at
speed sends them off with the spin, bounce, debris, crash and rumble their weight asks for, and loses
some of its speed by the same weight: a meter costs almost nothing, a shelter a good deal, and
nothing but a tree or a wall stops it dead. Fists rock the light things first and topple them after a
few punches; a lamp only rings. The rules are in `gameplay/knock.ts`, with the dice handed in.

**A thing knocked away is not solid where it stood.** `world/street-standing.ts` holds what is away,
and the drawing and the blockers both ask it, so they cannot disagree. It is put back when it is more
than 40 m off and out of the picture. Nothing is reached from a room, a roof or a bridge above it, and a
rubbish bag that lies nearer gets the punch.

**Hydrants are white, with coloured caps.** They, the meters and the newspaper boxes are planned
along the kerb from where the lamps stand (`world/kerbside.ts`), the same on every visit, and never in
the way to a door that opens. A car or a few punches break one: a column of water stands up, falls back and wets the street, sinks after some
20 seconds and is off by 30. The street dries after that, and only then can the hydrant be back. The
drops ask for the ground under them, so none goes through a wall.

**Pigeons peck about on pavements and squares, gulls by the water.** They burst up when somebody runs
at them, and for cars, punches and crashes, and settle on another patch (`gameplay/flock.ts`).
Newspaper and leaves lie at the kerb, and lift behind whatever drives past fast enough.

All of it is one batch and one cloud of drops on materials that were there already
(`layers/street-life-layer.ts`): one more draw call as a rule, about three beside a running hydrant.
The Mission does not have it.

**Ground height comes from a heightfield**, not from a raycast. The city is rasterised into a 2 m
grid, 3386 × 2420 cells, by walking every triangle and keeping the highest surface over each cell.
`scripts/optimise-sf.mjs` does that ahead of time and the game downloads the answer (`ground.bin`);
every query is an array index.

The grid decides what blocks you and which floor you are on. What feet, wheels, pedestrians and bins
then stand on is the triangle drawn nearest to that height (`feetHeightAt`, `wheelHeightAt`), because on
a hill the highest point of a 2 m cell is up to 40 cm above the pavement in it.

**The cell size is the error**, and it is the whole reason the grid is 2 m rather than 4 m.
Because a cell holds the highest surface anywhere within it, every building is fattened by up
to one cell all the way round — you are stopped that far out from a facade, and landing beside
a tower can put its roof under your feet. Measured against a raycast over 400 points downtown,
halving the cell drops how often the field reads high from 97 points to 55 and the worst case
from **58.7 m to 20.3 m**: the difference between a wall you notice and a wall you fight. The
cost is 33 MB and half a second, both of which this world already spends many times over.

Two things made that error far worse than the cell size implied, and both are fixed. The bake
splatted each triangle's peak across its whole XZ bounding box, which is a poor description of
the long thin triangles this export is made of; it now samples grid corners barycentrically and
writes each vertex's own cell, so a triangle only raises ground it actually covers. And the
lookup rounded where the bake floored, putting every query half a cell — two metres — from the
cell that answered it. The collision world was shifted bodily off the world you could see,
which is what dropped you off a roof edge you were standing on and then shoved you out of the
building you had fallen into.

It replaced a raycast, and the reason is worth keeping. The cast looked affordable because the
export is 47 separate meshes, so a world-space box test should have left two or three of them
to walk. Measured, it left **29 to 41**: this export is split by _material_, not by place, and
every mesh spans 58–99% of the city, so their boxes all overlap and the prefilter rejects
almost nothing. Two probes a frame at 58–92 ms each ran `/sf` at five frames a second — which
is also what "falling through the floor" was. Nothing was missing under the character (a
12 × 12 grid over the whole model returns a surface at 144 of 144 points); he was descending
at five frames a second, and 200 ms of gravity per step goes straight through a kerb.

A cell no triangle reached — 0.1% of them, where a triangle lands inside one cell — is filled
from its neighbours rather than left at negative infinity, because an unfilled cell is a pit.
Off the edge of the grid the query holds the edge value instead of dropping, so flying past
the coastline does not remove the floor.

**The far plane is 3.6 km while the model is up**, with linear fog from 2.8 to 3.5 km to close
the cut instead of showing it. A little over half the city's long side: enough that standing on
Twin Peaks still gives you downtown, short enough to stop paying for geometry behind the far
hills. The squares are what makes it save anything: one that is behind the camera or past the far
plane is not drawn. The hills round the bay are not cut by it: they are drawn before the world, at their
true places and heights, and their towns are lit at night. The original is split by material, with every mesh spanning most of the city, so
nothing in it could ever be skipped.

The export's horizontal units are Web Mercator metres — 26.5% too long at this latitude —
and its vertical units are true metres, so the scale is applied to `x` and `z` only. The
calibration is fitted offline by `scripts/fit-sf-georef.mjs`, stored in `content/georef/`,
and reaches the browser as three numbers: no geodetic coordinate appears in runtime code.
See `docs/SF-TERRAIN-IMPORT.md` for the measurement behind it.

The original is stored in git-lfs and is only needed to run the script, or when the files in
`content/sf/` are missing. A clone made without `git lfs install` gets a text pointer under the same
name, and `/sf` says so rather than reporting a broken glTF.

### Online Mode

**Online Mode** on the main menu is this same model without the command, and without a Mission
to go back to. You arrive **on foot, on the pavement**, with the car at the kerb. The first two
times, a key and a small picture show how to fly, and once in the air how to land. `world/sf-arrival.ts` finds the spot: a level patch of road with
open ground round it, near the middle of the city, where `bakeSfRoads` has marked the grid cells
under the export's road surfaces. Respawning uses the same search from where you died.

Flight lands when you descend onto the ground. Carts, pickups, the car, the map and vibration all
work as in the Mission. Vehicles stop at walls by the same height rule a walker does, and so does
low flight. The pause menu adds **Bring the car here**, which parks it in the road at the nearest
kerb. Nothing the player reads there mentions a command.

The export has no water, only a flat sheet where the Bay is. `world/sf-sea.ts` makes the sheet, and
everything past the edge of the model, waist-deep sea. The lakes outside the model are knee-deep
(`outer/map-land.ts`). You can wade or fly; vehicles stop at the shore. There is no swimming.

The static build ships the city files, so Online Mode works there as well. If they cannot be fetched
the loading screen says Online Mode is unavailable and offers the way back.

**The city has people and traffic too**, on its own streets, and a Waymore goes from here to the
Mission or to the airport. Cafés are spread over it, three of them near where you start: `M` shows
them, and here a place on the map can be gone to at once — see _The map_. The two other shops are only in the Mission. From there **Back to
the whole city** in the pause menu, or a Waymore, returns you; from the airport, a Waymore or BART.

### All of San Francisco

Past the model the city goes on: the piers, Fort Mason and the Marina, the Presidio, the Richmond, Golden Gate
Park, the Sunset down to Stern Grove, Twin Peaks, Glen Canyon and Mount Davidson, the Mission, Bernal Heights, Potrero
Hill, Dogpatch and the Bayview. Streets, houses and hills are
where they are, from open data, and each district has its own walls: stucco over garages in the Sunset, bays and
murals in the Mission, brick and sheds by the water in Dogpatch. It is one city, with no line to cross: cars, Waymores,
walkers, the map and **Go here** work all over it. It is loaded as you come near, and going far at once waits
behind the fade until the ground is there.

**Bernal Heights is a hill to walk up.** Streets climb it from Precita and from Cortland, the road goes round the top behind
its gates, and paths lead on through dry grass and red rock to the relay station with its mast. From there one sees
downtown over the Mission, and the other way roofs that go into the fog. **Sunset Reservoir** is two roofs of concrete with a
fence round them, solar panels on the northern one, and a path under the trees along the streets.

### Dolores Park and the edge of the Mission

South of 17th, Valencia goes on to 24th: a green lane for bicycles each way with a hatched strip to the painted
parking spaces, parklets, painted side walls, and some forty of the shops
that are really there, each with its own front and its window full of what it sells. They light up in the evening
and close at their own hours. People eat in the parklets under strings of lamps, somebody plays the guitar, dogs are
walked, and in the morning there is a line outside the bakery. After two at night it is quiet. Dolores Street has palms down its middle, and between 18th, 20th, Dolores and Church is
**Dolores Park**: a playground, tennis courts, people on blankets, dogs, a few carts, the J on its
tracks. It climbs to the corner of 20th and Church, where the towers of downtown stand over the lawn.
Walkers get in at the gates; cars do not.

It is the same place in the whole city and in the Mission. In the city it is a neighborhood like any other
and nothing stops you there. **The Mission ends past it, in fog**, and so it does on its other sides. The
fog thickens over about 40 m until there is nothing to see. **Nobody is turned round**, on foot, in the air or at
the wheel: the camera is always the player's. One can go on in it, only that the steps get one less and
less far. There is no wall and no message.

**In the city the fog is weather.** It comes over Twin Peaks and Mount Davidson, runs down this side of
them in slow tongues and lies in the south, white by day, apricot at sunset and lit from below at night. The
mast on the hill and the tops of the hills stand out of it. The freeway goes through it and comes out on the
other side before the airport. Where the world really ends, east of Hunters Point, out over the ocean and over the
Bay, the air gets hazy and blurry over the last half kilometre, and one can go on in that as well. The islands and
the far shores are there to be looked at. By day there is a frisbee going on the slope of the park, and a dog that never gets it.

**Street art** hangs on the bare parts of side walls, on shutters and on roller doors: posters, letters,
tags, stencils and a few big murals. The Mission has the most, the warehouses less, the quiet hills
least. A wall keeps its art for good, and none of it covers a door, a window, a sign or the front of a
company.

### Places in the south

All of them have a pin with a drawing of its own on the map, in Story Mode and Online Mode. `E` or Triangle where there is
something to do.

- **The Castro.** The theatre with its marquee, blade and tiled foyer, the rainbow crossings of 18th Street, and the
  flag over the plaza. In the foyer the film for tonight can be changed, and the marquee says so.
- **Mission Dolores.** The old adobe with its four thick columns, the basilica beside it, and the graveyard behind the
  wall. The three bells can be rung.
- **The tiled steps of 16th Avenue**, a picture out of the sea and up to the sun. Every fifth step is a note.
- **Clarion Alley and Balmy Alley**, both sides painted from end to end. In each one wall is free: `E` sprays on it.
- **24th Street** has strings of cut paper across it, and a low car at the kerb. `E` hits the switches: it hops, rocks,
  stands on three wheels and lets the air out.
- **The Seward Street slides.** `E` at the top takes a piece of cardboard from the pile. Stick forward tucks in and is
  faster. One lands in the sand and reads the time, and the best one.
- **The golden hydrant** above Dolores Park, that had water when the others had none. There is a tin of paint and a brush.
- **The Doggie of Sloat Boulevard.** The big dachshund with the cook's hat on his pole. `E` whistles: he turns once, as
  he did when he had a motor, and then does not take his eyes off you.
- **Pier 80.** Cesar Chavez Street ends at an open gate, and behind it are streets of containers, three cranes and a ship that
  is late. One container is to let. Behind Pier 90 they mix concrete, and a freight train waits beside Cargo Way.
- **Haight and Ashbury.** The clock says 4:20. `E` under it sets it right, and it stays right for four seconds. A dollar
  in the guitar case buys one of three tunes, the legs kick out of the window of the boutique, and the van stays.
- **The Excelsior**, Mission Street at Persia: pupusas, conchas, doughnuts and ube rolls over the counter, a boxing
  hall with a bag to punch, and a jeepney at the kerb.
- **McLaren Park.** The blue water tower can be knocked on. In the Jerry Garcia Amphitheater a band plays and takes
  requests, or says it does. At the lake stones are skipped.
- **Balboa Park.** The streetcar yard with a ship's bell to ring, and Science Hall on its hill, with a head of stone that
  wins at staring.
- **Visitacion Valley.** The greenway has gates and one large squash that wants water. The library on Leland Avenue
  takes books back.
- **Candlestick.** Of the stadium there is the ground and one mast, and the switch still works. Off Jackrabbit Beach
  windsurfers go round, and a kite flies a loop for whoever takes the reel.
- **The Cow Palace** has one foot in either county. Skaters do their laps outside, and for a dollar the bull starts.

### Places in the south-west

- **Lake Merced.** A dock with boats: `E` rows one out, `E` again brings it back from wherever one is. The old man at the end
  lends his rod: hold it, wait for the float to go under, then pull.
- **Fort Funston.** Wings run off the bluff, and `E` at the launch flies along under one. A dog brings the ball back.
- **San Francisco State.** The stairs of the Student Center go up to its roof. Four clubs have a table each, and the snout of
  the gator can be rubbed. **Stonestown** beside it has its farmers in the lot.
- **Ocean Avenue.** The K runs down the middle and can be ridden. The El Rey sells tickets for nothing at all.
- **The sundial of Entrada Court.** Its shadow tells the time of the game. `E` asks it, also at night.
- **The zoo.** Little Puffer goes round for six dollars, `E` on board pulls the whistle. A giraffe takes a leaf.
- **Eleven hundred homes** on the bed of the old reservoir, coming soon. `E` at the digger pulls a lever.
- **Schoolyards and playgrounds** have hoops: `E` within seven metres shoots, and the nearer the likelier.

## Game modes

**`/gamemode survival`** and **`/gamemode creative`**. Also `s`/`c` and `0`/`1`, which is
Minecraft's spelling and therefore the muscle memory anyone typing this already has.

This is a third axis, and it is worth keeping the three apart:

- `GameMode` — survival or creative. What the world is allowed to do to the player.
- `PlayerMode` — `onFoot` or `driving`. Where the player's input is going right now.
- Builder mode — in the city, or editing it. Toggled with `/build`. See _Modes_ below.

They are orthogonal. **You can be driving in creative**, which is why `GameMode` is not
folded into the `PlayerMode` union.

Creative changes exactly four things, and the table of them is the whole feature:

| Rule           | Survival      | Creative                                |
| -------------- | ------------- | --------------------------------------- |
| `speedScale`   | ×1            | **×3** — a sprint is 19.2 m/s, ~69 km/h |
| Sprint stamina | Drains, locks | **Never drains**, never locks           |
| `mayFly`       | No            | **Yes** — permission, not a state       |
| `damage()`     | Applies       | **Ignored**                             |

**Survival is the identity row**, and that is asserted rather than implied: every value in it
is the value the character already had before any of this existed, so applying survival on
every frame is indistinguishable from applying nothing. A test states it literally, because a
regression in the existing game is a worse outcome than shipping without creative.

Three decisions inside that table are not obvious:

- **3× rather than more.** The animator clamps playback at 1.9×, so past roughly this the
  legs stop keeping up with the ground and the character skates. It is not _less_ because
  creative exists to cross the map and look at something, and a mode slower than driving
  there is not doing its job.
- **It multiplies `controller.speedScale` rather than adding a second multiplier.**
  Drunkenness already owns that property. Two independent scales on one speed is how a drunk
  creative character ends up moving at exactly one of the two rates depending on which system
  wrote last. Composed, a drunk creative character is still slower than a sober one.
- **Flight goes through `CharacterController`, not the mesh.** The engine is authoritative
  for position and the animator writes a pose on top of whatever the controller decided, so
  moving the mesh would be overwritten every frame — and would fight the animator rather than
  drive it. Vertical speed is _commanded_, not integrated: flight here is a camera you happen
  to be standing in, and momentum in the vertical axis only means overshooting the floor you
  were aiming for.

### `mayFly` is permission; flight is a thing you are doing

The first version of this table had a `flying` row and wrote it straight onto the controller
every frame. Entering creative therefore pinned the character in the air with no way to walk
around in it, which is not a mode — it is one posture. So the rule is now **`mayFly`**, the
mode says only whether you are allowed, and the taking off lives in `character/flight.ts`.

**Double-tap `Space` to take off. Double-tap again to land.** 300 ms apart, the ordinary
double-click threshold, which is what hands already expect; shorter and it fails for anyone
who does not mash, longer and a rhythm of hops up a staircase starts flying by itself.

**The first tap still jumps.** It would be tidier to swallow it until the gesture resolves and
it would feel broken — a jump that waits 300 ms to find out whether it was a jump is not a
jump, and the player takes far more hops than flights. The second tap converts the hop already
in the air into flight, which is also how it reads on screen: you jump, and then you keep
going up. Nothing has to suppress the second tap's own jump, because by then the character is
airborne and the controller already refuses a mid-air jump.

**A completed gesture is spent.** Without that, three taps inside one window read as two
overlapping pairs and toggle twice, so a mash lands you exactly where it launched you.

**Permission is re-checked every frame, not on the mode change.** `/gamemode survival` while a
hundred metres up has to bring the player down, and checking on the transition alone leaves
any future route into survival free to strand someone in the sky. Boarding a car cancels
flight for the same reason: the seat pose would otherwise lose to the flight clip.

The clip is `Flying.fbx` from the Basic Male Locomotion Pack, and it is **held**, not played
— `animator.hold('flying')`, the same mechanism as `driving`. Both are poses the controller
cannot describe in metres per second, so there is nothing for the gait to blend toward.

**`Space` no longer boards, which is what made flight simple.** It was jump, and enter/exit a
car, and then rise — three meanings resolved from unrelated state, and the mode-dependent
fallback to a `V` alias existed only to untangle them. Boarding is `E` in every mode now, so
none of that is needed: `Space` in the air means rise, on the ground means jump, in a car means
accelerate, and `V` is unbound. `edges.vehicleAlias` is gone with it.

Two smaller consequences, each of which was wrong once:

- **Flight does not raise `tookOff`.** That is the signal the runtime plays a jump clip off,
  and a character who flew away has not jumped.
- **Flight is exempt from the air-acceleration penalty and from the landing ramp.** 0.4 m/s²
  exists so a jump cannot be steered like a walk; left in, creative takes most of a minute to
  reach its own top speed. The 0.35 s landing ramp is the cost of an arc you could not steer
  out of, and a controlled descent has no impact to absorb.

Invulnerability is applied at `applyDamage`, the single choke point every source already goes
through — the car, the drunk drain, `runtime.damage()` — rather than at each of them, so a
source added later cannot forget to ask. Drunkenness itself is unchanged in creative: you can
still get drunk, still get the gait, and simply do not die of it.

---

## Driving

One car spawns at `(6, 4)` so driving is reachable without a spawn system. **`E` gets in when
you are within `VEHICLE_ENTER_REACH_M` of the body, and `E` gets out.** While driving,
`W` accelerates, `S` brakes, `A`/`D` steer, and `Shift` is the handbrake — Shift because
`Space` took the throttle, and a car has no use for a sprint. **`Space` accelerates too, and
spends the boost meter while it is held**: one gesture, "go as fast as this thing goes", with
`W` as the version that costs nothing. It reads the raw key,
never the latched sprint from accessibility: a handbrake is a momentary request, and a latched
one is a car that keeps drifting after your hand comes off.

### The boost meter

**Twenty seconds of boost, spent by holding `Space`**, worth 1.8× engine force and 1.8× top
speed while it lasts. `vehicle/boost-meter.ts` owns the whole rule and the prompt line is the
gauge, in seconds.

- **It is spent, not accumulated.** The first version charged while you drove — hold the
  throttle for twenty-five seconds and the car simply became faster — and that is not a
  decision: the fastest car was the one you got by doing nothing in particular, and it arrived
  whether or not the straight in front of you deserved it. A meter is full when you get in,
  empties only while you are using it, and using it on the wrong straight means not having it
  on the right one.
- **It refills at half the rate it drains** — forty seconds from empty to full — and it refills
  on foot too, because a meter that only recovered while driving would punish getting out.
- **An emptied meter will not re-engage until 4 s are back.** Without that floor it fires again
  on the next frame with a hundredth of a second in it, and a held key gives a boost that
  stutters on and off at the frame rate — the acceleration and the engine note both flickering.
  While it is locked out the prompt says so, measured against the re-arm level rather than the
  full meter: 100% there means the key works again, not that it is full.
- **It moves the tuning, not the speed.** `longitudinalForceN` tapers the engine to nothing as
  the car nears `maxSpeedMps`, so adding force near the top does nearly nothing, and writing a
  speed directly would skip drag, the grip ceiling and the zero-crossing guard at once. Raising
  the ceiling the taper measures against is the change that reads as more car, and every other
  rule in `vehicle-math.ts` keeps working untouched.
- **The gains are sized against drag, not against the number they multiply.** Quadratic drag
  sets the real top speed long before the nominal ceiling does: solving
  `engineForce·(1 − v/vmax) = 3.2v² + 90v` puts the stock car at ~27 m/s (61 mph) against a
  nominal 45, and the boosted one at ~44 m/s (98 mph). Anything below about 1.5× vanished into
  the drag term and felt like nothing at all. Both gains move together — top end alone is a
  boost that takes most of the meter to show up, engine alone is one that stops mattering four
  seconds in.
- **It boosts off the held key, not the resolved throttle.** The engine taper thins the throttle
  to near zero at exactly the speeds a player leaning on `Space` expects the boost to still be
  firing, so reading the output would switch it off when it is being asked for hardest. Braking
  does not cancel it either: what ends a boost is letting go, or running out.
- **Full is snapped, and `active` implies fuel.** A refill made of sixtieths lands a nanosecond
  short of full and never clamps, so `updateBoost` snaps within `1e-6` and returns its input by
  identity when nothing changed — otherwise a visibly full meter would allocate a frozen object
  every frame for the rest of the session, which is the shape of leak the ~0 MB/min budget
  exists to catch. The frame that drains the last sliver reports `active: false` rather than
  claiming to boost on an empty meter.

### The handbrake drifts

The handbrake used to be `brake: 1`. That is 20 kN against the footbrake's 20 kN — the same
force, on a worse key — so the control you pull to get the back end out stopped the car dead
instead. One second of it took the car from 20 m/s to 4.5.

It is its own channel now, and it takes **grip** away rather than speed. Three things happen
while it is held:

- **The grip ceiling goes up 2.5×**, so the nose comes round far further than the tyres
  should allow. Same steering, two and a half times the rotation: a 90° corner on full lock
  takes 0.88 s, against 1.11 s at the 1.9 this first shipped with and well over two seconds
  on grip alone. Past about 2.8 the slip angle saturates inside the first second and the
  extra gain buys a spin rather than a corner.
- **The direction of travel only follows the nose 28% of the way.** The shortfall accumulates
  as `slipRad`, the angle between where the car points and where it is going, and that angle
  _is_ the drift — the mesh is drawn on the heading and the position integrates along
  `heading + slip`.
- **Speed is scrubbed off by the slide**, not by a brake: `scrubForceN × |sin(slip)|`, so a
  car a few degrees out of line pays almost nothing and a car fully sideways pays a lot. It
  self-limits, since a slower car generates less yaw.

The handbrake **does not touch the throttle**, so power-through-the-slide works, and it does
nothing at all in a straight line — no yaw means nothing for the rear tyres to lose grip
against, which is also why it cannot spin a car that is not turning.

Slip is capped at 0.95 rad (54°), which is the line between a drift and a spin. Released, it
decays with a 0.26 s time constant — the car snaps straight while the input still feels
recent, because catching a slide has to feel like catching it. Held, the constant is 1.6 s,
which is what makes a slide something you steer rather than something that happens to you.

At `slipRad === 0` every expression in `vehicle-math.ts` collapses back to the bicycle model
exactly, so a car that never pulls the handbrake drives the line it always drove. There is a
test that asserts precisely that, because this changed how every car integrates position.

### Both pedals: a burnout, or a drift

R2 with L2, or `W` with `S`, is a third thing and not a sum of the two (`stepBurnout` in
`vehicle/vehicle-math.ts`). L2 or `S` alone still brakes and then reverses.

- **Standing still, the front brakes hold the car** and the driven tyres spin, with smoke, a squeal, the
  engine held near the top, a shake of the picture and of the pad. It does not creep, on a hill
  either. Steering swings the back round the front, slowly: a doughnut. Let go of L2 and it launches.
- **Moving, it is a power slide.** The back steps out as far as you steer, and steering the other way
  catches it. It loses a little speed all the while; braking alone loses all of it, straight ahead.
- Two fingers rarely pull evenly, so both triggers count as fully down at 60%, and nothing happens
  under 20%.
- It moves the car through the same step as everything else, so walls and roofs stop it as they always do.

The smoke is `vehicle/tyre-smoke.ts`, one draw call for all of it. A bike has no burnout.

### Walls hit back

**A building stops the car and throws part of the impact back at it.** Only the part of the
speed aimed _into_ the wall counts: head-on it is all of it, along a face it is none, and a
sideswipe still costs almost nothing and slides — a narrow street has to stay driveable.

The rebound is a fraction of what went in, and it scales with how hard you hit: **nothing
below 5 m/s, 5% just above it, 28% at 45 m/s**, squared in between. Three numbers, and each
one is a decision:

- **The 5 m/s floor is stability, not feel.** A car held against a wall on the throttle
  re-collides every frame, and any rebound at all down there is a car buzzing against a
  building at 60 Hz. Below the floor a wall behaves exactly as it always did: touch it, stop.
- **28% at 45 m/s** throws the car back at about 12 m/s — just past the 10 m/s it can manage
  in reverse under its own power, so the worst crash in the game is also the fastest you will
  ever travel backwards. It is unmistakably an impact and it is not a trampoline.
- **Squared, not linear**, so ordinary 15–20 m/s street bumps stay bumps. A linear ramp spends
  most of its range in the middle, which is where nearly every collision actually happens.

Above 45 m/s the curve holds rather than growing. 45 is the game's flat out; drunk driving
raises a car's own top speed, and a rebound that tracked the tuning would make the same crash
feel different for a reason the player cannot see.

Before this there was no restitution at all and a wall was glue: hit a building at 160 kph and
the car stopped dead, touching it, with nothing on screen saying anything had happened. Speed
is the only channel this model has to report an impact with, so it reports it there. Heading
is never touched — collision cannot turn the car, or it could fake a corner the body lean
would then animate.

**Reach is measured to the car's body, not its centre.** 1.6 m from the nearest point on the
oriented 1.9 × 4.4 m box, computed in car-local space. The earlier test was 3.5 m from the
centre of a 4.4 m car, so walking up to the bonnet — the obvious approach — left you 2.2 m
of bodywork short of a radius that only ever worked from the side. That, plus nothing on
screen naming the key, is why the car read as undriveable when the drive path itself was
correct end to end.

The seated character is **posed, not simulated**: the animator is pinned to the `driving`
clip via `hold()`, because anything that picks a clip from ground speed gets 20 m/s and
chooses a sprint.

The seat is at car-local `(0.35, -0.10, -0.15)`, and the negative `y` is the point. Measured,
not assumed: the seated pose stands **1.424 m** from root to crown — not the 1.07 m the offset
was first sized against — while the glasshouse runs 0.70 m to 1.40 m with the roof panel above
it. A root at 0.2 m therefore put the crown at 1.62 m, through the roof, which is exactly what
it looked like. Mixamo authors `driving` as though the seat surface were the character's root,
so the root _is_ the seat, and this car's cabin sits lower than a real seat height. Dropping to
−0.10 m puts the crown at 1.32 m with clearance and the feet below the road, where the ground
plane hides them.

**The car owns its road height, and until it did, the height was thrown away every frame.**
This is the "the car spawns under the map" bug, and it had nothing to do with spawning. It had
two halves and only fixing both fixed it.

The first half is that car-local was being used as a world height: the driver's `y` was set to
the seat offset alone, and the driving camera focused on `y = 0`, so both were pinned to the
frame origin however high the road was. In the Mission that is a metre or so underground; in
San Francisco, where a street can be eighty metres up, it is the camera under the terrain
looking at the black underside of the city with a driver inside it.

The second half is why adding the car's height to them did not help. `applyPose` inside
`vehicle.ts` wrote `position.set(x, 0, z)` — a hard zero, on the reasoning that there was no
terrain and no suspension — and it runs on every `update`, `reset` and `park`. The runtime
probed the street and assigned the result at the **bottom** of the frame, so the next frame's
`car.update` zeroed it again _before_ the seat pose and the camera focus read it back. The car
mesh was drawn on the road; everything reading its transform that frame got `0`.

The height is that of the drawn road under all four wheels (`vehicle/road-surface.ts` in the city), and
`vehicle/stance.ts` turns the four into a height and two slopes, so the car and whoever is in it tilt with
the hill. Walking still uses the 2 m grid of `ground.bin`, which stands a little over the street.

So the height now belongs to the vehicle, as a `groundY` property whose setter writes through
to the transform, and `applyPose` places the car on it instead of on zero. The runtime probes
and assigns it **before** `car.update`, not after. One owner, one place it can come from, and
nothing downstream can read a stale zero. The cost is that the height is sampled where the car
was rather than where it ends up — a third of a metre of lag at 20 m/s, on a placement that is
already an approximation.

The probe is `drivableHeightAt`: the merged ground bucket only, never a roof, or clipping a
wall snaps the car up to roof height and draws it through the building on the way. It runs
outside the mode branch, because a car left at its Mission height while you drive it around
San Francisco is a car driving through the hills at a constant twelve metres. Stepping out
lands on `groundHeightAt` beside the car rather than at zero, and the follow camera clamps to
0.4 m **above its target** rather than 0.4 m above the origin.

### The cabin is a room

You can see in, so there has to be something in there. The interior is a few additions to the
shell buffer, all vertex-coloured, so the car is **still three draw calls** — nothing below
adds a material.

- **A hollow body.** The bodywork is a skin stretched over cross-sections from tail to nose, with
  the wheel arches cut out of it, so the cabin is an open space rather than solid bodywork with
  windows painted on. Its floor is `PALETTE.carCabin`, near-black. Two seats and a dashboard
  stand on it.
- **A liner**, wound **inward**. Reversing a solid's winding turns it inside out: with
  `side: FrontSide` you see its far walls and the near ones cull away, which lines the cabin
  for twelve triangles instead of a second geometry drawn with `BackSide`. Without it you were
  looking through the near window, through the far window, and out at the street. Its walls
  repeat the glasshouse's tumblehome and screen rake, because a liner with vertical walls sits
  inside the glass at the belt line and _outside_ it at the roof — a black band across the top
  of the doors. A test asserts that containment at every height.
  Seen from inside, its near walls would be all there is, so it is the end of the buffer and is
  left off while the camera is in the cabin, as it is with the phone out at the wheel.
- **A steering wheel**, 52 triangles, placed on measured hand positions: the `driving` pose
  holds both hands at the same height, which is 9 and 3 o'clock, so their midpoint is the
  wheel's centre and half their separation is its radius. It is **static** on purpose — the
  clip is a single looping pose, and a rim rotating inside two motionless fists looks worse
  than one that does not turn.
- **An underbody skirt**, from `y` 0.01 m up to the cabin floor, closing the ground clearance. The sills
  stop at 0.25 m but the shins run up from the road through 0.34 m, so from any low angle
  you were looking straight under the sills at a pair of legs. It is inboard of the tyres at
  0.66 m half-width — anything wider passes through the middle of all four wheels — and still
  blocks every ray that could reach the legs, because a ray shallow enough to get under the
  sill has to cross that plane below 0.27 m to do it.

The belt line came **down** to 0.70 m to make room for all of this. The driver's hands measure
at 0.78 m, so at the old 0.82 m the wheel and both fists were buried inside opaque bodywork.

**Anybody fits, in anything with a seat.** The clip was made for one body, and the character creator makes them
taller, wider, bigger in the head and puts a hat on top. `vehicle/seat-fit.ts` puts the hips on the
seat, the feet on the floor and the hands on the wheel, and whoever is still too tall slides down and
leans back until the hat clears the roof. Somebody small sits up instead. It measures once per body
and car, and after that turns a few bones a frame. Each car's room is a `Cabin`: `OWN_CABIN` for
yours, `CABINS` in `traffic/handling.ts` for the ones on the street. `vehicle/seat-fit.test.ts` holds the
ends of the creator's range against four of them. Nobody is drawn behind windows you cannot see through.

**The glazing is transparent**, at 45% over `PALETTE.carGlass`, so you can see the driver. It
is, with the tyre smoke, a deliberate exception, and there should not be many more: transparency leaves the
opaque pass and gets sorted per object, which is both slower and wrong when two transparent
objects interpenetrate. It buys one thing here, and that thing is the whole point of a chase
camera pointed at a car.

Mechanically that means the shell is **two meshes, not one** — glass-coloured faces are routed
into a second buffer as they are emitted, since a material is per-mesh and a side of the
glasshouse is one plane whose pillars are bodywork and whose panes are not. A car is three draw calls.
`depthWrite` is off so the glass never occludes the character behind it; depth _testing_ stays
on, which is what still hides the far window behind him. The glass does not cast a shadow — the
depth pass has no notion of alpha, so it would print a solid black cabin on the road under a
car whose shell already casts one.

**The lean is applied to one node, and the glazing hangs off it too.** Cosmetic weight
transfer — roll into a corner, pitch under braking — goes on `mesh.tilt`, a group holding the
shell _and_ the glass. Applied to the shell alone, the car leaned and the windows stayed
level, and visibly slid out of the bodywork in every corner. The
wheels stay on the root, below the lean, because they stay on the road. Nothing is applied to
the root but heading: a lean that fed back into the collision box, the camera target or the
next integration step is a lean that oscillates.

**A driven car has its lamps on after dark; a parked one is dark.** They are faces in the shell with a
per-vertex `lamp` weight that `render/city-shader.ts` adds as emission. They cast no light.

**`enteringCar` and `exitingCar` are not played yet**, so they are not shipped. They are walk-up-to-the-door
animations, not sit-downs, so the pose is wrong even now that the root motion is gone (see
_Root motion_ below). Entering and exiting snap for now.

## Story Mode and work in the city

`docs/CAREER.md` is the spec: the calendar, the ladder, rent, the story, the company at the end and
where the companies on the map come from. What the player does with it:

- **What can be gone into looks it from down the block, without a word** (`career/entrance.ts`). Every
  office has a round coloured roof over the pavement, a lit room behind the glass, a mat, two pots and
  a sign across the pavement with one large shape on it. Colour and shape belong to the building and
  are nobody's logo. Home has the same under a pointed roof, with a house. A shop has its painted front
  and a hanging board. A door that is only painted on a wall has none of these. The entrance follows the
  pavement on a hill, and hydrants and meters keep out of the way to it (`world/doorways.ts`).
- **A door with a company behind it** leads to a lobby with a directory. The elevator goes to every
  floor that is open to the player, and says of the others what is missing.
- **An office looks like what the company does**: vaults and counters, pinned pictures, bikes, denim, a wall
  of lamps. The lobby and the front desk have its colour.
- **At Discord there is a tournament** on the big screen at the back. It can be watched from the sofa, or
  joined with `E` or triangle: one paddle each, first to three, three rivals up to the cup. `W` and `S`, the
  arrows, the mouse or a stick move the paddle. The room cheers. Nothing is won but the cup, and the
  crew remembers it. Escape or circle puts the pad down; nothing else does in the middle of a game.
- **The person at the front** says what the company does, who it is for and whether it is hiring,
  and is who to ask for work. The player's own desk is where a shift begins. What is said depends on the
  trade, the company, the hour and who has been there before, and people at their desks have a word or two
  about theirs (`career/office-talk.ts`).
- **Three kinds of work.** Reading changes on the laptop, a support queue against its customers'
  patience, and rounds with a parcel to real doors in the city, on foot or driving. Each trade has
  shifts of its own, and they take turns with ordinary ones (`content/companies/work/`).
- **A life science company is a lab** (`career/lab-room.ts`): coats by the door, a glass wall, benches with
  bottles and microscopes, a hood, freezers at -80 and a robot that sorts racks while anybody is there
  (`career/lab-arm.ts`, one draw call). The jobs, the three kinds of work, the interview and what people
  say are those of a lab, and the shift begins at a bench.
- **The phone** (`P`, `8`, its tile on the item bar, or Create held for a moment) is held up in a hand
  and looked at through the player's own eyes, on foot, at the wheel and as a passenger. The street
  goes on around it. On foot you can stroll; a car rolls gently to a stand and can be steered and braked.
  It cannot be out during a fall, a fast flight or just after a blow, and goes away by itself then.
  The view is in `camera/phone-view.ts`, what is left for the legs and the wheel in
  `runtime/phone-in-hand.ts`, the shell and its apps in `career/phone-*.ts`.
  Its home screen has Messages, Maps, Companies, Jobs, Camera, Photos and Settings, in Online Mode Friends,
  and in Story Mode Bank, Calendar and My company. An app grows out of its icon and shrinks back into it
  (`career/phone-motion.ts`: transforms and opacity only, and nothing at all with reduced motion). `Q` and `E`, the numbers, or L1 and R1 change the app, `Escape` or
  Circle goes back and then puts it away. Create tapped is still the map.
- **The hand is the player's own**, drawn in `career/phone-drawing.ts`: the skin they have now, and the
  sleeve they wear now, or a bare arm under a T-shirt. It asks for the look again while it is out, so a
  change of clothes shows.
- **The light on the phone is the light of the place** (`career/phone-light.ts`): the hour, where the sun
  stands against where the camera looks, and indoors. It is a few CSS custom properties (`--gph-*`) for
  the hand, the frame and the reflection on the glass, looked at five times a second and written only
  where one has changed enough to see. In the dark the screen lights the hand.
- **What the phone sounds like** is made in code (`audio/phone-sound.ts`): a tap, a page, a message sent
  and come, a mark, a no, and three rings, each a little different every time and all under the volume
  of the interface. One press makes one sound.
- **Messages** (`career/phone-messages.ts`, `career/phone-talks.ts`) has a conversation for each person in
  the story, with the answers the rules offer under it. In Online Mode it has **Everyone**, which is
  the chat that `T` opens, and places, which are sent as `Name @x,z` in an ordinary line of it
  (`gameplay/place-text.ts`) and shown as a card that leads there. Now and then the city writes too: an
  invented company that was visited, a café that sold a coffee. Once from each, never twice in five
  minutes, and real companies never (`career/city-messages.ts`). The bell in a conversation silences it;
  what comes is still there to read.
- **The round button in Messages begins a message**, in Online Mode: choose a friend in the room, or
  Everyone. A conversation with one friend is between the two alone, keeps its own unwritten line and its
  own count of unread ones, and drops in like any other. When the friend has gone it stays to be read and
  says so. With nobody in the room there is a picture and Invite. Nothing of it is kept after the visit.
- **What has come drops in from the top**, on the phone while it is out and under the compass while it is
  not (`career/phone-notice.ts`). What friends say is over the street already and is not said twice.
- **Maps** (`career/phone-places.ts`) is the big map in the hand: the same search, waypoint, stars and home.
  Its round buttons are Home, the room and the work of the story, and every place with a star. A place
  shows its distance and the way first, and Go sets the waypoint and puts the phone away. A star can have
  one of twelve pictures, and any address can be Home, or where you stand, for whoever cannot type.
- **Jobs** (`career/phone-jobs.ts`) is the player's work. **Your work now** is first, with what is on the
  desk and the way there, or an empty place while there is none. Under **Jobs for you** are the few that
  can be had next, those already asked for before the others. It has a card a job, with its steps as a row of pictures and how you stand
  with them as a stamp. A row of round buttons shows one kind of company only. The plate on a card is the one the game hangs at that door, never a real logo.
- **Settings** has four wallpapers and the ring, kept with the silenced conversations in `upstart.phone`.
- **Companies** (`career/phone-startups.ts`) is the directory of the city: every company, by what it
  does, as a list or on a map, by pay, distance or name, by kind of company and by who is hiring, with
  a search. A briefcase beside the pay says there is work, and the open row says which. A press sets the waypoint. What a row says about work and pay is
  worked out by `packages/game/src/career/startups.ts` from the rules of hiring themselves.
- **Camera** takes the picture out of the frame the game has just drawn, so there is no second one.
  On a controller R2 is the shutter, one picture a pull, and L2 zooms (`input/trigger-pull.ts`).
  It zooms, has four films (`ui/film-looks.ts`) and turns round for a selfie with four poses
  (`character/selfie-pose.ts`). Landmarks are stamped on a picture they are in, the bridge too
  (`world/photo-marks.ts`). **Photos** keeps the last twelve in this browser and nowhere else
  (`ui/snapshot-album.ts`); a right-click on one saves it.
- **The card top left** has no card behind it. Pale letters stand on the city, and step back a few seconds
  after something new, so the street is what a player sees. It has the day, with a dot filled for each part of it used up, the sun or moon where it stands in the game's own sky (`career/day-dial.ts`), the
  clock, one short line for what to do now with its distance, and the money beside how much of the
  next rent is saved. What has just happened appears under it for a moment.
- **Online Mode has the same work** without days, rent or a story: pay goes into the ordinary wallet,
  and good shifts open better paid work and more buildings.
- Nobody flies in Story Mode.

## Neighborhood story

The older story, reached from the slip under Story Mode. `story` in the code and in addresses.

You have just quit your job. You have a laptop, no money and a cousin, and a table to work at costs
one latte. Thirteen chapters later the company you started is worth a hundred million dollars, and you
decide with your co-founder, Ingrid, what happens next.

| #   | Chapter                   | About                                                              | Worth after |
| --- | ------------------------- | ------------------------------------------------------------------ | ----------- |
| 1   | Six dollars               | Earning a latte: a parcel by bike, trash bags for Barbara, or cans | $0          |
| 2   | Table for one             | The café and the first website                                     | $40         |
| 3   | Works on Ingrid's machine | Finding somebody by description; the idea, the race for chairs     | $100        |
| 4   | Please clap               | Selling: say what matters to each of three neighbors               | $1,200      |
| 5   | The cloud is in the trunk | Driving a server round before its battery dies                     | $25,000     |
| 6   | Sincerest flattery        | Tailing a copycat, then chasing him                                | $60,000     |
| 7   | Other people’s money      | A bike race to an investor, and whose money you take               | $2M         |
| 8   | Ship it                   | The launch: fast or careful, then flyers against the clock         | $8M         |
| 9   | Culture fit               | Three interviews, one job                                          | $20M        |
| 10  | Everything is on fire     | An outage, angry customers, and whose fault it was                 | $45M        |
| 11  | Everybody shows up        | An office on the empty lot, and the party                          | $70M        |
| 12  | The hundred million       | To SFO with the papers: ticket, security, gate                     | $100M       |
| 13  | What happens next         | The last decision, and the scene that follows from it              | $100M       |

**Decisions.** Eight, saved as `choices`: `product`, `split`, `rival`, `money`, `ship`, `hire`, `blame`
and `ending`. They are answers given to a person, and they change later steps (`when` in the script),
who turns up, what you own and what the company is worth. The rules are in `gameplay/company.ts`. A
bonus never goes below zero, so every path is worth at least $100 million before the last chapter.
`split`, `ship` and `blame` also decide whether Ingrid is warm or cold towards you by the end.

**Endings.** Stay together, go separate ways, sell, or give it to the neighbors. Each has its own
scene. Seen ones are kept, and the pause menu then offers "Choose another ending".

**The card top left** shows the chapter, the objective, how far or how many, and the time if there is
a limit. It never quotes anybody. What you must know is in the objective; what people say is in the
conversation panel. After half a minute it adds one line of help. It has no plate either and steps back the same way
(`hud/objective.ts`). An amber column marks the place, and
the compass at the top of the screen points to it: see _The map_. What the company is worth is shown on
the card between chapters and on the laptop.

**Money.** The story has its own wallet, `upstart.story.wallet`, and it starts at $0. Neither that of
Story Mode nor that of Online Mode is touched. When a step needs a purchase you cannot afford, the objective becomes "Earn", and the
same three ways are open again, so spending it all is never the end. Chapters pay.

**Being caught out.** The server, the chairs, the bike race, the flyers and the run to the outage are
timed; running out restarts that step. So does being noticed or losing the copycat, or letting him
get to the end of his route. Dying puts you back at the last checkpoint. A lost car or bike is put
back near you, and used-up items are topped up, always into one of the quick slots: a snack moves to the bag if
your hands are full. A step that waits for somebody moves on by itself
after two to four minutes beside them, with the usual answer if there was a decision in it. The pause
menu can restart the step or skip the chapter.

**Saves** are in `localStorage` under `upstart.story`: the chapter's name, best times, choices and
endings seen. Older saves move to the chapter nearest in the new story with the usual choices filled
in, and a finished one starts again from the beginning, with its best times gone. Story mode is
offline only.

**Two worlds.** The airport is not in the Mission bake, so its steps have no marker: the card says
what to find. Waiting at the light in the lane sends you there, and so does any other way of going.
If you are in the wrong world the story pauses, clock and all, and the card says how to get back;
"Restart this step" also takes you. Resuming the airport chapter starts it in the Mission again.

**Chapter 11 has a real party.** Eight guests, Lupe and Gus among them, arrive while you bring
the errands back, with string lights and balloons; the ice, the speaker and the chairs appear when
you do. They dance, look at you when you are near, and cheer when the piñata bursts and when you
jump. The party goes on, off the clock, until you head home up the lane.
The guests are scenery: not networked, not solid and not punchable, and they step out of your way.
Everything keeps clear of what you have built, and is freed when you walk away after the ending,
start again or leave the mode. Who comes is in `gameplay/story-party.ts`, the rest in
`world/party*.ts`. The packs have no dance clips, so `world/party-dance.ts` aims arms and spine over
a standing one.

People you met queue in the lane for it, which ones depending on what you decided. They belong to the people layer, like
everybody a step puts on the street (`people` in the script, `StoryView.people` to the layer).

The chapters are data in `gameplay/story-script.ts`, and the doors in `gameplay/place-sites.ts`,
which the shops share. A step waits for something the player did (`StoryEventKind`), whichever layer
it comes from. `story-route.bake.test.ts` fails if a spot
ends up inside a building, off the road or out of reach after a new bake.

## People

`people/`. There are 32 named people with their own faces, clothes and things to say, and passers-by
who say one line. About twelve are on the street around you in the Mission (eight at night) and six
in the city, appearing out of sight and forgotten once they are far behind.

- **Talking.** Triangle or `E` within 2.3 m. Lines appear one at a time; answers are chosen with the
  D-pad, the arrow keys or their numbers. Walking away ends it.
- **They speak gibberish.** Everybody but the player says cheerful nonsense syllables, made in
  `audio/gibberish.ts`; see _Sound_. The text appears in time with it, and skipping a line stops it.
- **They remember** how often you have talked, what you told them, and whether you hit them.
  `localStorage`, `upstart.people`.
- **They react.** They jump out of the way of your car or bike, fall over when hit, get up
  again and hold it against you. Punched, most of them fight back (see Fist fights). Nobody dies.
- **Everybody else has a face too.** Parks, piers and beaches are full of simple figures, one mesh for a
  whole place. The nearest ten within 27 m are played by full bodies in the same clothes, place and pose:
  they blink, look round, have a line about what they are doing, and mind being bumped or hit. Afterwards
  they go back to their blanket (`people/step-in.ts`, lines in `people/extra-lines.ts`). The bathers of
  1896 have no such body and talk as the figures they are.
- They walk on the Mission's own pavements (`people/mission-walks.ts`), wait at kerbs and stop to talk
  to each other. Traffic waits for them.
- **They look where they are going.** A few times a second each of them feels the next 1.4 m for walls,
  steps and houses, goes round what is there and stays with the side they chose. Whoever still ends up
  against something for half a second stands a moment, turns round and goes another way, and nobody's
  legs walk on the spot. `street-life.test.ts` walks whole crowds past houses and stoops and times it.

The lines are data, in `people/cast-*.ts`. `street-life.ts` decides who is where, `body.ts` draws them,
`talk.ts` holds the rules of a conversation and `dialogue-panel.ts` shows it. The story, the shops and
the airport ask for particular people through `host.stage`.

## Home

A house with bays on Valencia Street, the same place in Online Mode and Story Mode
(`packages/engine/src/home/`). Whoever chose another Home on the map keeps it.

- **The door** wants a code, **1234**. Nothing outside shows it: it is in the landlady's message on the phone,
  and on a yellow note from the landlord in the corner while the keypad is up. In Story Mode the note also says
  what the next rent is and by when. HOME stands over the keys. After a wrong try the key to press next glows. The keypad is as
  large as the screen while it is used, with keys, mouse or pad, and asks every time.
- **Two flights of stairs** lead to the flat on the third floor. The fire escape at the bay window is the
  quick way down. Missed rent leaves less in the flat (`home/flat.ts`).
- **The flat** is some 37 m² (400 square feet), cut up in `home/plan.ts`. Straight ahead of the front door is the
  bathroom, whose door opens by itself: a tub under a window with Twin Peaks and Sutro Tower in it, by the
  hour. On the left is a tiny kitchen of its own under a beam. On the right is the room with the bay window, a desk
  and a little bed, and a cat asleep on the window seat while the rent is paid.
- **Cooking** is free. At the stove you pick curry, ramen, pancakes or pasta, then chop, stir, and take the pot off
  while the ring is green. That earns a star; too early or too late is still dinner. One button does all of it
  (`home/cooking.ts`, `home/stove-panel.ts`). Eating makes well.
- **The record player** plays slow lofi, written bar by bar in code (`home/lofi.ts`). It is on when you come in, and
  you can turn it off. It is softer through a wall and stops for the pause menu and for sleep. After missed rent
  it is a small radio, and later there is none.
- **Sleep** makes well and sober. In Story Mode it ends the day. In Online Mode it puts only one's own
  clock on to 8 in the morning; when the real one gets there the two are one again, without a jump
  (`home/own-clock.ts`), and a reload remembers it. Nobody sleeps while wanted, and friends in a room keep their hour.

## Money and shops

You start with **$240**, kept in `localStorage` under `upstart.wallet`. Story mode has its own wallet
and starts with nothing. The laptop earns money, and the corner store pays $2 for a can; shops, rides
and tickets spend it. Only a fine can take it below nothing: see _Being wanted_.

| Shop          | Where                     | Sells                                           |
| ------------- | ------------------------- | ----------------------------------------------- |
| Cold Start    | 16th and Valencia, corner | Coffee and food. Seats where the laptop opens   |
| Runway Market | Across Valencia from it   | Food, drinks and building kits                  |
| Down Round    | 16th, near the lane       | Clothes. What you own stays, `upstart.wardrobe` |
| Raw Data      | Under Home, on Valencia   | Sushi, on a board and eaten with chopsticks     |

Three shops round Valencia Street can be gone into as well, in Online Mode and Story Mode. **Arizmendi Bakery**, a bakery
its workers own, near 23rd, sells rolls, bread and the pizza of the day by the slice. **Dumpling Story**, near 18th, folds
dumplings behind glass and brings them in a steamer to the table: lift the lid and eat them one at a time.
**Garden Creamery**, at 20th and Lexington, is a small pink ice cream shop that is packed at every hour of the day and
night. The line goes out of the door and round the corner, and it moves. You do not have to stand in it: walk up to
the door and whoever is next waves you in. Pick one of 21 flavours, in a cone or a cup, and eat it as you walk.
From Home it is left along Valencia to 20th and then right.

**Eighteen restaurants** are open in both modes, in the streets their real namesakes are in, each with a room of its
own. On Valencia are Udupi Palace, Aditi, NTR Biryani and Cafe Ethiopia, and Panchita's Pupuseria is near 16th. La
Taqueria is in the Mission, Kasa in the Castro, Besharam in Dogpatch, Shalimar and Brenda's in the Tenderloin,
Pinecrest Diner by Union Square, Swan Oyster Depot on Polk Street, Liguria in North Beach, Boudin at Fisherman's Wharf,
Marufuku in Japantown, Burma Superstar in the Richmond, Kevin's Noodle House and Thanh Long in the Sunset.
Sit down at a table and order there, or order at the counter: the menu is drawn, the waiter carries the dish over, and
`E` or triangle eats it bite by bite. A meal heals more the dearer it is, 50 at the most, and at full health it is ticked off by name
(`gameplay/meal.ts`). To go, a hot or soft drink is a cup, and only beer and wine go to the head. In every room there
is one thing to do that costs nothing: spread a dosa, shuck an oyster, feed the sourdough, play the jukebox. They keep
hours. A few only open in the evening, and one closes at one o'clock. The front stays where it is, dark and empty, and
the door says when it opens.
Restaurants have a filter of their own on the map and are found by name or by what they cook.

**Gus's Community Market** is at 1101 4th Street in Mission Bay, in Online Mode and Story Mode, and it is dear. You serve
yourself: walk up to a shelf, look at the chalk sign while the price climbs, and `E` or triangle puts one in
the basket. The same button puts it back. At the till every line can still go back, the sum climbs as it is
rung up, and it is paid in cash or on a plan: four payments, all of them today. Whoever cannot pay is given a
grape. Then comes the receipt, a metre of it. Going out with a full basket costs nothing, the things are back on their shelves.
Food goes in the bag as food, juice and oat milk heal on the spot, and the ice has melted.

There are more cafés, in the Mission and in the city, each with its own room, people and menu.
All of them sell the same **$6 latte**.

They are always open, in every mode. **Walk at the door**: it swings open and you go through, with half a second of dark. You keep
the direction you were going in, both ways. Triangle or `E` at the door does the same, and at the counter
opens the shop. If something has been parked at the door meanwhile you come out beside it.

A room is built 120 m under its own front door when you come within 25 m of it, and is only drawn while
you are in it, so the street above stays loaded. Indoors you cannot fly, get into a car or reach
anything outside. Dying or a trip takes you out. **Bring the car
here** is only in the menu outdoors.

The camera stays inside the walls and under the ceiling (`places/room-camera.ts`) and, while you sit, short of lampshades: a
lamp at the height of a head goes in the room's `hung` list, which `pendant` does by itself. Put no shelf
on the wall behind a chair that stands against it. The room is painted again when it gets dark outside.

**City Hall can be gone into** in Online Mode and Story Mode, up the steps on Polk Street or from Van
Ness, through the same kind of door. Both lead into one hall under the dome, so friends meet there; you
come out where you went in. The stairs go up to a gallery that runs all the way round. A couple is
being married on them: the button throws confetti, and they laugh and the photographer's flash goes.
At the desk on the left it gets a paper stamped, which is a toy and changes nothing in a career.
Outside, Civic Center has its clipped trees, flags, two playgrounds with hills to run over, a market on
the Fulton mall, and the people to go with them (`civic/`).

A café is one file, `places/cafes/<id>.ts`, loaded when somebody comes near. `places/cafe-registry.ts`
lists them; a slot without a file has no door and no pin. Prices of the shops are in `catalogue.ts`.

Which wall a café hangs on is worked out from the city's own files and kept in `places/cafe-doors.ts`.
**After anything that moves a street, a wall or the ground, run**

```
node scripts/places/place-cafes.mjs           # moves the doors that no longer hang right
node scripts/places/place-cafes.mjs --check   # only says whether they do
```

### Famous places

Five sights of the city can be walked into, in Online Mode and in Story Mode, always open and free. The
doors are shop doors: the same light, mat and sign, walk at them or press Triangle or `E`.

| Place               | Inside                                                   | The button                               |
| ------------------- | -------------------------------------------------------- | ---------------------------------------- |
| Ferry Building      | The market hall, and by the back door the piers          | Taste something at each of six stalls    |
| Coit Tower          | The painted lobby, the lift, the open gallery at the top | The lift, up and down; a coin telescope  |
| Palace of Fine Arts | No door: the dome, the colonnade and the lagoon          | Feed the swans; whistle under the dome   |
| St Mary's Cathedral | The church under its cross of coloured glass             | A chord on the organ; light a candle     |
| Oracle Park         | The walk behind the seats, the seats, the field          | Bat; start a wave; taste at three stalls |

- **The top of the tower and the ballpark are in the real city**, not in a room under it. The parapet and
  the fences are solid, so nobody falls out.
- **Batting is one press at the right moment.** Within 0.12 s of the ball arriving it is out of the park
  and into the cove, within 0.27 s it is in play, otherwise it is missed. The scoreboard counts.
- **A taste costs nothing and changes nothing**: a bite, a sound, crumbs.
- **The light in the church follows the sun**, in place on the floor and in colour, and the clock on the
  Ferry Building's tower shows the game's time. The lagoon mirrors the Palace (`sights/mirror.ts`).
- A round of bread, a chord or a hit is seen by whoever did it: friends in a room are not told.

### Chinatown

From the green-tiled gate at Grant and Bush to Broadway, in Online Mode and Story Mode: lanterns over Grant, dragon lamps,
shops on both sides, crates of vegetables on Stockton. The button does one thing with whoever stands there.

- **Portsmouth Square** has card players until nine in the evening, a tai chi class until six, and a lion, asleep beside its drum. It
  dances by itself now and then, or for $2 at once. While it dances it eats: a lettuce is $3, and it comes
  back out as leaves, which is luck.
- **A man with an erhu** sits on Washington Street below Grant. He plays while there is somebody to hear it.

Nine places have a door, a menu, seats and one thing to do:

| Place              | Street             | The button                                                 |
| ------------------ | ------------------ | ---------------------------------------------------------- |
| Yee's Roast Duck   | Grant near Pacific | Pick a duck and chop it; half or whole comes with pancakes |
| New Asia           | Pacific            | Lift the lids on the dim sum cart                          |
| Sam Wo             | Clay, until late   | Ring for the noodle lift, send it back with a note         |
| Golden Gate Bakery | Grant near Jackson | Pull out a tray of egg tarts, and nudge it                 |
| Utopia             | Grant near Clay    | Turn the clay pot before the crust burns                   |
| Long Noodle Room   | Waverly Place      | Pull the dough in two, eight times                         |
| Z & Y              | Jackson            | Five dares in chilli. The room goes red; milk helps        |
| Vital Tea Leaf     | Grant near Pine    | Pour from as high as you dare                              |
| Fortune cookies    | Jackson, near Ross | Buy one hot, fold it, break it, read it                    |

### Salesforce Park

The park on the roof of the Transit Center is open and free in the free city, day and night. A gondola goes up from the
corner of Mission and Fremont Streets and escalators from the hall; both are taken with the button, and
both go down again. The parapet is solid. First and Fremont Streets run under the building.

### The Golden Gate Bridge

The bridge can be walked and driven, from the toll plaza to beyond the north tower. The map puts
people down at the head of the east walk.

- **The railings hold.** Nobody walks or jumps off by accident, though one can climb over the low rail to the road,
  and somebody who flies can leave as they like. Under the south tower the walk goes round the leg.
- **Cyclists ride both walks**, more of them on the ocean's side, and people walk and jog there, more on the city's:
  up to 220 at noon, a handful at night. Visitors on hired bikes ride in small groups, and some stop in the corner at a tower
  for a picture. Whoever comes up behind you rings the bell, those in jerseys from further off. Everybody keeps to the right, goes round whoever
  stands there, and waits at the towers for those who come the other way. Whoever stands still can be spoken to.
- **Three coin telescopes** (`E` or Triangle), two at the south tower and one in the middle, look at Alcatraz and the
  city. Any step puts them down.
- **Fog blows through the cables** from about six to half past nine, in the morning and in the evening. The rest of the
  day the air is clear, and the city is in sight from all of the walk.
- **North of the north tower the fog is thick** at any hour. One can go on into it and look back at the tower.
- The tyres knock on the joints of the road, a ship passes below and sounds its horn, and the foghorns answer in fog.

### The bridge over 101

A blue footbridge leads from San Bruno Avenue over the eight lanes of US-101 and down a loop to the foot of 18th
Street. It can be walked, cycled and driven with anything narrow enough.

- **The fence holds.** Nobody walks or jumps off it, and the traffic below is out of reach.
- People cross it on foot and by bicycle, and one stands and looks at the city.
- **The freeway drives.** Its cars brake for whoever stands in front of them. Being hit by one costs health.

### The Embarcadero

From the ballpark to the cruise ships the waterfront is built up on both sides: the brick blocks and towers of
Rincon Hill behind the bow and arrow, the houses of South Beach, the halls on the piers, and date palms along the
road. The houses and halls are solid, and so are the stems of the palms.

### Mission Bay

The new quarter between Mission Creek and Mariposa Street: labs, the campus, the arena, a dock of floating homes
and a boat yard. All of it is open, day and night.

- **The T runs in the middle of 3rd and 4th Street.** `E` on a platform is a ride for $3, and the button again gets
  off at the next stop.
- **The arena's plaza**: a hoop to shoot at (three in a row and somebody notices), pretzels for $14, and a big
  screen. Fans in blue and gold come at five.
- **By day** there are scientists with badges, joggers, prams, dogs and scooters, lunch on the campus lawn, and
  kayaks on the creek. The anglers at Agua Vista are there at any hour.
- The docks of the floating homes and of the boat yard can be walked on.

### The freeways

I-80 from US-101 to the Bay Bridge, I-280 to King and 6th Street and the Central Freeway to Octavia stand on columns over the
city. Every ramp can be driven, up and down, and the streets go through below.

- **The traffic up there is heavy and fast**, in both directions. Its cars brake for whoever is in front of them. A touch from
  behind costs only the difference in speed.
- **The Bay Bridge can be driven and walked, as far as Yerba Buena Island.** Out on the lower deck, back on the upper one, five
  lanes each, with rails nobody falls over and the bay below.
- **On the island the road goes round in a loop** from the lower deck up to the upper one, past the lookout. The tunnel to
  Oakland is being dug again and shut, with barriers, cones and a digger that is asleep. Nothing is built beyond it.
- **The lookout** has bays for cars, benches, a coffee cart, telescopes (a gull has one) and the skyline. A click on the big
  map on the island, or on the water between it and the shore, lands there in Online Mode.
- **The police come up too**, from behind on the same road.
- Below are fenced parking lots, a skate park, a dog run and a lot full of self-driving cars. What is parked there cannot be taken.

### Golden Gate Park

The park can be walked from the Panhandle to the ocean, and its great places are on the map, each with a
drawing of its own. John F. Kennedy Drive is a promenade: people walk, jog, skate and cycle on it. All of it is
open and free, day and night, except tea ($4) and a pedal boat ($5).

- **Go in and up**: the Conservatory of Flowers is a warm room with giant lily pads; a lift goes up the tower
  of the de Young and one to the living roof of the Academy; the drum bridge can be climbed; so can the gallery of
  the Dutch windmill.
- **The button**: toss a coin, have tea, feed koi, ducks and squirrels, take out a pedal boat, ride
  the carousel, borrow skates, drum on Hippie Hill, throw the disc for a dog, steer a model boat, throw hay to the
  bison, smell the roses.
- **By the hour**: a band plays in the shell from noon to four, mist lies in the hollows before sunrise and is gone
  by nine, coyotes come out after dark. The people go home in the evening.
- **Each bison goes by what it wants**: to graze, to lie down, to roll in the dust, to scratch, to be near the
  others. Hay brings them to the fence.
- Friends in a room each see their own people and animals.

### Pier 39 and Fisherman's Wharf

Both are on the map: a sea lion and a ship's wheel. Open and free, day and night, in every mode in which
the city is open.

- **58 sea lions live on the floats west of the pier.** Each goes by what it wants: warm, dry, rested, left
  alone. So they sleep in heaps, bark, scratch, quarrel, slide in, swim, leap and climb out again. They are
  heard before they are seen, less at night. Step onto a float and they are gone; they come back.
- **The button**: ride the carousel and the great wheel, get off again, buy a crab or chowder in a
  bread bowl, climb out of the water. The first stairs on the pier are a piano.
- **The arcade in the shed of Pier 45** has four machines for $1: the laughing lady, the fortune teller,
  the arm wrestler (press fast) and the piano.
- Friends in a room each see their own animals.

### The ocean coast

The Sutro Baths, the Cliff House, Lands End and Ocean Beach are on the map. Open and free in every mode in which
the city is open.

- **The brass viewer above the ruin shows the baths as they were in 1896.** The hall grows out of the ruin and stays
  for a little over four minutes. One can walk in, swim, go down the seven slides, dive from the board and swing out on
  the trapeze. On foggy evenings, from about six to nine, it comes by itself for whoever is near.
- **The tunnel** goes through the rock to the surf, and the sea booms in the crack at its side.
- **The camera obscura** behind the Cliff House shows a live picture of the coast that turns once in 84 seconds.
- **Lands End** has a trail under cypresses, two telescopes and a labyrinth, in the middle of which one can lay a stone.
- **The beach**: throw the stick for a dog, sit by a driftwood fire after dark. The surf is louder the nearer one is.
  South of Lincoln Way the Great Highway is a park with no cars.
- **Paragliders** soar along the bluffs from Lands End to the dunes in the south, by day and until the sun is down. One of them
  lands on the beach north of Lincoln Way now and then and runs off again. Whoever comes near gets a wave.
- Friends in a room each see the hall only if they called it up themselves.

### The northern shore

From the foot of Hyde Street to the bridge, in every mode in which the city is open. Each has its sign on the map.

| Place          | There                                                   | The button                                               |
| -------------- | ------------------------------------------------------- | -------------------------------------------------------- |
| Aquatic Park   | The curved pier, the bathhouse, swimmers, two old ships | Push the cable car round; the ship's bell and wheel      |
| Fort Mason     | Five long houses, three piers, the stairs to the Meadow | Food trucks, under strings of lamps at night: buy a bite |
| Founders, Inc. | One hall to walk into, at Fort Mason                    | Below                                                    |
| Marina         | The Green, kites, two harbours, the houses              | An ear to a pipe of the Wave Organ                       |
| Crissy Field   | The airfield of grass, the marsh, the beach, hangars    | A cocoa at the Warming Hut                               |

- **At Founders, Inc.** one can print, cut with the laser, solder, steer a submersible round the pool, lift, hit the bag,
  sit down in a racing seat, show something on the stage and take lunch. All of it is free, and only the lunch
  stays with you: one thing to eat a visit.
- **The submersible and the race take the movement keys or the stick** until `E` or Triangle puts them down.
- **The Hangar** by the bridge is open at the front: a lit floor to walk in on, with nothing to press.
- The Wave Organ hums with the swell, louder near the pipes.

### More places in the north

In every mode in which the city is open, open and free, each with its sign on the map.

| Place                  | What to do                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------- |
| Japantown Peace Plaza  | Strike the drum under the pagoda                                                      |
| Powell Street          | Push the cable car round on its turntable                                             |
| Lombard Street         | Drive down from Hyde Street. The sign wants 5 mph, and the crowd below has an opinion |
| Exploratorium          | Turn the wheel by the bridge between the piers, and a fog comes over it               |
| Redwood Park           | Pat Bummer and Lazarus, the two bronze dogs                                           |
| Lyon Street Steps      | Run them from the bottom to the top against the clock                                 |
| Filbert Steps          | Whistle, and the wild parrots answer                                                  |
| SFMOMA, Fairmont Hotel | To look at: the striped eye and the white cliff behind it, the flags over Nob Hill    |

## The laptop

It starts in quick slot 5, and opens in one situation only: sitting down in a café, with a latte bought
since you came in (`places/laptop-rule.ts`). Any free chair in any café will do. Sitting down opens it;
so does Square or `E`. Without the latte, or anywhere else, the game says what is missing. Any step
stands you up.
The rule is the same in every mode but Story Mode, where the work is on the phone. In the Mission's
story the laptop also shows what the company is worth and your share.

Pick a job, then judge what a coding agent proposes, one change at a time, before the battery runs out.
Refuse is on the left of the page and accept on the right, each with what it wins and costs on it. Good
changes turn tests green; bad ones you accept become slop that costs you at the end. A change you do not
answer in time merges itself. From the flag at 70% green you can ship, and are paid: the button says how
much, and a receipt says what for. The first change ever reviewed in a browser has its answer pointed
out, and no clock runs until it is given (`places/laptop-first.ts`). The pages are drawn by
`places/laptop-desk.ts` and `places/laptop-receipt.ts`.

| Action     | Controller           | Keyboard           |
| ---------- | -------------------- | ------------------ |
| Accept     | Cross or D-pad right | `D` or right arrow |
| Refuse     | Square or D-pad left | `A` or left arrow  |
| Sip coffee | L1                   | `W` or up arrow    |
| Ship it    | Triangle             | `S` or down arrow  |
| Close it   | Circle               | `Escape`           |

A sip gives you longer to think. Two are free, and coffee in your bag gives more. The rules are in
`places/diff-run.ts` and the jobs in `places/diff-cards.ts`.

## Traffic and Waymores

`traffic/`. Up to 28 cars, vans, trucks, buses and cyclists drive around you. They keep to their lanes,
stop at lights, give way at corners, wait behind your car and stop for people. They come from round a
corner or the far end of the street, never into plain view close by. Being hit by one costs 4 to 12
health; walking into the side of a moving one costs 3.

The highway over the Golden Gate Bridge has its own on top of those, up to 58 near you and hundreds in sight: in every lane
from the Marina to the fog, thickest into town at eight and out of it at five, thin but never empty at night. Open-top
tour buses and motorbikes go there too, and neither can be taken. They keep their distance, brake for a slow car and
change lanes round it.

Nobody in a car speaks. They honk, and the Waymore's screen asks in plain words where to go.

**Everybody at the wheel has a face.** Twelve people and six riders with the same kind of face as those
walking about, each with their own skin, hair and shirt (`traffic/driver-shapes.ts`). They are shapes of
their own in the batch, so two cars of a kind have different drivers and it costs no draw call. Far away
they are left out. A driver who is losing patience frowns.

**Leave your vehicle in the road and they push it out of the way.** It goes in stages
(`traffic/anger.ts`): they wait, they honk, they honk more and creep closer, and after 6 to 12 seconds,
different for each, they drive into it at walking pace, shove it, back up a metre or two and do it again
until they can get by. It works on your own car or bike and on one you took, with you in it or not. You
hear it, and feel it if you sit in it, but it costs no health.

- Buses and trucks push harder. Waymores and cyclists never do, and a few calm drivers take their time.
- Nobody pushes while a person is in between. An easy way round is still taken first.
- A car parked along the kerb is left alone, and so is one waiting at a red light or in a queue.
- It never goes through a wall, off a drop, away from the road or more than 14 m from where you left it
  (`traffic/standing.ts`). A driver has nine tries, and after two drivers have failed it stays put.
- With others in the world nothing is pushed, and neither is a vehicle a chapter has locked. The hook is
  `WorldHost.push`.

**The horn** (`vehicle/horn.ts`): a tap is a short beep, holding it is a long one, and every kind of
vehicle has its own. The small horn at the bottom left lights up while it sounds. A honk counts once
when it starts and again every 1.2 s, and the city within 24 m answers:

- People turn round, jump, shrug, wave or have a word to say, never the same one twice in a row and at
  most three of them at a time (`people/honk.ts`, `people/heed.ts`). Whoever is in front of the car steps
  aside. Whoever is on the crossing trots over the rest of it.
- It adds up. After about three in a row they are cross, and the hot-tempered ones come to the window, two
  at most. Drive off and they wave a fist. It runs off by itself.
- Whoever keeps a post out of doors starts, and may walk up to 7 m to see what it was. Then they go back.
  Somebody with something to tell you stays where they are, and so does anybody in a chair, a room or
  behind a counter: those only look up.
- An officer looks, and then says so. Honking is never a crime and never starts a fight.
- The driver in front gets a move on, gets annoyed and often honks back, but never rams anybody because of
  it. A Waymore only puts its hazard lights on. (`traffic/honked.ts`)
- Pigeons and gulls go up, dogs bark, and along the piers the sea lions answer.
- In Online Mode friends hear it from your car. Nobody but you sees what your city makes of it.

A bell is a request: it carries 11 m, and makes nobody cross in a hurry.

**Nobody waits for ever.** After about seven seconds a car goes round somebody standing in the road, and
sooner round something parked. Cars that meet beside it make room towards the kerb. One that has stood
for more than half a minute backs up, turns round in the street and goes another way, one at a time from
the back of the queue. One that is stuck halfway round a corner backs out of the junction again, and
picks another street if that one is full. Buses and trucks are too long to turn round, so backing up and
another street is all they do. Nobody pulls into a street of under 20 m that is not moving, because its
queue would stand in the junction behind. Cars never appear in a house or off the road.

**You can take any of them.** Walk up to a car or a cyclist that is standing or slow, by the driver's
door or the saddle, and press Triangle or `E`. The driver comes out on to the road and either runs or comes after
you. It is the person who sat there: `traffic/driver-looks.ts` gives everybody at a wheel or on a saddle the
look they have on foot. You drive that very vehicle: its shape, its colour, its size and its handling
(`traffic/handling.ts`). It takes about a second, and walking off in the meantime lets go.

- Get out and it stays there, and the same button gets you back in. Three are kept; the oldest
  of more goes once it is out of sight. Traffic goes round them. A reload forgets them all.
- Some cars are parked at the kerb with nobody in them. Their lock has to be broken, and one in three
  has an alarm.
- Waymores have nobody to pull out and stay taxis.
- With several in reach the button means the nearest. In the story your own car or bike comes first.
- In Online Mode and Story Mode, taking one with somebody in it brings the police: see _Being wanted_.
- You get out where the door is, which in a bus is four metres ahead of its middle.
- Your own car stays where you left it. Where a chapter means one vehicle (Ingrid's server is in the
  trunk of Lupe's car) the story counts only that one, and the card says so. Anywhere else, and for
  carrying a parcel on a bike, a taken one is as good.
- A taken car left where a chapter wants to park yours is cleared away.
- With others in the world nothing can be taken, since they would not see it (`WorldHost.mayLend`).

The rules are in `traffic/taking.ts`; `traffic/kerb.ts` parks the parked ones. The world lends a vehicle
to the player as a `LoanedRide` (`vehicle/loaned.ts`), and `runtime.ts` drives it like any other.

**A Waymore is a taxi with no driver.** Stand at the kerb and one stops. Triangle or `E` opens the list of
places. The ride goes along real streets for about a quarter of a minute, then skips to the end; Cross
or the Skip button skips sooner.

| From        | To                                                                   |
| ----------- | -------------------------------------------------------------------- |
| The Mission | The café $9, your corner $7, the party lot $8, the airport (SFO) $38 |
| The city    | The Mission $34, the airport $38                                     |

## Being wanted

Only in Online Mode and Story Mode, and only in the city: not in the Mission, the Neighborhood story,
the airport or a room. The rules are `wanted/rules.ts`, `layers/police-layer.ts` joins them to the world.

**What counts**: taking a car or a cyclist's bike with somebody on it, knocking somebody out, running
somebody over, a hard crash into an occupied car, hitting an officer or their car, and running past
security at the airport. A bump, one punch, your own car, a parked
one and the job in hand do not.

| Rule             | Value                                                                          |
| ---------------- | ------------------------------------------------------------------------------ |
| Stars            | One for a crime, one more for each further one, and one a minute in sight      |
| First police car | About 30 s after the first star. The siren grows from 7 s after the crime      |
| Police by stars  | 1, 2, 3 and 5 cars; 2, 3, 4 and 5 officers on foot at most                     |
| Lost them        | 20, 25 or 32 s out of sight at 1, 2 or 3 stars, never before 2 minutes in all  |
| Fades            | After 5 minutes at 1 to 3 stars                                                |
| Four stars       | No way out. Spikes across the road after 40 s, and over after 90 s at the most |
| Caught           | $50, and awake in front of the nearest station                                 |

- **The stars say it.** Four in the top right, a stamp for each new one, blinking while nobody has you
  in sight and faster the nearer you are to getting away. They are not there at all otherwise. Police
  are marks at the edge of the screen and signs on the map. With less motion nothing stamps or blinks.
- **They drive.** The cars belong to the traffic's drawing and plan on its lanes, take corners, go
  round what is in the way and back out when stuck. Others make way. None appears or vanishes in view:
  one left far behind starts again round a corner nearer to where they think you are.
- **Hiding works.** Out of sight they only have the place where they saw you last (`wanted/belief.ts`)
  and look through the streets round it. Every 30 s until two minutes are over somebody rings them up,
  110–190 m wrong.
- **On foot or standing still**, officers get out and arrest by reaching you. You outrun one at a
  sprint, except at four stars, where it is close. A punch puts one down, and costs a star.
- **Spikes** leave a car on its rims, down to walking pace in 12 s. Another car is as good as new.
- **On a roof or in the air** they wait below: sight is all that counts, so a flight over the houses
  is one way to lose them, but not at four stars. **In the sea** they stay on the shore. **Indoors** they
  stand at the door for 45 s if they saw you go in, and come in at four stars. **Waymores**, trips,
  "Go here" and starting again are refused until it is over. Dying counts as being caught.
- **The fine may leave a debt.** The balance is then red and below nothing, the next income pays it
  first, and nothing can be bought meanwhile. In a career the day ends as if you had gone to bed.
- **What you took is gone** and your own car stands by you. All else stays yours.
- The clock stops with the game: the pause menu, a hidden tab. A reload within ten minutes does not
  clear it (`upstart.wanted`), and the two modes do not know about each other's.
- **With friends** only you are wanted, and nothing about it is sent. They see you and not your police.

The time of day in Online Mode is the real one and does not move for an arrest.

## BART

`bart/`, in Online Mode and Story Mode. Nine stations: Embarcadero, Montgomery, Powell, Civic Center, 16th St Mission,
24th St Mission, Glen Park, Balboa Park and SFO. It is the way to the airport without a car.

**Down.** On Market and Mission Street the pavement is open: stairs, with an escalator either side that carries
whoever stands on it. Glen Park, Balboa Park and SFO have a door. The hall has the colours of the real one.

**The card.** A machine sells it for money of the mode one plays in. Walk up to a gate and it opens; the fare, $2 to
$11 by distance, comes off on the way out. A gate can be jumped. The agent shouts, and about every third time it is a
$25 ticket. Whoever has no money tells the agent so and is lent a traffic cone. Nobody stops a cone.

**The trains** follow from the clock and nothing else (`bart/line.ts`), so friends see the same one and can ride
together: every 48 s, 14 s at a platform, 18 s to the next stop and 46 s to the airport. Get in, stand or sit, and get out
where you like. The button in the train lets you sleep until a stop you pick. A train to Berkeley stops at Embarcadero,
says that it does not go to Berkeley, and has everybody get out. Alone, the clock waits for the menu.

Falling on the track costs $10 and some health, and somebody pulls you up. The police do not come down; they wait in the
street. No part of the day is used up. In the Neighborhood story the stairs at 24th Street lead back to its Mission.

## The airport

`airport/`. SFO lies about 18 km south of City Hall in the same world as San Francisco, with the land
and the freeway between them, so you can ride, drive or fly there. The land is built in 800 m squares a
few milliseconds a frame, nearest first.

**Skipping the drive** (`airport/skip.ts`). The freeway is 17 km. After 20 s of driving along it the line
at the bottom shows `G` (L1), an arrow and **SFO** in place of the handbrake, which still works. Held
for 0.8 s, with a bar that fills, the picture fades, and the same car
with the same driver stands at the kerb by the terminal doors, or a few metres along if something
is in the way. Coming back it says **City** and ends on the shoulder before the first streets. It is only
ever an offer: it is gone the moment the car leaves the freeway, starts from nothing after 3 s off it
or on turning round, and is not made with under 2 km to go, on a bicycle, or in a shared world, where
cars are the server's. No money moves and no time of day passes, as on the drive itself.

**The plan** (`airport/site.ts`, `airport/terminals.ts`) is the real one, drawn closer together: a loop of
road round the garage, and on it Terminal 1 (gates B, C), 2 (D), 3 (E, F) and the International Terminal
(A, G), each a hall with piers and aircraft at the gates. Behind them two pairs of parallel runways cross,
10L/28R with 10R/28L and 01L/19R with 01R/19L. Planes land, taxi and take off on them all day, and the
AirTrain goes round. One table of floors gives the walls, the solids, the drawing and the map, so they
cannot disagree. All five halls are walked in and out of like any room.

**Flying** (`airport/visit.ts`, `airport/journey.ts`):

1. **Ticket** from the desks or a machine in any terminal: nine pictures, then who flies there, from which
   gate and when. Six invented airlines (`airport/flights.ts`), $49 to $780; the international ones leave
   from the International Terminal. Whoever cannot pay for the cheapest flight gets it for nothing.
   Another flight gives the money for the first one back. The pass is an item, and shows itself when used.
2. **Show the pass** to the officer. Without one they show you what is missing; with one for another
   terminal they say which.
3. **Bag on the belt.** The first time you unpack it, after that it goes through by itself.
4. **The arch**, then the signs to your gate. Running through it uncleared is one star, once a visit.
5. **The gate.** The plane waits for whoever has a seat on it. Show the pass, and walk down the bridge.
   Nobody boards with stars. The desk and the scanner by the door both take it.
6. **The aircraft door** (`airport/escape.ts`): black, three lines and `Go home`, which puts you at your saved
   home, or in the Mission, or in Online Mode in the city. The ticket is used up before the first line shows.

**Who is there.** Seven travellers of the cast (`airport/crowd.ts`) come in, queue, go through security and
board, over and over, at whichever gate leaves next. Everybody else (`airport/passengers.ts`), 40 to 100 to a
terminal, is drawn like the visitors of the wharf: on the benches, at the counters and the glass, reading the
board, up and down the piers. They sit in the same places every time, and only the terminal you are at has any.
Staff and people in a line leave the button to the counter next to them.

**One timetable** (`airport/flights.ts`). The boards, the loudspeaker (`airport/loudspeaker.ts`), every aircraft at
a gate or on a runway (`airport/movements.ts`), the carts, trucks and people under its wings
(`airport/turnaround.ts`) and the bags on the belts (`airport/arrivals.ts`) are all worked out from the minute of
the day and the list of flights. Nothing is stored, so two players see the same plane pushed back. Only what
is near the player is drawn.

**Besides flying** (`airport/outings.ts`, one table of counters in `airport/counters.ts`):

- News, coffee, books, sandwiches, snow globes and a bar. Food is eaten there, drinks go into the bag, and a keepsake is a line and a lighter wallet.
- Bags come round in the claim hall of Terminals 1, 2 and 3, under the flight they came on. There is a desk
  for the ones that did not.
- **A car, $60** (`airport/rental.ts`), from the counter by the belts. It stands at the kerb, you are in it,
  and you can leave it and drive on until you are 420 m away from it. In Online Mode, where cars belong to the
  server, that counter only talks.
- The **AirTrain** from the lift in every hall, seen through the front window, round its four stops. The BART
  station is at Terminal 2, to the left out of the doors, and the other halls say so.
- The roof terrace over Terminal 2 and the top of the control tower, both by lift, with a telescope.
- Three glass cases in every hall with a different exhibition, a yoga room past security, and a pig in a
  waistcoat who may be scratched.
- Taxis, a shuttle and cars without drivers load people at the kerb of Terminal 2 (`airport/pickups.ts`).

A bar only ever shuts on people outside it, so nobody is locked in. Walking out of the hall starts security
again; the ticket stays, over a reload too, in the mode it was paid in. In the Neighborhood story the desks
open for the last chapter, and there the gate takes the papers and nobody flies. A Waymore at Terminal 2 takes
you back to the Mission, or in Online Mode to the city. The BART station beside it is a station like the others.

## Modes

The player is either **in the city** or **editing it**. Builder mode is not a separate
application or URL. `ROADMAP.md` puts editor mode before the game deliberately: the
fastest loop is standing on a corner, switching to builder, fixing the corner, switching
back.

**`/build` is a chat command, not a keybind.** `B` is too close to typing reflexes and
`Tab` is the bag, but the real argument is that a key that silently
detaches the camera is a key someone hits by accident. Typing seven characters is a
deliberate act, and it costs nothing in a mode you enter once and stay in for an hour.

Entering lifts an **overhead camera** above where the character was standing and leaves the
body there; leaving puts the camera back on their shoulder. The sky is not part of the mode
— see _Time of day_.

Builder mode has **one state**. The cursor is on screen for the whole of it, every editor
gesture is live for the whole of it, and there is no key that switches between two halves of
the mode. That is the entire input surface:

| Input             | Action                                                          |
| ----------------- | --------------------------------------------------------------- |
| `W A S D`         | Slide the view across the map                                   |
| Scroll            | Zoom, 6 m to 4 km                                               |
| Drag right button | Turn and tilt around the point you are looking at               |
| Click             | Select. `Shift` toggles, `Alt` removes; clicking nothing clears |
| Drag              | Box select                                                      |
| Drag a handle     | Move, yaw or scale the primary selection                        |
| `C`               | Cycle the handles: move → yaw → scale                           |
| Double-click      | Run the selected object's script, if it has one                 |
| Hold `G` + drag   | Move on the ground plane                                        |
| Hold `R` + drag   | Yaw                                                             |
| `X`               | Toggle grid snap. Works mid-drag, and on both gizmos            |
| `Delete`          | Delete the selection                                            |
| `Ctrl`/`Cmd`+`D`  | Duplicate the selection                                         |
| `Ctrl`/`Cmd`+`Z`  | Undo. `Shift` to redo                                           |
| `Tab`             | Open the bag. Suspends the camera until closed                  |
| `/save`           | Write this session's edits to `content/deltas/`                 |

The camera looks _down at a point on the ground_ and orbits it: `WASD` moves that point,
zoom is a distance from it, and the two orbit angles are about it. It opens at 70 m and a
54° tilt, keeping the heading the follow camera had, so entering builder mode reads as
rising off the character's shoulder rather than cutting to a compass point.

**Pan speed is derived from the zoom distance** — 0.8 × distance per second, floored at
5 m/s — which is why there is no speed control and no boost key. A 60° lens at distance `d`
shows about `1.15 × d` of ground, so the view crosses roughly two-thirds of a frame per
second whether you are nudging a shed at 10 m or crossing the city at 3 km. The fly camera
needed a scroll-wheel speed notch _and_ a boost key precisely because it did not have this,
and both were things the player had to discover before the camera was usable at all.

#### Why this is an overhead camera, and why it takes no pointer lock

**This section used to describe a first-person fly camera with two states and `Escape`
between them.** That design is gone. It was wrong twice, and the second reason is the one
that broke the game.

The first is that it was the wrong view. Building is an overhead activity — placing things
on a plan, judging a street's width, lining up a row of facades — and a first-person camera
puts you _in_ the street at eye height, which is the view you already have on foot. Every
act of building began with flying up and pitching down to approximate this camera by hand.

The second is pointer lock. Mouse look needs it; every editor gesture is incompatible with
it. Picking casts a ray through the pointer, a box select needs two corners, and a handle
has to be grabbed where it is drawn — all absolute. Under a lock the cursor is hidden and
`clientX`/`clientY` freeze at whatever pixel the lock was taken on; `movementX`/`movementY`
keep arriving, which is all a first-person camera needs, but the absolute coordinates stop
moving. So the two had to take turns, and builder mode grew a mode switch with flight keys
gated on it. Then a browser refused a lock request — which browsers do, freely, when one was
released moments earlier, and `/build` is typed in chat, which releases one — and the camera
was left in a state where `WASD` did nothing and nothing on screen said why.

A camera that never asks for the lock cannot have that bug. There is no mode, so there is
nothing to be in the wrong one of; the editor owns the left button permanently, and the
right button orbits by reading plain pointer deltas, captured so a drag that wanders off the
canvas keeps turning. It also settles the key overlap the old design fought: `Space`,
`Shift` and `C` mean nothing to this camera, so `Shift` is add-to-selection and `C` is the
gizmo cycle, full stop.

Never asking turned out to be necessary but not sufficient, because chat asks on the follow
camera's behalf. Opening the field releases the lock, and submitting a line hands it back —
and it did that _before_ running the command. `/build` is a command, so for the instant
between those two steps the follow camera was still the enabled one, which made the request
real rather than the no-op it is once that camera is disabled. `requestPointerLock` resolves
asynchronously, so the grant landed _inside_ builder mode, after `setEnabled(false)` had
already looked for a lock that was not yet held and found nothing to release. Builder mode
then ran holding the one thing it is designed never to hold, and a browser refuses
`setPointerCapture` while a lock is live — so the first right-drag threw, and the overhead
camera turned nothing. The lock is now handed back _after_ the command has run, by which
point the camera it belongs to is gone and the request is the no-op it was always meant to
be. Two smaller changes back that up. A refused capture no longer throws — the old call left
`orbitPointer` set and the camera believing a drag was live — though that is hygiene rather
than a rescue, because while a lock is held the absolute coordinates are frozen anyway and the
orbit would read zero with or without the exception. And a lock that does land while builder
mode is up is now released the moment it arrives, so the invariant holds whichever path asked
for it.

The tilt is clamped to just short of straight down. At exactly 90° the look-at basis is
degenerate — forward becomes parallel to world up, roll is undefined, and the view snaps
through a half turn — and every camera in this engine guards that same pole. The focus's
height follows the terrain under it, damped over 0.18 s, so panning across San Francisco's
hills neither buries the camera in one nor leaves it hanging over a valley.

**This overturns two written decisions, deliberately.** `ENGINE.md` specifies the editor
camera as "free-look, WASD + scroll speed, no gravity", and this document previously
specified the right-button-hold look and then the `Escape` mode. All three described the
same first-person camera, and it is the camera that was reported broken.

#### Two gizmos, on purpose

`G` and `R` are modal holds, the Blender convention, and they cost no geometry, draw call or
material against budgets the editor shares with the game. The visible handles are three's
`TransformControls`, and they are what `C` cycles. They earn their keep three ways: they are
guessable without reading the hint bar, they are the only path to **scale**, and the addon
behind them is downloaded lazily on the first `/build`, so a player who never types it pays
nothing. Both gizmos commit through the same `move` command, so undo, redo and `/save` do
not know or care which one you used. Scale rides along in `MoveDelta.transform`, which is a
whole `LocalTransform` — no schema change was needed to persist it.

Multi-select poses the primary only. A gizmo that moved a whole set needs a shared pivot and
a rule for what rotating about it does to the rest, which is a larger decision than this.

Only **one realtime shadow caster** exists in builder mode too — the editor adds no lights.
Imported models draw from a _separate_ material budget so that dropping a dozen FBX props
into the drop folder cannot push the city past its 20.

---

## Animation set

All packs share one **41-bone `mixamorig:` skeleton**, verified identical across the male,
female and drunk exports. One clip set therefore drives every body mesh, and a clip
exported from the female rig plays correctly on the male mesh — which is why the combat
clips below are sourced from the female pack and used by both.

**Priority: the male character is the reference.** The female set is deliberately
half-complete for now and should degrade gracefully — fall back to the shared clip rather
than blocking on a missing female-specific one.

Her file has no sitting, flying or guard clip. When the player is Val, the game borrows those from
the male file (`clipsToBorrow`) after the start and keeps her own walk and run.

### Tier 1 — required

`idle`, `walking`, `running`, `punch`, `punchCombo`, `ribHit`, `death`. Enforced at load:
a character GLB missing any of these throws rather than rendering a T-pose.

All previously-missing clips have arrived. The male export carries 31 clips. The game downloads
the 16 that have a name in `character/clips.ts`; see _What is shipped_ below.

### What is shipped

| File                   | Exported    | Shipped   | Clips    | Furthest vertex |
| ---------------------- | ----------- | --------- | -------- | --------------- |
| `character-male.glb`   | 2,516,524 B | 363,968 B | 31 to 16 | 0.29 mm         |
| `character-female.glb` | 1,098,684 B | 247,208 B | 14 to 10 | 0.36 mm         |
| `clips-drunk.glb`      | 854,948 B   | 93,872 B  | 8 to 3   | 0.24 mm         |

`scripts/optimise-characters.mjs` makes the shipped files from what the converter exports. Blender
writes a key for every bone on every frame, moving or not, so nearly all of an export is keys
that say what the ones around them already said. The script drops those, the clips nothing plays,
the tracks of bones that move no skin and the texture coordinates (there are no textures), and
writes rotations in 16 bits. Joints, bone names, clip names and clip lengths do not change, and no
decoder is needed.

It then poses the skin with both files, on every frame and halfway between, and **writes nothing if
a vertex is more than 0.5 mm from where it was**. The last column is that measurement.

```sh
node scripts/optimise-characters.mjs                  # from the exports, which git keeps (84b7372)
node scripts/optimise-characters.mjs --from <folder>  # from files the converter just wrote
node scripts/optimise-characters.mjs --check          # is public/models what the script writes?
```

After converting again, let the converter write to another folder and pass that as `--from`. The
script refuses a file it has made itself, because errors would add up.

**To play a clip that is not shipped**, add its name to `OPTIONAL_CLIPS` and run the script. The type
of a clip name comes from that list, so asking for one that is not in the files does not compile.

### Tier 2 — polish, cheap

`jump`, `runningJump` and strafe walk left/right. Exported but not shipped, because nothing plays
them: turn-in-place (`leftTurn`, `rightTurn`, and 90° variants), `jumpingUp`, `hardLanding`,
`fallingToRoll`.

Strafe clips exist, so a 2D blend space is possible. Prefer turn-to-face for normal
locomotion anyway; reserve strafing for combat stance, where sidestepping reads correctly.

`jump` is wired to the controller's **takeoff edge**, not to the Space key: pressing Space
mid-air is refused by the controller, and driving the clip off the key would animate a jump
that never happened. `hardLanding` is deliberately **not** fired on touchdown, because
`jump` already contains its own landing; it is reserved for falls the jump clip does not
cover.

The clip is 1.87 s against 0.56 s of airtime, and — measured — it bottoms out of its crouch
at 0.56 s and peaks at 1.07 s. So it is played from `startS = 0.56` at `rate = 1.8`: Mixamo
authors a complete action, anticipation included, and starting from zero spends half the
airtime crouching _on the way up_, which is why the jump used to look like nothing was
happening. Trimming the anticipation puts the clip's apex on the physical apex.

**Above 3 m/s the jump is `runningJump` instead.** `jump` is a standing hop — it crouches,
gathers and lands on the spot — so playing it out of a run reads as the character stopping to
jump. The threshold sits inside the animator's run band (entered at 3.1 m/s, left at 2.5) so
"was running" and "gets the running jump" agree; the female pack has no such clip, so `play`
returns false and she gets the standing hop.

Measured the same way: `runningJump` is 0.90 s, leaves the ground at 0.153 s and touches down
at 0.576 s, so `startS = 0.153` and the flight is 0.42 s. **`rate` stays at 1.0** even though
the physical airtime is 0.56 s. Fitting the flight exactly would mean 0.75, and a clip in slow
motion is the thing this replaced; at 1.0 the legs cycle at the speed they were authored for
(3.07 m/s, within 1% of `running`) and the feet plant ~0.14 s early, which is the cheaper
error. The two alternatives are one number in `runtime.ts`: 0.75 fits the flight, 1.19 matches
the run loop's playback rate at full speed.

### Jump momentum

A leap used to be free — speed passed through the air untouched, and ground acceleration
(28 m/s²) repaid any shortfall in under a twentieth of a second. So the character left at a
sprint, landed at a sprint, and the return to the run loop was a step change with nothing
behind it. That is the hitch you can see on landing.

| Phase                     | Behaviour                                        |
| ------------------------- | ------------------------------------------------ |
| Takeoff                   | Speed **× 0.72**, charged once on the push frame |
| Airborne                  | Acceleration **0.4 m/s²** — near nothing         |
| First **0.35 s** grounded | Acceleration **3.5 m/s²** instead of 28          |
| Deceleration, throughout  | **Unchanged**                                    |

So a 4.2 m/s run leaves at 3.02, touches down at 3.25, and takes ~0.27 s to come back.

Three things worth naming, because each was got wrong once:

- **Air control was 1.2 m/s² first, and that was too much.** Over 0.56 s of flight it repaid
  two thirds of the cut before touchdown — the ramp was over before it could be seen. It is
  not zero because releasing the keys in mid-air should still read as letting off.
- **Deceleration is deliberately untouched.** The landing ramp slows getting _faster_, not
  stopping. A character who cannot brake on touchdown slides through whatever he was
  stopping at.
- **The cut is sized against the animator's run band.** Landing below 2.5 m/s would flip the
  gait to a walk clip for a quarter-second and flip it back, which is a worse pop than the
  one being fixed.

The other half of the landing pop was the blend. Coming out of a one-shot now uses the
**locomotion** fade (0.18 s) rather than the one-shot fade (0.09 s): entering a one-shot has
to be quick or a punch feels late, but leaving one is an ordinary locomotion change, and a
clip's final pose almost never agrees with the phase the run cycle happens to be at.

### Root motion

**Every clip is exported in place.** The converter copies the root bone's location on the
vertical axis only — `use_x` and `use_y` off on the Copy Location constraint, which works in
world space, so this needs no reasoning about which bone-local axis happens to point up.

The engine is authoritative for horizontal position: the controller integrates a heading and
a speed and writes x/z every frame. A clip that _also_ translates therefore does not move the
character, it moves the mesh away from him, and snaps it back when the clip ends. That is not
theoretical — before the strip, `runningJump` carried 3.19 m of it, `exitingCar` 1.75 m,
`fallingToRoll` 2.66 m and `running` 2.92 m. Verified after every rebuild: worst horizontal
hips drift across all 31 male clips, all 14 female and all 8 drunk is **0.000 m**.

The vertical channel is kept, because nothing in the runtime authors a crouch or a bob — the
controller's `y` is a ballistic arc and the clip's is the body moving over it.

`AUTHORED_SPEED_MPS` is unaffected by this, and that is a property of the method rather than
luck: stride is measured relative to the hips, so it never depended on root translation. Every
number re-measured identically after the strip.

### In-place loops

`loopedInPlaceWalking` and `loopedInPlaceRunning` are Mixamo's "In Place" exports and are
the **preferred** sustained locomotion clips; `walking` and `running` are the fallback for
packs that lack them, which is currently the female one.

Playback rate is actual speed over **authored** speed, and the authored speeds are measured
rather than assumed — see `AUTHORED_SPEED_MPS` in `animator.ts`. The clips animate in place,
so the number cannot be read off root translation; it comes from stride, `2 * step /
duration`, where a step is a foot's excursion relative to the hips. This matters more than
it sounds: `running` was assumed to be 4.2 m/s when it is really 3.09, so at full run speed
it played at rate 1.0 while the character outran the animation by a metre a second. That gap
is the foot-slide, and no amount of blending hides it.

The measurement is a committed tool, `character/measure-stride.mjs`, not something done once
by hand — a wrong constant looks exactly like a right one in review. It samples at the **toe
base rather than the ankle**, because the foot pivots between heel strike and toe-off and the
ankle undershoots real stride by 15–20%. Which of the two you pick matters less than picking
one: rating one clip from the toe and another from the ankle makes two clips disagree about
the same gait. Every number in `AUTHORED_SPEED_MPS` comes from this tool.

Gait thresholds are **hysteretic** (enter running at 3.1 m/s, leave it at 2.5). A single
threshold changes state every time speed crosses it, and speed hovers on a threshold
constantly.

### Tier 3 — drunk, lazy-loaded

Three clips in `clips-drunk.glb`, not fetched until the player drinks. `drunk
walk backwards` is **excluded** along with the other reverse clips, per the
no-walk-backwards rule above.

They are `drunkIdle`, `drunkWalk` and `drunkRunForward`, the locomotion triple. The export has
five more, turns and idle variations, which nothing plays. The three are declared in `DRUNK_CLIPS` and merged into a live
animator through `addClips`, which is why they are in `OPTIONAL_CLIPS` rather than the
required tier.

### Rig notes

- **41 bones against a 20-bone budget.** Dropping the finger chains (index + thumb, 16
  bones) reaches 25 and is invisible at 1,500 tris. Treat 25 as the working number.
- Animation FBX should export **without skin**. The locomotion clips do; the combat clips
  (`Punch`, `Punch Combo`, `Rib Hit`, `Death`) were exported _with_ skin and carry a
  redundant mesh. The converter strips it, but re-exporting would make them ~4× smaller.
- Bone names use the `mixamorig:` prefix **with the colon** in the GLB. Three.js strips it
  on load — `PropertyBinding.sanitizeNodeName` removes the reserved `.:/[]` — so the bone
  arrives as `mixamorigHips`. That is harmless, because the loader applies the same
  transform to track names. **Assert on the loaded spelling, not the authored one**, or
  validation rejects a perfectly good rig. A `mixamorig_Hips` (underscore, from a bad FBX
  export) is the genuinely broken case and is what `assertRig` exists to catch.
- The source models are authored at **3.83 m**, roughly twice human size. The converter
  normalises to 1.8 m. The runtime asserts the loaded height and refuses anything outside
  ±0.35 m, because a unit mistake is always off by 100× or 2× and never by a little.
- Source FBX is **not rigged** in `Malebasemodel.fbx` / `Femalebasemodel.fbx`. The rigged,
  skinned bodies are the `untitled.fbx` in each pack.

## The Stonemill block (Valencia St, 16th → 17th)

The first authored city block (docs/GOAL-VALENCIA-STONEMILL.md). Its furniture comes in
through the delta read path (`stream/delta-layer.ts`) and two of its nouns are
interactive, via `gameplay/street-props.ts`. Hit rules are the trash-cart rules: 1.9 m
reach, ±69° arc, nearest target wins; the punch contact that already feeds
`trash.punch` feeds `streetProps.punch` in the same frame.

### City trash cans

These are the Mission's; San Francisco's bins break (_Streets that break_).

A fixed steel can cannot be destroyed, so unlike trash carts the reward is the yield: a
punch shakes loose food (about half the time), a drink (about a third), or nothing,
straight into the inventory when there is room — there is no ground pickup. Each can
then re-arms after 12 seconds. The roll is a hash of the can's feature id and the
second of the punch, so it cannot be farmed by punch spamming: the same can in the same
second always answers the same.

A struck can rocks on its base and throws a few scraps, whether or not it had anything left in
it. Its cooldown, and a half-broken bike lock, survive a tile reload.

### Bike jacking

Every rack on the block holds a locked bike (`mdl_blockcitybike` instances). A lock is reached
from 2.6 m, measured to the middle of a bike that is longer than a punch. Two
punches break the lock: the instanced bike disappears and a rideable bike stands in its
place. A jacked bike stays jacked across tile reloads — the street-props layer re-hides
the instance whenever the delta layer re-applies.

Only one rideable bike exists at a time; jacking a second replaces the first. Boarding
is the vehicle key (`E`, or Triangle) within the same 2.6 m, resolved after the car —
the car is bigger and wins a tie. Riding poses the character on the saddle and holds
the `driving` clip; the same key hops off 0.8 m to the side.

Getting out of anything goes through `vehicle/step-out.ts`: your own door, unless a wall, a drop or
another car is there, then the other door, then behind and in front, then a step further out.

The rider wears the clip made for the car, and `vehicle/rider-pose.ts` then bends the back and
folds the arms and legs so that the hands are on the bars and the feet on the pedals. The cranks turn
with the feet. Hop off while it moves and it rolls on for a few metres, then stands still.

The bike reuses `stepVehicle` — the maths was already a bicycle model — with
`BIKE_TUNING`: 95 kg, 9.5 m/s top speed, high drag (a rider is a sail), and a
**negative** `bodyRollRadPerMps2`, because a bike leans into a corner while a car's
sprung mass rolls out of it. There is no reverse worth the name (0.25 kN, 1.2 m/s):
that is walking the bike backwards.

### Second hand

The phone has an app called **Stoop**: used cars, vans and bicycles from people in the city, with a
price, a distance, how worn it is and one dry line. Every advert stays up for some days, and what was up
on a day is a function of that day, so nothing is lost by not looking. Tap one, turn it round with
a drag, the arrow keys or the pad, and make **one** offer. The seller says yes, no, or a price between.
What they have said stays said. _Meet_ marks the place on the map.

The vehicle stands at a kerb and the seller beside it, also when nobody has written to them. `E` pays from
the purse of the mode, and then it is the player's. It is kept with the mode's own save, stays where it is
left and is on the map. In the app it can be brought to the player or, in Story Mode, to the kerb at home
(both cost the same), and sold again for less. What is owned is not on offer. The cheapest bicycle is $30 and
the cheapest car $160.

Models, prices and faults are in `vehicle/used-models.ts`. A fault is only hinted at in the advert: a car that
pulls to one side, one that coughs, one whose horn has its own mind, one that hops.

Online it is lent to the runtime like any other car, so up to four can sit in it, and while a friend has the
wheel it is theirs and not drawn twice. Afterwards it stands where they left it. Friends do not see one that
is parked.

### The Bike Kitchen

A free workshop on Florida Street, not announced anywhere and pinned on the map only after a visit. Two
bicycles always lean outside and three stand by the door inside. A free one creaks with every half turn of
the pedals, rattles, slips its chain and wobbles. After 180 to 300 seconds **of riding** it is over, another
time every time (`bikekitchen/rust.ts`), with fifteen seconds of warning: the chain, the cranks or a wheel. It
rolls out, the player steps off and it stays lying there. Whoever comes back is greeted for it, once.

### The Stonemill chime

Stepping within 6 m of Stonemill Matcha's doorway rings a two-note bell
(`gameplay/ambience.ts`, E6 then G#6, WebAudio oscillators, no assets). It re-arms on
leaving the radius. A recorded shop bell plays instead once it has loaded. Both go through the same
mixer as everything else, so they obey the mute and follow the sound to a controller.
