import type { ReactNode } from 'react'
import { Moon } from 'lucide-react'

export default function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      <div className="hero-bg relative flex h-56 flex-col justify-end p-6 lg:h-auto lg:p-14">
        <div className="pattern absolute inset-0" />
        <div className="relative">
          <div className="mb-3 flex items-center gap-2 text-gold">
            <Moon size={22} />
            <span className="text-sm font-semibold tracking-widest uppercase">Smart Mosque</span>
          </div>
          <h1 className="font-display text-3xl leading-tight lg:text-5xl">
            One platform for your mosque and its community
          </h1>
          <p className="mt-3 hidden max-w-md text-sage lg:block">
            Prayer times, donations, events and volunteers, managed in one trusted place.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md rounded-2xl border border-gold/20 bg-emerald-deep p-7 shadow-2xl shadow-black/30">
          <h2 className="font-display text-2xl text-gold">{title}</h2>
          <p className="mt-1 mb-6 text-sm text-sage">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  )
}
