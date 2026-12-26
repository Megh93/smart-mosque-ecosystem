import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import { DonationForm, ExpenseForm } from '../components/FinanceForms'
import { ErrorBox } from '../components/ui'
import { ApiError, api } from '../services/api'
import { DONATION_CATEGORIES, EXPENSE_CATEGORIES, METHODS, labelOf, money, monthLabel, shortDate } from '../utils/finance'
import type { Campaign, Donation, Expense, FinanceSummary } from '../types'

type Tab = 'donations' | 'expenses'
type Form = 'donation' | 'expense' | null

export default function Finance() {
  const { mosqueId } = useParams()
  const [summary, setSummary] = useState<FinanceSummary | null>(null)
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [donations, setDonations] = useState<Donation[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [tab, setTab] = useState<Tab>('donations')
  const [showVoided, setShowVoided] = useState(false)
  const [form, setForm] = useState<Form>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [voidTarget, setVoidTarget] = useState<{ kind: 'donation' | 'expense'; id: string } | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const base = `/api/mosques/${mosqueId}`
    const v = showVoided ? '&include_voided=true' : ''
    try {
      const [s, c, d, e] = await Promise.all([
        api<FinanceSummary>(`${base}/finance/summary`),
        api<Campaign[]>(`${base}/campaigns`),
        api<Donation[]>(`${base}/donations?limit=50${v}`),
        api<Expense[]>(`${base}/expenses?limit=50${v}`),
      ])
      setSummary(s)
      setCampaigns(c)
      setDonations(d)
      setExpenses(e)
    } catch (err) {
      setError(
        err instanceof ApiError && (err.status === 403 || err.status === 404)
          ? 'Only the mosque administrator and treasurer can open the finance page.'
          : err instanceof Error ? err.message : 'Failed to load',
      )
    }
  }, [mosqueId, showVoided])

  useEffect(() => {
    load()
  }, [load])

  async function done(message: string) {
    setForm(null)
    setNotice(message)
    await load()
  }

  async function confirmVoid() {
    if (!voidTarget) return
    if (voidReason.trim().length < 5) {
      setError('Please give a reason (at least 5 characters)')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api(`/api/mosques/${mosqueId}/${voidTarget.kind}s/${voidTarget.id}/void`, {
        method: 'POST',
        body: { reason: voidReason.trim() },
      })
      setVoidTarget(null)
      setVoidReason('')
      setNotice('Voided. The record is kept for the audit trail.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not void')
    } finally {
      setBusy(false)
    }
  }

  const cur = summary?.currency ?? 'BDT'
  const maxMonth = Math.max(1, ...(summary?.monthly.flatMap((m) => [Number(m.income), Number(m.expenses)]) ?? [1]))

  const voidControls = (kind: 'donation' | 'expense', id: string) =>
    voidTarget?.id === id ? (
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          autoFocus
          value={voidReason}
          onChange={(e) => setVoidReason(e.target.value)}
          placeholder="Reason for voiding"
          aria-label="Reason for voiding"
          className="min-w-0 flex-1 rounded-lg border border-sage/25 bg-midnight-green px-3 py-2 text-sm text-ivory focus:border-gold focus:outline-none"
        />
        <button disabled={busy} onClick={confirmVoid} className="rounded-lg bg-red-900/60 px-3 py-2 text-sm text-red-100 hover:bg-red-900 disabled:opacity-60">Confirm void</button>
        <button onClick={() => { setVoidTarget(null); setVoidReason('') }} className="px-2 py-2 text-sm text-sage">Cancel</button>
      </div>
    ) : (
      <button onClick={() => { setVoidTarget({ kind, id }); setVoidReason(''); setError('') }} className="mt-2 text-xs text-sage hover:text-red-300">
        Void
      </button>
    )

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 md:p-10">
      <div>
        <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-sage hover:text-gold">
          <ArrowLeft size={16} /> Back
        </Link>
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-3xl text-gold">Finance</h1>
          <Link to={`/mosques/${mosqueId}/campaigns`} className="text-sm text-sage hover:text-gold">Campaigns</Link>
        </div>
      </div>

      <ErrorBox message={error} />
      {notice && <div role="status" className="rounded-xl border border-gold/30 bg-gold/10 px-4 py-3 text-sm text-gold">{notice}</div>}
      {!summary && !error && <div className="h-64 animate-pulse rounded-2xl bg-emerald-deep" />}

      {summary && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { label: 'Income', all: summary.all_time.income, month: summary.this_month.income },
              { label: 'Expenses', all: summary.all_time.expenses, month: summary.this_month.expenses },
              { label: 'Available balance', all: summary.all_time.balance, month: summary.this_month.balance },
            ].map((c) => (
              <div key={c.label} className="rounded-2xl border border-gold/15 bg-emerald-deep p-5">
                <p className="text-sm text-sage">{c.label}</p>
                <p className={`mt-2 text-3xl font-semibold tabular-nums ${Number(c.all) < 0 ? 'text-red-300' : ''}`}>{money(c.all, cur)}</p>
                <p className="mt-1 text-xs text-sage">This month: {money(c.month, cur)}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-gold/15 bg-emerald-deep p-5">
              <h2 className="font-display text-xl text-gold">Funds</h2>
              {summary.by_fund.length === 0 ? (
                <p className="mt-4 text-sm text-sage">No money recorded yet.</p>
              ) : (
                <div className="mt-3 divide-y divide-gold/10">
                  {summary.by_fund.map((f) => (
                    <div key={f.fund} className="flex items-center justify-between py-2.5 text-sm">
                      <span>{labelOf(DONATION_CATEGORIES, f.fund)}</span>
                      <span className={`tabular-nums ${Number(f.balance) < 0 ? 'text-red-300' : 'text-sage'}`}>{money(f.balance, cur)}</span>
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-3 text-xs text-sage/70">Zakat is tracked as its own fund so it is not mixed with general money.</p>
            </section>

            <section className="rounded-2xl border border-gold/15 bg-emerald-deep p-5">
              <h2 className="font-display text-xl text-gold">Last 6 months</h2>
              <div className="mt-4 flex h-32 items-end gap-3" role="img" aria-label="Monthly income and expenses">
                {summary.monthly.map((m) => (
                  <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-24 w-full items-end justify-center gap-1">
                      <div className="w-1/2 rounded-t bg-gold" style={{ height: `${(Number(m.income) / maxMonth) * 100}%` }} title={`Income ${money(m.income, cur)}`} />
                      <div className="w-1/2 rounded-t bg-sage/60" style={{ height: `${(Number(m.expenses) / maxMonth) * 100}%` }} title={`Expenses ${money(m.expenses, cur)}`} />
                    </div>
                    <span className="text-xs text-sage">{monthLabel(m.month)}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 flex gap-4 text-xs text-sage">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gold" /> Income</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sage/60" /> Expenses</span>
              </p>
            </section>
          </div>

          <div className="flex flex-wrap gap-3">
            <button onClick={() => { setForm('donation'); setNotice('') }} className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2.5 text-sm font-semibold text-forest-dark hover:bg-gold-muted">
              <Plus size={16} /> Record donation
            </button>
            <button onClick={() => { setForm('expense'); setNotice('') }} className="inline-flex items-center gap-2 rounded-xl border border-gold/40 px-4 py-2.5 text-sm font-medium text-gold hover:bg-gold/10">
              <Plus size={16} /> Record expense
            </button>
          </div>

          {form === 'donation' && <DonationForm mosqueId={mosqueId!} campaigns={campaigns} onDone={done} onCancel={() => setForm(null)} />}
          {form === 'expense' && <ExpenseForm mosqueId={mosqueId!} summary={summary} onDone={done} onCancel={() => setForm(null)} />}

          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                {(['donations', 'expenses'] as Tab[]).map((t) => (
                  <button key={t} onClick={() => setTab(t)} className={`rounded-full px-4 py-2 text-sm font-medium capitalize ${tab === t ? 'bg-gold text-forest-dark' : 'bg-emerald-deep text-sage hover:text-ivory'}`}>
                    {t}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm text-sage">
                <input type="checkbox" checked={showVoided} onChange={(e) => setShowVoided(e.target.checked)} className="h-4 w-4 accent-[#C5A15A]" />
                Show voided
              </label>
            </div>

            {tab === 'donations' && (
              <div className="space-y-3">
                {donations.length === 0 && <p className="text-sm text-sage">No donations yet.</p>}
                {donations.map((d) => (
                  <div key={d.id} className="rounded-2xl border border-gold/15 bg-emerald-deep p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium">{d.donor_name ?? 'Unnamed donor'}{d.is_anonymous && <span className="ml-2 text-xs text-sage">(anonymous)</span>}</p>
                        <p className="text-xs text-sage">
                          {d.receipt_no} · {labelOf(DONATION_CATEGORIES, d.category)} · {labelOf(METHODS, d.method)} · {shortDate(d.donated_at)}
                        </p>
                      </div>
                      <p className={`shrink-0 text-lg font-semibold tabular-nums ${d.voided_at ? 'text-sage line-through' : ''}`}>{money(d.amount, cur)}</p>
                    </div>
                    <div className="flex flex-wrap items-start gap-x-4">
                      <Link to={`/mosques/${mosqueId}/donations/${d.id}/receipt`} className="mt-2 text-xs text-gold hover:underline">
                        Receipt
                      </Link>
                      {d.voided_at ? (
                        <p className="mt-2 text-xs text-red-300">Voided: {d.void_reason}</p>
                      ) : (
                        voidControls('donation', d.id)
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'expenses' && (
              <div className="space-y-3">
                {expenses.length === 0 && <p className="text-sm text-sage">No expenses yet.</p>}
                {expenses.map((x) => (
                  <div key={x.id} className="rounded-2xl border border-gold/15 bg-emerald-deep p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium">{x.description}</p>
                        <p className="text-xs text-sage">
                          {labelOf(EXPENSE_CATEGORIES, x.category)} · from {labelOf(DONATION_CATEGORIES, x.fund)} fund · {shortDate(x.spent_at)}{x.payee ? ` · ${x.payee}` : ''}
                        </p>
                      </div>
                      <p className={`shrink-0 text-lg font-semibold tabular-nums ${x.voided_at ? 'text-sage line-through' : ''}`}>{money(x.amount, cur)}</p>
                    </div>
                    {x.voided_at ? (
                      <p className="mt-2 text-xs text-red-300">Voided: {x.void_reason}</p>
                    ) : (
                      voidControls('expense', x.id)
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
