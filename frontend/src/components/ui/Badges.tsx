import { Sparkles, ShieldCheck } from 'lucide-react'
import type { AIPlatform, Category } from '../../types'

export function PlatformBadge({
  platform,
  name,
  color,
  size = 'sm',
}: {
  platform?: AIPlatform | null
  name?: string
  color?: string
  size?: 'xs' | 'sm'
}) {
  const label = platform?.name || name || 'Other AI'
  const dotColor = platform?.color || color || '#8B5CF6'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] font-medium text-zinc-200 ${
        size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
      }`}
    >
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
      {label}
    </span>
  )
}

export function CategoryBadge({
  category,
  name,
  color,
  isAi,
}: {
  category?: Category | null
  name?: string
  color?: string
  isAi?: boolean
}) {
  const label = category?.name || name || 'Uncategorized'
  const hex = category?.color || color || '#818CF8'
  const showAi = isAi ?? category?.is_ai_generated ?? false
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium border"
      style={{
        backgroundColor: `${hex}14`,
        borderColor: `${hex}33`,
        color: '#E4E4E7',
      }}
    >
      {showAi && <Sparkles className="w-3 h-3 text-indigo-400" />}
      {label}
    </span>
  )
}

export function SimilarityBadge({ score }: { score: number }) {
  const pct = Math.round(score * 100)
  const tone =
    pct >= 75
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      : pct >= 45
      ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
      : 'bg-zinc-500/15 text-zinc-300 border-white/10'
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[11px] font-medium ${tone}`}>
      {pct}% match
    </span>
  )
}

export function TransparencyNote({ mode, message }: { mode: string; message?: string }) {
  const isFallback = mode.includes('local') || mode.includes('fallback')
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-xs text-zinc-400">
      <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${isFallback ? 'text-amber-400' : 'text-emerald-400'}`} />
      <div className="space-y-0.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-zinc-200">AI Engine:</span>
          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white/[0.05] text-zinc-300">{mode}</span>
        </div>
        {message && <p className="leading-relaxed text-zinc-400">{message}</p>}
      </div>
    </div>
  )
}
