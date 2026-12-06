import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Cpu, Download, KeyRound, Loader2, Shield, Trash2, User as UserIcon } from 'lucide-react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import type { AIStatus } from '../types'

export function SettingsPage() {
  const { user, setUser, logout } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState(user?.full_name || '')
  const [bio, setBio] = useState(user?.bio || '')
  const [localOnlyAi, setLocalOnlyAi] = useState(user?.local_only_ai || false)
  const [autoCategorize, setAutoCategorize] = useState(user?.auto_categorize ?? true)
  const [savingProfile, setSavingProfile] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [changingPwd, setChangingPwd] = useState(false)

  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    api.aiStatus().then(setAiStatus).catch(() => {})
  }, [localOnlyAi])

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      const updated = await api.updateProfile({
        full_name: fullName.trim(),
        bio: bio.trim(),
        local_only_ai: localOnlyAi,
        auto_categorize: autoCategorize,
      })
      setUser(updated)
      notify('Settings and privacy preferences saved.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update settings', 'error')
    } finally {
      setSavingProfile(false)
    }
  }

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setChangingPwd(true)
    try {
      await api.changePassword({ current_password: currentPassword, new_password: newPassword })
      setCurrentPassword('')
      setNewPassword('')
      notify('Password updated successfully.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Password change failed', 'error')
    } finally {
      setChangingPwd(false)
    }
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const data = await api.exportData()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `mindstack-export-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      notify('Knowledge vault exported as JSON.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed', 'error')
    } finally {
      setExporting(false)
    }
  }

  const handleDeleteAccount = async () => {
    if (
      !window.confirm(
        'Are you absolutely sure? This permanently deletes your account, all saved knowledge entries, collections, embeddings, and history.'
      )
    ) {
      return
    }
    try {
      await api.deleteAccount()
      logout()
      notify('Account permanently deleted.', 'info')
      navigate('/')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Deletion failed', 'error')
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Settings &amp; Privacy Controls</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Manage your profile, AI processing privacy controls, security, and data portability.
        </p>
      </div>

      {/* Profile & Privacy */}
      <form onSubmit={handleSaveProfile} className="ms-card p-6 space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
          <UserIcon className="w-4 h-4 text-indigo-400" />
          Profile &amp; AI Preferences
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Full Name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="ms-input" required />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Email Address</label>
            <input value={user?.email || ''} disabled className="ms-input opacity-60 cursor-not-allowed" />
          </div>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1.5">Bio / Research Focus</label>
          <input
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="e.g., Full-stack engineer & ML researcher"
            className="ms-input"
          />
        </div>

        <div className="space-y-3 pt-3 border-t border-white/[0.06]">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <Shield className="w-3.5 h-3.5 text-emerald-400" /> Privacy Controls
          </div>

          <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-[#0B0D14] border border-white/[0.06] cursor-pointer">
            <div>
              <div className="text-xs font-medium text-zinc-100">Local-Only AI Privacy Mode</div>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Never send your saved knowledge entries to external LLM APIs (OpenAI, Gemini, Anthropic). All search,
                RAG synthesis, categorization, and comparison will run strictly on-server.
              </p>
            </div>
            <input
              type="checkbox"
              checked={localOnlyAi}
              onChange={(e) => setLocalOnlyAi(e.target.checked)}
              className="mt-1 rounded border-white/20 bg-transparent text-indigo-500"
            />
          </label>

          <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-[#0B0D14] border border-white/[0.06] cursor-pointer">
            <div>
              <div className="text-xs font-medium text-zinc-100">Automatic AI Smart Categorisation</div>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Automatically assign topic categories and relevant tags when saving new AI responses.
              </p>
            </div>
            <input
              type="checkbox"
              checked={autoCategorize}
              onChange={(e) => setAutoCategorize(e.target.checked)}
              className="mt-1 rounded border-white/20 bg-transparent text-indigo-500"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={savingProfile} className="ms-btn-primary">
            {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Changes
          </button>
        </div>
      </form>

      {/* Live AI & Database Diagnostics */}
      {aiStatus && (
        <div className="ms-card p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Cpu className="w-4 h-4 text-teal-400" />
            AI &amp; Storage Engine Diagnostics
          </div>
          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="p-3 rounded-lg bg-[#0B0D14] border border-white/[0.06]">
              <div className="text-zinc-500 mb-1">Generative LLM</div>
              <div className="font-mono text-zinc-200">{aiStatus.llm_provider}</div>
              <div className="text-[11px] text-zinc-500">{aiStatus.llm_model}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#0B0D14] border border-white/[0.06]">
              <div className="text-zinc-500 mb-1">Vector Embeddings</div>
              <div className="font-mono text-zinc-200">{aiStatus.embedding_provider}</div>
              <div className="text-[11px] text-zinc-500">{aiStatus.embedding_model}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#0B0D14] border border-white/[0.06]">
              <div className="text-zinc-500 mb-1">Database Engine</div>
              <div className="font-mono text-zinc-200">{aiStatus.database_engine}</div>
              <div className="text-[11px] text-zinc-500">Server-side env keys only</div>
            </div>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">{aiStatus.transparency_message}</p>
        </div>
      )}

      {/* Password Change */}
      <form onSubmit={handlePasswordChange} className="ms-card p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
          <KeyRound className="w-4 h-4 text-indigo-400" />
          Update Password
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="ms-input"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="ms-input"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={changingPwd} className="ms-btn-secondary">
            {changingPwd && <Loader2 className="w-4 h-4 animate-spin" />}
            Change Password
          </button>
        </div>
      </form>

      {/* Data Portability & Danger Zone */}
      <div className="ms-card p-6 space-y-4">
        <div className="text-sm font-semibold text-zinc-100">Data Ownership &amp; Account Controls</div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-zinc-200">Export Your Entire Knowledge Vault</div>
            <p className="text-[11px] text-zinc-500">Download all saved entries, notes, tags, and collections as JSON.</p>
          </div>
          <button onClick={handleExport} disabled={exporting} className="ms-btn-secondary text-xs">
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Export JSON
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/[0.06]">
          <div>
            <div className="text-xs font-medium text-rose-300">Delete Account &amp; All Data</div>
            <p className="text-[11px] text-zinc-500">Permanently erase your user account and all isolated knowledge records.</p>
          </div>
          <button
            onClick={handleDeleteAccount}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-medium text-rose-300 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Account
          </button>
        </div>
      </div>
    </div>
  )
}
