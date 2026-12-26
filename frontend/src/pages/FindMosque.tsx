import { useEffect, useState, type FormEvent } from 'react'
import { MapPin, Search } from 'lucide-react'
import { ErrorBox } from '../components/ui'
import { api } from '../services/api'
import type { DirectoryMosque, MyMosque } from '../types'

export default function FindMosque() {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<DirectoryMosque[] | null>(null)
  const [statuses, setStatuses] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    api<MyMosque[]>('/api/mosques/mine')
      .then((items) => setStatuses(Object.fromEntries(items.map((i) => [i.mosque.id, i.status]))))
      .catch(() => undefined)
  }, [])

  async function onSearch(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    if (q.trim().length < 2) {
      setError('Type at least 2 letters of the mosque name or city')
      return
    }
    try {
      setResults(await api<DirectoryMosque[]>(`/api/mosques/directory?q=${encodeURIComponent(q.trim())}`))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed')
    }
  }

  async function join(id: string) {
    setError('')
    setNotice('')
    setBusy(id)
    try {
      await api(`/api/mosques/${id}/join`, { method: 'POST' })
      setStatuses((s) => ({ ...s, [id]: 'pending' }))
      setNotice('Request sent. The mosque administrator will review it.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the request')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-2xl p-6 md:p-10">
      <h1 className="font-display text-3xl text-gold">Find a mosque</h1>
      <p className="mt-1 mb-6 text-sm text-sage">Search by name or city, then ask to join. An administrator approves each request.</p>

      <form onSubmit={onSearch} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Mosque name or city"
          aria-label="Search mosques"
          className="min-w-0 flex-1 rounded-xl border border-sage/25 bg-midnight-green px-4 py-3 text-ivory placeholder:text-sage/40 focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold"
        />
        <button className="inline-flex items-center gap-2 rounded-xl bg-gold px-5 font-semibold text-forest-dark hover:bg-gold-muted">
          <Search size={18} /> Search
        </button>
      </form>

      <div className="mt-4 space-y-3">
        <ErrorBox message={error} />
        {notice && <div role="status" className="rounded-xl border border-gold/30 bg-gold/10 px-4 py-3 text-sm text-gold">{notice}</div>}
      </div>

      {results && results.length === 0 && (
        <p className="mt-6 text-sm text-sage">No mosque found. Try another spelling or city.</p>
      )}

      <div className="mt-6 space-y-3">
        {results?.map((m) => {
          const st = statuses[m.id]
          return (
            <div key={m.id} className="flex items-center justify-between gap-3 rounded-2xl border border-gold/15 bg-emerald-deep p-4">
              <div className="min-w-0">
                <h2 className="truncate font-display text-lg">{m.name}</h2>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-sage">
                  <MapPin size={14} /> {[m.city, m.country].filter(Boolean).join(', ') || 'Location not set'}
                </p>
              </div>
              {st === 'active' && <span className="rounded-full bg-gold/15 px-3 py-1 text-xs text-gold">Member</span>}
              {st === 'pending' && <span className="rounded-full bg-sage/15 px-3 py-1 text-xs text-sage">Request pending</span>}
              {st === 'suspended' && <span className="rounded-full bg-red-900/40 px-3 py-1 text-xs text-red-200">Suspended</span>}
              {!st && (
                <button
                  onClick={() => join(m.id)}
                  disabled={busy === m.id}
                  className="shrink-0 rounded-xl bg-gold px-4 py-2 text-sm font-semibold text-forest-dark hover:bg-gold-muted disabled:opacity-60"
                >
                  {busy === m.id ? 'Sending...' : 'Ask to join'}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
