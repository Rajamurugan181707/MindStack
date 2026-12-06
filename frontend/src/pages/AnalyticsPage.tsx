import { useEffect, useState } from 'react'
import { BarChart3, Loader2 } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../api/client'
import type { AnalyticsData } from '../types'
import { EmptyState, formatRelativeDate } from '../components/ui/EmptyState'

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .analytics()
      .then(setData)
      .finally(() => setLoading(false))
  }, [])

  if (loading || !data) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-sm text-zinc-400">
        <Loader2 className="w-4 h-4 animate-spin text-indigo-400" /> Loading knowledge analytics...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100 flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-indigo-400" />
          Knowledge Analytics
        </h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Deep usage insights across your saved AI platforms, topics, semantic searches, and reading activity.
        </p>
      </div>

      {/* Overview Metric Strip */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Active Entries', value: data.overview.total_active },
          { label: 'Total Words', value: data.overview.total_words.toLocaleString() },
          { label: 'Avg Words / Note', value: data.overview.avg_words_per_entry },
          { label: 'Semantic Searches', value: data.overview.total_searches },
          { label: 'AI Auto-Categorised', value: `${data.overview.ai_categorized_ratio}%` },
        ].map((m) => (
          <div key={m.label} className="ms-card p-4 space-y-1">
            <div className="text-xs text-zinc-400">{m.label}</div>
            <div className="text-xl font-semibold font-mono text-zinc-100">{m.value}</div>
          </div>
        ))}
      </div>

      {data.overview.total_active === 0 ? (
        <EmptyState
          icon={<BarChart3 className="w-5 h-5" />}
          title="Analytics populate as you save knowledge"
          description="Add AI responses from ChatGPT, Gemini, Claude, or Perplexity to visualize platform depth, category coverage, and search activity."
        />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {/* 14-day Activity */}
            <div className="ms-card p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">14-Day Knowledge &amp; Search Activity</h2>
                <p className="text-xs text-zinc-500">Entries saved vs. semantic queries run</p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.timeline}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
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
                    <Bar dataKey="saved" name="Saved Entries" fill="#6366F1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="searches" name="Semantic Searches" fill="#14B8A6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Category Breakdown */}
            <div className="ms-card p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">Entries by Topic Category</h2>
                <p className="text-xs text-zinc-500">Distribution of your structured knowledge base</p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.categories.slice(0, 8)} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} stroke="#52525B" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis type="category" dataKey="name" stroke="#A1A1AA" fontSize={11} tickLine={false} axisLine={false} width={120} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#11141E',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Entries" radius={[0, 4, 4, 0]}>
                      {data.categories.slice(0, 8).map((c) => (
                        <Cell key={c.name} fill={c.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Platform Depth Table & Top Tags */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="ms-card p-5 lg:col-span-2 space-y-3">
              <h2 className="text-sm font-semibold text-zinc-100">AI Platform Breakdown</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-zinc-500">
                      <th className="py-2 font-medium">Platform</th>
                      <th className="py-2 font-medium text-right">Entries</th>
                      <th className="py-2 font-medium text-right">Total Words</th>
                      <th className="py-2 font-medium text-right">Avg Length</th>
                      <th className="py-2 font-medium text-right">Views</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {data.platforms.map((p) => (
                      <tr key={p.slug} className="text-zinc-300">
                        <td className="py-2.5 font-medium flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                          {p.name}
                        </td>
                        <td className="py-2.5 text-right font-mono">{p.count}</td>
                        <td className="py-2.5 text-right font-mono">{p.total_words.toLocaleString()}</td>
                        <td className="py-2.5 text-right font-mono">{p.avg_words}w</td>
                        <td className="py-2.5 text-right font-mono">{p.total_views}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="ms-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-zinc-100">Most Frequent Tags</h2>
              <div className="flex flex-wrap gap-1.5">
                {data.top_tags.map((t) => (
                  <span
                    key={t.name}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.03] border border-white/[0.07] text-xs font-mono text-zinc-300"
                  >
                    #{t.name}
                    <span className="text-[10px] text-indigo-400">{t.count}</span>
                  </span>
                ))}
              </div>

              {data.recent_searches.length > 0 && (
                <div className="pt-4 border-t border-white/[0.06] space-y-2">
                  <div className="text-xs font-semibold text-zinc-300">Recent Semantic Queries</div>
                  {data.recent_searches.slice(0, 5).map((s) => (
                    <div key={s.id} className="flex items-center justify-between text-[11px] text-zinc-400 gap-2">
                      <span className="truncate">{s.query}</span>
                      <span className="text-zinc-500 shrink-0">{formatRelativeDate(s.created_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
