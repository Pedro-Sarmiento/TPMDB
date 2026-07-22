<script setup lang="ts">
import { BlossomCarousel } from '@blossom-carousel/vue'
import '@blossom-carousel/vue/style.css'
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
  watched: [item: RecommendationItem]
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
      <BlossomCarousel class="recommendations__items">
        <article v-for="item in group.items" :key="`${item.mediaType}-${item.tmdbId ?? item.title}`" class="recommendation" data-blossom-slide>
          <div class="recommendation__poster"><PosterArtwork :src="item.posterUrl" :title="item.title" /></div>
          <div class="recommendation__body">
            <strong>{{ item.title }}</strong>
            <small>{{ item.releaseYear ?? 'Sin año' }} · {{ item.mediaType === 'tv' ? 'Serie' : 'Película' }}</small>
            <em>{{ item.reason }}</em>
          </div>
          <button type="button" class="icon-button icon-button--add" :aria-label="`Añadir ${item.title} a la watchlist`" @click="emit('add', item)">＋</button>
          <button type="button" class="icon-button icon-button--dismiss" :aria-label="`No me interesa ${item.title}`" @click="emit('dismiss', item)">×</button>
          <button type="button" class="icon-button icon-button--watched" :aria-label="`Ya he visto ${item.title}`" title="Ya la he visto" @click="emit('watched', item)">✓</button>
        </article>
      </BlossomCarousel>
    </div>
  </section>
</template>

<style scoped>
.recommendations { margin-top: 1rem; border: 1px solid var(--line); border-radius: 1.5rem; padding: 1.5rem clamp(1rem, 3vw, 2rem) 1.8rem; background: var(--panel); }
.recommendations__header { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; }
.recommendations__eyebrow { color: var(--coral-soft); font-size: .62rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
.recommendations__header h2 { margin: .15rem 0 0; font-size: 2rem; font-weight: 400; }
.recommendations__status { display: flex; align-items: center; gap: .5rem; color: var(--muted); font-size: .68rem; }
.recommendations__status i { width: .5rem; height: .5rem; border: 2px solid var(--line); border-top-color: var(--coral); border-radius: 50%; animation: spin .7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.recommendations__note { margin: 1rem 0 0; color: var(--muted); font-size: .75rem; }
.recommendations__note--error { color: #e6a49a; }
.recommendations__group { margin-top: 1.5rem; }
.recommendations__group h3 { margin: 0 0 .75rem; color: var(--cream); font-size: .85rem; font-weight: 600; }
.recommendations__items { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(11rem, 13rem); gap: .8rem; overflow-x: auto; padding-bottom: .3rem; scroll-snap-type: x proximity; scrollbar-width: none; }
.recommendations__items::-webkit-scrollbar { display: none; }
.recommendation { position: relative; display: grid; gap: .5rem; scroll-snap-align: start; }
.recommendation__poster { width: 100%; }
.recommendation__poster :deep(.artwork) { border-radius: 1.4rem 1.4rem .4rem .4rem; }
.recommendation__body strong, .recommendation__body small, .recommendation__body em { display: block; }
.recommendation__body strong { color: var(--cream); font-size: .78rem; }
.recommendation__body small { margin-top: .15rem; color: var(--muted); font-size: .62rem; }
.recommendation__body em { margin-top: .3rem; overflow: hidden; color: var(--faint); font-size: .62rem; font-style: normal; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.recommendation .icon-button { position: absolute; z-index: 1; display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 50%; border: 1px solid var(--line); background: var(--panel-soft); font-size: 1rem; cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.35); }
.recommendation .icon-button--add { top: .4rem; right: .4rem; color: var(--coral); }
.recommendation .icon-button--dismiss { top: .4rem; left: .4rem; color: var(--muted); font-size: 1.15rem; }
.recommendation .icon-button--watched { top: 2.7rem; left: .4rem; color: var(--gold); font-size: .85rem; }
@media (hover: hover) and (pointer: fine) { .icon-button--dismiss:hover { color: #e6a49a; border-color: #6c3f3d; } .icon-button--watched:hover { border-color: var(--gold); } }
</style>
