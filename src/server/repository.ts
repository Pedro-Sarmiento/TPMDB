import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import type { Episode, ManualMediaInput, MediaItem, MediaStatus, MediaType } from '../shared/media.js'
import { isStatusAllowed, suggestedSeriesRating } from '../shared/media.js'
import type { RecommendationGroup } from '../shared/recommendations.js'

interface MediaRow {
  id: string
  media_type: MediaType
  tmdb_id: number | null
  title: string
  release_year: number | null
  overview: string
  poster_url: string | null
  backdrop_url: string | null
  status: MediaStatus
  position: number
  rating: number | null
  rating_is_manual: number
  note: string
  completed_at: string | null
  created_at: string
  updated_at: string
  current_season: number | null
  current_episode: number | null
  last_activity_at: string | null
  episode_rating_average: number | null
}

interface EpisodeRow {
  id: number
  media_id: string
  season_number: number
  episode_number: number
  name: string
  overview: string
  air_date: string | null
  watched: number
  rating: number | null
  watched_at: string | null
}

export interface CreateMediaInput extends ManualMediaInput {
  tmdbId?: number | null
  backdropUrl?: string | null
  episodes?: Array<Omit<Episode, 'id' | 'mediaId' | 'watched' | 'rating' | 'watchedAt'>>
}

export interface MediaPatch {
  title?: string
  releaseYear?: number | null
  overview?: string
  posterUrl?: string | null
  backdropUrl?: string | null
  rating?: number | null
  ratingIsManual?: boolean
  note?: string
  completedAt?: string | null
}

export interface EpisodePatch {
  watched?: boolean
  rating?: number | null
  watchedAt?: string | null
}

const mediaSelect = `
  SELECT m.*,
    p.current_season, p.current_episode, p.last_activity_at,
    (SELECT AVG(e.rating) FROM episodes e WHERE e.media_id = m.id AND e.rating IS NOT NULL) AS episode_rating_average
  FROM media_items m
  LEFT JOIN series_progress p ON p.media_id = m.id
`

function mapMedia(row: MediaRow): MediaItem {
  return {
    id: row.id,
    mediaType: row.media_type,
    tmdbId: row.tmdb_id,
    title: row.title,
    releaseYear: row.release_year,
    overview: row.overview,
    posterUrl: row.poster_url,
    backdropUrl: row.backdrop_url,
    status: row.status,
    position: row.position,
    rating: row.rating,
    ratingIsManual: Boolean(row.rating_is_manual),
    note: row.note,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    progress: row.current_season === null ? null : {
      currentSeason: row.current_season,
      currentEpisode: row.current_episode ?? 1,
      lastActivityAt: row.last_activity_at ?? row.updated_at,
    },
    episodeRatingAverage: row.episode_rating_average === null ? null : suggestedSeriesRating([row.episode_rating_average]),
  }
}

function mapEpisode(row: EpisodeRow): Episode {
  return {
    id: row.id,
    mediaId: row.media_id,
    seasonNumber: row.season_number,
    episodeNumber: row.episode_number,
    name: row.name,
    overview: row.overview,
    airDate: row.air_date,
    watched: Boolean(row.watched),
    rating: row.rating,
    watchedAt: row.watched_at,
  }
}

export class MediaRepository {
  constructor(private readonly database: Database.Database) {}

  list(mediaType?: MediaType): MediaItem[] {
    const where = mediaType ? ' WHERE m.media_type = ?' : ''
    const rows = this.database.prepare(`${mediaSelect}${where} ORDER BY m.position, m.updated_at DESC`).all(...(mediaType ? [mediaType] : [])) as MediaRow[]
    return rows.map(mapMedia)
  }

  get(id: string): MediaItem | null {
    const row = this.database.prepare(`${mediaSelect} WHERE m.id = ?`).get(id) as MediaRow | undefined
    return row ? mapMedia(row) : null
  }

