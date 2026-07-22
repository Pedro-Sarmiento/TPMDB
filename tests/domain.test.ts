import { afterEach, describe, expect, it } from 'vitest'
import { isStatusAllowed, roundToHalf, suggestedSeriesRating } from '../src/shared/media.js'
import { createDatabase } from '../src/server/database.js'
import { MediaRepository } from '../src/server/repository.js'

const repositories: MediaRepository[] = []

afterEach(() => {
  for (const repository of repositories.splice(0)) repository.close()
})

describe('isStatusAllowed', () => {
  it('allows every status for tv', () => {
    expect(isStatusAllowed('tv', 'watchlist')).toBe(true)
    expect(isStatusAllowed('tv', 'in_progress')).toBe(true)
    expect(isStatusAllowed('tv', 'watched')).toBe(true)
  })

  it('rejects in_progress for movies only', () => {
    expect(isStatusAllowed('movie', 'watchlist')).toBe(true)
    expect(isStatusAllowed('movie', 'watched')).toBe(true)
    expect(isStatusAllowed('movie', 'in_progress')).toBe(false)
  })
})

describe('roundToHalf', () => {
  it('rounds to the nearest half point', () => {
    expect(roundToHalf(4.24)).toBe(4)
    expect(roundToHalf(4.26)).toBe(4.5)
    expect(roundToHalf(4.74)).toBe(4.5)
    expect(roundToHalf(4.76)).toBe(5)
  })
})

describe('series ratings', () => {
  it('rounds the suggested episode average to half a star', () => {
    expect(suggestedSeriesRating([4, 5, 4])).toBe(4.5)
    expect(suggestedSeriesRating([null, null])).toBeNull()
  })

  it('ignores unrated episodes when averaging', () => {
    expect(suggestedSeriesRating([null, 3, null, 4])).toBe(3.5)
  })

  it('returns null for an empty list', () => {
    expect(suggestedSeriesRating([])).toBeNull()
  })

  it('handles a single rating', () => {
    expect(suggestedSeriesRating([3])).toBe(3)
  })

  it('updates the suggested series rating but preserves a manual override', () => {
    const repository = new MediaRepository(createDatabase(':memory:'))
    repositories.push(repository)
    const series = repository.create({
      mediaType: 'tv',
      title: 'Test series',
      episodes: [
        { seasonNumber: 1, episodeNumber: 1, name: 'One', overview: '', airDate: null },
        { seasonNumber: 1, episodeNumber: 2, name: 'Two', overview: '', airDate: null },
      ],
    })
    const [first, second] = repository.listEpisodes(series.id)
    expect(first).toBeDefined()
    expect(second).toBeDefined()
    repository.updateEpisode(first!.id, { rating: 4 })
    repository.updateEpisode(second!.id, { rating: 5 })
    expect(repository.get(series.id)?.rating).toBe(4.5)

    repository.update(series.id, { rating: 3, ratingIsManual: true })
    repository.updateEpisode(first!.id, { rating: 1 })
    expect(repository.get(series.id)?.rating).toBe(3)
  })
})
