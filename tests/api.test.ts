import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/server/app.js'

const apps: FastifyInstance[] = []
const missingId = '00000000-0000-0000-0000-000000000000'

async function makeApp(options: Parameters<typeof buildApp>[0] = {}) {
  const app = await buildApp({ databasePath: ':memory:', staticRoot: '/missing', seedDemo: false, ...options })
  apps.push(app)
  return app
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()))
})

describe('media API', () => {
  it('creates, moves and lists a movie', async () => {
    const app = await makeApp()
    const created = await app.inject({
      method: 'POST',
      url: '/api/media',
      payload: { mediaType: 'movie', title: 'Love at First Sight', releaseYear: 2023 },
    })
    expect(created.statusCode).toBe(201)
    const movie = created.json()

    const moved = await app.inject({ method: 'POST', url: `/api/media/${movie.id}/move`, payload: { status: 'watched' } })
    expect(moved.statusCode).toBe(200)
    expect(moved.json().completedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    const library = await app.inject({ method: 'GET', url: '/api/library' })
    expect(library.json().items).toHaveLength(1)
    expect(library.json().items[0].status).toBe('watched')
  })

  it('rejects the in-progress state for movies', async () => {
    const app = await makeApp()
    const created = await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'movie', title: 'Movie' } })
    const response = await app.inject({ method: 'POST', url: `/api/media/${created.json().id}/move`, payload: { status: 'in_progress' } })
    expect(response.statusCode).toBe(400)
    expect(response.json().error).toContain('incompatible')
  })

  it('falls back to manual entry when TMDB is not configured', async () => {
    const app = await makeApp({ tmdbToken: undefined })
    const library = await app.inject({ method: 'GET', url: '/api/library' })
    expect(library.json().tmdbConfigured).toBe(false)
    const search = await app.inject({ method: 'GET', url: '/api/tmdb/search?q=test&mediaType=tv' })
    expect(search.statusCode).toBe(500)
    expect(search.json().error).toContain('no está configurado')
  })

  it('reports ok on the health endpoint', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'GET', url: '/api/health' })
    expect(response.json()).toEqual({ ok: true })
  })

  it('exposes request metrics in Prometheus format', async () => {
    const app = await makeApp()
    await app.inject({ method: 'GET', url: '/api/health' })
    const response = await app.inject({ method: 'GET', url: '/metrics' })
    expect(response.statusCode).toBe(200)
    expect(response.body).toContain('http_requests_total')
    expect(response.body).toContain('http_request_duration_seconds')
  })

  it('rejects a title that is missing', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'movie', title: '' } })
    expect(response.statusCode).toBe(400)
  })

  it('rejects an invalid media type', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'song', title: 'Not a movie' } })
    expect(response.statusCode).toBe(400)
  })

  it('rejects a poster url that is not a url', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'movie', title: 'Movie', posterUrl: 'not-a-url' } })
    expect(response.statusCode).toBe(400)
  })

  it('404s when reading an unknown media item', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'GET', url: `/api/media/${missingId}` })
    expect(response.statusCode).toBe(404)
  })

  it('reads a single media item', async () => {
    const app = await makeApp()
    const created = await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'movie', title: 'Movie' } })
    const response = await app.inject({ method: 'GET', url: `/api/media/${created.json().id}` })
    expect(response.statusCode).toBe(200)
    expect(response.json().title).toBe('Movie')
  })

  it('patches an existing media item', async () => {
    const app = await makeApp()
    const created = await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'movie', title: 'Movie' } })
    const patched = await app.inject({ method: 'PATCH', url: `/api/media/${created.json().id}`, payload: { note: 'Great one' } })
    expect(patched.statusCode).toBe(200)
    expect(patched.json().note).toBe('Great one')
  })

  it('404s when patching an unknown media item', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'PATCH', url: `/api/media/${missingId}`, payload: { note: 'x' } })
    expect(response.statusCode).toBe(404)
  })

  it('404s when moving an unknown media item', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'POST', url: `/api/media/${missingId}/move`, payload: { status: 'watched' } })
    expect(response.statusCode).toBe(404)
  })

  it('deletes a media item', async () => {
    const app = await makeApp()
    const created = await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'movie', title: 'Movie' } })
    const deleted = await app.inject({ method: 'DELETE', url: `/api/media/${created.json().id}` })
    expect(deleted.statusCode).toBe(204)
    const after = await app.inject({ method: 'GET', url: `/api/media/${created.json().id}` })
    expect(after.statusCode).toBe(404)
  })

  it('404s when deleting an unknown media item', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'DELETE', url: `/api/media/${missingId}` })
    expect(response.statusCode).toBe(404)
  })

  it('lists episodes for a series', async () => {
    const app = await makeApp()
    const created = await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'tv', title: 'Series' } })
    const response = await app.inject({ method: 'GET', url: `/api/media/${created.json().id}/episodes` })
    expect(response.statusCode).toBe(200)
    expect(response.json().episodes).toEqual([])
  })

  it('404s when listing episodes for an unknown media item', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'GET', url: `/api/media/${missingId}/episodes` })
    expect(response.statusCode).toBe(404)
  })

  it('updates series progress', async () => {
    const app = await makeApp()
    const created = await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'tv', title: 'Series' } })
    const response = await app.inject({
      method: 'PUT',
      url: `/api/media/${created.json().id}/progress`,
      payload: { currentSeason: 2, currentEpisode: 5 },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json().progress).toMatchObject({ currentSeason: 2, currentEpisode: 5 })
    expect(response.json().status).toBe('in_progress')
  })

  it('404s when updating progress for a movie', async () => {
    const app = await makeApp()
    const created = await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'movie', title: 'Movie' } })
    const response = await app.inject({
      method: 'PUT',
      url: `/api/media/${created.json().id}/progress`,
      payload: { currentSeason: 1, currentEpisode: 1 },
    })
    expect(response.statusCode).toBe(404)
  })

  it('marks an episode as watched and rates it', async () => {
    const app = await makeApp({ seedDemo: true })
    const library = await app.inject({ method: 'GET', url: '/api/library' })
    const series = library.json().items.find((item: { title: string }) => item.title === 'Off Campus')
    const episodesResponse = await app.inject({ method: 'GET', url: `/api/media/${series.id}/episodes` })
    const episode = episodesResponse.json().episodes[0]

    const patched = await app.inject({ method: 'PATCH', url: `/api/episodes/${episode.id}`, payload: { watched: true, rating: 4 } })
    expect(patched.statusCode).toBe(200)
    expect(patched.json()).toMatchObject({ watched: true, rating: 4 })
    expect(patched.json().watchedAt).toEqual(expect.any(String))
  })

  it('rejects an out-of-range episode rating', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'PATCH', url: '/api/episodes/1', payload: { rating: 6 } })
    expect(response.statusCode).toBe(400)
  })

  it('404s when patching an unknown episode', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'PATCH', url: '/api/episodes/999999', payload: { watched: true } })
    expect(response.statusCode).toBe(404)
  })

  it('rejects a search query that is too short', async () => {
    const app = await makeApp({ tmdbToken: 'token' })
    const response = await app.inject({ method: 'GET', url: '/api/tmdb/search?q=a' })
    expect(response.statusCode).toBe(400)
  })
})

