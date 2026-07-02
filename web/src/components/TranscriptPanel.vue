<script setup lang="ts">
import type { TranscriptStatus } from '../lib/apiTypes';

defineProps<{ status: TranscriptStatus; text: string | null }>();
</script>

<template>
  <section
    class="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-stone-200/80 bg-white/70 shadow-sm backdrop-blur-sm"
  >
    <header class="flex items-center gap-2 border-b border-stone-100 px-4 py-3">
      <svg viewBox="0 0 24 24" class="h-4 w-4 fill-current text-rose-400" aria-hidden="true">
        <path d="M4 4h16v2H4zM4 9h16v2H4zM4 14h10v2H4zM4 19h13v2H4z" />
      </svg>
      <h2 class="text-xs font-semibold uppercase tracking-wide text-stone-400">Transcript</h2>
    </header>

    <div class="transcript-body min-h-0 flex-1 overflow-y-auto px-4 py-4">
      <p
        v-if="status === 'done' && text"
        class="whitespace-pre-wrap text-[0.95rem] leading-relaxed text-stone-700"
      >
        {{ text }}
      </p>
      <p v-else-if="status === 'done'" class="text-sm text-stone-400">Transcript boş.</p>
      <div v-else-if="status === 'failed'" class="text-sm text-stone-400">
        Transcript oluşturulamadı.
      </div>
      <div v-else class="flex items-center gap-2 text-sm text-stone-400">
        <span
          class="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-rose-500"
        ></span>
        Transcript hazırlanıyor…
      </div>
    </div>
  </section>
</template>

<style scoped>
.transcript-body {
  scrollbar-width: thin;
  scrollbar-color: rgb(214 211 209) transparent; /* stone-300 */
}
.transcript-body::-webkit-scrollbar {
  width: 6px;
}
.transcript-body::-webkit-scrollbar-thumb {
  background-color: rgb(214 211 209);
  border-radius: 9999px;
}
</style>
