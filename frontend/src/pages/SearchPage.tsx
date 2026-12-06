import React, { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Clock, Loader2, Search, Sparkles, Trash2 } from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import type { AIPlatform, Category, Collection, SearchHistoryItem, SemanticSearchResponse } from '../types'
import { CategoryBadge, PlatformBadge, SimilarityBadge } from '../components/ui/Badges'
import { EmptyState, formatRelativeDate } from '../components/ui/EmptyState'

const EXAMPLE_QUERIES = [
  'Find the explanation about machine learning I saved',
  'Show my previous notes about cricket analytics',
  'Find all saved information related to React projects',
]

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { notify } = useToast()

  const [query, setQuery] = useState(searchParams.get('q') || '')
  const [platform, setPlatform] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [collectionId, setCollectionId] = useState('')
  const [platforms, setPlatforms] = useState<AIPlatform[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [collections, setCollections] = useState<Collection[]>([])
  const [history, setHistory] = useState<SearchHistoryItem[]>([])
  const [result, setResult] = useState<SemanticSearchResponse | null>(null)
  const [searching, setSearching] = useState(false)

  const loadHistory = useCallback(() => {
    api.searchHistory().then(setHistory).catch(() => {})
  }, [])

  const runSearch = useCallback(
    async (qText: string) => {
      const clean = qText.trim()
      if (clean.length < 2) return
      setSearching(true)
      try {
        const res = await api.semanticSearch({
          query: clean,
          platform_slug: platform || undefined,
          category_id: categoryId ? Number(categoryId) : undefined,
          collection_id: collectionId ? Number(collectionId) : undefined,
          limit: 15,
        })
        setResult(res)
        loadHistory()
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Semantic search failed', 'error')
      } finally {
        setSearching(false)
      }
    },
    [platform, categoryId, collectionId, loadHistory, notify]
  )

  useEffect(() => {
    Promise.all([api.platforms(), api.categories(), api.collections()])
      .then(([p, cat, col]) => {
        setPlatforms(p)
        setCategories(cat)
        setCollections(col)
      })
      .catch(() => {})
    loadHistory()
  }, [loadHistory])

  useEffect(() => {
    const initial = searchParams.get('q')
    if (initial && initial.trim().length >= 2) {
      setQuery(initial)
      runSearch(initial)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) return
    setSearchParams({ q: query.trim() })
    runSearch(query)
  }

  const handleClearHistory = async () => {
    await api.clearSearchHistory()
    setHistory([])
    notify('Search history cleared', 'info')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Semantic Vector Search</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Search naturally by meaning across all your saved AI responses using dense semantic embeddings.
        </p>
      </div>

      {/* Search Box */}
      <form onSubmit={handleSubmit} className="ms-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-indigo-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Ask naturally, e.g. "Find the explanation about machine learning I saved last month"'
              className="ms-input pl-10"
            />
          </div>
          <button type="submit" disabled={searching} className="ms-btn-primary px-5">
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Search
          </button>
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
                {c.name}
              </option>
            ))}
          </select>
          <select value={collectionId} onChange={(e) => setCollectionId(e.target.value)} className="ms-input w-auto text-xs">
            <option value="" className="bg-[#11141D]">All Collections</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id} className="bg-[#11141D]">
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </form>

      <div className="grid gap-6 lg:grid-cols-4">
        {/* Search Results */}
        <div className="lg:col-span-3 space-y-4">
          {!result && !searching && (
            <div className="ms-card p-6 space-y-4">
              <div className="text-xs font-medium text-zinc-400">Try a natural-language semantic query:</div>
              <div className="flex flex-wrap gap-2">
                {EXAMPLE_QUERIES.map((ex) => (
                  <button
                    key={ex}
                    onClick={() => {
                      setQuery(ex)
                      runSearch(ex)
                    }}
                    className="px-3 py-2 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] text-xs text-zinc-300 transition-colors"
                  >
                    &ldquo;{ex}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          )}

          {searching && (
            <div className="ms-card p-10 flex items-center justify-center gap-2.5 text-sm text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
              Computing query embedding &amp; ranking semantic similarity...
            </div>
          )}

          {result && !searching && (
            <>
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>
                  Found <span className="text-zinc-100 font-medium">{result.results.length}</span> semantically relevant{' '}
                  {result.results.length === 1 ? 'entry' : 'entries'} across {result.total_candidates} vault items
                </span>
                <span className="font-mono text-[11px] text-zinc-500">{result.embedding_provider}</span>
              </div>

              {result.results.length === 0 ? (
                <EmptyState
                  icon={<Search className="w-5 h-5" />}
                  title="No semantic matches found"
                  description={`None of your saved entries matched "${result.query}" closely enough. Try broader concepts or add new entries to your vault.`}
                />
              ) : (
                <div className="space-y-3">
                  {result.results.map((hit) => (
                    <Link
                      key={hit.entry.id}
                      to={`/vault/${hit.entry.id}`}
                      className="block ms-card-interactive p-5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <PlatformBadge platform={hit.entry.platform} size="xs" />
                          {hit.entry.category && <CategoryBadge category={hit.entry.category} isAi={hit.entry.ai_categorized} />}
                        </div>
                        <SimilarityBadge score={hit.similarity_score} />
                      </div>

                      <h3 className="text-[15px] font-semibold text-zinc-100 hover:text-indigo-300">
                        {hit.entry.title}
                      </h3>

                      <p className="text-xs text-zinc-300 leading-relaxed bg-[#0B0D14] p-3 rounded-lg border border-white/[0.05]">
                        {hit.matched_snippet}
                      </p>

                      <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-zinc-500">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {hit.matched_terms.length > 0 && (
                            <>
                              <span>Matched concepts:</span>
                              {hit.matched_terms.map((term) => (
                                <span
                                  key={term}
                                  className="font-mono px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300"
                                >
                                  {term}
                                </span>
                              ))}
                            </>
                          )}
                        </div>
                        <span>Saved {formatRelativeDate(hit.entry.created_at)}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Search History Sidebar */}
        <div className="ms-card p-5 space-y-3 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Recent Searches
            </h2>
            {history.length > 0 && (
              <button
                onClick={handleClearHistory}
                className="text-zinc-500 hover:text-rose-400 p-1"
                title="Clear search history"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-zinc-500 py-3">Your semantic search history will appear here.</p>
          ) : (
            <div className="space-y-2">
              {history.map((h) => (
                <button
                  key={h.id}
                  onClick={() => {
                    setQuery(h.query)
                    runSearch(h.query)
                  }}
                  className="w-full text-left p-2.5 rounded-lg bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.05] transition-colors space-y-1"
                >
                  <div className="text-xs text-zinc-200 line-clamp-2">{h.query}</div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>{h.result_count} hits</span>
                    <span>{formatRelativeDate(h.created_at)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
