export interface CurrencyOptions { currency?: string; locale?: string; showSign?: boolean; maximumFractionDigits?: number }
export function formatCurrency(value: number | string, options: CurrencyOptions = {}) {
  const amount = typeof value === 'string' ? Number(value) : value
  if (!Number.isFinite(amount)) return '—'
  return new Intl.NumberFormat(options.locale ?? 'en-BD', { style: 'currency', currency: options.currency ?? 'BDT', currencyDisplay: 'narrowSymbol', signDisplay: options.showSign ? 'exceptZero' : 'auto', minimumFractionDigits: 0, maximumFractionDigits: options.maximumFractionDigits ?? 2 }).format(amount)
}
