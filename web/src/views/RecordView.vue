<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import VideoPlayer from '../components/VideoPlayer.vue';
import TranscriptPanel from '../components/TranscriptPanel.vue';
import { useRecorder } from '../composables/useRecorder';
import { formatClock, todayLocalDate } from '../lib/date';
import { deletePendingEntry, getPendingEntry, savePendingEntry } from '../lib/localDb';
import { api, ApiException } from '../lib/api';
import type { CreateEntryMeta, DiaryEntry } from '../lib/apiTypes';
import { useAuthStore } from '../stores/auth';

type Phase = 'checking' | 'recorder' | 'uploading' | 'retry' | 'done' | 'error';

const auth = useAuthStore();
const router = useRouter();
const {
  status,
  errorMessage,
  elapsedSec,
  remainingSec,
  progressPct,
  pauseUsed,
  canPause,
  recordedBlob,
  mimeType,
  initCamera,
  start,
  pause,
  resume,
  stop,
} = useRecorder();

const liveVideo = ref<HTMLVideoElement | null>(null);
const today = todayLocalDate();
const phase = ref<Phase>('checking');
const serverVideoUrl = ref<string | null>(null);
const message = ref<string | null>(null);
const currentEntry = ref<DiaryEntry | null>(null);
let pollTimer: number | null = null;

function goHome(): void {
  void router.push({ name: 'home' });
}

function userId(): string {
  return auth.user?.id ?? 'anon';
}
function token(): string {
  return auth.token ?? '';
}

function stopPolling(): void {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}

function needsPolling(entry: DiaryEntry | null): boolean {
  return !!entry && (entry.videoStatus === 'processing' || entry.transcriptStatus === 'pending');
}

// İşlenme bitene kadar entry durumunu poll et; video hazır olunca mp4 URL'ine geç.
function startPolling(id: string): void {
  stopPolling();
  pollTimer = window.setInterval(async () => {
    try {
      const wasNotReady = currentEntry.value?.videoStatus !== 'ready';
      const entry = await api.entry(id, token());
      currentEntry.value = entry;
      if (wasNotReady && entry.videoStatus === 'ready') {
        const { url } = await api.entryVideoUrl(entry.id, token());
        serverVideoUrl.value = url;
      }
      if (!needsPolling(entry)) stopPolling();
    } catch {
      /* geçici hata; sonraki turda yeniden denenir */
    }
  }, 4000);
}

async function showEntry(entry: DiaryEntry): Promise<void> {
  currentEntry.value = entry;
  const { url } = await api.entryVideoUrl(entry.id, token());
  serverVideoUrl.value = url;
  phase.value = 'done';
  if (needsPolling(entry)) startPolling(entry.id);
}

onUnmounted(stopPolling);

async function startRecorder(): Promise<void> {
  phase.value = 'recorder';
  await nextTick();
  if (liveVideo.value) await initCamera(liveVideo.value);
}

async function loadToday(): Promise<void> {
  phase.value = 'checking';
  message.value = null;
  try {
    const { entry } = await api.entriesToday(today, token());
    if (entry) {
      await showEntry(entry);
      return;
    }
    // Sunucuda bugünün kaydı yok — yarım kalmış bir yükleme tamponu var mı?
    const buffered = await getPendingEntry(userId(), today);
    if (buffered) {
      message.value = 'Önceki yükleme tamamlanmadı. Tekrar deneyebilirsin.';
      phase.value = 'retry';
      return;
    }
    await startRecorder();
  } catch (e) {
    message.value = e instanceof ApiException ? e.message : 'Bağlantı hatası. Tekrar dene.';
    phase.value = 'error';
  }
}

onMounted(loadToday);

// Kayıt bitince otomatik yükle; kamera hatasında hata ekranına geç.
watch(status, async (s) => {
  if (s === 'recorded' && recordedBlob.value) {
    await doUpload(
      recordedBlob.value,
      { date: today, durationSec: Math.round(elapsedSec.value), pausedOnce: pauseUsed.value },
      mimeType.value,
    );
  } else if (s === 'error') {
    message.value = errorMessage.value;
    phase.value = 'error';
  }
});

async function doUpload(blob: Blob, meta: CreateEntryMeta, mime: string): Promise<void> {
  phase.value = 'uploading';
  // Güvenlik tamponu: yükleme başarısız olursa kayıt kaybolmasın.
  try {
    await savePendingEntry({
      userId: userId(),
      date: today,
      blob,
      mimeType: mime || blob.type,
      durationSec: meta.durationSec,
      pausedOnce: meta.pausedOnce,
      createdAt: new Date().toISOString(),
    });
  } catch {
    /* tampon yazılamasa da yüklemeyi dene */
  }

  try {
    const entry = await api.uploadEntry(blob, meta, token());
    await deletePendingEntry(userId(), today).catch(() => undefined);
    await showEntry(entry);
  } catch (e) {
    if (e instanceof ApiException && e.status === 409) {
      // Bugün zaten var — sunucudakini göster.
      await loadToday();
      return;
    }
    message.value = e instanceof ApiException ? e.message : 'Yükleme başarısız. Tekrar dene.';
    phase.value = 'retry';
  }
}

