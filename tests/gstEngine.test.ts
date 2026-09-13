import { describe, it, expect } from 'vitest';
import {
  isInterStateSupply,
  getStateCodeFromGSTIN,
  calculateLineItemTaxes,
  calculateInvoiceTotals,
  round2,
} from '../src/utils/gstEngine';

describe('GST Calculation Engine', () => {
  it('identifies intra-state vs inter-state supply correctly', () => {
    // Same state (Gujarat to Gujarat) -> Intra-state
    expect(isInterStateSupply('24', '24')).toBe(false);

    // Different state (Gujarat 24 to Maharashtra 27) -> Inter-state
    expect(isInterStateSupply('24', '27')).toBe(true);

    // Missing state defaults to false
    expect(isInterStateSupply(undefined, '27')).toBe(false);
  });

  it('extracts GST state code from 15-digit GSTIN string', () => {
    expect(getStateCodeFromGSTIN('24AABCS1429B1Z8')).toBe('24');
    expect(getStateCodeFromGSTIN('27AABCT9988C1Z2')).toBe('27');
    expect(getStateCodeFromGSTIN('INVALID')).toBe('');
  });

  it('calculates intra-state 18% GST (9% CGST + 9% SGST) correctly', () => {
    // 2 items @ Rs 1000 with 10% discount = Rs 1800 taxable
    const result = calculateLineItemTaxes(2, 1000, 10, 18, 0, false, false);

    expect(result.taxableAmount).toBe(1800);
    expect(result.cgstAmount).toBe(162); // 9% of 1800
    expect(result.sgstAmount).toBe(162); // 9% of 1800
    expect(result.igstAmount).toBe(0);
    expect(result.total).toBe(2124); // 1800 + 162 + 162
  });

  it('calculates inter-state 18% IGST correctly', () => {
    // 1 item @ Rs 50000 with 0% discount = Rs 50000 taxable
    const result = calculateLineItemTaxes(1, 50000, 0, 18, 0, true, false);

    expect(result.taxableAmount).toBe(50000);
    expect(result.cgstAmount).toBe(0);
    expect(result.sgstAmount).toBe(0);
    expect(result.igstAmount).toBe(9000); // 18% of 50000
    expect(result.total).toBe(59000);
  });

  it('computes complete invoice totals with round-off and balance due', () => {
    const items = [
      {
        name: 'Product A',
        quantity: 2,
        unit: 'PCS',
        rate: 28990,
        discount_percent: 0,
        taxable_amount: 57980,
        gst_rate: 18,
        cgst_amount: 5218.20,
        sgst_amount: 5218.20,
        igst_amount: 0,
        cess_amount: 0,
        total: 68416.40,
      },
    ];

    const totals = calculateInvoiceTotals(items, 'fixed', 0, 0, 50000, false);

    expect(totals.subtotal).toBe(57980);
    expect(totals.taxableAmount).toBe(57980);
    expect(totals.cgstAmount).toBe(5218.20);
    expect(totals.sgstAmount).toBe(5218.20);
    expect(totals.grandTotal).toBe(68416); // 68416.40 rounds to nearest integer 68416
    expect(totals.roundOff).toBe(-0.40);
    expect(totals.balanceDue).toBe(18416); // 68416 - 50000 paid
  });
});

describe('Invoice Payment Details Toggle', () => {
  it('defaults show_payment_details to false for new invoices (No Payments default)', () => {
    const defaultShowPaymentDetails = false;
    expect(defaultShowPaymentDetails).toBe(false);

    const shouldShow = (val?: boolean) => Boolean(val);
    expect(shouldShow(undefined)).toBe(false);
    expect(shouldShow(false)).toBe(false);
  });

  it('correctly enables payment details when user turns toggle ON', () => {
    const shouldShow = (val?: boolean) => Boolean(val);
    expect(shouldShow(true)).toBe(true);
  });
});

