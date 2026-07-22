<script setup lang="ts">
import { computed } from 'vue'
import type { MediaItem } from '@shared/media'
import PosterArtwork from '@/components/PosterArtwork.vue'
import StarRating from '@/components/StarRating.vue'

const props = defineProps<{
  items: MediaItem[]
  activeId: string | null
}>()

const emit = defineEmits<{
  select: [item: MediaItem]
  activate: [id: string]
  dropMedia: [id: string]
  advance: [item: MediaItem]
}>()

const activeItem = computed(() => props.items.find((item) => item.id === props.activeId) ?? props.items[0] ?? null)

function handleDrop(event: DragEvent): void {
  const id = event.dataTransfer?.getData('text/media-id')
  if (id) emit('dropMedia', id)
}
</script>

<template>
  <section class="spotlight" :class="{ 'spotlight--empty': !activeItem }" @dragover.prevent @drop="handleDrop">
    <template v-if="activeItem">
      <div class="spotlight__backdrop">
        <PosterArtwork :src="activeItem.backdropUrl ?? activeItem.posterUrl" :title="activeItem.title" shape="backdrop" />
      </div>
      <div class="spotlight__shade" />
      <div class="spotlight__topline">
        <span class="spotlight__status"><i /> En progreso</span>
        <div v-if="items.length > 1" class="spotlight__switcher" aria-label="Series en progreso">
          <button
            v-for="item in items"
            :key="item.id"
            class="spotlight__dot"
            :class="{ 'spotlight__dot--active': item.id === activeItem.id }"
            type="button"
            :aria-label="`Mostrar ${item.title}`"
            @click="emit('activate', item.id)"
          />
        </div>
      </div>
      <div class="spotlight__content">
        <p class="spotlight__eyebrow">Ahora estás viendo</p>
        <button class="spotlight__title serif" type="button" @click="emit('select', activeItem)">{{ activeItem.title }}</button>
        <p class="spotlight__overview">{{ activeItem.overview || 'Una historia que todavía se está escribiendo.' }}</p>
        <div class="spotlight__episode">
          <button class="spotlight__play" type="button" aria-label="Avanzar un episodio" @click="emit('advance', activeItem)">▶</button>
          <button class="spotlight__episode-copy" type="button" @click="emit('select', activeItem)">
            <strong>Temporada {{ activeItem.progress?.currentSeason ?? 1 }} · Episodio {{ activeItem.progress?.currentEpisode ?? 1 }}</strong>
            <span>Actualiza el progreso o puntúa el episodio</span>
          </button>
        </div>
        <div class="spotlight__rating">
          <StarRating :model-value="activeItem.rating" readonly compact :label="`Puntuación de ${activeItem.title}`" />
          <span>{{ activeItem.rating ? `${activeItem.rating} / 5` : 'Sin puntuar' }}</span>
        </div>
      </div>
    </template>
    <div v-else class="spotlight__empty">
      <span class="spotlight__empty-mark">▶</span>
      <p class="spotlight__eyebrow">En progreso</p>
      <h2 class="serif">Tu próxima historia empieza aquí.</h2>
      <p>Arrastra una serie pendiente a este escenario o usa su menú para empezar a verla.</p>
    </div>
  </section>
</template>

