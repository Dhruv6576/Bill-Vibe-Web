import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Trash2,
  Save,
  ArrowLeft,
  Users,
  AlertTriangle,
} from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { storageService } from '../../services/storageService';
import { Quotation, QuotationItem } from '../../types';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { Textarea } from '../../components/common/Textarea';
import { GST_STATES, calculateLineItemTaxes, calculateInvoiceTotals } from '../../utils/gstEngine';
import { formatINR } from '../../utils/currency';
import { useNotification } from '../../context/NotificationContext';

export const QuotationBuilderPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeBusinessId, activeBusiness } = useBusiness();
  const { showToast } = useNotification();

  const parties = storageService.getParties(activeBusinessId);
  const products = storageService.getProducts(activeBusinessId);
  const defaultParty = parties[0];

  const [partyId, setPartyId] = useState<string>(defaultParty?.id || '');
  const [partyName, setPartyName] = useState<string>(defaultParty?.name || '');
  const [partyBusinessName, setPartyBusinessName] = useState<string>(defaultParty?.business_name || '');
  const [partyGstin, setPartyGstin] = useState<string>(defaultParty?.gstin || '');
  const [partyPhone, setPartyPhone] = useState<string>(defaultParty?.phone || '');
  const [partyAddress, setPartyAddress] = useState<string>(defaultParty?.address || '');
  const [partyStateCode, setPartyStateCode] = useState<string>(defaultParty?.state_code || '24');

  const [quotationNumber, setQuotationNumber] = useState<string>(
    storageService.getNextQuotationNumber(activeBusinessId)
  );
  const [quotationDate, setQuotationDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [expiryDate, setExpiryDate] = useState<string>(
    new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0]
  );
  const [notes, setNotes] = useState<string>('Quotation is valid for 30 days from the issue date.');
  const [terms, setTerms] = useState<string>(activeBusiness?.default_terms_conditions || '');

  const [items, setItems] = useState<QuotationItem[]>([
    {
      product_id: products[0]?.id || '',
      name: products[0]?.name || '12V 5A Industrial Power Supply (SMPS)',
      description: products[0]?.description || '',
      hsn_code: products[0]?.hsn_code || '85044090',
      quantity: 10,
      unit: products[0]?.unit || 'PCS',
      rate: products[0]?.selling_price || 620,
      discount_percent: 0,
      taxable_amount: (products[0]?.selling_price || 620) * 10,
      gst_rate: products[0]?.gst_rate || 18,
      cgst_amount: 0,
      sgst_amount: 0,
      igst_amount: 0,
      total: (products[0]?.selling_price || 620) * 10,
    },
  ]);

  const handlePartySelect = (selectedId: string) => {
    setPartyId(selectedId);
    const p = parties.find((part) => part.id === selectedId);
    if (p) {
      setPartyName(p.name);
      setPartyBusinessName(p.business_name || '');
      setPartyGstin(p.gstin || '');
      setPartyPhone(p.phone || '');
      setPartyAddress(p.address || '');
      setPartyStateCode(p.state_code || '24');
    }
  };

  const computedItems = useMemo(() => {
    return items.map((item) => {
      const calc = calculateLineItemTaxes(item.quantity, item.rate, item.discount_percent, item.gst_rate, 0, false, false);
      return {
        ...item,
        taxable_amount: calc.taxableAmount,
        cgst_amount: calc.cgstAmount,
        sgst_amount: calc.sgstAmount,
        igst_amount: calc.igstAmount,
        total: calc.total,
      };
    });
  }, [items]);

  const totals = useMemo(() => {
    return calculateInvoiceTotals(computedItems as any, 'fixed', 0, 0, 0, false);
  }, [computedItems]);

  const handleAddItem = () => {
    const firstProd = products[0];
    setItems((prev) => [
      ...prev,
      {
        product_id: firstProd?.id || '',
        name: firstProd?.name || '',
        description: firstProd?.description || '',
        hsn_code: firstProd?.hsn_code || '',
        quantity: 1,
        unit: firstProd?.unit || 'PCS',
        rate: firstProd?.selling_price || 0,
        discount_percent: 0,
        taxable_amount: 0,
        gst_rate: firstProd?.gst_rate || 18,
        cgst_amount: 0,
        sgst_amount: 0,
        igst_amount: 0,
        total: 0,
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSelectProductForItem = (index: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        product_id: prod.id,
        name: prod.name,
        description: prod.description || '',
        hsn_code: prod.hsn_code || '',
        unit: prod.unit,
        rate: prod.selling_price,
        gst_rate: prod.gst_rate,
      };
      return copy;
    });
  };

  const handleUpdateItem = (index: number, field: keyof QuotationItem, val: any) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  const handleSave = (status: Quotation['status'] = 'sent') => {
    if (!partyName.trim()) {
      showToast({ type: 'warning', title: 'Client Required', message: 'Please specify customer name.' });
      return;
    }

    const stateObj = GST_STATES.find((s) => s.code === partyStateCode);

    const saved = storageService.saveQuotation({
      id: crypto.randomUUID(),
      business_id: activeBusinessId,
      party_id: partyId,
      quotation_number: quotationNumber,
      quotation_date: quotationDate,
      expiry_date: expiryDate,
      status,
      party_name: partyName,
      party_business_name: partyBusinessName,
      party_gstin: partyGstin,
      party_phone: partyPhone,
      party_email: '',
      party_address: partyAddress,
      party_state: stateObj?.name || 'Gujarat',
      party_state_code: partyStateCode,
      subtotal: totals.subtotal,
      discount_amount: totals.discountAmount,
      taxable_amount: totals.taxableAmount,
      cgst_amount: totals.cgstAmount,
      sgst_amount: totals.sgstAmount,
      igst_amount: totals.igstAmount,
      cess_amount: 0,
      total_tax: totals.totalTax,
      grand_total: totals.grandTotal,
      notes,
      terms_conditions: terms,
      items: computedItems,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    showToast({
      type: 'success',
      title: 'Quotation Created',
      message: `${quotationNumber} saved for ${partyName}.`,
    });

    navigate(`/quotations`);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/quotations')}
            leftIcon={<ArrowLeft className="w-4 h-4" />}
            className="p-1.5"
          />
          <div>
            <h1 className="text-xl font-bold font-display text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span>Create Quotation / Estimate</span>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700">
                {quotationNumber}
              </span>
            </h1>
            <p className="text-xs text-slate-500">Prepare estimate for potential client</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => handleSave('draft')}>
            Save Draft
          </Button>
          <Button size="sm" onClick={() => handleSave('sent')}>
            Save & Send
          </Button>
        </div>
      </div>

      {/* Form Card */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Client / Party"
            value={partyId}
            onChange={(e) => handlePartySelect(e.target.value)}
            options={parties.map((p) => ({
              value: p.id,
              label: `${p.name} (${p.business_name || 'Individual'})`,
            }))}
          />
          <Input
            label="Client Name"
            value={partyName}
            onChange={(e) => setPartyName(e.target.value)}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Quotation Number"
            value={quotationNumber}
            onChange={(e) => setQuotationNumber(e.target.value)}
            required
          />
          <Input
            label="Quotation Date"
            type="date"
            value={quotationDate}
            onChange={(e) => setQuotationDate(e.target.value)}
            required
          />
          <Input
            label="Expiry / Valid Till"
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            required
          />
        </div>
      </div>

      {/* Line Items Card */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <span className="text-xs font-bold uppercase tracking-wider">Estimated Items & Scope</span>
          <Button size="sm" variant="outline" onClick={handleAddItem} leftIcon={<Plus className="w-3.5 h-3.5" />}>
            Add Line
          </Button>
        </div>

        <div className="space-y-4">
          {items.map((item, idx) => {
            const linkedProduct = products.find((p) => p.id === item.product_id);
            const cost = linkedProduct?.avg_cost_price ?? linkedProduct?.purchase_price ?? 0;
            const currentRate = Number(item.rate || 0);
            const isLoss = Boolean(linkedProduct && currentRate > 0 && currentRate < cost);
            const isBelowFloor = Boolean(linkedProduct?.min_selling_price && currentRate > 0 && currentRate < linkedProduct.min_selling_price);
            const marginPct = currentRate > 0 && cost > 0 ? Math.round(((currentRate - cost) / currentRate) * 100) : 0;

            return (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 space-y-3 relative group"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500">Item #{idx + 1}</span>
                    {linkedProduct?.item_type && (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                          linkedProduct.item_type === 'finished_good'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                        }`}
                      >
                        {linkedProduct.item_type === 'finished_good' ? 'Manufactured Good' : 'Component'}
                      </span>
                    )}
                  </div>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="text-slate-400 hover:text-rose-500 p-1 transition-colors"
                      title="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {products.length > 0 && (
                  <Select
                    label="Auto-fill from Catalog"
                    value={item.product_id || ''}
                    onChange={(e) => handleSelectProductForItem(idx, e.target.value)}
                    options={[
                      { value: '', label: '-- Select Item to Auto-populate --' },
                      ...products.map((p) => ({
                        value: p.id,
                        label: `${p.name} (Sell: ₹${p.selling_price} | Cost: ₹${p.avg_cost_price || p.purchase_price})`,
                      })),
                    ]}
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <Input
                      label="Item / Product Name"
                      value={item.name}
                      onChange={(e) => handleUpdateItem(idx, 'name', e.target.value)}
                      required
                    />
                  </div>
                  <Input
                    label={`Quantity (${item.unit || 'PCS'})`}
                    type="number"
                    min="1"
                    value={item.quantity}
                    onChange={(e) => handleUpdateItem(idx, 'quantity', Number(e.target.value))}
                  />
                  <Input
                    label="Quoted Unit Rate (₹)"
                    type="number"
                    value={item.rate}
                    onChange={(e) => handleUpdateItem(idx, 'rate', Number(e.target.value))}
                  />
                </div>

                {/* Cost Rate & Profit Margin Protection */}
                {linkedProduct && (
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl text-xs bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 font-medium">
                        Unit Cost (WAC): <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{formatINR(cost)}</span>
                      </span>
                      {linkedProduct.min_selling_price && linkedProduct.min_selling_price > 0 ? (
                        <span className="text-slate-400 font-mono">
                          • Floor: {formatINR(linkedProduct.min_selling_price)}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isLoss ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-400 border border-rose-200">
                          <AlertTriangle className="w-3 h-3" /> Below Cost (-{Math.abs(marginPct)}% Loss)
                        </span>
                      ) : isBelowFloor ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-400 border border-amber-200">
                          <AlertTriangle className="w-3 h-3" /> Below Target Floor (+{marginPct}%)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-400 border border-emerald-200">
                          Profit Margin: +{marginPct}%
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex justify-between items-center text-xs text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-700">
                  <span>GST Rate: {item.gst_rate}%</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono">
                    Line Total: {formatINR(item.total || item.quantity * item.rate * (1 + (item.gst_rate || 0) / 100))}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Totals Summary */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-baseline">
          <span className="text-sm font-bold">Estimated Grand Total (incl. GST):</span>
          <span className="text-2xl font-bold font-mono text-indigo-600 dark:text-indigo-400">
            {formatINR(totals.grandTotal)}
          </span>
        </div>
      </div>
    </div>
  );
};
