import type { Dict } from '../i18n';
import { t } from './lang';

/**
 * Motion is "on" or "off" in <html data-motion>. The inline boot script sets it before first paint:
 * the visitor's saved choice from the footer toggle, else the system's reduced-motion setting.
 * This wires the toggle, follows the system setting while there is no saved choice, and calls
 * onChange whenever the value flips, so the page can switch live.
 */
export function initMotionToggle(onChange: () => void): void {
  const root = document.documentElement;
  const btn = document.getElementById('motion-toggle');
  const state = document.getElementById('motion-state');

  const sync = () => {
    const on = root.dataset.motion === 'on';
    const key: keyof Dict = on ? 'motion.on' : 'motion.off';
    btn?.setAttribute('aria-pressed', String(on));
    if (state) {
      state.dataset.i18n = key;
      state.textContent = t(key);
    }
  };
  const set = (on: boolean) => {
    root.dataset.motion = on ? 'on' : 'off';
    // The opening only ever plays on load. The scroll story needs motion, and the home page.
    root.classList.remove('intro', 'poster');
    root.classList.toggle('has-story', on && root.dataset.page === 'home');
    sync();
    onChange();
  };
  sync();
  document.addEventListener('langchange', sync);

  btn?.addEventListener('click', () => {
    const on = root.dataset.motion !== 'on';
    try {
      localStorage.setItem('motion', on ? 'on' : 'off');
    } catch {
      // Storage can be blocked; the choice still holds for this page view.
    }
    set(on);
  });

  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem('motion');
    } catch {
      // No storage, no saved choice.
    }
    if (saved !== 'on' && saved !== 'off') set(!e.matches);
  });
}
