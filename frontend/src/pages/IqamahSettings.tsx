import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button, ErrorBox } from '../components/ui'
import { api } from '../services/api'
import type { Mosque } from '../types'

interface Setting {
  prayer: string
  iqamah_offset_minutes: number | null
  iqamah_fixed_time: string | null
}

type Mode = 'none' | 'offset' | 'fixed'
interface Row {
  mode: Mode
  value: string
  saved: boolean
}

const PRAYERS = [
  { key: 'fajr', label: 'Fajr' },
  { key: 'dhuhr', label: 'Dhuhr' },
  { key: 'asr', label: 'Asr' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isha', label: 'Isha' },
  { key: 'jumuah', label: "Jumu'ah (Friday, replaces Dhuhr)" },
]

const emptyRows = (): Record<string, Row> =>
  Object.fromEntries(PRAYERS.map((p) => [p.key, { mode: 'none' as Mode, value: '', saved: false }]))

const control =
  'rounded-xl border border-sage/25 bg-midnight-green px-3 py-2.5 text-ivory focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold'

export default function IqamahSettings() {
  const { mosqueId } = useParams()
  const navigate = useNavigate()
  const [mosque, setMosque] = useState<Mosque | null>(null)
  const [rows, setRows] = useState<Record<string, Row>>(emptyRows)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([
      api<Mosque>(`/api/mosques/${mosqueId}`),
      api<Setting[]>(`/api/mosques/${mosqueId}/prayer-schedule`),
    ])
      .then(([m, settings]) => {
        setMosque(m)
        const next = emptyRows()
        for (const s of settings) {
          if (s.iqamah_offset_minutes !== null) {
            next[s.prayer] = { mode: 'offset', value: String(s.iqamah_offset_minutes), saved: true }
          } else if (s.iqamah_fixed_time) {
            next[s.prayer] = { mode: 'fixed', value: s.iqamah_fixed_time.slice(0, 5), saved: true }
          }
        }
        setRows(next)
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false))
  }, [mosqueId])

  const update = (key: string, patch: Partial<Row>) =>
    setRows((r) => ({ ...r, [key]: { ...r[key], ...patch } }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const items: { prayer: string; iqamah_offset_minutes?: number; iqamah_fixed_time?: string }[] = []
    for (const p of PRAYERS) {
      const row = rows[p.key]
      if (row.mode === 'none' || row.value === '') continue
      if (row.mode === 'offset') {
        const n = Number(row.value)
        if (!Number.isInteger(n) || n < 0 || n > 120) {
          setError(`${p.label}: minutes must be a whole number from 0 to 120`)
          return
        }
        items.push({ prayer: p.key, iqamah_offset_minutes: n })
      } else {
        items.push({ prayer: p.key, iqamah_fixed_time: `${row.value}:00` })
      }
    }
    if (items.length === 0) {
      setError('Set at least one iqamah time')
      return
    }
    setBusy(true)
    try {
      await api(`/api/mosques/${mosqueId}/prayer-schedule`, { method: 'PUT', body: { items } })
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl p-6 md:p-10">
      <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-sage hover:text-gold">
        <ArrowLeft size={16} /> Back
      </Link>
      <h1 className="font-display text-3xl text-gold">Iqamah times</h1>
      <p className="mt-1 mb-6 text-sm text-sage">
        {mosque ? mosque.name : 'Loading...'} · Choose how each congregation time is set: a number of minutes after the
        adhan, or a fixed clock time.
      </p>

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-emerald-deep" />
      ) : (
        <form onSubmit={onSubmit} className="space-y-3 rounded-2xl border border-gold/15 bg-emerald-deep p-5">
          <ErrorBox message={error} />
          {PRAYERS.map((p) => {
            const row = rows[p.key]
            return (
              <div key={p.key} className="grid items-center gap-2 sm:grid-cols-[1fr_auto_auto]">
                <span className="font-medium">{p.label}</span>
                <select
                  aria-label={`${p.label} mode`}
                  value={row.mode}
                  onChange={(e) => update(p.key, { mode: e.target.value as Mode, value: '' })}
                  className={control}
                >
                  {!row.saved && <option value="none">Not set</option>}
                  <option value="offset">Minutes after adhan</option>
                  <option value="fixed">Fixed time</option>
                </select>
                {row.mode === 'offset' && (
                  <input
                    aria-label={`${p.label} minutes`}
                    type="number"
                    min={0}
                    max={120}
                    value={row.value}
                    onChange={(e) => update(p.key, { value: e.target.value })}
                    placeholder="e.g. 20"
                    className={`${control} w-28`}
                  />
                )}
                {row.mode === 'fixed' && (
                  <input
                    aria-label={`${p.label} time`}
                    type="time"
                    value={row.value}
                    onChange={(e) => update(p.key, { value: e.target.value })}
                    className={`${control} w-36`}
                  />
                )}
                {row.mode === 'none' && <span className="hidden w-28 sm:block" />}
              </div>
            )
          })}
          <p className="pt-1 text-xs text-sage/70">
            A time that is already saved can be changed here but not cleared yet.
          </p>
          <Button type="submit" disabled={busy} className="mt-2">
            {busy ? 'Saving...' : 'Save iqamah times'}
          </Button>
        </form>
      )}
    </div>
  )
}
