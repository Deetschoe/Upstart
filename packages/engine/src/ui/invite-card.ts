/**
 * The link friends come by, large enough to read and to press.
 *
 * Pressing it copies it. Under it is the way to a new one, for whoever's city it is: the new link
 * stands where the old one stood. The pause menu and the phone show this same card, each in its
 * own colours.
 */

import { touchMode } from '../input/touch-mode.js';
import { icon } from './icons.js';
import { addStyle, INK, INK_SOFT, PAPER, PARK } from './paper.js';

export interface InviteLink {
  /** Empty when the one there was has been closed by somebody else. */
  readonly link: string;
  /** Only whoever's city it is may close the old one. */
  readonly canRenew: boolean;
  /** Has to be called while the press that asked for it is still being handled. */
  copy(): Promise<boolean>;
  /** The old link lets nobody in any more. False when no new one came. */
  renew(): Promise<boolean>;
  /** @returns Stops listening. */
  onChange(listener: () => void): () => void;
}

export type InviteSound = 'copied' | 'renewed' | 'denied';

export interface InviteCardOptions {
  readonly invite: InviteLink;
  readonly onSound: (sound: InviteSound) => void;
}

export interface InviteCard {
  readonly root: HTMLElement;
  /** What is focused first: the link itself. */
  readonly first: HTMLElement;
  dispose(): void;
}

const STYLE_ID = 'upstart-invite-style';

const STYLE = `
.uic{--uic-ground:${PAPER};--uic-ink:${INK};--uic-soft:${INK_SOFT};--uic-line:${INK};--uic-go:${PARK};display:flex;flex-direction:column;gap:12px;width:min(560px,100%);color:var(--uic-ink)}
.uic button{font:inherit;color:inherit;border:0;cursor:inherit;text-align:center}
.uic .uic-link{display:flex;flex-direction:column;align-items:center;gap:14px;width:100%;padding:22px 20px 18px;border-radius:12px;background:var(--uic-ground);box-shadow:0 0 0 1.5px var(--uic-line)}
.uic-url{display:block;max-width:100%;overflow-wrap:anywhere;font-size:14px;line-height:1.35;font-weight:550;color:var(--uic-soft)}
.uic-url b{display:block;margin-top:4px;font:700 clamp(17px,2.2vw,25px)/1.25 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:-.01em;color:var(--uic-ink)}
.uic-state{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:0 20px;border-radius:20px;background:var(--uic-ink);color:var(--uic-ground);font-size:16px;line-height:1.2;font-weight:700}
.uic-state[data-is=copied]{background:var(--uic-go);animation:uic-pop .28s cubic-bezier(.3,1.7,.5,1)}
.uic-more{display:flex;align-items:center;gap:12px;min-height:44px;font-size:14px;line-height:1.3;color:var(--uic-soft)}
.uic-more[data-off]{visibility:hidden}
.uic .uic-new{display:inline-flex;align-items:center;gap:8px;flex:none;min-height:42px;padding:0 16px;border-radius:21px;background:var(--uic-ground);color:var(--uic-ink);box-shadow:inset 0 0 0 1.5px var(--uic-line);font-size:15px;font-weight:650}
.uic .uic-new:disabled{opacity:.55}
@keyframes uic-pop{from{transform:scale(.86)}to{transform:none}}
@media (prefers-reduced-motion:reduce){.uic-state{animation:none!important}}
.gfm[data-still] .uic-state{animation:none!important}
[data-touch] .uic .uic-new,[data-touch] .uic-state{min-height:44px}
@media (max-height:480px){[data-touch] .gfm .uic .uic-link{padding:12px;gap:8px}[data-touch] .gfm .uic{gap:6px}}
`;

/** Where the link leads, and the part of it that is this city's own. */
export function linkParts(link: string): readonly [where: string, code: string] {
  const at = link.lastIndexOf('=') + 1;
  return [link.slice(0, at).replace(/^https?:\/\//, ''), link.slice(at)];
}

/**
 * Hands the link to the phone's own sheet, where the friends are.
 *
 * @returns False where there is none or it would not open. Closing it again is no failure.
 */
export async function shareLink(
  link: string,
  phone: { readonly share?: (what: { readonly url: string }) => Promise<void> },
): Promise<boolean> {
  if (phone.share === undefined) return false;
  try {
    await phone.share({ url: link });
    return true;
  } catch (error: unknown) {
    return error instanceof Error && error.name === 'AbortError';
  }
}

export function createInviteCard({ invite, onSound }: InviteCardOptions): InviteCard {
  addStyle(STYLE_ID, STYLE);
  const root = document.createElement('div');
  root.className = 'uic';

  const link = document.createElement('button');
  link.type = 'button';
  link.className = 'uic-link';
  const url = document.createElement('span');
  url.className = 'uic-url';
  const code = document.createElement('b');
  const state = document.createElement('span');
  state.className = 'uic-state';
  state.setAttribute('role', 'status');
  link.append(url, state);

  const more = document.createElement('div');
  more.className = 'uic-more';
  const renew = document.createElement('button');
  renew.type = 'button';
  renew.className = 'uic-new';
  renew.append(icon('again', 20), 'New link');
  const what = document.createElement('span');
  more.append(renew, what);
  root.append(link, more);

  let shown: string | null = null;
  let isAsking = false;
  let isGone = false;

  const maySend = touchMode().active && 'share' in navigator;

  const say = (is: 'copy' | 'copied' | 'failed' | 'closed'): void => {
    state.dataset['is'] = is;
    const words = {
      copy: maySend ? 'Send' : 'Copy',
      copied: 'Copied',
      failed: 'It is in the address bar too',
      closed: 'This link is closed',
    };
    const picture = is === 'copied' ? 'check' : is === 'copy' && !maySend ? 'copy' : 'link';
    state.replaceChildren(icon(picture, 22), words[is]);
  };

  const draw = (): void => {
    if (invite.link !== shown) {
      shown = invite.link;
      const [where, own] = linkParts(shown);
      code.textContent = own;
      url.replaceChildren(where, code);
      say(shown === '' ? 'closed' : 'copy');
    }
    more.toggleAttribute('data-off', !invite.canRenew);
    renew.disabled = isAsking || !invite.canRenew;
  };

  link.addEventListener('click', () => {
    const copied = shown;
    if (copied === '') {
      onSound('denied');
      return;
    }
    void (async () => {
      // The sheet can copy it too, so only where there is none is it copied here.
      if (maySend && (await shareLink(copied ?? '', navigator))) return;
      const isCopied = await invite.copy();
      // A new link may have come meanwhile, and that one is on nobody's clipboard.
      if (isGone || shown !== copied) return;
      say(isCopied ? 'copied' : 'failed');
      onSound(isCopied ? 'copied' : 'denied');
    })();
  });
  renew.addEventListener('click', () => {
    isAsking = true;
    what.textContent = '';
    draw();
    // A button that cannot be pressed loses the focus, and what comes next is copying anyway.
    link.focus();
    void invite.renew().then((isRenewed) => {
      if (isGone) return;
      isAsking = false;
      what.textContent = isRenewed ? 'The old one is closed' : 'That did not work. Try again';
      draw();
      onSound(isRenewed ? 'renewed' : 'denied');
    });
  });
  what.setAttribute('role', 'status');
  what.textContent = 'Closes the old one';
  draw();
  const stop = invite.onChange(draw);

  return {
    root,
    first: link,
    dispose(): void {
      isGone = true;
      stop();
      root.remove();
    },
  };
}
