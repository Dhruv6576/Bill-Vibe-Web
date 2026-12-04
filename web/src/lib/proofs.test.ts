import { expect, test } from 'vitest';
import { isProofKind, proofPath } from './proofs';

test('proof path is readable and safe', () => {
  expect(proofPath('b1', '2026-12-05', 'P.TEK AQUA', 'payment', '1a2b3c4d-9999')).toBe('b1/proofs/2026-12-05 P.TEK AQUA payment 1a2b3c4d.jpg');
  expect(proofPath('b1', '2026-12-05', '../evil/name?', 'worker_payment', 'abcdefgh')).toBe('b1/proofs/2026-12-05 .. evil name worker payment abcdefgh.jpg');
  expect(proofPath('b1', '2026-12-05', '///', 'expense', 'abcdefgh')).toBe('b1/proofs/2026-12-05 entry expense abcdefgh.jpg');
  expect(isProofKind('payment')).toBe(true);
  expect(isProofKind('party')).toBe(false);
});