  create(input: CreateMediaInput): MediaItem {
    const status = input.status ?? 'watchlist'
    if (!isStatusAllowed(input.mediaType, status)) throw new Error('Estado incompatible con el tipo de contenido')
    const id = randomUUID()
    const now = new Date().toISOString()
    const positionRow = this.database.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM media_items WHERE media_type = ? AND status = ?').get(input.mediaType, status) as { next: number }

    const insert = this.database.transaction(() => {
      this.database.prepare(`
        INSERT INTO media_items (
          id, media_type, tmdb_id, title, release_year, overview, poster_url, backdrop_url,
          status, position, completed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id, input.mediaType, input.tmdbId ?? null, input.title.trim(), input.releaseYear ?? null,
        input.overview ?? '', input.posterUrl ?? null, input.backdropUrl ?? null,
        status, positionRow.next, status === 'watched' ? now.slice(0, 10) : null, now, now,
      )
      if (input.mediaType === 'tv') {
        this.database.prepare('INSERT INTO series_progress (media_id, current_season, current_episode, last_activity_at) VALUES (?, 1, 1, ?)').run(id, now)
        const insertEpisode = this.database.prepare(`
          INSERT INTO episodes (media_id, season_number, episode_number, name, overview, air_date)
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        for (const episode of input.episodes ?? []) {
          insertEpisode.run(id, episode.seasonNumber, episode.episodeNumber, episode.name, episode.overview, episode.airDate)
        }
      }
    })
    insert()
    return this.get(id) as MediaItem
  }

