import { Link } from 'react-router-dom'
import { Archive, Eye, Folder, Lock, Star, Trash2 } from 'lucide-react'
import type { KnowledgeEntry } from '../../types'
import { CategoryBadge, PlatformBadge } from '../ui/Badges'
import { formatRelativeDate } from '../ui/EmptyState'

interface KnowledgeCardProps {
  entry: KnowledgeEntry
  onToggleFavourite?: (id: number) => void
  onToggleArchive?: (id: number) => void
  onDelete?: (id: number) => void
  compact?: boolean
}

export function KnowledgeCard({
  entry,
  onToggleFavourite,
  onToggleArchive,
  onDelete,
  compact = false,
}: KnowledgeCardProps) {
  return (
    <div className="ms-card-interactive p-4 sm:p-5 flex flex-col justify-between gap-3 group">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <PlatformBadge platform={entry.platform} size="xs" />
            {entry.category && <CategoryBadge category={entry.category} isAi={entry.ai_categorized} />}
            {entry.is_private && (
              <span
                title="Private entry — excluded from external LLM calls"
                className="inline-flex items-center gap-1 text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded"
              >
                <Lock className="w-2.5 h-2.5" />
                Private
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onToggleFavourite && (
              <button
                onClick={() => onToggleFavourite(entry.id)}
                title={entry.is_favourite ? 'Remove favourite' : 'Add to favourites'}
                className={`p-1.5 rounded-lg transition-colors ${
                  entry.is_favourite
                    ? 'text-amber-400 bg-amber-400/10'
                    : 'text-zinc-500 hover:text-amber-300 hover:bg-white/[0.05]'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${entry.is_favourite ? 'fill-amber-400' : ''}`} />
              </button>
            )}
            {onToggleArchive && (
              <button
                onClick={() => onToggleArchive(entry.id)}
                title={entry.is_archived ? 'Restore from archive' : 'Archive entry'}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition-colors"
              >
                <Archive className="w-3.5 h-3.5" />
              </button>
            )}
            {onDelete && (
              <button
                onClick={() => onDelete(entry.id)}
                title="Delete entry"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <Link to={`/vault/${entry.id}`} className="block space-y-1.5">
          <h3 className="text-[15px] font-semibold text-zinc-100 group-hover:text-indigo-300 transition-colors line-clamp-2 leading-snug">
            {entry.title}
          </h3>
          {!compact && (
            <p className="text-xs text-zinc-400 line-clamp-3 leading-relaxed">
              {entry.original_response}
            </p>
          )}
        </Link>
      </div>

      <div className="space-y-2.5 pt-2 border-t border-white/[0.05]">
        {entry.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {entry.tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="text-[11px] font-mono text-zinc-400 bg-white/[0.03] border border-white/[0.06] px-2 py-0.5 rounded"
              >
                #{tag}
              </span>
            ))}
            {entry.tags.length > 4 && (
              <span className="text-[11px] text-zinc-500 px-1 py-0.5">+{entry.tags.length - 4}</span>
            )}
          </div>
        )}

        <div className="flex items-center justify-between text-[11px] text-zinc-500">
          <div className="flex items-center gap-3">
            <span>{formatRelativeDate(entry.created_at)}</span>
            <span className="inline-flex items-center gap-1">
              <Eye className="w-3 h-3" />
              {entry.view_count}
            </span>
            <span className="font-mono">{entry.word_count}w</span>
          </div>
          {entry.collection_name && (
            <span className="inline-flex items-center gap-1 text-zinc-400 truncate max-w-[130px]">
              <Folder className="w-3 h-3 text-indigo-400 shrink-0" />
              <span className="truncate">{entry.collection_name}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
