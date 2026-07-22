import { existsSync } from 'node:fs'
import { join } from 'node:path'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyInstance } from 'fastify'
import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client'
import { z } from 'zod'
import { mediaStatuses, mediaTypes } from '../shared/media.js'
import { AiClient } from './ai.js'
import { createDatabase } from './database.js'
import { MediaRepository } from './repository.js'
import { generateRecommendations, pruneRecommendations } from './recommendations.js'
import { seedDemoData } from './seed.js'
import { TmdbClient } from './tmdb.js'

const mediaTypeSchema = z.enum(mediaTypes)
const statusSchema = z.enum(mediaStatuses)
const ratingSchema = z.number().min(0.5).max(5).multipleOf(0.5).nullable()

const manualMediaSchema = z.object({
  mediaType: mediaTypeSchema,
  title: z.string().trim().min(1).max(180),
  releaseYear: z.number().int().min(1888).max(2200).nullable().optional(),
  overview: z.string().max(4000).optional(),
  posterUrl: z.string().url().nullable().optional(),
  status: statusSchema.optional(),
})

const mediaPatchSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  releaseYear: z.number().int().min(1888).max(2200).nullable().optional(),
  overview: z.string().max(4000).optional(),
  posterUrl: z.string().url().nullable().optional(),
  backdropUrl: z.string().url().nullable().optional(),
  rating: ratingSchema.optional(),
  ratingIsManual: z.boolean().optional(),
  note: z.string().max(2000).optional(),
  completedAt: z.string().date().nullable().optional(),
})

function formatError(error: unknown): { statusCode: number; message: string } {
  if (error instanceof z.ZodError) return { statusCode: 400, message: error.issues[0]?.message ?? 'Datos no válidos' }
  if (error instanceof Error) {
    if (error.message.includes('UNIQUE constraint')) return { statusCode: 409, message: 'Ese título ya está en tu colección' }
    if (error.message.includes('Estado incompatible')) return { statusCode: 400, message: error.message }
    return { statusCode: 500, message: error.message }
  }
  return { statusCode: 500, message: 'Error inesperado' }
}

