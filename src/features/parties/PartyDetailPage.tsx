import React, { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Building2,
  Phone,
  Mail,
  MapPin,
  FileText,
  CreditCard,
  Plus,
  ArrowLeft,
  Calendar,
  IndianRupee,
  CheckCircle2,
  Clock,
  Download,
  Printer,
  ArrowRightLeft,
  ShoppingCart,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowUpDown,
  Filter,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { storageService } from '../../services/storageService';
import { useBusiness } from '../../context/BusinessContext';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { formatINR, formatDate, formatPartyBalanceLabel } from '../../utils/currency';
import { Payment, PaymentMethod, PaymentType } from '../../types';
import { useNotification } from '../../context/NotificationContext';
import { exportToCSV } from '../../utils/csvHelper';

interface LedgerEntry {
  id: string;
  date: string;
  rawDate: string;
  type: 'opening_balance' | 'invoice' | 'purchase' | 'payment_in' | 'payment_out' | 'transfer_out' | 'transfer_in';
  typeLabel: string;
  refNumber: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  linkUrl?: string;
}

export const PartyDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeBusinessId, activeBusiness } = useBusiness();
  const { showToast } = useNotification();

  const [party, setParty] = useState(() => (id ? storageService.getPartyById(id) : undefined));
  const [activeTab, setActiveTab] = useState<'ledger' | 'invoices' | 'purchases' | 'payments' | 'quotations'>('ledger');
  const [sortAsc, setSortAsc] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  // Payment Form State
  const [paymentMode, setPaymentMode] = useState<PaymentType>('party_to_business');
  const [toPartyId, setToPartyId] = useState('');
  const [payAmount, setPayAmount] = useState<number>(Math.abs(party?.current_balance || 0));
  const [payMethod, setPayMethod] = useState<PaymentMethod>('upi');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  if (!party) {
    return (
      <div className="text-center py-16 space-y-4">
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200">Party not found</h2>
        <Button size="sm" onClick={() => navigate('/parties')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
          Back to Parties
        </Button>
      </div>
    );
  }

  // Related Entities
  const allInvoices = storageService.getInvoices(activeBusinessId).filter((i) => i.party_id === party.id);
  const allPurchases = storageService.getPurchases(activeBusinessId).filter((p) => p.supplier_id === party.id);
  const allPayments = storageService.getPayments(activeBusinessId).filter(
    (p) => p.party_id === party.id || p.from_party_id === party.id || p.to_party_id === party.id
  );
  const allQuotations = storageService.getQuotations(activeBusinessId).filter((q) => q.party_id === party.id);
  const otherParties = storageService.getParties(activeBusinessId).filter((p) => p.id !== party.id);

  // Financial KPIs
  const totalBilled = allInvoices.reduce((sum, i) => sum + (i.grand_total || 0), 0);
  const totalPurchased = allPurchases.reduce((sum, p) => sum + (p.grand_total || 0), 0);

  const isPartyTransfer = (p: Payment) =>
    p.payment_type === 'party_to_party' ||
    Boolean(p.to_party_id) ||
    Boolean(p.from_party_name && p.to_party_name);

  const directPayments = allPayments.filter((p) => !isPartyTransfer(p));
  const totalDirectPaid = directPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

  const partyTransfers = allPayments.filter((p) => isPartyTransfer(p));
  const totalPartyTransfers = partyTransfers.reduce((sum, p) => sum + (p.amount || 0), 0);

  // Compile Unified Chronological Ledger
  const { ledgerEntries, displayedLedger } = useMemo(() => {
    const rawEntries: Omit<LedgerEntry, 'runningBalance'>[] = [];

    // 1. Opening Balance
    if (party.opening_balance && party.opening_balance > 0) {
      const isReceive = party.opening_balance_type === 'receive';
      rawEntries.push({
        id: 'opening-balance',
        date: party.created_at ? party.created_at.split('T')[0] : '2026-01-01',
        rawDate: party.created_at || '2026-01-01T00:00:00Z',
        type: 'opening_balance',
        typeLabel: 'Opening Balance',
        refNumber: 'OPENING',
        description: isReceive
          ? 'Opening Balance (Receivable from Party)'
          : 'Opening Balance (Payable to Party)',
        debit: isReceive ? party.opening_balance : 0,
        credit: isReceive ? 0 : party.opening_balance,
      });
    }

    // 2. Invoices (Sales to Party -> Increases Receivable = Debit)
    allInvoices.forEach((inv) => {
      rawEntries.push({
        id: inv.id,
        date: inv.invoice_date,
        rawDate: inv.created_at || inv.invoice_date,
        type: 'invoice',
        typeLabel: 'Sales Invoice',
        refNumber: inv.invoice_number,
        description: `Invoice generated (${inv.items?.length || 0} items) • Status: ${(inv.status || 'sent').toUpperCase()}`,
        debit: inv.grand_total,
        credit: 0,
        linkUrl: `/invoices/${inv.id}`,
      });
    });

    // 3. Purchases (Bills from Party / Supplier -> Increases Payable = Credit)
    allPurchases.forEach((pur) => {
      rawEntries.push({
        id: pur.id,
        date: pur.bill_date,
        rawDate: pur.created_at || pur.bill_date,
        type: 'purchase',
        typeLabel: 'Purchase Bill',
        refNumber: pur.bill_number,
        description: `Procurement Bill (${pur.items?.length || 0} items) • Status: ${(pur.status || 'received').toUpperCase()}`,
        debit: 0,
        credit: pur.grand_total,
        linkUrl: `/purchases`,
      });
    });

    // 4. Payments & Cross-Party Transfers
    allPayments.forEach((p) => {
      if (isPartyTransfer(p)) {
        const isFromThisParty = p.from_party_id === party.id || (!p.from_party_id && p.party_id === party.id);
        if (isFromThisParty) {
          rawEntries.push({
            id: p.id,
            date: p.payment_date,
            rawDate: p.created_at || p.payment_date,
            type: 'transfer_out',
            typeLabel: 'Party Transfer Out',
            refNumber: p.payment_number || p.reference_number || 'TRF-OUT',
            description: `Transferred to ${p.to_party_name || 'Party 2'} via ${(p.payment_method || 'cash').toUpperCase()}${
              p.notes ? ` • ${p.notes}` : ''
            }`,
            debit: 0,
            credit: p.amount,
            linkUrl: '/payments',
          });
        } else {
          rawEntries.push({
            id: p.id,
            date: p.payment_date,
            rawDate: p.created_at || p.payment_date,
            type: 'transfer_in',
            typeLabel: 'Party Transfer In',
            refNumber: p.payment_number || p.reference_number || 'TRF-IN',
            description: `Received from ${p.from_party_name || 'Party 1'} via ${(p.payment_method || 'cash').toUpperCase()}${
              p.notes ? ` • ${p.notes}` : ''
            }`,
            debit: 0,
            credit: p.amount,
            linkUrl: '/payments',
          });
        }
      } else {
        // Standard Direct Payment
        const isSupplier = (party.type || (party as any).party_type) === 'supplier';
        rawEntries.push({
          id: p.id,
          date: p.payment_date,
          rawDate: p.created_at || p.payment_date,
          type: isSupplier ? 'payment_out' : 'payment_in',
          typeLabel: isSupplier ? 'Payment Made' : 'Payment Received',
          refNumber: p.payment_number || p.reference_number || 'REC',
          description: `${isSupplier ? 'Paid to supplier' : 'Payment received'} via ${(p.payment_method || 'cash').toUpperCase()}${
            p.reference_number ? ` (Ref: ${p.reference_number})` : ''
          }${p.notes ? ` • ${p.notes}` : ''}`,
          debit: isSupplier ? p.amount : 0,
          credit: isSupplier ? 0 : p.amount,
          linkUrl: '/payments',
        });
      }
    });

    // Chronological Sort Ascending by Date
    rawEntries.sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return a.rawDate.localeCompare(b.rawDate);
    });

    // Compute Running Balance
    let balance = 0;
    const computed: LedgerEntry[] = rawEntries.map((item) => {
      balance += item.debit - item.credit;
      return {
        ...item,
        runningBalance: balance,
      };
    });

    // User display sort
    const displayList = sortAsc ? [...computed] : [...computed].reverse();

    return { ledgerEntries: computed, displayedLedger: displayList };
  }, [party, allInvoices, allPurchases, allPayments, sortAsc]);

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (payAmount <= 0) return;

    if (paymentMode === 'party_to_party') {
      if (!toPartyId) {
        showToast({ type: 'warning', title: 'Select Recipient Party', message: 'Please select Party 2 for the cross transfer.' });
        return;
      }
      const targetParty = storageService.getPartyById(toPartyId);

      storageService.recordPayment({
        id: crypto.randomUUID(),
        business_id: activeBusinessId,
        payment_type: 'party_to_party',
        party_id: party.id,
        party_name: `${party.name} ➔ ${targetParty?.name || 'Party 2'}`,
        from_party_id: party.id,
        from_party_name: party.name,
        to_party_id: toPartyId,
        to_party_name: targetParty?.name || 'Party 2',
        amount: payAmount,
        payment_method: payMethod,
        reference_number: payRef.trim(),
        notes: payNotes.trim() || `Cross-party transfer from ${party.name} to ${targetParty?.name || 'Party 2'}`,
        payment_date: new Date().toISOString().split('T')[0],
        created_at: new Date().toISOString(),
      });

      showToast({
        type: 'success',
        title: 'Party Transfer Recorded',
        message: `₹ ${payAmount.toLocaleString('en-IN')} transferred from ${party.name} to ${targetParty?.name}`,
      });
    } else {
      // Direct payment
      storageService.recordPayment({
        id: crypto.randomUUID(),
        business_id: activeBusinessId,
        payment_type: 'party_to_business',
        party_id: party.id,
        party_name: party.name,
        amount: payAmount,
        payment_method: payMethod,
        reference_number: payRef.trim(),
        notes: payNotes.trim(),
        payment_date: new Date().toISOString().split('T')[0],
        created_at: new Date().toISOString(),
      });

      showToast({
        type: 'success',
        title: 'Payment Recorded',
        message: `₹ ${payAmount.toLocaleString('en-IN')} recorded for ${party.name}`,
      });
    }

    setIsPaymentModalOpen(false);
    setParty(storageService.getPartyById(party.id));
    setPayRef('');
    setPayNotes('');
  };

  const handleExportCSV = () => {
    if (ledgerEntries.length === 0) {
      showToast({ type: 'info', title: 'No Transactions', message: 'There are no transactions in this party ledger to export.' });
      return;
    }

    const csvData = ledgerEntries.map((row) => ({
      'Date': row.date,
      'Type': row.typeLabel,
      'Reference No': row.refNumber,
      'Description': row.description,
      'Debit (Charges / Sales ₹)': row.debit > 0 ? row.debit : '',
      'Credit (Payments / Purchases ₹)': row.credit > 0 ? row.credit : '',
      'Running Balance (₹)': `${Math.abs(row.runningBalance)} ${row.runningBalance > 0 ? 'Dr (Receivable)' : row.runningBalance < 0 ? 'Cr (Payable)' : 'Nil'}`,
    }));

    const sanitizedName = party.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    exportToCSV(`Party_Statement_${sanitizedName}_${new Date().toISOString().split('T')[0]}`, csvData);

    showToast({
      type: 'success',
      title: 'Statement Exported',
      message: `Account statement for ${party.name} exported as CSV.`,
    });
  };

  const handlePrintStatement = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Top Navigation & Action Toolbar (Hidden in Print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/parties')}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
          className="text-slate-600 dark:text-slate-300 w-fit"
        >
          All Parties
        </Button>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            leftIcon={<Download className="w-4 h-4 text-slate-500" />}
          >
            Export Statement (CSV)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handlePrintStatement}
            leftIcon={<Printer className="w-4 h-4 text-slate-500" />}
          >
            Print Statement
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setPayAmount(Math.abs(party.current_balance || 0));
              setIsPaymentModalOpen(true);
            }}
            leftIcon={<CreditCard className="w-4 h-4 text-indigo-600" />}
          >
            Record Payment / Transfer
          </Button>

          <Button
            size="sm"
            onClick={() => navigate(`/invoices/new?partyId=${party.id}`)}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Create Invoice
          </Button>
        </div>
      </div>

      {/* Screen View: Party Profile Header Card (Hidden in Print) */}
      <div className="no-print p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-slate-100">
                {party.name}
              </h1>
              <Badge variant="purple" size="sm">
                {(party.type || (party as any).party_type || 'customer').toUpperCase()}
              </Badge>
              {party.is_active ? (
                <Badge variant="success" size="sm" dot>Active</Badge>
              ) : (
                <Badge variant="neutral" size="sm">Inactive</Badge>
              )}
            </div>
            {party.business_name && (
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-slate-400" />
                {party.business_name}
              </p>
            )}
          </div>

          {/* Current Outstanding Due Highlight Box */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 sm:text-right">
            <div className="flex items-center sm:justify-end gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <span>Current Outstanding Due</span>
              {party.current_balance > 0 ? (
                <Badge variant="danger" size="sm">To Collect (Dr)</Badge>
              ) : party.current_balance < 0 ? (
                <Badge variant="success" size="sm">To Pay (Cr)</Badge>
              ) : (
                <Badge variant="neutral" size="sm">Settled</Badge>
              )}
            </div>
            <span
              className={`text-2xl font-extrabold font-mono block mt-1 ${
                party.current_balance > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : party.current_balance < 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              {formatINR(Math.abs(party.current_balance))}
            </span>
          </div>
        </div>

        {/* Contact & GST Meta Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-400">
          <div className="space-y-1.5">
            <span className="font-semibold text-slate-900 dark:text-slate-200 block uppercase text-xs tracking-wider">
              Contact Details
            </span>
            <p className="flex items-center gap-1.5">
              <Phone className="w-4 h-4 text-slate-400" /> {party.phone || 'No phone'}
            </p>
            <p className="flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-slate-400" /> {party.email || 'No email'}
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="font-semibold text-slate-900 dark:text-slate-200 block uppercase text-xs tracking-wider">
              Tax & Location
            </span>
            <p>
              <span className="text-slate-400">GSTIN:</span>{' '}
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {party.gstin || 'Unregistered'}
              </span>
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-slate-400" />{' '}
              {[party.address, party.city, party.state].filter(Boolean).join(', ') || 'No address specified'}
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="font-semibold text-slate-900 dark:text-slate-200 block uppercase text-xs tracking-wider">
              Credit & Limits
            </span>
            <p>
              <span className="text-slate-400">Credit Limit:</span>{' '}
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {party.credit_limit > 0 ? formatINR(party.credit_limit) : 'No limit'}
              </span>
            </p>
            <p>
              <span className="text-slate-400">Opening Balance:</span>{' '}
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {formatINR(party.opening_balance || 0)} ({party.opening_balance_type === 'receive' ? 'Dr' : 'Cr'})
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Screen View: 4-Column Financial KPI Metric Strip (Hidden in Print) */}
      <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Billed */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">Total Invoiced</span>
            <p className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 truncate">{formatINR(totalBilled)}</p>
            <span className="text-xs text-slate-500 mt-0.5 block">{allInvoices.length} sales invoices</span>
          </div>
        </div>

        {/* Total Purchased */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">Total Purchased</span>
            <p className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 truncate">{formatINR(totalPurchased)}</p>
            <span className="text-xs text-slate-500 mt-0.5 block">{allPurchases.length} purchase bills</span>
          </div>
        </div>

        {/* Direct Payments Received / Paid */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <IndianRupee className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">Direct Payments</span>
            <p className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 truncate">{formatINR(totalDirectPaid)}</p>
            <span className="text-xs text-slate-500 mt-0.5 block">{directPayments.length} receipts/payments</span>
          </div>
        </div>

        {/* Party Transfers */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
            <ArrowRightLeft className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">Party Transfers</span>
            <p className="text-lg font-bold font-mono text-purple-600 dark:text-purple-400 truncate">{formatINR(totalPartyTransfers)}</p>
            <span className="text-xs text-slate-500 mt-0.5 block">{partyTransfers.length} settlements</span>
          </div>
        </div>
      </div>

      {/* Screen View: Tabs for Transaction History (Hidden in Print) */}
      <div className="no-print space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('ledger')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors flex items-center gap-1.5 ${
                activeTab === 'ledger'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              All Transactions / Ledger ({ledgerEntries.length})
            </button>
            <button
              onClick={() => setActiveTab('invoices')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                activeTab === 'invoices'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Invoices ({allInvoices.length})
            </button>
            <button
              onClick={() => setActiveTab('purchases')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                activeTab === 'purchases'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Purchases ({allPurchases.length})
            </button>
            <button
              onClick={() => setActiveTab('payments')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                activeTab === 'payments'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Payments & Transfers ({allPayments.length})
            </button>
            <button
              onClick={() => setActiveTab('quotations')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                activeTab === 'quotations'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Quotations ({allQuotations.length})
            </button>
          </div>

          {/* Sort order toggle when in ledger view */}
          {activeTab === 'ledger' && (
            <button
              onClick={() => setSortAsc(!sortAsc)}
              className="text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100 flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 shadow-xs"
              title="Toggle Chronological Sorting"
            >
              <ArrowUpDown className="w-4 h-4 text-slate-400" />
              <span>{sortAsc ? 'Oldest First' : 'Newest First'}</span>
            </button>
          )}
        </div>

        {/* Tab 1: Comprehensive Ledger Table */}
        {activeTab === 'ledger' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs w-full max-w-full">
            {displayedLedger.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-400 space-y-2">
                <FileText className="w-8 h-8 mx-auto text-slate-300" />
                <p className="font-medium text-slate-600 dark:text-slate-300">No transactions recorded for this party yet.</p>
                <p className="text-xs text-slate-400">Create an invoice or record a payment to build the ledger.</p>
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[760px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold uppercase text-xs tracking-wider">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Ref #</th>
                      <th className="py-3 px-4">Description / Notes</th>
                      <th className="py-3 px-4 text-right">Debit (Charges ₹)</th>
                      <th className="py-3 px-4 text-right">Credit (Receipts ₹)</th>
                      <th className="py-3 px-4 text-right">Running Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {displayedLedger.map((row) => {
                      const getBadgeVariant = () => {
                        switch (row.type) {
                          case 'invoice':
                            return 'default';
                          case 'purchase':
                            return 'warning';
                          case 'payment_in':
                            return 'success';
                          case 'payment_out':
                            return 'purple';
                          case 'transfer_out':
                            return 'warning';
                          case 'transfer_in':
                            return 'purple';
                          default:
                            return 'neutral';
                        }
                      };

                      return (
                        <tr
                          key={row.id + row.type}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatDate(row.date)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <Badge variant={getBadgeVariant()} size="sm">
                              {row.typeLabel}
                            </Badge>
                          </td>
                          <td className="py-3.5 px-4 font-semibold font-mono text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {row.linkUrl ? (
                              <button
                                onClick={() => navigate(row.linkUrl!)}
                                className="text-indigo-600 hover:text-indigo-700 hover:underline flex items-center gap-1"
                              >
                                {row.refNumber}
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            ) : (
                              row.refNumber
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                            {row.description}
                          </td>
                          <td className="py-3.5 px-4 font-mono font-semibold text-rose-600 dark:text-rose-400 text-right whitespace-nowrap">
                            {row.debit > 0 ? formatINR(row.debit) : '-'}
                          </td>
                          <td className="py-3.5 px-4 font-mono font-semibold text-emerald-600 dark:text-emerald-400 text-right whitespace-nowrap">
                            {row.credit > 0 ? formatINR(row.credit) : '-'}
                          </td>
                          <td className="py-3.5 px-4 font-mono font-bold text-right whitespace-nowrap">
                            <span
                              className={
                                row.runningBalance > 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : row.runningBalance < 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-500'
                              }
                            >
                              {formatINR(Math.abs(row.runningBalance))}{' '}
                              <span className="text-xs font-semibold uppercase">
                                {row.runningBalance > 0 ? 'Dr' : row.runningBalance < 0 ? 'Cr' : ''}
                              </span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Invoices Tab */}
        {activeTab === 'invoices' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs w-full max-w-full">
            {allInvoices.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No invoices generated for this party yet.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[550px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold uppercase text-xs tracking-wider">
                      <th className="py-3 px-4">Invoice #</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Balance</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {allInvoices.map((inv) => (
                      <tr
                        key={inv.id}
                        onClick={() => navigate(`/invoices/${inv.id}`)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                          {inv.invoice_number}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">{formatDate(inv.invoice_date)}</td>
                        <td className="py-3.5 px-4 text-slate-500">{formatDate(inv.due_date)}</td>
                        <td className="py-3.5 px-4 font-semibold font-mono">{formatINR(inv.grand_total)}</td>
                        <td className="py-3.5 px-4 font-mono text-rose-500">{formatINR(inv.balance_due)}</td>
                        <td className="py-3.5 px-4 text-right">
                          <Badge
                            variant={inv.status === 'paid' ? 'success' : inv.status === 'partially_paid' ? 'warning' : 'info'}
                            size="sm"
                          >
                            {inv.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Purchases Tab */}
        {activeTab === 'purchases' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs w-full max-w-full">
            {allPurchases.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No purchase bills recorded from this supplier yet.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[550px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold uppercase text-xs tracking-wider">
                      <th className="py-3 px-4">Bill #</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Total Amount</th>
                      <th className="py-3 px-4">Paid</th>
                      <th className="py-3 px-4">Balance Due</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {allPurchases.map((pur) => (
                      <tr
                        key={pur.id}
                        onClick={() => navigate('/purchases')}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                          {pur.bill_number}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">{formatDate(pur.bill_date)}</td>
                        <td className="py-3.5 px-4 font-semibold font-mono">{formatINR(pur.grand_total)}</td>
                        <td className="py-3.5 px-4 font-mono text-emerald-600">{formatINR(pur.amount_paid)}</td>
                        <td className="py-3.5 px-4 font-mono text-rose-500">{formatINR(pur.balance_due)}</td>
                        <td className="py-3.5 px-4 text-right">
                          <Badge
                            variant={pur.status === 'paid' ? 'success' : pur.status === 'partially_paid' ? 'warning' : 'info'}
                            size="sm"
                          >
                            {pur.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Payments & Transfers Tab */}
        {activeTab === 'payments' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs w-full max-w-full">
            {allPayments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No payment receipts or cross-party transfers recorded yet.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[550px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold uppercase text-xs tracking-wider">
                      <th className="py-3 px-4">Receipt #</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Mode / Type</th>
                      <th className="py-3 px-4">Method / Reference</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {allPayments.map((p) => {
                      const isTransfer = isPartyTransfer(p);
                      return (
                        <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                            {p.payment_number || 'REC-0001'}
                          </td>
                          <td className="py-3.5 px-4 text-slate-500">{formatDate(p.payment_date)}</td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {isTransfer ? (
                              <Badge variant="purple" size="sm">
                                Party ➔ Party ({p.from_party_name || party.name} ➔ {p.to_party_name || 'Party 2'})
                              </Badge>
                            ) : (
                              <Badge variant="default" size="sm">
                                Direct Payment
                              </Badge>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                            <span className="uppercase font-mono font-medium text-indigo-600 mr-1.5">
                              {p.payment_method}
                            </span>
                            {p.reference_number && `• Ref: ${p.reference_number}`}
                          </td>
                          <td className="py-3.5 px-4 font-semibold font-mono text-emerald-600 dark:text-emerald-400 text-right">
                            {formatINR(p.amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 5: Quotations Tab */}
        {activeTab === 'quotations' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs w-full max-w-full">
            {allQuotations.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No quotations created for this party yet.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[550px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold uppercase text-xs tracking-wider">
                      <th className="py-3 px-4">Quotation #</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Expiry Date</th>
                      <th className="py-3 px-4">Total Amount</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {allQuotations.map((q) => (
                      <tr
                        key={q.id}
                        onClick={() => navigate(`/quotations/${q.id}`)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                          {q.quotation_number}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">{formatDate(q.quotation_date)}</td>
                        <td className="py-3.5 px-4 text-slate-500">{formatDate(q.expiry_date)}</td>
                        <td className="py-3.5 px-4 font-semibold font-mono">{formatINR(q.grand_total)}</td>
                        <td className="py-3.5 px-4 text-right">
                          <Badge variant="info" size="sm">
                            {q.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* PRINT-ONLY OFFICIAL STATEMENT SHEET (Rendered only when window.print() is called) */}
      <div className="hidden print:block font-sans text-slate-900 bg-white p-4 space-y-6">
        {/* Business Header */}
        <div className="border-b-2 border-slate-800 pb-4 flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold uppercase tracking-tight text-slate-900">
              {activeBusiness?.name || 'BILLVIBE ENTERPRISE'}
            </h1>
            <p className="text-xs text-slate-600 mt-1">{activeBusiness?.tagline}</p>
            <p className="text-xs text-slate-600">
              {[activeBusiness?.address_line1, activeBusiness?.city, activeBusiness?.state, activeBusiness?.pincode]
                .filter(Boolean)
                .join(', ')}
            </p>
            <p className="text-xs text-slate-600">
              GSTIN: <span className="font-mono font-semibold">{activeBusiness?.gstin || 'N/A'}</span> • Phone:{' '}
              {activeBusiness?.phone || 'N/A'}
            </p>
          </div>
          <div className="text-right">
            <h2 className="text-xl font-extrabold uppercase text-slate-800 tracking-wider">
              PARTY STATEMENT
            </h2>
            <p className="text-xs text-slate-500 mt-1">Generated: {formatDate(new Date().toISOString())}</p>
          </div>
        </div>

        {/* Party Info & Summary */}
        <div className="grid grid-cols-2 gap-4 text-xs">
          <div className="p-3 border border-slate-300 rounded-lg">
            <span className="font-bold uppercase text-xs text-slate-500 block mb-1">Statement For</span>
            <p className="font-bold text-sm text-slate-900">{party.name}</p>
            {party.business_name && <p className="font-medium text-slate-700">{party.business_name}</p>}
            <p className="text-slate-600 mt-1">{party.address || 'Address on file'}</p>
            <p className="text-slate-600 font-mono">GSTIN: {party.gstin || 'Unregistered'}</p>
            <p className="text-slate-600">Phone: {party.phone || 'N/A'}</p>
          </div>

          <div className="p-3 border border-slate-300 rounded-lg space-y-1">
            <span className="font-bold uppercase text-xs text-slate-500 block mb-1">Financial Summary</span>
            <div className="flex justify-between">
              <span className="text-slate-600">Total Invoiced (Sales):</span>
              <span className="font-mono font-semibold">{formatINR(totalBilled)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Total Purchased (Bills):</span>
              <span className="font-mono font-semibold">{formatINR(totalPurchased)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Total Payments & Transfers:</span>
              <span className="font-mono font-semibold">{formatINR(totalDirectPaid + totalPartyTransfers)}</span>
            </div>
            <div className="flex justify-between pt-1 border-t border-slate-200 font-bold text-sm">
              <span>Net Outstanding Due:</span>
              <span className={party.current_balance > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                {formatINR(Math.abs(party.current_balance))} {party.current_balance > 0 ? '(Dr)' : party.current_balance < 0 ? '(Cr)' : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Detailed Statement Table */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Itemized Transaction Ledger</h3>
          <table className="w-full text-left text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300 font-semibold text-slate-700 uppercase">
                <th className="py-2 px-3 border-r border-slate-300">Date</th>
                <th className="py-2 px-3 border-r border-slate-300">Type</th>
                <th className="py-2 px-3 border-r border-slate-300">Ref #</th>
                <th className="py-2 px-3 border-r border-slate-300">Description</th>
                <th className="py-2 px-3 border-r border-slate-300 text-right">Debit (₹)</th>
                <th className="py-2 px-3 border-r border-slate-300 text-right">Credit (₹)</th>
                <th className="py-2 px-3 text-right">Balance (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ledgerEntries.map((row) => (
                <tr key={'print-' + row.id + row.type}>
                  <td className="py-1.5 px-3 border-r border-slate-200 font-mono">{formatDate(row.date)}</td>
                  <td className="py-1.5 px-3 border-r border-slate-200 font-medium">{row.typeLabel}</td>
                  <td className="py-1.5 px-3 border-r border-slate-200 font-mono font-semibold">{row.refNumber}</td>
                  <td className="py-1.5 px-3 border-r border-slate-200">{row.description}</td>
                  <td className="py-1.5 px-3 border-r border-slate-200 text-right font-mono">
                    {row.debit > 0 ? formatINR(row.debit) : '-'}
                  </td>
                  <td className="py-1.5 px-3 border-r border-slate-200 text-right font-mono">
                    {row.credit > 0 ? formatINR(row.credit) : '-'}
                  </td>
                  <td className="py-1.5 px-3 text-right font-mono font-semibold">
                    {formatINR(Math.abs(row.runningBalance))} {row.runningBalance > 0 ? 'Dr' : row.runningBalance < 0 ? 'Cr' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Signatures & Disclaimers */}
        <div className="pt-8 flex justify-between items-end text-xs text-slate-500">
          <div>
            <p>This is a computer-generated account statement and ledger summary.</p>
            <p>For any queries or discrepancies, please contact {activeBusiness?.email || 'accounts'}.</p>
          </div>
          <div className="text-center w-48 border-t border-slate-400 pt-1">
            <p className="font-semibold text-slate-800">Authorized Signatory</p>
            <p className="text-xs text-slate-500">{activeBusiness?.name}</p>
          </div>
        </div>
      </div>

      {/* Record Payment / Transfer Modal */}
      <Modal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        title={paymentMode === 'party_to_party' ? 'Record Cross-Party Transfer' : 'Record Direct Payment'}
        description={
          paymentMode === 'party_to_party'
            ? `Record a settlement transfer from ${party.name} to another party.`
            : `Record payment receipt or settlement for ${party.name}.`
        }
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {/* Segmented Mode Selector */}
          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200/80 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setPaymentMode('party_to_business')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                paymentMode === 'party_to_business'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Party ↔ Business Account
            </button>
            <button
              type="button"
              onClick={() => setPaymentMode('party_to_party')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                paymentMode === 'party_to_party'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Party 1 ➔ Party 2 Transfer
            </button>
          </div>

          {/* Party-to-Party Cross Transfer Fields */}
          {paymentMode === 'party_to_party' ? (
            <div className="space-y-3 p-3 bg-purple-50/60 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-800/40 rounded-xl">
              <div className="text-xs text-purple-700 dark:text-purple-300">
                <span className="font-semibold">From: </span>
                <span className="font-bold">{party.name}</span>
              </div>
              <Select
                label="Transfer Recipient (Party 2)"
                value={toPartyId}
                onChange={(e) => setToPartyId(e.target.value)}
                options={[
                  { value: '', label: '-- Select Destination Party --' },
                  ...otherParties.map((p) => ({
                    value: p.id,
                    label: formatPartyBalanceLabel(`${p.name} (${(p.type || (p as any).party_type || 'customer').toUpperCase()})`, p.current_balance),
                  })),
                ]}
                required
              />
            </div>
          ) : null}

          <Input
            label="Payment Amount (₹)"
            type="number"
            value={payAmount}
            onChange={(e) => setPayAmount(Number(e.target.value))}
            required
            autoFocus
          />

          <Select
            label="Payment Mode"
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
            options={[
              { value: 'upi', label: 'UPI (GPay / PhonePe / Paytm)' },
              { value: 'bank_transfer', label: 'Bank Transfer (NEFT / RTGS / IMPS)' },
              { value: 'cash', label: 'Cash' },
              { value: 'cheque', label: 'Cheque' },
              { value: 'card', label: 'Credit / Debit Card' },
              { value: 'other', label: 'Other' },
            ]}
          />

          <Input
            label="Reference / Transaction No. (Optional)"
            placeholder="e.g. UPI Ref / Cheque No."
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
          />

          <Input
            label="Payment Notes"
            placeholder={
              paymentMode === 'party_to_party'
                ? `e.g. Direct settlement transfer to other party`
                : `e.g. Part payment for recent billing`
            }
            value={payNotes}
            onChange={(e) => setPayNotes(e.target.value)}
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsPaymentModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              {paymentMode === 'party_to_party' ? 'Record Transfer' : 'Record Receipt'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
