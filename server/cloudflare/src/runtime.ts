/**
 * The few parts of Cloudflare's runtime that a room needs, as types.
 *
 * Written out because the package that has them all replaces the browser's own types for every
 * file in the repository. From developers.cloudflare.com/durable-objects/api, December 2026.
 */

/** One end of a connection that outlives the memory of whoever holds it. */
export interface HibernatingSocket {
  readonly readyState: number;
  send(data: string | ArrayBuffer): void;
  close(code?: number, reason?: string): void;
  /** Kept through a sleep. At most 16 KB. */
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}

export interface RoomStorage {
  get(key: string): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
  deleteAll(): Promise<void>;
  setAlarm(atMs: number): Promise<void>;
}

export interface RoomState {
  readonly storage: RoomStorage;
  blockConcurrencyWhile(work: () => Promise<void>): Promise<void>;
  acceptWebSocket(socket: HibernatingSocket): void;
  getWebSockets(): HibernatingSocket[];
  setWebSocketAutoResponse(pair: unknown): void;
  getWebSocketAutoResponseTimestamp(socket: HibernatingSocket): Date | null;
}

export interface RoomNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
}

export interface Env {
  readonly ROOMS: RoomNamespace;
  /** Whole origins with commas between them. */
  readonly ALLOWED_ORIGINS?: string;
}

/** What the runtime puts among the globals. */
export interface WorkerGlobals {
  readonly WebSocketPair: new () => {
    readonly 0: HibernatingSocket;
    readonly 1: HibernatingSocket;
  };
  readonly WebSocketRequestResponsePair: new (request: string, response: string) => object;
}

export const workerGlobals = (): WorkerGlobals => globalThis as unknown as WorkerGlobals;