<style scoped>
.spotlight { position: relative; min-height: 28rem; overflow: hidden; border: 1px solid var(--line); border-radius: 1.5rem; background: var(--panel); isolation: isolate; }
/* Con foto de fondo el tratamiento es siempre oscuro, en ambos temas: se re-declaran las variables en local. */
.spotlight:not(.spotlight--empty) { --ink: #121216; --panel: #19191d; --line: #2d2c32; --cream: #f1e8db; --cream-soft: #d9d3cc; --muted: #929097; --faint: #77747c; background: var(--panel); }
.spotlight__backdrop { position: absolute; inset: 0 0 0 24%; z-index: -2; opacity: .86; }
.spotlight__backdrop :deep(.artwork) { border-radius: 0; aspect-ratio: auto; }
.spotlight__shade { position: absolute; inset: 0; z-index: -1; background: linear-gradient(90deg, var(--ink) 2%, rgba(18,18,22,.96) 32%, rgba(18,18,22,.42) 68%, rgba(18,18,22,.16)), linear-gradient(0deg, rgba(18,18,22,.72), transparent 50%); }
.spotlight__topline { display: flex; justify-content: space-between; align-items: center; padding: 1.4rem; }
.spotlight__status { display: flex; align-items: center; gap: .6rem; color: #dba396; font-size: .7rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
.spotlight__status i { width: .42rem; height: .42rem; border-radius: 50%; background: var(--coral); box-shadow: 0 0 0 .35rem rgba(232,108,88,.12); }
.spotlight__switcher { display: flex; gap: .45rem; padding: .45rem; border: 1px solid rgba(255,255,255,.1); border-radius: 999px; backdrop-filter: blur(12px); }
.spotlight__dot { width: .45rem; height: .45rem; border: 0; border-radius: 50%; padding: 0; background: var(--faint); cursor: pointer; }
.spotlight__dot--active { width: 1.3rem; border-radius: 999px; background: var(--cream); }
.spotlight__content { display: flex; flex-direction: column; align-items: flex-start; justify-content: flex-end; min-height: 22rem; max-width: 36rem; padding: 2rem; }
.spotlight__eyebrow { margin: 0 0 .65rem; color: var(--muted); font-size: .68rem; font-weight: 700; letter-spacing: .15em; text-transform: uppercase; }
.spotlight__title { max-width: 100%; padding: 0; border: 0; background: transparent; color: var(--cream); font-size: clamp(2.8rem, 6vw, 5.2rem); line-height: .86; text-align: left; cursor: pointer; }
.spotlight__overview { max-width: 29rem; margin: 1rem 0 0; color: var(--cream-soft); font-size: .84rem; line-height: 1.6; }
.spotlight__episode { display: flex; align-items: center; gap: .85rem; margin-top: 1.4rem; }
.spotlight__play { width: 2.6rem; height: 2.6rem; border: 0; border-radius: 50%; background: var(--cream); color: var(--ink); cursor: pointer; }
.spotlight__episode-copy { border: 0; padding: 0; background: transparent; text-align: left; cursor: pointer; }
.spotlight__episode-copy strong { display: block; color: var(--cream); font-size: .84rem; }
.spotlight__episode-copy span { display: block; margin-top: .25rem; color: var(--muted); font-size: .7rem; }
.spotlight__rating { display: flex; align-items: center; gap: .6rem; margin-top: 1rem; color: var(--muted); font-size: .67rem; }
.spotlight--empty { border-style: dashed; }
.spotlight__empty { display: grid; place-items: center; align-content: center; min-height: 28rem; padding: 2rem; text-align: center; background: radial-gradient(circle at 50% 50%, rgba(232,108,88,.08), transparent 15rem); }
.spotlight__empty-mark { display: grid; place-items: center; width: 3rem; height: 3rem; margin-bottom: 1.3rem; border: 1px solid var(--line); border-radius: 50%; color: var(--coral); }
.spotlight__empty h2 { max-width: 27rem; margin: 0; font-size: 3rem; font-weight: 400; line-height: .95; }
.spotlight__empty > p:last-child { max-width: 26rem; color: var(--muted); font-size: .82rem; line-height: 1.5; }
@media (max-width: 700px) {
  .spotlight { min-height: 32rem; }
  .spotlight__backdrop { inset: 0 0 38% 20%; opacity: .7; }
  .spotlight__shade { background: linear-gradient(0deg, var(--ink) 35%, rgba(18,18,22,.2) 78%); }
  .spotlight__content { justify-content: flex-end; min-height: 27rem; padding: 1.35rem; }
  .spotlight__title { font-size: 3.4rem; }
}
</style>
