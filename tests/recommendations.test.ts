import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TmdbSearchResult } from '../src/shared/media.js'
import { createDatabase } from '../src/server/database.js'
import { MediaRepository } from '../src/server/repository.js'
import { generateRecommendations, pruneRecommendations } from '../src/server/recommendations.js'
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

  it('only anchors on watched items with a rating, ignoring watchlist and unrated titles', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Unrated but watched', status: 'watched' })
    repository.create({ mediaType: 'movie', title: 'Still on the watchlist', status: 'watchlist' })

    let capturedPrompt = ''
    const ai = fakeAi((prompt) => {
      capturedPrompt = prompt
      return JSON.stringify({ groups: [{ kind: 'general', anchorTitle: null, items: [] }] })
    })

    await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(capturedPrompt).not.toContain('Un grupo "more_like"')
    expect(capturedPrompt).not.toContain('Un grupo "different_from"')
  })

  it('caps anchors at 3 loved and 2 disliked titles', async () => {
    const repository = makeRepository()
    for (const title of ['A', 'B', 'C', 'D']) {
      const item = repository.create({ mediaType: 'movie', title, status: 'watched' })
      repository.update(item.id, { rating: 5, ratingIsManual: true })
    }

    let capturedPrompt = ''
    const ai = fakeAi((prompt) => {
      capturedPrompt = prompt
      return JSON.stringify({ groups: [{ kind: 'general', anchorTitle: null, items: [] }] })
    })

    await generateRecommendations(repository, ai, fakeTmdb(false))

    const moreLikeCount = (capturedPrompt.match(/Un grupo "more_like"/g) ?? []).length
    expect(moreLikeCount).toBe(3)
  })

  it('defaults a missing reason to an empty string instead of failing', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    const ai = fakeAi(() => JSON.stringify({
      groups: [{ kind: 'general', anchorTitle: null, items: [{ title: 'Arrival', mediaType: 'movie' }] }],
    }))

    const result = await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(result.groups[0]?.items[0]?.reason).toBe('')
  })

  it('rejects a group with more than 8 items as an unparseable response', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    const items = Array.from({ length: 9 }, (_, index) => ({ title: `Title ${index}`, mediaType: 'movie', reason: 'x' }))
    const ai = fakeAi(() => JSON.stringify({ groups: [{ kind: 'general', anchorTitle: null, items }] }))

    await expect(generateRecommendations(repository, ai, fakeTmdb(false))).rejects.toThrow('no se pudo interpretar')
  })

  it('processes general, more_like and different_from groups from a single response', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Existing' })
    const ai = fakeAi(() => JSON.stringify({
      groups: [
        { kind: 'general', anchorTitle: null, items: [{ title: 'General pick', mediaType: 'movie', reason: 'x' }] },
        { kind: 'more_like', anchorTitle: 'Interstellar', items: [{ title: 'Similar pick', mediaType: 'movie', reason: 'x' }] },
        { kind: 'different_from', anchorTitle: 'Cats', items: [{ title: 'Different pick', mediaType: 'tv', reason: 'x' }] },
      ],
    }))

    const result = await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(result.groups.map((group) => group.kind)).toEqual(['general', 'more_like', 'different_from'])
    expect(result.groups[1]).toMatchObject({ anchorTitle: 'Interstellar' })
    expect(result.groups[2]?.items[0]).toMatchObject({ title: 'Different pick', mediaType: 'tv' })
  })

  it('asks for a mix of series and movies in every group so taste crosses formats', async () => {
    const repository = makeRepository()
    const loved = repository.create({ mediaType: 'tv', title: 'Interstellar TV', status: 'watched' })
    repository.update(loved.id, { rating: 5, ratingIsManual: true })

    let capturedPrompt = ''
    const ai = fakeAi((prompt) => {
      capturedPrompt = prompt
      return JSON.stringify({ groups: [{ kind: 'general', anchorTitle: null, items: [] }] })
    })

    await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(capturedPrompt).toContain('3 series y 3 películas')
    expect(capturedPrompt).toContain('2 series y 2 películas, aunque el título ancla sea de un solo tipo')
    expect(capturedPrompt).toContain('El gusto del usuario cruza formatos')
  })

  it('includes dismissed titles in the prompt as a negative signal', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    repository.dismissRecommendation({ mediaType: 'tv', tmdbId: null, title: 'Vikingos' })

    let capturedPrompt = ''
    const ai = fakeAi((prompt) => {
      capturedPrompt = prompt
      return JSON.stringify({ groups: [{ kind: 'general', anchorTitle: null, items: [] }] })
    })

    await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(capturedPrompt).toContain('descartado porque NO le interesan')
    expect(capturedPrompt).toContain('- Vikingos')
  })

  it('filters new suggestions that were previously dismissed', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    repository.dismissRecommendation({ mediaType: 'movie', tmdbId: null, title: 'Cats' })
    const ai = fakeAi(() => JSON.stringify({
      groups: [{
        kind: 'general',
        anchorTitle: null,
        items: [
          { title: 'Cats', mediaType: 'movie', reason: 'x' },
          { title: 'Arrival', mediaType: 'movie', reason: 'x' },
        ],
      }],
    }))

    const result = await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(result.groups[0]?.items.map((item) => item.title)).toEqual(['Arrival'])
  })

  it('keeps existing board items and appends the new ones on regeneration', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    repository.saveRecommendations([{
      kind: 'general',
      anchorTitle: null,
      items: [{ tmdbId: null, mediaType: 'movie', title: 'Old pick', releaseYear: null, overview: '', posterUrl: null, reason: 'vieja' }],
    }])
    const ai = fakeAi(() => JSON.stringify({
      groups: [{ kind: 'general', anchorTitle: null, items: [{ title: 'New pick', mediaType: 'movie', reason: 'nueva' }] }],
    }))

    const result = await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(result.groups[0]?.items.map((item) => item.title)).toEqual(['Old pick', 'New pick'])
  })

  it('tells the AI not to repeat what is already on the board', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    repository.saveRecommendations([{
      kind: 'general',
      anchorTitle: null,
      items: [{ tmdbId: null, mediaType: 'movie', title: 'Old pick', releaseYear: null, overview: '', posterUrl: null, reason: 'x' }],
    }])

    let capturedPrompt = ''
    const ai = fakeAi((prompt) => {
      capturedPrompt = prompt
      return JSON.stringify({ groups: [{ kind: 'general', anchorTitle: null, items: [] }] })
    })

    await generateRecommendations(repository, ai, fakeTmdb(false))

    expect(capturedPrompt).toContain('ya mostradas al usuario')
    expect(capturedPrompt).toContain('- Old pick')
  })

  it('prunes board items that entered the library since generation', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Dune' })
    repository.saveRecommendations([{
      kind: 'general',
      anchorTitle: null,
      items: [
        { tmdbId: 42, mediaType: 'movie', title: 'Arrival', releaseYear: null, overview: '', posterUrl: null, reason: 'x' },
        { tmdbId: null, mediaType: 'movie', title: 'Other', releaseYear: null, overview: '', posterUrl: null, reason: 'x' },
      ],
    }])
    repository.create({ mediaType: 'movie', title: 'Arrival', tmdbId: 42 })

    const pruned = pruneRecommendations(repository)

    expect(pruned?.groups[0]?.items.map((item) => item.title)).toEqual(['Other'])
  })

  it('searches TMDB using each suggestion own title and media type', async () => {
    const repository = makeRepository()
    repository.create({ mediaType: 'movie', title: 'Existing' })
    const ai = fakeAi(() => JSON.stringify({
      groups: [{
        kind: 'general',
        anchorTitle: null,
        items: [
          { title: 'A Movie', mediaType: 'movie', reason: 'x' },
          { title: 'A Show', mediaType: 'tv', reason: 'x' },
        ],
      }],
    }))
    const searchSpy = vi.fn(async () => [])
    const tmdb = { configured: true, search: searchSpy } as unknown as TmdbClient

    await generateRecommendations(repository, ai, tmdb)

    expect(searchSpy).toHaveBeenCalledWith('A Movie', 'movie')
    expect(searchSpy).toHaveBeenCalledWith('A Show', 'tv')
  })
})
