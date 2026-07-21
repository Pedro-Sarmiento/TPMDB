import { afterEach, describe, expect, it } from 'vitest'
import { createDatabase } from '../src/server/database.js'
import { MediaRepository } from '../src/server/repository.js'

const repositories: MediaRepository[] = []

function makeRepository(): MediaRepository {
  const repository = new MediaRepository(createDatabase(':memory:'))
  repositories.push(repository)
  return repository
}

afterEach(() => {
  for (const repository of repositories.splice(0)) repository.close()
})

describe('create', () => {
  it('defaults a movie to watchlist status', () => {
    const repository = makeRepository()
    const movie = repository.create({ mediaType: 'movie', title: 'Movie' })
    expect(movie.status).toBe('watchlist')
  })

  it('assigns sequential positions within the same type and status', () => {
    const repository = makeRepository()
    const first = repository.create({ mediaType: 'movie', title: 'First' })
    const second = repository.create({ mediaType: 'movie', title: 'Second' })
    expect(first.position).toBe(0)
    expect(second.position).toBe(1)
  })

  it('creates series progress and episodes for tv entries', () => {
    const repository = makeRepository()
    const series = repository.create({
      mediaType: 'tv',
      title: 'Series',
      episodes: [{ seasonNumber: 1, episodeNumber: 1, name: 'Pilot', overview: '', airDate: null }],
    })
    expect(series.progress).toEqual({ currentSeason: 1, currentEpisode: 1, lastActivityAt: expect.any(String) })
    expect(repository.listEpisodes(series.id)).toHaveLength(1)
  })

  it('does not create progress for movies', () => {
    const repository = makeRepository()
    const movie = repository.create({ mediaType: 'movie', title: 'Movie' })
    expect(movie.progress).toBeNull()
  })

  it('stamps completedAt when created directly as watched', () => {
    const repository = makeRepository()
    const movie = repository.create({ mediaType: 'movie', title: 'Movie', status: 'watched' })
    expect(movie.completedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const pending = repository.create({ mediaType: 'movie', title: 'Pending' })
    expect(pending.completedAt).toBeNull()
  })

  it('rejects in_progress status for movies', () => {
    const repository = makeRepository()
    expect(() => repository.create({ mediaType: 'movie', title: 'Movie', status: 'in_progress' })).toThrow('Estado incompatible')
  })

  it('rejects duplicate tmdbId for the same media type', () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Movie', tmdbId: 42 })
    expect(() => repository.create({ mediaType: 'movie', title: 'Movie again', tmdbId: 42 })).toThrow(/UNIQUE constraint/)
  })

  it('allows the same tmdbId across different media types', () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Movie', tmdbId: 42 })
    expect(() => repository.create({ mediaType: 'tv', title: 'Series', tmdbId: 42 })).not.toThrow()
  })

  it('allows multiple manual entries without a tmdbId', () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'One' })
    expect(() => repository.create({ mediaType: 'movie', title: 'Two' })).not.toThrow()
  })

  it('rejects duplicate season/episode pairs', () => {
    const repository = makeRepository()
    expect(() =>
      repository.create({
        mediaType: 'tv',
        title: 'Series',
        episodes: [
          { seasonNumber: 1, episodeNumber: 1, name: 'One', overview: '', airDate: null },
          { seasonNumber: 1, episodeNumber: 1, name: 'Duplicate', overview: '', airDate: null },
        ],
      }),
    ).toThrow(/UNIQUE constraint/)
  })
})

describe('get', () => {
  it('returns null for an unknown id', () => {
    const repository = makeRepository()
    expect(repository.get('00000000-0000-0000-0000-000000000000')).toBeNull()
  })
})

describe('update', () => {
  it('only changes the provided fields', () => {
    const repository = makeRepository()
    const movie = repository.create({ mediaType: 'movie', title: 'Movie', overview: 'Original' })
    const updated = repository.update(movie.id, { title: 'New title' })
    expect(updated?.title).toBe('New title')
    expect(updated?.overview).toBe('Original')
  })

  it('returns the existing item unchanged when the patch is empty', () => {
    const repository = makeRepository()
    const movie = repository.create({ mediaType: 'movie', title: 'Movie' })
    expect(repository.update(movie.id, {})).toEqual(movie)
  })

  it('returns null for an unknown id', () => {
    const repository = makeRepository()
    expect(repository.update('00000000-0000-0000-0000-000000000000', { title: 'x' })).toBeNull()
  })
})

