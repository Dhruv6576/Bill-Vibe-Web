import { expect, test } from 'vitest';
import { upiUri } from './upi';

test('upiUri encodes name and note, formats amount', () => {
  expect(upiUri({ upiId: ' shop@okicici ', payeeName: 'Test Electronics', amountPaise: 123450, note: 'INV/2026-27/0001' }))
    .toBe('upi://pay?pa=shop@okicici&pn=Test%20Electronics&am=1234.50&cu=INR&tn=INV%2F2026-27%2F0001');
});

test('zero amount leaves amount out', () => {
  expect(upiUri({ upiId: 'a@b', payeeName: 'X', amountPaise: 0 })).toBe('upi://pay?pa=a@b&pn=X&cu=INR');
});
