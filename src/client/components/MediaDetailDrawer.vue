<script setup lang="ts">
import { computed, reactive, shallowRef, watch } from 'vue'
import type { Episode, MediaItem, MediaStatus } from '@shared/media'
import { useEpisodeEditor } from '@/composables/useEpisodeEditor'
import EpisodeList from '@/components/EpisodeList.vue'
import PosterArtwork from '@/components/PosterArtwork.vue'
import StarRating from '@/components/StarRating.vue'

const props = defineProps<{
  item: MediaItem | null
  open: boolean
  busy: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [id: string, patch: Partial<MediaItem>]
  move: [id: string, status: MediaStatus]
  delete: [id: string]
  progress: [id: string, season: number, episode: number]
  refresh: []
}>()

const form = reactive({ title: '', releaseYear: '', overview: '', posterUrl: '', note: '', completedAt: '', rating: null as number | null })
const progress = reactive({ season: 1, episode: 1 })
const selectedSeason = shallowRef(1)
const busyEpisode = shallowRef<number | null>(null)
const { episodes, seasons, loading: episodesLoading, error: episodesError, load: loadEpisodes, update: updateEpisode, clear: clearEpisodes } = useEpisodeEditor()

const allowedStatuses = computed<Array<{ value: MediaStatus; label: string }>>(() => props.item?.mediaType === 'tv'
  ? [{ value: 'watchlist', label: 'Watchlist' }, { value: 'in_progress', label: 'En progreso' }, { value: 'watched', label: 'Vista' }]
  : [{ value: 'watchlist', label: 'Watchlist' }, { value: 'watched', label: 'Vista' }])

watch(() => [props.open, props.item] as const, async ([open, item]) => {
  if (!open || !item) {
    clearEpisodes()
    return
  }
  form.title = item.title
  form.releaseYear = item.releaseYear?.toString() ?? ''
  form.overview = item.overview
  form.posterUrl = item.posterUrl ?? ''
  form.note = item.note
  form.completedAt = item.completedAt ?? ''
  form.rating = item.rating
  progress.season = item.progress?.currentSeason ?? 1
  progress.episode = item.progress?.currentEpisode ?? 1
  selectedSeason.value = progress.season
  if (item.mediaType === 'tv') await loadEpisodes(item.id)
}, { immediate: true })

function save(): void {
  if (!props.item) return
  emit('save', props.item.id, {
    title: form.title,
    releaseYear: form.releaseYear ? Number(form.releaseYear) : null,
    overview: form.overview,
    posterUrl: form.posterUrl || null,
    note: form.note,
    completedAt: form.completedAt || null,
    rating: form.rating,
    ratingIsManual: true,
  })
}

async function handleEpisodeUpdate(id: number, patch: Partial<Episode>): Promise<void> {
  busyEpisode.value = id
  try {
    await updateEpisode(id, patch)
    emit('refresh')
  } finally {
    busyEpisode.value = null
  }
}

function confirmDelete(): void {
  if (props.item && window.confirm(`¿Eliminar “${props.item.title}” de tu colección? Esta acción no se puede deshacer.`)) emit('delete', props.item.id)
}
</script>

<template>
  <div v-if="open && item" class="drawer-wrap" role="presentation" @mousedown.self="emit('close')">
    <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="detail-title">
      <header class="drawer__hero">
        <div class="drawer__art"><PosterArtwork :src="item.backdropUrl ?? item.posterUrl" :title="item.title" shape="backdrop" /></div>
        <div class="drawer__shade" />
        <button class="drawer__close" type="button" aria-label="Cerrar" @click="emit('close')">×</button>
        <div class="drawer__hero-copy"><span>{{ item.mediaType === 'tv' ? 'Serie' : 'Película' }} · {{ item.releaseYear ?? 'Sin año' }}</span><h2 id="detail-title" class="serif">{{ item.title }}</h2></div>
      </header>
      <div class="drawer__body">
        <section class="drawer__section drawer__status">
          <label>Estado<select :value="item.status" @change="emit('move', item.id, ($event.target as HTMLSelectElement).value as MediaStatus)"><option v-for="status in allowedStatuses" :key="status.value" :value="status.value">{{ status.label }}</option></select></label>
          <label>Tu puntuación<StarRating v-model="form.rating" :label="`Puntuación de ${item.title}`" /></label>
        </section>
        <section v-if="item.mediaType === 'tv'" class="drawer__section progress-editor">
          <div><span class="drawer__eyebrow">Progreso actual</span><h3 class="serif">¿Por dónde vas?</h3></div>
          <div class="progress-editor__fields"><label>Temporada<input v-model.number="progress.season" type="number" min="0" /></label><label>Episodio<input v-model.number="progress.episode" type="number" min="0" /></label><button type="button" :disabled="busy" @click="emit('progress', item.id, progress.season, progress.episode)">Actualizar</button></div>
        </section>
        <section v-if="item.mediaType === 'tv' && episodes.length" class="drawer__section episode-editor">
          <div class="episode-editor__header"><div><span class="drawer__eyebrow">Episodios</span><h3 class="serif">Tu recorrido</h3></div><select v-model.number="selectedSeason" aria-label="Temporada"><option v-for="season in seasons" :key="season" :value="season">Temporada {{ season }}</option></select></div>
          <p v-if="episodesLoading" class="drawer__feedback">Cargando episodios…</p><p v-else-if="episodesError" class="drawer__feedback drawer__feedback--error">{{ episodesError }}</p>
          <EpisodeList v-else :episodes="episodes" :season="selectedSeason" :busy-id="busyEpisode" @update="handleEpisodeUpdate" />
        </section>
        <form class="drawer__section editor" @submit.prevent="save">
          <div><span class="drawer__eyebrow">Tu archivo</span><h3 class="serif">Detalles y recuerdos</h3></div>
          <label>Título<input v-model="form.title" required maxlength="180" /></label>
          <div class="editor__row"><label>Año<input v-model="form.releaseYear" type="number" min="1888" max="2200" /></label><label>Fecha de finalización<input v-model="form.completedAt" type="date" /></label></div>
          <label>Sinopsis<textarea v-model="form.overview" rows="3" maxlength="4000" /></label>
          <label>Nota personal<textarea v-model="form.note" rows="3" maxlength="2000" placeholder="¿Qué quieres recordar de esta historia?" /></label>
          <details><summary>Editar portada</summary><label>URL de portada<input v-model="form.posterUrl" type="url" placeholder="https://…" /></label></details>
          <div class="editor__actions"><button class="danger-button" type="button" @click="confirmDelete">Eliminar</button><button class="save-button" type="submit" :disabled="busy">{{ busy ? 'Guardando…' : 'Guardar cambios' }}</button></div>
        </form>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.drawer-wrap { position: fixed; z-index: 45; inset: 0; display: flex; justify-content: flex-end; background: rgba(5,5,7,.62); backdrop-filter: blur(8px); }
