import { z } from 'zod'
import { mediaTypes } from '../shared/media.js'
import type { MediaItem } from '../shared/media.js'
import type { RecommendationGroup, RecommendationItem, RecommendationKind } from '../shared/recommendations.js'
import type { AiClient } from './ai.js'
import type { MediaRepository } from './repository.js'
import type { TmdbClient } from './tmdb.js'

const modelResponseSchema = z.object({
  groups: z.array(z.object({
    kind: z.enum(['more_like', 'different_from', 'general']),
    anchorTitle: z.string().nullable(),
    items: z.array(z.object({
      title: z.string().min(1),
      mediaType: z.enum(mediaTypes),
      reason: z.string().default(''),
    })).max(8),
  })),
})

interface Anchor {
  kind: RecommendationKind
  title: string
}

function pickAnchors(items: MediaItem[]): Anchor[] {
  const rated = items.filter((item) => item.status === 'watched' && item.rating !== null) as Array<MediaItem & { rating: number }>
  const liked = [...rated].filter((item) => item.rating >= 4).sort((a, b) => b.rating - a.rating).slice(0, 3)
  const disliked = [...rated].filter((item) => item.rating <= 2).sort((a, b) => a.rating - b.rating).slice(0, 2)
  return [
    ...liked.map((item) => ({ kind: 'more_like' as const, title: item.title })),
    ...disliked.map((item) => ({ kind: 'different_from' as const, title: item.title })),
  ]
}

function buildPrompt(items: MediaItem[], anchors: Anchor[]): string {
  const known = items.map((item) => `- ${item.title} (${item.mediaType === 'tv' ? 'serie' : 'película'}${item.rating ? `, valorada con ${item.rating}★` : ''})`).join('\n')
  const groupInstructions = [
    '- Un grupo "general" con anchorTitle null y 6 sugerencias basadas en el gusto general que muestra la colección.',
    ...anchors.map((anchor) => `- Un grupo "${anchor.kind}" con anchorTitle "${anchor.title}" y 4 sugerencias ${anchor.kind === 'more_like' ? 'parecidas a esa historia' : 'deliberadamente distintas a esa historia'}.`),
  ].join('\n')
  return `Eres un asistente experto en cine y series que recomienda títulos nuevos a partir de la colección personal de un usuario.

Colección actual del usuario (no sugieras ninguno de estos títulos otra vez):
${known}

Genera los siguientes grupos de recomendaciones:
${groupInstructions}

Cada sugerencia debe incluir una razón breve (una frase) de por qué encaja.
Responde ÚNICAMENTE con JSON válido, sin texto adicional ni bloques de código, con esta forma exacta:
{"groups":[{"kind":"general"|"more_like"|"different_from","anchorTitle":string|null,"items":[{"title":string,"mediaType":"movie"|"tv","reason":string}]}]}`
}

function parseModelResponse(text: string): z.infer<typeof modelResponseSchema>['groups'] {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned)
  } catch {
    throw new Error('La IA devolvió una respuesta que no se pudo interpretar')
  }
  const result = modelResponseSchema.safeParse(parsed)
  if (!result.success) throw new Error('La IA devolvió una respuesta que no se pudo interpretar')
  return result.data.groups
}

export async function generateRecommendations(
  repository: MediaRepository,
  ai: AiClient,
  tmdb: TmdbClient,
): Promise<{ groups: RecommendationGroup[]; generatedAt: string }> {
  const items = repository.list()
  if (items.length === 0) {
    const generatedAt = repository.saveRecommendations([])
    return { groups: [], generatedAt }
  }

  const anchors = pickAnchors(items)
  const raw = parseModelResponse(await ai.complete(buildPrompt(items, anchors)))
  const known = new Set(items.map((item) => item.title.trim().toLowerCase()))

  const groups: RecommendationGroup[] = await Promise.all(raw.map(async (group) => {
    const enrichedItems = await Promise.all(group.items.map(async (suggestion): Promise<RecommendationItem | null> => {
      if (known.has(suggestion.title.trim().toLowerCase())) return null
      const match = tmdb.configured ? (await tmdb.search(suggestion.title, suggestion.mediaType))[0] ?? null : null
      if (match && known.has(match.title.trim().toLowerCase())) return null
      return {
        tmdbId: match?.tmdbId ?? null,
        mediaType: suggestion.mediaType,
        title: match?.title ?? suggestion.title,
        releaseYear: match?.releaseYear ?? null,
        overview: match?.overview || suggestion.reason,
        posterUrl: match?.posterUrl ?? null,
        reason: suggestion.reason,
      }
    }))
    return { kind: group.kind, anchorTitle: group.anchorTitle, items: enrichedItems.filter((item): item is RecommendationItem => item !== null) }
  }))

  const nonEmptyGroups = groups.filter((group) => group.items.length > 0)
  const generatedAt = repository.saveRecommendations(nonEmptyGroups)
  return { groups: nonEmptyGroups, generatedAt }
}
