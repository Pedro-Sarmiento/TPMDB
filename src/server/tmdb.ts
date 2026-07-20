import type { Episode, MediaType, TmdbSearchResult } from '../shared/media.js'

const apiBase = 'https://api.themoviedb.org/3'
const imageBase = 'https://image.tmdb.org/t/p'

interface TmdbSearchItem {
  id: number
  media_type?: 'movie' | 'tv' | 'person'
  title?: string
  name?: string
  release_date?: string
  first_air_date?: string
  overview?: string
  poster_path?: string | null
  backdrop_path?: string | null
}

interface TmdbSearchResponse {
  results: TmdbSearchItem[]
}

interface TmdbTvDetail extends TmdbSearchItem {
  number_of_seasons?: number
}

interface TmdbSeasonResponse {
  episodes?: Array<{
    episode_number: number
    name: string
    overview?: string
    air_date?: string | null
  }>
}

export interface TmdbImportResult extends TmdbSearchResult {
  episodes: Array<Omit<Episode, 'id' | 'mediaId' | 'watched' | 'rating' | 'watchedAt'>>
}

function toResult(item: TmdbSearchItem, forcedType?: MediaType): TmdbSearchResult | null {
  const mediaType = forcedType ?? (item.media_type === 'movie' || item.media_type === 'tv' ? item.media_type : null)
  if (!mediaType) return null
  const date = mediaType === 'movie' ? item.release_date : item.first_air_date
  return {
    tmdbId: item.id,
    mediaType,
    title: item.title ?? item.name ?? 'Sin título',
    releaseYear: date ? Number(date.slice(0, 4)) : null,
    overview: item.overview ?? '',
    posterUrl: item.poster_path ? `${imageBase}/w500${item.poster_path}` : null,
    backdropUrl: item.backdrop_path ? `${imageBase}/w1280${item.backdrop_path}` : null,
  }
}

export class TmdbClient {
  constructor(private readonly token: string | undefined) {}

  get configured(): boolean {
    return Boolean(this.token)
  }

  private async request<T>(path: string, signal?: AbortSignal): Promise<T> {
    if (!this.token) throw new Error('TMDB no está configurado')
    const response = await fetch(`${apiBase}${path}`, {
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'application/json',
      },
      signal,
    })
    if (!response.ok) throw new Error(`TMDB respondió con estado ${response.status}`)
    return response.json() as Promise<T>
  }

  async search(query: string, mediaType?: MediaType, signal?: AbortSignal): Promise<TmdbSearchResult[]> {
    const endpoint = mediaType ? `/search/${mediaType}` : '/search/multi'
    const result = await this.request<TmdbSearchResponse>(`${endpoint}?query=${encodeURIComponent(query)}&language=es-ES&include_adult=false`, signal)
    return result.results
      .map((item) => toResult(item, mediaType))
      .filter((item): item is TmdbSearchResult => item !== null)
      .slice(0, 12)
  }

  async import(tmdbId: number, mediaType: MediaType): Promise<TmdbImportResult> {
    const detail = await this.request<TmdbTvDetail>(`/${mediaType}/${tmdbId}?language=es-ES`)
    const base = toResult(detail, mediaType)
    if (!base) throw new Error('TMDB devolvió un título no compatible')
    const episodes: TmdbImportResult['episodes'] = []
    if (mediaType === 'tv') {
      const seasonCount = Math.min(detail.number_of_seasons ?? 0, 40)
      const seasons = await Promise.all(
        Array.from({ length: seasonCount }, (_, index) => index + 1).map(async (seasonNumber) => {
          const season = await this.request<TmdbSeasonResponse>(`/tv/${tmdbId}/season/${seasonNumber}?language=es-ES`)
          return (season.episodes ?? []).map((episode) => ({
            seasonNumber,
            episodeNumber: episode.episode_number,
            name: episode.name,
            overview: episode.overview ?? '',
            airDate: episode.air_date ?? null,
          }))
        }),
      )
      episodes.push(...seasons.flat())
    }
    return { ...base, episodes }
  }
}