.drawer { width: min(39rem, 100%); height: 100%; overflow: auto; border-left: 1px solid var(--line); background: var(--panel); box-shadow: -30px 0 90px rgba(0,0,0,.38); }
.drawer__hero { position: relative; min-height: 18rem; overflow: hidden; }
.drawer__art { position: absolute; inset: 0; }
.drawer__art :deep(.artwork) { border-radius: 0; aspect-ratio: auto; }
.drawer__shade { position: absolute; inset: 0; background: linear-gradient(0deg, var(--panel) 0%, rgba(23,23,27,.2) 70%), linear-gradient(90deg, rgba(23,23,27,.55), transparent); }
.drawer__close { position: absolute; top: 1rem; right: 1rem; width: 2.3rem; height: 2.3rem; border: 1px solid rgba(255,255,255,.22); border-radius: 50%; background: rgba(20,20,23,.5); backdrop-filter: blur(8px); font-size: 1.3rem; cursor: pointer; }
.drawer__hero-copy { position: absolute; right: 1.5rem; bottom: 1.2rem; left: 1.5rem; }
.drawer__hero-copy span, .drawer__eyebrow { color: var(--coral-soft); font-size: .62rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
.drawer__hero-copy h2 { max-width: 33rem; margin: .25rem 0 0; font-size: clamp(2.8rem, 7vw, 4.5rem); font-weight: 400; line-height: .88; }
.drawer__body { padding: 0 1.5rem 2rem; }
.drawer__section { padding: 1.4rem 0; border-top: 1px solid var(--line); }
.drawer__status { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.drawer label { color: var(--muted); font-size: .65rem; font-weight: 600; }
.drawer input, .drawer textarea, .drawer select { width: 100%; margin-top: .4rem; border: 1px solid var(--line); border-radius: .75rem; padding: .75rem; background: var(--panel-soft); color: var(--cream); }
.drawer__status :deep(.rating) { display: flex; height: 2.65rem; align-items: center; margin-top: .2rem; }
.drawer__status :deep(.rating__star) { font-size: 1.35rem; }
.progress-editor > div:first-child, .episode-editor__header { display: flex; justify-content: space-between; align-items: flex-start; }
.drawer__section h3 { margin: .2rem 0 0; font-size: 2rem; font-weight: 400; }
.progress-editor__fields { display: grid; grid-template-columns: 1fr 1fr auto; align-items: end; gap: .65rem; margin-top: 1rem; }
.progress-editor__fields button, .save-button { border: 0; border-radius: 999px; padding: .82rem 1rem; background: var(--coral); color: white; font-size: .7rem; font-weight: 700; cursor: pointer; }
.episode-editor__header select { width: auto; margin: 0; }
.drawer__feedback { color: var(--muted); font-size: .72rem; }.drawer__feedback--error { color: #e6a49a; }
.editor { display: grid; gap: .85rem; }
.editor__row { display: grid; grid-template-columns: 1fr 1fr; gap: .65rem; }
.editor details { color: var(--muted); font-size: .7rem; }.editor summary { cursor: pointer; }.editor details label { display: block; margin-top: .7rem; }
.editor__actions { display: flex; justify-content: space-between; align-items: center; margin-top: .4rem; }
.danger-button { border: 0; padding: .7rem; background: transparent; color: #d28e85; font-size: .68rem; cursor: pointer; }
@media (max-width: 560px) { .drawer { border-left: 0; } .drawer__body { padding-inline: 1rem; } .drawer__status, .editor__row { grid-template-columns: 1fr; } .progress-editor__fields { grid-template-columns: 1fr 1fr; } .progress-editor__fields button { grid-column: 1 / -1; } }
</style>
