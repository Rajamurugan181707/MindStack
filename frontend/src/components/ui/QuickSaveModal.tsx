import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Sparkles, X, Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import type { AIPlatform, Collection } from '../../types'

interface QuickSaveModalProps {
  open: boolean
  onClose: () => void
  onSaved?: () => void
}

export function QuickSaveModal({ open, onClose, onSaved }: QuickSaveModalProps) {
  const navigate = useNavigate()
  const { notify } = useToast()
  const [platforms, setPlatforms] = useState<AIPlatform[]>([])
  const [collections, setCollections] = useState<Collection[]>([])
  const [title, setTitle] = useState('')
  const [platformSlug, setPlatformSlug] = useState('chatgpt')
  const [responseText, setResponseText] = useState('')
  const [collectionId, setCollectionId] = useState<string>('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    Promise.all([api.platforms(), api.collections()])
      .then(([p, c]) => {
        setPlatforms(p)
        setCollections(c)
      })
      .catch(() => {})
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !responseText.trim()) return
    setSaving(true)
    try {
      const created = await api.createKnowledge({
        title: title.trim(),
        original_response: responseText.trim(),
        platform_slug: platformSlug,
        collection_id: collectionId ? Number(collectionId) : null,
        source_url: sourceUrl.trim(),
        auto_categorize: true,
      })
      notify(`Saved "${created.title}" (${created.category?.name || 'Categorized'})`)
      setTitle('')
      setResponseText('')
      setSourceUrl('')
      setCollectionId('')
      onClose()
      if (onSaved) onSaved()
      else navigate(`/vault/${created.id}`)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save entry', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.16 }}
            className="relative w-full max-w-xl bg-[#11141D] border border-white/[0.1] rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">Quick Save AI Response</h2>
                  <p className="text-xs text-zinc-500">Auto-categorized & embedded for semantic retrieval</p>
                </div>
              </div>
              <button onClick={onClose} className="text-zinc-500 hover:text-zinc-200 p-1 rounded-lg hover:bg-white/[0.05]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., React Server Components vs Client Hooks"
                  className="ms-input"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">AI Platform</label>
                  <select
                    value={platformSlug}
                    onChange={(e) => setPlatformSlug(e.target.value)}
                    className="ms-input"
                  >
                    {(platforms.length
                      ? platforms
                      : [
                          { slug: 'chatgpt', name: 'ChatGPT' },
                          { slug: 'gemini', name: 'Google Gemini' },
                          { slug: 'claude', name: 'Claude' },
                          { slug: 'perplexity', name: 'Perplexity' },
                          { slug: 'other', name: 'Other AI' },
                        ]
                    ).map((p) => (
                      <option key={p.slug} value={p.slug} className="bg-[#11141D]">
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">Collection (Optional)</label>
                  <select
                    value={collectionId}
                    onChange={(e) => setCollectionId(e.target.value)}
                    className="ms-input"
                  >
                    <option value="" className="bg-[#11141D]">None</option>
                    {collections.map((c) => (
                      <option key={c.id} value={c.id} className="bg-[#11141D]">
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">AI Response Content</label>
                <textarea
                  required
                  rows={6}
                  value={responseText}
                  onChange={(e) => setResponseText(e.target.value)}
                  placeholder="Paste the answer generated by ChatGPT, Gemini, Claude, or Perplexity..."
                  className="ms-input resize-y font-normal leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Source Conversation URL (Optional)</label>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://chatgpt.com/share/..."
                  className="ms-input"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    navigate('/add')
                  }}
                  className="text-xs text-zinc-400 hover:text-indigo-300 transition-colors"
                >
                  Open full editor / Upload PDF →
                </button>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={onClose} className="ms-btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="ms-btn-primary">
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save to Vault
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
