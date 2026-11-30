import { gsap } from 'gsap';

/**
 * "Four vendors, or one partner": as the section scrolls by, the four plates close up into one
 * slab and its label changes to the company name. --k scales the gap between plates (sections.css).
 */
export function stack(): void {
  const el = document.querySelector<HTMLElement>('.stack');
  if (!el) return;
  gsap
    .timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: el, start: 'top 70%', end: 'center 35%', scrub: 0.6 },
    })
    .to(el, { '--k': 0.09, duration: 1 })
    .to(el.querySelectorAll('.plate:not(.plate--slab) span'), { opacity: 0, duration: 0.25 }, 0.55)
    .to(el.querySelector('.plate--slab'), { opacity: 1, duration: 0.25 }, 0.75);
}
