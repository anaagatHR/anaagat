/**
 * Turns the trust chips into a slow marquee (the CSS runs it: 40 s loop, paused on hover).
 * Without this the list stays as it is in the HTML: static and wrapped.
 */
export function marquee(signal: AbortSignal): void {
  const list = document.querySelector<HTMLElement>('.marquee');
  if (!list) return;
  // Four copies in a row; the CSS slides the row by half its width, so the loop has no seam and
  // the row is always wider than the screen. Copies are hidden from screen readers.
  const originals = [...list.children];
  const copies: Element[] = [];
  for (let i = 0; i < 3; i++) {
    for (const item of originals) {
      const copy = item.cloneNode(true) as Element;
      copy.setAttribute('aria-hidden', 'true');
      copies.push(copy);
    }
  }
  list.append(...copies);
  list.classList.add('is-running');
  signal.addEventListener('abort', () => {
    for (const copy of copies) copy.remove();
    list.classList.remove('is-running');
  });
}
