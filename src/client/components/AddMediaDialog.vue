<script setup lang="ts">
import { reactive, shallowRef, watch } from 'vue'
import type { ManualMediaInput, MediaType, TmdbSearchResult } from '@shared/media'
import { api } from '@/api'
import PosterArtwork from '@/components/PosterArtwork.vue'

const props = defineProps<{
  open: boolean
  mediaType: MediaType
  tmdbConfigured: boolean
  busy: boolean
}>()

const emit = defineEmits<{
  close: []
  importMedia: [result: TmdbSearchResult]
  createManual: [input: ManualMediaInput]
}>()

const query = shallowRef('')
const mode = shallowRef<'search' | 'manual'>('search')
const results = shallowRef<TmdbSearchResult[]>([])
const searching = shallowRef(false)
const searchError = shallowRef<string | null>(null)
const manual = reactive({ title: '', releaseYear: '', overview: '', posterUrl: '' })

watch(() => props.open, (open) => {
  if (!open) return
  query.value = ''
  results.value = []
  searchError.value = null
  mode.value = props.tmdbConfigured ? 'search' : 'manual'
})

watch(query, async (value, _previous, onCleanup) => {
  results.value = []
  searchError.value = null
  if (value.trim().length < 2 || !props.tmdbConfigured) return
  const controller = new AbortController()
  const timeout = window.setTimeout(async () => {
    searching.value = true
    try {
      results.value = (await api.searchTmdb(value.trim(), props.mediaType, controller.signal)).results
    } catch (caught) {
      if ((caught as Error).name !== 'AbortError') searchError.value = caught instanceof Error ? caught.message : 'No se pudo buscar en TMDB'
    } finally {
      searching.value = false
    }
  }, 280)
  onCleanup(() => {
    controller.abort()
    window.clearTimeout(timeout)
  })
})

function submitManual(): void {
  emit('createManual', {
    mediaType: props.mediaType,
    title: manual.title,
    releaseYear: manual.releaseYear ? Number(manual.releaseYear) : null,
    overview: manual.overview,
    posterUrl: manual.posterUrl || null,
  })
}
</script>

<template>
  <div v-if="open" class="dialog" role="presentation" @mousedown.self="emit('close')">
    <section class="dialog__panel" role="dialog" aria-modal="true" aria-labelledby="add-title">
      <header class="dialog__header">
        <div><span>{{ mediaType === 'tv' ? 'Nueva serie' : 'Nueva película' }}</span><h2 id="add-title" class="serif">Añade una historia</h2></div>
        <button class="icon-button" type="button" aria-label="Cerrar" @click="emit('close')">×</button>
      </header>
      <div class="dialog__mode">
        <button type="button" :class="{ active: mode === 'search' }" :disabled="!tmdbConfigured" @click="mode = 'search'">Buscar en TMDB</button>
        <button type="button" :class="{ active: mode === 'manual' }" @click="mode = 'manual'">Añadir manualmente</button>
      </div>
      <div v-if="mode === 'search'" class="search">
        <label class="search__field"><span class="sr-only">Buscar título</span><b>⌕</b><input v-model="query" autofocus placeholder="Escribe al menos dos letras…" /></label>
        <p v-if="searching" class="feedback">Buscando historias…</p>
        <p v-else-if="searchError" class="feedback feedback--error">{{ searchError }} <button type="button" @click="mode = 'manual'">Añadir manualmente</button></p>
        <div v-else-if="results.length" class="search__results">
          <button v-for="result in results" :key="`${result.mediaType}-${result.tmdbId}`" class="result" type="button" :disabled="busy" @click="emit('importMedia', result)">
            <div class="result__poster"><PosterArtwork :src="result.posterUrl" :title="result.title" /></div>
            <span><strong>{{ result.title }}</strong><small>{{ result.releaseYear ?? 'Sin año' }} · {{ result.mediaType === 'tv' ? 'Serie' : 'Película' }}</small><em>{{ result.overview || 'Sin sinopsis disponible.' }}</em></span>
            <i>＋</i>
          </button>
        </div>
        <div v-else class="search__empty"><span class="serif">⌕</span><p>{{ query.length < 2 ? 'Busca una historia por su título.' : 'No encontramos resultados. Prueba otro nombre o añádela manualmente.' }}</p></div>
      </div>
      <form v-else class="manual" @submit.prevent="submitManual">
        <label>Título <input v-model="manual.title" required maxlength="180" placeholder="Nombre de la historia" /></label>
        <div class="manual__row"><label>Año <input v-model="manual.releaseYear" type="number" min="1888" max="2200" placeholder="2026" /></label><label>URL de portada <input v-model="manual.posterUrl" type="url" placeholder="https://…" /></label></div>
        <label>Sinopsis <textarea v-model="manual.overview" rows="4" maxlength="4000" placeholder="¿De qué trata?" /></label>
        <button class="primary-button" type="submit" :disabled="busy || !manual.title.trim()">{{ busy ? 'Guardando…' : 'Añadir a la watchlist' }}</button>
      </form>
    </section>
  </div>
</template>

