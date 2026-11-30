import { expect, test } from 'vitest';
import { amountInWords } from './words';

test('amountInWords', () => {
  expect(amountInWords(12345650)).toBe('Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Fifty Paise Only');
  expect(amountInWords(0)).toBe('Rupees Zero Only');
  expect(amountInWords(100)).toBe('Rupees One Only');
  expect(amountInWords(1000000000)).toBe('Rupees One Crore Only');
  expect(amountInWords(1101100)).toBe('Rupees Eleven Thousand Eleven Only');
});
