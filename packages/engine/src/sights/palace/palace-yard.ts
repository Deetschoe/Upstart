/** The Palace of Fine Arts, all of it out of doors: there is no way in, one only walks up to it. */

import { Mesh, type Object3D } from 'three';

import { PlaceBuilder, type Built, type Paint, type Point } from '../../places/place-builder.js';
import { dice } from '../../places/sheet.js';
import type { StagedPerson } from '../../runtime/world-layer.js';
import type { Blocker } from '../../world/blockers.js';
import { PALACE_PLAN as P } from '../../world/landmarks/palace-plan.js';
import { CitySquare } from '../../world/sf-facing.js';
import { createMirror, onlyInMirror } from '../mirror.js';
import type { Building, SightHost, Spot, Step, Yard } from '../scene.js';
import { ball, facingOut, meshesOf, meshOf, outlined, strut } from '../shapes.js';
import { createMurmur, noise, playSound, sound } from '../sounds.js';
import { isNear } from '../street-doors.js';
import { createPalaceBirds } from './palace-birds.js';
import { FLOOR_Y, PALACE_LAID, palaceFloorAt } from './palace-land.js';
import { carvePalace, COLUMNS } from './palace-stone.js';
import { bedAt, fillLagoon, isDeep, isInLagoon, raiseBanks, WATER_Y } from './palace-water.js';

const UNDER_DOME_M = 3;
const HAND_Y = 1.25;
const THROW_S = 0.75;
const CRUMBS = 12;
/** How near a wing has to be before its grooves and leaves can be told from paint. */
const FLUTED_M = 70;
/** Echoes under the dome: how much later each is and how much is left of it. */
const ECHO_S = 0.34;
const ECHOES = 6;
/** Of water somebody can throw bread to. */
const REACHES_M = 7.5;

const LEAF: Paint = Object.freeze({ hex: 0x4c7a3a });
const LEAF_LIGHT: Paint = Object.freeze({ hex: 0x7d9c4a });
const REED: Paint = Object.freeze({ hex: 0x8a8f4c });
const BENCH: Paint = Object.freeze({ region: 'wood', hex: 0xb08a62 });
const IRON: Paint = Object.freeze({ hex: 0x39403c });

/** Somebody whistles two notes. */
const whistle = (): Float32Array =>
  sound('palace-whistle', 0.62, () => {
    let phase = 0;
    const breath = noise(0.3);
    return (t) => {
      const second = t > 0.26;
      const since = second ? t - 0.26 : t;
      const long = second ? 0.36 : 0.24;
      const loud = Math.min(1, since * 40) * Math.max(0, 1 - since / long) ** 0.5;
      phase += (second ? 1320 + Math.sin(t * 40) * 9 : 1760 - since * 200) / 22050;
      return loud * (Math.sin(phase * Math.PI * 2) * 0.6 + breath() * 0.06);
    };
  });

const quack = (): Float32Array =>
  sound('palace-quack', 0.42, () => {
    let phase = 0;
    return (t) => {
      const one = t % 0.21;
      const loud = Math.min(1, one * 70) * Math.max(0, 1 - one / 0.16);
      phase += (290 - one * 500) / 22050;
      const saw = 2 * (phase % 1) - 1;
      return loud * saw * (0.4 + 0.3 * Math.sin(t * 2 * Math.PI * 1150)) * (t < 0.21 ? 1 : 0.7);
    };
  });

