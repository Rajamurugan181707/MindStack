import React, { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  BookMarked,
  Bot,
  CopyCheck,
  FolderKanban,
  GitCompareArrows,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Network,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { QuickSaveModal } from '../ui/QuickSaveModal'

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/vault', label: 'Knowledge Vault', icon: BookMarked },
      { to: '/add', label: 'Add Knowledge', icon: Plus },
      { to: '/collections', label: 'Collections', icon: FolderKanban },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/assistant', label: 'AI Assistant', icon: Bot },
      { to: '/search', label: 'Semantic Search', icon: Search },
      { to: '/compare', label: 'AI Comparison', icon: GitCompareArrows },
      { to: '/connections', label: 'Connections', icon: Network },
      { to: '/duplicates', label: 'Duplicates', icon: CopyCheck },
    ],
  },
  {
    label: 'Insights',
    items: [
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
]

export function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [quickSaveOpen, setQuickSaveOpen] = useState(false)
  const [topSearch, setTopSearch] = useState('')

  const handleTopSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!topSearch.trim()) return
    navigate(`/search?q=${encodeURIComponent(topSearch.trim())}`)
    setTopSearch('')
  }

  const initials = (user?.full_name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-14 px-4 flex items-center justify-between border-b border-white/[0.06]">
        <Link to="/dashboard" className="flex items-center gap-2.5 group">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-glow">
            <Layers className="w-4 h-4 text-white" />
          </div>
          <span className="font-semibold text-[15px] tracking-tight text-zinc-100">MindStack</span>
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-zinc-400 hover:text-zinc-100 p-1"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-3 pt-3">
        <button
          onClick={() => {
            setMobileOpen(false)
            setQuickSaveOpen(true)
          }}
          className="w-full ms-btn-primary py-2 text-xs font-medium justify-center"
        >
          <Plus className="w-3.5 h-3.5" />
          Quick Save Response
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-2.5 mb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all ${
                        isActive
                          ? 'bg-indigo-500/15 text-indigo-200 border border-indigo-500/25'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-white/[0.06]">
        <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg bg-white/[0.02] border border-white/[0.05]">
          <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-xs font-semibold text-indigo-200 shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-zinc-200 truncate">{user?.full_name}</div>
            <div className="text-[11px] text-zinc-500 truncate">{user?.email}</div>
          </div>
          <button
            onClick={() => {
              logout()
              navigate('/')
            }}
            title="Sign out"
            className="text-zinc-500 hover:text-rose-400 p-1 rounded-md hover:bg-white/[0.05] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#08090C] text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 bg-[#0B0D14] border-r border-white/[0.06] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-[#0B0D14] border-r border-white/[0.08] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 bg-[#08090C]/85 backdrop-blur-xl border-b border-white/[0.06] px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden text-zinc-400 hover:text-zinc-100 p-1.5 rounded-lg hover:bg-white/[0.05]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <form onSubmit={handleTopSearch} className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={topSearch}
                onChange={(e) => setTopSearch(e.target.value)}
                placeholder="Semantic search across your saved AI knowledge..."
                className="w-full bg-[#0F121A] border border-white/[0.07] rounded-lg pl-9 pr-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/15 transition-all"
              />
            </form>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setQuickSaveOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-zinc-200 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-indigo-400" />
              Quick Save
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet context={{ openQuickSave: () => setQuickSaveOpen(true) }} />
        </main>
      </div>

      <QuickSaveModal open={quickSaveOpen} onClose={() => setQuickSaveOpen(false)} />
    </div>
  )
}
