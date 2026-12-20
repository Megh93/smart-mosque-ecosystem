import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import { Button, ErrorBox, Field } from '../components/ui'
import { useAuth } from '../context/AuthContext'

export default function Register() {
  const { user, register } = useAuth()
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await register({ ...form, phone: form.phone || undefined })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Create your account" subtitle="Join your mosque community or register a new mosque.">
      <form onSubmit={onSubmit} className="space-y-4">
        <ErrorBox message={error} />
        <Field label="Full name" required minLength={2} value={form.full_name} onChange={set('full_name')} />
        <Field label="Email" type="email" required value={form.email} onChange={set('email')} />
        <Field label="Phone (optional)" type="tel" value={form.phone} onChange={set('phone')} />
        <Field label="Password (min 8 characters)" type="password" required minLength={8} value={form.password} onChange={set('password')} />
        <Button type="submit" disabled={busy}>{busy ? 'Creating account...' : 'Create account'}</Button>
      </form>
      <p className="mt-6 text-center text-sm text-sage">
        Already registered? <Link to="/login" className="font-medium text-gold hover:underline">Sign in</Link>
      </p>
    </AuthShell>
  )
}
