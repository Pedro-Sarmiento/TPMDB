import { afterEach, describe, expect, it, vi } from 'vitest'
import { TmdbClient } from '../src/server/tmdb.js'

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body } as Response
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('configured', () => {
  it('is false without a token and true with one', () => {
    expect(new TmdbClient(undefined).configured).toBe(false)
    expect(new TmdbClient('token').configured).toBe(true)
  })
})

describe('search', () => {
  it('rejects when no token is configured', async () => {
    const client = new TmdbClient(undefined)
    await expect(client.search('dune')).rejects.toThrow('TMDB no está configurado')
  })

  it('maps TMDB fields into search results', async () => {
    const results = [{
      id: 1,
      media_type: 'movie',
      title: 'Movie 1',
      release_date: '2020-05-01',
      overview: 'Overview',
      poster_path: '/poster.jpg',
      backdrop_path: null,
    }]
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ results }))
    vi.stubGlobal('fetch', fetchMock)

    const found = await new TmdbClient('token').search('movie')

    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/search/multi?query=movie'), expect.any(Object))
    expect(found[0]).toMatchObject({ tmdbId: 1, title: 'Movie 1', releaseYear: 2020, posterUrl: expect.stringContaining('/poster.jpg') })
  })

  it('drops results whose media type is unsupported', async () => {
    const results = [
      { id: 1, media_type: 'person', title: 'A person' },
      { id: 2, media_type: 'movie', title: 'A movie', release_date: '2020-01-01' },
    ]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ results })))

    const found = await new TmdbClient('token').search('x')

    expect(found).toHaveLength(1)
    expect(found[0]?.tmdbId).toBe(2)
  })

  it('caps results at 12', async () => {
    const results = Array.from({ length: 20 }, (_, index) => ({ id: index, media_type: 'movie', title: `Movie ${index}` }))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ results })))

    const found = await new TmdbClient('token').search('x')

    expect(found).toHaveLength(12)
  })

  it('searches a specific endpoint when mediaType is given', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ results: [] }))
    vi.stubGlobal('fetch', fetchMock)

    await new TmdbClient('token').search('kitty', 'tv')

    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/search/tv?query=kitty'), expect.any(Object))
  })

  it('throws when TMDB responds with an error status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, false, 503)))
    await expect(new TmdbClient('token').search('dune')).rejects.toThrow('503')
  })
})

describe('import', () => {
  it('imports a movie without fetching episodes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ id: 7, title: 'Movie', release_date: '2019-01-01', overview: 'Overview', poster_path: null, backdrop_path: null }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await new TmdbClient('token').import(7, 'movie')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(result.episodes).toEqual([])
    expect(result).toMatchObject({ tmdbId: 7, title: 'Movie', releaseYear: 2019 })
  })

  it('imports a tv show and flattens episodes across seasons', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/tv/9/season/1')) {
        return jsonResponse({ episodes: [{ episode_number: 1, name: 'S1E1', overview: '', air_date: '2021-01-01' }] })
      }
      if (url.includes('/tv/9/season/2')) {
        return jsonResponse({ episodes: [{ episode_number: 1, name: 'S2E1', overview: '', air_date: '2022-01-01' }] })
      }
      return jsonResponse({ id: 9, name: 'Series', first_air_date: '2021-01-01', overview: 'Overview', number_of_seasons: 2 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await new TmdbClient('token').import(9, 'tv')

    expect(result.episodes).toHaveLength(2)
    expect(result.episodes.map((episode) => episode.name).sort()).toEqual(['S1E1', 'S2E1'])
  })
})
