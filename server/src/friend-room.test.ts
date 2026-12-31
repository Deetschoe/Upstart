import { decodeInstanceFrame, encodeSnapshot } from '@upstart/net';
import {
  KEEPALIVE_REPLY,
  KEEPALIVE_REQUEST,
  NET_SCHEMA_VERSION,
  NET_SNAPSHOT_BYTE_LENGTH,
  ROOM_CLOSE,
  createRoomCode,
  type PlayerTransformSnapshot,
} from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import {
  SILENT_AFTER_MS,
  createFriendRoom,
  isAllowedOrigin,
  type FriendGuest,
  type FriendRoom,
  type SavedFriend,
} from './friend-room.js';

const fill = (bytes: Uint8Array<ArrayBuffer>): unknown => crypto.getRandomValues(bytes);

interface Seat {
  readonly guest: FriendGuest;
  readonly heard: Record<string, unknown>[];
  readonly frames: ArrayBuffer[];
  readonly raw: string[];
  closedWith: number | null;
  saved: SavedFriend | null;
  say(message: object): void;
  last(type: string): Record<string, unknown> | undefined;
}

function sit(room: FriendRoom, saved?: SavedFriend): Seat {
  const heard: Record<string, unknown>[] = [];
  const frames: ArrayBuffer[] = [];
  const raw: string[] = [];
  const socket = {
    send(data: string | ArrayBuffer): void {
      if (typeof data !== 'string') frames.push(data);
      else {
        raw.push(data);
        if (data.startsWith('{')) heard.push(JSON.parse(data) as Record<string, unknown>);
      }
    },
    close(code: number): void {
      seat.closedWith = code;
    },
    save(state: SavedFriend): void {
      seat.saved = state;
    },
  };
  const guest = saved === undefined ? room.connect(socket) : room.adopt(socket, saved);
  const seat: Seat = {
    guest,
    heard,
    frames,
    raw,
    closedWith: null,
    saved: null,
    say: (message) => guest.message(JSON.stringify(message)),
    last: (type) => heard.filter((message) => message['type'] === type).at(-1),
  };
  return seat;
}

function open(key: string | null = null) {
  const code = createRoomCode(fill);
  const clock = { ms: 1_000_000 };
  const rolled: string[] = [];
  const room = createFriendRoom({
    id: code.id,
    key,
    fill,
    onRolled: (next) => rolled.push(next),
    now: () => clock.ms,
  });
  const enter = (name: string, extra: object = {}): Seat => {
    const seat = sit(room);
    seat.say({
      type: 'join',
      name,
      schemaVersion: NET_SCHEMA_VERSION,
      room: code.code,
      ...extra,
    });
    return seat;
  };
  return { code, room, clock, rolled, enter };
}

function step(playerId: number, x: number): ArrayBuffer {
  const snapshot: PlayerTransformSnapshot = {
    schemaVersion: NET_SCHEMA_VERSION,
    playerId,
    position: { x, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: 1, y: 0, z: 0 },
    state: 'walking',
    drunk: false,
    airborne: false,
    vehicleId: null,
    serverTimeMs: 0,
  };
  const buffer = new ArrayBuffer(NET_SNAPSHOT_BYTE_LENGTH);
  encodeSnapshot(new DataView(buffer), 0, snapshot);
  return buffer;
}

