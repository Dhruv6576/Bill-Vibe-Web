import { expect, test } from 'vitest';
import { matches, search } from './search';

test('case, spaces, punctuation and word order do not matter', () => {
  expect(matches('2.5 A 123', '2.5a123')).toBe(true);
  expect(matches('SMPS 12V-2A', 'smps 12v2a')).toBe(true);
  expect(matches('Patel Traders 9876543210', 'traders patel')).toBe(true);
  expect(matches('Patel Traders', 'shah')).toBe(false);
  expect(matches('anything', '  ')).toBe(true);
});

test('best matches first', () => {
  const rows = ['Adapter 12V', '12V SMPS', 'SMPS 12V'];
  expect(search(rows, '12v', (r) => [r])).toEqual(['12V SMPS', 'Adapter 12V', 'SMPS 12V']);
  expect(search(rows, 'smps 12v', (r) => [r])).toEqual(['SMPS 12V', '12V SMPS']);
});
