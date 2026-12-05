/** Entries a proof photo can belong to. */
export const PROOF_KINDS = ['invoice', 'purchase', 'payment', 'expense', 'worker_payment', 'cash_sale'] as const;
export type ProofKind = (typeof PROOF_KINDS)[number];
export const isProofKind = (v: unknown): v is ProofKind => PROOF_KINDS.includes(v as ProofKind);

/** Largest photo we store, after the phone has shrunk it. */
export const PROOF_MAX_BYTES = 1024 * 1024;

/**
 * Storage path that also reads well in the Drive backup:
 * "<book>/proofs/2026-12-05 P.TEK AQUA payment 1a2b3c4d.jpg".
 */
export function proofPath(book: string, date: string, label: string, kind: ProofKind, id: string): string {
  const name = label.normalize('NFKD').replace(/[^\w .&()-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'entry';
  return `${book}/proofs/${date} ${name} ${kind.replace('_', ' ')} ${id.slice(0, 8)}.jpg`;
}
