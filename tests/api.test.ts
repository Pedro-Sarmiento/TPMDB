import { afterEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/server/app.js'

const apps: FastifyInstance[] = []

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()))
})

describe('media API', () => {
  it('creates, moves and lists a movie', async () => {
    const app = await buildApp({ databasePath: ':memory:', staticRoot: '/missing', seedDemo: false })
    apps.push(app)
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
    const app = await buildApp({ databasePath: ':memory:', staticRoot: '/missing', seedDemo: false })
    apps.push(app)
    const created = await app.inject({ method: 'POST', url: '/api/media', payload: { mediaType: 'movie', title: 'Movie' } })
    const response = await app.inject({ method: 'POST', url: `/api/media/${created.json().id}/move`, payload: { status: 'in_progress' } })
    expect(response.statusCode).toBe(400)
    expect(response.json().error).toContain('incompatible')
  })

  it('falls back to manual entry when TMDB is not configured', async () => {
    const app = await buildApp({ databasePath: ':memory:', staticRoot: '/missing', seedDemo: false, tmdbToken: undefined })
    apps.push(app)
    const library = await app.inject({ method: 'GET', url: '/api/library' })
    expect(library.json().tmdbConfigured).toBe(false)
    const search = await app.inject({ method: 'GET', url: '/api/tmdb/search?q=test&mediaType=tv' })
    expect(search.statusCode).toBe(500)
    expect(search.json().error).toContain('no está configurado')
  })
})