<style scoped>
.dialog { position: fixed; z-index: 50; inset: 0; display: grid; place-items: center; padding: 1rem; background: rgba(7,7,9,.72); backdrop-filter: blur(12px); }
.dialog__panel { width: min(47rem, 100%); max-height: min(48rem, calc(100vh - 2rem)); overflow: auto; border: 1px solid var(--line); border-radius: 1.5rem; background: var(--panel); box-shadow: 0 30px 90px rgba(0,0,0,.45); }
.dialog__header { display: flex; justify-content: space-between; align-items: flex-start; padding: 1.5rem 1.5rem 1rem; }
.dialog__header span { color: var(--coral-soft); font-size: .62rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
.dialog__header h2 { margin: .15rem 0 0; font-size: 2.5rem; font-weight: 400; }
.icon-button { width: 2.2rem; height: 2.2rem; border: 1px solid var(--line); border-radius: 50%; background: transparent; color: var(--muted); font-size: 1.3rem; cursor: pointer; }
.dialog__mode { display: flex; gap: .2rem; margin: 0 1.5rem 1rem; padding: .25rem; border-radius: 999px; background: var(--panel-soft); }
.dialog__mode button { flex: 1; border: 0; border-radius: 999px; padding: .7rem; background: transparent; color: var(--muted); font-size: .72rem; font-weight: 600; cursor: pointer; }
.dialog__mode .active { background: var(--cream); color: var(--ink); }
.dialog__mode button:disabled { opacity: .35; cursor: not-allowed; }
.search, .manual { padding: 0 1.5rem 1.5rem; }
.search__field { position: relative; display: flex; align-items: center; gap: .7rem; padding: 0 1rem; border: 1px solid var(--line); border-radius: 1rem; background: var(--panel-soft); }
/* Haz de luz que recorre el borde (efecto "border beam", CSS puro) */
@property --beam-angle { syntax: '<angle>'; inherits: false; initial-value: 0deg; }
.search__field::before {
  content: '';
  position: absolute;
  inset: -1px;
  border-radius: inherit;
  padding: 1px;
  background: conic-gradient(from var(--beam-angle), transparent 0deg 300deg, var(--coral) 345deg, transparent 360deg);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask-composite: exclude;
  animation: beam-spin 4s linear infinite;
  pointer-events: none;
}
@keyframes beam-spin { to { --beam-angle: 360deg; } }
@media (prefers-reduced-motion: reduce) { .search__field::before { animation: none; } }
.search__field b { color: var(--coral); font-size: 1.3rem; }
.search__field input { width: 100%; border: 0; padding: 1rem 0; outline: 0; background: transparent; color: var(--cream); }
.search__results { display: grid; gap: .35rem; margin-top: .85rem; }
.result { display: grid; grid-template-columns: 3.2rem minmax(0,1fr) auto; align-items: center; gap: .9rem; width: 100%; border: 0; border-radius: 1rem; padding: .65rem; background: transparent; text-align: left; cursor: pointer; }
.result__poster { width: 3.2rem; height: 4.5rem; }
.result__poster :deep(.artwork) { border-radius: 2rem 2rem .45rem .45rem; }
.result strong, .result small, .result em { display: block; }
.result strong { color: var(--cream); font-size: .83rem; }
.result small { margin-top: .2rem; color: var(--muted); font-size: .65rem; }
.result em { margin-top: .35rem; overflow: hidden; color: var(--faint); font-size: .65rem; font-style: normal; text-overflow: ellipsis; white-space: nowrap; }
.result > i { display: grid; place-items: center; width: 2rem; height: 2rem; border: 1px solid var(--line); border-radius: 50%; color: var(--coral); font-style: normal; }
.feedback, .search__empty { color: var(--muted); font-size: .75rem; text-align: center; }
.feedback--error { color: #e6a49a; }
.feedback button { border: 0; background: transparent; color: var(--cream); text-decoration: underline; cursor: pointer; }
.search__empty { display: grid; place-items: center; min-height: 14rem; }
.search__empty span { color: var(--line); font-size: 3rem; }
.manual { display: grid; gap: 1rem; }
.manual label { color: var(--muted); font-size: .68rem; font-weight: 600; }
.manual input, .manual textarea { display: block; width: 100%; margin-top: .4rem; border: 1px solid var(--line); border-radius: .8rem; padding: .85rem; background: var(--panel-soft); color: var(--cream); resize: vertical; }
.manual__row { display: grid; grid-template-columns: 7rem 1fr; gap: .8rem; }
.primary-button { justify-self: end; border: 0; border-radius: 999px; padding: .85rem 1.2rem; background: var(--coral); color: white; font-size: .72rem; font-weight: 700; cursor: pointer; }
@media (hover: hover) and (pointer: fine) { .result:hover { background: var(--panel-soft); } }
@media (max-width: 560px) { .dialog { padding: 0; align-items: end; } .dialog__panel { max-height: 92vh; border-radius: 1.5rem 1.5rem 0 0; } .manual__row { grid-template-columns: 1fr; } .result em { display: none; } }
</style>
