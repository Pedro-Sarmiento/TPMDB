import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TmdbSearchResult } from '../src/shared/media.js'
import { createDatabase } from '../src/server/database.js'
import { MediaRepository } from '../src/server/repository.js'
import { generateRecommendations } from '../src/server/recommendations.js'
import type { AiClient } from '../src/server/ai.js'
import type { TmdbClient } from '../src/server/tmdb.js'

const repositories: MediaRepository[] = []

function makeRepository(): MediaRepository {
  const repository = new MediaRepository(createDatabase(':memory:'))
  repositories.push(repository)
  return repository
}

function fakeAi(respond: (prompt: string) => string): AiClient {
  return { configured: true, complete: async (prompt: string) => respond(prompt) } as unknown as AiClient
}

function fakeTmdb(configured: boolean, results: Record<string, TmdbSearchResult[]> = {}): TmdbClient {
  return {
    configured,
    search: async (query: string) => results[query] ?? [],
  } as unknown as TmdbClient
}

afterEach(() => {
  for (const repository of repositories.splice(0)) repository.close()
  vi.restoreAllMocks()
})

describe('generateRecommendations', () => {
  it('returns no groups and does not call the AI when the library is empty', async () => {
    const repository = makeRepository()
    const ai = fakeAi(() => { throw new Error('should not be called') })
    const result = await generateRecommendations(repository, ai, fakeTmdb(false))
    expect(result.groups).toEqual([])
    expect(repository.getRecommendations()?.groups).toEqual([])
  })

  it('parses a valid JSON response and persists it', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    const ai = fakeAi(() => JSON.stringify({
      groups: [{ kind: 'general', anchorTitle: null, items: [{ title: 'Arrival', mediaType: 'movie', reason: 'Ciencia ficción reflexiva' }] }],
    }))

    const result = await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(result.groups).toHaveLength(1)
    expect(result.groups[0]).toMatchObject({ kind: 'general', anchorTitle: null })
    expect(result.groups[0]?.items[0]).toMatchObject({ title: 'Arrival', tmdbId: null, posterUrl: null })
    expect(repository.getRecommendations()?.groups).toEqual(result.groups)
  })

  it('strips a ```json code fence before parsing', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    const ai = fakeAi(() => '```json\n' + JSON.stringify({
      groups: [{ kind: 'general', anchorTitle: null, items: [{ title: 'Arrival', mediaType: 'movie', reason: 'x' }] }],
    }) + '\n```')

    const result = await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(result.groups[0]?.items[0]?.title).toBe('Arrival')
  })

  it('throws a clear error when the AI response is not valid JSON', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    const ai = fakeAi(() => 'not json at all')
    await expect(generateRecommendations(repository, ai, fakeTmdb(false))).rejects.toThrow('no se pudo interpretar')
  })

  it('throws a clear error when the JSON does not match the expected shape', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    const ai = fakeAi(() => JSON.stringify({ groups: [{ kind: 'unknown-kind', items: [] }] }))
    await expect(generateRecommendations(repository, ai, fakeTmdb(false))).rejects.toThrow('no se pudo interpretar')
  })

  it('filters out suggestions already in the library', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    const ai = fakeAi(() => JSON.stringify({
      groups: [{
        kind: 'general',
        anchorTitle: null,
        items: [
          { title: 'Dune', mediaType: 'movie', reason: 'ya la tienes' },
          { title: 'Arrival', mediaType: 'movie', reason: 'nueva' },
        ],
      }],
    }))

    const result = await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(result.groups[0]?.items.map((item) => item.title)).toEqual(['Arrival'])
  })

  it('drops a group entirely when all its suggestions are filtered out', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    const ai = fakeAi(() => JSON.stringify({
      groups: [{ kind: 'general', anchorTitle: null, items: [{ title: 'Dune', mediaType: 'movie', reason: 'x' }] }],
    }))

    const result = await generateRecommendations(repository, ai, fakeTmdb(false))
    expect(result.groups).toEqual([])
  })

  it('enriches suggestions with TMDB metadata when configured', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    const ai = fakeAi(() => JSON.stringify({
      groups: [{ kind: 'general', anchorTitle: null, items: [{ title: 'Arrival', mediaType: 'movie', reason: 'x' }] }],
    }))
    const tmdb = fakeTmdb(true, {
      Arrival: [{ tmdbId: 123, mediaType: 'movie', title: 'Arrival', releaseYear: 2016, overview: 'Linguist meets aliens', posterUrl: '/poster.jpg', backdropUrl: null }],
    })

    const result = await generateRecommendations(repository, ai, tmdb)

    expect(result.groups[0]?.items[0]).toMatchObject({ tmdbId: 123, releaseYear: 2016, posterUrl: '/poster.jpg' })
  })

  it('filters a TMDB match whose canonical title is already in the library', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Arrival' })
    const ai = fakeAi(() => JSON.stringify({
      groups: [{ kind: 'general', anchorTitle: null, items: [{ title: 'arriva', mediaType: 'movie', reason: 'x' }] }],
    }))
    const tmdb = fakeTmdb(true, {
      arriva: [{ tmdbId: 123, mediaType: 'movie', title: 'Arrival', releaseYear: 2016, overview: '', posterUrl: null, backdropUrl: null }],
    })

    const result = await generateRecommendations(repository, ai, tmdb)
    expect(result.groups).toEqual([])
  })

  it('anchors more_like/different_from groups on highly and poorly rated titles', async () => {
    const repository = makeRepository()
    const loved = repository.create({ mediaType: 'movie', title: 'Interstellar', status: 'watched' })
    repository.update(loved.id, { rating: 5, ratingIsManual: true })
    const hated = repository.create({ mediaType: 'movie', title: 'Cats', status: 'watched' })
    repository.update(hated.id, { rating: 1, ratingIsManual: true })

    let capturedPrompt = ''
    const ai = fakeAi((prompt) => {
      capturedPrompt = prompt
      return JSON.stringify({ groups: [{ kind: 'general', anchorTitle: null, items: [] }] })
    })

    await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(capturedPrompt).toContain('more_like" con anchorTitle "Interstellar"')
    expect(capturedPrompt).toContain('different_from" con anchorTitle "Cats"')
  })
})
