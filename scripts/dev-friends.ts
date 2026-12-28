/**
 * Rooms of friends inside `pnpm dev`, so that one command is all it takes to try Online Mode.
 *
 * The room itself is the relay's own code, loaded the way Vite loads the game's. Only sockets
 * that name a room are taken: Vite has one of its own, and the Mission's relay is another program.
 */

import type { FriendRooms, FriendRoomsOptions } from '../server/src/friend-rooms.js';

import type { Plugin } from 'vite';

/** What of it is used here. */
interface FriendRoomsModule {
  createFriendRooms(options?: FriendRoomsOptions): FriendRooms;
}

export function friendRoomsDevServer(): Plugin {
  return {
    name: 'upstart-friend-rooms',
    apply: 'serve',
    async configureServer(server) {
      const { httpServer } = server;
      if (httpServer === null) return;
      const loaded = await server.ssrLoadModule('/server/src/friend-rooms.ts');
      const { createFriendRooms } = loaded as unknown as FriendRoomsModule;
      const rooms: FriendRooms = createFriendRooms();
      httpServer.on('upgrade', (request, socket, head) => {
        const { pathname, searchParams } = new URL(request.url ?? '/', 'http://relay.invalid');
        if (pathname === '/ws' && searchParams.has('room')) rooms.upgrade(request, socket, head);
      });
      httpServer.on('close', () => void rooms.close());
    },
  };
}
