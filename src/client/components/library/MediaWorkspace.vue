<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import type { MediaItem, MediaStatus, MediaType } from '@shared/media'
import ProgressSpotlight from './ProgressSpotlight.vue'
import ViewingDiary from './ViewingDiary.vue'
import WatchlistMarquee from './WatchlistMarquee.vue'

const props = defineProps<{
  mediaType: MediaType
  items: MediaItem[]
}>()

const emit = defineEmits<{
  select: [item: MediaItem]
  move: [id: string, status: MediaStatus]
  advance: [item: MediaItem]
  requestAdd: []
}>()

const activeId = shallowRef<string | null>(null)
const watchlist = computed(() => props.items.filter((item) => item.status === 'watchlist'))
const inProgress = computed(() => props.items
  .filter((item) => item.status === 'in_progress')
  .sort((a, b) => (b.progress?.lastActivityAt ?? b.updatedAt).localeCompare(a.progress?.lastActivityAt ?? a.updatedAt)))
const watched = computed(() => props.items.filter((item) => item.status === 'watched'))

watch(inProgress, (items) => {
  if (!items.some((item) => item.id === activeId.value)) activeId.value = items[0]?.id ?? null
}, { immediate: true })
</script>

<template>
  <div class="workspace" :class="{ 'workspace--movies': mediaType === 'movie' }">
    <ProgressSpotlight
      v-if="mediaType === 'tv'"
      :items="inProgress"
      :active-id="activeId"
      @activate="activeId = $event"
      @select="emit('select', $event)"
      @drop-media="emit('move', $event, 'in_progress')"
      @advance="emit('advance', $event)"
    />
    <WatchlistMarquee :items="watchlist" @select="emit('select', $event)" @request-add="emit('requestAdd')" />
    <ViewingDiary :items="watched" @select="emit('select', $event)" @drop-media="emit('move', $event, 'watched')" />
  </div>
</template>

<style scoped>
.workspace { display: grid; grid-template-columns: minmax(0, 1.12fr) minmax(21rem, .88fr); gap: 1rem; }
.workspace > :first-child { grid-column: 1; grid-row: 1 / span 2; }
.workspace--movies { grid-template-columns: minmax(0, .9fr) minmax(24rem, 1.1fr); align-items: stretch; }
.workspace--movies > :first-child { grid-column: auto; grid-row: auto; }
.workspace--movies :deep(.marquee), .workspace--movies :deep(.diary) { min-height: 28rem; }
@media (max-width: 950px) { .workspace, .workspace--movies { grid-template-columns: 1fr; } .workspace > :first-child { grid-column: auto; grid-row: auto; } }
</style>
