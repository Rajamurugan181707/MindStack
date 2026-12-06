import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  GitCompareArrows,
  Info,
  Loader2,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import type { ComparisonResult, KnowledgeEntry } from '../types'
import { PlatformBadge, TransparencyNote } from '../components/ui/Badges'
import { EmptyState, formatRelativeDate } from '../components/ui/EmptyState'

export function ComparePage() {
  const [searchParams] = useSearchParams()
  const { notify } = useToast()

  const [entries, setEntries] = useState<KnowledgeEntry[]>([])
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [filterText, setFilterText] = useState('')
  const [comparing, setComparing] = useState(false)
  const [result, setResult] = useState<ComparisonResult | null>(null)
  const [history, setHistory] = useState<
    Array<{ id: number; title: string; knowledge_ids: number[]; ai_mode: string; summary: string; created_at: string }>
  >([])

  useEffect(() => {
    Promise.all([api.listKnowledge({ archived: 'active' }), api.comparisonHistory()])
      .then(([list, hist]) => {
        setEntries(list)
        setHistory(hist)
        const preselected = searchParams.get('ids')
        if (preselected) {
          const parsed = preselected
            .split(',')
            .map(Number)
            .filter((n) => !Number.isNaN(n))
          if (parsed.length >= 2) {
            setSelectedIds(parsed.slice(0, 5))
          }
        }
      })
      .catch(() => {})
  }, [searchParams])

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= 5) {
        notify('You can compare up to 5 responses at once.', 'info')
        return prev
      }
      return [...prev, id]
    })
  }

  const runComparison = async (idsToCompare = selectedIds) => {
    if (idsToCompare.length < 2) {
      notify('Select at least 2 saved AI responses to compare.', 'info')
      return
    }
    setComparing(true)
    try {
      const res = await api.compareEntries({ knowledge_ids: idsToCompare, save_comparison: true })
      setResult(res)
      api.comparisonHistory().then(setHistory).catch(() => {})
      notify('Cross-AI comparison complete.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Comparison failed', 'error')
    } finally {
      setComparing(false)
    }
  }

  const deleteHistoryItem = async (id: number) => {
    await api.deleteComparison(id)
    setHistory((prev) => prev.filter((h) => h.id !== id))
    notify('Comparison removed from history', 'info')
  }

  const filteredEntries = entries.filter(
    (e) =>
      !filterText.trim() ||
      e.title.toLowerCase().includes(filterText.toLowerCase()) ||
      (e.platform?.name || '').toLowerCase().includes(filterText.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Cross-AI Response Comparison</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Select 2–5 saved responses from different AI models to analyze similarities, gaps, contradictions, and completeness.
          </p>
        </div>

        <button
          onClick={() => runComparison()}
          disabled={selectedIds.length < 2 || comparing}
          className="ms-btn-primary"
        >
          {comparing ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitCompareArrows className="w-4 h-4" />}
          Compare Selected ({selectedIds.length})
        </button>
      </div>

      {/* Entry Selector */}
      <div className="ms-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs font-medium text-zinc-300">
            Choose entries to compare ({selectedIds.length}/5 selected)
          </div>
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter entries by title or AI platform..."
            className="ms-input sm:w-72 py-1.5 text-xs"
          />
        </div>

        {entries.length < 2 ? (
          <EmptyState
            icon={<GitCompareArrows className="w-5 h-5" />}
            title="Save at least two responses to compare"
            description="Once you have 2 or more AI responses in your vault, select them here to inspect similarities, differences, missing information, and contradictions."
          />
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 max-h-64 overflow-y-auto pr-1">
            {filteredEntries.map((entry) => {
              const selected = selectedIds.includes(entry.id)
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => toggleSelect(entry.id)}
                  className={`text-left p-3 rounded-xl border transition-all space-y-1.5 ${
                    selected
                      ? 'bg-indigo-500/15 border-indigo-500/45 shadow-sm'
                      : 'bg-[#0B0D14] border-white/[0.06] hover:border-white/[0.15]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <PlatformBadge platform={entry.platform} size="xs" />
                    <span className="text-[11px] font-mono text-zinc-500">{entry.word_count}w</span>
                  </div>
                  <div className="text-xs font-semibold text-zinc-100 line-clamp-1">{entry.title}</div>
                  <div className="text-[11px] text-zinc-500 line-clamp-1">{entry.original_response}</div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Comparison Results */}
      {result && (
        <div className="space-y-5">
          {/* Mandatory Verification Disclaimer */}
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-xs font-semibold text-amber-200">
                AI-Generated Comparative Assessment vs. Independently Verified Facts
              </div>
              <p className="text-xs text-amber-200/80 leading-relaxed">{result.verification_notice}</p>
            </div>
          </div>

          {/* Executive Summary */}
          <div className="ms-card p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                {result.title}
              </h2>
              <span className="text-[11px] font-mono text-zinc-500">{result.ai_mode}</span>
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed">{result.summary}</p>
          </div>

          {/* Similarities & Differences */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="ms-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> Similarities &amp; Consensus
              </h3>
              <ul className="space-y-2 text-xs text-zinc-300 leading-relaxed">
                {result.similarities.map((s, i) => (
                  <li key={i} className="p-2.5 rounded-lg bg-emerald-500/[0.05] border border-emerald-500/15">
                    {s}
                  </li>
                ))}
              </ul>
            </div>

            <div className="ms-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-indigo-300 flex items-center gap-2">
                <Info className="w-4 h-4" /> Key Differences
              </h3>
              <ul className="space-y-2 text-xs text-zinc-300 leading-relaxed">
                {result.differences.map((d, i) => (
                  <li key={i} className="p-2.5 rounded-lg bg-indigo-500/[0.05] border border-indigo-500/15">
                    {d}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Completeness & Accuracy Indicators */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="ms-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-zinc-100">Completeness Indicators</h3>
              <div className="space-y-3">
                {result.completeness.map((item) => (
                  <div key={item.entry_id} className="p-3 rounded-lg bg-[#0B0D14] border border-white/[0.06] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-100">
                        {item.platform} {item.title ? `· ${item.title}` : ''}
                      </span>
                      <span className="font-mono text-indigo-300">{item.score}/100</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-teal-400"
                        style={{ width: `${Math.min(100, item.score)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-zinc-400">{item.assessment}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="ms-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-zinc-100">Accuracy &amp; Consistency Indicators (Non-Verified)</h3>
              <div className="space-y-3">
                {result.accuracy_indicators.map((acc) => {
                  const badgeStyle =
                    acc.indicator_level === 'high'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : acc.indicator_level === 'caution'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                  return (
                    <div key={acc.entry_id} className="p-3 rounded-lg bg-[#0B0D14] border border-white/[0.06] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-100">{acc.platform}</span>
                        <span className={`text-[11px] font-mono uppercase px-2 py-0.5 rounded border ${badgeStyle}`}>
                          {acc.indicator_level}
                        </span>
                      </div>
                      <ul className="space-y-1 text-[11px] text-zinc-400 list-disc pl-4">
                        {acc.signals.map((sig, idx) => (
                          <li key={idx}>{sig}</li>
                        ))}
                      </ul>
                      <div className="text-[10px] text-zinc-500 italic">{acc.disclaimer}</div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Missing Information & Contradictions */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="ms-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-zinc-100">Missing Information per Response</h3>
              <div className="space-y-3">
                {result.missing_information.map((m) => (
                  <div key={m.entry_id} className="p-3 rounded-lg bg-[#0B0D14] border border-white/[0.06] space-y-1.5">
                    <div className="text-xs font-semibold text-zinc-200">{m.platform}</div>
                    <ul className="space-y-1 text-xs text-zinc-400 list-disc pl-4">
                      {m.missing_points.map((pt, idx) => (
                        <li key={idx}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="ms-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" /> Potential Contradictions
              </h3>
              {result.contradictions.length === 0 ? (
                <div className="p-4 rounded-lg bg-emerald-500/[0.05] border border-emerald-500/15 text-xs text-emerald-300">
                  No direct textual contradictions or opposing quantitative claims were detected between these responses.
                </div>
              ) : (
                <ul className="space-y-2 text-xs text-amber-200/90">
                  {result.contradictions.map((c, i) => (
                    <li key={i} className="p-3 rounded-lg bg-amber-500/[0.07] border border-amber-500/20 leading-relaxed">
                      {c}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <TransparencyNote mode={result.ai_mode} />
        </div>
      )}

      {/* Past Comparisons */}
      {history.length > 0 && (
        <div className="ms-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-zinc-100">Saved Comparison History</h2>
          <div className="space-y-2">
            {history.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#0B0D14] border border-white/[0.05]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-200 truncate">{h.title}</div>
                  <div className="text-[11px] text-zinc-500 line-clamp-1">{h.summary}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-zinc-500">{formatRelativeDate(h.created_at)}</span>
                  <button
                    onClick={() => {
                      setSelectedIds(h.knowledge_ids)
                      runComparison(h.knowledge_ids)
                    }}
                    className="ms-btn-secondary text-[11px] py-1 px-2.5"
                  >
                    Re-run
                  </button>
                  <button
                    onClick={() => deleteHistoryItem(h.id)}
                    className="p-1.5 text-zinc-500 hover:text-rose-400"
                    aria-label="Delete comparison"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
