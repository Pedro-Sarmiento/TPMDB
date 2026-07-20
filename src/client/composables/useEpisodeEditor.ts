import { computed, readonly, shallowRef } from 'vue'
import type { Episode } from '@shared/media'
import { api } from '@/api'

export function useEpisodeEditor() {
  const episodes = shallowRef<Episode[]>([])
  const loading = shallowRef(false)
  const error = shallowRef<string | null>(null)

  const seasons = computed(() => [...new Set(episodes.value.map((episode) => episode.seasonNumber))])

  async function load(mediaId: string): Promise<void> {
    loading.value = true
    error.value = null
    try {
      episodes.value = (await api.episodes(mediaId)).episodes
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : 'No se pudieron cargar los episodios'
    } finally {
      loading.value = false
    }
  }

  async function update(id: number, patch: Partial<Episode>): Promise<void> {
    error.value = null
    try {
      const updated = await api.updateEpisode(id, patch)
      episodes.value = episodes.value.map((episode) => episode.id === id ? updated : episode)
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : 'No se pudo actualizar el episodio'
      throw caught
    }
  }

  function clear(): void {
    episodes.value = []
    error.value = null
  }

  return { episodes: readonly(episodes), seasons, loading: readonly(loading), error: readonly(error), load, update, clear }
}
