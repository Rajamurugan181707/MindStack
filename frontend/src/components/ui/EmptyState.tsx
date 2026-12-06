import React from 'react'

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="ms-card p-10 text-center flex flex-col items-center justify-center max-w-lg mx-auto">
      <div className="w-11 h-11 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-zinc-400 mb-4">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-zinc-100 mb-1.5">{title}</h3>
      <p className="text-sm text-zinc-400 leading-relaxed mb-5">{description}</p>
      {action}
    </div>
  )
}

export function CardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="ms-card p-5 space-y-3 animate-pulse">
          <div className="flex items-center justify-between">
            <div className="h-5 w-24 bg-white/[0.06] rounded-full" />
            <div className="h-4 w-14 bg-white/[0.05] rounded" />
          </div>
          <div className="h-5 w-3/4 bg-white/[0.07] rounded" />
          <div className="space-y-2">
            <div className="h-3.5 w-full bg-white/[0.04] rounded" />
            <div className="h-3.5 w-5/6 bg-white/[0.04] rounded" />
          </div>
          <div className="flex gap-2 pt-2">
            <div className="h-5 w-16 bg-white/[0.05] rounded" />
            <div className="h-5 w-14 bg-white/[0.05] rounded" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso)
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000)
  if (diffSec < 60) return 'just now'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
