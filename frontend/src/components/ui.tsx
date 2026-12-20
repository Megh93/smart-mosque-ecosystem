import type { ButtonHTMLAttributes, InputHTMLAttributes } from 'react'

export function Field({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-sage">{label}</span>
      <input
        {...props}
        className="w-full rounded-xl border border-sage/25 bg-midnight-green px-4 py-3 text-ivory placeholder:text-sage/40 transition focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold"
      />
    </label>
  )
}

export function Button({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`w-full rounded-xl bg-gold px-4 py-3 font-semibold text-forest-dark transition hover:bg-gold-muted active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    />
  )
}

export function ErrorBox({ message }: { message: string }) {
  if (!message) return null
  return (
    <div role="alert" className="rounded-xl border border-red-400/30 bg-red-950/40 px-4 py-3 text-sm text-red-200">
      {message}
    </div>
  )
}
