<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import type { ManualMediaInput, MediaItem, MediaStatus, MediaType, TmdbSearchResult } from '@shared/media'
import type { RecommendationItem } from '@shared/recommendations'
import AddMediaDialog from '@/components/AddMediaDialog.vue'
import MediaDetailDrawer from '@/components/MediaDetailDrawer.vue'
import RecommendationsPanel from '@/components/RecommendationsPanel.vue'
import MediaWorkspace from '@/components/library/MediaWorkspace.vue'
import { useMediaLibrary } from '@/composables/useMediaLibrary'
import { useRecommendations } from '@/composables/useRecommendations'

const activeType = shallowRef<MediaType>('tv')
const addOpen = shallowRef(false)
const selectedId = shallowRef<string | null>(null)
const busy = shallowRef(false)
const notice = shallowRef<string | null>(null)

const theme = shallowRef<'dark' | 'light'>(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
function toggleTheme(): void {
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = theme.value
  localStorage.setItem('tpmdb-theme', theme.value)
}

const library = useMediaLibrary()
const recommendations = useRecommendations()
const visibleItems = computed(() => activeType.value === 'tv' ? library.series.value : library.movies.value)
const selectedItem = computed(() => library.items.value.find((item) => item.id === selectedId.value) ?? null)
const completedThisYear = computed(() => library.items.value.filter((item) => item.completedAt?.startsWith(String(new Date().getFullYear()))).length)
const today = computed(() => new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()))

function selectItem(item: MediaItem): void {
  selectedId.value = item.id
}

function notify(message: string): void {
  notice.value = message
  window.setTimeout(() => { if (notice.value === message) notice.value = null }, 2600)
}

async function safely(action: () => Promise<void>): Promise<void> {
  busy.value = true
  try { await action() } catch { /* El composable expone el error en la interfaz. */ } finally { busy.value = false }
}

async function handleMove(id: string, status: MediaStatus): Promise<void> {
  await safely(async () => {
    await library.move(id, status)
    notify(status === 'watched' ? 'Añadido a tu diario' : status === 'in_progress' ? 'Que empiece la historia' : 'Devuelto a la watchlist')
  })
}

async function handleAdvance(item: MediaItem): Promise<void> {
  await safely(async () => {
    const season = item.progress?.currentSeason ?? 1
    const episode = (item.progress?.currentEpisode ?? 0) + 1
    await library.setProgress(item.id, season, episode)
    notify(`Progreso actualizado: T${season} · E${episode}`)
  })
}

async function handleImport(result: TmdbSearchResult): Promise<void> {
  await safely(async () => {
    const item = await library.importTmdb(result.tmdbId, result.mediaType)
    addOpen.value = false
    selectedId.value = item.id
    notify('Historia añadida a tu watchlist')
  })
}

async function handleManual(input: ManualMediaInput): Promise<void> {
  await safely(async () => {
    const item = await library.createManual(input)
    addOpen.value = false
    selectedId.value = item.id
    notify('Historia añadida a tu watchlist')
  })
}

async function handleSave(id: string, patch: Partial<MediaItem>): Promise<void> {
  await safely(async () => {
    await library.update(id, patch)
    notify('Cambios guardados')
  })
}

async function handleDelete(id: string): Promise<void> {
  await safely(async () => {
    await library.remove(id)
    selectedId.value = null
    notify('Título eliminado')
  })
}

async function handleProgress(id: string, season: number, episode: number): Promise<void> {
  await safely(async () => {
    await library.setProgress(id, season, episode)
    notify(`Progreso actualizado: T${season} · E${episode}`)
  })
}

async function handleAddRecommendation(item: RecommendationItem): Promise<void> {
  await safely(async () => {
    if (item.tmdbId) await library.importTmdb(item.tmdbId, item.mediaType)
    else await library.createManual({ mediaType: item.mediaType, title: item.title, releaseYear: item.releaseYear, overview: item.overview })
    notify('Historia añadida a tu watchlist')
    await recommendations.load()
  })
}

async function handleDismissRecommendation(item: RecommendationItem): Promise<void> {
  await recommendations.dismiss(item)
  notify('No volveremos a sugerirla')
}

async function handleWatchedRecommendation(item: RecommendationItem): Promise<void> {
  await safely(async () => {
    const created = item.tmdbId
      ? await library.importTmdb(item.tmdbId, item.mediaType, 'watched')
      : await library.createManual({ mediaType: item.mediaType, title: item.title, releaseYear: item.releaseYear, overview: item.overview, status: 'watched' })
    selectedId.value = created.id
    notify('Añadida a tu diario, puntúala si quieres')
    await recommendations.load()
  })
}

let libraryReady = false
let regenerateTimer: number | undefined
function scheduleRegenerate(): void {
  if (!recommendations.aiConfigured.value || library.items.value.length === 0) return
  window.clearTimeout(regenerateTimer)
  regenerateTimer = window.setTimeout(() => { void recommendations.generate() }, 5000)
}
watch(library.items, () => { if (libraryReady) scheduleRegenerate() })

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    addOpen.value = false
    selectedId.value = null
  }
}

