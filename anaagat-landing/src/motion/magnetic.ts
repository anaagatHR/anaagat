const FINE = '(hover: hover) and (pointer: fine)';

/** Primary buttons lean up to 6px toward the cursor. Mouse and trackpad only. */
export function magnetic(signal: AbortSignal): void {
  if (!matchMedia(FINE).matches) return;
  for (const btn of document.querySelectorAll<HTMLElement>('.btn--primary')) {
    let x = 0;
    let y = 0;
    btn.addEventListener(
      'pointermove',
      (e) => {
        // The box is read with the current pull taken back out, so the pull doesn't chase itself.
        const box = btn.getBoundingClientRect();
        x = Math.max(-6, Math.min(6, ((e.clientX - box.left + x) / box.width - 0.5) * 12));
        y = Math.max(-6, Math.min(6, ((e.clientY - box.top + y) / box.height - 0.5) * 12));
        btn.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      },
      { passive: true, signal },
    );
    const release = () => {
      x = y = 0;
      btn.style.translate = '';
    };
    btn.addEventListener('pointerleave', release, { signal });
    signal.addEventListener('abort', release);
  }
}

/** Cards carry a faint spotlight under the cursor: this feeds its position to the CSS. */
export function spotlight(): void {
  if (!matchMedia(FINE).matches) return;
  document.addEventListener(
    'pointermove',
    (e) => {
      const card = (e.target as Element).closest<HTMLElement>('.cards .card');
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--sx', `${e.clientX - box.left}px`);
      card.style.setProperty('--sy', `${e.clientY - box.top}px`);
    },
    { passive: true },
  );
}
