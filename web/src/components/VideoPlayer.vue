<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';

const props = withDefaults(
  defineProps<{ src: string; autoplay?: boolean; downloadName?: string }>(),
  {
    autoplay: false,
    downloadName: '',
  },
);

const root = ref<HTMLElement | null>(null);
const video = ref<HTMLVideoElement | null>(null);
const bar = ref<HTMLElement | null>(null);

const isPlaying = ref(false);
const currentTime = ref(0);
const duration = ref(0);
const bufferedPct = ref(0);
const volume = ref(1);
const muted = ref(false);
const isFullscreen = ref(false);
const playbackRate = ref(1);
const showControls = ref(true);
const showSpeedMenu = ref(false);
const isScrubbing = ref(false);
const scrubPct = ref(0);
const hoverPct = ref<number | null>(null);
const isDownloading = ref(false);

const SPEEDS = [0.5, 1, 1.5, 2] as const;
let hideTimer: number | null = null;

const playedPct = computed(() => {
  if (isScrubbing.value) return scrubPct.value * 100;
  if (!duration.value) return 0;
  return Math.min(100, (currentTime.value / duration.value) * 100);
});

function fmt(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function poke(): void {
  showControls.value = true;
  if (hideTimer !== null) window.clearTimeout(hideTimer);
  if (isPlaying.value && !isScrubbing.value) {
    hideTimer = window.setTimeout(() => {
      showControls.value = false;
      showSpeedMenu.value = false;
    }, 2500);
  }
}

function togglePlay(): void {
  const v = video.value;
  if (!v) return;
  if (v.paused) void v.play();
  else v.pause();
}

function onPlay(): void {
  isPlaying.value = true;
  poke();
}
function onPause(): void {
  isPlaying.value = false;
  showControls.value = true;
  if (hideTimer !== null) window.clearTimeout(hideTimer);
}
function onEnded(): void {
  isPlaying.value = false;
  showControls.value = true;
}

function onLoadedMetadata(): void {
  const v = video.value;
  if (!v) return;
  // MediaRecorder blob'larında duration başta Infinity gelebilir; uca atlayıp düzeltiriz.
  if (!Number.isFinite(v.duration)) {
    const fix = (): void => {
      v.removeEventListener('timeupdate', fix);
      duration.value = Number.isFinite(v.duration) ? v.duration : 0;
      v.currentTime = 0;
    };
    v.addEventListener('timeupdate', fix);
    v.currentTime = 1e7;
  } else {
    duration.value = v.duration;
  }
}

function onDurationChange(): void {
  const v = video.value;
  if (v && Number.isFinite(v.duration)) duration.value = v.duration;
}

function onTimeUpdate(): void {
  if (isScrubbing.value) return;
  const v = video.value;
  if (v) currentTime.value = v.currentTime;
}

function onProgress(): void {
  const v = video.value;
  if (!v || !v.buffered.length || !v.duration || !Number.isFinite(v.duration)) return;
  bufferedPct.value = Math.min(100, (v.buffered.end(v.buffered.length - 1) / v.duration) * 100);
}

function onVolumeChange(): void {
  const v = video.value;
  if (!v) return;
  volume.value = v.volume;
  muted.value = v.muted || v.volume === 0;
}

function ratioFromClientX(clientX: number): number {
  const el = bar.value;
  if (!el) return 0;
  const rect = el.getBoundingClientRect();
  return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
}

function seekToRatio(ratio: number): void {
  const v = video.value;
  if (!v || !duration.value) return;
  v.currentTime = ratio * duration.value;
  currentTime.value = v.currentTime;
}

function onScrubMove(e: PointerEvent): void {
  if (!isScrubbing.value) return;
  scrubPct.value = ratioFromClientX(e.clientX);
}
function onScrubUp(e: PointerEvent): void {
  if (!isScrubbing.value) return;
  seekToRatio(ratioFromClientX(e.clientX));
  isScrubbing.value = false;
  window.removeEventListener('pointermove', onScrubMove);
  window.removeEventListener('pointerup', onScrubUp);
  poke();
}
function onBarDown(e: PointerEvent): void {
  isScrubbing.value = true;
  scrubPct.value = ratioFromClientX(e.clientX);
  window.addEventListener('pointermove', onScrubMove);
  window.addEventListener('pointerup', onScrubUp);
}
function onBarHover(e: PointerEvent): void {
  hoverPct.value = ratioFromClientX(e.clientX);
}

function toggleMute(): void {
  const v = video.value;
  if (!v) return;
  v.muted = !v.muted;
}
function onVolumeInput(e: Event): void {
  const v = video.value;
  if (!v) return;
  const val = Number((e.target as HTMLInputElement).value);
  v.volume = val;
  v.muted = val === 0;
}

function setSpeed(s: number): void {
  const v = video.value;
  if (v) v.playbackRate = s;
  playbackRate.value = s;
  showSpeedMenu.value = false;
}

async function toggleFullscreen(): Promise<void> {
  const el = root.value;
  if (!el) return;
  if (document.fullscreenElement) await document.exitFullscreen();
  else await el.requestFullscreen().catch(() => undefined);
}
function onFullscreenChange(): void {
  isFullscreen.value = document.fullscreenElement === root.value;
}
document.addEventListener('fullscreenchange', onFullscreenChange);

function extFor(type: string, url: string): string {
  if (type.includes('mp4') || /\.mp4(\?|$)/.test(url)) return 'mp4';
  if (type.includes('webm') || /\.webm(\?|$)/.test(url)) return 'webm';
  return 'mp4';
}

/**
 * Videoyu indirir. src blob/aynı-origin ise fetch ile indirilip düzgün dosya adı
 * verilir; cross-origin fetch (örn. R2) CORS'a takılırsa yeni sekmede açılır.
 */
async function download(): Promise<void> {
  if (isDownloading.value) return;
  isDownloading.value = true;
  const src = props.src;
  try {
    const res = await fetch(src);
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    const base = (props.downloadName || 'vidieary-video').replace(/\.(mp4|webm)$/i, '');
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = `${base}.${extFor(blob.type, src)}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
  } catch {
    window.open(src, '_blank', 'noopener');
  } finally {
    isDownloading.value = false;
  }
}

onBeforeUnmount(() => {
  if (hideTimer !== null) window.clearTimeout(hideTimer);
  window.removeEventListener('pointermove', onScrubMove);
  window.removeEventListener('pointerup', onScrubUp);
  document.removeEventListener('fullscreenchange', onFullscreenChange);
});
</script>

<template>
  <div
    ref="root"
    class="group relative h-full w-full select-none overflow-hidden bg-black"
    @pointermove="poke"
    @pointerleave="isPlaying && (showControls = false)"
  >
    <video
      ref="video"
      :src="props.src"
      :autoplay="props.autoplay"
      class="h-full w-full object-contain"
      playsinline
      @click="togglePlay"
      @play="onPlay"
      @pause="onPause"
      @ended="onEnded"
      @loadedmetadata="onLoadedMetadata"
      @durationchange="onDurationChange"
      @timeupdate="onTimeUpdate"
      @progress="onProgress"
      @volumechange="onVolumeChange"
    ></video>

    <!-- Ortadaki büyük oynat/duraklat -->
    <button
      v-show="!isPlaying"
      type="button"
      class="absolute inset-0 z-10 flex items-center justify-center"
      aria-label="Oynat"
      @click="togglePlay"
    >
      <span
        class="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition group-hover:scale-105"
      >
        <svg viewBox="0 0 24 24" class="ml-1 h-7 w-7 fill-current"><path d="M8 5v14l11-7z" /></svg>
      </span>
    </button>

    <!-- Alt kontrol çubuğu -->
    <div
      class="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2 pt-8 transition-opacity duration-200"
      :class="showControls ? 'opacity-100' : 'opacity-0'"
    >
      <!-- Seek bar -->
      <div
        ref="bar"
        class="group/bar relative flex h-4 cursor-pointer items-center"
        @pointerdown="onBarDown"
        @pointermove="onBarHover"
        @pointerleave="hoverPct = null"
      >
        <div class="relative h-1 w-full rounded-full bg-white/30 transition-all group-hover/bar:h-1.5">
          <div class="absolute inset-y-0 left-0 rounded-full bg-white/40" :style="{ width: bufferedPct + '%' }"></div>
          <div
            v-if="hoverPct !== null"
            class="absolute inset-y-0 left-0 rounded-full bg-white/30"
            :style="{ width: hoverPct * 100 + '%' }"
          ></div>
          <div class="absolute inset-y-0 left-0 rounded-full bg-rose-500" :style="{ width: playedPct + '%' }"></div>
          <span
            class="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500 opacity-0 shadow transition-opacity group-hover/bar:opacity-100"
            :style="{ left: playedPct + '%' }"
          ></span>
        </div>
      </div>

      <!-- Düğme satırı -->
      <div class="mt-1 flex items-center gap-3 text-white">
        <button type="button" class="transition hover:text-rose-300" :aria-label="isPlaying ? 'Duraklat' : 'Oynat'" @click="togglePlay">
          <svg v-if="isPlaying" viewBox="0 0 24 24" class="h-6 w-6 fill-current"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>
          <svg v-else viewBox="0 0 24 24" class="h-6 w-6 fill-current"><path d="M8 5v14l11-7z" /></svg>
        </button>

        <!-- Ses -->
        <div class="group/vol flex items-center gap-1">
          <button type="button" class="transition hover:text-rose-300" :aria-label="muted ? 'Sesi aç' : 'Sessiz'" @click="toggleMute">
            <svg v-if="muted || volume === 0" viewBox="0 0 24 24" class="h-6 w-6 fill-current"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2-3.7v7.4a4.5 4.5 0 0 0 2-3.7z" opacity=".25" /><path d="M3 9v6h4l5 5V4L7 9H3z" /><path d="m19 7-1.4 1.4L19.2 10l-1.6 1.6L19 13l1.6-1.6L22.2 13l1.4-1.4L22 10l1.6-1.6L22.2 7l-1.6 1.6z" /></svg>
            <svg v-else viewBox="0 0 24 24" class="h-6 w-6 fill-current"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2-3.7v7.4a4.5 4.5 0 0 0 2-3.7zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" /></svg>
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            :value="muted ? 0 : volume"
            class="h-1 w-0 cursor-pointer accent-rose-500 opacity-0 transition-all duration-200 group-hover/vol:w-16 group-hover/vol:opacity-100"
            aria-label="Ses düzeyi"
            @input="onVolumeInput"
          />
        </div>

        <span class="text-xs tabular-nums text-white/90">{{ fmt(currentTime) }} / {{ fmt(duration) }}</span>

        <div class="ml-auto flex items-center gap-3">
          <!-- Hız -->
          <div class="relative">
            <button
              type="button"
              class="rounded px-1.5 py-0.5 text-xs font-medium transition hover:text-rose-300"
              aria-label="Oynatma hızı"
              @click="showSpeedMenu = !showSpeedMenu"
            >
              {{ playbackRate }}×
            </button>
            <div
              v-if="showSpeedMenu"
              class="absolute bottom-8 right-0 overflow-hidden rounded-lg bg-black/85 text-xs backdrop-blur"
            >
              <button
                v-for="s in SPEEDS"
                :key="s"
                type="button"
                class="block w-16 px-3 py-1.5 text-left transition hover:bg-white/10"
                :class="s === playbackRate ? 'text-rose-400' : 'text-white'"
                @click="setSpeed(s)"
              >
                {{ s }}×
              </button>
            </div>
          </div>

          <!-- İndir -->
          <button
            type="button"
            class="transition hover:text-rose-300 disabled:opacity-50"
            aria-label="Videoyu indir"
            :disabled="isDownloading"
            @click="download"
          >
            <svg v-if="!isDownloading" viewBox="0 0 24 24" class="h-6 w-6 fill-current">
              <path d="M12 3v10.17l3.59-3.58L17 11l-5 5-5-5 1.41-1.41L12 13.17V3zM5 19h14v2H5z" />
            </svg>
            <svg v-else viewBox="0 0 24 24" class="h-6 w-6 animate-spin fill-none">
              <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" stroke-opacity=".3" />
              <path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            </svg>
          </button>

          <!-- Tam ekran -->
          <button type="button" class="transition hover:text-rose-300" :aria-label="isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'" @click="toggleFullscreen">
            <svg v-if="!isFullscreen" viewBox="0 0 24 24" class="h-6 w-6 fill-current"><path d="M7 7h3V5H5v5h2V7zm10 0v3h2V5h-5v2h3zM7 17v-3H5v5h5v-2H7zm10 0h-3v2h5v-5h-2v3z" /></svg>
            <svg v-else viewBox="0 0 24 24" class="h-6 w-6 fill-current"><path d="M9 9V6H7v1H5v2h4zm6 0h4V7h-2V6h-2v3zM9 15H5v2h2v1h2v-3zm6 0v3h2v-1h2v-2h-4z" /></svg>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
