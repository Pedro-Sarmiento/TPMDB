import { readonly, shallowRef } from 'vue'
import type { RecommendationGroup } from '@shared/recommendations'
import { api } from '@/api'

export function useRecommendations() {
  const groups = shallowRef<RecommendationGroup[]>([])
  const generatedAt = shallowRef<string | null>(null)
  const aiConfigured = shallowRef(false)
  const loading = shallowRef(false)
  const error = shallowRef<string | null>(null)

  async function load(): Promise<void> {
    const response = await api.recommendations()
    groups.value = response.groups
    generatedAt.value = response.generatedAt
    aiConfigured.value = response.aiConfigured
  }

  async function generate(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const response = await api.generateRecommendations()
      groups.value = response.groups
      generatedAt.value = response.generatedAt
      aiConfigured.value = response.aiConfigured
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : 'No se pudieron generar recomendaciones'
    } finally {
      loading.value = false
    }
  }

  return {
    groups: readonly(groups), generatedAt: readonly(generatedAt), aiConfigured: readonly(aiConfigured),
    loading: readonly(loading), error: readonly(error), load, generate,
  }
}
