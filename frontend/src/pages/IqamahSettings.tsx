import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Minus, Plus } from 'lucide-react'
import { Button, ErrorBox } from '../components/ui'
import { api } from '../services/api'
import type { DayTimes, Mosque } from '../types'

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
const ADJUSTABLE = PRAYERS.filter((p) => p.key !== 'jumuah')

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

  // Adhan adjustment state
  const [adj, setAdj] = useState<Record<string, string>>({})
  const [base, setBase] = useState<Record<string, number> | null>(null)
  const [tz, setTz] = useState('Asia/Dhaka')
  const [adjError, setAdjError] = useState('')
  const [adjMsg, setAdjMsg] = useState('')
  const [adjBusy, setAdjBusy] = useState(false)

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
        const a: Record<string, string> = {}
        for (const [k, v] of Object.entries(m.time_adjustments ?? {})) a[k] = String(v)
        setAdj(a)
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false))

    // Calculated times (without the saved adjustment) for the live preview
    api<DayTimes>(`/api/mosques/${mosqueId}/prayer-times`)
      .then((d) => {
        const loaded = d.adjustments ?? {}
        const b: Record<string, number> = {}
        for (const p of ADJUSTABLE) {
          const entry = d.prayers.find((e) => e.prayer === p.key || (p.key === 'dhuhr' && e.prayer === 'jumuah'))
          if (entry) b[p.key] = new Date(entry.adhan_time).getTime() - (loaded[p.key] ?? 0) * 60000
        }
        setBase(b)
        setTz(d.timezone)
      })
      .catch(() => setBase(null))
  }, [mosqueId])

  const update = (key: string, patch: Partial<Row>) =>
    setRows((r) => ({ ...r, [key]: { ...r[key], ...patch } }))

  const clock = (ms: number) =>
    new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz })

  const adjValue = (key: string) => (adj[key] === undefined || adj[key] === '' ? 0 : Number(adj[key]))

  function bump(key: string, delta: number) {
    const n = Math.max(-30, Math.min(30, (Number.isInteger(adjValue(key)) ? adjValue(key) : 0) + delta))
    setAdj((a) => ({ ...a, [key]: String(n) }))
    setAdjMsg('')
  }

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

  async function onSaveAdjustments(e: FormEvent) {
    e.preventDefault()
    setAdjError('')
    setAdjMsg('')
    const payload: Record<string, number> = {}
    for (const p of ADJUSTABLE) {
      const n = adjValue(p.key)
      if (!Number.isInteger(n) || n < -30 || n > 30) {
        setAdjError(`${p.label}: use a whole number from -30 to 30`)
        return
      }
      if (n !== 0) payload[p.key] = n
    }
    setAdjBusy(true)
    try {
      await api(`/api/mosques/${mosqueId}`, { method: 'PATCH', body: { time_adjustments: payload } })
      setAdjMsg('Saved. Prayer times on the dashboard now use these adjustments.')
    } catch (err) {
      setAdjError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setAdjBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8 p-6 md:p-10">
      <div>
        <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-sage hover:text-gold">
          <ArrowLeft size={16} /> Back
        </Link>
        <h1 className="font-display text-3xl text-gold">Prayer settings</h1>
        <p className="mt-1 text-sm text-sage">{mosque ? mosque.name : 'Loading...'}</p>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-emerald-deep" />
      ) : (
        <>
          <section>
            <h2 className="font-display text-xl">Iqamah times</h2>
            <p className="mt-1 mb-3 text-sm text-sage">
              Choose how each congregation time is set: minutes after the adhan, or a fixed clock time.
            </p>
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
              <p className="pt-1 text-xs text-sage/70">A time that is already saved can be changed here but not cleared yet.</p>
              <Button type="submit" disabled={busy} className="mt-2">
                {busy ? 'Saving...' : 'Save iqamah times'}
              </Button>
            </form>
          </section>

          <section>
            <h2 className="font-display text-xl">Adhan time adjustment</h2>
            <p className="mt-1 mb-3 text-sm text-sage">
              Adhan times are calculated from the mosque location and can differ from your local timetable by a few
              minutes. Shift each prayer by up to 30 minutes earlier (-) or later (+) so it matches your timetable.
              Only the mosque administrator can save this.
            </p>
            <form onSubmit={onSaveAdjustments} className="space-y-3 rounded-2xl border border-gold/15 bg-emerald-deep p-5">
              <ErrorBox message={adjError} />
              {adjMsg && (
                <div role="status" className="rounded-xl border border-gold/30 bg-gold/10 px-4 py-3 text-sm text-gold">
                  {adjMsg}
                </div>
              )}
              {!base && (
                <p className="text-xs text-sage/70">
                  Set the mosque location on the dashboard to see calculated times here.
                </p>
              )}
              {ADJUSTABLE.map((p) => {
                const n = adjValue(p.key)
                const ok = Number.isInteger(n) && n >= -30 && n <= 30
                const shown = base && base[p.key] !== undefined && ok ? clock(base[p.key] + n * 60000) : '—'
                return (
                  <div key={p.key} className="flex items-center gap-3">
                    <span className="w-24 font-medium">{p.label}</span>
                    <button
                      type="button"
                      aria-label={`${p.label} 1 minute earlier`}
                      onClick={() => bump(p.key, -1)}
                      className="rounded-lg border border-sage/25 p-2 text-sage hover:border-gold hover:text-gold"
                    >
                      <Minus size={16} />
                    </button>
                    <input
                      aria-label={`${p.label} adjustment in minutes`}
                      type="number"
                      min={-30}
                      max={30}
                      value={adj[p.key] ?? ''}
                      onChange={(e) => {
                        setAdj((a) => ({ ...a, [p.key]: e.target.value }))
                        setAdjMsg('')
                      }}
                      placeholder="0"
                      className={`${control} w-20 text-center`}
                    />
                    <button
                      type="button"
                      aria-label={`${p.label} 1 minute later`}
                      onClick={() => bump(p.key, 1)}
                      className="rounded-lg border border-sage/25 p-2 text-sage hover:border-gold hover:text-gold"
                    >
                      <Plus size={16} />
                    </button>
                    <span className="ml-auto text-sm tabular-nums text-sage">{shown}</span>
                  </div>
                )
              })}
              <Button type="submit" disabled={adjBusy} className="mt-2">
                {adjBusy ? 'Saving...' : 'Save adjustments'}
              </Button>
            </form>
          </section>
        </>
      )}
    </div>
  )
}
