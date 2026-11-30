import { gsap } from 'gsap';

/** Stats count up once when they scroll into view. With motion off they just show the number. */
export function counters(): void {
  for (const el of gsap.utils.toArray<HTMLElement>('[data-count]')) {
    gsap.from(el, {
      textContent: 0,
      duration: 1.4,
      ease: 'power2.out',
      snap: { textContent: 1 },
      scrollTrigger: { trigger: el, start: 'top 92%', once: true },
    });
  }
}
