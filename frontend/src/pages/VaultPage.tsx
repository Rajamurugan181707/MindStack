import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Archive,
  BookMarked,
  Filter,
  Plus,
  Search,
  Star,
  X,
} from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import type { AIPlatform, Category, Collection, KnowledgeEntry, TagItem } from '../types'
import { KnowledgeCard } from '../components/knowledge/KnowledgeCard'
import { CardSkeleton, EmptyState } from '../components/ui/EmptyState'

export function VaultPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { notify } = useToast()

  const [entries, setEntries] = useState<KnowledgeEntry[]>([])
  const [platforms, setPlatforms] = useState<AIPlatform[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [collections, setCollections] = useState<Collection[]>([])
  const [tags, setTags] = useState<TagItem[]>([])
  const [loading, setLoading] = useState(true)

  const [q, setQ] = useState(searchParams.get('q') || '')
  const [platform, setPlatform] = useState(searchParams.get('platform') || '')
  const [categoryId, setCategoryId] = useState(searchParams.get('category_id') || '')
  const [collectionId, setCollectionId] = useState(searchParams.get('collection_id') || '')
  const [tag, setTag] = useState(searchParams.get('tag') || '')
  const [favouritesOnly, setFavouritesOnly] = useState(searchParams.get('fav') === '1')
  const [archived, setArchived] = useState<'active' | 'archived' | 'all'>('active')
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest')

  const loadMeta = useCallback(async () => {
    try {
      const [p, cat, col, tg] = await Promise.all([
        api.platforms(),
        api.categories(),
        api.collections(),
        api.tags(),
      ])
      setPlatforms(p)
      setCategories(cat)
      setCollections(col)
      setTags(tg)
    } catch {
      // handled gracefully
    }
  }, [])

  const loadEntries = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api.listKnowledge({
        q: q.trim() || undefined,
        platform: platform || undefined,
        category_id: categoryId || undefined,
        collection_id: collectionId || undefined,
        tag: tag || undefined,
        favourites_only: favouritesOnly ? 'true' : undefined,
        archived,
        sort,
      })
      setEntries(data)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load vault', 'error')
    } finally {
      setLoading(false)
    }
  }, [q, platform, categoryId, collectionId, tag, favouritesOnly, archived, sort, notify])

  useEffect(() => {
    loadMeta()
  }, [loadMeta])

  useEffect(() => {
    const timer = setTimeout(() => loadEntries(), 160)
    return () => clearTimeout(timer)
  }, [loadEntries])

  const handleToggleFav = async (id: number) => {
    try {
      const res = await api.toggleFavourite(id)
      setEntries((prev) =>
        prev
          .map((e) => (e.id === id ? { ...e, is_favourite: res.is_favourite } : e))
          .filter((e) => (!favouritesOnly ? true : e.is_favourite))
      )
      notify(res.is_favourite ? 'Added to favourites' : 'Removed from favourites', 'info')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed', 'error')
    }
  }

  const handleToggleArchive = async (id: number) => {
    try {
      const res = await api.toggleArchive(id)
      notify(res.is_archived ? 'Entry archived' : 'Entry restored to vault', 'info')
      loadEntries()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed', 'error')
    }
  }

  const handleDelete = async (id: number) => {
    if (!window.confirm('Permanently delete this saved knowledge entry?')) return
    try {
      await api.deleteKnowledge(id)
      setEntries((prev) => prev.filter((e) => e.id !== id))
      notify('Knowledge entry deleted')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete', 'error')
    }
  }

  const clearFilters = () => {
    setQ('')
    setPlatform('')
    setCategoryId('')
    setCollectionId('')
    setTag('')
    setFavouritesOnly(false)
    setArchived('active')
    setSort('newest')
    setSearchParams({})
  }

  const hasFilters = Boolean(q || platform || categoryId || collectionId || tag || favouritesOnly || archived !== 'active')

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Unified AI Knowledge Vault</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            {entries.length} {entries.length === 1 ? 'entry' : 'entries'} shown · Filter across platforms, categories, collections, and tags.
          </p>
        </div>
        <Link to="/add" className="ms-btn-primary">
          <Plus className="w-4 h-4" />
          Add Knowledge
        </Link>
      </div>

      {/* Filter Bar */}
      <div className="ms-card p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter by title, content, or personal notes..."
              className="ms-input pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="ms-input w-auto text-xs">
              <option value="" className="bg-[#11141D]">All Platforms</option>
              {platforms.map((p) => (
                <option key={p.slug} value={p.slug} className="bg-[#11141D]">
                  {p.name}
                </option>
              ))}
            </select>

            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="ms-input w-auto text-xs">
              <option value="" className="bg-[#11141D]">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#11141D]">
                  {c.name} ({c.entry_count})
                </option>
              ))}
            </select>

            <select value={collectionId} onChange={(e) => setCollectionId(e.target.value)} className="ms-input w-auto text-xs">
              <option value="" className="bg-[#11141D]">All Collections</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#11141D]">
                  {c.name} ({c.entry_count})
                </option>
              ))}
            </select>

            <select value={sort} onChange={(e) => setSort(e.target.value)} className="ms-input w-auto text-xs">
              <option value="newest" className="bg-[#11141D]">Newest first</option>
              <option value="oldest" className="bg-[#11141D]">Oldest first</option>
              <option value="most_viewed" className="bg-[#11141D]">Most accessed</option>
              <option value="recently_accessed" className="bg-[#11141D]">Recently opened</option>
              <option value="title" className="bg-[#11141D]">Title A–Z</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.05]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFavouritesOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                favouritesOnly
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  : 'bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${favouritesOnly ? 'fill-amber-400' : ''}`} />
              Favourites
            </button>

            <button
              onClick={() => setArchived((v) => (v === 'active' ? 'archived' : 'active'))}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                archived === 'archived'
                  ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                  : 'bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              {archived === 'archived' ? 'Viewing Archived' : 'Show Archived'}
            </button>

            {tags.slice(0, 6).map((t) => (
              <button
                key={t.id}
                onClick={() => setTag((curr) => (curr === t.name ? '' : t.name))}
                className={`px-2 py-1 rounded-md text-[11px] font-mono border transition-colors ${
                  tag === t.name
                    ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-200'
                    : 'bg-white/[0.02] border-white/[0.06] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                #{t.name}
              </button>
            ))}
          </div>

          {hasFilters && (
            <button
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
            >
              <X className="w-3.5 h-3.5" /> Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <CardSkeleton count={6} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={hasFilters ? <Filter className="w-5 h-5" /> : <BookMarked className="w-5 h-5 text-indigo-400" />}
          title={hasFilters ? 'No entries match your filters' : 'No saved knowledge yet'}
          description={
            hasFilters
              ? 'Try clearing one or more filters, or run a Semantic Search to match by meaning.'
              : 'Start building your multi-AI knowledge hub by saving responses from ChatGPT, Gemini, Claude, or Perplexity.'
          }
          action={
            hasFilters ? (
              <button onClick={clearFilters} className="ms-btn-secondary">
                Reset Filters
              </button>
            ) : (
              <Link to="/add" className="ms-btn-primary">
                <Plus className="w-4 h-4" /> Save First Response
              </Link>
            )
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => (
            <KnowledgeCard
              key={entry.id}
              entry={entry}
              onToggleFavourite={handleToggleFav}
              onToggleArchive={handleToggleArchive}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  )
}
