import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CreditCard,
  Plus,
  Download,
  Calendar,
  IndianRupee,
  CheckCircle2,
  Phone,
  User,
  ArrowRightLeft,
} from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { storageService } from '../../services/storageService';
import { Payment, PaymentMethod, PaymentType } from '../../types';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import { DataTable, Column } from '../../components/common/DataTable';
import { formatINR, formatDate, formatPartyBalanceLabel } from '../../utils/currency';
import { exportToCSV } from '../../utils/csvHelper';
import { useNotification } from '../../context/NotificationContext';

export const PaymentsPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeBusinessId } = useBusiness();
  const { showToast } = useNotification();

  const [payments, setPayments] = useState<Payment[]>(() => storageService.getPayments(activeBusinessId));
  const parties = storageService.getParties(activeBusinessId);
  const invoices = storageService.getInvoices(activeBusinessId);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [methodFilter, setMethodFilter] = useState<string>('all');

  // Form State
  const [paymentType, setPaymentType] = useState<PaymentType>('party_to_business');
  const [partyId, setPartyId] = useState<string>(parties[0]?.id || '');
  const [toPartyId, setToPartyId] = useState<string>(parties[1]?.id || parties[0]?.id || '');
  const [invoiceId, setInvoiceId] = useState<string>('');
  const [amount, setAmount] = useState<number>(0);
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [refNumber, setRefNumber] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState<string>('');

  const selectedParty = useMemo(() => {
    return parties.find((p) => p.id === partyId);
  }, [parties, partyId]);

  const reloadData = () => {
    setPayments(storageService.getPayments(activeBusinessId));
  };

  const filteredPayments = useMemo(() => {
    if (methodFilter === 'all') return payments;
    if (methodFilter === 'party_transfer') {
      return payments.filter((p) => p.payment_type === 'party_to_party' || Boolean(p.to_party_id));
    }
    return payments.filter((p) => p.payment_method === methodFilter);
  }, [payments, methodFilter]);

  const totalCollected = useMemo(() => {
    return payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  }, [payments]);

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) return;

    if (paymentType === 'party_to_party') {
      if (partyId === toPartyId) {
        showToast({ type: 'warning', title: 'Invalid Selection', message: 'From and To parties must be different.' });
        return;
      }

      const fromParty = parties.find((p) => p.id === partyId);
      const toParty = parties.find((p) => p.id === toPartyId);

      storageService.recordPayment({
        id: crypto.randomUUID(),
        business_id: activeBusinessId,
        payment_type: 'party_to_party',
        party_id: partyId,
        party_name: `${fromParty?.name || 'Party 1'} ➔ ${toParty?.name || 'Party 2'}`,
        from_party_id: partyId,
        from_party_name: fromParty?.name,
        to_party_id: toPartyId,
        to_party_name: toParty?.name,
        amount,
        payment_method: method,
        reference_number: refNumber.trim(),
        payment_date: date,
        notes: notes.trim(),
        created_at: new Date().toISOString(),
      });

      showToast({
        type: 'success',
        title: 'Transfer Recorded',
        message: `₹ ${amount.toLocaleString('en-IN')} transfer from ${fromParty?.name} to ${toParty?.name} recorded.`,
      });
    } else {
      const party = parties.find((p) => p.id === partyId);
      const invoice = invoices.find((i) => i.id === invoiceId);

      storageService.recordPayment({
        id: crypto.randomUUID(),
        business_id: activeBusinessId,
        payment_type: 'party_to_business',
        party_id: partyId,
        party_name: party?.name || 'Customer',
        invoice_id: invoiceId || undefined,
        invoice_number: invoice?.invoice_number || undefined,
        amount,
        payment_method: method,
        reference_number: refNumber.trim(),
        payment_date: date,
        notes: notes.trim(),
        created_at: new Date().toISOString(),
      });

      const isPayable = (party?.current_balance || 0) < 0;
      showToast({
        type: 'success',
        title: isPayable ? 'Payment to Party Recorded' : 'Payment Received Recorded',
        message: `₹ ${amount.toLocaleString('en-IN')} ${isPayable ? `paid to ${party?.name}` : `received from ${party?.name}`} via ${method.toUpperCase()}.`,
      });
    }

    setIsModalOpen(false);
    setAmount(0);
    setRefNumber('');
    setNotes('');
    reloadData();
  };

  const handleExportCSV = () => {
    const exportData = filteredPayments.map((p) => ({
      PaymentNumber: p.payment_number || '',
      Date: p.payment_date,
      CustomerName: p.party_name || '',
      InvoiceNumber: p.invoice_number || '',
      Amount: p.amount,
      Method: p.payment_method,
      Reference: p.reference_number || '',
      Notes: p.notes || '',
    }));
    exportToCSV(`payments_${methodFilter}_export`, exportData);
    showToast({ type: 'success', title: 'Export Complete', message: 'Payments exported to CSV.' });
  };

  const columns: Column<Payment>[] = [
    {
      key: 'payment_number',
      header: 'Receipt #',
      sortable: true,
      render: (p) => (
        <div>
          <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono">
            {p.payment_number || 'REC-0001'}
          </span>
          <span className="text-xs text-slate-400 block">{formatDate(p.payment_date)}</span>
        </div>
      ),
    },
    {
      key: 'party_name',
      header: 'Party / Transfer Details',
      sortable: true,
      render: (p) => {
        const isTransfer =
          p.payment_type === 'party_to_party' ||
          Boolean(p.to_party_id) ||
          Boolean(p.from_party_name && p.to_party_name);

        return (
          <div>
            {isTransfer ? (
              <div>
                <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100 text-sm">
                  <span>{p.from_party_name || 'Party 1'}</span>
                  <span className="text-indigo-600 dark:text-indigo-400 font-bold">➔</span>
                  <span>{p.to_party_name || 'Party 2'}</span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <Badge variant="purple" size="sm">Party Transfer</Badge>
                  {p.notes && <span className="text-xs text-slate-400 truncate max-w-[200px]">{p.notes}</span>}
                </div>
              </div>
            ) : (
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  {p.party_name || parties.find((part) => part.id === p.party_id)?.name || 'Direct Customer'}
                </p>
                {p.invoice_number && (
                  <span
                    onClick={() => p.invoice_id && navigate(`/invoices/${p.invoice_id}`)}
                    className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Inv: {p.invoice_number}
                  </span>
                )}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'payment_method',
      header: 'Payment Mode',
      render: (p) => {
        const isTransfer =
          p.payment_type === 'party_to_party' ||
          Boolean(p.to_party_id) ||
          Boolean(p.from_party_name && p.to_party_name);
        return (
          <Badge variant={isTransfer ? 'purple' : 'info'} size="sm">
            {isTransfer ? 'TRANSFER' : p.payment_method.toUpperCase()}
          </Badge>
        );
      },
    },
    {
      key: 'reference_number',
      header: 'Ref / UTR No.',
      render: (p) => <span className="font-mono text-sm text-slate-600 dark:text-slate-400">{p.reference_number || '-'}</span>,
    },
    {
      key: 'amount',
      header: 'Amount Received',
      sortable: true,
      className: 'text-right',
      render: (p) => (
        <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400 text-sm">
          {formatINR(p.amount)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-slate-900 dark:text-slate-100">
            Payments Received
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track customer receipts, invoices allocation, and party-to-party cross settlement transfers
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="md" onClick={handleExportCSV} leftIcon={<Download className="w-4 h-4" />}>
            Export
          </Button>
          <Button size="md" onClick={() => setIsModalOpen(true)} leftIcon={<Plus className="w-4.5 h-4.5" />}>
            Record Payment
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            Total Collections
          </span>
          <span className="text-2xl font-bold font-display font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">
            {formatINR(totalCollected)}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            Total Transactions
          </span>
          <span className="text-2xl font-bold font-display text-slate-900 dark:text-slate-100 mt-1 block">
            {payments.length} Receipts
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
            Top Payment Channel
          </span>
          <span className="text-2xl font-bold font-display text-indigo-600 dark:text-indigo-400 mt-1 block uppercase">
            UPI / QR Code
          </span>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
        {['all', 'party_transfer', 'upi', 'bank_transfer', 'cash', 'card', 'cheque'].map((m) => (
          <button
            key={m}
            onClick={() => setMethodFilter(m)}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap uppercase transition-colors ${
              methodFilter === m
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {m === 'party_transfer' ? 'Party Transfers' : m.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* DataTable */}
      <DataTable
        columns={columns}
        data={filteredPayments}
        searchPlaceholder="Search receipts by client, reference or number..."
        searchKeys={['payment_number', 'party_name', 'reference_number', 'notes']}
        emptyTitle="No payment receipts found"
        emptyDescription="Record customer payments to mark invoices as settled."
        emptyAction={
          <Button size="md" onClick={() => setIsModalOpen(true)} leftIcon={<Plus className="w-4.5 h-4.5" />}>
            Record First Payment
          </Button>
        }
      />

      {/* Record Payment Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={paymentType === 'party_to_party' ? 'Record Party-to-Party Transfer' : 'Record Payment Receipt'}
        description={
          paymentType === 'party_to_party'
            ? 'Record direct cross-party payment or journal settlement between two parties.'
            : 'Enter payment received from customer or invoice allocation.'
        }
      >
        <form onSubmit={handleRecord} className="space-y-4">
          {/* Segmented Payment Type Toggle */}
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setPaymentType('party_to_business')}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                paymentType === 'party_to_business'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Party ↔ Business Account
            </button>
            <button
              type="button"
              onClick={() => setPaymentType('party_to_party')}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                paymentType === 'party_to_party'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Party 1 ➔ Party 2 Transfer
            </button>
          </div>

          {paymentType === 'party_to_business' ? (
            <>
              <Select
                label="Customer / Party"
                value={partyId}
                onChange={(e) => {
                  setPartyId(e.target.value);
                  setInvoiceId('');
                }}
                options={parties.map((p) => ({
                  value: p.id,
                  label: formatPartyBalanceLabel(p.name, p.current_balance),
                }))}
                required
              />

              {/* High-Visibility Balance Status Indicator Banner */}
              {selectedParty && (
                <div
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs transition-colors ${
                    (selectedParty.current_balance || 0) > 0
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200'
                      : (selectedParty.current_balance || 0) < 0
                      ? 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">
                      {(selectedParty.current_balance || 0) > 0 ? '🟢' : (selectedParty.current_balance || 0) < 0 ? '🔴' : '⚪'}
                    </span>
                    <div>
                      <div className="font-bold text-sm">
                        {(selectedParty.current_balance || 0) > 0
                          ? `You will RECEIVE money from ${selectedParty.name}`
                          : (selectedParty.current_balance || 0) < 0
                          ? `You have to PAY money to ${selectedParty.name}`
                          : `All Dues are Settled with ${selectedParty.name}`}
                      </div>
                      <div className="text-[11px] opacity-80 mt-0.5">
                        {(selectedParty.current_balance || 0) > 0
                          ? 'Receivable (Customer owes you for sales invoices)'
                          : (selectedParty.current_balance || 0) < 0
                          ? 'Payable (You owe supplier/party for purchase bills)'
                          : 'Zero outstanding due balance'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-base font-extrabold">
                      {formatINR(Math.abs(selectedParty.current_balance || 0))}
                    </div>
                    {Math.abs(selectedParty.current_balance || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => setAmount(Math.abs(selectedParty.current_balance || 0))}
                        className="mt-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-white dark:bg-slate-900 shadow-xs border border-current hover:opacity-80 transition-opacity"
                        title="Auto-fill this amount into the box below"
                      >
                        Auto-Fill
                      </button>
                    )}
                  </div>
                </div>
              )}

              <Select
                label="Link to Specific Invoice (Optional)"
                value={invoiceId}
                onChange={(e) => {
                  setInvoiceId(e.target.value);
                  const inv = invoices.find((i) => i.id === e.target.value);
                  if (inv) setAmount(inv.balance_due);
                }}
                options={[
                  { value: '', label: '-- Unallocated / General Settle Receipt --' },
                  ...invoices
                    .filter((i) => i.party_id === partyId && i.balance_due > 0)
                    .map((i) => ({
                      value: i.id,
                      label: `${i.invoice_number} (Due: ${formatINR(i.balance_due)})`,
                    })),
                ]}
              />
            </>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-indigo-50/50 dark:bg-indigo-950/30 rounded-2xl border border-indigo-100 dark:border-indigo-900/50">
              <Select
                label="From Party (Payer / Debited)"
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                options={parties.map((p) => ({
                  value: p.id,
                  label: formatPartyBalanceLabel(p.name, p.current_balance),
                }))}
                required
              />

              <Select
                label="To Party (Payee / Credited)"
                value={toPartyId}
                onChange={(e) => setToPartyId(e.target.value)}
                options={parties.map((p) => ({
                  value: p.id,
                  label: formatPartyBalanceLabel(p.name, p.current_balance),
                }))}
                required
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={
                paymentType === 'party_to_party'
                  ? 'Transfer Amount (₹)'
                  : selectedParty && (selectedParty.current_balance || 0) < 0
                  ? 'Amount to Pay / Settle (₹)'
                  : 'Amount to Receive (₹)'
              }
              type="number"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              required
              autoFocus
            />
            <Select
              label="Payment Method"
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              options={[
                { value: 'upi', label: 'UPI (GPay / PhonePe / Paytm)' },
                { value: 'bank_transfer', label: 'Bank Transfer (NEFT / RTGS / IMPS)' },
                { value: 'cash', label: 'Cash' },
                { value: 'card', label: 'Debit / Credit Card' },
                { value: 'cheque', label: 'Cheque' },
                { value: 'other', label: 'Other / Journal' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={paymentType === 'party_to_party' ? 'Transfer Date' : 'Payment Date'}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
            <Input
              label="Transaction / Reference No."
              placeholder="e.g. UPI Ref / UTR / Cheque No."
              value={refNumber}
              onChange={(e) => setRefNumber(e.target.value)}
            />
          </div>

          <Input
            label="Notes"
            placeholder={paymentType === 'party_to_party' ? 'e.g. Direct settlement on behalf of business' : 'e.g. Full settlement for invoice / bill'}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" size="md" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="md">
              {paymentType === 'party_to_party'
                ? 'Confirm Party Transfer'
                : selectedParty && (selectedParty.current_balance || 0) < 0
                ? `Confirm Payment to ${selectedParty.name}`
                : `Confirm Receipt from ${selectedParty?.name || 'Party'}`}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
