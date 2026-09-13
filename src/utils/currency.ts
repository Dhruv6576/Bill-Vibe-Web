/**
 * Format monetary amount according to Indian numbering system (Lakhs & Crores)
 * Example: 154500.5 -> "₹ 1,54,500.50"
 */
export function formatINR(amount: number = 0, showSymbol: boolean = true): string {
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(absAmount);

  const prefix = showSymbol ? '₹ ' : '';
  return isNegative ? `-${prefix}${formatted}` : `${prefix}${formatted}`;
}

/**
 * Format ISO date string into readable Indian format (DD/MM/YYYY or DD MMM YYYY)
 */
export function formatDate(dateString?: string, format: 'short' | 'long' = 'short'): string {
  if (!dateString) return '-';
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return dateString;

  if (format === 'long') {
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Format party balance with clear business action:
 * > 0 => "Name • To Receive: ₹ 276.00"
 * < 0 => "Name • To Pay: ₹ 5,004.00"
 * = 0 => "Name • Settled (₹ 0.00)"
 */
export function formatPartyBalanceLabel(name: string, balance: number = 0): string {
  if (balance > 0) {
    return `${name} (To Receive: ${formatINR(balance)})`;
  } else if (balance < 0) {
    return `${name} (To Pay: ${formatINR(Math.abs(balance))})`;
  } else {
    return `${name} (Settled: ₹ 0.00)`;
  }
}

