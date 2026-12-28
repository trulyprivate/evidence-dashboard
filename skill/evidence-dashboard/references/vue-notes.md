# The patterns in Vue 3

Composition API, `<script setup>`, no extra libraries. Match the host app's styling system (Tailwind, scoped CSS or a component kit) rather than importing the starter's CSS; keep the token names so the two stay comparable.

## useReplay: state as a fold
```js
// composables/useReplay.js
import { ref, computed, watch, onBeforeUnmount } from 'vue'

export function useReplay(events, apply, { interval = 1100 } = {}) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const step = ref(reduced ? events.length : 0)
  const playing = ref(!reduced)
  const rows = computed(() => events.slice(0, step.value).reduce((r, ev, i) => apply(r, ev, i + 1), []))
  const current = computed(() => (step.value > 0 ? events[step.value - 1] : null))
  const done = computed(() => step.value >= events.length)
  let timer
  watch(playing, on => {
    clearInterval(timer)
    if (on) timer = setInterval(() => (done.value ? (playing.value = false) : step.value++), interval)
  }, { immediate: true })
  onBeforeUnmount(() => clearInterval(timer))
  return {
    step, playing, rows, current, done,
    toggle: () => (playing.value = !playing.value),
    replay: () => { step.value = 0; playing.value = true },
    back: () => { playing.value = false; step.value = Math.max(0, step.value - 1) },
    forward: () => { playing.value = false; step.value = Math.min(events.length, step.value + 1) },
  }
}
```

## DefTip: definitions on hover, focus and tap
```vue
<!-- components/DefTip.vue -->
<script setup>
import { ref, useId } from 'vue'
const props = defineProps({ text: { type: String, required: true }, title: String })
const open = ref(false)
const id = useId()
</script>
<template>
  <span class="deftip" @mouseenter="open = true" @mouseleave="open = false">
    <button type="button" class="deftip-trigger" :aria-describedby="id"
            @focus="open = true" @blur="open = false" @click="open = true" @keydown.esc="open = false">
      <slot />
    </button>
    <span v-show="open" :id="id" role="tooltip" class="deftip-bubble">
      <strong v-if="title">{{ title }}</strong> {{ text }}
    </span>
  </span>
</template>
```
Use `@click="open = true"`, not a toggle: on touch, focus fires before click, so a toggle opens and closes in the same tap. `useId` needs Vue 3.5+. On older versions, generate an id with a module counter.

## ProvenanceChip
```vue
<script setup>
const WRITERS = {
  app:    { name: 'Customer app',    color: 'var(--writer-a)' },
  store:  { name: 'Store system',    color: 'var(--writer-b)' },
  model:  { name: 'Model judgment',  color: 'var(--writer-c)' },
  review: { name: 'Reviewed',        color: 'var(--writer-d)' },
}
defineProps({ writer: { type: String, required: true }, fresh: Boolean })
</script>
<template>
  <span class="chip" :class="{ pop: fresh }" :style="{ borderColor: WRITERS[writer].color, color: WRITERS[writer].color }">
    <i class="dot" :style="{ background: WRITERS[writer].color }" aria-hidden="true" />{{ WRITERS[writer].name }}
  </span>
</template>
```
Keep `WRITERS` in one module and import it into the legend, row and feed, so the colour of a writer can only be defined once.

## Row flash keyed to the event
Bind `:class="{ 'row-new': r.fresh === step && r.seq === 1, 'row-upd': r.fresh === step && r.seq > 1 }"` and `:style="{ '--flash': WRITERS[r.writer].color }"`. Key rows by id (`:key="r.id"`) so Vue reuses the element and the update flash replays; to restart a CSS animation on the same element, also key the animated child by `r.seq`.

## Invariant footer
Compute checks in a `computed` from `rows` and an independent list passed as a prop (for example the checkout list), and render them as a row of pass/pending/fail chips. Export the same function for unit tests so the UI and the tests assert the same thing.

## Honesty label on model rows
Give model-judged rows a class that adds a left edge in the model writer's colour and the words "Model judgment" in the status cell. Do not rely on the edge alone.
