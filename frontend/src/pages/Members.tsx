import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { ErrorBox } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'
import type { Member, Role } from '../types'

const ROLES: { key: Role; label: string }[] = [
  { key: 'mosque_admin', label: 'Administrator' },
  { key: 'imam', label: 'Imam' },
  { key: 'treasurer', label: 'Treasurer' },
  { key: 'volunteer', label: 'Volunteer' },
  { key: 'general_user', label: 'Community member' },
]
type Tab = 'pending' | 'active' | 'suspended'
const TABS: { key: Tab; label: string }[] = [
  { key: 'pending', label: 'Requests' },
  { key: 'active', label: 'Active' },
  { key: 'suspended', label: 'Suspended' },
]
const EMPTY: Record<Tab, string> = {
  pending: 'No pending requests.',
  active: 'No active members.',
  suspended: 'No suspended members.',
}

const select =
  'rounded-lg border border-sage/25 bg-midnight-green px-2.5 py-2 text-sm text-ivory focus:border-gold focus:outline-none'
const btn = 'rounded-lg px-3 py-2 text-sm font-medium transition disabled:opacity-60'

export default function Members() {
  const { mosqueId } = useParams()
  const { user } = useAuth()
  const [members, setMembers] = useState<Member[] | null>(null)
  const [tabState, setTab] = useState<Tab | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [approveRole, setApproveRole] = useState<Record<string, Role>>({})

  const load = useCallback(
    () =>
      api<Member[]>(`/api/mosques/${mosqueId}/members`)
        .then(setMembers)
        .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load')),
    [mosqueId],
  )
  useEffect(() => {
    load()
  }, [load])

  async function run(id: string, action: () => Promise<unknown>) {
    setBusy(id)
    setError('')
    setConfirmId(null)
    try {
      await action()
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusy(null)
    }
  }

  const base = `/api/mosques/${mosqueId}/members`
  const count = (t: Tab) => members?.filter((m) => m.status === t).length ?? 0
  const tab: Tab = tabState ?? (count('pending') > 0 ? 'pending' : 'active')
  const rows = members?.filter((m) => m.status === tab) ?? []

  return (
    <div className="mx-auto max-w-3xl p-6 md:p-10">
      <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-sage hover:text-gold">
        <ArrowLeft size={16} /> Back
      </Link>
      <h1 className="font-display text-3xl text-gold">Members</h1>
      <p className="mt-1 mb-5 text-sm text-sage">Approve join requests and manage roles. A mosque always keeps at least one administrator.</p>

      <div className="mb-4 flex gap-2 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${
              tab === t.key ? 'bg-gold text-forest-dark' : 'bg-emerald-deep text-sage hover:text-ivory'
            }`}
          >
            {t.label} ({count(t.key)})
          </button>
        ))}
      </div>

      <ErrorBox message={error} />
      {!members && !error && <div className="h-40 animate-pulse rounded-2xl bg-emerald-deep" />}
      {members && rows.length === 0 && <p className="mt-4 text-sm text-sage">{EMPTY[tab]}</p>}

      <div className="mt-3 space-y-3">
        {rows.map((m) => {
          const me = m.user_id === user?.id
          const disabled = busy === m.id
          return (
            <div key={m.id} className="rounded-2xl border border-gold/15 bg-emerald-deep p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {m.full_name} {me && <span className="ml-1 text-xs text-gold">(you)</span>}
                  </p>
                  <p className="truncate text-sm text-sage">{m.email}</p>
                </div>
                {m.status !== 'pending' && (
                  <span className="rounded-full bg-gold/15 px-3 py-1 text-xs text-gold">
                    {ROLES.find((r) => r.key === m.role)?.label}
                  </span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {m.status === 'pending' && (
                  <>
                    <select
                      aria-label={`Role for ${m.full_name}`}
                      className={select}
                      value={approveRole[m.id] ?? 'general_user'}
                      onChange={(e) => setApproveRole((r) => ({ ...r, [m.id]: e.target.value as Role }))}
                    >
                      {ROLES.map((r) => (
                        <option key={r.key} value={r.key}>{r.label}</option>
                      ))}
                    </select>
                    <button
                      disabled={disabled}
                      onClick={() =>
                        run(m.id, () =>
                          api(`${base}/${m.id}/approve`, { method: 'POST', body: { role: approveRole[m.id] ?? 'general_user' } }),
                        )
                      }
                      className={`${btn} bg-gold text-forest-dark hover:bg-gold-muted`}
                    >
                      Approve
                    </button>
                    <button
                      disabled={disabled}
                      onClick={() => run(m.id, () => api(`${base}/${m.id}/reject`, { method: 'POST' }))}
                      className={`${btn} border border-sage/30 text-sage hover:text-ivory`}
                    >
                      Reject
                    </button>
                  </>
                )}

                {m.status === 'active' && (
                  <>
                    <select
                      aria-label={`Change role of ${m.full_name}`}
                      className={select}
                      value={m.role}
                      disabled={disabled}
                      onChange={(e) => run(m.id, () => api(`${base}/${m.id}`, { method: 'PATCH', body: { role: e.target.value } }))}
                    >
                      {ROLES.map((r) => (
                        <option key={r.key} value={r.key}>{r.label}</option>
                      ))}
                    </select>
                    <button
                      disabled={disabled}
                      onClick={() => run(m.id, () => api(`${base}/${m.id}`, { method: 'PATCH', body: { status: 'suspended' } }))}
                      className={`${btn} border border-sage/30 text-sage hover:text-ivory`}
                    >
                      Suspend
                    </button>
                  </>
                )}

                {m.status === 'suspended' && (
                  <button
                    disabled={disabled}
                    onClick={() => run(m.id, () => api(`${base}/${m.id}`, { method: 'PATCH', body: { status: 'active' } }))}
                    className={`${btn} bg-gold text-forest-dark hover:bg-gold-muted`}
                  >
                    Reactivate
                  </button>
                )}

                {m.status !== 'pending' &&
                  (confirmId === m.id ? (
                    <>
                      <button
                        disabled={disabled}
                        onClick={() => run(m.id, () => api(`${base}/${m.id}`, { method: 'DELETE' }))}
                        className={`${btn} bg-red-900/60 text-red-100 hover:bg-red-900`}
                      >
                        Yes, remove
                      </button>
                      <button onClick={() => setConfirmId(null)} className={`${btn} text-sage`}>Cancel</button>
                    </>
                  ) : (
                    <button onClick={() => setConfirmId(m.id)} className={`${btn} ml-auto text-red-300 hover:text-red-200`}>
                      Remove
                    </button>
                  ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
