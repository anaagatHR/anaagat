import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

// Service rows rise by their heading only: moved as a whole, a row would carry its panel off the stage.
const SECTIONS =
  '.section__head, .cards > li, .svc__head, .ind > li, .points > li, .act, .contact__grid > li, .form, .stats';
// Only when the chapters are ordinary stacked sections; in the scroll story they are driven by scroll.
const CHAPTERS = '.chapter, .outro';
/** The headline's masked reveal is for larger screens. The same query is in motion.css. */
const WIDE = '(min-width: 769px)';

/**
 * Content fades up once as it enters the screen. With motion off it is a 150 ms fade and nothing
 * moves. An IntersectionObserver does the watching, so there is no scroll listener and no layout
 * read at start-up. Returns the function that undoes it.
 */
export function reveals(moving: boolean): () => void {
  const story = document.documentElement.classList.contains('has-story');
  const els = gsap.utils.toArray<HTMLElement>(story ? SECTIONS : `${SECTIONS}, ${CHAPTERS}`);
  gsap.set(els, moving ? { opacity: 0, y: 24 } : { opacity: 0 });
  const watch = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting, boundingClientRect } of entries) {
        // Already above the screen (the page opened part-way down) counts as entered.
        if (!isIntersecting && boundingClientRect.top > 0) continue;
        watch.unobserve(target);
        target.classList.remove('is-waiting');
        // Items that share a row arrive one after another.
        const index = target.parentElement ? [...target.parentElement.children].indexOf(target) : 0;
        gsap.to(target, {
          opacity: 1,
          y: 0,
          duration: moving ? 0.7 : 0.15,
          delay: moving ? (index % 4) * 0.06 : 0,
          ease: 'power3.out',
        });
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  for (const el of els) {
    el.classList.add('is-waiting'); // a card's dot icon assembles when the card arrives (motion.css)
    watch.observe(el);
  }
  return () => {
    watch.disconnect();
    for (const el of els) el.classList.remove('is-waiting');
    gsap.killTweensOf(els);
    gsap.set(els, { clearProps: 'all' });
  };
}

/**
 * The hero's opening, on the page clock (seconds since navigation). On larger screens the headline
 * rises out of a mask at 1.1 and the copy and buttons follow at 2.2; on phones that text is there
 * from the first paint. The scroll hint and rail fade in at 2.6 everywhere.
 * CSS hides those parts while <html> has the "intro" class; this plays them in and removes it.
 * Returns a function that finishes the opening at once, or null when there is none to play.
 */
export function heroIntro(): (() => void) | null {
  const root = document.documentElement;
  const h1 = document.getElementById('hero-h1');
  if (!h1 || !root.classList.contains('intro')) return null;
  try {
    sessionStorage.setItem('seen', '1'); // a later visit in this session skips the opening
  } catch {
    // Storage can be blocked; the opening then plays on every visit.
  }

  const rest = '.hero__sub, .hero .cta-row';
  const hints = '.scroll-hint, .rail';
  let timeline: gsap.core.Timeline | undefined;
  let finished = false;
  const at = (seconds: number) => Math.max(0, seconds - performance.now() / 1000);

  function done(): void {
    finished = true;
    root.classList.remove('intro');
  }

  function play(headline: boolean): gsap.core.Timeline {
    let unsplit = () => {};
    const tl = gsap.timeline({
      onComplete() {
        unsplit(); // back to plain text, so a language switch can replace it
        gsap.set([h1, rest, hints], { clearProps: 'all' });
        done();
      },
    });
    if (headline) {
      // Split into lines, the headline would shrink to its longest line and widen again afterwards.
      // Holding its width keeps the box still (no layout shift); clearProps above releases it.
      h1!.style.width = `${h1!.getBoundingClientRect().width}px`;
      const lines = SplitText.create(h1!.querySelector('span'), {
        type: 'lines',
        mask: 'lines',
        aria: 'none',
      });
      const chars = SplitText.create(h1!.querySelector('em'), { type: 'chars', aria: 'none' });
      unsplit = () => {
        lines.revert();
        chars.revert();
      };
      tl.set(h1, { opacity: 1 }, at(1.1))
        .from(lines.lines, { yPercent: 110, duration: 0.8, stagger: 0.08, ease: 'power4.out' }, '<')
        .from(
          chars.chars,
          { opacity: 0, filter: 'blur(8px)', duration: 0.5, stagger: 0.02 },
          '<0.25',
        )
        .fromTo(
          rest,
          { opacity: 0, y: 16 },
          { opacity: 1, y: 0, duration: 0.5, stagger: 0.06 },
          at(2.2),
        );
    }
    return tl.fromTo(hints, { opacity: 0 }, { opacity: 1, duration: 0.4 }, at(2.6));
  }

  if (!matchMedia(WIDE).matches) {
    timeline = play(false);
  } else {
    // Lines are split once the fonts are in, or the breaks would be measured in the fallback face.
    const fonts = Promise.race([
      document.fonts.ready,
      new Promise((r) => setTimeout(r, at(1) * 1000)),
    ]);
    void fonts.then(() => {
      if (!finished) timeline = play(true);
    });
  }

  return () => {
    if (timeline) timeline.progress(1);
    else done();
  };
}
