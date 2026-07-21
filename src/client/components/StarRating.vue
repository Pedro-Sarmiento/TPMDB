<script setup lang="ts">
const props = withDefaults(defineProps<{
  modelValue: number | null
  readonly?: boolean
  compact?: boolean
  label?: string
}>(), { readonly: false, compact: false, label: 'Puntuación' })

const emit = defineEmits<{ 'update:modelValue': [value: number | null] }>()

function choose(value: number): void {
  if (props.readonly) return
  emit('update:modelValue', props.modelValue === value ? null : value)
}
</script>

<template>
  <div class="rating" :class="{ 'rating--compact': compact }" role="radiogroup" :aria-label="label">
    <button
      v-for="star in 5"
      :key="star"
      class="rating__star"
      :class="{ 'rating__star--filled': (modelValue ?? 0) >= star }"
      type="button"
      role="radio"
      :aria-checked="modelValue === star"
      :aria-label="`${star} de 5 estrellas`"
      :disabled="readonly"
      @click="choose(star)"
    >★</button>
  </div>
</template>

<style scoped>
.rating { display: inline-flex; gap: .2rem; }
.rating__star { appearance: none; border: 0; padding: .1rem; background: transparent; color: var(--line); font-size: 1.15rem; line-height: 1; cursor: pointer; }
.rating__star--filled { color: var(--gold); }
.rating__star:disabled { cursor: default; opacity: 1; }
.rating--compact { gap: 0; }
.rating--compact .rating__star { padding: 0; font-size: .7rem; }
</style>
