export const mediaTypes = ['movie', 'tv'] as const
export type MediaType = (typeof mediaTypes)[number]

export const mediaStatuses = ['watchlist', 'in_progress', 'watched'] as const
export type MediaStatus = (typeof mediaStatuses)[number]

export interface MediaItem {
  id: string
  mediaType: MediaType
  tmdbId: number | null
  title: string
  releaseYear: number | null
  overview: string
  posterUrl: string | null
  backdropUrl: string | null
  status: MediaStatus
  position: number
  rating: number | null
  ratingIsManual: boolean
  note: string
  completedAt: string | null
  createdAt: string
  updatedAt: string
  progress: SeriesProgress | null
  episodeRatingAverage: number | null
}

export interface SeriesProgress {
  currentSeason: number
  currentEpisode: number
  lastActivityAt: string
}

export interface Episode {
  id: number
  mediaId: string
  seasonNumber: number
  episodeNumber: number
  name: string
  overview: string
  airDate: string | null
  watched: boolean
  rating: number | null
  watchedAt: string | null
}

export interface TmdbSearchResult {
  tmdbId: number
  mediaType: MediaType
  title: string
  releaseYear: number | null
  overview: string
  posterUrl: string | null
  backdropUrl: string | null
}

export interface LibraryResponse {
  items: MediaItem[]
  tmdbConfigured: boolean
}

export interface ManualMediaInput {
  mediaType: MediaType
  title: string
  releaseYear?: number | null
  overview?: string
  posterUrl?: string | null
  status?: MediaStatus
}

export function isStatusAllowed(mediaType: MediaType, status: MediaStatus): boolean {
  return mediaType === 'tv' || status !== 'in_progress'
}

export function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2
}

export function suggestedSeriesRating(ratings: Array<number | null>): number | null {
  const scored = ratings.filter((rating): rating is number => rating !== null)
  if (scored.length === 0) return null
  return roundToHalf(scored.reduce((sum, rating) => sum + rating, 0) / scored.length)
}