export interface BuildAppOptions {
  databasePath?: string
  tmdbToken?: string
  aiProvider?: string
  aiApiKey?: string
  aiModel?: string
  aiBaseUrl?: string
  seedDemo?: boolean
  logger?: boolean
  staticRoot?: string
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false })
  const database = createDatabase(options.databasePath ?? process.env.DATABASE_PATH ?? './data/tpmdb.db')
  const repository = new MediaRepository(database)
  const tmdb = new TmdbClient(options.tmdbToken ?? process.env.TMDB_API_TOKEN)
  const ai = new AiClient({
    provider: options.aiProvider ?? process.env.AI_PROVIDER,
    apiKey: options.aiApiKey ?? process.env.AI_API_KEY,
    model: options.aiModel ?? process.env.AI_MODEL,
    baseUrl: options.aiBaseUrl ?? process.env.AI_BASE_URL,
  })
  if (options.seedDemo ?? process.env.SEED_DEMO_DATA === 'true') seedDemoData(repository)

  app.setErrorHandler((error, _request, reply) => {
    const formatted = formatError(error)
    void reply.status(formatted.statusCode).send({ error: formatted.message })
  })

  const metrics = new Registry()
  collectDefaultMetrics({ register: metrics })
  const httpRequestDuration = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duración de las peticiones HTTP en segundos',
    labelNames: ['method', 'route', 'status_code'],
    registers: [metrics],
  })
  const httpRequestsTotal = new Counter({
    name: 'http_requests_total',
    help: 'Número total de peticiones HTTP',
    labelNames: ['method', 'route', 'status_code'],
    registers: [metrics],
  })
  app.addHook('onResponse', async (request, reply) => {
    const labels = { method: request.method, route: request.routeOptions.url ?? request.url, status_code: String(reply.statusCode) }
    httpRequestDuration.observe(labels, reply.elapsedTime / 1000)
    httpRequestsTotal.inc(labels)
  })
  app.get('/metrics', async (_request, reply) => {
    reply.header('Content-Type', metrics.contentType)
    return metrics.metrics()
  })

  app.get('/api/health', async () => ({ ok: true }))
  app.get('/api/library', async () => ({ items: repository.list(), tmdbConfigured: tmdb.configured }))
  app.get('/api/media/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const item = repository.get(id)
    return item ?? reply.status(404).send({ error: 'Título no encontrado' })
  })
  app.post('/api/media', async (request, reply) => {
    const item = repository.create(manualMediaSchema.parse(request.body))
    return reply.status(201).send(item)
  })
  app.post('/api/media/import', async (request, reply) => {
    const input = z.object({ tmdbId: z.number().int().positive(), mediaType: mediaTypeSchema, status: statusSchema.optional() }).parse(request.body)
    const imported = await tmdb.import(input.tmdbId, input.mediaType)
    const item = repository.create({ ...imported, status: input.status })
    return reply.status(201).send(item)
  })
  app.patch('/api/media/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const item = repository.update(id, mediaPatchSchema.parse(request.body))
    return item ?? reply.status(404).send({ error: 'Título no encontrado' })
  })
  app.post('/api/media/:id/move', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const input = z.object({ status: statusSchema, position: z.number().int().min(0).optional() }).parse(request.body)
    const item = repository.move(id, input.status, input.position)
    return item ?? reply.status(404).send({ error: 'Título no encontrado' })
  })
  app.delete('/api/media/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    if (!repository.delete(id)) return reply.status(404).send({ error: 'Título no encontrado' })
    return reply.status(204).send()
  })
  app.get('/api/media/:id/episodes', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    if (!repository.get(id)) return reply.status(404).send({ error: 'Título no encontrado' })
    return { episodes: repository.listEpisodes(id) }
  })
  app.put('/api/media/:id/progress', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const input = z.object({ currentSeason: z.number().int().min(0), currentEpisode: z.number().int().min(0) }).parse(request.body)
    const item = repository.updateProgress(id, input.currentSeason, input.currentEpisode)
    return item ?? reply.status(404).send({ error: 'Serie no encontrada' })
  })
  app.patch('/api/episodes/:id', async (request, reply) => {
    const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(request.params)
    const patch = z.object({ watched: z.boolean().optional(), rating: ratingSchema.optional(), watchedAt: z.string().datetime().nullable().optional() }).parse(request.body)
    const episode = repository.updateEpisode(id, patch)
    return episode ?? reply.status(404).send({ error: 'Episodio no encontrado' })
  })
  app.get('/api/tmdb/search', async (request) => {
    const query = z.object({ q: z.string().trim().min(2).max(100), mediaType: mediaTypeSchema.optional() }).parse(request.query)
    return { results: await tmdb.search(query.q, query.mediaType) }
  })
  app.get('/api/recommendations', async () => {
    const cached = pruneRecommendations(repository)
    return { groups: cached?.groups ?? [], generatedAt: cached?.generatedAt ?? null, aiConfigured: ai.configured }
  })
  app.post('/api/recommendations/dismiss', async (request) => {
    const input = z.object({
      mediaType: mediaTypeSchema,
      tmdbId: z.number().int().positive().nullable().optional(),
      title: z.string().trim().min(1).max(300),
    }).parse(request.body)
    repository.dismissRecommendation({ mediaType: input.mediaType, tmdbId: input.tmdbId ?? null, title: input.title })
    const cached = pruneRecommendations(repository)
    return { groups: cached?.groups ?? [], generatedAt: cached?.generatedAt ?? null, aiConfigured: ai.configured }
  })
  app.post('/api/recommendations/generate', async (_request, reply) => {
    if (!ai.configured) return reply.status(400).send({ error: 'La IA no está configurada' })
    try {
      const { groups, generatedAt } = await generateRecommendations(repository, ai, tmdb)
      return { groups, generatedAt, aiConfigured: true }
    } catch (error) {
      return reply.status(502).send({ error: error instanceof Error ? error.message : 'No se pudieron generar recomendaciones' })
    }
  })

  const staticRoot = options.staticRoot ?? join(process.cwd(), 'dist')
  if (existsSync(staticRoot)) {
    await app.register(fastifyStatic, { root: staticRoot, wildcard: false })
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/')) return reply.status(404).send({ error: 'Ruta no encontrada' })
      return reply.sendFile('index.html')
    })
  }

  app.addHook('onClose', async () => repository.close())
  return app
}
