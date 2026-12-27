/**
 * The speaker inside a DualSense, found and switched on.
 *
 * Over USB the pad is two devices. One is an ordinary sound card, which is what
 * `audio/mixer.ts` plays into. The other is the HID pad itself, which has to be told to send
 * that sound to the built-in speaker at a volume anyone can hear. A page needs permission for
 * each, and only Chromium offers the second.
 *
 * **Every step is optional and the last resort is the computer's own speakers.** Safari,
 * Firefox, an Xbox pad, a Bluetooth connection (which carries no audio at all) and a refused
 * prompt all end in a sentence for the settings panel to show and a game that sounds exactly
 * as it did before.
 */

/** Where sound effects go. */
export type SoundOutput = 'computer' | 'both' | 'controller';

export type SpeakerResult =
  { readonly ok: true; readonly sinkId: string } | { readonly ok: false; readonly reason: string };

const SONY_VENDOR_ID = 0x054c;
/** DualSense, and DualSense Edge. */
const DUALSENSE_PRODUCT_IDS: readonly number[] = Object.freeze([0x0ce6, 0x0df2]);

const USB_REPORT_ID = 0x02;
const USB_REPORT_BYTES = 47;

/** The part of WebHID this uses. TypeScript's DOM library does not describe the API at all. */
interface HidDevice {
  readonly opened: boolean;
  readonly vendorId: number;
  readonly productId: number;
  open(): Promise<void>;
  sendReport(reportId: number, data: Uint8Array): Promise<void>;
}

interface Hid {
  getDevices(): Promise<HidDevice[]>;
  requestDevice(options: {
    filters: readonly { vendorId: number; productId: number }[];
  }): Promise<HidDevice[]>;
}

/**
 * The report that routes audio to the built-in speaker.
 *
 * Only the two flags for speaker volume and audio routing are raised, so every other field in
 * the report — rumble, lights, triggers — is ignored by the pad and stays as it was.
 */
export function speakerReport(): Uint8Array {
  const report = new Uint8Array(USB_REPORT_BYTES);
  report[0] = 0x20 | 0x80;
  // The useful range is 0x3d–0x64; below it the speaker is silent rather than quiet.
  report[5] = 0x64;
  report[7] = 0x30;
  return report;
}

/** The pad's sound card among the machine's outputs, or `null`. */
export function findControllerSink(
  devices: readonly Pick<MediaDeviceInfo, 'kind' | 'label' | 'deviceId'>[],
): string | null {
  const match = devices.find(
    (device) =>
      device.kind === 'audiooutput' &&
      // Chrome lists the default output a second time under these ids, with the device's name
      // in the label. Following one would follow the default, wherever it goes next.
      device.deviceId !== 'default' &&
      device.deviceId !== 'communications' &&
      /dualsense|wireless controller/i.test(device.label),
  );
  return match?.deviceId ?? null;
}

function browserHid(): Hid | null {
  return typeof navigator !== 'undefined' && 'hid' in navigator ? (navigator.hid as Hid) : null;
}

async function wakeSpeaker(ask: boolean): Promise<void> {
  const hid = browserHid();
  if (hid === null) {
    return;
  }
  const isDualSense = (device: HidDevice): boolean =>
    device.vendorId === SONY_VENDOR_ID && DUALSENSE_PRODUCT_IDS.includes(device.productId);
  let devices = (await hid.getDevices()).filter(isDualSense);
  if (devices.length === 0 && ask) {
    devices = await hid.requestDevice({
      filters: DUALSENSE_PRODUCT_IDS.map((productId) => ({ vendorId: SONY_VENDOR_ID, productId })),
    });
  }
  for (const device of devices) {
    try {
      if (!device.opened) {
        await device.open();
      }
      await device.sendReport(USB_REPORT_ID, speakerReport());
    } catch {
      // A remembered pad that is not plugged in, or one on Bluetooth, which rejects a USB
      // report. The next one in the list may still be the pad in the player's hands.
    }
  }
}

/**
 * Looks for the pad's speaker.
 *
 * @param ask Whether prompts are allowed. They need a click behind them, so this is `false` on
 * load and when a pad is plugged back in, and then only permissions already given are used.
 */
export async function openControllerSpeaker(ask: boolean): Promise<SpeakerResult> {
  if (typeof navigator === 'undefined' || !('mediaDevices' in navigator)) {
    return { ok: false, reason: 'This browser cannot choose a speaker' };
  }
  // First, because the HID chooser has to open while the click is still fresh and the
  // microphone prompt below can sit unanswered for as long as the player likes.
  try {
    await wakeSpeaker(ask);
  } catch {
    // Chooser closed. The sound card may still be audible without the routing report.
  }

  try {
    let devices = await navigator.mediaDevices.enumerateDevices();
    const named = devices.some((device) => device.kind === 'audiooutput' && device.label !== '');
    if (!named && ask) {
      // Browsers hide the *names* of speakers until a microphone is allowed. Nothing is
      // recorded: the stream is stopped on the line after it is granted.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) {
        track.stop();
      }
      devices = await navigator.mediaDevices.enumerateDevices();
    }
    const sinkId = findControllerSink(devices);
    if (sinkId !== null) {
      return { ok: true, sinkId };
    }
    return devices.some((device) => device.kind === 'audiooutput' && device.label !== '')
      ? { ok: false, reason: 'No controller speaker found. Connect it by USB cable' }
      : { ok: false, reason: 'Choose an option again to allow the controller speaker' };
  } catch {
    return { ok: false, reason: 'Allow the microphone so the speaker can be found' };
  }
}
