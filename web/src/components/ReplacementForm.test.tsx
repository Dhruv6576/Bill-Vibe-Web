// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const { saveReplacement, updateReplacement, push } = vi.hoisted(() => ({ saveReplacement: vi.fn(), updateReplacement: vi.fn(), push: vi.fn() }));
vi.mock('@/app/(app)/payments/actions', () => ({ saveReplacement, updateReplacement }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: push, refresh: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }));

import type { Business, Party } from '@/lib/types';
import { ReplacementForm, type ReplacementEdit } from './ReplacementForm';

const parties = [{ id: 'p1', name: 'Patel', kind: 'customer', balance_paise: 500000 }, { id: 'p2', name: 'Shah', kind: 'customer', balance_paise: 0 }] as unknown as Party[];
const items = [{ id: 'i1', name: 'SMPS', unit: 'pcs', sale_rate_paise: 30000 }, { id: 'i2', name: 'Adapter', unit: 'pcs', sale_rate_paise: 10050 }];
const shops = [{ id: 1, name: 'Demo', short_name: 'Demo' }, { id: 2, name: 'Demo 2', short_name: 'Demo 2' }] as unknown as Business[];
const lastRates = { 'p1:i1': { rate_paise: 25000, discount_pct: 10, date: '2026-12-01' } };
const show = (edit?: ReplacementEdit) => render(<ReplacementForm parties={parties} items={items} shops={shops} lastRates={lastRates} edit={edit} />);
const pick = (box: string, name: string) => {
  fireEvent.change(screen.getByPlaceholderText(box), { target: { value: name } });
  fireEvent.click(screen.getByRole('option', { name: new RegExp(name) }).querySelector('button')!);
};
const val = (label: RegExp) => (screen.getByLabelText(label) as HTMLInputElement).value;
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.click(screen.getByRole('button', { name: /^Save/ }));
const AMOUNT = /Amount given/;

beforeEach(() => { saveReplacement.mockResolvedValue({ ok: true, data: { id: 'x' } }); updateReplacement.mockResolvedValue({ ok: true, data: { id: 'r1' } }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

test('new: price comes from the last bill, totals fill the amount, a typed amount stays', async () => {
  show();
  pick('Search item name', 'SMPS');
  expect(val(/Price ₹: SMPS/)).toBe('300'); // no party yet: item price
  pick('Search party name', 'Patel');
  expect(screen.getByText(/₹5,000/)).toBeTruthy();
  expect(val(/Price ₹: SMPS/)).toBe('225'); // last bill 250 less 10%
  pick('Search item name', 'Adapter');
  type(/Quantity: SMPS/, '3');
  expect(val(AMOUNT)).toBe('775.50'); // 3 × 225 + 100.50
  type(/Price ₹: Adapter/, '100');
  expect(val(AMOUNT)).toBe('775');
  type(AMOUNT, '700');
  type(/Quantity: SMPS/, '4');
  expect(val(AMOUNT)).toBe('700');
  fireEvent.click(screen.getByRole('button', { name: /Use items total/ }));
  expect(val(AMOUNT)).toBe('1,000');
  submit();
  await waitFor(() => expect(push).toHaveBeenCalledWith('/replacements'));
  const sent = saveReplacement.mock.calls[0][0];
  expect(sent).toMatchObject({ party_id: 'p1', amount: '1,000', shop_id: '1' });
  expect(JSON.parse(sent.lines)).toEqual([
    { item_id: 'i1', name: 'SMPS', unit: 'pcs', qty: 4, rate_paise: 22500 }, { item_id: 'i2', name: 'Adapter', unit: 'pcs', qty: 1, rate_paise: 10000 }]);
  expect(updateReplacement).not.toHaveBeenCalled();
});

const saved: ReplacementEdit = { id: 'r1', party_id: 'p1', shop_id: 2, date: '2026-12-05', amount_paise: 40000, note: 'burnt', lines: [{ item_id: 'i1', name: 'SMPS', unit: 'pcs', qty: 2, rate_paise: 20000 }] };

test('edit: opens with the saved values and updates the same record', async () => {
  show(saved);
  expect([val(/Price ₹: SMPS/), val(AMOUNT), val(/Date/), val(/Note/)]).toEqual(['200', '400', '2026-12-05', 'burnt']);
  type(/Quantity: SMPS/, '3');
  submit();
  await waitFor(() => expect(updateReplacement).toHaveBeenCalled());
  expect(updateReplacement.mock.calls[0][0]).toMatchObject({ id: 'r1', shop_id: '2', amount: '600', note: 'burnt', date: '2026-12-05' });
  expect(saveReplacement).not.toHaveBeenCalled();
});

test('edit of one saved before prices: the saved amount does not change by itself', () => {
  show({ ...saved, amount_paise: 0, lines: [{ item_id: 'i1', name: 'SMPS', unit: 'pcs', qty: 2 }] });
  expect(val(AMOUNT)).toBe('0');
  expect(val(/Price ₹: SMPS/)).toBe('225');
});
