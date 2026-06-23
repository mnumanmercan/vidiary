<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import VideoPlayer from '../components/VideoPlayer.vue';
import { useRecorder } from '../composables/useRecorder';
import { formatClock, todayLocalDate } from '../lib/date';
import { deletePendingEntry, getPendingEntry, savePendingEntry } from '../lib/localDb';

const {
  status,
  errorMessage,
  elapsedSec,
  remainingSec,
  progressPct,
  pauseUsed,
  canPause,
  recordedBlob,
  recordedUrl,
  mimeType,
  initCamera,
  start,
  pause,
  resume,
  stop,
  loadExisting,
} = useRecorder();

const liveVideo = ref<HTMLVideoElement | null>(null);
const today = todayLocalDate();
const loadedFromStore = ref(false);
const isDev = import.meta.env.DEV;

onMounted(async () => {
  const existing = await getPendingEntry(today);
  if (existing) {
    loadedFromStore.value = true;
    loadExisting(existing.blob, existing.durationSec, existing.pausedOnce, existing.mimeType);
    return;
  }
  if (liveVideo.value) await initCamera(liveVideo.value);
});

// Kayıt bittiğinde (yeni çekim) IndexedDB'ye tamponla.
watch(status, async (next) => {
  if (next === 'recorded' && !loadedFromStore.value && recordedBlob.value) {
    await savePendingEntry({
      date: today,
      blob: recordedBlob.value,
      mimeType: mimeType.value,
      durationSec: Math.round(elapsedSec.value),
      pausedOnce: pauseUsed.value,
      createdAt: new Date().toISOString(),
    });
  }
});

async function retryCamera(): Promise<void> {
  if (liveVideo.value) await initCamera(liveVideo.value);
}

// Yalnızca geliştirme: yerel tamponu temizleyip yeniden çekime izin verir.
async function devReset(): Promise<void> {
  await deletePendingEntry(today);
  location.reload();
}
</script>

<template>
  <main class="min-h-screen bg-stone-50 text-stone-800 flex flex-col items-center px-5 py-8">
    <header class="w-full max-w-md flex items-center justify-between mb-6">
      <span class="text-sm font-medium tracking-tight text-stone-500">Vidieary</span>
      <span class="text-xs text-stone-400">{{ today }}</span>
    </header>

    <section class="w-full max-w-md">
      <!-- Video alanı: canlı önizleme veya kayıt önizlemesi -->
      <div class="relative aspect-[3/4] w-full overflow-hidden rounded-3xl bg-stone-900 shadow-sm">
        <video
          v-show="status !== 'recorded'"
          ref="liveVideo"
          class="h-full w-full object-cover"
          autoplay
          muted
          playsinline
        ></video>

        <VideoPlayer v-if="status === 'recorded' && recordedUrl" :src="recordedUrl" />

        <!-- Kayıt rozeti + kalan süre -->
        <div
          v-if="status === 'recording' || status === 'paused'"
          class="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/45 px-3 py-1 backdrop-blur"
        >
          <span
            class="h-2.5 w-2.5 rounded-full"
            :class="status === 'recording' ? 'bg-rose-500 animate-pulse' : 'bg-stone-300'"
          ></span>
          <span class="text-sm font-medium tabular-nums text-white">{{ formatClock(remainingSec) }}</span>
          <span v-if="status === 'paused'" class="text-xs text-stone-200">duraklatıldı</span>
        </div>

        <!-- İlerleme çizgisi (duraklatınca donar) -->
        <div
          v-if="status === 'recording' || status === 'paused'"
          class="absolute inset-x-0 bottom-0 h-1 bg-white/20"
        >
          <div class="h-full bg-rose-500 transition-[width] duration-200" :style="{ width: progressPct + '%' }"></div>
        </div>
      </div>

      <!-- Durum metni -->
      <p class="mt-5 text-center text-sm text-stone-500">
        <template v-if="status === 'idle'">Hazır olduğunda başla. Tek çekim, en fazla 3 dakika.</template>
        <template v-else-if="status === 'recording'">Olduğun gibi. Akışına bırak.</template>
        <template v-else-if="status === 'paused'">Nefes al. Hazır olduğunda devam et.</template>
        <template v-else-if="status === 'recorded'">Bugünün günlüğü bu. Olduğu gibi güzel. ✅</template>
        <template v-else-if="status === 'error'">{{ errorMessage }}</template>
      </p>

      <!-- Duraklatma hakkı göstergesi -->
      <div
        v-if="status === 'recording' || status === 'paused'"
        class="mt-3 flex items-center justify-center"
      >
        <span
          class="rounded-full px-3 py-1 text-xs font-medium"
          :class="pauseUsed ? 'bg-stone-200 text-stone-400' : 'bg-stone-200 text-stone-600'"
        >
          {{ pauseUsed ? 'Duraklatma kullanıldı (0/1)' : 'Duraklatma hakkı: 1/1' }}
        </span>
      </div>

      <!-- Kontroller -->
      <div class="mt-6 flex flex-col items-center gap-3">
        <button
          v-if="status === 'idle'"
          type="button"
          class="flex h-16 w-16 items-center justify-center rounded-full bg-rose-500 text-white shadow-md transition hover:bg-rose-600 active:scale-95"
          aria-label="Kaydı başlat"
          @click="start"
        >
          <span class="h-6 w-6 rounded-full bg-white"></span>
        </button>

        <div v-else-if="status === 'recording' || status === 'paused'" class="flex items-center gap-4">
          <button
            type="button"
            class="rounded-full border border-stone-300 px-5 py-2.5 text-sm font-medium text-stone-600 transition enabled:hover:bg-stone-100 disabled:opacity-40"
            :disabled="!canPause && status === 'recording'"
            @click="status === 'paused' ? resume() : pause()"
          >
            {{ status === 'paused' ? 'Devam et' : 'Duraklat' }}
          </button>
          <button
            type="button"
            class="rounded-full bg-stone-800 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-stone-900 active:scale-95"
            @click="stop"
          >
            Bitir
          </button>
        </div>

        <template v-else-if="status === 'recorded'">
          <p class="text-xs text-stone-400">
            Süre {{ formatClock(Math.round(elapsedSec)) }} · Yeniden çekim yok
          </p>
          <button
            v-if="isDev"
            type="button"
            class="mt-1 text-xs text-stone-400 underline underline-offset-2 hover:text-stone-600"
            @click="devReset"
          >
            Yerel tamponu temizle (geliştirme)
          </button>
        </template>

        <button
          v-else-if="status === 'error'"
          type="button"
          class="rounded-full bg-stone-800 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-stone-900"
          @click="retryCamera"
        >
          Tekrar dene
        </button>
      </div>
    </section>
  </main>
</template>
