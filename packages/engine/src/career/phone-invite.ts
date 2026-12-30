/** The card with the friends' link, as the phone shows it: once it is open, it stays open. */

import { playPhoneSound } from '../audio/phone-sound.js';
import { createInviteCard, type InviteCard, type InviteLink } from '../ui/invite-card.js';
import { addStyle } from '../ui/paper.js';
import { FIELD, GO, HAIR, TEXT, TEXT_SOFT } from './phone-paint.js';

const STYLE_ID = 'upstart-phone-invite-style';

const STYLE = `
.gfp .uic{--uic-ground:${FIELD};--uic-ink:${TEXT};--uic-soft:${TEXT_SOFT};--uic-line:${HAIR};--uic-go:${GO};flex:1 0 100%;gap:10px}
.gfp .uic .uic-link{padding:16px 10px 14px;gap:12px;border-radius:20px;box-shadow:none}
.gfp .uic-url{font-size:13px}
.gfp .uic-url b{font-size:17px}
.gfp .uic-state{color:#fff}
.gfp .uic-more{justify-content:center;font-size:13.5px}
`;

export interface PhoneInvite {
  readonly isOpen: boolean;
  open(invite: InviteLink): InviteCard;
  dispose(): void;
}

export function createPhoneInvite(): PhoneInvite {
  let card: InviteCard | null = null;
  return {
    get isOpen() {
      return card !== null;
    },
    open(invite) {
      addStyle(STYLE_ID, STYLE);
      card ??= createInviteCard({
        invite,
        onSound: (sound) => {
          playPhoneSound(sound === 'denied' ? 'error' : 'mark');
        },
      });
      return card;
    },
    dispose() {
      card?.dispose();
      card = null;
    },
  };
}
