import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import { Button, ErrorBox, Field } from '../components/ui'
import { api } from '../services/api'
import { AMOUNT_RE, money, shortDate } from '../utils/finance'
import type { Campaign, Mosque, MyMosque } from '../types'

const STATUS_TITLE: Record<Campaign['status'], string> = {
  active: 'Active campaigns',
  draft: 'Drafts (only visible to administrators and treasurers)',
  closed: 'Closed campaigns',
}

export default function Campaigns() {
  const { mosqueId } = useParams()
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null)
  const [canManage, setCanManage] = useState(false)
  const [currency, setCurrency] = useState('BDT')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [f, setF] = useState({ title: '', description: '', target: '', start: '', end: '', status: 'draft' })

  const load = useCallback(async () => {
    try {
      const [c, mine, m] = await Promise.all([
        api<Campaign[]>(`/api/mosques/${mosqueId}/campaigns`),
        api<MyMosque[]>('/api/mosques/mine'),
        api<Mosque>(`/api/mosques/${mosqueId}`),
      ])
      setCampaigns(c)
      setCurrency(m.currency ?? 'BDT')
      const role = mine.find((i) => i.mosque.id === mosqueId)?.role
      setCanManage(role === 'mosque_admin' || role === 'treasurer')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load')
    }
  }, [mosqueId])

  useEffect(() => {
    load()
  }, [load])

  async function setStatus(id: string, status: Campaign['status']) {
    setBusyId(id)
    setError('')
    try {
      await api(`/api/mosques/${mosqueId}/campaigns/${id}`, { method: 'PATCH', body: { status } })
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the campaign')
    } finally {
      setBusyId(null)
    }
  }

  async function create(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (f.target && (!AMOUNT_RE.test(f.target) || Number(f.target) <= 0)) {
      setError('Target must be an amount greater than 0, with at most 2 decimal places')
      return
    }
    if (f.start && f.end && f.end < f.start) {
      setError('The end date cannot be before the start date')
      return
    }
    setSaving(true)
    try {
      await api(`/api/mosques/${mosqueId}/campaigns`, {
        method: 'POST',
        body: {
          title: f.title,
          description: f.description || undefined,
          target_amount: f.target || undefined,
          start_date: f.start || undefined,
          end_date: f.end || undefined,
          status: f.status,
        },
      })
      setShowForm(false)
      setF({ title: '', description: '', target: '', start: '', end: '', status: 'draft' })
      setNotice('Campaign created')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the campaign')
    } finally {
      setSaving(false)
    }
  }

  const groups = (['active', 'draft', 'closed'] as const).map((s) => ({
    status: s,
    items: campaigns?.filter((c) => c.status === s) ?? [],
  }))

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 md:p-10">
      <div>
        <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-sage hover:text-gold">
          <ArrowLeft size={16} /> Back
        </Link>
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-3xl text-gold">Campaigns</h1>
          {canManage && (
            <button onClick={() => { setShowForm((v) => !v); setNotice('') }} className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2.5 text-sm font-semibold text-forest-dark hover:bg-gold-muted">
              <Plus size={16} /> New campaign
            </button>
          )}
        </div>
        <p className="mt-1 text-sm text-sage">Fundraising goals of the mosque and how much has been raised so far.</p>
      </div>

      <ErrorBox message={error} />
      {notice && <div role="status" className="rounded-xl border border-gold/30 bg-gold/10 px-4 py-3 text-sm text-gold">{notice}</div>}

      {showForm && (
        <form onSubmit={create} className="space-y-4 rounded-2xl border border-gold/25 bg-emerald-deep p-5">
          <h2 className="font-display text-xl text-gold">New campaign</h2>
          <Field label="Title" required minLength={3} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-sage">Description (optional)</span>
            <textarea
              rows={3}
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
              className="w-full rounded-xl border border-sage/25 bg-midnight-green px-4 py-3 text-ivory focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Target amount (optional)" inputMode="decimal" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} />
            <Field label="Start date" type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
            <Field label="End date" type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-sage">Status</span>
            <select
              value={f.status}
              onChange={(e) => setF({ ...f, status: e.target.value })}
              className="w-full rounded-xl border border-sage/25 bg-midnight-green px-4 py-3 text-ivory focus:border-gold focus:outline-none"
            >
              <option value="draft">Draft (members cannot see it yet)</option>
              <option value="active">Active (open for donations)</option>
            </select>
          </label>
          <div className="flex gap-3">
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Create campaign'}</Button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-sage/30 px-5 text-sage hover:text-ivory">Cancel</button>
          </div>
        </form>
      )}

      {!campaigns && !error && <div className="h-40 animate-pulse rounded-2xl bg-emerald-deep" />}
      {campaigns && campaigns.length === 0 && (
        <p className="text-sm text-sage">No campaigns yet.{canManage ? ' Create the first one with “New campaign”.' : ''}</p>
      )}

      {groups.map(
        (g) =>
          g.items.length > 0 && (
            <section key={g.status} className="space-y-3">
              <h2 className="font-display text-xl text-gold">{STATUS_TITLE[g.status]}</h2>
              {g.items.map((c) => {
                const pct = Math.min(100, c.percent ?? 0)
                return (
                  <article key={c.id} className="rounded-2xl border border-gold/15 bg-emerald-deep p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display text-lg">{c.title}</h3>
                      <span className="shrink-0 rounded-full bg-gold/15 px-3 py-1 text-xs text-gold capitalize">{c.status}</span>
                    </div>
                    {c.description && <p className="mt-1 text-sm text-sage">{c.description}</p>}

                    <div className="mt-4">
                      <div className="flex items-end justify-between text-sm">
                        <span className="text-xl font-semibold tabular-nums">{money(c.raised, currency)}</span>
                        <span className="text-sage">
                          {c.target_amount ? `of ${money(c.target_amount, currency)}` : 'raised so far'}
                        </span>
                      </div>
                      {c.target_amount && (
                        <>
                          <div
                            className="mt-2 h-2.5 overflow-hidden rounded-full bg-midnight-green"
                            role="progressbar"
                            aria-valuenow={Math.round(pct)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`${c.title} progress`}
                          >
                            <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${pct}%` }} />
                          </div>
                          <p className="mt-1 text-xs text-sage">
                            {(c.percent ?? 0) >= 100 ? 'Target reached' : `${c.percent ?? 0}% of the target`}
                          </p>
                        </>
                      )}
                    </div>

                    {(c.start_date || c.end_date) && (
                      <p className="mt-2 text-xs text-sage/80">
                        {c.start_date && `From ${shortDate(c.start_date)}`} {c.end_date && `until ${shortDate(c.end_date)}`}
                      </p>
                    )}

                    {canManage && (
                      <div className="mt-3 flex gap-2">
                        {c.status === 'draft' && (
                          <button disabled={busyId === c.id} onClick={() => setStatus(c.id, 'active')} className="rounded-lg bg-gold px-3 py-2 text-sm font-medium text-forest-dark hover:bg-gold-muted disabled:opacity-60">Make active</button>
                        )}
                        {c.status === 'active' && (
                          <button disabled={busyId === c.id} onClick={() => setStatus(c.id, 'closed')} className="rounded-lg border border-sage/30 px-3 py-2 text-sm text-sage hover:text-ivory disabled:opacity-60">Close campaign</button>
                        )}
                        {c.status === 'closed' && (
                          <button disabled={busyId === c.id} onClick={() => setStatus(c.id, 'active')} className="rounded-lg border border-sage/30 px-3 py-2 text-sm text-sage hover:text-ivory disabled:opacity-60">Reopen</button>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
            </section>
          ),
      )}
    </div>
  )
}