export function* palaceYard({ host }: SightHost): Building<Yard> {
  const { mixer } = host;
  const at = PALACE_LAID.at;
  const [stone, south, north] = [new PlaceBuilder(), new PlaceBuilder(), new PlaceBuilder()];
  yield* carvePalace(stone, [south, north]);
  const meshes: Mesh[] = [];
  const carved: Built[] = [];
  for (const [name, one] of [
    ['sight-palace', stone],
    ['sight-palace-south', south],
    ['sight-palace-north', north],
  ] as const) {
    const built = one.finish();
    carved.push(built);
    meshes.push(...meshesOf(host, name, built, at));
    yield;
  }
  const wings = [-1, 1].map((wing, k) => ({
    mesh: meshes.find(
      ({ name }) => name === (k === 0 ? 'sight-palace-south' : 'sight-palace-north'),
    ),
    feet: COLUMNS.filter((one) => one.wing === wing).map(({ x, z }) => PALACE_LAID.out(x, z)),
  }));
  for (const mesh of meshes) mesh.rotation.y = PALACE_LAID.yawRad;
  // Out of doors the sun does fall on it, and the piers throw their shadows over the floor.
  for (const mesh of meshes) mesh.receiveShadow = true;
  yield;

  const green = new PlaceBuilder();
  const banks = raiseBanks(green, at, host);
  yield;
  const homes: (readonly [number, number])[] = [];
  for (let x = -2590; x < -2452; x += 6)
    for (let z = -2715; z < -2570; z += 6) {
      const isOpen = [
        [0, 0],
        [4, 0],
        [-4, 0],
        [0, 4],
        [0, -4],
      ].every(([dx, dz]) => isDeep(host, x + (dx ?? 0), z + (dz ?? 0)));
      if (isOpen) homes.push([x, z]);
    }
  yield;
  // Reeds and flags in the shallows, thickest where the bank is lowest.
  const roll = dice(9);
  for (let i = 0; i < 900 && green.triangles < 5200; i += 1) {
    const [x, z] = [-2592 + roll() * 140, -2716 + roll() * 150];
    const bed = host.groundAt(x, z);
    if (!isInLagoon(x, z) || bed > WATER_Y + 0.25 || bed < WATER_Y - 0.45) continue;
    // Not where one stands to look across it.
    if (z > -2700 && z < -2655 && x > -2530) continue;
    for (let k = 0; k < 7; k += 1) {
      const [turn, away] = [roll() * 6.3, roll() * 0.7];
      const [rx, rz] = [x + Math.sin(turn) * away - at.x, z + Math.cos(turn) * away - at.z];
      const [high, lean] = [0.8 + roll() * 0.8, (roll() - 0.5) * 0.5];
      const foot = bed - at.y - 0.05;
      const [wx, wz] = [Math.cos(turn) * 0.045, -Math.sin(turn) * 0.045];
      const tip: Point = [rx + lean, foot + high + 0.2, rz + lean * 0.4];
      const paint = k % 3 === 0 ? REED : k % 3 === 1 ? LEAF : LEAF_LIGHT;
      green.triangle([rx - wx, foot, rz - wz], [rx + wx, foot, rz + wz], tip, paint);
      green.triangle([rx + wx, foot, rz + wz], [rx - wx, foot, rz - wz], tip, paint);
    }
    if (i % 90 === 89) yield;
  }
  // Benches along the bank across the water, with the best view of it all.
  const solids: Blocker[] = [];
  const benches: readonly (readonly [number, number, number])[] = [
    [-2457.5, -2694, -1.62],
    [-2463.6, -2660, -1.2],
    [-2449.8, -2646, -1.9],
    [-2450.4, -2618, -1.75],
  ];
  const groundBy = (x: number, z: number): number => banks.heightAt(x, z) ?? host.groundAt(x, z);
  for (const [x, z, turn] of benches) {
    const y = groundBy(x, z) - at.y;
    green.at(x - at.x, y, z - at.z, turn, () => {
      for (const side of [-0.75, 0.75]) green.box(side, 0, 0, 0.07, 0.44, 0.46, IRON);
      green.box(0, 0.42, 0.02, 1.9, 0.05, 0.46, BENCH);
      green.box(0, 0.62, -0.24, 1.9, 0.32, 0.05, BENCH);
      for (const side of [-0.75, 0.75])
        strut(green, [side, 0.4, -0.22], [side, 0.95, -0.27], 0.06, IRON);
    });
    const [s, c] = [Math.sin(turn) * 0.3, Math.cos(turn) * 0.3];
    const [wx, wz] = [c / 0.3, -s / 0.3];
    solids.push(
      outlined(
        [
          [x - wx + s, z - wz + c],
          [x + wx + s, z + wz + c],
          [x + wx - s, z + wz - c],
          [x - wx - s, z - wz - c],
        ],
        at.y + y + 0.6,
      ),
    );
  }
  yield;
  const bank = green.finish();
  meshes.push(meshOf(host, 'sight-palace-bank', bank.body, at));

  const mirror = createMirror(host, 'sight-palace-water', yield* fillLagoon(host), WATER_Y);
  meshes.push(mirror.mesh);
  yield;
  const birds = createPalaceBirds(host, at, WATER_Y, homes, (x, z) => isDeep(host, x, z), {
    x: at.x,
    y: FLOOR_Y + P.cornice - 0.15,
    z: at.z,
    r: P.inner - 0.5,
  });
  meshes.push(birds.mesh);
  yield;

  // Bread on its way.
  const loaf = new PlaceBuilder();
  for (let i = 0; i < CRUMBS; i += 1) {
    const [turn, away] = [roll() * 6.3, 0.15 + roll() * 0.55];
    ball(
      loaf,
      Math.sin(turn) * away,
      roll() * 0.3,
      Math.cos(turn) * away,
      [0.045, 0.03, 0.045],
      { hex: 0xe2b77c },
      4,
      3,
    );
  }
  const bread = meshOf(host, 'sight-palace-bread', loaf.build(), at);
  bread.visible = false;
  bread.frustumCulled = false;
  meshes.push(bread);

  // What is solid: the piers, the columns with their feet, and the great boxes are out of reach.
  const octagonAt = (r: number, turn: number, side: number): readonly [number, number] => [
    Math.cos(turn) * r - Math.sin(turn) * side,
    -(Math.sin(turn) * r + Math.cos(turn) * side),
  ];
  const half = (r: number): number => r * Math.tan(Math.PI / 8);
  for (let i = 0; i < 8; i += 1) {
    const [t0, t1] = [(i * Math.PI) / 4, ((i + 1) * Math.PI) / 4];
    const corners = [
      octagonAt(P.face, t0, P.open),
      octagonAt(P.face, t0, half(P.face)),
      octagonAt(P.face, t1, -P.open),
      octagonAt(P.inner, t1, -P.open),
      octagonAt(P.inner, t0, half(P.inner)),
      octagonAt(P.inner, t0, P.open),
    ].map(([x, z]) => PALACE_LAID.out(x, z));
    solids.push(outlined(facingOut(corners), FLOOR_Y + P.cornice));
  }
  for (const { x, z, r, top } of COLUMNS) {
    const foot = r * 1.4;
    solids.push(PALACE_LAID.solid(x - foot, z - foot, x + foot, z + foot, top));
  }
  yield;

  const under = PALACE_LAID.out(0, 0);
  const across = PALACE_LAID.out(31, -5);
  const people: readonly StagedPerson[] = [
    {
      id: 'tourist',
      at: { x: across[0], z: across[1], headingRad: Math.PI * 0.42 },
      y: palaceFloorAt(...across) ?? FLOOR_Y,
      says: ['It was built to last one summer. In 1915.'],
    },
    {
      id: 'dogWalker',
      at: { x: -2456.6, z: -2676.5, headingRad: -1.5 },
      y: groundBy(-2456.6, -2676.5),
      says: ['The swans run this place. We only visit.'],
    },
    {
      id: 'optimist',
      at: { x: PALACE_LAID.out(-7, 5)[0], z: PALACE_LAID.out(-7, 5)[1], headingRad: 1.1 },
      y: FLOOR_Y,
      says: ['Stand in the middle and whistle. Go on.'],
    },
  ];

  const birdsong = createMurmur(mixer, [['ambPark', 0.8]]);
  const seen = [birds.mesh];
  let inWater: Mesh | null = null;
  let boost = 0;
  let checkS = 0;
  let wadedM = 0;
  /** Where bread would come down, if there is water near enough. */
  let shore: readonly [number, number] | null = null;
  let thrown: { readonly from: Point; readonly to: Point; atS: number; isIn: boolean } | null =
    null;

  const findShore = (now: Readonly<Step>): void => {
    shore = null;
    for (const off of [0, 0.5, -0.5, 1.1, -1.1]) {
      const turn = now.headingRad + off;
      for (const far of [REACHES_M, 5]) {
        const [x, z] = [now.x + Math.sin(turn) * far, now.z + Math.cos(turn) * far];
        if (!isDeep(host, x, z)) continue;
        shore = [x, z];
        return;
      }
    }
  };
  const feed: Spot = {
    prompt: 'to feed the swans',
    run(): void {
      if (last === null || shore === null) return;
      const [s, c] = [Math.sin(last.headingRad), Math.cos(last.headingRad)];
      thrown = {
        from: [last.x + s * 0.4 - c * 0.3, last.y + HAND_Y, last.z + c * 0.4 + s * 0.3],
        to: [shore[0], WATER_Y, shore[1]],
        atS: 0,
        isIn: false,
      };
      if (!mixer.cue('swing', { strength: 0.4, rate: 1.3 })) mixer.play('placeItem');
    },
  };
  const echo: Spot = {
    prompt: 'to whistle under the dome',
    run(): void {
      playSound(mixer, whistle(), 0.3);
      echoes = 0;
      echoS = 0;
      birds.startle();
      mixer.cue('birdCall', { strength: 0.7, delayS: 0.4 });
    },
  };
  let echoes = ECHOES;
  let echoS = 0;
  let last: Step | null = null;

  return {
    meshes,
    people,
    landAt: (x, z) => palaceFloorAt(x, z) ?? bedAt(host, x, z) ?? banks.heightAt(x, z),
    surfaceAt: (x, z) =>
      palaceFloorAt(x, z) !== null
        ? 'pavement'
        : bedAt(host, x, z) !== null || banks.heightAt(x, z) !== null
          ? 'yard'
          : null,
    collectBlockers(x, z, radiusM, out): void {
      for (const one of solids) if (isNear(one, x, z, radiusM)) out.push(one);
    },
    offer(now): Spot | null {
      if (thrown !== null) return null;
      if (Math.hypot(now.x - under[0], now.z - under[1]) < UNDER_DOME_M)
        return echoes < ECHOES ? null : echo;
      return shore === null ? null : feed;
    },
    step(now): void {
      last = last === null ? { ...now } : Object.assign(last, now);
      if (Math.abs(boost - now.boost) > 0.04) {
        boost = now.boost;
        for (const one of carved) one.light(boost);
        bank.light(boost);
      }
      checkS -= now.deltaS;
      if (checkS <= 0) {
        checkS = 0.25;
        if (now.onFoot) findShore(now);
        else shore = null;
        for (const { mesh, feet } of wings) {
          if (mesh === undefined) continue;
          const reach = mesh.visible ? FLUTED_M + 6 : FLUTED_M;
          mesh.visible = feet.some(([x, z]) => Math.hypot(now.x - x, now.z - z) < reach);
        }
        if (inWater === null) {
          const plain = findPlain(host.scene);
          if (plain !== null) {
            inWater = plain;
            host.scene.add(plain);
          }
        }
        const isBy = Math.hypot(now.x - at.x, now.z - at.z) < 130 && !now.night;
        if (isBy) birdsong.start();
        else birdsong.stop();
      }
      mirror.step(now.elapsedS, host.scene, seen);
      birds.step(now);
      // Rings run out from somebody's knees.
      if (now.onFoot && now.y < WATER_Y - 0.1 && isInLagoon(now.x, now.z)) {
        wadedM += now.speedMps * now.deltaS;
        if (wadedM > 1.1) {
          wadedM = 0;
          mirror.ring(now.x, now.z);
          mixer.cue('splash', { strength: 0.18, rate: 1.5 });
        }
      }
      if (echoes < ECHOES) {
        echoS += now.deltaS;
        if (echoS > ECHO_S) {
          echoS = 0;
          echoes += 1;
          playSound(mixer, whistle(), 0.2 * 0.62 ** echoes, echoes % 2 === 0 ? -0.6 : 0.6);
        }
      }
      if (thrown === null) return;
      thrown.atS += now.deltaS;
      const t = Math.min(1, thrown.atS / THROW_S);
      const mix = (i: 0 | 1 | 2): number =>
        (thrown?.from[i] ?? 0) + ((thrown?.to[i] ?? 0) - (thrown?.from[i] ?? 0)) * t;
      bread.visible = true;
      bread.position.set(mix(0), mix(1) + Math.sin(t * Math.PI) * 1.5, mix(2));
      bread.scale.setScalar(0.25 + t * 0.9);
      if (t === 1) {
        if (!thrown.isIn) {
          thrown.isIn = true;
          mirror.ring(thrown.to[0], thrown.to[2]);
          mixer.cue('splash', {
            strength: 0.25,
            rate: 1.7,
            at: { x: thrown.to[0], z: thrown.to[2] },
          });
          birds.call(thrown.to[0], thrown.to[2]);
          playSound(mixer, quack(), 0.16);
        }
        // It floats a while, and is gone when they have been at it.
        const floats = thrown.atS - THROW_S;
        bread.scale.set(1.15 + floats * 0.1, 0.12, 1.15 + floats * 0.1);
        if (floats > 5 || (floats > 1.2 && birds.nearest(thrown.to[0], thrown.to[2]) < 1)) {
          thrown = null;
          bread.visible = false;
          playSound(mixer, quack(), 0.1);
        }
      }
    },
    leave(): void {
      birdsong.stop();
      mirror.dispose();
      inWater?.removeFromParent();
      inWater = null;
      thrown = null;
      bread.visible = false;
    },
  };
}

/**
 * The building as the city draws it from further off, for the water alone: ripples hide what the
 * near one has more, and the near one leaves out the walls that only the water would see.
 */
function findPlain(scene: Object3D): Mesh | null {
  let found: Mesh | null = null;
  scene.traverse((node) => {
    if (found !== null || !(node instanceof CitySquare)) return;
    // On a phone it may be the only one so far.
    const plain = (node.levels[1] ?? node.levels[0])?.object;
    if (!(plain instanceof Mesh)) return;
    const whole = node.wholeOf(plain);
    if (whole.boundingBox === null) whole.computeBoundingBox();
    const box = whole.boundingBox?.clone().applyMatrix4(plain.matrixWorld);
    if (box === undefined || P.x < box.min.x || P.x > box.max.x) return;
    if (P.z > box.min.z && P.z < box.max.z) found = onlyInMirror(whole, plain);
  });
  return found;
}
