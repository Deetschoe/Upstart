/** Out of the album and into the real phone, where there is no right button to ask with. */

const FILE = 'upstart.png';

export interface KeepWays {
  readonly canShare: (data: ShareData) => boolean;
  readonly share: (data: ShareData) => Promise<void>;
  readonly download: (file: File) => void;
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(url);
}

const browserWays = (): KeepWays => ({
  // Missing in some browsers, whatever the types say.
  canShare: (data) => 'canShare' in navigator && navigator.canShare(data),
  share: (data) => navigator.share(data),
  download,
});

/** The phone's own sheet, which has its photos in it, or a file where there is none. */
export async function keepPicture(
  canvas: Pick<HTMLCanvasElement, 'toBlob'>,
  ways: KeepWays = browserWays(),
): Promise<void> {
  const blob = await new Promise<Blob | null>((done) => {
    canvas.toBlob(done, 'image/png');
  });
  if (blob === null) return;
  const file = new File([blob], FILE, { type: blob.type });
  const data = { files: [file] };
  if (!ways.canShare(data)) {
    ways.download(file);
    return;
  }
  try {
    await ways.share(data);
  } catch (error) {
    // Closing the sheet is an answer. Anything else leaves the file.
    if (!(error instanceof DOMException && error.name === 'AbortError')) ways.download(file);
  }
}
