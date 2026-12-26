import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Activity, ArrowLeft, Clock, Settings, Users } from 'lucide-react'
import { ErrorBox } from '../components/ui'
import { ApiError, api } from '../services/api'
import type { DashboardData, DayTimes } from '../types'

const ROLES = [
  { key: 'mosque_admin', label: 'Administrators' },
  { key: 'imam', label: 'Imams' },
  { key: 'treasurer', label: 'Treasurers' },
  { key: 'volunteer', label: 'Volunteers' },
  { key: 'general_user', label: 'Community members' },
]

const PRAYER_LABEL: Record<string, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  jumuah: "Jumu'ah",
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
}

function timeAgo(iso: string): string {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000
  if (Math.abs(diff) > 30 * 86400) {
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  }
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ]
  for (const [unit, secs] of units) {
    if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit)
  }
  return 'just now'
}

function clock(iso: string, timeZone: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
}

export default function AdminDashboard() {
  const { mosqueId } = useParams()
  const [data, setData] = useState<DashboardData | null>(null)
  const [times, setTimes] = useState<DayTimes | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api<DashboardData>(`/api/mosques/${mosqueId}/dashboard`)
      .then(setData)
      .catch((e) =>
        setError(
          e instanceof ApiError && e.status === 404
            ? 'You do not have access to this mosque’s admin dashboard.'
            : e instanceof Error
              ? e.message
              : 'Failed to load',
        ),
      )
    api<DayTimes>(`/api/mosques/${mosqueId}/prayer-times`)
      .then(setTimes)
      .catch(() => setTimes(null))
  }, [mosqueId])

  const total = data?.members.total_active ?? 0

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 md:p-10">
      <div>
        <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-sage hover:text-gold">
          <ArrowLeft size={16} /> Back
        </Link>
        <p className="text-sm text-gold">Admin dashboard</p>
        <h1 className="font-display text-3xl">{data ? data.mosque_name : 'Loading...'}</h1>
      </div>

      <ErrorBox message={error} />
      {!data && !error && <div className="h-64 animate-pulse rounded-2xl bg-emerald-deep" />}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-gold/15 bg-emerald-deep p-5">
              <div className="flex items-center justify-between text-sage">
                <span className="text-sm">Active members</span>
                <Users size={18} />
              </div>
              <p className="mt-2 text-4xl font-semibold tabular-nums">{data.members.total_active}</p>
            </div>
            <div className="rounded-2xl border border-gold/15 bg-emerald-deep p-5">
              <div className="flex items-center justify-between text-sage">
                <span className="text-sm">Pending requests</span>
                <Clock size={18} />
              </div>
              <p className="mt-2 text-4xl font-semibold tabular-nums">{data.members.pending}</p>
              {data.members.suspended > 0 && (
                <p className="mt-1 text-xs text-sage">{data.members.suspended} suspended</p>
              )}
            </div>
            <div className="rounded-2xl border border-gold/15 bg-emerald-deep p-5">
              <div className="flex items-center justify-between text-sage">
                <span className="text-sm">Mosque status</span>
                <Activity size={18} />
              </div>
              <p className="mt-2 text-2xl font-semibold text-gold capitalize">{data.mosque_status}</p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-gold/15 bg-emerald-deep p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl text-gold">Members by role</h2>
                <Link to={`/mosques/${mosqueId}/members`} className="text-sm text-sage hover:text-gold">
                  {data.members.pending > 0 ? `Manage (${data.members.pending} pending)` : 'Manage members'}
                </Link>
              </div>
              <div className="mt-4 space-y-3">
                {ROLES.map(({ key, label }) => {
                  const n = data.members.by_role[key] ?? 0
                  return (
                    <div key={key}>
                      <div className="flex justify-between text-sm">
                        <span className={n === 0 ? 'text-sage/60' : ''}>{label}</span>
                        <span className="tabular-nums text-sage">{n}</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-midnight-green">
                        <div
                          className="h-full rounded-full bg-gold"
                          style={{ width: total > 0 ? `${(n / total) * 100}%` : '0%' }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-gold/15 bg-emerald-deep p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl text-gold">Today’s prayers</h2>
                <Link to={`/mosques/${mosqueId}/iqamah`} className="inline-flex items-center gap-1.5 text-sm text-sage hover:text-gold">
                  <Settings size={14} /> Settings
                </Link>
              </div>
              {times ? (
                <div className="mt-4 divide-y divide-gold/10">
                  {times.prayers.map((p) => (
                    <div key={p.prayer} className="flex items-center justify-between py-2.5 text-sm">
                      <span className={times.next_prayer?.prayer === p.prayer ? 'font-semibold text-gold' : ''}>
                        {PRAYER_LABEL[p.prayer] ?? p.prayer}
                      </span>
                      <span className="tabular-nums text-sage">
                        {clock(p.adhan_time, times.timezone)}
                        {p.iqamah_time ? ` · Iqamah ${clock(p.iqamah_time, times.timezone)}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-sage">
                  Prayer times are not available yet. Set the mosque location from the home page.
                </p>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-gold/15 bg-emerald-deep p-5">
            <h2 className="font-display text-xl text-gold">Recent activity</h2>
            {data.recent_activity.length === 0 ? (
              <p className="mt-4 text-sm text-sage">No activity yet. Changes made by administrators will appear here.</p>
            ) : (
              <ul className="mt-4 divide-y divide-gold/10">
                {data.recent_activity.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 py-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{a.description}</p>
                      <p className="text-xs text-sage" title={new Date(a.created_at).toLocaleString()}>
                        {a.actor_name ?? 'System'} · {timeAgo(a.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
