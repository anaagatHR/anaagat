import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

/** Smooth scroll. Lenis runs on GSAP's ticker, so it and ScrollTrigger share one animation frame. */
export function startLenis(): () => void {
  // anchors: in-page links (nav, progress rail) scroll smoothly and respect scroll-padding-top.
  const lenis = new Lenis({ anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  const raf = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(0);
  return () => {
    gsap.ticker.remove(raf);
    lenis.destroy();
  };
}
