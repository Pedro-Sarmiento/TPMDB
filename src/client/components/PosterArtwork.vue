<script setup lang="ts">
import { computed, shallowRef } from 'vue'

const props = defineProps<{
  src: string | null
  title: string
  shape?: 'poster' | 'backdrop'
}>()

const failed = shallowRef(false)
const hue = computed(() => Array.from(props.title).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360)
const fallbackStyle = computed(() => ({
  '--hue': String(hue.value),
  '--hue-next': String((hue.value + 48) % 360),
}))
</script>

<template>
  <div class="artwork" :class="`artwork--${shape ?? 'poster'}`" :style="fallbackStyle">
    <img v-if="src && !failed" class="artwork__image" :src="src" :alt="`Portada de ${title}`" @error="failed = true" />
    <div v-else class="artwork__fallback" aria-hidden="true">
      <span class="artwork__grain" />
      <strong class="artwork__title serif">{{ title }}</strong>
    </div>
  </div>
</template>

<style scoped>
.artwork { position: relative; width: 100%; height: 100%; overflow: hidden; background: hsl(var(--hue) 34% 35%); }
.artwork--poster { aspect-ratio: 2 / 3; border-radius: 6rem 6rem 1rem 1rem; }
.artwork--backdrop { aspect-ratio: 16 / 9; border-radius: 1rem; }
.artwork__image { width: 100%; height: 100%; object-fit: cover; }
.artwork__fallback { position: absolute; inset: 0; display: flex; align-items: flex-end; padding: 14%; background: radial-gradient(circle at 72% 18%, hsl(var(--hue-next) 55% 74% / .62), transparent 23%), linear-gradient(145deg, hsl(var(--hue) 36% 27%), hsl(var(--hue-next) 58% 53%)); }
.artwork__fallback::after { content: ''; position: absolute; inset: 0; background: linear-gradient(transparent 35%, rgba(5, 5, 7, .7)); }
.artwork__grain { position: absolute; inset: 0; opacity: .18; background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.45'/%3E%3C/svg%3E"); }
.artwork__title { position: relative; z-index: 1; color: white; font-size: clamp(1rem, 2.2vw, 1.6rem); line-height: .95; text-shadow: 0 2px 12px rgba(0,0,0,.45); }
</style>
