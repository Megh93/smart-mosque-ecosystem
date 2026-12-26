import { LayoutDashboard, LogOut, Moon, PlusCircle, Search } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const items = [
  { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/mosques/find', label: 'Find mosque', icon: Search, end: false },
  { to: '/mosques/new', label: 'Add mosque', icon: PlusCircle, end: false },
]

export default function AppLayout() {
  const { user, logout } = useAuth()

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
      isActive ? 'bg-gold/15 text-gold' : 'text-sage hover:bg-emerald-deep hover:text-ivory'
    }`

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar */}
      <aside className="hidden print:hidden w-64 shrink-0 flex-col border-r border-gold/10 bg-midnight-green p-5 md:flex">
        <div className="mb-8 flex items-center gap-2 text-gold">
          <Moon size={22} />
          <span className="font-display text-lg">Smart Mosque</span>
        </div>
        <nav className="space-y-1">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={linkClass}>
              <Icon size={18} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto border-t border-gold/10 pt-4">
          <p className="truncate text-sm text-ivory">{user?.full_name}</p>
          <p className="truncate text-xs text-sage">{user?.email}</p>
          <button onClick={logout} className="mt-3 flex items-center gap-2 text-sm text-sage hover:text-gold">
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 pb-24 md:pb-0">
        <Outlet />
      </main>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-10 flex print:hidden border-t border-gold/15 bg-midnight-green/95 backdrop-blur md:hidden">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-1 py-3 text-xs ${isActive ? 'text-gold' : 'text-sage'}`
            }
          >
            <Icon size={20} /> {label}
          </NavLink>
        ))}
        <button onClick={logout} className="flex flex-1 flex-col items-center gap-1 py-3 text-xs text-sage">
          <LogOut size={20} /> Sign out
        </button>
      </nav>
    </div>
  )
}
