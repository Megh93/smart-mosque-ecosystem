export function money(value: string | number, currency = 'BDT'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  }).format(Number(value))
}

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
}

export function shortDate(iso: string): string {
  const dateOnly = iso.length === 10
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: dateOnly ? 'UTC' : undefined,
  })
}

export const DONATION_CATEGORIES = [
  { key: 'general', label: 'General' },
  { key: 'zakat', label: 'Zakat' },
  { key: 'sadaqah', label: 'Sadaqah' },
  { key: 'fitrah', label: 'Fitrah' },
  { key: 'iftar', label: 'Iftar' },
  { key: 'other', label: 'Other' },
]

export const EXPENSE_CATEGORIES = [
  { key: 'utilities', label: 'Utilities' },
  { key: 'salaries', label: 'Salaries' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'events', label: 'Events' },
  { key: 'charity', label: 'Charity' },
  { key: 'supplies', label: 'Supplies' },
  { key: 'other', label: 'Other' },
]

export const METHODS = [
  { key: 'cash', label: 'Cash' },
  { key: 'bank_transfer', label: 'Bank transfer' },
  { key: 'mobile_banking', label: 'Mobile banking' },
]

export const labelOf = (list: { key: string; label: string }[], key: string) =>
  list.find((i) => i.key === key)?.label ?? key

export const AMOUNT_RE = /^\d{1,10}(\.\d{1,2})?$/