describe('a room of friends', () => {
  it('tells friends about each other, and hands a step on at once', () => {
    const { enter } = open();
    const ana = enter('Ana');
    const bo = enter('Bo', { ride: { kind: 'bus', paint: 2 } });
    expect(ana.last('roster')?.['players']).toEqual([
      { playerId: 0, name: 'Ana' },
      { playerId: 1, name: 'Bo', ride: { kind: 'bus', paint: 2 } },
    ]);
    // It claims to be somebody else, which gets it nowhere.
    bo.guest.message(step(0, 12.5));
    expect(bo.frames).toHaveLength(0);
    const frame = decodeInstanceFrame(ana.frames[0] ?? new ArrayBuffer(0));
    expect(frame?.players).toHaveLength(1);
    expect(frame?.players[0]?.playerId).toBe(1);
    expect(frame?.players[0]?.position.x).toBe(12.5);
  });

  it('puts out no cars, no litter and no scoreboard, and carries no blows', () => {
    const { enter } = open();
    const ana = enter('Ana');
    const bo = enter('Bo');
    const kinds = new Set(bo.heard.map((message) => message['type']));
    expect([...kinds].sort()).toEqual(['ack', 'room', 'roster', 'seats']);
    const before = ana.heard.length;
    for (const kind of ['hit', 'death', 'vehicle_enter', 'world_pickup', 'anything']) {
      bo.say({ type: 'event', event: { kind, targetId: 0, damage: 100 } });
    }
    expect(ana.heard).toHaveLength(before);
    bo.say({ type: 'event', event: { kind: 'chat', text: 'hey\u202e you', extra: 1 } });
    expect(ana.last('event')?.['event']).toEqual({ kind: 'chat', text: 'hey you' });
  });

  it('passes on a horn, and nothing that was sent along with it', () => {
    const { enter } = open();
    const ana = enter('Ana');
    const bo = enter('Bo');
    bo.say({ type: 'event', event: { kind: 'horn', isOn: true, extra: 1 } });
    expect(ana.last('event')?.['event']).toEqual({ kind: 'horn', isOn: true });
    const before = ana.heard.length;
    bo.say({ type: 'event', event: { kind: 'horn', isOn: 'yes' } });
    expect(ana.heard).toHaveLength(before);
  });

  it('hands a line for one friend to that friend and back, and to nobody else', () => {
    const { enter } = open();
    const [ana, bo, cy] = ['Ana', 'Bo', 'Cy'].map((name) => enter(name));
    const outside = { kind: 'direct', to: 1, name: 'Bo', text: 'psst\u202e  you', from: 2 };
    ana?.say({ type: 'event', event: outside });
    const got = { senderId: 0, event: { kind: 'direct', to: 1, name: 'Bo', text: 'psst you' } };
    expect(bo?.last('event')).toMatchObject(got);
    expect(ana?.last('event')).toEqual(bo?.last('event'));
    expect(Object.keys(bo?.last('event')?.['event'] ?? {})).not.toContain('from');
    expect(cy?.last('event')).toBeUndefined();
  });

  it('gives a line for somebody who has gone to nobody, whoever has their number now', () => {
    const { enter } = open();
    const ana = enter('Ana');
    enter('Bo').guest.closed();
    const lost = { senderId: 0, event: { kind: 'direct_lost' } };
    ana.say({ type: 'event', event: { kind: 'direct', to: 1, name: 'Bo', text: 'still there?' } });
    expect(ana.last('event')).toMatchObject(lost);
    const cy = enter('Cy');
    expect(cy.last('ack')?.['playerId']).toBe(1);
    ana.say({ type: 'event', event: { kind: 'direct', to: 1, name: 'Bo', text: 'still there?' } });
    expect(cy.last('event')).toBeUndefined();
    expect(ana.heard.filter(({ type }) => type === 'event')).toHaveLength(2);
  });

  it('counts lines for one friend and lines for all of them together', () => {
    const { enter, clock } = open();
    const ana = enter('Ana');
    const bo = enter('Bo');
    const secret = { type: 'event', event: { kind: 'direct', to: 1, name: 'Bo', text: 'hi' } };
    ana.say(secret);
    ana.say({ type: 'event', event: { kind: 'chat', text: 'hi' } });
    ana.say(secret);
    ana.say(secret);
    expect(bo.heard.filter(({ type }) => type === 'event')).toHaveLength(3);
    expect(ana.last('event')).toMatchObject({ event: { kind: 'chat_refused' } });
    clock.ms += 5000;
    ana.say(secret);
    expect(bo.heard.filter(({ type }) => type === 'event')).toHaveLength(4);
    // Garbled, empty, or to themselves: nothing at all.
    const before = ana.heard.length;
    ana.say({ type: 'event', event: { kind: 'direct', name: 'Bo', text: 'hi' } });
    ana.say({ type: 'event', event: { kind: 'direct', to: 1, name: 'Bo', text: '\u200b' } });
    ana.say({ type: 'event', event: { kind: 'direct', to: 0, name: 'Ana', text: 'me' } });
    expect(ana.heard).toHaveLength(before);
  });

  it('is full at eight, and has room again when one leaves', () => {
    const { enter, room } = open();
    const friends = Array.from({ length: 8 }, (_, i) => enter(`Friend ${String(i)}`));
    expect(room.size).toBe(8);
    expect(enter('Ninth').closedWith).toBe(ROOM_CLOSE.full);
    friends[3]?.guest.closed();
    const late = enter('Late');
    expect(late.closedWith).toBeNull();
    // The place that came free, and nobody else's.
    expect(late.last('ack')?.['playerId']).toBe(3);
  });

  it('closes the old link to newcomers only, and only for the host', () => {
    const { enter, code, rolled } = open();
    const ana = enter('Ana');
    const bo = enter('Bo');
    bo.say({ type: 'renew-room' });
    expect(rolled).toHaveLength(0);
    ana.say({ type: 'renew-room' });
    const next = bo.last('room')?.['code'];
    expect(next).not.toBe(code.code);
    expect(rolled).toEqual([String(next).slice(12)]);
    expect(bo.closedWith).toBeNull();
    const stranger = enter('Stranger');
    expect(stranger.closedWith).toBe(ROOM_CLOSE.linkClosed);
    // Not a name, not a number of friends.
    expect(stranger.raw).toEqual([]);
    expect(enter('Cy', { room: next }).last('ack')?.['playerId']).toBe(2);
  });

  it('gives a dropped friend their own place back, even on a closed link', () => {
    const { enter } = open();
    const session = 'abcdefghjkmn';
    const ana = enter('Ana', { session });
    const bo = enter('Bo');
    ana.say({ type: 'renew-room' });
    const again = enter('Ana', { session });
    expect(ana.closedWith).toBe(ROOM_CLOSE.replaced);
    expect(again.last('ack')).toMatchObject({ playerId: 0, name: 'Ana' });
    expect(again.last('room')?.['hostId']).toBe(0);
    ana.guest.closed();
    expect(bo.last('leave')).toBeUndefined();
    expect(JSON.stringify(bo.heard)).not.toContain(session);
  });

  it('passes on what somebody wears and drives, to late comers too', () => {
    const { enter } = open();
    const ana = enter('Ana');
    const bo = enter('Bo');
    ana.say({ type: 'presence', ride: { kind: 'truck', paint: 1 } });
    expect(bo.last('presence')).toEqual({
      type: 'presence',
      playerId: 0,
      ride: { kind: 'truck', paint: 1 },
    });
    const cy = enter('Cy');
    expect(JSON.stringify(cy.last('roster'))).toContain('truck');
    ana.say({ type: 'presence', look: { hat: 'http://evil' } });
    expect(JSON.stringify(bo.heard)).not.toContain('evil');
  });

  it('shuts out the slow, the garbled and the noisy', () => {
    const { room, enter } = open();
    const silent = sit(room);
    silent.guest.expire();
    expect(silent.closedWith).toBe(ROOM_CLOSE.tooLate);
    const garbled = sit(room);
    garbled.guest.message('GET / HTTP/1.1');
    expect(garbled.closedWith).toBe(ROOM_CLOSE.badJoin);
    expect(enter('Old', { schemaVersion: 99 }).closedWith).toBe(ROOM_CLOSE.outOfDate);
    const noisy = enter('Noisy');
    for (let i = 0; i < 80; i += 1) noisy.guest.message(step(0, i));
    expect(noisy.closedWith).toBe(ROOM_CLOSE.tooMuch);
    const huge = enter('Huge');
    huge.guest.message('x'.repeat(20_000));
    expect(huge.closedWith).toBe(ROOM_CLOSE.tooMuch);
    expect(room.connections).toBe(0);
  });

  it('keeps a friend who turns the microphone on beside seven others', () => {
    const { enter, room } = open();
    const all = ['Ana', 'Bo', 'Cy', 'Di', 'Ed', 'Flo', 'Gus', 'Hal'].map((name) => enter(name));
    const [ana] = all;
    for (let to = 1; to < all.length; to += 1) {
      ana?.say({ type: 'voice-offer', to, from: 0, payload: 'v=0' });
      for (let i = 0; i < 20; i += 1) {
        ana?.say({ type: 'voice-ice', to, from: 0, payload: `candidate:${i}` });
      }
    }
    for (let i = 0; i < 15; i += 1) ana?.guest.message(step(0, i));
    expect(ana?.closedWith).toBeNull();
    expect(room.size).toBe(8);
    expect(all[7]?.heard.filter(({ type }) => type === 'voice-ice')).toHaveLength(20);
    for (let i = 0; i < 300; i += 1) ana?.say({ type: 'ping', sentAtMs: i });
    expect(ana?.closedWith).toBe(ROOM_CLOSE.tooMuch);
  });

  it('makes way for a friend where somebody stopped answering', () => {
    const { enter, clock, room } = open();
    const gone = enter('Gone');
    const here = enter('Here');
    clock.ms += SILENT_AFTER_MS - 1000;
    here.guest.message(KEEPALIVE_REQUEST);
    expect(here.raw.at(-1)).toBe(KEEPALIVE_REPLY);
    clock.ms += 2000;
    enter('New');
    expect(gone.closedWith).toBe(ROOM_CLOSE.tooLate);
    expect(here.closedWith).toBeNull();
    expect(room.size).toBe(2);
  });

  it('lets nobody go on standing there who stopped answering', () => {
    const { enter, clock } = open();
    const gone = enter('Gone');
    const here = enter('Here');
    for (let s = 0; s <= SILENT_AFTER_MS / 1000 + 10; s += 25) {
      here.guest.message(KEEPALIVE_REQUEST);
      clock.ms += 25_000;
    }
    here.guest.message(step(1, 1));
    expect(gone.closedWith).toBe(ROOM_CLOSE.tooLate);
    expect(here.last('leave')).toEqual({ type: 'leave', playerId: 0 });
    expect(here.closedWith).toBeNull();
  });

  it('remembers everybody through a sleep', () => {
    const { enter, code } = open();
    const ana = enter('Ana');
    const bo = enter('Bo');
    ana.say({ type: 'renew-room' });
    // Another object altogether, as after a night on Cloudflare: only what was saved is left.
    const woken = createFriendRoom({ id: code.id, key: null, fill, onRolled: () => undefined });
    const [anaSaved, boSaved] = [ana.saved, bo.saved];
    if (anaSaved === null || boSaved === null) throw new Error('nothing was saved');
    const boAgain = sit(woken, boSaved);
    const anaAgain = sit(woken, anaSaved);
    anaAgain.guest.message(step(0, 3));
    expect(boAgain.frames).toHaveLength(1);
    const late = sit(woken);
    late.say({ type: 'join', name: 'Cy', schemaVersion: NET_SCHEMA_VERSION, room: code.code });
    expect(late.closedWith).toBe(ROOM_CLOSE.linkClosed);
    anaAgain.say({ type: 'renew-room' });
    expect(boAgain.last('room')?.['hostId']).toBe(0);
    // Small enough for what Cloudflare lets a socket remember.
    expect(JSON.stringify(anaSaved).length).toBeLessThan(1024);
  });
});

