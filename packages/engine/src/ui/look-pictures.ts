/**
 * One corner of the city twice over, for the choice between its two looks: once as it is printed,
 * with flat inks inside a dark line, and once with the light, the haze and the wet road of a
 * photograph. The drawings say it, and the names are for a screen reader.
 */

import { INK, PAPER } from './paper.js';

const OPEN =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 72" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round"';

export const PRINT_PICTURE = `${OPEN} stroke="${INK}" stroke-width="2">
<path d="M0 0h120v72H0z" fill="#8fc6dc" stroke="none"/><path d="M0 30q30-9 60-4t60-6v34H0z" fill="#f4b183" stroke="none"/><circle cx="66" cy="27" r="9" fill="#ffe2a0" stroke="none"/>
<path d="M52 56V22l7-14 7 14v34z" fill="#5f8fa8"/><path d="M56 28h6M56 35h6M56 42h6"/>
<path d="M6 58V24l14-13 14 13v34z" fill="#d9697a"/><path d="M4 25l16-15 16 15"/><path d="M12 29h16v11H12zM12 45h9v13" fill="${PAPER}"/><path d="M20 29v11"/>
<path d="M82 58V16h32v42z" fill="#e9a13b"/><path d="M88 23h7v8h-7zM101 23h7v8h-7zM88 37h7v8h-7zM101 37h7v8h-7z" fill="${PAPER}"/>
<path d="M-3 58h126v18H-3z" fill="#59627a"/><path d="M8 65h12M34 65h12M60 65h12M86 65h12" stroke="${PAPER}"/>
</svg>`;

export const REAL_PICTURE = `${OPEN}>
<defs><linearGradient id="upl-a" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#5f7f9f"/><stop offset=".62" stop-color="#d9c1a2"/><stop offset="1" stop-color="#f1cf9d"/></linearGradient>
<radialGradient id="upl-s"><stop stop-color="#fff6dc"/><stop offset=".22" stop-color="#ffe3ad" stop-opacity=".85"/><stop offset="1" stop-color="#ffcf8c" stop-opacity="0"/></radialGradient>
<linearGradient id="upl-l"><stop stop-color="#4a2f33"/><stop offset="1" stop-color="#8f5a52"/></linearGradient><linearGradient id="upl-r"><stop stop-color="#c98d4c"/><stop offset=".25" stop-color="#7a5536"/><stop offset="1" stop-color="#4b3829"/></linearGradient>
<linearGradient id="upl-w" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b99672"/><stop offset=".35" stop-color="#5c5350"/><stop offset="1" stop-color="#2a2a2e"/></linearGradient></defs>
<path d="M0 0h120v60H0z" fill="url(#upl-a)"/><path d="M52 58V22l7-14 7 14v36z" fill="#a69a8e"/>
<path d="M6 60V24l14-13 14 13v36z" fill="url(#upl-l)"/><path d="M12 29h16v11H12z" fill="#2b2b33"/><path d="M13 30h6v9h-6z" fill="#c9a67c" opacity=".7"/><path d="M12 46h8v13h-8z" fill="#23191b"/>
<path d="M82 60V16h32v44z" fill="url(#upl-r)"/><path d="M88 23h7v8h-7zM101 37h7v8h-7zM101 23h7v8h-7z" fill="#26282e"/><path d="M88 37h7v8h-7z" fill="#ffd58a"/>
<path d="M0 58h120v14H0z" fill="url(#upl-w)"/><path d="M60 58h9l5 14H52z" fill="#ffe0a8" opacity=".55"/><path d="M7 58h27l-3 9H11z" fill="#3a2527" opacity=".6"/><path d="M82 58h32l-4 10H85z" fill="#33251c" opacity=".6"/>
<circle cx="66" cy="29" r="30" fill="url(#upl-s)"/><path d="M66 29L34 60h15zM66 29l-5 31h14zM66 29l19 31h12z" fill="#fff0cf" opacity=".16"/>
</svg>`;
