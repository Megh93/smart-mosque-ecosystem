import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPin, Plus, Search } from 'lucide-react'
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

  const selected =
    items?.find((i) => i.mosque.id === selectedId) ?? items?.find((i) => i.status === 'active') ?? items?.[0]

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

        {selected?.status === 'active' && (
          <PrayerPanel key={selected.mosque.id} mosque={selected.mosque} role={selected.role} />
        )}
        {selected?.status === 'pending' && (
          <div className="rounded-2xl border border-gold/25 bg-emerald-deep p-6">
            <h2 className="font-display text-xl text-gold">Waiting for approval</h2>
            <p className="mt-2 text-sm text-sage">
              Your request to join {selected.mosque.name} has been sent. You will see prayer times and mosque
              updates here as soon as an administrator approves it.
            </p>
          </div>
        )}
        {selected?.status === 'suspended' && (
          <div className="rounded-2xl border border-red-400/30 bg-red-950/30 p-6">
            <h2 className="font-display text-xl text-red-200">Membership suspended</h2>
            <p className="mt-2 text-sm text-red-100/80">
              Your membership of {selected.mosque.name} is suspended. Please contact the mosque administrator.
            </p>
          </div>
        )}

        {items?.length === 0 && (
          <div className="rounded-2xl border border-dashed border-gold/30 bg-emerald-deep/60 p-8 text-center">
            <h2 className="font-display text-xl text-gold">No mosque yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-sage">
              Register your mosque to manage prayer times, donations and events. You will become its administrator.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link to="/mosques/find" className="inline-flex items-center gap-2 rounded-xl bg-gold px-5 py-3 font-semibold text-forest-dark hover:bg-gold-muted">
                <Search size={18} /> Find my mosque
              </Link>
              <Link to="/mosques/new" className="inline-flex items-center gap-2 rounded-xl border border-gold/40 px-5 py-3 font-semibold text-gold hover:bg-gold/10">
                <Plus size={18} /> Register a mosque
              </Link>
            </div>
          </div>
        )}

        {items && items.length > 0 && (
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-xl text-gold">Your mosques</h2>
              <Link to="/mosques/find" className="text-sm text-sage hover:text-gold">Find another mosque</Link>
            </div>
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
                    Mosque: {mosque.status} · Membership: {status === 'pending' ? 'waiting for approval' : status}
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
