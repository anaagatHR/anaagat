import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { counters } from './motion/counters';
import { creature } from './motion/creature';
import { startLenis } from './motion/lenis';
import { magnetic, spotlight } from './motion/magnetic';
import { marquee } from './motion/marquee';
import { heroIntro, reveals } from './motion/reveals';
import { stack } from './motion/stack';
import { story, type Story } from './motion/story';
import type { Hero } from './scene/Hero';
import { forcedTier, loadTargets, pickTier, TIERS } from './scene/tier';
import { initForm } from './ui/form';
import { initLang } from './ui/lang';
import { initMotionToggle } from './ui/motionToggle';
import { initHeader, initNav } from './ui/nav';
import { initOpenStatus } from './ui/openStatus';
import { initServices } from './ui/services';
import { initTheme } from './ui/theme';

gsap.registerPlugin(ScrollTrigger, SplitText);
// Phone browsers resize the viewport as their toolbar hides; recalculating then would make the pin jump.
ScrollTrigger.config({ ignoreMobileResize: true });

const root = document.documentElement;
root.dataset.ready = ''; // tells the boot script's 4 s fallback that the app did arrive

let stop: (() => void) | undefined;

/** (Re)starts the page in its current motion mode. Runs at boot and whenever the mode changes. */
function restart(): void {
  // A switch changes the page's height (the story's track comes or goes), so triggers re-measure.
  // At boot there is nothing to re-measure: ScrollTrigger does its own first pass.
  const switching = stop !== undefined;
  stop?.();
  stop = root.dataset.motion === 'on' ? motionOn() : motionOff();
  if (switching) ScrollTrigger.refresh();
}

/** Motion off or reduced: no smooth scroll, no pinning, nothing moves. Content still fades in, briefly. */
function motionOff(): () => void {
  return reveals(false);
}

/** Starts everything that moves. Returns the function that stops it and puts the page back. */
function motionOn(): () => void {
  const life = new AbortController();
  const { signal } = life;
  const stopLenis = startLenis();
  const undoReveals = reveals(true);
  const ctx = gsap.context(() => {
    stack();
    counters();
  });
  marquee(signal);
  magnetic(signal);
  creature(signal);

  const finishIntro = heroIntro();
  const tale = root.classList.contains('has-story') ? story(signal) : null;
  let hero: Hero | undefined;
  let skipped = !finishIntro;
  // The opening never blocks: the first scroll, tap or key jumps it to its settled state.
  const skip = () => {
    skipped = true;
    finishIntro?.();
    hero?.skipIntro();
  };
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
    addEventListener(type, skip, { once: true, passive: true, signal });
  }
  if (tale) {
    void startScene(
      tale,
      signal,
      () => !skipped,
      (h) => (hero = h),
    );
  }

  return () => {
    life.abort();
    finishIntro?.();
    undoReveals();
    ctx.revert();
    stopLenis();
  };
}

/** No scene after all: show the poster, and the chapters as ordinary stacked sections. */
function usePoster(): void {
  root.classList.remove('has-story', 'intro');
  root.classList.add('poster');
  restart();
}

/**
 * Loads the WebGL scene behind the story: three.js as a lazy chunk, the particle targets in a
 * worker, both at once. Any failure ends on the poster.
 */
async function startScene(
  tale: Story,
  signal: AbortSignal,
  wantIntro: () => boolean,
  onHero: (hero: Hero | undefined) => void,
): Promise<void> {
  const tier = pickTier();
  const holder = document.querySelector<HTMLElement>('.hero__gl');
  const stage = holder?.parentElement;
  const track = document.getElementById('story');
  if (tier === 'none' || !holder || !stage || !track) return usePoster();

  // Not up by 1.6 s: the poster shows instead of the burst, and the scene later fades in settled.
  const cap = setTimeout(() => root.classList.add('poster'), Math.max(0, 1600 - performance.now()));
  signal.addEventListener('abort', () => clearTimeout(cap));
  try {
    const portrait = stage.clientWidth < stage.clientHeight;
    const [{ createHero }, targets] = await Promise.all([
      import('./scene/Hero'),
      loadTargets(TIERS[tier].particles, portrait),
    ]);
    clearTimeout(cap);
    // Let the browser breathe between evaluating three.js and building the scene: two shorter tasks.
    await new Promise((resolve) => setTimeout(resolve));
    if (signal.aborted) return;

    let hero: Hero | undefined;
    const make = (intro: boolean) => {
      try {
        hero = createHero({
          holder,
          tier,
          forced: forcedTier() !== null,
          intro,
          targets,
          portrait,
          onFail: usePoster,
        });
      } catch (error) {
        // The browser has the WebGL2 API but gave no context. This runs in an observer callback,
        // outside the try below, so it needs its own way to the poster.
        console.warn(error);
        return usePoster();
      }
      tale.connect(hero.story);
      onHero(hero);
    };

    // The scene exists only while the hero is within a screen of the viewport. The first time it
    // may play the opening; when it comes back into range later it is rebuilt already settled.
    let first = true;
    const range = new IntersectionObserver(
      ([entry]) => {
        if (entry!.isIntersecting && !hero) {
          make(first && wantIntro() && !root.classList.contains('poster'));
          first = false;
        } else if (!entry!.isIntersecting && hero) {
          hero.destroy();
          hero = undefined;
          tale.connect(null);
          onHero(undefined);
        }
      },
      { rootMargin: '100% 0px' },
    );
    range.observe(track);
    signal.addEventListener('abort', () => {
      range.disconnect();
      hero?.destroy();
    });
  } catch (error) {
    // A blocked worker or a failed chunk: the page carries on with the poster.
    console.warn(error);
    clearTimeout(cap);
    if (!signal.aborted) usePoster();
  }
}

initTheme();
initNav();
initHeader();
initOpenStatus();
initForm();
initServices();
spotlight();
initMotionToggle(restart);
// A saved Hindi choice loads its dictionary first, so the headline is split in the language it shows.
void initLang().catch(console.warn).then(restart);