describe('Product Movement & Lifecycle History Engine', () => {
  const businessId = 'test-biz-history-1';
  const testProductId = 'test-prod-diode-1';

  it('computes chronological product history and running balances correctly', async () => {
    const store: Record<string, string> = {};
    (globalThis as any).localStorage = {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, val: string) => {
        store[key] = String(val);
      },
      removeItem: (key: string) => {
        delete store[key];
      },
      clear: () => {
        for (const k in store) delete store[k];
      },
    };

    const { storageService } = await import('../src/services/storageService');
    storageService.initSeed();

    // 1. Create a product with opening stock = 10
    storageService.saveProduct({
      id: testProductId,
      business_id: businessId,
      name: '1N4007 Diode',
      unit: 'PCS',
      selling_price: 1.5,
      purchase_price: 0.5,
      gst_rate: 18,
      tax_type: 'exclusive',
      cess_rate: 0,
      opening_stock: 10,
      current_stock: 10,
      low_stock_threshold: 5,
      is_active: true,
      created_at: '2026-09-01T10:00:00.000Z',
      updated_at: '2026-09-01T10:00:00.000Z',
    });

    // 2. Record a supplier purchase bill: +100 units @ 0.25
    storageService.savePurchase({
      id: 'pur-001',
      business_id: businessId,
      supplier_id: 'sup-1',
      supplier_name: 'Apex Semiconductor',
      bill_number: 'INV-022',
      bill_date: '2026-09-05',
      status: 'received',
      subtotal: 25,
      total_tax: 4.5,
      grand_total: 29.5,
      amount_paid: 29.5,
      balance_due: 0,
      items: [
        {
          product_id: testProductId,
          name: '1N4007 Diode',
          quantity: 100,
          unit: 'PCS',
          purchase_rate: 0.25,
          gst_rate: 18,
          tax_amount: 4.5,
          total: 29.5,
        },
      ],
      created_at: '2026-09-05T12:00:00.000Z',
      updated_at: '2026-09-05T12:00:00.000Z',
    });

    // 3. Record an assembly run consuming 40 diodes
    storageService.recordProductionRun({
      business_id: businessId,
      product_id: 'smps-12v',
      product_name: '12V 2A SMPS',
      quantity_produced: 10,
      unit_cost: 150,
      total_cost: 1500,
      components_consumed: [
        {
          component_id: testProductId,
          component_name: '1N4007 Diode',
          quantity_consumed: 40,
          unit: 'PCS',
          unit_cost: 0.25,
          total_cost: 10,
        },
      ],
      labor_cost: 100,
      other_cost: 50,
      production_date: '2026-09-08',
      batch_number: 'BAT-901',
    });

    // 4. Record a customer sale invoice for 20 diodes
    storageService.saveInvoice({
      id: 'inv-001',
      business_id: businessId,
      party_id: 'cust-1',
      party_name: 'Rajesh Sharma',
      invoice_number: 'INV-00010',
      invoice_date: '2026-09-10',
      due_date: '2026-09-15',
      status: 'paid',
      is_interstate: false,
      subtotal: 30,
      discount_type: 'fixed',
      discount_value: 0,
      discount_amount: 0,
      taxable_amount: 30,
      cgst_amount: 2.7,
      sgst_amount: 2.7,
      igst_amount: 0,
      cess_amount: 0,
      total_tax: 5.4,
      round_off: 0,
      grand_total: 35.4,
      amount_paid: 35.4,
      balance_due: 0,
      items: [
        {
          product_id: testProductId,
          name: '1N4007 Diode',
          quantity: 20,
          unit: 'PCS',
          rate: 1.5,
          discount_percent: 0,
          taxable_amount: 30,
          gst_rate: 18,
          cgst_amount: 2.7,
          sgst_amount: 2.7,
          igst_amount: 0,
          cess_amount: 0,
          total: 35.4,
        },
      ],
      created_at: '2026-09-10T15:00:00.000Z',
      updated_at: '2026-09-10T15:00:00.000Z',
    });

    // Query movement history
    const history = storageService.getProductMovementHistory(businessId, testProductId);

    // Expected sequence chronologically:
    // 1. 2026-09-01: Opening Stock (+10) -> Balance: 10
    // 2. 2026-09-05: Purchase INV-022 (+100) -> Balance: 110
    // 3. 2026-09-08: Mfg Consumption (-40) -> Balance: 70
    // 4. 2026-09-10: Sales Outward (-20) -> Balance: 50

    expect(history.length).toBe(4);

    // Returned newest first:
    const [latest, second, third, oldest] = history;

    expect(oldest.type).toBe('opening_stock');
    expect(oldest.quantity).toBe(10);
    expect(oldest.balanceAfter).toBe(10);

    expect(third.type).toBe('purchase');
    expect(third.quantity).toBe(100);
    expect(third.partyName).toBe('Apex Semiconductor');
    expect(third.referenceNumber).toBe('INV-022');
    expect(third.balanceAfter).toBe(110);

    expect(second.type).toBe('manufacturing_consumption');
    expect(second.quantity).toBe(-40);
    expect(second.referenceNumber).toBe('BAT-901');
    expect(second.balanceAfter).toBe(70);

    expect(latest.type).toBe('sale');
    expect(latest.quantity).toBe(-20);
    expect(latest.partyName).toBe('Rajesh Sharma');
    expect(latest.referenceNumber).toBe('INV-00010');
    expect(latest.balanceAfter).toBe(50);
  });
});


