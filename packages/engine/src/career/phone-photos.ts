/** The Photos app: the last twelve pictures on contact paper, and one of them held up large. */

import { touchMode } from '../input/touch-mode.js';
import { el } from '../places/panel.js';
import { icon, type IconName } from '../ui/icons.js';
import { addStyle } from '../ui/paper.js';
import type { AlbumPicture, SnapshotAlbum } from '../ui/snapshot-album.js';
import { bandOf, type PhoneAppView } from './phone-app.js';
import { keepPicture } from './phone-keep.js';
import { addStampStyle, stampOf } from './phone-stamp.js';
import { ALERT, FIELD, GLASS, HAIR, SCREEN, TEXT, TINT } from './phone-paint.js';

const STYLE_ID = 'upstart-phone-photos-style';
const STYLE = `
.gpp{flex:1;min-height:0;display:flex;flex-direction:column}
.gpp-grid{flex:1;min-height:0;overflow-y:auto;display:grid;grid-template-columns:1fr 1fr;align-content:start;gap:10px;padding:10px 14px 14px;scrollbar-width:thin}
.gfp .gpp-one{position:relative;padding:5px 5px 0;border-radius:5px;background:#fff;box-shadow:0 0 0 .5px ${HAIR},0 2px 7px rgba(10,20,40,.2);font-size:14px;font-weight:550;line-height:26px;color:${TEXT};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gpp-one canvas{display:block;width:100%;aspect-ratio:3/2}
.gpp-one i{position:absolute;top:9px;right:9px;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:${SCREEN};color:${ALERT};line-height:0}
.gfp .gpp-none{margin:auto;display:flex;flex-direction:column;align-items:center;gap:12px;padding:26px 30px;border-radius:20px;background:${FIELD};color:${TINT};font-size:17px;font-weight:650}
.gph-case[data-at=photos]:has(.gpp-large) :is(.gph-status,.gph-foot){color:${SCREEN}}
.gph-case[data-at=photos]:has(.gpp-large) .up-key{background:rgba(255,255,255,.2);color:#fff}
.gpp-large{flex:1;min-height:0;display:flex;background:${GLASS};color:${SCREEN}}
.gpp-side{flex:none;width:122px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px}
.gpp-side:first-child{padding-left:14px}
.gfp .gpp-side button{display:grid;place-items:center;width:54px;height:54px;border-radius:50%;background:rgba(255,255,255,.16);color:${SCREEN};line-height:0}
.gfp .gpp-side button:hover{background:${SCREEN};color:${TEXT}}
.gfp .gpp-side button:focus-visible{outline:3px solid ${SCREEN};outline-offset:3px}
.gfp .gpp-side button[data-sure]{background:${ALERT};box-shadow:0 0 0 3px ${SCREEN};color:#fff}
.gpp-side button[aria-disabled=true]{opacity:.3}
.gpp-side button[data-way=left] svg{transform:rotate(-90deg)}.gpp-side button[data-way=right] svg{transform:rotate(90deg)}
.gpp-sheet{position:relative;flex:0 1 604px;min-width:0;margin:14px auto 34px;border-radius:4px;background:#fff;overflow:hidden}
.gpp-sheet canvas{position:absolute;left:11px;top:11px;width:calc(100% - 22px);height:calc(100% - 52px);object-fit:contain}
.gpp-sheet p{position:absolute;left:14px;right:14px;bottom:10px;display:flex;align-items:center;gap:6px;color:${TEXT};font-size:15px;font-weight:600}
.gpp-sheet p span:last-child{margin-left:auto;font-weight:500}
.gpp-sheet .gpz{position:absolute;right:52px;top:26px;width:124px;height:124px}
.gpp-sheet .gpz+.gpz{top:158px;transform:rotate(9deg)}
[data-touch] .gpp-grid{overscroll-behavior:contain;touch-action:pan-y}
@media (orientation:portrait) and (max-width:640px){
[data-touch] .gpp-large{flex-direction:column}
[data-touch] .gpp-side{flex:1;width:auto;flex-direction:row}
[data-touch] .gpp-side:first-child{padding:34px 0 0}
[data-touch] .gpp-side:last-child{padding-bottom:36px}
[data-touch] .gpp-sheet{flex:none;margin:0 8px;aspect-ratio:1.28}
[data-touch] .gpp-sheet p{font-size:14px}
[data-touch] .gpp-sheet .gpz{right:20px;top:20px;width:92px;height:92px}
[data-touch] .gpp-sheet .gpz+.gpz{top:112px}
}
`;

/** More would cover what they are about. */
const MOST_STAMPS = 2;

export interface PhonePhotosOptions {
  readonly album: SnapshotAlbum;
  /** The phone has to be turned: a large picture is wider than it is high. */
  readonly onTurn: () => void;
  readonly onCamera: () => void;
  readonly feedback: (what: 'open' | 'move' | 'gone') => void;
  readonly focus: (node: HTMLElement) => void;
}

export function addPhotosStyle(): void {
  addStyle(STYLE_ID, STYLE);
}

