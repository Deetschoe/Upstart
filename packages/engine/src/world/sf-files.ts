/**
 * Downloads of San Francisco, and a head start on them.
 *
 * Free roam opens in the Mission and only then asks for the city, but a player who picked it from
 * the menu is certain to need both. {@link warmSfPreview} starts the city as soon as they have
 * chosen; the loader then finds the download under way instead of starting one.
 *
 * Kept free of three.js so that the menu can call it without waiting for the game's code.
 */
import { deviceProfile } from '../render/device-profile.js';

/** What `scripts/optimise-sf.mjs` made: the city to draw, and the ground and streets to use. */
export const CITY_URL = '/content/sf/city.bin';
export const GROUND_URL = '/content/sf/ground.bin';
/** The same city cut up for a phone, by `scripts/sf-phone-city.mjs`. Only a published game has it. */
export const PHONE_FOLDER = '/content/sf/phone/';
/** Every square as it looks from afar. `sf-close.ts` fetches the others. */
export const PHONE_CITY_URL = `${PHONE_FOLDER}start.bin`;
/** What `scripts/sf-furniture.mjs` planted: see `sf-furniture.ts`. */
export const FURNITURE_URL = '/content/sf/furniture.bin';
/** The same for the city round the model, from `scripts/outer/furniture.mjs`. */
export const OUTER_FURNITURE_URL = '/content/sf/outer/furniture.bin';
/** What `sf-ways.ts` reads. Only fetched when the browser has to build the city itself. */
export const WAYS_URL = '/content/osm/san-francisco-ways.txt';
/** What `sf-land-use.ts` reads, at the same time. */
export const LAND_USE_URL = '/content/osm/san-francisco-land.txt';

/** Where the first download of this device is. */
export const cityUrl = (): string =>
  deviceProfile().farCopyM === null ? CITY_URL : PHONE_CITY_URL;

type Progress = (received: number, total: number | null) => void;

interface Download {
  /** The whole file, or null when it is not there. */
  readonly bytes: Promise<ArrayBuffer | null>;
  /** Tells `listener` where the download is now, and every time that changes. */
  follow(listener: Progress): void;
}

const warm = new Map<string, Download>();

function download(url: string, init: RequestInit): Download {
  let received = 0;
  let total: number | null = null;
  let started = false;
  let listener: Progress | null = null;

  async function run(): Promise<ArrayBuffer | null> {
    // Asks whether the browser's own copy is still the one: it has to fit the city round it.
    const response = await fetch(url, { cache: 'no-cache', ...init });
    if (!response.ok) {
      return null;
    }
    // The length is of what crosses the wire. A server that compresses on the way sends fewer
    // bytes than arrive here, and then nobody knows how far along this is.
    const declared = Number(response.headers.get('content-length') ?? '');
    const encoded = response.headers.get('content-encoding') !== null;
    total = !encoded && Number.isFinite(declared) && declared > 0 ? declared : null;
    started = true;
    listener?.(received, total);
    const body = response.body;
    if (body === null) {
      // No streaming body: a test double, or a browser that gave us the whole thing at once.
      return response.arrayBuffer();
    }

    const reader = body.getReader();
    // Laid straight into its place when the length is known, or it would all be here twice.
    let bytes = new Uint8Array(total ?? 1 << 20);
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (received + value.byteLength > bytes.byteLength) {
        const larger = new Uint8Array(Math.max(2 * bytes.byteLength, received + value.byteLength));
        larger.set(bytes.subarray(0, received));
        bytes = larger;
      }
      bytes.set(value, received);
      received += value.byteLength;
      listener?.(received, total);
    }

    return received === bytes.byteLength ? bytes.buffer : bytes.slice(0, received).buffer;
  }

  return {
    bytes: run(),
    follow(next): void {
      listener = next;
      if (started) {
        next(received, total);
      }
    },
  };
}

/**
 * Streams a file into memory, saying how far along it is, or null when it is not there.
 *
 * `GLTFLoader.loadAsync` has an `onProgress` of its own, but it gives nothing to hang a cancel
 * on, so the bytes are pulled here and handed to the parser already in memory.
 */
export async function fetchBytes(
  url: string,
  signal: AbortSignal | undefined,
  onProgress: Progress,
): Promise<ArrayBuffer | null> {
  const early = warm.get(url);
  // Used once. Kept, it would be twenty megabytes held for a city that is already built.
  warm.delete(url);
  if (early !== undefined) {
    early.follow(onProgress);
    try {
      return await early.bytes;
    } catch {
      // The head start failed or was called off, which says nothing about this attempt.
      signal?.throwIfAborted();
    }
  }
  const job = download(url, signal === undefined ? {} : { signal });
  job.follow(onProgress);
  return job.bytes;
}

/** Starts downloading the city now, behind whatever else the page is loading. */
export function warmSfPreview(signal: AbortSignal): void {
  for (const url of [cityUrl(), GROUND_URL]) {
    if (warm.has(url)) {
      continue;
    }
    const job = download(url, { signal, priority: 'low' });
    warm.set(url, job);
    job.bytes.catch(() => {
      // Reported by the load that wants it, if there ever is one.
      if (warm.get(url) === job) {
        warm.delete(url);
      }
    });
  }
}
