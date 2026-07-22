import { computed, readonly, shallowRef } from 'vue'
import type { Episode, ManualMediaInput, MediaItem, MediaStatus, MediaType } from '@shared/media'
import { api } from '@/api'

export function useMediaLibrary() {
  const items = shallowRef<MediaItem[]>([])
  const loading = shallowRef(true)
  const error = shallowRef<string | null>(null)
  const tmdbConfigured = shallowRef(false)

  const series = computed(() => items.value.filter((item) => item.mediaType === 'tv'))
  const movies = computed(() => items.value.filter((item) => item.mediaType === 'movie'))

  function replace(item: MediaItem): void {
    const exists = items.value.some((current) => current.id === item.id)
    items.value = exists ? items.value.map((current) => current.id === item.id ? item : current) : [...items.value, item]
  }

  async function run<T>(action: () => Promise<T>): Promise<T> {
    error.value = null
    try {
      return await action()
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : 'Algo ha ido mal'
      throw caught
    }
  }

  async function load(): Promise<void> {
    loading.value = true
    try {
      const library = await run(api.library)
      items.value = library.items
      tmdbConfigured.value = library.tmdbConfigured
    } finally {
      loading.value = false
    }
  }

  async function createManual(input: ManualMediaInput): Promise<MediaItem> {
    const item = await run(() => api.createManual(input))
    replace(item)
    return item
  }

  async function importTmdb(tmdbId: number, mediaType: MediaType, status?: MediaStatus): Promise<MediaItem> {
    const item = await run(() => api.importTmdb(tmdbId, mediaType, status))
    replace(item)
    return item
  }

  async function update(id: string, patch: Partial<MediaItem>): Promise<MediaItem> {
    const item = await run(() => api.updateMedia(id, patch))
    replace(item)
    return item
  }

  async function move(id: string, status: MediaStatus): Promise<MediaItem> {
    const item = await run(() => api.moveMedia(id, status))
    replace(item)
    return item
  }

  async function remove(id: string): Promise<void> {
    await run(() => api.deleteMedia(id))
    items.value = items.value.filter((item) => item.id !== id)
  }

  async function setProgress(id: string, season: number, episode: number): Promise<MediaItem> {
    const item = await run(() => api.updateProgress(id, season, episode))
    replace(item)
    return item
  }

  async function updateEpisode(id: number, patch: Partial<Episode>): Promise<Episode> {
    const episode = await run(() => api.updateEpisode(id, patch))
    await load()
    return episode
  }

  return {
    items: readonly(items), series, movies, loading: readonly(loading), error: readonly(error),
    tmdbConfigured: readonly(tmdbConfigured), load, createManual, importTmdb, update, move, remove,
    setProgress, updateEpisode,
  }
}
