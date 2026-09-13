import jsPDF from 'jspdf';
import { Business } from '../types';
import { storageService } from '../services/storageService';
import { formatINR, formatDate } from './currency';

export interface PartyLedgerEntry {
  id: string;
  date: string;
  rawDate: string;
  type: string;
  typeLabel: string;
  refNumber: string;
  description: string;
  mode: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export function getPartyTransactions(partyId: string, businessId: string): {
  entries: PartyLedgerEntry[];
  totalDebit: number;
  totalCredit: number;
  openingBalance: number;
  closingBalance: number;
} {
  const party = storageService.getPartyById(partyId);
  const allInvoices = storageService.getInvoices(businessId).filter((inv) => inv.party_id === partyId && inv.status !== 'cancelled');
  const allPurchases = storageService.getPurchases(businessId).filter((pur) => pur.supplier_id === partyId || (pur as any).party_id === partyId);
  const allPayments = storageService.getPayments(businessId).filter(
    (p) => p.party_id === partyId || p.from_party_id === partyId || p.to_party_id === partyId
  );

  const rawEntries: {
    id: string;
    date: string;
    rawDate: string;
    type: string;
    typeLabel: string;
    refNumber: string;
    description: string;
    mode: string;
    debit: number;
    credit: number;
  }[] = [];

  const openingBal = Number(party?.opening_balance || 0);

  // 1. Invoices (Sales to Customer -> Debit = Receivable)
  allInvoices.forEach((inv) => {
    rawEntries.push({
      id: inv.id,
      date: inv.invoice_date,
      rawDate: inv.created_at || inv.invoice_date,
      type: 'invoice',
      typeLabel: 'Sales Invoice',
      refNumber: inv.invoice_number,
      description: `Tax Invoice (${inv.items?.length || 0} items)`,
      mode: '-',
      debit: inv.grand_total,
      credit: 0,
    });
  });

  // 2. Purchases (Bills from Supplier -> Credit = Payable)
  allPurchases.forEach((pur) => {
    rawEntries.push({
      id: pur.id,
      date: pur.bill_date,
      rawDate: pur.created_at || pur.bill_date,
      type: 'purchase',
      typeLabel: 'Purchase Bill',
      refNumber: pur.bill_number,
      description: `Purchase Bill (${pur.items?.length || 0} items)`,
      mode: '-',
      debit: 0,
      credit: pur.grand_total,
    });
  });

  // 3. Payments & Cross-Party Transfers
  allPayments.forEach((p) => {
    const isTransfer =
      p.payment_type === 'party_to_party' ||
      Boolean(p.to_party_id) ||
      Boolean(p.from_party_name && p.to_party_name);

    if (isTransfer) {
      const isFromThis = p.from_party_id === partyId || (!p.from_party_id && p.party_id === partyId);
      if (isFromThis) {
        rawEntries.push({
          id: p.id,
          date: p.payment_date,
          rawDate: p.created_at || p.payment_date,
          type: 'transfer_out',
          typeLabel: 'Transfer Out',
          refNumber: p.payment_number || 'TRF',
          description: `Transferred to ${p.to_party_name || 'Party 2'}${p.notes ? ` (${p.notes})` : ''}`,
          mode: (p.payment_method || 'cash').toUpperCase(),
          debit: 0,
          credit: p.amount,
        });
      } else {
        rawEntries.push({
          id: p.id,
          date: p.payment_date,
          rawDate: p.created_at || p.payment_date,
          type: 'transfer_in',
          typeLabel: 'Transfer In',
          refNumber: p.payment_number || 'TRF',
          description: `Received from ${p.from_party_name || 'Party 1'}${p.notes ? ` (${p.notes})` : ''}`,
          mode: (p.payment_method || 'cash').toUpperCase(),
          debit: 0,
          credit: p.amount,
        });
      }
    } else {
      const isSupplier = (party?.type || (party as any)?.party_type) === 'supplier';
      rawEntries.push({
        id: p.id,
        date: p.payment_date,
        rawDate: p.created_at || p.payment_date,
        type: isSupplier ? 'payment_out' : 'payment_in',
        typeLabel: isSupplier ? 'Payment Made' : 'Payment Received',
        refNumber: p.payment_number || 'REC',
        description: `${isSupplier ? 'Payment to supplier' : 'Payment received'}${p.notes ? ` (${p.notes})` : ''}`,
        mode: (p.payment_method || 'cash').toUpperCase(),
        debit: isSupplier ? p.amount : 0,
        credit: isSupplier ? 0 : p.amount,
      });
    }
  });

  // Sort chronologically ascending
  rawEntries.sort((a, b) => a.date.localeCompare(b.date) || a.rawDate.localeCompare(b.rawDate));

  let currentBal = openingBal;
  let totalDebit = 0;
  let totalCredit = 0;

  const entries: PartyLedgerEntry[] = rawEntries.map((item) => {
    currentBal = currentBal + item.debit - item.credit;
    totalDebit += item.debit;
    totalCredit += item.credit;
    return {
      ...item,
      runningBalance: currentBal,
    };
  });

  return {
    entries,
    totalDebit,
    totalCredit,
    openingBalance: openingBal,
    closingBalance: currentBal,
  };
}

export function generatePartyStatementPDF(businessId: string, business: Business, partyId: string): void {
  const party = storageService.getPartyById(partyId);
  if (!party) return;

  const doc = new jsPDF({
    orientation: 'p',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const drawStatementHeader = () => {
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, y, contentWidth, 1.2, 'F');
    y += 4;
  };

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 20) {
      doc.addPage();
      y = margin;
      drawStatementHeader();
    }
  };

