import { loadDict, type Dict, type Lang } from '../i18n';
import { en } from '../i18n/en';
import { renderStats } from './stats';

let dict: Dict = en;

// Text for strings that JavaScript writes. Anything with a data-i18n attribute is translated by setLang.
export const t = (key: keyof Dict): string => dict[key];

export const currentLang = (): Lang => (document.documentElement.lang === 'hi' ? 'hi' : 'en');

export async function setLang(lang: Lang): Promise<void> {
  dict = await loadDict(lang);
  const text: Record<string, string | undefined> = dict;
  document.documentElement.lang = lang;
  renderStats(lang);

  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const value = text[el.dataset.i18n ?? ''];
    if (value !== undefined) el.textContent = value;
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-attr]')) {
    for (const pair of (el.dataset.i18nAttr ?? '').split(',')) {
      const [attr, key] = pair.split(':');
      const value = text[key ?? ''];
      if (attr && value !== undefined) el.setAttribute(attr, value);
    }
  }
  for (const btn of document.querySelectorAll<HTMLElement>('[data-lang]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.lang === lang));
  }
  try {
    localStorage.setItem('lang', lang);
  } catch {
    // Storage can be blocked; the switch still works for this page view.
  }
  document.dispatchEvent(new CustomEvent<Lang>('langchange', { detail: lang }));
}

/** Resolves once the saved language is on the page. */
export function initLang(): Promise<void> {
  for (const btn of document.querySelectorAll<HTMLElement>('[data-lang]')) {
    btn.addEventListener('click', () => void setLang(btn.dataset.lang === 'hi' ? 'hi' : 'en'));
  }
  // The inline boot script already set <html lang> from the saved choice.
  return currentLang() === 'hi' ? setLang('hi') : Promise.resolve();
}
