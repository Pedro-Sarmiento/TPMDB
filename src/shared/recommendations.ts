import type { MediaType } from './media.js'

export type RecommendationKind = 'more_like' | 'different_from' | 'general'

export interface RecommendationItem {
  tmdbId: number | null
  mediaType: MediaType
  title: string
  releaseYear: number | null
  overview: string
  posterUrl: string | null
  reason: string
}

export interface RecommendationGroup {
  kind: RecommendationKind
  anchorTitle: string | null
  items: RecommendationItem[]
}

export interface RecommendationsResponse {
  groups: RecommendationGroup[]
  generatedAt: string | null
  aiConfigured: boolean
}
