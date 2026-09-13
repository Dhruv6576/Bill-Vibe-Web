import React, { useState, useMemo } from 'react';
import {
  Cpu,
  Layers,
  Plus,
  Play,
  CheckCircle2,
  AlertTriangle,
  History,
  FileSpreadsheet,
  Trash2,
  Edit2,
  Boxes,
  ArrowRight,
  Calculator,
  Package,
  Wrench,
  Percent,
} from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { storageService } from '../../services/storageService';
import { useNotification } from '../../context/NotificationContext';
import { Product, BOM, BOMItem, ProductionRun, ProductionComponentConsumption } from '../../types';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import { StatCard } from '../../components/common/StatCard';
import { formatINR } from '../../utils/currency';

export const ManufacturingPage: React.FC = () => {
  const { activeBusinessId } = useBusiness();
  const { showToast } = useNotification();

  // Active Tab: 'production' (Build) | 'boms' (Recipes) | 'history' (Past Batches)
  const [activeTab, setActiveTab] = useState<'production' | 'boms' | 'history'>('production');

  // Core Data
  const [products, setProducts] = useState<Product[]>(() => storageService.getProducts(activeBusinessId));
  const [boms, setBoms] = useState<BOM[]>(() => storageService.getBOMs(activeBusinessId));
  const [runs, setRuns] = useState<ProductionRun[]>(() => storageService.getProductionRuns(activeBusinessId));

  // Reload handler
  const reloadData = () => {
    setProducts(storageService.getProducts(activeBusinessId));
    setBoms(storageService.getBOMs(activeBusinessId));
    setRuns(storageService.getProductionRuns(activeBusinessId));
  };

  // Segregated Product lists
  const rawComponents = useMemo(() => {
    return products.filter((p) => p.item_type === 'raw_material');
  }, [products]);

  const finishedGoods = useMemo(() => {
    return products.filter((p) => p.item_type === 'finished_good');
  }, [products]);

  // ==========================================
  // TAB 1: PRODUCTION RUN (ASSEMBLE) STATE
  // ==========================================
  const [selectedProductId, setSelectedProductId] = useState<string>(() => {
    return finishedGoods[0]?.id || '';
  });
  const [buildQuantity, setBuildQuantity] = useState<number>(10);
  const [batchNumber, setBatchNumber] = useState<string>(() => {
    const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, '');
    return `BATCH-${dateStr}-${Math.floor(100 + Math.random() * 900)}`;
  });
  const [productionNotes, setProductionNotes] = useState<string>('');
  const [isExecutingRun, setIsExecutingRun] = useState<boolean>(false);

  // Current selected product and its BOM
  const currentProduct = useMemo(() => {
    return products.find((p) => p.id === selectedProductId);
  }, [products, selectedProductId]);

  const currentBOM = useMemo(() => {
    if (!currentProduct) return undefined;
    return boms.find((b) => b.product_id === currentProduct.id || b.id === currentProduct.bom_id);
  }, [boms, currentProduct]);

  // Calculate required components & stock availability for the specified buildQuantity
  const componentAvailability = useMemo(() => {
    if (!currentBOM) return [];
    return currentBOM.items.map((item) => {
      const componentProd = products.find((p) => p.id === item.component_id);
      const requiredQty = item.quantity * Number(buildQuantity || 0);
      const inStock = componentProd?.current_stock ?? 0;
      const isShortage = inStock < requiredQty;
      const shortageQty = isShortage ? requiredQty - inStock : 0;
      const unitCost = Number(componentProd?.avg_cost_price || componentProd?.purchase_price || item.unit_cost || 0);
      const totalCost = unitCost * requiredQty;

      return {
        ...item,
        currentInStock: inStock,
        requiredQty,
        isShortage,
        shortageQty,
        liveUnitCost: unitCost,
        totalCost,
      };
    });
  }, [currentBOM, products, buildQuantity]);

  const hasAnyShortage = useMemo(() => {
    return componentAvailability.some((c) => c.isShortage);
  }, [componentAvailability]);

  const estimatedBatchMaterialCost = useMemo(() => {
    return componentAvailability.reduce((sum, c) => sum + c.totalCost, 0);
  }, [componentAvailability]);

  const estimatedBatchLaborCost = useMemo(() => {
    return (currentBOM?.labor_cost || 0) * Number(buildQuantity || 0);
  }, [currentBOM, buildQuantity]);

  const estimatedBatchOtherCost = useMemo(() => {
    return (currentBOM?.other_cost || 0) * Number(buildQuantity || 0);
  }, [currentBOM, buildQuantity]);

  const estimatedTotalBatchCost = useMemo(() => {
    return estimatedBatchMaterialCost + estimatedBatchLaborCost + estimatedBatchOtherCost;
  }, [estimatedBatchMaterialCost, estimatedBatchLaborCost, estimatedBatchOtherCost]);

  const estimatedUnitProductionCost = useMemo(() => {
    if (!buildQuantity || buildQuantity <= 0) return 0;
    return estimatedTotalBatchCost / buildQuantity;
  }, [estimatedTotalBatchCost, buildQuantity]);

  // Execute Assembly Run
  const handleExecuteProductionRun = () => {
    if (!currentProduct || !currentBOM) {
      showToast({ type: 'error', title: 'Error', message: 'Please select a finished product with an active BOM recipe.' });
      return;
    }
    if (buildQuantity <= 0) {
      showToast({ type: 'warning', title: 'Invalid Quantity', message: 'Enter a valid build quantity greater than 0.' });
      return;
    }
    if (hasAnyShortage) {
      showToast({
        type: 'error',
        title: 'Stock Shortage',
        message: 'Cannot assemble batch. One or more components have insufficient inventory stock.',
      });
      return;
    }

    setIsExecutingRun(true);

    const consumptionList: ProductionComponentConsumption[] = componentAvailability.map((c) => ({
      component_id: c.component_id,
      component_name: c.component_name,
      quantity_consumed: c.requiredQty,
      unit: c.unit,
      unit_cost: c.liveUnitCost,
      total_cost: c.totalCost,
    }));

    const result = storageService.recordProductionRun({
      id: crypto.randomUUID(),
      business_id: activeBusinessId,
      product_id: currentProduct.id,
      product_name: currentProduct.name,
      quantity_produced: Number(buildQuantity),
      unit_cost: Math.round(estimatedUnitProductionCost * 100) / 100,
      total_cost: Math.round(estimatedTotalBatchCost * 100) / 100,
      components_consumed: consumptionList,
      labor_cost: estimatedBatchLaborCost,
      other_cost: estimatedBatchOtherCost,
      production_date: new Date().toISOString().split('T')[0],
      batch_number: batchNumber.trim() || `BATCH-${Date.now()}`,
      notes: productionNotes.trim() || `Assembled from BOM recipe: ${currentBOM.product_name}`,
      created_at: new Date().toISOString(),
    });

    setIsExecutingRun(false);

    if (result.success) {
      showToast({
        type: 'success',
        title: 'Batch Assembled Successfully!',
        message: `Produced ${buildQuantity} units of ${currentProduct.name}. Consumed components deducted from inventory.`,
      });
      const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, '');
      setBatchNumber(`BATCH-${dateStr}-${Math.floor(100 + Math.random() * 900)}`);
      setProductionNotes('');
      reloadData();
    } else {
      showToast({
        type: 'error',
        title: 'Production Failed',
        message: result.error || 'Failed to record assembly run.',
      });
    }
  };

  // ==========================================
  // TAB 2: BOM MODAL (CREATE / EDIT FORMULA)
  // ==========================================
  const [isBOMModalOpen, setIsBOMModalOpen] = useState(false);
  const [editingBOM, setEditingBOM] = useState<BOM | null>(null);
  const [bomProductId, setBomProductId] = useState<string>('');
  const [bomItems, setBomItems] = useState<BOMItem[]>([]);
  const [bomLaborCost, setBomLaborCost] = useState<number>(0);
  const [bomOtherCost, setBomOtherCost] = useState<number>(0);
  const [bomNotes, setBomNotes] = useState<string>('');

  const handleOpenNewBOM = () => {
    setEditingBOM(null);
    const availableFinishedGood = finishedGoods[0]?.id || '';
    setBomProductId(availableFinishedGood);
    setBomItems([
      {
        component_id: rawComponents[0]?.id || '',
        component_name: rawComponents[0]?.name || '',
        quantity: 1,
        unit: rawComponents[0]?.unit || 'PCS',
        unit_cost: rawComponents[0]?.purchase_price || 0,
        total_cost: rawComponents[0]?.purchase_price || 0,
      },
    ]);
    setBomLaborCost(10);
    setBomOtherCost(5);
    setBomNotes('');
    setIsBOMModalOpen(true);
  };

  const handleOpenEditBOM = (bom: BOM) => {
    setEditingBOM(bom);
    setBomProductId(bom.product_id);
    setBomItems(bom.items);
    setBomLaborCost(bom.labor_cost);
    setBomOtherCost(bom.other_cost);
    setBomNotes(bom.notes || '');
    setIsBOMModalOpen(true);
  };

  const handleAddBOMItemRow = () => {
    const firstComp = rawComponents[0];
    setBomItems((prev) => [
      ...prev,
      {
        component_id: firstComp?.id || '',
        component_name: firstComp?.name || 'Select Component',
        quantity: 1,
        unit: firstComp?.unit || 'PCS',
        unit_cost: firstComp?.purchase_price || 0,
        total_cost: firstComp?.purchase_price || 0,
      },
    ]);
  };

  const handleUpdateBOMItemComponent = (index: number, componentId: string) => {
    const comp = rawComponents.find((c) => c.id === componentId);
    if (!comp) return;

    setBomItems((prev) => {
      const copy = [...prev];
      const rate = Number(comp.avg_cost_price || comp.purchase_price || 0);
      copy[index] = {
        ...copy[index],
        component_id: comp.id,
        component_name: comp.name,
        unit: comp.unit,
        unit_cost: rate,
        total_cost: rate * copy[index].quantity,
      };
      return copy;
    });
  };

  const handleUpdateBOMItemQty = (index: number, qty: number) => {
    setBomItems((prev) => {
      const copy = [...prev];
      const q = Math.max(0.001, Number(qty) || 0);
      copy[index] = {
        ...copy[index],
        quantity: q,
        total_cost: copy[index].unit_cost * q,
      };
      return copy;
    });
  };

  const handleUpdateBOMItemCost = (index: number, cost: number) => {
    setBomItems((prev) => {
      const copy = [...prev];
      const c = Math.max(0, Number(cost) || 0);
      copy[index] = {
        ...copy[index],
        unit_cost: c,
        total_cost: c * copy[index].quantity,
      };
      return copy;
    });
  };

  const handleRemoveBOMItem = (index: number) => {
    if (bomItems.length <= 1) {
      showToast({ type: 'warning', title: 'Component Required', message: 'A BOM must have at least 1 component.' });
      return;
    }
    setBomItems((prev) => prev.filter((_, i) => i !== index));
  };

  const bomMaterialCostTotal = useMemo(() => {
    return bomItems.reduce((sum, item) => sum + (item.total_cost || 0), 0);
  }, [bomItems]);

  const bomCalculatedUnitTotal = useMemo(() => {
    return bomMaterialCostTotal + Number(bomLaborCost || 0) + Number(bomOtherCost || 0);
  }, [bomMaterialCostTotal, bomLaborCost, bomOtherCost]);

  const handleSaveBOM = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bomProductId) {
      showToast({ type: 'error', title: 'Product Missing', message: 'Please select a finished product.' });
      return;
    }
    const targetProduct = finishedGoods.find((p) => p.id === bomProductId);
    if (!targetProduct) return;

    const saved = storageService.saveBOM({
      id: editingBOM?.id || crypto.randomUUID(),
      business_id: activeBusinessId,
      product_id: targetProduct.id,
      product_name: targetProduct.name,
      items: bomItems,
      labor_cost: Number(bomLaborCost || 0),
      other_cost: Number(bomOtherCost || 0),
      total_cost: Math.round(bomCalculatedUnitTotal * 100) / 100,
      notes: bomNotes.trim(),
      created_at: editingBOM?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    showToast({
      type: 'success',
      title: editingBOM ? 'BOM Updated' : 'BOM Created',
      message: `Recipe saved for ${saved.product_name}. Unit manufacturing cost set to ${formatINR(saved.total_cost)}.`,
    });

    setIsBOMModalOpen(false);
    reloadData();
  };

  const handleDeleteBOM = (id: string, name: string) => {
    if (window.confirm(`Are you sure you want to delete the BOM formula for "${name}"?`)) {
      storageService.deleteBOM(id);
      showToast({ type: 'info', title: 'BOM Deleted', message: `Formula for ${name} removed.` });
      reloadData();
    }
  };

  // Overview Metrics
  const totalManufacturedUnits = useMemo(() => {
    return runs.reduce((sum, r) => sum + Number(r.quantity_produced || 0), 0);
  }, [runs]);

  const totalFinishedGoodsStock = useMemo(() => {
    return finishedGoods.reduce((sum, p) => sum + Number(p.current_stock || 0), 0);
  }, [finishedGoods]);

  const totalRawComponentsTypes = useMemo(() => {
    return rawComponents.length;
  }, [rawComponents]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Header & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/20">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-display tracking-tight">
                Electronics Manufacturing & Assembly
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Assemble finished goods (SMPS, chargers) from raw components (diodes, resistors, PCBs) with live BOM formulas.
              </p>
            </div>
          </div>
        </div>

        {/* Top Actions */}
        <div className="flex items-center gap-3">
          <Button variant="outline" leftIcon={<Plus className="w-4 h-4" />} onClick={handleOpenNewBOM}>
            New BOM Recipe
          </Button>
          <Button
            variant="primary"
            leftIcon={<Play className="w-4 h-4 fill-white" />}
            onClick={() => setActiveTab('production')}
          >
            Start Production
          </Button>
        </div>
      </div>

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active BOM Recipes"
          value={boms.length}
          subValue={`${finishedGoods.length} Finished Good models`}
          icon={<FileSpreadsheet className="w-5 h-5" />}
          color="indigo"
        />
        <StatCard
          title="Finished Units in Stock"
          value={totalFinishedGoodsStock}
          subValue="Ready for wholesale & sale"
          icon={<Package className="w-5 h-5" />}
          color="emerald"
        />
        <StatCard
          title="Component Types"
          value={totalRawComponentsTypes}
          subValue="Diodes, Capacitors, PCBs, etc."
          icon={<Boxes className="w-5 h-5" />}
          color="sky"
        />
        <StatCard
          title="Total Units Produced"
          value={totalManufacturedUnits}
          subValue={`${runs.length} Assembly runs logged`}
          icon={<History className="w-5 h-5" />}
          color="purple"
        />
      </div>

      {/* Tabs Navigation */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 overflow-x-auto pb-px">
          <button
            onClick={() => setActiveTab('production')}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'production'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Play className="w-4 h-4" />
            <span>Assemble Batch (Production Run)</span>
          </button>

          <button
            onClick={() => setActiveTab('boms')}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'boms'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Bill of Materials (BOM Recipes) ({boms.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'history'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Production Run History ({runs.length})</span>
          </button>
        </div>
      </div>

      {/* ========================================== */}
      {/* TAB 1: PRODUCTION RUN (ASSEMBLE BATCH) */}
      {/* ========================================== */}
      {activeTab === 'production' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Setup & Real-Time Stock Availability Matrix */}
          <div className="lg:col-span-2 space-y-6">
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    1. Select Finished Product & Build Quantity
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pick a manufactured unit to run assembly. Consumed electronic components will be automatically deducted from inventory.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Finished Good / Product Model *
                  </label>
                  <Select
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    options={finishedGoods.map((p) => ({
                      value: p.id,
                      label: `${p.name} (Current Stock: ${p.current_stock} ${p.unit})`,
                    }))}
                  />
                  {!currentBOM && currentProduct && (
                    <p className="text-xs text-rose-500 mt-1.5 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> No BOM recipe linked to this product. Create one in BOM Recipes tab first.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Units to Assemble *
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={buildQuantity}
                    onChange={(e) => setBuildQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                    placeholder="e.g. 50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Batch / Serial Identifier
                  </label>
                  <Input
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    placeholder="e.g. BATCH-2026-03-A"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Batch Notes & Inspection
                  </label>
                  <Input
                    value={productionNotes}
                    onChange={(e) => setProductionNotes(e.target.value)}
                    placeholder="e.g. 100% burn-in test passed at 5A load"
                  />
                </div>
              </div>
            </div>

            {/* Component Requirements & Stock Availability Matrix */}
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    2. Component Consumption & Availability Matrix
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Exact raw materials needed for this batch of {buildQuantity} units compared to live warehouse inventory.
                  </p>
                </div>
                {hasAnyShortage ? (
                  <Badge variant="danger" size="md">
                    Shortage Detected
                  </Badge>
                ) : (
                  <Badge variant="success" size="md">
                    All Materials In Stock
                  </Badge>
                )}
              </div>

              {componentAvailability.length === 0 ? (
                <div className="text-center py-10 text-slate-400">
                  <Layers className="w-10 h-10 mx-auto mb-2 opacity-40" />
                  <p className="text-sm">No BOM recipe found for the selected finished good.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        <th className="py-3 px-3">Electronic Component</th>
                        <th className="py-3 px-3 text-center">Per Unit</th>
                        <th className="py-3 px-3 text-center">Batch Need</th>
                        <th className="py-3 px-3 text-center">In Stock</th>
                        <th className="py-3 px-3 text-right">Unit Cost</th>
                        <th className="py-3 px-3 text-right">Batch Total</th>
                        <th className="py-3 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {componentAvailability.map((c, idx) => (
                        <tr
                          key={idx}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                            c.isShortage ? 'bg-rose-50/50 dark:bg-rose-950/20' : ''
                          }`}
                        >
                          <td className="py-3 px-3">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {c.component_name}
                            </div>
                            <div className="text-xs text-slate-400">
                              Unit: {c.unit}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center font-mono">
                            {c.quantity} {c.unit}
                          </td>
                          <td className="py-3 px-3 text-center font-bold font-mono text-indigo-600 dark:text-indigo-400">
                            {c.requiredQty} {c.unit}
                          </td>
                          <td className="py-3 px-3 text-center font-mono">
                            <span className={c.isShortage ? 'text-rose-600 font-bold' : 'text-slate-700 dark:text-slate-300'}>
                              {c.currentInStock} {c.unit}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right text-xs text-slate-500 font-mono">
                            {formatINR(c.liveUnitCost)}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold font-mono text-slate-900 dark:text-slate-100">
                            {formatINR(c.totalCost)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {c.isShortage ? (
                              <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400">
                                Short by {c.shortageQty}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                                <CheckCircle2 className="w-3 h-3" /> Ready
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right Col: Cost Summary & One-Click Build Trigger */}
          <div className="space-y-6">
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Batch Cost & Margin Breakdown
                </h3>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Raw Components Cost:</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {formatINR(estimatedBatchMaterialCost)}
                  </span>
                </div>

                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Direct Labor & Assembly:</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {formatINR(estimatedBatchLaborCost)}
                  </span>
                </div>

                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Testing & Overhead:</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {formatINR(estimatedBatchOtherCost)}
                  </span>
                </div>

                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex justify-between font-bold text-base text-slate-900 dark:text-slate-100">
                  <span>Total Batch Cost:</span>
                  <span className="font-mono text-indigo-600 dark:text-indigo-400">
                    {formatINR(estimatedTotalBatchCost)}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Cost Per Unit:</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
                      {formatINR(estimatedUnitProductionCost)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Retail / Selling Price:</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                      {formatINR(currentProduct?.selling_price || 0)}
                    </span>
                  </div>
                  {currentProduct && currentProduct.selling_price > 0 && (
                    <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-700">
                      <span>Gross Profit Margin:</span>
                      <span className="font-bold text-indigo-600 dark:text-indigo-400">
                        {Math.round(
                          ((currentProduct.selling_price - estimatedUnitProductionCost) /
                            currentProduct.selling_price) *
                            100
                        )}
                        %
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Trigger */}
              <div className="space-y-3 pt-2">
                {hasAnyShortage && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-400 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <strong>Insufficient raw stock:</strong> Purchase missing electronic components from suppliers before assembling this batch.
                    </div>
                  </div>
                )}

                <Button
                  variant="primary"
                  className="w-full justify-center py-3 text-base shadow-md shadow-indigo-600/20"
                  leftIcon={<Play className="w-4 h-4 fill-white" />}
                  disabled={hasAnyShortage || !currentBOM || buildQuantity <= 0 || isExecutingRun}
                  onClick={handleExecuteProductionRun}
                >
                  {isExecutingRun
                    ? 'Processing Assembly...'
                    : `Assemble & Produce ${buildQuantity} Units`}
                </Button>

                <p className="text-xs text-center text-slate-400">
                  Deducts {componentAvailability.length} raw components from stock & increments {currentProduct?.name || 'product'} stock.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 2: BILL OF MATERIALS (BOM RECIPES) */}
      {/* ========================================== */}
      {activeTab === 'boms' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Formulas define the exact bill of electronic components required to assemble 1 finished unit.
            </p>
            <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={handleOpenNewBOM}>
              Create New BOM Formula
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {boms.map((bom) => {
              const product = products.find((p) => p.id === bom.product_id);
              const margin =
                product && product.selling_price > 0
                  ? Math.round(((product.selling_price - bom.total_cost) / product.selling_price) * 100)
                  : 0;

              return (
                <div
                  key={bom.id}
                  className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between hover:shadow-card transition-all"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 uppercase tracking-wider">
                          Assembly Formula
                        </span>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                          {bom.product_name}
                        </h3>
                        {bom.notes && (
                          <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{bom.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleOpenEditBOM(bom)}
                          className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Edit Recipe"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteBOM(bom.id, bom.product_name)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                          title="Delete Formula"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Line Items Snapshot */}
                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 space-y-2 border border-slate-100 dark:border-slate-800">
                      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex justify-between">
                        <span>Components List ({bom.items.length})</span>
                        <span>Total: {formatINR(bom.items.reduce((s, i) => s + i.total_cost, 0))}</span>
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                        {bom.items.map((item, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between text-xs py-1 border-b border-slate-200/50 dark:border-slate-700/50 last:border-0"
                          >
                            <span className="text-slate-700 dark:text-slate-300 font-medium">
                              {item.quantity}x {item.component_name}
                            </span>
                            <span className="font-mono text-slate-500">
                              {formatINR(item.total_cost)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Cost Breakdown */}
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40">
                        <span className="text-slate-400 block text-[10px] uppercase">Labor</span>
                        <span className="font-bold font-mono text-slate-700 dark:text-slate-300">
                          {formatINR(bom.labor_cost)}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40">
                        <span className="text-slate-400 block text-[10px] uppercase">Overhead</span>
                        <span className="font-bold font-mono text-slate-700 dark:text-slate-300">
                          {formatINR(bom.other_cost)}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400">
                        <span className="block text-[10px] uppercase font-semibold">Unit Cost</span>
                        <span className="font-bold font-mono">
                          {formatINR(bom.total_cost)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Footer Stats */}
                  <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <span className="text-xs text-slate-400">Selling Price: </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100 font-mono">
                        {formatINR(product?.selling_price || 0)}
                      </span>
                      <span className="ml-2 text-xs font-bold text-emerald-600">
                        ({margin}% Margin)
                      </span>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Play className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setSelectedProductId(bom.product_id);
                        setActiveTab('production');
                      }}
                    >
                      Build Batch
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 3: PRODUCTION HISTORY */}
      {/* ========================================== */}
      {activeTab === 'history' && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Production Runs & Assembly Log
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Complete audit trail of all finished electronic hardware assembled with component consumption.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-3">Date & Batch</th>
                  <th className="py-3 px-3">Product Manufactured</th>
                  <th className="py-3 px-3 text-center">Quantity</th>
                  <th className="py-3 px-3 text-right">Unit Cost</th>
                  <th className="py-3 px-3 text-right">Total Batch Cost</th>
                  <th className="py-3 px-3">Components Consumed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {runs.map((run) => (
                  <tr key={run.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900 dark:text-slate-100 font-mono">
                        {run.batch_number || 'BATCH-AUTO'}
                      </div>
                      <div className="text-xs text-slate-400">
                        {new Date(run.production_date || run.created_at).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {run.product_name}
                      </div>
                      {run.notes && <div className="text-xs text-slate-400">{run.notes}</div>}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 font-mono">
                        +{run.quantity_produced} Units
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-400">
                      {formatINR(run.unit_cost)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold font-mono text-slate-900 dark:text-slate-100">
                      {formatINR(run.total_cost)}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {run.components_consumed.map((comp, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                          >
                            {comp.quantity_consumed}x {comp.component_name.slice(0, 16)}...
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* MODAL: CREATE / EDIT BOM FORMULA */}
      {/* ========================================== */}
      <Modal
        isOpen={isBOMModalOpen}
        onClose={() => setIsBOMModalOpen(false)}
        title={editingBOM ? `Edit BOM: ${editingBOM.product_name}` : 'Create New Bill of Materials (BOM)'}
        maxWidth="lg"
      >
        <form onSubmit={handleSaveBOM} className="space-y-5">
          {/* Target Product Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Manufactured Finished Good *
            </label>
            <Select
              value={bomProductId}
              onChange={(e) => setBomProductId(e.target.value)}
              options={finishedGoods.map((p) => ({
                value: p.id,
                label: `${p.name} (Selling Price: ${formatINR(p.selling_price)})`,
              }))}
            />
          </div>

          {/* Component Line Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Required Electronic Components (per 1 unit) *
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={handleAddBOMItemRow}
              >
                Add Component
              </Button>
            </div>

            {/* Column Labels */}
            <div className="grid grid-cols-12 gap-2 px-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              <div className="col-span-5">Electronic Component</div>
              <div className="col-span-2 text-center">Qty / Unit</div>
              <div className="col-span-2 text-center">Cost (₹)</div>
              <div className="col-span-2 text-right">Subtotal</div>
              <div className="col-span-1"></div>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {bomItems.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 items-center border border-slate-100 dark:border-slate-800"
                >
                  <div className="col-span-5">
                    <Select
                      value={item.component_id}
                      onChange={(e) => handleUpdateBOMItemComponent(idx, e.target.value)}
                      options={rawComponents.map((c) => ({
                        value: c.id,
                        label: `${c.name} (${c.unit}) • In Stock: ${c.current_stock ?? 0} ${c.unit}`,
                      }))}
                    />
                  </div>

                  <div className="col-span-2">
                    <Input
                      type="number"
                      step="any"
                      min={0.001}
                      value={item.quantity}
                      onChange={(e) => handleUpdateBOMItemQty(idx, parseFloat(e.target.value) || 0)}
                      placeholder="Qty"
                    />
                  </div>

                  <div className="col-span-2">
                    <Input
                      type="number"
                      step="any"
                      min={0}
                      value={item.unit_cost}
                      onChange={(e) => handleUpdateBOMItemCost(idx, parseFloat(e.target.value) || 0)}
                      placeholder="Cost"
                    />
                  </div>

                  <div className="col-span-2 text-right font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                    {formatINR(item.total_cost || 0)}
                  </div>

                  <div className="col-span-1 text-center">
                    <button
                      type="button"
                      onClick={() => handleRemoveBOMItem(idx)}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Labor, Overhead and Total Unit Cost Calculation */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Labor Cost (₹)
              </label>
              <Input
                type="number"
                step="any"
                min={0}
                value={bomLaborCost}
                onChange={(e) => setBomLaborCost(parseFloat(e.target.value) || 0)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Overhead / Testing (₹)
              </label>
              <Input
                type="number"
                step="any"
                min={0}
                value={bomOtherCost}
                onChange={(e) => setBomOtherCost(parseFloat(e.target.value) || 0)}
              />
            </div>

            <div className="text-right flex flex-col justify-center">
              <span className="text-xs font-semibold text-slate-500 uppercase">
                Total Assembly Cost
              </span>
              <span className="text-xl font-extrabold font-mono text-indigo-600 dark:text-indigo-400">
                {formatINR(bomCalculatedUnitTotal)}
              </span>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Recipe Notes / Quality Specifications
            </label>
            <Input
              value={bomNotes}
              onChange={(e) => setBomNotes(e.target.value)}
              placeholder="e.g. Requires potting and 4-hour burn in test"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setIsBOMModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Formula
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
