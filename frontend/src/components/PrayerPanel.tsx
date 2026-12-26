import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CloudSun, MapPin, MoonStar, Sun, Sunrise, Sunset, type LucideIcon } from 'lucide-react'
import { ApiError, api } from '../services/api'
import type { DayTimes, MyMosque, PrayerEntry } from '../types'

const META: Record<string, { label: string; icon: LucideIcon }> = {
  fajr: { label: 'Fajr', icon: Sunrise },
  dhuhr: { label: 'Dhuhr', icon: Sun },
  jumuah: { label: "Jumu'ah", icon: Sun },
  asr: { label: 'Asr', icon: CloudSun },
  maghrib: { label: 'Maghrib', icon: Sunset },
  isha: { label: 'Isha', icon: MoonStar },
}

function clock(iso: string, timeZone: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
}

function countdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = String(Math.floor(total / 3600)).padStart(2, '0')
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
  const s = String(total % 60).padStart(2, '0')
  return `${h}:${m}:${s}`
}

export default function PrayerPanel({ mosque, role }: { mosque: MyMosque['mosque']; role: MyMosque['role'] }) {
  const [data, setData] = useState<DayTimes | null>(null)
  const [error, setError] = useState<{ status: number; message: string } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [reloadKey, setReloadKey] = useState(0)
  const [locating, setLocating] = useState(false)
  const refetchedFor = useRef('')

  // Load prayer times (again when the mosque changes or a prayer time passes)
  useEffect(() => {
    let cancelled = false
    api<DayTimes>(`/api/mosques/${mosque.id}/prayer-times`)
      .then((d) => {
        if (cancelled) return
        setData(d)
        setError(null)
      })
      .catch((e) => {
        if (cancelled) return
        setData(null)
        setError({
          status: e instanceof ApiError ? e.status : 0,
          message: e instanceof Error ? e.message : 'Failed to load prayer times',
        })
      })
    return () => {
      cancelled = true
    }
  }, [mosque.id, reloadKey])

  // Tick every second for the countdown
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const next = data?.next_prayer ?? null
  const remainingMs = next ? new Date(next.adhan_time).getTime() - now : 0

  // When the countdown reaches zero, load the new "next prayer" once
  useEffect(() => {
    if (next && remainingMs <= 0 && refetchedFor.current !== next.adhan_time) {
      refetchedFor.current = next.adhan_time
      const t = setTimeout(() => setReloadKey((k) => k + 1), 1500)
      return () => clearTimeout(t)
    }
  }, [next, remainingMs])

  const useMyLocation = useCallback(() => {
    if (!navigator.geolocation) return
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await api(`/api/mosques/${mosque.id}`, {
            method: 'PATCH',
            body: { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
          })
          setReloadKey((k) => k + 1)
        } catch (e) {
          setError({ status: 0, message: e instanceof Error ? e.message : 'Could not save location' })
        } finally {
          setLocating(false)
        }
      },
      () => setLocating(false),
      { timeout: 10000 },
    )
  }, [mosque.id])

  if (error) {
    const needsLocation = error.status === 422 && error.message.toLowerCase().includes('latitude')
    return (
      <div className="rounded-2xl border border-gold/25 bg-emerald-deep p-6">
        <h2 className="font-display text-xl text-gold">Prayer times</h2>
        {needsLocation ? (
          <>
            <p className="mt-2 text-sm text-sage">
              Prayer times are calculated from the mosque location, which is not set yet.
            </p>
            {role === 'mosque_admin' ? (
              <button
                onClick={useMyLocation}
                disabled={locating}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2.5 text-sm font-semibold text-forest-dark hover:bg-gold-muted disabled:opacity-60"
              >
                <MapPin size={16} /> {locating ? 'Getting location...' : 'Use my current location'}
              </button>
            ) : (
              <p className="mt-3 text-sm text-sage/80">Ask the mosque administrator to set the location.</p>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm text-red-200">{error.message}</p>
        )}
      </div>
    )
  }

  if (!data) return <div className="h-72 animate-pulse rounded-2xl bg-emerald-deep" />

  const tz = data.timezone
  const nextKey = next?.prayer
  const isNextToday = next ? next.adhan_time.slice(0, 10) === data.date : false

  return (
    <div className="space-y-4">
      {next && (
        <div className="relative overflow-hidden rounded-2xl border border-gold/30 bg-emerald-deep p-6 shadow-xl shadow-black/30">
          <div className="pattern absolute inset-0 opacity-60" />
          <div className="relative">
            <p className="text-xs font-medium tracking-widest text-gold uppercase">Next prayer</p>
            <div className="mt-1 flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-4xl">{(META[next.prayer] ?? { label: next.prayer }).label}</h2>
                <p className="mt-1 text-sm text-sage">
                  {isNextToday ? 'Today' : 'Tomorrow'} · Adhan {clock(next.adhan_time, tz)}
                  {next.iqamah_time && ` · Iqamah ${clock(next.iqamah_time, tz)}`}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono text-3xl tracking-tight text-gold tabular-nums">{countdown(remainingMs)}</p>
                <p className="text-xs text-sage">remaining</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {data.prayers.map((p: PrayerEntry) => {
          const meta = META[p.prayer] ?? { label: p.prayer, icon: Sun }
          const Icon = meta.icon
          const active = isNextToday && p.prayer === nextKey
          return (
            <div
              key={p.prayer}
              className={`rounded-2xl border p-4 transition ${
                active ? 'border-gold bg-gold/10' : 'border-gold/15 bg-emerald-deep'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-medium">{meta.label}</span>
                <Icon size={18} className={active ? 'text-gold' : 'text-sage'} />
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums">{clock(p.adhan_time, tz)}</p>
              <p className="mt-1 text-xs text-sage">
                {p.iqamah_time ? `Iqamah ${clock(p.iqamah_time, tz)}` : 'Iqamah not set'}
              </p>
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap gap-3">
          {(role === 'mosque_admin' || role === 'imam') && (
            <Link
              to={`/mosques/${mosque.id}/iqamah`}
              className="inline-flex items-center gap-2 rounded-xl border border-gold/40 px-4 py-2 text-sm font-medium text-gold transition hover:bg-gold/10"
            >
              Prayer settings
            </Link>
          )}
          {(role === 'mosque_admin' || role === 'treasurer') && (
            <Link
              to={`/mosques/${mosque.id}/finance`}
              className="inline-flex items-center gap-2 rounded-xl border border-gold/40 px-4 py-2 text-sm font-medium text-gold transition hover:bg-gold/10"
            >
              Finance
            </Link>
          )}
          {role === 'mosque_admin' && (
            <Link
              to={`/mosques/${mosque.id}/members`}
              className="inline-flex items-center gap-2 rounded-xl border border-gold/40 px-4 py-2 text-sm font-medium text-gold transition hover:bg-gold/10"
            >
              Members
            </Link>
          )}
          {role === 'mosque_admin' && (
            <Link
              to={`/mosques/${mosque.id}/admin`}
              className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2 text-sm font-semibold text-forest-dark transition hover:bg-gold-muted"
            >
              Admin dashboard
            </Link>
          )}
          <Link
            to={`/mosques/${mosque.id}/campaigns`}
            className="inline-flex items-center gap-2 rounded-xl border border-gold/40 px-4 py-2 text-sm font-medium text-gold transition hover:bg-gold/10"
          >
            Campaigns
          </Link>
          <Link
            to={`/mosques/${mosque.id}/my-donations`}
            className="inline-flex items-center gap-2 rounded-xl border border-gold/40 px-4 py-2 text-sm font-medium text-gold transition hover:bg-gold/10"
          >
            My donations
          </Link>
        </div>

      <p className="text-xs text-sage/70">
        Sunrise {clock(data.sunrise, tz)} · {data.calculation_method} / {data.asr_school}. {data.note}
      </p>
    </div>
  )
}
