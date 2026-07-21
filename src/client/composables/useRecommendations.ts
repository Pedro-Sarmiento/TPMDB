import { readonly, shallowRef } from 'vue'
import type { RecommendationGroup, RecommendationItem, RecommendationsResponse } from '@shared/recommendations'
import { api } from '@/api'

export function useRecommendations() {
  const groups = shallowRef<RecommendationGroup[]>([])
  const generatedAt = shallowRef<string | null>(null)
  const aiConfigured = shallowRef(false)
  const loading = shallowRef(false)
  const error = shallowRef<string | null>(null)

  function apply(response: RecommendationsResponse): void {
    groups.value = response.groups
    generatedAt.value = response.generatedAt
    aiConfigured.value = response.aiConfigured
  }

  async function load(): Promise<void> {
    apply(await api.recommendations())
  }

  async function generate(): Promise<void> {
    if (loading.value) return
    loading.value = true
    error.value = null
    try {
      apply(await api.generateRecommendations())
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : 'No se pudieron generar recomendaciones'
    } finally {
      loading.value = false
    }
  }

  async function dismiss(item: RecommendationItem): Promise<void> {
    error.value = null
    try {
      apply(await api.dismissRecommendation(item.mediaType, item.title, item.tmdbId))
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : 'No se pudo descartar la recomendación'
    }
  }

  return {
    groups: readonly(groups), generatedAt: readonly(generatedAt), aiConfigured: readonly(aiConfigured),
    loading: readonly(loading), error: readonly(error), load, generate, dismiss,
  }
}
