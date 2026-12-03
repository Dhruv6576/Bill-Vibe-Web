// Screen language. Keys are the English text itself, so a missing translation simply shows English.
// PDFs and WhatsApp messages never go through this: they stay in English.
import { GU } from './gu';
import { HI } from './hi';

export type Lang = 'en' | 'hi' | 'gu';
export const LANGS: [Lang, string][] = [['en', 'English'], ['hi', 'हिन्दी'], ['gu', 'ગુજરાતી']];
export const LANG_COOKIE = 'lang';
export const DICTS: Record<Exclude<Lang, 'en'>, Record<string, string>> = { hi: HI, gu: GU };

export const safeLang = (v: string | undefined | null): Lang => (v === 'hi' || v === 'gu' ? v : 'en');

/** Marks English text that is translated later with t(label): lets the test check it has translations. */
export const k = (text: string) => text;

export type T = (text: string, vars?: Record<string, string | number>) => string;

/** "Hello {name}" with vars { name: 'Bharat' }, in the chosen language. */
export function translate(lang: Lang, text: string, vars?: Record<string, string | number>): string {
  const s = lang === 'en' ? text : DICTS[lang][text] ?? text;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}