describe('whose page is asking', () => {
  it.each([
    ['https://up.example', 'up.example', [], true],
    ['https://evil.example', 'up.example', [], false],
    ['https://game.example', 'rooms.example', ['https://game.example'], true],
    ['null', 'up.example', [], false],
    [null, 'up.example', [], false],
  ] as const)('%s at %s', (origin, host, allowed, isAllowed) => {
    expect(isAllowedOrigin(origin, host, allowed)).toBe(isAllowed);
  });
});

describe('the seats of a car in a room', () => {
  interface Car {
    readonly id: number;
    readonly keeper: number;
    readonly seats: readonly (number | null)[];
    readonly at: { readonly x: number; readonly speedMps: number } | null;
  }
  const carsOf = (seat: Seat): readonly Car[] =>
    (seat.last('seats')?.['cars'] ?? []) as readonly Car[];
  const at = { x: 5, y: 1, z: 7, headingRad: 0.5, speedMps: 0 };
  const bring = (kind = 'car', extra: object = {}): object => ({
    type: 'seat',
    do: 'bring',
    ride: { kind, paint: 1 },
    at,
    seat: 0,
    ...extra,
  });
  const into = (car: number): object => ({ type: 'seat', do: 'in', car });

  function driving(x: number, speedMps: number): ArrayBuffer {
    const buffer = new ArrayBuffer(NET_SNAPSHOT_BYTE_LENGTH);
    encodeSnapshot(new DataView(buffer), 0, {
      schemaVersion: NET_SCHEMA_VERSION,
      playerId: 0,
      position: { x, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
      velocity: { x: 0, y: 0, z: speedMps },
      state: 'driving',
      drunk: false,
      airborne: false,
      vehicleId: null,
      serverTimeMs: 0,
    });
    return buffer;
  }

  it('gives them out first come, first served, and never the wheel twice', () => {
    const { enter } = open();
    const [ana, bo, cy, di, eve] = ['Ana', 'Bo', 'Cy', 'Di', 'Eve'].map((name) => enter(name)) as [
      Seat,
      Seat,
      Seat,
      Seat,
      Seat,
    ];
    ana.say(bring());
    const id = carsOf(bo)[0]?.id ?? 0;
    expect(carsOf(bo)[0]?.seats).toEqual([0, null, null, null]);
    for (const friend of [bo, cy, di]) friend.say(into(id));
    expect(carsOf(ana)[0]?.seats).toEqual([0, 1, 2, 3]);
    eve.say(into(id));
    expect(eve.last('seats')?.['answer']).toBe('no');
    expect(ana.last('seats')?.['answer']).toBeUndefined();

    // Two of them reach for the wheel at once.
    ana.say({ type: 'seat', do: 'out', at: { ...at, speedMps: 9 } });
    expect(carsOf(eve)[0]).toMatchObject({
      keeper: 1,
      seats: [null, 1, 2, 3],
      at: { speedMps: 9 },
    });
    cy.say({ type: 'seat', do: 'swap', to: 0 });
    di.say({ type: 'seat', do: 'swap', to: 0 });
    // Whoever was slower keeps the seat they have.
    expect(di.last('seats')?.['answer']).toBe('no');
    expect(carsOf(eve)[0]?.seats).toEqual([2, 1, null, 3]);
  });

  it('leaves the car to whoever still sits in it when the driver is gone without a word', () => {
    const { enter } = open();
    const ana = enter('Ana');
    const bo = enter('Bo');
    ana.say(bring());
    bo.say(into(carsOf(bo)[0]?.id ?? 0));
    ana.guest.message(driving(40, 12));
    ana.guest.closed();
    const [car] = carsOf(bo);
    expect(car).toMatchObject({ keeper: 1, seats: [null, 1, null, null] });
    expect(car?.at?.x).toBeCloseTo(40);
    expect(car?.at?.speedMps).toBeCloseTo(12);
    // Whoever comes later sees it standing there with Bo in it.
    expect(carsOf(enter('Cy'))).toEqual(carsOf(bo));
    // And it goes with the last of them.
    bo.guest.closed();
    expect(carsOf(enter('Di'))).toEqual([]);
  });

  it('knows the seats again after a sleep', () => {
    const { code, room, enter } = open();
    const ana = enter('Ana');
    const bo = enter('Bo');
    ana.say(bring());
    bo.say(into(carsOf(bo)[0]?.id ?? 0));
    ana.guest.message(driving(61, 0));
    const before = carsOf(bo);
    expect(room.size).toBe(2);
    const awake = createFriendRoom({ id: code.id, key: null, fill, onRolled: () => undefined });
    if (ana.saved === null || bo.saved === null) throw new Error('nobody was written down');
    const anaAgain = sit(awake, ana.saved);
    const boAgain = sit(awake, bo.saved);
    anaAgain.guest.closed();
    expect(carsOf(boAgain)[0]).toMatchObject({ id: before[0]?.id, seats: [null, 1, null, null] });
    expect(carsOf(boAgain)[0]?.at?.x).toBeCloseTo(61);
  });

  it('keeps the seat of a friend whose connection dropped and came back', () => {
    const { enter } = open();
    const session = '0123456789ab';
    const ana = enter('Ana', { session });
    const bo = enter('Bo');
    ana.say(bring());
    bo.say(into(carsOf(bo)[0]?.id ?? 0));
    const again = enter('Ana', { session });
    expect(ana.closedWith).toBe(ROOM_CLOSE.replaced);
    expect(carsOf(again)[0]?.seats).toEqual([0, 1, null, null]);
  });

  it('takes no nonsense', () => {
    const { enter } = open();
    const ana = enter('Ana');
    const bo = enter('Bo');
    const before = bo.heard.length;
    for (const wrong of [
      bring('ufo'),
      bring('car', { at: { ...at, x: null } }),
      bring('car', { at: { ...at, x: 1e12 } }),
      bring('car', { seat: 7 }),
      bring('car', { car: -1 }),
      { type: 'seat', do: 'in', car: 'all' },
      { type: 'seat', do: 'fly' },
      { type: 'seat' },
    ])
      ana.say(wrong);
    expect(bo.heard).toHaveLength(before);
    ana.say(into(77));
    expect(ana.last('seats')?.['answer']).toBe('no');
    // A car nobody can place must not reach anybody either.
    ana.say(bring());
    ana.guest.message(driving(Number.NaN, 0));
    ana.guest.closed();
    expect(carsOf(bo)).toEqual([]);
  });
});
