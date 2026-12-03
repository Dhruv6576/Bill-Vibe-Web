import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { DICTS, translate } from './index';

// Every t('...') in the app must have a Hindi and a Gujarati entry, with the same {placeholders}.
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !f.includes('.test.') ? [p] : [];
  });
}
const used = new Set<string>();
for (const f of files(path.resolve(__dirname, '../..'))) {
  for (const m of readFileSync(f, 'utf8').matchAll(/\b[tk]\(\s*'((?:[^'\\]|\\.)*)'/g)) used.add(m[1].replace(/\\'/g, "'"));
}
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('every screen text has Hindi and Gujarati', () => {
  for (const [lang, dict] of Object.entries(DICTS)) {
    const missing = [...used].filter((k) => !(k in dict));
    expect(missing, `${lang} missing`).toEqual([]);
    for (const k of used) expect(vars(dict[k]), `${lang}: ${k}`).toBe(vars(k));
  }
});

test('falls back to English and fills placeholders', () => {
  expect(translate('en', 'Hello {name}', { name: 'Bharat' })).toBe('Hello Bharat');
  expect(translate('hi', 'no such text')).toBe('no such text');
});
