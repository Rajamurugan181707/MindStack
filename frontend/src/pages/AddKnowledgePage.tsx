import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FileText,
  FileUp,
  Loader2,
  Lock,
  Sparkles,
  Tag,
  ClipboardPaste,
  CheckCircle2,
} from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import type { AIPlatform, Category, Collection } from '../types'

type InputMode = 'manual' | 'text_import' | 'document_upload'

export function AddKnowledgePage() {
  const navigate = useNavigate()
  const { notify } = useToast()

  const [inputMode, setInputMode] = useState<InputMode>('manual')
  const [platforms, setPlatforms] = useState<AIPlatform[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [collections, setCollections] = useState<Collection[]>([])

  const [title, setTitle] = useState('')
  const [originalResponse, setOriginalResponse] = useState('')
  const [sourcePrompt, setSourcePrompt] = useState('')
  const [platformSlug, setPlatformSlug] = useState('chatgpt')
  const [categoryName, setCategoryName] = useState('')
  const [collectionId, setCollectionId] = useState('')
  const [tagsInput, setTagsInput] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [userNotes, setUserNotes] = useState('')
  const [sourceFilename, setSourceFilename] = useState('')
  const [isPrivate, setIsPrivate] = useState(false)
  const [autoCategorize, setAutoCategorize] = useState(true)

  const [analyzing, setAnalyzing] = useState(false)
  const [aiPreview, setAiPreview] = useState<{
    category: string
    tags: string[]
    confidence: number
    ai_mode: string
    reasoning: string
  } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    Promise.all([api.platforms(), api.categories(), api.collections()])
      .then(([p, cat, col]) => {
        setPlatforms(p)
        setCategories(cat)
        setCollections(col)
      })
      .catch(() => {})
  }, [])

  const handleAnalyze = async () => {
    if (originalResponse.trim().length < 10) {
      notify('Paste at least a few sentences before running AI Smart Categorisation.', 'info')
      return
    }
    setAnalyzing(true)
    try {
      const res = await api.categorizePreview(title.trim(), originalResponse.trim())
      setAiPreview(res)
      setCategoryName(res.category)
      setTagsInput(res.tags.join(', '))
      notify(`Suggested category: ${res.category} (${Math.round(res.confidence * 100)}% confidence)`)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Categorization failed', 'error')
    } finally {
      setAnalyzing(false)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const res = await api.uploadExtract(file)
      setTitle((prev) => prev || res.suggested_title)
      setOriginalResponse(res.extracted_text)
      setSourceFilename(res.filename)
      setCategoryName(res.suggested_category)
      setTagsInput(res.suggested_tags.join(', '))
      notify(`Extracted ${res.word_count.toLocaleString()} words from ${res.filename}`)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Document extraction failed', 'error')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !originalResponse.trim()) {
      notify('Title and AI response content are required.', 'error')
      return
    }
    setSaving(true)
    try {
      const parsedTags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)

      const created = await api.createKnowledge({
        title: title.trim(),
        original_response: originalResponse.trim(),
        source_prompt: sourcePrompt.trim(),
        platform_slug: platformSlug,
        category_name: categoryName.trim() || undefined,
        collection_id: collectionId ? Number(collectionId) : null,
        tags: parsedTags,
        source_url: sourceUrl.trim(),
        user_notes: userNotes.trim(),
        source_type: inputMode,
        source_filename: sourceFilename,
        is_private: isPrivate,
        auto_categorize: autoCategorize,
      })
      notify(`Saved "${created.title}" to your Knowledge Vault!`)
      navigate(`/vault/${created.id}`)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save entry', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Add New Knowledge</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Save AI responses manually, import markdown/text conversations, or extract text from PDF documents.
        </p>
      </div>

      {/* Input Mode Tabs */}
      <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-[#0D1018] border border-white/[0.07]">
        {[
          { id: 'manual', label: 'Copy & Paste', icon: ClipboardPaste },
          { id: 'text_import', label: 'Text / Markdown Import', icon: FileText },
          { id: 'document_upload', label: 'Document Upload (PDF/TXT)', icon: FileUp },
        ].map((tab) => {
          const Icon = tab.icon
          const active = inputMode === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInputMode(tab.id as InputMode)}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-medium transition-all ${
                active
                  ? 'bg-indigo-500/15 text-indigo-200 border border-indigo-500/30'
                  : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* Document Upload Dropzone */}
      {inputMode === 'document_upload' && (
        <div className="ms-card p-6 border-dashed border-white/[0.14] text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center mx-auto text-indigo-400">
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <FileUp className="w-5 h-5" />}
          </div>
          <div>
            <div className="text-sm font-medium text-zinc-100">
              {uploading ? 'Validating & extracting text...' : 'Upload PDF, TXT, Markdown, JSON, or CSV'}
            </div>
            <p className="text-xs text-zinc-500 mt-1">
              Max 10 MB · Files are validated server-side and extracted directly into the editor below.
            </p>
          </div>
          <label className="ms-btn-secondary cursor-pointer inline-flex">
            Choose File
            <input
              type="file"
              accept=".pdf,.txt,.md,.markdown,.json,.csv"
              onChange={handleFileUpload}
              className="hidden"
              disabled={uploading}
            />
          </label>
          {sourceFilename && (
            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Extracted from {sourceFilename}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="ms-card p-6 space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Supervised vs Unsupervised Learning Explained"
              className="ms-input"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Source AI Platform *</label>
            <select value={platformSlug} onChange={(e) => setPlatformSlug(e.target.value)} className="ms-input">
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
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1.5">Original Prompt (Optional)</label>
          <input
            type="text"
            value={sourcePrompt}
            onChange={(e) => setSourcePrompt(e.target.value)}
            placeholder="What question did you ask the AI?"
            className="ms-input"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-zinc-400">AI Response Content *</label>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200 transition-colors disabled:opacity-50"
            >
              {analyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Run AI Smart Categorise Preview
            </button>
          </div>
          <textarea
            required
            rows={9}
            value={originalResponse}
            onChange={(e) => setOriginalResponse(e.target.value)}
            placeholder={
              inputMode === 'text_import'
                ? 'Paste exported markdown, chat transcript, or research text here...'
                : 'Paste the full response generated by ChatGPT, Gemini, Claude, or Perplexity...'
            }
            className="ms-input leading-relaxed resize-y"
          />
        </div>

        {aiPreview && (
          <div className="rounded-lg bg-indigo-500/[0.08] border border-indigo-500/25 p-3.5 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-medium text-indigo-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                AI Categorisation Preview: {aiPreview.category}
              </span>
              <span className="font-mono text-[11px] text-indigo-300">
                {Math.round(aiPreview.confidence * 100)}% · {aiPreview.ai_mode}
              </span>
            </div>
            <p className="text-zinc-400">{aiPreview.reasoning}</p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Topic / Category (Leave blank for AI auto-categorisation)
            </label>
            <input
              type="text"
              list="existing-categories"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              placeholder="e.g., Programming, Sports Analytics, Business"
              className="ms-input"
            />
            <datalist id="existing-categories">
              {categories.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Collection</label>
            <select value={collectionId} onChange={(e) => setCollectionId(e.target.value)} className="ms-input">
              <option value="" className="bg-[#11141D]">No collection</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#11141D]">
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-zinc-500" />
              Tags (comma-separated, auto-generated if blank)
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="react, hooks, performance"
              className="ms-input"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Source Conversation URL (Optional)</label>
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://claude.ai/chat/..."
              className="ms-input"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1.5">Personal Notes &amp; Context</label>
          <textarea
            rows={3}
            value={userNotes}
            onChange={(e) => setUserNotes(e.target.value)}
            placeholder="Add your own reflections, project takeaways, or caveats..."
            className="ms-input resize-y"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoCategorize}
                onChange={(e) => setAutoCategorize(e.target.checked)}
                className="rounded border-white/20 bg-transparent text-indigo-500 focus:ring-indigo-500/30"
              />
              AI auto-categorize &amp; auto-tag
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
                className="rounded border-white/20 bg-transparent text-amber-500 focus:ring-amber-500/30"
              />
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              Mark Private (keep strictly local, never send to external LLM APIs)
            </label>
          </div>

          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => navigate('/vault')} className="ms-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="ms-btn-primary px-5">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save to Vault
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
