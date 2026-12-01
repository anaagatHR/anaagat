import { currentService, openService, serviceCount } from '../ui/services';
import { artPoints, sculpture } from './spheres';

/** How long a service stays open before the next one opens by itself. */
const CYCLE_MS = 4500;
const PAD = 56; // the canvas is this much larger than the icon box on every side (sections.css)

/**
 * The services stage's living icon, on wide screens (spheres.ts draws it): it takes the shape and
 * colour of the open service, and bursts and re-forms when another row opens. While the section is
 * on screen and nobody is choosing, the next row opens by itself every few seconds.
 * Motion on only; with motion off the static icon shows instead.
 */
export function creature(signal: AbortSignal): void {
  const list = document.querySelector<HTMLElement>('.svc--live');
  // shortcut: decided once at start, a window resized across 1024px keeps what it started with.
  if (!list || !matchMedia('(min-width: 1024px)').matches) return;
  const rows = [...list.querySelectorAll<HTMLElement>('.svc__item')];
  const count = Math.max(...rows.map((row) => artPoints(row.dataset.dots ?? '').length));
  if (!count) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'svc__creature';
  canvas.setAttribute('aria-hidden', 'true');
  list.append(canvas);
  list.classList.add('svc--creature');

  let hovering = false;
  let chosen = false; // the visitor picked a row: the cycle stops for good
  let waited = 0;
  const tabOf = (i: number) => rows[i]?.querySelector<HTMLElement>('.svc__tab');

  // The cycle: fill the open row's line, then open the next row.
  const icon = sculpture(canvas, PAD, count, (dt) => {
    const tab = tabOf(currentService());
    if (chosen || hovering) {
      waited = 0;
      tab?.style.removeProperty('--p');
      return;
    }
    waited += dt;
    tab?.style.setProperty('--p', Math.min(waited / CYCLE_MS, 1).toFixed(3));
    if (waited >= CYCLE_MS) {
      tab?.style.removeProperty('--p');
      waited = 0;
      openService((currentService() + 1) % serviceCount());
    }
  });
  const show = (i: number, burst: boolean) => {
    const row = rows[i];
    if (row) icon.shape(row.dataset.dots ?? '', row, burst);
  };

  list.addEventListener('svc:open', (e) => show((e as CustomEvent<number>).detail, true), {
    signal,
  });
  list.addEventListener('pointermove', (e) => icon.pointer({ x: e.clientX, y: e.clientY }), {
    passive: true,
    signal,
  });
  list.addEventListener('pointerenter', () => (hovering = true), { signal });
  list.addEventListener(
    'pointerleave',
    () => {
      hovering = false;
      icon.pointer(null);
    },
    { signal },
  );
  // A click or a key on a row is a choice; the mouse only passing over is not.
  list.addEventListener('click', () => (chosen = true), { signal });
  list.addEventListener('focusin', () => (chosen = true), { signal });
  addEventListener('resize', () => icon.refresh(), { passive: true, signal });
  const theme = new MutationObserver(() => icon.refresh());
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  show(currentService(), false);

  signal.addEventListener('abort', () => {
    icon.stop();
    theme.disconnect();
    canvas.remove();
    list.classList.remove('svc--creature');
    for (let i = 0; i < rows.length; i++) tabOf(i)?.style.removeProperty('--p');
  });
}