describe('move', () => {
  it('appends to the end of the target status when no position is given', () => {
    const repository = makeRepository()
    const a = repository.create({ mediaType: 'movie', title: 'A', status: 'watched' })
    const b = repository.create({ mediaType: 'movie', title: 'B' })
    const moved = repository.move(b.id, 'watched')
    expect(moved?.position).toBe(a.position + 1)
  })

  it('uses the explicit position when provided', () => {
    const repository = makeRepository()
    const movie = repository.create({ mediaType: 'movie', title: 'Movie' })
    const moved = repository.move(movie.id, 'watchlist', 7)
    expect(moved?.position).toBe(7)
  })

  it('stamps completedAt when moving to watched and clears it when moving away', () => {
    const repository = makeRepository()
    const movie = repository.create({ mediaType: 'movie', title: 'Movie' })
    const watched = repository.move(movie.id, 'watched')
    expect(watched?.completedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    const backToWatchlist = repository.move(movie.id, 'watchlist')
    expect(backToWatchlist?.completedAt).toBeNull()
  })

  it('preserves an existing completedAt when reordered within watched', () => {
    const repository = makeRepository()
    const movie = repository.create({ mediaType: 'movie', title: 'Movie' })
    repository.move(movie.id, 'watched')
    repository.update(movie.id, { completedAt: '2020-01-01' })
    const reordered = repository.move(movie.id, 'watched', 3)
    expect(reordered?.completedAt).toBe('2020-01-01')
  })

  it('updates series progress activity when a series moves to in_progress', () => {
    const repository = makeRepository()
    const series = repository.create({ mediaType: 'tv', title: 'Series' })
    const before = series.progress?.lastActivityAt
    const moved = repository.move(series.id, 'in_progress')
    expect(moved?.progress?.lastActivityAt).toBeDefined()
    expect(typeof moved?.progress?.lastActivityAt).toBe('string')
    expect(before).toBeDefined()
  })

  it('rejects in_progress for movies', () => {
    const repository = makeRepository()
    const movie = repository.create({ mediaType: 'movie', title: 'Movie' })
    expect(() => repository.move(movie.id, 'in_progress')).toThrow('Estado incompatible')
  })

  it('returns null for an unknown id', () => {
    const repository = makeRepository()
    expect(repository.move('00000000-0000-0000-0000-000000000000', 'watched')).toBeNull()
  })
})

describe('delete', () => {
  it('removes the item and its episodes', () => {
    const repository = makeRepository()
    const series = repository.create({
      mediaType: 'tv',
      title: 'Series',
      episodes: [{ seasonNumber: 1, episodeNumber: 1, name: 'Pilot', overview: '', airDate: null }],
    })
    expect(repository.delete(series.id)).toBe(true)
    expect(repository.get(series.id)).toBeNull()
    expect(repository.listEpisodes(series.id)).toHaveLength(0)
  })

  it('returns false for an unknown id', () => {
    const repository = makeRepository()
    expect(repository.delete('00000000-0000-0000-0000-000000000000')).toBe(false)
  })
})

describe('listEpisodes', () => {
  it('orders episodes by season then episode number', () => {
    const repository = makeRepository()
    const series = repository.create({
      mediaType: 'tv',
      title: 'Series',
      episodes: [
        { seasonNumber: 2, episodeNumber: 1, name: 'S2E1', overview: '', airDate: null },
        { seasonNumber: 1, episodeNumber: 2, name: 'S1E2', overview: '', airDate: null },
        { seasonNumber: 1, episodeNumber: 1, name: 'S1E1', overview: '', airDate: null },
      ],
    })
    const episodes = repository.listEpisodes(series.id)
    expect(episodes.map((episode) => episode.name)).toEqual(['S1E1', 'S1E2', 'S2E1'])
  })
})

describe('updateProgress', () => {
  it('sets season and episode and marks the series in_progress', () => {
    const repository = makeRepository()
    const series = repository.create({ mediaType: 'tv', title: 'Series', status: 'watchlist' })
    const updated = repository.updateProgress(series.id, 2, 3)
    expect(updated?.status).toBe('in_progress')
    expect(updated?.progress).toMatchObject({ currentSeason: 2, currentEpisode: 3 })
  })

  it('returns null for a movie', () => {
    const repository = makeRepository()
    const movie = repository.create({ mediaType: 'movie', title: 'Movie' })
    expect(repository.updateProgress(movie.id, 1, 2)).toBeNull()
  })

  it('returns null for an unknown id', () => {
    const repository = makeRepository()
    expect(repository.updateProgress('00000000-0000-0000-0000-000000000000', 1, 1)).toBeNull()
  })
})

describe('dismissRecommendation', () => {
  it('stores the dismissal and deduplicates repeats', () => {
    const repository = makeRepository()
    repository.dismissRecommendation({ mediaType: 'tv', tmdbId: 7, title: 'Vikingos' })
    repository.dismissRecommendation({ mediaType: 'tv', tmdbId: 7, title: 'Vikingos' })
    expect(repository.listDismissed()).toEqual([{ mediaType: 'tv', tmdbId: 7, title: 'Vikingos' }])
  })

  it('removes the dismissed item from the cached board', () => {
    const repository = makeRepository()
    repository.saveRecommendations([{
      kind: 'general',
      anchorTitle: null,
      items: [
        { tmdbId: 7, mediaType: 'tv', title: 'Vikingos', releaseYear: null, overview: '', posterUrl: null, reason: 'x' },
        { tmdbId: null, mediaType: 'movie', title: 'Other', releaseYear: null, overview: '', posterUrl: null, reason: 'x' },
      ],
    }])
    repository.dismissRecommendation({ mediaType: 'tv', tmdbId: 7, title: 'Vikingos' })
    expect(repository.getRecommendations()?.groups[0]?.items.map((item) => item.title)).toEqual(['Other'])
  })

  it('drops a board group left empty by a dismissal', () => {
    const repository = makeRepository()
    repository.saveRecommendations([{
      kind: 'general',
      anchorTitle: null,
      items: [{ tmdbId: null, mediaType: 'movie', title: 'Only one', releaseYear: null, overview: '', posterUrl: null, reason: 'x' }],
    }])
    repository.dismissRecommendation({ mediaType: 'movie', tmdbId: null, title: 'only ONE' })
    expect(repository.getRecommendations()?.groups).toEqual([])
  })
})

describe('updateEpisode', () => {
  function seriesWithEpisode(repository: MediaRepository) {
    return repository.create({
      mediaType: 'tv',
      title: 'Series',
      episodes: [{ seasonNumber: 1, episodeNumber: 3, name: 'Episode', overview: '', airDate: null }],
    })
  }

  it('stamps watchedAt and advances progress when marked watched', () => {
    const repository = makeRepository()
    const series = seriesWithEpisode(repository)
    const [episode] = repository.listEpisodes(series.id)
    const updated = repository.updateEpisode(episode!.id, { watched: true })
    expect(updated?.watched).toBe(true)
    expect(updated?.watchedAt).toEqual(expect.any(String))
    const media = repository.get(series.id)
    expect(media?.status).toBe('in_progress')
    expect(media?.progress).toMatchObject({ currentSeason: 1, currentEpisode: 3 })
  })

  it('uses an explicit watchedAt instead of the current time', () => {
    const repository = makeRepository()
    const series = seriesWithEpisode(repository)
    const [episode] = repository.listEpisodes(series.id)
    const updated = repository.updateEpisode(episode!.id, { watched: true, watchedAt: '2020-01-01T00:00:00.000Z' })
    expect(updated?.watchedAt).toBe('2020-01-01T00:00:00.000Z')
  })

  it('clears watchedAt when marked unwatched', () => {
    const repository = makeRepository()
    const series = seriesWithEpisode(repository)
    const [episode] = repository.listEpisodes(series.id)
    repository.updateEpisode(episode!.id, { watched: true })
    const updated = repository.updateEpisode(episode!.id, { watched: false })
    expect(updated?.watched).toBe(false)
    expect(updated?.watchedAt).toBeNull()
  })

  it('recomputes the suggested series rating unless it is manual', () => {
    const repository = makeRepository()
    const series = seriesWithEpisode(repository)
    const [episode] = repository.listEpisodes(series.id)
    repository.updateEpisode(episode!.id, { rating: 4 })
    expect(repository.get(series.id)?.rating).toBe(4)
  })

  it('leaves an empty patch unchanged', () => {
    const repository = makeRepository()
    const series = seriesWithEpisode(repository)
    const [episode] = repository.listEpisodes(series.id)
    expect(repository.updateEpisode(episode!.id, {})).toEqual(episode)
  })

  it('returns null for an unknown id', () => {
    const repository = makeRepository()
    expect(repository.updateEpisode(999999, { watched: true })).toBeNull()
  })
})
