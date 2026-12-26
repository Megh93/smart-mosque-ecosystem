import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { ErrorBox } from '../components/ui'
import { api } from '../services/api'
import { DONATION_CATEGORIES, METHODS, labelOf, money, shortDate } from '../utils/finance'
import type { Mosque, MyDonation } from '../types'

export default function MyDonations() {
  const { mosqueId } = useParams()
  const [items, setItems] = useState<MyDonation[] | null>(null)
  const [currency, setCurrency] = useState('BDT')
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([
      api<MyDonation[]>(`/api/mosques/${mosqueId}/donations/mine`),
      api<Mosque>(`/api/mosques/${mosqueId}`),
    ])
      .then(([d, m]) => {
        setItems(d)
        setCurrency(m.currency ?? 'BDT')
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
  }, [mosqueId])

  return (
    <div className="mx-auto max-w-2xl space-y-5 p-6 md:p-10">
      <div>
        <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-sage hover:text-gold">
          <ArrowLeft size={16} /> Back
        </Link>
        <h1 className="font-display text-3xl text-gold">My donations</h1>
        <p className="mt-1 text-sm text-sage">Donations recorded under your account, with a receipt for each.</p>
      </div>

      <ErrorBox message={error} />
      {!items && !error && <div className="h-32 animate-pulse rounded-2xl bg-emerald-deep" />}

      {items?.length === 0 && (
        <div className="rounded-2xl border border-dashed border-gold/30 bg-emerald-deep/60 p-6 text-sm text-sage">
          No donations are linked to your account yet. When you donate, ask the mosque treasurer to add your
          account email, and the receipt will appear here.
        </div>
      )}

      {items?.map((d) => (
        <div key={d.id} className="flex items-center justify-between gap-3 rounded-2xl border border-gold/15 bg-emerald-deep p-4">
          <div className="min-w-0">
            <p className={`text-lg font-semibold tabular-nums ${d.voided_at ? 'text-sage line-through' : ''}`}>{money(d.amount, currency)}</p>
            <p className="text-xs text-sage">
              {labelOf(DONATION_CATEGORIES, d.category)} · {labelOf(METHODS, d.method)} · {shortDate(d.donated_at)}
              {d.voided_at && ' · voided'}
            </p>
            <p className="text-xs text-sage/70">{d.receipt_no}</p>
          </div>
          <Link to={`/mosques/${mosqueId}/donations/${d.id}/receipt`} className="shrink-0 rounded-lg border border-gold/40 px-3 py-2 text-sm text-gold hover:bg-gold/10">
            Receipt
          </Link>
        </div>
      ))}
    </div>
  )
}
