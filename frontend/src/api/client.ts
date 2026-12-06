import type {
  AIPlatform,
  AIStatus,
  AnalyticsData,
  AssistantResponse,
  AuthResponse,
  Category,
  Collection,
  ComparisonResult,
  DashboardSummary,
  DuplicateScanResponse,
  KnowledgeEntry,
  KnowledgeGraphResponse,
  SearchHistoryItem,
  SemanticSearchResponse,
  TagItem,
  User,
} from '../types'

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const TOKEN_KEY = 'mindstack_token'

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken()
  const headers = new Headers(options.headers || {})
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const errData = await response.json()
      if (typeof errData.detail === 'string') {
        message = errData.detail
      } else if (Array.isArray(errData.detail) && errData.detail.length > 0) {
        message = errData.detail.map((d: { msg?: string }) => d.msg).join(', ')
      }
    } catch {
      // ignore json parse failure
    }
    if (response.status === 401 && path !== '/api/auth/login') {
      setStoredToken(null)
    }
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const api = {
  // Auth
  register: (data: { full_name: string; email: string; password: string }) =>
    request<AuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  login: (data: { email: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  me: () => request<User>('/api/auth/me'),
  updateProfile: (data: Partial<Pick<User, 'full_name' | 'bio' | 'local_only_ai' | 'auto_categorize'>>) =>
    request<User>('/api/auth/profile', { method: 'PATCH', body: JSON.stringify(data) }),
  changePassword: (data: { current_password: string; new_password: string }) =>
    request<{ message: string }>('/api/auth/password', { method: 'POST', body: JSON.stringify(data) }),
  exportData: () => request<Record<string, unknown>>('/api/auth/export'),
  deleteAccount: () => request<{ message: string }>('/api/auth/account', { method: 'DELETE' }),
  aiStatus: () => request<AIStatus>('/api/system/ai-status'),

  // Dashboard & Analytics
  dashboardSummary: () => request<DashboardSummary>('/api/dashboard/summary'),
  analytics: () => request<AnalyticsData>('/api/analytics'),

  // Metadata
  platforms: () => request<AIPlatform[]>('/api/platforms'),
  categories: () => request<Category[]>('/api/categories'),
  createCategory: (data: { name: string; color?: string; description?: string }) =>
    request<Category>('/api/categories', { method: 'POST', body: JSON.stringify(data) }),
  deleteCategory: (id: number) => request<{ message: string }>(`/api/categories/${id}`, { method: 'DELETE' }),
  tags: () => request<TagItem[]>('/api/tags'),

  // Collections
  collections: () => request<Collection[]>('/api/collections'),
  createCollection: (data: { name: string; description?: string; color?: string; icon?: string }) =>
    request<Collection>('/api/collections', { method: 'POST', body: JSON.stringify(data) }),
  updateCollection: (id: number, data: Partial<{ name: string; description: string; color: string; icon: string }>) =>
    request<Collection>(`/api/collections/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteCollection: (id: number) => request<{ message: string }>(`/api/collections/${id}`, { method: 'DELETE' }),
  assignToCollection: (collectionId: number, entryIds: number[]) =>
    request<{ assigned: number }>(`/api/collections/${collectionId}/assign`, {
      method: 'POST',
      body: JSON.stringify({ entry_ids: entryIds }),
    }),

  // Knowledge Vault
  listKnowledge: (params: Record<string, string | number | boolean | undefined> = {}) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) qs.set(k, String(v))
    })
    const query = qs.toString()
    return request<KnowledgeEntry[]>(`/api/knowledge${query ? `?${query}` : ''}`)
  },
  getKnowledge: (id: number, trackView = true) =>
    request<KnowledgeEntry>(`/api/knowledge/${id}?track_view=${trackView}`),
  createKnowledge: (data: {
    title: string
    original_response: string
    source_prompt?: string
    platform_slug: string
    category_name?: string
    collection_id?: number | null
    tags?: string[]
    source_url?: string
    user_notes?: string
    source_type?: string
    source_filename?: string
    is_private?: boolean
    auto_categorize?: boolean
  }) => request<KnowledgeEntry>('/api/knowledge', { method: 'POST', body: JSON.stringify(data) }),
  updateKnowledge: (
    id: number,
    data: Partial<{
      title: string
      original_response: string
      source_prompt: string
      platform_slug: string
      category_name: string
      collection_id: number | null
      clear_collection: boolean
      tags: string[]
      source_url: string
      user_notes: string
      is_archived: boolean
      is_private: boolean
    }>
  ) => request<KnowledgeEntry>(`/api/knowledge/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteKnowledge: (id: number) => request<{ message: string }>(`/api/knowledge/${id}`, { method: 'DELETE' }),
  toggleFavourite: (id: number) =>
    request<{ knowledge_id: number; is_favourite: boolean }>(`/api/knowledge/${id}/favourite`, { method: 'POST' }),
  toggleArchive: (id: number) =>
    request<{ knowledge_id: number; is_archived: boolean }>(`/api/knowledge/${id}/archive`, { method: 'POST' }),
  categorizePreview: (title: string, content: string) =>
    request<{ category: string; tags: string[]; confidence: number; ai_mode: string; reasoning: string }>(
      '/api/knowledge/categorize-preview',
      { method: 'POST', body: JSON.stringify({ title, content }) }
    ),
  uploadExtract: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return request<{
      filename: string
      suggested_title: string
      extracted_text: string
      word_count: number
      file_size_bytes: number
      suggested_category: string
      suggested_tags: string[]
      ai_mode: string
    }>('/api/knowledge/upload-extract', { method: 'POST', body: formData })
  },
  summarizeKnowledge: (id: number, mode = 'all', forceRefresh = false) =>
    request<{
      knowledge_id: number
      mode: string
      summaries: KnowledgeEntry['summaries']
      ai_mode: string
      preserved_original: boolean
    }>(`/api/knowledge/${id}/summarize`, {
      method: 'POST',
      body: JSON.stringify({ mode, force_refresh: forceRefresh }),
    }),
  similarEntries: (id: number, limit = 5) =>
    request<{
      embedding_provider: string
      items: Array<{ entry: KnowledgeEntry; similarity_score: number; matched_terms: string[] }>
    }>(`/api/knowledge/${id}/similar?limit=${limit}`),

  // Semantic Search
  semanticSearch: (data: {
    query: string
    limit?: number
    platform_slug?: string
    category_id?: number
    collection_id?: number
    include_archived?: boolean
  }) => request<SemanticSearchResponse>('/api/search/semantic', { method: 'POST', body: JSON.stringify(data) }),
  searchHistory: () => request<SearchHistoryItem[]>('/api/search/history'),
  clearSearchHistory: () => request<{ message: string }>('/api/search/history', { method: 'DELETE' }),

  // RAG Assistant
  askAssistant: (data: { question: string; top_k?: number; collection_id?: number | null; platform_slug?: string }) =>
    request<AssistantResponse>('/api/assistant/ask', { method: 'POST', body: JSON.stringify(data) }),

  // Cross-AI Comparison
  compareEntries: (data: { knowledge_ids: number[]; title?: string; save_comparison?: boolean }) =>
    request<ComparisonResult>('/api/compare', { method: 'POST', body: JSON.stringify(data) }),
  comparisonHistory: () =>
    request<
      Array<{
        id: number
        title: string
        knowledge_ids: number[]
        ai_mode: string
        summary: string
        result: ComparisonResult
        created_at: string
      }>
    >('/api/compare/history'),
  deleteComparison: (id: number) => request<{ message: string }>(`/api/compare/${id}`, { method: 'DELETE' }),

  // Duplicate Detection
  scanDuplicates: (threshold = 0.62) =>
    request<DuplicateScanResponse>(`/api/duplicates/scan?threshold=${threshold}`),
  mergeDuplicates: (data: {
    primary_id: number
    secondary_id: number
    merged_title?: string
    append_secondary_content?: boolean
    combine_notes?: boolean
    combine_tags?: boolean
  }) => request<KnowledgeEntry>('/api/duplicates/merge', { method: 'POST', body: JSON.stringify(data) }),

  // Connected Knowledge
  knowledgeGraph: (threshold = 0.28) =>
    request<KnowledgeGraphResponse>(`/api/connections/graph?threshold=${threshold}`),
}
