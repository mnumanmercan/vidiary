<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import VideoPlayer from '../components/VideoPlayer.vue';
import TranscriptPanel from '../components/TranscriptPanel.vue';
import { api } from '../lib/api';
import type { DiaryEntry, EntrySummary } from '../lib/apiTypes';
import { useAuthStore } from '../stores/auth';

const MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const entry = ref<DiaryEntry | null>(null);
const videoUrl = ref<string | null>(null);
const list = ref<EntrySummary[]>([]);
const loading = ref(true);
const errorMsg = ref<string | null>(null);
let pollTimer: number | null = null;

function token(): string {
  return auth.token ?? '';
}

// Liste tarih azalan (yeni → eski): daha eski = index+1, daha yeni = index-1.
const index = computed(() => list.value.findIndex((e) => e.id === entry.value?.id));
const olderId = computed(() => {
  const i = index.value;
  return i >= 0 && i + 1 < list.value.length ? (list.value[i + 1]?.id ?? null) : null;
});
const newerId = computed(() => {
  const i = index.value;
  return i > 0 ? (list.value[i - 1]?.id ?? null) : null;
});

const prettyDate = computed(() => {
  if (!entry.value) return '';
  const [y, m, d] = entry.value.date.split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
});

function stopPoll(): void {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}
function needsPoll(e: DiaryEntry | null): boolean {
  return !!e && (e.videoStatus === 'processing' || e.transcriptStatus === 'pending');
}
function startPoll(id: string): void {
  stopPoll();
  pollTimer = window.setInterval(async () => {
    try {
      const wasNotReady = entry.value?.videoStatus !== 'ready';
      const e = await api.entry(id, token());
      entry.value = e;
      if (wasNotReady && e.videoStatus === 'ready') {
        const { url } = await api.entryVideoUrl(e.id, token());
        videoUrl.value = url;
      }
      if (!needsPoll(e)) stopPoll();
    } catch {
      /* geçici hata */
    }
  }, 4000);
}

async function load(id: string): Promise<void> {
  loading.value = true;
  errorMsg.value = null;
  stopPoll();
  videoUrl.value = null;
  try {
    const [e, l] = await Promise.all([api.entry(id, token()), api.entries(token())]);
    entry.value = e;
    list.value = l.entries;
    const { url } = await api.entryVideoUrl(id, token());
    videoUrl.value = url;
    if (needsPoll(e)) startPoll(id);
  } catch {
    errorMsg.value = 'Günlük yüklenemedi.';
  } finally {
    loading.value = false;
  }
}

watch(
  () => route.params.id,
  (id) => {
    if (id) void load(String(id));
  },
  { immediate: true },
);
onUnmounted(stopPoll);

function go(id: string | null): void {
  if (id) void router.push({ name: 'entry', params: { id } });
}
</script>

<template>
  <main class="min-h-screen bg-stone-50 text-stone-800 flex flex-col items-center px-5 py-8">
    <div class="w-full max-w-md lg:max-w-4xl">
      <header class="mb-5 flex items-center justify-between">
        <button
          type="button"
          class="text-sm text-stone-500 transition hover:text-stone-800"
          @click="router.push({ name: 'home' })"
        >
          ← Günlükler
        </button>
        <span class="text-sm font-medium text-stone-500">{{ prettyDate }}</span>
      </header>

      <div v-if="loading" class="flex flex-col items-center py-20 text-stone-400">
        <span class="h-7 w-7 animate-spin rounded-full border-2 border-stone-300 border-t-rose-500"></span>
      </div>

      <div v-else-if="errorMsg" class="py-16 text-center text-sm text-stone-500">{{ errorMsg }}</div>

      <template v-else-if="entry">
        <div class="grid gap-5 lg:grid-cols-[20rem_1fr] lg:items-start lg:gap-6">
          <!-- Sol: video -->
          <div>
            <div class="relative aspect-[3/4] w-full overflow-hidden rounded-3xl bg-black shadow-sm">
              <VideoPlayer v-if="videoUrl" :src="videoUrl" :download-name="`vidieary-${entry.date}`" />
            </div>
            <p
              v-if="entry.videoStatus === 'processing'"
              class="mt-2 text-center text-xs text-stone-400 lg:text-left"
            >
              Video hazırlanıyor…
            </p>
          </div>

          <!-- Sağ: transcript -->
          <TranscriptPanel
            class="lg:h-[26.5rem]"
            :status="entry.transcriptStatus"
            :text="entry.transcript"
          />
        </div>

        <!-- Tarih bazlı gezinme -->
        <div class="mt-5 flex items-center justify-between">
          <button
            type="button"
            class="rounded-full border border-stone-300 px-4 py-2 text-sm text-stone-600 transition enabled:hover:bg-stone-100 disabled:opacity-30"
            :disabled="!olderId"
            @click="go(olderId)"
          >
            ← Önceki
          </button>
          <button
            type="button"
            class="rounded-full border border-stone-300 px-4 py-2 text-sm text-stone-600 transition enabled:hover:bg-stone-100 disabled:opacity-30"
            :disabled="!newerId"
            @click="go(newerId)"
          >
            Sonraki →
          </button>
        </div>
      </template>
    </div>
  </main>
</template>
