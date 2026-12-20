import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, ErrorBox, Field } from '../components/ui'
import { api } from '../services/api'

export default function RegisterMosque() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', address: '', city: '', country: 'Bangladesh', contact_phone: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api('/api/mosques', {
        method: 'POST',
        body: {
          name: form.name,
          address: form.address || null,
          city: form.city || null,
          country: form.country || null,
          contact_phone: form.contact_phone || null,
        },
      })
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register mosque')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl p-6 md:p-10">
      <h1 className="font-display text-3xl text-gold">Register a mosque</h1>
      <p className="mt-1 mb-6 text-sm text-sage">You will become the administrator of this mosque.</p>
      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-gold/15 bg-emerald-deep p-6">
        <ErrorBox message={error} />
        <Field label="Mosque name" required minLength={3} value={form.name} onChange={set('name')} />
        <Field label="Address" value={form.address} onChange={set('address')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="City" value={form.city} onChange={set('city')} />
          <Field label="Country" value={form.country} onChange={set('country')} />
        </div>
        <Field label="Contact phone" type="tel" value={form.contact_phone} onChange={set('contact_phone')} />
        <Button type="submit" disabled={busy}>{busy ? 'Registering...' : 'Register mosque'}</Button>
      </form>
    </div>
  )
}