onMounted(async () => {
  window.addEventListener('keydown', handleKeydown)
  await library.load()
  libraryReady = true
  await recommendations.load()
  if (!recommendations.groups.value.length) scheduleRegenerate()
})
onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.clearTimeout(regenerateTimer)
})
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <a class="brand serif" href="#" aria-label="TPMDB, inicio">
        <img class="brand__logo" src="/logo.png" alt="" width="56" height="56" />
        <span class="brand__name">TPMDB</span>
      </a>
      <nav class="media-switch" aria-label="Tipo de contenido">
        <button type="button" :class="{ active: activeType === 'tv' }" @click="activeType = 'tv'">Series <span>{{ library.series.value.length }}</span></button>
        <button type="button" :class="{ active: activeType === 'movie' }" @click="activeType = 'movie'">Películas <span>{{ library.movies.value.length }}</span></button>
      </nav>
      <div class="topbar__actions">
        <input class="theme-toggle" type="checkbox" :checked="theme === 'light'" aria-label="Cambiar entre modo oscuro y claro" @change="toggleTheme" />
        <button class="search-button" type="button" aria-label="Buscar y añadir" @click="addOpen = true">⌕ <span>Buscar</span></button>
        <button class="add-button" type="button" @click="addOpen = true">＋ Añadir</button>
      </div>
    </header>

    <main class="main">
      <section class="intro">
        <div><p>{{ today }}</p><h1 class="serif">Una historia<br><em>a la vez.</em></h1></div>
        <div class="year-count"><strong class="serif">{{ String(completedThisYear).padStart(2, '0') }}</strong><span>historias<br>este año</span></div>
      </section>

      <div v-if="library.loading.value" class="loading-state"><span /> Preparando tu colección…</div>
      <div v-else-if="library.error.value && library.items.value.length === 0" class="fatal-state"><span>!</span><h2 class="serif">No pudimos abrir tu colección.</h2><p>{{ library.error.value }}</p><button type="button" @click="library.load">Reintentar</button></div>
      <MediaWorkspace v-else :key="activeType" :media-type="activeType" :items="visibleItems" @select="selectItem" @move="handleMove" @advance="handleAdvance" @request-add="addOpen = true" />

      <RecommendationsPanel
        :groups="recommendations.groups.value
          .map((group) => ({ ...group, items: group.items.filter((item) => item.mediaType === activeType) }))
          .filter((group) => group.items.length > 0)"
        :generated-at="recommendations.generatedAt.value"
        :ai-configured="recommendations.aiConfigured.value"
        :loading="recommendations.loading.value"
        :error="recommendations.error.value"
        @add="handleAddRecommendation"
        @dismiss="handleDismissRecommendation"
        @watched="handleWatchedRecommendation"
      />

      <section class="credits" aria-labelledby="credits-title">
        <div class="credits__heading">
          <span class="credits__eyebrow">Créditos de datos</span>
          <h2 id="credits-title" class="serif">Historias con contexto.</h2>
        </div>
        <a class="credits__tmdb" href="https://www.themoviedb.org" target="_blank" rel="noreferrer">
          <img src="https://upload.wikimedia.org/wikipedia/commons/8/89/Tmdb.new.logo.svg" alt="The Movie Database (TMDB)" />
        </a>
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </section>
      <footer class="footer"><span>Tu colección vive en este dispositivo.</span><span>TPMDB · The Pedro's Movie Database · {{ new Date().getFullYear() }}</span></footer>
    </main>

    <p v-if="library.error.value && library.items.value.length" class="toast toast--error" role="alert">{{ library.error.value }}</p>
    <p v-if="notice" class="toast" role="status">{{ notice }}</p>

    <AddMediaDialog :open="addOpen" :media-type="activeType" :tmdb-configured="library.tmdbConfigured.value" :busy="busy" @close="addOpen = false" @import-media="handleImport" @create-manual="handleManual" />
    <MediaDetailDrawer
      :open="Boolean(selectedItem)"
      :item="selectedItem"
      :busy="busy"
      @close="selectedId = null"
      @save="handleSave"
      @move="handleMove"
      @delete="handleDelete"
      @progress="handleProgress"
      @refresh="library.load"
    />
  </div>
</template>

