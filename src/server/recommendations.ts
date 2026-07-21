import { z } from 'zod'
import { mediaTypes } from '../shared/media.js'
import type { MediaItem, MediaType } from '../shared/media.js'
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

interface KnownTitles {
  titles: Set<string>
  tmdbIds: Set<string>
}

function tmdbKey(mediaType: MediaType, tmdbId: number): string {
  return `${mediaType}:${tmdbId}`
}

function isKnown(known: KnownTitles, mediaType: MediaType, title: string, tmdbId: number | null): boolean {
  if (known.titles.has(title.trim().toLowerCase())) return true
  return tmdbId !== null && known.tmdbIds.has(tmdbKey(mediaType, tmdbId))
}

function collectKnown(repository: MediaRepository): KnownTitles {
  const titles = new Set<string>()
  const tmdbIds = new Set<string>()
  for (const item of repository.list()) {
    titles.add(item.title.trim().toLowerCase())
    if (item.tmdbId !== null) tmdbIds.add(tmdbKey(item.mediaType, item.tmdbId))
  }
  for (const dismissed of repository.listDismissed()) {
    titles.add(dismissed.title.trim().toLowerCase())
    if (dismissed.tmdbId !== null) tmdbIds.add(tmdbKey(dismissed.mediaType, dismissed.tmdbId))
  }
  return { titles, tmdbIds }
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

function buildPrompt(items: MediaItem[], anchors: Anchor[], dismissed: string[], onBoard: string[]): string {
  const known = items.map((item) => `- ${item.title} (${item.mediaType === 'tv' ? 'serie' : 'película'}${item.rating ? `, valorada con ${item.rating}★` : ''})`).join('\n')
  const groupInstructions = [
    '- Un grupo "general" con anchorTitle null y 6 sugerencias basadas en el gusto general que muestra la colección: 3 series y 3 películas.',
    ...anchors.map((anchor) => `- Un grupo "${anchor.kind}" con anchorTitle "${anchor.title}" y 4 sugerencias ${anchor.kind === 'more_like' ? 'parecidas a esa historia' : 'deliberadamente distintas a esa historia'}: 2 series y 2 películas, aunque el título ancla sea de un solo tipo.`),
  ].join('\n')
  const dismissedSection = dismissed.length
    ? `\nTítulos que el usuario ha descartado porque NO le interesan (no los sugieras y evita títulos demasiado parecidos a ellos):\n${dismissed.map((title) => `- ${title}`).join('\n')}\n`
    : ''
  const boardSection = onBoard.length
    ? `\nRecomendaciones ya mostradas al usuario (no las repitas):\n${onBoard.map((title) => `- ${title}`).join('\n')}\n`
    : ''
  return `Eres un asistente experto en cine y series que recomienda títulos nuevos a partir de la colección personal de un usuario.

Colección actual del usuario (no sugieras ninguno de estos títulos otra vez):
${known}
${dismissedSection}${boardSection}
El gusto del usuario cruza formatos: lo que puntúa en series también informa las recomendaciones de películas y viceversa.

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

function pruneGroups(groups: RecommendationGroup[], known: KnownTitles): RecommendationGroup[] {
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => !isKnown(known, item.mediaType, item.title, item.tmdbId)) }))
    .filter((group) => group.items.length > 0)
}

function mergeGroups(existing: RecommendationGroup[], fresh: RecommendationGroup[]): RecommendationGroup[] {
  const merged = existing.map((group) => ({ ...group, items: [...group.items] }))
  for (const group of fresh) {
    const target = merged.find((candidate) => candidate.kind === group.kind && candidate.anchorTitle === group.anchorTitle)
    if (!target) {
      merged.push(group)
      continue
    }
    const seen = new Set(target.items.map((item) => `${item.mediaType}:${item.tmdbId ?? item.title.trim().toLowerCase()}`))
    target.items.push(...group.items.filter((item) => !seen.has(`${item.mediaType}:${item.tmdbId ?? item.title.trim().toLowerCase()}`)))
  }
  return merged
}

export function pruneRecommendations(repository: MediaRepository): { groups: RecommendationGroup[]; generatedAt: string } | null {
  const cached = repository.getRecommendations()
  if (!cached) return null
  return { groups: pruneGroups(cached.groups, collectKnown(repository)), generatedAt: cached.generatedAt }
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

  const known = collectKnown(repository)
  const existing = pruneGroups(repository.getRecommendations()?.groups ?? [], known)
  const onBoard = existing.flatMap((group) => group.items.map((item) => item.title))
  for (const title of onBoard) known.titles.add(title.trim().toLowerCase())

  const anchors = pickAnchors(items)
  const dismissed = repository.listDismissed().map((entry) => entry.title)
  const raw = parseModelResponse(await ai.complete(buildPrompt(items, anchors, dismissed, onBoard)))

  const fresh: RecommendationGroup[] = await Promise.all(raw.map(async (group) => {
    const enrichedItems = await Promise.all(group.items.map(async (suggestion): Promise<RecommendationItem | null> => {
      if (isKnown(known, suggestion.mediaType, suggestion.title, null)) return null
      const match = tmdb.configured ? (await tmdb.search(suggestion.title, suggestion.mediaType))[0] ?? null : null
      if (match && isKnown(known, match.mediaType, match.title, match.tmdbId)) return null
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

  const merged = mergeGroups(existing, fresh.filter((group) => group.items.length > 0))
  const generatedAt = repository.saveRecommendations(merged)
  return { groups: merged, generatedAt }
}
