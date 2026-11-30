import { site, type Stat } from '../config/site';
import type { Lang } from '../i18n';

const real = (s: Stat) => typeof s.value === 'number' && Number.isFinite(s.value) && s.value > 0;

// Pure, so the build can call it too. Returns '' when no stat has a real
// number: the whole strip, heading included, then never reaches the DOM.
export function statsHtml(lang: Lang, stats: Stat[] = site.stats): string {
  const items = stats.filter(real);
  if (!items.length) return '';
  const cells = items
    .map(
      (s) =>
        `<div class="stat"><dt>${s.label[lang]}</dt><dd><span data-count="${s.value}">${s.value}</span>${s.suffix}</dd></div>`,
    )
    .join('');
  return `<div class="stats" id="stats"><h2 class="label" data-i18n="stats.title"></h2><dl class="stats__list">${cells}</dl></div>`;
}

// Stat labels live in config, not the dictionaries, so a language switch re-renders the strip.
export function renderStats(lang: Lang): void {
  const el = document.getElementById('stats');
  if (el) el.outerHTML = statsHtml(lang);
}
