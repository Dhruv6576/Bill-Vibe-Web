import { expect, test } from 'vitest';
import { invoiceMessage, paymentMessage, reminderMessage, waLink, waNumber } from './receipt';

const base = {
  party: 'Patel Electronics', direction: 'in' as const, amountPaise: 2500000, date: '2026-12-02', mode: 'upi', reference: 'UPI 4821',
  balancePaise: 899600, business: { name: 'Shree Hari Electronic', phone: '+91 99794 64222' },
};

test('money received message, in English, with balance due', () => {
  expect(paymentMessage(base)).toBe(
    'Dear Patel Electronics,\n\nWe have received ₹25,000.00 from you on 2 Dec 2026 by UPI (Ref UPI 4821).\n\n'
    + 'Balance due from you: ₹8,996.00.\n\nThank you.\n\nShree Hari Electronic\n+91 99794 64222');
});

test('settled, advance, and money paid wording', () => {
  expect(paymentMessage({ ...base, balancePaise: 0 })).toContain('Your account is fully settled.');
  expect(paymentMessage({ ...base, balancePaise: -50000 })).toContain('Advance with us: ₹500.00.');
  const paid = paymentMessage({ ...base, direction: 'out', mode: 'bank', reference: null, balancePaise: -100000 });
  expect(paid).toContain('We have paid you ₹25,000.00 on 2 Dec 2026 by bank transfer.');
  expect(paid).toContain('Balance we owe you: ₹1,000.00.');
});

test('phone numbers become wa.me numbers', () => {
  expect(waNumber('+91 98250 41237')).toBe('919825041237');
  expect(waNumber('09825041237')).toBe('919825041237');
  expect(waNumber('9825041237')).toBe('919825041237');
  expect(waNumber('0261 2345678')).toBeNull(); // landline
  expect(waNumber('')).toBeNull();
  expect(waLink('9825041237', 'a b&c')).toBe('https://wa.me/919825041237?text=a%20b%26c');
});

test('invoice message', () => {
  const m = invoiceMessage({ party: 'Ambika Traders', docNo: 'SHE/2026-27/0068', date: '2026-12-02', totalPaise: 10890800, duePaise: 10890800, business: base.business });
  expect(m).toBe('Dear Ambika Traders,\n\nPlease find attached invoice SHE/2026-27/0068 dated 2 Dec 2026 for ₹1,08,908.00.\n\n'
    + 'Amount due: ₹1,08,908.00.\n\nThank you.\n\nShree Hari Electronic\n+91 99794 64222');
  expect(invoiceMessage({ party: 'A', docNo: 'X', date: '2026-12-02', totalPaise: 100, duePaise: 0, business: base.business })).toContain('fully paid');
});

test('payment reminder', () => {
  const m = reminderMessage({ party: 'Ambika Traders', duePaise: 21017800, bills: 3, oldest: '2026-10-02', upiId: 'she@upi', business: base.business });
  expect(m).toBe('Dear Ambika Traders,\n\nThis is a friendly reminder that ₹2,10,178.00 is pending on your account with us (3 bills, oldest from 2 Oct 2026).\n\n'
    + 'Please arrange the payment at the earliest. You can pay by UPI to she@upi. Kindly ignore this if already paid.\n\nThank you.\n\nShree Hari Electronic\n+91 99794 64222');
  const two = reminderMessage({ party: 'A', duePaise: 30000, bills: 2, oldest: '2026-10-02', business: base.business,
    byShop: [{ name: 'Shree Hari Electronic', duePaise: 20000 }, { name: 'H&D SMPS', duePaise: 10000 }] });
  expect(two).toContain('oldest from 2 Oct 2026).\n\nShree Hari Electronic: ₹200.00\nH&D SMPS: ₹100.00\n\nPlease arrange');
  const one = reminderMessage({ party: 'A', duePaise: 100, bills: 0, oldest: null, business: base.business });
  expect(one).toContain('pending on your account with us.');
  expect(one).not.toContain('UPI');
});
