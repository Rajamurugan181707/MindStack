import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import {
  Activity,
  ArrowUpRight,
  BookMarked,
  Bot,
  Eye,
  FolderKanban,
  GitCompareArrows,
  Plus,
  Search,
  Sparkles,
  Star,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import type { DashboardSummary } from '../types'
import { CategoryBadge, PlatformBadge, TransparencyNote } from '../components/ui/Badges'
import { CardSkeleton, EmptyState, formatRelativeDate } from '../components/ui/EmptyState'

interface OutletCtx {
  openQuickSave: () => void
}

export function DashboardPage() {
  const { user } = useAuth()
  const { openQuickSave } = useOutletContext<OutletCtx>()
  const navigate = useNavigate()
  const [data, setData] = useState<DashboardSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')

  const load = () => {
    setLoading(true)
    api
      .dashboardSummary()
      .then(setData)
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) return
    navigate(`/search?q=${encodeURIComponent(query.trim())}`)
  }

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 bg-white/[0.06] rounded-lg animate-pulse" />
        <CardSkeleton count={6} />
      </div>
    )
  }

  const statCards = [
    {
      label: 'Saved AI Responses',
      value: data.stats.total_saved,
      sub: `${data.stats.total_words.toLocaleString()} words indexed`,
      icon: BookMarked,
      accent: 'text-indigo-400',
    },
    {
      label: 'Knowledge Collections',
      value: data.stats.total_collections,
      sub: `${data.stats.total_categories} active categories`,
      icon: FolderKanban,
      accent: 'text-teal-400',
    },
    {
      label: 'Favourites',
      value: data.stats.total_favourites,
      sub: `${data.stats.total_views} total note opens`,
      icon: Star,
      accent: 'text-amber-400',
    },
    {
      label: 'AI Comparisons',
      value: data.stats.total_comparisons,
      sub: `${data.stats.total_archived} archived entries`,
      icon: GitCompareArrows,
      accent: 'text-violet-400',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Welcome back, {user?.full_name.split(' ')[0]}
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Your centralized multi-AI knowledge workspace and semantic intelligence hub.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button onClick={openQuickSave} className="ms-btn-primary">
            <Plus className="w-4 h-4" />
            Quick Save
          </button>
          <Link to="/assistant" className="ms-btn-secondary">
            <Bot className="w-4 h-4 text-indigo-400" />
            Ask AI Assistant
          </Link>
        </div>
      </div>

      {/* Inline Natural Semantic Search Bar */}
      <form onSubmit={handleSearch} className="ms-card p-2 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-indigo-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Search naturally — e.g., "Find my explanation about machine learning" or "React patterns"'
            className="w-full bg-transparent pl-10 pr-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none"
          />
        </div>
        <button type="submit" className="ms-btn-primary py-2 text-xs">
          Semantic Search
        </button>
      </form>

      {/* KPI Row */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon
          return (
            <div key={card.label} className="ms-card p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-400 font-medium">{card.label}</span>
                <Icon className={`w-4 h-4 ${card.accent}`} />
              </div>
              <div className="text-2xl font-semibold tracking-tight font-mono text-zinc-100">
                {card.value}
              </div>
              <div className="text-[11px] text-zinc-500">{card.sub}</div>
            </div>
          )
        })}
      </div>

      {/* Visual Analytics Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 7-day Velocity */}
        <div className="ms-card p-5 lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">Knowledge Capture Velocity</h2>
              <p className="text-xs text-zinc-500">Saved AI responses over the last 7 days</p>
            </div>
            <Link to="/analytics" className="text-xs text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1">
              Full Analytics <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.weekly_trend}>
                <defs>
                  <linearGradient id="msVelocity" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" stroke="#52525B" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} stroke="#52525B" fontSize={11} tickLine={false} axisLine={false} width={28} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#11141E',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="saved"
                  stroke="#818CF8"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#msVelocity)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* AI Platform Distribution */}
        <div className="ms-card p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">AI Platform Distribution</h2>
            <p className="text-xs text-zinc-500">Breakdown by source model</p>
          </div>
          {data.platform_distribution.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-zinc-500 text-center px-4">
              Save your first AI response to see your platform distribution chart.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.platform_distribution}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={38}
                      outerRadius={60}
                      paddingAngle={3}
                    >
                      {data.platform_distribution.map((p) => (
                        <Cell key={p.slug} fill={p.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#11141E',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5">
                {data.platform_distribution.map((p) => (
                  <div key={p.slug} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-zinc-300">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                      {p.name}
                    </span>
                    <span className="font-mono text-zinc-400">{p.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recently Added & Most Frequently Accessed */}
      {data.stats.total_saved === 0 ? (
        <EmptyState
          icon={<Sparkles className="w-5 h-5 text-indigo-400" />}
          title="Your Knowledge Vault is empty"
          description="Save your first response from ChatGPT, Google Gemini, Claude, or Perplexity—or upload a PDF/Markdown document—to unlock semantic search, RAG Q&A, comparisons, and knowledge maps."
          action={
            <div className="flex items-center gap-2.5">
              <button onClick={openQuickSave} className="ms-btn-primary">
                <Plus className="w-4 h-4" /> Quick Save Now
              </button>
              <Link to="/add" className="ms-btn-secondary">
                Upload Document
              </Link>
            </div>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Recently Added */}
          <div className="ms-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">Recently Added</h2>
              <Link to="/vault" className="text-xs text-indigo-400 hover:text-indigo-300">
                View all
              </Link>
            </div>
            <div className="space-y-2.5">
              {data.recently_added.map((entry) => (
                <Link
                  key={entry.id}
                  to={`/vault/${entry.id}`}
                  className="block p-3 rounded-lg bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.05] transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <PlatformBadge platform={entry.platform} size="xs" />
                    <span className="text-[11px] text-zinc-500">{formatRelativeDate(entry.created_at)}</span>
                  </div>
                  <div className="text-xs font-medium text-zinc-100 line-clamp-1">{entry.title}</div>
                  {entry.category && <CategoryBadge category={entry.category} isAi={entry.ai_categorized} />}
                </Link>
              ))}
            </div>
          </div>

          {/* Most Frequently Accessed */}
          <div className="ms-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">Most Accessed Notes</h2>
              <Link to="/vault?sort=most_viewed" className="text-xs text-indigo-400 hover:text-indigo-300">
                Explore
              </Link>
            </div>
            <div className="space-y-2.5">
              {data.most_accessed.map((entry) => (
                <Link
                  key={entry.id}
                  to={`/vault/${entry.id}`}
                  className="block p-3 rounded-lg bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.05] transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <PlatformBadge platform={entry.platform} size="xs" />
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-400">
                      <Eye className="w-3 h-3 text-indigo-400" />
                      {entry.view_count} views
                    </span>
                  </div>
                  <div className="text-xs font-medium text-zinc-100 line-clamp-1">{entry.title}</div>
                  <p className="text-[11px] text-zinc-500 line-clamp-1">{entry.original_response}</p>
                </Link>
              ))}
            </div>
          </div>

          {/* Recent Activity */}
          <div className="ms-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">Recent Activity</h2>
              <Activity className="w-4 h-4 text-zinc-500" />
            </div>
            {data.recent_activity.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No activity logged yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.recent_activity.slice(0, 6).map((act) => (
                  <div
                    key={act.id}
                    className="flex items-start justify-between gap-3 py-2 border-b border-white/[0.04] last:border-0"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-zinc-200 font-medium capitalize">
                        {act.action.replace(/_/g, ' ')}
                      </div>
                      {act.entity_title && (
                        <div className="text-[11px] text-zinc-500 truncate">{act.entity_title}</div>
                      )}
                    </div>
                    <span className="text-[11px] text-zinc-500 shrink-0">
                      {formatRelativeDate(act.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Transparent AI Engine Status */}
      <TransparencyNote
        mode={`${data.ai_status.llm_provider} · embeddings: ${data.ai_status.embedding_provider}`}
        message={data.ai_status.transparency_message}
      />
    </div>
  )
}