<style scoped>
.app-shell { min-height: 100vh; }
.topbar { position: sticky; z-index: 20; top: 0; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; min-height: 4.5rem; padding: .75rem clamp(1rem, 4vw, 3rem); border-bottom: 1px solid var(--line); background: var(--topbar); backdrop-filter: blur(18px); }
.brand { justify-self: start; display: inline-flex; align-items: center; gap: .65rem; color: var(--cream); font-size: 1.25rem; letter-spacing: .11em; text-decoration: none; }
.brand__logo { width: 3.5rem; height: 3.5rem; flex: 0 0 auto; border-radius: .45rem; object-fit: cover; filter: drop-shadow(0 0 4px rgba(241, 232, 219, .45)) drop-shadow(0 0 12px rgba(232, 108, 88, .3)); }
.brand__name { line-height: 1; }
.media-switch { display: flex; padding: .25rem; border-radius: 999px; background: var(--panel-soft); }
.media-switch button { border: 0; border-radius: 999px; padding: .65rem 1rem; background: transparent; color: var(--faint); font-size: .7rem; font-weight: 600; cursor: pointer; }
.media-switch button span { margin-left: .35rem; opacity: .55; font-size: .58rem; }.media-switch .active { background: var(--cream); color: var(--ink); }
.topbar__actions { justify-self: end; display: flex; align-items: center; gap: .5rem; }
.search-button, .add-button { border-radius: 999px; padding: .7rem .9rem; font-size: .68rem; font-weight: 700; cursor: pointer; }
.search-button { border: 0; background: transparent; color: var(--muted); }.search-button span { margin-left: .2rem; }.add-button { border: 0; background: var(--coral); color: white; }
.main { width: min(92rem, 100%); margin: 0 auto; padding: 0 clamp(1rem, 4vw, 3rem); }
.intro { display: flex; justify-content: space-between; align-items: flex-end; padding: clamp(2.8rem, 7vw, 6rem) 0 clamp(2rem, 4vw, 3rem); }
.intro p { margin: 0 0 .75rem; color: var(--faint); font-size: .65rem; font-weight: 700; letter-spacing: .15em; text-transform: uppercase; }.intro p::first-letter { text-transform: uppercase; }
.intro h1 { margin: 0; font-size: clamp(4rem, 9vw, 8rem); font-weight: 400; line-height: .72; letter-spacing: -.035em; }.intro h1 em { color: var(--coral-soft); font-weight: 400; }
.year-count { display: flex; align-items: flex-end; gap: .65rem; padding-bottom: .2rem; }.year-count strong { font-size: 3.2rem; font-weight: 400; line-height: .8; }.year-count span { color: var(--faint); font-size: .62rem; line-height: 1.35; text-transform: uppercase; }
.loading-state { display: flex; justify-content: center; align-items: center; min-height: 30rem; color: var(--muted); font-size: .75rem; }.loading-state span { width: .55rem; height: .55rem; margin-right: .7rem; border: 2px solid var(--line); border-top-color: var(--coral); border-radius: 50%; animation: spin .7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.fatal-state { display: grid; place-items: center; min-height: 30rem; border: 1px dashed var(--line); border-radius: 1.5rem; text-align: center; }.fatal-state > span { display: grid; place-items: center; width: 2.7rem; height: 2.7rem; border: 1px solid #6a3f3d; border-radius: 50%; color: var(--coral); }.fatal-state h2 { margin: 1rem 0 0; font-size: 2.5rem; font-weight: 400; }.fatal-state p { color: var(--muted); font-size: .75rem; }.fatal-state button { border: 0; border-radius: 999px; padding: .7rem 1rem; background: var(--cream); color: var(--ink); cursor: pointer; }
.footer { display: flex; justify-content: space-between; padding: 2.2rem 0; color: var(--faint); font-size: .6rem; }
.credits { display: grid; grid-template-columns: 1fr auto minmax(16rem, .8fr); align-items: center; gap: 2rem; margin-top: 2rem; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); padding: 1.5rem 0; }
.credits__eyebrow { color: var(--faint); font-size: .58rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
.credits__heading h2 { margin: .18rem 0 0; font-size: 1.5rem; font-weight: 400; }
.credits__tmdb { display: block; width: 5.5rem; padding: .65rem .75rem; border-radius: .7rem; background: #f2f5f4; transition: transform 160ms var(--ease-out); }
.credits__tmdb img { display: block; width: 100%; height: auto; }
.credits p { margin: 0; color: var(--faint); font-size: .62rem; line-height: 1.55; }
@media (hover: hover) and (pointer: fine) { .credits__tmdb:hover { transform: translateY(-.15rem); } }
@media (max-width: 680px) { .credits { grid-template-columns: 1fr auto; gap: 1rem; }.credits p { grid-column: 1 / -1; }.credits__tmdb { width: 5rem; } }
.toast { position: fixed; z-index: 70; right: 1.2rem; bottom: 1.2rem; max-width: 24rem; margin: 0; border: 1px solid var(--line); border-radius: 999px; padding: .8rem 1rem; background: var(--panel-soft); box-shadow: 0 14px 50px rgba(0,0,0,.35); color: var(--cream); font-size: .7rem; }.toast--error { border-color: #6c3f3d; color: #f0b3aa; }
@media (max-width: 680px) { .topbar { grid-template-columns: 1fr auto; padding-inline: 1rem; background: var(--topbar-strong); backdrop-filter: none; }.brand { gap: .55rem; }.brand__logo { width: 3rem; height: 3rem; }.media-switch { position: fixed; right: 1rem; bottom: 1rem; left: 1rem; z-index: 30; justify-content: center; box-shadow: 0 10px 40px rgba(0,0,0,.5); }.media-switch button { flex: 1; }.search-button span { display: none; }.intro { align-items: flex-end; }.intro h1 { font-size: clamp(3.5rem, 16.5vw, 4rem); line-height: .78; }.year-count strong { font-size: 2.5rem; }.footer { padding-bottom: 6rem; }.toast { right: 1rem; bottom: 5.2rem; left: 1rem; text-align: center; } }
</style>
