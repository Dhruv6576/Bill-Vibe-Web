import { NextResponse } from 'next/server';
import { saveCashSale, saveExpense, savePayment } from '@/app/(app)/payments/actions';

// Uploads one entry saved on the phone while offline. A fixed address (not a Server Action),
// so entries saved before a new version went live still upload after it.
// Login and the PIN lock are checked by the proxy; the save functions validate the input.
const SAVE = { payment: savePayment, expense: saveExpense, cash_sale: saveCashSale } as const;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { kind?: string; input?: unknown } | null;
  const save = body?.kind && Object.hasOwn(SAVE, body.kind) ? SAVE[body.kind as keyof typeof SAVE] : null;
  if (!save || !body?.input || typeof body.input !== 'object') return NextResponse.json({ ok: false, error: 'This entry is damaged. Remove it and add it again.' });
  return NextResponse.json(await save(body.input as Record<string, string>));
}
