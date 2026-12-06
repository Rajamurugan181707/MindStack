import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, CopyCheck, GitMerge, Loader2, X } from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import type { DuplicatePair, DuplicateScanResponse } from '../types'
import { PlatformBadge, SimilarityBadge } from '../components/ui/Badges'
import { EmptyState } from '../components/ui/EmptyState'

export function DuplicatesPage() {
  const { notify } = useToast()
  const [threshold, setThreshold] = useState(0.55)
  const [scan, setScan] = useState<DuplicateScanResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [dismissedKeys, setDismissedKeys] = useState<Set<string>>(new Set())
  const [mergingKey, setMergingKey] = useState<string | null>(null)

  const runScan = useCallback(
    async (t: number) => {
      setLoading(true)
      try {
        const res = await api.scanDuplicates(t)
        setScan(res)
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Duplicate scan failed', 'error')
      } finally {
        setLoading(false)
      }
    },
    [notify]
  )

  useEffect(() => {
    const timer = setTimeout(() => runScan(threshold), 180)
    return () => clearTimeout(timer)
  }, [threshold, runScan])

  const pairKey = (p: DuplicatePair) => `${p.entry_a.id}-${p.entry_b.id}`

  const handleMerge = async (pair: DuplicatePair, primaryFirst = true) => {
    const primary = primaryFirst ? pair.entry_a : pair.entry_b
    const secondary = primaryFirst ? pair.entry_b : pair.entry_a
    const key = pairKey(pair)
    setMergingKey(key)
    try {
      await api.mergeDuplicates({
        primary_id: primary.id,
        secondary_id: secondary.id,
        append_secondary_content: true,
        combine_notes: true,
        combine_tags: true,
      })
      notify(`Merged "${secondary.title}" into "${primary.title}".`)
      runScan(threshold)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Merge failed', 'error')
    } finally {
      setMergingKey(null)
    }
  }

  const handleKeepSeparate = (pair: DuplicatePair) => {
    setDismissedKeys((prev) => new Set(prev).add(pairKey(pair)))
    notify('Kept entries separate for this session.', 'info')
  }

  const visiblePairs = (scan?.pairs || []).filter((p) => !dismissedKeys.has(pairKey(p)))

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100 flex items-center gap-2">
            <CopyCheck className="w-5 h-5 text-indigo-400" />
            Semantic Duplicate Detection
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Identify overlapping or duplicate saved AI responses via embedding similarity, inspect common vs. unique info, and merge cleanly.
          </p>
        </div>

        <div className="ms-card px-4 py-2.5 flex items-center gap-3">
          <span className="text-xs text-zinc-400 whitespace-nowrap">Sensitivity</span>
          <input
            type="range"
            min={0.38}
            max={0.92}
            step={0.02}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-28 accent-indigo-500"
          />
          <span className="font-mono text-xs text-indigo-300 w-10 text-right">
            {Math.round(threshold * 100)}%
          </span>
        </div>
      </div>

      {loading ? (
        <div className="ms-card p-14 flex items-center justify-center gap-2 text-sm text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-400" /> Scanning vector embeddings for duplicates...
        </div>
      ) : visiblePairs.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="w-5 h-5 text-emerald-400" />}
          title="No duplicate or highly similar entries detected"
          description={`Scanned ${scan?.scanned_count || 0} active vault entries at ${Math.round(
            threshold * 100
          )}% semantic similarity. Lower the sensitivity slider to inspect looser overlaps.`}
        />
      ) : (
        <div className="space-y-4">
          <div className="text-xs text-zinc-400 flex items-center justify-between">
            <span>
              Found <strong className="text-zinc-100">{visiblePairs.length}</strong> similar{' '}
              {visiblePairs.length === 1 ? 'pair' : 'pairs'} across {scan?.scanned_count} entries
            </span>
            <span className="font-mono text-[11px] text-zinc-500">{scan?.embedding_provider}</span>
          </div>

          {visiblePairs.map((pair) => {
            const key = pairKey(pair)
            const isMerging = mergingKey === key
            return (
              <div key={key} className="ms-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
                  <div className="flex items-center gap-2.5">
                    <SimilarityBadge score={pair.similarity_score} />
                    <span className="text-xs text-zinc-400">Semantic overlap detected</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => handleMerge(pair, true)}
                      disabled={isMerging}
                      className="ms-btn-primary text-xs py-1.5"
                    >
                      {isMerging ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GitMerge className="w-3.5 h-3.5" />}
                      Merge into Entry A
                    </button>
                    <button
                      onClick={() => handleMerge(pair, false)}
                      disabled={isMerging}
                      className="ms-btn-secondary text-xs py-1.5"
                    >
                      Merge into Entry B
                    </button>
                    <button
                      onClick={() => handleKeepSeparate(pair)}
                      className="ms-btn-ghost text-xs py-1.5"
                    >
                      <X className="w-3.5 h-3.5" /> Keep Separate
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="p-4 rounded-xl bg-[#0B0D14] border border-white/[0.06] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono text-indigo-400">ENTRY A</span>
                      <PlatformBadge platform={pair.entry_a.platform} size="xs" />
                    </div>
                    <Link to={`/vault/${pair.entry_a.id}`} className="block text-sm font-semibold text-zinc-100 hover:text-indigo-300">
                      {pair.entry_a.title}
                    </Link>
                    <div className="text-[11px] font-medium text-zinc-400 pt-1">Unique Information in A:</div>
                    <ul className="space-y-1 text-xs text-zinc-400 list-disc pl-4">
                      {pair.unique_to_a.length > 0 ? (
                        pair.unique_to_a.map((u, idx) => <li key={idx}>{u}</li>)
                      ) : (
                        <li>Closely mirrors Entry B.</li>
                      )}
                    </ul>
                  </div>

                  <div className="p-4 rounded-xl bg-[#0B0D14] border border-white/[0.06] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono text-teal-400">ENTRY B</span>
                      <PlatformBadge platform={pair.entry_b.platform} size="xs" />
                    </div>
                    <Link to={`/vault/${pair.entry_b.id}`} className="block text-sm font-semibold text-zinc-100 hover:text-indigo-300">
                      {pair.entry_b.title}
                    </Link>
                    <div className="text-[11px] font-medium text-zinc-400 pt-1">Unique Information in B:</div>
                    <ul className="space-y-1 text-xs text-zinc-400 list-disc pl-4">
                      {pair.unique_to_b.length > 0 ? (
                        pair.unique_to_b.map((u, idx) => <li key={idx}>{u}</li>)
                      ) : (
                        <li>Closely mirrors Entry A.</li>
                      )}
                    </ul>
                  </div>
                </div>

                {pair.common_information.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-indigo-500/[0.06] border border-indigo-500/20 space-y-1.5">
                    <div className="text-xs font-semibold text-indigo-200">Common Overlapping Information</div>
                    <ul className="space-y-1 text-xs text-zinc-300 list-disc pl-4">
                      {pair.common_information.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
