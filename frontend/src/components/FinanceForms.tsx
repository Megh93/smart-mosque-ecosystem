import { useState, type FormEvent, type ReactNode } from 'react'
import { Button, ErrorBox, Field } from './ui'
import { api } from '../services/api'
import { AMOUNT_RE, DONATION_CATEGORIES, EXPENSE_CATEGORIES, METHODS, labelOf, money } from '../utils/finance'
import type { Campaign, Donation, Expense, FinanceSummary } from '../types'

const selectClass =
  'w-full rounded-xl border border-sage/25 bg-midnight-green px-4 py-3 text-ivory focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold'

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-sage">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
        {children}
      </select>
    </label>
  )
}

interface DonationProps {
  mosqueId: string
  campaigns: Campaign[]
  onDone: (message: string) => void
  onCancel: () => void
}

export function DonationForm({ mosqueId, campaigns, onDone, onCancel }: DonationProps) {
  const [f, setF] = useState({
    amount: '', category: 'general', method: 'cash', campaign: '', donor_name: '',
    donor_email: '', reference: '', notes: '', anonymous: false,
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (v: string | boolean) => setF((s) => ({ ...s, [k]: v }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!AMOUNT_RE.test(f.amount) || Number(f.amount) <= 0) {
      setError('Enter an amount greater than 0, with at most 2 decimal places')
      return
    }
    setBusy(true)
    try {
      const d = await api<Donation>(`/api/mosques/${mosqueId}/donations`, {
        method: 'POST',
        body: {
          amount: f.amount,
          category: f.category,
          method: f.method,
          campaign_id: f.campaign || undefined,
          donor_name: f.donor_name || undefined,
          donor_email: f.donor_email || undefined,
          is_anonymous: f.anonymous,
          reference: f.reference || undefined,
          notes: f.notes || undefined,
        },
      })
      onDone(`Donation recorded. Receipt ${d.receipt_no}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the donation')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-gold/25 bg-emerald-deep p-5">
      <h2 className="font-display text-xl text-gold">Record a donation</h2>
      <ErrorBox message={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount" inputMode="decimal" required placeholder="e.g. 500 or 1250.50" value={f.amount} onChange={(e) => set('amount')(e.target.value)} />
        <Select label="Category" value={f.category} onChange={set('category') as (v: string) => void}>
          {DONATION_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </Select>
        <Select label="Payment method" value={f.method} onChange={set('method') as (v: string) => void}>
          {METHODS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
        </Select>
        <Select label="Campaign (optional)" value={f.campaign} onChange={set('campaign') as (v: string) => void}>
          <option value="">No campaign</option>
          {campaigns.filter((c) => c.status === 'active').map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </Select>
        <Field label="Donor name (optional)" value={f.donor_name} onChange={(e) => set('donor_name')(e.target.value)} />
        <Field label="Member email (optional)" type="email" placeholder="links the receipt to a member" value={f.donor_email} onChange={(e) => set('donor_email')(e.target.value)} />
        <Field label="Reference / transaction ID (optional)" value={f.reference} onChange={(e) => set('reference')(e.target.value)} />
        <Field label="Notes (optional)" value={f.notes} onChange={(e) => set('notes')(e.target.value)} />
      </div>
      <label className="flex items-center gap-2 text-sm text-sage">
        <input type="checkbox" checked={f.anonymous} onChange={(e) => set('anonymous')(e.target.checked)} className="h-4 w-4 accent-[#C5A15A]" />
        Donor wishes to stay anonymous
      </label>
      <div className="flex gap-3">
        <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save donation'}</Button>
        <button type="button" onClick={onCancel} className="rounded-xl border border-sage/30 px-5 text-sage hover:text-ivory">Cancel</button>
      </div>
    </form>
  )
}

interface ExpenseProps {
  mosqueId: string
  summary: FinanceSummary | null
  onDone: (message: string) => void
  onCancel: () => void
}

export function ExpenseForm({ mosqueId, summary, onDone, onCancel }: ExpenseProps) {
  const [f, setF] = useState({ amount: '', category: 'utilities', fund: 'general', description: '', payee: '', reference: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }))

  const fundBalance = Number(summary?.by_fund.find((x) => x.fund === f.fund)?.balance ?? 0)
  const amountNum = AMOUNT_RE.test(f.amount) ? Number(f.amount) : 0
  const overFund = amountNum > 0 && amountNum > fundBalance

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!AMOUNT_RE.test(f.amount) || Number(f.amount) <= 0) {
      setError('Enter an amount greater than 0, with at most 2 decimal places')
      return
    }
    setBusy(true)
    try {
      await api<Expense>(`/api/mosques/${mosqueId}/expenses`, {
        method: 'POST',
        body: {
          amount: f.amount,
          category: f.category,
          fund: f.fund,
          description: f.description,
          payee: f.payee || undefined,
          reference: f.reference || undefined,
        },
      })
      onDone('Expense recorded')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the expense')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-gold/25 bg-emerald-deep p-5">
      <h2 className="font-display text-xl text-gold">Record an expense</h2>
      <ErrorBox message={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount" inputMode="decimal" required placeholder="e.g. 400" value={f.amount} onChange={(e) => set('amount')(e.target.value)} />
        <Select label="Category" value={f.category} onChange={set('category')}>
          {EXPENSE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </Select>
        <Select label="Paid from fund" value={f.fund} onChange={set('fund')}>
          {DONATION_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </Select>
        <Field label="Paid to (optional)" value={f.payee} onChange={(e) => set('payee')(e.target.value)} />
        <div className="sm:col-span-2">
          <Field label="Description" required minLength={3} value={f.description} onChange={(e) => set('description')(e.target.value)} />
        </div>
        <Field label="Reference / bill no. (optional)" value={f.reference} onChange={(e) => set('reference')(e.target.value)} />
      </div>
      {summary && (
        <p className={`text-sm ${overFund ? 'text-amber-300' : 'text-sage'}`}>
          {labelOf(DONATION_CATEGORIES, f.fund)} fund balance: {money(fundBalance, summary.currency)}
          {overFund && ' — this expense is more than the fund has. Zakat money should only be spent on eligible purposes, so please check the fund.'}
        </p>
      )}
      <div className="flex gap-3">
        <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save expense'}</Button>
        <button type="button" onClick={onCancel} className="rounded-xl border border-sage/30 px-5 text-sage hover:text-ivory">Cancel</button>
      </div>
    </form>
  )
}
