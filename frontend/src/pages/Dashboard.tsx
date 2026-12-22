import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPin, Plus } from 'lucide-react'
import PrayerPanel from '../components/PrayerPanel'
import { ErrorBox } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'
import type { MyMosque } from '../types'

export default function Dashboard() {
  const { user } = useAuth()
  const [items, setItems] = useState<MyMosque[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api<MyMosque[]>('/api/mosques/mine')
      .then(setItems)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
  }, [])

  const selected = items?.find((i) => i.mosque.id === selectedId) ?? items?.[0]

  return (
    <div>
      <section className="hero-bg relative px-6 pt-14 pb-14 md:px-10">
        <div className="pattern absolute inset-0" />
        <div className="relative">
          <p className="text-sm text-gold">Assalamu Alaikum</p>
          <h1 className="mt-1 font-display text-3xl md:text-4xl">{user?.full_name}</h1>
          <p className="mt-2 text-sage">{selected ? selected.mosque.name : 'Your mosques and communities'}</p>
        </div>
      </section>

      <section className="relative -mt-8 space-y-8 px-6 pb-10 md:px-10">
        <ErrorBox message={error} />

        {items === null && !error && <div className="h-72 animate-pulse rounded-2xl bg-emerald-deep" />}

        {selected && <PrayerPanel key={selected.mosque.id} mosque={selected.mosque} role={selected.role} />}

        {items?.length === 0 && (
          <div className="rounded-2xl border border-dashed border-gold/30 bg-emerald-deep/60 p-8 text-center">
            <h2 className="font-display text-xl text-gold">No mosque yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-sage">
              Register your mosque to manage prayer times, donations and events. You will become its administrator.
            </p>
            <Link to="/mosques/new" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gold px-5 py-3 font-semibold text-forest-dark hover:bg-gold-muted">
              <Plus size={18} /> Register a mosque
            </Link>
          </div>
        )}

        {items && items.length > 0 && (
          <div>
            <h2 className="mb-3 font-display text-xl text-gold">Your mosques</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map(({ mosque, role, status }) => (
                <button
                  key={mosque.id}
                  onClick={() => setSelectedId(mosque.id)}
                  className={`rounded-2xl border p-5 text-left transition ${
                    selected?.mosque.id === mosque.id ? 'border-gold bg-gold/10' : 'border-gold/15 bg-emerald-deep hover:border-gold/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-lg text-ivory">{mosque.name}</h3>
                    <span className="shrink-0 rounded-full bg-gold/15 px-3 py-1 text-xs font-medium text-gold capitalize">
                      {role.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-sm text-sage">
                    <MapPin size={14} />
                    {[mosque.city, mosque.country].filter(Boolean).join(', ') || 'Location not set'}
                  </p>
                  <p className="mt-3 text-xs text-sage/70 capitalize">
                    Mosque: {mosque.status} · Membership: {status}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
