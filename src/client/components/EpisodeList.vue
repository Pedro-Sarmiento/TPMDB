<script setup lang="ts">
import { computed } from 'vue'
import type { Episode } from '@shared/media'
import StarRating from '@/components/StarRating.vue'

const props = defineProps<{
  episodes: readonly Episode[]
  season: number
  busyId: number | null
}>()

const emit = defineEmits<{
  update: [id: number, patch: Partial<Episode>]
}>()

const visibleEpisodes = computed(() => props.episodes.filter((episode) => episode.seasonNumber === props.season))
</script>

<template>
  <div class="episodes">
    <article v-for="episode in visibleEpisodes" :key="episode.id" class="episode" :class="{ 'episode--watched': episode.watched }">
      <button class="episode__check" type="button" :aria-label="episode.watched ? 'Marcar como no visto' : 'Marcar como visto'" :disabled="busyId === episode.id" @click="emit('update', episode.id, { watched: !episode.watched })">
        <span>{{ episode.watched ? '✓' : episode.episodeNumber }}</span>
      </button>
      <div class="episode__copy">
        <strong>{{ episode.name || `Episodio ${episode.episodeNumber}` }}</strong>
        <small v-if="episode.airDate">{{ new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${episode.airDate}T12:00:00`)) }}</small>
      </div>
      <StarRating :model-value="episode.rating" compact :label="`Puntuación del episodio ${episode.episodeNumber}`" @update:model-value="emit('update', episode.id, { rating: $event })" />
    </article>
    <p v-if="visibleEpisodes.length === 0" class="episodes__empty">No hay episodios disponibles para esta temporada.</p>
  </div>
</template>

<style scoped>
.episodes { display: grid; gap: .25rem; }
.episode { display: grid; grid-template-columns: 2.1rem minmax(0,1fr) auto; align-items: center; gap: .75rem; min-height: 3.4rem; border-bottom: 1px solid var(--panel-soft); }
.episode__check { width: 1.8rem; height: 1.8rem; border: 1px solid var(--line); border-radius: 50%; background: transparent; color: var(--faint); font-size: .65rem; cursor: pointer; }
.episode--watched .episode__check { border-color: var(--coral); background: var(--coral); color: white; }
.episode__copy { min-width: 0; }
.episode__copy strong { display: block; overflow: hidden; color: var(--cream-soft); font-size: .72rem; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.episode__copy small { display: block; margin-top: .2rem; color: var(--faint); font-size: .6rem; }
.episode--watched .episode__copy strong { color: var(--muted); text-decoration: line-through; text-decoration-color: var(--faint); }
.episodes__empty { padding: 2rem 1rem; color: var(--muted); font-size: .72rem; text-align: center; }
</style>
