import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Bot,
  CopyCheck,
  GitCompareArrows,
  Layers,
  Network,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const FEATURES = [
  {
    icon: Layers,
    title: 'Unified Multi-AI Vault',
    desc: 'Capture answers from ChatGPT, Gemini, Claude, Perplexity, or uploaded PDFs with structured tags, collections, and personal notes.',
  },
  {
    icon: Search,
    title: 'Vector Semantic Search',
    desc: 'Retrieve saved knowledge by meaning instead of exact phrasing—find concepts across conversations in milliseconds.',
  },
  {
    icon: Bot,
    title: 'Grounded RAG Assistant',
    desc: 'Ask questions across your own vault and receive synthesized answers with verifiable source citations—never fabricated references.',
  },
  {
    icon: GitCompareArrows,
    title: 'Cross-AI Comparison',
    desc: 'Place responses from different models side by side to inspect similarities, differences, missing coverage, and potential contradictions.',
  },
  {
    icon: Network,
    title: 'Knowledge Connections',
    desc: 'Visualize hidden semantic links and auto-discovered topic clusters across everything you have learned.',
  },
  {
    icon: CopyCheck,
    title: 'Duplicate Detection & Merge',
    desc: 'Identify overlapping saved answers via embedding similarity, inspect unique points, and merge cleanly without losing detail.',
  },
]

const PLATFORMS = [
  { name: 'ChatGPT', color: '#10A37F' },
  { name: 'Google Gemini', color: '#4285F4' },
  { name: 'Claude', color: '#D97757' },
  { name: 'Perplexity', color: '#20B2AA' },
]

export function LandingPage() {
  const { user } = useAuth()

  return (
    <div className="min-h-screen bg-[#08090C] text-zinc-100 relative overflow-hidden">
      {/* Subtle architectural top glow */}
      <div
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[780px] h-[360px] rounded-full opacity-20 blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.55) 0%, rgba(15,23,42,0) 70%)' }}
      />

      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#08090C]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-glow">
              <Layers className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-[15px] tracking-tight">MindStack</span>
          </Link>

          <div className="flex items-center gap-3">
            {user ? (
              <Link to="/dashboard" className="ms-btn-primary">
                Open Workspace
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link to="/auth" className="ms-btn-ghost text-xs sm:text-sm">
                  Sign in
                </Link>
                <Link to="/auth?mode=register" className="ms-btn-primary text-xs sm:text-sm">
                  Get Started
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-5 pt-20 pb-16 sm:pt-24 sm:pb-20">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="max-w-3xl mx-auto text-center space-y-6"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs text-zinc-300">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            Centralized intelligence for multi-AI workflows
          </div>

          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-zinc-50 leading-[1.12]">
            Every useful AI answer,{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-300 via-indigo-400 to-teal-300">
              connected in one vault.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            MindStack unifies insights saved from ChatGPT, Gemini, Claude, and Perplexity—adding
            semantic vector search, grounded RAG Q&amp;A, cross-model comparison, and a live knowledge graph.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link to={user ? '/dashboard' : '/auth?mode=register'} className="ms-btn-primary px-5 py-2.5">
              {user ? 'Go to Dashboard' : 'Create Free Workspace'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to={user ? '/vault' : '/auth'} className="ms-btn-secondary px-5 py-2.5">
              Sign in to Existing Account
            </Link>
          </div>

          <div className="pt-6 flex items-center justify-center gap-3 flex-wrap">
            <span className="text-xs text-zinc-500">Organize knowledge saved from:</span>
            {PLATFORMS.map((p) => (
              <span
                key={p.name}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#10131B] border border-white/[0.07] text-xs text-zinc-300"
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: p.color }} />
                {p.name}
              </span>
            ))}
          </div>
        </motion.div>

        {/* Product Architectural Preview Panel */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="mt-14 ms-card p-1.5 bg-[#0D1017]/90 border-white/[0.09] max-w-5xl mx-auto"
        >
          <div className="rounded-lg bg-[#0A0C12] border border-white/[0.06] overflow-hidden">
            <div className="h-9 px-4 border-b border-white/[0.06] flex items-center justify-between bg-[#0E1119]">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
              </div>
              <span className="text-[11px] font-mono text-zinc-500">mindstack.app / intelligence-hub</span>
              <span className="text-[11px] text-emerald-400/90 font-mono">RAG Grounded</span>
            </div>

            <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.06]">
              <div className="p-5 space-y-3">
                <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-400">01 · Capture &amp; Embed</div>
                <div className="text-sm font-medium text-zinc-100">Smart Categorisation</div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Paste responses or upload PDFs/Markdown. MindStack extracts topics, tags, and dense semantic vectors automatically.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">Programming</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">Sports Analytics</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">Business</span>
                </div>
              </div>

              <div className="p-5 space-y-3">
                <div className="text-[11px] font-mono uppercase tracking-wider text-teal-400">02 · Retrieve &amp; Compare</div>
                <div className="text-sm font-medium text-zinc-100">Cross-AI Synthesis</div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Query naturally or compare ChatGPT vs Claude vs Gemini answers for completeness, gaps, and consistency signals.
                </p>
                <div className="p-2.5 rounded-lg bg-white/[0.03] border border-white/[0.06] text-[11px] font-mono text-zinc-300">
                  &ldquo;Compare my saved explanations of supervised learning&rdquo;
                </div>
              </div>

              <div className="p-5 space-y-3">
                <div className="text-[11px] font-mono uppercase tracking-wider text-violet-400">03 · Connect &amp; Retain</div>
                <div className="text-sm font-medium text-zinc-100">Knowledge Graph &amp; Revision</div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Discover connected knowledge clusters across separate chats and convert long answers into bullet notes &amp; study prompts.
                </p>
                <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  Strict user isolation &amp; local-only privacy controls
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Capabilities Grid */}
      <section className="max-w-6xl mx-auto px-5 py-16 border-t border-white/[0.06]">
        <div className="max-w-xl mb-10">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-100">
            Designed as an intelligent knowledge engine, not a plain note pad.
          </h2>
          <p className="text-sm text-zinc-400 mt-2">
            Every workflow is built around real embeddings, persistent relational storage, and transparent AI status.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon
            return (
              <div key={f.title} className="ms-card p-5 space-y-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-semibold text-zinc-100">{f.title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{f.desc}</p>
              </div>
            )
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.06] py-8 mt-8">
        <div className="max-w-6xl mx-auto px-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <Layers className="w-3.5 h-3.5 text-indigo-400" />
            <span>MindStack — AI Knowledge Management Platform</span>
          </div>
          <span>Privacy-first · Grounded RAG · Transparent AI fallbacks</span>
        </div>
      </footer>
    </div>
  )
}
