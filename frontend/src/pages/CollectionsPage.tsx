import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, FolderKanban, Loader2, Plus, Sparkles, Tag, Trash2 } from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import type { Category, Collection, TagItem } from '../types'
import { EmptyState } from '../components/ui/EmptyState'

const COLOR_SWATCHES = ['#6366F1', '#14B8A6', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#3B82F6']
const PRESET_IDEAS = ['College Projects', 'Programming', 'AI Research', 'Cricket Analytics', 'Personal Learning', 'Business Ideas']

export function CollectionsPage() {
  const { notify } = useToast()
  const [collections, setCollections] = useState<Collection[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [tags, setTags] = useState<TagItem[]>([])
  const [loading, setLoading] = useState(true)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState('#6366F1')
  const [creating, setCreating] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [col, cat, tg] = await Promise.all([api.collections(), api.categories(), api.tags()])
      setCollections(col)
      setCategories(cat)
      setTags(tg)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load collections', 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setCreating(true)
    try {
      await api.createCollection({ name: name.trim(), description: description.trim(), color })
      notify(`Collection "${name.trim()}" created!`)
      setName('')
      setDescription('')
      loadAll()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create collection', 'error')
    } finally {
      setCreating(false)
    }
  }

  const handleDeleteCollection = async (col: Collection) => {
    if (!window.confirm(`Delete collection "${col.name}"? Saved entries inside will remain in your Vault.`)) return
    await api.deleteCollection(col.id)
    notify(`Deleted collection "${col.name}"`, 'info')
    loadAll()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Collections &amp; Knowledge Organisation</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Group saved AI responses into curated collections, inspect AI-generated categories, and browse tags.
        </p>
      </div>

      {/* Create Collection Card */}
      <form onSubmit={handleCreate} className="ms-card p-5 space-y-4">
        <div className="text-sm font-semibold text-zinc-100">Create Custom Collection</div>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Collection name (e.g., AI Research)"
            className="ms-input"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description (optional)"
            className="ms-input sm:col-span-2"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs text-zinc-400">Accent:</span>
            <div className="flex items-center gap-1.5">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  className={`w-5 h-5 rounded-full transition-transform ${
                    color === swatch ? 'ring-2 ring-white ring-offset-2 ring-offset-[#10131B] scale-110' : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Select color ${swatch}`}
                />
              ))}
            </div>
            <div className="hidden md:flex items-center gap-1.5 pl-3 border-l border-white/[0.08]">
              <span className="text-[11px] text-zinc-500">Quick ideas:</span>
              {PRESET_IDEAS.slice(0, 4).map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setName(idea)}
                  className="text-[11px] px-2 py-0.5 rounded bg-white/[0.04] hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-200 transition-colors"
                >
                  {idea}
                </button>
              ))}
            </div>
          </div>

          <button type="submit" disabled={creating} className="ms-btn-primary">
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Create Collection
          </button>
        </div>
      </form>

      {/* Collections Grid */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
        </div>
      ) : collections.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-5 h-5 text-indigo-400" />}
          title="No collections yet"
          description="Create collections like College Projects, Programming, AI Research, or Cricket Analytics to keep multi-AI research neatly structured."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((col) => (
            <div key={col.id} className="ms-card-interactive p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: col.color }} />
                    <h3 className="text-sm font-semibold text-zinc-100">{col.name}</h3>
                  </div>
                  <button
                    onClick={() => handleDeleteCollection(col)}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    title="Delete collection"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-zinc-400 line-clamp-2">
                  {col.description || 'Curated collection of saved multi-AI insights.'}
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
                <span className="font-mono text-xs text-zinc-400">
                  {col.entry_count} {col.entry_count === 1 ? 'entry' : 'entries'}
                </span>
                <Link
                  to={`/vault?collection_id=${col.id}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                >
                  Open in Vault <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Categories & Tags Explorer */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="ms-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-zinc-100">Categories ({categories.length})</h2>
          </div>
          {categories.length === 0 ? (
            <p className="text-xs text-zinc-500">Categories are automatically created as you save AI responses.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/vault?category_id=${cat.id}`}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0B0D14] hover:bg-[#141824] border border-white/[0.07] text-xs text-zinc-200 transition-colors"
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }} />
                  <span>{cat.name}</span>
                  <span className="font-mono text-[11px] text-zinc-500">{cat.entry_count}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="ms-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-teal-400" />
            <h2 className="text-sm font-semibold text-zinc-100">Tag Index ({tags.length})</h2>
          </div>
          {tags.length === 0 ? (
            <p className="text-xs text-zinc-500">Tags will appear here as entries are categorized.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <Link
                  key={t.id}
                  to={`/vault?tag=${encodeURIComponent(t.name)}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.03] hover:bg-indigo-500/15 border border-white/[0.07] text-xs font-mono text-zinc-300 transition-colors"
                >
                  #{t.name}
                  <span className="text-[10px] text-zinc-500">{t.entry_count}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
