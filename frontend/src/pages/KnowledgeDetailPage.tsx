import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Archive,
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  GitCompareArrows,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import type { Collection, KnowledgeEntry } from '../types'
import { CategoryBadge, PlatformBadge, SimilarityBadge, TransparencyNote } from '../components/ui/Badges'
import { formatRelativeDate } from '../components/ui/EmptyState'

type SummaryTab = 'short_summary' | 'bullet_notes' | 'key_takeaways' | 'important_concepts' | 'revision_notes'

export function KnowledgeDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { notify } = useToast()

  const [entry, setEntry] = useState<KnowledgeEntry | null>(null)
  const [collections, setCollections] = useState<Collection[]>([])
  const [similar, setSimilar] = useState<Array<{ entry: KnowledgeEntry; similarity_score: number; matched_terms: string[] }>>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [summarizing, setSummarizing] = useState(false)
  const [summaryTab, setSummaryTab] = useState<SummaryTab>('short_summary')
  const [copied, setCopied] = useState(false)

  // Edit form state
  const [editTitle, setEditTitle] = useState('')
  const [editResponse, setEditResponse] = useState('')
  const [editCategory, setEditCategory] = useState('')
  const [editTags, setEditTags] = useState('')
  const [editCollection, setEditCollection] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [editUrl, setEditUrl] = useState('')

  const loadEntry = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const [item, cols, sim] = await Promise.all([
        api.getKnowledge(Number(id), true),
        api.collections(),
        api.similarEntries(Number(id), 4).catch(() => ({ items: [] })),
      ])
      setEntry(item)
      setCollections(cols)
      setSimilar(sim.items || [])
      setEditTitle(item.title)
      setEditResponse(item.original_response)
      setEditCategory(item.category?.name || '')
      setEditTags(item.tags.join(', '))
      setEditCollection(item.collection_id ? String(item.collection_id) : '')
      setEditNotes(item.user_notes)
      setEditUrl(item.source_url)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Entry not found', 'error')
      navigate('/vault')
    } finally {
      setLoading(false)
    }
  }, [id, navigate, notify])

  useEffect(() => {
    loadEntry()
  }, [loadEntry])

  const handleSaveEdit = async () => {
    if (!entry) return
    setSaving(true)
    try {
      const updated = await api.updateKnowledge(entry.id, {
        title: editTitle.trim(),
        original_response: editResponse.trim(),
        category_name: editCategory.trim() || undefined,
        tags: editTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        collection_id: editCollection ? Number(editCollection) : null,
        clear_collection: !editCollection,
        user_notes: editNotes,
        source_url: editUrl.trim(),
      })
      setEntry(updated)
      setEditing(false)
      notify('Knowledge entry updated & embedding refreshed.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleSummarize = async (forceRefresh = false) => {
    if (!entry) return
    setSummarizing(true)
    try {
      const res = await api.summarizeKnowledge(entry.id, 'all', forceRefresh)
      setEntry((prev) => (prev ? { ...prev, summaries: res.summaries } : prev))
      notify('AI summaries generated while preserving original response.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Summarisation failed', 'error')
    } finally {
      setSummarizing(false)
    }
  }

  const handleCopy = () => {
    if (!entry) return
    navigator.clipboard.writeText(entry.original_response)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
    notify('Original response copied to clipboard', 'info')
  }

  const handleToggleFav = async () => {
    if (!entry) return
    const res = await api.toggleFavourite(entry.id)
    setEntry({ ...entry, is_favourite: res.is_favourite })
    notify(res.is_favourite ? 'Added to favourites' : 'Removed from favourites', 'info')
  }

  const handleToggleArchive = async () => {
    if (!entry) return
    const res = await api.toggleArchive(entry.id)
    setEntry({ ...entry, is_archived: res.is_archived })
    notify(res.is_archived ? 'Entry archived' : 'Entry restored', 'info')
  }

  const handleDelete = async () => {
    if (!entry || !window.confirm('Permanently delete this knowledge entry?')) return
    await api.deleteKnowledge(entry.id)
    notify('Entry deleted')
    navigate('/vault')
  }

  if (loading || !entry) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-zinc-400 gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-indigo-400" /> Loading knowledge entry...
      </div>
    )
  }

  const hasSummaries = Boolean(entry.summaries && entry.summaries.short_summary)

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/vault" className="ms-btn-ghost pl-1 text-xs">
          <ArrowLeft className="w-4 h-4" /> Back to Vault
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={handleCopy} className="ms-btn-secondary text-xs">
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button onClick={handleToggleFav} className="ms-btn-secondary text-xs">
            <Star className={`w-3.5 h-3.5 ${entry.is_favourite ? 'text-amber-400 fill-amber-400' : ''}`} />
            {entry.is_favourite ? 'Favourited' : 'Favourite'}
          </button>
          <button onClick={() => setEditing((v) => !v)} className="ms-btn-secondary text-xs">
            <Edit3 className="w-3.5 h-3.5" />
            {editing ? 'Cancel Edit' : 'Edit'}
          </button>
          <button onClick={handleToggleArchive} className="ms-btn-secondary text-xs">
            <Archive className="w-3.5 h-3.5" />
            {entry.is_archived ? 'Restore' : 'Archive'}
          </button>
          <button
            onClick={handleDelete}
            className="ms-btn-secondary text-xs text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/30"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-6">
          {editing ? (
            <div className="ms-card p-6 space-y-4">
              <h2 className="text-sm font-semibold text-zinc-100">Edit Knowledge Entry</h2>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Title</label>
                <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="ms-input" />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Category (override AI category)</label>
                  <input value={editCategory} onChange={(e) => setEditCategory(e.target.value)} className="ms-input" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Collection</label>
                  <select value={editCollection} onChange={(e) => setEditCollection(e.target.value)} className="ms-input">
                    <option value="" className="bg-[#11141D]">None</option>
                    {collections.map((c) => (
                      <option key={c.id} value={c.id} className="bg-[#11141D]">
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Tags (comma-separated)</label>
                  <input value={editTags} onChange={(e) => setEditTags(e.target.value)} className="ms-input" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Source URL</label>
                  <input value={editUrl} onChange={(e) => setEditUrl(e.target.value)} className="ms-input" />
                </div>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Original AI Response</label>
                <textarea rows={9} value={editResponse} onChange={(e) => setEditResponse(e.target.value)} className="ms-input" />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Personal Notes</label>
                <textarea rows={3} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} className="ms-input" />
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={() => setEditing(false)} className="ms-btn-secondary">Cancel</button>
                <button onClick={handleSaveEdit} disabled={saving} className="ms-btn-primary">
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </div>
          ) : (
            <div className="ms-card p-6 space-y-5">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <PlatformBadge platform={entry.platform} />
                  {entry.category && <CategoryBadge category={entry.category} isAi={entry.ai_categorized} />}
                  {entry.collection_name && (
                    <span className="text-xs px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.08] text-zinc-300">
                      {entry.collection_name}
                    </span>
                  )}
                  {entry.is_private && (
                    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/25 text-amber-300">
                      <Lock className="w-3 h-3" /> Private
                    </span>
                  )}
                </div>

                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-50 leading-snug">
                  {entry.title}
                </h1>

                <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500">
                  <span>Saved {formatRelativeDate(entry.created_at)}</span>
                  <span className="inline-flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" /> {entry.view_count} views
                  </span>
                  <span className="font-mono">{entry.word_count} words</span>
                  {entry.source_url && (
                    <a
                      href={entry.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300"
                    >
                      Source Conversation <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {entry.source_prompt && (
                <div className="rounded-lg bg-white/[0.02] border border-white/[0.06] px-4 py-3 space-y-1">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">Original Prompt</div>
                  <p className="text-xs text-zinc-300">{entry.source_prompt}</p>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                  Original Saved AI Response (Preserved)
                </div>
                <div className="rounded-xl bg-[#0B0D14] border border-white/[0.06] p-5 text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap">
                  {entry.original_response}
                </div>
              </div>

              {entry.user_notes && (
                <div className="space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">Your Notes</div>
                  <div className="rounded-xl bg-indigo-500/[0.05] border border-indigo-500/20 p-4 text-sm text-zinc-200 whitespace-pre-wrap">
                    {entry.user_notes}
                  </div>
                </div>
              )}

              {entry.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {entry.tags.map((t) => (
                    <Link
                      key={t}
                      to={`/vault?tag=${encodeURIComponent(t)}`}
                      className="text-xs font-mono px-2.5 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-zinc-300 transition-colors"
                    >
                      #{t}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* AI Summarisation Studio */}
          <div className="ms-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">AI Summarisation &amp; Revision Notes</h2>
                  <p className="text-xs text-zinc-500">
                    Distill this response into study formats without altering the original answer.
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleSummarize(hasSummaries)}
                disabled={summarizing}
                className="ms-btn-primary text-xs"
              >
                {summarizing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : hasSummaries ? (
                  <RefreshCw className="w-3.5 h-3.5" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {hasSummaries ? 'Regenerate' : 'Generate Summaries'}
              </button>
            </div>

            {hasSummaries ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5 border-b border-white/[0.06] pb-3">
                  {[
                    { id: 'short_summary', label: 'Short Summary' },
                    { id: 'bullet_notes', label: 'Bullet Notes' },
                    { id: 'key_takeaways', label: 'Key Takeaways' },
                    { id: 'important_concepts', label: 'Important Concepts' },
                    { id: 'revision_notes', label: 'Revision Notes' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setSummaryTab(tab.id as SummaryTab)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        summaryTab === tab.id
                          ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-500/30'
                          : 'bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border border-transparent'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {summaryTab === 'short_summary' && (
                  <p className="text-sm text-zinc-200 leading-relaxed bg-[#0B0D14] p-4 rounded-lg border border-white/[0.05]">
                    {entry.summaries.short_summary}
                  </p>
                )}

                {summaryTab === 'bullet_notes' && (
                  <ul className="space-y-2 text-sm text-zinc-200">
                    {(entry.summaries.bullet_notes || []).map((b, i) => (
                      <li key={i} className="flex items-start gap-2.5 bg-[#0B0D14] p-3 rounded-lg border border-white/[0.05]">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-2 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {summaryTab === 'key_takeaways' && (
                  <ul className="space-y-2 text-sm text-zinc-200">
                    {(entry.summaries.key_takeaways || []).map((t, i) => (
                      <li key={i} className="flex items-start gap-2.5 bg-emerald-500/[0.05] p-3 rounded-lg border border-emerald-500/20">
                        <span className="font-mono text-xs text-emerald-400 mt-0.5">0{i + 1}</span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {summaryTab === 'important_concepts' && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(entry.summaries.important_concepts || []).map((c, i) => (
                      <div key={i} className="bg-[#0B0D14] p-3.5 rounded-lg border border-white/[0.06] space-y-1">
                        <div className="text-xs font-semibold text-indigo-300">{c.term}</div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{c.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}

                {summaryTab === 'revision_notes' && (
                  <div className="space-y-3">
                    {(entry.summaries.revision_notes || []).map((r, i) => (
                      <div key={i} className="bg-[#0B0D14] p-4 rounded-lg border border-white/[0.06] space-y-1.5">
                        <div className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-teal-400" />
                          Q{i + 1}: {r.question}
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed pl-5">{r.answer}</p>
                      </div>
                    ))}
                  </div>
                )}

                {entry.summaries.ai_mode && <TransparencyNote mode={entry.summaries.ai_mode} />}
              </div>
            ) : (
              <div className="rounded-lg bg-[#0B0D14] border border-white/[0.05] p-6 text-center text-xs text-zinc-400">
                Click <span className="text-zinc-200 font-medium">Generate Summaries</span> to produce a short summary,
                bullet notes, key takeaways, important concepts, and active-recall revision notes.
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar: Related / Semantically Similar Entries */}
        <div className="space-y-4">
          <div className="ms-card p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Connected &amp; Similar Entries</h3>
              <p className="text-xs text-zinc-500">Discovered via vector semantic similarity</p>
            </div>

            {similar.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4">
                No strongly similar entries found yet. Save more responses on related topics to discover connections.
              </p>
            ) : (
              <div className="space-y-3">
                {similar.map((item) => (
                  <div
                    key={item.entry.id}
                    className="p-3.5 rounded-lg bg-white/[0.02] border border-white/[0.06] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <PlatformBadge platform={item.entry.platform} size="xs" />
                      <SimilarityBadge score={item.similarity_score} />
                    </div>
                    <Link
                      to={`/vault/${item.entry.id}`}
                      className="block text-xs font-semibold text-zinc-100 hover:text-indigo-300 line-clamp-2"
                    >
                      {item.entry.title}
                    </Link>
                    <div className="flex items-center justify-between pt-1">
                      <Link
                        to={`/compare?ids=${entry.id},${item.entry.id}`}
                        className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300"
                      >
                        <GitCompareArrows className="w-3 h-3" /> Compare side-by-side
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ms-card p-5 space-y-2 text-xs">
            <div className="font-semibold text-zinc-200">Entry Metadata</div>
            <div className="flex justify-between text-zinc-400 py-1 border-b border-white/[0.05]">
              <span>Capture Method</span>
              <span className="font-mono text-zinc-300">{entry.source_type}</span>
            </div>
            {entry.source_filename && (
              <div className="flex justify-between text-zinc-400 py-1 border-b border-white/[0.05]">
                <span>Source File</span>
                <span className="font-mono text-zinc-300 truncate max-w-[160px]">{entry.source_filename}</span>
              </div>
            )}
            <div className="flex justify-between text-zinc-400 py-1 border-b border-white/[0.05]">
              <span>Categorization</span>
              <span className="text-zinc-300">
                {entry.ai_categorized ? `AI (${Math.round(entry.ai_confidence * 100)}%)` : 'Manual'}
              </span>
            </div>
            <div className="flex justify-between text-zinc-400 py-1">
              <span>Last Updated</span>
              <span className="text-zinc-300">{formatRelativeDate(entry.updated_at)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
