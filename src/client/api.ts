import type { Episode, LibraryResponse, ManualMediaInput, MediaItem, MediaStatus, MediaType, TmdbSearchResult } from '@shared/media'
import type { RecommendationsResponse } from '@shared/recommendations'

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json', ...init.headers } : init?.headers,
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: 'No se pudo completar la acción' })) as { error?: string }
    throw new ApiError(payload.error ?? 'No se pudo completar la acción', response.status)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const api = {
  library: () => request<LibraryResponse>('/api/library'),
  createManual: (input: ManualMediaInput) => request<MediaItem>('/api/media', { method: 'POST', body: JSON.stringify(input) }),
  importTmdb: (tmdbId: number, mediaType: MediaType, status?: MediaStatus) => request<MediaItem>('/api/media/import', { method: 'POST', body: JSON.stringify({ tmdbId, mediaType, status }) }),
  updateMedia: (id: string, patch: Partial<MediaItem>) => request<MediaItem>(`/api/media/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  moveMedia: (id: string, status: MediaStatus) => request<MediaItem>(`/api/media/${id}/move`, { method: 'POST', body: JSON.stringify({ status }) }),
  deleteMedia: (id: string) => request<void>(`/api/media/${id}`, { method: 'DELETE' }),
  episodes: (id: string) => request<{ episodes: Episode[] }>(`/api/media/${id}/episodes`),
  updateProgress: (id: string, currentSeason: number, currentEpisode: number) => request<MediaItem>(`/api/media/${id}/progress`, { method: 'PUT', body: JSON.stringify({ currentSeason, currentEpisode }) }),
  updateEpisode: (id: number, patch: Partial<Episode>) => request<Episode>(`/api/episodes/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  searchTmdb: (query: string, mediaType?: MediaType, signal?: AbortSignal) => {
    const params = new URLSearchParams({ q: query })
    if (mediaType) params.set('mediaType', mediaType)
    return request<{ results: TmdbSearchResult[] }>(`/api/tmdb/search?${params}`, { signal })
  },
  recommendations: () => request<RecommendationsResponse>('/api/recommendations'),
  generateRecommendations: () => request<RecommendationsResponse>('/api/recommendations/generate', { method: 'POST' }),
  dismissRecommendation: (mediaType: MediaType, title: string, tmdbId: number | null) =>
    request<RecommendationsResponse>('/api/recommendations/dismiss', { method: 'POST', body: JSON.stringify({ mediaType, title, tmdbId }) }),
}