export function createPhonePhotos(options: PhonePhotosOptions): PhoneAppView {
  const { album, onTurn, onCamera, feedback, focus } = options;
  addPhotosStyle();
  addStampStyle();
  let drawn: readonly AlbumPicture[] | null = null;
  let open: number | null = null;
  /** The large one on the sheet, once it has been read back. */
  let whole: HTMLCanvasElement | null = null;

  const root = el('div', 'gpp');
  const top = bandOf('photos');
  const grid = el('div', 'gpp-grid');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Your pictures');
  const none = el('button', 'gpp-none');
  none.type = 'button';
  none.append(icon('camera', 72), 'Take one');
  none.addEventListener('click', onCamera);

  const large = el('div', 'gpp-large');
  const sheet = el('div', 'gpp-sheet');
  const [before, after] = [el('div', 'gpp-side'), el('div', 'gpp-side')];
  large.append(before, sheet, after);
  const key = (name: IconName, says: string, press: () => void): HTMLButtonElement => {
    const button = el('button');
    button.type = 'button';
    button.setAttribute('aria-label', says);
    button.title = says;
    button.append(icon(name, 28));
    button.addEventListener('click', press);
    return button;
  };
  const newer = key('arrow', 'The one after it', () => {
    step(-1);
  });
  const older = key('arrow', 'The one before it', () => {
    step(1);
  });
  newer.dataset['way'] = 'left';
  older.dataset['way'] = 'right';
  before.append(newer);
  const bin = key('cross', 'Throw it away', () => {
    const gone = open;
    if (gone === null) return;
    // There is no getting one back, and a cross is also what closes things.
    if (bin.dataset['sure'] === undefined) {
      bin.dataset['sure'] = '';
      hint.textContent = touchMode().active ? 'Tap again' : 'Press again to throw it away';
      feedback('move');
      return;
    }
    const at = album.pictures.findIndex(({ id }) => id === gone);
    album.remove(gone);
    feedback('gone');
    const next = album.pictures[at] ?? album.pictures.at(-1);
    if (next === undefined) shut();
    else show(next.id);
  });
  after.append(older, bin);
  const keep = key('send', 'Save or send it', () => {
    if (whole !== null) void keepPicture(whole);
  });
  // A finger has no right button to ask the browser for one.
  if (touchMode().active) after.append(keep);
  /** What the caption says to do, on the right of it. */
  const hint = el('span');

  function step(by: -1 | 1): void {
    const at = album.pictures.findIndex(({ id }) => id === open);
    const next = album.pictures[at + by];
    if (next === undefined) return;
    feedback('move');
    show(next.id);
  }

  function show(id: number): void {
    const wasOpen = open !== null;
    open = id;
    const at = album.pictures.findIndex((picture) => picture.id === id);
    const picture = album.pictures[at];
    if (picture === undefined) return;
    newer.setAttribute('aria-disabled', String(at === 0));
    older.setAttribute('aria-disabled', String(at === album.pictures.length - 1));
    const caption = el('p');
    // The browser can put a canvas away as a file, and the game never has to turn one into one.
    hint.textContent = touchMode().active ? '' : 'Right-click to save';
    delete bin.dataset['sure'];
    caption.append(el('span', '', picture.when), hint);
    const stamps = picture.marks.slice(0, MOST_STAMPS).map(stampOf);
    sheet.replaceChildren(picture.thumb, caption, ...stamps);
    whole = null;
    void album.open(id).then((found) => {
      if (found === null || open !== id) return;
      whole = found;
      whole.setAttribute('role', 'img');
      whole.setAttribute('aria-label', ['Picture', picture.when, ...picture.marks].join(', '));
      whole.addEventListener('contextmenu', (event) => {
        // The game keeps this click for itself on every other canvas.
        event.stopPropagation();
      });
      picture.thumb.replaceWith(whole);
    });
    // Putting the page in again would take the focus off the button that was just pressed.
    if (wasOpen) return;
    root.replaceChildren(large);
    onTurn();
    focus(album.pictures.length > 1 ? (at < album.pictures.length - 1 ? older : newer) : older);
  }

  function shut(): void {
    const was = open;
    open = null;
    arrange();
    onTurn();
    const at = album.pictures.findIndex(({ id }) => id === was);
    const back = grid.children[Math.max(0, at)];
    focus(back instanceof HTMLElement ? back : none);
  }

  function arrange(): void {
    drawn = album.pictures;
    grid.replaceChildren(
      ...drawn.map(({ id, when, marks, thumb }) => {
        const one = el('button', 'gpp-one');
        one.type = 'button';
        one.setAttribute('aria-label', [when, ...marks].join(', '));
        one.append(thumb, when);
        if (marks.length > 0) {
          const badge = el('i');
          badge.append(icon('tower', 20));
          one.append(badge);
        }
        one.addEventListener('click', () => {
          feedback('open');
          show(id);
        });
        return one;
      }),
    );
    root.replaceChildren(top, drawn.length === 0 ? none : grid);
  }

  arrange();

  return {
    root,
    get isWide() {
      return open !== null;
    },
    first: () => {
      if (open !== null) return older;
      const [first] = grid.children;
      return first instanceof HTMLElement ? first : none;
    },
    update(): void {
      if (open === null && drawn !== album.pictures) arrange();
    },
    onKey(event): boolean {
      if (open === null || (event.code !== 'ArrowLeft' && event.code !== 'ArrowRight')) {
        return false;
      }
      step(event.code === 'ArrowLeft' ? -1 : 1);
      return true;
    },
    onBack(): boolean {
      if (open === null) return false;
      feedback('move');
      shut();
      return true;
    },
    hide(): void {
      if (open === null) return;
      open = null;
      arrange();
    },
    dispose(): void {
      open = null;
    },
  };
}
