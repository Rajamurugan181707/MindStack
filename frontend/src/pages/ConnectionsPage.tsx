import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FolderPlus, Loader2, Network, Sparkles } from 'lucide-react'
import { api } from '../api/client'
import { useToast } from '../context/ToastContext'
import type { ConnectionNode, KnowledgeCluster, KnowledgeGraphResponse } from '../types'
import { EmptyState } from '../components/ui/EmptyState'
import { PlatformBadge } from '../components/ui/Badges'

const CLUSTER_COLORS = ['#6366F1', '#14B8A6', '#A855F7', '#F59E0B', '#EC4899', '#3B82F6', '#10B981']

export function ConnectionsPage() {
  const { notify } = useToast()
  const [threshold, setThreshold] = useState(0.28)
  const [graph, setGraph] = useState<KnowledgeGraphResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null)
  const [creatingCluster, setCreatingCluster] = useState<number | null>(null)

  const loadGraph = useCallback(
    async (t: number) => {
      setLoading(true)
      try {
        const res = await api.knowledgeGraph(t)
        setGraph(res)
        if (res.nodes.length > 0 && !selectedNodeId) {
          setSelectedNodeId(res.nodes[0].id)
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to build knowledge graph', 'error')
      } finally {
        setLoading(false)
      }
    },
    [notify, selectedNodeId]
  )

  useEffect(() => {
    const timer = setTimeout(() => loadGraph(threshold), 180)
    return () => clearTimeout(timer)
  }, [threshold, loadGraph])

  // Deterministic cluster-aware radial SVG layout
  const layout = useMemo(() => {
    if (!graph || graph.nodes.length === 0) return new Map<number, { x: number; y: number }>()
    const width = 760
    const height = 460
    const cx = width / 2
    const cy = height / 2
    const positions = new Map<number, { x: number; y: number }>()

    const groups = new Map<number, ConnectionNode[]>()
    graph.nodes.forEach((n) => {
      const list = groups.get(n.cluster_id) || []
      list.push(n)
      groups.set(n.cluster_id, list)
    })

    const clusterList = Array.from(groups.values())
    const totalClusters = clusterList.length

    clusterList.forEach((nodes, cIdx) => {
      const clusterAngle = (2 * Math.PI * cIdx) / Math.max(1, totalClusters) - Math.PI / 2
      const clusterRadius = totalClusters === 1 ? 0 : Math.min(165, 95 + totalClusters * 12)
      const ccx = cx + clusterRadius * Math.cos(clusterAngle)
      const ccy = cy + clusterRadius * Math.sin(clusterAngle)

      if (nodes.length === 1) {
        positions.set(nodes[0].id, {
          x: Math.max(55, Math.min(width - 55, ccx)),
          y: Math.max(45, Math.min(height - 45, ccy)),
        })
      } else {
        const innerR = Math.min(115, 42 + nodes.length * 14)
        nodes.forEach((n, i) => {
          const a = (2 * Math.PI * i) / nodes.length + cIdx * 0.4
          positions.set(n.id, {
            x: Math.max(55, Math.min(width - 55, ccx + innerR * Math.cos(a))),
            y: Math.max(45, Math.min(height - 45, ccy + innerR * Math.sin(a))),
          })
        })
      }
    })

    return positions
  }, [graph])

  const selectedNode = graph?.nodes.find((n) => n.id === selectedNodeId) || null
  const connectedEdges = useMemo(() => {
    if (!graph || !selectedNodeId) return []
    return graph.edges.filter((e) => e.source === selectedNodeId || e.target === selectedNodeId)
  }, [graph, selectedNodeId])

  const handleTurnClusterIntoCollection = async (cluster: KnowledgeCluster) => {
    setCreatingCluster(cluster.cluster_id)
    try {
      const created = await api.createCollection({
        name: cluster.label.slice(0, 80),
        description: cluster.suggestion,
        color: CLUSTER_COLORS[(cluster.cluster_id - 1) % CLUSTER_COLORS.length],
        icon: 'network',
      })
      await api.assignToCollection(created.id, cluster.entry_ids)
      notify(`Created collection "${created.name}" with ${cluster.entry_ids.length} connected entries!`)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create collection from cluster', 'error')
    } finally {
      setCreatingCluster(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100 flex items-center gap-2">
            <Network className="w-5 h-5 text-indigo-400" />
            Knowledge Connections
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Discover hidden semantic relationships and connected knowledge clusters across your saved AI conversations.
          </p>
        </div>

        <div className="ms-card px-4 py-2.5 flex items-center gap-3">
          <span className="text-xs text-zinc-400 whitespace-nowrap">Similarity Threshold</span>
          <input
            type="range"
            min={0.12}
            max={0.75}
            step={0.02}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-28 accent-indigo-500"
          />
          <span className="font-mono text-xs text-indigo-300 w-10 text-right">
            {Math.round(threshold * 100)}%
          </span>
        </div>
      </div>

      {loading && !graph ? (
        <div className="ms-card p-16 flex items-center justify-center gap-2 text-sm text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-400" /> Computing embedding similarity graph...
        </div>
      ) : !graph || graph.nodes.length === 0 ? (
        <EmptyState
          icon={<Network className="w-5 h-5 text-indigo-400" />}
          title="No entries to map yet"
          description="Save at least two related AI responses (e.g., Machine Learning fundamentals, Python ML libraries, and Cricket prediction models) to visualize their semantic connections."
          action={
            <Link to="/add" className="ms-btn-primary">
              Add Knowledge
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Interactive Visual Knowledge Map */}
            <div className="ms-card p-4 lg:col-span-2 space-y-3">
              <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
                <span>
                  <strong className="text-zinc-200">{graph.nodes.length}</strong> nodes ·{' '}
                  <strong className="text-zinc-200">{graph.edges.length}</strong> semantic connections ·{' '}
                  <strong className="text-zinc-200">{graph.clusters.length}</strong> knowledge areas
                </span>
                <span className="font-mono text-[11px] text-zinc-500">{graph.embedding_provider}</span>
              </div>

              <div className="rounded-xl bg-[#090B10] border border-white/[0.06] overflow-hidden">
                <svg viewBox="0 0 760 460" className="w-full h-[380px] sm:h-[440px]">
                  <defs>
                    <pattern id="msGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width="760" height="460" fill="url(#msGrid)" />

                  {/* Edges */}
                  {graph.edges.map((edge, idx) => {
                    const p1 = layout.get(edge.source)
                    const p2 = layout.get(edge.target)
                    if (!p1 || !p2) return null
                    const isHighlighted = edge.source === selectedNodeId || edge.target === selectedNodeId
                    return (
                      <g key={`${edge.source}-${edge.target}-${idx}`}>
                        <line
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke={isHighlighted ? '#818CF8' : 'rgba(148,163,184,0.22)'}
                          strokeWidth={isHighlighted ? Math.max(1.8, edge.similarity * 3.5) : 1.2}
                          strokeOpacity={isHighlighted ? 0.9 : 0.6}
                        />
                        {isHighlighted && (
                          <text
                            x={(p1.x + p2.x) / 2}
                            y={(p1.y + p2.y) / 2 - 5}
                            textAnchor="middle"
                            fill="#A5B4FC"
                            fontSize="10"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {Math.round(edge.similarity * 100)}%
                          </text>
                        )}
                      </g>
                    )
                  })}

                  {/* Nodes */}
                  {graph.nodes.map((node) => {
                    const pos = layout.get(node.id)
                    if (!pos) return null
                    const isSelected = node.id === selectedNodeId
                    const r = Math.min(20, 11 + node.degree * 2)
                    const clusterColor = CLUSTER_COLORS[(node.cluster_id - 1) % CLUSTER_COLORS.length]
                    return (
                      <g
                        key={node.id}
                        transform={`translate(${pos.x}, ${pos.y})`}
                        onClick={() => setSelectedNodeId(node.id)}
                        className="cursor-pointer"
                      >
                        {isSelected && (
                          <circle r={r + 7} fill="none" stroke="#818CF8" strokeWidth="1.5" strokeOpacity="0.65" />
                        )}
                        <circle
                          r={r}
                          fill={node.platform_color}
                          fillOpacity={isSelected ? 0.95 : 0.78}
                          stroke={clusterColor}
                          strokeWidth={isSelected ? 2.5 : 1.5}
                        />
                        <text
                          y={r + 14}
                          textAnchor="middle"
                          fill={isSelected ? '#F4F4F5' : '#A1A1AA'}
                          fontSize="10.5"
                          fontWeight={isSelected ? 600 : 400}
                        >
                          {node.title.length > 22 ? node.title.slice(0, 21) + '…' : node.title}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              </div>
            </div>

            {/* Selected Node Inspector */}
            <div className="ms-card p-5 space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Selected Node Inspector
              </div>
              {selectedNode ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <PlatformBadge name={selectedNode.platform_name} color={selectedNode.platform_color} size="xs" />
                    <Link
                      to={`/vault/${selectedNode.id}`}
                      className="block text-sm font-semibold text-zinc-100 hover:text-indigo-300"
                    >
                      {selectedNode.title}
                    </Link>
                    <div className="text-xs text-zinc-400">
                      Category: <span className="text-zinc-200">{selectedNode.category_name}</span> ·{' '}
                      <span className="font-mono">{selectedNode.word_count}w</span>
                    </div>
                  </div>

                  {selectedNode.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedNode.tags.map((t) => (
                        <span
                          key={t}
                          className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.06] text-zinc-300"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2 pt-3 border-t border-white/[0.06]">
                    <div className="text-xs font-medium text-zinc-300">
                      Direct Connections ({connectedEdges.length})
                    </div>
                    {connectedEdges.length === 0 ? (
                      <p className="text-xs text-zinc-500">
                        No connections above {Math.round(threshold * 100)}%. Try lowering the threshold slider.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                        {connectedEdges.map((edge, idx) => {
                          const otherId = edge.source === selectedNode.id ? edge.target : edge.source
                          const other = graph.nodes.find((n) => n.id === otherId)
                          if (!other) return null
                          return (
                            <button
                              key={idx}
                              onClick={() => setSelectedNodeId(other.id)}
                              className="w-full text-left p-2.5 rounded-lg bg-[#0B0D14] hover:bg-[#141824] border border-white/[0.06] space-y-1 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-zinc-200 line-clamp-1">{other.title}</span>
                                <span className="font-mono text-[11px] text-indigo-300 shrink-0">
                                  {Math.round(edge.similarity * 100)}%
                                </span>
                              </div>
                              {edge.shared_concepts.length > 0 && (
                                <div className="text-[11px] text-zinc-500">
                                  Shared: {edge.shared_concepts.join(', ')}
                                </div>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-500">Click any node in the graph to inspect its relationships.</p>
              )}
            </div>
          </div>

          {/* Discovered Knowledge Clusters */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-zinc-100">
                Suggested Connected Knowledge Areas ({graph.clusters.length})
              </h2>
            </div>

            {graph.clusters.length === 0 ? (
              <div className="ms-card p-6 text-xs text-zinc-400">
                No multi-entry clusters detected at {Math.round(threshold * 100)}% threshold. Lower the slider or save
                more related AI responses to form connected knowledge areas.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {graph.clusters.map((cluster) => (
                  <div key={cluster.cluster_id} className="ms-card p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-zinc-100">{cluster.label}</div>
                        <div className="text-[11px] font-mono text-indigo-300 mt-0.5">
                          {cluster.entry_ids.length} connected entries · avg similarity{' '}
                          {Math.round(cluster.avg_similarity * 100)}%
                        </div>
                      </div>
                      <button
                        onClick={() => handleTurnClusterIntoCollection(cluster)}
                        disabled={creatingCluster === cluster.cluster_id}
                        className="ms-btn-secondary text-xs py-1.5 px-2.5 shrink-0"
                      >
                        {creatingCluster === cluster.cluster_id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FolderPlus className="w-3.5 h-3.5 text-indigo-400" />
                        )}
                        Save as Collection
                      </button>
                    </div>

                    <p className="text-xs text-zinc-400 leading-relaxed">{cluster.suggestion}</p>

                    <div className="flex flex-wrap gap-1.5">
                      {cluster.shared_topics.map((topic) => (
                        <span
                          key={topic}
                          className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
