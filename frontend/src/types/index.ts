export interface User {
  id: number
  email: string
  full_name: string
  bio: string
  local_only_ai: boolean
  auto_categorize: boolean
  created_at: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}

export interface AIPlatform {
  id: number
  name: string
  slug: string
  color: string
  description: string
  website_url: string
}

export interface Category {
  id: number
  name: string
  slug: string
  color: string
  description: string
  is_ai_generated: boolean
  entry_count: number
}

export interface Collection {
  id: number
  name: string
  description: string
  color: string
  icon: string
  entry_count: number
  created_at: string
  updated_at: string
}

export interface TagItem {
  id: number
  name: string
  slug: string
  entry_count: number
}

export interface KnowledgeSummaries {
  short_summary?: string
  bullet_notes?: string[]
  key_takeaways?: string[]
  important_concepts?: Array<{ term: string; explanation: string }>
  revision_notes?: Array<{ question: string; answer: string }>
  ai_mode?: string
}

export interface KnowledgeEntry {
  id: number
  title: string
  original_response: string
  source_prompt: string
  platform: AIPlatform | null
  category: Category | null
  collection_id: number | null
  collection_name: string | null
  tags: string[]
  source_url: string
  user_notes: string
  source_type: string
  source_filename: string
  is_archived: boolean
  is_private: boolean
  is_favourite: boolean
  ai_categorized: boolean
  ai_confidence: number
  view_count: number
  word_count: number
  summaries: KnowledgeSummaries
  last_accessed_at: string | null
  created_at: string
  updated_at: string
}

export interface AIStatus {
  llm_available: boolean
  llm_provider: string
  llm_model: string
  embedding_provider: string
  embedding_model: string
  database_engine: string
  transparency_message: string
}

export interface DashboardSummary {
  stats: {
    total_saved: number
    total_archived: number
    total_collections: number
    total_categories: number
    total_favourites: number
    total_comparisons: number
    total_words: number
    total_views: number
  }
  recently_added: KnowledgeEntry[]
  most_accessed: KnowledgeEntry[]
  platform_distribution: Array<{ name: string; slug: string; color: string; count: number }>
  category_distribution: Array<{ name: string; color: string; count: number }>
  weekly_trend: Array<{ date: string; saved: number }>
  recent_activity: Array<{
    id: number
    action: string
    entity_type: string
    entity_id: number | null
    entity_title: string
    created_at: string
  }>
  ai_status: AIStatus
}

export interface SemanticSearchHit {
  entry: KnowledgeEntry
  similarity_score: number
  matched_snippet: string
  matched_terms: string[]
}

export interface SemanticSearchResponse {
  query: string
  embedding_provider: string
  total_candidates: number
  results: SemanticSearchHit[]
}

export interface SearchHistoryItem {
  id: number
  query: string
  mode: string
  result_count: number
  top_similarity: number
  created_at: string
}

export interface AssistantSource {
  id: number
  title: string
  platform_name: string
  platform_color: string
  category_name: string | null
  similarity_score: number
  excerpt: string
  created_at: string
}

export interface AssistantResponse {
  question: string
  answer: string
  grounded: boolean
  sources: AssistantSource[]
  ai_mode: string
  embedding_provider: string
  transparency_note: string
}

export interface ComparisonResult {
  id: number | null
  title: string
  entries: KnowledgeEntry[]
  ai_mode: string
  verification_notice: string
  summary: string
  similarities: string[]
  differences: string[]
  completeness: Array<{
    entry_id: number
    platform: string
    title?: string
    score: number
    assessment: string
  }>
  missing_information: Array<{
    entry_id: number
    platform: string
    title?: string
    missing_points: string[]
  }>
  contradictions: string[]
  accuracy_indicators: Array<{
    entry_id: number
    platform: string
    title?: string
    indicator_level: 'high' | 'moderate' | 'caution' | string
    signals: string[]
    disclaimer: string
  }>
  created_at: string | null
}

export interface DuplicatePair {
  entry_a: KnowledgeEntry
  entry_b: KnowledgeEntry
  similarity_score: number
  common_information: string[]
  unique_to_a: string[]
  unique_to_b: string[]
}

export interface DuplicateScanResponse {
  threshold: number
  scanned_count: number
  embedding_provider: string
  pairs: DuplicatePair[]
}

export interface ConnectionNode {
  id: number
  title: string
  platform_name: string
  platform_color: string
  category_name: string
  tags: string[]
  word_count: number
  cluster_id: number
  degree: number
}

export interface ConnectionEdge {
  source: number
  target: number
  similarity: number
  shared_concepts: string[]
}

export interface KnowledgeCluster {
  cluster_id: number
  label: string
  entry_ids: number[]
  shared_topics: string[]
  avg_similarity: number
  suggestion: string
}

export interface KnowledgeGraphResponse {
  threshold: number
  embedding_provider: string
  nodes: ConnectionNode[]
  edges: ConnectionEdge[]
  clusters: KnowledgeCluster[]
}

export interface AnalyticsData {
  overview: {
    total_active: number
    total_archived: number
    total_favourites: number
    total_words: number
    avg_words_per_entry: number
    total_views: number
    total_searches: number
    total_comparisons: number
    ai_categorized_ratio: number
    summarized_count: number
  }
  platforms: Array<{
    slug: string
    name: string
    color: string
    count: number
    total_words: number
    total_views: number
    avg_words: number
  }>
  categories: Array<{ name: string; color: string; count: number; views: number }>
  top_tags: Array<{ name: string; count: number }>
  source_breakdown: Array<{ type: string; count: number }>
  timeline: Array<{ date: string; saved: number; searches: number }>
  recent_searches: Array<{
    id: number
    query: string
    result_count: number
    top_similarity: number
    created_at: string
  }>
}
