import React, { useState, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Package,
  Plus,
  Download,
  Upload,
  Layers,
  Edit2,
  Trash2,
  AlertTriangle,
  Boxes,
  Cpu,
  Play,
  Percent,
  History,
  ArrowDownLeft,
  ArrowUpRight,
  ShoppingCart,
  FileText,
  Search,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { storageService } from '../../services/storageService';
import { Product, ProductCategory, ItemType, ProductMovementHistoryItem } from '../../types';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import { DataTable, Column } from '../../components/common/DataTable';
import { formatINR, formatDate } from '../../utils/currency';
import { exportToCSV, downloadProductTemplateCSV, parseCSVFile } from '../../utils/csvHelper';
import { useNotification } from '../../context/NotificationContext';

export const ProductsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { activeBusinessId } = useBusiness();
  const { showToast } = useNotification();

  const [products, setProducts] = useState<Product[]>(() => storageService.getProducts(activeBusinessId));
  const [categories, setCategories] = useState<ProductCategory[]>(() => storageService.getCategories(activeBusinessId));
  const [itemTypeFilter, setItemTypeFilter] = useState<'all' | 'raw_material' | 'finished_good'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(searchParams.get('action') === 'new');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // History Inspection Modal State
  const [viewingHistoryProduct, setViewingHistoryProduct] = useState<Product | null>(null);
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'all' | 'purchase' | 'manufacturing' | 'sale' | 'adjustment'>('all');
  const [historySearch, setHistorySearch] = useState<string>('');

  // Form state
  const [formData, setFormData] = useState<Partial<Product>>({
    item_type: 'raw_material',
    name: '',
    sku: '',
    hsn_code: '',
    category_id: '',
    unit: 'PCS',
    selling_price: 0,
    min_selling_price: 0,
    purchase_price: 0,
    gst_rate: 18,
    tax_type: 'exclusive',
    cess_rate: 0,
    opening_stock: 0,
    current_stock: 0,
    low_stock_threshold: 5,
    description: '',
    barcode: '',
  });

  const reloadData = () => {
    setProducts(storageService.getProducts(activeBusinessId));
    setCategories(storageService.getCategories(activeBusinessId));
  };

  const filteredProducts = useMemo(() => {
    let list = products;
    if (itemTypeFilter !== 'all') {
      list = list.filter((p) => {
        const itemType = p.item_type || (p.category_name?.toLowerCase().includes('manufactured') ? 'finished_good' : 'raw_material');
        return itemType === itemTypeFilter;
      });
    }
    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.category_id === selectedCategory);
    }
    return list;
  }, [products, itemTypeFilter, selectedCategory]);

  // Product History Memos & Computations
  const rawHistory = useMemo(() => {
    if (!viewingHistoryProduct) return [];
    return storageService.getProductMovementHistory(activeBusinessId, viewingHistoryProduct.id);
  }, [viewingHistoryProduct, activeBusinessId]);

  const historyMetrics = useMemo(() => {
    let purchasedQty = 0;
    let consumedQty = 0;
    let soldQty = 0;
    let mfgProducedQty = 0;
    let netAdjustedQty = 0;

    for (const it of rawHistory) {
      if (it.type === 'purchase') purchasedQty += it.quantity;
      else if (it.type === 'manufacturing_consumption') consumedQty += Math.abs(it.quantity);
      else if (it.type === 'sale') soldQty += Math.abs(it.quantity);
      else if (it.type === 'manufacturing_production') mfgProducedQty += it.quantity;
      else if (it.type === 'adjustment_in' || it.type === 'adjustment_out') netAdjustedQty += it.quantity;
    }

    return {
      purchasedQty,
      consumedQty,
      soldQty,
      mfgProducedQty,
      netAdjustedQty,
    };
  }, [rawHistory]);

  const filteredHistory = useMemo(() => {
    return rawHistory.filter((item) => {
      if (historyTypeFilter === 'purchase' && item.type !== 'purchase') return false;
      if (
        historyTypeFilter === 'manufacturing' &&
        item.type !== 'manufacturing_consumption' &&
        item.type !== 'manufacturing_production'
      )
        return false;
      if (historyTypeFilter === 'sale' && item.type !== 'sale') return false;
      if (
        historyTypeFilter === 'adjustment' &&
        item.type !== 'adjustment_in' &&
        item.type !== 'adjustment_out' &&
        item.type !== 'manual_update' &&
        item.type !== 'opening_stock'
      )
        return false;

      if (historySearch.trim()) {
        const q = historySearch.toLowerCase();
        const matchRef = item.referenceNumber?.toLowerCase().includes(q);
        const matchParty = item.partyName?.toLowerCase().includes(q);
        const matchNotes = item.notes?.toLowerCase().includes(q);
        const matchType = item.typeLabel.toLowerCase().includes(q);
        if (!matchRef && !matchParty && !matchNotes && !matchType) return false;
      }

      return true;
    });
  }, [rawHistory, historyTypeFilter, historySearch]);

  const historyCounts = useMemo(() => {
    const purchases = rawHistory.filter((i) => i.type === 'purchase').length;
    const manufacturing = rawHistory.filter(
      (i) => i.type === 'manufacturing_consumption' || i.type === 'manufacturing_production'
    ).length;
    const sales = rawHistory.filter((i) => i.type === 'sale').length;
    const adjustments = rawHistory.filter(
      (i) =>
        i.type === 'adjustment_in' ||
        i.type === 'adjustment_out' ||
        i.type === 'manual_update' ||
        i.type === 'opening_stock'
    ).length;

    return { all: rawHistory.length, purchases, manufacturing, sales, adjustments };
  }, [rawHistory]);

  const handleExportHistoryCSV = () => {
    if (!viewingHistoryProduct || rawHistory.length === 0) return;
    const exportData = rawHistory.map((h) => ({
      Date: formatDate(h.date, 'long'),
      Event: h.typeLabel,
      Reference: h.referenceNumber || '-',
      Party: h.partyName || '-',
      QuantityChange: h.quantity,
      Unit: h.unit,
      Rate: h.rate ?? '-',
      BalanceAfter: h.balanceAfter,
      Notes: h.notes || '',
    }));
    exportToCSV(`${viewingHistoryProduct.name.replace(/\s+/g, '_')}_stock_history`, exportData);
    showToast({
      type: 'success',
      title: 'History Exported',
      message: `Stock movement history for ${viewingHistoryProduct.name} exported to CSV.`,
    });
  };

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setFormData({
      item_type: 'raw_material',
      name: '',
      sku: '',
      hsn_code: '',
      category_id: categories[0]?.id || '',
      unit: 'PCS',
      selling_price: 0,
      min_selling_price: 0,
      purchase_price: 0,
      gst_rate: 18,
      tax_type: 'exclusive',
      cess_rate: 0,
      opening_stock: 0,
      current_stock: 0,
      low_stock_threshold: 5,
      description: '',
      barcode: '',
    });
    setIsModalOpen(true);
  };

  const handleEdit = (prod: Product) => {
    setEditingProduct(prod);
    setFormData(prod);
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name?.trim()) return;

    const cat = categories.find((c) => c.id === formData.category_id);
    const purchaseRate = Number(formData.purchase_price || 0);

    const saved = storageService.saveProduct({
      ...(formData as Product),
      id: editingProduct?.id || crypto.randomUUID(),
      business_id: activeBusinessId,
      item_type: formData.item_type || 'raw_material',
      name: formData.name.trim(),
      category_name: cat?.name || '',
      selling_price: Number(formData.selling_price || 0),
      min_selling_price: Number(formData.min_selling_price || 0),
      purchase_price: purchaseRate,
      last_purchase_price: editingProduct?.last_purchase_price ?? purchaseRate,
      avg_cost_price: editingProduct?.avg_cost_price ?? purchaseRate,
      gst_rate: Number(formData.gst_rate || 18),
      opening_stock: Number(formData.opening_stock || 0),
      current_stock: editingProduct ? editingProduct.current_stock : Number(formData.opening_stock || 0),
      low_stock_threshold: Number(formData.low_stock_threshold || 5),
      is_active: true,
      created_at: editingProduct?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    showToast({
      type: 'success',
      title: editingProduct ? 'Item Updated' : 'Item Added',
      message: `${saved.name} saved successfully.`,
    });

    setIsModalOpen(false);
    reloadData();
  };

  const handleDelete = (id: string, name: string) => {
    if (window.confirm(`Are you sure you want to delete ${name}?`)) {
      storageService.deleteProduct(id);
      showToast({ type: 'info', title: 'Product Deleted', message: `${name} has been archived.` });
      reloadData();
    }
  };

  const handleExportCSV = () => {
    exportToCSV('products_catalog_export', filteredProducts);
    showToast({ type: 'success', title: 'Export Complete', message: 'Products exported to CSV.' });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const rows: any[] = await parseCSVFile(file);
      let count = 0;
      rows.forEach((r) => {
        if (r.Name) {
          const rate = Number(r.PurchasePrice || 0);
          storageService.saveProduct({
            id: crypto.randomUUID(),
            business_id: activeBusinessId,
            item_type: (r.ItemType as ItemType) || 'raw_material',
            name: String(r.Name).trim(),
            sku: r.SKU ? String(r.SKU) : '',
            hsn_code: r.HSN ? String(r.HSN) : '',
            unit: r.Unit || 'PCS',
            selling_price: Number(r.SellingPrice || 0),
            purchase_price: rate,
            last_purchase_price: rate,
            avg_cost_price: rate,
            gst_rate: Number(r.GSTRate || 18),
            tax_type: 'exclusive',
            cess_rate: 0,
            opening_stock: Number(r.OpeningStock || 0),
            current_stock: Number(r.OpeningStock || 0),
            low_stock_threshold: Number(r.LowStockThreshold || 5),
            is_active: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
          count++;
        }
      });
      showToast({ type: 'success', title: 'Import Complete', message: `Imported ${count} products.` });
      reloadData();
    } catch (err: any) {
      showToast({ type: 'error', title: 'Import Failed', message: err.message });
    }
  };

  const columns: Column<Product>[] = [
    {
      key: 'name',
      header: 'Item & Type',
      sortable: true,
      render: (p) => {
        const itemType = p.item_type || (p.category_name?.toLowerCase().includes('manufactured') ? 'finished_good' : 'raw_material');
        const isRaw = itemType === 'raw_material';
        const isFinished = itemType === 'finished_good';
        const isTrading = itemType === 'trading';

        return (
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-slate-900 dark:text-slate-100">{p.name}</span>
              {isRaw && (
                <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200/50">
                  <Boxes className="w-3 h-3" /> Raw Component
                </span>
              )}
              {isFinished && (
                <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/50">
                  <Cpu className="w-3 h-3" /> Manufactured
                </span>
              )}
              {isTrading && (
                <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/50">
                  <Boxes className="w-3 h-3" /> Trading Item
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
              {p.sku && <span>SKU: {p.sku}</span>}
              {p.hsn_code && <span>• HSN: {p.hsn_code}</span>}
              {p.category_name && <span>• {p.category_name}</span>}
            </div>
          </div>
        );
      },
    },
    {
      key: 'current_stock',
      header: 'Stock Level',
      sortable: true,
      render: (p) => {
        const isLow = Number(p.current_stock) <= Number(p.low_stock_threshold);
        return (
          <div className="flex items-center gap-2">
            <span
              className={`font-mono font-semibold text-sm ${
                isLow ? 'text-rose-500 font-bold' : 'text-slate-800 dark:text-slate-200'
              }`}
            >
              {p.current_stock} {p.unit}
            </span>
            {isLow && (
              <Badge variant="danger" size="sm">
                Low
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      key: 'purchase_price',
      header: 'Cost Rate (WAC)',
      render: (p) => {
        const cost = p.avg_cost_price ?? p.purchase_price ?? 0;
        return (
          <div>
            <span className="font-mono text-slate-700 dark:text-slate-300 text-sm font-medium">
              {formatINR(cost)}
            </span>
            {p.last_purchase_price && p.last_purchase_price !== cost && (
              <span className="text-[10px] text-slate-400 block font-mono">
                Last: {formatINR(p.last_purchase_price)}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'selling_price',
      header: 'Selling Price',
      sortable: true,
      render: (p) => (
        <div>
          <span className="font-semibold font-mono text-slate-900 dark:text-slate-100 text-sm">
            {formatINR(p.selling_price)}
          </span>
          {p.min_selling_price && p.min_selling_price > 0 ? (
            <span className="text-[10px] text-amber-600 dark:text-amber-400 block font-mono">
              Floor: {formatINR(p.min_selling_price)}
            </span>
          ) : (
            <span className="text-xs text-slate-400 block">per {p.unit}</span>
          )}
        </div>
      ),
    },
    {
      key: 'margin',
      header: 'Profit Margin',
      render: (p) => {
        const cost = p.avg_cost_price ?? p.purchase_price ?? 0;
        if (p.selling_price <= 0) return <span className="text-xs text-slate-400">-</span>;
        const marginPct = Math.round(((p.selling_price - cost) / p.selling_price) * 100);
        const isHealthy = marginPct >= 20;
        const isLoss = marginPct <= 0;

        return (
          <span
            className={`font-mono text-xs font-bold px-2 py-0.5 rounded-full ${
              isLoss
                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
                : isHealthy
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
            }`}
          >
            {marginPct}%
          </span>
        );
      },
    },
    {
      key: 'gst_rate',
      header: 'GST',
      render: (p) => (
        <Badge size="sm" variant="info">
          {p.gst_rate}%
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (p) => (
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewingHistoryProduct(p)}
            className="text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-xs font-semibold"
            title="View Complete Purchase & Usage History"
            leftIcon={<History className="w-3.5 h-3.5" />}
          >
            History
          </Button>
          {p.item_type === 'finished_good' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/manufacturing')}
              className="text-indigo-600 border-indigo-200 text-xs"
              title="Assemble in Manufacturing"
            >
              <Play className="w-3 h-3 mr-1 fill-indigo-600" /> Assemble
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleEdit(p)}
            className="text-slate-600"
            title="Edit Item"
          >
            <Edit2 className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleDelete(p.id, p.name)}
            className="text-rose-500"
            title="Delete Item"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  const rawCount = useMemo(
    () =>
      products.filter((p) => {
        const type = p.item_type || (p.category_name?.toLowerCase().includes('manufactured') ? 'finished_good' : 'raw_material');
        return type === 'raw_material';
      }).length,
    [products]
  );
  const finishedCount = useMemo(
    () =>
      products.filter((p) => {
        const type = p.item_type || (p.category_name?.toLowerCase().includes('manufactured') ? 'finished_good' : 'raw_material');
        return type === 'finished_good';
      }).length,
    [products]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-slate-900 dark:text-slate-100">
            Products & Components Catalog
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage electronic components (diodes, resistors, PCBs) and manufactured finished goods (SMPS, chargers).
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <label className="cursor-pointer">
            <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
              <Upload className="w-4 h-4" />
              <span>Import CSV</span>
            </span>
          </label>

          <Button variant="outline" size="md" onClick={handleExportCSV} leftIcon={<Download className="w-4 h-4" />}>
            Export
          </Button>

          <Button size="md" onClick={handleOpenAdd} leftIcon={<Plus className="w-4.5 h-4.5" />}>
            Add Item
          </Button>
        </div>
      </div>

      {/* Item Type Primary Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          onClick={() => setItemTypeFilter('all')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            itemTypeFilter === 'all'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50'
          }`}
        >
          All Items ({products.length})
        </button>

        <button
          onClick={() => setItemTypeFilter('raw_material')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            itemTypeFilter === 'raw_material'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50'
          }`}
        >
          <Boxes className="w-4 h-4" />
          <span>Raw Electronic Components ({rawCount})</span>
        </button>

        <button
          onClick={() => setItemTypeFilter('finished_good')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            itemTypeFilter === 'finished_good'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50'
          }`}
        >
          <Cpu className="w-4 h-4" />
          <span>Manufactured Finished Goods ({finishedCount})</span>
        </button>
      </div>

      {/* Category Filter Chips */}
      {categories.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              selectedCategory === 'all'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
            }`}
          >
            All Categories
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCategory(c.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedCategory === c.id
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* DataTable */}
      <DataTable
        columns={columns}
        data={filteredProducts}
        onRowClick={(p) => setViewingHistoryProduct(p)}
        searchPlaceholder="Search components, SMPS, chargers, diodes, PCBs..."
        searchKeys={['name', 'sku', 'hsn_code', 'description']}
        emptyTitle="No products or components found"
        emptyDescription="Add electronic components or manufactured goods to your catalog."
        emptyAction={
          <Button size="md" onClick={handleOpenAdd} leftIcon={<Plus className="w-4.5 h-4.5" />}>
            Add First Item
          </Button>
        }
      />

      {/* Add / Edit Product Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingProduct ? 'Edit Catalog Item' : 'Add New Item to Catalog'}
        description="Configure whether this item is a raw electronic component or a manufactured finished good."
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {/* Item Type Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Item Classification *
            </label>
            <Select
              value={formData.item_type || 'raw_material'}
              onChange={(e) => setFormData({ ...formData, item_type: e.target.value as ItemType })}
              options={[
                {
                  value: 'raw_material',
                  label: 'Raw Material / Electronic Component (e.g., Diode, Resistor, PCB, Transformer)',
                },
                {
                  value: 'finished_good',
                  label: 'Manufactured / Assembled Finished Good (e.g., 12V SMPS, 20W Charger, Adapter)',
                },
                {
                  value: 'trading',
                  label: 'Standard Trading / Resale Item',
                },
              ]}
            />
          </div>

          <Input
            label="Item / Model Name"
            placeholder="e.g. 1N4007 Rectifier Diode or 12V 5A Industrial SMPS"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            autoFocus
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="SKU / Part Number"
              placeholder="e.g. DIO-1N4007"
              value={formData.sku}
              onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
            />
            <Input
              label="HSN Code"
              placeholder="e.g. 85411000"
              value={formData.hsn_code}
              onChange={(e) => setFormData({ ...formData, hsn_code: e.target.value })}
            />
            <Select
              label="Unit of Measure"
              value={formData.unit}
              onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
              options={[
                { value: 'PCS', label: 'PCS (Pieces)' },
                { value: 'NOS', label: 'NOS (Numbers)' },
                { value: 'PKT', label: 'PKT (Packets)' },
                { value: 'REEL', label: 'REEL (Component Reel)' },
                { value: 'BOX', label: 'BOX (Boxes)' },
                { value: 'KG', label: 'KG (Kilograms)' },
                { value: 'MTR', label: 'MTR (Meters)' },
                { value: 'SET', label: 'SET (Sets)' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Selling Price (₹)"
              type="number"
              step="any"
              value={formData.selling_price}
              onChange={(e) => setFormData({ ...formData, selling_price: Number(e.target.value) })}
              required
            />
            <Input
              label="Min Floor Selling Price (₹)"
              type="number"
              step="any"
              value={formData.min_selling_price}
              onChange={(e) => setFormData({ ...formData, min_selling_price: Number(e.target.value) })}
              placeholder="Alerts if sold below this"
            />
            <Input
              label="Purchase / Cost Rate (₹)"
              type="number"
              step="any"
              value={formData.purchase_price}
              onChange={(e) => setFormData({ ...formData, purchase_price: Number(e.target.value) })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Category"
              value={formData.category_id}
              onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Select
              label="GST Tax Rate"
              value={formData.gst_rate}
              onChange={(e) => setFormData({ ...formData, gst_rate: Number(e.target.value) })}
              options={[
                { value: 0, label: '0% (Exempt)' },
                { value: 5, label: '5% GST' },
                { value: 12, label: '12% GST' },
                { value: 18, label: '18% GST' },
                { value: 28, label: '28% GST' },
              ]}
            />
            <Input
              label="Low Stock Alert Threshold"
              type="number"
              value={formData.low_stock_threshold}
              onChange={(e) => setFormData({ ...formData, low_stock_threshold: Number(e.target.value) })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Input
              label="Opening Stock"
              type="number"
              value={formData.opening_stock}
              onChange={(e) => setFormData({ ...formData, opening_stock: Number(e.target.value) })}
              disabled={!!editingProduct}
            />
            <Input
              label="Barcode / EAN (Optional)"
              value={formData.barcode}
              onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
            />
          </div>

          <Input
            label="Technical Specifications / Notes"
            placeholder="e.g. 1000V 1A DO-41 or Metal Enclosure 12V 5A Regulated"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          />

          <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={downloadProductTemplateCSV}
              className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Download Sample Product CSV
            </button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="md" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="md">
                {editingProduct ? 'Save Changes' : 'Create Item'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Product Movement & Lifecycle History Modal */}
      <Modal
        isOpen={!!viewingHistoryProduct}
        onClose={() => {
          setViewingHistoryProduct(null);
          setHistoryTypeFilter('all');
          setHistorySearch('');
        }}
        title={
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-display font-bold text-lg text-slate-900 dark:text-slate-100">
              {viewingHistoryProduct?.name}
            </span>
            {viewingHistoryProduct && (
              <Badge
                variant={
                  viewingHistoryProduct.item_type === 'raw_material'
                    ? 'info'
                    : viewingHistoryProduct.item_type === 'finished_good'
                    ? 'success'
                    : 'warning'
                }
                size="sm"
              >
                {viewingHistoryProduct.item_type === 'raw_material'
                  ? 'Raw Component'
                  : viewingHistoryProduct.item_type === 'finished_good'
                  ? 'Manufactured Good'
                  : 'Trading Item'}
              </Badge>
            )}
          </div>
        }
        description="Chronological ledger of inward purchases, assembly usage in manufacturing, customer sales, and stock balances."
        maxWidth="3xl"
      >
        {viewingHistoryProduct && (
          <div className="space-y-5">
            {/* Top Summary KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Current In-Stock
                </span>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className={`text-xl font-bold font-mono ${
                    Number(viewingHistoryProduct.current_stock) <= Number(viewingHistoryProduct.low_stock_threshold)
                      ? 'text-rose-500'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}>
                    {viewingHistoryProduct.current_stock}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">{viewingHistoryProduct.unit}</span>
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  Threshold: {viewingHistoryProduct.low_stock_threshold} {viewingHistoryProduct.unit}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Total Inward / Purchased
                </span>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    +{historyMetrics.purchasedQty}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">{viewingHistoryProduct.unit}</span>
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5 font-mono">
                  Last: {formatINR(viewingHistoryProduct.last_purchase_price ?? viewingHistoryProduct.purchase_price)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Total Consumed / Sold
                </span>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-xl font-bold font-mono text-rose-500">
                    -{historyMetrics.consumedQty + historyMetrics.soldQty}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">{viewingHistoryProduct.unit}</span>
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  {historyMetrics.consumedQty > 0 && `${historyMetrics.consumedQty} used in mfg`}
                  {historyMetrics.consumedQty > 0 && historyMetrics.soldQty > 0 && ' • '}
                  {historyMetrics.soldQty > 0 && `${historyMetrics.soldQty} sold`}
                  {historyMetrics.consumedQty === 0 && historyMetrics.soldQty === 0 && 'None consumed'}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Opening Stock
                </span>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-xl font-bold font-mono text-slate-700 dark:text-slate-300">
                    {viewingHistoryProduct.opening_stock}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">{viewingHistoryProduct.unit}</span>
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  Registered baseline
                </span>
              </div>
            </div>

            {/* Filter Tabs & Search / Export Bar */}
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setHistoryTypeFilter('all')}
                    className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                      historyTypeFilter === 'all'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                    }`}
                  >
                    All Activities ({historyCounts.all})
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryTypeFilter('purchase')}
                    className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                      historyTypeFilter === 'purchase'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                    }`}
                  >
                    Purchases ({historyCounts.purchases})
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryTypeFilter('manufacturing')}
                    className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                      historyTypeFilter === 'manufacturing'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                    }`}
                  >
                    Manufacturing ({historyCounts.manufacturing})
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryTypeFilter('sale')}
                    className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                      historyTypeFilter === 'sale'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                    }`}
                  >
                    Sales ({historyCounts.sales})
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryTypeFilter('adjustment')}
                    className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                      historyTypeFilter === 'adjustment'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                    }`}
                  >
                    Adjustments ({historyCounts.adjustments})
                  </button>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportHistoryCSV}
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                  className="text-xs"
                >
                  Export CSV
                </Button>
              </div>

              <div className="w-full sm:w-72">
                <Input
                  type="search"
                  placeholder="Search by Bill #, Invoice #, Supplier..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  leftIcon={<Search className="w-4 h-4" />}
                />
              </div>
            </div>

            {/* Chronological Movement Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-[380px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800/90 z-10">
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold uppercase tracking-wider">
                    <th className="p-3">Date</th>
                    <th className="p-3">Activity / Event</th>
                    <th className="p-3">Party & Reference</th>
                    <th className="p-3 text-right">In / Out Qty</th>
                    <th className="p-3 text-right">Rate</th>
                    <th className="p-3 text-right">Stock Balance After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        <History className="w-8 h-8 mx-auto mb-2 text-slate-300 opacity-60" />
                        <p className="font-semibold text-slate-600 dark:text-slate-300 text-sm">No transaction records found</p>
                        <p className="text-xs text-slate-400 mt-1">
                          {historySearch
                            ? `No records matching "${historySearch}"`
                            : 'Purchases, assembly consumption, and sales will appear here.'}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((item) => {
                      const isPositive = item.quantity > 0;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="p-3 whitespace-nowrap text-slate-500 font-medium">
                            {formatDate(item.date, 'long')}
                          </td>

                          <td className="p-3 whitespace-nowrap">
                            {item.type === 'purchase' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                                <ShoppingCart className="w-3 h-3" /> Supplier Purchase
                              </span>
                            )}
                            {item.type === 'manufacturing_consumption' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300">
                                <Cpu className="w-3 h-3" /> Assembly Consumption
                              </span>
                            )}
                            {item.type === 'manufacturing_production' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300">
                                <Cpu className="w-3 h-3" /> Assembly Output
                              </span>
                            )}
                            {item.type === 'sale' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300">
                                <FileText className="w-3 h-3" /> Customer Sale
                              </span>
                            )}
                            {(item.type === 'adjustment_in' || item.type === 'adjustment_out' || item.type === 'manual_update') && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                <Boxes className="w-3 h-3" /> Stock Adjustment
                              </span>
                            )}
                            {item.type === 'opening_stock' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                                <Package className="w-3 h-3" /> Opening Stock
                              </span>
                            )}
                            {(item.type === 'sales_return' || item.type === 'purchase_return') && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
                                Return
                              </span>
                            )}
                          </td>

                          <td className="p-3">
                            <div className="space-y-0.5">
                              {item.partyName && (
                                <p className="font-semibold text-slate-900 dark:text-slate-100">{item.partyName}</p>
                              )}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {item.referenceNumber && (
                                  <span className="font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded">
                                    {item.referenceNumber}
                                  </span>
                                )}
                                {item.notes && !item.partyName && (
                                  <span className="text-[11px] text-slate-600 dark:text-slate-400">{item.notes}</span>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="p-3 text-right whitespace-nowrap">
                            {isPositive ? (
                              <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-600 dark:text-emerald-400 text-xs">
                                <ArrowDownLeft className="w-3.5 h-3.5" /> +{item.quantity} {item.unit}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-mono font-bold text-rose-500 dark:text-rose-400 text-xs">
                                <ArrowUpRight className="w-3.5 h-3.5" /> {item.quantity} {item.unit}
                              </span>
                            )}
                          </td>

                          <td className="p-3 text-right font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {item.rate !== undefined && item.rate > 0 ? formatINR(item.rate) : '-'}
                          </td>

                          <td className="p-3 text-right whitespace-nowrap">
                            <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-xs">
                              {item.balanceAfter} {item.unit}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal Footer Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setViewingHistoryProduct(null);
                    navigate('/inventory');
                  }}
                  leftIcon={<Boxes className="w-3.5 h-3.5" />}
                  className="text-xs"
                >
                  Go to Stock Ledger
                </Button>
                {viewingHistoryProduct.item_type === 'finished_good' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setViewingHistoryProduct(null);
                      navigate('/manufacturing');
                    }}
                    leftIcon={<Play className="w-3.5 h-3.5 fill-indigo-600 text-indigo-600" />}
                    className="text-xs text-indigo-600 border-indigo-200"
                  >
                    Assemble in Manufacturing
                  </Button>
                )}
              </div>

              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => {
                  setViewingHistoryProduct(null);
                  setHistoryTypeFilter('all');
                  setHistorySearch('');
                }}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
