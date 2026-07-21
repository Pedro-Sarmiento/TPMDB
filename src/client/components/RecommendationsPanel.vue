<script setup lang="ts">
import type { RecommendationGroup, RecommendationItem } from '@shared/recommendations'
import PosterArtwork from '@/components/PosterArtwork.vue'

defineProps<{
  groups: RecommendationGroup[]
  generatedAt: string | null
  aiConfigured: boolean
  loading: boolean
  error: string | null
}>()

const emit = defineEmits<{
  add: [item: RecommendationItem]
  dismiss: [item: RecommendationItem]
}>()

function groupLabel(group: RecommendationGroup): string {
  if (group.kind === 'more_like') return `Más como "${group.anchorTitle}"`
  if (group.kind === 'different_from') return `Algo diferente a "${group.anchorTitle}"`
  return 'Para ti'
}
</script>

<template>
  <section class="recommendations" aria-labelledby="recommendations-title">
    <header class="recommendations__header">
      <div><span class="recommendations__eyebrow">Recomendaciones ✦</span><h2 id="recommendations-title" class="serif">¿Qué ver después?</h2></div>
      <span v-if="loading" class="recommendations__status" role="status"><i />Buscando nuevas historias…</span>
    </header>

    <p v-if="!aiConfigured" class="recommendations__note">Configura una IA (Anthropic, OpenAI, Gemini, OpenRouter u Ollama) en el servidor para activar esto.</p>
    <p v-else-if="error" class="recommendations__note recommendations__note--error">{{ error }}</p>
    <p v-else-if="!groups.length && !loading" class="recommendations__note">Tus recomendaciones aparecerán aquí a medida que añadas y puntúes historias.</p>

    <div v-for="group in groups" :key="`${group.kind}-${group.anchorTitle}`" class="recommendations__group">
      <h3>{{ groupLabel(group) }}</h3>
      <div class="recommendations__items">
        <article v-for="item in group.items" :key="`${item.mediaType}-${item.tmdbId ?? item.title}`" class="recommendation">
          <div class="recommendation__poster"><PosterArtwork :src="item.posterUrl" :title="item.title" /></div>
          <div class="recommendation__body">
            <strong>{{ item.title }}</strong>
            <small>{{ item.releaseYear ?? 'Sin año' }} · {{ item.mediaType === 'tv' ? 'Serie' : 'Película' }}</small>
            <em>{{ item.reason }}</em>
          </div>
          <button type="button" class="icon-button icon-button--add" :aria-label="`Añadir ${item.title} a la watchlist`" @click="emit('add', item)">＋</button>
          <button type="button" class="icon-button icon-button--dismiss" :aria-label="`No me interesa ${item.title}`" @click="emit('dismiss', item)">×</button>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.recommendations { margin-top: 1rem; border: 1px solid var(--line); border-radius: 1.5rem; padding: 1.5rem clamp(1rem, 3vw, 2rem) 1.8rem; background: var(--panel); }
.recommendations__header { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; }
.recommendations__eyebrow { color: var(--coral-soft); font-size: .62rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
.recommendations__header h2 { margin: .15rem 0 0; font-size: 2rem; font-weight: 400; }
.recommendations__status { display: flex; align-items: center; gap: .5rem; color: var(--muted); font-size: .68rem; }
.recommendations__status i { width: .5rem; height: .5rem; border: 2px solid #403e44; border-top-color: var(--coral); border-radius: 50%; animation: spin .7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.recommendations__note { margin: 1rem 0 0; color: var(--muted); font-size: .75rem; }
.recommendations__note--error { color: #e6a49a; }
.recommendations__group { margin-top: 1.5rem; }
.recommendations__group h3 { margin: 0 0 .75rem; color: var(--cream); font-size: .85rem; font-weight: 600; }
.recommendations__items { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(11rem, 13rem); gap: .8rem; overflow-x: auto; padding-bottom: .3rem; }
.recommendation { position: relative; display: grid; gap: .5rem; }
.recommendation__poster { width: 100%; }
.recommendation__poster :deep(.artwork) { border-radius: 1.4rem 1.4rem .4rem .4rem; }
.recommendation__body strong, .recommendation__body small, .recommendation__body em { display: block; }
.recommendation__body strong { color: var(--cream); font-size: .78rem; }
.recommendation__body small { margin-top: .15rem; color: #85828a; font-size: .62rem; }
.recommendation__body em { margin-top: .3rem; overflow: hidden; color: #6f6c73; font-size: .62rem; font-style: normal; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.recommendation .icon-button { position: absolute; top: -.5rem; display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 50%; border: 1px solid #38363d; background: var(--panel-soft); font-size: 1rem; cursor: pointer; }
.icon-button--add { right: -.5rem; color: var(--coral); }
.icon-button--dismiss { left: -.5rem; color: #85828a; font-size: 1.15rem; }
@media (hover: hover) and (pointer: fine) { .icon-button--dismiss:hover { color: #e6a49a; border-color: #6c3f3d; } }
</style>
