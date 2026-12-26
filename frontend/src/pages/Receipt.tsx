import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import { ErrorBox } from '../components/ui'
import { ApiError, api } from '../services/api'
import { DONATION_CATEGORIES, METHODS, labelOf, money } from '../utils/finance'
import type { Receipt } from '../types'

export default function ReceiptPage() {
  const { mosqueId, donationId } = useParams()
  const navigate = useNavigate()
  const [r, setR] = useState<Receipt | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api<Receipt>(`/api/mosques/${mosqueId}/donations/${donationId}/receipt`)
      .then(setR)
      .catch((e) =>
        setError(e instanceof ApiError && e.status === 404 ? 'This receipt was not found, or you do not have access to it.' : e instanceof Error ? e.message : 'Failed to load'),
      )
  }, [mosqueId, donationId])

  const rows: [string, string | null][] = r
    ? [
        ['Received from', r.donor_name],
        ['For', labelOf(DONATION_CATEGORIES, r.category)],
        ['Campaign', r.campaign_title],
        ['Payment method', labelOf(METHODS, r.method)],
        ['Reference', r.reference],
        ['Date', new Date(r.donated_at).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })],
        ['Recorded by', r.recorded_by_name],
      ]
    : []

  return (
    <div className="mx-auto max-w-xl p-6 md:p-10">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 text-sm text-sage hover:text-gold">
          <ArrowLeft size={16} /> Back
        </button>
        {r && (
          <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2.5 text-sm font-semibold text-forest-dark hover:bg-gold-muted">
            <Printer size={16} /> Print or save as PDF
          </button>
        )}
      </div>

      <ErrorBox message={error} />
      {!r && !error && <div className="h-96 animate-pulse rounded-2xl bg-emerald-deep" />}

      {r && (
        <article className="relative overflow-hidden rounded-2xl bg-ivory p-8 text-charcoal shadow-xl shadow-black/30 print:rounded-none print:shadow-none">
          {r.voided && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="-rotate-12 rounded-lg border-4 border-red-700/70 px-6 py-2 text-5xl font-bold tracking-widest text-red-700/60">VOID</span>
            </div>
          )}

          <header className="border-b border-charcoal/15 pb-5 text-center">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#A88A4A] uppercase">Donation receipt</p>
            <h1 className="mt-2 font-display text-2xl">{r.mosque_name}</h1>
            {r.mosque_address && <p className="mt-1 text-sm text-charcoal/70">{r.mosque_address}</p>}
          </header>

          <div className="my-6 text-center">
            <p className="text-sm text-charcoal/70">Receipt no.</p>
            <p className="font-mono text-xl font-semibold">{r.receipt_no}</p>
            <p className={`mt-4 font-display text-4xl ${r.voided ? 'line-through opacity-50' : ''}`}>{money(r.amount, r.currency)}</p>
          </div>

          <dl className="divide-y divide-charcoal/10 text-sm">
            {rows.map(([k, v]) =>
              v ? (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-charcoal/70">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ) : null,
            )}
          </dl>

          {r.voided && (
            <p className="mt-5 rounded-lg bg-red-100 px-4 py-3 text-sm text-red-800">
              This receipt has been voided{r.void_reason ? `: ${r.void_reason}` : '.'}
            </p>
          )}

          <footer className="mt-8 border-t border-charcoal/15 pt-4 text-center text-xs text-charcoal/60">
            <p>Jazakum Allahu khayran for your generosity.</p>
            <p className="mt-1">This is a computer-generated receipt.</p>
          </footer>
        </article>
      )}
    </div>
  )
}
