import { gsap } from 'gsap';

/**
 * "Four vendors, or one partner": the stack arrives as one closed slab with the company name on
 * it, and opens into four pages (Hire, Deploy, Pay, Comply) as the section scrolls in: an exploded
 * view. --k scales the gap between pages, --turn swings the stack (sections.css). The open state is
 * the CSS default, so this only adds the closed start and the scrub between the two.
 */
export function stack(): void {
  const el = document.querySelector<HTMLElement>('.stack');
  if (!el) return;
  const open = Number(getComputedStyle(el).getPropertyValue('--k')) || 1.3;
  gsap
    .timeline({
      defaults: { ease: 'none' },
      // From the slab coming into view at the bottom to the stack sitting mid-screen.
      scrollTrigger: { trigger: el, start: 'center 95%', end: 'center 45%', scrub: 0.6 },
    })
    // The pages spring a little past open, then settle.
    .fromTo(
      el,
      { '--k': 0.06, '--turn': '-24deg' },
      { '--k': open * 1.14, '--turn': '3deg', duration: 0.8, ease: 'power1.inOut' },
    )
    .to(el, { '--k': open, '--turn': '0deg', duration: 0.2, ease: 'power1.inOut' })
    .fromTo(el.querySelector('.plate--slab'), { opacity: 1 }, { opacity: 0, duration: 0.15 }, 0.08)
    .fromTo(
      el.querySelectorAll('.plate:not(.plate--slab) span'),
      { opacity: 0 },
      { opacity: 1, duration: 0.3 },
      0.18,
    );
}
