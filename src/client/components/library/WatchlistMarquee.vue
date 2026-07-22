<script setup lang="ts">
import type { MediaItem } from '@shared/media'
import PosterArtwork from '@/components/PosterArtwork.vue'

defineProps<{ items: MediaItem[] }>()
const emit = defineEmits<{ select: [item: MediaItem]; dragStart: [id: string]; requestAdd: [] }>()

function startDrag(event: DragEvent, id: string): void {
  event.dataTransfer?.setData('text/media-id', id)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
  emit('dragStart', id)
}
</script>

<template>
  <section class="marquee" aria-labelledby="watchlist-title">
    <header class="marquee__header">
      <div><span class="marquee__eyebrow">Watchlist · {{ String(items.length).padStart(2, '0') }}</span><h2 id="watchlist-title" class="serif">Lo próximo</h2></div>
      <p>Elige con intención, no por inercia.</p>
    </header>
    <div v-if="items.length" class="marquee__rail">
      <button
        v-for="item in items"
        :key="item.id"
        class="marquee__item"
        type="button"
        draggable="true"
        @dragstart="startDrag($event, item.id)"
        @click="emit('select', item)"
      >
        <PosterArtwork :src="item.posterUrl" :title="item.title" />
        <span class="marquee__meta"><strong>{{ item.title }}</strong><small>{{ item.releaseYear ?? 'Sin año' }}</small></span>
      </button>
      <div class="marquee__tail" aria-hidden="true"><span>→</span><small>Desliza</small></div>
    </div>
    <button v-else class="marquee__empty" type="button" @click="emit('requestAdd')">
      <span>＋</span> Añade algo que de verdad quieras ver
    </button>
  </section>
</template>

<style scoped>
.marquee { min-width: 0; padding: 1.25rem; overflow: hidden; border: 1px solid var(--line); border-radius: 1.5rem; background: var(--panel); }
.marquee__header { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; margin-bottom: 1rem; }
.marquee__eyebrow { color: var(--muted); font-size: .62rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
.marquee__header h2 { margin: .18rem 0 0; font-size: 2rem; font-weight: 400; }
.marquee__header p { max-width: 13rem; margin: 0; color: var(--faint); font-size: .68rem; line-height: 1.4; text-align: right; }
.marquee__rail { display: flex; gap: .85rem; padding: .1rem 0 .7rem; overflow-x: auto; scrollbar-color: var(--line) transparent; scrollbar-width: thin; scroll-snap-type: x proximity; }
.marquee__item { width: 8.2rem; flex: 0 0 auto; border: 0; padding: 0; background: transparent; text-align: left; cursor: grab; scroll-snap-align: start; }
.marquee__item:active { cursor: grabbing; }
.marquee__item :deep(.artwork) { height: 11.3rem; transition: transform 220ms var(--ease-out), filter 220ms ease; }
.marquee__meta { display: flex; justify-content: space-between; gap: .5rem; margin-top: .65rem; }
.marquee__meta strong { max-width: 6rem; overflow: hidden; color: var(--cream-soft); font-size: .7rem; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.marquee__meta small { color: var(--faint); font-size: .62rem; }
.marquee__tail { width: 3.8rem; flex: 0 0 auto; display: grid; place-items: center; align-content: center; color: var(--faint); }
.marquee__tail span { font-size: 1.4rem; }
.marquee__tail small { margin-top: .25rem; font-size: .55rem; text-transform: uppercase; }
.marquee__empty { width: 100%; min-height: 12rem; border: 1px dashed var(--line); border-radius: 1rem; background: transparent; color: var(--muted); cursor: pointer; }
.marquee__empty span { display: block; margin-bottom: .45rem; color: var(--coral); font-size: 1.5rem; }
@media (hover: hover) and (pointer: fine) { .marquee__item:hover :deep(.artwork) { transform: translateY(-.35rem); filter: saturate(1.08); } }
@media (max-width: 600px) { .marquee__header p { display: none; } .marquee__item { width: 7.2rem; } .marquee__item :deep(.artwork) { height: 10.2rem; } }
</style>
