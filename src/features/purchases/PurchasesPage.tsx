import React, { useState, useMemo } from 'react';
import {
  ShoppingCart,
  Plus,
  Download,
  Calendar,
  IndianRupee,
  Boxes,
  CheckCircle2,
  Trash2,
  TrendingUp,
  TrendingDown,
  Eye,
} from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { storageService } from '../../services/storageService';
import { Purchase, PurchaseItem, PurchaseStatus } from '../../types';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import { DataTable, Column } from '../../components/common/DataTable';
import { formatINR, formatDate } from '../../utils/currency';
import { exportToCSV } from '../../utils/csvHelper';
import { useNotification } from '../../context/NotificationContext';

export const PurchasesPage: React.FC = () => {
  const { activeBusinessId } = useBusiness();
  const { showToast } = useNotification();

  const [purchases, setPurchases] = useState<Purchase[]>(() => storageService.getPurchases(activeBusinessId));
  const suppliers = storageService.getParties(activeBusinessId).filter((p) => p.type === 'supplier' || p.type === 'both');
  const products = storageService.getProducts(activeBusinessId);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewingPurchase, setViewingPurchase] = useState<Purchase | null>(null);

  // Form State
  const [supplierId, setSupplierId] = useState<string>(suppliers[0]?.id || '');
  const [billNumber, setBillNumber] = useState<string>('');
  const [billDate, setBillDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [status, setStatus] = useState<PurchaseStatus>('received');
  const [notes, setNotes] = useState<string>('');

  const [items, setItems] = useState<PurchaseItem[]>([
    {
      product_id: products[0]?.id || '',
      name: products[0]?.name || 'Standard Inventory Item',
      hsn_code: products[0]?.hsn_code || '85411000',
      quantity: 100,
      unit: products[0]?.unit || 'PCS',
      purchase_rate: products[0]?.last_purchase_price ?? products[0]?.purchase_price ?? 0.85,
      gst_rate: products[0]?.gst_rate || 18,
      tax_amount: 0,
      total: 0,
    },
  ]);

  const reloadData = () => {
    setPurchases(storageService.getPurchases(activeBusinessId));
  };

  const computedItems = useMemo(() => {
    return items.map((item) => {
      const taxable = item.quantity * item.purchase_rate;
      const tax = (taxable * item.gst_rate) / 100;
      return {
        ...item,
        tax_amount: tax,
        total: taxable + tax,
      };
    });
  }, [items]);

  const grandTotal = useMemo(() => {
    return computedItems.reduce((sum, i) => sum + i.total, 0);
  }, [computedItems]);

  const subtotal = useMemo(() => {
    return computedItems.reduce((sum, i) => sum + i.quantity * i.purchase_rate, 0);
  }, [computedItems]);

  const totalTax = useMemo(() => {
    return computedItems.reduce((sum, i) => sum + i.tax_amount, 0);
  }, [computedItems]);

  const totalPurchasesAmount = useMemo(() => {
    return purchases.reduce((sum, p) => sum + Number(p.grand_total || 0), 0);
  }, [purchases]);

  const handleAddItem = () => {
    const firstProd = products[0];
    setItems((prev) => [
      ...prev,
      {
        product_id: firstProd?.id || '',
        name: firstProd?.name || '',
        hsn_code: firstProd?.hsn_code || '',
        quantity: 10,
        unit: firstProd?.unit || 'PCS',
        purchase_rate: firstProd?.last_purchase_price ?? firstProd?.purchase_price ?? 0,
        gst_rate: firstProd?.gst_rate || 18,
        tax_amount: 0,
        total: 0,
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateItem = (index: number, field: keyof PurchaseItem, val: any) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  const handleSelectProduct = (index: number, prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        product_id: prod.id,
        name: prod.name,
        hsn_code: prod.hsn_code || '',
        unit: prod.unit,
        purchase_rate: prod.last_purchase_price ?? prod.purchase_price ?? 0,
        gst_rate: prod.gst_rate,
      };
      return copy;
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!billNumber.trim() || grandTotal <= 0) return;

    const sup = suppliers.find((s) => s.id === supplierId);

    const saved = storageService.savePurchase({
      id: crypto.randomUUID(),
      business_id: activeBusinessId,
      supplier_id: supplierId,
      supplier_name: sup?.name || 'Supplier',
      supplier_gstin: sup?.gstin || '',
      bill_number: billNumber.trim(),
      bill_date: billDate,
      status,
      subtotal,
      total_tax: totalTax,
      grand_total: grandTotal,
      amount_paid: 0,
      balance_due: grandTotal,
      notes: notes.trim(),
      items: computedItems,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    showToast({
      type: 'success',
      title: 'Purchase Recorded',
      message: `Bill ${billNumber} recorded. Inventory stock increased.`,
    });

    setIsModalOpen(false);
    setBillNumber('');
    setNotes('');
    reloadData();
  };

  const handleExportCSV = () => {
    const exportData = purchases.map((p) => ({
      BillNumber: p.bill_number,
      Date: p.bill_date,
      SupplierName: p.supplier_name,
      SupplierGSTIN: p.supplier_gstin || '',
      GrandTotal: p.grand_total,
      Status: p.status,
    }));
    exportToCSV('purchases_ledger_export', exportData);
    showToast({ type: 'success', title: 'Export Complete', message: 'Purchase bills exported to CSV.' });
  };

  const columns: Column<Purchase>[] = [
    {
      key: 'bill_number',
      header: 'Bill / Invoice #',
      sortable: true,
      render: (p) => (
        <div>
          <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono">
            {p.bill_number}
          </span>
          <span className="text-xs text-slate-400 block">{formatDate(p.bill_date)}</span>
        </div>
      ),
    },
    {
      key: 'supplier_name',
      header: 'Supplier Name',
      sortable: true,
      render: (p) => (
        <div>
          <p className="font-semibold text-slate-800 dark:text-slate-200">{p.supplier_name}</p>
          {p.supplier_gstin && <p className="text-xs font-mono text-slate-400">GST: {p.supplier_gstin}</p>}
        </div>
      ),
    },
    {
      key: 'items_count',
      header: 'Items Inwarded',
      render: (p) => (
        <div className="space-y-1 py-0.5">
          {p.items.slice(0, 2).map((item, idx) => (
            <div key={idx} className="flex items-center gap-1.5 text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-mono">
                {item.quantity} {item.unit || 'PCS'}
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[150px]" title={item.name}>
                {item.name}
              </span>
              <span className="text-slate-400 font-mono text-[11px]">
                @{formatINR(item.purchase_rate)}
              </span>
            </div>
          ))}
          {p.items.length > 2 && (
            <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 block pl-1">
              +{p.items.length - 2} more item{p.items.length - 2 > 1 ? 's' : ''}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'grand_total',
      header: 'Bill Amount',
      sortable: true,
      className: 'text-right',
      render: (p) => (
        <span className="font-bold font-mono text-slate-900 dark:text-slate-100 text-sm">
          {formatINR(p.grand_total)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => <Badge variant="success">{p.status.toUpperCase()}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (p) => (
        <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewingPurchase(p)}
            leftIcon={<Eye className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
            className="text-xs font-semibold hover:text-indigo-600 dark:hover:text-indigo-400"
          >
            View Details
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-slate-900 dark:text-slate-100">
            Supplier Purchases
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Log supplier purchase bills and automatically increase inventory quantities
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="md" onClick={handleExportCSV} leftIcon={<Download className="w-4 h-4" />}>
            Export
          </Button>
          <Button size="md" onClick={() => setIsModalOpen(true)} leftIcon={<Plus className="w-4.5 h-4.5" />}>
            Record Purchase Bill
          </Button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            Total Purchase Inflow
          </span>
          <span className="text-2xl font-bold font-display font-mono text-slate-900 dark:text-slate-100 mt-1 block">
            {formatINR(totalPurchasesAmount)}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            Total Purchase Bills
          </span>
          <span className="text-2xl font-bold font-display text-slate-900 dark:text-slate-100 mt-1 block">
            {purchases.length} Inward Bills
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            Active Suppliers
          </span>
          <span className="text-2xl font-bold font-display text-indigo-600 dark:text-indigo-400 mt-1 block">
            {suppliers.length} Vendors
          </span>
        </div>
      </div>

      {/* DataTable */}
      <DataTable
        columns={columns}
        data={purchases}
        onRowClick={(p) => setViewingPurchase(p)}
        searchPlaceholder="Search purchases by bill #, supplier..."
        searchKeys={['bill_number', 'supplier_name', 'supplier_gstin']}
        emptyTitle="No purchases recorded yet"
        emptyDescription="Record supplier bills to auto-increment product stock levels."
        emptyAction={
          <Button size="sm" onClick={() => setIsModalOpen(true)} leftIcon={<Plus className="w-4 h-4" />}>
            Record First Purchase
          </Button>
        }
      />

      {/* Record Purchase Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Record Supplier Purchase Bill"
        description="Enter supplier invoice details. Line items will automatically increment inventory stock."
        maxWidth="xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Supplier Vendor"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              options={suppliers.map((s) => ({
                value: s.id,
                label: `${s.name} ${s.business_name ? `(${s.business_name})` : ''}`,
              }))}
              required
            />
            <Input
              label="Supplier Bill / Invoice #"
              placeholder="e.g. SAM-PUR-901"
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              required
              autoFocus
            />
            <Input
              label="Bill Date"
              type="date"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
              required
            />
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold uppercase">Items Inwarded</span>
              <Button size="sm" variant="outline" onClick={handleAddItem} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                Add Item
              </Button>
            </div>

            {items.map((item, idx) => {
              const linkedProd = products.find((p) => p.id === item.product_id);
              const lastRate = linkedProd?.last_purchase_price ?? linkedProd?.purchase_price ?? 0;
              const wac = linkedProd?.avg_cost_price ?? linkedProd?.purchase_price ?? 0;
              const currentRate = Number(item.purchase_rate || 0);
              const rateDiff = currentRate - lastRate;
              const pctDiff = lastRate > 0 ? Math.round((rateDiff / lastRate) * 100) : 0;
              const lineTaxable = (item.quantity || 0) * currentRate;
              const lineTax = (lineTaxable * (item.gst_rate || 0)) / 100;
              const lineTotal = lineTaxable + lineTax;

              return (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 space-y-3 relative"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-500">Item #{idx + 1}</span>
                      {linkedProd?.item_type && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                            linkedProd.item_type === 'raw_material'
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          }`}
                        >
                          {linkedProd.item_type === 'raw_material' ? 'Raw Component' : 'Finished Good'}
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
                      label="Catalog Product / Component"
                      value={item.product_id || ''}
                      onChange={(e) => handleSelectProduct(idx, e.target.value)}
                      options={products.map((p) => ({
                        value: p.id,
                        label: `${p.name} (${p.item_type === 'raw_material' ? 'Component' : 'Product'} | Stock: ${p.current_stock} ${p.unit})`,
                      }))}
                    />
                  )}

                  <div className="grid grid-cols-3 gap-3">
                    <Input
                      label={`Quantity (${linkedProd?.unit || item.unit || 'PCS'})`}
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) => handleUpdateItem(idx, 'quantity', Number(e.target.value))}
                      required
                    />
                    <Input
                      label="Purchase Rate (₹)"
                      type="number"
                      step="any"
                      value={item.purchase_rate}
                      onChange={(e) => handleUpdateItem(idx, 'purchase_rate', Number(e.target.value))}
                      required
                    />
                    <Select
                      label="GST Rate"
                      value={item.gst_rate}
                      onChange={(e) => handleUpdateItem(idx, 'gst_rate', Number(e.target.value))}
                      options={[
                        { value: 0, label: '0%' },
                        { value: 5, label: '5%' },
                        { value: 12, label: '12%' },
                        { value: 18, label: '18%' },
                        { value: 28, label: '28%' },
                      ]}
                    />
                  </div>

                  {/* Price Volatility & History Intelligence */}
                  {linkedProd && (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl text-xs bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500 font-medium">
                          Last Rate: <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{formatINR(lastRate)}</span>
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-500 font-medium">
                          Avg Cost (WAC): <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{formatINR(wac)}</span>
                        </span>
                      </div>

                      <div>
                        {rateDiff > 0.001 ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200">
                            <TrendingUp className="w-3 h-3" /> +{formatINR(rateDiff)} ({pctDiff > 0 ? `+${pctDiff}%` : ''} higher)
                          </span>
                        ) : rateDiff < -0.001 ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200">
                            <TrendingDown className="w-3 h-3" /> -{formatINR(Math.abs(rateDiff))} ({pctDiff < 0 ? `${pctDiff}%` : ''} cheaper)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-200/70 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                            Rate unchanged
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-between items-center text-xs text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-700">
                    <span>Tax: {formatINR(lineTax)} ({item.gst_rate}%)</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono">
                      Line Total: {formatINR(lineTotal)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-baseline">
            <span className="text-sm font-bold">Total Inward Bill (incl. GST):</span>
            <span className="text-xl font-bold font-mono text-indigo-600 dark:text-indigo-400">
              {formatINR(grandTotal)}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" size="md" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="md">
              Save Purchase Bill
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Purchase Bill Details Modal */}
      <Modal
        isOpen={!!viewingPurchase}
        onClose={() => setViewingPurchase(null)}
        title={`Purchase Bill Details: ${viewingPurchase?.bill_number || ''}`}
        description="Supplier invoice breakdown and line items received into inventory."
        maxWidth="2xl"
      >
        {viewingPurchase && (
          <div className="space-y-5">
            {/* Supplier & Bill Metadata */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-400 block font-medium">Supplier Vendor</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-sm">{viewingPurchase.supplier_name}</span>
                {viewingPurchase.supplier_gstin && (
                  <span className="text-[11px] font-mono text-slate-500 block">GST: {viewingPurchase.supplier_gstin}</span>
                )}
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Bill Number</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">{viewingPurchase.bill_number}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Bill Date</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-sm">{formatDate(viewingPurchase.bill_date)}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Status</span>
                <Badge variant="success" className="mt-0.5">{viewingPurchase.status.toUpperCase()}</Badge>
              </div>
            </div>

            {/* Items Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold uppercase tracking-wider">
                    <th className="p-3">#</th>
                    <th className="p-3">Item / Component</th>
                    <th className="p-3">HSN</th>
                    <th className="p-3 text-right">Inward Qty</th>
                    <th className="p-3 text-right">Purchase Rate</th>
                    <th className="p-3 text-right">Taxable Amt</th>
                    <th className="p-3 text-right">GST %</th>
                    <th className="p-3 text-right">Tax Amt</th>
                    <th className="p-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {viewingPurchase.items.map((item, idx) => {
                    const taxable = item.quantity * item.purchase_rate;
                    return (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="p-3 text-slate-400">{idx + 1}</td>
                        <td className="p-3 font-semibold text-slate-800 dark:text-slate-200">
                          {item.name}
                        </td>
                        <td className="p-3 font-mono text-slate-500">{item.hsn_code || '-'}</td>
                        <td className="p-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          +{item.quantity} {item.unit || 'PCS'}
                        </td>
                        <td className="p-3 text-right font-mono text-slate-700 dark:text-slate-300">
                          {formatINR(item.purchase_rate)}
                        </td>
                        <td className="p-3 text-right font-mono text-slate-700 dark:text-slate-300">
                          {formatINR(taxable)}
                        </td>
                        <td className="p-3 text-right font-mono text-slate-700 dark:text-slate-300">
                          {item.gst_rate}%
                        </td>
                        <td className="p-3 text-right font-mono text-slate-700 dark:text-slate-300">
                          {formatINR(item.tax_amount)}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                          {formatINR(item.total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Notes & Financial Totals */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pt-2">
              <div className="text-xs text-slate-500 max-w-sm">
                {viewingPurchase.notes && (
                  <div>
                    <span className="font-semibold text-slate-700 dark:text-slate-300 block mb-0.5">Notes:</span>
                    <p className="bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">{viewingPurchase.notes}</p>
                  </div>
                )}
              </div>

              <div className="w-full sm:w-64 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Subtotal:</span>
                  <span className="font-mono font-medium">{formatINR(viewingPurchase.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Total GST:</span>
                  <span className="font-mono font-medium">{formatINR(viewingPurchase.total_tax)}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 dark:text-slate-100 text-sm pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span>Grand Total:</span>
                  <span className="font-mono text-indigo-600 dark:text-indigo-400">{formatINR(viewingPurchase.grand_total)}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button variant="outline" size="md" onClick={() => setViewingPurchase(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