  update(id: string, patch: MediaPatch): MediaItem | null {
    const existing = this.get(id)
    if (!existing) return null
    const fields: string[] = []
    const values: unknown[] = []
    const mapping: Array<[keyof MediaPatch, string, (value: unknown) => unknown]> = [
      ['title', 'title', (value) => String(value).trim()],
      ['releaseYear', 'release_year', (value) => value],
      ['overview', 'overview', (value) => value],
      ['posterUrl', 'poster_url', (value) => value],
      ['backdropUrl', 'backdrop_url', (value) => value],
      ['rating', 'rating', (value) => value],
      ['ratingIsManual', 'rating_is_manual', (value) => value ? 1 : 0],
      ['note', 'note', (value) => value],
      ['completedAt', 'completed_at', (value) => value],
    ]
    for (const [key, column, transform] of mapping) {
      if (key in patch) {
        fields.push(`${column} = ?`)
        values.push(transform(patch[key]))
      }
    }
    if (fields.length === 0) return existing
    fields.push('updated_at = ?')
    values.push(new Date().toISOString(), id)
    this.database.prepare(`UPDATE media_items SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    return this.get(id)
  }

  move(id: string, status: MediaStatus, position?: number): MediaItem | null {
    const existing = this.get(id)
    if (!existing) return null
    if (!isStatusAllowed(existing.mediaType, status)) throw new Error('Estado incompatible con el tipo de contenido')
    const now = new Date().toISOString()
    const nextPosition = position ?? (this.database.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM media_items WHERE media_type = ? AND status = ?').get(existing.mediaType, status) as { next: number }).next
    this.database.prepare(`
      UPDATE media_items
      SET status = ?, position = ?, completed_at = CASE WHEN ? = 'watched' THEN COALESCE(completed_at, ?) ELSE NULL END, updated_at = ?
      WHERE id = ?
    `).run(status, nextPosition, status, now.slice(0, 10), now, id)
    if (existing.mediaType === 'tv' && status === 'in_progress') {
      this.database.prepare('UPDATE series_progress SET last_activity_at = ? WHERE media_id = ?').run(now, id)
    }
    return this.get(id)
  }

  delete(id: string): boolean {
    return this.database.prepare('DELETE FROM media_items WHERE id = ?').run(id).changes > 0
  }

  listEpisodes(mediaId: string): Episode[] {
    return (this.database.prepare('SELECT * FROM episodes WHERE media_id = ? ORDER BY season_number, episode_number').all(mediaId) as EpisodeRow[]).map(mapEpisode)
  }

  updateProgress(mediaId: string, currentSeason: number, currentEpisode: number): MediaItem | null {
    const existing = this.get(mediaId)
    if (!existing || existing.mediaType !== 'tv') return null
    const now = new Date().toISOString()
    this.database.transaction(() => {
      this.database.prepare(`
        UPDATE series_progress SET current_season = ?, current_episode = ?, last_activity_at = ? WHERE media_id = ?
      `).run(currentSeason, currentEpisode, now, mediaId)
      this.database.prepare('UPDATE media_items SET status = ?, updated_at = ? WHERE id = ?').run('in_progress', now, mediaId)
    })()
    return this.get(mediaId)
  }

  updateEpisode(id: number, patch: EpisodePatch): Episode | null {
    const existing = this.database.prepare('SELECT * FROM episodes WHERE id = ?').get(id) as EpisodeRow | undefined
    if (!existing) return null
    const fields: string[] = []
    const values: unknown[] = []
    if ('watched' in patch) {
      fields.push('watched = ?')
      values.push(patch.watched ? 1 : 0)
      fields.push('watched_at = ?')
      values.push(patch.watched ? (patch.watchedAt ?? new Date().toISOString()) : null)
    } else if ('watchedAt' in patch) {
      fields.push('watched_at = ?')
      values.push(patch.watchedAt)
    }
    if ('rating' in patch) {
      fields.push('rating = ?')
      values.push(patch.rating)
    }
    if (fields.length === 0) return mapEpisode(existing)
    values.push(id)
    this.database.transaction(() => {
      this.database.prepare(`UPDATE episodes SET ${fields.join(', ')} WHERE id = ?`).run(...values)
      const updated = this.database.prepare('SELECT * FROM episodes WHERE id = ?').get(id) as EpisodeRow
      if (updated.watched) {
        const now = new Date().toISOString()
        this.database.prepare(`
          UPDATE series_progress SET current_season = ?, current_episode = ?, last_activity_at = ? WHERE media_id = ?
        `).run(updated.season_number, updated.episode_number, now, updated.media_id)
        this.database.prepare('UPDATE media_items SET status = ?, updated_at = ? WHERE id = ?').run('in_progress', now, updated.media_id)
      }
      const media = this.get(updated.media_id)
      if (media && !media.ratingIsManual) {
        const ratings = this.listEpisodes(updated.media_id).map((episode) => episode.rating)
        this.database.prepare('UPDATE media_items SET rating = ? WHERE id = ?').run(suggestedSeriesRating(ratings), updated.media_id)
      }
    })()
    return mapEpisode(this.database.prepare('SELECT * FROM episodes WHERE id = ?').get(id) as EpisodeRow)
  }

  listDismissed(): Array<{ mediaType: MediaType; tmdbId: number | null; title: string }> {
    const rows = this.database.prepare('SELECT media_type, tmdb_id, title FROM dismissed_recommendations').all() as Array<{ media_type: MediaType; tmdb_id: number | null; title: string }>
    return rows.map((row) => ({ mediaType: row.media_type, tmdbId: row.tmdb_id, title: row.title }))
  }

  dismissRecommendation(input: { mediaType: MediaType; tmdbId: number | null; title: string }): void {
    this.database.prepare('INSERT OR IGNORE INTO dismissed_recommendations (media_type, tmdb_id, title, dismissed_at) VALUES (?, ?, ?, ?)')
      .run(input.mediaType, input.tmdbId, input.title.trim(), new Date().toISOString())
    const cached = this.getRecommendations()
    if (!cached) return
    const target = input.title.trim().toLowerCase()
    const groups = cached.groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => !(item.mediaType === input.mediaType
          && ((input.tmdbId !== null && item.tmdbId === input.tmdbId) || item.title.trim().toLowerCase() === target))),
      }))
      .filter((group) => group.items.length > 0)
    this.database.prepare('UPDATE ai_recommendations SET groups = ? WHERE id = 1').run(JSON.stringify(groups))
  }

  getRecommendations(): { groups: RecommendationGroup[]; generatedAt: string } | null {
    const row = this.database.prepare('SELECT groups, generated_at FROM ai_recommendations WHERE id = 1').get() as
      | { groups: string; generated_at: string }
      | undefined
    return row ? { groups: JSON.parse(row.groups) as RecommendationGroup[], generatedAt: row.generated_at } : null
  }

  saveRecommendations(groups: RecommendationGroup[]): string {
    const now = new Date().toISOString()
    this.database.prepare(`
      INSERT INTO ai_recommendations (id, groups, generated_at) VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET groups = excluded.groups, generated_at = excluded.generated_at
    `).run(JSON.stringify(groups), now)
    return now
  }

  close(): void {
    this.database.close()
  }
}
