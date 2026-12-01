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

  // The row hurries while the page scrolls, then settles back to its own pace.
  const run = list.getAnimations()[0];
  let lastY = scrollY;
  let rate = 1;
  let frame = 0;
  const settle = () => {
    rate += (1 - rate) * 0.08;
    if (run) run.playbackRate = rate;
    frame = Math.abs(rate - 1) > 0.01 ? requestAnimationFrame(settle) : 0;
  };
  addEventListener(
    'scroll',
    () => {
      rate = Math.min(6, rate + Math.abs(scrollY - lastY) * 0.02);
      lastY = scrollY;
      if (!frame) frame = requestAnimationFrame(settle);
    },
    { passive: true, signal },
  );

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    for (const copy of copies) copy.remove();
    list.classList.remove('is-running');
  });
}
