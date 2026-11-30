import { en } from './en';

export type Lang = 'en' | 'hi';
export type Dict = Record<keyof typeof en, string>;

// English ships with the page (the form and the open status need it at once); Hindi loads on demand.
export const loadDict = (lang: Lang): Promise<Dict> =>
  lang === 'hi' ? import('./hi').then((m) => m.hi) : Promise.resolve(en);