  // Top Indigo Accent bar
  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, pageWidth, 6, 'F');
  y = 14;

  // Header: Company Name & Statement title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(business.name || 'Enterprise', margin, y);

  doc.setFontSize(11);
  doc.setTextColor(79, 70, 229);
  doc.text('STATEMENT OF ACCOUNT', pageWidth - margin, y, { align: 'right' });
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`${business.address_line1 || ''}${business.city ? `, ${business.city}` : ''}${business.state ? `, ${business.state}` : ''} | Ph: ${business.phone || 'N/A'}`, margin, y);
  doc.text(`Date: ${formatDate(new Date().toISOString())}`, pageWidth - margin, y, { align: 'right' });
  y += 4;

  doc.text(`GSTIN: ${business.gstin || 'Unregistered'} | PAN: ${business.pan || 'N/A'} | Email: ${business.email || 'N/A'}`, margin, y);
  doc.text(`Period: All Transactions`, pageWidth - margin, y, { align: 'right' });
  y += 6;

  // Thin separator
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Party Details Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 23, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('STATEMENT ISSUED TO:', margin + 4, y + 5);

  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(party.name, margin + 4, y + 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const partySub = [
    party.business_name && party.business_name !== party.name ? party.business_name : null,
    `Type: ${(party.type || (party as any).party_type || 'Customer').toUpperCase()}`,
    party.phone ? `Phone: ${party.phone}` : null,
    party.gstin ? `GSTIN: ${party.gstin}` : null,
    party.city ? `${party.city}, ${party.state || ''}` : null,
  ].filter(Boolean).join('   |   ');
  doc.text(partySub, margin + 4, y + 16.5);

  y += 27;

  // Fetch transactions & balances
  const { entries, totalDebit, totalCredit, openingBalance, closingBalance } = getPartyTransactions(party.id, businessId);

  // 4 KPI Summary Cards
  const cardW = (contentWidth - 9) / 4;
  const cardH = 15;
  const kpis = [
    { label: 'OPENING BALANCE', value: formatINR(openingBalance), color: [100, 116, 139] },
    { label: 'TOTAL INVOICED / DR', value: formatINR(totalDebit), color: [79, 70, 229] },
    { label: 'TOTAL RECEIVED / CR', value: formatINR(totalCredit), color: [16, 185, 129] },
    {
      label: 'CLOSING BALANCE',
      value: `${formatINR(Math.abs(closingBalance))} ${closingBalance > 0 ? 'Dr' : closingBalance < 0 ? 'Cr' : 'Nil'}`,
      color: closingBalance > 0 ? [239, 68, 68] : [16, 185, 129],
    },
  ];

  kpis.forEach((kpi, idx) => {
    const kx = margin + idx * (cardW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(kx, y, cardW, cardH, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, kx + 3, y + 4.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.value, kx + 3, y + 11);
  });

  y += cardH + 7;

  // Table Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`TRANSACTION & PAYMENT HISTORY (${entries.length} Records)`, margin, y);
  y += 4.5;

  // Table Header
  doc.setFillColor(30, 41, 59);
  doc.rect(margin, y, contentWidth, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('DATE', margin + 2, y + 4.2);
  doc.text('REF / VOUCHER', margin + 26, y + 4.2);
  doc.text('PARTICULARS / DESCRIPTION', margin + 56, y + 4.2);
  doc.text('MODE', margin + 115, y + 4.2);
  doc.text('DEBIT (₹)', margin + 138, y + 4.2, { align: 'right' });
  doc.text('CREDIT (₹)', margin + 160, y + 4.2, { align: 'right' });
  doc.text('BALANCE (₹)', margin + contentWidth - 2, y + 4.2, { align: 'right' });
  y += 6;

  if (entries.length === 0) {
    checkPageBreak(8);
    doc.setFillColor(255, 255, 255);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('No recorded payments, invoices, or transactions for this party yet.', margin + 2, y + 4.5);
    y += 8;
  } else {
    entries.forEach((row, idx) => {
      checkPageBreak(6);
      doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      doc.rect(margin, y, contentWidth, 5.5, 'F');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(30, 41, 59);
      doc.text(formatDate(row.date), margin + 2, y + 3.8);
      doc.text(row.refNumber.substring(0, 14), margin + 26, y + 3.8);
      doc.text(row.description.substring(0, 34), margin + 56, y + 3.8);
      doc.text(row.mode.substring(0, 10), margin + 115, y + 3.8);

      if (row.debit > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(79, 70, 229);
        doc.text(formatINR(row.debit), margin + 138, y + 3.8, { align: 'right' });
      } else {
        doc.setTextColor(148, 163, 184);
        doc.text('-', margin + 138, y + 3.8, { align: 'right' });
      }

      if (row.credit > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(16, 185, 129);
        doc.text(formatINR(row.credit), margin + 160, y + 3.8, { align: 'right' });
      } else {
        doc.setTextColor(148, 163, 184);
        doc.text('-', margin + 160, y + 3.8, { align: 'right' });
      }

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(row.runningBalance > 0 ? 239 : 16, row.runningBalance > 0 ? 68 : 185, row.runningBalance > 0 ? 68 : 129);
      const balStr = `${formatINR(Math.abs(row.runningBalance))} ${row.runningBalance > 0 ? 'Dr' : row.runningBalance < 0 ? 'Cr' : ''}`;
      doc.text(balStr, margin + contentWidth - 2, y + 3.8, { align: 'right' });
      y += 5.5;
    });
  }

  // Grand Total Summary Box
  checkPageBreak(18);
  y += 2;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, contentWidth, 7, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text('TOTAL SUMMARY', margin + 2, y + 4.8);
  doc.text(formatINR(totalDebit), margin + 138, y + 4.8, { align: 'right' });
  doc.text(formatINR(totalCredit), margin + 160, y + 4.8, { align: 'right' });
  const closingStr = `${formatINR(Math.abs(closingBalance))} ${closingBalance > 0 ? 'Dr' : closingBalance < 0 ? 'Cr' : 'Nil'}`;
  doc.text(closingStr, margin + contentWidth - 2, y + 4.8, { align: 'right' });
  y += 12;

  // Closing Signatory / Verification
  checkPageBreak(25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('Notes / Terms:', margin, y);
  doc.text('1. Please review this statement and inform us of any discrepancy within 7 business days.', margin, y + 4);
  doc.text(`2. Payments should be made in favor of ${business.name || 'the business'}.`, margin, y + 8);

  doc.setFont('helvetica', 'bold');
  doc.text(`For ${business.name || 'Enterprise'}`, pageWidth - margin, y + 4, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text('Authorized Signatory', pageWidth - margin, y + 16, { align: 'right' });

  // Page Numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(`${business.name} • Official Account Statement for ${party.name}`, margin, pageHeight - 6);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 6, { align: 'right' });
  }

  const cleanName = (party.name || 'Party').replace(/[/\\?%*:|"<>]/g, '_').trim();
  doc.save(`Statement_${cleanName}_${new Date().toISOString().split('T')[0]}.pdf`);
}

export function generateFullBusinessDataPDF(businessId: string, business: Business, targetPartyId?: string): void {
  if (targetPartyId && targetPartyId !== 'all') {
    generatePartyStatementPDF(businessId, business, targetPartyId);
    return;
  }
  const doc = new jsPDF({
    orientation: 'p',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Load all entities
  const parties = storageService.getParties(businessId);
  const products = storageService.getProducts(businessId);
  const invoices = storageService.getInvoices(businessId);
  const payments = storageService.getPayments(businessId);
  const expenses = storageService.getExpenses(businessId);
  const purchases = storageService.getPurchases(businessId);

  // Financial aggregates
  const totalSales = invoices.filter((i) => i.status !== 'cancelled').reduce((sum, i) => sum + (i.grand_total || 0), 0);
  const totalOutstanding = invoices.filter((i) => i.status !== 'cancelled' && i.status !== 'paid').reduce((sum, i) => sum + (i.balance_due || 0), 0);
  const totalReceived = payments.reduce((sum, p) => sum + (p.amount || 0), 0);
  const totalPurchaseCost = purchases.reduce((sum, p) => sum + (p.grand_total || 0), 0);
  const totalExpensesCost = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
  const netEstimatedProfit = Math.max(0, totalSales - totalPurchaseCost - totalExpensesCost);
  const stockValuation = products.reduce((sum, p) => sum + (Number(p.current_stock) * Number(p.purchase_price || 0)), 0);

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 18) {
      doc.addPage();
      y = margin;
      drawPageHeader();
    }
  };

  const drawPageHeader = () => {
    doc.setFillColor(30, 41, 59); // Slate 800
    doc.rect(margin, y, contentWidth, 1.2, 'F');
    y += 4;
  };

  // -------------------------------------------------------------
  // COVER / TOP HEADER
  // -------------------------------------------------------------
  // Accent Top Bar
  doc.setFillColor(79, 70, 229); // Indigo 600
  doc.rect(0, 0, pageWidth, 6, 'F');
  y = 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(business.name || 'Enterprise', margin, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(business.tagline || 'Complete Business Audit & Financial Data Report', margin, y);
  
  doc.setFontSize(8);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} at ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`, pageWidth - margin, y, { align: 'right' });
  y += 7;

  // Thin separator
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // -------------------------------------------------------------
  // SECTION 1: BUSINESS PROFILE & TAX DETAILS
  // -------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(79, 70, 229);
  doc.text('1. COMPANY PROFILE & REGISTRATION', margin, y);
  y += 5;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 32, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);

  const col1X = margin + 4;
  const col2X = margin + (contentWidth / 2) + 4;
  let py = y + 5;

  doc.text(`Business Type: ${business.business_type || 'Retail'}`, col1X, py);
  doc.text(`GSTIN: ${business.gstin || 'Not Registered'}`, col2X, py);
  py += 5;

  doc.text(`Phone: ${business.phone || 'N/A'}`, col1X, py);
  doc.text(`PAN: ${business.pan || 'N/A'}`, col2X, py);
  py += 5;

  doc.text(`Email: ${business.email || 'N/A'}`, col1X, py);
  doc.text(`UPI ID: ${business.upi_id || 'N/A'}`, col2X, py);
  py += 5;

  doc.text(`Address: ${business.address_line1 || ''}, ${business.city || ''}, ${business.state || ''} ${business.pincode || ''}`, col1X, py);
  doc.text(`Bank A/C: ${business.account_number ? `${business.bank_name} (${business.account_number})` : 'N/A'}`, col2X, py);

  y += 37;

  // -------------------------------------------------------------
  // SECTION 2: EXECUTIVE FINANCIAL PERFORMANCE SUMMARY
  // -------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(79, 70, 229);
  doc.text('2. EXECUTIVE FINANCIAL PERFORMANCE', margin, y);
  y += 5;

  // 4 KPI Mini Cards in a row
  const cardW = (contentWidth - 9) / 4;
  const cardH = 17;

  const kpiList = [
    { label: 'Total Revenue', value: formatINR(totalSales), color: [16, 185, 129] },
    { label: 'Total Received', value: formatINR(totalReceived), color: [59, 130, 246] },
    { label: 'Balance Due', value: formatINR(totalOutstanding), color: [239, 68, 68] },
    { label: 'Stock Valuation', value: formatINR(stockValuation), color: [168, 85, 247] },
  ];

  kpiList.forEach((kpi, idx) => {
    const kx = margin + idx * (cardW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(kx, y, cardW, cardH, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text((kpi.label || '').toUpperCase(), kx + 3, y + 5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.value, kx + 3, y + 12);
  });

  y += cardH + 7;

  // Additional stats line
  checkPageBreak(8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Active Parties: ${parties.length}    |    Catalog Products: ${products.length}    |    Total Transactions: ${invoices.length + purchases.length + payments.length}`, margin, y);
  y += 8;

  // -------------------------------------------------------------
  // SECTION 3: RECENT INVOICES (SALES)
  // -------------------------------------------------------------
  checkPageBreak(35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(79, 70, 229);
  doc.text(`3. RECENT INVOICES (${invoices.length} Generated)`, margin, y);
  y += 5;

  doc.setFillColor(30, 41, 59);
  doc.rect(margin, y, contentWidth, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('INVOICE #', margin + 2, y + 4.2);
  doc.text('DATE', margin + 35, y + 4.2);
  doc.text('PARTY / CUSTOMER', margin + 65, y + 4.2);
  doc.text('AMOUNT', margin + 145, y + 4.2, { align: 'right' });
  doc.text('STATUS', margin + contentWidth - 2, y + 4.2, { align: 'right' });
  y += 6;

  invoices.slice(0, 20).forEach((inv, idx) => {
    checkPageBreak(7);
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(margin, y, contentWidth, 5.5, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    doc.text(inv.invoice_number, margin + 2, y + 3.8);
    doc.text(formatDate(inv.invoice_date), margin + 35, y + 3.8);
    doc.text((inv.party_name || 'Customer').substring(0, 36), margin + 65, y + 3.8);
    doc.text(formatINR(inv.grand_total), margin + 145, y + 3.8, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text((inv.status || 'SENT').toUpperCase(), margin + contentWidth - 2, y + 3.8, { align: 'right' });
    y += 5.5;
  });

  if (invoices.length > 20) {
    checkPageBreak(5);
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(`... and ${invoices.length - 20} more invoices in database archive`, margin + 2, y + 3.5);
    y += 6;
  }
  y += 4;

  // -------------------------------------------------------------
  // SECTION 4: PARTIES (CUSTOMERS & SUPPLIERS)
  // -------------------------------------------------------------
  checkPageBreak(35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(79, 70, 229);
  doc.text(`4. PARTIES & LEDGER DIRECTORY (${parties.length} Parties)`, margin, y);
  y += 5;

  doc.setFillColor(30, 41, 59);
  doc.rect(margin, y, contentWidth, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('PARTY NAME', margin + 2, y + 4.2);
  doc.text('TYPE', margin + 65, y + 4.2);
  doc.text('GSTIN', margin + 90, y + 4.2);
  doc.text('PHONE', margin + 130, y + 4.2);
  doc.text('CURRENT BALANCE', margin + contentWidth - 2, y + 4.2, { align: 'right' });
  y += 6;

  parties.forEach((p, idx) => {
    checkPageBreak(7);
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(margin, y, contentWidth, 5.5, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    doc.text(p.name.substring(0, 32), margin + 2, y + 3.8);
    doc.text((p.type || (p as any).party_type || 'customer').toUpperCase(), margin + 65, y + 3.8);
    doc.text(p.gstin || '-', margin + 90, y + 3.8);
    doc.text(p.phone || '-', margin + 130, y + 3.8);

    doc.setFont('helvetica', 'bold');
    if (p.current_balance > 0) {
      doc.setTextColor(239, 68, 68); // Red
    } else {
      doc.setTextColor(16, 185, 129); // Green
    }
    doc.text(formatINR(p.current_balance), margin + contentWidth - 2, y + 3.8, { align: 'right' });
    y += 5.5;
  });
  y += 5;

  // -------------------------------------------------------------
  // SECTION 5: PRODUCTS & INVENTORY VALUATION
  // -------------------------------------------------------------
  checkPageBreak(35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(79, 70, 229);
  doc.text(`5. PRODUCTS & STOCK VALUATION (${products.length} Products)`, margin, y);
  y += 5;

  doc.setFillColor(30, 41, 59);
  doc.rect(margin, y, contentWidth, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('PRODUCT NAME', margin + 2, y + 4.2);
  doc.text('SKU / HSN', margin + 70, y + 4.2);
  doc.text('STOCK', margin + 110, y + 4.2);
  doc.text('PURCHASE', margin + 140, y + 4.2, { align: 'right' });
  doc.text('SELLING PRICE', margin + contentWidth - 2, y + 4.2, { align: 'right' });
  y += 6;

  products.forEach((prod, idx) => {
    checkPageBreak(7);
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(margin, y, contentWidth, 5.5, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    doc.text(prod.name.substring(0, 36), margin + 2, y + 3.8);
    doc.text(prod.sku || prod.hsn_code || '-', margin + 70, y + 3.8);
    doc.text(`${prod.current_stock} ${prod.unit}`, margin + 110, y + 3.8);
    doc.text(formatINR(prod.purchase_price), margin + 140, y + 3.8, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.text(formatINR(prod.selling_price), margin + contentWidth - 2, y + 3.8, { align: 'right' });
    y += 5.5;
  });
  y += 5;

  // -------------------------------------------------------------
  // SECTION 6: PAYMENTS & TRANSFERS RECORD
  // -------------------------------------------------------------
  checkPageBreak(35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(79, 70, 229);
  doc.text(`6. PAYMENTS & TRANSFERS (${payments.length} Records)`, margin, y);
  y += 5;

  doc.setFillColor(30, 41, 59);
  doc.rect(margin, y, contentWidth, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('RECEIPT #', margin + 2, y + 4.2);
  doc.text('DATE', margin + 30, y + 4.2);
  doc.text('PARTY / TRANSFER DETAILS', margin + 55, y + 4.2);
  doc.text('METHOD', margin + 130, y + 4.2);
  doc.text('AMOUNT', margin + contentWidth - 2, y + 4.2, { align: 'right' });
  y += 6;

  payments.slice(0, 15).forEach((pay, idx) => {
    checkPageBreak(7);
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(margin, y, contentWidth, 5.5, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    doc.text(pay.payment_number || 'REC-0001', margin + 2, y + 3.8);
    doc.text(formatDate(pay.payment_date), margin + 30, y + 3.8);

    const isTransfer =
      pay.payment_type === 'party_to_party' ||
      Boolean(pay.to_party_id) ||
      Boolean(pay.from_party_name && pay.to_party_name);

    const detailText = isTransfer
      ? `Transfer: ${pay.from_party_name || 'Party 1'} -> ${pay.to_party_name || 'Party 2'}`
      : pay.party_name || 'Customer';
    doc.text(detailText.substring(0, 38), margin + 55, y + 3.8);
    doc.text((pay.payment_method || 'CASH').toUpperCase(), margin + 130, y + 3.8);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(16, 185, 129);
    doc.text(formatINR(pay.amount), margin + contentWidth - 2, y + 3.8, { align: 'right' });
    y += 5.5;
  });
  y += 5;

  // -------------------------------------------------------------
  // SECTION 7: OPERATING EXPENSES
  // -------------------------------------------------------------
  checkPageBreak(30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(79, 70, 229);
  doc.text(`7. OPERATIONAL EXPENSES (${expenses.length} Records)`, margin, y);
  y += 5;

  doc.setFillColor(30, 41, 59);
  doc.rect(margin, y, contentWidth, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('TITLE / EXPENSE', margin + 2, y + 4.2);
  doc.text('CATEGORY', margin + 65, y + 4.2);
  doc.text('DATE', margin + 110, y + 4.2);
  doc.text('METHOD', margin + 135, y + 4.2);
  doc.text('AMOUNT', margin + contentWidth - 2, y + 4.2, { align: 'right' });
  y += 6;

  expenses.slice(0, 15).forEach((exp, idx) => {
    checkPageBreak(7);
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(margin, y, contentWidth, 5.5, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    doc.text(exp.title.substring(0, 32), margin + 2, y + 3.8);
    doc.text(exp.category_name || 'General', margin + 65, y + 3.8);
    doc.text(formatDate(exp.expense_date), margin + 110, y + 3.8);
    doc.text((exp.payment_method || 'CASH').toUpperCase(), margin + 135, y + 3.8);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(239, 68, 68);
    doc.text(formatINR(exp.amount), margin + contentWidth - 2, y + 3.8, { align: 'right' });
    y += 5.5;
  });
  y += 5;

  // -------------------------------------------------------------
  // SECTION 8: PARTY-WISE PAYMENT & LEDGER HISTORIES
  // -------------------------------------------------------------
  checkPageBreak(35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(79, 70, 229);
  doc.text(`8. PARTY-WISE PAYMENT & LEDGER HISTORIES (${parties.length} Parties)`, margin, y);
  y += 5;

  parties.forEach((party) => {
    const { entries, closingBalance } = getPartyTransactions(party.id, businessId);
    checkPageBreak(22);

    // Party banner header
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 5.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    doc.text(party.name, margin + 2, y + 3.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Type: ${(party.type || (party as any).party_type || 'Customer').toUpperCase()} | Ph: ${party.phone || '-'} | GSTIN: ${party.gstin || '-'}`, margin + 45, y + 3.8);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(closingBalance > 0 ? 239 : 16, closingBalance > 0 ? 68 : 185, closingBalance > 0 ? 68 : 129);
    doc.text(`Balance: ${formatINR(Math.abs(closingBalance))} ${closingBalance > 0 ? 'Dr' : closingBalance < 0 ? 'Cr' : 'Nil'}`, margin + contentWidth - 2, y + 3.8, { align: 'right' });
    y += 5.5;

    if (entries.length === 0) {
      checkPageBreak(5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(148, 163, 184);
      doc.text('No recorded payments, invoices, or transactions for this party.', margin + 4, y + 3.5);
      y += 5;
    } else {
      // Mini Table Header
      doc.setFillColor(51, 65, 85);
      doc.rect(margin, y, contentWidth, 5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(255, 255, 255);
      doc.text('DATE', margin + 2, y + 3.5);
      doc.text('REF #', margin + 24, y + 3.5);
      doc.text('DESCRIPTION / PARTICULARS', margin + 48, y + 3.5);
      doc.text('MODE', margin + 115, y + 3.5);
      doc.text('DEBIT (₹)', margin + 138, y + 3.5, { align: 'right' });
      doc.text('CREDIT (₹)', margin + 160, y + 3.5, { align: 'right' });
      doc.text('BALANCE (₹)', margin + contentWidth - 2, y + 3.5, { align: 'right' });
      y += 5;

      entries.forEach((row, rIdx) => {
        checkPageBreak(5.5);
        doc.setFillColor(rIdx % 2 === 0 ? 255 : 250, rIdx % 2 === 0 ? 255 : 250, rIdx % 2 === 0 ? 255 : 252);
        doc.rect(margin, y, contentWidth, 4.8, 'F');

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(30, 41, 59);
        doc.text(formatDate(row.date), margin + 2, y + 3.3);
        doc.text(row.refNumber.substring(0, 12), margin + 24, y + 3.3);
        doc.text(row.description.substring(0, 36), margin + 48, y + 3.3);
        doc.text(row.mode.substring(0, 10), margin + 115, y + 3.3);

        if (row.debit > 0) {
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(79, 70, 229);
          doc.text(formatINR(row.debit), margin + 138, y + 3.3, { align: 'right' });
        } else {
          doc.setTextColor(148, 163, 184);
          doc.text('-', margin + 138, y + 3.3, { align: 'right' });
        }

        if (row.credit > 0) {
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(16, 185, 129);
          doc.text(formatINR(row.credit), margin + 160, y + 3.3, { align: 'right' });
        } else {
          doc.setTextColor(148, 163, 184);
          doc.text('-', margin + 160, y + 3.3, { align: 'right' });
        }

        doc.setFont('helvetica', 'bold');
        doc.setTextColor(row.runningBalance > 0 ? 239 : 16, row.runningBalance > 0 ? 68 : 185, row.runningBalance > 0 ? 68 : 129);
        const balStr = `${formatINR(Math.abs(row.runningBalance))} ${row.runningBalance > 0 ? 'Dr' : row.runningBalance < 0 ? 'Cr' : ''}`;
        doc.text(balStr, margin + contentWidth - 2, y + 3.3, { align: 'right' });
        y += 4.8;
      });
      y += 3;
    }
  });

  // Footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(`${business.name} • Confidential Enterprise Database Audit Report`, margin, pageHeight - 6);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 6, { align: 'right' });
  }

  // Trigger Download
  const fileName = `${(business.name || 'Business').replace(/[/\\?%*:|"<>]/g, '_')}_Complete_Report_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(fileName);
}