async function retryUpload(): Promise<void> {
  const buffered = await getPendingEntry(userId(), today);
  if (!buffered) {
    await loadToday();
    return;
  }
  await doUpload(
    buffered.blob,
    { date: today, durationSec: buffered.durationSec, pausedOnce: buffered.pausedOnce },
    buffered.mimeType,
  );
}
</script>

<template>
  <main class="min-h-screen bg-stone-50 text-stone-800 flex flex-col items-center px-5 py-8">
    <header
      class="mb-6 flex w-full max-w-md items-center justify-between"
      :class="phase === 'done' ? 'lg:max-w-4xl' : ''"
    >
      <button
        type="button"
        class="flex items-center gap-1.5 text-sm text-stone-500 transition hover:text-stone-800"
        @click="goHome"
      >
        <svg viewBox="0 0 24 24" class="h-4 w-4 fill-current" aria-hidden="true">
          <path d="M12 3 3 10.5V21h6v-6h6v6h6V10.5z" />
        </svg>
        <span>Günlükler</span>
      </button>
      <span class="text-xs text-stone-400">{{ today }}</span>
    </header>

    <section class="w-full max-w-md" :class="phase === 'done' ? 'lg:max-w-4xl' : ''">
      <!-- Yükleniyor -->
      <div v-if="phase === 'checking'" class="flex flex-col items-center py-20 text-stone-400">
        <span class="h-7 w-7 animate-spin rounded-full border-2 border-stone-300 border-t-rose-500"></span>
        <p class="mt-4 text-sm">Yükleniyor…</p>
      </div>

      <!-- Kaydedici -->
      <template v-else-if="phase === 'recorder'">
        <div class="relative aspect-[3/4] w-full overflow-hidden rounded-3xl bg-stone-900 shadow-sm">
          <video
            ref="liveVideo"
            class="h-full w-full object-cover"
            autoplay
            muted
            playsinline
          ></video>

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

          <div
            v-if="status === 'recording' || status === 'paused'"
            class="absolute inset-x-0 bottom-0 h-1 bg-white/20"
          >
            <div
              class="h-full bg-rose-500 transition-[width] duration-200"
              :style="{ width: progressPct + '%' }"
            ></div>
          </div>
        </div>

        <p class="mt-5 text-center text-sm text-stone-500">
          <template v-if="status === 'idle'">Hazır olduğunda başla. Tek çekim, en fazla 3 dakika.</template>
          <template v-else-if="status === 'recording'">Olduğun gibi. Akışına bırak.</template>
          <template v-else-if="status === 'paused'">Nefes al. Hazır olduğunda devam et.</template>
        </p>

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

          <div v-else class="flex items-center gap-4">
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
        </div>
      </template>

      <!-- Yükleniyor (kayıt sonrası) -->
      <div v-else-if="phase === 'uploading'" class="flex flex-col items-center py-20 text-stone-400">
        <span class="h-7 w-7 animate-spin rounded-full border-2 border-stone-300 border-t-rose-500"></span>
        <p class="mt-4 text-sm">Günlüğün kaydediliyor…</p>
      </div>

      <!-- Yükleme tekrar -->
      <div v-else-if="phase === 'retry'" class="flex flex-col items-center py-16 text-center">
        <p class="text-sm text-stone-500">{{ message }}</p>
        <button
          type="button"
          class="mt-5 rounded-full bg-rose-500 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-rose-600 active:scale-95"
          @click="retryUpload"
        >
          Tekrar yükle
        </button>
      </div>

      <!-- Tamamlandı: sunucudaki günlük -->
      <template v-else-if="phase === 'done'">
        <div class="grid gap-5 lg:grid-cols-[20rem_1fr] lg:items-start lg:gap-6">
          <!-- Sol: video + not -->
          <div>
            <div class="relative aspect-[3/4] w-full overflow-hidden rounded-3xl bg-black shadow-sm">
              <VideoPlayer
                v-if="serverVideoUrl"
                :src="serverVideoUrl"
                :download-name="currentEntry ? `vidieary-${currentEntry.date}` : ''"
              />
            </div>
            <p class="mt-4 text-center text-sm text-stone-500 lg:text-left">
              Bugünün günlüğü bu. Olduğu gibi güzel. ✅
            </p>
            <p
              v-if="currentEntry && currentEntry.videoStatus === 'processing'"
              class="mt-1 text-center text-xs text-stone-400 lg:text-left"
            >
              Video evrensel oynatma için hazırlanıyor…
            </p>
          </div>

          <!-- Sağ: transcript -->
          <TranscriptPanel
            v-if="currentEntry"
            class="lg:h-[26.5rem]"
            :status="currentEntry.transcriptStatus"
            :text="currentEntry.transcript"
          />
        </div>
      </template>

      <!-- Hata -->
      <div v-else class="flex flex-col items-center py-16 text-center">
        <p class="text-sm text-stone-500">{{ message }}</p>
        <button
          type="button"
          class="mt-5 rounded-full bg-stone-800 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-stone-900"
          @click="loadToday"
        >
          Tekrar dene
        </button>
      </div>
    </section>
  </main>
</template>
