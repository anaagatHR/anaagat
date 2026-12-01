// Services: an index of five rows with one open at a time. Without this script every row is open
// (a plain list); this adds "svc--live" and from then on a click, or the mouse resting on a row,
// opens it. On wide screens the open row's panel shows on a stage to the right (sections.css).
let list: HTMLElement | null = null;
let items: HTMLElement[] = [];
let current = 0;

export const currentService = (): number => current;
export const serviceCount = (): number => items.length;

/** Opens row i and closes the others. Tells listeners with a "svc:open" event on the list. */
export function openService(i: number): void {
  const row = items[i];
  if (!list || !row) return;
  current = i;
  items.forEach((item, n) => {
    const open = n === i;
    item.classList.toggle('is-open', open);
    const tab = item.querySelector('.svc__tab');
    tab?.setAttribute('aria-expanded', String(open));
    // One row is always open, so the open row's button cannot close it (ARIA accordion pattern).
    if (open) tab?.setAttribute('aria-disabled', 'true');
    else tab?.removeAttribute('aria-disabled');
  });
  list.dataset.tint = row.dataset.tint ?? ''; // the stage's glow takes the open row's colour
  list.dispatchEvent(new CustomEvent<number>('svc:open', { detail: i }));
}

export function initServices(): void {
  list = document.querySelector<HTMLElement>('.svc');
  if (!list) return;
  items = [...list.children] as HTMLElement[];
  list.classList.add('svc--live');
  // Resting the mouse on a row opens it, only where the panel has its own stage and nothing jumps.
  const hover = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1024px)');
  let resting = 0;
  items.forEach((item, i) => {
    const tab = item.querySelector<HTMLElement>('.svc__tab');
    tab?.addEventListener('click', () => openService(i));
    // Resting, not passing: a mouse crossing rows on its way to the stage must not switch them.
    tab?.addEventListener('pointerenter', () => {
      if (hover.matches) resting = window.setTimeout(() => openService(i), 110);
    });
    tab?.addEventListener('pointerleave', () => clearTimeout(resting));
  });
  openService(0);
}
