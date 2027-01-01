/** What stands where the picture was, while the game gets a new one. */

const STYLE = [
  'position:fixed',
  'inset:0',
  // Over the menus and the phone in the game: none of them can be used meanwhile.
  'z-index:2147483000',
  'display:flex',
  'align-items:center',
  'justify-content:center',
  'padding:24px',
  'background:#fcfaf5',
  'color:#17233a',
  "font:600 18px/1.5 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif",
  'text-align:center',
].join(';');

/** @returns What takes it away. */
export function coverPicture(): () => void {
  const cover = document.createElement('div');
  cover.style.cssText = STYLE;
  cover.setAttribute('role', 'status');
  cover.textContent = 'One moment. The city is being drawn again, and your game is saved.';
  document.body.append(cover);
  return () => {
    cover.remove();
  };
}
