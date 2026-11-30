// Header: clear at the top of the page, solid after 40px, out of the way while scrolling down.
// The CSS only acts on is-hidden when motion is on, and never while focus is inside the header.
export function initHeader(): void {
  const header = document.querySelector<HTMLElement>('.header');
  if (!header) return;
  let last = scrollY;
  const onScroll = () => {
    const y = scrollY;
    header.classList.toggle('is-scrolled', y > 40);
    if (Math.abs(y - last) < 6) return; // ignore jitter
    header.classList.toggle('is-hidden', y > last && y > 240);
    last = y;
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// Mobile menu. A native <dialog> opened with showModal() gives the focus trap,
// Esc to close and an inert page behind it without extra code.
export function initNav(): void {
  const menu = document.getElementById('menu') as HTMLDialogElement | null;
  const open = document.getElementById('menu-open');
  if (!menu || !open) return;

  open.addEventListener('click', () => {
    menu.showModal();
    open.setAttribute('aria-expanded', 'true');
  });
  menu.addEventListener('close', () => open.setAttribute('aria-expanded', 'false'));
  menu.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a, [data-close]')) menu.close();
  });
}
