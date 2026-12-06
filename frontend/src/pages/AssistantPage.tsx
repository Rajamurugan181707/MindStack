import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bot, Loader2, Send, ShieldAlert, ShieldCheck, Sparkles, User as UserIcon } from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import type { AIPlatform, AssistantResponse, Collection } from '../types'
import { PlatformBadge, SimilarityBadge, TransparencyNote } from '../components/ui/Badges'

interface ChatTurn {
  id: number
  question: string
  response?: AssistantResponse
  loading?: boolean
}

const SUGGESTIONS = [
  'Compare the explanations of supervised learning from my saved AI responses',
  'Summarize my saved notes on React architecture and performance',
  'What key insights have I saved about cricket analytics or prediction models?',
  'What business strategy frameworks exist in my knowledge vault?',
]

export function AssistantPage() {
  const { notify } = useToast()
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [collections, setCollections] = useState<Collection[]>([])
  const [platforms, setPlatforms] = useState<AIPlatform[]>([])
  const [collectionId, setCollectionId] = useState('')
  const [platformSlug, setPlatformSlug] = useState('')
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    Promise.all([api.collections(), api.platforms()])
      .then(([c, p]) => {
        setCollections(c)
        setPlatforms(p)
      })
      .catch(() => {})
  }, [])

  const submitQuestion = async (qText: string) => {
    const clean = qText.trim()
    if (!clean || asking) return
    const turnId = Date.now()
    setTurns((prev) => [...prev, { id: turnId, question: clean, loading: true }])
    setQuestion('')
    setAsking(true)
    try {
      const res = await api.askAssistant({
        question: clean,
        top_k: 5,
        collection_id: collectionId ? Number(collectionId) : null,
        platform_slug: platformSlug || undefined,
      })
      setTurns((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, response: res, loading: false } : t))
      )
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Assistant request failed', 'error')
      setTurns((prev) => prev.filter((t) => t.id !== turnId))
    } finally {
      setAsking(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    submitQuestion(question)
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100 flex items-center gap-2">
            <Bot className="w-5 h-5 text-indigo-400" />
            AI Knowledge Assistant (RAG)
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Answers strictly grounded in your saved Knowledge Vault with clickable source citations. Never fabricates sources.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={collectionId}
            onChange={(e) => setCollectionId(e.target.value)}
            className="ms-input w-auto text-xs"
          >
            <option value="" className="bg-[#11141D]">All Collections</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id} className="bg-[#11141D]">
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={platformSlug}
            onChange={(e) => setPlatformSlug(e.target.value)}
            className="ms-input w-auto text-xs"
          >
            <option value="" className="bg-[#11141D]">All Platforms</option>
            {platforms.map((p) => (
              <option key={p.slug} value={p.slug} className="bg-[#11141D]">
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Conversation Area */}
      <div className="space-y-5 min-h-[380px]">
        {turns.length === 0 ? (
          <div className="ms-card p-8 text-center space-y-6">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center mx-auto text-indigo-400">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="max-w-lg mx-auto space-y-1.5">
              <h2 className="text-base font-semibold text-zinc-100">Ask anything across your saved AI knowledge</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                MindStack embeds your question, retrieves the most semantically relevant saved entries from your vault,
                synthesizes a combined answer, and cites the exact original responses used.
              </p>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 max-w-2xl mx-auto text-left">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => submitQuestion(s)}
                  className="p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.07] text-xs text-zinc-300 hover:text-zinc-100 transition-all text-left leading-relaxed"
                >
                  &ldquo;{s}&rdquo;
                </button>
              ))}
            </div>
          </div>
        ) : (
          turns.map((turn) => (
            <div key={turn.id} className="space-y-3">
              {/* User Question Bubble */}
              <div className="flex items-start gap-3 justify-end">
                <div className="max-w-2xl rounded-2xl rounded-tr-sm bg-indigo-500/20 border border-indigo-500/30 px-4 py-3 text-sm text-zinc-100">
                  {turn.question}
                </div>
                <div className="w-8 h-8 rounded-full bg-white/[0.06] border border-white/[0.1] flex items-center justify-center shrink-0">
                  <UserIcon className="w-4 h-4 text-zinc-300" />
                </div>
              </div>

              {/* Assistant Grounded Answer */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-indigo-400" />
                </div>

                <div className="flex-1 ms-card p-5 space-y-4">
                  {turn.loading || !turn.response ? (
                    <div className="flex items-center gap-2.5 text-xs text-zinc-400">
                      <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                      Searching vector embeddings and synthesising grounded answer...
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        {turn.response.grounded ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 rounded-full">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Grounded in {turn.response.sources.length} saved source{turn.response.sources.length === 1 ? '' : 's'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 rounded-full">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            No matching saved knowledge found
                          </span>
                        )}
                        <span className="text-[11px] font-mono text-zinc-500">
                          {turn.response.ai_mode} · {turn.response.embedding_provider}
                        </span>
                      </div>

                      <div className="text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap">
                        {turn.response.answer}
                      </div>

                      {turn.response.sources.length > 0 && (
                        <div className="space-y-2.5 pt-3 border-t border-white/[0.06]">
                          <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                            Original Sources Used
                          </div>
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {turn.response.sources.map((src, idx) => (
                              <Link
                                key={src.id}
                                to={`/vault/${src.id}`}
                                className="p-3 rounded-lg bg-[#0B0D14] hover:bg-[#131722] border border-white/[0.06] hover:border-indigo-500/30 transition-all space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-mono text-indigo-400">[Source {idx + 1}]</span>
                                  <SimilarityBadge score={src.similarity_score} />
                                </div>
                                <div className="text-xs font-semibold text-zinc-100 line-clamp-1">{src.title}</div>
                                <p className="text-[11px] text-zinc-400 line-clamp-2">{src.excerpt}</p>
                                <div className="pt-1">
                                  <PlatformBadge name={src.platform_name} color={src.platform_color} size="xs" />
                                </div>
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}

                      <TransparencyNote mode={turn.response.ai_mode} message={turn.response.transparency_note} />
                    </>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Prompt Input Bar */}
      <form onSubmit={handleSubmit} className="sticky bottom-4 ms-card p-2.5 flex items-center gap-2 bg-[#10131B]/95 backdrop-blur-xl border-white/[0.12]">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask your saved knowledge vault a question..."
          className="flex-1 bg-transparent px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none"
        />
        <button type="submit" disabled={asking || !question.trim()} className="ms-btn-primary px-4">
          {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Ask
        </button>
      </form>
    </div>
  )
}
