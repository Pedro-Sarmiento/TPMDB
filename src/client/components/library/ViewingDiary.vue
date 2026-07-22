<script setup lang="ts">
import { computed } from 'vue'
import type { MediaItem } from '@shared/media'
import StarRating from '@/components/StarRating.vue'

const props = defineProps<{ items: MediaItem[] }>()
const emit = defineEmits<{ select: [item: MediaItem]; dropMedia: [id: string] }>()

const sorted = computed(() => [...props.items].sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt)))

function formattedDate(value: string | null): string {
  const date = value ? new Date(`${value}T12:00:00`) : new Date()
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short' }).format(date).replace('.', '')
}

function handleDrop(event: DragEvent): void {
  const id = event.dataTransfer?.getData('text/media-id')
  if (id) emit('dropMedia', id)
}
</script>

<template>
  <section class="diary" aria-labelledby="diary-title" @dragover.prevent @drop="handleDrop">
    <header class="diary__header"><div><span>Vistas · {{ String(items.length).padStart(2, '0') }}</span><h2 id="diary-title" class="serif">Diario de visionado</h2></div><span class="diary__mark">✦</span></header>
    <div v-if="sorted.length" class="diary__entries">
      <button v-for="item in sorted" :key="item.id" class="diary__entry" type="button" @click="emit('select', item)">
        <time>{{ formattedDate(item.completedAt) }}</time>
        <i />
        <span class="diary__copy"><strong class="serif">{{ item.title }}</strong><small>{{ item.mediaType === 'tv' ? 'Serie terminada' : 'Película' }} · {{ item.releaseYear ?? 'Sin año' }}</small></span>
        <StarRating :model-value="item.rating" readonly compact :label="`Puntuación de ${item.title}`" />
      </button>
    </div>
    <div v-else class="diary__empty"><span>Aquí aparecerán las historias que termines.</span><small>También puedes arrastrar una portada hasta aquí.</small></div>
  </section>
</template>

<style scoped>
.diary { position: relative; min-height: 18rem; overflow: hidden; border-radius: 1.5rem; padding: 1.25rem; background: var(--cream); color: var(--panel-soft); }
.diary::after { content: ''; position: absolute; top: 0; bottom: 0; left: 6.5rem; width: 1px; background: rgba(111,70,60,.14); }
.diary__header { position: relative; z-index: 1; display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: .85rem; }
.diary__header > div > span { color: #916d62; font-size: .62rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
.diary__header h2 { margin: .18rem 0 0; font-size: 2rem; font-weight: 400; }
.diary__mark { color: var(--coral); font-size: 1.4rem; }
.diary__entries { position: relative; z-index: 1; }
.diary__entry { display: grid; grid-template-columns: 4.35rem .8rem minmax(0,1fr) auto; align-items: center; gap: .7rem; width: 100%; min-height: 3.7rem; border: 0; border-top: 1px solid rgba(76,55,50,.13); padding: .4rem 0; background: transparent; color: inherit; text-align: left; cursor: pointer; }
.diary__entry time { color: #8e6a60; font: italic .78rem 'Instrument Serif', Georgia, serif; text-transform: lowercase; }
.diary__entry i { width: .5rem; height: .5rem; border: 3px solid var(--cream); border-radius: 50%; background: var(--coral); box-shadow: 0 0 0 1px rgba(111,70,60,.12); }
.diary__copy { min-width: 0; }
.diary__copy strong { display: block; overflow: hidden; font-size: 1.05rem; font-weight: 400; text-overflow: ellipsis; white-space: nowrap; }
.diary__copy small { display: block; margin-top: .18rem; color: #8c7b76; font-size: .62rem; }
.diary__empty { position: relative; z-index: 1; display: grid; place-items: center; align-content: center; min-height: 10rem; border-top: 1px solid rgba(76,55,50,.13); color: #765f59; text-align: center; }
.diary__empty small { margin-top: .35rem; color: #9b8580; }
@media (hover: hover) and (pointer: fine) { .diary__entry:hover .diary__copy strong { color: #b84f40; } }
@media (max-width: 500px) { .diary::after { left: 5rem; } .diary__entry { grid-template-columns: 3rem .8rem minmax(0,1fr); } .diary__entry :deep(.rating) { grid-column: 3; } }
</style>
