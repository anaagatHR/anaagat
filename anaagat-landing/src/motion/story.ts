import { gsap } from 'gsap';

// The scroll story. While the hero is pinned, scroll progress s runs 0..1 and each chapter owns
// a fifth of it:
//   0.0 constellation · 0.1 Hire · 0.3 Deploy · 0.5 Pay · 0.7 Comply · 0.9 outro
// Everything on screen is a pure function of s, so scrolling back up plays it in reverse.
const START = 0.1;
const STEP = 0.2;
const MORPH = 0.11; // share of scroll a shape takes to form; it holds for the rest of its step
const END = START + 4 * STEP;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Scroll progress (0..1) to scene progress (0..5: constellation, four shapes, one point). */
export function sceneProgress(s: number): number {
  if (s >= END) return 4 + clamp01((s - END) / 0.06);
  const k = Math.floor(Math.max(0, s - START) / STEP);
  return k + clamp01((s - START - k * STEP) / MORPH);
}

export interface Story {
  /** Hands the scene progress to the WebGL scene: once now, then on every change. null detaches. */
  connect(scene: ((u: number) => void) | null): void;
}

/** Drives the DOM side of the story: copy panels, rail, labels, chips and the outro. */
export function story(signal: AbortSignal): Story | null {
  const track = document.getElementById('story');
  if (!track) return null;
  const one = (selector: string) => track.querySelector<HTMLElement>(selector);
  const all = (selector: string) => [...track.querySelectorAll<HTMLElement>(selector)];

  const copy = one('.hero__copy');
  const ctas = one('.hero .cta-row');
  const hint = one('.scroll-hint');
  const outro = one('.outro');
  const cta = one('.outro .btn');
  const dot = one('.outro .btn__dot');
  const point = one('.hero__point');
  const gl = one('.hero__gl');
  if (!copy || !ctas || !hint || !outro || !cta || !dot || !point || !gl) return null;
  const panels = all('.chapter__copy');
  const sites = all('[data-anchor="sites"] > li');
  const chips = all('[data-anchor="orbit"] > li');
  const ticks = all('.rail a');
  // "How it works" links would land on the top of the pinned hero; send them to chapter 1.
  const howLinks = [...document.querySelectorAll<HTMLAnchorElement>('a[href="#how"]')];
  for (const link of howLinks) link.hash = '#step-1';

  // Outro: the collapsed point flies into the dot inside "Get a quote", and the canvas fades.
  let flight: gsap.core.Timeline | undefined;
  let flown = false;
  function fly(out: boolean): void {
    flight?.kill();
    flight = gsap.timeline();
    cta!.classList.remove('is-lit');
    if (out) {
      const to = dot!.getBoundingClientRect();
      const from = point!.parentElement!.getBoundingClientRect();
      flight
        .set(point, { opacity: 1 })
        .to(gl, { opacity: 0, duration: 0.4 }, 0)
        .to(
          point,
          {
            x: to.left + to.width / 2 - (from.left + from.width / 2),
            y: to.top + to.height / 2 - (from.top + from.height / 2),
            scale: 0.7,
            duration: 0.6,
            ease: 'power3.inOut',
          },
          0,
        )
        .set(point, { opacity: 0 })
        .call(() => cta!.classList.add('is-lit'));
    } else {
      flight
        .set(point, { opacity: 1 })
        .to(point, { x: 0, y: 0, scale: 1, duration: 0.45, ease: 'power3.inOut' })
        .to(gl, { opacity: 1, duration: 0.3 }, 0.15)
        .set(point, { opacity: 0 });
    }
  }

  let scene: ((u: number) => void) | null = null;
  let active = -1;
  function apply(s: number): void {
    // The headline lifts away as Hire arrives.
    const gone = clamp01((s - START) / 0.07);
    copy!.style.opacity = String(1 - gone);
    copy!.style.transform = `translate3d(0, ${-48 * gone}px, 0)`;
    ctas!.style.visibility = gone === 1 ? 'hidden' : '';
    hint!.style.setProperty('--fade', String(1 - clamp01(s / 0.05)));

    // Each panel slides in from its side once its shape has mostly formed, and lifts out before the next.
    panels.forEach((panel, i) => {
      const from = START + i * STEP;
      const shown = clamp01((s - from - 0.04) / 0.06);
      const left = clamp01((s - from - STEP + 0.03) / 0.04);
      const side = panel.parentElement?.dataset.side === 'right' ? 1 : -1;
      panel.style.opacity = String(shown * (1 - left));
      panel.style.transform = `translate3d(${(1 - shown) ** 2 * 56 * side}px, ${-24 * left}px, 0)`;
    });

    const step = s < START || s >= END ? 0 : Math.min(4, Math.floor((s - START) / STEP) + 1);
    if (step !== active) {
      active = step;
      ticks.forEach((tick, i) => {
        if (i + 1 === step) tick.setAttribute('aria-current', 'step');
        else tick.removeAttribute('aria-current');
      });
    }

    const u = sceneProgress(s);
    // Deploy: the four site labels show while the icons hold.
    const atDeploy = clamp01(1 - Math.abs(u - 2) * 3);
    for (const site of sites) site.style.opacity = String(atDeploy);
    // Comply: the five statutes light up one by one.
    const lit = Math.floor(clamp01((s - 0.78) / 0.07) * chips.length + 0.001);
    chips.forEach((chip, i) => chip.classList.toggle('is-lit', i < lit));

    const end = clamp01((s - 0.925) / 0.04);
    outro!.style.opacity = String(end);
    outro!.style.transform = `scale(${0.96 + 0.04 * end})`;
    outro!.style.visibility = end ? 'visible' : 'hidden'; // hidden also keeps its button out of the tab order
    if (s > 0.972 !== flown) fly((flown = !flown));

    scene?.(u);
  }

  const progress = { s: 0 };
  const tween = gsap.to(progress, {
    s: 1,
    ease: 'none',
    scrollTrigger: { trigger: track, start: 'top top', end: 'bottom bottom', scrub: 0.6 },
    onUpdate: () => apply(progress.s),
  });
  apply(0);

  signal.addEventListener('abort', () => {
    tween.scrollTrigger?.kill();
    tween.kill();
    flight?.kill();
    for (const link of howLinks) link.hash = '#how';
    for (const tick of ticks) tick.removeAttribute('aria-current');
    for (const chip of chips) chip.classList.remove('is-lit');
    cta!.classList.remove('is-lit');
    hint!.style.removeProperty('--fade');
    for (const el of [copy!, ctas!, outro!, point!, gl!, ...panels, ...sites, ...chips]) {
      for (const prop of ['opacity', 'transform', 'visibility']) el.style.removeProperty(prop);
    }
  });

  return {
    connect(next) {
      scene = next;
      scene?.(sceneProgress(progress.s));
    },
  };
}
