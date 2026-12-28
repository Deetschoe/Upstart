/** The real client in the real rooms of the Node relay, without a browser. */

import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { RelayRefusal, connectRelay } from '@upstart/net';
import type { LocalPlayerSnapshot, RelayClient } from '@upstart/net';
import {
  IDENTITY_QUATERNION,
  ROOM_CLOSE,
  ZERO_VEC3,
  createRoomCode,
  parseRoomCode,
} from '@upstart/shared';
import type { PlainLook, PresenceMessage, RoomMessage } from '@upstart/shared';
import { afterEach, expect, it, vi } from 'vitest';

import { createRelay, type Relay } from './relay.js';

const LOOK: PlainLook = {
  version: 1,
  skin: '#d9a27c',
  build: 0.5,
  height: 0.5,
  headSize: 0.5,
  jaw: 0.5,
  nose: 0.5,
  eyeSize: 0.5,
  eyeSpacing: 0.5,
  eyeShape: 'round',
  eyeColour: '#5a7d4e',
  browWeight: 0.5,
  browAngle: 0.5,
  mouth: 'smile',
  freckles: false,
  hair: 'short',
  hairColour: '#4a2f20',
  facialHair: 'none',
  top: 'tee',
  topColour: '#2f7f86',
  bottom: 'trousers',
  bottomColour: '#39455c',
  shoeColour: '#e8e2d6',
  hat: 'none',
  hatColour: '#d9573b',
  eyewear: 'none',
  extra: 'backpack',
};

const fill = (bytes: Uint8Array<ArrayBuffer>): Uint8Array => crypto.getRandomValues(bytes);

let server: Server | null = null;
let relay: Relay | null = null;
const clients: RelayClient[] = [];

afterEach(async () => {
  for (const client of clients.splice(0)) client.close();
  await relay?.close();
  await new Promise<void>((done) => server?.close(() => done()));
});

async function start(): Promise<string> {
  server = createServer();
  relay = createRelay(server);
  await new Promise<void>((done) => server?.listen(0, '127.0.0.1', () => done()));
  return `ws://127.0.0.1:${String((server.address() as AddressInfo).port)}/ws`;
}

async function join(base: string, room: string, name: string): Promise<RelayClient> {
  const client = await connectRelay({
    url: `${base}?room=${parseRoomCode(room)?.id ?? ''}`,
    name,
    friends: { room, session: SESSIONS[name] ?? '', look: LOOK, ride: null },
  });
  clients.push(client);
  return client;
}

const SESSIONS: Record<string, string> = {
  Bo: 'aaaaaaaaaaaa',
  Cy: 'bbbbbbbbbbbb',
  Di: 'cccccccccccc',
};

const at = (x: number, speed = 0): LocalPlayerSnapshot => ({
  position: { x, y: 0, z: 0 },
  rotation: IDENTITY_QUATERNION,
  velocity: speed === 0 ? ZERO_VEC3 : { x: speed, y: 0, z: 0 },
  state: 'walking',
  vehicleId: null,
});

it('says nothing alone, and shows a newcomer where somebody already stands', async () => {
  const base = await start();
  const room = createRoomCode(fill).code;
  const bo = await join(base, room, 'Bo');
  expect(bo.maybeSend(at(42), 0)).toBe(false);

  const cy = await join(base, room, 'Cy');
  await vi.waitFor(() => expect(bo.maybeSend(at(42), performance.now())).toBe(true));
  await vi.waitFor(() => expect(cy.sample(performance.now())[0]?.position.x).toBeCloseTo(42));
});

it('tells the others what somebody has got into', async () => {
  const base = await start();
  const room = createRoomCode(fill).code;
  const bo = await join(base, room, 'Bo');
  const cy = await join(base, room, 'Cy');
  const seen: PresenceMessage[] = [];
  cy.onPresence((presence) => seen.push(presence));
  bo.sendPresence({ ride: { kind: 'bus', paint: 7 } });
  await vi.waitFor(() => expect(seen).toHaveLength(1));
  expect(seen[0]).toMatchObject({ playerId: bo.playerId, ride: { kind: 'bus', paint: 7 } });
});

it('takes the old link back for newcomers and gives the new one to everybody inside', async () => {
  const base = await start();
  const room = createRoomCode(fill).code;
  const bo = await join(base, room, 'Bo');
  const cy = await join(base, room, 'Cy');
  const rooms: RoomMessage[] = [];
  cy.onRoom((message) => rooms.push(message));
  bo.renewRoom();
  await vi.waitFor(() => expect(rooms.at(-1)?.code).not.toBe(room));

  const refusal = await join(base, room, 'Di').catch((error: unknown) => error);
  expect(refusal).toBeInstanceOf(RelayRefusal);
  expect((refusal as RelayRefusal).code).toBe(ROOM_CLOSE.linkClosed);
  await expect(join(base, rooms.at(-1)?.code ?? '', 'Di')).resolves.toBeDefined();
});