describe('recommendations API', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports aiConfigured false and no groups when AI is not set up', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'GET', url: '/api/recommendations' })
    expect(response.json()).toEqual({ groups: [], generatedAt: null, aiConfigured: false })
  })

  it('rejects generation when AI is not configured', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'POST', url: '/api/recommendations/generate' })
    expect(response.statusCode).toBe(400)
  })

  it('generates and caches recommendations, enriched via TMDB', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('api.openai.com')) {
        return {
          ok: true,
          json: async () => ({
            choices: [{ message: { content: JSON.stringify({
              groups: [{ kind: 'general', anchorTitle: null, items: [{ title: 'Arrival', mediaType: 'movie', reason: 'Ciencia ficción reflexiva' }] }],
            }) } }],
          }),
        }
      }
      return {
        ok: true,
        json: async () => ({ results: [{ id: 1, media_type: 'movie', title: 'Arrival', release_date: '2016-01-01', overview: 'x', poster_path: '/p.jpg' }] }),
      }
    }))
    const app = await makeApp({ aiProvider: 'openai', aiApiKey: 'key', aiModel: 'gpt-4o-mini', tmdbToken: 'tmdb-token' })
    await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'movie', title: 'Dune' } })

    const generated = await app.inject({ method: 'POST', url: '/api/recommendations/generate' })
    expect(generated.statusCode).toBe(200)
    expect(generated.json().groups[0].items[0]).toMatchObject({ title: 'Arrival', tmdbId: 1 })

    const cached = await app.inject({ method: 'GET', url: '/api/recommendations' })
    expect(cached.json().aiConfigured).toBe(true)
    expect(cached.json().groups).toEqual(generated.json().groups)
  })

  it('dismisses a recommendation and stops showing it', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({
          groups: [{ kind: 'general', anchorTitle: null, items: [
            { title: 'Arrival', mediaType: 'movie', reason: 'x' },
            { title: 'Cats', mediaType: 'movie', reason: 'x' },
          ] }],
        }) } }],
      }),
    }))
    const app = await makeApp({ aiProvider: 'openai', aiApiKey: 'key', aiModel: 'gpt-4o-mini' })
    await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'movie', title: 'Dune' } })
    await app.inject({ method: 'POST', url: '/api/recommendations/generate' })

    const dismissed = await app.inject({ method: 'POST', url: '/api/recommendations/dismiss', payload: { mediaType: 'movie', title: 'Cats', tmdbId: null } })
    expect(dismissed.statusCode).toBe(200)
    expect(dismissed.json().groups[0].items.map((item: { title: string }) => item.title)).toEqual(['Arrival'])

    const after = await app.inject({ method: 'GET', url: '/api/recommendations' })
    expect(after.json().groups[0].items.map((item: { title: string }) => item.title)).toEqual(['Arrival'])
  })

  it('rejects a dismissal without a title', async () => {
    const app = await makeApp()
    const response = await app.inject({ method: 'POST', url: '/api/recommendations/dismiss', payload: { mediaType: 'movie', title: '' } })
    expect(response.statusCode).toBe(400)
  })

  it('returns a 502 with a clear message when the AI call fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }))
    const app = await makeApp({ aiProvider: 'openai', aiApiKey: 'key', aiModel: 'gpt-4o-mini' })
    await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'movie', title: 'Dune' } })

    const response = await app.inject({ method: 'POST', url: '/api/recommendations/generate' })

    expect(response.statusCode).toBe(502)
    expect(response.json().error).toContain('500')
  })
})
